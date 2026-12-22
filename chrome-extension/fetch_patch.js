/**
 * fetch_patch.js — ISLRS MediaPipe Asset Fetch Interceptor
 *
 * MUST be loaded as the FIRST <script> in pip.html, before hands.js.
 * MediaPipe's hands.js captures the `fetch` reference at module evaluation
 * time. By patching window.fetch here (before hands.js loads), MediaPipe's
 * internal fetch calls will use our interceptor and be served directly from
 * pre-loaded ArrayBuffers stored in window._islrsBlobCache.
 */
(function () {
  'use strict';

  function extractUrlString(url) {
    if (typeof url === 'string') return url;
    if (url && typeof url === 'object' && typeof url.url === 'string') return url.url;
    if (url && typeof url.href === 'string') return url.href;
    if (url && typeof url.toString === 'function') return url.toString();
    return '';
  }

  // --- Patch window.fetch ---
  var _origFetch = window.fetch;
  window.fetch = function (url, opts) {
    var urlStr = extractUrlString(url);
    if (urlStr) {
      var name = urlStr.split('/').pop().split('?')[0];
      var cache = window._islrsBlobCache;
      if (cache) {
        var entry = cache['libs/' + name] || cache[name];
        if (entry) {
          if (entry.buffer) {
            console.log('[ISLRS fetch_patch] Serving ArrayBuffer Response for:', name);
            var contentType = name.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream';
            return Promise.resolve(new Response(entry.buffer, {
              status: 200,
              statusText: 'OK',
              headers: { 'Content-Type': contentType }
            }));
          } else if (entry.blobUrl) {
            console.log('[ISLRS fetch_patch] fetch intercepted:', name, '→ blob URL');
            return _origFetch.call(window, entry.blobUrl);
          }
        }
      }
      if (urlStr.startsWith('chrome-extension://') || urlStr.startsWith('blob:')) {
        return _origFetch.call(window, urlStr);
      }
    }
    return _origFetch.call(window, url, opts);
  };

  // --- Patch XMLHttpRequest.prototype.open ---
  var _origOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url) {
    var extraArgs = Array.prototype.slice.call(arguments, 2);
    var urlStr = extractUrlString(url);
    if (urlStr) {
      var name = urlStr.split('/').pop().split('?')[0];
      var cache = window._islrsBlobCache;
      if (cache) {
        var entry = cache['libs/' + name] || cache[name];
        if (entry && entry.blobUrl) {
          console.log('[ISLRS fetch_patch] XHR intercepted:', name, '→ blob URL');
          url = entry.blobUrl;
        }
      }
    }
    return _origOpen.apply(this, [method, url].concat(extraArgs));
  };

  console.log('[ISLRS fetch_patch] fetch + XHR interceptors installed (pre-hands.js)');
})();
