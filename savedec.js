'use strict';
/* Расшифровка сейва Hollow Knight (userN.dat) целиком в браузере.
   Формат: C#-заголовок (22 байта) + LEB128-длина + base64(AES-256-ECB(JSON)) + байт 11.
   Ключ AES публичный (зашит в игре). Экспортирует decodeHKSave(bytes) -> объект. */
(function (global) {

  // --- Таблицы AES (S-box генерируем алгоритмически) ---
  const SBOX = new Uint8Array(256);
  const INV = new Uint8Array(256);
  (function initSbox() {
    const ROTL8 = (x, s) => ((x << s) | (x >> (8 - s))) & 0xff;
    let p = 1, q = 1;
    do {
      p = (p ^ (p << 1) ^ ((p & 0x80) ? 0x11b : 0)) & 0xff;
      q ^= q << 1; q &= 0xff;
      q ^= q << 2; q &= 0xff;
      q ^= q << 4; q &= 0xff;
      if (q & 0x80) q ^= 0x09; q &= 0xff;
      const x = (q ^ ROTL8(q, 1) ^ ROTL8(q, 2) ^ ROTL8(q, 3) ^ ROTL8(q, 4)) & 0xff;
      SBOX[p] = (x ^ 0x63) & 0xff;
    } while (p !== 1);
    SBOX[0] = 0x63;
    for (let i = 0; i < 256; i++) INV[SBOX[i]] = i;
  })();

  const xtime = a => ((a << 1) ^ ((a & 0x80) ? 0x1b : 0)) & 0xff;
  function gmul(a, b) { let p = 0; for (let i = 0; i < 8; i++) { if (b & 1) p ^= a; const hi = a & 0x80; a = (a << 1) & 0xff; if (hi) a ^= 0x1b; b >>= 1; } return p & 0xff; }

  function keyExpansion(key) {         // key: 32 байта -> 240 байт
    const Nk = 8, Nr = 14, Nb = 4;
    const w = new Uint8Array(4 * Nb * (Nr + 1));
    for (let i = 0; i < 4 * Nk; i++) w[i] = key[i];
    let rcon = 1;
    for (let i = Nk; i < Nb * (Nr + 1); i++) {
      const b = 4 * i, pr = 4 * (i - 1);
      let t0 = w[pr], t1 = w[pr + 1], t2 = w[pr + 2], t3 = w[pr + 3];
      if (i % Nk === 0) {
        const tmp = t0; t0 = t1; t1 = t2; t2 = t3; t3 = tmp;    // RotWord
        t0 = SBOX[t0]; t1 = SBOX[t1]; t2 = SBOX[t2]; t3 = SBOX[t3];
        t0 ^= rcon; rcon = xtime(rcon);
      } else if (i % Nk === 4) {
        t0 = SBOX[t0]; t1 = SBOX[t1]; t2 = SBOX[t2]; t3 = SBOX[t3];
      }
      const q = 4 * (i - Nk);
      w[b] = w[q] ^ t0; w[b + 1] = w[q + 1] ^ t1; w[b + 2] = w[q + 2] ^ t2; w[b + 3] = w[q + 3] ^ t3;
    }
    return w;
  }

  function invCipher(block, w) {       // 16 байт -> 16 байт (AES-256, Nr=14)
    const Nr = 14;
    const s = block.slice(0, 16);
    const addRK = r => { for (let i = 0; i < 16; i++) s[i] ^= w[16 * r + i]; };
    const invSub = () => { for (let i = 0; i < 16; i++) s[i] = INV[s[i]]; };
    const invShift = () => {
      const o = s.slice();
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) s[r + 4 * c] = o[r + 4 * ((c - r + 4) % 4)];
    };
    const invMix = () => {
      for (let c = 0; c < 4; c++) {
        const i = 4 * c, a0 = s[i], a1 = s[i + 1], a2 = s[i + 2], a3 = s[i + 3];
        s[i]     = gmul(a0, 14) ^ gmul(a1, 11) ^ gmul(a2, 13) ^ gmul(a3, 9);
        s[i + 1] = gmul(a0, 9)  ^ gmul(a1, 14) ^ gmul(a2, 11) ^ gmul(a3, 13);
        s[i + 2] = gmul(a0, 13) ^ gmul(a1, 9)  ^ gmul(a2, 14) ^ gmul(a3, 11);
        s[i + 3] = gmul(a0, 11) ^ gmul(a1, 13) ^ gmul(a2, 9)  ^ gmul(a3, 14);
      }
    };
    addRK(Nr);
    for (let r = Nr - 1; r >= 1; r--) { invShift(); invSub(); addRK(r); invMix(); }
    invShift(); invSub(); addRK(0);
    return s;
  }

  function b64ToBytes(str) {
    const bin = (global.atob ? global.atob(str) : Buffer.from(str, 'base64').toString('binary'));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  const KEY = (() => { const s = 'UKu52ePUBwetZ9wNX88o54dnfKRu0T1l'; const k = new Uint8Array(32); for (let i = 0; i < 32; i++) k[i] = s.charCodeAt(i); return k; })();

  function decodeHKSave(bytes) {
    if (!(bytes instanceof Uint8Array)) bytes = new Uint8Array(bytes);
    // 22-байтный C#-заголовок, затем LEB128-длина base64-строки
    let i = 22, len = 0, shift = 0;
    while (true) { const b = bytes[i++]; len |= (b & 0x7f) << shift; if (!(b & 0x80)) break; shift += 7; }
    let str = '';
    for (let k = i; k < i + len; k++) str += String.fromCharCode(bytes[k]);
    const cipher = b64ToBytes(str);
    const w = keyExpansion(KEY);
    const out = new Uint8Array(cipher.length);
    for (let off = 0; off + 16 <= cipher.length; off += 16) out.set(invCipher(cipher.subarray(off, off + 16), w), off);
    const pad = out[out.length - 1];                       // PKCS7
    const jsonBytes = out.subarray(0, out.length - (pad > 0 && pad <= 16 ? pad : 0));
    const json = (global.TextDecoder ? new TextDecoder('utf-8').decode(jsonBytes) : Buffer.from(jsonBytes).toString('utf8'));
    return JSON.parse(json);
  }

  global.decodeHKSave = decodeHKSave;
  if (typeof module !== 'undefined' && module.exports) module.exports = { decodeHKSave };

})(typeof window !== 'undefined' ? window : globalThis);
