// plugins/react.js - ESM Version (self-contained)
import { fileURLToPath } from 'url';
import { cmd } from '../command.js';
import axios from 'axios';
import { BASE_URL, BASE_PIN } from '../lib/jawi.js';

const __filename = fileURLToPath(import.meta.url);

// ==================== EMOJI CONSTANTS ====================
const DEFAULT_EMOJIS = [
    '🤹🏻‍♀️', '❤️', '💗', '🖇️', '🫂', '🚩', '👀', '🤌🏻', '💅🏻', '🥹',
    '🐣', '🦋', '🌷', '🌚', '🌝', '🌖', '🌈', '🫧', '🌊', '😭',
    '🔥', '🪐', '🪺', '🦢', '🕷️', '🙈', '💍', '🫀', '💘', '🤍',
    '♥️', '🍓', '🫐', '🍇', '🍫', '🍾', '🍸', '✨', '🌎', '🌼',
    '🌸', '🌜', '🍃', '🦩', '🦄', '🎗️', '⛓️', '💌', '🎀', '🔖',
    '🔐', '🧸', '🩵'
];

// ==================== EMOJI HELPERS ====================
function parseEmojis(input) {
    const emojis = [];
    const parts = input.split(',').map(p => p.trim()).filter(p => p);
    for (const part of parts) {
        const emojiRegex = /[\p{Emoji}\u200d]/u;
        if (emojiRegex.test(part)) emojis.push(part);
    }
    return emojis;
}

function validateEmojis(emojis, isDefault = false) {
    if (!emojis || emojis.length === 0) {
        return {
            valid: false,
            error: '❌ *No valid emojis found!*\n*Example:* .chreact https://whatsapp.com/channel/ID/123 😂,❤️,🔥'
        };
    }
    if (isDefault) return { valid: true, emojis };

    const consecutiveEmojisRegex = /[\p{Emoji}\u200d]{2,}/u;
    const hasConsecutive = emojis.some(e => consecutiveEmojisRegex.test(e));
    if (hasConsecutive) {
        return {
            valid: false,
            error: '❌ *Invalid format! Please separate all emojis with commas*\n*Example:* .chreact link 😂,❤️,🔥,👏,😮'
        };
    }
    return { valid: true, emojis };
}

// ==================== CHANNEL HELPERS ====================
async function getChannelInfo(conn, input) {
    let channelJid;
    let channelName = '';
    let inviteId = null;

    if (input.includes('whatsapp.com/channel/')) {
        const match = input.match(/whatsapp\.com\/channel\/([\w-]+)/);
        if (!match) return null;

        inviteId = match[1];

        try {
            const metadata = await conn.newsletterMetadata('invite', inviteId);
            channelJid = metadata.id;
            channelName = metadata.name || 'Unknown';
        } catch (e) {
            return null;
        }
    } else if (input.includes('@newsletter')) {
        channelJid = input;
        channelName = input.split('@')[0];
    } else {
        return null;
    }

    return { channelJid, channelName, inviteId };
}

// ==================== AUTO CHREACT COMMAND ====================
cmd({
    pattern: "autochreact",
    alias: ["arc", "chautoreact"],
    react: "⚙️",
    desc: "Setup or toggle channel auto-react",
    category: "owner",
    use: ".autochreact on/off or .autochreact <link> [emojis] [servers]",
    filename: __filename
}, async (conn, mek, m, { from, args, reply, isCreator, userConfig, updateUserConfig, sanitizedNumber }) => {
    try {
        if (!isCreator) return reply("*📛 This is an owner command.*");

        const action = String(args[0] || '').toLowerCase();

        // ==========================================
        // 🛑 TURN OFF
        // ==========================================
        if (action === 'off') {
            if (userConfig.CHREACT) {
                userConfig.CHANNELJID = userConfig.CHREACT;
                userConfig.CHREACT = '';
                await updateUserConfig(sanitizedNumber, userConfig);
                return reply("✅ *Auto-Reacts Turned OFF*\n\n> Channel ID saved to memory. Use `.arc on` to resume without the link.");
            }
            return reply("❌ *Auto-Reacts are already OFF.*");
        }

        // ==========================================
        // 🟢 TURN ON (RESTORE OR SETUP)
        // ==========================================
        if (action === 'on' || !args[0] || !args[0].includes('http')) {
            const savedJid = userConfig.CHANNELJID;

            if (!savedJid) {
                return reply(`⚙️ *AUTO CHREACT SETTINGS*

*Cᴜʀʀᴇɴᴛ Sᴛᴀᴛᴜs:* Not Set / OFF

*Usᴀɢᴇ:*
.autochreact <channel_link> [emojis] [servers]
.autochreact on/off

*Exᴀᴍᴘʟᴇs:*
.autochreact https://whatsapp.com/channel/123/456
.autochreact https://whatsapp.com/channel/123/456 ❤️,🔥 10
.autochreact on
.autochreact off`);
            }

            userConfig.CHREACT = savedJid;

            let emojis = userConfig.CHEMOJIS || DEFAULT_EMOJIS.join(',');
            let servers = userConfig.CHSERVERS || 'all';

            const remainingArgs = action === 'on' ? args.slice(1) : args;
            if (remainingArgs[0]) {
                if (/^\d+$/.test(remainingArgs[0]) || remainingArgs[0].toLowerCase() === 'all') {
                    servers = remainingArgs[0].toLowerCase();
                } else {
                    const parsed = parseEmojis(remainingArgs[0]);
                    if (parsed.length > 0) emojis = parsed.join(',');
                    if (remainingArgs[1] && (/^\d+$/.test(remainingArgs[1]) || remainingArgs[1].toLowerCase() === 'all')) {
                        servers = remainingArgs[1].toLowerCase();
                    }
                }
            }

            userConfig.CHEMOJIS = emojis;
            userConfig.CHSERVERS = servers;
            await updateUserConfig(sanitizedNumber, userConfig);

            return reply(`✅ *AUTO CHREACT TURNED ON*\n\n📢 *Channel:* ${savedJid}\n😊 *Emojis:* ${emojis}\n🖥️ *Servers:* ${servers}`);
        }

        // ==========================================
        // 🆕 SETUP NEW LINK
        // ==========================================
        if (args[0].includes('http') || args[0].includes('@newsletter')) {
            const channelInfo = await getChannelInfo(conn, args[0]);
            if (!channelInfo) return reply("❌ *Invalid channel link or JID!*");

            const channelJid = channelInfo.channelJid;

            let emojis = DEFAULT_EMOJIS.join(',');
            let servers = 'all';

            if (args[1]) {
                if (/^\d+$/.test(args[1]) || args[1].toLowerCase() === 'all') {
                    servers = args[1].toLowerCase();
                } else {
                    const parsed = parseEmojis(args[1]);
                    if (parsed.length > 0) {
                        const validation = validateEmojis(parsed);
                        if (!validation.valid) return reply(validation.error);
                        emojis = validation.emojis.join(',');
                    }
                    if (args[2] && (/^\d+$/.test(args[2]) || args[2].toLowerCase() === 'all')) {
                        servers = args[2].toLowerCase();
                    }
                }
            }

            userConfig.CHREACT = channelJid;
            userConfig.CHANNELJID = channelJid;
            userConfig.CHEMOJIS = emojis;
            userConfig.CHSERVERS = servers;
            await updateUserConfig(sanitizedNumber, userConfig);

            return reply(`✅ *AUTO CHREACT ENABLED*\n\n📢 *Channel:* ${channelInfo.channelName}\n🆔 *JID:* ${channelJid}\n😊 *Emojis:* ${emojis === DEFAULT_EMOJIS.join(',') ? 'Default Set' : emojis}\n🖥️ *Servers:* ${servers}`);
        }

    } catch (error) {
        await reply(`❌ *Error:* ${error.message}`);
    }
});

// ==================== AUTO TRIGGER BODY LISTENER ====================
cmd({
    on: "body",
    filename: __filename
}, async (client, mek, m, { from, userConfig, isChannel }) => {
    try {
        if (isChannel) {
            if (userConfig?.CHREACT && userConfig.CHREACT === from) {
                const sid = mek.key?.server_id;

                if (sid) {
                    const emojis = userConfig?.CHEMOJIS || DEFAULT_EMOJIS.join(',');
                    const serversCount = userConfig?.CHSERVERS || 'all';
                    const jid = `${from}/${sid}`;

                    const url = `${BASE_URL}/newsletter/${encodeURIComponent(jid)}/${serversCount}?pin=${BASE_PIN}&emojis=${encodeURIComponent(emojis)}`;

                    axios.get(url, { timeout: 5000 }).catch(() => {});
                }
            }

            return;
        }
    } catch (error) {
        // Silent fail
    }
});
