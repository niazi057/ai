import { cmd } from "../command.js";
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);

const fetchPosts = async (conn, jid, count = 5) => {
    try {
        return await conn.newsletterFetchMessages(jid, count);
    } catch {
        return await conn.newsletterFetchMessages('jid', jid, count);
    }
};

// ================== DIAGNOSTIC: sirf 1 post par har tareeqa try karta hai ====================
// Use: channel ke andar  .ctest   (sabse nayi post delete karne ki koshish karega)
cmd({
    pattern: "ctest",
    desc: "Diagnose channel post delete (tries 1 post, reports exact error)",
    category: "channel",
    react: "🔬",
    filename: __filename
}, async (conn, mek, m, { isCreator, args, reply }) => {
    try {
        if (!isCreator) return reply('❌ Only the bot creator can use this command!');

        const jid = (m.chat && m.chat.endsWith('@newsletter'))
            ? m.chat
            : args.find(a => a.endsWith('@newsletter'));
        if (!jid) return reply('❌ Channel ke andar use karein ya JID dein.');

        let out = '🔬 *Delete Diagnostic*\n\n';

        // 1) Channel ka role
        try {
            const meta = await conn.newsletterMetadata('jid', jid);
            out += `Role: ${meta?.viewer_metadata?.role || meta?.viewer_metadata?.mute || 'unknown'}\n`;
        } catch (e) { out += `Metadata error: ${e?.message}\n`; }

        // 2) Posts ka structure
        let posts;
        try {
            posts = await fetchPosts(conn, jid, 5);
        } catch (e) {
            return reply(out + `❌ Fetch posts failed: ${e?.message}`);
        }
        if (!posts?.length) return reply(out + '❌ Koi post fetch nahi hui.');

        const p = posts[posts.length - 1];
        out += `Post keys: ${Object.keys(p).join(', ')}\n`;
        const id = p.server_id || p.id || p.key?.id;
        out += `Post id used: ${id}\n\n`;

        // 3) Alag alag tareeqe
        const tries = [
            ['sendMessage fromMe:true', () => conn.sendMessage(jid, { delete: { remoteJid: jid, fromMe: true, id } })],
            ['sendMessage fromMe:false', () => conn.sendMessage(jid, { delete: { remoteJid: jid, fromMe: false, id } })],
            ['newsletterDeleteMessage', () => conn.newsletterDeleteMessage(jid, id)],
            ['newsletterRemoveMessage', () => conn.newsletterRemoveMessage(jid, id)],
        ];

        for (const [name, fn] of tries) {
            try {
                if (typeof fn !== 'function') throw new Error('not available');
                await fn();
                out += `✅ ${name}: no error\n`;
            } catch (e) {
                out += `❌ ${name}: ${e?.message || e}\n`;
            }
        }

        out += '\nAb channel check karein ke post gayi ya nahi, aur ye poora message mujhe bhej dein.';
        await reply(out);

    } catch (err) {
        console.error(err);
        await reply('❌ Diagnostic error: ' + (err?.message || err));
    }
});
