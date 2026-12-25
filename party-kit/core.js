// party-kit core: the namespace, small helpers, and the cryptography every party game shares.
// Pure: no DOM, no gifos. Runs in the app and under node (see node.js).
(function (root) {
  'use strict';
  var Party = root.Party || (root.Party = {});
  var nacl = root.nacl;
  if (!nacl) throw new Error('party-kit: load nacl-fast.js before core.js');
  var enc = new TextEncoder(), dec = new TextDecoder();
  var B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  var B64R = {}; (function () { for (var i = 0; i < 64; i++) B64R[B64.charAt(i)] = i; })();

  var U = Party.util = {};
  U.utf8 = function (s) { return enc.encode(String(s)); };
  U.text = function (bytes) { return dec.decode(bytes); };
  U.clone = function (x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); };
  // base64url without padding
  U.b64 = function (bytes) {
    var out = '', i, n = bytes.length, a, b, c;
    for (i = 0; i < n; i += 3) {
      a = bytes[i]; b = i + 1 < n ? bytes[i + 1] : 0; c = i + 2 < n ? bytes[i + 2] : 0;
      out += B64.charAt(a >> 2) + B64.charAt(((a & 3) << 4) | (b >> 4));
      if (i + 1 < n) out += B64.charAt(((b & 15) << 2) | (c >> 6));
      if (i + 2 < n) out += B64.charAt(c & 63);
    }
    return out;
  };
  U.unb64 = function (s) {
    s = String(s || '');
    var n = Math.floor(s.length * 3 / 4), out = new Uint8Array(n), i, j = 0, a, b, c, d;
    for (i = 0; i < s.length; i += 4) {
      a = B64R[s.charAt(i)]; b = B64R[s.charAt(i + 1)]; c = B64R[s.charAt(i + 2)]; d = B64R[s.charAt(i + 3)];
      if (a === undefined || b === undefined) return null;
      out[j++] = (a << 2) | (b >> 4);
      if (c !== undefined) out[j++] = ((b & 15) << 4) | (c >> 2);
      if (d !== undefined) out[j++] = ((c & 3) << 6) | d;
    }
    return out.subarray(0, j);
  };
  U.rand = function (n) { return nacl.randomBytes(n); };
  U.randId = function (n) { return U.b64(U.rand(n || 16)); };
  // SHA-512 over the parts, each length-prefixed so no two part lists collide. Parts: strings or bytes.
  U.hash = function () {
    var parts = [], total = 0, i, p;
    for (i = 0; i < arguments.length; i++) {
      p = arguments[i]; if (!(p instanceof Uint8Array)) p = U.utf8(p == null ? '' : p);
      parts.push(p); total += 4 + p.length;
    }
    var buf = new Uint8Array(total), o = 0;
    for (i = 0; i < parts.length; i++) {
      p = parts[i];
      buf[o] = p.length >>> 24; buf[o + 1] = (p.length >>> 16) & 255; buf[o + 2] = (p.length >>> 8) & 255; buf[o + 3] = p.length & 255;
      buf.set(p, o + 4); o += 4 + p.length;
    }
    return nacl.hash(buf);
  };
  U.hashId = function () { return U.b64(U.hash.apply(null, arguments).subarray(0, 24)); };
  // A whole number 0..n-1 from hash bytes (48 bits: the bias is far below one in a million for any deck).
  U.pick = function (bytes, n) {
    var v = 0, i; for (i = 0; i < 6; i++) v = v * 256 + bytes[i];
    return n > 0 ? v % n : 0;
  };

  // ---------------------------------------------------------------- secrets ----
  var S = Party.secrets = {};
  // A fresh identity for this copy: a signing key, a box key and a session nonce. Kept in memory only.
  S.identity = function () {
    var sign = nacl.sign.keyPair(), box = nacl.box.keyPair();
    return { sign: sign, box: box, signPk: U.b64(sign.publicKey), boxPk: U.b64(box.publicKey), boot: U.randId(9) };
  };
  // What a row's signature covers: the app, the row's collection and id, its author, its counter and its exact data text.
  function rowBytes(app, col, row) {
    return U.hash('party-kit row v1', app, col, row.id, row.p, String(row.n), row.d).subarray(0, 32);
  }
  S.signRow = function (ident, app, col, row) {
    row.s = U.b64(nacl.sign.detached(rowBytes(app, col, row), ident.sign.secretKey));
    return row;
  };
  S.verifyRow = function (app, col, row, signPk) {
    try {
      if (!row || typeof row.d !== 'string' || typeof row.s !== 'string' || typeof row.n !== 'number') return false;
      var sig = U.unb64(row.s), pk = U.unb64(signPk);
      if (!sig || !pk || sig.length !== 64 || pk.length !== 32) return false;
      return nacl.sign.detached.verify(rowBytes(app, col, row), sig, pk);
    } catch (e) { return false; }
  };
  // A secret for one person: boxed to their key, padded so every secret of a kind has one length.
  S.seal = function (ident, toBoxPk, obj, pad) {
    pad = pad || 96;
    var body = U.utf8(JSON.stringify(obj)), len = Math.ceil((body.length + 2) / pad) * pad;
    var msg = new Uint8Array(len), nonce = U.rand(24), pk = U.unb64(toBoxPk);
    if (!pk || pk.length !== 32) return null;
    msg[0] = body.length >> 8; msg[1] = body.length & 255; msg.set(body, 2);
    return { c: U.b64(nacl.box(msg, nonce, pk, ident.box.secretKey)), n: U.b64(nonce) };
  };
  S.open = function (ident, fromBoxPk, sealed) {
    try {
      var pk = U.unb64(fromBoxPk), c = U.unb64(sealed && sealed.c), n = U.unb64(sealed && sealed.n);
      if (!pk || !c || !n || pk.length !== 32 || n.length !== 24) return null;
      var msg = nacl.box.open(c, n, pk, ident.box.secretKey);
      if (!msg) return null;
      var len = (msg[0] << 8) | msg[1];
      return JSON.parse(U.text(msg.subarray(2, 2 + len)));
    } catch (e) { return null; }
  };
  // PRIVATE FAIR DRAW. The holder commits before the others add their randomness; the cards follow from
  // the holder's nonce and that public value, so only the holder can work them out and the holder cannot pick.
  S.commit = function () {
    var salt = U.randId(16), nonce = U.randId(16);
    return { c: U.hashId('party-kit commit v1', salt, nonce), salt: salt, nonce: nonce };
  };
  S.checkCommit = function (c, salt, nonce) {
    return typeof salt === 'string' && typeof nonce === 'string' && salt.length >= 22 && nonce.length >= 22 &&
      U.hashId('party-kit commit v1', salt, nonce) === c;
  };
  // The public value: everyone's contribution, in a fixed order. contribs: { personId: randomText }.
  S.publicValue = function (contribs) {
    var ids = Object.keys(contribs || {}).sort(), parts = ['party-kit public v1'], i;
    for (i = 0; i < ids.length; i++) parts.push(ids[i], String(contribs[ids[i]]));
    return U.hashId.apply(null, parts);
  };
  // `count` different cards out of a deck of n, never one listed in `skip`. Same answer on every device.
  S.draw = function (nonce, pub, n, count, skip) {
    var out = [], no = {}, i, j = 0, k;
    for (i = 0; i < (skip || []).length; i++) no[skip[i]] = 1;
    if (n - Object.keys(no).length < count) no = {};
    count = Math.min(count, n);
    while (out.length < count && j < 10000) {
      k = U.pick(U.hash('party-kit draw v1', nonce, pub, String(j++)), n);
      if (!no[k]) { no[k] = 1; out.push(k); }
    }
    return out;
  };
  // SIMULTANEOUS ANSWERS: commit to a value now, show it later.
  S.commitValue = function (value) {
    var salt = U.randId(16);
    return { c: U.hashId('party-kit value v1', salt, JSON.stringify(value)), salt: salt };
  };
  S.checkValue = function (c, salt, value) {
    return typeof salt === 'string' && salt.length >= 22 && U.hashId('party-kit value v1', salt, JSON.stringify(value)) === c;
  };
})(typeof window !== 'undefined' ? window : globalThis);
