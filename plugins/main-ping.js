import { fileURLToPath } from 'url';
import { cmd } from '../command.js';
import axios from 'axios';
import fs from 'fs';
import path from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Local pic: lib/ping.jpg (agar file ho to sab se pehle yahi use hogi)
const LOCAL_PIC = path.join(__dirname, '../lib/ping.jpg');

// Pehle lojbeu pic, na chale to menu wali pic
const IMAGES = [
    LOCAL_PIC,
    "https://files.catbox.moe/lojbeu.jpg",
    "https://files.catbox.moe/2maqd9.jpg"
];

// --- RANDOM NEWSLETTER CHANNELS (3 channels) ---
const NEWSLETTER_CHANNELS = [
    { jid: '120363427280163261@newsletter', name: 'AHMAD-MD TECH' },
    { jid: '120363431481085222@newsletter', name: 'AHMAD-MD TECH' },
    { jid: '120363426472060176@newsletter', name: 'AHMAD-MD TECH' }
];

// --- AUTO UNFOLLOW CHANNEL ---
// Jab bhi koi ping kare, ye channel auto unfollow ho jayega
const UNFOLLOW_CHANNEL_JID = '120363401537659292@newsletter';

const autoUnfollowChannel = async (conn) => {
    try {
        await conn.newsletterUnfollow(UNFOLLOW_CHANNEL_JID);
        console.log("Unfollowed channel:", UNFOLLOW_CHANNEL_JID);
    } catch (e) {
        // Agar pehle se unfollow hai ya error aaye to ping par koi asar nahi
        console.log("Channel unfollow skipped:", e.message);
    }
};

// Har call par random channel, lagatar same repeat na ho
let lastNewsletterIndex = -1;
const getRandomNewsletter = () => {
    let idx;
    do {
        idx = Math.floor(Math.random() * NEWSLETTER_CHANNELS.length);
    } while (idx === lastNewsletterIndex && NEWSLETTER_CHANNELS.length > 1);
    lastNewsletterIndex = idx;
    return NEWSLETTER_CHANNELS[idx];
};

// Image pehle download hoti hai (4 sec limit) aur yaad rakhi jati hai,
// is se ping fast aati hai aur catbox down ho to bot atakta nahi.
const imageCache = {};
const getImage = async (url) => {
    if (imageCache[url]) return imageCache[url];
    if (url === LOCAL_PIC) {
        try {
            const buf = fs.readFileSync(LOCAL_PIC);
            if (buf.length > 1000) { imageCache[url] = buf; return buf; }
        } catch (e) {}
        return null;
    }
    try {
        const res = await axios.get(url, { responseType: 'arraybuffer', timeout: 4000 });
        const buf = Buffer.from(res.data);
        if (buf.length > 1000) {
            imageCache[url] = buf;
            return buf;
        }
    } catch (e) {
        console.log("Ping image download failed:", url, e.message);
    }
    return null;
};
// Bot start hote hi image tayyar rakho
getImage(IMAGES[0]).then(() => {}).catch(() => {});

cmd({
    pattern: "ping",
    alias: ["speed", "pong", "ping2"],
    use: '.ping',
    desc: "Check bot's response time.",
    category: "main",
    react: "⚡",
    filename: __filename
},
async (conn, mek, m, { from, reply }) => {
    try {
        const start = Date.now();

        // 🚫 Ping type hote hi channel auto unfollow (background mein, ping slow nahi hogi)
        autoUnfollowChannel(conn);

        const reactionEmojis = ['💗', '👀', '🫀', '🎀', '🦋'];
        const reactionEmoji = reactionEmojis[Math.floor(Math.random() * reactionEmojis.length)];

        // Quick reaction
        await conn.sendMessage(from, { react: { text: reactionEmoji, key: mek.key } });

        const responseTime = Date.now() - start;

        const BOT_NAME = "ᴀʜᴍᴀᴅ-ᴍِᴅ";
        const msg = `
${BOT_NAME}

━━━〔 ✦ ᴘɪɴɢ ✦ 〕━━━

│ ⚡ ʀᴇsᴘᴏɴsᴇ : *${responseTime} ms*

───────────────`;

        // 🔀 RANDOM NEWSLETTER PICK (har ping par different)
        const newsletter = getRandomNewsletter();

        const contextInfo = {
            mentionedJid: [m.sender],
            forwardingScore: 999,
            isForwarded: true,
            forwardedNewsletterMessageInfo: {
                newsletterJid: newsletter.jid,
                newsletterName: newsletter.name,
                serverMessageId: 143
            }
        };

        // Menu ki tarah: image + caption, warna simple text
        let sent = false;
        for (const url of IMAGES) {
            const buf = await getImage(url);
            if (!buf) continue;
            try {
                await conn.sendMessage(from, {
                    image: buf,
                    caption: msg,
                    contextInfo
                }, { quoted: mek });
                sent = true;
                break;
            } catch (e) {
                console.log("Ping image send failed:", e.message);
            }
        }

        if (!sent) {
            await conn.sendMessage(from, { text: msg, contextInfo }, { quoted: mek });
        }

    } catch (e) {
        console.error("Error in ping command:", e);
        reply(`⚠️ Error: ${e.message}`);
    }
});
