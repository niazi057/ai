// AHMAD-MD
import { fileURLToPath } from 'url';
import path from 'path';
import { cmd } from '../command.js';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const S_WHATSAPP_NET = '@s.whatsapp.net';
const MEX_METADATA_QUERY_ID = '6563316087068696'; // Baileys QueryIds.METADATA

// Invite code -> channel JID. Baileys ka newsletterMetadata() crash karta hai
// kyunke WhatsApp mex ka jawab binary bhejta hai — is liye mex query khud
// bhej ke jawab se ID nikalte hain (binary mein ID plain text mein hoti hai).
async function resolveChannelJid(conn, inviteId) {
    try {
        const variables = { fetch_creation_time: true, fetch_full_image: true, fetch_viewer_metadata: true, input: { key: inviteId, type: 'INVITE' } };
        const result = await conn.query({
            tag: 'iq',
            attrs: { id: conn.generateMessageTag(), type: 'get', to: S_WHATSAPP_NET, xmlns: 'w:mex' },
            content: [{ tag: 'query', attrs: { query_id: MEX_METADATA_QUERY_ID }, content: Buffer.from(JSON.stringify({ variables }), 'utf-8') }]
        });
        const child = Array.isArray(result?.content) ? result.content.find(c => c && c.tag === 'result') : null;
        if (!child || child.content == null) return null;
        const raw = Buffer.isBuffer(child.content) ? child.content.toString('latin1') : (typeof child.content === 'string' ? child.content : '');
        if (!raw) return null;
        try {
            const res = JSON.parse(raw)?.data?.xwa2_newsletter;
            if (res?.id) return res.id;
        } catch (e) {}
        const m = raw.match(/(120363\d{12})@newsletter/) || raw.match(/(120363\d{12})/);
        return m ? m[1] + '@newsletter' : null;
    } catch (e) {
        return null;
    }
}

cmd({
  pattern: "cid",
  alias: ["newsletter", "id"],
  react: "📡",
  desc: "Get WhatsApp Channel info from link",
  category: "whatsapp",
  filename: __filename
}, async (conn, mek, m, {
  from,
  args,
  q,
  reply
}) => {
  try {
    if (!q) return reply("❎ Please provide a WhatsApp Channel link.\n\n*Example:* .cinfo https://whatsapp.com/channel/123456789");

    const match = q.match(/whatsapp\.com\/channel\/([\w-]+)/);
    if (!match) return reply("⚠️ *Invalid channel link format.*\n\nMake sure it looks like:\nhttps://whatsapp.com/channel/xxxxxxxxx");

    const inviteId = match[1];

    const channelJid = await resolveChannelJid(conn, inviteId);
    if (!channelJid) return reply("❌ Channel not found or inaccessible.");

    // Sirf newsletter ID — kuch aur nahi. Na table, na naam,
    // na followers, na date, na image, na ek dot tak.
    return reply(channelJid);

  } catch (error) {
    console.error("❌ Error in .cinfo plugin:", error);
    reply("⚠️ An unexpected error occurred.");
  }
});
