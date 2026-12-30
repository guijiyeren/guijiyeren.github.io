/* EdgeOne Pages Edge Function: /api/studio/admin
 * 硅基野人软件用户管理、分键无冲突会员与风控治理、三档动态改价、订单与退款对账后台接口（V3.5.0 架构级根治版）
 *
 * 物理分键零覆盖设计（全键严格 [A-Za-z0-9_]+，2 参数 kv.put）：
 *   - studio_ban_<phone>                : 封禁状态（仅 ban/unban 写，支付绝不触碰）
 *   - studio_rev_<phone>                : 会话版本/清空设备/设备上限（仅治理写，支付绝不触碰）
 *   - studio_note_<phone>               : 备注（仅改备注写，绝不触碰封禁/会员/订单）
 *   - studio_admvip_<phone>_<eventId>   : 不可变后台开通/撤销会员事件日志（与支付 studio_ent_<phone>_<orderId> 物理隔离！）
 *   - studio_ord_<orderId>              : 订单档案（独立前缀，绝不与 studio_ent_ / studio_ref_ 争分页额度！）
 *   - studio_ref_<orderId>              : 独立待退款队列（永远直接列出，绝不被 3000+ 正常订单挤出！）
 */

const ALLOWED_VIP_DAYS = new Set([0, 7, 30, 90, 180, 365, 730]);
import { getStore } from "@edgeone/pages-blob";

const EMPTY_SHA256 = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
const ALIYUN_HOST = "dypnsapi.aliyuncs.com";
const ALIYUN_VERSION = "2017-05-25";
const DEFAULT_SMS_SIGN = "恒创联众";
const DEFAULT_SMS_TEMPLATE = "100001";
const DEFAULT_SMS_PARAM = '{"code":"##code##","min":"5"}';

async function fetchBodyWithTimeout(url, init = {}, timeoutMs = 10000, mode = "text") {
  const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const tid = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch {} }, timeoutMs) : null;
  try {
    const opts = { ...init };
    if (ctrl) opts.signal = ctrl.signal;
    const resp = await fetch(url, opts);
    if (mode === "json") {
      const data = await resp.json().catch((err) => { if (ctrl?.signal?.aborted) throw err; return null; });
      return { ok: resp.ok, status: resp.status, data };
    }
    const text = await resp.text().catch((err) => { if (ctrl?.signal?.aborted) throw err; return ""; });
    return { ok: resp.ok, status: resp.status, text };
  } finally {
    if (tid !== null) clearTimeout(tid);
  }
}

async function sha256Hex(str) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(str)));
  return bytesToHex(new Uint8Array(digest));
}

async function hmacSha256Hex(secret, msg) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(String(secret)), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(String(msg)));
  return bytesToHex(new Uint8Array(sig));
}

function percentEncode(str) {
  if (str === null || str === undefined) return "";
  return encodeURIComponent(String(str))
    .replace(/[!*'()]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase())
    .replace(/\+/g, "%20")
    .replace(/%7E/g, "~");
}

function buildCanonicalQuery(params) {
  return Object.keys(params || {})
    .filter((k) => params[k] !== undefined && params[k] !== null && params[k] !== "")
    .sort()
    .map((k) => `${percentEncode(k)}=${percentEncode(params[k])}`)
    .join("&");
}

async function callAliyunDypnsapiAdmin(env, action, params) {
  const akId = String(env?.ALIYUN_ACCESS_KEY_ID || "").trim();
  const akSecret = String(env?.ALIYUN_ACCESS_KEY_SECRET || "").trim();
  const canonicalQuery = buildCanonicalQuery(params);
  const xAcsDate = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const nonce = randomHex(16);

  const signHeaders = {
    host: ALIYUN_HOST,
    "x-acs-action": action,
    "x-acs-content-sha256": EMPTY_SHA256,
    "x-acs-date": xAcsDate,
    "x-acs-signature-nonce": nonce,
    "x-acs-version": ALIYUN_VERSION,
  };
  const sortedKeys = Object.keys(signHeaders).sort();
  const canonicalHeaders = sortedKeys.map((k) => `${k}:${signHeaders[k]}\n`).join("");
  const signedHeaders = sortedKeys.join(";");
  const canonicalRequest = ["POST", "/", canonicalQuery, canonicalHeaders, signedHeaders, EMPTY_SHA256].join("\n");

  const hashedCanonical = await sha256Hex(canonicalRequest);
  const stringToSign = `ACS3-HMAC-SHA256\n${hashedCanonical}`;
  const signature = await hmacSha256Hex(akSecret, stringToSign);
  const authorization = `ACS3-HMAC-SHA256 Credential=${akId},SignedHeaders=${signedHeaders},Signature=${signature}`;

  const url = `https://${ALIYUN_HOST}/?${canonicalQuery}`;
  const resp = await fetchBodyWithTimeout(url, {
    method: "POST",
    headers: {
      "x-acs-action": action,
      "x-acs-version": ALIYUN_VERSION,
      "x-acs-date": xAcsDate,
      "x-acs-signature-nonce": nonce,
      "x-acs-content-sha256": EMPTY_SHA256,
      Authorization: authorization,
      Accept: "application/json",
    },
  }, 10000, "text");
  const rawText = resp.text || "";
  let parsed = null;
  try { parsed = rawText ? JSON.parse(rawText) : null; } catch { parsed = null; }
  return {
    httpStatus: resp.status,
    data: parsed,
    rawPreview: sanitizeText(rawText, 300),
    malformed: !parsed || typeof parsed !== "object" || Array.isArray(parsed),
  };
}

const DEFAULT_STUDIO_PLANS = [
  { id: "studio_m1", name: "月卡专业会员", priceCny: 59, days: 30, badge: "灵活体验", enabled: false },
  { id: "studio_q1", name: "季卡专业会员", priceCny: 149, days: 90, badge: "立省优惠", enabled: false },
  { id: "studio_y1", name: "硅基野人 VIP 实战会员（年卡）", priceCny: 299, days: 365, badge: "创始早鸟 · 三端通用", enabled: true },
];

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function equalLengthCompare(a, b) {
  const sa = String(a || "");
  const sb = String(b || "");
  if (!sa || !sb || sa.length !== sb.length) return false;
  let diff = 0;
  for (let i = 0; i < sa.length; i++) diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  return diff === 0;
}

function sanitizeText(raw, maxLen = 200) {
  return String(raw || "").replace(/[\x00-\x1f\x7f<>]/g, "").trim().slice(0, maxLen);
}

function normalizePhone(raw) {
  let s = String(raw || "").replace(/[\s\-()]/g, "");
  if (s.startsWith("+86")) s = s.slice(3);
  return /^1[3-9]\d{9}$/.test(s) ? s : "";
}

function maskPhone(p) {
  return p && p.length === 11 ? `${p.slice(0, 3)}****${p.slice(7)}` : "";
}

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function randomHex(n = 4) {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  return bytesToHex(b);
}

function b64urlEncode(strOrBytes) {
  const bytes = typeof strOrBytes === "string" ? new TextEncoder().encode(strOrBytes) : strOrBytes;
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function b64urlDecodeToStr(b64u) {
  const pad = b64u.length % 4 ? "=".repeat(4 - (b64u.length % 4)) : "";
  const bin = atob(String(b64u || "").replace(/-/g, "+").replace(/_/g, "/") + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

async function hmacSha256B64u(secret, msg) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(String(secret)), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(String(msg)));
  return b64urlEncode(new Uint8Array(sig));
}

function md5Hex(str) {
  const bytes = new TextEncoder().encode(str);
  const k = new Uint32Array([
    0xd76aa478, 0xe8c7b756, 0x242070db, 0xc1bdceee, 0xf57c0faf, 0x4787c62a, 0xa8304613, 0xfd469501,
    0x698098d8, 0x8b44f7af, 0xffff5bb1, 0x895cd7be, 0x6b901122, 0xfd987193, 0xa679438e, 0x49b40821,
    0xf61e2562, 0xc040b340, 0x265e5a51, 0xe9b6c7aa, 0xd62f105d, 0x02441453, 0xd8a1e681, 0xe7d3fbc8,
    0x21e1cde6, 0xc33707d6, 0xf4d50d87, 0x455a14ed, 0xa9e3e905, 0xfcefa3f8, 0x676f02d9, 0x8d2a4c8a,
    0xfffa3942, 0x8771f681, 0x6d9d6122, 0xfde5380c, 0xa4beea44, 0x4bdecfa9, 0xf6bb4b60, 0xbebfbc70,
    0x289b7ec6, 0xeaa127fa, 0xd4ef3085, 0x04881d05, 0xd9d4d039, 0xe6db99e5, 0x1fa27cf8, 0xc4ac5665,
    0xf4292244, 0x432aff97, 0xab9423a7, 0xfc93a039, 0x655b59c3, 0x8f0ccc92, 0xffeff47d, 0x85845dd1,
    0x6fa87e4f, 0xfe2ce6e0, 0xa3014314, 0x4e0811a1, 0xf7537e82, 0xbd3af235, 0x2ad7d2bb, 0xeb86d391,
  ]);
  const s = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
  ];
  const bitLen = bytes.length * 8;
  const padLen = ((56 - ((bytes.length + 1) % 64)) + 64) % 64;
  const buf = new Uint8Array(bytes.length + 1 + padLen + 8);
  buf.set(bytes);
  buf[bytes.length] = 0x80;
  const dv = new DataView(buf.buffer);
  dv.setUint32(buf.length - 8, bitLen >>> 0, true);
  dv.setUint32(buf.length - 4, Math.floor(bitLen / 0x100000000), true);
  let a0 = 0x67452301; let b0 = 0xefcdab89; let c0 = 0x98badcfe; let d0 = 0x10325476;
  for (let off = 0; off < buf.length; off += 64) {
    let A = a0; let B = b0; let C = c0; let D = d0;
    for (let i = 0; i < 64; i++) {
      let F; let g;
      if (i < 16) { F = (B & C) | ((~B) & D); g = i; }
      else if (i < 32) { F = (D & B) | ((~D) & C); g = (5 * i + 1) % 16; }
      else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
      else { F = C ^ (B | (~D)); g = (7 * i) % 16; }
      F = (F + A + k[i] + dv.getUint32(off + g * 4, true)) >>> 0;
      A = D; D = C; C = B;
      B = (B + ((F << s[i]) | (F >>> (32 - s[i])))) >>> 0;
    }
    a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0; c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
  }
  const res = new Uint8Array(16);
  const rdv = new DataView(res.buffer);
  rdv.setUint32(0, a0, true); rdv.setUint32(4, b0, true); rdv.setUint32(8, c0, true); rdv.setUint32(12, d0, true);
  return bytesToHex(res);
}

function lantuSign(params, mchKey) {
  const keys = Object.keys(params)
    .filter((k) => k !== "sign" && params[k] !== undefined && params[k] !== null && String(params[k]) !== "")
    .sort();
  return md5Hex(keys.map((k) => `${k}=${params[k]}`).join("&") + `&key=${mchKey}`).toUpperCase();
}

async function signAdminSession(serverToken, remember) {
  const ttlMs = remember ? 90 * 86400 * 1000 : 8 * 3600 * 1000;
  const payloadB64 = b64urlEncode(JSON.stringify({ role: "admin", iat: Date.now(), exp: Date.now() + ttlMs }));
  const sig = await hmacSha256B64u(serverToken, `GYRA-ADMIN-V1|${payloadB64}`);
  return `GYRA1.${payloadB64}.${sig}`;
}

async function verifyAdminAuth(request, body, serverToken) {
  const authH = String(request.headers.get("authorization") || "").trim();
  const tok = authH.toLowerCase().startsWith("bearer ") ? authH.slice(7).trim() : String(body?.adminSession || "").trim();
  if (tok && tok.startsWith("GYRA1.")) {
    const parts = tok.split(".");
    if (parts.length === 3) {
      const expected = await hmacSha256B64u(serverToken, `GYRA-ADMIN-V1|${parts[1]}`);
      if (equalLengthCompare(expected, parts[2])) {
        try {
          const obj = JSON.parse(b64urlDecodeToStr(parts[1]));
          if (obj?.role === "admin" && Number.isFinite(Number(obj.exp)) && Date.now() <= Number(obj.exp)) return true;
        } catch {}
      }
    }
    return false;
  }
  const rawPass = request.headers.get("x-admin-token") || body?.adminToken || "";
  return equalLengthCompare(rawPass, serverToken);
}

function bjDay(nowMs = Date.now()) {
  const d = new Date(nowMs + 8 * 3600 * 1000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return { dayKey: `${y}${m}${day}`, pretty: `${y}-${m}-${day} ${hh}:${mm}`, isoDate: `${y}-${m}-${day}` };
}

let _cachedBlobKv = null;
function resolveBlobKvFallback() {
  if (_cachedBlobKv) return _cachedBlobKv;
  try {
    const store = getStore({ name: "studio-kv", consistency: "strong" });
    const MAX_CONCURRENCY = 3;
    const MAX_QUEUE = 120;
    const OP_TIMEOUT_MS = 8000;
    const NON_RETRY_CODES = new Set(["QUOTA_EXCEEDED", "INVALID_KEY", "INVALID_STORE_NAME", "MISSING_ENVIRONMENT", "CREDENTIAL_ERROR", "MISSING_PROJECT_ID"]);
    let active = 0;
    const queue = [];
    const runLimited = (fn) => new Promise((resolve, reject) => {
      if (queue.length >= MAX_QUEUE) return reject(new Error("blob_queue_full"));
      const exec = () => {
        active++;
        let tm;
        const raced = Promise.race([
          Promise.resolve().then(fn),
          new Promise((_, rej) => { tm = setTimeout(() => rej(new Error("blob_op_timeout")), OP_TIMEOUT_MS); }),
        ]);
        raced
          .then(resolve, reject)
          .finally(() => {
            clearTimeout(tm);
            active--;
            if (queue.length > 0 && active < MAX_CONCURRENCY) {
              const next = queue.shift();
              next();
            }
          });
      };
      if (active < MAX_CONCURRENCY) exec();
      else queue.push(exec);
    });
    const retryRead = async (fn) => {
      try {
        return await runLimited(fn);
      } catch (e) {
        const sc = Number(e?.statusCode || 0);
        if (NON_RETRY_CODES.has(String(e?.code || "")) || (sc >= 400 && sc < 500 && sc !== 429 && sc !== 408)) throw e;
        await new Promise((r) => setTimeout(r, 250 + Math.floor(Math.random() * 150)));
        return await runLimited(fn);
      }
    };
    _cachedBlobKv = {
      async get(key) {
        return await retryRead(() => store.get(String(key), { type: "text", consistency: "strong" }));
      },
      async put(key, val) {
        await runLimited(() => store.set(String(key), String(val), { cacheControl: "no-store" }));
      },
      async delete(key) {
        await runLimited(() => store.delete(String(key)));
      },
      async list(opts = {}) {
        const res = await retryRead(() => store.list({
          prefix: opts.prefix || "",
          limit: opts.limit || 1000,
          cursor: opts.cursor || undefined,
          paginate: false,
          consistency: "strong",
        }));
        const blobs = Array.isArray(res?.blobs) ? res.blobs : [];
        return {
          keys: blobs.map((b) => ({ name: b.key, key: b.key })),
          cursor: res?.cursor || "",
          list_complete: !res?.cursor,
        };
      },
    };
    return _cachedBlobKv;
  } catch {
    return null;
  }
}

function resolveStudioKv(env) {
  for (const name of ["STUDIO_KV", "WIKI_KV"]) {
    if (env && env[name] && typeof env[name].get === "function") return env[name];
    if (typeof globalThis !== "undefined" && globalThis[name] && typeof globalThis[name].get === "function") return globalThis[name];
  }
  try { if (typeof STUDIO_KV !== "undefined" && STUDIO_KV && typeof STUDIO_KV.get === "function") return STUDIO_KV; } catch {}
  try { if (typeof WIKI_KV !== "undefined" && WIKI_KV && typeof WIKI_KV.get === "function") return WIKI_KV; } catch {}
  return resolveBlobKvFallback();
}

async function kvGetObjStrict(kv, key) {
  try {
    const raw = await kv.get(key);
    if (raw === null || raw === undefined) return { ok: true, found: false, value: null };
    let parsed;
    try { parsed = JSON.parse(raw); }
    catch { return { ok: false, corrupt: true, error: "storage_corrupt" }; }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: false, corrupt: true, error: "storage_invalid_type" };
    }
    return { ok: true, found: true, value: parsed };
  } catch (e) {
    return { ok: false, unavailable: true, error: e?.message || "storage_unavailable" };
  }
}

async function kvPutStrict(kv, key, obj) {
  try {
    await kv.put(key, JSON.stringify(obj));
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e?.message || "storage_write_failed" };
  }
}

function readExpiringInt(rec) {
  if (!rec || typeof rec !== "object") return 0;
  const exp = Number(rec.exp || 0);
  if (exp > 0 && Date.now() >= exp) return 0;
  const n = Number(rec.v || 0);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

function stripPemKey(raw) {
  return String(raw || "")
    .replace(/-----BEGIN [A-Z0-9 ]+-----/g, "")
    .replace(/-----END [A-Z0-9 ]+-----/g, "")
    .replace(/\s+/g, "")
    .trim();
}

function base64ToUint8(b64) {
  const clean = stripPemKey(b64);
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function uint8ToBase64(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let bin = "";
  for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
  return btoa(bin);
}

function bjTimestampFull(nowMs = Date.now()) {
  const bj = new Date(nowMs + 8 * 3600 * 1000);
  const y = bj.getUTCFullYear();
  const m = String(bj.getUTCMonth() + 1).padStart(2, "0");
  const d = String(bj.getUTCDate()).padStart(2, "0");
  const h = String(bj.getUTCHours()).padStart(2, "0");
  const mi = String(bj.getUTCMinutes()).padStart(2, "0");
  const sec = String(bj.getUTCSeconds()).padStart(2, "0");
  return `${y}-${m}-${d} ${h}:${mi}:${sec}`;
}

function extractTopLevelAlipayResponseStrict(rawText, keyName) {
  const s = String(rawText || "");
  let i = 0;
  const skipWs = () => { while (i < s.length && /\s/.test(s[i])) i++; };
  const readJsonString = () => {
    if (s[i] !== "\"") return null;
    const start = i;
    i++;
    while (i < s.length) {
      const ch = s[i];
      if (ch === "\\") { i += 2; continue; }
      if (ch === "\"") {
        const raw = s.slice(start, i + 1);
        i++;
        try { return JSON.parse(raw); } catch { return null; }
      }
      i++;
    }
    return null;
  };
  const readRawValue = () => {
    skipWs();
    if (i >= s.length) return null;
    const start = i;
    const ch = s[i];
    if (ch === "{" || ch === "[") {
      const open = ch;
      const close = ch === "{" ? "}" : "]";
      let depth = 0;
      let inStr = false;
      let esc = false;
      for (; i < s.length; i++) {
        const c = s[i];
        if (inStr) {
          if (esc) { esc = false; continue; }
          if (c === "\\") { esc = true; continue; }
          if (c === "\"") inStr = false;
        } else {
          if (c === "\"") inStr = true;
          else if (c === open) depth++;
          else if (c === close) {
            depth--;
            if (depth === 0) { i++; return s.slice(start, i); }
          }
        }
      }
      return null;
    }
    if (ch === "\"") {
      const val = readJsonString();
      return val === null ? null : s.slice(start, i);
    }
    while (i < s.length && !/[,}\s]/.test(s[i])) i++;
    return s.slice(start, i);
  };
  skipWs();
  if (s[i] !== "{") return null;
  i++;
  let nodeSlice = "";
  let nodeCount = 0;
  let signVal = "";
  let signCount = 0;
  skipWs();
  while (i < s.length && s[i] !== "}") {
    const key = readJsonString();
    if (key === null) return null;
    skipWs();
    if (s[i] !== ":") return null;
    i++;
    const rawVal = readRawValue();
    if (rawVal === null) return null;
    if (key === keyName) {
      nodeCount++;
      if (rawVal.startsWith("{")) nodeSlice = rawVal;
    } else if (key === "sign") {
      signCount++;
      try {
        const parsedSign = JSON.parse(rawVal);
        if (typeof parsedSign === "string") signVal = parsedSign.trim();
      } catch { return null; }
    }
    skipWs();
    if (s[i] === ",") { i++; skipWs(); continue; }
    if (s[i] === "}") break;
    return null;
  }
  if (s[i] !== "}") return null;
  i++;
  skipWs();
  if (i !== s.length) return null;
  if (nodeCount !== 1 || signCount !== 1 || !nodeSlice || !signVal) return null;
  return { rawSlice: nodeSlice, sign: signVal };
}

async function queryAlipayTradeAdmin(alipayCfg, orderId) {
  const params = {
    app_id: alipayCfg.appId,
    method: "alipay.trade.query",
    format: "JSON",
    charset: "utf-8",
    sign_type: "RSA2",
    timestamp: bjTimestampFull(Date.now()),
    version: "1.0",
    biz_content: JSON.stringify({ out_trade_no: orderId }),
  };
  const signContent = Object.keys(params)
    .filter((k) => params[k] !== undefined && params[k] !== null && String(params[k]) !== "")
    .sort((a, b) => (a < b ? -1 : (a > b ? 1 : 0)))
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  const privKey = await crypto.subtle.importKey(
    "pkcs8",
    base64ToUint8(alipayCfg.privateKey),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sigBuf = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", privKey, new TextEncoder().encode(signContent));
  const sign = uint8ToBase64(new Uint8Array(sigBuf));
  const resp = await fetchBodyWithTimeout("https://openapi.alipay.com/gateway.do", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded;charset=utf-8" },
    body: new URLSearchParams({ ...params, sign }).toString(),
  }, 8000, "text");
  if (!resp.ok || !resp.text) return { ok: false, error: "连接支付宝查单接口失败" };
  const extracted = extractTopLevelAlipayResponseStrict(resp.text, "alipay_trade_query_response");
  if (!extracted) return { ok: false, error: "支付宝查单未返回唯一签名节点" };
  const pubKey = await crypto.subtle.importKey(
    "spki",
    base64ToUint8(alipayCfg.publicKey),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"]
  );
  const sigBytes = base64ToUint8(extracted.sign);
  let verified = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", pubKey, sigBytes, new TextEncoder().encode(extracted.rawSlice));
  if (!verified && extracted.rawSlice.includes("\\/")) {
    verified = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", pubKey, sigBytes, new TextEncoder().encode(extracted.rawSlice.replace(/\\\//g, "/")));
  }
  if (!verified) return { ok: false, error: "支付宝查单回执验签失败" };
  let node = null;
  try { node = JSON.parse(extracted.rawSlice); } catch { return { ok: false, error: "支付宝查单节点 JSON 损坏" }; }
  if (!node || typeof node !== "object" || Array.isArray(node)) return { ok: false, error: "支付宝查单节点格式异常" };
  return { ok: true, node };
}

let _adminAlipayKeyCache = "";
let _adminAlipayKeyOk = false;
async function getLantuChannels(env) {
  const alipayAppId = String(env?.ALIPAY_APP_ID || "").trim();
  const alipayPrivateKey = stripPemKey(env?.ALIPAY_PRIVATE_KEY || `${env?.ALIPAY_PRIVATE_KEY_P1 || ""}${env?.ALIPAY_PRIVATE_KEY_P2 || ""}`);
  const alipayPublicKey = stripPemKey(env?.ALIPAY_PUBLIC_KEY || "");
  const candAlipay = (/^\d{14,24}$/.test(alipayAppId) && alipayPrivateKey.length >= 200 && alipayPublicKey.length >= 200)
    ? { appId: alipayAppId, privateKey: alipayPrivateKey, publicKey: alipayPublicKey }
    : null;
  let hasAlipayOfficial = false;
  if (candAlipay) {
    const ck = `${alipayAppId}|${alipayPrivateKey.slice(0, 24)}|${alipayPrivateKey.length}|${alipayPublicKey.slice(0, 24)}|${alipayPublicKey.length}`;
    if (ck === _adminAlipayKeyCache) hasAlipayOfficial = _adminAlipayKeyOk;
    else {
      try {
        await Promise.all([
          crypto.subtle.importKey("pkcs8", base64ToUint8(alipayPrivateKey), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]),
          crypto.subtle.importKey("spki", base64ToUint8(alipayPublicKey), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]),
        ]);
        hasAlipayOfficial = true;
      } catch {
        hasAlipayOfficial = false;
      }
      _adminAlipayKeyCache = ck;
      _adminAlipayKeyOk = hasAlipayOfficial;
    }
  }

  const isLantuLegacy = String(env?.PAY_PROVIDER || "").trim().toLowerCase() === "lantu";
  const wxMchId = String(env?.LANTU_WX_MCH_ID || (isLantuLegacy ? env?.PAY_APP_ID : "") || "").trim();
  const wxKey = String(env?.LANTU_WX_KEY || (isLantuLegacy ? env?.PAY_SECRET : "") || "").trim();
  const aliMchId = String(env?.LANTU_ALI_MCH_ID || "").trim();
  const aliKey = String(env?.LANTU_ALI_KEY || "").trim();
  const channels = [];
  if (hasAlipayOfficial) channels.push("alipay");
  if (wxMchId && wxKey) channels.push("wechat");
  if (!hasAlipayOfficial && aliMchId && aliKey) channels.push("alipay");
  return {
    alipayOfficial: hasAlipayOfficial ? candAlipay : null,
    hasAlipayOfficial,
    wxMchId,
    wxKey,
    aliMchId,
    aliKey,
    hasWx: Boolean(wxMchId && wxKey),
    hasAli: Boolean(hasAlipayOfficial || (aliMchId && aliKey)),
    channels,
    configured: channels.length > 0,
  };
}

function normalizePlansConfig(rawList) {
  if (!Array.isArray(rawList)) return DEFAULT_STUDIO_PLANS.map((d) => ({ ...d, enabled: false, corrupt: true }));
  return DEFAULT_STUDIO_PLANS.map((def) => {
    const item = rawList.find((x) => x && typeof x === "object" && String(x.id || "").trim() === def.id);
    if (!item) return { ...def, enabled: false, corrupt: true };
    const rawPrice = item.priceCny;
    const rawDays = item.days;
    const priceCny = typeof rawPrice === "number" ? Math.round(rawPrice * 100) / 100 : NaN;
    if (typeof rawPrice !== "number" || !Number.isFinite(rawPrice) || !Number.isFinite(priceCny) || priceCny < 1 || priceCny > 99999 || typeof rawDays !== "number" || !Number.isInteger(rawDays) || rawDays < 1 || rawDays > 3650 || typeof item.enabled !== "boolean") {
      return { ...def, enabled: false, corrupt: true };
    }
    return {
      id: def.id,
      name: sanitizeText(item.name || "", 24) || def.name,
      priceCny,
      days: rawDays,
      badge: sanitizeText(item.badge ?? "", 16),
      enabled: item.enabled === true,
    };
  });
}

async function listKeysByPrefix(kv, prefix, maxPages = 80) {
  if (typeof kv.list !== "function") return { ok: true, keys: [], truncated: false };
  const keys = [];
  let cursor = undefined;
  let truncated = false;
  try {
    for (let page = 0; page < maxPages; page++) {
      // P2-01: 严格遵守腾讯云 EdgeOne 原生 KV 单页上限 256，兼容 complete / list_complete 结束标志
      const res = await kv.list({ prefix, limit: 256, ...(cursor ? { cursor } : {}) });
      const items = Array.isArray(res?.keys) ? res.keys : [];
      for (const it of items) {
        const name = String(it?.name || it?.key || it || "");
        if (name.startsWith(prefix)) keys.push(name);
      }
      if (!res?.cursor || res?.list_complete === true || res?.complete === true) break;
      if (res.cursor === cursor) { truncated = true; break; }
      cursor = res.cursor;
      if (page === maxPages - 1) truncated = true;
    }
    return { ok: true, keys, truncated };
  } catch (e) {
    return { ok: false, error: e?.message || "kv_list_failed", keys: [], truncated: false };
  }
}

async function listPrefixValuesStrict(kv, prefix, maxPages = 20) {
  const kr = await listKeysByPrefix(kv, prefix, maxPages);
  if (!kr.ok) return { ok: false, error: kr.error, items: [], truncated: false };
  const items = [];
  for (let i = 0; i < kr.keys.length; i += 50) {
    const rows = await Promise.all(kr.keys.slice(i, i + 50).map((k) => kvGetObjStrict(kv, k)));
    for (const r of rows) {
      if (!r.ok) return { ok: false, error: r.error, items: [], truncated: kr.truncated };
      if (r.found && r.value) items.push(r.value);
    }
  }
  return { ok: true, items, truncated: kr.truncated };
}

function extractPhoneFromKey(name, prefix) {
  if (!name.startsWith(prefix)) return "";
  const rest = name.slice(prefix.length);
  const firstSeg = rest.split("_")[0];
  return normalizePhone(firstSeg);
}

// P1-R2-07 + Pages Blob 降放大：预列举所有稀疏分键集合，不存在的键 0 次 GET，彻底避免 100+ 用户刷新超时！
async function listAllUserPhonesStrict(kv) {
  if (typeof kv.list !== "function") return { ok: false, error: "当前 KV 绑定不支持前缀列表查询" };
  const prefixes = ["studio_u_", "studio_gov_", "studio_admvip_", "studio_ban_", "studio_ent_", "studio_act_", "studio_rev_", "studio_maxdev_", "studio_note_"];
  const results = await Promise.all(prefixes.map((p) => listKeysByPrefix(kv, p, 20)));
  if (results.some((r) => !r.ok)) return { ok: false, error: "kv_list_failed" };
  const merged = new Set();
  const admKeysByPhone = new Map();
  const entKeysByPhone = new Map();
  const userPhones = new Set();
  const govPhones = new Set();
  const banPhones = new Set();
  const actPhones = new Set();
  const revPhones = new Set();
  const maxDevPhones = new Set();
  const notePhones = new Set();
  let truncated = false;
  results.forEach((r, idx) => {
    if (r.truncated) truncated = true;
    const pref = prefixes[idx];
    for (const k of r.keys) {
      const p = extractPhoneFromKey(k, pref);
      if (!p) continue;
      if (pref === "studio_u_") { merged.add(p); userPhones.add(p); }
      else if (pref === "studio_gov_") { merged.add(p); govPhones.add(p); }
      else if (pref === "studio_ban_") { merged.add(p); banPhones.add(p); }
      else if (pref === "studio_admvip_") {
        merged.add(p);
        if (!admKeysByPhone.has(p)) admKeysByPhone.set(p, []);
        admKeysByPhone.get(p).push(k);
      } else if (pref === "studio_ent_") {
        merged.add(p);
        if (!entKeysByPhone.has(p)) entKeysByPhone.set(p, []);
        entKeysByPhone.get(p).push(k);
      } else if (pref === "studio_act_") actPhones.add(p);
      else if (pref === "studio_rev_") revPhones.add(p);
      else if (pref === "studio_maxdev_") maxDevPhones.add(p);
      else if (pref === "studio_note_") notePhones.add(p);
    }
  });
  return { ok: true, phones: Array.from(merged), truncated, admKeysByPhone, entKeysByPhone, userPhones, govPhones, banPhones, actPhones, revPhones, maxDevPhones, notePhones };
}

async function readValuesByKeyList(kv, keyList) {
  const items = [];
  for (let i = 0; i < keyList.length; i += 50) {
    const rows = await Promise.all(keyList.slice(i, i + 50).map((k) => kvGetObjStrict(kv, k)));
    for (const r of rows) {
      if (!r.ok) return { ok: false, items: [] };
      if (r.found && r.value) items.push(r.value);
    }
  }
  return { ok: true, items };
}

async function readFullUserGovernance(kv, phone, legacyUser = null, preloaded = null) {
  const admKeys = preloaded?.admKeysByPhone ? (preloaded.admKeysByPhone.get(phone) || []) : null;
  const entKeys = preloaded?.entKeysByPhone ? (preloaded.entKeysByPhone.get(phone) || []) : null;
  const hasGovKey = preloaded?.govPhones ? preloaded.govPhones.has(phone) : true;
  const hasBanKey = preloaded?.banPhones ? preloaded.banPhones.has(phone) : true;
  const hasRevKey = preloaded?.revPhones ? preloaded.revPhones.has(phone) : true;
  const hasMaxDevKey = preloaded?.maxDevPhones ? preloaded.maxDevPhones.has(phone) : true;
  const hasNoteKey = preloaded?.notePhones ? preloaded.notePhones.has(phone) : true;

  const [banRes, revRes, maxDevRes, noteRes, legacyGovRes, admRes, entRes] = await Promise.all([
    hasBanKey ? kvGetObjStrict(kv, `studio_ban_${phone}`) : Promise.resolve({ ok: true, found: false, value: null }),
    hasRevKey ? kvGetObjStrict(kv, `studio_rev_${phone}`) : Promise.resolve({ ok: true, found: false, value: null }),
    hasMaxDevKey ? kvGetObjStrict(kv, `studio_maxdev_${phone}`) : Promise.resolve({ ok: true, found: false, value: null }),
    hasNoteKey ? kvGetObjStrict(kv, `studio_note_${phone}`) : Promise.resolve({ ok: true, found: false, value: null }),
    hasGovKey ? kvGetObjStrict(kv, `studio_gov_${phone}`) : Promise.resolve({ ok: true, found: false, value: null }),
    admKeys !== null ? readValuesByKeyList(kv, admKeys) : listPrefixValuesStrict(kv, `studio_admvip_${phone}_`),
    entKeys !== null ? readValuesByKeyList(kv, entKeys) : listPrefixValuesStrict(kv, `studio_ent_${phone}_`),
  ]);
  let govCorrupt = !banRes.ok || !revRes.ok || !maxDevRes.ok || !noteRes.ok || !legacyGovRes.ok || !admRes.ok || !entRes.ok || Boolean(admRes.truncated || entRes.truncated);
  const g = (legacyGovRes.ok && legacyGovRes.found) ? legacyGovRes.value : {};
  const u = legacyUser && typeof legacyUser === "object" ? legacyUser : {};
  const banRec = (banRes.ok && banRes.found) ? banRes.value : null;
  const revRec = (revRes.ok && revRes.found) ? revRes.value : null;
  const maxDevRec = (maxDevRes.ok && maxDevRes.found) ? maxDevRes.value : null;
  const noteRec = (noteRes.ok && noteRes.found) ? noteRes.value : null;
  const admEvents = admRes.ok ? admRes.items : [];
  const entEvents = entRes.ok ? entRes.items : [];

  // 若未预传入完整退款集合（含全局列表截断兜底），则逐笔严格核验 studio_ref_ 与 studio_refdone_；读失败直接判 govCorrupt！
  let refOrderSet = preloaded?.refOrderSet || null;
  if (!refOrderSet && entEvents.length) {
    refOrderSet = new Set();
    const [refRows, doneRows] = await Promise.all([
      Promise.all(entEvents.map((e) => e?.orderId ? kvGetObjStrict(kv, `studio_ref_${e.orderId}`) : Promise.resolve({ ok: true, found: false }))),
      Promise.all(entEvents.map((e) => e?.orderId ? kvGetObjStrict(kv, `studio_refdone_${e.orderId}`) : Promise.resolve({ ok: true, found: false }))),
    ]);
    for (let i = 0; i < entEvents.length; i++) {
      if (!refRows[i].ok || !doneRows[i].ok) { govCorrupt = true; continue; }
      if (refRows[i].found || doneRows[i].found) refOrderSet.add(entEvents[i].orderId);
    }
  }

  const nowMs = Date.now();
  const banned = banRec ? Boolean(banRec.banned) : (g.banned !== undefined ? Boolean(g.banned) : Boolean(u.banned));
  const banReason = banRec ? String(banRec.banReason || "") : (g.banReason !== undefined ? String(g.banReason || "") : String(u.banReason || ""));
  const sessionRev = Math.max(1, Number(revRec?.sessionRev || 0), Number(g.sessionRev || 0), Number(u.sessionRev || 0));
  const devicesClearedAt = Math.max(0, Number(revRec?.devicesClearedAt || 0), Number(g.devicesClearedAt || 0));
  const maxDevices = Math.max(1, Math.min(10, Number(maxDevRec?.maxDevices || revRec?.maxDevices || g.maxDevices || u.maxDevices || 3)));
  const remark = noteRec ? String(noteRec.remark || "") : (g.remark !== undefined ? String(g.remark || "") : String(u.remark || ""));

  const legacyBase = g.tier !== undefined ? g : u;
  let isPermanent = Boolean(legacyBase && legacyBase.tier === "vip" && !legacyBase.vipExpiresAt);
  let expMs = 0;
  if (legacyBase && legacyBase.tier === "vip" && legacyBase.vipExpiresAt) {
    const p = Date.parse(legacyBase.vipExpiresAt);
    if (Number.isFinite(p)) expMs = p;
  }
  const events = [];
  for (const ev of admEvents) {
    if (!ev || typeof ev !== "object") continue;
    events.push({ ts: Number(ev.ts || Date.parse(ev.iso || "") || 0), sortId: `A_${String(ev.id || "")}`, kind: String(ev.kind || ""), days: Number(ev.days || 0) });
  }
  let totalPaidCents = 0;
  const provSet = preloaded?.provisioningOrderSet || null;
  for (const en of entEvents) {
    if (!en || typeof en !== "object" || en.status === "needs_refund") continue;
    if (refOrderSet && refOrderSet.has(en.orderId)) continue;
    // R02: 尚未完成最终入账提交的 paid_provisioning 订单不计入用户累计实付，与全局实收保持一分不差的一致！
    if (!provSet || !provSet.has(en.orderId)) {
      totalPaidCents += Number(en.amountCents || 0);
    }
    events.push({ ts: Number(en.paidAtMs || Date.parse(en.paidAt || "") || 0), sortId: `P_${String(en.orderId || "")}`, kind: "grant", days: Number(en.days || 0) });
  }
  events.sort((a, b) => (a.ts - b.ts) || a.sortId.localeCompare(b.sortId));
  for (const ev of events) {
    if (ev.kind === "revoke") { isPermanent = false; expMs = 0; }
    else if (ev.kind === "permanent") { isPermanent = true; expMs = 0; }
    else if (ev.kind === "grant" && ev.days > 0 && !isPermanent) {
      const base = expMs > ev.ts ? expMs : ev.ts;
      expMs = base + ev.days * 86400000;
    }
  }
  const vipActive = !govCorrupt && !banned && (isPermanent || expMs > nowMs);
  return {
    govCorrupt,
    hasAnyGovRecord: Boolean(banRec || revRec || maxDevRec || noteRec || (legacyGovRes.ok && legacyGovRes.found) || admEvents.length || entEvents.length),
    banned: !govCorrupt && banned,
    banReason: govCorrupt ? "治理档案损坏或暂不可读" : banReason,
    sessionRev,
    devicesClearedAt,
    maxDevices,
    remark: govCorrupt ? "⚠️ 治理档案异常/暂不可读，请核查" : remark,
    tier: govCorrupt ? "corrupt" : (vipActive ? "vip" : "free"),
    vipActive,
    isPermanentVip: Boolean(vipActive && isPermanent),
    vipExpiresAt: vipActive ? (isPermanent ? null : new Date(expMs).toISOString()) : null,
    totalPaidCents,
    createdAt: String(g.createdAt || u.createdAt || (admEvents[0]?.iso || "") || (entEvents[0]?.paidAt || "")),
  };
}

function countActiveDevices(devices, clearedAtMs, nowMs = Date.now()) {
  const list = Array.isArray(devices) ? devices : [];
  return list.filter((d) => {
    if (!d || !d.deviceId) return false;
    if (d.expMs && Number.isFinite(Number(d.expMs)) && nowMs > Number(d.expMs)) return false;
    if (!clearedAtMs) return true;
    const issued = Number(d.issuedAtMs || Date.parse(d.lastSeenAt || d.firstSeenAt || "") || 0);
    return issued > clearedAtMs;
  }).length;
}

async function sendFeishu(env, text) {
  const hook = String(env?.FEISHU_STUDIO_WEBHOOK || env?.FEISHU_WEBHOOK_URL || "").trim();
  if (!/^https:\/\/open\.(feishu\.cn|larksuite\.com)\/open-apis\/bot\/v2\/hook\/[A-Za-z0-9_-]{8,}$/i.test(hook)) {
    return { ok: false, error: "尚未配置有效的飞书群机器人 Webhook（环境变量 FEISHU_STUDIO_WEBHOOK / FEISHU_WEBHOOK_URL）" };
  }
  try {
    const r = await fetchBodyWithTimeout(hook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ msg_type: "text", content: { text: String(text || "").slice(0, 1200) } }),
    }, 4500, "json");
    const j = r.data;
    if (!r.ok || !j || (j.code !== 0 && j.StatusCode !== 0)) return { ok: false, error: `飞书返回异常：${j?.msg || r.status}` };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: `连接飞书失败：${e?.message || "超时"}` };
  }
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const serverToken = String(env?.WIKI_ADMIN_TOKEN || "").trim();
  if (!serverToken) return json({ ok: false, error: "云端尚未配置 WIKI_ADMIN_TOKEN" }, 503);
  let body;
  try { body = await request.json(); } catch { body = {}; }
  if (!body || typeof body !== "object" || Array.isArray(body)) body = {};
  const action = String(body.action || "overview");

  if (action === "admin_login") {
    const pass = String(body.password || body.adminToken || "").trim();
    if (!equalLengthCompare(pass, serverToken)) return json({ ok: false, error: "管理密码不正确" }, 401);
    const remember = body.remember === true;
    const adminSession = await signAdminSession(serverToken, remember);
    return json({ ok: true, adminSession, remember });
  }

  if (!(await verifyAdminAuth(request, body, serverToken))) {
    return json({ ok: false, error: "管理登录已失效或密码不正确，请重新登录" }, 401);
  }

  const kv = resolveStudioKv(env);
  const hasKv = Boolean(kv);
  const hasAliyunSms = Boolean(String(env?.ALIYUN_ACCESS_KEY_ID || "").trim() && String(env?.ALIYUN_ACCESS_KEY_SECRET || "").trim());
  const lantu = await getLantuChannels(env);
  const hasAtomicRedis = Boolean(String(env?.STUDIO_ATOMIC_REDIS_URL || "").trim().startsWith("https://") && String(env?.STUDIO_ATOMIC_REDIS_TOKEN || "").trim());
  const hasDedicatedSecret = String(env?.STUDIO_SESSION_SECRET || "").trim().length >= 16;
  const hasFeishuWebhook = /^https:\/\/open\.(feishu\.cn|larksuite\.com)\/open-apis\/bot\/v2\/hook\/[A-Za-z0-9_-]{8,}$/i.test(String(env?.FEISHU_STUDIO_WEBHOOK || env?.FEISHU_WEBHOOK_URL || "").trim());
  const unitPrice = Math.max(0.01, Math.min(1, Number(env?.SMS_UNIT_PRICE_CNY || 0.06)));
  const { dayKey, pretty, isoDate } = bjDay();

  if (action === "overview") {
    const page = Math.max(1, Math.floor(Number(body.page || 1)));
    const pageSize = Math.max(10, Math.min(100, Math.floor(Number(body.pageSize || 50))));
    const query = sanitizeText(body.query || "", 60).toLowerCase();

    let smsReservedToday = 0;
    let smsSubmittedToday = 0;
    let smsEnabled = true;
    let smsEnabledRev = 0;
    let smsDailyCap = 50;
    let smsCapRev = 0;
    let plansConfig = DEFAULT_STUDIO_PLANS.map((p) => ({ ...p }));
    let plansRev = 0;
    let recentOrders = [];
    let pendingRefunds = [];
    let orderStats = { todayPaidCny: 0, totalPaidCny: 0, paidCount: 0, pendingCount: 0, provisioningCount: 0, refundAlertCount: 0, statsComplete: true, ordersTruncated: false, orderReadErrors: 0 };
    let updateConfig = { version: "3.5.5", minVersion: "1.0.0", notes: "", downloadUrl: "", updaterFeedUrl: "", sha256: "", announcement: "", updatedAt: "" };
    let lastSmsDiag = null;
    let allUsers = [];
    let listTruncated = false;

    if (hasKv) {
      const [rResv, rSub, rEn, rCap, rUpd, rPlans, rPhones, rOrdKeys, rRefList, rRefDoneList, rPaidList, rDiag] = await Promise.all([
        kvGetObjStrict(kv, `studio_cnt_all_${dayKey}`),
        kvGetObjStrict(kv, `studio_cnt_sub_${dayKey}`),
        kvGetObjStrict(kv, "studio_cfg_sms_enabled"),
        kvGetObjStrict(kv, "studio_cfg_sms_cap"),
        kvGetObjStrict(kv, "studio_cfg_upd"),
        kvGetObjStrict(kv, "studio_cfg_plans"),
        listAllUserPhonesStrict(kv),
        listKeysByPrefix(kv, "studio_ord_", 50),
        listPrefixValuesStrict(kv, "studio_ref_", 25),
        listPrefixValuesStrict(kv, "studio_refdone_", 25),
        listPrefixValuesStrict(kv, "studio_paid_", 25),
        kvGetObjStrict(kv, "studio_last_sms_diag"),
      ]);
      if (!rResv.ok || !rSub.ok || !rEn.ok || !rCap.ok || !rUpd.ok || !rPlans.ok || !rPhones.ok || !rOrdKeys.ok || !rRefList.ok || !rRefDoneList.ok || !rPaidList.ok) {
        return json({ ok: false, error: "云端存储读取暂忙，请稍后点击刷新重试" }, 503);
      }
      if (rDiag.ok && rDiag.found && rDiag.value) lastSmsDiag = rDiag.value;
      smsReservedToday = readExpiringInt(rResv.value);
      smsSubmittedToday = readExpiringInt(rSub.value);
      if (rEn.found && rEn.value) { smsEnabled = rEn.value.enabled !== false; smsEnabledRev = Number(rEn.value.rev || 0); }
      if (rCap.found && rCap.value) { smsDailyCap = Math.max(10, Math.min(1000, Number(rCap.value.dailyCap || 50))); smsCapRev = Number(rCap.value.rev || 0); }
      if (rUpd.found && rUpd.value) updateConfig = { ...updateConfig, ...rUpd.value };
      if (rPlans.found && rPlans.value) { plansConfig = normalizePlansConfig(rPlans.value.plans); plansRev = Number(rPlans.value.rev || 0); }
      listTruncated = Boolean(rPhones.truncated);

      // 单调格退款队列：不可逆 studio_refdone_ 永远覆盖 studio_ref_ 为 refunded！
      const refDoneByOrderId = new Map(rRefDoneList.items.filter((x) => x && x.orderId).map((x) => [x.orderId, x]));
      const refByOrderId = new Map();
      for (const x of rRefList.items) {
        if (!x || !x.orderId) continue;
        const done = refDoneByOrderId.get(x.orderId);
        refByOrderId.set(
          x.orderId,
          done ? { ...x, status: "refunded", resolvedAt: done.resolvedAt || x.resolvedAt, resolvedNote: done.resolvedNote || x.resolvedNote } : x
        );
      }
      for (const [oid, done] of refDoneByOrderId.entries()) {
        if (!refByOrderId.has(oid)) refByOrderId.set(oid, done);
      }
      const refListsComplete = !rRefList.truncated && !rRefDoneList.truncated;
      const refOrderSet = refListsComplete ? new Set(refByOrderId.keys()) : null;
      const paidProofByOrderId = new Map(rPaidList.items.filter((x) => x && x.orderId).map((x) => [x.orderId, x]));
      const paidListComplete = !rPaidList.truncated;

      // 订单严格过滤历史 studio_ord_granted_*，并把已列举却读为空(幽灵键)也计入 orderReadErrors（P2-R2-02）
      const pureOrdKeys = rOrdKeys.keys.filter((k) => !k.startsWith("studio_ord_granted_"));
      const loadedOrders = [];
      let orderReadErrors = 0;
      const refReadFailedOrderIds = new Set();
      for (let i = 0; i < pureOrdKeys.length; i += 50) {
        const rows = await Promise.all(pureOrdKeys.slice(i, i + 50).map((k) => kvGetObjStrict(kv, k)));
        for (const r of rows) {
          if (!r.ok || !r.found || !r.value || !r.value.orderId) { orderReadErrors++; continue; }
          loadedOrders.push(r.value);
        }
      }
      // 若退款列表发生截断，逐笔按精确键补查已加载订单的 studio_ref_ / studio_refdone_：
      // 1) 新发现的退款记录并入 refByOrderId + pendingRefunds（不漏告警！）
      // 2) 逐笔读取失败的订单加入 refReadFailedOrderIds（Fail-Closed 绝不计入实收！）
      if (!refListsComplete && loadedOrders.length) {
        for (let i = 0; i < loadedOrders.length; i += 50) {
          const slice = loadedOrders.slice(i, i + 50);
          const [rr, dr] = await Promise.all([
            Promise.all(slice.map((o) => kvGetObjStrict(kv, `studio_ref_${o.orderId}`))),
            Promise.all(slice.map((o) => kvGetObjStrict(kv, `studio_refdone_${o.orderId}`))),
          ]);
          for (let j = 0; j < slice.length; j++) {
            if (!rr[j].ok || !dr[j].ok) {
              orderReadErrors++;
              refReadFailedOrderIds.add(slice[j].orderId);
              continue;
            }
            if (dr[j].found) {
              refByOrderId.set(slice[j].orderId, { ...(rr[j].value || {}), ...dr[j].value, status: "refunded" });
            } else if (rr[j].found) {
              refByOrderId.set(slice[j].orderId, rr[j].value);
            }
          }
        }
      }
      if (!paidListComplete && loadedOrders.length) {
        const needCheck = loadedOrders.filter((o) => o.status === "paid_provisioning" && !paidProofByOrderId.has(o.orderId));
        for (let i = 0; i < needCheck.length; i += 50) {
          const slice = needCheck.slice(i, i + 50);
          const pr = await Promise.all(slice.map((o) => kvGetObjStrict(kv, `studio_paid_${o.orderId}`)));
          for (let j = 0; j < slice.length; j++) {
            if (!pr[j].ok) { orderReadErrors++; continue; }
            if (pr[j].found && pr[j].value) paidProofByOrderId.set(slice[j].orderId, pr[j].value);
          }
        }
      }
      pendingRefunds = Array.from(refByOrderId.values())
        .filter((x) => x && x.orderId)
        .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
      const pendingRefundOpen = pendingRefunds.filter((x) => x.status !== "refunded").length;

      loadedOrders.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
      const nowMs = Date.now();
      let todayCents = 0;
      let totalCents = 0;
      let paidCount = 0;
      let pendingCount = 0;
      let provisioningCount = 0;
      const provisioningOrderSet = new Set();
      for (const o of loadedOrders) {
        const rf = refByOrderId.get(o.orderId);
        // Fail-Closed：存在退款裁决 OR 退款键读取失败的订单，绝不计入正常实收！
        if (refReadFailedOrderIds.has(o.orderId)) continue;
        const paidProof = paidProofByOrderId.get(o.orderId);
        if (!rf && (paidProof || o.status === "paid")) {
          paidCount++;
          const c = Number(o.amountCents || Math.round(Number(o.amountYuan || 0) * 100));
          totalCents += c;
          const paidMs = Number(paidProof?.paidAtMs || o.paidAtMs || Date.parse(paidProof?.paidAt || o.paidAt || "") || 0);
          if (paidMs > 0 && bjDay(paidMs).isoDate === isoDate) todayCents += c;
        } else if (!rf && o.status === "paid_provisioning") {
          provisioningCount++;
          provisioningOrderSet.add(o.orderId);
        } else if (!rf && o.status === "pending") {
          const expMs = Date.parse(o.expiresAt || "") || 0;
          if (!expMs || expMs > nowMs) pendingCount++;
        }
      }
      orderStats = {
        todayPaidCny: Number((todayCents / 100).toFixed(2)),
        totalPaidCny: Number((totalCents / 100).toFixed(2)),
        paidCount,
        pendingCount,
        provisioningCount,
        refundAlertCount: pendingRefundOpen,
        ordersTruncated: Boolean(rOrdKeys.truncated || rRefList.truncated || rRefDoneList.truncated || rPaidList.truncated),
        orderReadErrors,
        statsComplete: !rOrdKeys.truncated && !rRefList.truncated && !rRefDoneList.truncated && !rPaidList.truncated && orderReadErrors === 0,
      };
      recentOrders = loadedOrders.slice(0, 60).map((o) => {
        const rf = refByOrderId.get(o.orderId);
        const paidProof = paidProofByOrderId.get(o.orderId);
        const expMs = Date.parse(o.expiresAt || "") || 0;
        let effStatus = paidProof
          ? "paid"
          : ((o.status === "pending" && expMs > 0 && expMs <= nowMs) ? "expired" : (o.status || "pending"));
        let effNeedsRefund = Boolean(o.needsRefund);
        if (rf) {
          if (rf.status === "refunded") { effStatus = "refunded"; effNeedsRefund = false; }
          else { effStatus = rf.reason === "banned_user_late_pay" ? "paid_but_banned" : "paid_needs_refund"; effNeedsRefund = true; }
        }
        return {
          orderId: o.orderId,
          phone: o.phone || "",
          planId: o.planId || "",
          planName: o.planName || "",
          amountYuan: Number(o.amountYuan || 0),
          days: Number(o.days || 0),
          channel: o.channel || "wechat",
          status: effStatus,
          needsRefund: effNeedsRefund,
          refundReason: rf ? String(rf.reason || "") : (o.refundReason || ""),
          createdAt: o.createdAt || "",
          paidAt: paidProof?.paidAt || o.paidAt || "",
          newVipExpiresAt: rf ? null : (paidProof?.newVipExpiresAt || o.newVipExpiresAt || null),
        };
      });

      // 使用预分组键映射，0 次额外 kv.list() 且稀疏键 0 次盲 GET！
      const preloadedMaps = {
        admKeysByPhone: rPhones.admKeysByPhone,
        entKeysByPhone: rPhones.entKeysByPhone,
        govPhones: rPhones.govPhones,
        banPhones: rPhones.banPhones,
        revPhones: rPhones.revPhones,
        maxDevPhones: rPhones.maxDevPhones,
        notePhones: rPhones.notePhones,
        refOrderSet,
        provisioningOrderSet,
      };
      const phones = rPhones.phones;
      for (let i = 0; i < phones.length; i += 50) {
        const slice = phones.slice(i, i + 50);
        const batch = await Promise.all(slice.map(async (p) => {
          const [ur, ar] = await Promise.all([
            rPhones.userPhones.has(p) ? kvGetObjStrict(kv, `studio_u_${p}`) : Promise.resolve({ ok: true, found: false, value: null }),
            rPhones.actPhones.has(p) ? kvGetObjStrict(kv, `studio_act_${p}`) : Promise.resolve({ ok: true, found: false, value: null }),
          ]);
          const userCorrupt = !ur.ok;
          const u = (ur.ok && ur.found) ? ur.value : null;
          const gov = await readFullUserGovernance(kv, p, u, preloadedMaps);
          if (!u && !gov.hasAnyGovRecord && !gov.govCorrupt && !userCorrupt) return null;
          const act = (ar.ok && ar.found) ? ar.value : {};
          return {
            uid: u?.uid || `G_PRE_${p.slice(-4)}`,
            phone: p,
            nickname: u?.nickname || `创作者_${p.slice(-4)}`,
            tier: gov.tier,
            govCorrupt: gov.govCorrupt,
            userCorrupt,
            isPermanentVip: gov.isPermanentVip,
            vipExpiresAt: gov.vipExpiresAt,
            banned: gov.banned,
            banReason: gov.banReason,
            deviceCount: countActiveDevices(u?.devices, gov.devicesClearedAt),
            maxDevices: gov.maxDevices,
            totalPaidCny: Number((gov.totalPaidCents / 100).toFixed(2)),
            rhBound: Boolean(act.rhBound),
            appVersion: act.appVersion || "",
            remark: gov.remark,
            createdAt: u?.createdAt || gov.createdAt || "",
            lastLoginAt: u?.lastLoginAt || "",
            lastSeenAt: act.lastSeenAt || u?.lastLoginAt || "",
          };
        }));
        for (const row of batch) if (row) allUsers.push(row);
      }
      allUsers.sort((a, b) => String(b.lastLoginAt || b.createdAt).localeCompare(String(a.lastLoginAt || a.createdAt)));
    }

    const totalUsers = allUsers.length;
    const vipUsers = allUsers.filter((u) => u.tier === "vip" && !u.banned && !u.govCorrupt).length;
    const bannedUsers = allUsers.filter((u) => u.banned).length;
    const corruptRecords = allUsers.filter((u) => u.govCorrupt || u.userCorrupt).length;
    const filtered = query
      ? allUsers.filter((u) => `${u.phone} ${u.uid} ${u.nickname} ${u.remark}`.toLowerCase().includes(query))
      : allUsers;
    const totalFiltered = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
    const safePage = Math.min(page, totalPages);
    const pageUsers = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

    return json({
      ok: true,
      hasKv,
      hasAliyunSms,
      hasLantuPay: lantu.configured,
      hasAlipayOfficial: lantu.hasAlipayOfficial,
      hasLantuWx: lantu.hasWx,
      hasLantuAli: lantu.hasAli,
      payChannels: lantu.channels,
      hasAtomicRedis,
      hasDedicatedSecret,
      hasFeishuWebhook,
      quotaMode: hasAtomicRedis ? "atomic_redis" : "kv_best_effort",
      unitPriceCny: unitPrice,
      signName: String(env?.ALIYUN_SMS_SIGN_NAME || DEFAULT_SMS_SIGN),
      templateCode: String(env?.ALIYUN_SMS_TEMPLATE_CODE || DEFAULT_SMS_TEMPLATE),
      hasSchemeName: Boolean(String(env?.ALIYUN_SMS_SCHEME_NAME || "").trim()),
      abortSignalTimeoutSupported: typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function",
      lastSmsDiag,
      smsToday: smsReservedToday,
      smsReservedToday,
      smsSubmittedToday,
      smsDailyCap,
      smsEnabled,
      smsEnabledRev,
      smsCapRev,
      plansConfig,
      plansRev,
      orderStats,
      recentOrders,
      pendingRefunds,
      estTodayCostCny: Number((smsSubmittedToday * unitPrice).toFixed(2)),
      estMaxReservedCostCny: Number((smsReservedToday * unitPrice).toFixed(2)),
      updateConfig,
      stats: { totalUsers, vipUsers, bannedUsers, corruptRecords, totalFiltered, page: safePage, pageSize, totalPages, truncated: listTruncated },
      users: pageUsers,
    });
  }

  if (action === "test_feishu") {
    const res = await sendFeishu(env, `✅【硅基野人官网后台 · 飞书提醒测试成功】\n以后有新用户手机注册、微信/支付宝收款到账或待退款核对，都会第一时间推到你这里。\n时间：${pretty}`);
    return json(res, res.ok ? 200 : 400);
  }

  if (action === "test_sms") {
    const phone = normalizePhone(body.phone);
    if (!phone) return json({ ok: false, error: "请输入正确的 11 位中国大陆手机号" }, 400);
    if (!hasAliyunSms) return json({ ok: false, error: "阿里云短信环境变量（ALIYUN_ACCESS_KEY_ID / SECRET）尚未配置" }, 503);
    const smsParams = {
      PhoneNumber: phone,
      CountryCode: "86",
      SignName: String(env?.ALIYUN_SMS_SIGN_NAME || DEFAULT_SMS_SIGN).trim(),
      TemplateCode: String(env?.ALIYUN_SMS_TEMPLATE_CODE || DEFAULT_SMS_TEMPLATE).trim(),
      TemplateParam: String(env?.ALIYUN_SMS_TEMPLATE_PARAM || DEFAULT_SMS_PARAM).trim(),
      CodeLength: "6",
      CodeType: "1",
      ValidTime: "300",
      Interval: "60",
      DuplicatePolicy: "1",
      ReturnVerifyCode: "false",
    };
    const scheme = String(env?.ALIYUN_SMS_SCHEME_NAME || "").trim();
    if (scheme) smsParams.SchemeName = scheme;
    const abortSignalTimeoutSupported = typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function";
    const t0 = Date.now();
    let aliRes;
    try {
      aliRes = await callAliyunDypnsapiAdmin(env, "SendSmsVerifyCode", smsParams);
    } catch (err) {
      const diag = {
        at: new Date().toISOString(),
        source: "admin_test_sms",
        phoneMasked: maskPhone(phone),
        signName: smsParams.SignName,
        templateCode: smsParams.TemplateCode,
        hasSchemeName: Boolean(scheme),
        abortSignalTimeoutSupported,
        elapsedMs: Date.now() - t0,
        ok: false,
        httpStatus: 0,
        aliCode: "EXCEPTION",
        aliMessage: sanitizeText(`${err?.name || "Error"}: ${err?.message || "unknown"}`, 200),
        requestId: "",
      };
      if (hasKv) await kvPutStrict(kv, "studio_last_sms_diag", diag).catch(() => {});
      return json(diag, 502);
    }
    const aliCode = String(aliRes?.data?.Code || "");
    const aliMessage = sanitizeText(aliRes?.data?.Message || "", 240);
    const aliSuccess = aliRes?.data?.Success;
    const requestId = sanitizeText(aliRes?.data?.RequestId || "", 80);
    const bizId = sanitizeText(aliRes?.data?.Model?.BizId || "", 80);
    const passed = !aliRes.malformed && aliRes.httpStatus === 200 && aliCode === "OK" && aliSuccess !== false;
    const diag = {
      at: new Date().toISOString(),
      source: "admin_test_sms",
      phoneMasked: maskPhone(phone),
      signName: smsParams.SignName,
      templateCode: smsParams.TemplateCode,
      hasSchemeName: Boolean(scheme),
      abortSignalTimeoutSupported,
      elapsedMs: Date.now() - t0,
      ok: passed,
      httpStatus: aliRes.httpStatus,
      aliCode,
      aliMessage,
      aliSuccess: aliSuccess === undefined ? null : Boolean(aliSuccess),
      requestId,
      bizId,
      rawPreview: passed ? "" : aliRes.rawPreview,
    };
    if (hasKv) {
      await kvPutStrict(kv, "studio_last_sms_diag", diag).catch(() => {});
      if (passed) {
        const nowMs = Date.now();
        await kvPutStrict(kv, `studio_cd_${phone}`, { v: 1, sentAt: nowMs, exp: nowMs + 60 * 1000 }).catch(() => {});
        const subKey = `studio_cnt_sub_${dayKey}`;
        const subCur = await kvGetObjStrict(kv, subKey);
        if (subCur.ok) {
          await kvPutStrict(kv, subKey, { v: readExpiringInt(subCur.value) + 1, exp: nowMs + 172800000 }).catch(() => {});
        }
      }
    }
    return json(diag, passed ? 200 : 502);
  }

  if (!hasKv) return json({ ok: false, error: "尚未绑定 WIKI_KV 存储空间，无法保存更改" }, 503);

  // 按订单号精确查单（以 studio_refdone_ > studio_ref_ > studio_paid_ > studio_ord_ 单调裁决最终状态）
  if (action === "lookup_order") {
    const orderId = sanitizeText(body.orderId || "", 40);
    if (!/^[A-Za-z0-9_]{8,40}$/.test(orderId)) return json({ ok: false, error: "订单号格式不正确" }, 400);
    const [ordRes, paidRes, refRes, refDoneRes] = await Promise.all([
      kvGetObjStrict(kv, `studio_ord_${orderId}`),
      kvGetObjStrict(kv, `studio_paid_${orderId}`),
      kvGetObjStrict(kv, `studio_ref_${orderId}`),
      kvGetObjStrict(kv, `studio_refdone_${orderId}`),
    ]);
    if (!ordRes.ok || !paidRes.ok || !refRes.ok || !refDoneRes.ok) return json({ ok: false, error: "查询订单存储失败，请重试" }, 503);
    if (!ordRes.found || !ordRes.value) return json({ ok: false, error: "未找到该订单号" }, 404);
    const entRes = await kvGetObjStrict(kv, `studio_ent_${ordRes.value.phone}_${orderId}`);
    const effRefund = refDoneRes.found
      ? { ...(refRes.found ? refRes.value : {}), ...refDoneRes.value, status: "refunded" }
      : (refRes.found ? refRes.value : null);
    const ordOut = { ...ordRes.value };
    if (effRefund) {
      if (effRefund.status === "refunded") { ordOut.status = "refunded"; ordOut.needsRefund = false; }
      else { ordOut.status = effRefund.reason === "banned_user_late_pay" ? "paid_but_banned" : "paid_needs_refund"; ordOut.needsRefund = true; }
    } else if (paidRes.found && paidRes.value) {
      ordOut.status = "paid";
      ordOut.needsRefund = false;
      ordOut.paidAt = paidRes.value.paidAt || ordOut.paidAt || "";
      ordOut.newVipExpiresAt = paidRes.value.newVipExpiresAt || ordOut.newVipExpiresAt || null;
    }
    return json({ ok: true, order: ordOut, entitlement: entRes.ok && entRes.found ? entRes.value : null, refund: effRefund });
  }

  // 单调格退款完成：先改订单，再写不可逆独立键 studio_refdone_<orderId>（任何迟到 studio_ref_ 写入永不能回退！）
  if (action === "resolve_refund") {
    const orderId = sanitizeText(body.orderId || "", 40);
    if (!/^[A-Za-z0-9_]{8,40}$/.test(orderId)) return json({ ok: false, error: "订单号格式不正确" }, 400);
    const note = sanitizeText(body.note || "已核对并原路退款", 120);
    const [refRes, ordRes] = await Promise.all([
      kvGetObjStrict(kv, `studio_ref_${orderId}`),
      kvGetObjStrict(kv, `studio_ord_${orderId}`),
    ]);
    if (!refRes.ok || !ordRes.ok) return json({ ok: false, error: "读取退款记录失败，请重试" }, 503);
    if (!refRes.found || !refRes.value) return json({ ok: false, error: "未找到该待退款记录" }, 404);
    const nowIso = new Date().toISOString();
    if (ordRes.found && ordRes.value) {
      const wOrd = await kvPutStrict(kv, `studio_ord_${orderId}`, { ...ordRes.value, status: "refunded", needsRefund: false, refundedAt: nowIso, refundNote: note });
      if (!wOrd.ok) return json({ ok: false, error: "同步订单退款状态失败，待退款记录已保留请重试" }, 503);
    }
    const doneRec = { orderId, phone: refRes.value.phone || "", status: "refunded", resolvedAt: nowIso, resolvedNote: note };
    const wDone = await kvPutStrict(kv, `studio_refdone_${orderId}`, doneRec);
    if (!wDone.ok) return json({ ok: false, error: "保存退款完成裁决失败，请重试" }, 503);
    const wRef = await kvPutStrict(kv, `studio_ref_${orderId}`, { ...refRes.value, status: "refunded", resolvedAt: nowIso, resolvedNote: note });
    if (!wRef.ok) return json({ ok: false, error: "更新待退款记录失败，请重试" }, 503);
    if (refRes.value.phone) {
      const wLicRevRef = await kvPutStrict(kv, `studio_wikilic_rev_${refRes.value.phone}`, { revokedAtMs: Date.now(), updatedAt: nowIso });
      if (!wLicRevRef.ok) return json({ ok: false, error: "撤销同步库授权码失败，请重试" }, 503);
    }
    return json({ ok: true, orderId, status: "refunded" });
  }

  // 管理员按订单号向支付宝官方 / 蓝兔双通道主动补查对账
  if (action === "reconcile_order") {
    const orderId = sanitizeText(body.orderId || "", 40);
    if (!/^[A-Za-z0-9_]{8,40}$/.test(orderId)) return json({ ok: false, error: "订单号格式不正确" }, 400);
    const ordRes = await kvGetObjStrict(kv, `studio_ord_${orderId}`);
    if (!ordRes.ok) return json({ ok: false, error: "读取订单失败" }, 503);
    if (!ordRes.found || !ordRes.value) return json({ ok: false, error: "未找到该订单" }, 404);
    const ord = ordRes.value;
    if (ord.provider === "alipay_official") {
      if (!lantu.alipayOfficial) return json({ ok: false, error: "尚未配置支付宝官方密钥" }, 400);
      let r;
      try { r = await queryAlipayTradeAdmin(lantu.alipayOfficial, orderId); }
      catch { return json({ ok: false, error: "连接支付宝查单接口超时，请稍后重试" }, 502); }
      if (!r.ok) return json({ ok: false, error: r.error || "支付宝查单失败" }, 502);
      const node = r.node;
      const code = String(node.code || "");
      const subCode = String(node.sub_code || "");
      const ts = String(node.trade_status || "");
      let remoteCategory = "error";
      let remotePayStatus = 0;
      let remoteDetail = sanitizeText(node.sub_msg || node.msg || code || "未知状态", 120);
      if (code === "10000") {
        if (ts === "TRADE_SUCCESS" || ts === "TRADE_FINISHED") {
          const amtStr = String(node.total_amount || "").trim();
          const amtOk = /^\d+(\.\d{1,2})?$/.test(amtStr) && Math.round(Number(amtStr) * 100) === Number(ord.amountCents);
          const idOk = equalLengthCompare(String(node.out_trade_no || "").trim(), ord.orderId);
          const tnoOk = Boolean(String(node.trade_no || "").trim());
          if (amtOk && idOk && tnoOk) {
            remoteCategory = "paid";
            remotePayStatus = 1;
            remoteDetail = `已支付（¥${amtStr}，流水 ${node.trade_no}）`;
          } else {
            remoteCategory = "mismatch";
            remotePayStatus = -1;
            remoteDetail = `单号或金额不匹配（本地 ¥${ord.amountYuan} vs 支付宝 ¥${amtStr}）`;
          }
        } else if (ts === "TRADE_CLOSED") {
          remoteCategory = "closed";
          remoteDetail = "交易已关闭（未付款超时或已全额退款）";
        } else if (ts === "WAIT_BUYER_PAY") {
          remoteCategory = "unpaid";
          remoteDetail = "等待买家付款";
        } else {
          remoteCategory = "error";
          remoteDetail = `未识别状态：${ts}`;
        }
      } else if (subCode === "ACQ.TRADE_NOT_EXIST") {
        remoteCategory = "unpaid";
        remoteDetail = "支付宝尚未创建交易（买家未进入付款页或未付款）";
      }
      return json({
        ok: true,
        orderId,
        channel: "alipay",
        provider: "alipay_official",
        remoteCategory,
        remotePayStatus,
        remoteTradeStatus: ts || subCode || code,
        remoteDetail,
        remoteTotalFee: String(node.total_amount || ""),
        remotePayNo: String(node.trade_no || ""),
        localStatus: ord.status,
      });
    }
    const isAli = ord.channel === "alipay";
    const mchId = isAli ? lantu.aliMchId : lantu.wxMchId;
    const mchKey = isAli ? lantu.aliKey : lantu.wxKey;
    if (!mchId || !mchKey) return json({ ok: false, error: `尚未配置${isAli ? "支付宝" : "微信"}蓝兔商户密钥` }, 400);
    const qEndpoint = isAli ? "https://api.ltzf.cn/api/alipay/get_pay_order" : "https://api.ltzf.cn/api/wxpay/get_pay_order";
    const qParams = { mch_id: mchId, out_trade_no: orderId, timestamp: String(Math.floor(Date.now() / 1000)) };
    let qJson;
    try {
      const r = await fetchBodyWithTimeout(qEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ ...qParams, sign: lantuSign(qParams, mchKey) }).toString(),
      }, 8000, "json");
      qJson = r.data;
    } catch {
      return json({ ok: false, error: "连接蓝兔查单接口超时，请稍后重试" }, 502);
    }
    if (!qJson || Number(qJson.code) !== 0 || !qJson.data) {
      return json({ ok: false, error: sanitizeText(qJson?.msg || "蓝兔查单未返回有效结果（可能需先在蓝兔后台加白名单）", 120) }, 502);
    }
    return json({
      ok: true,
      orderId,
      channel: ord.channel || "wechat",
      provider: isAli ? "lantu_alipay" : "lantu_wechat",
      remotePayStatus: Number(qJson.data.pay_status || 0),
      remoteTotalFee: String(qJson.data.total_fee || ""),
      remotePayNo: String(qJson.data.pay_no || qJson.data.order_no || ""),
      localStatus: ord.status,
    });
  }

  if (action === "set_sms_enabled") {
    const curRes = await kvGetObjStrict(kv, "studio_cfg_sms_enabled");
    if (!curRes.ok) return json({ ok: false, error: "读取短信开关失败，请重试" }, 503);
    const cur = curRes.found ? curRes.value : { enabled: true, rev: 0 };
    if (body.expectedRev !== undefined && Number(body.expectedRev) !== Number(cur.rev || 0)) {
      return json({ ok: false, conflict: true, error: "短信开关已被其他窗口修改，请刷新确认后再操作" }, 409);
    }
    const next = { enabled: Boolean(body.enabled), rev: Number(cur.rev || 0) + 1, updatedAt: new Date().toISOString() };
    const w = await kvPutStrict(kv, "studio_cfg_sms_enabled", next);
    if (!w.ok) return json({ ok: false, error: "保存短信开关失败，请重试" }, 503);
    return json({ ok: true, smsEnabled: next.enabled, smsEnabledRev: next.rev });
  }

  if (action === "set_sms_cap") {
    const capNum = Number(body.dailyCap);
    if (body.dailyCap === "" || body.dailyCap === null || body.dailyCap === undefined || !Number.isFinite(capNum) || capNum < 10 || capNum > 1000) {
      return json({ ok: false, error: "每日限额须为 10～1000 之间的数字" }, 400);
    }
    const curRes = await kvGetObjStrict(kv, "studio_cfg_sms_cap");
    if (!curRes.ok) return json({ ok: false, error: "读取每日限额失败，请重试" }, 503);
    const cur = curRes.found ? curRes.value : { dailyCap: 50, rev: 0 };
    if (body.expectedRev !== undefined && Number(body.expectedRev) !== Number(cur.rev || 0)) {
      return json({ ok: false, conflict: true, error: "每日限额已被其他窗口修改，请刷新确认后再保存" }, 409);
    }
    const next = { dailyCap: Math.max(10, Math.min(1000, Math.floor(capNum))), rev: Number(cur.rev || 0) + 1, updatedAt: new Date().toISOString() };
    const w = await kvPutStrict(kv, "studio_cfg_sms_cap", next);
    if (!w.ok) return json({ ok: false, error: "保存每日限额失败，请重试" }, 503);
    return json({ ok: true, smsDailyCap: next.dailyCap, smsCapRev: next.rev });
  }

  if (action === "set_plans") {
    const curRes = await kvGetObjStrict(kv, "studio_cfg_plans");
    if (!curRes.ok) return json({ ok: false, error: "读取现有价格配置失败，请重试" }, 503);
    const curRev = Number(curRes.found && curRes.value ? curRes.value.rev || 0 : 0);
    if (body.expectedRev !== undefined && Number(body.expectedRev) !== curRev) {
      return json({ ok: false, conflict: true, error: "价格配置已被其他窗口修改，请刷新确认后再保存" }, 409);
    }
    const incoming = Array.isArray(body.plans) ? body.plans : [];
    if (incoming.length !== 3) return json({ ok: false, error: "请完整提供月卡、季卡、年卡三档价格配置" }, 400);
    const cleanPlans = [];
    for (const def of DEFAULT_STUDIO_PLANS) {
      const match = incoming.find((x) => x && String(x.id) === def.id);
      if (!match) return json({ ok: false, error: `缺少套餐 ${def.id}` }, 400);
      const rawPrice = match.priceCny;
      const priceCny = typeof rawPrice === "number" ? Math.round(rawPrice * 100) / 100 : NaN;
      const rawDays = match.days;
      if (typeof rawPrice !== "number" || !Number.isFinite(rawPrice) || !Number.isFinite(priceCny) || priceCny < 1 || priceCny > 99999) {
        return json({ ok: false, error: `${def.name} 价格须在 1～99999 元之间` }, 400);
      }
      if (typeof rawDays !== "number" || !Number.isInteger(rawDays) || rawDays < 1 || rawDays > 3650) {
        return json({ ok: false, error: `${def.name} 天数须为 1～3650 之间的正整数（不支持小数）` }, 400);
      }
      if (typeof match.enabled !== "boolean") {
        return json({ ok: false, error: `${def.name} 上架状态须为布尔值 true/false` }, 400);
      }
      cleanPlans.push({
        id: def.id,
        name: sanitizeText(match.name || def.name, 24) || def.name,
        priceCny,
        days: rawDays,
        badge: sanitizeText(match.badge ?? "", 16),
        enabled: match.enabled === true,
      });
    }
    if (!cleanPlans.some((p) => p.enabled)) return json({ ok: false, error: "至少需要保留 1 个上架中的会员套餐" }, 400);
    const next = { plans: cleanPlans, rev: curRev + 1, updatedAt: new Date().toISOString() };
    const w = await kvPutStrict(kv, "studio_cfg_plans", next);
    if (!w.ok) return json({ ok: false, error: "保存套餐价格失败，请重试" }, 503);
    return json({ ok: true, plansConfig: cleanPlans, plansRev: next.rev });
  }

  if (action === "set_update") {
    const curRes = await kvGetObjStrict(kv, "studio_cfg_upd");
    if (!curRes.ok) return json({ ok: false, error: "读取旧版本配置失败，请稍后重试" }, 503);
    const prev = curRes.found && curRes.value ? curRes.value : {};
    const version = String(body.version || "").trim();
    const minVersion = String(body.minVersion || "1.0.0").trim();
    const semverRe = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
    if (!semverRe.test(version)) return json({ ok: false, error: "最新版本号格式不正确（例如：3.5.0）" }, 400);
    if (!semverRe.test(minVersion)) return json({ ok: false, error: "最低兼容版本号格式不正确（例如：1.0.0）" }, 400);
    const downloadUrl = String(body.downloadUrl || "").trim();
    if (downloadUrl) {
      try {
        const u = new URL(downloadUrl);
        if (u.protocol !== "https:") return json({ ok: false, error: "下载地址必须为 https:// 开头" }, 400);
      } catch {
        return json({ ok: false, error: "下载地址格式不正确" }, 400);
      }
    }
    let updaterFeedUrl = "";
    if (body.clearUpdaterFeedUrl === true) {
      updaterFeedUrl = "";
    } else if (typeof body.updaterFeedUrl === "string") {
      updaterFeedUrl = body.updaterFeedUrl.trim().replace(/\/+$/, "");
      if (updaterFeedUrl) {
        try {
          const u = new URL(updaterFeedUrl);
          if (u.protocol !== "https:") return json({ ok: false, error: "自动更新直链目录必须为 https:// 开头" }, 400);
        } catch {
          return json({ ok: false, error: "自动更新直链目录格式不正确" }, 400);
        }
      }
    } else if (prev.updaterFeedUrl) {
      updaterFeedUrl = String(prev.updaterFeedUrl).trim().replace(/\/+$/, "");
    }
    let sha256 = "";
    if (body.clearSha256 === true) sha256 = "";
    else if (typeof body.sha256 === "string" && body.sha256.trim()) {
      sha256 = body.sha256.trim().toLowerCase();
      if (!/^[a-f0-9]{64}$/.test(sha256)) return json({ ok: false, error: "SHA-256 校验值应为 64 位十六进制字符（可留空）" }, 400);
    } else if (body.sha256 === undefined && prev.version === version && prev.downloadUrl === downloadUrl && prev.sha256) {
      sha256 = String(prev.sha256);
    }
    // P1-05: 开启自动更新直链目录时，强制要求配套有效 64 位 SHA-256 与兜底下载直链，防止下发残缺清单阻断自动更新
    if (updaterFeedUrl && !/^[a-f0-9]{64}$/.test(sha256)) {
      return json({ ok: false, error: "配置自动更新直链目录时，必须同时填写有效的 64 位 SHA-256 安装包校验值" }, 400);
    }
    if (updaterFeedUrl && !downloadUrl) {
      return json({ ok: false, error: "配置自动更新直链目录时，请同时填写 https:// 兜底安装包直链" }, 400);
    }
    const notes = sanitizeText(body.notes || "", 600);
    const announcement = sanitizeText(body.announcement || "", 200);
    const cfg = { version, latestVersion: version, minVersion, notes, downloadUrl, updaterFeedUrl, sha256, announcement, updatedAt: isoDate };
    const w = await kvPutStrict(kv, "studio_cfg_upd", cfg);
    if (!w.ok) return json({ ok: false, error: "保存版本配置失败，请重试" }, 503);
    return json({ ok: true, updateConfig: cfg });
  }

  // 分键零覆盖用户治理：每个子操作只写各自独立物理键，永不覆盖并发付款或其它字段！
  if (action === "set_user") {
    const phone = normalizePhone(body.phone);
    if (!phone) return json({ ok: false, error: "手机号格式不正确" }, 400);
    const sub = String(body.subAction || "").trim();

    // 严格遵守腾讯云 KV 键名 [A-Za-z0-9_]+（不含短横线！）
    const reqId = sanitizeText(body.requestId || "", 48).replace(/[^A-Za-z0-9_]/g, "");
    const idemKey = reqId ? `studio_idem_${reqId}` : "";
    if (idemKey) {
      const ir = await kvGetObjStrict(kv, idemKey);
      if (!ir.ok) return json({ ok: false, error: "幂等状态检查失败，请稍后重试" }, 503);
      if (ir.found && Date.now() < Number(ir.value?.exp || 0)) {
        return json({ ok: true, duplicateIgnored: true });
      }
    }

    const userRes = await kvGetObjStrict(kv, `studio_u_${phone}`);
    if (!userRes.ok) return json({ ok: false, error: "读取用户档案失败，请稍后重试" }, 503);
    const curGov = await readFullUserGovernance(kv, phone, userRes.value);
    if (curGov.govCorrupt) return json({ ok: false, error: "该用户治理档案存在异常，请先核查后再操作" }, 503);
    if (!userRes.found && !curGov.hasAnyGovRecord && sub !== "grant_vip") {
      return json({ ok: false, error: "未找到该手机号用户记录" }, 404);
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    let feishuNotice = "";

    if (sub === "grant_vip") {
      const daysNum = Number(body.days);
      if (!Number.isInteger(daysNum) || !ALLOWED_VIP_DAYS.has(daysNum)) {
        return json({ ok: false, error: "仅支持开通标准会员档位（0=永久，或 7/30/90/180/365/730 天）" }, 400);
      }
      if (curGov.isPermanentVip && daysNum > 0) {
        return json({ ok: false, error: "该用户已是永久专业会员，已拦截有限时长覆盖（如确需降级请先点「撤会员」）" }, 409);
      }
      // P1-R2-03 根治：用 requestId 生成确定性事件键，双并发同 requestId 写同一个键，天然 100% 幂等绝不叠加两次！
      const evId = reqId ? `REQ_${reqId}` : `G${nowMs.toString(36).toUpperCase()}${randomHex(3).toUpperCase()}`;
      const evKey = `studio_admvip_${phone}_${evId}`;
      const exEv = reqId ? await kvGetObjStrict(kv, evKey) : { ok: true, found: false };
      if (!exEv.ok) return json({ ok: false, error: "检查会员开通幂等键失败，请重试" }, 503);
      if (exEv.found) return json({ ok: true, duplicateIgnored: true });
      const wEv = await kvPutStrict(kv, evKey, {
        id: evId,
        kind: daysNum === 0 ? "permanent" : "grant",
        days: daysNum,
        ts: nowMs,
        iso: nowIso,
      });
      if (!wEv.ok) return json({ ok: false, error: "写入会员开通事件失败，请重试" }, 503);
      if (typeof body.remark === "string" && body.remark.trim()) {
        await kvPutStrict(kv, `studio_note_${phone}`, { remark: sanitizeText(body.remark, 120), updatedAt: nowIso });
      } else if (!curGov.remark && !userRes.found) {
        await kvPutStrict(kv, `studio_note_${phone}`, { remark: "老板后台预开通", updatedAt: nowIso });
      }
      feishuNotice = `💎【会员开通】${maskPhone(phone)} 已开通专业会员（${daysNum === 0 ? "永久" : daysNum + " 天"}），时间：${pretty}`;
    } else if (sub === "revoke_vip") {
      const evId = reqId ? `REVR_${reqId}` : `R${nowMs.toString(36).toUpperCase()}${randomHex(3).toUpperCase()}`;
      const evKey = `studio_admvip_${phone}_${evId}`;
      const exEv = reqId ? await kvGetObjStrict(kv, evKey) : { ok: true, found: false };
      if (!exEv.ok) return json({ ok: false, error: "检查撤会员幂等键失败，请重试" }, 503);
      if (!exEv.found) {
        const wEv = await kvPutStrict(kv, evKey, {
          id: evId,
          kind: "revoke",
          days: 0,
          ts: nowMs,
          iso: nowIso,
        });
        if (!wEv.ok) return json({ ok: false, error: "写入撤会员事件失败，请重试" }, 503);
      }
      const wRevLic = await kvPutStrict(kv, `studio_wikilic_rev_${phone}`, { revokedAtMs: Date.now(), updatedAt: nowIso });
      if (!wRevLic.ok) return json({ ok: false, error: "撤销官网同步库授权码失败，请重试" }, 503);
      if (exEv.found) return json({ ok: true, duplicateIgnored: true });
    } else if (sub === "ban") {
      const wBan = await kvPutStrict(kv, `studio_ban_${phone}`, {
        banned: true,
        banReason: sanitizeText(body.reason || "该账号已退费停用或暂停服务，如有疑问请联系作者", 120),
        updatedAt: nowIso,
      });
      if (!wBan.ok) return json({ ok: false, error: "保存封停状态失败，请重试" }, 503);
      const wBanLic = await kvPutStrict(kv, `studio_wikilic_rev_${phone}`, { revokedAtMs: Date.now(), updatedAt: nowIso });
      if (!wBanLic.ok) return json({ ok: false, error: "撤销官网同步库授权码失败，请重试" }, 503);
      const wRev = await kvPutStrict(kv, `studio_rev_${phone}`, {
        sessionRev: curGov.sessionRev + 1,
        devicesClearedAt: curGov.devicesClearedAt,
        maxDevices: curGov.maxDevices,
        updatedAt: nowIso,
      });
      if (!wRev.ok) return json({ ok: false, error: "强制踢下线版本号写入失败，请重试" }, 503);
      feishuNotice = `🚫【账号封停】${maskPhone(phone)} 已被停用并强制下线，时间：${pretty}`;
    } else if (sub === "unban") {
      const wBan = await kvPutStrict(kv, `studio_ban_${phone}`, { banned: false, banReason: "", updatedAt: nowIso });
      if (!wBan.ok) return json({ ok: false, error: "解除封停失败，请重试" }, 503);
    } else if (sub === "force_logout") {
      const wRev = await kvPutStrict(kv, `studio_rev_${phone}`, {
        sessionRev: curGov.sessionRev + 1,
        devicesClearedAt: curGov.devicesClearedAt,
        maxDevices: curGov.maxDevices,
        updatedAt: nowIso,
      });
      if (!wRev.ok) return json({ ok: false, error: "强制下线失败，请重试" }, 503);
    } else if (sub === "clear_devices") {
      const wRev = await kvPutStrict(kv, `studio_rev_${phone}`, {
        sessionRev: curGov.sessionRev + 1,
        devicesClearedAt: nowMs,
        maxDevices: curGov.maxDevices,
        updatedAt: nowIso,
      });
      if (!wRev.ok) return json({ ok: false, error: "清空绑定设备失败，请重试" }, 503);
    } else if (sub === "set_remark") {
      const wNote = await kvPutStrict(kv, `studio_note_${phone}`, {
        remark: sanitizeText(body.remark || "", 120),
        updatedAt: nowIso,
      });
      if (!wNote.ok) return json({ ok: false, error: "保存备注失败，请重试" }, 503);
      if (body.maxDevices !== undefined) {
        // P1-R2-06: maxDevices 物理分键 studio_maxdev_<phone>，绝不触碰 studio_rev_<phone>.sessionRev！
        const wMax = await kvPutStrict(kv, `studio_maxdev_${phone}`, {
          maxDevices: Math.max(1, Math.min(10, Math.floor(Number(body.maxDevices) || 3))),
          updatedAt: nowIso,
        });
        if (!wMax.ok) return json({ ok: false, error: "保存设备上限失败，请重试" }, 503);
      }
    } else {
      return json({ ok: false, error: "不支持的用户操作" }, 400);
    }

    if (idemKey) {
      const wIdem = await kvPutStrict(kv, idemKey, { v: 1, exp: Date.now() + 600 * 1000 });
      if (!wIdem.ok && sub !== "grant_vip" && sub !== "revoke_vip") {
        // grant/revoke 已有确定性事件键天然防重；非事件操作幂等写失败仅告警不阻断已成功提交
      }
    }
    if (feishuNotice) await sendFeishu(env, feishuNotice).catch(() => {});
    const updatedGov = await readFullUserGovernance(kv, phone, userRes.value);
    return json({ ok: true, phone, governance: updatedGov });
  }

  if (action === "list_pending_feishu") {
    if (!hasKv) return json({ ok: false, error: "尚未绑定云端存储空间" }, 503);
    const includeAll = Boolean(body.includeAll);
    const qRes = await listPrefixValuesStrict(kv, "studio_feishu_q_", 25);
    if (!qRes.ok) return json({ ok: false, error: "读取飞书待开通队列失败，请重试" }, 503);
    const rawItems = (qRes.items || [])
      .filter((o) => o && typeof o === "object" && o.orderId && normalizePhone(o.phone));
    const orders = [];
    for (const o of rawItems) {
      const st = String(o.feishuStatus || o.status || "pending").trim();
      if (!includeAll && (st === "granted" || st === "needs_contact" || st === "skipped")) continue;
      const phone = normalizePhone(o.phone);
      if (!includeAll) {
        // 防线：已封号或已退款的订单自动跳过，绝不拉进私密飞书 VIP 空间
        const [banR, refDoneR] = await Promise.all([
          kvGetObjStrict(kv, `studio_ban_${phone}`),
          kvGetObjStrict(kv, `studio_refdone_${o.orderId}`),
        ]);
        if ((banR.ok && banR.found && banR.value?.banned === true) || (refDoneR.ok && refDoneR.found)) {
          const skipObj = {
            ...o,
            status: "skipped",
            feishuStatus: "skipped",
            feishuNote: "该订单已退款或账号已封停，自动跳过飞书拉人",
            feishuUpdatedAt: new Date().toISOString(),
          };
          await kvPutStrict(kv, `studio_feishu_q_${o.orderId}`, skipObj).catch(() => {});
          continue;
        }
      }
      orders.push({
        source: "studio",
        orderId: String(o.orderId),
        phone,
        feishuPhone: phone,
        uid: String(o.uid || ""),
        planId: String(o.planId || "studio_y1"),
        planName: sanitizeText(o.planName || "硅基野人 VIP 实战会员", 40),
        days: Number(o.days || 365),
        amount: Number(o.amountYuan || o.amount || 0),
        amountYuan: Number(o.amountYuan || o.amount || 0),
        channel: String(o.channel || "alipay"),
        provider: String(o.provider || ""),
        paidAt: String(o.paidAt || o.createdAt || ""),
        feishuStatus: st,
        feishuNote: sanitizeText(o.feishuNote || "", 200),
        feishuUpdatedAt: String(o.feishuUpdatedAt || ""),
        feishuGrantedAt: o.feishuGrantedAt || null,
      });
    }
    orders.sort((a, b) => String(a.paidAt || "").localeCompare(String(b.paidAt || "")));
    return json({ ok: true, count: orders.length, orders, truncated: Boolean(qRes.truncated) });
  }

  if (action === "mark_feishu_status") {
    if (!hasKv) return json({ ok: false, error: "尚未绑定云端存储空间" }, 503);
    const orderId = String(body.orderId || "").trim();
    if (!/^[A-Za-z0-9_]{6,64}$/.test(orderId)) return json({ ok: false, error: "无效的订单号格式" }, 400);
    const feishuStatus = String(body.feishuStatus || "").trim();
    const allowed = ["pending", "granted", "needs_contact", "failed", "skipped"];
    if (!allowed.includes(feishuStatus)) return json({ ok: false, error: "无效的飞书开通状态" }, 400);
    const feishuNote = sanitizeText(body.feishuNote || "", 200);
    const qKey = `studio_feishu_q_${orderId}`;
    const qRes = await kvGetObjStrict(kv, qKey);
    if (!qRes.ok) return json({ ok: false, error: "读取飞书队列记录失败，请重试" }, 503);
    if (!qRes.found || !qRes.value) return json({ ok: false, error: "未找到该订单的飞书队列记录" }, 404);
    const cur = qRes.value;
    const prevStatus = String(cur.feishuStatus || cur.status || "pending");
    const nowIso = new Date().toISOString();
    const updated = {
      ...cur,
      status: feishuStatus,
      feishuStatus,
      feishuNote,
      feishuUpdatedAt: nowIso,
      feishuGrantedAt: feishuStatus === "granted" ? (cur.feishuGrantedAt || nowIso) : (cur.feishuGrantedAt || null),
    };
    const w = await kvPutStrict(kv, qKey, updated);
    if (!w.ok) return json({ ok: false, error: "写入飞书开通状态失败，请重试" }, 503);
    if (body.notify !== false && prevStatus !== feishuStatus) {
      const masked = maskPhone(normalizePhone(cur.phone));
      const amt = Number(cur.amountYuan || cur.amount || 0);
      if (feishuStatus === "granted") {
        await sendFeishu(env, `✅【飞书 VIP 自动拉人成功】${masked}（¥${amt} · 订单 ${orderId}）已自动加入私密 VIP 知识库，时间：${pretty}`).catch(() => {});
      } else if (feishuStatus === "needs_contact") {
        await sendFeishu(env, `⚠️【飞书搜不到请手动补拉】买家 ${cur.phone}（¥${amt} · 订单 ${orderId}）官网 310+ 页库与软件 VIP 已秒开，但飞书自动搜不到该手机号，请顺手加飞书好友补拉。说明：${feishuNote || "对方可能关闭手机号搜人"}`).catch(() => {});
      }
    }
    return json({ ok: true, orderId, feishuStatus, feishuGrantedAt: updated.feishuGrantedAt, prevStatus });
  }

  return json({ ok: false, error: "不支持的操作类型" }, 400);
}
