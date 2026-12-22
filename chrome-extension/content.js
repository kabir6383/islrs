(function() {
  // Prevent double injection
  if (document.getElementById('signbridge-pip-root')) return;

  console.log("ISLRS: Injecting Picture-in-Picture translation panel...");

  // Create UI root wrapper
  const root = document.createElement('div');
  root.id = 'signbridge-pip-root';
  document.body.appendChild(root);

  function getAssetUrl(filename) {
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL) {
      return chrome.runtime.getURL(filename);
    }
    return filename;
  }

  // Set up HTML layout with sandboxed iframe
  root.innerHTML = `
    <div class="signbridge-pip-container" id="signbridge-pip">
      <div class="signbridge-pip-header" id="signbridge-pip-header">
        <div class="signbridge-pip-logo-wrap">
          <span class="signbridge-pip-logo-icon"></span>
          <span class="signbridge-pip-logo-text">ISLRS</span>
        </div>
        <div class="signbridge-pip-badge-wrap">
          <div class="signbridge-pip-badge-live">
            <span class="signbridge-pip-badge-live-dot"></span>LIVE
          </div>
          <div class="signbridge-pip-controls">
            <button class="signbridge-pip-ctrl-btn" id="signbridge-pip-minimize-btn" title="Minimize">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="5" y1="12" x2="19" y2="12"></line></svg>
            </button>
            <button class="signbridge-pip-ctrl-btn" id="signbridge-pip-close-btn" title="Close">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
          </div>
        </div>
      </div>
      
      <div class="signbridge-pip-body" style="height: 200px; background: #000;">
        <iframe id="signbridge-pip-iframe" src="${getAssetUrl('pip.html')}" allow="camera; microphone" style="width: 100%; height: 100%; border: none; background: #000;"></iframe>
      </div>

      <div class="signbridge-pip-footer">
        <div class="signbridge-pip-toggle-group">
          <button class="signbridge-pip-toggle-btn mode-v2s" id="signbridge-btn-v2s">Voice &rarr; Sign</button>
          <button class="signbridge-pip-toggle-btn mode-s2v active" id="signbridge-btn-s2v">Sign &rarr; Voice</button>
        </div>
      </div>
    </div>
  `;

  // Get DOM elements
  const pipContainer = document.getElementById('signbridge-pip');
  const pipHeader = document.getElementById('signbridge-pip-header');
  const btnMinimize = document.getElementById('signbridge-pip-minimize-btn');
  const btnClose = document.getElementById('signbridge-pip-close-btn');

  const btnV2S = document.getElementById('signbridge-btn-v2s');
  const btnS2V = document.getElementById('signbridge-btn-s2v');
  const pipIframe = document.getElementById('signbridge-pip-iframe');

  // ---------------------------------------------------------------------------
  // Frame Capture and Iframe Transfer Pipe
  // ---------------------------------------------------------------------------
  let localVideo = null;
  const captureCanvas = document.createElement('canvas');
  const captureCtx = captureCanvas.getContext('2d');
  let captureInterval = null;

  function isMirrored(el) {
    let current = el;
    while (current && current !== document.body) {
      const style = window.getComputedStyle(current);
      const transform = style.transform || style.webkitTransform || "";
      if (transform.includes('matrix(-1') || (current.style && current.style.transform && current.style.transform.includes('scaleX(-1)'))) {
        return true;
      }
      current = current.parentElement;
    }
    return false;
  }

  function findLocalVideo() {
    const videos = Array.from(document.querySelectorAll('video'));
    
    // 1. Check for mirrored active local user streams (Google Meet / Zoom standard style)
    let video = videos.find(v => {
      if (v.readyState < 2 || v.paused) return false;
      return isMirrored(v);
    });

    // 2. Check for muted playing videos (usually user previews)
    if (!video) {
      video = videos.find(v => v.readyState >= 2 && !v.paused && v.muted);
    }

    // 3. Fallback to first playing video element on the page
    if (!video) {
      video = videos.find(v => v.readyState >= 2 && !v.paused);
    }

    if (video) {
      console.log("ISLRS: Hooked onto active video feed element on current page.");
    }
    return video;
  }

  let directWebcamStream = null;
  let directWebcamVideo = null;

  async function getDirectWebcamVideo() {
    if (directWebcamVideo && directWebcamStream) return directWebcamVideo;
    try {
      console.log("ISLRS Content Script: Requesting camera permission on current tab...");
      directWebcamStream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }
      });
      directWebcamVideo = document.createElement('video');
      directWebcamVideo.srcObject = directWebcamStream;
      directWebcamVideo.autoplay = true;
      directWebcamVideo.muted = true;
      directWebcamVideo.playsInline = true;
      await directWebcamVideo.play().catch(e => console.log("Video play notice:", e));
      console.log("ISLRS Content Script: Direct webcam stream active!");
      return directWebcamVideo;
    } catch (err) {
      console.warn("ISLRS Content Script: Camera access notice:", err.message);
      return null;
    }
  }

  function startFrameCapture() {
    if (captureInterval) return;
    console.log("ISLRS: Starting camera capture pipeline...");

    captureInterval = setInterval(async () => {
      // Only capture if panel is open and in Sign-to-Voice mode
      if (!pipContainer || getComputedStyle(pipContainer).display === 'none') return;
      if (!btnS2V.classList.contains('active')) return;

      let targetVideo = findLocalVideo();
      if (!targetVideo) {
        targetVideo = await getDirectWebcamVideo();
      }

      if (!targetVideo || targetVideo.readyState < 2 || targetVideo.paused) return;

      // Draw active frame to offscreen canvas
      captureCanvas.width = 480;
      captureCanvas.height = 360;
      
      captureCtx.save();
      captureCtx.drawImage(targetVideo, 0, 0, captureCanvas.width, captureCanvas.height);
      captureCtx.restore();

      try {
        const dataUrl = captureCanvas.toDataURL('image/jpeg', 0.6);
        if (pipIframe && pipIframe.contentWindow) {
          pipIframe.contentWindow.postMessage({
            action: 'process_frame',
            dataUrl: dataUrl
          }, '*');
        }
      } catch (err) {
        // Fail silently on frame drop
      }
    }, 100);
  }

  function stopFrameCapture() {
    if (captureInterval) {
      clearInterval(captureInterval);
      captureInterval = null;
      console.log("ISLRS: Stopped camera capture pipeline.");
    }
    if (directWebcamStream) {
      directWebcamStream.getTracks().forEach(t => t.stop());
      directWebcamStream = null;
      directWebcamVideo = null;
    }
    localVideo = null;
  }

  // ---------------------------------------------------------------------------
  // Draggable window logic
  // ---------------------------------------------------------------------------
  let isDragging = false;
  let startX, startY;
  let initialX, initialY;

  pipHeader.addEventListener('mousedown', (e) => {
    isDragging = true;
    startX = e.clientX;
    startY = e.clientY;
    const rect = pipContainer.getBoundingClientRect();
    initialX = rect.left;
    initialY = rect.top;
    
    pipContainer.style.transition = 'none';
    // Shield iframe from capturing pointer events during drag
    if (pipIframe) pipIframe.style.pointerEvents = 'none';
    e.preventDefault();
  });

  document.addEventListener('mousemove', (e) => {
    if (!isDragging) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    
    // Clamp to viewport boundaries
    const containerW = pipContainer.offsetWidth;
    const containerH = pipContainer.offsetHeight;
    const newLeft = Math.max(0, Math.min(window.innerWidth - containerW, initialX + dx));
    const newTop = Math.max(0, Math.min(window.innerHeight - containerH, initialY + dy));

    pipContainer.style.left = `${newLeft}px`;
    pipContainer.style.top = `${newTop}px`;
    pipContainer.style.right = 'auto';
    pipContainer.style.bottom = 'auto';
  });

  document.addEventListener('mouseup', () => {
    if (isDragging) {
      isDragging = false;
      // Restore iframe pointer events after drag ends
      if (pipIframe) pipIframe.style.pointerEvents = '';
      pipContainer.style.transition = 'opacity 0.2s ease, transform 0.2s ease';
    }
  });

  // Minimize / Toggle body visibility
  btnMinimize.addEventListener('click', () => {
    pipContainer.classList.toggle('minimized');
  });

  // Close extension UI
  btnClose.addEventListener('click', () => {
    pipIframe.contentWindow.postMessage({ action: 'shutdown' }, '*');
    stopFrameCapture();
    pipContainer.style.display = 'none';
  });

  // ---------------------------------------------------------------------------
  // Interface mode toggles (delegates to iframe)
  // ---------------------------------------------------------------------------
  btnV2S.addEventListener('click', () => {
    if (btnV2S.classList.contains('active')) return;
    
    btnV2S.classList.add('active');
    btnS2V.classList.remove('active');
    
    stopFrameCapture();
    pipIframe.contentWindow.postMessage({ action: 'set_mode', mode: 'v2s' }, '*');
  });

  btnS2V.addEventListener('click', () => {
    if (btnS2V.classList.contains('active')) return;
    
    btnS2V.classList.add('active');
    btnV2S.classList.remove('active');
    
    pipIframe.contentWindow.postMessage({ action: 'set_mode', mode: 's2v' }, '*');
    startFrameCapture();
  });

  // ---------------------------------------------------------------------------
  // Google Meet Chat Injection Logic
  // ---------------------------------------------------------------------------
  function injectTextIntoMeetingChat(text) {
    const meetSelectors = [
      'textarea[name="chatTextInput"]', 
      'textarea[aria-label="Send a message to everyone"]',
      'div[contenteditable="true"][aria-label="Send a message to everyone"]'
    ];
    
    let chatInput = null;
    for (const sel of meetSelectors) {
      chatInput = document.querySelector(sel);
      if (chatInput) break;
    }

    if (chatInput) {
      console.log(`ISLRS: Injecting text into meeting chat: "${text}"`);
      
      if (chatInput.tagName.toLowerCase() === 'textarea' || chatInput.tagName.toLowerCase() === 'input') {
        chatInput.value = text;
        chatInput.dispatchEvent(new Event('input', { bubbles: true }));
      } else {
        chatInput.textContent = text;
        chatInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
      
      // Auto-click the send button to broadcast
      const sendButton = document.querySelector('button[aria-label="Send message"]') || 
                         document.querySelector('button[data-tooltip="Send message"]') ||
                         chatInput.nextElementSibling;
      if (sendButton && sendButton.tagName.toLowerCase() === 'button') {
        setTimeout(() => {
          sendButton.click();
          console.log("ISLRS: Sent message automatically.");
        }, 300);
      }
      return;
    }

    // Fallback: Simulator chat injection
    const simInput = document.getElementById('chat-input-text');
    const simForm = document.getElementById('chat-input-row') || document.getElementById('chat-input-form');
    if (simInput) {
      simInput.value = text;
      simInput.dispatchEvent(new Event('input', { bubbles: true }));
      if (simForm) {
        simForm.dispatchEvent(new Event('submit', { bubbles: true }));
      }
    }
  }

  // Listen for messages from iframe sandbox
  window.addEventListener('message', (event) => {
    const data = event.data;
    if (!data) return;

    if (data.type === 'SIGNBRIDGE_GESTURE') {
      const gesture = data.label;
      console.log(`ISLRS Content Script: Gesture received from iframe: ${gesture}`);
      injectTextIntoMeetingChat(gesture);
    }
  });



  // Listen for messages from extension popup popup.js
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (message.action === 'toggle_panel') {
        const active = message.value;
        if (active) {
          pipContainer.style.display = 'block';
          if (btnV2S.classList.contains('active')) {
            pipIframe.contentWindow.postMessage({ action: 'set_mode', mode: 'v2s' }, '*');
            stopFrameCapture();
          } else {
            pipIframe.contentWindow.postMessage({ action: 'set_mode', mode: 's2v' }, '*');
            startFrameCapture();
          }
          sendResponse({ success: true, status: 'started' });
        } else {
          pipContainer.style.display = 'none';
          pipIframe.contentWindow.postMessage({ action: 'shutdown' }, '*');
          stopFrameCapture();
          sendResponse({ success: true, status: 'stopped' });
        }
      } else if (message.action === 'get_panel_status') {
        sendResponse({ active: pipContainer.style.display !== 'none' });
      }
      return true;
    });
  }

  // Start frame capture pipeline immediately on launch
  startFrameCapture();

})();
