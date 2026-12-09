/*
 * Saakshyaa — hash.js
 * Local SHA-256 fingerprinting. Nothing in this file sends data anywhere.
 *
 * Strategy:
 *  - Files up to WEBCRYPTO_MAX_BYTES are read into memory once and hashed with the
 *    browser's built-in Web Crypto API (crypto.subtle.digest), which is fast and native.
 *  - Larger files are read in small chunks (file.slice) and hashed incrementally with
 *    a standard SHA-256 implementation below, so the whole file never has to be in
 *    memory at once. Web Crypto has no streaming mode, which is why this fallback exists.
 *  - If Web Crypto is unavailable (page not opened over HTTPS or localhost), the
 *    incremental implementation is used for every file.
 */
(function (global) {
  'use strict';

  var WEBCRYPTO_MAX_BYTES = 256 * 1024 * 1024; // 256 MB
  var CHUNK_BYTES = 4 * 1024 * 1024;           // 4 MB per read

  var K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ]);

  /** Incremental SHA-256 (FIPS 180-4). */
  function Sha256() {
    this.h = new Uint32Array([
      0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
      0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
    ]);
    this.w = new Uint32Array(64);
    this.buf = new Uint8Array(64);
    this.bufLen = 0;
    this.total = 0; // bytes processed
  }

  Sha256.prototype._block = function (data, off) {
    var w = this.w, h = this.h, i, t1, t2;
    for (i = 0; i < 16; i++) {
      var j = off + i * 4;
      w[i] = (data[j] << 24) | (data[j + 1] << 16) | (data[j + 2] << 8) | data[j + 3];
    }
    for (i = 16; i < 64; i++) {
      var x = w[i - 15], y = w[i - 2];
      var s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3);
      var s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    var a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
    for (i = 0; i < 64; i++) {
      var S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      var ch = (e & f) ^ (~e & g);
      t1 = (hh + S1 + ch + K[i] + w[i]) | 0;
      var S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      var maj = (a & b) ^ (a & c) ^ (b & c);
      t2 = (S0 + maj) | 0;
      hh = g; g = f; f = e; e = (d + t1) | 0;
      d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    h[0] = (h[0] + a) | 0; h[1] = (h[1] + b) | 0; h[2] = (h[2] + c) | 0; h[3] = (h[3] + d) | 0;
    h[4] = (h[4] + e) | 0; h[5] = (h[5] + f) | 0; h[6] = (h[6] + g) | 0; h[7] = (h[7] + hh) | 0;
  };

  Sha256.prototype.update = function (data) {
    var i = 0, n = data.length;
    this.total += n;
    if (this.bufLen > 0) {
      while (this.bufLen < 64 && i < n) this.buf[this.bufLen++] = data[i++];
      if (this.bufLen === 64) { this._block(this.buf, 0); this.bufLen = 0; }
    }
    while (i + 64 <= n) { this._block(data, i); i += 64; }
    while (i < n) this.buf[this.bufLen++] = data[i++];
    return this;
  };

  Sha256.prototype.digestHex = function () {
    var bitLenHi = Math.floor(this.total / 0x20000000);
    var bitLenLo = (this.total << 3) >>> 0;
    var pad = new Uint8Array(((this.bufLen < 56) ? 56 : 120) - this.bufLen + 8);
    pad[0] = 0x80;
    var p = pad.length - 8;
    pad[p] = bitLenHi >>> 24; pad[p + 1] = bitLenHi >>> 16; pad[p + 2] = bitLenHi >>> 8; pad[p + 3] = bitLenHi;
    pad[p + 4] = bitLenLo >>> 24; pad[p + 5] = bitLenLo >>> 16; pad[p + 6] = bitLenLo >>> 8; pad[p + 7] = bitLenLo;
    var total = this.total;
    this.update(pad);
    this.total = total;
    var out = '';
    for (var i = 0; i < 8; i++) out += ('00000000' + (this.h[i] >>> 0).toString(16)).slice(-8);
    return out;
  };

  function bufferToHex(buffer) {
    var bytes = new Uint8Array(buffer), out = '';
    for (var i = 0; i < bytes.length; i++) out += (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16);
    return out;
  }

  function hasWebCrypto() {
    return !!(global.isSecureContext && global.crypto && global.crypto.subtle &&
              typeof global.crypto.subtle.digest === 'function');
  }

  function readChunk(blob) {
    if (blob.arrayBuffer) return blob.arrayBuffer();
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(r.result); };
      r.onerror = function () { reject(r.error || new Error('read failed')); };
      r.readAsArrayBuffer(blob);
    });
  }

  /**
   * Hash a File/Blob locally.
   * @param {Blob} file
   * @param {{onProgress?: function(number), signal?: {cancelled:boolean}}} [opts]
   * @returns {Promise<{hex:string, engine:'webcrypto'|'incremental'}>}
   */
  async function sha256File(file, opts) {
    opts = opts || {};
    var onProgress = opts.onProgress || function () {};
    var signal = opts.signal || { cancelled: false };

    if (hasWebCrypto() && file.size <= WEBCRYPTO_MAX_BYTES) {
      onProgress(0);
      var buf = await readChunk(file);
      if (signal.cancelled) throw new Error('cancelled');
      var digest = await global.crypto.subtle.digest('SHA-256', buf);
      onProgress(1);
      return { hex: bufferToHex(digest), engine: 'webcrypto' };
    }

    var hasher = new Sha256();
    var offset = 0;
    onProgress(0);
    while (offset < file.size) {
      if (signal.cancelled) throw new Error('cancelled');
      var end = Math.min(offset + CHUNK_BYTES, file.size);
      var chunk = await readChunk(file.slice(offset, end));
      hasher.update(new Uint8Array(chunk));
      offset = end;
      onProgress(offset / file.size);
      // Yield to keep the interface responsive.
      await new Promise(function (r) { setTimeout(r, 0); });
    }
    return { hex: hasher.digestHex(), engine: 'incremental' };
  }

  /** Hash a string (UTF-8) with the incremental engine. Used by self-tests. */
  function sha256String(str) {
    return new Sha256().update(new TextEncoder().encode(str)).digestHex();
  }

  global.SaakshyaaHash = {
    sha256File: sha256File,
    sha256String: sha256String,
    hasWebCrypto: hasWebCrypto,
    WEBCRYPTO_MAX_BYTES: WEBCRYPTO_MAX_BYTES,
    _Sha256: Sha256
  };
})(window);
