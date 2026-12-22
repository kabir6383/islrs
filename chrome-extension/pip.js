(function() {
  // On-screen debug logger for visual telemetry
  window.addEventListener('error', (event) => {
    const debugDiv = document.getElementById('s2v-captions');
    if (debugDiv) {
      debugDiv.innerHTML = `<span style="color:#ef4444; font-weight:bold;">RUNTIME ERROR:</span><br>${event.message} at ${event.filename}:${event.lineno}`;
    }
  });

  window.addEventListener('unhandledrejection', (event) => {
    const debugDiv = document.getElementById('s2v-captions');
    if (debugDiv) {
      debugDiv.innerHTML = `<span style="color:#ef4444; font-weight:bold;">UNHANDLED PROMISE:</span><br>${event.reason}`;
    }
  });

  // -----------------------------------------------------------------------
  // Early XHR interceptor — redirect MediaPipe asset XHRs to blob URLs
  // (runs before MediaPipe hands.js executes, using blobUrlCache populated later)
  // -----------------------------------------------------------------------
  const _XHRopen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function(method, url, ...rest) {
    if (typeof url === 'string') {
      const rawName = url.split('/').pop().split('?')[0];
      const key = 'libs/' + rawName;
      // blobUrlCache is populated later; access via closure once available
      if (window._islrsBlobCache && window._islrsBlobCache[key]) {
        console.log('ISLRS XHR interceptor: redirecting', rawName, '-> blob URL');
        url = window._islrsBlobCache[key].blobUrl;
      }
    }
    return _XHRopen.call(this, method, url, ...rest);
  };

  const panelV2S = document.getElementById('panel-v2s');
  const panelS2V = document.getElementById('panel-s2v');
  
  const mediaVideo = document.getElementById('signbridge-media-video');
  const mediaImage = document.getElementById('signbridge-media-image');
  const v2sCaptions = document.getElementById('v2s-captions');
  const s2vCaptions = document.getElementById('s2v-captions');

  const camCanvas = document.getElementById('signbridge-camera-canvas');
  const camStatus = document.getElementById('camera-status');
  const ctx = camCanvas.getContext('2d');

  let isCameraActive = false;
  let mpHands = null;
  let mpInitializing = false;
  let mpReady = false;

  const scraperImg = new Image();
  let lastProcessedTime = 0;
  let frameCount = 0;
  let sendCount = 0;
  let resultCount = 0;
  let lastError = '';

  // On-screen diagnostic ticker
  setInterval(() => {
    if (isCameraActive) {
      camStatus.innerText = `F:${frameCount} S:${sendCount} R:${resultCount} ${mpReady ? 'READY' : mpInitializing ? 'LOADING' : 'IDLE'}`;
      if (lastError) {
        s2vCaptions.innerHTML = `<span style="color:#ef4444;font-weight:bold;">ERROR:</span> ${lastError}`;
      }
    }
  }, 1000);

  const directVideo = document.getElementById('signbridge-camera-video');
  let directStream = null;
  let useDirectWebcam = false;
  let directFrameLoop = null;

  async function startDirectWebcam() {
    if (directStream) return;
    try {
      console.log("ISLRS: Activating direct camera feed inside PiP overlay...");
      directStream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }
      });
      if (directVideo) {
        directVideo.srcObject = directStream;
        directVideo.classList.add('active');
        directVideo.style.display = 'block';
        await directVideo.play().catch(e => console.log("Video play notice:", e));
      }
      useDirectWebcam = true;
      console.log("ISLRS: Direct camera feed active!");

      if (!directFrameLoop) {
        directFrameLoop = setInterval(async () => {
          if (!isCameraActive || !useDirectWebcam || !directVideo) return;
          if (directVideo.readyState < 2 || directVideo.paused) return;

          if (camCanvas.width !== directVideo.videoWidth && directVideo.videoWidth > 0) {
            camCanvas.width = directVideo.videoWidth;
            camCanvas.height = directVideo.videoHeight;
          }

          // Always render video frame onto canvas instantly
          ctx.drawImage(directVideo, 0, 0, camCanvas.width, camCanvas.height);

          if (!mpReady) return;

          const now = Date.now();
          if (now - lastProcessedTime < 150) return;
          lastProcessedTime = now;

          frameCount++;
          try {
            sendCount++;
            await mpHands.send({ image: camCanvas });
          } catch (e) {
            console.error("ISLRS direct frame error:", e);
          }
        }, 60);
      }
    } catch (err) {
      console.warn("ISLRS: Direct camera access notice:", err.message);
    }
  }

  function stopDirectWebcam() {
    useDirectWebcam = false;
    if (directFrameLoop) {
      clearInterval(directFrameLoop);
      directFrameLoop = null;
    }
    if (directStream) {
      directStream.getTracks().forEach(t => t.stop());
      directStream = null;
    }
    if (directVideo) {
      directVideo.srcObject = null;
      directVideo.classList.remove('active');
      directVideo.style.display = 'none';
    }
  }

  scraperImg.onload = async () => {
    // If scraped frames from host page arrive, stop direct webcam to save CPU
    if (useDirectWebcam) {
      stopDirectWebcam();
    }

    frameCount++;
    if (!isCameraActive) return;
    
    // If mpHands hasn't finished initializing yet, skip frame processing
    if (!mpReady) return;
    
    const now = Date.now();
    // Time gate: limit processing to at most 1 frame per 150ms (~7 FPS)
    if (now - lastProcessedTime < 150) return;
    lastProcessedTime = now;

    try {
      if (camCanvas.width !== scraperImg.width) {
        camCanvas.width = scraperImg.width;
        camCanvas.height = scraperImg.height;
      }

      // Draw active frame onto visible overlay background
      ctx.drawImage(scraperImg, 0, 0, camCanvas.width, camCanvas.height);

      sendCount++;
      // Execute hand tracking using the active DOM-attached canvas element
      await mpHands.send({ image: camCanvas });
    } catch (e) {
      console.error("ISLRS: MediaPipe inference error:", e);
      lastError = (e.message || String(e)).substring(0, 120);
      const errMsg = e.message || String(e);
      if (errMsg.includes("context invalidated") || errMsg.includes("Extension context invalidated")) {
        camStatus.innerText = "INIT_ERROR";
        s2vCaptions.innerHTML = `<span style="color:#ef4444; font-weight:bold;">EXTENSION RELOADED:</span><br>Please refresh/reload this Google Meet tab to continue!`;
        stopSignToVoice();
      }
    }
  };

  // ---------------------------------------------------------------------------
  // Sign Media Resources Mapping
  // ---------------------------------------------------------------------------
  const SIGN_RESOURCES = {
    'good': { type: 'video', file: 'sign_good.mp4' },
    'morning': { type: 'video', file: 'sign_morning.mp4' },
    'how are you': { type: 'image', file: 'sign_how_are_you.png' },
    'agree': { type: 'image', file: 'sign_agree.jpg' },
    'from': { type: 'image', file: 'sign_from.jpg' },
    'specific': { type: 'image', file: 'sign_specific.jpg' },
    'you': { type: 'image', file: 'sign_you.jpg' }
  };

  function getAssetUrl(filename) {
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL) {
      return chrome.runtime.getURL(`assets/${filename}`);
    }
    return `assets/${filename}`;
  }

  function displaySignMedia(word) {
    const key = word.toLowerCase().trim();
    const resource = SIGN_RESOURCES[key];

    // Hide both elements initially
    mediaVideo.classList.remove('active');
    mediaImage.classList.remove('active');
    mediaVideo.pause();

    if (resource) {
      const url = getAssetUrl(resource.file);
      if (resource.type === 'video') {
        mediaVideo.src = url;
        mediaVideo.muted = true;
        mediaVideo.playsInline = true;
        mediaVideo.classList.add('active');
        const playPromise = mediaVideo.play();
        if (playPromise && playPromise.catch) {
          playPromise.catch(e => {
            console.log("ISLRS: Autoplay notice:", e.message);
          });
        }
      } else {
        mediaImage.src = url;
        mediaImage.classList.add('active');
      }
      return true;
    }
    return false;
  }

  // ---------------------------------------------------------------------------
  // Voice -> Sign Engine: Web Speech API
  // ---------------------------------------------------------------------------
  let recognition = null;
  let isListening = false;

  function initSpeechRecognition() {
    if (recognition) return;

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      v2sCaptions.textContent = "Error: Speech recognition not supported in this browser.";
      return;
    }

    recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    recognition.onresult = (event) => {
      let interim = '';
      let final = '';
      
      for (let i = event.resultIndex; i < event.results.length; ++i) {
        const text = event.results[i][0].transcript.toLowerCase();
        if (event.results[i].isFinal) {
          final += text + ' ';
          // Check for keyword matches in final transcript
          Object.keys(SIGN_RESOURCES).forEach(keyword => {
            if (text.includes(keyword)) {
              displaySignMedia(keyword);
              v2sCaptions.innerHTML = `<strong>Sign Found:</strong> "${keyword.toUpperCase()}"<br><span style="color:#bbb;">${event.results[i][0].transcript}</span>`;
            }
          });
        } else {
          interim += text;
        }
      }

      if (interim && !final) {
        v2sCaptions.textContent = interim;
        Object.keys(SIGN_RESOURCES).forEach(keyword => {
          if (interim.includes(keyword)) {
            displaySignMedia(keyword);
          }
        });
      }
    };

    recognition.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') {
        // Routine silent timeout or manual stop, ignore
        return;
      }
      if (e.error === 'not-allowed') {
        v2sCaptions.textContent = "Mic permission denied. Please grant microphone access.";
      } else if (e.error === 'network') {
        v2sCaptions.textContent = "Speech recognition network paused. Will reconnect automatically...";
      } else {
        console.log("ISLRS Speech recognition notice:", e.error);
      }
    };

    recognition.onend = () => {
      if (isListening) {
        setTimeout(() => {
          if (isListening) {
            try { recognition.start(); } catch (e) {}
          }
        }, 1000);
      }
    };
  }

  function startVoiceToSign() {
    isListening = true;
    initSpeechRecognition();
    if (recognition) {
      try {
        recognition.start();
        v2sCaptions.textContent = "Listening to voice...";
      } catch (e) {}
    }
  }

  function stopVoiceToSign() {
    isListening = false;
    if (recognition) {
      try { recognition.stop(); } catch(e) {}
    }
    mediaVideo.pause();
    mediaVideo.classList.remove('active');
    mediaImage.classList.remove('active');
  }

  // ---------------------------------------------------------------------------
  // Sign -> Voice Engine: Drawing Landmarks & MLP Classification
  // ---------------------------------------------------------------------------
  function drawHandSkeleton(landmarks) {
    ctx.fillStyle = '#FFFFFF';
    for (let pt of landmarks) {
      const x = pt.x * camCanvas.width;
      const y = pt.y * camCanvas.height;
      ctx.beginPath();
      ctx.arc(x, y, 3.5, 0, 2 * Math.PI);
      ctx.fill();
    }
    
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4;
    
    const paths = [
      [0, 1, 2, 3, 4],     // thumb
      [0, 5, 6, 7, 8],     // index
      [9, 10, 11, 12],     // middle
      [13, 14, 15, 16],    // ring
      [0, 17, 18, 19, 20], // pinky
      [5, 9, 13, 17]       // knuckles
    ];
    
    paths.forEach(path => {
      ctx.beginPath();
      for (let i = 0; i < path.length; i++) {
        const idx = path[i];
        const x = landmarks[idx].x * camCanvas.width;
        const y = landmarks[idx].y * camCanvas.height;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    });

    ctx.beginPath();
    ctx.moveTo(landmarks[0].x * camCanvas.width, landmarks[0].y * camCanvas.height);
    ctx.lineTo(landmarks[9].x * camCanvas.width, landmarks[9].y * camCanvas.height);
    ctx.moveTo(landmarks[0].x * camCanvas.width, landmarks[0].y * camCanvas.height);
    ctx.lineTo(landmarks[13].x * camCanvas.width, landmarks[13].y * camCanvas.height);
    ctx.stroke();
  }

  function handleMediaPipeResults(results) {
    resultCount++;
    // Note: We don't call clearRect here so the webcam ImageBitmap drawn on the 
    // canvas background remains visible underneath the skeleton!
    const hasHands = results.multiHandLandmarks && results.multiHandLandmarks.length > 0;
    
    if (!hasHands) {
      window.signbridgeResetBuffer();
      return;
    }

    console.log(`ISLRS: Hand detected! Landmarks count: ${results.multiHandLandmarks[0].length}`);

    for (let landmarks of results.multiHandLandmarks) {
      drawHandSkeleton(landmarks);
      
      const classification = window.signbridgeClassifyLandmarks(landmarks);
      if (classification) {
        const { label, score, speakText } = classification;
        if (label !== "None") {
          s2vCaptions.innerHTML = `<span style="color:#34d399; font-weight:bold;">GESTURE DETECTED:</span><br><span style="font-size: 20px; font-weight:800; text-shadow:0 0 10px rgba(16,185,129,0.3);">${label.toUpperCase()}</span>`;
          camStatus.innerText = `${(score*100).toFixed(0)}% MATCH`;
          camStatus.style.color = '#10b981';

          if (speakText) {
            speakAloud(label);
            window.parent.postMessage({ type: 'SIGNBRIDGE_GESTURE', label: label }, '*');
          }
        } else {
          camStatus.innerText = 'WAITING...';
          camStatus.style.color = '#ffffff';
        }
      }
    }
  }

  let lastSpoken = "";
  let lastSpokenTime = 0;

  function speakAloud(text) {
    const now = Date.now();
    if (text === lastSpoken && (now - lastSpokenTime) < 2500) return;
    
    lastSpoken = text;
    lastSpokenTime = now;

    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.0;
      window.speechSynthesis.speak(utterance);
    }
  }
  // ---------------------------------------------------------------------------
  // Preload binary assets via direct local extension XHR
  // Chrome MV3 service workers reject fetch('chrome-extension://...').
  // We use direct XHR inside pip.html to read extension package files into memory
  // without any network requests or service worker messaging.
  // ---------------------------------------------------------------------------
  const blobUrlCache = {};

  function loadLocalArrayBuffer(filePath) {
    return new Promise((resolve, reject) => {
      const url = (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL)
        ? chrome.runtime.getURL(filePath)
        : filePath;
      const xhr = new XMLHttpRequest();
      xhr.open('GET', url, true);
      xhr.responseType = 'arraybuffer';
      xhr.onload = () => {
        if ((xhr.status === 200 || xhr.status === 0) && xhr.response && xhr.response.byteLength > 0) {
          const contentType = filePath.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream';
          const blob = new Blob([xhr.response], { type: contentType });
          const blobUrl = URL.createObjectURL(blob);
          console.log('ISLRS: Loaded local asset', filePath, '(' + xhr.response.byteLength + ' bytes) ->', blobUrl);
          resolve({ blobUrl, buffer: xhr.response });
        } else {
          reject(new Error(`Failed to read local file ${filePath} (status ${xhr.status})`));
        }
      };
      xhr.onerror = () => reject(new Error(`Network/XHR error loading local file ${filePath}`));
      xhr.send(null);
    });
  }

  async function startSignToVoice() {
    isCameraActive = true;
    mpReady = false;
    mpInitializing = true;
    lastError = '';
    frameCount = 0;
    sendCount = 0;
    resultCount = 0;
    camStatus.innerText = "INITIALIZING...";
    s2vCaptions.textContent = "Connecting live webcam stream...";

    // Launch direct live camera stream immediately
    startDirectWebcam();

    try {
      // Step 1: Load custom MLP classification weights (already in global via script tag)
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL) {
        await window.signbridgeLoadModel(chrome.runtime.getURL('model_weights.json'));
      } else {
        await window.signbridgeLoadModel('model_weights.json');
      }
      s2vCaptions.textContent = "Preloading WASM engine binaries...";

      // Step 2: Preload binary assets via direct local extension XHR
      const binaryFiles = [
        'libs/hands_solution_simd_wasm_bin.wasm',
        'libs/hands_solution_wasm_bin.wasm',
        'libs/hands_solution_packed_assets.data',
        'libs/hands.binarypb'
      ];

      for (const filePath of binaryFiles) {
        if (!blobUrlCache[filePath]) {
          const fileName = filePath.split('/').pop();
          s2vCaptions.textContent = `Loading ${fileName}...`;
          try {
            blobUrlCache[filePath] = await loadLocalArrayBuffer(filePath);
            // Immediately expose so pip.html fetch interceptor can use it
            window._islrsBlobCache = blobUrlCache;
            console.log(`ISLRS: ✓ Preloaded ${fileName} (${(blobUrlCache[filePath].buffer.byteLength/1024).toFixed(0)}KB)`);
          } catch (e) {
            console.error(`ISLRS: ✗ Failed to preload ${filePath}:`, e.message);
            s2vCaptions.textContent = `Failed to load ${fileName}: ${e.message}`;
          }
        }
      }
      s2vCaptions.textContent = "Engine binaries ready. Launching MediaPipe...";

      // Expose blob cache globally so early XHR interceptor can use it
      window._islrsBlobCache = blobUrlCache;

      // ---------------------------------------------------------------------------
      // CRITICAL FIX: Intercept window.fetch() globally so MediaPipe's internal
      // fetch() calls for packed assets, binarypb, and WASM are served directly from
      // preloaded ArrayBuffers in memory without hitting browser network or credentials errors.
      // ---------------------------------------------------------------------------
      const _originalFetch = window.fetch;
      window.fetch = function(url, options) {
        let urlStr = "";
        if (typeof url === 'string') {
          urlStr = url;
        } else if (url && typeof url === 'object' && typeof url.url === 'string') {
          urlStr = url.url;
        } else if (url && url.href) {
          urlStr = url.href;
        } else if (url && typeof url.toString === 'function') {
          urlStr = url.toString();
        }

        if (urlStr) {
          const rawName = urlStr.split('/').pop().split('?')[0];
          const key = 'libs/' + rawName;
          const cacheEntry = blobUrlCache[key] || blobUrlCache[rawName];
          if (cacheEntry) {
            if (cacheEntry.buffer) {
              console.log('ISLRS fetch interceptor: returning Response from ArrayBuffer for', rawName);
              const contentType = rawName.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream';
              return Promise.resolve(new Response(cacheEntry.buffer, {
                status: 200,
                statusText: 'OK',
                headers: { 'Content-Type': contentType }
              }));
            } else if (cacheEntry.blobUrl) {
              console.log('ISLRS fetch interceptor: serving', rawName, 'from blob cache');
              return _originalFetch.call(window, cacheEntry.blobUrl);
            }
          }
          if (urlStr.startsWith('chrome-extension://') || urlStr.startsWith('blob:')) {
            return _originalFetch.call(window, urlStr);
          }
        }
        return _originalFetch.call(window, url, options);
      };

      // Attach preloaded WASM ArrayBuffer so Emscripten never needs to fetch the binary
      const wasmCache = blobUrlCache['libs/hands_solution_simd_wasm_bin.wasm'] || blobUrlCache['libs/hands_solution_wasm_bin.wasm'];
      if (wasmCache && wasmCache.buffer) {
        window.createMediapipeSolutionsWasm = window.createMediapipeSolutionsWasm || {};
        window.createMediapipeSolutionsWasm.wasmBinary = wasmCache.buffer;
      }
      const packedCache = blobUrlCache['libs/hands_solution_packed_assets.data'];
      if (packedCache && packedCache.buffer) {
        window.createMediapipeSolutionsPackedAssets = window.createMediapipeSolutionsPackedAssets || {};
        window.createMediapipeSolutionsPackedAssets.getPreloadedPackage = function(remotePackageName, remotePackageSize) {
          console.log("ISLRS getPreloadedPackage: Direct memory supply for", remotePackageName);
          return packedCache.buffer;
        };
      }

      // Step 3: Create MediaPipe Hands instance with Blob URL locator
      if (!mpHands) {
        const wasmBuffer = wasmCache ? wasmCache.buffer : null;
        mpHands = new window.Hands({
          wasmBinary: wasmBuffer,
          locateFile: (file) => {
            const fileName = file.split('/').pop();
            const key = 'libs/' + fileName;
            if (blobUrlCache[key]) {
              console.log('ISLRS locateFile:', file, '-> [blob URL]');
              return blobUrlCache[key].blobUrl;
            }
            // For JS script files, return chrome-extension:// URL (scripts load fine via <script> tag)
            if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL) {
              const url = chrome.runtime.getURL(`libs/${fileName}`);
              console.log('ISLRS locateFile:', file, '->', url);
              return url;
            }
            return `libs/${fileName}`;
          }
        });

        // Pre-populate mpHands.H with preloaded ArrayBuffers to bypass all fetch() calls inside Cc()
        mpHands.H = mpHands.H || {};
        const packedCache = blobUrlCache['libs/hands_solution_packed_assets.data'];
        if (packedCache && packedCache.buffer) {
          mpHands.H['hands_solution_packed_assets.data'] = Promise.resolve(packedCache.buffer);
        }
        const binaryPbCache = blobUrlCache['libs/hands.binarypb'];
        if (binaryPbCache && binaryPbCache.buffer) {
          mpHands.H['hands.binarypb'] = Promise.resolve(binaryPbCache.buffer);
        }

        mpHands.setOptions({
          maxNumHands: 1,
          modelComplexity: 0,
          minDetectionConfidence: 0.5,
          minTrackingConfidence: 0.5
        });

        mpHands.onResults(handleMediaPipeResults);
      }

      // Step 4: Initialize MediaPipe WASM engine
      s2vCaptions.textContent = "Initializing WASM hand tracking engine...";
      await mpHands.initialize();

      mpInitializing = false;
      mpReady = true;
      camStatus.innerText = "READY";
      s2vCaptions.textContent = "Sign to Voice Active. Show your hand to the camera!";

      // If scraped frames from host page don't arrive within 1.5s, activate direct camera feed
      setTimeout(() => {
        if (isCameraActive && frameCount === 0) {
          console.log("ISLRS: Activating direct camera feed...");
          startDirectWebcam();
        }
      }, 1500);

    } catch (err) {
      console.error("Initialization failed:", err);
      mpInitializing = false;
      mpReady = false;
      camStatus.innerText = "INIT_ERROR";
      lastError = (err.message || String(err)).substring(0, 200);
      let errMsg = err.message || String(err);
      if (errMsg.includes("context invalidated") || errMsg.includes("Extension context invalidated")) {
        errMsg = "Extension reloaded. Please refresh/reload this Google Meet tab!";
      }
      s2vCaptions.textContent = `Initialization error: ${errMsg}`;
    }
  }

  function stopSignToVoice() {
    isCameraActive = false;
    mpReady = false;
    mpInitializing = false;
    stopDirectWebcam();
    ctx.clearRect(0, 0, camCanvas.width, camCanvas.height);
    camStatus.innerText = "CAMERA_IDLE";
    s2vCaptions.textContent = "Camera feed paused.";
  }

  function shutdownAll() {
    stopVoiceToSign();
    stopSignToVoice();
  }

  // ---------------------------------------------------------------------------
  // Message communications with content.js parent
  // ---------------------------------------------------------------------------
  window.addEventListener('message', async (event) => {
    const data = event.data;
    if (!data) return;

    if (data.action === 'process_frame') {
      const dataUrl = data.dataUrl;
      if (dataUrl && isCameraActive) {
        scraperImg.src = dataUrl;
      }
    } else if (data.action === 'set_mode') {
      const mode = data.mode;
      if (mode === 'v2s') {
        panelV2S.classList.add('active');
        panelS2V.classList.remove('active');
        stopSignToVoice();
        startVoiceToSign();
      } else if (mode === 's2v') {
        panelS2V.classList.add('active');
        panelV2S.classList.remove('active');
        stopVoiceToSign();
        startSignToVoice();
      }
    } else if (data.action === 'shutdown') {
      shutdownAll();
    } else if (data.action === 'simulate_voice') {
      const phrase = data.phrase || "";
      v2sCaptions.textContent = `(Simulated) "${phrase}"`;
      Object.keys(SIGN_RESOURCES).forEach(keyword => {
        if (phrase.toLowerCase().includes(keyword)) {
          displaySignMedia(keyword);
          v2sCaptions.innerHTML = `<strong>Sign Found:</strong> "${keyword.toUpperCase()}"<br><span style="color:#bbb;">(Simulated) ${phrase}</span>`;
        }
      });
    }
  });

  // Default mode: start Sign-to-Voice (Camera & Hand Landmark tracking)
  panelS2V.classList.add('active');
  panelV2S.classList.remove('active');
  startSignToVoice();

})();
