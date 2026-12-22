# Original User Request

## Initial Request — 2026-09-06T16:49:17Z

Make the ISLRS (Indian Sign Language Recognition System) Chrome Extension at `C:\Users\muthu\OneDrive - ELCOT\Desktop\islrs\chrome-extension` fully functional and working for real-time Voice-to-Sign and Sign-to-Voice translation in video conferencing apps (Google Meet, Zoom, MS Teams).

Working directory: C:\Users\muthu\OneDrive - ELCOT\Desktop\islrs\chrome-extension
Integrity mode: development

## Requirements

### R1. Sign-to-Voice (S2V) Real-Time Translation
Capture video feed / webcam frames from Google Meet, detect 21 hand landmarks per hand via MediaPipe Hands, run feature vector classification using model weights (`model_weights.json` / `model_weights.js`), translate detected sign gestures into text & speech synthesis, and automatically inject translated text into Google Meet chat.

### R2. Voice-to-Sign (V2S) Real-Time Translation
Listen to microphone / audio speech input using Web Speech API (SpeechRecognition), parse spoken words/phrases into Indian Sign Language (ISL) tokens, and display corresponding sign avatar animations or sign image sequences inside the Picture-in-Picture (PiP) window overlay.

### R3. Chrome Extension Manifest V3 Architecture & UI
Fix all Manifest V3 compliance issues, service worker script lifecycle, content script injection, Content Security Policy (CSP) rules for WASM/MediaPipe assets, draggable PiP panel functionality, popup controls, background message handling, and file asset accessibility.

## Acceptance Criteria

### Extension Load & Manifest V3 Verification
- [ ] Extension loads cleanly in Chrome Developer Mode (`chrome://extensions`) with zero manifest warnings, missing resource errors, or CSP violations.
- [ ] Action popup opens, allows enabling/disabling the overlay, and communicates reliably with background service worker and content scripts.

### Sign-to-Voice (S2V) Pipeline
- [ ] Real-time video frame capture hooks into live video elements without crashing or slowing down page rendering.
- [ ] Hand landmark extraction feeds model weights correctly, generating accurate gesture label predictions.
- [ ] Detected gesture labels are formatted into sentences and automatically injected into Google Meet chat input.

### Voice-to-Sign (V2S) Pipeline
- [ ] Speech recognition accurately captures microphone input and converts spoken words into text tokens.
- [ ] PiP window displays animated sign graphics or sign video/image assets matching recognized words.

### PiP Overlay UI & Drag Interaction
- [ ] Draggable, minimizable, responsive dark-mode PiP overlay functions smoothly without memory leaks or UI freezing.
