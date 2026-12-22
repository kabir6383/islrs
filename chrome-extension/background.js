// Background service worker for SignBridge Chrome Extension (Manifest V3)

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'load_model') {
    const weightsUrl = chrome.runtime.getURL('model_weights.json');
    console.log("SignBridge Background: Fetching model weights from extension package...");
    
    fetch(weightsUrl)
      .then(res => res.json())
      .then(data => {
        console.log("SignBridge Background: Model weights loaded successfully.");
        sendResponse({ success: true, data: data });
      })
      .catch(err => {
        console.error("SignBridge Background: Failed to fetch model weights:", err);
        sendResponse({ success: false, error: err.message || err });
      });
      
    return true; // Keeps the message channel open for async response
  } else if (request.action === 'fetch_local_asset') {
    const url = request.url;
    console.log("SignBridge Background: Fetching local asset to bypass CSP:", url);
    fetch(url)
      .then(res => {
        const contentType = res.headers.get('content-type');
        return res.arrayBuffer().then(buf => {
          // Convert ArrayBuffer to Base64 in chunks to prevent call stack size exceptions
          let binary = '';
          const bytes = new Uint8Array(buf);
          const len = bytes.byteLength;
          const chunk = 8192;
          for (let i = 0; i < len; i += chunk) {
            binary += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + chunk, len)));
          }
          const base64 = btoa(binary);
          sendResponse({ success: true, base64: base64, contentType: contentType });
        });
      })
      .catch(err => {
        console.error("SignBridge Background: Failed to fetch local asset:", err);
        sendResponse({ success: false, error: err.message || err });
      });
    return true; // Keeps the message channel open for async response
  }
});
