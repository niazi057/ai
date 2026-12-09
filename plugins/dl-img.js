// ᴘᴏᴡᴇʀᴇᴅ ʙʏ ᴀʜᴍᴀᴅ ʜᴀssᴀɴ

import { cmd } from "../command.js";
import axios from "axios";
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);

// Helper function to send images
async function sendImages(conn, mek, from, query, images) {
    // Random 5 images
    const selectedImages = images
        .sort(() => 0.5 - Math.random())
        .slice(0, 5);

    for (const imageUrl of selectedImages) {
        if (!imageUrl) continue;

        await conn.sendMessage(
            from,
            {
                image: { url: imageUrl },
                caption: `*📷 Result for:* ${query}\n> *ᴘᴏᴡᴇʀᴇᴅ ʙʏ ᴀʜᴍᴀᴅ ʜᴀssᴀɴ*`
            },
            { quoted: mek }
        );

        // Delay
        await new Promise(resolve => setTimeout(resolve, 1000));
    }
}

cmd({
    pattern: "img",
    alias: ["image", "searchimg"],
    react: "🫧",
    desc: "Search and download images from Pinterest",
    category: "other",
    use: ".img <query>",
    filename: __filename
}, async (conn, mek, m, { reply, args, from }) => {
    try {
        const query = args.join(" ");

        if (!query) {
            return reply("🖼️ Please provide a search query\nExample: .img Ahmad Hassan");
        }

        await reply(`🔍 Searching for "${query}"...`);

        // New Pinterest API
        const url = `https://qadeer-xtech-apis.vercel.app/search/pinterest?q=${encodeURIComponent(query)}`;

        const response = await axios.get(url);

        // Validate response
        if (!response.data || !response.data.status || !response.data.results || !response.data.results.length) {
            return reply("❌ No images found. Try different keywords");
        }

        const results = response.data.results;

        await sendImages(conn, mek, from, query, results);

    } catch (error) {
        console.error("Image Search Error:", error);
        reply(`❌ Error: ${error.message || "Failed to fetch images"}`);
    }
});

cmd({
    pattern: "img2",
    alias: ["image2", "searchimg2"],
    react: "🫧",
    desc: "Search and download images from Pinterest",
    category: "other",
    use: ".img2 <query>",
    filename: __filename
}, async (conn, mek, m, { reply, args, from }) => {
    try {
        const query = args.join(" ");

        if (!query) {
            return reply("🖼️ Please provide a search query\nExample: .img2 AHMAD HASSAN");
        }

        await reply(`🔍 Searching for "${query}"...`);

        // New Pinterest API
        const url = `https://qadeer-xtech-apis.vercel.app/search/pinterest?q=${encodeURIComponent(query)}`;

        const response = await axios.get(url);

        // Validate response
        if (!response.data || !response.data.status || !response.data.results || !response.data.results.length) {
            return reply("❌ No images found. Try different keywords");
        }

        const results = response.data.results;

        await sendImages(conn, mek, from, query, results);

    } catch (error) {
        console.error("Image Search Error:", error);
        reply(`❌ Error: ${error.message || "Failed to fetch images"}`);
    }
});
