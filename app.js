// Worker initialization for pdf.js
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.worker.min.js';

// ---- STATE ----
const state = {
    apiKey: localStorage.getItem('gemini_api_key') || '',
    chunkSize: parseInt(localStorage.getItem('rag_chunk_size')) || 1000,
    topK: parseInt(localStorage.getItem('rag_top_k')) || 4,
    overlap: parseInt(localStorage.getItem('rag_overlap')) || 50,
    showReasoning: true,
    documents: [],
    vectorStore: [],
    chatHistory: [],
    stats: {
        queries: 0,
        docs: 0,
        chunks: 0,
        timeTotalMs: 0
    }
};

// ---- DOM ELEMENTS ----
const DOM = {
    // Navigation & Tabs
    tabs: document.querySelectorAll('.nav-item'),
    panels: document.querySelectorAll('.view-panel'),
    topDocs: document.getElementById('top-docs'),
    topChunks: document.getElementById('top-chunks'),
    topQueries: document.getElementById('top-queries'),
    topTime: document.getElementById('top-time'),
    
    // Uploads & Docs
    fileInput: document.getElementById('file-input'),
    dropZone: document.getElementById('drop-zone'),
    mainDocList: document.getElementById('main-doc-list'),
    sidebarDocList: document.getElementById('sidebar-doc-list'),
    manageDocsTotal: document.getElementById('manage-docs-total'),
    manageSizeTotal: document.getElementById('manage-size-total'),
    manageChunksTotal: document.getElementById('manage-chunks-total'),
    
    // Chat
    chatInput: document.getElementById('chat-input'),
    chatHistory: document.getElementById('chat-history'),
    sendBtn: document.getElementById('send-btn'),
    
    // Dashboard
    dashQueries: document.getElementById('dash-queries'),
    dashDocs: document.getElementById('dash-docs'),
    dashChunks: document.getElementById('dash-chunks'),
    dashTime: document.getElementById('dash-time'),
    
    // Settings & Modal
    modal: document.getElementById('api-key-modal'),
    apiKeyInput: document.getElementById('api-key-input'),
    saveKeyBtn: document.getElementById('save-api-key'),
    settingsKey: document.getElementById('settings-api-key'),
    sliderChunk: document.getElementById('settings-chunk-size'),
    labelChunk: document.getElementById('chunk-size-val'),
    sliderOverlap: document.getElementById('settings-overlap'),
    labelOverlap: document.getElementById('chunk-overlap-val'),
    sliderTopK: document.getElementById('settings-top-k'),
    labelTopK: document.getElementById('topk-val'),
    updateSettingsBtn: document.getElementById('update-settings'),
    saveMsg: document.getElementById('settings-save-msg'),
    toggleReasoning: document.getElementById('toggle-reasoning'),
    toggleRewrite: document.getElementById('toggle-autorewrite'),
    btnPipeReset: document.getElementById('btn-pipeline-reset'),
    btnPipeRun: document.getElementById('btn-pipeline-run'),
    docSearchInput: document.getElementById('doc-search-input'),
    chatMicBtn: document.getElementById('chat-mic-btn')
};

// ---- INITIALIZATION ----
function init() {
    if (state.apiKey) {
        DOM.modal.classList.remove('show');
        DOM.settingsKey.value = state.apiKey;
    }
    
    // Set Slider Defaults
    DOM.sliderChunk.value = state.chunkSize;
    DOM.labelChunk.innerText = state.chunkSize;
    DOM.sliderOverlap.value = state.overlap;
    DOM.labelOverlap.innerText = state.overlap;
    DOM.sliderTopK.value = state.topK;
    DOM.labelTopK.innerText = state.topK;

    // Events - UI Nav
    DOM.tabs.forEach(tab => {
        tab.addEventListener('click', (e) => switchTab(e.currentTarget));
    });

    // Events - Settings
    DOM.saveKeyBtn.addEventListener('click', () => {
        if (DOM.apiKeyInput.value.trim()) {
            state.apiKey = DOM.apiKeyInput.value.trim();
            localStorage.setItem('gemini_api_key', state.apiKey);
            DOM.settingsKey.value = state.apiKey;
            DOM.modal.classList.remove('show');
        }
    });

    [DOM.sliderChunk, DOM.sliderOverlap, DOM.sliderTopK].forEach(slider => {
        slider.addEventListener('input', (e) => {
            const val = e.target.value;
            if(e.target === DOM.sliderChunk) DOM.labelChunk.innerText = val;
            if(e.target === DOM.sliderOverlap) DOM.labelOverlap.innerText = val;
            if(e.target === DOM.sliderTopK) DOM.labelTopK.innerText = val;
        });
    });

    DOM.updateSettingsBtn.addEventListener('click', saveSettings);

    // Events - File Upload
    DOM.fileInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) processFiles(e.target.files);
    });
    // Drag & Drop
    DOM.dropZone.addEventListener('dragover', (e) => { e.preventDefault(); DOM.dropZone.style.borderColor = 'var(--primary)'; });
    DOM.dropZone.addEventListener('dragleave', (e) => { e.preventDefault(); DOM.dropZone.style.borderColor = 'var(--border-color)'; });
    DOM.dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        DOM.dropZone.style.borderColor = 'var(--border-color)';
        if (e.dataTransfer.files.length) {
            // Because label triggers input inherently, we assign files to input to sync state
            DOM.fileInput.files = e.dataTransfer.files;
            processFiles(e.dataTransfer.files);
        }
    });

    // Events - Chat
    DOM.sendBtn.addEventListener('click', handleChatSubmit);
    DOM.chatInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') handleChatSubmit();
    });

    // Cosmetic Pill Listeners
    document.querySelectorAll('.pill').forEach(pill => {
        pill.addEventListener('click', (e) => {
            document.querySelectorAll('.pill').forEach(p => p.classList.remove('active'));
            e.currentTarget.classList.add('active');
        });
    });

    // New Interactive Logic Binding
    DOM.chatMicBtn.addEventListener('click', handleMicInput);
    DOM.docSearchInput.addEventListener('input', handleDocSearch);
    DOM.toggleReasoning.addEventListener('change', (e) => state.showReasoning = e.target.checked);
    DOM.toggleRewrite.addEventListener('change', (e) => state.showReasoning = e.target.checked);
    DOM.btnPipeRun.addEventListener('click', runPipelineSimulation);
    DOM.btnPipeReset.addEventListener('click', resetPipelineSimulation);
}

function switchTab(clickedTab) {
    if (clickedTab.hasAttribute('onclick')) return; // skip inline handlers
    DOM.tabs.forEach(t => t.classList.remove('active'));
    clickedTab.classList.add('active');
    
    const targetPanelId = clickedTab.getAttribute('data-tab');
    DOM.panels.forEach(p => {
        if(p.id === targetPanelId) p.classList.add('active');
        else p.classList.remove('active');
    });
}

function saveSettings() {
    state.apiKey = DOM.settingsKey.value.trim();
    state.chunkSize = parseInt(DOM.sliderChunk.value);
    state.overlap = parseInt(DOM.sliderOverlap.value);
    state.topK = parseInt(DOM.sliderTopK.value);
    
    localStorage.setItem('gemini_api_key', state.apiKey);
    localStorage.setItem('rag_chunk_size', state.chunkSize);
    localStorage.setItem('rag_overlap', state.overlap);
    localStorage.setItem('rag_top_k', state.topK);
    
    DOM.saveMsg.style.display = 'inline-block';
    setTimeout(() => DOM.saveMsg.style.display = 'none', 2000);
}

// ---- METRICS UPDATING ----
function updateMetrics() {
    // Top Nav
    DOM.topDocs.innerText = state.stats.docs;
    DOM.topChunks.innerText = state.stats.chunks;
    DOM.topQueries.innerText = state.stats.queries;
    
    const avgSecs = state.stats.queries === 0 ? "0.0s" : ((state.stats.timeTotalMs / state.stats.queries) / 1000).toFixed(1) + "s";
    DOM.topTime.innerText = avgSecs;

    // Dashboard
    DOM.dashQueries.innerText = state.stats.queries;
    DOM.dashDocs.innerText = state.stats.docs;
    DOM.dashChunks.innerText = state.stats.chunks;
    DOM.dashTime.innerText = avgSecs;

    // Documents Manage List totals
    let sMb = 0;
    state.documents.forEach(d => sMb += parseFloat(d.size));
    DOM.manageDocsTotal.innerText = state.stats.docs;
    DOM.manageChunksTotal.innerText = state.stats.chunks;
    DOM.manageSizeTotal.innerText = sMb.toFixed(2) + " MB";
}

// ---- DOCUMENT PROCESSING ----
async function processFiles(files) {
    if (!state.apiKey) {
        alert("Enter your Gemini API key in Settings first.");
        return;
    }

    for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (file.type !== "application/pdf" && file.type !== "text/plain") continue;
        
        try {
            // 1. Alert UI parsing start
            appendDocToLists(file.name, (file.size / 1024 / 1024).toFixed(2), false);

            let text = "";
            if(file.type === "application/pdf") {
                text = await extractTextFromPDF(file);
            } else {
                text = await file.text();
            }

            // 2. Chunk text
            const chunks = chunkText(text, state.chunkSize, state.overlap);
            
            // 3. Vectorize and Store
            const addedNum = await generateAndStoreEmbeddings(chunks, file.name);

            // 4. Update memory state
            state.documents.push({ name: file.name, size: (file.size / 1024 / 1024).toFixed(2), numChunks: addedNum });
            state.stats.docs++;
            state.stats.chunks += addedNum;
            
            updateMetrics();
            markDocComplete(file.name);

        } catch(e) {
            console.error(e);
            let errMsg = "API key may be invalid or quota exceeded.";
            try {
                const apiErr = JSON.parse(e.message);
                if(apiErr.error && apiErr.error.message) {
                    errMsg = apiErr.error.message;
                }
            } catch(jsonErr) {}
            alert(`Error indexing ${file.name}: ${errMsg}`);
        }
    }
}

async function extractTextFromPDF(file) {
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    let fullText = '';
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
        const page = await pdf.getPage(pageNum);
        const content = await page.getTextContent();
        fullText += content.items.map(item => item.str).join(' ') + '\n';
    }
    return fullText;
}

function chunkText(text, size, overlapSize) {
    const words = text.split(/\s+/);
    const chunks = [];
    let currentChunk = [];
    let currentLength = 0;

    for (const word of words) {
        if (currentLength + word.length > size && currentChunk.length > 0) {
            chunks.push(currentChunk.join(' '));
            const overlap = currentChunk.slice(-overlapSize);
            currentChunk = [...overlap, word];
            currentLength = currentChunk.join(' ').length;
        } else {
            currentChunk.push(word);
            currentLength += word.length + 1;
        }
    }
    if (currentChunk.length > 0) chunks.push(currentChunk.join(' '));
    return chunks;
}

// ---- API INTEGRATION ----
async function generateAndStoreEmbeddings(chunks, docName) {
    let successCount = 0;
    const batchSize = 5;
    
    for (let i = 0; i < chunks.length; i += batchSize) {
        const batchChunks = chunks.slice(i, i + batchSize);
        const promises = batchChunks.map(async (chunk) => {
            const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent?key=${state.apiKey}`;
            const res = await fetch(url, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    model: "models/gemini-embedding-001",
                    content: { parts: [{ text: chunk }] }
                })
            });
            if (!res.ok) throw new Error(await res.text());
            const data = await res.json();
            return { text: chunk, embedding: data.embedding.values };
        });

        const results = await Promise.all(promises);
        results.forEach((res) => {
            state.vectorStore.push({ text: res.text, embedding: res.embedding, docName });
            successCount++;
        });
    }
    return successCount;
}

function cosineSimilarity(vecA, vecB) {
    let dotProduct = 0; let normA = 0; let normB = 0;
    for (let i = 0; i < vecA.length; i++) {
        dotProduct += vecA[i] * vecB[i];
        normA += vecA[i] * vecA[i];
        normB += vecB[i] * vecB[i];
    }
    return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

async function retrieveSimilarChunks(query) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent?key=${state.apiKey}`;
    const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            model: "models/gemini-embedding-001",
            content: { parts: [{ text: query }] }
        })
    });
    if (!res.ok) throw new Error("Query embedding failed");
    const data = await res.json();
    const queryEmbedding = data.embedding.values;

    const scoredChunks = state.vectorStore.map(item => ({
        ...item,
        score: cosineSimilarity(queryEmbedding, item.embedding)
    }));
    scoredChunks.sort((a, b) => b.score - a.score);
    return scoredChunks.slice(0, state.topK);
}

// ---- CHAT FLOW ----
async function handleChatSubmit() {
    const query = DOM.chatInput.value.trim();
    if(!query || !state.apiKey) return;

    if(state.vectorStore.length === 0) {
        addMessage('system', "Please upload a document to build the knowledge base first.", true);
        return;
    }

    DOM.chatInput.value = '';
    addMessage('user', query);

    const startTime = Date.now();
    const thinkId = addMessage('system', "Reasoning: Extracting chunks from vector store...", false, true);
    if (!state.showReasoning) {
        document.getElementById(thinkId).style.display = 'none';
    }

    try {
        const contexts = await retrieveSimilarChunks(query);
        let ctxString = "CONTEXT DOCUMENTS:\n";
        contexts.forEach(c => ctxString += `[Source: ${c.docName}] ${c.text}\n\n`);

        state.chatHistory.push({ role: 'user', parts: [{ text: `CONTEXT:\n${ctxString}\n\nQUERY: ${query}` }] });

        const systemInstruction = "You are the Adaptive RAG Agent. Use only the provided CONTEXT to answer. Write cleanly using markdown. Start your answer by confirming what documents were referenced.";
        
        const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${state.apiKey}`;
        const res = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                system_instruction: { parts: [{ text: systemInstruction }] },
                contents: state.chatHistory
            })
        });

        if (!res.ok) throw new Error(await res.text());
        const data = await res.json();
        const reply = data.candidates[0].content.parts[0].text;

        state.chatHistory.push({ role: 'model', parts: [{ text: reply }] });

        // Cleanup thinking msg, post real msg
        document.getElementById(thinkId).remove();
        addMessage('system', reply, true, false, contexts);

        // Update stats
        state.stats.queries++;
        state.stats.timeTotalMs += (Date.now() - startTime);
        updateMetrics();

    } catch (e) {
        console.error(e);
        document.getElementById(thinkId).remove();
        let errMsg = "Error occurred during generation. Check console.";
        try {
            const apiErr = JSON.parse(e.message);
            if(apiErr.error && apiErr.error.message) {
                errMsg = "API Error: " + apiErr.error.message;
            }
        } catch(jsonErr) {}
        addMessage('system', errMsg, true);
    }
}

// ---- UI LIST HELPERS ----
function appendDocToLists(name, sizeStr, ready) {
    const safeId = name.replace(/[^a-zA-Z0-9]/g, '-');
    
    // Sidebar
    const sbHtml = `
        <div class="doc-file" id="sb-${safeId}">
            <i class="ri-file-pdf-fill"></i> ${name}
            ${ready ? '<i class="ri-check-line"></i>' : '<i class="ri-loader-4-line ri-spin" style="margin-left:auto;"></i>'}
        </div>`;
    DOM.sidebarDocList.insertAdjacentHTML('beforeend', sbHtml);

    // Main layout
    const mainHtml = `
        <div class="manager-item" id="main-${safeId}">
            <div class="manager-left">
                <i class="ri-file-pdf-fill"></i>
                <div style="display:flex; flex-direction:column;">
                    <strong>${name}</strong>
                    <span style="color:var(--text-muted); font-size:0.75rem;">${sizeStr} MB</span>
                </div>
            </div>
            <div class="manager-right">
                ${ready ? '<span class="status-pip"><i class="ri-check-line"></i> Indexed</span>' : '<span class="status-pip" style="color:var(--warning); border-color:rgba(245,158,11,0.3)"><i class="ri-loader-4-line ri-spin"></i> Processing</span>'}
                <i class="ri-delete-bin-line delete-icon"></i>
            </div>
        </div>`;
    if(state.documents.length === 0) DOM.mainDocList.innerHTML = '';
    DOM.mainDocList.insertAdjacentHTML('beforeend', mainHtml);
}

function markDocComplete(name) {
    const safeId = name.replace(/[^a-zA-Z0-9]/g, '-');
    const sb = document.getElementById(`sb-${safeId}`);
    if (sb) {
        sb.querySelector('.ri-loader-4-line').remove();
        sb.insertAdjacentHTML('beforeend', '<i class="ri-check-line"></i>');
    }
    const mainItem = document.getElementById(`main-${safeId}`);
    if(mainItem) {
        const pip = mainItem.querySelector('.status-pip');
        pip.style.color = 'var(--success)';
        pip.style.borderColor = 'rgba(16,185,129,0.3)';
        pip.innerHTML = '<i class="ri-check-line"></i> Indexed';
    }
}

function addMessage(type, content, useMarkdown = false, isReasoning = false, contextRefs = null) {
    const isUser = type === 'user';
    const id = 'msg-' + Date.now();
    
    let html = `<div class="chat-msg ${isUser ? 'user' : ''}" id="${id}">
        <div class="msg-avatar"><i class="ri-${isUser ? 'user-3-line' : 'braces-line'}"></i></div>
        <div style="flex:1;">`;
    
    if(!isUser && !isReasoning) {
        html += `<div class="msg-title">Adaptive RAG System</div>`;
    }

    if (isReasoning) {
        html += `<div class="reasoning-box"><i class="ri-loader-4-line ri-spin"></i> ${content}</div>`;
    } else {
        html += `<div class="msg-bubble">${useMarkdown ? marked.parse(content) : content}</div>`;
    }
    html += `</div></div>`;
    
    DOM.chatHistory.insertAdjacentHTML('beforeend', html);
    DOM.chatHistory.scrollTop = DOM.chatHistory.scrollHeight;
    return id;
}

// ---- NEW INTERACTIVE LOGIC ----
function handleMicInput() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
        alert("Your browser does not support the Web Speech API.");
        return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    DOM.chatMicBtn.style.color = 'red';

    recognition.onresult = (e) => {
        DOM.chatInput.value = e.results[0][0].transcript;
        DOM.chatMicBtn.style.color = '';
    };
    recognition.onerror = () => DOM.chatMicBtn.style.color = '';
    recognition.onend = () => DOM.chatMicBtn.style.color = '';
    recognition.start();
}

function handleDocSearch(e) {
    const query = e.target.value.toLowerCase();
    const items = DOM.mainDocList.querySelectorAll('.manager-item');
    items.forEach(item => {
        const text = item.querySelector('strong').innerText.toLowerCase();
        item.style.display = text.includes(query) ? 'flex' : 'none';
    });
}

function deleteDocument(docName) {
    const beforeLen = state.vectorStore.length;
    state.vectorStore = state.vectorStore.filter(c => c.docName !== docName);
    const removedChunks = beforeLen - state.vectorStore.length;
    
    const docIdx = state.documents.findIndex(d => d.name === docName);
    if(docIdx > -1) {
        state.documents.splice(docIdx, 1);
        state.stats.docs--;
        state.stats.chunks -= removedChunks;
    }
    
    const safeId = docName.replace(/[^a-zA-Z0-9]/g, '-');
    document.getElementById(`sb-${safeId}`)?.remove();
    document.getElementById(`main-${safeId}`)?.remove();
    
    updateMetrics();
}

document.addEventListener('click', (e) => {
    if(e.target.classList.contains('delete-icon')) {
        const docName = e.target.closest('.manager-item').querySelector('strong').innerText;
        deleteDocument(docName);
    }
});

function resetPipelineSimulation() {
    document.querySelectorAll('.node-box').forEach(n => n.classList.remove('active'));
    document.querySelector('.progress-track').innerText = '0%';
    document.querySelector('.pipeline-log').innerHTML = '<h4>Execution Log</h4><p>Ready for run...</p>';
}

function runPipelineSimulation() {
    resetPipelineSimulation();
    const nodes = document.querySelectorAll('.node-box');
    const log = document.querySelector('.pipeline-log');
    const logs = [
        "Starting vector similarity search (k=4)...",
        "Grading retrieved chunks threshold...",
        "Query fine-tuning bypassed (high relevance)...",
        "LLM Generation completed."
    ];
    let i = 0;
    const interval = setInterval(() => {
        if(i > 0) nodes[i-1].classList.remove('active');
        if(i < nodes.length) {
            nodes[i].style.background = 'var(--primary)';
            nodes[i].style.color = '#fff';
            setTimeout(() => {
                nodes[i].style.background = '';
                nodes[i].style.color = '';
            }, 600);
            
            log.innerHTML += `<p style="margin:5px 0;">> ${logs[i]}</p>`;
            document.querySelector('.progress-track').innerText = `${Math.round(((i+1)/4)*100)}%`;
            i++;
        } else {
            clearInterval(interval);
        }
    }, 800);
}

window.addEventListener('DOMContentLoaded', init);
