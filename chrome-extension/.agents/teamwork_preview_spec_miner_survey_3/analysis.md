# Comprehensive Specification & Architecture Survey: Chrome Extension MV3, UI & Platform Integration

**Target**: Indian Sign Language Recognition System (ISLRS) Chrome Extension  
**Location**: `C:\Users\muthu\OneDrive - ELCOT\Desktop\islrs\chrome-extension`  
**Survey Date**: 2026-09-06  
**Agent**: `teamwork_preview_spec_miner_survey_3` (Specification Miner)

---

## Executive Summary

This survey provides an exhaustive audit of the Manifest V3 architecture, service worker lifecycle, content script injection, Content Security Policy (CSP) compliance, WebAssembly / MediaPipe asset delivery, Picture-in-Picture (PiP) overlay UI, and popup extension controls.

### Key Highlights
1. **Manifest V3 Compliance**: The extension uses `manifest_version: 3`, declares a service worker `background.js`, and sets an extension pages CSP with `wasm-unsafe-eval`. However, an **invalid match pattern syntax** (`"file://*/*meet_simulator.html*"`) exists in `content_scripts.matches`, which violates Chrome's match pattern grammar and triggers manifest warnings. Host permissions are also missing modern Teams domains (`https://teams.cloud.microsoft/*`) and local development origins (`http://localhost/*`).
2. **CSP & WASM / MediaPipe Feasibility**: Loading MediaPipe WASM and packed assets directly inside extension page iframes (`pip.html`) is **technically feasible** and working under MV3 rules because:
   - `extension_pages` CSP includes `'wasm-unsafe-eval'`.
   - All 9 MediaPipe tracking libraries and models (`hands.js`, `hands_solution_simd_wasm_bin.wasm`, `hands_solution_packed_assets.data`, `hands.binarypb`, etc.) are bundled locally in `libs/` and declared in `web_accessible_resources`.
   - `pip.js` implements an in-memory bypass mechanism: preloading binary files into `ArrayBuffer` objects via local extension XHR, supplying `wasmBinary` directly to Emscripten, and hooking `getPreloadedPackage` and internal asset lookup `mpHands.H`.
3. **PiP Overlay & UI Bugs**:
   - **Severe Mouse Lockup**: Dragging the PiP header over the iframe causes the iframe to swallow pointer events, trapping the window in an inescapable dragging state.
   - **No Boundary Clamping**: PiP overlay can be dragged off-screen and permanently lost.
   - **Duplicate Webcam Race**: Both `content.js` and `pip.js` contain competing `getUserMedia()` and frame capture loops.
4. **Popup Controls & Usability**:
   - The popup enforces an authentication wall (`Login` / `Sign Up`) that hides the PiP toggle and dashboard controls on a clean installation.
   - The popup relies on external Google Fonts (`https://fonts.googleapis.com/...`) and external audio (`https://assets.mixkit.co/...`), causing visual icon degradation and broken siren alerts when offline.

---

## Features Discovered

| # | Category | Feature | Description | Inputs | Outputs | Error Behavior | Discovered Via |
|---|----------|---------|-------------|--------|---------|----------------|----------------|
| 1 | Manifest V3 | Manifest Declaration | Defines MV3 extension metadata, permissions, host rules, CSP, and assets | `manifest.json` | Chrome Extension configuration object | Manifest parse error if syntax or match pattern is invalid | `manifest.json` line 1-78 |
| 2 | Manifest V3 | Extension Pages CSP | Permits local scripts and WebAssembly evaluation within extension pages | `"script-src 'self' 'wasm-unsafe-eval'; object-src 'self';"` | Wasm compilation permitted in `pip.html` | Throws `EvalError` if `eval()` is called; blocks remote scripts | `manifest.json` line 6-8 |
| 3 | Manifest V3 | Host Permissions | Grants cross-origin network & tab access to meeting platforms | Meet, Zoom, Teams URLs | Host origin privilege | Blocks script injection or messaging if URL pattern doesn't match | `manifest.json` line 13-18 |
| 4 | Manifest V3 | Web Accessible Resources | Exposes extension HTML, JS, CSS, models, and WASM binaries to web pages | Resource globs (`pip.html`, `libs/*`, `assets/*`) | Accessible via `chrome-extension://<id>/...` | Web pages blocked from loading unlisted extension resources | `manifest.json` line 55-77 |
| 5 | Background SW | Background Message Router | Listens for extension runtime messages (`load_model`, `fetch_local_asset`) | `chrome.runtime.onMessage` action payloads | JSON model weights or Base64 binary payload | Sends `{ success: false, error }` on fetch failure | `background.js` line 1-46 |
| 6 | Content Script | PiP Overlay Injection | Injects floating translator DOM wrapper into meeting DOM | DOM load on meeting page | `#signbridge-pip-root` containing `#signbridge-pip` | Skips injection if `#signbridge-pip-root` already present | `content.js` line 1-54 |
| 7 | Content Script | Video Stream Hooking | Scrapes mirrored or playing user video feeds from meeting page | DOM `<video>` elements | Target HTMLVideoElement | Falls back to first playing video, then direct webcam | `content.js` line 86-109 |
| 8 | Content Script | Canvas Frame Capture Pipe | Draws video frame to offscreen canvas and sends JPEG dataURL to iframe | Video feed, 100ms interval timer | `pipIframe.postMessage({ action: 'process_frame', dataUrl })` | Frame silently dropped on encoding error | `content.js` line 135-171 |
| 9 | Content Script | Meeting Chat Injection | Injects recognized sign text into meeting chat textarea and auto-sends | Gesture label text string | Chat input `.value` set, input event fired, send button clicked | Silently fails if chat selectors not found on page | `content.js` line 260-309 |
| 10 | Content Script | Draggable Panel Controller | Enables dragging the PiP overlay across the browser viewport | Mouse down/move/up on `#signbridge-pip-header` | Updated CSS `left` and `top` properties | Window traps mouse events if cursor enters iframe | `content.js` line 188-222 |
| 11 | Content Script | Minify & Close Controls | Toggles compact header-only view or closes overlay completely | Click on minimize/close SVG buttons | Toggles `.minimized` class or sets `display: none` | None | `content.js` line 224-235 |
| 12 | Content Script | Interface Mode Toggles | Switches between Voice->Sign and Sign->Voice translation modes | Click on `#signbridge-btn-v2s` or `#signbridge-btn-s2v` | Toggles `.active` class; sends `set_mode` postMessage to iframe | Ignores click if button already active | `content.js` line 237-258 |
| 13 | Content Script | Popup Message Listener | Handles `toggle_panel` and `get_panel_status` messages from popup | `chrome.runtime.onMessage` from popup | Shows/hides PiP panel, starts/stops capture, returns status | None | `content.js` line 326-351 |
| 14 | Overlay (PiP) | Sandboxed Iframe Container | Hosts MediaPipe, Web Speech, and rendering pipeline in isolated extension origin | `src="chrome-extension://<id>/pip.html"` | Isolated DOM with camera/microphone access | Fails if `pip.html` is not in `web_accessible_resources` | `content.js` line 42-44 |
| 15 | Overlay (PiP) | Local WASM Asset Preloader | Reads binary WASM and model files via local extension XHR into memory | Local extension relative paths | `ArrayBuffer` and Blob URL cache | Logs warning and skips asset if XHR status not 200/0 | `pip.js` line 409-438 |
| 16 | Overlay (PiP) | MediaPipe Hands Initializer | Boots Emscripten WASM and MediaPipe landmark tracker with zero network calls | Preloaded wasm buffer & packed assets buffer | Initialized `window.Hands` instance | Logs initialization error and shows banner on reload | `pip.js` line 440-571 |
| 17 | Overlay (PiP) | Direct Webcam Fallback | Activates local webcam directly inside iframe if host frames absent | `navigator.mediaDevices.getUserMedia` | Stream attached to `#signbridge-camera-video` | Logs warning if camera permission denied | `pip.js` line 56-103 |
| 18 | Overlay (PiP) | Hand Skeleton Renderer | Draws 21 landmark nodes, knuckles, and bones onto overlay canvas | MediaPipe landmark coordinate array | 2D canvas stroked paths and filled arcs | Clears when no hands detected | `pip.js` line 313-353 |
| 19 | Overlay (PiP) | Gesture Classifier (MLP) | Classifies 68-D normalized landmark feature vector using feedforward MLP | 21 hand landmarks (x, y, z) | Predicted label (`good`, `morning`, `how are you`, `None`) | Rejects if prob < 0.90, entropy > 0.55, or margin < 0.35 | `detection.js` line 85-183 |
| 20 | Overlay (PiP) | Speech Synthesis (TTS) | Speaks recognized gesture label aloud through browser audio synthesizer | Recognized gesture label string | Audible spoken audio via `speechSynthesis` | Deduplicated if repeated within 2500ms | `pip.js` line 394-407 |
| 21 | Overlay (PiP) | Web Speech API Listener | Transcribes microphone audio in real time for Voice->Sign mode | Microphone speech audio stream | Transcribed text displayed in captions | Captures errors (`not-allowed`, `no-speech`, `network`) | `pip.js` line 215-308 |
| 22 | Overlay (PiP) | Sign Media Display | Plays sign video or displays sign image matching recognized spoken word | Recognized keyword string | Sets video/image `src` and plays loop | Returns `false` if word not in `SIGN_RESOURCES` | `pip.js` line 166-212 |
| 23 | Overlay (PiP) | Frame Processing Loop | Ingests dataURL frames from host page, renders to canvas, triggers inference | Base64 JPEG data URL | MediaPipe `mpHands.send({ image: camCanvas })` | Drops frames if time since last frame < 150ms (~7 FPS) | `pip.js` line 122-161 |
| 24 | Popup UI | Single Page Application (SPA) | Tabbed popup UI switching between Authentication and Application Dashboard | Popup open event, storage checks | Renders Auth Panel or Dashboard Panel | Fallback to auth if tokens missing in storage | `popup.js` line 67-85 |
| 25 | Popup UI | PiP Overlay Toggle Switch | Master toggle checkbox to inject, show, or hide meeting translator overlay | Toggle checkbox change event | `chrome.tabs.sendMessage(tab.id, { action: 'toggle_panel' })` | Disables checkbox if active tab lacks content script | `popup.js` line 318-360 |
| 26 | Popup UI | SOS Emergency Siren Mode | Strobe light screen overlay and audible alarm siren loop | Click on `#btn-sos-toggle` | Flashes red background and plays loop audio | Handles browser autoplay block error gracefully | `popup.js` line 363-389 |
| 27 | Popup UI | Conversation History Log | Displays scrollable message history with signer/speaker distinction | Local storage or backend API | Chat bubbles with timestamps rendered to DOM | Renders placeholder if history is empty | `popup.js` line 220-282 |
| 28 | Popup UI | Manual Message Sender | Allows user to type captions/keywords directly into conversation log | Form submit on `#chat-input-form` | Appends speaker bubble, saves to local storage | Ignores empty submissions | `popup.js` line 285-309 |

---

## Edge Cases

| # | Feature | Input | Observed Behavior |
|---|---------|-------|-------------------|
| 1 | Manifest Match Patterns | `"file://*/*meet_simulator.html*"` in matches | **Chrome MatchPattern Grammar Violation**: Chrome's match pattern parser rejects wildcard host `*` with the `file:` scheme. A valid `file:` pattern requires empty host (`file:///...`). |
| 2 | Drag & Drop | User drags PiP header quickly over `#signbridge-pip-iframe` | **Pointer Capture Loss**: The iframe intercepts `mousemove` and `mouseup` events. Dragging stutters, drops, or remains permanently stuck in dragging mode until clicked elsewhere. |
| 3 | Drag & Drop | User drags PiP window towards viewport edges | **Off-Screen Window Loss**: No clamping is applied to `clientX` / `clientY`. Window can be positioned at negative coordinates or off-screen, becoming inaccessible. |
| 4 | Meeting Video Scraper | Page has multiple video elements (active speaker, user, ads) | **Ambiguous Video Selection**: `findLocalVideo()` uses heuristic check (`isMirrored`, `muted`, playing). In Google Meet or Teams, if user camera is off, it may hook into an active remote participant's video instead of user hand. |
| 5 | Video Frame Capture | Video element pauses or drops to `readyState < 2` | **Silent Frame Drop**: `captureInterval` skips execution without crashing, but keeps timer running every 100ms. |
| 6 | Webcam Feed | Google Meet has exclusive camera lock | **Webcam Contention**: If host video is unhookable and content script / pip iframe calls `getUserMedia()`, the OS/browser throws `NotReadableError: Could not start video source` or `TrackStartError`. |
| 7 | Meeting Chat Injection | Textarea rendered by React (Google Meet) | **React Synthetic Event Bypass**: Assigning `chatInput.value = text` directly does not update React's internal fiber state; pressing send may send an empty string unless native descriptor setter is invoked. |
| 8 | Meeting Chat Injection | User is on Zoom or MS Teams web client | **Selector Mismatch**: `meetSelectors` only includes Google Meet selectors. Zoom and Teams chat textareas are not found, and message injection fails silently. |
| 9 | MediaPipe WASM Loader | Browser does not support WASM SIMD (older device/flags) | **Binary Mismatch**: `wasmCache` loads `libs/hands_solution_simd_wasm_bin.wasm` by default. If `hands.js` selects `hands_solution_wasm_bin.js`, it will attempt to instantiate the SIMD binary. |
| 10 | MediaPipe Asset Cache | `mpHands.H` assignment in `pip.js` | **Prototype Collision Risk**: In `pip.js`, `mpHands.H = mpHands.H || {}` attaches cached promises. In Google Closure Compiler, `H` is a prototype helper method. If `H` is invoked as a function, an `mpHands.H is not a function` error could be thrown. |
| 11 | Speech Recognition | Mic permission denied or unsupported browser | **Web Speech API Failure**: In non-Chromium or if mic permission is blocked, `recognition.onerror` outputs warning to `#v2s-captions`. Speech recognition requires user permission on meeting page. |
| 12 | Speech Recognition | User speech pause or natural silence | **Silent Timeout**: Web Speech API frequently triggers `onend`. `pip.js` implements auto-restart with a 1000ms delay. |
| 13 | Sign Media Display | Spoken phrase contains unrecognized sign keyword | **Unmatched Keyword**: `displaySignMedia()` returns `false`, hides previous video/image, leaving captions visible. |
| 14 | Sign Media Display | Video playback autoplay blocked by browser policy | **Autoplay Promise Catch**: `mediaVideo.play()` catches autoplay block notice and logs to console without uncaught exception. |
| 15 | MLP Gesture Classifier | Low confidence (< 0.90) or high entropy (> 0.55) | **Strict Rejection**: Buffer is flushed, `lastStableLabel` reset to `""`, and `"None"` is returned to prevent noisy false positives. |
| 16 | MLP Gesture Classifier | Gesture transitions rapidly between classes | **Voting Buffer Smoothing**: A 7-frame buffer with a 5-vote majority requirement prevents flickering speech synthesis. |
| 17 | Extension Popup | Extension reloaded while popup is closed | **Context Invalidation**: When opened, `chrome.tabs.sendMessage` detects `chrome.runtime.lastError` and disables PiP checkbox. |
| 18 | Extension Popup | Clean install / first run (no storage tokens) | **Auth Barrier**: Defaults to `authPanel` (Login/Signup). PiP overlay toggle is completely inaccessible until user submits login form. |
| 19 | Extension Popup | Offline environment (no internet access) | **Degraded Icons & Broken Audio**: External Material Icons font stylesheet and Mixkit siren MP3 fail to load, causing unstyled text and silent SOS alert. |
| 20 | Service Worker Lifecycle | Background SW idle for >30 seconds | **Service Worker Sleep**: MV3 terminates the worker. Because `background.js` has no persistent state or keep-alive, any in-memory state is lost. |

---

## Detailed Manifest V3 Architecture Audit

### 1. `manifest.json` Structure & Rules

```json
{
  "manifest_version": 3,
  "name": "ISLRS",
  "version": "1.0.0",
  "description": "Real-time Voice-to-Sign and Sign-to-Voice translator for video conferencing apps (Google Meet, Zoom, MS Teams).",
  "content_security_policy": {
    "extension_pages": "script-src 'self' 'wasm-unsafe-eval'; object-src 'self';"
  },
  "permissions": [
    "activeTab",
    "storage"
  ],
  "host_permissions": [
    "https://meet.google.com/*",
    "https://*.zoom.us/*",
    "https://teams.microsoft.com/*",
    "https://teams.live.com/*"
  ],
  "background": {
    "service_worker": "background.js"
  },
  "action": {
    "default_popup": "popup.html",
    "default_icon": {
      "16": "assets/logo.png",
      "48": "assets/logo.png",
      "128": "assets/logo.png"
    }
  },
  "icons": {
    "16": "assets/logo.png",
    "48": "assets/logo.png",
    "128": "assets/logo.png"
  },
  "content_scripts": [ ... ],
  "web_accessible_resources": [ ... ]
}
```

### Analysis:
- **`manifest_version`**: Set to `3`. Follows current Chrome extension platform specifications.
- **Permissions**:
  - `activeTab`: Grants temporary host permission to the active tab upon user clicking the action popup.
  - `storage`: Grants access to `chrome.storage.local`.
  - *Missing Permissions*:
    - `"tabs"`: Required if background worker needs to monitor tab updates (`chrome.tabs.onUpdated`) across navigation within Google Meet or Zoom.
- **Host Permissions vs Content Script Matches Discrepancy**:
  - `content_scripts.matches` contains:
    - `"https://meet.google.com/*"`
    - `"https://*.zoom.us/*"`
    - `"https://teams.microsoft.com/*"`
    - `"https://teams.live.com/*"`
    - `"file://*/*meet_simulator.html*"` (INVALID SYNTAX)
    - `"http://localhost/*"`
    - `"http://127.0.0.1/*"`
  - `host_permissions` only contains the four HTTPS meeting URLs. `http://localhost/*` and `http://127.0.0.1/*` are omitted. Furthermore, the modern Microsoft Teams domain (`https://teams.cloud.microsoft/*`) is completely absent from both lists.
- **Match Pattern Error**:
  - Line 42: `"file://*/*meet_simulator.html*"`:
  - Chrome MatchPattern Grammar (`extensions/common/url_pattern.cc`): For the `file:` scheme, the host must be empty (`file:///...`). Providing `*` as a host results in `ParseResult::kInvalidHost`. Chrome logs a manifest warning/error on unpack.

---

## CSP and WASM / MediaPipe / Asset Loading Feasibility

### 1. MV3 CSP Rules for Extension Pages
In Chrome Manifest V3:
- Remote executable scripts (`http://`, `https://`) are strictly forbidden in extension pages.
- `unsafe-eval` is forbidden for JavaScript `eval()`.
- **`'wasm-unsafe-eval'` IS explicitly permitted** in `extension_pages` CSP to compile and instantiate WebAssembly.
- The declaration in `manifest.json`:
  ```json
  "content_security_policy": {
    "extension_pages": "script-src 'self' 'wasm-unsafe-eval'; object-src 'self';"
  }
  ```
  is compliant with Chrome MV3 policies.

### 2. Can MediaPipe Hands Load Without Remote CDN Requests?
**Yes**, all components are bundled locally:
1. **Script Files**:
   - `libs/hands.js` (75 KB): Bundled and loaded via `<script src="libs/hands.js">` in `pip.html`.
   - `libs/camera_utils.js` (16 KB): Bundled.
   - `libs/hands_solution_packed_assets_loader.js` (8.4 KB): Bundled.
   - `libs/hands_solution_simd_wasm_bin.js` (265 KB): Bundled.
   - `libs/hands_solution_wasm_bin.js` (265 KB): Bundled.
2. **Binary Assets**:
   - `libs/hands_solution_simd_wasm_bin.wasm` (6.29 MB): Bundled.
   - `libs/hands_solution_wasm_bin.wasm` (6.18 MB): Bundled.
   - `libs/hands_solution_packed_assets.data` (4.32 MB): Bundled.
   - `libs/hands.binarypb` (550 bytes): Bundled.
3. **In-Memory Bypass Mechanism in `pip.js`**:
   - MediaPipe's default behavior is to fetch binary assets from `cdn.jsdelivr.net`.
   - In `pip.js`, `startSignToVoice()` preemptively loads all binary files into `ArrayBuffer` objects via local XHR (`loadLocalArrayBuffer()`).
   - It sets:
     ```javascript
     window.createMediapipeSolutionsWasm = { wasmBinary: wasmCache.buffer };
     window.createMediapipeSolutionsPackedAssets = {
       getPreloadedPackage: () => packedCache.buffer
     };
     ```
   - It pre-populates the internal asset cache `mpHands.H`:
     ```javascript
     mpHands.H['hands_solution_packed_assets.data'] = Promise.resolve(packedCache.buffer);
     mpHands.H['hands.binarypb'] = Promise.resolve(binaryPbCache.buffer);
     ```
   - For Emscripten script tags, `locateFile` returns `chrome.runtime.getURL('libs/' + fileName)`, which resolves to `'self'`.
   - **Conclusion**: MediaPipe Hands runs **100% locally and offline** without violating MV3 CSP.

---

## Content Scripts, Service Worker & Popup Communication Topology

```
┌─────────────────────────────────────────────────────────────┐
│                      Extension Popup                        │
│                 (popup.html / popup.js)                     │
└────────────────┬───────────────────────────▲────────────────┘
                 │                           │
                 │ chrome.tabs.sendMessage   │ response
                 │ {action: 'toggle_panel'}  │ {active: bool}
                 ▼                           │
┌────────────────────────────────────────────┴────────────────┐
│                   Content Script Context                    │
│            (meet.google.com - content.js)                   │
│                                                             │
│  - DOM Injection: #signbridge-pip-root                      │
│  - Drag Handle: #signbridge-pip-header                      │
│  - Mode Toggles: #signbridge-btn-v2s / #signbridge-btn-s2v  │
│  - Video Scraper: findLocalVideo() -> captureCanvas         │
│  - Meeting Chat: injectTextIntoMeetingChat()                │
└───────────────┬────────────────────────────▲────────────────┘
                │                            │
                │ postMessage                │ postMessage
                │ {action: 'process_frame'}  │ {type: 'SIGNBRIDGE_GESTURE'}
                │ {action: 'set_mode'}       │
                ▼                            │
┌────────────────────────────────────────────┴────────────────┐
│               PiP Iframe Extension Context                  │
│                    (pip.html / pip.js)                      │
│                                                             │
│  - MediaPipe Hands WASM Engine (libs/hands.js)              │
│  - MLP Feature Classifier (detection.js)                    │
│  - Web Speech API SpeechRecognition                         │
│  - Video/Image Sign Media Player (assets/*)                 │
│  - Canvas Landmarks Renderer                                │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│                 Background Service Worker                   │
│                      (background.js)                        │
│                                                             │
│  - Listens for 'load_model' and 'fetch_local_asset'         │
│  - Currently dormant (bypassed by pip.js local XHR)         │
│  - Lacks keep-alive, tab tracking, and state persistence    │
└─────────────────────────────────────────────────────────────┘
```

---

## PiP Overlay UI Implementation & Interaction Audit

### 1. Visual Design & Dark Mode
- **Theme**: Dark glassmorphic aesthetic (`rgba(15, 23, 42, 0.85)` background, `backdrop-filter: blur(16px)`, `border: 1px solid rgba(255, 255, 255, 0.08)`).
- **Dimensions**: Width: `320px`; Body Height: `200px`; Total height: ~`283px`.
- **Badges**:
  - Live pulse indicator: Red glowing dot with `@keyframes signbridge-pulse-live`.
  - Mode tags: Emerald green (`#34d399`) for Voice Synthesizer (S2V); Sky blue (`#38bdf8`) for Avatar Live (V2S).

### 2. Interaction Defects & Bugs
1. **Iframe Pointer Capture Lockup (Critical)**:
   - In `content.js`, `mousedown` on `pipHeader` binds `mousemove` and `mouseup` to `document`.
   - When the user drags downward, the cursor moves across `<iframe id="signbridge-pip-iframe">`.
   - The iframe's separate window document captures all pointer events. The host page stops receiving `mousemove` and `mouseup`.
   - **Result**: The drag stutters, drops, or remains permanently locked in dragging state.
2. **Missing Boundary Clamping**:
   - `content.js` calculates:
     `pipContainer.style.left = `${initialX + dx}px`;`
     `pipContainer.style.top = `${initialY + dy}px`;`
   - No `Math.max()` or `Math.min()` clamping. Window can be dragged off-screen.
3. **Duplicate / Competing Webcam Invocations**:
   - `content.js` attempts `findLocalVideo()` and falls back to `getDirectWebcamVideo()`.
   - `pip.js` also calls `startDirectWebcam()` inside the iframe at launch and repeats after 1.5 seconds if frames are zero.
   - On Windows, two separate contexts attempting to access the webcam simultaneously can result in device lock collisions or permission denials.
4. **DataURL Encoding Overhead**:
   - In `content.js`, offscreen canvas captures frames and executes `toDataURL('image/jpeg', 0.6)` every 100ms.
   - A base64 string (~30 KB) is posted to the iframe 10 times a second, causing noticeable garbage collection overhead and potential UI micro-stutters during heavy meeting video decoding.

---

## Extension Popup Controls Audit

### 1. SPA Navigation & Auth Gate Defect
- In `popup.js`, the startup check reads:
  ```javascript
  const token = await storage.get('user_token');
  const username = await storage.get('user_name');
  if (token && username) { showDashboard(username); } else { showAuth(); }
  ```
- On initial installation, `user_token` is null. The popup displays the Login / Signup form.
- The user must submit an email/password (which triggers an offline fallback if `localhost:5000` is unavailable) before seeing the dashboard with the PiP overlay switch.
- **Requirement R3 / Acceptance Criteria violation**: The popup should allow immediate enabling/disabling of the overlay without forcing the user through an authentication barrier.

### 2. Remote Assets & Offline Vulnerabilities
- Line 8 of `popup.html`:
  `<link href="https://fonts.googleapis.com/icon?family=Material+Icons" rel="stylesheet">`
  When offline, Material Icons fail to render, displaying text strings (`notifications_active`, `picture_in_picture_alt`, `send`).
- Line 152 of `popup.html`:
  `<audio id="sos-audio-siren" loop src="https://assets.mixkit.co/active_storage/sfx/995/995-preview.mp3"></audio>`
  Remote MP3 audio will fail when offline or on firewalled connections.

---

## Comprehensive List of Issues, Warnings & Required Fixes

| # | Component | Severity | Description | Required Fix |
|---|-----------|----------|-------------|--------------|
| 1 | `manifest.json` | **HIGH** | Invalid match pattern `"file://*/*meet_simulator.html*"` causes Chrome match pattern parser error | Replace with valid file match syntax: `"file:///*meet_simulator.html*"` or `"file:///*"` |
| 2 | `manifest.json` | **MEDIUM** | Missing modern Teams domain `https://teams.cloud.microsoft/*` in `host_permissions` and `content_scripts.matches` | Add `"https://teams.cloud.microsoft/*"` to host permissions and matches |
| 3 | `manifest.json` | **LOW** | Missing local host permissions (`http://localhost/*`, `http://127.0.0.1/*`) | Add `"http://localhost/*"`, `"http://127.0.0.1/*"` to `host_permissions` |
| 4 | `content.js` | **HIGH** | Dragging PiP over iframe causes mouse capture lockup and stuck drag state | Add `pipIframe.style.pointerEvents = 'none'` during drag; restore on `mouseup` |
| 5 | `content.js` | **MEDIUM** | PiP window lacks boundary clamping and can be dragged completely off-screen | Clamp `left` and `top` within `[0, window.innerWidth - width]` and `[0, window.innerHeight - height]` |
| 6 | `content.js` / `pip.js` | **HIGH** | Competing webcam capture loops in both content script and iframe causing camera conflicts | Unify webcam capture; let content script scrape or feed frames cleanly to iframe without duplicate `getUserMedia` |
| 7 | `content.js` | **MEDIUM** | Chat injection only supports Google Meet; Zoom and Teams selectors are missing | Add Zoom (`textarea.chat-box__chat-textarea`) and Teams (`div[data-tid="ckeditor-chatInput"]`) selectors |
| 8 | `content.js` | **MEDIUM** | React synthetic event bypass: setting `.value` on chat input does not notify React state | Call native setter `Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set.call(chatInput, text)` |
| 9 | `content.js` | **MEDIUM** | Frame capture sends base64 data URLs every 100ms causing garbage collection churn | Use transferable `ImageBitmap` via `postMessage([bitmap], [bitmap])` or keep capture and MediaPipe in consistent context |
| 10 | `popup.html` / `popup.js` | **HIGH** | Popup blocks PiP toggle behind login form on clean installation | Default to Dashboard view with guest access; make authentication purely optional |
| 11 | `popup.html` | **MEDIUM** | External Google Fonts and Mixkit audio fail when offline | Bundle Material Icons SVG/fonts locally and bundle siren audio in `assets/` |
| 12 | `popup.html` | **LOW** | Hardcoded extension ID `jiaadhpggiijifhdjapfpnoaoogdlnfg` in footer | Dynamically populate using `chrome.runtime.id` or remove static string |
| 13 | `background.js` | **MEDIUM** | Service worker lacks keep-alive, lifecycle listeners, and tab tracking | Implement `chrome.runtime.onInstalled`, state persistence, and clean message dispatch |
| 14 | `pip.js` | **MEDIUM** | Potential prototype collision by assigning `mpHands.H = mpHands.H || {}` | Verify and safeguard `mpHands.H` assignment so closure compiler prototype helpers are not overwritten |

---

## Concrete Interface Contracts for Other Modules

### Contract 1: Content Script <-> PiP Iframe PostMessage Protocol

#### Content Script -> PiP Iframe:
- **`process_frame`**:
  ```javascript
  pipIframe.contentWindow.postMessage({
    action: 'process_frame',
    dataUrl: string // (or imageBitmap: ImageBitmap)
  }, '*');
  ```
- **`set_mode`**:
  ```javascript
  pipIframe.contentWindow.postMessage({
    action: 'set_mode',
    mode: 'v2s' | 's2v'
  }, '*');
  ```
- **`shutdown`**:
  ```javascript
  pipIframe.contentWindow.postMessage({
    action: 'shutdown'
  }, '*');
  ```

#### PiP Iframe -> Content Script:
- **`SIGNBRIDGE_GESTURE`**:
  ```javascript
  window.parent.postMessage({
    type: 'SIGNBRIDGE_GESTURE',
    label: string // e.g. "good", "morning", "how are you"
  }, '*');
  ```

### Contract 2: Popup <-> Content Script Messaging Protocol

#### Popup -> Content Script (`chrome.tabs.sendMessage`):
- **`toggle_panel`**:
  ```javascript
  { action: 'toggle_panel', value: boolean }
  // Response: { success: boolean, status: 'started' | 'stopped' }
  ```
- **`get_panel_status`**:
  ```javascript
  { action: 'get_panel_status' }
  // Response: { active: boolean }
  ```

### Contract 3: Model Weights & Detection Engine Interface
- **Model weights**: Exposed globally as `window.SIGNBRIDGE_MODEL_WEIGHTS`.
- **Classes**: `["None", "good", "how are you", "morning"]`.
- **Feature Vector**: 68 Float32 values:
  - 42 normalized rotated (x, y) coordinates relative to wrist (0) and middle MCP (9).
  - 21 normalized Euclidean distances from wrist.
  - 5 inter-finger tip/knuckle distances.
- **Classification Result**:
  ```javascript
  {
    label: string,      // winning class name or "None"
    score: number,      // softmax confidence probability (0.0 - 1.0)
    speakText: boolean  // true only when majority threshold (>=5) is newly achieved
  }
  ```

### Contract 4: Sign Media Mapping Dictionary
- **Dictionary**: `SIGN_RESOURCES` in `pip.js`:
  ```javascript
  {
    'good': { type: 'video', file: 'sign_good.mp4' },
    'morning': { type: 'video', file: 'sign_morning.mp4' },
    'how are you': { type: 'image', file: 'sign_how_are_you.png' },
    'agree': { type: 'image', file: 'sign_agree.jpg' },
    'from': { type: 'image', file: 'sign_from.jpg' },
    'specific': { type: 'image', file: 'sign_specific.jpg' },
    'you': { type: 'image', file: 'sign_you.jpg' }
  }
  ```
- All media assets reside in `assets/` and are declared under `web_accessible_resources`.
