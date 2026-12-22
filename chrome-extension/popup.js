// SignBridge Popup SPA Controller
const BACKEND_URL = 'http://localhost:5000/api';

document.addEventListener('DOMContentLoaded', async () => {
  // Navigation & panels
  const authPanel = document.getElementById('auth-panel');
  const dashboardPanel = document.getElementById('dashboard-panel');
  
  const tabLogin = document.getElementById('tab-login');
  const tabSignup = document.getElementById('tab-signup');
  const loginForm = document.getElementById('login-form');
  const signupForm = document.getElementById('signup-form');

  // Forms elements
  const loginEmail = document.getElementById('login-email');
  const loginPassword = document.getElementById('login-password');
  const loginError = document.getElementById('login-error');
  
  const signupUsername = document.getElementById('signup-username');
  const signupEmail = document.getElementById('signup-email');
  const signupPassword = document.getElementById('signup-password');
  const signupError = document.getElementById('signup-error');

  // Dashboard elements
  const userDisplayName = document.getElementById('user-display-name');
  const btnLogout = document.getElementById('btn-logout');
  const badgeConnection = document.getElementById('badge-connection');
  
  const toggleMeetPip = document.getElementById('toggle-meet-pip');
  const btnSosToggle = document.getElementById('btn-sos-toggle');
  const sosAudioSiren = document.getElementById('sos-audio-siren');

  // Chat elements
  const chatMessagesBox = document.getElementById('chat-messages-container');
  const chatInputForm = document.getElementById('chat-input-form');
  const chatInputText = document.getElementById('chat-input-text');
  const btnClearChat = document.getElementById('btn-clear-chat');

  // Utility to store data locally (Extension storage or localStorage fallback)
  const storage = {
    get: (key) => new Promise((resolve) => {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.get([key], (res) => resolve(res[key]));
      } else {
        resolve(localStorage.getItem(key));
      }
    }),
    set: (key, val) => new Promise((resolve) => {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ [key]: val }, resolve);
      } else {
        localStorage.setItem(key, val);
        resolve();
      }
    }),
    remove: (key) => new Promise((resolve) => {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.remove([key], resolve);
      } else {
        localStorage.removeItem(key);
        resolve();
      }
    })
  };

  // ---------------------------------------------------------------------------
  // Check Login Session
  // ---------------------------------------------------------------------------
  const token = await storage.get('user_token');
  const username = await storage.get('user_name');

  if (token && username) {
    showDashboard(username);
  } else {
    // Auto-login as Guest in offline/local mode — no backend required
    await storage.set('user_token', 'offline-demo-token');
    await storage.set('user_name', 'Guest');
    showDashboard('Guest');
  }

  function showDashboard(name) {
    authPanel.classList.remove('active');
    dashboardPanel.classList.add('active');
    userDisplayName.textContent = name;
    checkServerConnection();
    loadHistoryLogs();
    syncPipCheckboxState();
  }

  function showAuth() {
    dashboardPanel.classList.remove('active');
    authPanel.classList.add('active');
  }

  // ---------------------------------------------------------------------------
  // Tab Switch logic
  // ---------------------------------------------------------------------------
  tabLogin.addEventListener('click', () => {
    tabLogin.classList.add('active');
    tabSignup.classList.remove('active');
    loginForm.classList.add('active');
    signupForm.classList.remove('active');
  });

  tabSignup.addEventListener('click', () => {
    tabSignup.classList.add('active');
    tabLogin.classList.remove('active');
    signupForm.classList.add('active');
    loginForm.classList.remove('active');
  });

  // ---------------------------------------------------------------------------
  // Forms Submit handlers (Login / Signup)
  // ---------------------------------------------------------------------------
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    loginError.textContent = '';
    
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2000);
      const res = await fetch(`${BACKEND_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: loginEmail.value,
          password: loginPassword.value
        }),
        signal: controller.signal
      }).catch(() => null);
      clearTimeout(timeoutId);

      if (res && res.ok) {
        const data = await res.json().catch(() => ({}));
        await storage.set('user_token', data.token || 'demo-token');
        await storage.set('user_name', data.user ? data.user.username : loginEmail.value.split('@')[0]);
        showDashboard(data.user ? data.user.username : loginEmail.value.split('@')[0]);
      } else {
        // Local mode login fallback when backend is offline
        const dummyUser = loginEmail.value ? loginEmail.value.split('@')[0] : 'User';
        await storage.set('user_token', 'offline-demo-token');
        await storage.set('user_name', dummyUser);
        showDashboard(dummyUser);
      }
    } catch (err) {
      const dummyUser = loginEmail.value ? loginEmail.value.split('@')[0] : 'User';
      await storage.set('user_token', 'offline-demo-token');
      await storage.set('user_name', dummyUser);
      showDashboard(dummyUser);
    }
  });

  signupForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    signupError.textContent = '';

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2000);
      const res = await fetch(`${BACKEND_URL}/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: signupUsername.value,
          email: signupEmail.value,
          password: signupPassword.value
        }),
        signal: controller.signal
      }).catch(() => null);
      clearTimeout(timeoutId);

      if (res && res.ok) {
        const data = await res.json().catch(() => ({}));
        await storage.set('user_token', data.token || 'demo-token');
        await storage.set('user_name', signupUsername.value || 'User');
        showDashboard(signupUsername.value || 'User');
      } else {
        // Local mode signup fallback
        const name = signupUsername.value || 'User';
        await storage.set('user_token', 'offline-demo-token');
        await storage.set('user_name', name);
        showDashboard(name);
      }
    } catch (err) {
      const name = signupUsername.value || 'User';
      await storage.set('user_token', 'offline-demo-token');
      await storage.set('user_name', name);
      showDashboard(name);
    }
  });

  btnLogout.addEventListener('click', async () => {
    // Stop SOS siren and disable active sirens before logout
    if (document.body.classList.contains('sos-flash-active')) {
      document.body.classList.remove('sos-flash-active');
      stopSosSiren();
    }
    await storage.remove('user_token');
    await storage.remove('user_name');
    showAuth();
  });

  // ---------------------------------------------------------------------------
  // Check MongoDB server connection status
  // ---------------------------------------------------------------------------
  async function checkServerConnection() {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 1500);
      const res = await fetch(`${BACKEND_URL}/history`, { signal: controller.signal }).catch(() => null);
      clearTimeout(timeoutId);
      if (res && res.ok) {
        badgeConnection.textContent = 'ONLINE';
        badgeConnection.className = 'badge badge-online';
        return true;
      }
    } catch (err) {}
    badgeConnection.textContent = 'LOCAL MODE';
    badgeConnection.className = 'badge badge-offline';
    return false;
  }

  // ---------------------------------------------------------------------------
  // Load & Post Conversation Log History (MongoDB integration with local fallback)
  // ---------------------------------------------------------------------------
  async function loadHistoryLogs() {
    chatMessagesBox.innerHTML = '';
    
    let logs = null;
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 1500);
      const res = await fetch(`${BACKEND_URL}/history`, { signal: controller.signal }).catch(() => null);
      clearTimeout(timeoutId);
      if (res && res.ok) {
        logs = await res.json().catch(() => null);
      }
    } catch (err) {}

    // Fallback to local storage if server is offline
    if (!logs || !Array.isArray(logs) || logs.length === 0) {
      const localLogs = await storage.get('local_chat_history');
      if (localLogs && Array.isArray(localLogs) && localLogs.length > 0) {
        logs = localLogs;
      }
    }

    if (logs && logs.length > 0) {
      logs.slice(-50).forEach(log => {
        renderChatBubble(log.text, log.sender, log.timestamp);
      });
      scrollChatToBottom();
    } else {
      renderPlaceholderChat();
    }
  }

  function renderChatBubble(text, sender, timestamp) {
    const isSigner = sender === 'SIGNER' || sender === 'signer';
    const cleanTime = timestamp ? new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    
    const placeholder = chatMessagesBox.querySelector('.chat-placeholder');
    if (placeholder) placeholder.remove();

    const bubble = document.createElement('div');
    bubble.className = `bubble ${isSigner ? 'bubble-signer' : 'bubble-speaker'}`;
    bubble.innerHTML = `
      <span>${text.toUpperCase()}</span>
      <span class="bubble-meta">${isSigner ? 'Signer' : 'Speaker'} · ${cleanTime}</span>
    `;
    
    chatMessagesBox.appendChild(bubble);
  }

  function renderPlaceholderChat() {
    chatMessagesBox.innerHTML = `
      <div class="chat-placeholder">
        <span class="material-icons">chat_bubble_outline</span>
        <p>No conversation logs synced yet.</p>
      </div>
    `;
  }

  function scrollChatToBottom() {
    chatMessagesBox.scrollTop = chatMessagesBox.scrollHeight;
  }

  // Send custom messages to history (simulates vocal captions or hand translations)
  chatInputForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = chatInputText.value.trim();
    if (!text) return;

    const sender = 'SPEAKER';
    renderChatBubble(text, sender);
    scrollChatToBottom();
    chatInputText.value = '';

    // Save to local storage history
    const localLogs = (await storage.get('local_chat_history')) || [];
    localLogs.push({ text, sender, timestamp: new Date().toISOString() });
    await storage.set('local_chat_history', localLogs);

    // Try posting to backend database silently
    try {
      await fetch(`${BACKEND_URL}/history`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, sender })
      }).catch(() => null);
      checkServerConnection();
    } catch(err) {}
  });

  btnClearChat.addEventListener('click', () => {
    renderPlaceholderChat();
  });

  // ---------------------------------------------------------------------------
  // Active Tab Injected Panel Toggle
  // ---------------------------------------------------------------------------
  async function syncPipCheckboxState() {
    if (typeof chrome !== 'undefined' && chrome.tabs) {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab && tab.id) {
        chrome.tabs.sendMessage(tab.id, { action: 'get_panel_status' }, (response) => {
          if (chrome.runtime.lastError) {
            // Content script is not injected on this page (e.g. Chrome settings or tab load delay)
            toggleMeetPip.disabled = true;
            toggleMeetPip.checked = false;
          } else if (response) {
            toggleMeetPip.disabled = false;
            toggleMeetPip.checked = response.active;
          }
        });
      }
    } else {
      // Offline popup preview testing fallback
      toggleMeetPip.disabled = false;
    }
  }

  toggleMeetPip.addEventListener('change', async () => {
    const value = toggleMeetPip.checked;
    
    if (typeof chrome !== 'undefined' && chrome.tabs) {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab && tab.id) {
        chrome.tabs.sendMessage(tab.id, { action: 'toggle_panel', value: value }, (response) => {
          if (chrome.runtime.lastError) {
            console.warn("Could not message page. Make sure you are on a live meeting or simulator.");
            toggleMeetPip.checked = false;
          }
        });
      }
    } else {
      console.log(`Demo Mode: Toggled PiP Window panel to ${value}`);
      // Simulate dispatch event locally if run inside simulator page context
      const event = new CustomEvent('signbridge-sim-voice', {
        detail: { phrase: `Toggled extension panel to: ${value}` }
      });
      document.dispatchEvent(event);
    }
  });

  // SOS Alert via Web Audio API (no external audio file needed)
  let sosAudioCtx = null;
  let sosOscillator = null;

  function startSosSiren() {
    try {
      sosAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
      function beepCycle() {
        if (!sosAudioCtx) return;
        const osc = sosAudioCtx.createOscillator();
        const gain = sosAudioCtx.createGain();
        osc.connect(gain);
        gain.connect(sosAudioCtx.destination);
        osc.type = 'square';
        osc.frequency.setValueAtTime(880, sosAudioCtx.currentTime);
        osc.frequency.setValueAtTime(440, sosAudioCtx.currentTime + 0.3);
        gain.gain.setValueAtTime(0.3, sosAudioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, sosAudioCtx.currentTime + 0.6);
        osc.start(sosAudioCtx.currentTime);
        osc.stop(sosAudioCtx.currentTime + 0.6);
        sosOscillator = setTimeout(beepCycle, 700);
      }
      beepCycle();
    } catch(e) { console.log('Audio API notice:', e); }
  }

  function stopSosSiren() {
    if (sosOscillator) { clearTimeout(sosOscillator); sosOscillator = null; }
    if (sosAudioCtx) { sosAudioCtx.close().catch(()=>{}); sosAudioCtx = null; }
  }

  function toggleSOSAlert() {
    const active = document.body.classList.toggle('sos-flash-active');
    btnSosToggle.classList.toggle('active', active);
    
    if (active) {
      btnSosToggle.textContent = 'STOP';
      startSosSiren();
      
      // Save SOS state to logs
      try {
        fetch(`${BACKEND_URL}/history`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: 'EMERGENCY: SOS SIGNAL TRIGGERED!', sender: 'SIGNER' })
        }).catch(()=>{});
      } catch(e){}
    } else {
      btnSosToggle.textContent = 'ALERT';
      stopSosSiren();
    }
  }

  btnSosToggle.addEventListener('click', toggleSOSAlert);



  // Sync state periodically when popup remains open
  setInterval(syncPipCheckboxState, 2000);
});
