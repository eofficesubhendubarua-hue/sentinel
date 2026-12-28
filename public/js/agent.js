// ============================================================
// SENTINEL UNIVERSAL AI AGENT
// Supports Gemini, Groq, and OpenRouter with Perplexity-style UX
// ============================================================

let currentImageBase64 = null;
let currentImageMime = null;
let chatHistory = [];
const MAX_CHAT_TURNS = 10;

const PROVIDERS = {
    gemini: {
        name: "Google Gemini",
        models: [
            { id: "gemini-2.5-flash", name: "Gemini 2.5 Flash (Fast, Multimodal)" },
            { id: "gemini-2.5-pro", name: "Gemini 2.5 Pro (Advanced)" }
        ],
        url: "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    },
    groq: {
        name: "Groq (Ultra-Fast)",
        models: [
            { id: "llama-3.3-70b-versatile", name: "Llama 3.3 70B" },
            { id: "llama-3.1-8b-instant", name: "Llama 3.1 8B" }
        ],
        url: "https://api.groq.com/openai/v1/chat/completions"
    },
    openrouter: {
        name: "OpenRouter (Free Tier)",
        models: [
            { id: "google/gemma-4-31b-it:free", name: "Google Gemma 4 31B (Free)" },
            { id: "google/gemma-4-26b-a4b-it:free", name: "Google Gemma 4 26B A4B (Free)" },
            { id: "z-ai/glm-5.3:free", name: "Z.ai GLM 5.3 (Free)" },
            { id: "nvidia/nemotron-3-ultra-550b-a55b:free", name: "NVIDIA Nemotron 3 Ultra (Free)" },
            { id: "nvidia/nemotron-3.5-super-vl:free", name: "NVIDIA Nemotron 3.5 Super VL (Free)" },
            { id: "nvidia/nemotron-3.5-lightning:free", name: "NVIDIA Nemotron 3.5 Lightning (Free)" }
        ],
        url: "https://openrouter.ai/api/v1/chat/completions"
    },
    pollinations: {
        name: "Public Web (No Key Required)",
        models: [
            { id: "pollinations-default", name: "Free Public AI (Instant)" }
        ],
        url: "https://text.pollinations.ai/"
    }
};

// Map to easily find provider by model ID
const MODEL_TO_PROVIDER = {};
Object.keys(PROVIDERS).forEach(providerKey => {
    PROVIDERS[providerKey].models.forEach(model => {
        MODEL_TO_PROVIDER[model.id] = providerKey;
    });
});

// ─── INITIALIZATION ───────────────────────────────────────

document.addEventListener("DOMContentLoaded", () => {
    initModelDropdown();
});

function initModelDropdown() {
    const select = document.getElementById("chat-model-select");
    if (!select) return;
    
    select.innerHTML = "";
    
    // Group models by provider
    Object.keys(PROVIDERS).forEach(providerKey => {
        const group = document.createElement("optgroup");
        group.label = PROVIDERS[providerKey].name;
        
        PROVIDERS[providerKey].models.forEach(model => {
            const opt = document.createElement("option");
            opt.value = model.id;
            opt.textContent = model.name;
            group.appendChild(opt);
        });
        select.appendChild(group);
    });

    // Restore last selected model
    const savedModel = localStorage.getItem("ai_active_model");
    if (savedModel && MODEL_TO_PROVIDER[savedModel]) {
        select.value = savedModel;
    }
    
    handleModelChange();
}

// ─── UI CONTROLS ──────────────────────────────────────────

function toggleAIChat() {
    const panel = document.getElementById("ai-chat-panel");
    panel.classList.toggle("active");
    if (panel.classList.contains("active")) {
        document.getElementById("ai-input").focus();
    }
}

function handleModelChange() {
    const select = document.getElementById("chat-model-select");
    if (!select) return;
    
    const modelId = select.value;
    localStorage.setItem("ai_active_model", modelId);
    
    const provider = MODEL_TO_PROVIDER[modelId];
    const attachBtn = document.getElementById("ai-attach-btn");
    
    // Toggle Image Attachment UI (Only Gemini natively supports it here right now)
    if (attachBtn) {
        if (provider === "gemini") {
            attachBtn.style.display = "flex";
        } else {
            attachBtn.style.display = "none";
            removeImage(); // clear if any
        }
    }
}

function openAISettings() {
    document.getElementById("ai-settings-modal").classList.add("active");
    
    // Load saved keys
    document.getElementById("key-gemini").value = localStorage.getItem("ai_key_gemini") || localStorage.getItem("gemini_api_key") || "";
    document.getElementById("key-groq").value = localStorage.getItem("ai_key_groq") || "";
    document.getElementById("key-openrouter").value = localStorage.getItem("ai_key_openrouter") || "";
}

function closeAISettings() {
    document.getElementById("ai-settings-modal").classList.remove("active");
}

function saveAPIKeys() {
    const keyGemini = document.getElementById("key-gemini").value.trim();
    const keyGroq = document.getElementById("key-groq").value.trim();
    const keyOpenrouter = document.getElementById("key-openrouter").value.trim();
    
    if (keyGemini) localStorage.setItem("ai_key_gemini", keyGemini);
    if (keyGroq) localStorage.setItem("ai_key_groq", keyGroq);
    if (keyOpenrouter) localStorage.setItem("ai_key_openrouter", keyOpenrouter);
    
    closeAISettings();
    addMessage("ai", "🔑 API Keys saved securely in your browser!");
}

// ─── IMAGE HANDLING ───────────────────────────────────────

function handleImageUpload(event) {
    const file = event.target.files[0];
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp|gif)$/i.test(file.type)) {
        addMessage("ai", "⚠️ Only PNG, JPEG, WebP, or GIF images are supported.");
        event.target.value = "";
        return;
    }
    if (file.size > 6 * 1024 * 1024) {
        addMessage("ai", "⚠️ Image exceeds 6 MB limit. Please choose a smaller image.");
        event.target.value = "";
        return;
    }

    const reader = new FileReader();
    reader.onload = function(e) {
        const resultStr = String(e.target.result || "");
        if (!resultStr.startsWith("data:image/")) return;
        const base64Data = resultStr.split(',')[1];
        currentImageBase64 = base64Data;
        currentImageMime = file.type;

        const previewArea = document.getElementById("image-preview-area");
        previewArea.innerHTML = "";
        const wrap = document.createElement("div");
        wrap.className = "image-preview";
        const img = document.createElement("img");
        img.src = resultStr;
        img.alt = "Attached image preview";
        const rm = document.createElement("button");
        rm.className = "remove-img";
        rm.type = "button";
        rm.textContent = "✕";
        rm.addEventListener("click", removeImage);
        wrap.appendChild(img);
        wrap.appendChild(rm);
        previewArea.appendChild(wrap);
    };
    reader.readAsDataURL(file);
}

function removeImage() {
    currentImageBase64 = null;
    currentImageMime = null;
    const previewArea = document.getElementById("image-preview-area");
    if(previewArea) previewArea.innerHTML = '';
    const fileInput = document.getElementById("ai-file-input");
    if(fileInput) fileInput.value = '';
}

// ─── CHAT LOGIC ───────────────────────────────────────────

function handleEnter(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        sendAIMessage();
    }
}

function escapeHtmlText(str) {
    if (!str) return "";
    return str
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function formatMarkdown(text) {
    const codeBlocks = [];
    // Extract fenced code blocks before escaping/line-break conversion so formatting stays intact
    const withPlaceholders = String(text ?? "").replace(/```(?:[a-zA-Z0-9_+-]+)?\n?([\s\S]*?)```/g, (_, code) => {
        const idx = codeBlocks.length;
        codeBlocks.push(`<pre><code>${escapeHtmlText(code.replace(/\n$/, ""))}</code></pre>`);
        return `@@CODEBLOCK_${idx}@@`;
    });

    let formatted = escapeHtmlText(withPlaceholders);

    // Inline code
    formatted = formatted.replace(/`([^`\n]+)`/g, '<code>$1</code>');

    // Safe clickable https/http markdown links
    formatted = formatted.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer" style="color:var(--primary,#00f0ff);text-decoration:underline">$1</a>');

    // Headings & Bold / Italic
    formatted = formatted.replace(/^###\s+(.+)$/gm, '<strong style="color:var(--primary,#00f0ff)">$1</strong>');
    formatted = formatted.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    formatted = formatted.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '<em>$1</em>');

    // Bullet lists
    formatted = formatted.replace(/^\s*[-*]\s+(.+)$/gm, '• $1');

    // Line breaks
    formatted = formatted.replace(/\n/g, '<br>');

    // Restore code blocks cleanly
    codeBlocks.forEach((html, i) => {
        formatted = formatted.replace(`@@CODEBLOCK_${i}@@`, html);
    });

    return formatted;
}

function clearAIChat() {
    chatHistory = [];
    const messagesDiv = document.getElementById("chat-messages");
    if (messagesDiv) {
        messagesDiv.innerHTML = `<div class="message ai">Conversation cleared. Ask me anything about today's live intelligence feeds, Market Mood, stocks, ETFs, or mutual funds!</div>`;
    }
}

function addMessage(role, text, imageSrc = null) {
    const messagesDiv = document.getElementById("chat-messages");
    const msgDiv = document.createElement("div");
    msgDiv.className = `message ${role}`;

    msgDiv.innerHTML = formatMarkdown(text);

    if (imageSrc && imageSrc.startsWith("data:image/")) {
        const img = document.createElement("img");
        img.src = imageSrc;
        img.alt = "Uploaded image";
        msgDiv.appendChild(img);
    }

    if (role === "ai" && text && !text.startsWith("❌") && !text.startsWith("⚠️") && !text.startsWith("⏱️")) {
        const copyBtn = document.createElement("button");
        copyBtn.type = "button";
        copyBtn.textContent = "Copy";
        copyBtn.title = "Copy response";
        copyBtn.style.cssText = "display:block;margin-top:6px;background:rgba(0,240,255,0.1);border:1px solid rgba(0,240,255,0.3);color:var(--primary,#00f0ff);font-size:10px;padding:2px 8px;border-radius:3px;cursor:pointer;";
        copyBtn.addEventListener("click", () => {
            navigator.clipboard?.writeText(text).then(() => {
                copyBtn.textContent = "Copied!";
                setTimeout(() => { copyBtn.textContent = "Copy"; }, 1500);
            }).catch(() => {});
        });
        msgDiv.appendChild(copyBtn);
    }

    messagesDiv.appendChild(msgDiv);
    messagesDiv.scrollTop = messagesDiv.scrollHeight;
}

function showTyping() {
    const messagesDiv = document.getElementById("chat-messages");
    const msgDiv = document.createElement("div");
    msgDiv.className = "message ai typing-indicator-wrap";
    msgDiv.id = "typing-indicator";
    msgDiv.innerHTML = `
        <div class="typing-indicator">
            <div class="typing-dot"></div>
            <div class="typing-dot"></div>
            <div class="typing-dot"></div>
        </div>
    `;
    messagesDiv.appendChild(msgDiv);
    messagesDiv.scrollTop = messagesDiv.scrollHeight;
}

function hideTyping() {
    const indicator = document.getElementById("typing-indicator");
    if (indicator) indicator.remove();
}

// ─── API CALL ROUTER ──────────────────────────────────────

function buildSystemContext() {
    let context = "You are Sentinel AI, a senior multi-discipline news, OSINT, cybersecurity, and quantitative equity research analyst embedded in the SENTINEL dashboard. Be concise, accurate, factual, and cite dashboard figures when relevant. Never give personalized financial advice.\n\n";

    if (window.briefingData && window.briefingData.categories) {
        context += `LATEST BRIEFING: ${window.briefingData.meta?.date || ""} ${window.briefingData.meta?.time || ""} (${window.briefingData.meta?.totalArticles || 0} articles across ${window.briefingData.meta?.totalCategories || 0} categories)\n`;
        const cats = Object.values(window.briefingData.categories).slice(0, 6);
        for (const cat of cats) {
            context += `\n[${cat.name}]\n`;
            for (const article of (cat.articles || []).slice(0, 4)) {
                context += `- ${article.title} (${article.source})\n`;
            }
        }
    }

    if (window.sentinelMarketSummary) {
        context += `\nLIVE QUANT TELEMETRY:\n${window.sentinelMarketSummary}\n`;
    }
    return context;
}

// Preload compact live Market Mood summary for AI context (zero blocking)
(async function preloadQuantContext() {
    try {
        const p = window.location.pathname;
        const base = p.startsWith('/sentinel') ? '/sentinel/' : p.substring(0, p.lastIndexOf('/') + 1);
        const res = await fetch(`${base}api/v1/market-summary.json`, { cache: 'no-store' });
        if (!res.ok) return;
        const ms = await res.json();
        const m = ms.mood || {};
        const topG = (ms.topGainers || []).slice(0, 5).map(x => `${x.s}(${x.d1 >= 0 ? '+' : ''}${x.d1}%)`).join(', ');
        const topL = (ms.topLosers || []).slice(0, 5).map(x => `${x.s}(${x.d1}%)`).join(', ');
        const topQ = (ms.topQuantScore || []).slice(0, 5).map(x => `${x.s}(Score ${x.sc})`).join(', ');
        window.sentinelMarketSummary = `Market Mood: ${m.score}/100 (${m.label}) | VIX: ${m.vix} | Nifty: ${m.nifty} (${m.nifty1d >= 0 ? '+' : ''}${m.nifty1d}%) | Adv/Dec: ${m.adv}/${m.dec} | >50DMA: ${m.pctAbove50}% | >200DMA: ${m.pctAbove200}%\nTop Gainers: ${topG}\nTop Losers: ${topL}\nTop Quant Score: ${topQ}`;
    } catch (_) {}
})();

function pushHistory(role, text) {
    if (!text) return;
    chatHistory.push({ role, text: String(text).slice(0, 2000) });
    if (chatHistory.length > MAX_CHAT_TURNS * 2) {
        chatHistory = chatHistory.slice(-MAX_CHAT_TURNS * 2);
    }
}

async function sendAIMessage() {
    const input = document.getElementById("ai-input");
    const text = input.value.trim();
    
    const select = document.getElementById("chat-model-select");
    const modelName = select.value;
    const provider = MODEL_TO_PROVIDER[modelName];
    
    // Check Firebase Auth
    if (typeof firebase !== 'undefined' && firebase.auth) {
        const user = firebase.auth().currentUser;
        if (!user) {
            addMessage("ai", `❌ **Authentication Required:** You must be logged in with Google or GitHub to use the Sentinel AI.`);
            return;
        }
    }
    
    // Check new storage key, fallback to legacy storage key for Gemini
    let apiKey = localStorage.getItem(`ai_key_${provider}`);
    if (!apiKey && provider === "gemini") {
        apiKey = localStorage.getItem("gemini_api_key");
        if (apiKey) localStorage.setItem("ai_key_gemini", apiKey); // Migrate it
    }

    if (!text && !currentImageBase64) return;
    
    if (!apiKey && provider !== "pollinations") {
        addMessage("ai", `❌ **Missing API Key:** You selected a model from **${PROVIDERS[provider].name}**, but you haven't saved a key for them. Please click the 🔑 icon to enter your key.`);
        openAISettings();
        return;
    }

    const previewSrc = currentImageBase64 ? `data:${currentImageMime};base64,${currentImageBase64}` : null;
    const payloadImageBase64 = currentImageBase64;
    const payloadImageMime = currentImageMime;

    input.value = "";
    removeImage();
    
    addMessage("user", text, previewSrc);
    showTyping();

    try {
        if (provider === "pollinations") {
            await fetchPollinations(text);
        } else if (provider === "gemini") {
            await fetchGemini(apiKey, modelName, text, payloadImageBase64, payloadImageMime);
        } else {
            await fetchOpenAICompatible(provider, apiKey, modelName, text);
        }
    } catch (error) {
        console.error("Network Error:", error);
        hideTyping();
        addMessage("ai", `❌ Network error: ${error.message}`);
    }
}

// ─── GEMINI SPECIFIC ──────────────────────────────────────
async function fetchGemini(apiKey, modelName, text, imgB64, imgMime) {
    const contents = chatHistory.slice(-10).map(h => ({
        role: h.role === "ai" ? "model" : "user",
        parts: [{ text: h.text }]
    }));
    const parts = [];

    if (text) parts.push({ text: text });
    if (imgB64) {
        parts.push({
            inline_data: { mime_type: imgMime, data: imgB64 }
        });
    }

    contents.push({ role: "user", parts: parts });

    let requestBody = {};
    if (modelName.startsWith("gemini")) {
        requestBody = {
            system_instruction: { parts: [{ text: buildSystemContext() }] },
            contents: contents,
            generationConfig: { temperature: 0.2, maxOutputTokens: 1000 }
        };
    } else {
        const firstPart = { text: buildSystemContext() + "\n\nUser Question:\n" + (text || "") };
        parts[0] = firstPart;
        requestBody = {
            contents: [{ role: "user", parts: parts }],
            generationConfig: { temperature: 0.2, maxOutputTokens: 1000 }
        };
    }

    const url = PROVIDERS.gemini.url.replace("{model}", modelName);
    const response = await fetch(url, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey
        },
        body: JSON.stringify(requestBody)
    });

    const data = await response.json();
    hideTyping();

    if (!response.ok) {
        addMessage("ai", `❌ Gemini API Error: ${data.error?.message || response.statusText}`);
        return;
    }

    const aiText = data.candidates[0]?.content?.parts[0]?.text || "I have no response.";
    pushHistory("user", text);
    pushHistory("ai", aiText);
    addMessage("ai", aiText);
}

// ─── OPENAI COMPATIBLE (GROQ / OPENROUTER) ────────────────
async function fetchOpenAICompatible(provider, apiKey, modelName, text) {
    const historyMsgs = chatHistory.slice(-10).map(h => ({
        role: h.role === "ai" ? "assistant" : "user",
        content: h.text
    }));
    const requestBody = {
        model: modelName,
        messages: [
            { role: "system", content: buildSystemContext() },
            ...historyMsgs,
            { role: "user", content: text }
        ],
        temperature: 0.2,
        max_tokens: 1200
    };

    const headers = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
    };

    if (provider === "openrouter") {
        headers['HTTP-Referer'] = window.location.href;
        headers['X-Title'] = "Sentinel Dashboard";
    }

    const url = PROVIDERS[provider].url;
    const response = await fetch(url, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(requestBody)
    });

    const data = await response.json();
    hideTyping();

    if (!response.ok) {
        const errMsg = data.error?.message || data.error || response.statusText;
        addMessage("ai", `❌ ${PROVIDERS[provider].name} API Error: ${errMsg}`);
        return;
    }

    const aiText = data.choices[0]?.message?.content || "I have no response.";
    pushHistory("user", text);
    pushHistory("ai", aiText);
    addMessage("ai", aiText);
}

// ─── POLLINATIONS (KEYLESS) ───────────────────────────────
async function fetchPollinations(text) {
    const context = buildSystemContext();
    const prompt = context + "\n\nUser Question:\n" + text;

    // Pollinations accepts raw GET requests where the URL is the prompt
    const url = PROVIDERS.pollinations.url + encodeURIComponent(prompt);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);

    try {
        const response = await fetch(url, { signal: controller.signal });
        const dataText = await response.text();
        hideTyping();

        if (!response.ok) {
            addMessage("ai", `❌ Public Web API Error (${response.status}): Try selecting a free Gemini, Groq, or OpenRouter model via the 🔑 icon.`);
            return;
        }

        addMessage("ai", dataText);
    } catch (err) {
        hideTyping();
        if (err.name === "AbortError") {
            addMessage("ai", `⏱️ Public Web AI timed out. Please try again or add a free Gemini / Groq / OpenRouter key via the 🔑 icon.`);
        } else {
            addMessage("ai", `❌ Public Web AI Error: ${err.message}`);
        }
    } finally {
        clearTimeout(timer);
    }
}
