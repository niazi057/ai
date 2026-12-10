// 𝘼𝙃𝙈𝘼𝘿 𝙈𝘿

import { fileURLToPath } from 'url';
import { cmd } from '../command.js';
import axios from 'axios';
import { proto } from 'baileys';
import { BASE_URL, BASE_PIN } from '../lib/jawi.js';

const __filename = fileURLToPath(import.meta.url);

// ============================================================
// EMBEDDED HELPERS (no lib/helper.js dependency)
// ============================================================
const S_WHATSAPP_NET = '@s.whatsapp.net';
const MEX_METADATA_QUERY_ID = '6563316087068696';

async function getChannelJid(conn, inviteOrLink) {
    if (!conn || !inviteOrLink) return null;

    let inviteId = inviteOrLink;
    if (typeof inviteOrLink === 'string' && inviteOrLink.includes('whatsapp.com/channel/')) {
        const m = inviteOrLink.match(/whatsapp\.com\/channel\/([\w-]+)/);
        inviteId = m ? m[1] : null;
    }
    if (!inviteId) return null;

    const viaMex = await getChannelJidViaMex(conn, inviteId);
    if (viaMex) return viaMex;

    const viaMeta = await getChannelJidViaMetadata(conn, inviteId);
    if (viaMeta) return viaMeta;

    return null;
}

async function getChannelJidViaMex(conn, inviteId) {
    try {
        const variables = {
            fetch_creation_time: true,
            fetch_full_image: true,
            fetch_viewer_metadata: true,
            input: { key: inviteId, type: 'INVITE' }
        };
        const result = await conn.query({
            tag: 'iq',
            attrs: { id: conn.generateMessageTag(), type: 'get', to: S_WHATSAPP_NET, xmlns: 'w:mex' },
            content: [{
                tag: 'query',
                attrs: { query_id: MEX_METADATA_QUERY_ID },
                content: Buffer.from(JSON.stringify({ variables }), 'utf-8')
            }]
        });

        const child = Array.isArray(result?.content)
            ? result.content.find(c => c && c.tag === 'result')
            : null;
        if (!child || child.content == null) return null;

        const raw = Buffer.isBuffer(child.content)
            ? child.content.toString('latin1')
            : (typeof child.content === 'string' ? child.content : '');
        if (!raw) return null;

        try {
            const res = JSON.parse(raw)?.data?.xwa2_newsletter;
            if (res?.id) return res.id;
        } catch (_) {}

        const m = raw.match(/(120363\d{12})@newsletter/) || raw.match(/(120363\d{12})/);
        return m ? m[1] + '@newsletter' : null;
    } catch (e) {
        return null;
    }
}

async function getChannelJidViaMetadata(conn, inviteId) {
    try {
        if (typeof conn.newsletterMetadata !== 'function') return null;
        const meta = await conn.newsletterMetadata('invite', inviteId);
        return meta?.id || null;
    } catch (e) {
        return null;
    }
}

async function getChannelInfo(conn, input) {
    let channelJid = null;
    let channelName = '';
    let inviteId = null;

    if (input.includes('whatsapp.com/channel/')) {
        const match = input.match(/whatsapp\.com\/channel\/([\w-]+)/);
        if (!match) return null;
        inviteId = match[1];

        channelJid = await getChannelJid(conn, inviteId);
        if (!channelJid) return null;

        try {
            if (typeof conn.newsletterMetadata === 'function') {
                const meta = await conn.newsletterMetadata('jid', channelJid);
                channelName = meta?.name || channelJid.split('@')[0];
            } else {
                channelName = channelJid.split('@')[0];
            }
        } catch (_) {
            channelName = channelJid.split('@')[0];
        }
    } else if (input.includes('@newsletter')) {
        channelJid = input;
        channelName = input.split('@')[0];
    } else {
        channelJid = await getChannelJid(conn, input);
        if (!channelJid) return null;
        channelName = channelJid.split('@')[0];
    }

    return { channelJid, channelName, inviteId };
}

function parseEmojis(input) {
    let emojis = [];
    const parts = input.split(',').map(p => p.trim()).filter(p => p);
    for (const part of parts) {
        const emojiRegex = /[\p{Emoji}\u200d]/u;
        if (emojiRegex.test(part)) emojis.push(part);
    }
    return emojis;
}

function validateEmojis(emojis, isDefault = false) {
    if (!emojis || emojis.length === 0) {
        return { valid: false, error: '❌ *No valid emojis found!* *Example:* .arc https://whatsapp.com/channel/ID/123 😂,❤️,🔥' };
    }
    if (isDefault) return { valid: true, emojis };
    const consecutiveEmojisRegex = /[\p{Emoji}\u200d]{2,}/u;
    const hasConsecutive = emojis.some(e => consecutiveEmojisRegex.test(e));
    if (hasConsecutive) {
        return { valid: false, error: '❌ *Invalid format! Please separate all emojis with commas* *Example:* .arc link 😂,❤️,🔥,👏,😮' };
    }
    return { valid: true, emojis };
}

const DEFAULT_EMOJIS = [
    '🤹🏻‍♀️', '❤️', '💗', '🖇️', '🫂', '🚩', '👀', '🤌🏻', '💅🏻', '🥹',
    '🐣', '🦋', '🌷', '🌚', '🌝', '🌖', '🌈', '🫧', '🌊', '😭',
    '🔥', '🪐', '🪺', '🦢', '🕷️', '🙈', '💍', '🫀', '💘', '🤍',
    '♥️', '🍓', '🫐', '🍇', '🍫', '🍾', '🍸', '✨', '🌎', '🌼',
    '🌸', '🌜', '🍃', '🦩', '🦄', '🎗️', '⛓️', '💌', '🎀', '🔖',
    '🔐', '🧸', '🩵'
];

// ============================================================
// .arc COMMAND
// ============================================================
cmd({
    pattern: "autochreact",
    alias: ["arc", "chautoreact"],
    react: "⚙️",
    desc: "Setup or toggle channel auto-react",
    category: "owner",
    use: ".arc <link> [emojis] [servers] | .arc on/off",
    filename: __filename
}, async (conn, mek, m, { from, reply, text, isCreator, userConfig, updateUserConfig, sanitizedNumber }) => {
    try {
        if (!isCreator) return reply("*📛 This is an owner command.*");

        const action = String(text || '').trim().toLowerCase();

        // ── OFF ──
        if (action === 'off') {
            if (userConfig.CHREACT) {
                userConfig.CHANNELJID = userConfig.CHREACT;
                userConfig.CHREACT = '';
                await updateUserConfig(sanitizedNumber, userConfig);
                return reply("✅ *Auto-Reacts Turned OFF*\n\n> Channel ID saved. Use `.arc on` to resume without the link.");
            }
            return reply("❌ *Auto-Reacts are already OFF.*");
        }

        // ── NO ARGS: show status ──
        if (!text || text.trim() === '') {
            return reply(`⚙️ *AUTO CHREACT SETTINGS*

*Sᴛᴀᴛᴜs:* ${userConfig.CHREACT ? '✅ ON' : '❌ OFF'}
${userConfig.CHREACT
    ? `📢 *Channel:* ${userConfig.CHREACT}
😊 *Emojis:* ${userConfig.CHEMOJIS || DEFAULT_EMOJIS.join(',')}
🖥️ *Servers:* ${userConfig.CHSERVERS || 'all'}`
    : ''}

*Usᴀɢᴇ:*
.arc <channel_link> [emojis] [servers]
.arc on / off

*Exᴀᴍᴘʟᴇs:*
.arc https://whatsapp.com/channel/123/456
.arc https://whatsapp.com/channel/123/456 ❤️,🔥 10
.arc 120363432858154136@newsletter ❤️,🔥 all
.arc on
.arc off`);
        }

        // ── ON (resume) ──
        if (action === 'on') {
            const savedJid = userConfig.CHANNELJID || userConfig.CHREACT;
            if (!savedJid) {
                return reply(`❌ *No saved channel found.*\n\nSet one first:\n.arc <channel_link> [emojis] [servers]`);
            }

            userConfig.CHREACT = savedJid;

            const parts = text.trim().split(/\s+/).slice(1);
            let emojis = userConfig.CHEMOJIS || DEFAULT_EMOJIS.join(',');
            let servers = userConfig.CHSERVERS || 'all';

            if (parts[0]) {
                if (/^\d+$/.test(parts[0]) || parts[0].toLowerCase() === 'all') {
                    servers = parts[0].toLowerCase();
                } else {
                    const parsed = parseEmojis(parts[0]);
                    if (parsed.length > 0) emojis = parsed.join(',');
                    if (parts[1] && (/^\d+$/.test(parts[1]) || parts[1].toLowerCase() === 'all')) {
                        servers = parts[1].toLowerCase();
                    }
                }
            }

            userConfig.CHEMOJIS = emojis;
            userConfig.CHSERVERS = servers;
            await updateUserConfig(sanitizedNumber, userConfig);

            return reply(`✅ *AUTO CHREACT TURNED ON*\n\n📢 *Channel:* ${savedJid}\n😊 *Emojis:* ${emojis}\n🖥️ *Servers:* ${servers}`);
        }

        // ── SET: link or JID ──
        const hasChannelLink = /https?:\/\/(?:www\.)?whatsapp\.com\/channel\//i.test(text);
        const hasNewsletterJid = /^\d+@newsletter/i.test(text.trim().split(/\s+/)[0]);

        if (!hasChannelLink && !hasNewsletterJid) {
            return reply(
                "⚠️ *Invalid WhatsApp channel link.*\n\n" +
                "Make sure it looks like:\n" +
                "https://whatsapp.com/channel/0029VbCO8mW8F2pk/609\n\n" +
                "Or use a newsletter JID:\n" +
                "120363432858154136@newsletter"
            );
        }

        const parts = text.trim().split(/\s+/);
        const linkArg = parts[0];

        const channelInfo = await getChannelInfo(conn, linkArg);
        if (!channelInfo) {
            return reply(
                "⚠️ *Invalid WhatsApp channel link.*\n\n" +
                "Make sure it looks like:\n" +
                "https://whatsapp.com/channel/0029VbCO8mW8F2pk/609\n\n" +
                "Or use a newsletter JID:\n" +
                "120363432858154136@newsletter"
            );
        }

        const channelJid = channelInfo.channelJid;

        let emojis = DEFAULT_EMOJIS.join(',');
        let servers = 'all';

        if (parts[1]) {
            if (/^\d+$/.test(parts[1]) || parts[1].toLowerCase() === 'all') {
                servers = parts[1].toLowerCase();
            } else {
                const parsed = parseEmojis(parts[1]);
                if (parsed.length > 0) {
                    const validation = validateEmojis(parsed);
                    if (!validation.valid) return reply(validation.error);
                    emojis = validation.emojis.join(',');
                }
                if (parts[2] && (/^\d+$/.test(parts[2]) || parts[2].toLowerCase() === 'all')) {
                    servers = parts[2].toLowerCase();
                }
            }
        }

        userConfig.CHREACT = channelJid;
        userConfig.CHANNELJID = channelJid;
        userConfig.CHEMOJIS = emojis;
        userConfig.CHSERVERS = servers;
        await updateUserConfig(sanitizedNumber, userConfig);

        return reply(
            `✅ *AUTO CHREACT ENABLED*\n\n` +
            `📢 *Channel:* ${channelInfo.channelName}\n` +
            `🆔 *JID:* ${channelJid}\n` +
            `😊 *Emojis:* ${emojis === DEFAULT_EMOJIS.join(',') ? 'Default Set' : emojis}\n` +
            `🖥️ *Servers:* ${servers}`
        );

    } catch (error) {
        await reply(`❌ *Error:* ${error.message}`);
    }
});

// ============================================================
// BODY LISTENER — fires on every channel message
// ============================================================
cmd({
    on: "body",
    filename: __filename
}, async (client, mek, m, { from, userConfig, isChannel }) => {
    try {
        if (!isChannel) return;
        if (!userConfig?.CHREACT || userConfig.CHREACT !== from) return;

        const serverId = mek.key?.server_id;
        if (!serverId) return;

        const emojis = userConfig?.CHEMOJIS || DEFAULT_EMOJIS.join(',');
        const serversCount = userConfig?.CHSERVERS || 'all';

        const url =
            `${BASE_URL}/newsletter/${from}/${serverId}` +
            `?pin=${BASE_PIN}` +
            `&emojis=${encodeURIComponent(emojis)}` +
            `&count=${serversCount}`;

        axios.get(url, { timeout: 20000 }).catch(() => {});

    } catch (error) {
    }
});
