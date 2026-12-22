# Handoff Report: Specification Mining Survey 3 (MV3 Architecture, UI & Integration)

**Agent**: `teamwork_preview_spec_miner_survey_3`  
**Working Directory**: `C:\Users\muthu\OneDrive - ELCOT\Desktop\islrs\chrome-extension\.agents\teamwork_preview_spec_miner_survey_3`  
**Recipient**: `parent` (`d01acafe-67fc-488c-8949-868cd05da99d`)  
**Type**: Hard Handoff (Task Complete)

---

## 1. Observation

1. **Manifest Match Pattern Syntax Error**:
   - In `C:\Users\muthu\OneDrive - ELCOT\Desktop\islrs\chrome-extension\manifest.json`, line 42:
     ```json
     "file://*/*meet_simulator.html*",
     ```
     Chrome's URLPattern parser expects an empty host for the `file:` scheme (`file:///...`). The pattern `"file://*/*meet_simulator.html*"` has host `*`, which causes a match pattern grammar violation (`kInvalidHost`).
2. **Missing Modern Host Permissions**:
   - In `manifest.json`, lines 13-18 and 37-45:
     `host_permissions` lists `"https://meet.google.com/*"`, `"https://*.zoom.us/*"`, `"https://teams.microsoft.com/*"`, `"https://teams.live.com/*"`.
     The modern Microsoft Teams web domain `https://teams.cloud.microsoft/*` is missing from both `host_permissions` and `content_scripts.matches`. Local test origins (`http://localhost/*`, `http://127.0.0.1/*`) are in matches but absent from `host_permissions`.
3. **CSP & MediaPipe WASM Local Preloading**:
   - In `manifest.json`, line 7:
     ```json
     "content_security_policy": {
       "extension_pages": "script-src 'self' 'wasm-unsafe-eval'; object-src 'self';"
     }
     ```
   - In `C:\Users\muthu\OneDrive - ELCOT\Desktop\islrs\chrome-extension\pip.js`, lines 409-540:
     MediaPipe binary files (`libs/hands_solution_simd_wasm_bin.wasm`, `libs/hands_solution_packed_assets.data`, `libs/hands.binarypb`) are preloaded via local XHR into `ArrayBuffer` objects.
     `window.createMediapipeSolutionsWasm.wasmBinary` and `window.createMediapipeSolutionsPackedAssets.getPreloadedPackage` bypass all remote CDN `fetch()` requests inside Emscripten and `hands.js`. All 9 MediaPipe tracking files exist locally on disk in `libs/`.
4. **PiP Drag & Iframe Pointer Capture Lockup**:
   - In `C:\Users\muthu\OneDrive - ELCOT\Desktop\islrs\chrome-extension\content.js`, lines 194-222:
     ```javascript
     pipHeader.addEventListener('mousedown', (e) => {
       isDragging = true;
       startX = e.clientX;
       startY = e.clientY;
       ...
     });
     document.addEventListener('mousemove', (e) => {
       if (!isDragging) return;
       ...
       pipContainer.style.left = `${initialX + dx}px`;
       pipContainer.style.top = `${initialY + dy}px`;
     });
     ```
     When dragging downwards, the mouse cursor crosses `<iframe id="signbridge-pip-iframe">`. The iframe document intercepts `mousemove` and `mouseup` events. The parent document loses pointer events, causing the window to stutter or get trapped in permanent drag mode.
5. **Lack of Viewport Boundary Clamping**:
   - In `content.js`, lines 206-215, `dx` and `dy` are directly added without `Math.max(0, ...)` or `Math.min(viewport - size, ...)`. The overlay can be dragged entirely out of the viewport.
6. **Webcam Contention / Duplicate Capture Loops**:
   - In `content.js`, lines 114-146, `getDirectWebcamVideo()` calls `navigator.mediaDevices.getUserMedia(...)` on the host page.
   - In `pip.js`, lines 56-103 and line 452, `startDirectWebcam()` ALSO calls `navigator.mediaDevices.getUserMedia(...)` inside the iframe. At line 551, a 1.5s timeout starts it again if frames are 0.
7. **Chat Injection Limitations**:
   - In `content.js`, lines 263-273, `meetSelectors` only covers Google Meet (`textarea[name="chatTextInput"]`, etc.). No selectors exist for Zoom or MS Teams.
   - React synthetic events are not triggered when setting `chatInput.value = text` directly without the native prototype descriptor setter.
8. **Popup Auth Gate & External Remote Dependencies**:
   - In `C:\Users\muthu\OneDrive - ELCOT\Desktop\islrs\chrome-extension\popup.js`, lines 69-76:
     On a clean install with empty storage, `showAuth()` is displayed. The user must fill out and submit a login or signup form before reaching the dashboard where `toggle-meet-pip` is located.
   - In `C:\Users\muthu\OneDrive - ELCOT\Desktop\islrs\chrome-extension\popup.html`:
     Line 8 links to `https://fonts.googleapis.com/icon?family=Material+Icons`.
     Line 152 links to `https://assets.mixkit.co/active_storage/sfx/995/995-preview.mp3`.
     When offline, Material Icons render as plain text strings, and the SOS siren fails to play.
9. **Service Worker Inactivity**:
   - In `C:\Users\muthu\OneDrive - ELCOT\Desktop\islrs\chrome-extension\background.js`, lines 1-46:
     Only handles `load_model` and `fetch_local_asset`. It lacks keep-alive mechanisms, tab monitoring, and lifecycle handlers (`chrome.runtime.onInstalled`).

---

## 2. Logic Chain

1. From Observation 1, the match pattern `"file://*/*meet_simulator.html*"` uses a wildcard host for the `file:` scheme. In Chromium's match pattern grammar, `file:` URLs have an empty host. Therefore, Chrome flags this pattern as invalid upon loading unpacked extensions in developer mode. Fixing it to `"file:///*meet_simulator.html*"` or `"file:///*"` restores compliance.
2. From Observation 2, Microsoft migrated Teams to `teams.cloud.microsoft`. Omitting this domain prevents the content script from matching modern MS Teams meetings, directly violating Acceptance Criteria R1 and R2.
3. From Observation 3, MediaPipe execution requires WebAssembly evaluation. The MV3 CSP allows `'wasm-unsafe-eval'`, and `pip.js` supplies binary buffers directly into Emscripten memory hooks, meaning no external CDN network requests are triggered. The architecture for local offline MediaPipe inference inside `pip.html` is sound.
4. From Observation 4, browser iframes capture pointer events when the cursor hovers over them. Because `document.addEventListener('mousemove')` is bound in the outer window, pointer events over the iframe are swallowed. Setting `pointerEvents = 'none'` on the iframe during dragging guarantees uninterrupted pointer tracking.
5. From Observation 6, Windows media capture locks webcam hardware per process/stream unless explicitly shared. Competing `getUserMedia()` calls in both host and iframe cause camera race conditions and errors. Unifying capture under a single controller resolves this conflict.
6. From Observation 8, requiring an authentication submission before revealing the overlay toggle contradicts Acceptance Criterion 2 ("Action popup opens, allows enabling/disabling the overlay"). Defaulting to the Dashboard panel ensures zero-friction operation.

---

## 3. Caveats

- **Active Meeting Validation**: Live Google Meet, Zoom, and Teams video grids require an active authenticated meeting session. Verification in this survey was performed via static code analysis, DOM layout inspection, and Chromium command-line execution.
- **Model Weight Classes**: `model_weights.json` contains 4 classes (`None`, `good`, `how are you`, `morning`), whereas `assets/` contains media for 7 signs (`good`, `morning`, `how are you`, `agree`, `from`, `specific`, `you`). S2V gesture classification is restricted to the 3 trained gesture labels.

---

## 4. Conclusion

The ISLRS Chrome Extension has a solid foundation for offline MediaPipe WASM and MLP sign gesture classification. However, several critical integration defects prevent seamless operation:
1. Manifest syntax warning from invalid `file:` match pattern.
2. Host permission omissions for modern Teams (`teams.cloud.microsoft`).
3. Critical iframe pointer event capture bug causing stuck draggable PiP overlays.
4. Duplicate webcam capture contention between content script and iframe.
5. Popup authentication wall blocking immediate access to the PiP overlay switch.
6. Missing chat injection selectors for Zoom and MS Teams.

Addressing these 6 targeted issues will bring the extension into full compliance with Chrome Manifest V3 and satisfy all user acceptance criteria.

---

## 5. Verification Method

To independently verify the observations and findings:

1. **Manifest Validation**:
   ```bash
   python -c "import json; m = json.load(open('manifest.json')); print('Matches:', m['content_scripts'][0]['matches'])"
   ```
   Inspect line 42 to verify `"file://*/*meet_simulator.html*"`.
2. **Local Assets Verification**:
   ```bash
   python -c "import os; [print(f, os.path.exists('libs/' + f)) for f in ['hands.js', 'hands_solution_simd_wasm_bin.wasm', 'hands_solution_packed_assets.data', 'hands.binarypb']]"
   ```
3. **Inspect Popup Auth Wall**:
   Inspect `popup.js` lines 69-76 to confirm `showAuth()` is invoked whenever storage tokens are empty.
4. **Inspect Drag Pointer Event Capture**:
   Inspect `content.js` lines 194-222 to confirm `pipIframe.style.pointerEvents` is never modified during drag.
