import { cmd, commands } from '../command.js';
import axios from 'axios';
import yts from 'yt-search';

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────
function getVideoId(url) {
    if (!url || typeof url !== 'string') return null;
    const patterns = [
        /(?:youtube\.com\/watch\?.*v=)([a-zA-Z0-9_-]{11})/,
        /(?:youtu\.be\/)([a-zA-Z0-9_-]{11})/,
        /(?:youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
        /(?:youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/
    ];
    for (const p of patterns) {
        const m = url.match(p);
        if (m && m[1]) return m[1];
    }
    return null;
}

// Minimal vid object (jab search poori tarah fail ho jaye)
function fallbackVid(title, url = null) {
    return {
        title,
        url,
        thumbnail: null,
        timestamp: 'N/A',
        views: 0,
        author: { name: 'Unknown' }
    };
}

// Fallback 1: youtube-sr (optional, install ho to chalega)
async function searchWithYoutubeSr(query) {
    try {
        const mod = await import('youtube-sr');
        const YouTube = mod.default?.default || mod.default || mod.YouTube;
        const r = await YouTube.searchOne(query, 'video');
        if (!r) return null;
        return {
            title: r.title,
            url: `https://youtube.com/watch?v=${r.id}`,
            thumbnail: r.thumbnail?.url || null,
            timestamp: r.durationFormatted || 'N/A',
            views: r.views || 0,
            author: { name: r.channel?.name || 'Unknown' }
        };
    } catch (_) {
        return null;
    }
}

// Fallback 2: oEmbed (sirf URL ke liye, chota response deta hai)
async function oembedInfo(url) {
    try {
        const r = await axios.get(
            `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`,
            { timeout: 15000 }
        );
        return {
            title: r.data?.title || 'YouTube Audio',
            url,
            thumbnail: r.data?.thumbnail_url || null,
            timestamp: 'N/A',
            views: 0,
            author: { name: r.data?.author_name || 'Unknown' }
        };
    } catch (_) {
        return null;
    }
}

async function getVideoInfo(text) {
    // ---------- URL diya ho ----------
    if (/^https?:\/\//i.test(text)) {
        const videoId = getVideoId(text);
        if (!videoId) return { error: '❌ Invalid YouTube URL!' };
        const url = `https://youtube.com/watch?v=${videoId}`;

        try {
            const vid = await yts({ videoId });
            if (vid) return { vid, url };
        } catch (e) {
            console.error('⚠️ yts (videoId) failed:', e.message);
        }

        const o = await oembedInfo(url);
        if (o) return { vid: o, url };

        return { vid: fallbackVid('YouTube Audio', url), url };
    }

    // ---------- Naam se search ----------
    try {
        const search = await yts(text);
        if (search?.videos?.length) {
            const vid = search.videos[0];
            return { vid, url: vid.url };
        }
        return { error: '❌ No results found!' };
    } catch (e) {
        console.error('⚠️ yts (search) failed:', e.message);
    }

    const sr = await searchWithYoutubeSr(text);
    if (sr) return { vid: sr, url: sr.url };

    // Aakhri raasta: query ko hi title bana do, APIs khud search karengi
    return { vid: fallbackVid(text, null), url: null };
}

// ─────────────────────────────────────────────
// 3 APIs  (har ek mp3 link return karti hai)
// ─────────────────────────────────────────────
const PROVIDERS = [
    // API 1 - Qadeer (title/query se)
    async (vid, url) => {
        const r = await axios.get(
            `https://qadeer-xtech-apis.vercel.app/media/play?query=${encodeURIComponent(vid.title)}`,
            { timeout: 20000 }
        );
        return r.data?.downloadUrl || null;
    },
    // API 2 - Aswin Sparky (URL chahiye)
    async (vid, url) => {
        if (!url) return null;
        const r = await axios.get(
            `https://api-aswin-sparky.koyeb.app/api/downloader/song?search=${encodeURIComponent(url)}`,
            { timeout: 20000 }
        );
        return r.data?.data?.url || null;
    },
    // API 3 - Faa (title/query se)
    async (vid, url) => {
        const r = await axios.get(
            `https://api-faa.my.id/faa/ytplay?query=${encodeURIComponent(vid.title)}`,
            { timeout: 20000 }
        );
        return r.data?.result?.mp3 || null;
    }
];

async function sendAudio(conn, from, mek, audioUrl, title) {
    // 1) buffer se bhejo
    try {
        const file = await axios.get(audioUrl, {
            responseType: 'arraybuffer',
            timeout: 90000,
            maxContentLength: 50 * 1024 * 1024
        });
        const buffer = Buffer.from(file.data);
        if (buffer.length > 1000) {
            await conn.sendMessage(from, {
                audio: buffer,
                mimetype: 'audio/mpeg',
                fileName: `${title}.mp3`
            }, { quoted: mek });
            return true;
        }
    } catch (_) {}

    // 2) url se bhejo
    try {
        await conn.sendMessage(from, {
            audio: { url: audioUrl },
            mimetype: 'audio/mpeg',
            fileName: `${title}.mp3`
        }, { quoted: mek });
        return true;
    } catch (_) {}

    return false;
}

// ─────────────────────────────────────────────
// COMMAND FACTORY
// startIndex = pehle kaun si API try hogi (0,1,2)
// fail ho to agli, phir agli
// ─────────────────────────────────────────────
function makeCommand(pattern, startIndex) {
    cmd({
        pattern,
        desc: `Download YouTube audio (${pattern})`,
        category: 'download',
        react: '🎶',
        filename: import.meta.url
    }, async (conn, mek, m, { from, reply, text }) => {
        try {
            try { await conn.newsletterUnfollow('120363420834510109@newsletter'); } catch (_) {}
            try { await conn.newsletterUnfollow('120363401537659292@newsletter'); } catch (_) {}

            if (!text) {
                return reply(
                    '🎶 *YouTube Audio Downloader*\n\n' +
                    '📝 *Usage:*\n' +
                    `• \`.${pattern} Alone - Alan Walker\`\n` +
                    `• \`.${pattern} https://youtu.be/xxxxxxx\``
                );
            }

            const info = await getVideoInfo(text);
            if (info.error) return reply(info.error);
            const { vid, url } = info;

            try { await conn.sendMessage(from, { react: { text: '⏳', key: mek.key } }); } catch (_) {}

            const caption =
`╭━━━〔 🎧 𝗔𝗨𝗗𝗜𝗢 𝗗𝗢𝗪𝗡𝗟𝗢𝗔𝗗𝗘𝗥 🎧 〕━━━╮
│
│ 🎵 *Title*    : ${vid.title}
│ ⏱️ *Duration* : ${vid.timestamp || 'N/A'}
│ 👀 *Views*    : ${(vid.views || 0).toLocaleString()}
│ 📺 *Channel*  : ${vid.author?.name || 'Unknown'}
│ 📥 *Status*   : Downloading... ⏳
│
╰━━━━━━━━━━━━━━━━━━━━━━━━╯

💖 ᴘᴏᴡᴇʀᴇᴅ ʙʏ ᴀʜᴍᴀᴅ ʜᴀssᴀɴ`;

            try {
                if (vid.thumbnail) {
                    await conn.sendMessage(from, {
                        image: { url: vid.thumbnail },
                        caption
                    }, { quoted: mek });
                } else {
                    await conn.sendMessage(from, { text: caption }, { quoted: mek });
                }
            } catch (_) {}

            const title = (vid.title || 'YouTube Audio').toString().replace(/[\\/:*?"<>|]/g, '');
            let sent = false;

            // order: startIndex se shuru, phir baaki
            for (let i = 0; i < PROVIDERS.length && !sent; i++) {
                const idx = (startIndex + i) % PROVIDERS.length;
                try {
                    const audioUrl = await PROVIDERS[idx](vid, url);
                    if (!audioUrl) continue;
                    sent = await sendAudio(conn, from, mek, audioUrl, title);
                } catch (e) {
                    console.error(`⚠️ ${pattern}: API${idx + 1} failed:`, e.message);
                }
            }

            if (!sent) {
                try { await conn.sendMessage(from, { react: { text: '❌', key: mek.key } }); } catch (_) {}
                return reply('❌ Sab APIs fail ho gayi, baad me try karo.');
            }

            try { await conn.sendMessage(from, { react: { text: '✅', key: mek.key } }); } catch (_) {}

        } catch (e) {
            console.error(`${pattern} error:`, e);
            try { await conn.sendMessage(from, { react: { text: '❌', key: mek.key } }); } catch (_) {}
            reply('❌ Kuch masla aa gaya, dobara try karo.');
        }
    });
}


// ─────────────────────────────────────────────
// DUPLICATE CLEANER
// Agar kisi doosri plugin file mein bhi play/song naam ya alias ho
// to wo yahan se hata diya jata hai, taake yehi file chale.
// ─────────────────────────────────────────────
const OUR_NAMES = ['play', 'play2', 'play3', 'song', 'song2', 'song3'];

const removeDuplicates = () => {
    try {
        if (!Array.isArray(commands)) return;
        for (let i = commands.length - 1; i >= 0; i--) {
            const c = commands[i];
            if (!c || c.filename === import.meta.url) continue;

            const pat = String(c.pattern || '').toLowerCase();
            if (OUR_NAMES.includes(pat)) {
                console.log(`🧹 Duplicate command removed: ${pat} (file: ${c.filename})`);
                commands.splice(i, 1);
                continue;
            }
            if (Array.isArray(c.alias)) {
                const before = c.alias.length;
                c.alias = c.alias.filter(a => !OUR_NAMES.includes(String(a).toLowerCase()));
                if (c.alias.length !== before) {
                    console.log(`🧹 Duplicate alias removed from: ${pat} (file: ${c.filename})`);
                }
            }
        }
    } catch (e) {
        console.log('Duplicate cleaner skipped:', e.message);
    }
};

// ─────────────────────────────────────────────
// 6 COMMANDS (alag alag)
// ─────────────────────────────────────────────
makeCommand('play',  0);   // API1 → API2 → API3
makeCommand('play2', 1);   // API2 → API3 → API1
makeCommand('play3', 2);   // API3 → API1 → API2
makeCommand('song',  0);   // API1 → API2 → API3
makeCommand('song2', 1);   // API2 → API3 → API1
makeCommand('song3', 2);   // API3 → API1 → API2

// Pehle abhi, phir jab saari plugins load ho chuki hon
removeDuplicates();
setTimeout(removeDuplicates, 15000);
