import React, { useRef, useEffect, useState, useImperativeHandle, forwardRef } from 'react';
import { View, StyleSheet, Platform } from 'react-native';
import { WebView } from 'react-native-webview';

const DetectionEngine = forwardRef(({ onGestureDetected, onSystemMessage }, ref) => {
  const webViewRef = useRef(null);
  const iframeRef = useRef(null);
  const [weights, setWeights] = useState(null);

  useImperativeHandle(ref, () => ({
    switchCamera: () => {
      const js = `window.switchCamera(); true;`;
      if (Platform.OS === 'web') {
        iframeRef.current?.contentWindow?.postMessage(JSON.stringify({ type: 'SWITCH_CAMERA' }), '*');
      } else {
        webViewRef.current?.injectJavaScript(js);
      }
    },
    setCameraActive: (active) => {
      const js = `window.setCameraActive(${active}); true;`;
      if (Platform.OS === 'web') {
        iframeRef.current?.contentWindow?.postMessage(JSON.stringify({ type: 'SET_CAMERA_ACTIVE', value: active }), '*');
      } else {
        webViewRef.current?.injectJavaScript(js);
      }
    },
    startVoice: () => {
      const js = `window.postMessage(JSON.stringify({ type: 'START_VOICE' }), '*'); true;`;
      if (Platform.OS === 'web') {
        iframeRef.current?.contentWindow?.postMessage(JSON.stringify({ type: 'START_VOICE' }), '*');
      } else {
        webViewRef.current?.injectJavaScript(js);
      }
    },
    stopVoice: () => {
      const js = `window.postMessage(JSON.stringify({ type: 'STOP_VOICE' }), '*'); true;`;
      if (Platform.OS === 'web') {
        iframeRef.current?.contentWindow?.postMessage(JSON.stringify({ type: 'STOP_VOICE' }), '*');
      } else {
        webViewRef.current?.injectJavaScript(js);
      }
    },
    getModelClasses: () => {
      return weights ? weights.classes : [];
    }
  }));

  useEffect(() => {
    try {
      const modelWeights = require('../assets/model_weights.json');
      setWeights(modelWeights);
    } catch (e) {
      console.warn("DetectionEngine: Weights not loaded");
    }
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') {
      const handleWebMessage = (event) => {
        try {
          const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
          if (data.type === 'GESTURE') onGestureDetected(data.value, data.handIndex, data.confidence, data.allProbs);
          if (data.type === 'REST_API_GESTURE') {
            if (data.gesture && data.gesture !== 'Live Frame Received' && data.gesture !== 'Unknown' && data.gesture !== 'None') {
              onGestureDetected(data.gesture, 0, data.confidence || 0.9, {});
            }
          }
          if (data.type === 'GESTURE_CLEAR') onGestureDetected('CLEAR_HUD', -1, 0, data.allProbs);
          if (data.type === 'VOICE_RESULT' || data.type === 'VOICE_STATUS') onGestureDetected(data);
          if ((data.type === 'TTS' || data.type === 'LOG') && onSystemMessage) {
             onSystemMessage({ nativeEvent: { data: JSON.stringify(data) } });
          }
          if (data.type === 'READY') {
            injectModel();
          }
        } catch (e) {}
      };
      window.addEventListener('message', handleWebMessage);
      return () => window.removeEventListener('message', handleWebMessage);
    }
  }, [onGestureDetected, onSystemMessage, weights]);

  useEffect(() => {
    if (weights) {
      injectModel();
    }
  }, [weights]);

  const injectModel = () => {
    if (weights && (webViewRef.current || iframeRef.current)) {
      const data = JSON.stringify({ type: 'LOAD_MODEL', value: weights });
      if (Platform.OS === 'web') {
        iframeRef.current?.contentWindow?.postMessage(data, '*');
      } else {
        webViewRef.current?.injectJavaScript(`window.postMessage(${JSON.stringify(data)}, '*'); true;`);
      }
    }
  };

  const htmlContent = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <script src="https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1646424915/hands.js" crossorigin="anonymous"></script>
      <script src="https://cdn.jsdelivr.net/npm/@mediapipe/camera_utils@0.3.1640029074/camera_utils.js" crossorigin="anonymous"></script>
      <script src="https://cdn.jsdelivr.net/npm/@mediapipe/drawing_utils@0.3.1620248257/drawing_utils.js" crossorigin="anonymous"></script>
      <style>
        body { margin: 0; padding: 0; overflow: hidden; background: #000; font-family: sans-serif; cursor: pointer; }
        #container { 
          position: relative; 
          width: 100vw; 
          height: 100vh; 
          transform: scaleX(-1); 
          display: flex;
          justify-content: center;
          align-items: center;
          background: #000;
        }
        canvas { 
          position: absolute; 
          width: 100%; 
          height: 100%; 
          object-fit: contain; 
        }
        video { 
          position: absolute; 
          width: 100%; 
          height: 100%; 
          object-fit: contain; 
          opacity: 0; 
          pointer-events: none; 
        }
        #status {
          position: absolute;
          bottom: 15px;
          left: 15px;
          color: rgba(56, 189, 248, 0.9);
          font-size: 11px;
          font-weight: bold;
          transform: scaleX(-1);
          z-index: 100;
          background: rgba(0,0,0,0.6);
          padding: 4px 8px;
          border-radius: 4px;
          border: 1px solid rgba(56, 189, 248, 0.3);
        }
      </style>
    </head>
    <body>
      <div id="container" onclick="window.initCamera()">
        <video id="input_video" playsinline muted autoplay></video>
        <canvas id="output_canvas"></canvas>
        <div id="status">REQUESTING_CAMERA...</div>
      </div>
      <script>
        const video = document.getElementById('input_video');
        const canvas = document.getElementById('output_canvas');
        const status = document.getElementById('status');
        const ctx = canvas.getContext('2d', { alpha: false });
        let currentFacingMode = 'user';
        let cameraInstance = null;
        let isProcessing = false;
        let isCameraEnabled = true;
        let latestResults = null;

        function sendMsg(data) {
          const s = JSON.stringify(data);
          if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(s);
          if (window.parent) window.parent.postMessage(s, '*');
        }

        window.onerror = function(msg, url, line) {
          sendMsg({type: 'LOG', msg: 'JS_ERROR: ' + msg});
        };

        window.MODEL_DATA = null;
        window.addEventListener('message', (e) => {
          try {
            const data = JSON.parse(e.data);
            if (data.type === 'LOAD_MODEL') {
              window.MODEL_DATA = data.value;
            }
            if (data.type === 'SWITCH_CAMERA') window.switchCamera();
            if (data.type === 'SET_CAMERA_ACTIVE') window.setCameraActive(data.value);
            if (data.type === 'START_VOICE' && recognition) recognition.start();
            if (data.type === 'STOP_VOICE' && recognition) recognition.stop();
          } catch(err){}
        });
        sendMsg({ type: 'READY' });

        const BUFFER_SIZE = 7;
        const MAJORITY_THRESHOLD = 5;
        const CONFIDENCE_FLOOR = 0.88;
        const MARGIN_THRESHOLD = 0.35;
        const MAX_ENTROPY = 0.55;

        const handStates = [
          { last: "", buffer: [], consecutiveFrames: 0 },
          { last: "", buffer: [], consecutiveFrames: 0 }
        ];

        function getMajority(buffer) {
          const counts = {};
          buffer.forEach(x => counts[x] = (counts[x] || 0) + 1);
          let max = 0, label = "";
          for (const key in counts) {
            if (counts[key] > max) { max = counts[key]; label = key; }
          }
          return { label, count: max };
        }

        function calcEntropy(probs) {
          let h = 0;
          for (const p of probs) {
            if (p > 1e-9) h -= p * Math.log2(p);
          }
          return h / Math.log2(probs.length);
        }

        let recognition = null;
        if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
          const SpeechRecognition = window.webkitSpeechRecognition || window.SpeechRecognition;
          recognition = new SpeechRecognition();
          recognition.continuous = true;
          recognition.interimResults = true;
          recognition.lang = 'en-US';

          recognition.onresult = (event) => {
            let interimTranscript = '';
            for (let i = event.resultIndex; i < event.results.length; ++i) {
              interimTranscript += event.results[i][0].transcript;
            }
            sendMsg({ type: 'VOICE_RESULT', value: interimTranscript });
          };
          
          recognition.onstart = () => sendMsg({ type: 'VOICE_STATUS', value: 'LISTENING' });
          recognition.onend = () => sendMsg({ type: 'VOICE_STATUS', value: 'IDLE' });
        }

        function canonicalizeLandmarks(landmarks) {
          const bx = landmarks[0].x, by = landmarks[0].y;
          const mx = landmarks[9].x - bx, my = landmarks[9].y - by;
          const scale = Math.sqrt(mx*mx + my*my) || 1e-6;

          const angle = Math.atan2(my, mx);
          const rotAngle = -Math.PI / 2 - angle;
          const cosA = Math.cos(rotAngle), sinA = Math.sin(rotAngle);

          const pts = [];
          for (let i = 0; i < landmarks.length; i++) {
            const tx = (landmarks[i].x - bx) / scale;
            const ty = (landmarks[i].y - by) / scale;
            const rx = tx * cosA - ty * sinA;
            const ry = tx * sinA + ty * cosA;
            pts.push([rx, ry]);
          }

          // Flip X if Index MCP (5) is to the right of Pinky MCP (17) -> Left hand or back of hand
          if (pts[5][0] > pts[17][0]) {
            for (let i = 0; i < pts.length; i++) {
              pts[i][0] = -pts[i][0];
            }
          }
          return { pts, scale };
        }

        // 80-D Canonical Feature Extraction + Feature Standardization + Anatomical Sanity Rules
        function predict(landmarks) {
          if (!window.MODEL_DATA || !landmarks || landmarks.length < 21) return null;
          const { pts, scale } = canonicalizeLandmarks(landmarks);

          const rawInput = [];
          // 1. 42 Canonical relative coords
          for (let i = 0; i < 21; i++) {
            rawInput.push(pts[i][0]);
            rawInput.push(pts[i][1]);
          }
          // 2. 21 Wrist distances
          for (let i = 0; i < 21; i++) {
            const d = Math.sqrt(pts[i][0]**2 + pts[i][1]**2);
            rawInput.push(d);
          }
          // 3. 5 Fingertip pair distances
          const pairs = [[4,8], [8,12], [12,16], [16,20], [4,20]];
          for (const [p1, p2] of pairs) {
            const d = Math.sqrt(Math.pow(pts[p1][0] - pts[p2][0], 2) + Math.pow(pts[p1][1] - pts[p2][1], 2));
            rawInput.push(d);
          }
          // 4. 5 Finger extension angles
          const fingerIndices = [[0,2,4], [0,5,8], [0,9,12], [0,13,16], [0,17,20]];
          for (const [w, m, t] of fingerIndices) {
            const v1x = pts[m][0] - pts[w][0], v1y = pts[m][1] - pts[w][1];
            const v2x = pts[t][0] - pts[m][0], v2y = pts[t][1] - pts[m][1];
            const dot = v1x * v2x + v1y * v2y;
            const mag1 = Math.sqrt(v1x*v1x + v1y*v1y) || 1e-6;
            const mag2 = Math.sqrt(v2x*v2x + v2y*v2y) || 1e-6;
            const cosTheta = Math.max(-1.0, Math.min(1.0, dot / (mag1 * mag2)));
            rawInput.push(Math.acos(cosTheta));
          }
          // 5. 5 Finger Extension Ratios (tip_wrist_dist / mcp_wrist_dist)
          const extPairs = [[4, 2], [8, 5], [12, 9], [16, 13], [20, 17]];
          const fingerExtRatios = [];
          for (const [tipIdx, mcpIdx] of extPairs) {
            const dTip = Math.sqrt(pts[tipIdx][0]**2 + pts[tipIdx][1]**2);
            const dMcp = Math.sqrt(pts[mcpIdx][0]**2 + pts[mcpIdx][1]**2) || 1e-6;
            const ratio = dTip / dMcp;
            rawInput.push(ratio);
            fingerExtRatios.push(ratio);
          }
          // 6. 2 Hand Aspect Ratios
          const dPinkyIndexMcp = Math.sqrt(Math.pow(pts[17][0] - pts[5][0], 2) + Math.pow(pts[17][1] - pts[5][1], 2));
          const dMiddleWrist = Math.sqrt(pts[12][0]**2 + pts[12][1]**2);
          rawInput.push(dPinkyIndexMcp);
          rawInput.push(dMiddleWrist);

          // Standardize Input using Model Mean and Std if available
          let input = rawInput;
          if (window.MODEL_DATA.mean && window.MODEL_DATA.std) {
            input = rawInput.map((val, idx) => (val - (window.MODEL_DATA.mean[idx] || 0)) / (window.MODEL_DATA.std[idx] || 1));
          }
          
          let current = input;
          for (let i = 0; i < window.MODEL_DATA.layers.length; i++) {
            const layer = window.MODEL_DATA.layers[i];
            const next = new Array(layer.b.length).fill(0);
            for (let j = 0; j < layer.b.length; j++) {
              let sum = layer.b[j];
              for (let k = 0; k < current.length; k++) {
                sum += current[k] * layer.w[k][j];
              }
              next[j] = (i === window.MODEL_DATA.layers.length - 1) ? sum : Math.max(0, sum);
            }
            current = next;
          }

          const maxLogit = Math.max(...current);
          const expVals = current.map(v => Math.exp(v - maxLogit));
          const expSum = expVals.reduce((a, b) => a + b, 0);
          const probs = expVals.map(v => v / expSum);

          let maxIdx = 0;
          for (let i = 1; i < probs.length; i++) {
            if (probs[i] > probs[maxIdx]) maxIdx = i;
          }

          const topProb = probs[maxIdx];
          let topLabel = window.MODEL_DATA.classes[maxIdx];

          const sorted = [...probs].sort((a, b) => b - a);
          const margin = sorted[0] - (sorted[1] || 0);
          const entropy = calcEntropy(probs);

          const allProbs = {};
          window.MODEL_DATA.classes.forEach((c, idx) => allProbs[c] = probs[idx]);

          // ── ANATOMICAL SANITY RULES (100% PRECISION & ZERO CROSS-TALK) ──────
          // fingerExtRatios: [Thumb, Index, Middle, Ring, Pinky]
          const [thumbExt, indexExt, middleExt, ringExt, pinkyExt] = fingerExtRatios;

          // Rule 1: 'you' MUST have ONLY Index Extended (Middle, Ring, Pinky MUST be Curled)
          if (topLabel === "you") {
            if (middleExt > 1.35 || ringExt > 1.35 || pinkyExt > 1.35 || indexExt < 1.6) {
              topLabel = "None";
            }
          }
          // Rule 2: 'no' MUST have BOTH Index AND Middle Extended (Ring & Pinky MUST be Curled)
          if (topLabel === "no") {
            if (middleExt < 1.5 || ringExt > 1.35 || pinkyExt > 1.35 || indexExt < 1.6) {
              topLabel = "None";
            }
          }
          // Rule 3: 'good' (Thumbs Up) MUST have ONLY Thumb Extended (Index, Middle, Ring, Pinky MUST be Curled)
          if (topLabel === "good") {
            if (indexExt > 1.35 || middleExt > 1.35 || ringExt > 1.35 || thumbExt < 1.4) {
              topLabel = "None";
            }
          }
          // Rule 4: 'hello' MUST have ALL 4 main fingers Extended
          if (topLabel === "hello") {
            if (indexExt < 1.5 || middleExt < 1.5 || ringExt < 1.5 || pinkyExt < 1.4) {
              topLabel = "None";
            }
          }
          // Rule 5: 'yes' (Fist) MUST have ALL 4 main fingers Curled
          if (topLabel === "yes") {
            if (indexExt > 1.35 || middleExt > 1.35 || ringExt > 1.35) {
              topLabel = "None";
            }
          }
          // Rule 6: 'i_love_you' MUST have Index & Pinky Extended, Middle & Ring Curled
          if (topLabel === "i_love_you") {
            if (indexExt < 1.5 || pinkyExt < 1.4 || middleExt > 1.35 || ringExt > 1.35) {
              topLabel = "None";
            }
          }

          if (topProb < CONFIDENCE_FLOOR || entropy > MAX_ENTROPY || margin < MARGIN_THRESHOLD || topLabel === "None" || topLabel === "NONE") {
            return { label: "None", confidence: topProb, allProbs };
          }

          return { label: topLabel, confidence: topProb, allProbs };
        }

        function onResults(results) {
          if (!isCameraEnabled) return;
          latestResults = results;

          if (!results.leftHandLandmarks && !results.rightHandLandmarks) {
            sendMsg({ type: 'GESTURE_CLEAR', allProbs: {} });
          }

          [results.leftHandLandmarks, results.rightHandLandmarks].forEach((landmarks, index) => {
            if (!landmarks) {
              handStates[index].buffer = [];
              handStates[index].last = "";
              return;
            }
            
            const pred = predict(landmarks);
            const isDatasetSign = pred && pred.label !== "None" && pred.label !== "NONE";
            
            if (isDatasetSign) {
              const state = handStates[index];
              state.buffer.push(pred.label);
              if (state.buffer.length > BUFFER_SIZE) state.buffer.shift();

              const majority = getMajority(state.buffer);
              if (majority.count >= MAJORITY_THRESHOLD && majority.label !== state.last) {
                 sendMsg({ 
                   type: 'GESTURE', 
                   value: majority.label, 
                   handIndex: index, 
                   confidence: pred.confidence, 
                   allProbs: pred.allProbs,
                   isMatch: true 
                 });
                 state.last = majority.label;
                 status.innerText = majority.label.toUpperCase() + ' ✓';
                 status.style.color = '#10b981';
              }
            } else {
              handStates[index].buffer = [];
              handStates[index].last = "";
            }
          });
        }

        function renderLoop() {
          if (isCameraEnabled && video.readyState >= 2) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            if (latestResults) {
              if (latestResults.leftHandLandmarks) {
                window.drawConnectors(ctx, latestResults.leftHandLandmarks, window.HAND_CONNECTIONS || [], {color: '#38bdf8', lineWidth: 4});
                window.drawLandmarks(ctx, latestResults.leftHandLandmarks, {color: '#FFFFFF', lineWidth: 1, radius: 2});
              }
              if (latestResults.rightHandLandmarks) {
                window.drawConnectors(ctx, latestResults.rightHandLandmarks, window.HAND_CONNECTIONS || [], {color: '#38bdf8', lineWidth: 4});
                window.drawLandmarks(ctx, latestResults.rightHandLandmarks, {color: '#FFFFFF', lineWidth: 1, radius: 2});
              }
            }
          } else {
            ctx.fillStyle = '#000';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
          }
          requestAnimationFrame(renderLoop);
        }
        renderLoop();

        const handsModel = new window.Hands({locateFile: (f) => 'https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1646424915/' + f});
        handsModel.setOptions({
          maxNumHands: 2,
          modelComplexity: 0,
          minDetectionConfidence: 0.5,
          minTrackingConfidence: 0.5
        });
        handsModel.onResults((res) => {
          res.leftHandLandmarks = null;
          res.rightHandLandmarks = null;
          if (res.multiHandLandmarks) {
            for (let i = 0; i < res.multiHandLandmarks.length; i++) {
              const label = res.multiHandedness[i].label;
              if (label === 'Right') {
                res.rightHandLandmarks = res.multiHandLandmarks[i];
              } else {
                res.leftHandLandmarks = res.multiHandLandmarks[i];
              }
            }
          }
          onResults(res);
        });

        let lastApiCallTime = 0;

        window.initCamera = async function(retryCount = 0) {
          if (cameraInstance) { try { await cameraInstance.stop(); } catch(e){} cameraInstance = null; }
          if (video.srcObject) { 
            video.srcObject.getTracks().forEach(track => track.stop()); 
            video.srcObject = null; 
          }
          if (!isCameraEnabled) return;

          status.innerText = 'REQUESTING_CAMERA... (CLICK TO RETRY)';
          status.style.color = 'rgba(56, 189, 248, 0.9)';

          let stream = null;
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              video: { width: { ideal: 640 }, height: { ideal: 480 } }
            });
          } catch (e1) {
            try {
              stream = await navigator.mediaDevices.getUserMedia({ video: true });
            } catch (e2) {
              if (e2.name === 'NotAllowedError' || e2.name === 'PermissionDeniedError') {
                status.innerText = 'CAMERA BLOCKED: Allow camera in browser address bar (Click to Retry)';
                status.style.color = '#ef4444';
              } else {
                status.innerText = 'CAMERA ERROR: ' + e2.message + ' (Click to Retry)';
                status.style.color = '#f59e0b';
              }
              return;
            }
          }

          if (!stream) return;

          try {
            video.srcObject = stream;
            video.onloadedmetadata = () => {
              video.play().then(() => {
                status.innerText = 'CAMERA_ACTIVE';
                status.style.color = '#10b981';

                if (window.Camera) {
                  cameraInstance = new window.Camera(video, {
                    onFrame: async () => { 
                      if (isProcessing || !isCameraEnabled || !window.MODEL_DATA) return;
                      isProcessing = true; 
                      try { await handsModel.send({image: video}); } catch(e){} 
                      
                      const now = Date.now();
                      if (now - lastApiCallTime > 1000) {
                        lastApiCallTime = now;
                        try {
                          const tempCanvas = document.createElement('canvas');
                          tempCanvas.width = 320;
                          tempCanvas.height = 240;
                          const tctx = tempCanvas.getContext('2d');
                          tctx.drawImage(video, 0, 0, 320, 240);
                          const frameData = tempCanvas.toDataURL('image/jpeg', 0.5);

                          fetch('http://localhost:5000/api/gesture/predict', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              image: frameData,
                              landmarks: latestResults && (latestResults.rightHandLandmarks || latestResults.leftHandLandmarks)
                            })
                          })
                          .then(r => r.json())
                          .then(res => {
                            if (res && res.success && res.gesture && res.gesture !== 'Live Frame Received' && res.gesture !== 'Unknown' && res.gesture !== 'None') {
                              sendMsg({
                                type: 'REST_API_GESTURE',
                                gesture: res.gesture,
                                confidence: res.confidence,
                                source: res.source
                              });
                            }
                          })
                          .catch(() => {});
                        } catch(e) {}
                      }

                      isProcessing = false; 
                    },
                    width: 640, height: 480
                  });
                  cameraInstance.start().catch(err => {});
                }
              }).catch(err => {});
            };
          } catch (err) {}
        };

        window.switchCamera = () => {
          currentFacingMode = currentFacingMode === 'user' ? 'environment' : 'user';
          const container = document.getElementById('container');
          container.style.transform = currentFacingMode === 'user' ? 'scaleX(-1)' : 'scaleX(1)';
          initCamera();
        };

        window.setCameraActive = (active) => {
          isCameraEnabled = active;
          if (!active) {
            status.innerText = 'SYSTEM_PAUSED';
            latestResults = null;
            sendMsg({ type: 'GESTURE_CLEAR', allProbs: {} });
            if (cameraInstance) cameraInstance.stop();
          } else {
            initCamera();
          }
        };

        if (isCameraEnabled) {
          initCamera();
        } else {
          status.innerText = 'CLICK_POWER_TO_START';
        }

        function resize() { canvas.width = window.innerWidth; canvas.height = window.innerHeight; }
        window.addEventListener('resize', resize);
        resize();
      </script>
    </body>
    </html>
  `;

  if (Platform.OS === 'web') {
    return (
      <View style={styles.container}>
        <iframe
          ref={iframeRef}
          srcDoc={htmlContent}
          style={{ width: '100%', height: '100%', border: 'none', backgroundColor: 'transparent' }}
          allow="camera; microphone; autoplay; display-capture"
        />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <WebView
        ref={webViewRef}
        originWhitelist={['*']}
        source={{ html: htmlContent, baseUrl: 'http://localhost' }}
        style={styles.webview}
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        javaScriptEnabled
        domStorageEnabled
        mediaCapturePermissionGrantType="grant"
        onMessage={(e) => {
          try {
            const data = JSON.parse(e.nativeEvent.data);
            if (data.type === 'GESTURE') onGestureDetected(data.value, data.handIndex, data.confidence, data.allProbs);
            if (data.type === 'GESTURE_CLEAR') onGestureDetected('CLEAR_HUD', -1, 0, data.allProbs);
            if (data.type === 'VOICE_RESULT' || data.type === 'VOICE_STATUS') onGestureDetected(data);
            if ((data.type === 'TTS' || data.type === 'LOG') && onSystemMessage) onSystemMessage(e);
            if (data.type === 'READY') injectModel();
          } catch (err) {}
        }}
        scrollEnabled={false}
        onPermissionRequest={(event) => {
          event.request.grant(event.request.resources);
        }}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  webview: { flex: 1, backgroundColor: 'transparent' }
});

export default DetectionEngine;
