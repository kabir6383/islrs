// Custom MLP Classifier for SignBridge Hand Landmark Recognition
(function() {
  
  let modelData = null;
  
  // Buffering parameters for smooth detection (mirrors DetectionEngine.jsx)
  const BUFFER_SIZE = 7;
  const MAJORITY_THRESHOLD = 5;
  const CONFIDENCE_FLOOR = 0.90;
  const MARGIN_THRESHOLD = 0.35;
  const MAX_ENTROPY = 0.55;

  let labelBuffer = [];
  let lastStableLabel = "";

  // ---------------------------------------------------------------------------
  // Model Loading
  // ---------------------------------------------------------------------------
  window.signbridgeLoadModel = async function(weightsUrl) {
    if (modelData) return modelData;
    
    if (window.SIGNBRIDGE_MODEL_WEIGHTS || window.MODEL_WEIGHTS) {
      modelData = window.SIGNBRIDGE_MODEL_WEIGHTS || window.MODEL_WEIGHTS;
      console.log("SignBridge: Model loaded from global scope. Classes:", modelData.classes);
      return modelData;
    }
    
    try {
      const jsonText = await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        const url = (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL)
          ? chrome.runtime.getURL('model_weights.json')
          : (weightsUrl || 'model_weights.json');
        xhr.open('GET', url, true);
        xhr.onload = () => {
          if ((xhr.status === 200 || xhr.status === 0) && xhr.responseText) {
            resolve(xhr.responseText);
          } else {
            reject(new Error("XHR status " + xhr.status));
          }
        };
        xhr.onerror = () => reject(new Error("XHR network error"));
        xhr.send(null);
      });
      modelData = JSON.parse(jsonText);
      console.log("SignBridge: Model loaded via local XHR. Classes:", modelData.classes);
      return modelData;
    } catch (e) {
      console.warn("SignBridge: XHR model weights load fallback notice:", e.message);
    }
    return null;
  };

  function calcEntropy(probs) {
    let h = 0;
    for (const p of probs) {
      if (p > 1e-9) h -= p * Math.log2(p);
    }
    return h / Math.log2(probs.length);
  }

  function getMajority(buffer) {
    const counts = {};
    buffer.forEach(x => counts[x] = (counts[x] || 0) + 1);
    let max = 0, label = "";
    for (const key in counts) {
      if (counts[key] > max) { max = counts[key]; label = key; }
    }
    return { label, count: max };
  }

  window.signbridgeResetBuffer = function() {
    labelBuffer = [];
    lastStableLabel = "";
  };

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

    if (pts[5][0] > pts[17][0]) {
      for (let i = 0; i < pts.length; i++) {
        pts[i][0] = -pts[i][0];
      }
    }
    return { pts, scale };
  }

  // ---------------------------------------------------------------------------
  // 80-D Canonical Feature Extraction & Inference with Standardization
  // ---------------------------------------------------------------------------
  window.signbridgeClassifyLandmarks = function(landmarks) {
    if (!modelData || !landmarks || landmarks.length < 21) return null;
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
    
    // 3. 5 Inter-finger distances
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

    // 5. 5 Finger Extension Ratios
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

    // Feature Standardization using Model Mean and Std
    let input = rawInput;
    if (modelData.mean && modelData.std) {
      input = rawInput.map((val, idx) => (val - (modelData.mean[idx] || 0)) / (modelData.std[idx] || 1));
    }

    // Feedforward evaluation
    let current = input;
    for (let i = 0; i < modelData.layers.length; i++) {
      const layer = modelData.layers[i];
      const next = new Array(layer.b.length).fill(0);
      for (let j = 0; j < layer.b.length; j++) {
        let sum = layer.b[j];
        for (let k = 0; k < current.length; k++) {
          sum += current[k] * layer.w[k][j];
        }
        next[j] = (i === modelData.layers.length - 1) ? sum : Math.max(0, sum);
      }
      current = next;
    }

    // Stable Softmax
    const maxLogit = Math.max(...current);
    const expVals = current.map(v => Math.exp(v - maxLogit));
    const expSum = expVals.reduce((a, b) => a + b, 0);
    const probs = expVals.map(v => v / expSum);

    let maxIdx = 0;
    for (let i = 1; i < probs.length; i++) {
      if (probs[i] > probs[maxIdx]) maxIdx = i;
    }

    const topProb = probs[maxIdx];
    let topLabel = modelData.classes[maxIdx];

    const sortedProbs = [...probs].sort((a, b) => b - a);
    const margin = sortedProbs[0] - (sortedProbs[1] || 0);
    const entropy = calcEntropy(probs);

    // Anatomical Rule Sanity Check
    const [thumbExt, indexExt, middleExt, ringExt, pinkyExt] = fingerExtRatios;

    if (topLabel === "you") {
      if (middleExt > 1.35 || ringExt > 1.35 || pinkyExt > 1.35 || indexExt < 1.6) {
        topLabel = "None";
      }
    }
    if (topLabel === "no") {
      if (middleExt < 1.5 || ringExt > 1.35 || pinkyExt > 1.35 || indexExt < 1.6) {
        topLabel = "None";
      }
    }
    if (topLabel === "good") {
      if (indexExt > 1.35 || middleExt > 1.35 || ringExt > 1.35 || thumbExt < 1.4) {
        topLabel = "None";
      }
    }
    if (topLabel === "hello") {
      if (indexExt < 1.5 || middleExt < 1.5 || ringExt < 1.5 || pinkyExt < 1.4) {
        topLabel = "None";
      }
    }
    if (topLabel === "yes") {
      if (indexExt > 1.35 || middleExt > 1.35 || ringExt > 1.35) {
        topLabel = "None";
      }
    }
    if (topLabel === "i_love_you") {
      if (indexExt < 1.5 || pinkyExt < 1.4 || middleExt > 1.35 || ringExt > 1.35) {
        topLabel = "None";
      }
    }

    // Multi-layer silent rejection
    if (topProb < CONFIDENCE_FLOOR || entropy > MAX_ENTROPY || margin < MARGIN_THRESHOLD || topLabel === "None" || topLabel === "NONE") {
      labelBuffer = [];
      lastStableLabel = "";
      return { label: "None", score: topProb, speakText: false };
    }

    labelBuffer.push(topLabel);
    if (labelBuffer.length > BUFFER_SIZE) {
      labelBuffer.shift();
    }

    const majority = getMajority(labelBuffer);
    let speakText = false;

    if (majority.count >= MAJORITY_THRESHOLD && majority.label !== lastStableLabel) {
      lastStableLabel = majority.label;
      speakText = true;
    }

    return {
      label: lastStableLabel || "None",
      score: topProb,
      speakText: speakText
    };
  };

})();
