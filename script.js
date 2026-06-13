/**
 * JARVIS AI Assistant - Core Logic v3.0 (Secure Proxy Edition)
 * Features: Cloudflare Workers Proxy, Google Calendar OAuth, OpenAI Agent, Voice Interaction
 */

const CONFIG = {
    DISCOVERY_DOCS: ["https://www.googleapis.com/discovery/v1/apis/calendar/v3/rest"],
    SCOPES: "https://www.googleapis.com/auth/calendar.readonly",
    // --- IMPORTANT: Set your Cloudflare Worker URL here ---
    PROXY_URL: localStorage.getItem('proxy_url') || '', 
    OPENAI_MODEL: "gpt-4o"
};

const state = {
    gapiInited: false,
    gisInited: false,
    tokenClient: null,
    googleClientId: localStorage.getItem('google_client_id') || '',
    tasks: JSON.parse(localStorage.getItem('tasks')) || [],
    notes: JSON.parse(localStorage.getItem('notes')) || [],
    events: [],
    isBriefingDone: false
};

// --- Initialization ---

window.onload = () => {
    initClock();
    setupUI();
    gapiLoaded();
    gisLoaded();
};

function initClock() {
    const update = () => {
        const now = new Date();
        document.getElementById('clock').textContent = now.toLocaleTimeString('ja-JP', { hour12: false });
    };
    setInterval(update, 1000);
    update();
}

function setupUI() {
    document.getElementById('mic-btn').onclick = startVoiceInput;
    document.getElementById('settings-btn').onclick = () => toggleModal('settings-modal', true);
    document.getElementById('save-settings').onclick = saveSettings;
    document.getElementById('auth-google-btn').onclick = handleAuthClick;
    
    // Auto-briefing check
    if (window.location.search.includes('action=briefing')) {
        setTimeout(runFullBriefing, 2000);
    }
}

// --- Google Calendar Integration ---

function gapiLoaded() {
    gapi.load('client', async () => {
        await gapi.client.init({
            apiKey: '', 
            discoveryDocs: CONFIG.DISCOVERY_DOCS,
        });
        state.gapiInited = true;
        checkAuthStatus();
    });
}

function gisLoaded() {
    if (!state.googleClientId) return;
    state.tokenClient = google.accounts.oauth2.initTokenClient({
        client_id: state.googleClientId,
        scope: CONFIG.SCOPES,
        callback: '', 
    });
    state.gisInited = true;
}

async function handleAuthClick() {
    if (!state.googleClientId) return alert("Please set Google Client ID in settings.");
    
    state.tokenClient.callback = async (resp) => {
        if (resp.error !== undefined) throw (resp);
        localStorage.setItem('google_token', JSON.stringify(resp));
        await listUpcomingEvents();
        runFullBriefing();
    };

    if (gapi.client.getToken() === null) {
        state.tokenClient.requestAccessToken({prompt: 'consent'});
    } else {
        state.tokenClient.requestAccessToken({prompt: ''});
    }
}

async function listUpcomingEvents() {
    try {
        const response = await gapi.client.calendar.events.list({
            'calendarId': 'primary',
            'timeMin': (new Date()).toISOString(),
            'showDeleted': false,
            'singleEvents': true,
            'maxResults': 10,
            'orderBy': 'startTime',
        });
        state.events = response.result.items;
        renderEvents();
    } catch (err) {
        console.error("Calendar Error:", err);
    }
}

function renderEvents() {
    const list = document.getElementById('event-list');
    list.innerHTML = state.events.map(e => `
        <div class="item fade-in">
            <span>${e.summary}</span>
            <small>${new Date(e.start.dateTime || e.start.date).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</small>
        </div>
    `).join('') || '<div class="item">No upcoming events.</div>';
}

// --- OpenAI Agent via Proxy ---

async function runFullBriefing() {
    if (state.isBriefingDone) return;
    const contentArea = document.getElementById('ai-content');
    contentArea.innerHTML = '<span class="pulse">Analyzing data, Sir...</span>';
    
    const context = {
        time: new Date().toLocaleString('ja-JP'),
        events: state.events.map(e => ({ title: e.summary, start: e.start.dateTime || e.start.date })),
        tasks: state.tasks,
        notes: state.notes
    };

    const prompt = `
        You are JARVIS. Generate a daily briefing.
        Current Context: ${JSON.stringify(context)}
        Format: Start with "おはようございます。" (if morning). 
        Mention specific schedule, tasks, and give 1 priority recommendation.
        Keep it professional and concise.
    `;

    const briefing = await callOpenAI(prompt);
    contentArea.textContent = briefing;
    speak(briefing);
    state.isBriefingDone = true;
}

async function callOpenAI(prompt) {
    if (!CONFIG.PROXY_URL) return "Proxy URL is missing, Sir. Please configure it in settings.";
    
    try {
        const response = await fetch(CONFIG.PROXY_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                model: CONFIG.OPENAI_MODEL,
                messages: [
                    { role: "system", content: "You are JARVIS. Use Japanese." }, 
                    { role: "user", content: prompt }
                ]
            })
        });
        const data = await response.json();
        if (data.error) throw new Error(data.error);
        return data.choices[0].message.content;
    } catch (e) {
        console.error("AI Error:", e);
        return "System error in AI core proxy.";
    }
}

// --- Voice Interaction ---

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const recognition = SpeechRecognition ? new SpeechRecognition() : null;

if (recognition) {
    recognition.lang = 'ja-JP';
    recognition.onresult = (event) => {
        const text = event.results[0][0].transcript;
        processVoiceCommand(text);
    };
    recognition.onend = () => {
        document.getElementById('mic-btn').classList.remove('recording');
    };
}

function startVoiceInput() {
    if (!recognition) return alert("Speech recognition not supported.");
    const silentUtterance = new SpeechSynthesisUtterance("");
    window.speechSynthesis.speak(silentUtterance);
    recognition.start();
    document.getElementById('mic-btn').classList.add('recording');
}

async function processVoiceCommand(text) {
    const response = await callOpenAI(`User said: "${text}". 
    If they want to add a task or note, respond with JSON only: {"action": "add", "type": "task/note", "content": "..."}.
    Otherwise, respond as JARVIS.`);

    try {
        const data = JSON.parse(response);
        if (data.action === 'add') {
            if (data.type === 'task') state.tasks.push({ title: data.content, id: Date.now() });
            else state.notes.push({ content: data.content, id: Date.now() });
            localStorage.setItem(data.type === 'task' ? 'tasks' : 'notes', JSON.stringify(data.type === 'task' ? state.tasks : state.notes));
            speak(`了解しました。${data.type}に追加しました。`);
            renderTasks();
        }
    } catch (e) {
        speak(response);
    }
}

function speak(text) {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ja-JP';
    utterance.rate = 1.0;
    utterance.pitch = 0.9;
    window.speechSynthesis.speak(utterance);
}

// --- Settings & Helpers ---

function saveSettings() {
    const proxyUrl = document.getElementById('proxy-url-input').value;
    const gcid = document.getElementById('google-client-id-input').value;
    if (proxyUrl) {
        CONFIG.PROXY_URL = proxyUrl;
        localStorage.setItem('proxy_url', proxyUrl);
    }
    if (gcid) {
        state.googleClientId = gcid;
        localStorage.setItem('google_client_id', gcid);
        gisLoaded();
    }
    toggleModal('settings-modal', false);
    alert("System core reconfigured, Sir.");
}

function toggleModal(id, show) {
    document.getElementById(id).style.display = show ? 'flex' : 'none';
}

function renderTasks() {
    const list = document.getElementById('task-list');
    list.innerHTML = state.tasks.map(t => `<div class="item"><span>${t.title}</span></div>`).join('') || '<div class="item">No tasks.</div>';
}

function checkAuthStatus() {
    const token = localStorage.getItem('google_token');
    if (token) {
        gapi.client.setToken(JSON.parse(token));
        listUpcomingEvents();
    }
}
