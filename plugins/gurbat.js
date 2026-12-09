import { fileURLToPath } from 'url';
import { cmd } from '../command.js';
import { spawn } from 'child_process';
import axios from 'axios';

const __filename = fileURLToPath(import.meta.url);

// --- VOICE URLs ---
const VOICE_GURBAT = "https://files.catbox.moe/3wy78i.mp3"; // "gurbat" likhne par
const VOICE_GARIB = "https://files.catbox.moe/c4y7gt.mp3";  // "garib" likhne par

// --- FFMPEG HELPERS (mp3 -> opus ptt) ---
const findFfmpegPaths = async () => {
    const list = [];
    if (process.env.FFMPEG_PATH) list.push(process.env.FFMPEG_PATH);
    list.push('ffmpeg');
    for (const pkg of ['ffmpeg-static', '@ffmpeg-installer/ffmpeg']) {
        try {
            const mod = await import(pkg);
            const p = mod.default?.path || mod.default || mod.path;
            if (typeof p === 'string') list.push(p);
        } catch (e) {}
    }
    return list;
};

const runFfmpeg = (bin, inputBuffer) => new Promise((resolve) => {
    try {
        const ff = spawn(bin, [
            '-i', 'pipe:0',
            '-vn',
            '-c:a', 'libopus',
            '-b:a', '64k',
            '-ar', '48000',
            '-ac', '1',
            '-application', 'voip',
            '-f', 'ogg',
            'pipe:1'
        ]);
        const chunks = [];
        let failed = false;
        ff.stdout.on('data', (d) => chunks.push(d));
        ff.stderr.on('data', () => {});
        ff.on('error', () => { failed = true; resolve(null); });
        ff.on('close', (code) => {
            if (failed) return;
            const out = Buffer.concat(chunks);
            const ok = code === 0 && out.length > 1000 && out.slice(0, 4).toString() === 'OggS';
            resolve(ok ? out : null);
        });
        ff.stdin.on('error', () => {});
        ff.stdin.end(inputBuffer);
    } catch (e) {
        resolve(null);
    }
});

const toOpus = async (inputBuffer) => {
    for (const bin of await findFfmpegPaths()) {
        const out = await runFfmpeg(bin, inputBuffer);
        if (out) return out;
    }
    return null;
};

// Voice cache (per URL) — pehli dafa download, phir memory se instant
const voiceCache = {};
const getVoice = async (url) => {
    if (voiceCache[url]) return voiceCache[url];
    try {
        const res = await axios.get(url, { responseType: 'arraybuffer', timeout: 20000 });
        const mp3 = Buffer.from(res.data);
        const opus = await toOpus(mp3);
        if (opus) {
            voiceCache[url] = { buffer: opus, mimetype: 'audio/ogg; codecs=opus', ptt: true };
        } else {
            console.log("ffmpeg not found - install it: npm i ffmpeg-static");
            voiceCache[url] = { buffer: mp3, mimetype: 'audio/mpeg', ptt: false };
        }
        return voiceCache[url];
    } catch (e) {
        console.log("Voice download failed:", url, e.message);
        return null;
    }
};

// Bot start hote hi dono voices background mein preload
getVoice(VOICE_GURBAT).catch(() => {});
getVoice(VOICE_GARIB).catch(() => {});

const sendVoice = async (conn, mek, from, url) => {
    const voice = await getVoice(url);
    if (!voice) return false;
    await conn.sendMessage(from, {
        audio: voice.buffer,
        mimetype: voice.mimetype,
        ptt: voice.ptt
    }, { quoted: mek });
    return true;
};

// =====================================================
// .gurbat  →  sirf voice, koi text nahi
// =====================================================
cmd({
    pattern: "gurbat",
    alias: ["gurbatvoice", "gurbatv", "gv"],
    desc: "Gurbat voice bhejta hai (sirf voice)",
    category: "fun",
    react: "🎙️",
    filename: __filename
},
async (conn, mek, m, { from }) => {
    try {
        await sendVoice(conn, mek, from, VOICE_GURBAT);
    } catch (e) {
        console.error("gurbat error:", e);
    }
});

// =====================================================
// .garib  →  sirf voice, koi text nahi
// =====================================================
cmd({
    pattern: "garib",
    alias: ["garibvoice", "sheru"],
    desc: "Garib voice bhejta hai (sirf voice)",
    category: "fun",
    react: "🎙️",
    filename: __filename
},
async (conn, mek, m, { from }) => {
    try {
        await sendVoice(conn, mek, from, VOICE_GARIB);
    } catch (e) {
        console.error("garib error:", e);
    }
});
