import { fileURLToPath } from 'url';
import { cmd } from '../command.js';

const __filename = fileURLToPath(import.meta.url);
const MAX_CHANNELS = 5;

function parseChannelId(link) {
    if (!link) return "";
    link = link.trim();
    if (/^[0-9]{15,}@newsletter$/.test(link)) return link.split("@")[0];
    if (/^[0-9]{15,}$/.test(link)) return link;
    return "";
}

let lastResolveError = "";

async function resolveChannelJid(conn, link) {
    lastResolveError = "";
    const direct = parseChannelId(link);
    if (direct) return direct + "@newsletter";
    const m = (link || "").match(/whatsapp\.com\/channel\/([A-Za-z0-9_-]+)/);
    if (!m) {
        lastResolveError = "link format galat hai";
        return "";
    }
    for (let i = 1; i <= 3; i++) {
        try {
            const meta = await conn.newsletterMetadata("invite", m[1]);
            const id = meta && (meta.id || meta.jid);
            if (id) return String(id).includes("@") ? String(id) : id + "@newsletter";
            lastResolveError = "channel nahi mila (metadata khali)";
        } catch (e) {
            lastResolveError = e && e.message ? e.message : String(e);
        }
        await new Promise(r => setTimeout(r, 1500 * i));
    }
    return "";
}

const OWNER_ONLY = "*📛 ᴛʜɪs ɪs ᴀɴ ᴏᴡɴᴇʀ ᴄᴏᴍᴍᴀɴᴅ.*";

cmd({
    pattern: "setchannel",
    alias: ["addchannel", "setch"],
    desc: "Apna WhatsApp channel save karein. Bot jab tak connected hai us channel ki posts par react karega.",
    category: "settings",
    react: "📢",
    filename: __filename
},
async (conn, mek, m, { reply, isRealOwner, args, updateUserConfig, userConfig, sanitizedNumber }) => {
    if (!isRealOwner) return reply(OWNER_ONLY);
    const link = (args[0] || "").trim();
    if (!link) {
        return reply("📌 *Usage:* .setchannel https://whatsapp.com/channel/XXXXXXXX");
    }
    const chJid = await resolveChannelJid(conn, link);
    if (!chJid) return reply(`❌ Channel ka ID nahi mil saka.\n*Wajah:* ${lastResolveError || "unknown"}\n\nDobara try karein, ya channel ka JID dein: .setchannel 120363XXXXXXXXXX@newsletter`);
    const oldList = Array.isArray(userConfig.MY_CHANNELS) ? userConfig.MY_CHANNELS : [];
    if (oldList.includes(chJid)) return reply("ℹ️ Ye channel pehle se save hai.");
    if (oldList.length >= MAX_CHANNELS) {
        return reply(`⚠️ Aap sirf ${MAX_CHANNELS} channels save kar sakte hain. Pehle .delchannel se hata dein.`);
    }
    userConfig.MY_CHANNELS = [...oldList, chJid];
    await updateUserConfig(sanitizedNumber, userConfig);
    try { await conn.newsletterFollow(chJid); } catch (e) {}
    await reply(`✅ *Channel save ho gaya (MongoDB mein):*\n${chJid}\n\nJab tak bot connected rahega, is channel ki har nayi post par react jata rahega. Bot disconnect hote hi react band ho jayega.`);
});

cmd({
    pattern: "mychannel",
    alias: ["mych", "chlist"],
    desc: "Apne saved channels dekhein.",
    category: "settings",
    react: "📢",
    filename: __filename
},
async (conn, mek, m, { reply, isRealOwner, userConfig }) => {
    if (!isRealOwner) return reply(OWNER_ONLY);
    const list = Array.isArray(userConfig.MY_CHANNELS) ? userConfig.MY_CHANNELS : [];
    if (!list.length) {
        return reply("❌ Koi channel save nahi hai.\n*Usage:* .setchannel <channel link>");
    }
    const emojis = Array.isArray(userConfig.CHANNEL_REACT_EMOJIS) && userConfig.CHANNEL_REACT_EMOJIS.length ? userConfig.CHANNEL_REACT_EMOJIS.join(" ") : "default";
    await reply(`📢 *Aap ke channels:*\n${list.join("\n")}\n\n❤️ *React emojis:* ${emojis}`);
});

cmd({
    pattern: "delchannel",
    alias: ["removechannel", "delch"],
    desc: "Saved channel hatayein. Link dein to sirf wahi, warna sab. React band ho jayega.",
    category: "settings",
    react: "🗑️",
    filename: __filename
},
async (conn, mek, m, { reply, isRealOwner, args, updateUserConfig, userConfig, sanitizedNumber }) => {
    if (!isRealOwner) return reply(OWNER_ONLY);
    const list = Array.isArray(userConfig.MY_CHANNELS) ? userConfig.MY_CHANNELS : [];
    if (!list.length) return reply("❌ Koi channel save nahi hai.");
    const link = (args[0] || "").trim();
    if (link) {
        const chJid = await resolveChannelJid(conn, link);
        if (!chJid || !list.includes(chJid)) return reply("❌ Ye channel aap ki list mein nahi hai.");
        userConfig.MY_CHANNELS = list.filter(j => j !== chJid);
        await updateUserConfig(sanitizedNumber, userConfig);
        return reply("✅ *Channel remove ho gaya, is par react band.*");
    }
    userConfig.MY_CHANNELS = [];
    await updateUserConfig(sanitizedNumber, userConfig);
    await reply("✅ *Saare channels remove ho gaye, react band ho gaya.*");
});

cmd({
    pattern: "setreact",
    alias: ["setchreact"],
    desc: "Channel auto react ke liye apne emojis set karein (MongoDB mein save).",
    category: "settings",
    react: "❤️",
    filename: __filename
},
async (conn, mek, m, { reply, isRealOwner, args, updateUserConfig, userConfig, sanitizedNumber }) => {
    if (!isRealOwner) return reply(OWNER_ONLY);
    if (!args.length) {
        const cur = Array.isArray(userConfig.CHANNEL_REACT_EMOJIS) && userConfig.CHANNEL_REACT_EMOJIS.length ? userConfig.CHANNEL_REACT_EMOJIS.join(" ") : "default list";
        return reply(`📢 *Current channel reacts:* ${cur}\n\n*Usage:* .setreact ❤️ 🔥 👍\n*Reset:* .setreact default`);
    }
    if (["default", "reset"].includes(args[0].toLowerCase())) {
        userConfig.CHANNEL_REACT_EMOJIS = [];
        await updateUserConfig(sanitizedNumber, userConfig);
        return reply("✅ *React emojis default par wapas.*");
    }
    const emojis = args.slice(0, 20);
    userConfig.CHANNEL_REACT_EMOJIS = emojis;
    await updateUserConfig(sanitizedNumber, userConfig);
    await reply(`✅ *Channel reacts save ho gaye:*\n${emojis.join(" ")}`);
});
