(function () {

  // CSP bypass interceptors are ONLY needed when this script runs inside a content script
  // on a host page (e.g. Google Meet). When running inside the extension's own iframe
  // (pip.html), the extension can fetch its own chrome-extension:// resources directly.
  var isExtensionPage = (typeof window !== 'undefined' && window.location && window.location.protocol === 'chrome-extension:');

  if (!isExtensionPage) {
    // Override window.fetch to bypass strict website CSP connect-src blocks
    var originalFetch = window.fetch;
    window.fetch = function (url, options) {
      var urlStr = "";
      if (typeof url === 'string') {
        urlStr = url;
      } else if (url && url instanceof URL) {
        urlStr = url.href;
      } else if (url && typeof url === 'object' && typeof url.url === 'string') {
        urlStr = url.url;
      } else if (url && typeof url.toString === 'function') {
        urlStr = url.toString();
      }

      if (urlStr.startsWith('chrome-extension://')) {
        console.log("SignBridge: CSP bypass fetch for asset:", urlStr);
        return new Promise(function(resolve, reject) {
          chrome.runtime.sendMessage({ action: 'fetch_local_asset', url: urlStr }, function(response) {
            if (chrome.runtime.lastError) {
              reject(new Error(chrome.runtime.lastError.message));
            } else if (response && response.success) {
              var binaryString = atob(response.base64);
              var len = binaryString.length;
              var uint8 = new Uint8Array(len);
              for (var i = 0; i < len; i++) {
                uint8[i] = binaryString.charCodeAt(i);
              }
              var blob = new Blob([uint8], { type: response.contentType || 'application/wasm' });
              resolve(new Response(blob, { status: 200, statusText: 'OK' }));
            } else {
              reject(new Error((response && response.error) || "Failed to fetch asset via background"));
            }
          });
        });
      }
      return originalFetch.call(window, url, options);
    };

    // Override XMLHttpRequest to bypass strict website CSP connect-src blocks
    var originalXHR = window.XMLHttpRequest;
    window.XMLHttpRequest = function () {
      var xhr = new originalXHR();
      var isExtReq = false;
      var requestUrl = "";

      var origOpen = xhr.open;
      xhr.open = function (method, url, async, user, password) {
        requestUrl = url;
        if (typeof url === 'string' && url.startsWith('chrome-extension://')) {
          isExtReq = true;
        } else {
          return origOpen.apply(xhr, arguments);
        }
      };

      var origSend = xhr.send;
      xhr.send = function (data) {
        if (isExtReq) {
          console.log("SignBridge: XHR bypass for asset:", requestUrl);
          chrome.runtime.sendMessage({ action: 'fetch_local_asset', url: requestUrl }, function(response) {
            if (chrome.runtime.lastError || !response || !response.success) {
              var err = (chrome.runtime.lastError && chrome.runtime.lastError.message) || (response && response.error) || "XHR fetch failed";
              console.error("SignBridge XHR bypass failed:", err);
              Object.defineProperty(xhr, 'status', { value: 500, configurable: true });
              Object.defineProperty(xhr, 'statusText', { value: 'Error', configurable: true });
              if (xhr.onerror) xhr.onerror(new ProgressEvent('error'));
              if (xhr.onloadend) xhr.onloadend();
            } else {
              var binaryString = atob(response.base64);
              var len = binaryString.length;
              var uint8 = new Uint8Array(len);
              for (var i = 0; i < len; i++) {
                uint8[i] = binaryString.charCodeAt(i);
              }
              var arrayBuffer = uint8.buffer;

              Object.defineProperty(xhr, 'status', { value: 200, configurable: true });
              Object.defineProperty(xhr, 'statusText', { value: 'OK', configurable: true });
              Object.defineProperty(xhr, 'readyState', { value: 4, configurable: true });

              if (xhr.responseType === 'arraybuffer') {
                Object.defineProperty(xhr, 'response', { value: arrayBuffer, configurable: true });
              } else if (xhr.responseType === 'blob') {
                Object.defineProperty(xhr, 'response', { value: new Blob([uint8]), configurable: true });
              } else {
                var text = new TextDecoder('utf-8').decode(uint8);
                Object.defineProperty(xhr, 'response', { value: text, configurable: true });
                Object.defineProperty(xhr, 'responseText', { value: text, configurable: true });
              }

              if (xhr.onreadystatechange) xhr.onreadystatechange();
              if (xhr.onload) xhr.onload();
              if (xhr.onloadend) xhr.onloadend();
            }
          });
        } else {
          return origSend.apply(xhr, arguments);
        }
      };

      return xhr;
    };
  } // end CSP bypass guard

  var x;

  function aa(a) {
    var b = 0;
    return function () {
      return b < a.length ? { done: false, value: a[b++] } : { done: true };
    };
  }

  var ba = "function" == typeof Object.defineProperties ? Object.defineProperty : function (a, b, c) {
    if (a == Array.prototype || a == Object.prototype) return a;
    a[b] = c.value;
    return a;
  };

  function ca(a) {
    a = [
      "object" == typeof globalThis && globalThis,
      a,
      "object" == typeof window && window,
      "object" == typeof self && self,
      "object" == typeof global && global
    ];
    for (var b = 0; b < a.length; ++b) {
      var c = a[b];
      if (c && c.Math == Math) return c;
    }
    throw Error("Cannot find global object");
  }

  var y = ca(this);

  function B(a, b) {
    if (b) {
      var c = y;
      a = a.split(".");
      for (var d = 0; d < a.length - 1; d++) {
        var e = a[d];
        if (!(e in c)) break;
        c = c[e];
      }
      a = a[a.length - 1];
      d = c[a];
      b = b(d);
      if (b != d && null != b) {
        ba(c, a, { configurable: true, writable: true, value: b });
      }
    }
  }

  B("Symbol", function (a) {
    function b(g) {
      if (this instanceof b) throw new TypeError("Symbol is not a constructor");
      return new c(d + (g || "") + "_" + e++, g);
    }
    function c(g, f) {
      this.g = g;
      ba(this, "description", { configurable: true, writable: true, value: f });
    }
    if (a) return a;
    c.prototype.toString = function () {
      return this.g;
    };
    var d = "jscomp_symbol_" + (1E9 * Math.random() >>> 0) + "_", e = 0;
    return b;
  });

  B("Symbol.iterator", function (a) {
    if (a) return a;
    a = Symbol("Symbol.iterator");
    var b = "Array Int8Array Uint8Array Uint8ClampedArray Int16Array Uint16Array Int32Array Uint32Array Float32Array Float64Array".split(" ");
    for (var c = 0; c < b.length; c++) {
      var d = y[b[c]];
      if ("function" === typeof d && "function" != typeof d.prototype[a]) {
        ba(d.prototype, a, {
          configurable: true,
          writable: true,
          value: function () {
            return da(aa(this));
          }
        });
      }
    }
    return a;
  });

  function da(a) {
    a = { next: a };
    a[Symbol.iterator] = function () {
      return this;
    };
    return a;
  }

  function C(a) {
    var b = "undefined" != typeof Symbol && Symbol.iterator && a[Symbol.iterator];
    return b ? b.call(a) : { next: aa(a) };
  }

  function ea(a) {
    if (!(a instanceof Array)) {
      a = C(a);
      var b;
      var c = [];
      while (!(b = a.next()).done) {
        c.push(b.value);
      }
      a = c;
    }
    return a;
  }

  var fa = "function" == typeof Object.create ? Object.create : function (a) {
    function b() { }
    b.prototype = a;
    return new b;
  };

  var ha;
  if ("function" == typeof Object.setPrototypeOf) {
    ha = Object.setPrototypeOf;
  } else {
    var ia;
    a: {
      var ja = { a: true };
      var ka = {};
      try {
        ka.__proto__ = ja;
        ia = ka.a;
        break a;
      } catch (a) { }
      ia = false;
    }
    ha = ia ? function (a, b) {
      a.__proto__ = b;
      if (a.__proto__ !== b) throw new TypeError(a + " is not extensible");
      return a;
    } : null;
  }

  var la = ha;

  function D(a, b) {
    a.prototype = fa(b.prototype);
    a.prototype.constructor = a;
    if (la) {
      la(a, b);
    } else {
      for (var c in b) {
        if ("prototype" != c) {
          if (Object.defineProperties) {
            var d = Object.getOwnPropertyDescriptor(b, c);
            if (d) Object.defineProperty(a, c, d);
          } else {
            a[c] = b[c];
          }
        }
      }
    }
    a.ra = b.prototype;
  }

  function ma() {
    this.l = false;
    this.i = null;
    this.h = undefined;
    this.g = 1;
    this.u = this.o = 0;
    this.j = null;
  }

  function na(a) {
    if (a.l) throw new TypeError("Generator is already running");
    a.l = true;
  }

  ma.prototype.s = function (a) {
    this.h = a;
  };

  function oa(a, b) {
    a.j = { fa: b, ga: true };
    a.g = a.o || a.u;
  }

  ma.prototype.return = function (a) {
    this.j = { return: a };
    this.g = this.u;
  };

  function F(a, b, c) {
    a.g = c;
    return { value: b };
  }

  function pa(a) {
    this.g = new ma;
    this.h = a;
  }

  function qa(a, b) {
    na(a.g);
    var c = a.g.i;
    if (c) {
      return ra(a, "return" in c ? c["return"] : function (d) {
        return { value: d, done: true };
      }, b, a.g.return);
    }
    a.g.return(b);
    return G(a);
  }

  function ra(a, b, c, d) {
    try {
      var e = b.call(a.g.i, c);
      if (!(e instanceof Object)) throw new TypeError("Iterator result " + e + " is not an object");
      if (!e.done) {
        a.g.l = false;
        return e;
      }
      var g = e.value;
    } catch (f) {
      a.g.i = null;
      oa(a.g, f);
      return G(a);
    }
    a.g.i = null;
    d.call(a.g, g);
    return G(a);
  }

  function G(a) {
    while (a.g.g) {
      try {
        var b = a.h(a.g);
        if (b) {
          a.g.l = false;
          return { value: b.value, done: false };
        }
      } catch (c) {
        a.g.h = undefined;
        oa(a.g, c);
      }
    }
    a.g.l = false;
    if (a.g.j) {
      b = a.g.j;
      a.g.j = null;
      if (b.ga) throw b.fa;
      return { value: b.return, done: true };
    }
    return { value: undefined, done: true };
  }

  function sa(a) {
    this.next = function (b) {
      na(a.g);
      if (a.g.i) {
        b = ra(a, a.g.i.next, b, a.g.s);
      } else {
        a.g.s(b);
        b = G(a);
      }
      return b;
    };
    this.throw = function (b) {
      na(a.g);
      if (a.g.i) {
        b = ra(a, a.g.i["throw"], b, a.g.s);
      } else {
        oa(a.g, b);
        b = G(a);
      }
      return b;
    };
    this.return = function (b) {
      return qa(a, b);
    };
    this[Symbol.iterator] = function () {
      return this;
    };
  }

  function ta(a) {
    function b(d) {
      return a.next(d);
    }
    function c(d) {
      return a.throw(d);
    }
    return new Promise(function (d, e) {
      function g(f) {
        if (f.done) {
          d(f.value);
        } else {
          Promise.resolve(f.value).then(b, c).then(g, e);
        }
      }
      g(a.next());
    });
  }

  function I(a) {
    return ta(new sa(new pa(a)));
  }

  B("Promise", function (a) {
    function b(f) {
      this.h = 0;
      this.i = undefined;
      this.g = [];
      this.s = false;
      var h = this.j();
      try {
        f(h.resolve, h.reject);
      } catch (k) {
        h.reject(k);
      }
    }
    function c() {
      this.g = null;
    }
    function d(f) {
      return f instanceof b ? f : new b(function (h) { h(f); });
    }
    if (a) return a;
    c.prototype.h = function (f) {
      if (null == this.g) {
        this.g = [];
        var h = this;
        this.i(function () { h.l(); });
      }
      this.g.push(f);
    };
    var e = y.setTimeout;
    c.prototype.i = function (f) {
      e(f, 0);
    };
    c.prototype.l = function () {
      while (this.g && this.g.length) {
        var f = this.g;
        this.g = [];
        for (var h = 0; h < f.length; ++h) {
          var k = f[h];
          f[h] = null;
          try {
            k();
          } catch (l) {
            this.j(l);
          }
        }
      }
      this.g = null;
    };
    c.prototype.j = function (f) {
      this.i(function () { throw f; });
    };
    b.prototype.j = function () {
      function f(l) {
        return function (m) {
          if (!k) {
            k = true;
            l.call(h, m);
          }
        };
      }
      var h = this, k = false;
      return { resolve: f(this.D), reject: f(this.l) };
    };
    b.prototype.D = function (f) {
      if (f === this) {
        this.l(new TypeError("A Promise cannot resolve to itself"));
      } else if (f instanceof b) {
        this.H(f);
      } else {
        var h;
        a: switch (typeof f) {
          case "object":
            h = null != f;
            break a;
          case "function":
            h = true;
            break a;
          default:
            h = false;
        }
        if (h) {
          this.A(f);
        } else {
          this.o(f);
        }
      }
    };
    b.prototype.A = function (f) {
      var h = undefined;
      try {
        h = f.then;
      } catch (k) {
        this.l(k);
        return;
      }
      if ("function" == typeof h) {
        this.I(h, f);
      } else {
        this.o(f);
      }
    };
    b.prototype.l = function (f) {
      this.u(2, f);
    };
    b.prototype.o = function (f) {
      this.u(1, f);
    };
    b.prototype.u = function (f, h) {
      if (0 != this.h) {
        throw Error("Cannot settle(" + f + ", " + h + "): Promise already settled in state" + this.h);
      }
      this.h = f;
      this.i = h;
      if (2 === this.h) {
        this.G();
      }
      this.B();
    };
    b.prototype.G = function () {
      var f = this;
      e(function () {
        if (f.C()) {
          var h = y.console;
          if ("undefined" !== typeof h) {
            h.error(f.i);
          }
        }
      }, 1);
    };
    b.prototype.C = function () {
      if (this.s) return false;
      var f = y.CustomEvent, h = y.Event, k = y.dispatchEvent;
      if ("undefined" === typeof k) return true;
      if ("function" === typeof f) {
        f = new f("unhandledrejection", { cancelable: true });
      } else if ("function" === typeof h) {
        f = new h("unhandledrejection", { cancelable: true });
      } else {
        f = y.document.createEvent("CustomEvent");
        f.initCustomEvent("unhandledrejection", false, true, f);
      }
      f.promise = this;
      f.reason = this.i;
      return k(f);
    };
    b.prototype.B = function () {
      if (null != this.g) {
        for (var f = 0; f < this.g.length; ++f) {
          g.h(this.g[f]);
        }
        this.g = null;
      }
    };
    var g = new c;
    b.prototype.H = function (f) {
      var h = this.j();
      f.M(h.resolve, h.reject);
    };
    b.prototype.I = function (f, h) {
      var k = this.j();
      try {
        f.call(h, k.resolve, k.reject);
      } catch (l) {
        k.reject(l);
      }
    };
    b.prototype.then = function (f, h) {
      function k(p, n) {
        return "function" == typeof p ? function (q) {
          try {
            l(p(q));
          } catch (t) {
            m(t);
          }
        } : n;
      }
      var l, m;
      var r = new b(function (p, n) {
        l = p;
        m = n;
      });
      this.M(k(f, l), k(h, m));
      return r;
    };
    b.prototype.catch = function (f) {
      return this.then(undefined, f);
    };
    b.prototype.M = function (f, h) {
      function k() {
        switch (l.h) {
          case 1:
            f(l.i);
            break;
          case 2:
            h(l.i);
            break;
          default:
            throw Error("Unexpected state: " + l.h);
        }
      }
      var l = this;
      if (null == this.g) {
        g.h(k);
      } else {
        this.g.push(k);
      }
      this.s = true;
    };
    b.resolve = d;
    b.reject = function (f) {
      return new b(function (h, k) { k(f); });
    };
    b.race = function (f) {
      return new b(function (h, k) {
        for (var l = C(f), m = l.next(); !m.done; m = l.next()) {
          d(m.value).M(h, k);
        }
      });
    };
    b.all = function (f) {
      var h = C(f), k = h.next();
      return k.done ? d([]) : new b(function (l, m) {
        function r(q) {
          return function (t) {
            p[q] = t;
            n--;
            if (0 == n) l(p);
          };
        }
        var p = [], n = 0;
        do {
          p.push(undefined);
          n++;
          d(k.value).M(r(p.length - 1), m);
          k = h.next();
        } while (!k.done);
      });
    };
    return b;
  });

  function ua(a, b) {
    if (a instanceof String) {
      a += "";
    }
    var c = 0, d = false;
    var e = {
      next: function () {
        if (!d && c < a.length) {
          var g = c++;
          return { value: b(g, a[g]), done: false };
        }
        d = true;
        return { done: true, value: undefined };
      }
    };
    e[Symbol.iterator] = function () {
      return e;
    };
    return e;
  }

  var va = "function" == typeof Object.assign ? Object.assign : function (a, b) {
    for (var c = 1; c < arguments.length; c++) {
      var d = arguments[c];
      if (d) {
        for (var e in d) {
          if (Object.prototype.hasOwnProperty.call(d, e)) {
            a[e] = d[e];
          }
        }
      }
    }
    return a;
  };

  B("Object.assign", function (a) {
    return a || va;
  });

  B("Object.is", function (a) {
    return a ? a : function (b, c) {
      return b === c ? 0 !== b || 1 / b === 1 / c : b !== b && c !== c;
    };
  });

  B("Array.prototype.includes", function (a) {
    return a ? a : function (b, c) {
      var d = this;
      if (d instanceof String) {
        d = String(d);
      }
      var e = d.length;
      c = c || 0;
      for (0 > c && (c = Math.max(c + e, 0)); c < e; c++) {
        var g = d[c];
        if (g === b || Object.is(g, b)) return true;
      }
      return false;
    };
  });

  B("String.prototype.includes", function (a) {
    return a ? a : function (b, c) {
      if (null == this) {
        throw new TypeError("The 'this' value for String.prototype.includes must not be null or undefined");
      }
      if (b instanceof RegExp) {
        throw new TypeError("First argument to String.prototype.includes must not be a regular expression");
      }
      return -1 !== this.indexOf(b, c || 0);
    };
  });

  B("Array.prototype.keys", function (a) {
    return a ? a : function () {
      return ua(this, function (b) {
        return b;
      });
    };
  });

  var wa = this || self;

  function J(a, b) {
    a = a.split(".");
    var c = wa;
    if (!(a[0] in c) && "undefined" != typeof c.execScript) {
      c.execScript("var " + a[0]);
    }
    for (var d; a.length && (d = a.shift());) {
      if (!a.length && undefined !== b) {
        c[d] = b;
      } else if (c[d] && c[d] !== Object.prototype[d]) {
        c = c[d];
      } else {
        c = c[d] = {};
      }
    }
  }

  function K() {
    throw Error("Invalid UTF8");
  }

  function xa(a, b) {
    b = String.fromCharCode.apply(null, b);
    return null == a ? b : a + b;
  }

  var ya;
  var za = "undefined" !== typeof TextDecoder;
  var Aa;
  var Ba = "undefined" !== typeof TextEncoder;
  var Ca = {};
  var L = null;

  function Da(a) {
    var b = 0;
    Ea();
    b = Ca[b];
    var c = Array(Math.floor(a.length / 3)), d = b[64] || "", e = 0, g = 0;
    for (; e < a.length - 2; e += 3) {
      var f = a[e], h = a[e + 1], k = a[e + 2], l = b[f >> 2];
      f = b[(f & 3) << 4 | h >> 4];
      h = b[(h & 15) << 2 | k >> 6];
      k = b[k & 63];
      c[g++] = l + f + h + k;
    }
    l = 0;
    k = d;
    switch (a.length - e) {
      case 2:
        l = a[e + 1];
        k = b[(l & 15) << 2] || d;
      case 1:
        a = a[e];
        c[g] = b[a >> 2] + b[(a & 3) << 4 | l >> 4] + k + d;
    }
    return c.join("");
  }

  function Fa(a) {
    var b = a.length, c = 3 * b / 4;
    if (c % 3) {
      c = Math.floor(c);
    } else if (-1 != "=".indexOf(a[b - 1])) {
      c = -1 != "=".indexOf(a[b - 2]) ? c - 2 : c - 1;
    }
    var d = new Uint8Array(c), e = 0;
    Ga(a, function (g) {
      d[e++] = g;
    });
    return e !== c ? d.subarray(0, e) : d;
  }

  function Ga(a, b) {
    function c(k) {
      while (d < a.length) {
        var l = a.charAt(d++), m = L[l];
        if (null != m) return m;
        if (!/^[\s\xa0]*$/.test(l)) throw Error("Unknown base64 encoding at char: " + l);
      }
      return k;
    }
    Ea();
    var d = 0;
    while (1) {
      var e = c(-1), g = c(0), f = c(64), h = c(64);
      if (64 === h && -1 === e) break;
      b(e << 2 | g >> 4);
      if (64 != f) {
        b(g << 4 & 240 | f >> 2);
        if (64 != h) b(f << 6 & 192 | h);
      }
    }
  }

  function Ea() {
    if (!L) {
      L = {};
      var a = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789".split(""), b = ["+/=", "+/", "-_=", "-_.", "-_"], c = 0;
      for (; 5 > c; c++) {
        var d = a.concat(b[c].split(""));
        Ca[c] = d;
        for (var e = 0; e < d.length; e++) {
          var g = d[e];
          if (undefined === L[g]) {
            L[g] = e;
          }
        }
      }
    }
  }

  var Ha = "function" === typeof Uint8Array;

  function Ia(a) {
    return Ha && null != a && a instanceof Uint8Array;
  }

  var Ja;

  function Ka(a) {
    this.L = a;
    if (null !== a && 0 === a.length) throw Error("ByteString should be constructed with non-empty values");
  }

  var La = "function" === typeof Uint8Array.prototype.slice;
  var M = 0;
  var N = 0;

  function Ma(a, b) {
    if (a.constructor === Uint8Array) return a;
    if (a.constructor === ArrayBuffer) return new Uint8Array(a);
    if (a.constructor === Array) return new Uint8Array(a);
    if (a.constructor === String) return Fa(a);
    if (a.constructor === Ka) {
      if (!b && (b = a.L) && b.constructor === Uint8Array) return b;
      b = a.L;
      b = null == b || Ia(b) ? b : "string" === typeof b ? Fa(b) : null;
      return (a = a.L = b) ? new Uint8Array(a) : Ja || (Ja = new Uint8Array(0));
    }
    if (a instanceof Uint8Array) return new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
    throw Error("Type not convertible to a Uint8Array, expected a Uint8Array, an ArrayBuffer, a base64 encoded string, or Array of numbers");
  }

  function Na(a, b) {
    return Error("Invalid wire type: " + a + " (at position " + b + ")");
  }

  function Oa() {
    return Error("Failed to read varint, encoding is invalid.");
  }

  function Pa(a, b) {
    b = void 0 === b ? {} : b;
    b = void 0 === b.v ? false : b.v;
    this.h = null;
    this.g = this.i = this.j = 0;
    this.v = b;
    if (a) Qa(this, a);
  }

  function Qa(a, b) {
    a.h = Ma(b, a.v);
    a.j = 0;
    a.i = a.h.length;
    a.g = a.j;
  }

  Pa.prototype.reset = function () {
    this.g = this.j;
  };

  function O(a) {
    if (a.g > a.i) throw Error("Tried to read past the end of the data " + a.g + " > " + a.i);
  }

  function Q(a) {
    var b = a.h, c = b[a.g], d = c & 127;
    if (128 > c) {
      a.g += 1;
      O(a);
      return d;
    }
    c = b[a.g + 1];
    d |= (c & 127) << 7;
    if (128 > c) {
      a.g += 2;
      O(a);
      return d;
    }
    c = b[a.g + 2];
    d |= (c & 127) << 14;
    if (128 > c) {
      a.g += 3;
      O(a);
      return d;
    }
    c = b[a.g + 3];
    d |= (c & 127) << 21;
    if (128 > c) {
      a.g += 4;
      O(a);
      return d;
    }
    c = b[a.g + 4];
    a.g += 5;
    d |= (c & 15) << 28;
    if (128 > c) {
      O(a);
      return d;
    }
    if (128 <= b[a.g++] && 128 <= b[a.g++] && 128 <= b[a.g++] && 128 <= b[a.g++] && 128 <= b[a.g++]) throw Oa();
    O(a);
    return d;
  }

  var Ra = [];

  function Sa() {
    this.g = [];
  }

  Sa.prototype.length = function () {
    return this.g.length;
  };

  Sa.prototype.end = function () {
    var a = this.g;
    this.g = [];
    return a;
  };

  function R(a, b) {
    while (127 < b) {
      a.g.push(b & 127 | 128);
      b >>>= 7;
    }
    a.g.push(b);
  }

  function Ta(a) {
    var b = {}, c = void 0 === b.W ? false : b.W;
    this.l = { v: void 0 === b.v ? false : b.v };
    this.W = c;
    b = this.l;
    if (Ra.length) {
      c = Ra.pop();
      if (b) c.v = b.v;
      if (a) Qa(c, a);
      a = c;
    } else {
      a = new Pa(a, b);
    }
    this.g = a;
    this.j = this.g.g;
    this.h = this.i = -1;
  }

  Ta.prototype.reset = function () {
    this.g.reset();
    this.j = this.g.g;
    this.h = this.i = -1;
  };

  function Ua(a) {
    var b = a.g;
    if (b.g == b.i) return false;
    a.j = a.g.g;
    var c = Q(a.g) >>> 0;
    b = c >>> 3;
    c &= 7;
    if (!(0 <= c && 5 >= c)) throw Na(c, a.j);
    if (1 > b) throw Error("Invalid field number: " + b + " (at position " + a.j + ")");
    a.i = b;
    a.h = c;
    return true;
  }

  function Va(a) {
    switch (a.h) {
      case 0:
        if (0 != a.h) {
          Va(a);
        } else {
          a: {
            a = a.g;
            var b = a.g, c = b + 10;
            while (b < c) {
              if (0 === (a.h[b++] & 128)) {
                a.g = b;
                O(a);
                break a;
              }
            }
            throw Oa();
          }
        }
        break;
      case 1:
        a = a.g;
        a.g += 8;
        O(a);
        break;
      case 2:
        if (2 != a.h) {
          Va(a);
        } else {
          b = Q(a.g) >>> 0;
          a = a.g;
          a.g += b;
          O(a);
        }
        break;
      case 5:
        a = a.g;
        a.g += 4;
        O(a);
        break;
      case 3:
        b = a.i;
        do {
          if (!Ua(a)) throw Error("Unmatched start-group tag: stream EOF");
          if (4 == a.h) {
            if (a.i != b) throw Error("Unmatched end-group tag");
            break;
          }
          Va(a);
        } while (1);
        break;
      default:
        throw Na(a.h, a.j);
    }
  }

  var Wa = [];

  function Xa() {
    this.i = [];
    this.h = 0;
    this.g = new Sa;
  }

  function S(a, b) {
    if (0 !== b.length) {
      a.i.push(b);
      a.h += b.length;
    }
  }

  function Ya(a, b) {
    b = b.ca;
    if (b) {
      S(a, a.g.end());
      for (var c = 0; c < b.length; c++) {
        S(a, b[c]);
      }
    }
  }

  var T = "function" === typeof Symbol && "symbol" === typeof Symbol() ? Symbol(undefined) : undefined;

  function Za(a, b) {
    if (!Object.isFrozen(a)) {
      if (T) {
        a[T] |= b;
      } else if (undefined !== a.N) {
        a.N |= b;
      } else {
        Object.defineProperties(a, {
          N: { value: b, configurable: true, writable: true, enumerable: false }
        });
      }
    }
  }

  function $a(a) {
    var b;
    if (T) {
      b = a[T];
    } else {
      b = a.N;
    }
    return null == b ? 0 : b;
  }

  function U(a) {
    Za(a, 1);
    return a;
  }

  function ab(a) {
    return Array.isArray(a) ? !!($a(a) & 2) : false;
  }

  function bb(a) {
    if (!Array.isArray(a)) throw Error("cannot mark non-array as immutable");
    Za(a, 2);
  }

  function cb(a) {
    return null !== a && "object" === typeof a && !Array.isArray(a) && a.constructor === Object;
  }

  var db = Object.freeze(U([]));

  function eb(a) {
    if (ab(a.m)) throw Error("Cannot mutate an immutable Message");
  }

  var fb = "undefined" != typeof Symbol && "undefined" != typeof Symbol.hasInstance;

  function gb(a) {
    return { value: a, configurable: false, writable: false, enumerable: false };
  }

  function V(a, b, c) {
    if (-1 === b) return null;
    if (b >= a.i) return a.g ? a.g[b] : undefined;
    var d = (undefined === c ? 0 : c) && a.g;
    if (d) {
      var e = a.g[b];
      if (null != e) return e;
    }
    return a.m[b + a.h];
  }

  function W(a, b, c, d) {
    d = void 0 === d ? false : d;
    eb(a);
    if (b < a.i && !d) {
      a.m[b + a.h] = c;
    } else {
      (a.g || (a.g = a.m[a.i + a.h] = {}))[b] = c;
    }
  }

  function hb(a, b, c, d) {
    c = void 0 === c ? true : c;
    d = void 0 === d ? false : d;
    var e = V(a, b, d);
    if (null == e) {
      e = db;
    }
    if (ab(a.m)) {
      if (c) {
        bb(e);
        Object.freeze(e);
      }
    } else if (e === db || ab(e)) {
      e = U(e.slice());
      W(a, b, e, d);
    }
    return e;
  }

  function X(a, b, c) {
    var d = V(a, b);
    var e = null == d ? d : +d;
    return null == e ? (undefined === c ? 0 : c) : e;
  }

  function ib(a, b, c, d) {
    if (!a.j) a.j = {};
    var e = ab(a.m), g = a.j[c];
    if (!g) {
      var f = hb(a, c, true, void 0 === d ? false : d);
      g = [];
      e = e || ab(f);
      for (var h = 0; h < f.length; h++) {
        g[h] = new b(f[h]);
        if (e) bb(g[h].m);
      }
      if (e) {
        bb(g);
        Object.freeze(g);
      }
      a.j[c] = g;
    }
    return g;
  }

  function jb(a, b, c, d, e) {
    var g = void 0 === g ? false : g;
    eb(a);
    var f = ib(a, c, b, g);
    var h = d ? d : new c;
    var l = hb(a, b);
    if (undefined != e) {
      f.splice(e, 0, h);
      l.splice(e, 0, h.m);
    } else {
      f.push(h);
      l.push(h.m);
    }
    return h;
  }

  function kb(a, b) {
    a = V(a, b);
    return null == a ? 0 : a;
  }

  function lb(a, b) {
    a = V(a, b);
    return null == a ? "" : a;
  }

  function mb(a) {
    switch (typeof a) {
      case "number":
        return isFinite(a) ? a : String(a);
      case "object":
        if (a && !Array.isArray(a)) {
          if (Ia(a)) return Da(a);
          if (a instanceof Ka) {
            var b = a.L;
            b = null == b || "string" === typeof b ? b : Ha && b instanceof Uint8Array ? Da(b) : null;
            return (a.L = b) || "";
          }
        }
    }
    return a;
  }

  function nb(a) {
    var b = ob;
    b = void 0 === b ? pb : b;
    return qb(a, b);
  }

  function rb(a, b) {
    if (null != a) {
      if (Array.isArray(a)) {
        a = qb(a, b);
      } else if (cb(a)) {
        var c = {}, d;
        for (d in a) {
          c[d] = rb(a[d], b);
        }
        a = c;
      } else {
        a = b(a);
      }
      return a;
    }
  }

  function qb(a, b) {
    var c = a.slice();
    for (var d = 0; d < c.length; d++) {
      c[d] = rb(c[d], b);
    }
    if (Array.isArray(a) && $a(a) & 1) {
      U(c);
    }
    return c;
  }

  function ob(a) {
    if (a && "object" == typeof a && a.toJSON) return a.toJSON();
    a = mb(a);
    return Array.isArray(a) ? nb(a) : a;
  }

  function pb(a) {
    return Ia(a) ? new Uint8Array(a) : a;
  }

  function sb(a, b, c) {
    if (!a) a = tb;
    tb = null;
    var d = this.constructor.h;
    if (!a) a = d ? [d] : [];
    this.h = (d ? 0 : -1) - (this.constructor.g || 0);
    this.j = undefined;
    this.m = a;
    a: {
      d = this.m.length;
      a = d - 1;
      if (d) {
        d = this.m[a];
        if (cb(d)) {
          this.i = a - this.h;
          this.g = d;
          break a;
        }
      }
      if (undefined !== b && -1 < b) {
        this.i = Math.max(b, a + 1 - this.h);
        this.g = undefined;
      } else {
        this.i = Number.MAX_VALUE;
      }
    }
    if (c) {
      for (b = 0; b < c.length; b++) {
        a = c[b];
        if (a < this.i) {
          a += this.h;
          var e = this.m[a];
          if (e) {
            if (Array.isArray(e)) U(e);
          } else {
            this.m[a] = db;
          }
        } else {
          d = this.g || (this.g = this.m[this.i + this.h] = {});
          e = d[a];
          if (e) {
            if (Array.isArray(e)) U(e);
          } else {
            d[a] = db;
          }
        }
      }
    }
  }

  sb.prototype.toJSON = function () {
    return nb(this.m);
  };

  sb.prototype.toString = function () {
    return this.m.toString();
  };

  var tb;

  function ub() {
    sb.apply(this, arguments);
  }

  D(ub, sb);

  if (fb) {
    var vb = {};
    Object.defineProperties(ub, (vb[Symbol.hasInstance] = gb(function () {
      throw Error("Cannot perform instanceof checks for MutableMessage");
    }), vb));
  }

  function wb(a, b, c) {
    if (c) {
      var d = {}, e;
      for (e in c) {
        var g = c[e];
        var f = g.ja;
        if (!f) {
          d.F = g.pa || g.ha.P;
          if (g.ba) {
            d.U = xb(g.ba);
            f = function (h) {
              return function (k, l, m) {
                return h.F(k, l, m, h.U);
              };
            }(d);
          } else if (g.da) {
            d.T = yb(g.X.g, g.da);
            f = function (h) {
              return function (k, l, m) {
                return h.F(k, l, m, h.T);
              };
            }(d);
          } else {
            f = d.F;
          }
          g.ja = f;
        }
        f(b, a, g.X);
        d = { F: d.F, U: d.U, T: d.T };
      }
    }
    Ya(b, a);
  }

  var zb = Symbol();

  function Ab(a, b, c) {
    return a[zb] || (a[zb] = function (d, e) {
      return b(d, e, c);
    });
  }

  function Bb(a) {
    var b = a[zb];
    if (!b) {
      var c = Cb(a);
      b = function (d, e) {
        return Db(d, e, c);
      };
      a[zb] = b;
    }
    return b;
  }

  function Eb(a) {
    var b = a.ba;
    if (b) return Bb(b);
    if (b = a.oa) return Ab(a.X.g, b, a.da);
  }

  function Fb(a) {
    var b = Eb(a), c = a.X, d = a.ha.O;
    return b ? function (e, g) {
      return d(e, g, c, b);
    } : function (e, g) {
      return d(e, g, c);
    };
  }

  function Gb(a, b, c, d, e, g) {
    a = a();
    var f = 0;
    if (a.length && "number" !== typeof a[0]) {
      c(b, a[0]);
      f++;
    }
    for (; f < a.length;) {
      var h = a[f++];
      var k = f + 1;
      for (; k < a.length && "number" !== typeof a[k];) {
        k++;
      }
      var l = a[f++];
      var m = k - f;
      switch (m) {
        case 0:
          d(b, h, l);
          break;
        case 1:
          d(b, h, l, a[f++]);
          break;
        case 2:
          e(b, h, l, a[f++], a[f++]);
          break;
        case 3:
          var p = a[f++];
          var n = a[f++];
          var q = a[f++];
          if (Array.isArray(q)) {
            e(b, h, l, p, n, q);
          } else {
            g(b, h, l, p, n, q);
          }
          break;
        case 4:
          g(b, h, l, a[f++], a[f++], a[f++], a[f++]);
          break;
        default:
          throw Error("unexpected number of binary field arguments: " + m);
      }
    }
    return b;
  }

  var Hb = Symbol();

  function xb(a) {
    var b = a[Hb];
    if (!b) {
      var c = Ib(a);
      b = function (d, e) {
        return Jb(d, e, c);
      };
      a[Hb] = b;
    }
    return b;
  }

  function yb(a, b) {
    var c = a[Hb];
    if (!c) {
      c = function (d, e) {
        return wb(d, e, b);
      };
      a[Hb] = c;
    }
    return c;
  }

  var Kb = Symbol();

  function Lb(a, b) {
    a.push(b);
  }

  function Mb(a, b, c) {
    a.push(b, c.P);
  }

  function Nb(a, b, c, d, e) {
    var g = xb(e), f = c.P;
    a.push(b, function (h, k, l) {
      return f(h, k, l, d, g);
    });
  }

  function Ob(a, b, c, d, e, g) {
    var f = yb(d, g), h = c.P;
    a.push(b, function (k, l, m) {
      return h(k, l, m, d, f);
    });
  }

  function Ib(a) {
    var b = a[Kb];
    return b ? b : Gb(a, a[Kb] = [], Lb, Mb, Nb, Ob);
  }

  var Pb = Symbol();

  function Qb(a, b) {
    a[0] = b;
  }

  function Rb(a, b, c, d) {
    var e = c.O;
    a[b] = d ? function (g, f, h) {
      return e(g, f, h, d);
    } : e;
  }

  function Sb(a, b, c, d, e, g) {
    var f = c.O, h = Bb(e);
    a[b] = function (k, l, m) {
      return f(k, l, m, d, h, g);
    };
  }

  function Tb(a, b, c, d, e, g, f) {
    var h = c.O, k = Ab(d, e, g);
    a[b] = function (l, m, r) {
      return h(l, m, r, d, k, f);
    };
  }

  function Cb(a) {
    var b = a[Pb];
    return b ? b : Gb(a, a[Pb] = {}, Qb, Rb, Sb, Tb);
  }

  function Db(a, b, c) {
    while (Ua(b) && 4 != b.h) {
      var d = b.i, e = c[d];
      if (!e) {
        var g = c[0];
        if (g && (g = g[d])) {
          e = c[d] = Fb(g);
        }
      }
      if (!e || !e(b, a, d)) {
        var f = b;
        d = a;
        g = f.j;
        Va(f);
        if (!f.W) {
          var h = f.g.h;
          f = f.g.g;
          f = g === f ? Ja || (Ja = new Uint8Array(0)) : La ? h.slice(g, f) : new Uint8Array(h.subarray(g, f));
          var k = d.ca;
          if (k) {
            k.push(f);
          } else {
            d.ca = [f];
          }
        }
      }
    }
    return a;
  }

  function Ub(a, b, c) {
    if (Wa.length) {
      var d = Wa.pop();
      if (a) {
        Qa(d.g, a);
        d.i = -1;
        d.h = -1;
      }
      a = d;
    } else {
      a = new Ta(a);
    }
    try {
      return Db(new b, a, Cb(c));
    } finally {
      b = a.g;
      b.h = null;
      b.j = 0;
      b.i = 0;
      b.g = 0;
      b.v = false;
      a.i = -1;
      a.h = -1;
      if (100 > Wa.length) {
        Wa.push(a);
      }
    }
  }

  function Jb(a, b, c) {
    var d = c.length, e = 1 == d % 2, g = e ? 1 : 0;
    for (; g < d; g += 2) {
      (0, c[g + 1])(b, a, c[g]);
    }
    wb(a, b, e ? c[0] : undefined);
  }

  function Vb(a, b) {
    var c = new Xa;
    Jb(a, c, Ib(b));
    S(c, c.g.end());
    a = new Uint8Array(c.h);
    b = c.i;
    var d = b.length, e = 0;
    for (var g = 0; g < d; g++) {
      var f = b[g];
      a.set(f, e);
      e += f.length;
    }
    c.i = [a];
    return a;
  }

  function Wb(a, b) {
    return { O: a, P: b };
  }

  var Y = Wb(function (a, b, c) {
    if (5 !== a.h) return false;
    a = a.g;
    var d = a.h[a.g];
    var e = a.h[a.g + 1];
    var g = a.h[a.g + 2], f = a.h[a.g + 3];
    a.g += 4;
    O(a);
    e = (d << 0 | e << 8 | g << 16 | f << 24) >>> 0;
    a = 2 * (e >> 31) + 1;
    d = e >>> 23 & 255;
    e &= 8388607;
    W(b, c, 255 == d ? (e ? NaN : Infinity * a) : (0 == d ? a * Math.pow(2, -149) * e : a * Math.pow(2, d - 150) * (e + Math.pow(2, 23))));
    return true;
  }, function (a, b, c) {
    b = V(b, c);
    if (null != b) {
      R(a.g, 8 * c + 5);
      a = a.g;
      var d = b;
      d = (c = 0 > d ? 1 : 0) ? -d : d;
      if (0 === d) {
        if (0 < 1 / d) {
          M = N = 0;
        } else {
          N = 0;
          M = 2147483648;
        }
      } else if (isNaN(d)) {
        N = 0;
        M = 2147483647;
      } else if (3.4028234663852886E38 < d) {
        N = 0;
        M = (c << 31 | 2139095040) >>> 0;
      } else if (1.1754943508222875E-38 > d) {
        d = Math.round(d / Math.pow(2, -149));
        N = 0;
        M = (c << 31 | d) >>> 0;
      } else {
        b = Math.floor(Math.log(d) / Math.LN2);
        d *= Math.pow(2, -b);
        d = Math.round(8388608 * d);
        if (16777216 <= d) {
          ++b;
        }
        N = 0;
        M = (c << 31 | b + 127 << 23 | d & 8388607) >>> 0;
      }
      c = M;
      a.g.push(c >>> 0 & 255);
      a.g.push(c >>> 8 & 255);
      a.g.push(c >>> 16 & 255);
      a.g.push(c >>> 24 & 255);
    }
  });

  var Xb = Wb(function (a, b, c) {
    if (0 !== a.h) return false;
    var d = a.g, e = 128, g = 0, f = a = 0;
    for (; 4 > f && 128 <= e; f++) {
      e = d.h[d.g++];
      O(d);
      g |= (e & 127) << 7 * f;
    }
    if (128 <= e) {
      e = d.h[d.g++];
      O(d);
      g |= (e & 127) << 28;
      a |= (e & 127) >> 4;
    }
    if (128 <= e) {
      for (f = 0; 5 > f && 128 <= e; f++) {
        e = d.h[d.g++];
        O(d);
        a |= (e & 127) << 7 * f + 3;
      }
    }
    if (128 > e) {
      d = g >>> 0;
      e = a >>> 0;
      var h = e & 2147483648;
      if (h) {
        d = ~d + 1 >>> 0;
        e = ~e >>> 0;
        if (0 == d) e = e + 1 >>> 0;
      }
      d = 4294967296 * e + (d >>> 0);
    } else {
      throw Oa();
    }
    W(b, c, h ? -d : d);
    return true;
  }, function (a, b, c) {
    b = V(b, c);
    if (null != b && null != b) {
      R(a.g, 8 * c);
      a = a.g;
      var d = b;
      c = 0 > d;
      d = Math.abs(d);
      b = d >>> 0;
      d = Math.floor((d - b) / 4294967296);
      d >>>= 0;
      if (c) {
        d = ~d >>> 0;
        b = (~b >>> 0) + 1;
        if (4294967295 < b) {
          b = 0;
          d++;
          if (4294967295 < d) d = 0;
        }
      }
      M = b;
      N = d;
      c = M;
      for (b = N; 0 < b || 127 < c;) {
        a.g.push(c & 127 | 128);
        c = (c >>> 7 | b << 25) >>> 0;
        b >>>= 7;
      }
      a.g.push(c);
    }
  });

  var Yb = Wb(function (a, b, c) {
    if (0 !== a.h) return false;
    W(b, c, Q(a.g));
    return true;
  }, function (a, b, c) {
    b = V(b, c);
    if (null != b && null != b) {
      R(a.g, 8 * c);
      a = a.g;
      var d = b;
      if (0 <= d) {
        R(a, d);
      } else {
        for (b = 0; 9 > b; b++) {
          a.g.push(d & 127 | 128);
          d >>= 7;
        }
        a.g.push(1);
      }
    }
  });

  var Zb = Wb(function (a, b, c) {
    if (2 !== a.h) return false;
    var d = Q(a.g) >>> 0;
    a = a.g;
    var e = a.g;
    a.g += d;
    O(a);
    a = a.h;
    var g;
    if (za) {
      if (!ya) ya = new TextDecoder("utf-8", { fatal: true });
      g = ya.decode(a.subarray(e, e + d));
    } else {
      d = e + d;
      var f = [], h = null, k, l, m;
      while (e < d) {
        k = a[e++];
        if (128 > k) {
          f.push(k);
        } else if (224 > k) {
          if (e >= d) {
            K();
          } else {
            l = a[e++];
            if (194 > k || 128 !== (l & 192)) {
              e--;
              K();
            } else {
              f.push((k & 31) << 6 | l & 63);
            }
          }
        } else if (240 > k) {
          if (e >= d - 1) {
            K();
          } else {
            l = a[e++];
            if (128 !== (l & 192) || 224 === k && 160 > l || 237 === k && 160 <= l || 128 !== ((g = a[e++]) & 192)) {
              e--;
              K();
            } else {
              f.push((k & 15) << 12 | (l & 63) << 6 | g & 63);
            }
          }
        } else if (244 >= k) {
          if (e >= d - 2) {
            K();
          } else {
            l = a[e++];
            if (128 !== (l & 192) || 0 !== (k << 28) + (l - 144) >> 30 || 128 !== ((g = a[e++]) & 192) || 128 !== ((m = a[e++]) & 192)) {
              e--;
              K();
            } else {
              k = (k & 7) << 18 | (l & 63) << 12 | (g & 63) << 6 | m & 63;
              k -= 65536;
              f.push((k >> 10 & 1023) + 55296, (k & 1023) + 56320);
            }
          }
        } else {
          K();
        }
        if (8192 <= f.length) {
          h = xa(h, f);
          f.length = 0;
        }
      }
      g = xa(h, f);
    }
    W(b, c, g);
    return true;
  }, function (a, b, c) {
    b = V(b, c);
    if (null != b) {
      var d = false;
      d = void 0 === d ? false : d;
      if (Ba) {
        if (d && /(?:[^\uD800-\uDBFF]|^)[\uDC00-\uDFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(b)) {
          throw Error("Found an unpaired surrogate");
        }
        b = (Aa || (Aa = new TextEncoder)).encode(b);
      } else {
        var e = 0, g = new Uint8Array(3 * b.length), f = 0;
        for (; f < b.length; f++) {
          var h = b.charCodeAt(f);
          if (128 > h) {
            g[e++] = h;
          } else {
            if (2048 > h) {
              g[e++] = h >> 6 | 192;
            } else {
              if (55296 <= h && 57343 >= h) {
                if (56319 >= h && f < b.length) {
                  var k = b.charCodeAt(++f);
                  if (56320 <= k && 57343 >= k) {
                    h = 1024 * (h - 55296) + k - 56320 + 65536;
                    g[e++] = h >> 18 | 240;
                    g[e++] = h >> 12 & 63 | 128;
                    g[e++] = h >> 6 & 63 | 128;
                    g[e++] = h & 63 | 128;
                    continue;
                  } else {
                    f--;
                  }
                }
                if (d) throw Error("Found an unpaired surrogate");
                h = 65533;
              }
              g[e++] = h >> 12 | 224;
              g[e++] = h >> 6 & 63 | 128;
            }
            g[e++] = h & 63 | 128;
          }
        }
        b = g.subarray(0, e);
      }
      R(a.g, 8 * c + 2);
      R(a.g, b.length);
      S(a, a.g.end());
      S(a, b);
    }
  });

  var $b = Wb(function (a, b, c, d, e) {
    if (2 !== a.h) return false;
    b = jb(b, c, d);
    c = a.g.i;
    d = Q(a.g) >>> 0;
    var g = a.g.g + d, f = g - c;
    if (0 >= f) {
      a.g.i = g;
      e(b, a);
      f = g - a.g.g;
    }
    if (f) {
      throw Error("Message parsing ended unexpectedly. Expected to read " + d + " bytes, instead read " + (d - f) + " bytes, either the data ended unexpectedly or the message misreported its own length");
    }
    a.g.g = g;
    a.g.i = c;
    return true;
  }, function (a, b, c, d, e) {
    b = ib(b, d, c);
    if (null != b) {
      for (d = 0; d < b.length; d++) {
        var g = a;
        R(g.g, 8 * c + 2);
        var f = g.g.end();
        S(g, f);
        f.push(g.h);
        g = f;
        e(b[d], a);
        f = a;
        var h = g.pop();
        for (h = f.h + f.g.length() - h; 127 < h;) {
          g.push(h & 127 | 128);
          h >>>= 7;
          f.h++;
        }
        g.push(h);
        f.h++;
      }
    }
  });

  function Z() {
    ub.apply(this, arguments);
  }

  D(Z, ub);

  if (fb) {
    var ac = {};
    Object.defineProperties(Z, (ac[Symbol.hasInstance] = gb(Object[Symbol.hasInstance]), ac));
  }

  function bc(a) {
    Z.call(this, a);
  }

  D(bc, Z);

  function cc() {
    return [1, Yb, 2, Y, 3, Zb, 4, Zb];
  }

  function dc(a) {
    Z.call(this, a, -1, ec);
  }

  D(dc, Z);

  dc.prototype.addClassification = function (a, b) {
    jb(this, 1, bc, a, b);
    return this;
  };

  function fc() {
    return [1, $b, bc, cc];
  }

  var ec = [1];

  function gc(a) {
    Z.call(this, a);
  }

  D(gc, Z);

  function hc() {
    return [1, Y, 2, Y, 3, Y, 4, Y, 5, Y];
  }

  function ic(a) {
    Z.call(this, a, -1, jc);
  }

  D(ic, Z);

  function kc() {
    return [1, $b, gc, hc];
  }

  var jc = [1];

  function lc(a) {
    Z.call(this, a);
  }

  D(lc, Z);

  function mc() {
    return [1, Y, 2, Y, 3, Y, 4, Y, 5, Y, 6, Xb];
  }

  function nc(a, b, c) {
    c = a.createShader(0 === c ? a.VERTEX_SHADER : a.FRAGMENT_SHADER);
    a.shaderSource(c, b);
    a.compileShader(c);
    if (!a.getShaderParameter(c, a.COMPILE_STATUS)) {
      throw Error("Could not compile WebGL shader.\n\n" + a.getShaderInfoLog(c));
    }
    return c;
  }

  function oc(a) {
    return ib(a, bc, 1).map(function (b) {
      return {
        index: kb(b, 1),
        score: X(b, 2),
        label: null != V(b, 3) ? lb(b, 3) : undefined,
        displayName: null != V(b, 4) ? lb(b, 4) : undefined
      };
    });
  }

  function pc(a) {
    return {
      x: X(a, 1),
      y: X(a, 2),
      z: X(a, 3),
      visibility: null != V(a, 4) ? X(a, 4) : undefined
    };
  }

  function qc(a) {
    return a.map(function (b) {
      return ib(Ub(b, ic, kc), gc, 1).map(pc);
    });
  }

  function rc(a, b) {
    this.h = a;
    this.g = b;
    this.l = 0;
  }

  function sc(a, b, c) {
    tc(a, b);
    if ("function" === typeof a.g.canvas.transferToImageBitmap) {
      return Promise.resolve(a.g.canvas.transferToImageBitmap());
    }
    if (c) {
      return Promise.resolve(a.g.canvas);
    }
    if ("function" === typeof createImageBitmap) {
      return createImageBitmap(a.g.canvas);
    }
    if (undefined === a.i) {
      a.i = document.createElement("canvas");
    }
    return new Promise(function (d) {
      a.i.height = a.g.canvas.height;
      a.i.width = a.g.canvas.width;
      a.i.getContext("2d", {}).drawImage(a.g.canvas, 0, 0, a.g.canvas.width, a.g.canvas.height);
      d(a.i);
    });
  }

  function tc(a, b) {
    var c = a.g;
    if (undefined === a.o) {
      var d = nc(c, "\n  attribute vec2 aVertex;\n  attribute vec2 aTex;\n  varying vec2 vTex;\n  void main(void) {\n    gl_Position = vec4(aVertex, 0.0, 1.0);\n    vTex = aTex;\n  }", 0);
      var e = nc(c, "\n  precision mediump float;\n  varying vec2 vTex;\n  uniform sampler2D sampler0;\n  void main(){\n    gl_FragColor = texture2D(sampler0, vTex);\n  }", 1);
      var g = c.createProgram();
      c.attachShader(g, d);
      c.attachShader(g, e);
      c.linkProgram(g);
      if (!c.getProgramParameter(g, c.LINK_STATUS)) {
        throw Error("Could not compile WebGL program.\n\n" + c.getProgramInfoLog(g));
      }
      d = a.o = g;
      c.useProgram(d);
      e = c.getUniformLocation(d, "sampler0");
      a.j = {
        K: c.getAttribLocation(d, "aVertex"),
        J: c.getAttribLocation(d, "aTex"),
        qa: e
      };
      a.u = c.createBuffer();
      c.bindBuffer(c.ARRAY_BUFFER, a.u);
      c.enableVertexAttribArray(a.j.K);
      c.vertexAttribPointer(a.j.K, 2, c.FLOAT, false, 0, 0);
      c.bufferData(c.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 1, 1, 1, 1, -1]), c.STATIC_DRAW);
      c.bindBuffer(c.ARRAY_BUFFER, null);
      a.s = c.createBuffer();
      c.bindBuffer(c.ARRAY_BUFFER, a.s);
      c.enableVertexAttribArray(a.j.J);
      c.vertexAttribPointer(a.j.J, 2, c.FLOAT, false, 0, 0);
      c.bufferData(c.ARRAY_BUFFER, new Float32Array([0, 1, 0, 0, 1, 0, 1, 1]), c.STATIC_DRAW);
      c.bindBuffer(c.ARRAY_BUFFER, null);
      c.uniform1i(e, 0);
    }
    d = a.j;
    c.useProgram(a.o);
    c.canvas.width = b.width;
    c.canvas.height = b.height;
    c.viewport(0, 0, b.width, b.height);
    c.activeTexture(c.TEXTURE0);
    a.h.bindTexture2d(b.glName);
    c.enableVertexAttribArray(d.K);
    c.bindBuffer(c.ARRAY_BUFFER, a.u);
    c.vertexAttribPointer(d.K, 2, c.FLOAT, false, 0, 0);
    c.enableVertexAttribArray(d.J);
    c.bindBuffer(c.ARRAY_BUFFER, a.s);
    c.vertexAttribPointer(d.J, 2, c.FLOAT, false, 0, 0);
    c.bindFramebuffer(c.DRAW_FRAMEBUFFER ? c.DRAW_FRAMEBUFFER : c.FRAMEBUFFER, null);
    c.clearColor(0, 0, 0, 0);
    c.clear(c.COLOR_BUFFER_BIT);
    c.colorMask(true, true, true, true);
    c.drawArrays(c.TRIANGLE_FAN, 0, 4);
    c.disableVertexAttribArray(d.K);
    c.disableVertexAttribArray(d.J);
    c.bindBuffer(c.ARRAY_BUFFER, null);
    a.h.bindTexture2d(0);
  }

  function uc(a) {
    this.g = a;
  }

  var vc = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 4, 1, 96, 0, 0, 3, 2, 1, 0, 10, 9, 1, 7, 0, 65, 0, 253, 15, 26, 11]);

  function wc(a, b) {
    return b + a;
  }

  function xc(a, b) {
    window[a] = b;
  }

  function yc(a) {
    var b = document.createElement("script");
    b.setAttribute("src", a);
    if (typeof a === 'string' && !a.startsWith('chrome-extension://')) {
      b.setAttribute("crossorigin", "anonymous");
    }
    return new Promise(function (c) {
      b.addEventListener("load", function () {
        c();
      }, false);
      b.addEventListener("error", function (e) {
        console.error("ISLRS: Failed to load dependency script:", a, e);
        c();
      }, false);
      document.body.appendChild(b);
    });
  }

  function zc() {
    return I(function (a) {
      switch (a.g) {
        case 1:
          a.o = 2;
          return F(a, WebAssembly.instantiate(vc), 4);
        case 4:
          a.g = 3;
          a.o = 0;
          break;
        case 2:
          a.o = 0;
          a.j = null;
          return a.return(false);
        case 3:
          return a.return(true);
      }
    });
  }

  function Ac(a) {
    this.g = a;
    this.listeners = {};
    this.j = {};
    this.H = {};
    this.o = {};
    this.u = {};
    this.I = this.s = this.$ = true;
    this.D = Promise.resolve();
    this.Z = "";
    this.C = {};
    this.locateFile = a && a.locateFile || wc;
    if ("object" === typeof window) {
      var b = window.location.pathname.toString().substring(0, window.location.pathname.toString().lastIndexOf("/")) + "/";
    } else if ("undefined" !== typeof location) {
      b = location.pathname.toString().substring(0, location.pathname.toString().lastIndexOf("/")) + "/";
    } else {
      throw Error("solutions can only be loaded on a web page or in a web worker");
    }
    this.aa = b;
    if (a.options) {
      b = C(Object.keys(a.options));
      for (var c = b.next(); !c.done; c = b.next()) {
        c = c.value;
        var d = a.options[c].default;
        if (undefined !== d) {
          this.j[c] = "function" === typeof d ? d() : d;
        }
      }
    }
  }

  x = Ac.prototype;
  x.close = function () {
    if (this.i) this.i.delete();
    return Promise.resolve();
  };

  function Bc(a) {
    var b, c, d, e, g, f, h, k, l, m, r;
    return I(function (p) {
      switch (p.g) {
        case 1:
          if (!a.$) return p.return();
          b = void 0 === a.g.files ? [] : ("function" === typeof a.g.files ? a.g.files(a.j) : a.g.files);
          return F(p, zc(), 2);
        case 2:
          c = p.h;
          if ("object" === typeof window) {
            xc("createMediapipeSolutionsWasm", Object.assign({ locateFile: a.locateFile, wasmBinary: a.g.wasmBinary }, window.createMediapipeSolutionsWasm || {}));
            xc("createMediapipeSolutionsPackedAssets", Object.assign({ locateFile: a.locateFile }, window.createMediapipeSolutionsPackedAssets || {}));
            f = b.filter(function (n) { return void 0 !== n.data; });
            h = b.filter(function (n) { return void 0 === n.data; });
            k = Promise.all(f.map(function (n) {
              var q = Cc(a, n.url);
              if (void 0 !== n.path) {
                var t = n.path;
                q = q.then(function (w) {
                  a.overrideFile(t, w);
                  return Promise.resolve(w);
                });
              }
              return q;
            }));
            l = Promise.all(h.map(function (n) {
              return void 0 === n.simd || n.simd && c || !n.simd && !c ? yc(a.locateFile(n.url, a.aa)) : Promise.resolve();
            })).then(function () {
              var n, q, t;
              return I(function (w) {
                if (1 == w.g) {
                  n = window.createMediapipeSolutionsWasm;
                  q = window.createMediapipeSolutionsPackedAssets;
                  t = a;
                  return F(w, n(Object.assign({}, q, { locateFile: a.locateFile, wasmBinary: a.g.wasmBinary || (window.createMediapipeSolutionsWasm && window.createMediapipeSolutionsWasm.wasmBinary) })), 2);
                }
                t.h = w.h;
                w.g = 0;
              });
            });
            m = function () {
              return I(function (n) {
                if (a.g.graph && a.g.graph.url) {
                  n = F(n, Cc(a, a.g.graph.url), 0);
                } else {
                  n.g = 0;
                  n = undefined;
                }
                return n;
              });
            }();
            return F(p, Promise.all([l, k, m]), 7);
          }
          if ("function" !== typeof importScripts) throw Error("solutions can only be loaded on a web page or in a web worker");
          d = b.filter(function (n) {
            return void 0 === n.simd || n.simd && c || !n.simd && !c;
          }).map(function (n) {
            return a.locateFile(n.url, a.aa);
          });
          importScripts.apply(null, ea(d));
          e = a;
          return F(p, createMediapipeSolutionsWasm(Module), 6);
        case 6:
          e.h = p.h;
          a.l = new OffscreenCanvas(1, 1);
          a.h.canvas = a.l;
          g = a.h.GL.createContext(a.l, { antialias: false, alpha: false, na: "undefined" !== typeof WebGL2RenderingContext ? 2 : 1 });
          a.h.GL.makeContextCurrent(g);
          p.g = 4;
          break;
        case 7:
          a.l = document.createElement("canvas");
          r = a.l.getContext("webgl2", {});
          if (!r) {
            r = a.l.getContext("webgl", {});
            if (!r) {
              alert("Failed to create WebGL canvas context when passing video frame.");
              return p.return();
            }
          }
          a.G = r;
          a.h.canvas = a.l;
          a.h.createContext(a.l, true, true, {});
        case 4:
          a.i = new a.h.SolutionWasm;
          a.$ = false;
          p.g = 0;
      }
    });
  }

  function Dc(a) {
    var b, c, d, e, g, f, h, k;
    return I(function (l) {
      if (1 == l.g) {
        if (a.g.graph && a.g.graph.url && a.Z === a.g.graph.url) {
          return l.return();
        }
        a.s = true;
        if (!a.g.graph || !a.g.graph.url) {
          l.g = 2;
          return;
        }
        a.Z = a.g.graph.url;
        return F(l, Cc(a, a.g.graph.url), 3);
      }
      if (2 != l.g) {
        b = l.h;
        a.i.loadGraph(b);
      }
      c = C(Object.keys(a.C));
      for (d = c.next(); !d.done; d = c.next()) {
        e = d.value;
        a.i.overrideFile(e, a.C[e]);
      }
      a.C = {};
      if (a.g.listeners) {
        for (g = C(a.g.listeners), f = g.next(); !f.done; f = g.next()) {
          h = f.value;
          Ec(a, h);
        }
      }
      k = a.j;
      a.j = {};
      a.setOptions(k);
      l.g = 0;
    });
  }

  x.reset = function () {
    var a = this;
    return I(function (b) {
      if (a.i) {
        a.i.reset();
        a.o = {};
        a.u = {};
      }
      b.g = 0;
    });
  };

  x.setOptions = function (a, b) {
    var c = this;
    b = b || this.g.options;
    if (b) {
      var d = [], e = [], g = {}, f = C(Object.keys(a)), h = f.next();
      for (; !h.done; g = { R: g.R, S: g.S }, h = f.next()) {
        var k = h.value;
        if (!(k in this.j && this.j[k] === a[k])) {
          this.j[k] = a[k];
          h = b[k];
          if (undefined !== h) {
            if (h.onChange) {
              g.R = h.onChange;
              g.S = a[k];
              d.push(function (l) {
                return function () {
                  var m;
                  return I(function (r) {
                    if (1 == r.g) return F(r, l.R(l.S), 2);
                    m = r.h;
                    if (true === m) {
                      c.s = true;
                    }
                    r.g = 0;
                  });
                };
              }(g));
            }
            if (h.graphOptionXref) {
              var valObj = {
                valueNumber: 1 === h.type ? a[k] : 0,
                valueBoolean: 0 === h.type ? a[k] : false,
                valueString: 2 === h.type ? a[k] : ""
              };
              h = Object.assign(Object.assign(Object.assign({}, { calculatorName: "", calculatorIndex: 0 }), h.graphOptionXref), valObj);
              e.push(h);
            }
          }
        }
      }
      if (0 !== d.length || 0 !== e.length) {
        this.s = true;
        this.B = (void 0 === this.B ? [] : this.B).concat(e);
        this.A = (void 0 === this.A ? [] : this.A).concat(d);
      }
    }
  };

  function Fc(a) {
    var b, c, d, e, g, f, h;
    return I(function (k) {
      switch (k.g) {
        case 1:
          if (!a.s) return k.return();
          if (!a.A) {
            k.g = 2;
            break;
          }
          b = C(a.A);
          c = b.next();
        case 3:
          if (c.done) {
            k.g = 5;
            break;
          }
          d = c.value;
          return F(k, d(), 4);
        case 4:
          c = b.next();
          k.g = 3;
          break;
        case 5:
          a.A = undefined;
        case 2:
          if (a.B) {
            e = new a.h.GraphOptionChangeRequestList;
            g = C(a.B);
            for (f = g.next(); !f.done; f = g.next()) {
              h = f.value;
              e.push_back(h);
            }
            a.i.changeOptions(e);
            e.delete();
            a.B = undefined;
          }
          a.s = false;
          k.g = 0;
      }
    });
  }

  x.initialize = function () {
    var a = this;
    return I(function (b) {
      return 1 == b.g ? F(b, Bc(a), 2) : (3 != b.g ? F(b, Dc(a), 3) : F(b, Fc(a), 0));
    });
  };

  function Cc(a, b) {
    var c, d;
    return I(function (e) {
      if (a.H && b in a.H) return e.return(a.H[b]);
      c = a.locateFile(b, "");
      d = new Promise(function (resolve, reject) {
        var xhr = new XMLHttpRequest();
        xhr.open('GET', c, true);
        xhr.responseType = 'arraybuffer';
        xhr.onload = function () {
          if ((xhr.status === 200 || xhr.status === 0) && xhr.response && xhr.response.byteLength > 0) {
            resolve(xhr.response);
          } else {
            fetch(c).then(function (g) { return g.arrayBuffer(); }).then(resolve, reject);
          }
        };
        xhr.onerror = function () {
          fetch(c).then(function (g) { return g.arrayBuffer(); }).then(resolve, reject);
        };
        xhr.send(null);
      });
      a.H[b] = d;
      return e.return(d);
    });
  }

  x.overrideFile = function (a, b) {
    if (this.i) {
      this.i.overrideFile(a, b);
    } else {
      this.C[a] = b;
    }
  };

  x.clearOverriddenFiles = function () {
    this.C = {};
    if (this.i) this.i.clearOverriddenFiles();
  };

  x.send = function (a, b) {
    var c = this, d, e, g, f, h, k, l, m, r;
    return I(function (p) {
      switch (p.g) {
        case 1:
          if (!c.g.inputs) return p.return();
          d = 1E3 * (void 0 === b || null === b ? performance.now() : b);
          return F(p, c.D, 2);
        case 2:
          return F(p, c.initialize(), 3);
        case 3:
          e = new c.h.PacketDataList;
          g = C(Object.keys(a));
          for (f = g.next(); !f.done; f = g.next()) {
            h = f.value;
            k = c.g.inputs[h];
            if (k) {
              a: {
                var n = a[h];
                switch (k.type) {
                  case "video":
                    var q = c.o[k.stream];
                    if (!q) {
                      q = new rc(c.h, c.G);
                      c.o[k.stream] = q;
                    }
                    if (0 === q.l) {
                      q.l = q.h.createTexture();
                    }
                    if ("undefined" !== typeof HTMLVideoElement && n instanceof HTMLVideoElement) {
                      var t = n.videoWidth;
                      var w = n.videoHeight;
                    } else if ("undefined" !== typeof HTMLImageElement && n instanceof HTMLImageElement) {
                      t = n.naturalWidth;
                      w = n.naturalHeight;
                    } else {
                      t = n.width;
                      w = n.height;
                    }
                    w = { glName: q.l, width: t, height: w };
                    t = q.g;
                    t.canvas.width = w.width;
                    t.canvas.height = w.height;
                    t.activeTexture(t.TEXTURE0);
                    q.h.bindTexture2d(q.l);
                    t.texImage2D(t.TEXTURE_2D, 0, t.RGBA, t.RGBA, t.UNSIGNED_BYTE, n);
                    q.h.bindTexture2d(0);
                    q = w;
                    break a;
                  case "detections":
                    q = c.o[k.stream];
                    if (!q) {
                      q = new uc(c.h);
                      c.o[k.stream] = q;
                    }
                    if (!q.data) {
                      q.data = new q.g.DetectionListData;
                    }
                    q.data.reset(n.length);
                    for (w = 0; w < n.length; ++w) {
                      t = n[w];
                      var v = q.data, A = v.setBoundingBox, H = w;
                      var E = t.ea;
                      var u = new lc;
                      W(u, 1, E.ka);
                      W(u, 2, E.la);
                      W(u, 3, E.height);
                      W(u, 4, E.width);
                      W(u, 5, E.rotation);
                      W(u, 6, E.ia);
                      E = Vb(u, mc);
                      A.call(v, H, E);
                      if (t.Y) {
                        for (v = 0; v < t.Y.length; ++v) {
                          u = t.Y[v];
                          var z = u.visibility ? true : false;
                          A = q.data;
                          H = A.addNormalizedLandmark;
                          E = w;
                          u = Object.assign(Object.assign({}, u), { visibility: z ? u.visibility : 0 });
                          z = new gc;
                          W(z, 1, u.x);
                          W(z, 2, u.y);
                          W(z, 3, u.z);
                          if (u.visibility) W(z, 4, u.visibility);
                          u = Vb(z, hc);
                          H.call(A, E, u);
                        }
                      }
                      if (t.V) {
                        for (v = 0; v < t.V.length; ++v) {
                          A = q.data;
                          H = A.addClassification;
                          E = w;
                          u = t.V[v];
                          z = new bc;
                          W(z, 2, u.score);
                          if (u.index) W(z, 1, u.index);
                          if (u.label) W(z, 3, u.label);
                          if (u.displayName) W(z, 4, u.displayName);
                          u = Vb(z, cc);
                          H.call(A, E, u);
                        }
                      }
                    }
                    q = q.data;
                    break a;
                  default:
                    q = {};
                }
              }
              l = q;
              m = k.stream;
              switch (k.type) {
                case "video":
                  e.pushTexture2d(Object.assign(Object.assign({}, l), { stream: m, timestamp: d }));
                  break;
                case "detections":
                  r = l;
                  r.stream = m;
                  r.timestamp = d;
                  e.pushDetectionList(r);
                  break;
                default:
                  throw Error("Unknown input config type: '" + k.type + "'");
              }
            }
          }
          c.i.send(e);
          return F(p, c.D, 4);
        case 4:
          e.delete();
          p.g = 0;
      }
    });
  };

  function Gc(a, b, c) {
    var d, e, g, f, h, k, l, m, r, p, n, q, t, w;
    return I(function (v) {
      switch (v.g) {
        case 1:
          if (!c) return v.return(b);
          d = {};
          e = 0;
          g = C(Object.keys(c));
          for (f = g.next(); !f.done; f = g.next()) {
            h = f.value;
            k = c[h];
            if ("string" !== typeof k && "texture" === k.type && void 0 !== b[k.stream]) {
              ++e;
            }
          }
          if (1 < e) {
            a.I = false;
          }
          l = C(Object.keys(c));
          f = l.next();
        case 2:
          if (f.done) {
            v.g = 4;
            break;
          }
          m = f.value;
          r = c[m];
          if ("string" === typeof r) {
            t = d;
            w = m;
            return F(v, Hc(a, m, b[r]), 14);
          }
          p = b[r.stream];
          if ("detection_list" === r.type) {
            if (p) {
              var A = p.getRectList();
              var H = p.getLandmarksList();
              var E = p.getClassificationsList();
              var u = [];
              for (var z = 0; z < A.size(); ++z) {
                var P = Ub(A.get(z), lc, mc);
                P = {
                  ea: { ka: X(P, 1), la: X(P, 2), height: X(P, 3), width: X(P, 4), rotation: X(P, 5, 0), ia: kb(P, 6) },
                  Y: ib(Ub(H.get(z), ic, kc), gc, 1).map(pc),
                  V: oc(Ub(E.get(z), dc, fc))
                };
                u.push(P);
              }
              A = u;
            } else {
              A = [];
            }
            d[m] = A;
            v.g = 7;
            break;
          }
          if ("proto_list" === r.type) {
            if (p) {
              A = Array(p.size());
              for (H = 0; H < p.size(); H++) {
                A[H] = p.get(H);
              }
              p.delete();
            } else {
              A = [];
            }
            d[m] = A;
            v.g = 7;
            break;
          }
          if (void 0 === p) {
            v.g = 3;
            break;
          }
          if ("float_list" === r.type) {
            d[m] = p;
            v.g = 7;
            break;
          }
          if ("proto" === r.type) {
            d[m] = p;
            v.g = 7;
            break;
          }
          if ("texture" !== r.type) throw Error("Unknown output config type: '" + r.type + "'");
          n = a.u[m];
          if (!n) {
            n = new rc(a.h, a.G);
            a.u[m] = n;
          }
          return F(v, sc(n, p, a.I), 13);
        case 13:
          q = v.h;
          d[m] = q;
        case 7:
          if (r.transform && d[m]) {
            d[m] = r.transform(d[m]);
          }
          v.g = 3;
          break;
        case 14:
          t[w] = v.h;
        case 3:
          f = l.next();
          v.g = 2;
          break;
        case 4:
          return v.return(d);
      }
    });
  }

  function Hc(a, b, c) {
    var d;
    return I(function (e) {
      if ("number" === typeof c || c instanceof Uint8Array || c instanceof a.h.Uint8BlobList) {
        return e.return(c);
      }
      if (c instanceof a.h.Texture2dDataOut) {
        d = a.u[b];
        if (!d) {
          d = new rc(a.h, a.G);
          a.u[b] = d;
        }
        return e.return(sc(d, c, a.I));
      }
      return e.return(undefined);
    });
  }

  function Ec(a, b) {
    var c = b.name || "$", d = [].concat(ea(b.wants)), e = new a.h.StringList, g = C(b.wants), f = g.next();
    for (; !f.done; f = g.next()) {
      e.push_back(f.value);
    }
    g = a.h.PacketListener.implement({
      onResults: function (h) {
        var k = {};
        for (var l = 0; l < b.wants.length; ++l) {
          k[d[l]] = h.get(l);
        }
        var m = a.listeners[c];
        if (m) {
          a.D = Gc(a, k, b.outs).then(function (r) {
            r = m(r);
            for (var p = 0; p < b.wants.length; ++p) {
              var n = k[d[p]];
              if ("object" === typeof n && n.hasOwnProperty && n.hasOwnProperty("delete")) {
                n.delete();
              }
            }
            if (r) {
              a.D = r;
            }
          });
        }
      }
    });
    a.i.attachMultiListener(e, g);
    e.delete();
  }

  x.onResults = function (a, b) {
    this.listeners[b || "$"] = a;
  };

  J("Solution", Ac);
  J("OptionType", { BOOL: 0, NUMBER: 1, ma: 2, 0: "BOOL", 1: "NUMBER", 2: "STRING" });

  function Ic(a) {
    void 0 === a && (a = 0);
    return 1 === a ? "hand_landmark_full.tflite" : "hand_landmark_lite.tflite";
  }

  function Jc(a) {
    var b = this;
    a = a || {};
    this.g = new Ac({
      locateFile: a.locateFile,
      wasmBinary: a.wasmBinary,
      files: function (c) {
        return [
          { url: "hands_solution_packed_assets_loader.js" },
          { simd: false, url: "hands_solution_wasm_bin.js" },
          { simd: true, url: "hands_solution_simd_wasm_bin.js" },
          { data: true, url: Ic(c.modelComplexity) }
        ];
      },
      graph: { url: "hands.binarypb" },
      inputs: { image: { type: "video", stream: "input_frames_gpu" } },
      listeners: [{
        wants: ["multi_hand_landmarks", "multi_hand_world_landmarks", "image_transformed", "multi_handedness"],
        outs: {
          image: "image_transformed",
          multiHandLandmarks: { type: "proto_list", stream: "multi_hand_landmarks", transform: qc },
          multiHandWorldLandmarks: { type: "proto_list", stream: "multi_hand_world_landmarks", transform: qc },
          multiHandedness: {
            type: "proto_list",
            stream: "multi_handedness",
            transform: function (c) {
              return c.map(function (d) {
                return oc(Ub(d, dc, fc))[0];
              });
            }
          }
        }
      }],
      options: {
        useCpuInference: {
          type: 0,
          graphOptionXref: { calculatorType: "InferenceCalculator", fieldName: "use_cpu_inference" },
          default: "object" !== typeof window || void 0 === window.navigator ? false : ("iPad Simulator;iPhone Simulator;iPod Simulator;iPad;iPhone;iPod".split(";").includes(navigator.platform) || navigator.userAgent.includes("Mac") && "ontouchend" in document)
        },
        selfieMode: {
          type: 0,
          graphOptionXref: { calculatorType: "GlScalerCalculator", calculatorIndex: 1, fieldName: "flip_horizontal" }
        },
        maxNumHands: {
          type: 1,
          graphOptionXref: { calculatorType: "ConstantSidePacketCalculator", calculatorName: "ConstantSidePacketCalculator", fieldName: "int_value" }
        },
        modelComplexity: {
          type: 1,
          graphOptionXref: { calculatorType: "ConstantSidePacketCalculator", calculatorName: "ConstantSidePacketCalculatorModelComplexity", fieldName: "int_value" },
          onChange: function (c) {
            var d, e, g;
            return I(function (f) {
              if (1 == f.g) {
                d = Ic(c);
                e = "third_party/mediapipe/modules/hand_landmark/" + d;
                return F(f, Cc(b.g, d), 2);
              }
              g = f.h;
              b.g.overrideFile(e, g);
              return f.return(true);
            });
          }
        },
        minDetectionConfidence: {
          type: 1,
          graphOptionXref: { calculatorType: "TensorsToDetectionsCalculator", calculatorName: "handlandmarktrackinggpu__palmdetectiongpu__TensorsToDetectionsCalculator", fieldName: "min_score_thresh" }
        },
        minTrackingConfidence: {
          type: 1,
          graphOptionXref: { calculatorType: "ThresholdingCalculator", calculatorName: "handlandmarktrackinggpu__handlandmarkgpu__ThresholdingCalculator", fieldName: "threshold" }
        }
      }
    });
  }

  x = Jc.prototype;
  x.close = function () {
    this.g.close();
    return Promise.resolve();
  };

  x.onResults = function (a) {
    this.g.onResults(a);
  };

  x.initialize = function () {
    var a = this;
    return I(function (b) {
      return F(b, a.g.initialize(), 0);
    });
  };

  x.reset = function () {
    this.g.reset();
  };

  x.send = function (a) {
    var b = this;
    return I(function (c) {
      return F(c, b.g.send(a), 0);
    });
  };

  x.setOptions = function (a) {
    this.g.setOptions(a);
  };

  J("Hands", Jc);
  J("HAND_CONNECTIONS", [
    [0, 1], [1, 2], [2, 3], [3, 4],
    [0, 5], [5, 6], [6, 7], [7, 8],
    [5, 9], [9, 10], [10, 11], [11, 12],
    [9, 13], [13, 14], [14, 15], [15, 16],
    [13, 17], [0, 17], [17, 18], [18, 19], [19, 20]
  ]);
  J("VERSION", "0.4.1646424915");
}).call(this);
