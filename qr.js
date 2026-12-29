// Encodes text as a QR matrix and renders it to SVG.
(function (root) {
  'use strict';
  const isNode = typeof module === 'object' && module.exports;
  const qrcode = isNode ? require('./vendor/qrcode.js') : root.qrcode;

  const QUIET_ZONE = 4; // blank modules around the code, required by the QR spec

  // The library's default drops everything outside Latin-1.
  qrcode.stringToBytes = (s) => Array.from(new TextEncoder().encode(s));

  // Returns { size, isDark(row, col) }, or null if the text does not fit.
  function encode(text, level) {
    const qr = qrcode(0, level); // 0 = smallest version that fits
    qr.addData(text, 'Byte');
    try {
      qr.make();
    } catch (e) {
      if (/overflow/i.test(String(e))) return null;
      throw e;
    }
    return { size: qr.getModuleCount(), isDark: (r, c) => qr.isDark(r, c) };
  }

  function toSvg(matrix) {
    const full = matrix.size + QUIET_ZONE * 2;
    let d = '';
    for (let r = 0; r < matrix.size; r++) {
      for (let c = 0; c < matrix.size; c++) {
        if (!matrix.isDark(r, c)) continue;
        const from = c;
        while (c + 1 < matrix.size && matrix.isDark(r, c + 1)) c++;
        const w = c - from + 1;
        d += `M${from + QUIET_ZONE} ${r + QUIET_ZONE}h${w}v1h-${w}z`;
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${full} ${full}" width="${full * 10}" height="${full * 10}" shape-rendering="crispEdges">` +
      `<path fill="#fff" d="M0 0h${full}v${full}H0z"/><path fill="#000" d="${d}"/></svg>`;
  }

  const api = { encode, toSvg, QUIET_ZONE };
  if (isNode) module.exports = api;
  else root.QR = api;
})(typeof self !== 'undefined' ? self : globalThis);
