import { cmd } from '../command.js';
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

    return { vid: fallbackVid(text, null), url: null };
}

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
// PLAY COMMAND (januxyt API)
// ─────────────────────────────────────────────
cmd({
    pattern: 'play',
    desc: 'Download YouTube audio',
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
                '• `.play Alone - Alan Walker`\n' +
                '• `.play https://youtu.be/xxxxxxx`'
            );
        }

        const info = await getVideoInfo(text);
        if (info.error) return reply(info.error);
        const { vid, url } = info;

        if (!url) return reply('❌ Video URL nahi mila, dobara try karo.');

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
                await conn.sendMessage(from, { image: { url: vid.thumbnail }, caption }, { quoted: mek });
            } else {
                await conn.sendMessage(from, { text: caption }, { quoted: mek });
            }
        } catch (_) {}

        const title = (vid.title || 'YouTube Audio').toString().replace(/[\\/:*?"<>|]/g, '');
        let sent = false;

        try {
            const r = await axios.get(
                `https://januxyt.vercel.app/api/ytmp3?url=${encodeURIComponent(url)}`,
                { timeout: 30000 }
            );
            const audioUrl = r.data?.download;
            if (audioUrl) {
                sent = await sendAudio(conn, from, mek, audioUrl, title);
            }
        } catch (e) {
            console.error('⚠️ play (januxyt) failed:', e.message);
        }

        if (!sent) {
            try { await conn.sendMessage(from, { react: { text: '❌', key: mek.key } }); } catch (_) {}
            return reply('❌ API fail ho gayi, baad me try karo.');
        }

        try { await conn.sendMessage(from, { react: { text: '✅', key: mek.key } }); } catch (_) {}

    } catch (e) {
        console.error('play error:', e);
        try { await conn.sendMessage(from, { react: { text: '❌', key: mek.key } }); } catch (_) {}
        reply('❌ Kuch masla aa gaya, dobara try karo.');
    }
});
