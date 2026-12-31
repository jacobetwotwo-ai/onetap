var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// node_modules/@noble/hashes/utils.js
function isBytes(a) {
  return a instanceof Uint8Array || ArrayBuffer.isView(a) && a.constructor.name === "Uint8Array" && "BYTES_PER_ELEMENT" in a && a.BYTES_PER_ELEMENT === 1;
}
function anumber(n, title = "") {
  if (typeof n !== "number")
    throw new TypeError(atitle(title) + "expected number, got " + typeof n);
  if (!Number.isSafeInteger(n) || n < 0)
    throw new RangeError(atitle(title) + "expected integer >= 0, got " + n);
  return n;
}
function _checkOutputLength(length, title = "outputLen") {
  anumber(length, title);
  if (length >= 2 ** 29)
    throw new RangeError(atitle(title) + "expected fewer than 2^29 bytes");
  return length;
}
function abool(value, title = "") {
  if (typeof value !== "boolean")
    throw new TypeError(atitle(title) + "expected boolean, got type=" + typeof value);
  return value;
}
function abytes(value, length, title = "") {
  if (isBytes(value) && (length === void 0 || value.length === length))
    return value;
  if (length !== void 0)
    anumber(length, "length");
  const bytes = isBytes(value);
  const ofLen = length !== void 0 ? ` of length ${length}` : "";
  const got = bytes ? `length=${value.length}` : `type=${typeof value}`;
  const message = atitle(title) + "expected Uint8Array" + ofLen + ", got " + got;
  if (!bytes)
    throw new TypeError(message);
  throw new RangeError(message);
}
function ahash(h) {
  if (typeof h !== "function" || typeof h.create !== "function")
    throw new TypeError("expected hash wrapped by utils.createHasher");
  if (Object.prototype.hasOwnProperty.call(h, "tupleMode") && h.tupleMode)
    throw new TypeError("expected a byte-stream hash");
  anumber(h.outputLen);
  anumber(h.blockLen);
  if (h.outputLen < 1 || h.blockLen < 1)
    throw new Error("hash blockLen / outputLen must be >= 1");
}
function aexists(instance, checkFinished = true) {
  if (checkFinished !== true && checkFinished !== false)
    throw new TypeError('"checkFinished" expected boolean, got type=' + typeof checkFinished);
  if (instance.destroyed)
    throw new Error("hash was destroyed");
  if (checkFinished && instance.finished)
    throw new Error("digest() was already called");
}
function aoutput(out, instance) {
  abytes(out, void 0, "output");
  const min = instance.outputLen;
  if (!(out.length >= min)) {
    throw new RangeError('"output" expected length >= ' + min);
  }
}
function _i32(arr) {
  return new Int32Array(arr.buffer, arr.byteOffset, Math.floor(arr.byteLength / 4));
}
function clean(...arrays) {
  for (let i = 0; i < arrays.length; i++) {
    arrays[i].fill(0);
  }
}
function createView(arr) {
  return new DataView(arr.buffer, arr.byteOffset, arr.byteLength);
}
function byteSwap(word) {
  return word << 24 & 4278190080 | word << 8 & 16711680 | word >>> 8 & 65280 | word >>> 24 & 255;
}
function byteSwap32(arr) {
  for (let i = 0; i < arr.length; i++) {
    arr[i] = byteSwap(arr[i]);
  }
  return arr;
}
function _hashOnce(hash, message) {
  try {
    _checkOutputLength(hash.outputLen);
    return hash.update(message).digest();
  } catch (error) {
    hash.destroy();
    throw error;
  }
}
function _digestOutput(hash) {
  let out;
  try {
    out = new Uint8Array(_checkOutputLength(hash.outputLen));
    hash.digestInto(out);
    return out;
  } catch (error) {
    if (out)
      clean(out);
    hash.destroy();
    throw error;
  }
}
function _wrapShortHash(stateful, maxLen, direct, onlyDefaultOpts = false) {
  const U8_PROTOTYPE = Uint8Array.prototype;
  const GET_PROTOTYPE = Object.getPrototypeOf;
  const IS_VIEW = ArrayBuffer.isView;
  const HAS_OWN = Object.prototype.hasOwnProperty;
  const GET_TAG = Object.getOwnPropertyDescriptor(GET_PROTOTYPE(U8_PROTOTYPE), Symbol.toStringTag).get;
  const oneShot = (msg, opts) => (
    // These intrinsic checks cannot invoke input-controlled code: Proxies fail isView before
    // getPrototypeOf, while subclasses, Buffer, cross-realm views, and forged metadata stay on the
    // stateful path. Passing all checks guarantees a plain Uint8Array, so abytes(msg) is skipped.
    onlyDefaultOpts && opts !== void 0 || !IS_VIEW(msg) || GET_PROTOTYPE(msg) !== U8_PROTOTYPE || GET_TAG.call(msg) !== "Uint8Array" || HAS_OWN.call(msg, "length") || HAS_OWN.call(msg, "buffer") || HAS_OWN.call(msg, "byteOffset") || HAS_OWN.call(msg, "byteLength") || msg.length > maxLen ? stateful(msg, opts) : direct(msg, msg.length)
  );
  return Object.freeze(Object.assign(oneShot, stateful));
}
function _initHasher(hashC, hashCons, info) {
  const tmp = hashCons(void 0);
  hashC.outputLen = tmp.outputLen;
  hashC.blockLen = tmp.blockLen;
  hashC.canXOF = tmp.canXOF;
  hashC.create = (opts) => hashCons(opts);
  if (info)
    Object.assign(hashC, info);
  return Object.freeze(hashC);
}
function _createHasher(hashCons, info) {
  const hashC = (msg, opts) => {
    const h = hashCons(opts);
    try {
      return h.update(msg).digest();
    } catch (error) {
      h.destroy();
      throw error;
    }
  };
  return _initHasher(hashC, hashCons, info);
}
var atitle, isLE, swap32IfBE, oidNist;
var init_utils = __esm({
  "node_modules/@noble/hashes/utils.js"() {
    atitle = (title) => title ? `"${title}" ` : "";
    isLE = /* @__PURE__ */ (() => new Uint8Array(new Uint32Array([287454020]).buffer)[0] === 68)();
    swap32IfBE = isLE ? (u) => u : byteSwap32;
    oidNist = (suffix) => ({
      // Current NIST hashAlgs suffixes used here fit in one DER subidentifier octet.
      // Larger suffix values would need base-128 OID encoding and a different length byte.
      oid: Uint8Array.from([6, 9, 96, 134, 72, 1, 101, 3, 4, 2, suffix])
    });
  }
});

// node_modules/@noble/hashes/sha3.js
function keccakP1600BI(s, rounds) {
  const t = SHA3_SCRATCH;
  let v;
  let c0, c1, c2, c3, c4;
  let c5, c6, c7, c8, c9;
  let d0, d1, d2, d3, d4;
  let d5, d6, d7, d8, d9;
  let e0, e1, e2, e3, e4;
  c0 = s[0] ^ s[10] ^ s[20] ^ s[30] ^ s[40];
  c1 = s[1] ^ s[11] ^ s[21] ^ s[31] ^ s[41];
  c2 = s[2] ^ s[12] ^ s[22] ^ s[32] ^ s[42];
  c3 = s[3] ^ s[13] ^ s[23] ^ s[33] ^ s[43];
  c4 = s[4] ^ s[14] ^ s[24] ^ s[34] ^ s[44];
  c5 = s[5] ^ s[15] ^ s[25] ^ s[35] ^ s[45];
  c6 = s[6] ^ s[16] ^ s[26] ^ s[36] ^ s[46];
  c7 = s[7] ^ s[17] ^ s[27] ^ s[37] ^ s[47];
  c8 = s[8] ^ s[18] ^ s[28] ^ s[38] ^ s[48];
  c9 = s[9] ^ s[19] ^ s[29] ^ s[39] ^ s[49];
  const start = 24 - rounds;
  for (let round = start & ~1; round < 24; round++) {
    if (round < start)
      t.set(s);
    else {
      const a = s, b2 = t;
      d0 = rotl(c3, 1) ^ c8;
      d1 = c2 ^ c9;
      d2 = rotl(c5, 1) ^ c0;
      d3 = c4 ^ c1;
      d4 = rotl(c7, 1) ^ c2;
      d5 = c6 ^ c3;
      d6 = rotl(c9, 1) ^ c4;
      d7 = c8 ^ c5;
      d8 = rotl(c1, 1) ^ c6;
      d9 = c0 ^ c7;
      e0 = a[0] ^ d0;
      e1 = rotl(a[12] ^ d2, 22);
      e2 = rotl(a[25] ^ d5, 22);
      e3 = rotl(a[37] ^ d7, 11);
      e4 = rotl(a[48] ^ d8, 7);
      v = e0 ^ e1 & e2 ^ SHA3_IOTA[round];
      b2[0] = v;
      c0 = v;
      v = e1 ^ ~e2 & e3;
      b2[2] = v;
      c2 = v;
      v = ~e2 ^ (e3 | e4);
      b2[4] = v;
      c4 = v;
      v = e3 ^ e4 & e0;
      b2[6] = v;
      c6 = v;
      v = e4 ^ (e0 | e1);
      b2[8] = v;
      c8 = v;
      e0 = rotl(a[6] ^ d6, 14);
      e1 = rotl(a[18] ^ d8, 10);
      e2 = rotl(a[21] ^ d1, 2);
      e3 = rotl(a[33] ^ d3, 23);
      e4 = rotl(a[45] ^ d5, 31);
      v = e0 ^ e1 & e2;
      b2[10] = v;
      c0 ^= v;
      v = e1 ^ (e2 | e3);
      b2[12] = v;
      c2 ^= v;
      v = e2 ^ (~e3 | e4);
      b2[14] = v;
      c4 ^= v;
      v = e3 ^ e4 & e0;
      b2[16] = v;
      c6 ^= v;
      v = e4 ^ (e0 | e1);
      b2[18] = v;
      c8 ^= v;
      e0 = rotl(a[3] ^ d3, 1);
      e1 = rotl(a[14] ^ d4, 3);
      e2 = rotl(a[27] ^ d7, 13);
      e3 = rotl(a[38] ^ d8, 4);
      e4 = rotl(a[40] ^ d0, 9);
      v = e0 ^ e1 & e2;
      b2[20] = v;
      c0 ^= v;
      v = e1 ^ (e2 | e3);
      b2[22] = v;
      c2 ^= v;
      v = e2 ^ e3 & e4;
      b2[24] = v;
      c4 ^= v;
      v = e3 ^ (e4 | ~e0);
      b2[26] = v;
      c6 ^= v;
      v = e4 ^ (e0 | e1);
      b2[28] = v;
      c8 ^= v;
      e0 = rotl(a[9] ^ d9, 14);
      e1 = rotl(a[10] ^ d0, 18);
      e2 = rotl(a[22] ^ d2, 5);
      e3 = rotl(a[35] ^ d5, 8);
      e4 = rotl(a[46] ^ d6, 28);
      v = e0 ^ (e1 | e2);
      b2[30] = v;
      c0 ^= v;
      v = e1 ^ e2 & ~e3;
      b2[32] = v;
      c2 ^= v;
      v = e2 ^ e3 & e4;
      b2[34] = v;
      c4 ^= v;
      v = e3 ^ (e4 | e0);
      b2[36] = v;
      c6 ^= v;
      v = e4 ^ e0 & e1;
      b2[38] = v;
      c8 ^= v;
      e0 = rotl(a[4] ^ d4, 31);
      e1 = rotl(a[17] ^ d7, 28);
      e2 = rotl(a[29] ^ d9, 20);
      e3 = rotl(a[31] ^ d1, 21);
      e4 = rotl(a[42] ^ d2, 1);
      v = e0 ^ e1 & e2;
      b2[40] = v;
      c0 ^= v;
      v = e1 ^ (e2 | ~e3);
      b2[42] = v;
      c2 ^= v;
      v = e2 ^ (e3 | e4);
      b2[44] = v;
      c4 ^= v;
      v = e3 ^ e4 & e0;
      b2[46] = v;
      c6 ^= v;
      v = e4 ^ (e0 | e1);
      b2[48] = v;
      c8 ^= v;
      e0 = a[1] ^ d1;
      e1 = rotl(a[13] ^ d3, 22);
      e2 = rotl(a[24] ^ d4, 21);
      e3 = rotl(a[36] ^ d6, 10);
      e4 = rotl(a[49] ^ d9, 7);
      v = e0 ^ e1 & e2 ^ SHA3_IOTA[round + 24];
      b2[1] = v;
      c1 = v;
      v = e1 ^ ~e2 & e3;
      b2[3] = v;
      c3 = v;
      v = ~e2 ^ (e3 | e4);
      b2[5] = v;
      c5 = v;
      v = e3 ^ e4 & e0;
      b2[7] = v;
      c7 = v;
      v = e4 ^ (e0 | e1);
      b2[9] = v;
      c9 = v;
      e0 = rotl(a[7] ^ d7, 14);
      e1 = rotl(a[19] ^ d9, 10);
      e2 = rotl(a[20] ^ d0, 1);
      e3 = rotl(a[32] ^ d2, 22);
      e4 = rotl(a[44] ^ d4, 30);
      v = e0 ^ e1 & e2;
      b2[11] = v;
      c1 ^= v;
      v = e1 ^ (e2 | e3);
      b2[13] = v;
      c3 ^= v;
      v = e2 ^ (~e3 | e4);
      b2[15] = v;
      c5 ^= v;
      v = e3 ^ e4 & e0;
      b2[17] = v;
      c7 ^= v;
      v = e4 ^ (e0 | e1);
      b2[19] = v;
      c9 ^= v;
      e0 = a[2] ^ d2;
      e1 = rotl(a[15] ^ d5, 3);
      e2 = rotl(a[26] ^ d6, 12);
      e3 = rotl(a[39] ^ d9, 4);
      e4 = rotl(a[41] ^ d1, 9);
      v = e0 ^ e1 & e2;
      b2[21] = v;
      c1 ^= v;
      v = e1 ^ (e2 | e3);
      b2[23] = v;
      c3 ^= v;
      v = e2 ^ e3 & e4;
      b2[25] = v;
      c5 ^= v;
      v = e3 ^ (e4 | ~e0);
      b2[27] = v;
      c7 ^= v;
      v = e4 ^ (e0 | e1);
      b2[29] = v;
      c9 ^= v;
      e0 = rotl(a[8] ^ d8, 13);
      e1 = rotl(a[11] ^ d1, 18);
      e2 = rotl(a[23] ^ d3, 5);
      e3 = rotl(a[34] ^ d4, 7);
      e4 = rotl(a[47] ^ d7, 28);
      v = e0 ^ (e1 | e2);
      b2[31] = v;
      c1 ^= v;
      v = e1 ^ e2 & ~e3;
      b2[33] = v;
      c3 ^= v;
      v = e2 ^ e3 & e4;
      b2[35] = v;
      c5 ^= v;
      v = e3 ^ (e4 | e0);
      b2[37] = v;
      c7 ^= v;
      v = e4 ^ e0 & e1;
      b2[39] = v;
      c9 ^= v;
      e0 = rotl(a[5] ^ d5, 31);
      e1 = rotl(a[16] ^ d6, 27);
      e2 = rotl(a[28] ^ d8, 19);
      e3 = rotl(a[30] ^ d0, 20);
      e4 = rotl(a[43] ^ d3, 1);
      v = e0 ^ e1 & e2;
      b2[41] = v;
      c1 ^= v;
      v = e1 ^ (e2 | ~e3);
      b2[43] = v;
      c3 ^= v;
      v = e2 ^ (e3 | e4);
      b2[45] = v;
      c5 ^= v;
      v = e3 ^ e4 & e0;
      b2[47] = v;
      c7 ^= v;
      v = e4 ^ (e0 | e1);
      b2[49] = v;
      c9 ^= v;
    }
    round++;
    {
      const a = t, b2 = s;
      d0 = rotl(c3, 1) ^ c8;
      d1 = c2 ^ c9;
      d2 = rotl(c5, 1) ^ c0;
      d3 = c4 ^ c1;
      d4 = rotl(c7, 1) ^ c2;
      d5 = c6 ^ c3;
      d6 = rotl(c9, 1) ^ c4;
      d7 = c8 ^ c5;
      d8 = rotl(c1, 1) ^ c6;
      d9 = c0 ^ c7;
      e0 = a[0] ^ d0;
      e1 = rotl(a[12] ^ d2, 22);
      e2 = rotl(a[25] ^ d5, 22);
      e3 = rotl(a[37] ^ d7, 11);
      e4 = rotl(a[48] ^ d8, 7);
      v = e0 ^ e1 & e2 ^ SHA3_IOTA[round];
      b2[0] = v;
      c0 = v;
      v = e1 ^ ~e2 & e3;
      b2[2] = v;
      c2 = v;
      v = ~e2 ^ (e3 | e4);
      b2[4] = v;
      c4 = v;
      v = e3 ^ e4 & e0;
      b2[6] = v;
      c6 = v;
      v = e4 ^ (e0 | e1);
      b2[8] = v;
      c8 = v;
      e0 = rotl(a[6] ^ d6, 14);
      e1 = rotl(a[18] ^ d8, 10);
      e2 = rotl(a[21] ^ d1, 2);
      e3 = rotl(a[33] ^ d3, 23);
      e4 = rotl(a[45] ^ d5, 31);
      v = e0 ^ e1 & e2;
      b2[10] = v;
      c0 ^= v;
      v = e1 ^ (e2 | e3);
      b2[12] = v;
      c2 ^= v;
      v = e2 ^ (~e3 | e4);
      b2[14] = v;
      c4 ^= v;
      v = e3 ^ e4 & e0;
      b2[16] = v;
      c6 ^= v;
      v = e4 ^ (e0 | e1);
      b2[18] = v;
      c8 ^= v;
      e0 = rotl(a[3] ^ d3, 1);
      e1 = rotl(a[14] ^ d4, 3);
      e2 = rotl(a[27] ^ d7, 13);
      e3 = rotl(a[38] ^ d8, 4);
      e4 = rotl(a[40] ^ d0, 9);
      v = e0 ^ e1 & e2;
      b2[20] = v;
      c0 ^= v;
      v = e1 ^ (e2 | e3);
      b2[22] = v;
      c2 ^= v;
      v = e2 ^ e3 & e4;
      b2[24] = v;
      c4 ^= v;
      v = e3 ^ (e4 | ~e0);
      b2[26] = v;
      c6 ^= v;
      v = e4 ^ (e0 | e1);
      b2[28] = v;
      c8 ^= v;
      e0 = rotl(a[9] ^ d9, 14);
      e1 = rotl(a[10] ^ d0, 18);
      e2 = rotl(a[22] ^ d2, 5);
      e3 = rotl(a[35] ^ d5, 8);
      e4 = rotl(a[46] ^ d6, 28);
      v = e0 ^ (e1 | e2);
      b2[30] = v;
      c0 ^= v;
      v = e1 ^ e2 & ~e3;
      b2[32] = v;
      c2 ^= v;
      v = e2 ^ e3 & e4;
      b2[34] = v;
      c4 ^= v;
      v = e3 ^ (e4 | e0);
      b2[36] = v;
      c6 ^= v;
      v = e4 ^ e0 & e1;
      b2[38] = v;
      c8 ^= v;
      e0 = rotl(a[4] ^ d4, 31);
      e1 = rotl(a[17] ^ d7, 28);
      e2 = rotl(a[29] ^ d9, 20);
      e3 = rotl(a[31] ^ d1, 21);
      e4 = rotl(a[42] ^ d2, 1);
      v = e0 ^ e1 & e2;
      b2[40] = v;
      c0 ^= v;
      v = e1 ^ (e2 | ~e3);
      b2[42] = v;
      c2 ^= v;
      v = e2 ^ (e3 | e4);
      b2[44] = v;
      c4 ^= v;
      v = e3 ^ e4 & e0;
      b2[46] = v;
      c6 ^= v;
      v = e4 ^ (e0 | e1);
      b2[48] = v;
      c8 ^= v;
      e0 = a[1] ^ d1;
      e1 = rotl(a[13] ^ d3, 22);
      e2 = rotl(a[24] ^ d4, 21);
      e3 = rotl(a[36] ^ d6, 10);
      e4 = rotl(a[49] ^ d9, 7);
      v = e0 ^ e1 & e2 ^ SHA3_IOTA[round + 24];
      b2[1] = v;
      c1 = v;
      v = e1 ^ ~e2 & e3;
      b2[3] = v;
      c3 = v;
      v = ~e2 ^ (e3 | e4);
      b2[5] = v;
      c5 = v;
      v = e3 ^ e4 & e0;
      b2[7] = v;
      c7 = v;
      v = e4 ^ (e0 | e1);
      b2[9] = v;
      c9 = v;
      e0 = rotl(a[7] ^ d7, 14);
      e1 = rotl(a[19] ^ d9, 10);
      e2 = rotl(a[20] ^ d0, 1);
      e3 = rotl(a[32] ^ d2, 22);
      e4 = rotl(a[44] ^ d4, 30);
      v = e0 ^ e1 & e2;
      b2[11] = v;
      c1 ^= v;
      v = e1 ^ (e2 | e3);
      b2[13] = v;
      c3 ^= v;
      v = e2 ^ (~e3 | e4);
      b2[15] = v;
      c5 ^= v;
      v = e3 ^ e4 & e0;
      b2[17] = v;
      c7 ^= v;
      v = e4 ^ (e0 | e1);
      b2[19] = v;
      c9 ^= v;
      e0 = a[2] ^ d2;
      e1 = rotl(a[15] ^ d5, 3);
      e2 = rotl(a[26] ^ d6, 12);
      e3 = rotl(a[39] ^ d9, 4);
      e4 = rotl(a[41] ^ d1, 9);
      v = e0 ^ e1 & e2;
      b2[21] = v;
      c1 ^= v;
      v = e1 ^ (e2 | e3);
      b2[23] = v;
      c3 ^= v;
      v = e2 ^ e3 & e4;
      b2[25] = v;
      c5 ^= v;
      v = e3 ^ (e4 | ~e0);
      b2[27] = v;
      c7 ^= v;
      v = e4 ^ (e0 | e1);
      b2[29] = v;
      c9 ^= v;
      e0 = rotl(a[8] ^ d8, 13);
      e1 = rotl(a[11] ^ d1, 18);
      e2 = rotl(a[23] ^ d3, 5);
      e3 = rotl(a[34] ^ d4, 7);
      e4 = rotl(a[47] ^ d7, 28);
      v = e0 ^ (e1 | e2);
      b2[31] = v;
      c1 ^= v;
      v = e1 ^ e2 & ~e3;
      b2[33] = v;
      c3 ^= v;
      v = e2 ^ e3 & e4;
      b2[35] = v;
      c5 ^= v;
      v = e3 ^ (e4 | e0);
      b2[37] = v;
      c7 ^= v;
      v = e4 ^ e0 & e1;
      b2[39] = v;
      c9 ^= v;
      e0 = rotl(a[5] ^ d5, 31);
      e1 = rotl(a[16] ^ d6, 27);
      e2 = rotl(a[28] ^ d8, 19);
      e3 = rotl(a[30] ^ d0, 20);
      e4 = rotl(a[43] ^ d3, 1);
      v = e0 ^ e1 & e2;
      b2[41] = v;
      c1 ^= v;
      v = e1 ^ (e2 | ~e3);
      b2[43] = v;
      c3 ^= v;
      v = e2 ^ (e3 | e4);
      b2[45] = v;
      c5 ^= v;
      v = e3 ^ e4 & e0;
      b2[47] = v;
      c7 ^= v;
      v = e4 ^ (e0 | e1);
      b2[49] = v;
      c9 ^= v;
    }
  }
}
function unshuffle32(x) {
  let t = (x ^ x >>> 1) & 572662306;
  x ^= t ^ t << 1;
  t = (x ^ x >>> 2) & 202116108;
  x ^= t ^ t << 2;
  t = (x ^ x >>> 4) & 15728880;
  x ^= t ^ t << 4;
  t = (x ^ x >>> 8) & 65280;
  return x ^ t ^ t << 8;
}
function shuffle32(x) {
  let t = (x ^ x >>> 8) & 65280;
  x ^= t ^ t << 8;
  t = (x ^ x >>> 4) & 15728880;
  x ^= t ^ t << 4;
  t = (x ^ x >>> 2) & 202116108;
  x ^= t ^ t << 2;
  t = (x ^ x >>> 1) & 572662306;
  return x ^ t ^ t << 1;
}
function toBI(s, words) {
  for (let i = 0; i < words; i += 2) {
    const lo = unshuffle32(s[i]);
    const hi = unshuffle32(s[i + 1]);
    s[i] = lo & 65535 | hi << 16;
    s[i + 1] = lo >>> 16 | hi & 4294901760;
  }
}
function fromBI(s, words) {
  for (let i = 0; i < words; i += 2) {
    const ev = s[i];
    const od = s[i + 1];
    s[i] = shuffle32(ev & 65535 | od << 16);
    s[i + 1] = shuffle32(ev >>> 16 | od & 4294901760);
  }
}
function flipLC(s) {
  s[2] = ~s[2];
  s[3] = ~s[3];
  s[14] = ~s[14];
  s[15] = ~s[15];
  s[16] = ~s[16];
  s[17] = ~s[17];
  s[28] = ~s[28];
  s[29] = ~s[29];
  s[34] = ~s[34];
  s[35] = ~s[35];
  s[44] = ~s[44];
  s[45] = ~s[45];
}
function wipeScratch() {
  for (let i = 0; i < 50; i++)
    SHA3_SCRATCH[i] = 0;
}
function keccakP1600(s, rounds) {
  toBI(s, 50);
  flipLC(s);
  keccakP1600BI(s, rounds);
  flipLC(s);
  fromBI(s, 50);
  wipeScratch();
}
function absorbBlocksBI(s, data, offset, blocks, rateWords, rounds) {
  toBI(s, 50);
  flipLC(s);
  for (let b2 = 0; b2 < blocks; b2++, offset += rateWords) {
    for (let i = 0; i < rateWords; i += 2) {
      const lo = unshuffle32(data[offset + i]);
      const hi = unshuffle32(data[offset + i + 1]);
      s[i] ^= lo & 65535 | hi << 16;
      s[i + 1] ^= lo >>> 16 | hi & 4294901760;
    }
    keccakP1600BI(s, rounds);
  }
  flipLC(s);
  fromBI(s, 50);
  wipeScratch();
}
function keccakOneShotCore(input, len, suffix, blockLen, outputLen, state, state32, stateI32) {
  for (let i = 0; i < len; i++)
    state[i] = input[i];
  state[len] ^= suffix;
  const inWords = (len >>> 3) + 1 << 1;
  const lastInTail = len >= blockLen - 8;
  if (lastInTail)
    state[blockLen - 1] ^= 128;
  swap32IfBE(state32);
  toBI(stateI32, inWords);
  if (!lastInTail)
    stateI32[(blockLen >>> 2) - 1] = -2147483648;
  flipLC(stateI32);
  keccakP1600BI(stateI32, 24);
  flipLC(stateI32);
  fromBI(stateI32, outputLen + 7 >>> 3 << 1);
  swap32IfBE(state32);
  wipeScratch();
  const out = new Uint8Array(outputLen);
  for (let i = 0; i < outputLen; i++)
    out[i] = state[i];
  return out;
}
var SHA3_IOTA, SHA3_SCRATCH, rotl, setBytes, KeccakFixed, genKeccak, keccak_256;
var init_sha3 = __esm({
  "node_modules/@noble/hashes/sha3.js"() {
    init_utils();
    SHA3_IOTA = /* @__PURE__ */ (() => {
      const t = new Int32Array(48);
      for (let round = 0, R = 1; round < 24; round++) {
        for (let j = 0; j < 7; j++) {
          R = (R << 1 ^ (R >> 7) * 113) & 255;
          if (R & 2) {
            if (j === 0)
              t[round] ^= 1;
            else
              t[round + 24] ^= 1 << (1 << j - 1) - 1;
          }
        }
      }
      return t;
    })();
    SHA3_SCRATCH = /* @__PURE__ */ new Int32Array(50);
    rotl = (x, s) => x << s | x >>> 32 - s;
    setBytes = Uint8Array.prototype.set;
    KeccakFixed = class _KeccakFixed {
      state;
      pos = 0;
      posOut = 0;
      finished = false;
      state32;
      stateI32;
      destroyed = false;
      blockLen;
      suffix;
      outputLen;
      canXOF = false;
      constructor(blockLen, suffix, outputLen) {
        this.blockLen = blockLen;
        this.suffix = suffix;
        this.outputLen = outputLen;
        const buffer = new ArrayBuffer(200);
        this.state = new Uint8Array(buffer);
        this.state32 = new Uint32Array(buffer);
        this.stateI32 = new Int32Array(buffer);
      }
      clone() {
        return this._cloneInto();
      }
      keccak() {
        const { state32 } = this;
        swap32IfBE(state32);
        keccakP1600(this.stateI32, 24);
        swap32IfBE(state32);
        this.posOut = 0;
        this.pos = 0;
      }
      update(data) {
        aexists(this);
        abytes(data);
        const { blockLen, state, stateI32 } = this;
        const len = data.length;
        const blockLen32 = blockLen >>> 2;
        const dataI32 = data.byteOffset % 4 === 0 && len >= blockLen ? _i32(data) : void 0;
        for (let pos = 0; pos < len; ) {
          if (dataI32 !== void 0 && this.pos === 0 && pos % 4 === 0 && len - pos >= blockLen) {
            const blocks = Math.floor((len - pos) / blockLen);
            if (isLE && blocks >= 2) {
              absorbBlocksBI(stateI32, dataI32, pos / 4, blocks, blockLen32, 24);
              pos += blocks * blockLen;
              this.posOut = 0;
              continue;
            }
            for (let i = 0, o = pos / 4; i < blockLen32; i++)
              stateI32[i] ^= dataI32[o + i];
            pos += blockLen;
            this.keccak();
            continue;
          }
          const take = Math.min(blockLen - this.pos, len - pos);
          for (let i = 0; i < take; i++)
            state[this.pos++] ^= data[pos++];
          if (this.pos === blockLen)
            this.keccak();
        }
        return this;
      }
      digestInto(out) {
        aexists(this);
        aoutput(out, this);
        this.finished = true;
        const { state, suffix, pos, blockLen, outputLen } = this;
        state[pos] ^= suffix;
        state[blockLen - 1] ^= 128;
        this.keccak();
        for (let i = 0; i < outputLen; i++)
          out[i] = state[i];
        this.destroy();
      }
      digest() {
        aexists(this);
        const out = new Uint8Array(this.outputLen);
        this.digestInto(out);
        return out;
      }
      destroy() {
        this.destroyed = true;
        this.state.fill(0);
      }
      _cloneInto(to) {
        const { blockLen, suffix, outputLen } = this;
        to ||= new _KeccakFixed(blockLen, suffix, outputLen);
        to.blockLen = blockLen;
        to.state32.set(this.state32);
        to.pos = this.pos;
        to.posOut = this.posOut;
        to.finished = this.finished;
        to.suffix = suffix;
        to.outputLen = outputLen;
        to.destroyed = this.destroyed;
        return to;
      }
    };
    genKeccak = (suffix, blockLen, outputLen, info) => {
      const stateful = _createHasher(() => new KeccakFixed(blockLen, suffix, outputLen), info);
      const buf = new ArrayBuffer(200);
      const sharedState = new Uint8Array(buf);
      const sharedState32 = new Uint32Array(buf);
      const sharedStateI32 = new Int32Array(buf);
      let busy = false;
      const hashOneShot = (input, len) => {
        const shared = !busy;
        const b2 = shared ? buf : new ArrayBuffer(200);
        const state = shared ? sharedState : new Uint8Array(b2);
        const state32 = shared ? sharedState32 : new Uint32Array(b2);
        const stateI32 = shared ? sharedStateI32 : new Int32Array(b2);
        if (shared)
          busy = true;
        try {
          return keccakOneShotCore(input, len, suffix, blockLen, outputLen, state, state32, stateI32);
        } finally {
          for (let i = 0; i < 50; i++)
            stateI32[i] = 0;
          if (shared)
            busy = false;
        }
      };
      return _wrapShortHash(stateful, blockLen - 1, hashOneShot);
    };
    keccak_256 = /* @__PURE__ */ genKeccak(1, 136, 32);
  }
});

// node_modules/@noble/secp256k1/index.js
var freeze, P, N, Gx, Gy, secp256k1_CURVE, L, isBytes2, abytes2, abool2, cloneBytes, snapshotBytes, padh, hexes, bytesToHex, hexToBytes, subtle, concatBytes, randomBytes, big, arange, M, modN, invert, _hash, callHash, callHashAsync, apoint, E_BADPOINT, koblitz, FpIsValid, FpIsValidNot0, FnIsValidNot0, isEven, getPrefix, lift_x, Point, G, I, bytesToNumBE, sliceBytesNumBE, numTo32b, secretKeyToScalar, highS, getRecoveryBit, getPublicKey, assertRecoveryBit, assertSigFormat, assertSigLength, Signature, MAX_PREHASHED_BYTES, E_MSGBIG, oversizedMsg, bits2int, bits2int_modN, SIG_COMPACT, SIG_RECOVERED, _sha, hashes, prepMsg, NULL, byte0, byte1, _drbgErr, hmacDrbg, _sign, hasOwn, getOption, boolOption, setDefaults, sign, etc, precompute, Gpows, ctneg, wNAF;
var init_secp256k1 = __esm({
  "node_modules/@noble/secp256k1/index.js"() {
    freeze = Object.freeze;
    P = 0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2fn;
    N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
    Gx = 0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n;
    Gy = 0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n;
    secp256k1_CURVE = freeze({
      p: P,
      n: N,
      h: 1n,
      a: 0n,
      b: 7n,
      Gx,
      Gy
    });
    L = 32;
    isBytes2 = (a) => {
      return a instanceof Uint8Array || ArrayBuffer.isView(a) && a.constructor.name === "Uint8Array" && a.BYTES_PER_ELEMENT === 1;
    };
    abytes2 = (value, length, title = "") => {
      if (isBytes2(value) && (length === void 0 || value.length === length))
        return value;
      const bytes = isBytes2(value);
      const ofLen = length !== void 0 ? ` of length ${length}` : "";
      const got = bytes ? `length=${value.length}` : `type=${typeof value}`;
      const message = (title ? `"${title}" ` : "") + "expected Uint8Array" + ofLen + ", got " + got;
      if (!bytes)
        throw new TypeError(message);
      throw new RangeError(message);
    };
    abool2 = (value, title) => {
      if (typeof value !== "boolean")
        throw new TypeError(`"${title}" expected boolean, got type=${typeof value}`);
      return value;
    };
    cloneBytes = (value) => Uint8Array.from(value);
    snapshotBytes = (value, title, length) => cloneBytes(abytes2(value, length, title));
    padh = (n, pad) => n.toString(16).padStart(pad, "0");
    hexes = /* @__PURE__ */ Array.from({ length: 256 }, (_, i) => padh(i, 2));
    bytesToHex = (bytes) => {
      const batch = [];
      let hex = "";
      for (const byte of abytes2(bytes)) {
        batch.push(hexes[byte]);
        if (batch.length === 4096) {
          hex += batch.join("");
          batch.length = 0;
        }
      }
      return hex + batch.join("");
    };
    hexToBytes = (hex) => {
      const e = "hex invalid";
      if (typeof hex !== "string")
        throw new TypeError(e);
      if (hex.length % 2 || !/^[\da-f]*$/i.test(hex))
        throw new RangeError(e);
      const array = new Uint8Array(hex.length / 2);
      for (let ai = 0, hi = 0; ai < array.length; ai++, hi += 2) {
        const n1 = hex.charCodeAt(hi);
        const n2 = hex.charCodeAt(hi + 1);
        array[ai] = ((n1 & 15) + (n1 >> 6) * 9) * 16 + (n2 & 15) + (n2 >> 6) * 9;
      }
      return array;
    };
    subtle = () => {
      const s = globalThis?.crypto?.subtle;
      if (s)
        return s;
      throw new Error("crypto.subtle must be defined, consider polyfill");
    };
    concatBytes = (...arrays) => {
      let sum = 0;
      for (const a of arrays)
        sum += abytes2(a).length;
      const res = new Uint8Array(sum);
      let pad = 0;
      for (const a of arrays) {
        res.set(a, pad);
        pad += a.length;
      }
      return res;
    };
    randomBytes = (len = L) => {
      if (typeof len !== "number")
        throw new TypeError('"len" expected number, got ' + typeof len);
      if (!Number.isSafeInteger(len) || len < 0)
        throw new RangeError('"len" expected non-negative safe integer, got ' + len);
      const c = globalThis?.crypto;
      if (typeof c?.getRandomValues !== "function")
        throw new Error("crypto.getRandomValues must be defined, consider polyfill");
      return c.getRandomValues(new Uint8Array(len));
    };
    big = BigInt;
    arange = (n, min, max, msg = "bad number: out of range") => {
      if (typeof n !== "bigint")
        throw new TypeError("bad number: expected bigint, got " + typeof n);
      if (min <= n && n < max)
        return n;
      throw new RangeError(msg);
    };
    M = (a, b2 = P) => (a %= b2) >= 0n ? a : b2 + a;
    modN = (a) => M(a, N);
    invert = (number, modulo) => {
      if (number === 0n)
        throw new Error("invert: expected non-zero number");
      if (modulo <= 1n)
        throw new Error("invert: expected modulus > 1, got " + modulo);
      let a = M(number, modulo);
      let b2 = modulo;
      let x = 0n, u = 1n;
      while (a !== 0n) {
        const q = b2 / a;
        const r = b2 - a * q;
        const m = x - u * q;
        b2 = a, a = r, x = u, u = m;
      }
      const gcd = b2;
      if (gcd !== 1n)
        throw new Error("invert: does not exist");
      return M(x, modulo);
    };
    _hash = (name) => {
      const fn = hashes[name];
      if (typeof fn !== "function")
        throw new Error("hashes." + name + " not set");
      return fn;
    };
    callHash = (name, a, b2) => abytes2(_hash(name)(a, b2), L, "digest");
    callHashAsync = async (name, a, b2) => abytes2(await _hash(name)(a, b2), L, "digest");
    apoint = (p) => {
      if (p instanceof Point)
        return p;
      throw new TypeError("Point expected");
    };
    E_BADPOINT = "bad point: not on curve";
    koblitz = (x) => M(M(x * x) * x + 7n);
    FpIsValid = (n) => arange(n, 0n, P);
    FpIsValidNot0 = (n) => arange(n, 1n, P);
    FnIsValidNot0 = (n) => arange(n, 1n, N);
    isEven = (y) => !(y & 1n);
    getPrefix = (y) => Uint8Array.of(isEven(y) ? 2 : 3);
    lift_x = (x) => {
      const c = koblitz(FpIsValidNot0(x));
      let r = 1n;
      for (let num = c, e = (P + 1n) / 4n; e > 0n; e >>= 1n) {
        if (e & 1n)
          r = r * num % P;
        num = num * num % P;
      }
      if (M(r * r) !== c)
        throw new Error("sqrt invalid");
      return new Point(x, isEven(r) ? r : M(-r), 1n);
    };
    Point = class _Point {
      static BASE;
      static ZERO;
      X;
      Y;
      Z;
      constructor(X, Y, Z) {
        this.X = FpIsValid(X);
        this.Y = FpIsValidNot0(Y);
        this.Z = FpIsValid(Z);
        freeze(this);
      }
      /** Returns the shared curve metadata object by reference.
       * It is readonly only at type level, and mutating it won't retarget arithmetic,
       * which already uses module-load snapshots. */
      static CURVE() {
        return secp256k1_CURVE;
      }
      /** Create 3d xyz point from 2d xy. (0, 0) => (0, 1, 0), not (0, 0, 1) */
      static fromAffine(ap) {
        const { x, y } = ap;
        return x === 0n && y === 0n ? I : new _Point(x, y, 1n);
      }
      /** Convert Uint8Array or hex string to Point. */
      static fromBytes(bytes) {
        abytes2(bytes);
        const length = bytes.length;
        const head = bytes[0];
        const x = sliceBytesNumBE(bytes, 1, 33);
        try {
          if (length === 33 && (head === 2 || head === 3)) {
            const p = lift_x(x);
            return head === 3 ? p.negate() : p;
          }
          if (length === 65 && head === 4)
            return new _Point(x, sliceBytesNumBE(bytes, 33, 65), 1n).assertValidity();
        } catch (error) {
          throw new Error(E_BADPOINT);
        }
        throw new Error(E_BADPOINT);
      }
      static fromHex(hex) {
        return _Point.fromBytes(hexToBytes(hex));
      }
      get x() {
        return this.toAffine().x;
      }
      get y() {
        return this.toAffine().y;
      }
      /** Equality check: compare points P&Q. */
      equals(other) {
        const { X: X1, Y: Y1, Z: Z1 } = this;
        const { X: X2, Y: Y2, Z: Z2 } = apoint(other);
        return M(X1 * Z2) === M(X2 * Z1) && M(Y1 * Z2) === M(Y2 * Z1);
      }
      is0() {
        return this.Z === 0n;
      }
      /** Flip point over y coordinate. */
      negate() {
        return new _Point(this.X, M(-this.Y), this.Z);
      }
      /** Point doubling: P+P, complete formula. */
      double() {
        return this.add(this);
      }
      /**
       * Point addition: P+Q, complete, exception-free formula
       * (Renes-Costello-Batina, algo 1 of [2015/1060](https://eprint.iacr.org/2015/1060)).
       * Cost: `12M + 0S + 3*a + 3*b3 + 23add`.
       */
      // prettier-ignore
      add(other) {
        const { X: X1, Y: Y1, Z: Z1 } = this;
        const { X: X2, Y: Y2, Z: Z2 } = apoint(other);
        const a = 0n;
        const b2 = 7n;
        let X3 = 0n, Y3 = 0n, Z3 = 0n;
        const b3 = M(b2 * 3n);
        let t0 = M(X1 * X2), t1 = M(Y1 * Y2), t2 = M(Z1 * Z2), t3 = M(X1 + Y1);
        let t4 = M(X2 + Y2);
        t3 = M(t3 * t4);
        t4 = M(t0 + t1);
        t3 = M(t3 - t4);
        t4 = M(X1 + Z1);
        let t5 = M(X2 + Z2);
        t4 = M(t4 * t5);
        t5 = M(t0 + t2);
        t4 = M(t4 - t5);
        t5 = M(Y1 + Z1);
        X3 = M(Y2 + Z2);
        t5 = M(t5 * X3);
        X3 = M(t1 + t2);
        t5 = M(t5 - X3);
        Z3 = M(a * t4);
        X3 = M(b3 * t2);
        Z3 = M(X3 + Z3);
        X3 = M(t1 - Z3);
        Z3 = M(t1 + Z3);
        Y3 = M(X3 * Z3);
        t1 = M(t0 + t0);
        t1 = M(t1 + t0);
        t2 = M(a * t2);
        t4 = M(b3 * t4);
        t1 = M(t1 + t2);
        t2 = M(t0 - t2);
        t2 = M(a * t2);
        t4 = M(t4 + t2);
        t0 = M(t1 * t4);
        Y3 = M(Y3 + t0);
        t0 = M(t5 * t4);
        X3 = M(t3 * X3);
        X3 = M(X3 - t0);
        t0 = M(t3 * t1);
        Z3 = M(t5 * Z3);
        Z3 = M(Z3 + t0);
        return new _Point(X3, Y3, Z3);
      }
      subtract(other) {
        return this.add(apoint(other).negate());
      }
      /**
       * Point-by-scalar multiplication. Scalar must be in range 1 <= n < CURVE.n.
       * Uses {@link wNAF} for base point.
       * Uses fake point to mitigate leakage shape in JS, not as a hard constant-time guarantee.
       * @param n scalar by which point is multiplied
       * @param safe safe mode guards against timing attacks; unsafe mode is faster
       */
      multiply(n, safe = true) {
        abool2(safe, "safe");
        if (!safe && n === 0n)
          return I;
        FnIsValidNot0(n);
        if (n === 1n)
          return this;
        if (this.equals(G))
          return wNAF(n).p;
        let p = I;
        let f = I;
        let d = this;
        for (let i = 0; safe ? i < 256 : n > 0n; i++) {
          if (n & 1n)
            p = p.add(d);
          else if (safe)
            f = f.add(d);
          d = d.double();
          n >>= 1n;
        }
        return p;
      }
      multiplyUnsafe(scalar) {
        return this.multiply(scalar, false);
      }
      /** Convert point to 2d xy affine point. (X, Y, Z) ∋ (x=X/Z, y=Y/Z) */
      toAffine() {
        const { X: x, Y: y, Z: z } = this;
        if (z === 0n)
          return { x: 0n, y: 0n };
        if (z === 1n)
          return { x, y };
        const iz = invert(z, P);
        if (M(z * iz) !== 1n)
          throw new Error("inverse invalid");
        return { x: M(x * iz), y: M(y * iz) };
      }
      /** Checks if the point is valid and on-curve. */
      assertValidity() {
        if (this.is0())
          throw new RangeError("bad point: ZERO");
        const { x, y } = this.toAffine();
        FpIsValidNot0(x);
        FpIsValidNot0(y);
        if (M(y * y) !== koblitz(x))
          throw new RangeError(E_BADPOINT);
        return this;
      }
      /** Converts point to 33/65-byte Uint8Array. */
      toBytes(isCompressed = true) {
        abool2(isCompressed, "isCompressed");
        const { x, y } = this.assertValidity().toAffine();
        const x32b = numTo32b(x);
        if (isCompressed)
          return concatBytes(getPrefix(y), x32b);
        return concatBytes(Uint8Array.of(4), x32b, numTo32b(y));
      }
      toHex(isCompressed) {
        return bytesToHex(this.toBytes(isCompressed));
      }
    };
    G = new Point(Gx, Gy, 1n);
    I = new Point(0n, 1n, 0n);
    Point.BASE = G;
    Point.ZERO = I;
    bytesToNumBE = (b2) => big("0x" + (bytesToHex(b2) || "0"));
    sliceBytesNumBE = (b2, from, to) => bytesToNumBE(b2.subarray(from, to));
    numTo32b = (num) => hexToBytes(padh(arange(num, 0n, 2n ** 256n), L * 2));
    secretKeyToScalar = (secretKey) => {
      const num = bytesToNumBE(abytes2(secretKey, L, "secret key"));
      return arange(num, 1n, N, "invalid secret key: outside of range");
    };
    highS = (n) => n > N >> 1n;
    getRecoveryBit = (x, y, r) => (x === r ? 0 : 2) | Number(y & 1n);
    getPublicKey = (privKey, isCompressed = true) => {
      return G.multiply(secretKeyToScalar(privKey)).toBytes(isCompressed);
    };
    assertRecoveryBit = (recovery) => {
      if (recovery != null && [0, 1, 2, 3].includes(recovery))
        return recovery;
      throw new Error("invalid recovery id");
    };
    assertSigFormat = (format) => {
      if (format === void 0)
        return;
      if (typeof format !== "string")
        throw new TypeError('"format" expected string, got type=' + typeof format);
      if (format === "der")
        throw new RangeError('Signature format "der" is not supported: switch to noble-curves');
      if (format !== SIG_COMPACT && format !== SIG_RECOVERED)
        throw new RangeError("Signature format must be one of: compact, recovered, der");
    };
    assertSigLength = (sig, format = SIG_COMPACT) => {
      assertSigFormat(format);
      if (sig instanceof Signature)
        throw new TypeError("Signature must be in Uint8Array, use .toBytes()");
      return abytes2(sig, 64 + Number(format === SIG_RECOVERED), "signature");
    };
    Signature = class _Signature {
      r;
      s;
      recovery;
      constructor(r, s, recovery) {
        this.r = FnIsValidNot0(r);
        this.s = FnIsValidNot0(s);
        if (recovery != null)
          this.recovery = assertRecoveryBit(recovery);
        freeze(this);
      }
      static fromBytes(b2, format = SIG_COMPACT) {
        b2 = assertSigLength(b2, format);
        let rec;
        if (format === SIG_RECOVERED) {
          rec = b2[0];
          b2 = b2.subarray(1);
        }
        const r = sliceBytesNumBE(b2, 0, L);
        const s = sliceBytesNumBE(b2, L, 64);
        return new _Signature(r, s, rec);
      }
      addRecoveryBit(bit) {
        return new _Signature(this.r, this.s, bit);
      }
      hasHighS() {
        return highS(this.s);
      }
      toBytes(format = SIG_COMPACT) {
        assertSigFormat(format);
        const { r, s, recovery } = this;
        const res = concatBytes(numTo32b(r), numTo32b(s));
        if (format === SIG_RECOVERED) {
          return concatBytes(Uint8Array.of(assertRecoveryBit(recovery)), res);
        }
        return res;
      }
    };
    MAX_PREHASHED_BYTES = 8192;
    E_MSGBIG = "input is too large";
    oversizedMsg = (bytes, prehash) => !prehash && bytes.length > MAX_PREHASHED_BYTES;
    bits2int = (bytes) => {
      if (oversizedMsg(bytes))
        throw new Error(E_MSGBIG);
      const delta = bytes.length * 8 - 256;
      const num = bytesToNumBE(bytes);
      return delta > 0 ? num >> big(delta) : num;
    };
    bits2int_modN = (bytes) => modN(bits2int(abytes2(bytes)));
    SIG_COMPACT = "compact";
    SIG_RECOVERED = "recovered";
    _sha = "SHA-256";
    hashes = {
      hmacSha256Async: async (key, message) => {
        abytes2(key, void 0, "key");
        const s = subtle();
        const m = snapshotBytes(message, "message");
        try {
          const algo = { name: "HMAC", hash: _sha, length: key.length * 8 };
          const k = await s.importKey("raw", key, algo, false, ["sign"]);
          return new Uint8Array(await s.sign("HMAC", k, m));
        } finally {
          m.fill(0);
        }
      },
      hmacSha256: void 0,
      sha256Async: async (msg) => new Uint8Array(await subtle().digest(_sha, abytes2(msg, void 0, "message"))),
      sha256: void 0
    };
    prepMsg = (msg, prehash, async_) => {
      const message = abytes2(msg, void 0, "message");
      if (!prehash)
        return message;
      return async_ ? callHashAsync("sha256Async", message) : callHash("sha256", message);
    };
    NULL = /* @__PURE__ */ new Uint8Array(0);
    byte0 = /* @__PURE__ */ Uint8Array.of(0);
    byte1 = /* @__PURE__ */ Uint8Array.of(1);
    _drbgErr = "drbg: tried max amount of iterations";
    hmacDrbg = (seed, pred) => {
      const v = new Uint8Array(L);
      const k = new Uint8Array(L);
      let i = 0;
      const reset = () => {
        v.fill(1);
        k.fill(0);
      };
      const h = (...b2) => callHash("hmacSha256", k, concatBytes(v, ...b2));
      const reseed = (seed2 = NULL) => {
        k.set(h(byte0, seed2));
        v.set(h());
        if (seed2.length === 0)
          return;
        k.set(h(byte1, seed2));
        v.set(h());
      };
      const gen = () => {
        if (i++ >= 1e3)
          throw new Error(_drbgErr);
        v.set(h());
        return v;
      };
      reset();
      try {
        reseed(seed);
        let res = void 0;
        while (!(res = pred(gen())))
          reseed();
        return res;
      } finally {
        reset();
      }
    };
    _sign = (messageHash, secretKey, opts, drbg) => {
      const [lowS, , format, extraEntropy] = opts;
      const h1i = bits2int_modN(messageHash);
      const d = secretKeyToScalar(secretKey);
      const seedArgs = [numTo32b(d), numTo32b(h1i)];
      if (extraEntropy !== void 0 && extraEntropy !== false) {
        seedArgs.push(abytes2(extraEntropy === true ? randomBytes(L) : extraEntropy, void 0, "extraEntropy"));
      }
      const k2sig = (kBytes) => {
        const k = bits2int(kBytes);
        if (!(1n <= k && k < N))
          return;
        const ik = invert(k, N);
        const q = G.multiply(k).toAffine();
        const r = modN(q.x);
        if (r === 0n)
          return;
        const s = modN(ik * (h1i + r * d));
        if (s === 0n)
          return;
        let recovery = getRecoveryBit(q.x, q.y, r);
        let normS = s;
        if (lowS && highS(s)) {
          normS = N - s;
          recovery ^= 1;
        }
        const sig = new Signature(r, normS, recovery);
        return sig.toBytes(format);
      };
      return drbg(concatBytes(...seedArgs), k2sig);
    };
    hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
    getOption = (opts, key) => {
      if (hasOwn(opts, key))
        return opts[key];
      if (!(key in opts))
        return void 0;
      for (let p = Object.getPrototypeOf(opts); p !== null; p = Object.getPrototypeOf(p)) {
        if (!hasOwn(p, key))
          continue;
        if (p === Object.prototype)
          return void 0;
        throw new TypeError(`"${key}" option must be an own property`);
      }
      return void 0;
    };
    boolOption = (opts, key) => {
      const value = getOption(opts, key);
      return value === void 0 ? true : abool2(value, key);
    };
    setDefaults = (opts, own = false) => {
      if (typeof opts !== "object" || opts === null || Array.isArray(opts) || ArrayBuffer.isView(opts) || Object.prototype.toString.call(opts) !== "[object Object]")
        throw new TypeError("expected valid options object");
      const e = getOption(opts, "extraEntropy");
      const format = getOption(opts, "format");
      assertSigFormat(format);
      return [
        boolOption(opts, "lowS"),
        boolOption(opts, "prehash"),
        format ?? SIG_COMPACT,
        own && e !== void 0 && typeof e !== "boolean" ? snapshotBytes(e, "extraEntropy") : e
      ];
    };
    sign = (message, secretKey, opts = {}) => {
      const o = setDefaults(opts);
      assertSigFormat(o[2]);
      const msg = prepMsg(message, o[1], false);
      return _sign(msg, secretKey, o, hmacDrbg);
    };
    etc = /* @__PURE__ */ freeze({
      hexToBytes,
      bytesToHex,
      concatBytes,
      bytesToNumberBE: bytesToNumBE,
      numberToBytesBE: numTo32b,
      mod: M,
      invert,
      randomBytes,
      secretKeyToScalar,
      abytes: abytes2
    });
    precompute = () => {
      const points = [];
      let p = G;
      let b2 = p;
      for (let w = 0; w < 33; w++) {
        b2 = p;
        points.push(b2);
        for (let i = 1; i < 128; i++) {
          b2 = b2.add(p);
          points.push(b2);
        }
        p = b2.double();
      }
      return points;
    };
    Gpows = void 0;
    ctneg = (cnd, p) => {
      const n = p.negate();
      return cnd ? n : p;
    };
    wNAF = (n) => {
      const comp = Gpows || (Gpows = precompute());
      let p = I;
      let f = G;
      for (let w = 0; w < 33; w++) {
        let wbits = Number(n & 255n);
        n >>= 8n;
        if (wbits > 128) {
          wbits -= 256;
          n += 1n;
        }
        const off = w * 128;
        const offP = off + Math.abs(wbits) - 1;
        const isOddW = w % 2 !== 0;
        const isNeg = wbits < 0;
        if (wbits === 0) {
          f = f.add(ctneg(isOddW, comp[off]));
        } else {
          p = p.add(ctneg(isNeg, comp[offP]));
        }
      }
      if (n !== 0n)
        throw new Error("invalid wnaf");
      return { p, f };
    };
  }
});

// node_modules/@noble/hashes/hmac.js
var _HMAC, hmac;
var init_hmac = __esm({
  "node_modules/@noble/hashes/hmac.js"() {
    init_utils();
    _HMAC = class {
      oHash;
      iHash;
      blockLen;
      outputLen;
      canXOF = false;
      finished = false;
      destroyed = false;
      constructor(hash, key) {
        ahash(hash);
        abytes(key, void 0, "key");
        this.iHash = hash.create();
        if (typeof this.iHash.update !== "function")
          throw new Error("expected Hash instance");
        this.blockLen = this.iHash.blockLen;
        this.outputLen = this.iHash.outputLen;
        const blockLen = this.blockLen;
        const pad = new Uint8Array(blockLen);
        let hashedKey;
        let oHash;
        try {
          if (key.length > blockLen) {
            const keyHash = hash.create();
            try {
              hashedKey = new Uint8Array(_checkOutputLength(keyHash.outputLen));
              keyHash.update(key).digestInto(hashedKey);
            } finally {
              keyHash.destroy();
            }
          }
          pad.set(hashedKey ?? key);
          for (let i = 0; i < pad.length; i++)
            pad[i] ^= 54;
          this.iHash.update(pad);
          this.oHash = oHash = hash.create();
          for (let i = 0; i < pad.length; i++)
            pad[i] ^= 54 ^ 92;
          oHash.update(pad);
        } catch (error) {
          this.iHash.destroy();
          oHash?.destroy();
          throw error;
        } finally {
          clean(pad);
          if (hashedKey)
            clean(hashedKey);
        }
      }
      update(buf) {
        aexists(this);
        this.iHash.update(buf);
        return this;
      }
      digestInto(out) {
        aexists(this);
        aoutput(out, this);
        this.finished = true;
        const buf = out.subarray(0, this.outputLen);
        this.iHash.digestInto(buf);
        this.oHash.update(buf);
        this.oHash.digestInto(buf);
        this.destroy();
      }
      digest() {
        aexists(this);
        return _digestOutput(this);
      }
      _cloneInto(to) {
        const existing = to;
        to ||= Object.create(Object.getPrototypeOf(this), {});
        const { oHash, iHash, finished, destroyed, blockLen, outputLen, canXOF } = this;
        to = to;
        to.finished = finished;
        to.destroyed = destroyed;
        to.blockLen = blockLen;
        to.outputLen = outputLen;
        to.canXOF = canXOF;
        to.oHash = oHash._cloneInto(existing?.oHash);
        to.iHash = iHash._cloneInto(existing?.iHash);
        return to;
      }
      clone() {
        return this._cloneInto();
      }
      destroy() {
        this.destroyed = true;
        this.oHash.destroy();
        this.iHash.destroy();
      }
    };
    hmac = /* @__PURE__ */ (() => {
      const hmac_ = ((hash, key, message) => _hashOnce(new _HMAC(hash, key), message));
      hmac_.create = (hash, key) => new _HMAC(hash, key);
      return hmac_;
    })();
  }
});

// node_modules/@noble/hashes/_u64.js
function setU64FromNum(view, byteOffset, n, isLE2) {
  const h = fromNumH(n);
  const l = fromNumL(n);
  view.setUint32(byteOffset, isLE2 ? l : h, isLE2);
  view.setUint32(byteOffset + 4, isLE2 ? h : l, isLE2);
}
var fromNumH, fromNumL;
var init_u64 = __esm({
  "node_modules/@noble/hashes/_u64.js"() {
    fromNumH = (n) => n / 2 ** 32 | 0;
    fromNumL = (n) => n >>> 0;
  }
});

// node_modules/@noble/hashes/_md.js
function _primeRoots(out, fn, check) {
  let h = 0;
  for (let p = 2, i = 0; i < out.length; p++) {
    let d = 2;
    while (p % d)
      d++;
    if (d === p) {
      const w = fn(p) % 1 * 2 ** 32 | 0;
      out[i++] = w;
      h = (h << 5) - h + w | 0;
    }
  }
  if (h !== check)
    throw new Error("invalid SHA2 constants");
  return out;
}
var HashMD, SHA256_IV;
var init_md = __esm({
  "node_modules/@noble/hashes/_md.js"() {
    init_u64();
    init_utils();
    HashMD = class {
      blockLen;
      outputLen;
      canXOF = false;
      padOffset;
      isLE;
      // For partial updates less than block size
      buffer;
      view;
      finished = false;
      length = 0;
      pos = 0;
      destroyed = false;
      constructor(blockLen, outputLen, padOffset, isLE2) {
        anumber(blockLen, "blockLen");
        anumber(outputLen, "outputLen");
        anumber(padOffset, "padOffset");
        abool(isLE2, "isLE");
        this.blockLen = blockLen;
        this.outputLen = outputLen;
        this.padOffset = padOffset;
        this.isLE = isLE2;
        this.buffer = new Uint8Array(blockLen);
        this.view = createView(this.buffer);
      }
      update(data) {
        aexists(this);
        abytes(data);
        const { view, buffer, blockLen } = this;
        const len = data.length;
        let processed = false;
        for (let pos = 0; pos < len; ) {
          const take = Math.min(blockLen - this.pos, len - pos);
          if (take === blockLen) {
            if (len - pos < 2 * blockLen && data.byteLength - pos >= blockLen) {
              buffer.set(len === blockLen ? data : data.subarray(pos, pos + blockLen));
              this.process(view, 0);
              buffer.fill(0);
              pos += blockLen;
              processed = true;
              continue;
            }
            const dataView = createView(data);
            for (; blockLen <= len - pos; pos += blockLen)
              this.process(dataView, pos);
            processed = true;
            continue;
          }
          buffer.set(pos === 0 && take === len ? data : data.subarray(pos, pos + take), this.pos);
          this.pos += take;
          pos += take;
          if (this.pos === blockLen) {
            this.process(view, 0);
            this.pos = 0;
            processed = true;
          }
        }
        this.length += data.length;
        if (processed)
          this.roundClean();
        return this;
      }
      digestInto(out) {
        aexists(this);
        aoutput(out, this);
        this.finished = true;
        const { buffer, view, blockLen, isLE: isLE2 } = this;
        let { pos } = this;
        buffer[pos++] = 128;
        buffer.fill(0, pos);
        if (this.padOffset > blockLen - pos) {
          this.process(view, 0);
          buffer.fill(0);
        }
        setU64FromNum(view, blockLen - 8, this.length * 8, isLE2);
        this.process(view, 0);
        this.roundClean();
        const len = this.outputLen;
        const outLen = len / 4;
        const state = this.get();
        if (len % 4 || outLen > state.length)
          throw new Error("invalid outputLen");
        for (let i = 0, p = 0; i < outLen; i++, p += 4) {
          const w = state[i];
          if (isLE2) {
            out[p] = w;
            out[p + 1] = w >>> 8;
            out[p + 2] = w >>> 16;
            out[p + 3] = w >>> 24;
          } else {
            out[p] = w >>> 24;
            out[p + 1] = w >>> 16;
            out[p + 2] = w >>> 8;
            out[p + 3] = w;
          }
        }
      }
      digest() {
        const { buffer, outputLen } = this;
        this.digestInto(buffer);
        const res = buffer.slice(0, outputLen);
        this.destroy();
        return res;
      }
      _cloneIntoMeta(to) {
        const { buffer, length, finished, destroyed, pos } = this;
        to.destroyed = destroyed;
        to.finished = finished;
        to.length = length;
        to.pos = pos;
        if (pos)
          to.buffer.set(buffer);
        return to;
      }
      clone() {
        return this._cloneInto();
      }
    };
    SHA256_IV = /* @__PURE__ */ _primeRoots(
      /* @__PURE__ */ new Uint32Array(8),
      Math.sqrt,
      -1516613119
    );
  }
});

// node_modules/@noble/hashes/sha2.js
function setBig32(out, pos, word) {
  out[pos] = word >>> 24;
  out[pos + 1] = word >>> 16;
  out[pos + 2] = word >>> 8;
  out[pos + 3] = word;
}
function sha256Compress(S, W) {
  let A = S[0], B = S[1], C = S[2], D4 = S[3], E = S[4], F = S[5], G2 = S[6], H3 = S[7];
  let T1 = 0, T2 = 0;
  for (let i = 0; i < 64; i += 2) {
    const j = i & 15;
    let w0 = W[j];
    if (i >= 16) {
      const W15 = W[j + 1 & 15], W2 = W[j + 14 & 15];
      w0 = (w0 + ((W15 >>> 7 | W15 << 25) ^ (W15 >>> 18 | W15 << 14) ^ W15 >>> 3) | 0) + (W[j + 9 & 15] + ((W2 >>> 17 | W2 << 15) ^ (W2 >>> 19 | W2 << 13) ^ W2 >>> 10) | 0) | 0;
      W[j] = w0;
    }
    T1 = ((H3 + SHA256_K[i] | 0) + w0 | 0) + (G2 ^ E & (F ^ G2)) | 0;
    T1 = T1 + ((E >>> 6 | E << 26) ^ (E >>> 11 | E << 21) ^ (E >>> 25 | E << 7)) | 0;
    T2 = ((A >>> 2 | A << 30) ^ (A >>> 13 | A << 19) ^ (A >>> 22 | A << 10)) + (A & B ^ C & (A ^ B)) | 0;
    H3 = G2;
    G2 = F;
    F = E;
    E = D4 + T1 | 0;
    D4 = C;
    C = B;
    B = A;
    A = T1 + T2 | 0;
    const j1 = i + 1 & 15;
    let w1 = W[j1];
    if (i >= 16) {
      const W15 = W[j1 + 1 & 15], W2 = W[j1 + 14 & 15];
      w1 = (w1 + ((W15 >>> 7 | W15 << 25) ^ (W15 >>> 18 | W15 << 14) ^ W15 >>> 3) | 0) + (W[j1 + 9 & 15] + ((W2 >>> 17 | W2 << 15) ^ (W2 >>> 19 | W2 << 13) ^ W2 >>> 10) | 0) | 0;
      W[j1] = w1;
    }
    T1 = ((H3 + SHA256_K[i + 1] | 0) + w1 | 0) + (G2 ^ E & (F ^ G2)) | 0;
    T1 = T1 + ((E >>> 6 | E << 26) ^ (E >>> 11 | E << 21) ^ (E >>> 25 | E << 7)) | 0;
    T2 = ((A >>> 2 | A << 30) ^ (A >>> 13 | A << 19) ^ (A >>> 22 | A << 10)) + (A & B ^ C & (A ^ B)) | 0;
    H3 = G2;
    G2 = F;
    F = E;
    E = D4 + T1 | 0;
    D4 = C;
    C = B;
    B = A;
    A = T1 + T2 | 0;
  }
  S[0] = A + S[0] | 0;
  S[1] = B + S[1] | 0;
  S[2] = C + S[2] | 0;
  S[3] = D4 + S[3] | 0;
  S[4] = E + S[4] | 0;
  S[5] = F + S[5] | 0;
  S[6] = G2 + S[6] | 0;
  S[7] = H3 + S[7] | 0;
}
function sha256OneShotCore(input, len, IV, outputLen, W, S) {
  S.set(IV);
  for (let start = 0; ; start += 64) {
    const blockLen = Math.min(64, Math.max(0, len - start));
    let pos = 0;
    for (; pos + 4 <= blockLen; pos += 4) {
      const offset = start + pos;
      W[pos >>> 2] = input[offset] << 24 | input[offset + 1] << 16 | input[offset + 2] << 8 | input[offset + 3];
    }
    for (let i = pos >>> 2; i < 16; i++)
      W[i] = 0;
    let word = 0;
    let shift = 24;
    for (; pos < blockLen; pos++, shift -= 8)
      word |= input[start + pos] << shift;
    if (len >= start && blockLen < 64)
      W[pos >>> 2] = word | 128 << shift;
    const last = len - start < 56;
    if (last)
      W[15] = len * 8;
    sha256Compress(S, W);
    if (last)
      break;
  }
  const out = new Uint8Array(outputLen);
  for (let pos = 0; pos < outputLen; pos += 4)
    setBig32(out, pos, S[pos >>> 2]);
  return out;
}
function sha256HashOneShot(input, len, IV, outputLen) {
  const shared = !sha256OneShotBusy;
  const W = shared ? SHA256_W : new Int32Array(16);
  const S = shared ? SHA256_S : new Int32Array(8);
  if (shared)
    sha256OneShotBusy = true;
  try {
    return sha256OneShotCore(input, len, IV, outputLen, W, S);
  } finally {
    for (let i = 0; i < 16; i++)
      W[i] = 0;
    for (let i = 0; i < 8; i++)
      S[i] = 0;
    if (shared)
      sha256OneShotBusy = false;
  }
}
function sha256Wrap(stateful, IV) {
  const outputLen = stateful.outputLen;
  return _wrapShortHash(stateful, 119, (input, len) => sha256HashOneShot(input, len, IV, outputLen));
}
var SHA256_K, SHA256_W, sha256OneShotBusy, SHA256_S, SHA2_32B, _SHA256, sha256;
var init_sha2 = __esm({
  "node_modules/@noble/hashes/sha2.js"() {
    init_md();
    init_utils();
    SHA256_K = /* @__PURE__ */ _primeRoots(
      /* @__PURE__ */ new Int32Array(64),
      Math.cbrt,
      -366505483
    );
    SHA256_W = /* @__PURE__ */ new Int32Array(/* @__PURE__ */ new ArrayBuffer(64));
    sha256OneShotBusy = false;
    SHA256_S = /* @__PURE__ */ new Int32Array(8);
    SHA2_32B = class extends HashMD {
      // Chaining value in one Int32Array(8), updated in place by the shared sha256Compress().
      S;
      constructor(outputLen, IV) {
        super(64, outputLen, 8, false);
        const S = new Int32Array(8);
        S.set(IV);
        this.S = S;
      }
      get() {
        return this.S;
      }
      _cloneInto(to) {
        (to ||= new this.constructor()).S.set(this.S);
        return this._cloneIntoMeta(to);
      }
      process(view, offset) {
        for (let i = 0; i < 16; i++, offset += 4)
          SHA256_W[i] = view.getInt32(offset, false);
        sha256Compress(this.S, SHA256_W);
      }
      roundClean() {
        for (let i = 0; i < 16; i++)
          SHA256_W[i] = 0;
      }
      destroy() {
        this.destroyed = true;
        this.buffer.fill(0);
        for (let i = 0; i < 8; i++)
          this.S[i] = 0;
      }
    };
    _SHA256 = class extends SHA2_32B {
      constructor() {
        super(32, SHA256_IV);
      }
    };
    sha256 = /* @__PURE__ */ sha256Wrap(
      /* @__PURE__ */ _createHasher(() => new _SHA256(), /* @__PURE__ */ oidNist(1)),
      SHA256_IV
    );
  }
});

// src/msgpack.js
function encode(v) {
  const out = [];
  put(v, out);
  return concat(out);
}
function concat(parts) {
  let n = 0;
  for (const p of parts) n += p.length;
  const u = new Uint8Array(n);
  let o = 0;
  for (const p of parts) {
    u.set(p, o);
    o += p.length;
  }
  return u;
}
function be(num, bytes) {
  const u = new Uint8Array(bytes);
  let n = BigInt(num);
  for (let i = bytes - 1; i >= 0; i--) {
    u[i] = Number(n & 0xffn);
    n >>= 8n;
  }
  return u;
}
function put(v, out) {
  if (v === null || v === void 0) return out.push(b(192));
  if (v === true) return out.push(b(195));
  if (v === false) return out.push(b(194));
  if (typeof v === "number" || typeof v === "bigint") {
    if (typeof v === "number" && !Number.isInteger(v)) throw new Error("msgpack: floats are not allowed, use strings");
    const n = BigInt(v);
    if (n >= 0n) {
      if (n < 128n) return out.push(b(Number(n)));
      if (n < 256n) return out.push(b(204, Number(n)));
      if (n < 65536n) return out.push(b(205), be(n, 2));
      if (n < 4294967296n) return out.push(b(206), be(n, 4));
      return out.push(b(207), be(n, 8));
    }
    if (n >= -32n) return out.push(b(Number(n) & 255));
    if (n >= -128n) return out.push(b(208), be(n & 0xffn, 1));
    if (n >= -32768n) return out.push(b(209), be(n & 0xffffn, 2));
    if (n >= -2147483648n) return out.push(b(210), be(n & 0xffffffffn, 4));
    return out.push(b(211), be(n & 0xffffffffffffffffn, 8));
  }
  if (typeof v === "string") {
    const s = enc.encode(v);
    const L2 = s.length;
    if (L2 < 32) out.push(b(160 | L2));
    else if (L2 < 256) out.push(b(217, L2));
    else if (L2 < 65536) out.push(b(218), be(L2, 2));
    else out.push(b(219), be(L2, 4));
    return out.push(s);
  }
  if (Array.isArray(v)) {
    const L2 = v.length;
    if (L2 < 16) out.push(b(144 | L2));
    else if (L2 < 65536) out.push(b(220), be(L2, 2));
    else out.push(b(221), be(L2, 4));
    for (const x of v) put(x, out);
    return;
  }
  if (typeof v === "object") {
    const keys = Object.keys(v);
    const L2 = keys.length;
    if (L2 < 16) out.push(b(128 | L2));
    else if (L2 < 65536) out.push(b(222), be(L2, 2));
    else out.push(b(223), be(L2, 4));
    for (const k of keys) {
      put(k, out);
      put(v[k], out);
    }
    return;
  }
  throw new Error("msgpack: unsupported type " + typeof v);
}
var enc, b;
var init_msgpack = __esm({
  "src/msgpack.js"() {
    enc = new TextEncoder();
    b = (...xs) => Uint8Array.from(xs);
  }
});

// src/sign.js
var sign_exports = {};
__export(sign_exports, {
  actionHash: () => actionHash,
  addressOf: () => addressOf,
  agentDigest: () => agentDigest,
  signL1Action: () => signL1Action
});
function cat(...parts) {
  let n = 0;
  for (const p of parts) n += p.length;
  const u = new Uint8Array(n);
  let o = 0;
  for (const p of parts) {
    u.set(p, o);
    o += p.length;
  }
  return u;
}
function be8(n) {
  const u = new Uint8Array(8);
  let x = BigInt(n);
  for (let i = 7; i >= 0; i--) {
    u[i] = Number(x & 0xffn);
    x >>= 8n;
  }
  return u;
}
function actionHash(action, nonce, vaultAddress = null, expiresAfter = null) {
  const parts = [encode(action), be8(nonce)];
  if (vaultAddress) parts.push(Uint8Array.from([1]), hexToBytes2(vaultAddress));
  else parts.push(Uint8Array.from([0]));
  if (expiresAfter !== null && expiresAfter !== void 0) parts.push(Uint8Array.from([0]), be8(expiresAfter));
  return keccak_256(cat(...parts));
}
function u256(n) {
  const u = new Uint8Array(32);
  let x = BigInt(n);
  for (let i = 31; i >= 0; i--) {
    u[i] = Number(x & 0xffn);
    x >>= 8n;
  }
  return u;
}
function agentDigest(source, connectionId) {
  const structHash = keccak_256(cat(AGENT_TYPEHASH, keccak_256(utf8(source)), connectionId));
  return keccak_256(cat(Uint8Array.from([25, 1]), DOMAIN_SEPARATOR, structHash));
}
async function signL1Action(privKeyHex, action, nonce, isMainnet, vaultAddress = null, expiresAfter = null) {
  const digest = agentDigest(isMainnet ? "a" : "b", actionHash(action, nonce, vaultAddress, expiresAfter));
  const sig = sign(digest, hexToBytes2(privKeyHex), { lowS: true, prehash: false, format: "recovered" });
  const rec = sig[0];
  const r = sig.slice(1, 33);
  const s = sig.slice(33, 65);
  return { r: intHex(r), s: intHex(s), v: 27 + rec };
}
function addressOf(privKeyHex) {
  const pub = getPublicKey(hexToBytes2(privKeyHex), false);
  return bytesToHex2(keccak_256(pub.slice(1)).slice(12)).toLowerCase();
}
var utf8, hexToBytes2, bytesToHex2, intHex, DOMAIN_TYPEHASH, AGENT_TYPEHASH, DOMAIN_SEPARATOR;
var init_sign = __esm({
  "src/sign.js"() {
    init_sha3();
    init_secp256k1();
    init_hmac();
    init_sha2();
    init_msgpack();
    hashes.sha256 = sha256;
    hashes.hmacSha256 = (key, msg) => hmac(sha256, key, msg);
    utf8 = (s) => new TextEncoder().encode(s);
    hexToBytes2 = (h) => etc.hexToBytes(h.replace(/^0x/, ""));
    bytesToHex2 = (u) => "0x" + etc.bytesToHex(u);
    intHex = (u) => "0x" + (etc.bytesToHex(u).replace(/^0+/, "") || "0");
    DOMAIN_TYPEHASH = keccak_256(utf8("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"));
    AGENT_TYPEHASH = keccak_256(utf8("Agent(string source,bytes32 connectionId)"));
    DOMAIN_SEPARATOR = keccak_256(cat(DOMAIN_TYPEHASH, keccak_256(utf8("Exchange")), keccak_256(utf8("1")), u256(1337), new Uint8Array(32)));
  }
});

// bot/manager.js
import { readFileSync as readFileSync2, writeFileSync as writeFileSync2, appendFileSync, existsSync as existsSync2, statSync as statSync2, unlinkSync } from "node:fs";

// src/api.js
init_sign();
var MAINNET = "https://api.hyperliquid.xyz";
function orderWire({ assetId, isBuy, px: px2, sz: sz2, reduceOnly, type, cloid }) {
  const w = { a: assetId, b: isBuy, p: px2, s: sz2, r: !!reduceOnly, t: type };
  if (cloid) w.c = cloid;
  return w;
}
var CLOID_TAG = { BREAK: 1, D20: 2, COPY: 3, MANUAL: 4, DISC: 5, ORB: 6 };
function newCloid(tag) {
  const u = new Uint8Array(16);
  globalThis.crypto.getRandomValues(u);
  if (tag && CLOID_TAG[tag]) {
    u[0] = 91;
    u[1] = CLOID_TAG[tag];
  }
  return "0x" + Array.from(u, (b2) => b2.toString(16).padStart(2, "0")).join("");
}
function cloidTag(c) {
  if (!c || !/^0x5b0[1-6]/i.test(c)) return null;
  return Object.keys(CLOID_TAG).find((k) => CLOID_TAG[k] === parseInt(c.slice(4, 6), 16)) || null;
}
function statusAt(res, i) {
  const st = res && res.response && res.response.data && res.response.data.statuses;
  const x = Array.isArray(st) ? st[i] : void 0;
  if (x === void 0) return { other: "no status" };
  if (x === "success") return { ok: true };
  if (typeof x === "string") return { other: x };
  if (x.filled) return { filled: { avgPx: Number(x.filled.avgPx), totalSz: Number(x.filled.totalSz), oid: x.filled.oid } };
  if (x.resting) return { resting: { oid: x.resting.oid } };
  if (x.error) return { error: String(x.error) };
  return { other: JSON.stringify(x).slice(0, 120) };
}
function orderAction(wires, grouping = "na") {
  return { type: "order", orders: wires, grouping };
}
function cancelAction(assetId, oids) {
  return { type: "cancel", cancels: oids.map((o) => ({ a: assetId, o })) };
}
function leverageAction(assetId, lev, isCross) {
  return { type: "updateLeverage", asset: assetId, isCross: !!isCross, leverage: lev };
}
function assetIdFor(dexIndex, i) {
  return dexIndex === null || dexIndex === void 0 ? i : 11e4 + dexIndex * 1e4 + i;
}
function parsePositions(ch) {
  return (ch && ch.assetPositions || []).map((ap) => ap.position).filter((p) => Number(p.szi) !== 0).map((p) => ({
    coin: p.coin,
    szi: Number(p.szi),
    entry: Number(p.entryPx),
    upnl: Number(p.unrealizedPnl),
    liq: p.liquidationPx ? Number(p.liquidationPx) : null,
    lev: p.leverage ? p.leverage.value : null,
    isCross: p.leverage ? p.leverage.type === "cross" : null,
    pv: Number(p.positionValue)
  }));
}
function parseOrders(oo) {
  return (Array.isArray(oo) ? oo : []).map((x) => ({
    coin: x.coin,
    oid: x.oid,
    side: x.side,
    px: Number(x.limitPx),
    sz: Number(x.sz),
    ro: !!x.reduceOnly,
    trig: !!x.isTrigger,
    tpx: x.triggerPx ? Number(x.triggerPx) : null,
    type: x.orderType || null,
    tif: x.tif ?? null,
    cloid: x.cloid || null,
    ts: x.timestamp || null
  }));
}
var HL = class {
  constructor({ baseUrl, isMainnet, privKey, account, fetchFn }) {
    this.baseUrl = baseUrl;
    this.isMainnet = isMainnet;
    this.privKey = privKey || null;
    this.account = account ? account.toLowerCase() : null;
    this.fetchFn = fetchFn || ((...a) => fetch(...a));
    this.assets = {};
    this.dexes = [];
  }
  get agentAddress() {
    return this.privKey ? addressOf(this.privKey) : null;
  }
  async post(path, body) {
    const r = await this.fetchFn(this.baseUrl + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(path === "/exchange" ? 2e4 : 12e3) });
    const text = await r.text();
    let j;
    try {
      j = JSON.parse(text);
    } catch {
      throw new Error(`${path} ${r.status}: ${text.slice(0, 200)}`);
    }
    if (!r.ok) throw new Error(`${path} ${r.status}: ${text.slice(0, 200)}`);
    return j;
  }
  /** Reads only, through a small queue so a burst of background reads can't trip Hyperliquid's per-device rate limit.
   *  At most 3 reads at once; the account reads (hi) jump the queue. A rate-limited read waits and tries again, up to 3 times (1.5, 3, 6 s). Sends never retry. */
  info(body, hi = false) {
    return new Promise((resolve, reject) => {
      const job = { body, resolve, reject };
      this._q ||= [];
      this._run ||= 0;
      if (hi) this._q.unshift(job);
      else this._q.push(job);
      this._pump();
    });
  }
  _pump() {
    while (this._run < 3 && this._q.length) {
      const job = this._q.shift();
      this._run++;
      (async () => {
        for (let k = 0; ; k++) {
          try {
            job.resolve(await this.post("/info", job.body));
            break;
          } catch (e) {
            if (!/ 429:/.test(String(e.message || e)) || k >= 3) {
              job.reject(e);
              break;
            }
            await new Promise((r) => setTimeout(r, 1500 * 2 ** k + Math.random() * 400));
          }
        }
      })().finally(() => {
        this._run--;
        this._pump();
      });
    }
  }
  async loadMeta() {
    const [meta, dexes] = await Promise.all([this.info({ type: "meta" }, true), this.info({ type: "perpDexs" }, true)]);
    this.dexes = dexes;
    meta.universe.forEach((u, i) => {
      this.assets[u.name] = { id: assetIdFor(null, i), szDecimals: u.szDecimals, maxLev: u.maxLeverage, dex: "", delisted: !!u.isDelisted };
    });
    const xyzIdx = dexes.findIndex((d) => d && d.name === "xyz");
    if (xyzIdx > 0) {
      const mx = await this.info({ type: "meta", dex: "xyz" }, true);
      mx.universe.forEach((u, i) => {
        this.assets[u.name] = { id: assetIdFor(xyzIdx - 1, i), szDecimals: u.szDecimals, maxLev: u.maxLeverage, dex: "xyz", delisted: !!u.isDelisted };
      });
    }
    return this.assets;
  }
  asset(coin) {
    const a = this.assets[coin];
    if (!a) throw new Error(`unknown coin ${coin}`);
    return a;
  }
  async snapshot() {
    const A = this.account;
    if (!A) throw new Error("main account address not set");
    const hasXyz = this.dexes.some((d) => d && d.name === "xyz");
    const q = (b2) => this.info(b2, true).catch((e) => ({ _err: String(e.message || e) }));
    const [ch, chx, spot, mids, midsx, oo, oox] = await Promise.all([
      q({ type: "clearinghouseState", user: A }),
      hasXyz ? q({ type: "clearinghouseState", user: A, dex: "xyz" }) : null,
      q({ type: "spotClearinghouseState", user: A }),
      q({ type: "allMids" }),
      hasXyz ? q({ type: "allMids", dex: "xyz" }) : null,
      q({ type: "frontendOpenOrders", user: A }),
      hasXyz ? q({ type: "frontendOpenOrders", user: A, dex: "xyz" }) : null
    ]);
    const ok = (x) => x && !x._err;
    const errors = Object.entries({ ch, chx, spot, mids, midsx, oo, oox }).filter(([, v]) => v && v._err).map(([k, v]) => `${k}: ${v._err}`);
    const positions = [...parsePositions(ok(ch) ? ch : null), ...parsePositions(ok(chx) ? chx : null)];
    const orders = [...parseOrders(ok(oo) ? oo : []), ...parseOrders(ok(oox) ? oox : [])];
    const upnl = positions.reduce((s, p) => s + p.upnl, 0);
    let usdc = null, hold = 0;
    if (ok(spot)) {
      for (const b2 of spot.balances || []) if (b2.coin === "USDC") {
        usdc = Number(b2.total);
        hold = Number(b2.hold);
      }
    }
    const av = [ch, chx].filter(ok).reduce((s, c) => s + Number(c.marginSummary.accountValue), 0);
    const wd = [ch, chx].filter(ok).reduce((s, c) => s + Number(c.withdrawable), 0);
    const unified = usdc !== null && (usdc >= av - 1e-6 || Math.abs(hold - av) <= Math.max(1, 0.02 * av));
    const equity = unified ? usdc : av;
    const free = unified ? usdc - hold : wd;
    const m = {};
    for (const src of [mids, midsx]) if (ok(src)) for (const [k, v] of Object.entries(src)) m[k] = Number(v);
    return { equity, free, upnl, positions, orders, mids: m, errors, ordersRead: ok(oo) && (!hasXyz || ok(oox)), posRead: ok(ch) && (!hasXyz || ok(chx)) };
  }
  async portfolio() {
    const A = this.account;
    if (!A) throw new Error("main account address not set");
    const r = await this.info({ type: "portfolio", user: A });
    return Object.fromEntries((Array.isArray(r) ? r : []).map(([k, v]) => [k, { av: (v.accountValueHistory || []).map(([t, x]) => [t, Number(x)]), pnl: (v.pnlHistory || []).map(([t, x]) => [t, Number(x)]) }]));
  }
  async fills(since) {
    const A = this.account;
    if (!A) throw new Error("main account address not set");
    const f = await this.info({ type: "userFillsByTime", user: A, startTime: since, aggregateByTime: true });
    return (Array.isArray(f) ? f : []).sort((a, b2) => a.time - b2.time);
  }
  async send(action, { dryRun = false } = {}) {
    if (!this.privKey) throw new Error("no API wallet key");
    const nonce = Date.now();
    const signature = await signL1Action(this.privKey, action, nonce, this.isMainnet);
    const payload = { action, nonce, signature, vaultAddress: null };
    if (dryRun) return { status: "dry", payload };
    let res;
    try {
      res = await this.post("/exchange", payload);
    } catch (e) {
      const m = String(e.message || e);
      if (/^\/exchange \d{3}:/.test(m)) throw new Error(`rejected by Hyperliquid: ${m.slice(0, 200)}. Nothing was placed.`);
      throw new Error(`UNKNOWN OUTCOME: the request may or may not have reached Hyperliquid (${m.slice(0, 120)}). Check Status before trying again.`);
    }
    if (res.status !== "ok") throw new Error(`exchange: ${JSON.stringify(res).slice(0, 300)}`);
    return res;
  }
};

// src/sizing.js
var MARKETS = {
  BTC: "BTC",
  GOLD: "xyz:GOLD",
  ETH: "ETH",
  SOL: "SOL",
  // D20 markets added Dec 17, 2026 (claude/more-markets-test-2026-12-17.md); KPEPE is Hyperliquid's kPEPE
  XRP: "XRP",
  DOGE: "DOGE",
  BNB: "BNB",
  ADA: "ADA",
  LINK: "LINK",
  LTC: "LTC",
  AAVE: "AAVE",
  NEAR: "NEAR",
  ZEC: "ZEC",
  AVAX: "AVAX",
  TAO: "TAO",
  ENA: "ENA",
  WLD: "WLD",
  KPEPE: "kPEPE"
};
var RISK_DEFAULT = 2;
var RISK_CAP = 6.5;
var LEV_CAP = 10;
function roundSize(sz2, szDecimals) {
  const f = 10 ** szDecimals;
  return Math.floor(sz2 * f + 1e-9) / f;
}
function fmtSize(sz2, szDecimals) {
  return String(Number(roundSize(sz2, szDecimals).toFixed(szDecimals)));
}
function roundPrice(px2, szDecimals) {
  if (Number.isInteger(px2)) return String(px2);
  const maxDec = Math.max(0, 6 - szDecimals);
  let p = Number(px2.toPrecision(5));
  if (Number.isInteger(p) && p !== Math.round(px2)) p = Math.round(px2);
  p = Number(p.toFixed(maxDec));
  return String(p);
}
function stopOnLosingSide(side, entry, stop) {
  return side === "LONG" ? stop < entry : stop > entry;
}
function sizeOrder({ equity, free, entry, stop, riskPct, maxLev, maintPct, szDecimals }) {
  if (!(riskPct > 0) || riskPct > RISK_CAP) throw new Error(`risk ${riskPct}% is outside 0 to ${RISK_CAP}%`);
  if (!(equity > 0)) throw new Error("equity not read");
  const dist = Math.abs(entry - stop);
  if (!(dist > 0)) throw new Error("stop equals entry");
  const risk = equity * riskPct / 100;
  const units = roundSize(risk / dist, szDecimals);
  const stopPct = dist / entry;
  const lev = Math.max(1, Math.min(LEV_CAP, maxLev || LEV_CAP, Math.floor(1 / (2 * stopPct + (maintPct || 0) / 100))));
  const notional = units * entry;
  const slider = free > 0 ? Math.max(1, Math.round(notional / (free * lev) * 100)) : null;
  return { units, risk: units * dist, riskPct: units * dist / equity * 100, stopPct, lev, notional, slider, tooSmall: notional < 10 || units <= 0, overMargin: slider !== null && slider > 100 };
}
function breakLevels({ entry, stop, units, szDecimals, side }) {
  const R = Math.abs(entry - stop);
  const d = side === "LONG" ? 1 : -1;
  return { r1: entry + d * R, r2: entry + 2 * d * R, third: roundSize(units / 3, szDecimals) };
}
function zonedParts(date, tz) {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour12: false, weekday: "short", hour: "2-digit", minute: "2-digit" });
  const o = Object.fromEntries(f.formatToParts(date).filter((p) => p.type !== "literal").map((p) => [p.type, p.value]));
  return { wd: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(o.weekday), hm: Number(o.hour) % 24 + Number(o.minute) / 60 };
}
function isBlackout(date = /* @__PURE__ */ new Date()) {
  const { wd, hm } = zonedParts(date, "America/Edmonton");
  return wd <= 4 && hm >= 8.5 && hm < 9;
}
function goldHours(date = /* @__PURE__ */ new Date()) {
  const { wd, hm } = zonedParts(date, "America/New_York");
  if (wd === 5 || wd === 4 && hm >= 15 || wd === 6 && hm < 18) return "closed (wknd)";
  if (hm >= 17 && hm < 18) return "closed (break)";
  return "open";
}

// src/flows.js
var MKT_SLIP = 0.01;
var STOP_SLIP = 0.05;
function px(hl, coin, v) {
  return roundPrice(v, hl.asset(coin).szDecimals);
}
function sz(hl, coin, v) {
  return fmtSize(v, hl.asset(coin).szDecimals);
}
function fail(msg, out) {
  const e = new Error(msg);
  e.steps = out;
  return e;
}
async function sendKeep(hl, action, opts, out) {
  try {
    return await hl.send(action, opts);
  } catch (e) {
    if (!e.steps) e.steps = out;
    throw e;
  }
}
function stopChild(hl, coin, side, stop, units, cloid) {
  const isBuy = side === "SHORT";
  return orderWire({
    assetId: hl.asset(coin).id,
    isBuy,
    px: px(hl, coin, stop * (isBuy ? 1 + STOP_SLIP : 1 - STOP_SLIP)),
    sz: sz(hl, coin, units),
    reduceOnly: true,
    type: { trigger: { isMarket: true, triggerPx: px(hl, coin, stop), tpsl: "sl" } },
    ...cloid ? { cloid } : {}
  });
}
function marketEntry(hl, coin, side, mid, units, tag) {
  const isBuy = side === "LONG";
  return orderWire({ assetId: hl.asset(coin).id, isBuy, px: px(hl, coin, mid * (isBuy ? 1 + MKT_SLIP : 1 - MKT_SLIP)), sz: sz(hl, coin, units), reduceOnly: false, type: { limit: { tif: "Ioc" } }, cloid: newCloid(tag) });
}
async function setLeverage(hl, coin, lev, snap, out, opts) {
  const pos = snap.positions.find((p) => p.coin === coin);
  if (pos && pos.lev === lev && pos.isCross === false) return;
  const res = await sendKeep(hl, leverageAction(hl.asset(coin).id, lev, false), opts, out);
  const st = statusAt(res, 0);
  if (res.status !== "dry" && st.error) throw fail(`leverage rejected: ${st.error}. Nothing was placed.`, out);
  out.push({ label: `leverage isolated ${lev}x`, res });
}
async function ensureStop(hl, coin, side, stop, units, out, opts, why) {
  try {
    const res = await hl.send(orderAction([stopChild(hl, coin, side, stop, units)], "positionTpsl"), opts);
    const st = statusAt(res, 0);
    if (res.status !== "dry" && st.error) out.push({ label: `${why}: replacement stop ${px(hl, coin, stop)} REJECTED. SET THE STOP BY HAND NOW.`, error: st.error });
    else out.push({ label: `${why}: replacement stop ${px(hl, coin, stop)} placed on ${sz(hl, coin, units)}`, res, warn: true });
  } catch (e) {
    out.push({ label: `${why}: replacement stop FAILED. SET THE STOP BY HAND NOW.`, error: String(e.message || e) });
  }
}
function plan(hl, { kind, coin, side, stop, price, riskPct, snap }) {
  const a = hl.asset(coin);
  const mid = snap.mids[coin];
  if (!(mid > 0)) throw new Error(`no price for ${coin}`);
  let entry = kind === "d20" || kind === "manual" && price ? price : mid;
  if (kind === "d20") entry = side === "LONG" ? Math.min(price, mid) : Math.max(price, mid);
  const s = sizeOrder({ equity: snap.equity, free: snap.free, entry, stop, riskPct, maxLev: a.maxLev, maintPct: 100 / (2 * a.maxLev), szDecimals: a.szDecimals });
  if (s.overMargin) {
    s.units = roundSize(snap.free * s.lev / entry * 0.98, a.szDecimals);
    s.risk = s.units * Math.abs(entry - stop);
    s.riskPct = s.risk / snap.equity * 100;
    s.notional = s.units * entry;
    s.slider = 98;
    s.tooSmall = s.notional < 10 || s.units <= 0;
  }
  const lv = kind === "break" ? breakLevels({ entry, stop, units: s.units, szDecimals: a.szDecimals, side }) : null;
  return { kind, coin, side, stop, entry, mid, ...s, levels: lv, isMarket: kind === "break" || kind === "manual" && !price };
}
async function marketWithStop(hl, p, out, opts) {
  const entry = marketEntry(hl, p.coin, p.side, p.mid, p.units, p.tag || "BREAK");
  const r = await sendKeep(hl, orderAction([entry, stopChild(hl, p.coin, p.side, p.stop, p.units)], "normalTpsl"), opts, out);
  if (r.status === "dry") {
    out.push({ label: "market entry with stop", res: r });
    return "dry";
  }
  const e = statusAt(r, 0), st = statusAt(r, 1);
  if (e.error) throw fail(`entry rejected: ${e.error}. Nothing was placed.`, out);
  if (!e.filled || !(e.filled.totalSz > 0)) {
    out.push({ label: "entry did not fill (IOC). Nothing was placed.", res: r, warn: true });
    return null;
  }
  const f = e.filled;
  const want = sz(hl, p.coin, p.units), got = sz(hl, p.coin, f.totalSz);
  out.push({ label: `market entry filled ${got} at ${f.avgPx}`, res: r });
  if (st.error) await ensureStop(hl, p.coin, p.side, p.stop, f.totalSz, out, opts, `stop child rejected (${st.error})`);
  else if (got !== want) await ensureStop(hl, p.coin, p.side, p.stop, f.totalSz, out, opts, `partial fill ${got} of ${want}, the attached stop was dropped`);
  else if (!st.resting && !st.filled && !/^waitingFor/i.test(st.other || "")) await ensureStop(hl, p.coin, p.side, p.stop, f.totalSz, out, opts, `stop child status unclear (${st.other || "unknown"})`);
  else out.push({ label: `stop ${px(hl, p.coin, p.stop)} attached`, ok: true });
  return f;
}
async function placeBreak(hl, p, opts = {}) {
  const out = [];
  await setLeverage(hl, p.coin, p.lev, p.snap, out, opts);
  let f = await marketWithStop(hl, p, out, opts);
  if (f === "dry") f = { avgPx: p.entry, totalSz: p.units, dry: true };
  if (f) {
    const lv = breakLevels({ entry: f.avgPx, stop: p.stop, units: f.totalSz, szDecimals: hl.asset(p.coin).szDecimals, side: p.side });
    const third = orderWire({ assetId: hl.asset(p.coin).id, isBuy: p.side === "SHORT", px: px(hl, p.coin, lv.r2), sz: sz(hl, p.coin, lv.third), reduceOnly: true, type: { limit: { tif: "Gtc" } }, cloid: newCloid() });
    try {
      const r2 = await hl.send(orderAction([third], "na"), opts);
      const s2 = statusAt(r2, 0);
      if (s2.error) out.push({ label: `one third at +2R ${px(hl, p.coin, lv.r2)} rejected: place it by hand`, error: s2.error });
      else out.push({ label: `one third (${sz(hl, p.coin, lv.third)}) resting at +2R ${px(hl, p.coin, lv.r2)}`, res: r2 });
    } catch (e) {
      out.push({ label: "one third at +2R FAILED, place it by hand", error: String(e.message || e) });
    }
    out.fill = f;
    out.levels = lv;
  }
  return out;
}
async function placeD20(hl, p, opts = {}) {
  const out = [];
  await setLeverage(hl, p.coin, p.lev, p.snap, out, opts);
  const mk = (tif) => orderAction([
    orderWire({ assetId: hl.asset(p.coin).id, isBuy: p.side === "LONG", px: px(hl, p.coin, p.entry), sz: sz(hl, p.coin, p.units), reduceOnly: false, type: { limit: { tif } }, cloid: newCloid(p.tag || "D20") }),
    stopChild(hl, p.coin, p.side, p.stop, p.units)
  ], "normalTpsl");
  let r = await sendKeep(hl, mk("Alo"), opts, out);
  let label = "limit entry (post only) with stop";
  if (r.status === "dry") {
    out.push({ label, res: r });
    return out;
  }
  let e = statusAt(r, 0);
  if (e.error && /post.?only|immediately match|would match/i.test(e.error)) {
    if (isBlackout()) throw fail("the limit would fill at once and it is 8:30 to 9:00 Calgary: no market orders now. Nothing was placed.", out);
    r = await sendKeep(hl, mk("Gtc"), opts, out);
    label = "post only rejected, placed as GTC with stop";
    e = statusAt(r, 0);
  }
  if (e.error) throw fail(`entry rejected: ${e.error}. Nothing was placed.`, out);
  out.push({ label, res: r });
  const st = statusAt(r, 1);
  if (e.filled && e.filled.totalSz > 0) {
    const want = sz(hl, p.coin, p.units), got = sz(hl, p.coin, e.filled.totalSz);
    if (st.error) await ensureStop(hl, p.coin, p.side, p.stop, e.filled.totalSz, out, opts, `stop child rejected (${st.error})`);
    else if (got !== want) await ensureStop(hl, p.coin, p.side, p.stop, e.filled.totalSz, out, opts, `partial fill ${got} of ${want}, the attached stop was dropped`);
  } else if (st.error) await takeDownEntry(hl, p, e.resting && e.resting.oid, st.error, out, opts);
  return out;
}
async function takeDownEntry(hl, p, oid, why, out, opts) {
  let cs = { error: "no order id" };
  try {
    if (oid) cs = statusAt(await hl.send(cancelAction(hl.asset(p.coin).id, [oid]), opts), 0);
  } catch (x) {
    cs = { error: String(x.message || x) };
  }
  if (!cs.error) {
    out.push({ label: `stop child rejected (${why}): the resting entry was cancelled. Nothing was placed.`, warn: true });
    return;
  }
  let pos = null;
  try {
    if (typeof hl.snapshot === "function") {
      const sn = await hl.snapshot();
      pos = sn.positions.find((x) => x.coin === p.coin) || null;
    }
  } catch {
  }
  if (pos && (p.side === "LONG" && pos.szi > 0 || p.side === "SHORT" && pos.szi < 0)) await ensureStop(hl, p.coin, p.side, p.stop, Math.abs(pos.szi), out, opts, `stop child rejected and the entry had filled (${cs.error})`);
  else out.push({ label: `stop child rejected (${why}) and the entry could NOT be cancelled (${cs.error}). CHECK STATUS AND SET THE STOP BY HAND if it filled.`, error: cs.error });
}
function tpWire(hl, coin, side, target, units) {
  const isBuy = side === "SHORT";
  return orderWire({ assetId: hl.asset(coin).id, isBuy, px: px(hl, coin, target * (isBuy ? 1 + STOP_SLIP : 1 - STOP_SLIP)), sz: sz(hl, coin, units), reduceOnly: true, type: { trigger: { isMarket: true, triggerPx: px(hl, coin, target), tpsl: "tp" } } });
}
async function attachTarget(hl, p, f, out, opts) {
  const fillPx = Number(f.avgPx);
  if (p.side === "LONG" ? p.target <= fillPx : p.target >= fillPx) {
    out.push({ label: `target ${px(hl, p.coin, p.target)} skipped: price is already past it`, warn: true });
    return;
  }
  const tp = tpWire(hl, p.coin, p.side, p.target, f.totalSz);
  try {
    const r = await hl.send(orderAction([tp], "positionTpsl"), opts);
    const st = statusAt(r, 0);
    if (r.status !== "dry" && st.error) out.push({ label: `target ${px(hl, p.coin, p.target)} rejected: set it by hand`, error: st.error });
    else out.push({ label: `target ${px(hl, p.coin, p.target)} attached`, res: r, ok: true });
  } catch (e) {
    out.push({ label: `target ${px(hl, p.coin, p.target)} FAILED, set it by hand`, error: String(e.message || e) });
  }
}
async function placeManual(hl, p, opts = {}) {
  p = { ...p, tag: p.tag || "MANUAL" };
  const out = [];
  await setLeverage(hl, p.coin, p.lev, p.snap, out, opts);
  if (p.isMarket) {
    const f = await marketWithStop(hl, p, out, opts);
    if (p.target && f) await attachTarget(hl, p, f === "dry" ? { totalSz: p.units, avgPx: p.entry } : f, out, opts);
    return out;
  }
  const q = { ...p, entry: p.entry };
  const crosses = q.side === "LONG" ? q.entry >= q.mid : q.entry <= q.mid;
  if (crosses && isBlackout()) throw fail("that limit would fill at once and it is 8:30 to 9:00 Calgary: no market orders now. Nothing was placed.", out);
  const r = await sendKeep(hl, orderAction([
    orderWire({ assetId: hl.asset(q.coin).id, isBuy: q.side === "LONG", px: px(hl, q.coin, q.entry), sz: sz(hl, q.coin, q.units), reduceOnly: false, type: { limit: { tif: "Gtc" } }, cloid: newCloid(q.tag || "MANUAL") }),
    stopChild(hl, q.coin, q.side, q.stop, q.units)
  ], "normalTpsl"), opts, out);
  if (r.status === "dry") {
    out.push({ label: "limit entry with stop", res: r });
    return out;
  }
  const e = statusAt(r, 0), st = statusAt(r, 1);
  if (e.error) throw fail(`entry rejected: ${e.error}. Nothing was placed.`, out);
  out.push({ label: "limit entry with stop", res: r });
  if (e.filled && e.filled.totalSz > 0 && (st.error || sz(hl, q.coin, e.filled.totalSz) !== sz(hl, q.coin, q.units))) await ensureStop(hl, q.coin, q.side, q.stop, e.filled.totalSz, out, opts, st.error ? `stop child rejected (${st.error})` : "partial fill, the attached stop was dropped");
  else if (st.error) await takeDownEntry(hl, q, e.resting && e.resting.oid, st.error, out, opts);
  return out;
}
function position(snap, coin) {
  const pos = snap.positions.find((p) => p.coin === coin);
  if (!pos) throw new Error(`no ${coin} position`);
  return pos;
}
function slOrders(snap, coin) {
  return snap.orders.filter((o) => o.coin === coin && o.trig && o.ro && /stop/i.test(o.type || ""));
}
async function cancelTolerant(hl, coin, oids, out, opts, label) {
  if (!oids.length) return;
  try {
    const res = await hl.send(cancelAction(hl.asset(coin).id, oids), opts);
    const errs = oids.map((_, i) => statusAt(res, i)).filter((s) => s.error).map((s) => s.error);
    const gone = errs.filter((m) => /never placed|already canceled|filled/i.test(m)).length, other = errs.length - gone;
    out.push({ label: `${label}${gone ? ` (${gone} already gone)` : ""}${other ? ` (${other} could not be cancelled)` : ""}`, res, error: other ? errs.find((m) => !/never placed|already canceled|filled/i.test(m)) : void 0 });
  } catch (e) {
    out.push({ label: `${label} failed, carrying on`, error: String(e.message || e) });
  }
}
async function moveStop(hl, { coin, newStop, snap, tag }, opts = {}) {
  const pos = position(snap, coin);
  const side = pos.szi > 0 ? "LONG" : "SHORT";
  const out = [];
  const keep = tag || (slOrders(snap, coin).some((o) => cloidTag(o.cloid) === "DISC") ? "DISC" : null);
  const res = await sendKeep(hl, orderAction([stopChild(hl, coin, side, newStop, Math.abs(pos.szi), keep ? newCloid(keep) : void 0)], "positionTpsl"), opts, out);
  const st = statusAt(res, 0);
  if (res.status !== "dry" && st.error) throw fail(`new stop rejected: ${st.error}. The old stop is still in place.`, out);
  out.push({ label: `stop ${px(hl, coin, newStop)} on the full position`, res });
  await cancelTolerant(hl, coin, slOrders(snap, coin).map((o) => o.oid), out, opts, "old stop cancelled");
  return out;
}
async function closeThird(hl, { coin, price, snap }, opts = {}) {
  const pos = position(snap, coin);
  const units = roundSize(Math.abs(pos.szi) / 3, hl.asset(coin).szDecimals);
  const isBuy = pos.szi < 0;
  if (!(units > 0)) throw fail("a third of this position rounds to zero: close it all instead.", []);
  const w = price ? orderWire({ assetId: hl.asset(coin).id, isBuy, px: px(hl, coin, price), sz: sz(hl, coin, units), reduceOnly: true, type: { limit: { tif: "Gtc" } }, cloid: newCloid() }) : orderWire({ assetId: hl.asset(coin).id, isBuy, px: px(hl, coin, snap.mids[coin] * (isBuy ? 1 + MKT_SLIP : 1 - MKT_SLIP)), sz: sz(hl, coin, units), reduceOnly: true, type: { limit: { tif: "Ioc" } }, cloid: newCloid() });
  const res = await hl.send(orderAction([w], "na"), opts);
  const st = statusAt(res, 0);
  if (res.status !== "dry" && st.error) throw fail(`rejected: ${st.error}`, []);
  return [{ label: price ? `one third (${units}) limit at ${price}` : `one third (${units}) at market`, res }];
}
async function reduceBy(hl, { coin, units, snap }, opts = {}) {
  const pos = position(snap, coin);
  const isBuy = pos.szi < 0;
  const u = roundSize(Math.min(units, Math.abs(pos.szi)), hl.asset(coin).szDecimals);
  if (!(u > 0)) throw fail("that cut rounds to zero.", []);
  const w = orderWire({ assetId: hl.asset(coin).id, isBuy, px: px(hl, coin, snap.mids[coin] * (isBuy ? 1 + MKT_SLIP : 1 - MKT_SLIP)), sz: sz(hl, coin, u), reduceOnly: true, type: { limit: { tif: "Ioc" } }, cloid: newCloid() });
  const res = await hl.send(orderAction([w], "na"), opts);
  const st = statusAt(res, 0);
  if (res.status !== "dry" && st.error) throw fail(`rejected: ${st.error}`, []);
  return [{ label: res.status === "dry" ? `cut ${u} at market` : st.filled ? `cut ${sz(hl, coin, st.filled.totalSz)} at ${st.filled.avgPx}` : `cut did not fill (IOC). Nothing changed.`, res, warn: res.status !== "dry" && !st.filled }];
}
async function closeAll(hl, { coin, snap }, opts = {}) {
  const pos = position(snap, coin);
  const isBuy = pos.szi < 0;
  const out = [];
  const w = orderWire({ assetId: hl.asset(coin).id, isBuy, px: px(hl, coin, snap.mids[coin] * (isBuy ? 1 + MKT_SLIP : 1 - MKT_SLIP)), sz: sz(hl, coin, Math.abs(pos.szi)), reduceOnly: true, type: { limit: { tif: "Ioc" } }, cloid: newCloid() });
  const res = await sendKeep(hl, orderAction([w], "na"), opts, out);
  const st = statusAt(res, 0);
  if (res.status !== "dry" && st.error) throw fail(`close rejected: ${st.error}. Position and orders unchanged.`, out);
  const all = snap.orders.filter((o) => o.coin === coin).map((o) => o.oid);
  if (res.status === "dry") {
    out.push({ label: `close ${Math.abs(pos.szi)} at market`, res });
    await cancelTolerant(hl, coin, all, out, opts, "orders cancelled");
    return out;
  }
  const want = sz(hl, coin, Math.abs(pos.szi)), got = st.filled ? sz(hl, coin, st.filled.totalSz) : null;
  if (got === want) {
    out.push({ label: `closed ${got} at ${st.filled.avgPx}`, res });
    await cancelTolerant(hl, coin, all, out, opts, "orders cancelled");
  } else if (st.filled && st.filled.totalSz > 0) out.push({ label: `closed only ${got} of ${want} (thin book). The stop was KEPT on the rest. Close the rest BY HAND.`, res, error: "partial close" });
  else out.push({ label: `close did not fill (IOC). Position and stop unchanged, nothing cancelled.`, res, warn: true });
  return out;
}
async function swingLevel(hl, coin, side) {
  const now = Date.now();
  const cs = await hl.info({ type: "candleSnapshot", req: { coin, interval: "4h", startTime: now - 20 * 864e5, endTime: now } });
  const cd = (cs || []).filter((x) => x.T < now).map((x) => ({ h: Number(x.h), l: Number(x.l), c: Number(x.c), T: x.T }));
  if (cd.length < 20) throw new Error("not enough 4H candles");
  let atr2 = 0;
  for (let i = cd.length - 14; i < cd.length; i++) atr2 += Math.max(cd[i].h - cd[i].l, Math.abs(cd[i].h - cd[i - 1].c), Math.abs(cd[i].l - cd[i - 1].c));
  atr2 /= 14;
  let sw = null;
  for (let i = cd.length - 3; i >= 2; i--) {
    const ok = side === "LONG" ? [i - 1, i - 2, i + 1, i + 2].every((j) => cd[i].l < cd[j].l) : [i - 1, i - 2, i + 1, i + 2].every((j) => cd[i].h > cd[j].h);
    if (ok) {
      sw = { level: side === "LONG" ? cd[i].l : cd[i].h, closed: cd[i].T + 1 };
      break;
    }
  }
  if (!sw) throw new Error("no 4H swing found");
  return { swing: sw.level, atr: atr2, stop: side === "LONG" ? sw.level - 0.2 * atr2 : sw.level + 0.2 * atr2, closed: sw.closed };
}
async function cancelOrders(hl, { coin, oids }, opts = {}) {
  const out = [];
  await cancelTolerant(hl, coin, oids, out, opts, `cancel ${oids.length}`);
  return out;
}

// src/scan.js
var BREAK_MKTS = ["BTC", "GOLD"];
var PAUSED = { GOLD: "gold is paused: the 0.09% fee eats its edge" };
var pausedCoin = (coin) => PAUSED[String(coin).replace(/^xyz:/, "")] || null;
var D20_MKTS = ["ETH", "SOL", "XRP", "DOGE", "BNB", "ADA", "LINK", "LTC", "AAVE", "NEAR", "ZEC", "AVAX", "TAO", "ENA", "WLD", "KPEPE"];
var D20_NEW_FROM = Date.UTC(2026, 11, 18, 0, 0);
var CORE20 = /* @__PURE__ */ new Set(["ETH", "SOL"]);
var D = 864e5;
var H4 = 144e5;
var closed = (a, now) => (a || []).filter((x) => x.T < now).map((x) => ({ t: x.t, T: x.T, o: +x.o, h: +x.h, l: +x.l, c: +x.c }));
function atr(cd, n, end = cd.length) {
  if (end < n + 1) return null;
  let s = 0;
  for (let i = end - n; i < end; i++) s += Math.max(cd[i].h - cd[i].l, Math.abs(cd[i].h - cd[i - 1].c), Math.abs(cd[i].l - cd[i - 1].c));
  return s / n;
}
function swings(cd) {
  const hi = [], lo = [];
  for (let i = 2; i < cd.length - 2; i++) {
    const nb = [i - 1, i - 2, i + 1, i + 2];
    if (nb.every((j) => cd[i].h > cd[j].h)) hi.push({ i, p: cd[i].h, T: cd[i].T });
    if (nb.every((j) => cd[i].l < cd[j].l)) lo.push({ i, p: cd[i].l, T: cd[i].T });
  }
  return { hi, lo };
}
function brk(cd, hi, lo, side) {
  const pts = side === "LONG" ? lo : hi;
  if (pts.length < 3) return null;
  const [p1, p2, p3] = pts.slice(-3);
  if (!(side === "LONG" ? p1.p < p2.p && p2.p < p3.p : p1.p > p2.p && p2.p > p3.p)) return null;
  const seg = cd.slice(p2.i, p3.i + 1);
  const C = side === "LONG" ? Math.max(...seg.map((x) => x.h)) : Math.min(...seg.map((x) => x.l));
  let bi = -1;
  for (let i = p3.i + 1; i < cd.length; i++) if (side === "LONG" ? cd[i].c > C : cd[i].c < C) {
    bi = i;
    break;
  }
  const base = { C, L3: p3.p };
  if (bi < 0) return { ...base, state: "WATCH" };
  let inv = false;
  for (let i = bi + 1; i < cd.length; i++) if (side === "LONG" ? cd[i].c < p3.p : cd[i].c > p3.p) inv = true;
  return { ...base, state: "BREAK", bc: cd[bi].c, bT: cd[bi].T + 1, closedAfter: cd.length - 1 - bi, invalidated: inv };
}
function dtrend(d) {
  const cl = d.map((x) => x.c);
  if (cl.length < 64) return { cdLong: false, cdShort: false };
  const c = cl[cl.length - 1], s50 = cl.slice(-50).reduce((a, b2) => a + b2, 0) / 50, m1 = c / cl[cl.length - 22] - 1;
  return { c, s50, m1, cdLong: c < s50 && m1 < 0, cdShort: c > s50 && m1 > 0 };
}
function breakStop(b2, side, a4) {
  let S = side === "LONG" ? b2.L3 - 0.2 * a4 : b2.L3 + 0.2 * a4;
  if (Math.abs(b2.C - S) < 1.5 * a4) S = side === "LONG" ? b2.C - 1.5 * a4 : b2.C + 1.5 * a4;
  return S;
}
function scanBreak(mkt2, c4, d, px2, now) {
  const { hi, lo } = swings(c4), a4 = atr(c4, 14), dt = dtrend(d), out = [];
  for (const side of ["LONG", "SHORT"]) {
    const b2 = brk(c4, hi, lo, side);
    if (!b2 || !a4) continue;
    const S = breakStop(b2, side, a4), item = { sys: "BREAK", mkt: mkt2, side, C: b2.C, L3: b2.L3, S, px: px2 };
    if (b2.state === "WATCH") {
      const beyond = side === "LONG" ? px2 > b2.C : px2 < b2.C;
      if (beyond) out.push({ ...item, kind: "ready", at: Math.ceil(now / H4) * H4 });
      else out.push({ ...item, kind: "watch" });
      continue;
    }
    const limit = new Date(b2.bT).getUTCHours() === 8 ? 3 : 2;
    if (b2.invalidated || b2.closedAfter > limit) {
      out.push({ ...item, kind: "old", bT: b2.bT });
      continue;
    }
    const why = (side === "LONG" ? dt.cdLong : dt.cdShort) ? "against the daily trend" : mkt2 === "GOLD" && goldHours(new Date(now)) !== "open" ? "gold closed" : Math.abs(px2 - S) < 0.5 * a4 || (side === "LONG" ? px2 <= S : px2 >= S) ? "stop too close" : null;
    out.push({ ...item, kind: why ? "skip" : "ticket", why, bT: b2.bT, late: b2.closedAfter > 0 });
  }
  return out;
}
var atr20 = (cd, i) => {
  if (i < 20) return null;
  let s = 0;
  for (let j = i - 19; j <= i; j++) s += Math.max(cd[j].h - cd[j].l, Math.abs(cd[j].h - cd[j - 1].c), Math.abs(cd[j].l - cd[j - 1].c));
  return s / 20;
};
var D20_EXIT = 14;
var exitAt = (cl, i, side, n = D20_EXIT) => i >= n && (side === "LONG" ? cl[i] < Math.min(...cl.slice(i - n, i)) : cl[i] > Math.max(...cl.slice(i - n, i)));
function scanD20(mkt2, cd, px2, now) {
  if (cd.length < 42) return { sys: "D20", mkt: mkt2, kind: "err", why: "too few daily candles" };
  const cl = cd.map((x) => x.c), i = cl.length - 1, a = atr20(cd, i), prev = cl.slice(i - 20, i);
  const hi20 = Math.max(...prev), lo20 = Math.min(...prev), close = cl[i], closeAt = cd[i].T + 1;
  const sig = close > hi20 ? "LONG" : close < lo20 ? "SHORT" : null;
  const nextUp = Math.max(...cl.slice(-20)), nextDown = Math.min(...cl.slice(-20));
  const base = {
    sys: "D20",
    mkt: mkt2,
    px: px2,
    close,
    closeAt,
    atr: a,
    nextUp,
    nextDown,
    toUp: px2 ? (nextUp / px2 - 1) * 100 : null,
    toDown: px2 ? (1 - nextDown / px2) * 100 : null,
    exitLong: exitAt(cl, i, "LONG"),
    exitShort: exitAt(cl, i, "SHORT"),
    exitLongLevel: Math.min(...cl.slice(-D20_EXIT)),
    exitShortLevel: Math.max(...cl.slice(-D20_EXIT))
  };
  if (!sig) return { ...base, kind: "watch" };
  const P2 = sig === "LONG" ? Math.min(close, px2 || close) : Math.max(close, px2 || close), S = sig === "LONG" ? P2 - 2 * a : P2 + 2 * a;
  const back = !!px2 && (sig === "LONG" ? px2 < hi20 : px2 > lo20);
  const live = now < closeAt + D && !back && (sig === "LONG" ? !(px2 <= S) : !(px2 >= S));
  const started = CORE20.has(mkt2) || closeAt >= D20_NEW_FROM;
  return { ...base, side: sig, P: P2, S, lvl: sig === "LONG" ? hi20 : lo20, str: a > 0 ? Math.abs(close - (sig === "LONG" ? hi20 : lo20)) / a : 0, back, kind: !live ? "watch" : !started ? "before" : "ticket", exp: closeAt + D };
}
/** D20 paused (the file ./d20-off in this account's folder): no new entries or ticket texts. Exits still read the levels. */
var pauseD20 = (scan) => scan && scan.items ? { ...scan, items: scan.items.map((x) => x.sys === "D20" && x.kind === "ticket" ? { ...x, kind: "watch", paused: true } : x) } : scan;
async function liveScan(hl, now = Date.now()) {
  const jobs = [];
  for (const m of BREAK_MKTS) {
    jobs.push(["b4", m, { type: "candleSnapshot", req: { coin: MARKETS[m], interval: "4h", startTime: now - 20 * D, endTime: now } }]);
    jobs.push(["bd", m, { type: "candleSnapshot", req: { coin: MARKETS[m], interval: "1d", startTime: now - 130 * D, endTime: now } }]);
  }
  for (const m of D20_MKTS) jobs.push(["dd", m, { type: "candleSnapshot", req: { coin: MARKETS[m], interval: "1d", startTime: now - 140 * D, endTime: now } }]);
  const got = {}, errors = [];
  for (let k = 0; k < jobs.length; k += 4) {
    if (k) await new Promise((r) => setTimeout(r, 250));
    await Promise.all(jobs.slice(k, k + 4).map(async ([kind, m, body]) => {
      for (let tries = 0; ; tries++) {
        try {
          got[kind + m] = closed(await hl.info(body), now);
          break;
        } catch (e) {
          if (tries < 2 && / 429:/.test(String(e.message || e))) {
            await new Promise((r) => setTimeout(r, 2500 * (tries + 1)));
            continue;
          }
          errors.push(m + ": " + String(e.message || e).slice(0, 80));
          break;
        }
      }
    }));
  }
  const [mids, midsx] = await Promise.all([hl.info({ type: "allMids" }), hl.info({ type: "allMids", dex: "xyz" }).catch(() => ({}))]);
  const mark = (m) => Number((MARKETS[m].startsWith("xyz:") ? midsx : mids)[MARKETS[m]]) || null;
  const items = [];
  for (const m of BREAK_MKTS) if (got["b4" + m] && got["bd" + m]) items.push(...scanBreak(m, got["b4" + m], got["bd" + m], mark(m), now));
  for (const m of D20_MKTS) if (got["dd" + m]) items.push(scanD20(m, got["dd" + m], mark(m), now));
  const last4 = got.b4BTC && got.b4BTC.length ? got.b4BTC[got.b4BTC.length - 1].T + 1 : null;
  return { at: now, last4, items: items.map((x) => PAUSED[x.mkt] && ["ticket", "ready", "watch"].includes(x.kind) ? { ...x, kind: "skip", why: PAUSED[x.mkt] } : x), errors };
}

// src/coach.js
var CAP_SYSTEM = 6.5;
var CAP_ORB = 3.5;
var CAP_COPY = 5;
var CAP_DISC = 5;
var CAP_OFF = 1;
var HEAT = 12;
var D20_SAME_DIR = 2;
var mkt = (coin) => Object.keys(MARKETS).find((k) => MARKETS[k] === coin) || null;
function kindOf(p, mentorRows, systemTickets = /* @__PURE__ */ new Set(), orders = [], localDisc = /* @__PURE__ */ new Set(), fillTags = {}) {
  const side = p.szi > 0 ? "LONG" : "SHORT";
  if (localDisc.has(p.coin) || (orders || []).some((o) => o.coin === p.coin && o.trig && o.ro && cloidTag(o.cloid) === "DISC")) return { kind: "DISCRETION", m: mkt(p.coin) };
  const mAll = (mentorRows || []).find((r) => r.coin === p.coin && r.side === side), m = (mentorRows || []).find((r) => r.coin === p.coin && r.side === side && !r.small);
  const k = mkt(p.coin);
  const ft = fillTags[p.coin];
  if (ft === "COPY") return { kind: "COPY", m: k, mentor: mAll ? mAll.who : null, mentorSl: mAll ? mAll.hisSl || null : null };
  if (ft === "BREAK" || ft === "D20") return { kind: ft, m: k };
  if (ft === "ORB") return { kind: "ORB", m: k };
  if (ft === "MANUAL") return { kind: "OFF-PLAN", m: k };
  if (m && !systemTickets.has(p.coin + ":" + side)) return { kind: "COPY", m: k, mentor: m.who, mentorSl: m.hisSl || null };
  if (k && BREAK_MKTS.includes(k)) return { kind: "BREAK", m: k };
  if (k && D20_MKTS.includes(k)) return { kind: "D20", m: k, mentor: m ? m.who : null };
  if (m) return { kind: "COPY", m: k, mentor: m.who, mentorSl: m.hisSl || null };
  return { kind: "OFF-PLAN", m: k };
}
function d20Cut({ side, entry, openedAt, daily }) {
  const D4 = 864e5, dir = side === "LONG" ? 1 : -1, c = daily || [];
  if (!openedAt || c.length < 22 || !(entry > 0)) return { cut: null };
  const sig = Math.floor(openedAt / D4) * D4 - D4, before = c.filter((x) => x.t < sig).slice(-20), after = c.filter((x) => x.t > sig);
  if (before.length < 20 || !after.length) return { cut: null, held: after.length };
  const level = dir > 0 ? Math.max(...before.map((x) => x.c)) : Math.min(...before.map((x) => x.c)), last = after.at(-1).c, held = after.length;
  if (held >= 5 && (last - entry) * dir < 0) return { cut: "dead", held, level };
  return { cut: null, held, level };
}
function recommend({ positions, orders, mids, equity, stopFor, mentorRows = [], scanItems = [], systemTickets = /* @__PURE__ */ new Set(), localDisc = /* @__PURE__ */ new Set(), fillTags = {}, mentorsRead = false, swing = () => null, d20Days = {}, partials = /* @__PURE__ */ new Set() }) {
  const out = [];
  let heat = 0;
  for (const p of positions) {
    const side = p.szi > 0 ? "LONG" : "SHORT", size = Math.abs(p.szi), mid = mids[p.coin] ?? p.entry;
    const K = kindOf(p, mentorRows, systemTickets, orders, localDisc, fillTags), cap = K.kind === "BREAK" || K.kind === "D20" ? CAP_SYSTEM : K.kind === "ORB" ? CAP_ORB : K.kind === "COPY" ? CAP_COPY : K.kind === "DISCRETION" ? CAP_DISC : CAP_OFF;
    const st = stopFor(p.coin);
    const risk = st === null ? p.liq ? Math.abs(p.entry - p.liq) * size : Math.abs(p.pv) : Math.max(0, (side === "LONG" ? p.entry - st : st - p.entry) * size);
    heat += risk;
    const rp = risk / equity * 100, base = { coin: p.coin, kind: K.kind, mentor: K.mentor || null };
    if (st === null) {
      const lvl = K.mentorSl || (side === "LONG" ? mid - cap / 100 * equity / size : mid + cap / 100 * equity / size);
      out.push({ ...base, level: "act", title: "Set a stop now", detail: `No stop is resting. ${K.mentorSl ? "Use " + K.mentor + "'s stop" : "A stop here risks " + cap + "% from the current price"}.`, ev: ["stop", "liq"], btn: { q: "setstop", price: lvl, label: "Set stop" } });
      continue;
    }
    const liqFirst = p.liq && (side === "LONG" ? p.liq > st : p.liq < st);
    if (rp > Math.max(cap + 0.25, cap * 1.1)) {
      const cut = size * (1 - cap / rp);
      out.push({ ...base, level: "act", title: `Risk ${rp.toFixed(1)}%, cap is ${cap}%`, detail: `Cut ${fmtU(cut)} of ${fmtU(size)} to bring the loss at the stop to ${cap}% of the account.${liqFirst ? " Liquidation also sits before your stop now." : ""}`, ev: [...K.kind === "OFF-PLAN" ? ["guard"] : [], "sizing", "ourRisk", ...liqFirst ? ["liq"] : []], btn: { q: "cut", units: cut, label: `Cut ${fmtU(cut)}` } });
    } else if (liqFirst) {
      out.push({ ...base, level: "act", title: "Liquidation comes before your stop", detail: `Liquidation about ${fmtP(p.liq)}, stop ${fmtP(st)}. Cut a third or add margin so the stop can do its job.`, ev: ["liq", "stop"], btn: { q: "cut", units: size / 3, label: "Cut a third" } });
    }
    const beDone = side === "LONG" ? st >= p.entry : st <= p.entry;
    if (K.kind === "BREAK") {
      const R = beDone ? null : Math.abs(p.entry - st), r = R ? (side === "LONG" ? mid - p.entry : p.entry - mid) / R : null;
      const r2 = R ? side === "LONG" ? p.entry + 2 * R : p.entry - 2 * R : null;
      const thirdOn = orders.some((o) => o.coin === p.coin && o.ro && !o.trig);
      if (r !== null && r >= 2 && !thirdOn) out.push({ ...base, level: "act", title: "Take a third at +2R", detail: `Price is ${r.toFixed(1)}R in profit. Pay yourself a third, then breakeven on the rest.`, ev: ["breakPlan", "disposition"], btn: { q: "third", price: r2, label: "Take a third" } });
      else if (r !== null && r >= 1) out.push({ ...base, level: "tighten", title: "Move the stop to breakeven", detail: `Price is ${r.toFixed(1)}R in profit. From here this trade should not turn into a loss.`, ev: ["breakPlan", "disposition"], btn: { q: "be", price: p.entry, label: "Breakeven" } });
      else if (beDone) {
        const sw = swing(p.coin);
        const better = sw && (side === "LONG" ? sw.stop > st : sw.stop < st);
        out.push({ ...base, level: better ? "tighten" : "hold", title: better ? "Trail the stop" : "Hold. Stop is safe", detail: better ? `New 4H swing: trail to ${sw.stop}.` : "Trail only behind new 4H swings. Let it run.", ev: ["breakPlan", "trend"], btn: better ? { q: "trail", price: sw.stop, label: "Trail" } : null });
      } else out.push({ ...base, level: "hold", title: "Hold. Plan is working", detail: `Next step: breakeven at +1R (${fmtP(side === "LONG" ? p.entry + R : p.entry - R)}). Don't touch the stop before then.`, ev: ["breakPlan", "disposition"] });
    } else if (K.kind === "D20") {
      const it = scanItems.find((x) => x.sys === "D20" && x.mkt === K.m);
      const exit = it && (side === "LONG" && it.exitLong || side === "SHORT" && it.exitShort);
      const cut = d20Days[p.coin] ? d20Cut({ side, entry: p.entry, ...d20Days[p.coin] }) : { cut: null };
      if (exit) out.push({ ...base, level: "act", title: "D20 exit: close it", detail: "The daily close crossed the 14-day extreme. The system is out.", ev: ["d20", "disposition"], btn: { q: "close", label: "Close all" } });
      else if (cut.cut === "dead") out.push({ ...base, level: "act", title: "D20 exit: still losing after 5 days", detail: `${cut.held} daily closes and still below the entry. Dead trade: out, capital freed.`, ev: ["d20cut", "d20"], btn: { q: "close", label: "Close all" } });
      else {
        out.push({ ...base, level: "hold", title: "Hold. No stop move", detail: "D20 is out on a daily close beyond the 14-day extreme, or the stop. Nothing comes off early: the few trades that run far pay for the rest.", ev: ["d20hold", "d20", "trend"] });
      }
    } else if (K.kind === "ORB") {
      out.push({ ...base, level: "hold", title: "Hold. Closes itself at 3:55 pm New York", detail: "NASDAQ retest and breakout, half each: no target and no stop moves. The server closes them at the end of the day.", ev: [] });
    } else if (K.kind === "DISCRETION") {
      out.push({ ...base, level: "hold", title: "Your call: discretion trade", detail: "You overrode the off-plan rules for this one. Stop stays, risk 5% or less; the Stats tab scores how your calls do.", ev: ["discretion"] });
    } else if (K.kind === "COPY" && !K.mentor) {
      if (mentorsRead) out.push({ ...base, level: "act", title: "The mentor is out of this trade", detail: "You copied it and he has closed. The copy rule is out when he's out.", ev: ["copy"], btn: { q: "close", label: "Close all" } });
      else out.push({ ...base, level: "hold", title: "Copy trade: mentors not read yet", detail: "Open Trade to read the mentors. Close when he closes; keep risk at 5% or less.", ev: ["copy"] });
    } else if (K.kind === "COPY") {
      out.push({ ...base, level: "hold", title: `Hold while ${K.mentor} holds`, detail: `Close when ${K.mentor} closes; the scan tells you. Keep risk at 5% or less.`, ev: ["copy"] });
    } else {
      out.push({ ...base, level: "tighten", title: "Off-plan: no tested edge", detail: "Keep the stop, don't add. Closing it frees risk for the next system ticket.", ev: ["offplan", "overtrade"], btn: { q: "close", label: "Close all" } });
    }
  }
  for (const s of ["LONG", "SHORT"]) {
    const d = positions.filter((p) => (p.szi > 0 ? "LONG" : "SHORT") === s && kindOf(p, mentorRows, systemTickets, orders, localDisc, fillTags).kind === "D20");
    if (d.length > D20_SAME_DIR) out.unshift({ coin: null, level: "tighten", title: `${d.length} D20 ${s.toLowerCase()}s open, the tested cap is ${D20_SAME_DIR}`, detail: "Take no new D20 trade this direction. Let the exits bring it back under the cap.", ev: ["corr"] });
  }
  const hp = heat / equity * 100;
  if (hp > HEAT) out.unshift({ coin: null, level: "act", title: `Total risk ${hp.toFixed(0)}%, cap is ${HEAT}%`, detail: "Cut the positions flagged below first. No new trades until it's under the cap.", ev: ["heat", "ourRisk"] });
  const rank = { act: 0, tighten: 1, hold: 2 };
  return out.sort((a, b2) => rank[a.level] - rank[b2.level]);
}
function fmtU(x) {
  return Number(x.toPrecision(3)).toLocaleString("en-US", { maximumFractionDigits: 6 });
}
function fmtP(x) {
  return Number(x.toPrecision(6)).toLocaleString("en-US", { maximumFractionDigits: 8 });
}
function d20Count(positions, side) {
  return positions.filter((p) => (p.szi > 0 ? "LONG" : "SHORT") === side && kindOf(p).kind === "D20").length;
}
function partialsTaken(fills, positions) {
  const out = /* @__PURE__ */ new Set();
  for (const p of positions || []) {
    let at = null;
    for (const f of fills || []) if (f.coin === p.coin && Number(f.startPosition) === 0 && /^Open/.test(f.dir || "") && (!at || f.time > at)) at = f.time;
    if (at && (fills || []).some((f) => f.coin === p.coin && f.time > at && /^Close/.test(f.dir || ""))) out.add(p.coin);
  }
  return out;
}

// src/mentors.js
var SWING = { minShare: 0.02, freshH: 8, atr4: 2.5, alert: true, lookD: 3 };
var MENTORS = [
  { name: "JadeCap", tag: "JC", addr: "0xab18e2c525025d7d447f9a5ac236ed0d85735ddc" },
  { name: "worldof100x", tag: "100X", addr: "0xeced0f0c7ba03f7e583b56104a42a54f2b8e6210" },
  { name: "Short Seller", tag: "SS", addr: "0x888e000c78b8f1aada5b3c99f880794907b76d77", rule: SWING },
  { name: "HYPE Sniper", tag: "HS", addr: "0x1e5cf44f64a66dae56104ed91bf15f6147200ac1", rule: SWING }
];
var WHO = Object.fromEntries(MENTORS.map((m) => [m.tag, m.name]));
function setMentors(list) {
  const ok = (list || []).filter((m) => m && /^0x[0-9a-fA-F]{40}$/.test(m.addr) && /^[A-Z0-9]{2,6}$/.test(m.tag) && typeof m.name === "string" && m.name.length <= 32).map((m) => ({ name: m.name, tag: m.tag, addr: m.addr, ...m.swing || m.auto ? { rule: SWING } : {} }));
  if (!ok.length || new Set(ok.map((m) => m.tag)).size !== ok.length) return false;
  MENTORS.splice(0, MENTORS.length, ...ok);
  for (const k of Object.keys(WHO)) delete WHO[k];
  for (const m of ok) WHO[m.tag] = m.name;
  return true;
}
var D2 = 864e5;
var printOf = (rows) => [...new Set((rows || []).filter((r) => !r.small && !(r.acct > 0 && r.pv < 0.02 * r.acct)).map((r) => `${r.tag}:${r.coin}:${r.side}`))].sort().join(",");
async function mentorPrint(hl) {
  const rows = [];
  for (const m of MENTORS) {
    const [ch, chx, sp] = await Promise.all([hl.info({ type: "clearinghouseState", user: m.addr }), hl.info({ type: "clearinghouseState", user: m.addr, dex: "xyz" }).catch(() => null), m.rule ? hl.info({ type: "spotClearinghouseState", user: m.addr }).catch(() => null) : null]);
    if (!ch || !ch.marginSummary) return null;
    let acct = [ch, chx].filter((c) => c && c.marginSummary).reduce((t, c) => t + Number(c.marginSummary.accountValue), 0);
    if (sp && sp.balances) acct += sp.balances.filter((b2) => b2.coin === "USDC").reduce((t, b2) => t + Number(b2.total), 0);
    for (const x of [...parsePositions(ch), ...parsePositions(chx && chx.marginSummary ? chx : null)]) rows.push({ tag: m.tag, coin: x.coin, side: x.szi > 0 ? "LONG" : "SHORT", pv: Math.abs(x.pv), acct });
  }
  return printOf(rows);
}
var WATCH = [];
function setWatch(list) {
  const ok = (list || []).filter((m) => m && /^0x[0-9a-fA-F]{40}$/.test(m.addr) && typeof m.name === "string" && m.name.length <= 32).map((m) => ({ name: m.name, addr: m.addr }));
  WATCH.splice(0, WATCH.length, ...ok.filter((w) => !MENTORS.some((m) => m.addr.toLowerCase() === w.addr.toLowerCase())));
  return true;
}
async function readWatch(hl) {
  const q = (b2) => hl.info(b2).catch(() => null), rows = [];
  let read = 0;
  for (let k = 0; k < WATCH.length; k += 3) {
    await Promise.all(WATCH.slice(k, k + 3).map(async (w) => {
      const [ch, chx, sp] = await Promise.all([q({ type: "clearinghouseState", user: w.addr }), q({ type: "clearinghouseState", user: w.addr, dex: "xyz" }), q({ type: "spotClearinghouseState", user: w.addr })]);
      if (!ch || !ch.marginSummary) return;
      read++;
      const acct = [ch, chx].filter((c) => c && c.marginSummary).reduce((t, c) => t + Number(c.marginSummary.accountValue), 0) + (sp && sp.balances || []).filter((b2) => b2.coin === "USDC").reduce((t, b2) => t + Number(b2.total), 0);
      for (const x of [...parsePositions(ch), ...parsePositions(chx && chx.marginSummary ? chx : null)]) if (Math.abs(x.pv) >= 0.02 * acct) rows.push({ who: w.name, coin: x.coin, side: x.szi > 0 ? "LONG" : "SHORT" });
    }));
  }
  return { rows, read, of: WATCH.length, at: Date.now() };
}
function agreement(r, mentorRows = [], watchRows = []) {
  const real = (x) => !x.small && !(x.acct > 0 && x.pv < 0.02 * x.acct);
  const others = [...mentorRows.filter(real), ...watchRows].filter((x) => x.who !== r.who && x.coin === r.coin);
  const names = (side) => [...new Set(others.filter((x) => x.side === side).map((x) => x.who))];
  const w = names(r.side), a = names(r.side === "LONG" ? "SHORT" : "LONG");
  return { with: w, against: a, agree: w.length >= 1 && w.length > a.length, warn: a.length > w.length };
}
async function copyStopPrint(hl, copies) {
  const out = [];
  for (const [coin, c] of Object.entries(copies || {}).sort()) {
    const m = MENTORS.find((x) => x.name === c.mentor);
    if (!m) continue;
    const oo = await hl.info({ type: "frontendOpenOrders", user: m.addr, ...coin.startsWith("xyz:") ? { dex: "xyz" } : {} });
    const sl = parseOrders(Array.isArray(oo) ? oo : []).filter((o) => o.coin === coin && o.trig && o.tpx && !/take profit/i.test(o.type || "")).map((o) => o.tpx).sort((x, y) => x - y);
    out.push(`${coin}:${sl.join("/")}`);
  }
  return out.join("|");
}
function hisStop(orders, coin, side, mid) {
  const sl = orders.filter((o) => o.coin === coin && o.trig && o.tpx && !/take profit/i.test(o.type || "")).map((o) => o.tpx).filter((p) => side === "LONG" ? p < mid : p > mid);
  if (!sl.length) return null;
  return side === "LONG" ? Math.max(...sl) : Math.min(...sl);
}
function hisTarget(orders, coin, side, mid) {
  const tp = orders.filter((o) => o.coin === coin && o.side === (side === "LONG" ? "A" : "B")).map((o) => o.trig ? /take profit/i.test(o.type || "") ? o.tpx : null : o.ro ? o.px : null).filter((p) => p > 0 && (side === "LONG" ? p > mid : p < mid));
  if (!tp.length) return null;
  return side === "LONG" ? Math.min(...tp) : Math.max(...tp);
}
function rateCopy({ side, entry, mid, sl, daily, c4 = null, rule = null }) {
  const n = daily ? daily.length : 0;
  const a20 = n >= 21 ? atr(daily, 20) : null;
  const s50 = n >= 50 ? daily.slice(-50).reduce((s, x) => s + x.c, 0) / 50 : null;
  const c = n ? daily[n - 1].c : null;
  let stop = sl, own = false;
  const a4 = rule && rule.atr4 && c4 && c4.length >= 16 ? atr(c4, 14) : null;
  if (!(stop > 0) && a4) {
    stop = side === "LONG" ? mid - rule.atr4 * a4 : mid + rule.atr4 * a4;
    own = "4h";
  }
  if (!(stop > 0) && a20) {
    stop = side === "LONG" ? mid - 2 * a20 : mid + 2 * a20;
    own = "daily";
  }
  if (!(stop > 0)) return { ok: false, why: "no stop: too little price history" };
  const dist = Math.abs(mid - stop);
  const moved = side === "LONG" ? mid - entry : entry - mid;
  const drift = moved / entry * 100;
  const late = Math.max(0, moved) / dist;
  const trend = s50 === null ? null : c > s50 ? "up" : "down";
  const withTrend = trend === null ? null : side === "LONG" === (trend === "up");
  const near = late <= 0.5;
  const grade2 = late > 1.5 ? "weak" : rule ? near ? "good" : "ok" : withTrend && near ? "good" : withTrend || near ? "ok" : "weak";
  const sma5 = n >= 6 ? daily.slice(-5).reduce((s, x) => s + x.c, 0) / 5 : null;
  const fade = sma5 === null ? null : side === "LONG" ? mid < sma5 : mid > sma5;
  return { ok: true, stop, ownStop: own, dist, drift, late, trend, withTrend, near, grade: grade2, fade };
}
function copyTiming(r, now = Date.now()) {
  const g = r && r.rate;
  if (!g || !g.ok || !Number.isFinite(g.drift) || !Number.isFinite(g.late)) return null;
  const d = Math.abs(g.drift).toFixed(1), L2 = g.late.toFixed(1), hours = r.openedAt ? (now - r.openedAt) / 36e5 : null;
  const age = hours === null ? " He opened it over a month ago." : hours > 24 ? ` He opened it ${Math.round(hours / 24)} days ago.` : "";
  let key, word, text;
  if (g.drift < 0) {
    key = "early";
    word = "Better price";
    text = `He's ${d}% down on it, so you'd get in ${d}% better than he did.`;
  } else if (g.late <= 0.25) {
    key = "ontime";
    word = "On time";
    text = `Price is close to where he got in (${d}% away). You're on time.`;
  } else if (g.late <= 0.5) {
    key = "bit";
    word = "A bit late";
    text = `He's ${d}% up already. You'd start ${L2} of a stop behind him. Still fine.`;
  } else if (g.late <= 1) {
    key = "late";
    word = "Late";
    text = `He's ${d}% up already. You'd start ${L2} of a stop behind him, so less of the move is left for you.`;
  } else if (g.late <= 1.5) {
    key = "very";
    word = "Very late";
    text = `He's ${d}% up already, ${L2} stops ahead of you. Most of the easy move may be gone.`;
  } else {
    key = "too";
    word = "Too late";
    text = `He's ${d}% up already, ${L2} stops ahead. Copies this far behind did worse in our tests.`;
  }
  return { key, word, text, age: age.trim() || null };
}
function openTimes(fills) {
  const out = {};
  for (const f of fills || []) if (/^Open/.test(f.dir || "") && Number(f.startPosition) === 0) out[f.coin] = Math.max(out[f.coin] || 0, f.time);
  return out;
}
async function readMentors(hl, now = Date.now()) {
  const q = (b2) => hl.info(b2).catch((e) => ({ _err: String(e.message || e) }));
  const ok = (x) => x && !x._err;
  const people = [];
  for (const m of MENTORS) {
    const [ch, chx, oo, oox, fills, spot] = await Promise.all([
      q({ type: "clearinghouseState", user: m.addr }),
      q({ type: "clearinghouseState", user: m.addr, dex: "xyz" }),
      q({ type: "frontendOpenOrders", user: m.addr }),
      q({ type: "frontendOpenOrders", user: m.addr, dex: "xyz" }),
      q({ type: "userFillsByTime", user: m.addr, startTime: now - (m.rule && m.rule.lookD || 30) * D2, aggregateByTime: true }),
      m.rule ? q({ type: "spotClearinghouseState", user: m.addr }) : null
    ]);
    if (!ok(ch) && !ok(chx)) {
      people.push({ ...m, error: "not read" });
      continue;
    }
    const positions = [...parsePositions(ok(ch) ? ch : null), ...parsePositions(ok(chx) ? chx : null)];
    const orders = [...parseOrders(ok(oo) ? oo : []), ...parseOrders(ok(oox) ? oox : [])];
    let acct = [ch, chx].filter(ok).reduce((s, c) => s + Number(c.marginSummary.accountValue), 0);
    if (ok(spot)) acct += (spot.balances || []).filter((b2) => b2.coin === "USDC").reduce((s, b2) => s + Number(b2.total), 0);
    people.push({ ...m, acct, positions, orders, opened: ok(fills) ? openTimes(fills) : {}, fillsRead: ok(fills), ordersRead: ok(oo) });
  }
  const [mids, midsx] = await Promise.all([q({ type: "allMids" }), q({ type: "allMids", dex: "xyz" })]);
  const mid = {};
  for (const src of [mids, midsx]) if (ok(src)) for (const [k, v] of Object.entries(src)) mid[k] = Number(v);
  const gate = (p, x) => {
    const r = p.rule;
    if (!r) return null;
    if (Math.abs(x.pv) < r.minShare * p.acct) return "small";
    const t = p.opened[x.coin];
    if (!p.fillsRead) return "fills not read";
    if (!t) return `opened over ${r.lookD} days ago. Copies only paid in the first ${r.freshH} hours`;
    if (now - t > r.freshH * 36e5) return `opened ${Math.round((now - t) / 36e5)} hours ago. Copies only paid in the first ${r.freshH} hours`;
    return null;
  };
  const want = (p, x) => !gate(p, x);
  const coins = [...new Set(people.flatMap((p) => (p.positions || []).filter((x) => want(p, x)).map((x) => x.coin)))];
  const c4coins = new Set(people.filter((p) => p.rule && p.rule.atr4).flatMap((p) => (p.positions || []).filter((x) => want(p, x)).map((x) => x.coin)));
  const daily = {}, c4 = {};
  const jobs = [...coins.map((c) => [c, "1d", 80 * D2, daily]), ...[...c4coins].map((c) => [c, "4h", 6 * D2, c4])];
  for (let k = 0; k < jobs.length; k += 4) {
    if (k) await new Promise((r) => setTimeout(r, 250));
    await Promise.all(jobs.slice(k, k + 4).map(async ([c, iv, span, into]) => {
      try {
        into[c] = closed(await hl.info({ type: "candleSnapshot", req: { coin: c, interval: iv, startTime: now - span, endTime: now } }), now);
      } catch {
        into[c] = null;
      }
    }));
  }
  const rows = [];
  for (const p of people) for (const x of p.positions || []) {
    const side = x.szi > 0 ? "LONG" : "SHORT", m = mid[x.coin] || null, g = gate(p, x);
    const base = { who: p.name, tag: p.tag, coin: x.coin, side, entry: x.entry, mid: m, pv: Math.abs(x.pv), upnl: x.upnl, lev: x.lev, openedAt: p.opened[x.coin] || null, acct: p.acct, swing: !!p.rule };
    if (g === "small") {
      rows.push({ ...base, small: true, rate: { ok: false, why: "a small part of his account" } });
      continue;
    }
    if (!m) {
      rows.push({ ...base, rate: { ok: false, why: "no price" } });
      continue;
    }
    const sl = p.ordersRead ? hisStop(p.orders, x.coin, side, m) : null;
    if (g) {
      rows.push({ ...base, hisSl: sl, stale: true, rate: { ok: false, why: g } });
      continue;
    }
    const rate = rateCopy({ side, entry: x.entry, mid: m, sl, daily: daily[x.coin], c4: c4[x.coin], rule: p.rule || null });
    const hisTp = p.ordersRead ? hisTarget(p.orders, x.coin, side, m) : null, tpR = hisTp && rate.ok ? Math.abs(hisTp - m) / rate.dist : null;
    rows.push({ ...base, hisSl: sl, hisTp, tpR, tp: tpR !== null && tpR >= 1 ? hisTp : null, rate });
  }
  const score = (r) => (!r.rate.ok ? 9 : { good: 0, ok: 1, weak: 2 }[r.rate.grade]) * 1e3 + (r.rate.ok ? r.rate.late : 0);
  rows.sort((a, b2) => score(a) - score(b2) || b2.pv - a.pv);
  return { at: now, people: people.map(({ name, tag, error, acct, positions }) => ({ name, tag, error: error || null, acct: acct || null, n: positions ? positions.length : 0 })), rows };
}
var copyable = (r) => !!(r.swing && !r.small && !r.stale && r.rate && r.rate.ok && r.rate.grade !== "weak" && r.openedAt);
var copyKey = (r) => `${r.tag}:${r.coin}:${r.side}:${r.openedAt}`;
var COPY_PCT = { base: 2, boost: 3, against: 1 };
var MENTOR_BUDGET = 5;
function mentorRiskPct(state, snap, stopFor, name) {
  if (!snap || !(snap.equity > 0)) return 0;
  let t = 0;
  for (const [coin, c] of Object.entries(state.copies || {})) {
    if (c.mentor !== name) continue;
    const p = (snap.positions || []).find((x) => x.coin === coin);
    if (!p) continue;
    const st = stopFor(coin);
    t += st === null ? Math.abs(p.pv) : Math.max(0, (p.szi > 0 ? p.entry - st : st - p.entry) * Math.abs(p.szi));
  }
  return t / snap.equity * 100;
}
function budgetCut(riskPct, used, budget = MENTOR_BUDGET) {
  const left = Math.floor((budget - used) * 10) / 10;
  if (left < 1) return { go: false, riskPct: 0, why: `his copies already risk ${used.toFixed(1)}% of ${budget}% per mentor` };
  return left < riskPct ? { go: true, riskPct: left, why: `cut to ${left}%, his copies already risk ${used.toFixed(1)}% of ${budget}%` } : { go: true, riskPct, why: "" };
}
var copyRisk = (r, ag) => ag && ag.warn ? COPY_PCT.against : ag && ag.agree || r.rate && r.rate.fade === true ? COPY_PCT.boost : COPY_PCT.base;
function usualShare(fills, acct) {
  if (!(acct > 0)) return null;
  const peaks = [], open = {};
  for (const f of [...fills || []].sort((a, b2) => a.time - b2.time)) {
    const start = Number(f.startPosition), sz2 = Number(f.sz) * (f.side === "B" ? 1 : -1), end = start + sz2, px2 = Number(f.px);
    if (start === 0) open[f.coin] = 0;
    if (f.coin in open) open[f.coin] = Math.max(open[f.coin], Math.abs(end) * px2);
    if (f.coin in open && (end === 0 || Math.sign(end) !== Math.sign(start || end))) {
      peaks.push(open[f.coin]);
      delete open[f.coin];
      if (end !== 0) open[f.coin] = Math.abs(end) * px2;
    }
  }
  const big2 = peaks.filter((v) => v >= 0.02 * acct).sort((a, b2) => a - b2);
  return big2.length >= 5 ? big2[Math.floor(big2.length / 2)] / acct : null;
}
function autoCopyPlan(r, { usual = null, base = COPY_PCT.base, boost = COPY_PCT.boost, agree = null } = {}) {
  if (!copyable(r)) return { go: false, why: "not a fresh copyable trade" };
  if (agree && agree.warn) return { go: false, why: `more top traders against it (${agree.against.join(", ")}) than with it. Those copies lost on average` };
  const share = r.acct > 0 ? r.pv / r.acct : null;
  if (usual && share !== null && share >= 2 * usual) return { go: false, why: `he is ${(share / usual).toFixed(1)}x his usual size (those copies tested weaker)` };
  const fade = r.rate.fade === true, ag = !!(agree && agree.agree);
  return { go: true, riskPct: fade || ag ? boost : base, why: ag ? `${agree.with.join(", ")} in it too (tested stronger)` : fade ? "fading the last 5 days (tested stronger)" : "standard copy" };
}
function copyAlerts(rows, state, now = Date.now(), round = (c, x) => x, watchRows = [], usedBy = null) {
  state.alerted ||= {};
  const out = [];
  for (const r of rows || []) {
    if (!copyable(r)) continue;
    const key = copyKey(r);
    if (state.alerted[key]) continue;
    state.alerted[key] = now;
    const ag = agreement(r, rows, watchRows), want = copyRisk(r, ag), side = r.side.toLowerCase();
    const bc = usedBy ? budgetCut(want, usedBy(r.who)) : { go: true, riskPct: want, why: "" }, pct = bc.go ? bc.riskPct : 1;
    const stop = round(r.coin, r.rate.stop), mins = Math.max(1, Math.round((now - r.openedAt) / 6e4));
    const exp = new Date(now + 36e5).toISOString().replace(/[-T:]/g, "").slice(0, 12);
    const hash = `#copy-${r.coin}-${r.side}-${String(stop).replace(".", "p")}-${r.tag}-r${pct}-exp${exp}`;
    const usd = r.pv >= 1e6 ? "$" + (r.pv / 1e6).toFixed(1) + "M" : "$" + Math.round(r.pv / 1e3) + "K";
    const line = ag.warn ? `
CAREFUL: ${ag.against.join(", ")} ${ag.against.length > 1 ? "are" : "is"} on the other side. Copies like this lost on average. Auto-copy skips it.` : ag.agree ? `
MENTORS AGREE: ${ag.with.join(", ")} ${ag.with.length > 1 ? "are" : "is"} ${side} too. Tested stronger, so ${pct}% risk.` : "";
    const bline = !bc.go ? `
BUDGET FULL: ${bc.why}. Auto-copy skips it. Skip it, or 1% at most.` : bc.why ? `
SMALLER: ${bc.why}.` : "";
    const tm = copyTiming(r, now);
    out.push({ key, hash, text: `COPY${tm ? " (" + tm.word.toUpperCase() + ")" : ""}: ${r.who} opened ${r.coin.replace(/^xyz:/, "")} ${r.side} ~${usd} at ${r.entry}, ${mins < 120 ? mins + " min" : Math.round(mins / 60) + " h"} ago (now ${r.mid}). Stop ${stop}${r.rate.ownStop ? " (his isn't visible)" : " (his)"}. Tap to copy at ${pct}%, out when he's out.${line}${bline}` });
  }
  for (const k of Object.keys(state.alerted)) if (now - state.alerted[k] > 7 * D2) delete state.alerted[k];
  return out;
}

// bot/audit.js
import { readFileSync, writeFileSync, existsSync, statSync } from "node:fs";

// src/audit.js
var H = 36e5;
function tradesFromFills(fills) {
  const by = {}, out = [];
  for (const f of [...fills || []].sort((a, b2) => a.time - b2.time)) (by[f.coin] ||= []).push(f);
  for (const [coin, list] of Object.entries(by)) {
    if (coin.startsWith("@") || coin.includes("/")) continue;
    let cur = null;
    for (const f of list) {
      const sp = Number(f.startPosition), sz2 = Number(f.sz), af = sp + (f.side === "B" ? sz2 : -sz2), px2 = Number(f.px);
      if (Math.abs(sp) < 1e-12) cur = { coin, dir: f.side === "B" ? 1 : -1, open: f.time, en: [], ex: [], pnl: 0, fee: 0 };
      if (!cur) continue;
      (cur.dir === 1 === (f.side === "B") ? cur.en : cur.ex).push([f.time, px2, sz2]);
      cur.pnl += Number(f.closedPnl || 0);
      cur.fee += Number(f.fee || 0);
      if (Math.abs(af) < 1e-12 || sp * af < 0) {
        cur.close = f.time;
        out.push(cur);
        cur = sp * af < 0 ? { coin, dir: af > 0 ? 1 : -1, open: f.time, en: [[f.time, px2, Math.abs(af)]], ex: [], pnl: 0, fee: 0 } : null;
      }
    }
    if (cur) out.push(cur);
  }
  return out.sort((a, b2) => a.open - b2.open);
}
function atr4(c, i, P2 = H) {
  const g = Math.round(4 * H / P2), seg = c.slice(Math.max(0, i - 16 * g), i), bars = [];
  for (let k = seg.length % g; k + g <= seg.length; k += g) {
    const x = seg.slice(k, k + g);
    bars.push([Math.max(...x.map((y) => y.h)), Math.min(...x.map((y) => y.l)), x[g - 1].c]);
  }
  if (bars.length < 15) return null;
  let s = 0;
  for (let k = bars.length - 14; k < bars.length; k++) s += Math.max(bars[k][0] - bars[k][1], Math.abs(bars[k][0] - bars[k - 1][2]), Math.abs(bars[k][1] - bars[k - 1][2]));
  return s / 14;
}
function lateCopyR(tr, candles, lag = 4 * H, k = 2.5, P2 = H) {
  if (!candles || !candles.length || !tr.close) return null;
  const t0 = tr.open + lag;
  if (tr.close <= t0) return "gone";
  let i = -1;
  for (let j2 = 0; j2 < candles.length; j2++) if (candles[j2].t <= t0 - P2) i = j2;
  else break;
  if (i < 16 * Math.round(4 * H / P2)) return null;
  const a = atr4(candles, i + 1, P2);
  if (!a) return null;
  const e = candles[i].c, d = tr.dir, sd = k * a, stop = e - d * sd, fee = 12e-4 * e / sd;
  let j = i + 1;
  for (; j < candles.length && candles[j].t + P2 <= tr.close; j++) if (d > 0 ? candles[j].l <= stop : candles[j].h >= stop) return -1 - fee;
  if (j < candles.length && (d > 0 ? candles[j].l <= stop : candles[j].h >= stop)) return -1 - fee;
  const x = candles[Math.min(j, candles.length - 1)].c;
  return (x - e) * d / sd - fee;
}
function copyLag(tr, equity, react = 15 * 6e4) {
  let acc = 0;
  for (const e of tr.en) {
    acc += e[1] * e[2];
    if (acc >= 0.02 * equity) return e[0] - tr.open <= 8 * H ? e[0] - tr.open + react : null;
  }
  return null;
}
var mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
var tstat = (a) => {
  if (a.length < 3) return 0;
  const m = mean(a), sd = Math.sqrt(mean(a.map((x) => (x - m) ** 2)));
  return sd > 0 ? m / (sd / Math.sqrt(a.length)) : 0;
};
var median = (a) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? s[Math.floor(s.length / 2)] : null;
};
function scoreWallet({ fills, candles, equity, now = Date.now(), days = 120, react = 15 * 6e4, P: P2 = H }) {
  const tr = tradesFromFills(fills).filter((t) => t.close && t.en.length && t.ex.length), wk = days / 7;
  const holds = tr.map((t) => (t.close - t.open) / H), rs = [];
  for (const t of tr) {
    const lag = copyLag(t, equity, react);
    if (lag === null) continue;
    const r2 = lateCopyR(t, candles[t.coin], lag, 2.5, P2);
    if (typeof r2 === "number") rs.push([t.open, r2]);
  }
  const mid = now - days * 864e5 / 2, r = rs.map((x) => x[1]), a = rs.filter((x) => x[0] < mid).map((x) => x[1]), b2 = rs.filter((x) => x[0] >= mid).map((x) => x[1]);
  const top = Object.entries(tr.reduce((m, t) => (m[t.coin] = (m[t.coin] || 0) + 1, m), {})).sort((x, y) => y[1] - x[1])[0];
  return {
    shortShare: tr.length ? tr.filter((t) => t.dir < 0).length / tr.length : null,
    stockShare: tr.length ? tr.filter((t) => t.coin.startsWith("xyz:")).length / tr.length : null,
    top: top ? top[0] : null,
    trades: tr.length,
    perwk: tr.length / wk,
    hold: median(holds),
    short4: holds.length ? holds.filter((x) => x < 1).length / holds.length : null,
    n: r.length,
    avg: r.length ? mean(r) : null,
    t: tstat(r),
    n1: a.length,
    h1: a.length ? mean(a) : null,
    n2: b2.length,
    h2: b2.length ? mean(b2) : null
  };
}
var BAR = { n: 12, avg: 0.4, t: 1.5, minEq: 25e4, maxPerWk: 10, minHold: 2, maxShort4: 0.3, watchN: 5, watchAvg: 0.3 };
function grade(s, { equity, month }) {
  const why = [];
  if (!(equity >= 5e4)) return { g: "fail", why: ["account under $50K"] };
  if (s.perwk > 15 || s.short4 !== null && s.short4 > 0.4) return { g: "fail", why: ["trades too fast to copy"] };
  const style = s.perwk <= BAR.maxPerWk && (s.hold === null || s.hold >= BAR.minHold) && (s.short4 === null || s.short4 <= BAR.maxShort4);
  const halves = s.n1 >= 4 && s.n2 >= 4 ? s.h1 > 0 && s.h2 > 0 : (s.h2 ?? s.avg) > 0;
  if (s.n >= BAR.n && s.avg >= BAR.avg && s.t >= BAR.t && halves && month > 0 && equity >= BAR.minEq && style) return { g: "best", why: [] };
  if (s.n >= 6 && s.avg !== null && s.avg < 0) why.push(`copies lost ${s.avg.toFixed(2)}R over ${s.n}`);
  if (s.n2 >= 4 && s.h2 < -0.2) why.push(`copies lost ${s.h2.toFixed(2)}R in the last 60 days`);
  if (why.length) return { g: "fail", why };
  if (s.n >= BAR.watchN && s.avg >= BAR.watchAvg && style && month > 0) {
    const miss = [s.n < BAR.n && `${s.n} of ${BAR.n} copies`, s.avg < BAR.avg && `+${s.avg.toFixed(2)}R of +${BAR.avg}R`, s.t < BAR.t && `t ${s.t.toFixed(1)} of ${BAR.t}`, !halves && "not positive in both halves", equity < BAR.minEq && "account under $250K"].filter(Boolean);
    return { g: "watch", why: [`${s.n} copies at +${s.avg.toFixed(2)}R; short of the bar: ${miss.join(", ")}`] };
  }
  return { g: "none", why: [] };
}
function decide(list, graded, { held = /* @__PURE__ */ new Set(), max = 8 } = {}) {
  const changes = [], mentors = [], watch = [];
  for (const m of list.mentors) {
    const g = graded[m.addr.toLowerCase()];
    if (!g || !m.swing) {
      mentors.push({ ...m, fails: 0 });
      continue;
    }
    const fails = g.g === "fail" ? (m.fails || 0) + 1 : 0, gone = g.why.includes("account under $50K");
    if ((fails >= 2 || gone) && !held.has(m.tag)) changes.push({ out: m.name, why: g.why.join("; ") });
    else mentors.push({ ...m, fails });
  }
  let added = false;
  for (const w of list.watch || []) {
    const g = graded[w.addr.toLowerCase()];
    if (!g) {
      watch.push(w);
      continue;
    }
    const passes = g.g === "best" ? (w.passes || 0) + 1 : 0;
    if (passes >= 2 && !added && mentors.length < max && !mentors.some((m) => m.addr.toLowerCase() === w.addr.toLowerCase())) {
      const tag = tagFor(w.addr, mentors);
      mentors.push({ name: w.name || "Trader " + w.addr.slice(2, 6).toUpperCase(), tag, addr: w.addr, swing: true, fails: 0, since: Date.now() });
      changes.push({ in: w.name || tag, why: "cleared the bar two audits in a row" });
      added = true;
    } else if (g.g === "best" || g.g === "watch") watch.push({ ...w, passes });
  }
  for (const [addr, g] of Object.entries(graded)) if ((g.g === "best" || g.g === "watch") && !mentors.some((m) => m.addr.toLowerCase() === addr) && !watch.some((w) => w.addr.toLowerCase() === addr)) watch.push({ addr, passes: g.g === "best" ? 1 : 0 });
  return { mentors, watch: watch.slice(0, 12), changes };
}
function tagFor(addr, mentors) {
  for (let n = 3; n <= 5; n++) {
    const t = "T" + addr.slice(2, 2 + n).toUpperCase();
    if (!mentors.some((m) => m.tag === t)) return t;
  }
  return "T" + addr.slice(-5).toUpperCase();
}
function nickname(s, taken = []) {
  if (!s) return null;
  const bias = s.shortShare >= 0.75 ? "Bear" : s.shortShare !== null && s.shortShare <= 0.25 ? "Bull" : "Swinger";
  const top = String(s.top || "").replace(/^xyz:/, "");
  const market = s.stockShare >= 0.6 ? /^(XYZ100|SP500|SPY|QQQ)$/.test(top) ? "Index" : "Stock" : /^(BTC|ETH|SOL|HYPE)$/.test(top) ? top : "Alt";
  const speed = s.hold !== null && s.hold < 12 ? "Quick" : s.hold !== null && s.hold > 168 ? "Slow" : "";
  const base = [speed, market, bias].filter(Boolean).join(" ");
  let name = base;
  for (let k = 2; taken.includes(name); k++) name = `${base} ${k}`;
  return name;
}

// bot/audit.js
var API = "https://api.hyperliquid.xyz/info";
var LB = "https://stats-data.hyperliquid.xyz/Mainnet/leaderboard";
var D3 = 864e5;
var H2 = 36e5;
var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function post(b2) {
  for (let a = 0; a < 6; a++) {
    try {
      const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b2), signal: AbortSignal.timeout(15e3) });
      if (r.status === 429 || r.status >= 500) {
        await sleep(4e3 * (a + 1));
        continue;
      }
      return await r.json();
    } catch {
      await sleep(3e3 * (a + 1));
    }
  }
  throw new Error("Hyperliquid not answering");
}
var listFile = () => process.env.MENTORS_FILE || "./mentors.json";
async function loadList() {
  try {
    if (existsSync(listFile()) && Date.now() - statSync(listFile()).mtimeMs < 30 * 6e4) {
      const j = JSON.parse(readFileSync(listFile(), "utf8"));
      if (setMentors(j.mentors)) {
        setWatch(j.watch);
        return j;
      }
    }
  } catch {
  }
  try {
    const app = process.env.APP_URL || "https://jacobetwotwo-ai.github.io/onetap/";
    const j = await (await fetch(app + "mentors.json?x=" + Date.now(), { signal: AbortSignal.timeout(8e3) })).json();
    if (setMentors(j.mentors)) {
      setWatch(j.watch);
      try {
        writeFileSync(listFile(), JSON.stringify(j, null, 1));
      } catch {
      }
      return j;
    }
  } catch {
  }
  try {
    if (existsSync(listFile())) {
      const j = JSON.parse(readFileSync(listFile(), "utf8"));
      if (setMentors(j.mentors)) {
        setWatch(j.watch);
        return j;
      }
    }
  } catch {
  }
  return { mentors: MENTORS.map((m) => ({ name: m.name, tag: m.tag, addr: m.addr, swing: !!m.rule })), watch: [], log: [] };
}
async function wallet(addr, now, candleCache) {
  const [ch, chx, sp, pf] = await Promise.all([post({ type: "clearinghouseState", user: addr }), post({ type: "clearinghouseState", user: addr, dex: "xyz" }), post({ type: "spotClearinghouseState", user: addr }), post({ type: "portfolio", user: addr })]);
  const equity = [ch, chx].reduce((s2, c) => s2 + Number(c?.marginSummary?.accountValue || 0), 0) + (sp?.balances || []).filter((b2) => b2.coin === "USDC").reduce((s2, b2) => s2 + Number(b2.total), 0);
  const ph = (Object.fromEntries(pf || []).month || {}).pnlHistory || [], month = ph.length ? Number(ph.at(-1)[1]) - Number(ph[0][1]) : 0;
  if (equity < 5e4) return { equity, month, score: null, graded: grade({}, { equity, month }) };
  const fills = [];
  let s = now - 120 * D3, capped = true;
  for (let k = 0; k < 12; k++) {
    const f = await post({ type: "userFillsByTime", user: addr, startTime: s, aggregateByTime: true }) || [];
    fills.push(...f);
    if (f.length < 2e3) {
      capped = false;
      break;
    }
    s = Math.max(...f.map((x) => x.time)) + 1;
    await sleep(300);
  }
  if (capped) return { equity, month, score: null, graded: { g: "fail", why: ["trades too fast to copy"] } };
  for (const c of new Set(fills.map((f) => f.coin))) {
    if (c.startsWith("@") || c.includes("/") || candleCache[c]) continue;
    const a = await post({ type: "candleSnapshot", req: { coin: c, interval: "1h", startTime: now - 122 * D3, endTime: now } }).catch(() => []);
    candleCache[c] = (a || []).map((x) => ({ t: x.t, h: +x.h, l: +x.l, c: +x.c })).filter((x) => x.t + H2 <= now);
    await sleep(250);
  }
  const score = scoreWallet({ fills, candles: candleCache, equity, now });
  return { equity, month, score, graded: grade(score, { equity, month }) };
}
async function candidates(skip, n = 25) {
  const j = await (await fetch(LB, { signal: AbortSignal.timeout(6e4) })).json(), W = (r) => Object.fromEntries(r.windowPerformances.map(([k, v]) => [k, { pnl: +v.pnl, roi: +v.roi, vlm: +v.vlm }]));
  return j.leaderboardRows.map((r) => ({ a: r.ethAddress.toLowerCase(), name: r.displayName || null, av: +r.accountValue, ...W(r) })).filter((x) => !skip.has(x.a) && x.av >= 2e5 && x.month.pnl > 0 && x.month.roi >= 0.02 && x.month.vlm / x.av <= 40 && (x.allTime.pnl >= 1e6 || x.allTime.pnl >= 3e5 && x.allTime.roi > 0.3) && x.allTime.pnl / Math.max(1, x.allTime.vlm) >= 2e-3).sort((p, q) => q.month.pnl - p.month.pnl).slice(0, n);
}
async function runAudit({ state = {}, now = Date.now(), tell = async () => {
}, list: listIn = null, cands: candsIn = null, out = listFile() } = {}) {
  const list = listIn || await loadList(), cache = {}, graded = {}, notes = {};
  const mentorAddrs = list.mentors.filter((m) => m.swing).map((m) => m.addr.toLowerCase()), watchAddrs = (list.watch || []).map((w) => w.addr.toLowerCase());
  const known = /* @__PURE__ */ new Set([...list.mentors.map((m) => m.addr.toLowerCase()), ...watchAddrs]);
  let cands = [];
  if (candsIn) cands = candsIn.filter((c) => !known.has(c.a.toLowerCase())).map((c) => ({ ...c, a: c.a.toLowerCase() }));
  else try {
    cands = await candidates(known);
  } catch (e) {
    notes.lb = "leaderboard not read: " + String(e.message || e).slice(0, 60);
  }
  for (const addr of [.../* @__PURE__ */ new Set([...mentorAddrs, ...watchAddrs, ...cands.map((c) => c.a)])]) {
    try {
      const w = await wallet(addr, now, cache);
      graded[addr] = w.graded;
      notes[addr] = w;
    } catch (e) {
      notes[addr] = { error: String(e.message || e) };
    }
  }
  const names = Object.fromEntries(cands.filter((c) => c.name).map((c) => [c.a, c.name.slice(0, 24)]));
  const watchIn = [...(list.watch || []).map((w) => ({ ...w, name: w.name || names[w.addr.toLowerCase()] }))];
  const held = new Set(Object.values(state.copies || {}).map((c) => (list.mentors.find((m) => m.name === c.mentor) || {}).tag).filter(Boolean));
  const res = decide({ mentors: list.mentors, watch: watchIn }, graded, { held });
  const taken = [...res.mentors.map((m) => m.name), ...res.watch.map((w) => w.name).filter(Boolean)];
  for (const w of res.watch) if (!w.name) {
    w.name = names[w.addr] || nickname(notes[w.addr]?.score, taken);
    if (w.name) taken.push(w.name);
  }
  const file = { updated: new Date(now).toISOString(), mentors: res.mentors, watch: res.watch, log: [...list.log || [], ...res.changes.length ? [{ t: now, changes: res.changes }] : []].slice(-30) };
  writeFileSync(out, JSON.stringify(file, null, 1));
  setMentors(file.mentors);
  let synced = "";
  if (process.env.ONETAP_GITHUB_TOKEN) synced = await pushToRepo(file).then(() => " App list updated.").catch((e) => " App list NOT updated: " + String(e.message || e).slice(0, 80));
  const fmt = (a) => {
    const s = notes[a.toLowerCase()]?.score;
    return s && s.n ? `${s.n} copies at ${s.avg >= 0 ? "+" : ""}${s.avg.toFixed(2)}R` : "no copyable trades";
  };
  const lines = [
    `Mentor audit: ${cands.length} leaderboard traders checked.`,
    ...res.mentors.filter((m) => m.swing).map((m) => `Kept ${m.name}: ${fmt(m.addr)}${m.fails ? " (warning 1 of 2: " + (graded[m.addr.toLowerCase()]?.why || []).join("; ") + ")" : ""}`),
    ...res.changes.map((c) => c.in ? `ADDED ${c.in}: ${c.why}.` : `REMOVED ${c.out}: ${c.why}.`),
    `Watching ${res.watch.length}${res.watch.length ? ": " + res.watch.slice(0, 4).map((w) => `${w.name || "Trader " + w.addr.slice(2, 6).toUpperCase()} (${fmt(w.addr)}${w.passes ? ", passed " + w.passes + " of 2" : ""})`).join(", ") : ""}.`,
    notes.lb || ""
  ].filter(Boolean);
  const text = lines.join("\n") + synced;
  await tell(text);
  return text;
}
async function pushToRepo(file) {
  const repo = process.env.GITHUB_REPO || "jacobetwotwo-ai/onetap", url = `https://api.github.com/repos/${repo}/contents/mentors.json`;
  const h = { Authorization: `Bearer ${process.env.ONETAP_GITHUB_TOKEN}`, Accept: "application/vnd.github+json", "User-Agent": "trade-manager" };
  const cur = await fetch(url, { headers: h });
  const sha = cur.ok ? (await cur.json()).sha : void 0;
  const r = await fetch(url, { method: "PUT", headers: h, body: JSON.stringify({ message: "Mentor audit " + file.updated.slice(0, 10), content: Buffer.from(JSON.stringify(file, null, 1)).toString("base64"), sha }) });
  if (!r.ok) throw new Error("GitHub " + r.status);
}

// src/stats.js
function entryTags(fills) {
  const at = {}, out = {};
  for (const f of fills || []) if (Number(f.startPosition) === 0 && /^Open/.test(f.dir || "") && (!at[f.coin] || f.time > at[f.coin])) {
    at[f.coin] = f.time;
    out[f.coin] = cloidTag(f.cloid);
  }
  for (const c in out) if (!out[c] || out[c] === "DISC") delete out[c];
  return out;
}

// NASDAQ on Hyperliquid, half and half (retest-vs-breakout-volume-news-test-2026-12-29): the 5-minute range retest and the breakout, 1.5% risk each since Dec 29 2026 (aggressive-sizing-final-2026-12-29).
// The alert service finds both signals on Vest's prices and writes one file for each; this trades them on xyz:XYZ100: market in with its own stop attached,
// no target, everything out at 3:55 pm New York. One try a day for each half. The second half may add to the first, never against it. Switch: the file ./orb-on.
var ORB = { coin: "xyz:XYZ100", risk: 1.5, cut: 0.5, fresh: 5, flat: 955, legs: {
  retest: { file: "/opt/manager/nq-retest.json", name: "range retest", from: 575, to: 700 },
  brk: { file: "/opt/manager/nq-break.json", name: "breakout", from: 600, to: 730 }
} };
function nyMinutes(ms) {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
  const o = Object.fromEntries(f.formatToParts(new Date(ms)).map((p) => [p.type, p.value]));
  return Math.floor(Date.UTC(+o.year, +o.month - 1, +o.day, +o.hour % 24, +o.minute) / 6e4);
}
/** The signal to trade now, or null. Only one the alert service saw on time, for today, not older than ORB.fresh minutes. */
function orbSignal(b, t) {
  const day2 = Math.floor(t / 1440), p = b && b.day === day2 ? b.tr : null;
  if (!p || !(p.sig > 0) || !(p.d === 1 || p.d === -1)) return null;
  const dist = (p.e - p.stop) * p.d;
  if (!(dist > 0) || dist > p.e * 0.03 || dist < p.e * 1e-3) return null;
  return t - p.sig >= 1 && t - p.sig <= ORB.fresh && t - day2 * 1440 < ORB.flat - 60 ? { d: p.d, dist, sig: p.sig } : null;
}
async function orbPass({ hl, state, now, live: live2, auto, on, read, save, say, note }) {
  const t = nyMinutes(now), day2 = Math.floor(t / 1440), m = t - day2 * 1440, S2 = state.orb ||= {}, nm = "NASDAQ", o = S2.open;
  const cal = (ms) => new Intl.DateTimeFormat("en-US", { timeZone: "America/Edmonton", hour: "numeric", minute: "2-digit" }).format(new Date(ms)).toLowerCase();
  S2.did ||= {};
  if (o) o.legs ||= { brk: { units: 0 } };
  const names = (l) => Object.keys(l || {}).map((k) => ORB.legs[k].name).join(" + ") || "trade";
  const done = async (text) => {
    delete S2.open;
    save();
    note(text.split("\n")[0]);
    await say(text);
  };
  /** The next half to enter now, or null. */
  const waiting = () => {
    if (!on || !live2 || !auto) return null;
    for (const [k, L] of Object.entries(ORB.legs)) {
      if (S2.did[k] === day2 || m < L.from || m > L.to) continue;
      let g = null;
      try {
        g = orbSignal(read(L.file), t);
      } catch {
      }
      if (g) return { ...g, k, name: L.name };
    }
    return null;
  };
  const sig = waiting();
  let snap = null;
  if (o) {
    const due = t >= o.day * 1440 + ORB.flat;
    if (!due && !sig && now - (o.look || 0) < 5 * 6e4 - 2e4) return "holding";
    if (!live2) return "not live";
    o.look = now;
    if (!hl.assets || !hl.assets[ORB.coin]) await hl.loadMeta();
    snap = await hl.snapshot();
    if (snap.posRead === false || !snap.ordersRead) return note("account not read, trying again next minute");
    const fills = (await hl.fills(o.at - 6e4).catch(() => null) || []).filter((f) => f.coin === ORB.coin), p = snap.positions.find((x) => x.coin === ORB.coin);
    const reopened = fills.some((f) => f.time > o.at + 12e4 && Number(f.startPosition) === 0 && /^Open/.test(f.dir || ""));
    const pnl = () => {
      const a = fills.filter((f) => f.time >= o.at - 6e4), v = a.reduce((s, f) => s + Number(f.closedPnl || 0) - Number(f.fee || 0), 0);
      return a.some((f) => /^Close/.test(f.dir || "")) ? ` Result ${v >= 0 ? "+" : "-"}$${Math.abs(v).toFixed(2)} after fees.` : "";
    };
    if (!p) {
      if (!fills.length && !o.gone) {
        o.gone = 1;
        save();
        return "gone, checking once more";
      }
      await done(`${nm} ${names(o.legs)} on Hyperliquid is closed (the stop, or by hand).${pnl()}`);
      return "closed";
    }
    if (reopened || (p.szi > 0 ? 1 : -1) !== o.d) {
      await done(`${nm} on Hyperliquid: the open ${nm} trade isn't the server's any more, so it's yours to close.`);
      return "handed over";
    }
    const ks = Object.keys(o.legs), total = ks.reduce((s, k) => s + (o.legs[k].units || 0), 0), size = Math.abs(p.szi);
    const out1 = ks.length > 1 ? ks.find((k) => Math.abs(size - (total - o.legs[k].units)) < 0.02 * total && !slOrders(snap, ORB.coin).some((x) => Math.abs(x.tpx - o.legs[k].stop) < 1e-9)) : null;
    if (out1) {
      delete o.legs[out1];
      if (state.pos) delete state.pos[ORB.coin];
      save();
      await say(`${nm} ${ORB.legs[out1].name} half on Hyperliquid was stopped out. The ${names(o.legs)} half stays on with its own stop.`);
    }
    save();
    if (due) {
      let steps, err = null;
      try {
        steps = await closeAll(hl, { coin: ORB.coin, snap }, {});
        const bad = steps.find((x) => x.error || x.warn);
        if (bad && !/^closed /.test(steps[0].label)) err = bad.label;
        if (/^closed only/.test(steps[0].label)) err = steps[0].label;
      } catch (e) {
        err = String(e.message || e).slice(0, 160);
      }
      if (err) {
        note("close failed, trying again next minute: " + err);
        if (!o.warned) {
          o.warned = 1;
          save();
          await say(`${nm} on Hyperliquid did not close yet. The server tries again every minute and your stop is still on. If it's still open in 5 minutes, close it by hand.`);
        }
        return "close failed";
      }
      fills.push(...(await hl.fills(now - 6e4).catch(() => null) || []).filter((f) => f.coin === ORB.coin && !fills.some((g) => g.tid !== void 0 && g.tid === f.tid)));
      await done(`${nm} ${names(o.legs)} on Hyperliquid closed for the day: ${steps[0].label}.${pnl()}`);
      return "closed";
    }
    if (!sig) return "holding";
  }
  if (!sig) return !on || !live2 || !auto ? "off" : "no signal";
  if (!snap) {
    if (!hl.assets || !hl.assets[ORB.coin]) await hl.loadMeta();
    snap = await hl.snapshot();
    if (snap.posRead === false || !snap.ordersRead) return note("signal seen but the account was not read, trying again next minute");
  }
  const side = sig.d > 0 ? "LONG" : "SHORT", what = `${nm} ${sig.name} ${side.toLowerCase()}`;
  const skip = async (why) => {
    S2.did[sig.k] = day2;
    save();
    note("skipped: " + why);
    await say(`NOT TAKEN on Hyperliquid: ${what}, ${why}. The Vest text is separate.`);
    return "skipped";
  };
  const cur = snap.positions.find((p2) => p2.coin === ORB.coin), before = cur ? Math.abs(cur.szi) : 0, stops0 = slOrders(snap, ORB.coin).length;
  if (o && sig.d !== o.d) return skip("the other half is open the other way");
  if (cur && !o) return skip("a NASDAQ trade is already open there");
  if (snap.orders.some((x) => x.coin === ORB.coin && !x.ro && !x.trig)) return skip("a NASDAQ order is already waiting there");
  const heat = (snap.positions.reduce((s, p2) => {
    const sl = slOrders(snap, p2.coin), st = sl.length ? sl[0].tpx : null;
    return s + (st === null ? Math.abs(p2.pv) : Math.max(0, (p2.szi > 0 ? p2.entry - st : st - p2.entry) * Math.abs(p2.szi)));
  }, 0) + pendingRisk(snap.orders)) / snap.equity * 100;
  // Drawdown brake (Dec 29 2026): the same KILL_DD line that cuts system entries also cuts these halves back to 0.5%.
  const risk = state.peak > 0 && 1 - snap.equity / state.peak >= Number(process.env.KILL_DD || 35) / 100 ? ORB.cut : ORB.risk;
  if (heat + risk > HEAT + 1e-9) return skip(`total risk would be ${(heat + risk).toFixed(1)}% and the cap is ${HEAT}%`);
  const mid = snap.mids[ORB.coin];
  if (!(mid > 0)) return note("no NASDAQ price, trying again next minute");
  const p = plan(hl, { kind: "manual", coin: ORB.coin, side, stop: Number(roundPrice(mid - sig.d * sig.dist, hl.asset(ORB.coin).szDecimals)), price: null, riskPct: risk, snap });
  if (p.tooSmall) return skip("too small at this account size");
  p.snap = snap;
  p.tag = "ORB";
  if (cur && cur.lev > 0) p.lev = cur.lev;
  S2.did[sig.k] = day2;
  S2.calDay = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Edmonton" }).format(new Date(now));
  save();
  let steps = [], err = null;
  try {
    steps = await placeManual(hl, p, {});
  } catch (e) {
    err = String(e.message || e).slice(0, 160);
  }
  const fill = steps.map((x) => /^market entry filled ([\d.]+)/.exec(x.label)).find(Boolean);
  let have = !!fill, units = fill ? Number(fill[1]) : p.units;
  if (!fill) {
    const again = await hl.snapshot().catch(() => null), q = again && again.positions.find((x) => x.coin === ORB.coin), grown = q ? Math.abs(q.szi) - before : 0;
    have = !!q && (q.szi > 0 ? 1 : -1) === sig.d && grown > 1e-9;
    if (have) units = grown;
    if (have && slOrders(again, ORB.coin).length <= stops0) await ensureStop(hl, ORB.coin, side, p.stop, grown, steps, {}, "stop missing after the entry");
    if (!again) err = (err || "no answer") + ". The account could not be read, CHECK HYPERLIQUID NOW";
  }
  if (have) {
    if (o) o.legs[sig.k] = { units, stop: p.stop };
    else S2.open = { d: sig.d, at: now, day: day2, look: now, legs: { [sig.k]: { units, stop: p.stop } } };
    if (state.pos) delete state.pos[ORB.coin];
  }
  save();
  const lab = steps.map((x) => x.label).join(" / "), out = new Date(now + (day2 * 1440 + ORB.flat - t) * 6e4);
  note(`${sig.name} ${side} ${units}: ${lab || err}`);
  await say(have ? `ENTERED on Hyperliquid by itself: ${what} ${units} at ${risk}% risk${risk < ORB.risk ? " (kill switch: the account is far below its peak)" : ""}, stop ${p.stop}.${o ? " This adds to the half already open, each keeps its own stop." : ""}\n${steps.filter((x) => x.error || x.warn).map((x) => x.label).join("\n")}\nIt closes itself at ${cal(out)}. Nothing to do there. The Vest trade is still yours to place.`.replace(/\n\n/, "\n") : `NOT ENTERED on Hyperliquid: ${what}. ${err || lab}`);
  return have ? "entered" : "not entered";
}

// bot/manager.js
var DAY = 864e5;
function decide2(recs, { state, now, positions, hands = /* @__PURE__ */ new Set() }) {
  const acts = [], done = /* @__PURE__ */ new Set();
  const today = new Date(now).toISOString().slice(0, 10);
  const recent = (coin, what) => (state.acted[`${coin}:${what}`] || "") === today;
  const exitsOn = (c) => hands.has(c) && /changed by hand/.test(((state.pos || {})[c] || {}).why || "");
  for (const r of recs) {
    if (!r.coin || !r.btn || done.has(r.coin)) continue;
    const b2 = r.btn;
    if (exitsOn(r.coin) && b2.q === "close" && r.kind === "D20" && /^D20 exit/.test(r.title)) {
      acts.push({ coin: r.coin, do: "close", why: r.title });
      done.add(r.coin);
      continue;
    }
    if (exitsOn(r.coin) && (state.copies[r.coin] || {}).gone && b2.q !== "setstop") continue;
    if (hands.has(r.coin) && b2.q !== "setstop") {
      if (r.level === "act") acts.push({ coin: r.coin, do: "note", why: r.title, yours: true });
      done.add(r.coin);
      continue;
    }
    if (b2.q === "setstop") {
      acts.push({ coin: r.coin, do: "stop", price: b2.price, why: r.title });
      done.add(r.coin);
    } else if (b2.q === "cut" && r.kind === "DISCRETION") {
      acts.push({ coin: r.coin, do: "note", why: r.title });
      done.add(r.coin);
    } else if (b2.q === "cut" && !recent(r.coin, "cut")) {
      acts.push({ coin: r.coin, do: "cut", units: b2.units, why: r.title });
      done.add(r.coin);
    } else if (b2.q === "be" && r.kind === "BREAK") {
      acts.push({ coin: r.coin, do: "stop", price: b2.price, why: r.title });
      done.add(r.coin);
    } else if (b2.q === "trail" && r.kind === "BREAK") {
      acts.push({ coin: r.coin, do: "stop", price: b2.price, why: r.title });
      done.add(r.coin);
    } else if (b2.q === "third" && r.kind === "BREAK" && !recent(r.coin, "third")) {
      acts.push({ coin: r.coin, do: "third", why: r.title });
      done.add(r.coin);
    } else if (b2.q === "close" && r.kind === "D20" && /^D20 exit/.test(r.title)) {
      acts.push({ coin: r.coin, do: "close", why: r.title });
      done.add(r.coin);
    }
  }
  for (const [coin, c] of Object.entries(state.copies)) {
    const p = positions.find((x) => x.coin === coin);
    if (!p || (p.szi > 0 ? "LONG" : "SHORT") !== c.side) continue;
    if (c.gone && !done.has(coin)) {
      acts.push(hands.has(coin) && !exitsOn(coin) ? { coin, do: "note", why: `${c.mentor} closed his ${c.side.toLowerCase()}`, yours: true, exit: true } : { coin, do: "close", why: `${c.mentor} closed his ${c.side.toLowerCase()}`, exit: true });
      done.add(coin);
    }
  }
  return acts;
}
/** Tickets in the order they get a slot: BREAK first, then D20 by how far the close went past its 20-day level, in daily ATRs (d20-competing-signals-2026-12-28). */
function rankTickets(items) {
  const t = (items || []).filter((i) => i.kind === "ticket");
  return [...t.filter((x) => x.sys !== "D20"), ...t.filter((x) => x.sys === "D20").sort((a, b2) => (b2.str || 0) - (a.str || 0))];
}
/** What to text about new tickets once auto-entry has decided: entered ones are already reported, skipped ones get one line with the reason. */
function ticketOutcome(tix, items, entries, skipped, state) {
  const out = [], byId = new Map((items || []).map((x) => [`${x.sys}:${x.mkt}:${x.side}:${x.bT || x.closeAt || ""}`, x]));
  for (const t of tix) {
    if (entries.some((e) => e.id === t.key)) continue;
    const s = skipped.find((k) => k.id === t.key), x = byId.get(t.key);
    if (!s || !x) {
      if (state.ticketed) delete state.ticketed[t.key];
      continue;
    }
    const won = /^correlation cap/.test(s.why) ? entries.filter((e) => e.sys === "D20" && e.side === x.side).map((e) => byId.get(e.id)).filter(Boolean) : [], f = (v) => (v || 0).toFixed(2), w = won[won.length - 1];
    out.push(`NOT TAKEN: ${x.sys} ${x.mkt} ${x.side}, ${s.why.replace(/^correlation cap: /, "limit reached, ")}.${w ? ` ${w.mkt} got the last slot: it closed ${f(w.str)} of a normal day past its level, ${x.mkt} ${f(x.str)}.` : ""} Nothing to do.`);
  }
  return out;
}
function pickEntries({ items, positions, openRiskPct, fills, state, now, riskPct = 2, heatCap = HEAT, orders = [] }) {
  const calDay = (ms) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Edmonton" }).format(new Date(ms));
  const side = (p) => p.szi > 0 ? "LONG" : "SHORT";
  const today = calDay(now);
  const orbDay = (state.orb || {}).calDay === today;
  const lossToday = (fills || []).some((f) => !(orbDay && f.coin === ORB.coin) && Number(f.closedPnl || 0) !== 0 && Number(f.closedPnl) - Number(f.fee || 0) < 0 && calDay(f.time) === today);
  const out = [], skipped = [];
  let heat = openRiskPct, held = positions.slice();
  for (const x of rankTickets(items)) {
    const coin = MARKETS[x.mkt], id = `${x.sys}:${x.mkt}:${x.side}:${x.sys === "BREAK" ? x.bT : x.closeAt}`;
    const skip = (why) => skipped.push({ id, mkt: x.mkt, side: x.side, why });
    if ((state.entered || {})[id]) continue;
    if (pausedCoin(coin)) {
      skip(pausedCoin(coin));
      continue;
    }
    if (pendingEntry(orders, coin)) {
      skip("an entry order is already waiting");
      continue;
    }
    const h = held.find((p) => p.coin === coin);
    if (h) {
      skip(side(h) === x.side ? "already held" : "conflicts with the open " + side(h).toLowerCase());
      continue;
    }
    if ((fills || []).some((f) => f.coin === coin && Number(f.closedPnl || 0) !== 0 && now - f.time < 864e5 && (/Close Long/.test(f.dir) ? "LONG" : /Close Short/.test(f.dir) ? "SHORT" : x.side) !== x.side)) {
      skip("no flip within 24 hours");
      continue;
    }
    if (x.sys === "BREAK") {
      if (state.breakDay === today) {
        skip("one BREAK entry a day");
        continue;
      }
      if (lossToday) {
        skip("loss stop: a loss today");
        continue;
      }
      if (isBlackout(new Date(now))) {
        skip("8:30 to 9:00 Calgary: no market orders (next run)");
        continue;
      }
    }
    if (coin.startsWith("xyz:") && goldHours(new Date(now)) !== "open") {
      skip("gold market closed (next run)");
      continue;
    }
    if (x.sys === "D20" && (fills || []).some((f) => f.coin === coin && f.time >= x.closeAt && (x.side === "LONG" ? /^Close Long/ : /^Close Short/).test(f.dir || ""))) {
      skip("already traded on this signal");
      continue;
    }
    if (x.sys === "D20" && d20Count(held, x.side) + d20Waiting(orders, held, x.side) >= D20_SAME_DIR) {
      skip(`correlation cap: ${D20_SAME_DIR} D20 ${x.side.toLowerCase()}s open or waiting`);
      continue;
    }
    if (heat + riskPct > heatCap + 1e-9) {
      skip(`blocked by heat (${heatCap}% cap)`);
      continue;
    }
    out.push({ id, sys: x.sys, mkt: x.mkt, coin, side: x.side, stop: x.S, price: x.sys === "D20" ? x.P : null });
    heat += riskPct;
    held.push({ coin, szi: x.side === "LONG" ? 1 : -1, entry: x.P || 1 });
    if (x.sys === "BREAK") state.breakDay = today;
  }
  return { entries: out, skipped };
}
/** Coins with a D20 entry limit still waiting on this side. They take a slot like an open trade, as in the test. */
function d20Waiting(orders, held, side) {
  return new Set((orders || []).filter((o) => !o.ro && !o.trig && cloidTag(o.cloid) === "D20" && (o.side === "B" ? "LONG" : "SHORT") === side && !held.some((p) => p.coin === o.coin)).map((o) => o.coin)).size;
}
function pendingEntry(orders, coin) {
  return (orders || []).some((o) => o.coin === coin && !o.ro && !o.trig);
}
function pendingRisk(orders) {
  let t = 0;
  for (const o of orders || []) {
    if (o.ro || o.trig) continue;
    const st = (orders || []).find((x) => x.coin === o.coin && x.ro && x.trig && x.tpx);
    t += st ? Math.abs(o.px - st.tpx) * o.sz : o.px * o.sz;
  }
  return t;
}
function trackCopies(state, positions, mentorRows, mentorsRead, fillTags = {}) {
  const side = (p) => p.szi > 0 ? "LONG" : "SHORT";
  for (const coin of Object.keys(state.copies)) {
    const p = positions.find((x) => x.coin === coin);
    if (!p || side(p) !== state.copies[coin].side) delete state.copies[coin];
  }
  for (const p of positions) {
    const k = kindOf(p, mentorRows, /* @__PURE__ */ new Set(), [], /* @__PURE__ */ new Set(), fillTags);
    if (k.kind === "COPY" && k.mentor && !state.copies[p.coin]) state.copies[p.coin] = { side: side(p), mentor: k.mentor, since: Date.now(), gone: false };
  }
  if (!mentorsRead) return;
  for (const [coin, c] of Object.entries(state.copies)) {
    c.gone = !mentorRows.some((r) => r.coin === coin && r.side === c.side && r.who === c.mentor);
    if (!c.gone) delete c.told;
  }
}
async function followerAlerts(hl, followers, rows, mentorsRead, state, now) {
  state.followers ||= {};
  const out = [];
  for (const f of followers || []) {
    if (!f || !/^0x[0-9a-fA-F]{40}$/.test(f.addr || "") || !f.chat) continue;
    const [ch, chx, fills] = await Promise.all([
      hl.info({ type: "clearinghouseState", user: f.addr }).catch(() => null),
      hl.info({ type: "clearinghouseState", user: f.addr, dex: "xyz" }).catch(() => null),
      hl.info({ type: "userFillsByTime", user: f.addr, startTime: now - 14 * 864e5, aggregateByTime: true }).catch(() => null)
    ]);
    if (!ch || !ch.marginSummary) continue;
    const positions = [...parsePositions(ch), ...parsePositions(chx && chx.marginSummary ? chx : null)];
    const sub = state.followers[f.addr.toLowerCase()] ||= { copies: {} };
    trackCopies(sub, positions, rows, mentorsRead, entryTags(Array.isArray(fills) ? fills : []));
    for (const [coin, c] of Object.entries(sub.copies)) if (c.gone && !c.told) {
      c.told = now;
      out.push({ chat: f.chat, text: `MENTOR OUT ${coin.replace(/^xyz:/, "")}: ${c.mentor} just closed his ${c.side.toLowerCase()}. Your copy is still open. Close it now: open the app, Manage, then Close.` });
    }
  }
  return out;
}
function followStops(state, positions, rows, mentorsRead, stopFor, { equity, mids = {}, budgetPct = 4 } = {}) {
  const acts = [], notes = [];
  if (!mentorsRead) return { acts, notes };
  const near = (a, b2) => a > 0 && b2 > 0 && Math.abs(a - b2) <= 15e-4 * b2, f = (x) => x > 0 ? String(+Number(x).toPrecision(6)) : "none";
  for (const [coin, c] of Object.entries(state.copies || {})) {
    const p = positions.find((x) => x.coin === coin);
    if (!p || (p.szi > 0 ? "LONG" : "SHORT") !== c.side) continue;
    const row = rows.find((r) => r.who === c.mentor && r.coin === coin && r.side === c.side);
    if (!row) continue;
    const ms = row.hisSl > 0 ? row.hisSl : null, js = stopFor(coin), prev = c.mstop, nm = coin.replace(/^xyz:/, "");
    if (prev === void 0) {
      c.mstop = ms;
      c.follow = near(js, ms);
      continue;
    }
    if (!c.follow && near(js, ms)) c.follow = true;
    else if (c.follow && js && !near(js, prev) && !near(js, ms)) {
      c.follow = false;
      notes.push(`${nm}: you moved your stop yourself, so it no longer follows ${c.mentor}`);
    }
    const moved = ms ? !near(ms, prev) : prev > 0;
    c.mstop = ms;
    if (!moved) continue;
    if (!ms) {
      notes.push(`${nm}: ${c.mentor} took his stop off. Yours stays at ${f(js)}`);
      continue;
    }
    if (!c.follow) {
      notes.push(`${nm}: ${c.mentor} moved his stop ${f(prev)} \u2192 ${f(ms)}. Yours stays at ${f(js)} (not following: match his stop once and it follows him)`);
      continue;
    }
    if (near(js, ms)) continue;
    const dir = p.szi > 0 ? 1 : -1, mark = mids[coin] || p.mark || p.entry, size = Math.abs(p.szi);
    if ((mark - ms) * dir <= 0) {
      notes.push(`${nm}: ${c.mentor} moved his stop to ${f(ms)}, past the price now. Yours stays at ${f(js)}`);
      continue;
    }
    const lossAt = (st, sz2) => Math.max(0, (p.entry - st) * dir) * sz2, allowed = Math.max(js ? lossAt(js, size) : 0, budgetPct / 100 * equity);
    const per = Math.max(0, (p.entry - ms) * dir), keep = per > 0 ? Math.min(size, allowed / per) : size, trim = size - keep;
    acts.push({ coin, do: "follow", price: ms, from: js, trim: trim > size * 0.01 ? trim : 0, why: `${c.mentor} moved his stop ${f(prev)} \u2192 ${f(ms)}` });
  }
  return { acts, notes };
}
function staleCopyLimits(orders, now, maxH = 4) {
  const by = {};
  for (const o of orders || []) if (!o.ro && !o.trig && o.ts && now - o.ts > maxH * 36e5 && cloidTag(o.cloid) === "COPY") (by[o.coin] ||= []).push(o.oid);
  return Object.entries(by).map(([coin, oids]) => ({ coin, oids }));
}
/** D20 limits left from an earlier daily close: the ticket is over, so the order goes too (Dec 30 2026, d20-back-on-2026-12-30). */
function staleD20Limits(orders, now) {
  const day = Math.floor(now / 864e5) * 864e5, by = {};
  for (const o of orders || []) if (!o.ro && !o.trig && o.ts && o.ts < day && cloidTag(o.cloid) === "D20") (by[o.coin] ||= []).push(o.oid);
  return Object.entries(by).map(([coin, oids]) => ({ coin, oids }));
}
function ticketMatch(ticketed, coin, side, openedAt) {
  if (!openedAt) return null;
  for (const [k, t] of Object.entries(ticketed || {})) {
    const [sys, mkt2, sd] = k.split(":");
    if (sd !== side || (MARKETS[mkt2] || mkt2) !== coin) continue;
    if (openedAt >= t - 36e5 && openedAt <= t + (sys === "D20" ? 40 : 2) * 36e5) return sys;
  }
  return null;
}
function dayTrades(fills, now) {
  const day = (ms) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Edmonton" }).format(new Date(ms)), today = day(now);
  const acc = {}, out = [];
  for (const f of [...fills || []].sort((a, b2) => a.time - b2.time)) {
    if (!/^Close/.test(f.dir || "") || day(f.time) !== today) continue;
    acc[f.coin] = (acc[f.coin] || 0) + Number(f.closedPnl || 0) - Number(f.fee || 0);
    if (Math.abs(Math.abs(Number(f.startPosition)) - Number(f.sz)) < 1e-9 * Math.max(1, Number(f.sz))) {
      out.push({ coin: f.coin, pnl: acc[f.coin] });
      delete acc[f.coin];
    }
  }
  return { trades: out.length, losses: out.filter((t) => t.pnl < 0).length, net: out.reduce((a, t) => a + t.pnl, 0) };
}
function twoLossWarning(fills, state, now) {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Edmonton" }).format(new Date(now)), d = dayTrades(fills, now);
  if (d.losses < 2 || state.twoLossDay === day) return null;
  state.twoLossDay = day;
  return `TWO LOSSES TODAY (${d.losses} of ${d.trades} closed, ${d.net < 0 ? "-" : "+"}$${Math.abs(d.net).toFixed(0)}). Done for today is the rule that protects your week. Nothing is blocked: this is a warning.`;
}
function nightlySummary({ equity, prevEquity, heatPct, positions, day, acts }) {
  const sgn = (x) => (x < 0 ? "-" : "+") + "$" + Math.abs(x).toFixed(0);
  const lines = [
    `Nightly summary`,
    `Equity $${equity.toFixed(0)}${prevEquity ? ` (${sgn(equity - prevEquity)} since last night)` : ""}`,
    `Open risk ${heatPct.toFixed(1)}% of the 12% cap${heatPct > 12 ? ": over the cap, trim before new trades" : ""}`,
    `Today: ${day.trades} closed, ${day.trades - day.losses} won, ${day.losses} lost, ${sgn(day.net)}`
  ];
  if (positions.length) lines.push("Open: " + positions.map((p) => `${p.coin.replace(/^xyz:/, "")} ${p.szi > 0 ? "long" : "short"} ${sgn(p.upnl || 0)}`).join(", "));
  lines.push(acts.length ? `Server did ${acts.length} thing${acts.length > 1 ? "s" : ""} today: ${acts.slice(-5).join("; ")}` : "Server: nothing needed doing today");
  return lines.join("\n");
}
function openTime(fills, coin) {
  let at = null;
  for (const f of fills || []) if (f.coin === coin && Number(f.startPosition) === 0 && /^Open/.test(f.dir || "") && (!at || f.time > at)) at = f.time;
  return at;
}
function exitNotes(acts, state, live, now) {
  const out = [];
  for (const a of acts) {
    const c = a.exit && state.copies[a.coin];
    if (!c || c.told) continue;
    if (live && a.do === "close") continue;
    const coin = a.coin.replace(/^xyz:/, "");
    out.push(`MENTOR OUT ${coin}: ${a.why}. Your copy is still open. ${a.do === "close" ? "Close it in the app, or keep it on purpose." : "You changed this one, so it is your call."}`);
    c.told = now;
  }
  return out;
}
function trackDisc(state, positions, orders) {
  state.disc ||= {};
  const side = (p) => p.szi > 0 ? "LONG" : "SHORT";
  for (const coin of Object.keys(state.disc)) {
    const p = positions.find((x) => x.coin === coin);
    if (!p || side(p) !== state.disc[coin].side) delete state.disc[coin];
  }
  for (const p of positions) if (!state.disc[p.coin] && (orders || []).some((o) => o.coin === p.coin && o.trig && o.ro && cloidTag(o.cloid) === "DISC")) state.disc[p.coin] = { side: side(p), since: Date.now() };
  return new Set(Object.keys(state.disc));
}
var PLAN_TAGS = /* @__PURE__ */ new Set(["BREAK", "D20", "COPY", "ORB"]);
function trackHands(state, positions, orders, tags, stopFor, tagsKnown = true, matched = {}) {
  state.pos ||= {};
  const side = (p) => p.szi > 0 ? "LONG" : "SHORT", oids = new Set((orders || []).map((o) => o.oid)), out = /* @__PURE__ */ new Set();
  for (const coin of Object.keys(state.pos)) {
    const p = positions.find((x) => x.coin === coin);
    if (!p || side(p) !== state.pos[coin].side) delete state.pos[coin];
  }
  for (const p of positions) {
    const size = Math.abs(p.szi), stop = stopFor(p.coin);
    let rec = state.pos[p.coin];
    if (!rec) {
      if (!tagsKnown) {
        out.add(p.coin);
        continue;
      }
      const planned = PLAN_TAGS.has(tags[p.coin]) || !!matched[p.coin];
      rec = state.pos[p.coin] = { side: side(p), size, stop, ro: [], hands: !planned, why: planned ? null : "opened by hand", ...matched[p.coin] ? { linked: matched[p.coin] } : {} };
    } else if (rec.hands && rec.why === "opened by hand" && matched[p.coin] && !rec.linkedOff) {
      rec.hands = false;
      rec.why = null;
      rec.linked = matched[p.coin];
      rec.size = size;
      rec.stop = stop;
      rec.ro = [];
    } else if (!rec.hands) {
      const filled = size < rec.size && (rec.ro || []).some((o) => !oids.has(o));
      if (stop !== rec.stop) {
        rec.hands = true;
        rec.why = "stop changed by hand";
      } else if (Math.abs(size - rec.size) > 1e-9 && !filled) {
        rec.hands = true;
        rec.why = "size changed by hand";
      }
    }
    if (rec.hands) out.add(p.coin);
  }
  return out;
}
function recordPositions(state, positions, orders, stopFor) {
  for (const p of positions) {
    const rec = state.pos && state.pos[p.coin];
    if (!rec) continue;
    rec.size = Math.abs(p.szi);
    rec.stop = stopFor(p.coin);
    rec.ro = (orders || []).filter((o) => o.coin === p.coin && o.ro && !o.trig).map((o) => o.oid);
  }
}
function loadEnv(path = ".env") {
  if (!existsSync2(path)) return;
  for (const line of readFileSync2(path, "utf8").split("\n")) {
    const m = /^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
async function main() {
  loadEnv();
  const LIVE = process.env.LIVE === "1", STATE = process.env.STATE_FILE || "./manager-state.json", now = Date.now();
  const key = process.env.HL_AGENT_KEY, acct = process.env.HL_ACCOUNT;
  if (!acct) throw new Error("HL_ACCOUNT missing in .env");
  const hl = new HL({ baseUrl: MAINNET, isMainnet: true, privKey: key || "0x" + "01".repeat(32), account: acct });
  if (LIVE && !key) throw new Error("LIVE=1 needs HL_AGENT_KEY");
  if (key && hl.agentAddress.toLowerCase() === acct.toLowerCase()) throw new Error("that is the main account key. Use an API wallet key.");
  const state = existsSync2(STATE) ? JSON.parse(readFileSync2(STATE, "utf8")) : {};
  state.copies ||= {};
  state.acted ||= {};
  state.entered ||= {};
  await loadList();
  try {
    const bf = "./manager-beat.json", last = existsSync2(bf) ? JSON.parse(readFileSync2(bf, "utf8")).at : null;
    writeFileSync2(bf, JSON.stringify({ at: now }));
    if (last && now - last > 10 * 6e4) await tg(`Trade manager was not running for about ${Math.round((now - last) / 6e4)} minutes and is back now. Your stops sat on Hyperliquid the whole time.`);
  } catch {
  }
  await orbPass({ hl, state, now, live: LIVE, auto: process.env.AUTO_ENTRY === "1", on: existsSync2("./orb-on"), read: (f) => JSON.parse(readFileSync2(f, "utf8")), save: () => writeFileSync2(STATE, JSON.stringify(state, null, 1)), say: tg, note: (t) => {
    log(STATE, { now, note: "breakout: " + t });
    console.log(`${new Date(now).toISOString()} breakout: ${t}`);
  } }).catch((e) => {
    log(STATE, { now, note: "breakout: " + String(e.message || e).slice(0, 160) });
    console.log("breakout error: " + String(e.message || e).slice(0, 160));
  });
  if (state.lastFull && now - state.lastFull < 5 * 6e4 - 2e4) {
    const fp = await mentorPrint(hl).catch(() => null);
    const sp = Object.keys(state.copies).length ? await copyStopPrint(hl, state.copies).catch(() => null) : null;
    if ((!fp || fp === state.mfp) && (!sp || sp === state.sfp)) return;
  }
  state.lastFull = now;
  await hl.loadMeta();
  let snap = await hl.snapshot();
  if (!snap.ordersRead) {
    log(STATE, { now, note: "orders not read: nothing done this run" });
    return;
  }
  if (snap.posRead === false) {
    log(STATE, { now, note: "positions not read: nothing done this run" });
    return;
  }
  const AUTO = process.env.AUTO_ENTRY === "1";
  const scanDue = !state.scan || now - state.scan.at >= 5 * 6e4 - 2e4;
  const [mentors, scan, fills, watch] = await Promise.all([readMentors(hl).catch(() => null), (scanDue ? liveScan(hl).catch(() => null) : Promise.resolve(state.scan.data)).then((x) => existsSync2("./d20-off") ? pauseD20(x) : x), hl.fills(now - 14 * DAY).catch(() => null), readWatch(hl).catch(() => ({ rows: [], read: 0, of: 0 }))]);
  const rows = mentors ? mentors.rows : [], mentorsRead = !!mentors && mentors.people.every((p) => !p.error);
  if (scanDue && scan) state.scan = { at: now, data: scan };
  if (mentorsRead) {
    state.mfp = printOf(rows);
    state.sfp = await copyStopPrint(hl, state.copies).catch(() => state.sfp);
  }
  const tags0 = entryTags(fills), disc = trackDisc(state, snap.positions, snap.orders);
  const matched = {};
  if (fills) {
    for (const p of snap.positions) if (!tags0[p.coin] && !disc.has(p.coin)) {
      const m = ticketMatch(state.ticketed, p.coin, p.szi > 0 ? "LONG" : "SHORT", openTime(fills, p.coin));
      if (m) matched[p.coin] = m;
    }
  }
  if (state.orb && state.orb.open && !tags0[ORB.coin] && snap.positions.some((p) => p.coin === ORB.coin && (p.szi > 0 ? 1 : -1) === state.orb.open.d)) tags0[ORB.coin] = "ORB";
  const tags = { ...tags0, ...matched };
  trackCopies(state, snap.positions, rows, mentorsRead, tags);
  const stopFor = (coin) => {
    const sl = slOrders(snap, coin);
    return sl.length ? sl[0].tpx : null;
  };
  const swings2 = {};
  for (const p of snap.positions) if (kindOf(p, rows, /* @__PURE__ */ new Set(), snap.orders, disc, tags).kind === "BREAK") swings2[p.coin] = await swingLevel(hl, p.coin, p.szi > 0 ? "LONG" : "SHORT").catch(() => null);
  const d20Days = {};
  for (const p of snap.positions) if (kindOf(p, rows, /* @__PURE__ */ new Set(), snap.orders, disc, tags).kind === "D20") {
    const openedAt = openTime(fills, p.coin);
    if (!openedAt) continue;
    const dc = await hl.info({ type: "candleSnapshot", req: { coin: p.coin, interval: "1d", startTime: now - 40 * DAY, endTime: now } }).catch(() => null);
    if (Array.isArray(dc)) d20Days[p.coin] = { openedAt, daily: dc.map((x) => ({ t: x.t, c: +x.c })).filter((x) => x.t + DAY <= now) };
  }
  const recs = recommend({
    d20Days,
    partials: partialsTaken(fills, snap.positions),
    positions: snap.positions,
    orders: snap.orders,
    mids: snap.mids,
    equity: snap.equity,
    stopFor,
    mentorRows: rows,
    scanItems: scan ? scan.items : [],
    localDisc: disc,
    fillTags: tags,
    mentorsRead,
    swing: (c) => swings2[c] ? { stop: Number(roundPrice(swings2[c].stop, hl.asset(c).szDecimals)) } : null
  });
  const wasHands = new Set(Object.entries(state.pos || {}).filter(([, r]) => r.hands).map(([c]) => c));
  const hands = trackHands(state, snap.positions, snap.orders, tags, stopFor, !!fills, matched);
  const linkedNow = Object.keys(matched).filter((c) => wasHands.has(c) && !hands.has(c));
  const acts = decide2(recs, { state, now, positions: snap.positions, hands });
  const fol = followStops(state, snap.positions, rows, mentorsRead, stopFor, { equity: snap.equity, mids: snap.mids, budgetPct: COPY_PCT.boost });
  for (const a of fol.acts) if (!acts.some((x) => x.coin === a.coin && x.do !== "note")) acts.push(a);
  const report = [], quiet = [];
  if (mentors && existsSync2("./followers.json")) {
    try {
      for (const m of await followerAlerts(hl, JSON.parse(readFileSync2("./followers.json", "utf8")), rows, mentorsRead, state, now)) await tgTo(m.chat, m.text, "#manage");
    } catch (e) {
      log(STATE, { now, note: "followers: " + String(e.message || e).slice(0, 120) });
    }
  }
  const alerts = mentors ? copyAlerts(rows, state, now, (c, x) => Number(roundPrice(x, hl.assets[c] ? hl.assets[c].szDecimals : 2)), watch.rows, (name) => mentorRiskPct(state, snap, stopFor, name)) : [];
  for (const a of alerts) report.push(a.text);
  const newTix = scan ? ticketAlerts(rankTickets(scan.items), snap.positions, state, now) : [], tixLater = AUTO && LIVE, tix = tixLater ? [] : newTix;
  for (const t of [...tix].reverse()) report.unshift(t.text);
  let tixDone = false;
  for (const t of exitNotes(acts, state, LIVE, now)) report.unshift(t);
  for (const t of fol.notes) report.push(t);
  for (const c of linkedNow) report.push(`${c.replace(/^xyz:/, "")}: matched to the ${matched[c]} ticket, so the server now manages it by the ${matched[c]} rules. Change it by hand to take it back.`);
  const twoL = fills ? twoLossWarning(fills, state, now) : null;
  if (twoL) report.unshift(twoL);
  for (const a of acts) {
    snap = await hl.snapshot();
    if (snap.posRead === false || !snap.ordersRead) {
      quiet.push(`${a.coin}: account not fully read, ${a.do} waits for the next run`);
      continue;
    }
    if (a.do === "note") {
      quiet.push(`${a.coin.replace(/^xyz:/, "")}: ${a.why} \u2192 left as is, ${a.yours ? "you manage this one" : "your call"}`);
      continue;
    }
    const p = snap.positions.find((x) => x.coin === a.coin);
    if (!p) continue;
    const side = p.szi > 0 ? "LONG" : "SHORT", opts = { dryRun: !LIVE }, dec = hl.asset(a.coin).szDecimals;
    try {
      let steps;
      if (a.do === "stop") {
        const price = Number(roundPrice(a.price, dec));
        if (!stopOnLosingSide(side, snap.mids[a.coin], price)) throw new Error(`stop ${price} is past the price now; skipped`);
        const cur = stopFor(a.coin);
        if (cur !== null && (side === "LONG" ? price <= cur : price >= cur)) throw new Error(`stop ${price} would not tighten ${cur}; skipped`);
        steps = await moveStop(hl, { coin: a.coin, newStop: price, snap }, opts);
      } else if (a.do === "follow") {
        const price = Number(roundPrice(a.price, dec));
        if (!stopOnLosingSide(side, snap.mids[a.coin], price)) throw new Error(`his stop ${price} is past the price now; skipped`);
        steps = [];
        if (a.trim > 0) {
          steps.push(...await reduceBy(hl, { coin: a.coin, units: a.trim, snap }, opts));
          if (LIVE) snap = await hl.snapshot();
        }
        steps.push(...await moveStop(hl, { coin: a.coin, newStop: price, snap }, opts));
        a.why = `${a.why}, yours followed`;
      } else if (a.do === "cut") steps = await reduceBy(hl, { coin: a.coin, units: a.units, snap }, opts);
      else if (a.do === "third") steps = await closeThird(hl, { coin: a.coin, price: null, snap }, opts);
      else if (a.do === "close") steps = await closeAll(hl, { coin: a.coin, snap }, opts);
      if (LIVE && (a.do === "cut" || a.do === "third")) state.acted[`${a.coin}:${a.do}`] = new Date(now).toISOString().slice(0, 10);
      (LIVE ? report : quiet).push(`${LIVE ? "" : "[dry] "}${a.coin.replace(/^xyz:/, "")}: ${a.why} \u2192 ${steps.map((s) => s.label).join(" / ")}`);
    } catch (e) {
      (LIVE ? report : quiet).push(`${a.coin.replace(/^xyz:/, "")}: ${a.why} \u2192 NOT DONE: ${String(e.message || e).slice(0, 160)}`);
    }
  }
  for (const x of staleCopyLimits(snap.orders, now)) {
    try {
      await cancelOrders(hl, { coin: x.coin, oids: x.oids }, { dryRun: !LIVE });
      (LIVE ? report : quiet).push(`${LIVE ? "" : "[dry] "}${x.coin.replace(/^xyz:/, "")}: copy limit didn't fill in 4 hours \u2192 cancelled`);
    } catch (e) {
      (LIVE ? report : quiet).push(`${x.coin.replace(/^xyz:/, "")}: copy limit cancel \u2192 NOT DONE: ${String(e.message || e).slice(0, 120)}`);
    }
  }
  for (const x of staleD20Limits(snap.orders, now)) {
    try {
      await cancelOrders(hl, { coin: x.coin, oids: x.oids }, { dryRun: !LIVE });
      (LIVE ? report : quiet).push(`${LIVE ? "" : "[dry] "}${x.coin}: daily breakout limit from an earlier close never filled \u2192 cancelled`);
    } catch (e) {
      (LIVE ? report : quiet).push(`${x.coin}: daily breakout limit cancel \u2192 NOT DONE: ${String(e.message || e).slice(0, 120)}`);
    }
  }
  if (AUTO && process.env.AUTO_COPY !== "0" && mentors && mentorsRead) {
    state.copied ||= {};
    state.peak = Math.max(state.peak || 0, snap.equity);
    const KILL = Number(process.env.KILL_DD || 35) / 100, killed = 1 - snap.equity / state.peak >= KILL, pre = LIVE ? "L:" : "D:";
    const placedBy = {};
    for (const r of rows.filter(copyable)) {
      const key2 = pre + copyKey(r);
      if (state.copied[key2]) continue;
      snap = await hl.snapshot();
      if (snap.posRead === false || !snap.ordersRead) {
        quiet.push("account not fully read: no new copies this run");
        break;
      }
      const coin = r.coin, label = `AUTO COPY ${r.who} ${coin.replace(/^xyz:/, "")} ${r.side}`;
      const say = (msg2, push) => {
        (push && LIVE ? report : quiet).push(`${LIVE ? "" : "[dry] "}${label}: ${msg2}`);
        state.copied[key2] = now;
      };
      if (snap.positions.some((p) => p.coin === coin)) {
        say("skipped, you already hold this coin");
        continue;
      }
      if (pausedCoin(coin)) {
        say("skipped, " + pausedCoin(coin));
        continue;
      }
      if (pendingEntry(snap.orders, coin)) {
        say("skipped, an entry order on this coin is already waiting");
        continue;
      }
      if (isBlackout(new Date(now))) {
        quiet.push(`${label}: waiting, no market orders 8:30 to 9:00 Calgary`);
        continue;
      }
      const m = MENTORS.find((x) => x.tag === r.tag);
      const usual = m ? usualShare(await hl.info({ type: "userFillsByTime", user: m.addr, startTime: now - 60 * DAY, aggregateByTime: true }).catch(() => []), r.acct) : null;
      const d = autoCopyPlan(r, { usual, agree: agreement(r, rows, watch.rows) });
      if (!d.go) {
        say("skipped, " + d.why);
        continue;
      }
      const bc = budgetCut(killed ? 1 : d.riskPct, mentorRiskPct(state, snap, stopFor, r.who) + (placedBy[r.who] || 0));
      if (!bc.go) {
        say("skipped, " + bc.why, true);
        continue;
      }
      if (bc.why) d.why += "; " + bc.why;
      const riskPct = bc.riskPct, dec = hl.asset(coin).szDecimals, stop = Number(roundPrice(r.rate.stop, dec));
      const heat = (snap.positions.reduce((t, p) => {
        const st = stopFor(p.coin);
        return t + (st === null ? Math.abs(p.pv) : Math.max(0, (p.szi > 0 ? p.entry - st : st - p.entry) * Math.abs(p.szi)));
      }, 0) + pendingRisk(snap.orders)) / snap.equity * 100;
      if (heat + riskPct > HEAT) {
        say(`skipped, total risk would be ${(heat + riskPct).toFixed(1)}% (cap ${HEAT}%)`, true);
        continue;
      }
      try {
        const p = plan(hl, { kind: "manual", coin, side: r.side, stop, price: null, riskPct, snap });
        if (p.tooSmall) throw new Error("too small at this account size");
        p.snap = snap;
        p.tag = "COPY";
        if (r.tp) p.target = Number(roundPrice(r.tp, dec));
        const steps = await placeManual(hl, p, { dryRun: !LIVE });
        placedBy[r.who] = (placedBy[r.who] || 0) + riskPct;
        say(`${p.units} at market, ${riskPct}% risk (${d.why}${killed ? ", kill switch: 1%" : ""}), stop ${p.stop}${p.target ? ", target " + p.target : ""} \u2192 ${steps.map((x) => x.label).join(" / ")}`, true);
      } catch (e) {
        say("NOT DONE: " + String(e.message || e).slice(0, 160), true);
      }
    }
    for (const k of Object.keys(state.copied)) if (now - state.copied[k] > 7 * DAY) delete state.copied[k];
  }
  if (AUTO && scan && fills) {
    state.entered ||= {};
    state.peak = Math.max(state.peak || 0, snap.equity);
    const dd = 1 - snap.equity / state.peak, KILL = Number(process.env.KILL_DD || 35) / 100;
    const riskPct = dd >= KILL ? 1 : RISK_DEFAULT;
    if (dd >= KILL && !state.killNoted) {
      report.push(`KILL SWITCH: ${Math.round(dd * 100)}% below the peak. Auto-entry now risks 1% until you type "manager reset".`);
      state.killNoted = true;
    }
    snap = await hl.snapshot();
    const fullRead = snap.posRead !== false && snap.ordersRead;
    if (!fullRead) quiet.push("account not fully read: no new entries this run");
    const openRiskPct = snap.positions.reduce((t, p) => {
      const st = stopFor(p.coin);
      const r = st === null ? Math.abs(p.pv) : Math.max(0, (p.szi > 0 ? p.entry - st : st - p.entry) * Math.abs(p.szi));
      return t + r;
    }, 0) / snap.equity * 100 + pendingRisk(snap.orders) / snap.equity * 100;
    const before = state.breakDay;
    const { entries, skipped } = fullRead ? pickEntries({ items: scan.items, positions: snap.positions, openRiskPct, fills, state, now, riskPct, orders: snap.orders }) : { entries: [], skipped: [] };
    for (const e of entries) {
      try {
        const p = plan(hl, { kind: e.sys === "BREAK" ? "break" : "d20", coin: e.coin, side: e.side, stop: Number(roundPrice(e.stop, hl.asset(e.coin).szDecimals)), price: e.price ? Number(roundPrice(e.price, hl.asset(e.coin).szDecimals)) : null, riskPct, snap });
        if (p.tooSmall) throw new Error("too small at this account size");
        p.snap = snap;
        const steps = e.sys === "BREAK" ? await placeBreak(hl, p, { dryRun: !LIVE }) : await placeD20(hl, p, { dryRun: !LIVE });
        if (LIVE) state.entered[e.id] = now;
        (LIVE ? report : quiet).push(`${LIVE ? "" : "[dry] "}ENTER ${e.sys} ${e.mkt} ${e.side} ${p.units} at ${riskPct}% risk, stop ${p.stop} \u2192 ${steps.map((x) => x.label).join(" / ")}`);
      } catch (err) {
        if (e.sys === "BREAK") state.breakDay = before;
        report.push(`ENTER ${e.sys} ${e.mkt} ${e.side} \u2192 NOT DONE: ${String(err.message || err).slice(0, 160)}`);
      }
    }
    if (!LIVE) state.breakDay = before;
    for (const k of Object.keys(state.entered)) if (now - state.entered[k] > 7 * DAY) delete state.entered[k];
    if (skipped.length) log(STATE, { now, skippedTickets: skipped });
    if (tixLater) {
      report.push(...ticketOutcome(newTix, scan.items, entries, skipped, state));
      tixDone = true;
    }
  }
  if (tixLater && !tixDone) for (const t of newTix) delete state.ticketed[t.key];
  try {
    snap = await hl.snapshot();
    if (snap.ordersRead && snap.posRead !== false) recordPositions(state, snap.positions, snap.orders, stopFor);
  } catch {
  }
  const calDay = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Edmonton" }).format(new Date(now));
  if (!state.dayActs || state.dayActs.day !== calDay) state.dayActs = { day: calDay, list: [] };
  if (LIVE) {
    for (const a of acts) if (a.do !== "note") state.dayActs.list.push(`${a.coin.replace(/^xyz:/, "")} ${a.do === "close" ? "closed" : a.do === "third" ? "third taken" : a.do === "cut" ? "cut" : "stop moved"}`);
  }
  const hourCal = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Edmonton", hour: "numeric", hourCycle: "h23" }).format(new Date(now)));
  if (hourCal >= 21 && state.summaryDay !== calDay && fills) {
    state.summaryDay = calDay;
    const heatPct = snap.positions.reduce((t, p) => {
      const st = stopFor(p.coin);
      return t + (st === null ? Math.abs(p.pv) : Math.max(0, (p.szi > 0 ? p.entry - st : st - p.entry) * Math.abs(p.szi)));
    }, 0) / snap.equity * 100;
    await tg(nightlySummary({ equity: snap.equity, prevEquity: state.summaryEq, heatPct, positions: snap.positions, day: dayTrades(fills, now), acts: state.dayActs.list }));
    state.summaryEq = snap.equity;
  }
  writeFileSync2(STATE, JSON.stringify(state, null, 1));
  if (existsSync2("./manager-error.json")) {
    try {
      const e = JSON.parse(readFileSync2("./manager-error.json", "utf8"));
      unlinkSync("./manager-error.json");
      if (e.alertedAt) await tg(`Trade manager is back to normal after about ${Math.max(1, Math.round((now - e.firstAt) / 6e4))} minutes.`);
    } catch {
    }
  }
  log(STATE, { now, live: LIVE, positions: snap.positions.length, recs: recs.map((r) => `${r.level} ${r.coin || "account"}: ${r.title}`), actions: report, notes: quiet });
  console.log(`${new Date(now).toISOString()} ${LIVE ? "LIVE" : "DRY RUN"} \xB7 ${snap.positions.length} positions \xB7 ${[...report, ...quiet].join(" | ") || "nothing to do"}`);
  const msg = report.join("\n"), pkey = pushKey(msg);
  if (report.length && (process.env.NTFY_TOPIC || process.env.BARK_KEY || process.env.TELEGRAM_CHAT) && (pkey !== state.lastPushKey || now - (state.lastPushAt || 0) > 6 * 36e5)) {
    const app = process.env.APP_URL || "https://jacobetwotwo-ai.github.io/onetap/", out1 = report.some((x) => x.startsWith("MENTOR OUT")), title = out1 ? "Mentor out" : tix.length ? "Scanner ticket" : alerts.length ? "Mentor copy" : "Trade manager", fresh = app + (app.includes("?") ? "&" : "?") + "t=" + now, click = out1 ? fresh + "#manage" : tix.length ? fresh + "#ticket" : alerts.length ? fresh + alerts[0].hash : fresh;
    if (process.env.NTFY_TOPIC) await fetch("https://ntfy.sh/" + process.env.NTFY_TOPIC, { method: "POST", body: msg, headers: { Title: title, Click: click, Priority: "high" }, signal: AbortSignal.timeout(1e4) }).catch(() => {
    });
    if (process.env.BARK_KEY) await fetch("https://api.day.app/" + process.env.BARK_KEY, {
      signal: AbortSignal.timeout(1e4),
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, body: msg, url: click, level: "timeSensitive", group: "trading", sound: "minuet" })
    }).catch(() => {
    });
    if (process.env.TELEGRAM_TOKEN && process.env.TELEGRAM_CHAT) await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_TOKEN}/sendMessage`, {
      signal: AbortSignal.timeout(1e4),
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: process.env.TELEGRAM_CHAT, text: `${title}
${msg}`, disable_web_page_preview: true, reply_markup: { inline_keyboard: [[{ text: out1 ? "Open Manage" : tix.length ? "Open the ticket" : alerts.length ? "Open the copy" : "Open the app", url: click }]] } })
    }).catch(() => {
    });
    state.lastPush = msg;
    state.lastPushKey = pkey;
    state.lastPushAt = now;
    writeFileSync2(STATE, JSON.stringify(state, null, 1));
  }
}
async function tgTo(chat, text, hash = "#manage") {
  if (!process.env.TELEGRAM_TOKEN || !chat) return;
  const app = process.env.APP_URL || "https://jacobetwotwo-ai.github.io/onetap/";
  await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_TOKEN}/sendMessage`, {
      signal: AbortSignal.timeout(1e4),
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chat, text, disable_web_page_preview: true, reply_markup: { inline_keyboard: [[{ text: "Open Manage", url: app + "?t=" + Date.now() + hash }]] } })
  }).catch(() => {
  });
}
async function followMain() {
  loadEnv();
  const [, , cmd, name, addr] = process.argv, f = "./followers.json", list = existsSync2(f) ? JSON.parse(readFileSync2(f, "utf8")) : [];
  if (cmd === "unfollow") {
    writeFileSync2(f, JSON.stringify(list.filter((x) => x.name !== name), null, 1));
    console.log(`Removed ${name}.`);
    return;
  }
  if (!name || !/^0x[0-9a-fA-F]{40}$/.test(addr || "")) {
    console.log("Use: node manager.mjs follow <name> <their Hyperliquid address>");
    return;
  }
  const u = await (await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_TOKEN}/getUpdates`)).json();
  const chats = (u.result || []).map((x) => (x.message || {}).chat).filter((c2) => c2 && c2.type === "private" && String(c2.id) !== String(process.env.TELEGRAM_CHAT));
  if (!chats.length) {
    console.log(`No new chat found. Ask ${name} to open the bot in Telegram, press Start and send any message, then run this again.`);
    return;
  }
  const c = chats[chats.length - 1];
  writeFileSync2(f, JSON.stringify([...list.filter((x) => x.name !== name), { name, addr, chat: String(c.id) }], null, 1));
  await tgTo(String(c.id), `Hi ${name}! You're set up. When a mentor closes a trade you copied in the app, you'll get a message here so you can close yours on time. Nothing else is sent, and nothing is ever traded for you.`, "#manage");
  console.log(`Added ${name} (Telegram: ${c.first_name || "chat"}). A welcome message was sent.`);
}
async function tg(text) {
  if (!process.env.TELEGRAM_TOKEN || !process.env.TELEGRAM_CHAT) return;
  const app = process.env.APP_URL || "https://jacobetwotwo-ai.github.io/onetap/";
  await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_TOKEN}/sendMessage`, {
      signal: AbortSignal.timeout(1e4),
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: process.env.TELEGRAM_CHAT, text, disable_web_page_preview: true, reply_markup: { inline_keyboard: [[{ text: "Open the app", url: app + "?t=" + Date.now() + "#ticket" }]] } })
  }).catch(() => {
  });
}
function plainError(msg) {
  const m = /\/(?:info|exchange) (\d{3})/.exec(msg || ""), code = m ? m[1] : null;
  if (code && code[0] === "5" || /<!doctype|<html|timeout|timed out|ETIMEDOUT|ECONNRESET|ENOTFOUND|fetch failed|aborted/i.test(msg || "")) return { hl: true, text: `Hyperliquid isn't answering${code ? ` (error ${code})` : ""}. That's on their side, not yours.` };
  if (code === "429") return { hl: true, text: "Hyperliquid is limiting how often the server can read. That's on their side." };
  return { hl: false, text: String(msg || "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").slice(0, 160) };
}
async function errorAlert(msg) {
  try {
    loadEnv();
    const f = "./manager-error.json", now = Date.now(), p = plainError(msg), k = p.text.replace(/[0-9.]+/g, "#").slice(0, 120);
    const e = existsSync2(f) ? JSON.parse(readFileSync2(f, "utf8")) : {};
    e.fails = (e.fails || 0) + 1;
    e.firstAt ||= now;
    const due = (!p.hl || e.fails >= 3) && !(e.alertedAt && e.k === k && now - e.alertedAt < 6 * 36e5);
    if (due) {
      e.k = k;
      e.alertedAt = now;
    }
    writeFileSync2(f, JSON.stringify(e));
    if (due) await tg(`Trade manager: ${p.text}
Nothing is done while it lasts. Your stops sit on Hyperliquid, so they still protect you. It retries every minute and tells you when it's back.`);
  } catch {
  }
}
async function auditMain() {
  loadEnv();
  const STATE = process.env.STATE_FILE || "./manager-state.json", state = existsSync2(STATE) ? JSON.parse(readFileSync2(STATE, "utf8")) : {};
  console.log(await runAudit({ state, tell: tg }));
}
function log(stateFile, entry) {
  const f = stateFile.replace(/\.json$/, "") + "-log.jsonl";
  try {
    appendFileSync(f, JSON.stringify(entry) + "\n");
    if (statSync2(f).size > 8e6) writeFileSync2(f, readFileSync2(f, "utf8").split("\n").slice(-15e3).join("\n"));
  } catch {
  }
}
if (/manager\.m?js$/.test(process.argv[1] || "") && process.argv[2] === "newkey") {
  const { randomBytes: randomBytes2 } = await import("node:crypto");
  const { addressOf: addressOf2 } = await Promise.resolve().then(() => (init_sign(), sign_exports));
  const k = randomBytes2(32).toString("hex");
  writeFileSync2(process.env.KEY_OUT || "./agent-key", "0x" + k, { mode: 384 });
  console.log(addressOf2("0x" + k));
  process.exit(0);
}
if (/manager\.m?js$/.test(process.argv[1] || "") && process.argv[2] === "reset") {
  const f = process.env.STATE_FILE || "./manager-state.json";
  if (existsSync2(f)) {
    const s = JSON.parse(readFileSync2(f, "utf8"));
    delete s.peak;
    delete s.killNoted;
    writeFileSync2(f, JSON.stringify(s, null, 1));
  }
  console.log("Peak reset. Auto-entry back to normal risk.");
  process.exit(0);
}
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("manager.mjs")) (process.argv[2] === "audit" ? auditMain() : /^(un)?follow$/.test(process.argv[2] || "") ? followMain() : main()).catch(async (e) => {
  console.error("manager error:", e.message || e);
  await errorAlert(String(e.message || e));
  process.exit(1);
});
function pushKey(msg) {
  return String(msg || "").replace(/[-+]?\$?\d[\d,]*(\.\d+)?%?/g, "#");
}
function ticketAlerts(items, positions, state, now = Date.now()) {
  state.ticketed ||= {};
  const out = [], held = new Set((positions || []).map((p) => p.coin));
  const n = (x) => x == null ? "?" : Number(x.toPrecision(5));
  for (const x of items || []) {
    if (x.kind !== "ticket") continue;
    const key = `${x.sys}:${x.mkt}:${x.side}:${x.bT || x.closeAt || ""}`;
    if (state.ticketed[key] || held.has(MARKETS[x.mkt] || x.mkt)) continue;
    if (x.sys === "D20" && d20Count(positions || [], x.side) >= D20_SAME_DIR) continue;
    state.ticketed[key] = now;
    out.push({ key, text: x.sys === "BREAK" ? `TICKET: BREAK ${x.mkt} ${x.side}${x.late ? " (confirmed a candle ago)" : ""}. Market order now, stop ${n(x.S)}. Tap to place at ${RISK_DEFAULT}% risk. Good for about an hour.` : `TICKET: D20 ${x.mkt} ${x.side}. Limit ${n(x.P)}, stop ${n(x.S)}, no target: hold to the 14-day exit. Tap to place at ${RISK_DEFAULT}% risk.` });
  }
  for (const k of Object.keys(state.ticketed)) if (now - state.ticketed[k] > 7 * 864e5) delete state.ticketed[k];
  return out;
}
export {
  dayTrades,
  decide2 as decide,
  exitNotes,
  followStops,
  followerAlerts,
  nightlySummary,
  openTime,
  pendingEntry,
  pendingRisk,
  pickEntries,
  plainError,
  pushKey,
  recordPositions,
  staleCopyLimits,
  staleD20Limits,
  d20Waiting,
  ticketAlerts,
  rankTickets,
  orbPass,
  orbSignal,
  ORB,
  ticketOutcome,
  ticketMatch,
  trackCopies,
  trackDisc,
  trackHands,
  twoLossWarning
};
/*! Bundled license information:

@noble/secp256k1/index.js:
  (*! noble-secp256k1 - MIT License (c) 2019 Paul Miller (paulmillr.com) *)
*/
