/* EdgeOne Pages Edge Function: /api/studio/pay
 * 硅基野人桌面软件 V3.5.12 动态定价读取、支付宝官方 Vibe Pay（电脑网站支付 RSA2）＋蓝兔双通道下单与零 List 配额防越权查单接口。
 *
 * 免费 KV 配额极致省流 & 资金安全保障：
 *   - query_order 等待付款轮询期间 0 次 kv.list()（全 O(1) kv.get），单笔订单 10 分钟轮询耗费 0 次免费 List 配额！
 *   - 退款裁决键 studio_ref_<orderId> 永远高于收款凭证键 studio_ent_<phone>_<orderId>；主动补查或补偿修复写入失败一律返回 503 重试！
 *   - STUDIO_PAY_NOTIFY_URL 严格校验无 ? 查询串、无 # 锚点、必须 https://，否则回退默认合规地址 https://guijiyeren.com/api/studio/pay-notify！
 *   - enabled 严格要求布尔 true（"false" 字符串绝不当上架），损坏套餐 fail-closed 停售！
 *   - 支付宝官方（alipay_official）全链路纯 WebCrypto RSA2 签名与验签（兼容 EdgeOne Pages V8 隔离环境），并支持同步主动查单 alipay.trade.query！
 */

const DEFAULT_STUDIO_PLANS = [
  { id: "studio_m1", name: "月卡专业会员", priceCny: 59, days: 30, badge: "灵活体验", enabled: false },
  { id: "studio_q1", name: "季卡专业会员", priceCny: 149, days: 90, badge: "立省优惠", enabled: false },
  { id: "studio_y1", name: "硅基野人 VIP 实战会员（年卡）", priceCny: 299, days: 365, badge: "创始早鸟 · 三端通用", enabled: true },
];
const DEFAULT_NOTIFY_URL = "https://guijiyeren.com/api/studio/pay-notify";
const DEFAULT_RETURN_URL = "https://guijiyeren.com/studio-pay-return.html";
const ALIPAY_GATEWAY_URL = "https://openapi.alipay.com/gateway.do";
const FEISHU_VIP_SPACE_URL = "https://guijiyeren.feishu.cn/wiki/XO5rwmM83iJ28VktYo9ctM12nYd";
const TRUSTED_WEB_ORIGINS = new Set([
  "https://vip.guijiyeren.com",
  "https://guijiyeren.com",
  "https://www.guijiyeren.com",
]);

function buildVaultHint(plans) {
  const y1 = Array.isArray(plans) ? plans.find((p) => p && p.id === "studio_y1" && p.enabled === true) : null;
  const priceTxt = y1 ? `¥${y1.priceCny}/年 ` : "";
  return `一次开通三端通用（${priceTxt}）：桌面软件 VIP ＋ 310+ 页官网加密实战库 ＋ 飞书总仓同手机号同步`;
}

function resolveSafeReturnUrl(env, webOrigin = "") {
  const cleanOrigin = String(webOrigin || "").trim().replace(/\/+$/, "").toLowerCase();
  if (TRUSTED_WEB_ORIGINS.has(cleanOrigin)) {
    return `${cleanOrigin}/studio-pay-return.html`;
  }
  const raw = String(env?.STUDIO_PAY_RETURN_URL || "").trim();
  if (!raw) return DEFAULT_RETURN_URL;
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || u.search || u.hash || raw.includes("?") || raw.includes("#")) return DEFAULT_RETURN_URL;
    return u.toString();
  } catch {
    return DEFAULT_RETURN_URL;
  }
}

function resolveSafeNotifyUrl(env) {
  const raw = String(env?.STUDIO_PAY_NOTIFY_URL || "").trim();
  if (!raw) return DEFAULT_NOTIFY_URL;
  try {
    const u = new URL(raw);
    // 蓝兔支付官方硬要求：回调地址必须 https 且不允许携带任何 ?query 参数或 #hash（包括裸 ? / #）
    if (u.protocol !== "https:" || u.search || u.hash || raw.includes("?") || raw.includes("#")) return DEFAULT_NOTIFY_URL;
    return u.toString();
  } catch {
    return DEFAULT_NOTIFY_URL;
  }
}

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

import { getStore } from "@edgeone/pages-blob";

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
          limit: opts.limit || 200,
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

function sanitizeText(raw, maxLen = 64) {
  return String(raw || "").replace(/[\x00-\x1f\x7f\u200b-\u200f\ufeff]/g, "").trim().slice(0, maxLen);
}

function maskPhone(p) {
  const s = String(p || "");
  return /^1[3-9]\d{9}$/.test(s) ? `${s.slice(0, 3)}****${s.slice(7)}` : s;
}

function equalLengthCompare(a, b) {
  const sa = String(a || "");
  const sb = String(b || "");
  if (!sa || !sb || sa.length !== sb.length) return false;
  let diff = 0;
  for (let i = 0; i < sa.length; i++) diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  return diff === 0;
}

function bytesToHex(bytes) {
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function b64urlDecodeToStr(b64u) {
  const pad = b64u.length % 4 === 0 ? "" : "=".repeat(4 - (b64u.length % 4));
  const bin = atob(b64u.replace(/-/g, "+").replace(/_/g, "/") + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function randomHex(byteLen = 4) {
  const buf = new Uint8Array(byteLen);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

async function sha256Hex(str) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(str)));
  return bytesToHex(new Uint8Array(d));
}

async function hmacSha256Hex(secret, msg) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
  return bytesToHex(new Uint8Array(sig));
}

async function hmacSha256B64u(secret, msg) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
  const bytes = new Uint8Array(sig);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function getSessionSecret(env) {
  const dedicated = String(env?.STUDIO_SESSION_SECRET || "").trim();
  if (dedicated.length >= 16) return dedicated;
  const adminTok = String(env?.WIKI_ADMIN_TOKEN || "").trim();
  if (!adminTok) return "";
  return await hmacSha256Hex(adminTok, "GYR-STUDIO-SESSION-KEY-DERIVE-V1");
}

async function verifySessionToken(secret, token) {
  const raw = String(token || "").trim();
  if (!raw.startsWith("GYRS1.")) return null;
  const parts = raw.split(".");
  if (parts.length !== 3) return null;
  const expectedSig = await hmacSha256B64u(secret, `GYRS-SESS-V2|${parts[1]}`);
  if (!equalLengthCompare(expectedSig, parts[2])) return null;
  try {
    const obj = JSON.parse(b64urlDecodeToStr(parts[1]));
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return null;
    if (!obj.phone || !obj.uid || !obj.did || typeof obj.sid !== "string" || !/^[A-Za-z0-9_]{8,64}$/.test(obj.sid)) return null;
    if (!Number.isFinite(Number(obj.exp)) || Date.now() > Number(obj.exp)) return null;
    return obj;
  } catch {
    return null;
  }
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

function alipaySignContent(params, excludeSignType = false) {
  const keys = Object.keys(params || {})
    .filter((k) => {
      if (k === "sign") return false;
      if (excludeSignType && k === "sign_type") return false;
      const v = params[k];
      return v !== undefined && v !== null && String(v) !== "";
    })
    .sort((a, b) => (a < b ? -1 : (a > b ? 1 : 0)));
  return keys.map((k) => `${k}=${params[k]}`).join("&");
}

async function alipaySignRsa2(params, privateKeyB64) {
  const privKey = await crypto.subtle.importKey(
    "pkcs8",
    base64ToUint8(privateKeyB64),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const content = alipaySignContent(params, false);
  const sigBuf = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", privKey, new TextEncoder().encode(content));
  return uint8ToBase64(new Uint8Array(sigBuf));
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
    if (ch === "{") {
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
          else if (c === "{") depth++;
          else if (c === "}") {
            depth--;
            if (depth === 0) { i++; return s.slice(start, i); }
          }
        }
      }
      return null;
    }
    if (ch === "[") {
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
          else if (c === "[") depth++;
          else if (c === "]") {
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

async function alipayVerifyRsa2Text(content, signB64, alipayPubKeyB64) {
  if (!content || !signB64 || !alipayPubKeyB64) return false;
  try {
    const pubKey = await crypto.subtle.importKey(
      "spki",
      base64ToUint8(alipayPubKeyB64),
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"]
    );
    const sigBytes = base64ToUint8(signB64);
    const okRaw = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", pubKey, sigBytes, new TextEncoder().encode(content));
    if (okRaw) return true;
    if (content.includes("\\/")) {
      const unescaped = content.replace(/\\\//g, "/");
      return await crypto.subtle.verify("RSASSA-PKCS1-v1_5", pubKey, sigBytes, new TextEncoder().encode(unescaped));
    }
    return false;
  } catch {
    return false;
  }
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

async function buildAlipayPagePayUrl(alipayCfg, { orderId, feeStr, subject, notifyUrl, returnUrl, nowMs, expireMs }) {
  const safeSubject = sanitizeText(subject || "硅基野人VIP会员", 60).replace(/[/=&?<>]/g, " ").trim() || "硅基野人VIP会员";
  const bizContent = JSON.stringify({
    out_trade_no: orderId,
    product_code: "FAST_INSTANT_TRADE_PAY",
    total_amount: feeStr,
    subject: safeSubject,
    time_expire: bjTimestampFull(expireMs),
  });
  const params = {
    app_id: alipayCfg.appId,
    method: "alipay.trade.page.pay",
    format: "JSON",
    return_url: returnUrl,
    charset: "utf-8",
    sign_type: "RSA2",
    timestamp: bjTimestampFull(nowMs),
    version: "1.0",
    notify_url: notifyUrl,
    biz_content: bizContent,
  };
  const sign = await alipaySignRsa2(params, alipayCfg.privateKey);
  const qs = new URLSearchParams({ ...params, sign }).toString();
  return `${ALIPAY_GATEWAY_URL}?${qs}`;
}

async function queryAlipayTradeStrict(alipayCfg, orderId) {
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
  const sign = await alipaySignRsa2(params, alipayCfg.privateKey);
  const resp = await fetchBodyWithTimeout(ALIPAY_GATEWAY_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded;charset=utf-8" },
    body: new URLSearchParams({ ...params, sign }).toString(),
  }, 6000, "text");
  if (!resp.ok || !resp.text) return { ok: false, error: "alipay_http_error" };
  const extracted = extractTopLevelAlipayResponseStrict(resp.text, "alipay_trade_query_response");
  if (!extracted) return { ok: false, error: "alipay_missing_or_dup_node" };
  const verified = await alipayVerifyRsa2Text(extracted.rawSlice, extracted.sign, alipayCfg.publicKey);
  if (!verified) return { ok: false, error: "alipay_bad_signature" };
  let node = null;
  try { node = JSON.parse(extracted.rawSlice); } catch { return { ok: false, error: "alipay_bad_node_json" }; }
  if (!node || typeof node !== "object" || Array.isArray(node)) return { ok: false, error: "alipay_bad_node" };
  return { ok: true, node };
}

let _validatedAlipayCacheKey = "";
let _validatedAlipayOk = false;
async function validateAlipayKeyPair(alipayCfg) {
  if (!alipayCfg) return false;
  const cacheKey = `${alipayCfg.appId}|${alipayCfg.privateKey.slice(0, 24)}|${alipayCfg.privateKey.length}|${alipayCfg.publicKey.slice(0, 24)}|${alipayCfg.publicKey.length}`;
  if (cacheKey === _validatedAlipayCacheKey) return _validatedAlipayOk;
  try {
    await Promise.all([
      crypto.subtle.importKey("pkcs8", base64ToUint8(alipayCfg.privateKey), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]),
      crypto.subtle.importKey("spki", base64ToUint8(alipayCfg.publicKey), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]),
    ]);
    _validatedAlipayCacheKey = cacheKey;
    _validatedAlipayOk = true;
    return true;
  } catch {
    _validatedAlipayCacheKey = cacheKey;
    _validatedAlipayOk = false;
    return false;
  }
}

async function issueVerifiedWikiLicenseStrict({ env, kv, phone, uid, orderId = "" }) {
  const adminTok = typeof env?.WIKI_ADMIN_TOKEN === "string" ? env.WIKI_ADMIN_TOKEN : "";
  if (!adminTok || !kv || !phone || !uid) return "";
  // 在任何状态读取之前记录 issuedAtMs：并发发生的撤会员/封禁/退款时间必然 >= issuedAtMs，彻底消灭并发签发窗口！
  const issuedAtMs = Date.now();
  const [userRes, banRes, revRecRes, legacyGovRes, admRes, entRes, licRevRes] = await Promise.all([
    kvGetObjStrict(kv, `studio_u_${phone}`),
    kvGetObjStrict(kv, `studio_ban_${phone}`),
    kvGetObjStrict(kv, `studio_rev_${phone}`),
    kvGetObjStrict(kv, `studio_gov_${phone}`),
    listPrefixValuesStrict(kv, `studio_admvip_${phone}_`),
    listPrefixValuesStrict(kv, `studio_ent_${phone}_`),
    kvGetObjStrict(kv, `studio_wikilic_rev_${phone}`),
  ]);
  if (!userRes.ok || !banRes.ok || !revRecRes.ok || !legacyGovRes.ok || !admRes.ok || !entRes.ok || !licRevRes.ok) return "";
  if (!userRes.found || !userRes.value || String(userRes.value.uid || "") !== String(uid)) return "";
  if (licRevRes.found && Number(licRevRes.value?.revokedAtMs || 0) >= issuedAtMs) return "";
  const refSetRes = await loadRefOrderSetStrict(kv, entRes.items);
  if (!refSetRes.ok) return "";

  // 严格校验每一条付费凭证都绑定当前 uid、未退款且已有不可逆 studio_paid_ 落盘证明！
  const committedEnts = [];
  for (let i = 0; i < entRes.items.length; i += 50) {
    const slice = entRes.items.slice(i, i + 50);
    const paidRows = await Promise.all(slice.map((en) => (en?.orderId ? kvGetObjStrict(kv, `studio_paid_${en.orderId}`) : Promise.resolve({ ok: true, found: false }))));
    for (let j = 0; j < slice.length; j++) {
      const en = slice[j];
      if (!paidRows[j].ok) return "";
      if (!en || en.status === "needs_refund" || refSetRes.refSet.has(en.orderId)) continue;
      if (en.uid && String(en.uid) !== String(uid)) continue;
      if (!paidRows[j].found || !paidRows[j].value) continue;
      if (paidRows[j].value.uid && String(paidRows[j].value.uid) !== String(uid)) continue;
      committedEnts.push(en);
    }
  }

  let effOrderId = orderId;
  if (!effOrderId && committedEnts.length) {
    const latestEnt = committedEnts.slice().sort((a, b) => Number(b.paidAtMs || 0) - Number(a.paidAtMs || 0))[0];
    if (latestEnt?.orderId) effOrderId = String(latestEnt.orderId);
  }
  if (orderId) {
    const [oPaid, oRef, oDone] = await Promise.all([
      kvGetObjStrict(kv, `studio_paid_${orderId}`),
      kvGetObjStrict(kv, `studio_ref_${orderId}`),
      kvGetObjStrict(kv, `studio_refdone_${orderId}`),
    ]);
    if (!oPaid.ok || !oRef.ok || !oDone.ok) return "";
    if (!oPaid.found || !oPaid.value || oRef.found || oDone.found) return "";
    if (String(oPaid.value.phone || "") !== String(phone) || String(oPaid.value.uid || "") !== String(uid)) return "";
  }

  const freshState = computeUserLedgerState({
    banRec: banRes.value,
    revRec: revRecRes.value,
    admEvents: admRes.items,
    entEvents: committedEnts,
    refOrderSet: refSetRes.refSet,
    legacyGov: legacyGovRes.value,
    legacyUser: userRes.value,
    nowMs: Date.now(),
  });
  if (!freshState.vipActive || freshState.banned) return "";

  let exp8 = "00000000";
  let expiresAtIso = null;
  if (!freshState.isPermanent) {
    const ms = Date.parse(freshState.vipExpiresAt || "");
    if (!Number.isFinite(ms) || ms <= Date.now()) return "";
    exp8 = new Date(ms).toISOString().slice(0, 10).replace(/-/g, "");
    expiresAtIso = new Date(ms).toISOString();
  }
  const seed = effOrderId || (freshState.isPermanent ? `PERM_${uid}` : `VIP_${uid}_${exp8}`);
  const raw6 = (await hmacSha256Hex(adminTok, `ORD6|${seed}`)).slice(0, 6).toUpperCase();
  const sig10 = (await hmacSha256Hex(adminTok, `GJS2|${exp8}|${raw6}`)).slice(0, 10).toUpperCase();
  const code = `GJS2-${exp8}-${raw6}-${sig10}`;
  const licKey = `studio_wikilic_${code.replace(/[^A-Za-z0-9]/g, "_")}`;
  const wLic = await kvPutStrict(kv, licKey, {
    code,
    phone,
    uid,
    orderId: effOrderId || "",
    status: "active",
    expiresAt: expiresAtIso,
    issuedAtMs,
    issuedAt: new Date(issuedAtMs).toISOString(),
  });
  if (!wLic.ok) return "";
  // 落盘后二次复检：防止签发窗口内并发写入了封禁/撤会员/退款！
  const [postBan, postRev, postRef, postDone] = await Promise.all([
    kvGetObjStrict(kv, `studio_ban_${phone}`),
    kvGetObjStrict(kv, `studio_wikilic_rev_${phone}`),
    effOrderId ? kvGetObjStrict(kv, `studio_ref_${effOrderId}`) : Promise.resolve({ ok: true, found: false }),
    effOrderId ? kvGetObjStrict(kv, `studio_refdone_${effOrderId}`) : Promise.resolve({ ok: true, found: false }),
  ]);
  if (!postBan.ok || !postRev.ok || !postRef.ok || !postDone.ok) return "";
  if ((postBan.found && postBan.value?.banned) || (postRev.found && Number(postRev.value?.revokedAtMs || 0) >= issuedAtMs) || postRef.found || postDone.found) {
    return "";
  }
  return code;
}

async function ensureFeishuQueueIdempotent(kv, ord, paidAtIso) {
  if (!kv || !ord?.orderId) return false;
  const qKey = `studio_feishu_q_${ord.orderId}`;
  const ex = await kvGetObjStrict(kv, qKey);
  if (ex.ok && ex.found) return true;
  const w = await kvPutStrict(kv, qKey, {
    orderId: ord.orderId,
    phone: ord.phone,
    uid: ord.uid,
    planName: ord.planName,
    days: ord.days,
    amountYuan: ord.amountYuan,
    channel: ord.channel || "alipay",
    provider: ord.provider || "",
    paidAt: paidAtIso || ord.paidAt || new Date().toISOString(),
    status: "pending",
    createdAt: new Date().toISOString(),
  });
  return Boolean(w.ok);
}

async function readFeishuQueueStatus(kv, orderId) {
  if (!kv || !orderId) return { feishuStatus: "pending", feishuNote: "", feishuSpaceUrl: FEISHU_VIP_SPACE_URL };
  const r = await kvGetObjStrict(kv, `studio_feishu_q_${orderId}`);
  if (!r.ok || !r.found || !r.value) {
    return { feishuStatus: "pending", feishuNote: "", feishuSpaceUrl: FEISHU_VIP_SPACE_URL };
  }
  const st = String(r.value.status || "pending").trim();
  return {
    feishuStatus: (st === "granted" || st === "needs_contact") ? st : "pending",
    feishuNote: sanitizeText(r.value.note || "", 120),
    feishuSpaceUrl: FEISHU_VIP_SPACE_URL,
  };
}

function bjTimeParts(nowMs = Date.now()) {
  const bj = new Date(nowMs + 8 * 3600 * 1000);
  const y = bj.getUTCFullYear();
  const m = String(bj.getUTCMonth() + 1).padStart(2, "0");
  const d = String(bj.getUTCDate()).padStart(2, "0");
  const h = String(bj.getUTCHours()).padStart(2, "0");
  const mi = String(bj.getUTCMinutes()).padStart(2, "0");
  return { dayKey: `${y}${m}${d}`, hourKey: `${y}${m}${d}${h}`, date: `${y}-${m}-${d}`, pretty: `${y}-${m}-${d} ${h}:${mi}` };
}

function parsePaidAtMs(rawTime, fallbackMs = Date.now()) {
  const s = String(rawTime || "").trim();
  if (!s) return fallbackMs;
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/);
  if (m) {
    const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]) - 8, Number(m[5]), Number(m[6]));
    if (Number.isFinite(ms) && Math.abs(ms - fallbackMs) < 365 * 86400000) return ms;
  }
  const parsed = Date.parse(s);
  if (Number.isFinite(parsed) && Math.abs(parsed - fallbackMs) < 365 * 86400000) return parsed;
  return fallbackMs;
}

async function kvGetObjStrict(kv, key) {
  try {
    const raw = await kv.get(key);
    if (raw === null || raw === undefined) return { ok: true, found: false, value: null };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: false, corrupt: true, error: "storage_corrupt_value" };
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

async function listPrefixValuesStrict(kv, prefix, maxPages = 20) {
  if (typeof kv.list !== "function") return { ok: true, items: [], truncated: false };
  const keys = [];
  let cursor = undefined;
  let truncated = false;
  try {
    for (let page = 0; page < maxPages; page++) {
      const res = await kv.list({ prefix, limit: 200, ...(cursor ? { cursor } : {}) });
      const arr = Array.isArray(res?.keys) ? res.keys : [];
      for (const it of arr) {
        const name = String(it?.name || it?.key || it || "");
        if (name.startsWith(prefix)) keys.push(name);
      }
      if (!res?.cursor || res?.list_complete === true) break;
      if (res.cursor === cursor) { truncated = true; break; }
      cursor = res.cursor;
      if (page === maxPages - 1) truncated = true;
    }
    if (truncated) return { ok: false, truncated: true, error: "kv_list_truncated" };
    const items = [];
    for (let i = 0; i < keys.length; i += 50) {
      const rows = await Promise.all(keys.slice(i, i + 50).map((k) => kvGetObjStrict(kv, k)));
      for (const r of rows) {
        if (!r.ok) return { ok: false, error: r.error };
        if (r.found && r.value) items.push(r.value);
      }
    }
    return { ok: true, items, truncated: false };
  } catch (e) {
    return { ok: false, error: e?.message || "kv_list_failed" };
  }
}

async function loadRefOrderSetStrict(kv, entItems) {
  const refSet = new Set();
  const ids = Array.from(new Set((entItems || []).map((e) => e?.orderId).filter(Boolean)));
  for (let i = 0; i < ids.length; i += 50) {
    const batch = ids.slice(i, i + 50);
    const [refRows, doneRows] = await Promise.all([
      Promise.all(batch.map((oid) => kvGetObjStrict(kv, `studio_ref_${oid}`))),
      Promise.all(batch.map((oid) => kvGetObjStrict(kv, `studio_refdone_${oid}`))),
    ]);
    for (let j = 0; j < batch.length; j++) {
      if (!refRows[j].ok || !doneRows[j].ok) return { ok: false, error: refRows[j].error || doneRows[j].error };
      if (refRows[j].found || doneRows[j].found) refSet.add(batch[j]);
    }
  }
  return { ok: true, refSet };
}

function readExpiringInt(rec, nowMs = Date.now()) {
  if (!rec || typeof rec !== "object") return 0;
  const exp = Number(rec.exp || 0);
  if (exp > 0 && nowMs >= exp) return 0;
  const n = Number(rec.v || 0);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

function filterActiveDevices(devices, clearedAtMs, nowMs = Date.now()) {
  const list = Array.isArray(devices) ? devices : [];
  return list.filter((d) => {
    if (!d || !d.deviceId) return false;
    if (d.expMs && Number.isFinite(Number(d.expMs)) && nowMs > Number(d.expMs)) return false;
    if (!clearedAtMs) return true;
    const issued = Number(d.issuedAtMs || Date.parse(d.lastSeenAt || d.firstSeenAt || "") || 0);
    return issued > clearedAtMs;
  });
}

function computeUserLedgerState({ banRec, revRec, admEvents, entEvents, refOrderSet, legacyGov, legacyUser, nowMs = Date.now() }) {
  const banned = banRec ? Boolean(banRec.banned) : (legacyGov?.banned !== undefined ? Boolean(legacyGov.banned) : Boolean(legacyUser?.banned));
  const banReason = banRec ? String(banRec.banReason || "") : String(legacyGov?.banReason || legacyUser?.banReason || "");
  const sessionRev = Math.max(1, Number(revRec?.sessionRev || 0), Number(legacyGov?.sessionRev || 0), Number(legacyUser?.sessionRev || 0));
  const devicesClearedAt = Math.max(0, Number(revRec?.devicesClearedAt || 0), Number(legacyGov?.devicesClearedAt || 0));
  const legacyBase = legacyGov && legacyGov.tier !== undefined ? legacyGov : legacyUser;
  let isPermanent = Boolean(legacyBase && legacyBase.tier === "vip" && !legacyBase.vipExpiresAt);
  let expMs = 0;
  if (legacyBase && legacyBase.tier === "vip" && legacyBase.vipExpiresAt) {
    const p = Date.parse(legacyBase.vipExpiresAt);
    if (Number.isFinite(p)) expMs = p;
  }
  const events = [];
  for (const ev of (admEvents || [])) {
    if (!ev || typeof ev !== "object") continue;
    events.push({ ts: Number(ev.ts || Date.parse(ev.iso || "") || 0), sortId: `A_${String(ev.id || "")}`, kind: String(ev.kind || ""), days: Number(ev.days || 0) });
  }
  for (const en of (entEvents || [])) {
    if (!en || typeof en !== "object" || en.status === "needs_refund") continue;
    if (refOrderSet && refOrderSet.has(en.orderId)) continue;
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
  const vipActive = !banned && (isPermanent || expMs > nowMs);
  return {
    banned,
    banReason,
    sessionRev,
    devicesClearedAt,
    isPermanent: Boolean(isPermanent),
    vipActive,
    vipExpiresAt: vipActive ? (isPermanent ? null : new Date(expMs).toISOString()) : null,
  };
}

// Fail-closed：严格布尔判断 enabled === true，损坏或字符串 "false" 均停售！
function parseStoredPlansFailClosed(rawList) {
  if (!Array.isArray(rawList)) return { ok: false, error: "plans_corrupt" };
  const out = [];
  for (const def of DEFAULT_STUDIO_PLANS) {
    const item = rawList.find((x) => x && typeof x === "object" && String(x.id || "").trim() === def.id);
    if (!item) {
      out.push({ ...def, enabled: false, corrupt: true });
      continue;
    }
    const rawPrice = item.priceCny;
    const rawDays = item.days;
    const priceCny = typeof rawPrice === "number" ? Math.round(rawPrice * 100) / 100 : NaN;
    const validPrice = typeof rawPrice === "number" && Number.isFinite(rawPrice) && Number.isFinite(priceCny) && priceCny >= 1 && priceCny <= 99999;
    const validDays = typeof rawDays === "number" && Number.isInteger(rawDays) && rawDays >= 1 && rawDays <= 3650;
    const validEnabled = typeof item.enabled === "boolean";
    if (!validPrice || !validDays || !validEnabled) {
      out.push({ ...def, enabled: false, corrupt: true });
      continue;
    }
    out.push({
      id: def.id,
      name: sanitizeText(item.name || "", 24) || def.name,
      priceCny,
      days: rawDays,
      badge: sanitizeText(item.badge ?? "", 16),
      enabled: item.enabled === true,
    });
  }
  return { ok: true, plans: out };
}

async function readPlansStrict(kv) {
  if (!kv) return { ok: true, plans: DEFAULT_STUDIO_PLANS.map((p) => ({ ...p })), rev: 0 };
  const r = await kvGetObjStrict(kv, "studio_cfg_plans");
  if (!r.ok) return { ok: false, error: r.error };
  if (!r.found || !r.value) return { ok: true, plans: DEFAULT_STUDIO_PLANS.map((p) => ({ ...p })), rev: 0 };
  const parsed = parseStoredPlansFailClosed(r.value.plans);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  return { ok: true, plans: parsed.plans, rev: Number(r.value.rev || 0) };
}

async function getPayChannels(env) {
  const alipayAppId = String(env?.ALIPAY_APP_ID || "").trim();
  const alipayPrivateKey = stripPemKey(env?.ALIPAY_PRIVATE_KEY || `${env?.ALIPAY_PRIVATE_KEY_P1 || ""}${env?.ALIPAY_PRIVATE_KEY_P2 || ""}`);
  const alipayPublicKey = stripPemKey(env?.ALIPAY_PUBLIC_KEY || "");
  const alipaySellerId = String(env?.ALIPAY_SELLER_ID || "").trim();
  const candAlipay = (/^\d{14,24}$/.test(alipayAppId) && alipayPrivateKey.length >= 200 && alipayPublicKey.length >= 200)
    ? { appId: alipayAppId, privateKey: alipayPrivateKey, publicKey: alipayPublicKey, sellerId: alipaySellerId }
    : null;
  const hasAlipayOfficial = candAlipay ? await validateAlipayKeyPair(candAlipay) : false;

  const isLantuLegacy = String(env?.PAY_PROVIDER || "").trim().toLowerCase() === "lantu";
  const wxMchId = String(env?.LANTU_WX_MCH_ID || (isLantuLegacy ? env?.PAY_APP_ID : "") || "").trim();
  const wxKey = String(env?.LANTU_WX_KEY || (isLantuLegacy ? env?.PAY_SECRET : "") || "").trim();
  const aliMchId = String(env?.LANTU_ALI_MCH_ID || "").trim();
  const aliKey = String(env?.LANTU_ALI_KEY || "").trim();

  const channels = [];
  const providers = {};
  if (hasAlipayOfficial) {
    channels.push("alipay");
    providers.alipay = "alipay_official";
  }
  if (wxMchId && wxKey) {
    channels.push("wechat");
    providers.wechat = "lantu_wechat";
  }
  if (!hasAlipayOfficial && aliMchId && aliKey) {
    channels.push("alipay");
    providers.alipay = "lantu_alipay";
  }
  return {
    alipayOfficial: hasAlipayOfficial ? candAlipay : null,
    hasAlipayOfficial,
    wxMchId,
    wxKey,
    aliMchId,
    aliKey,
    channels,
    providers,
    configured: channels.length > 0,
  };
}

async function fetchBodyWithTimeout(url, init = {}, timeoutMs = 10000, mode = "json") {
  const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const tid = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch {} }, timeoutMs) : null;
  try {
    const opts = { ...init };
    if (ctrl) opts.signal = ctrl.signal;
    const resp = await fetch(url, opts);
    if (mode === "text") {
      const text = await resp.text().catch((err) => { if (ctrl?.signal?.aborted) throw err; return ""; });
      return { ok: resp.ok, status: resp.status, text };
    }
    const data = await resp.json().catch((err) => { if (ctrl?.signal?.aborted) throw err; return null; });
    return { ok: resp.ok, status: resp.status, data };
  } finally {
    if (tid !== null) clearTimeout(tid);
  }
}

function dispatchFeishuNonBlocking(context, env, text) {
  const hook = String(env?.FEISHU_STUDIO_WEBHOOK || env?.FEISHU_WEBHOOK_URL || "").trim();
  if (!/^https:\/\/open\.(feishu\.cn|larksuite\.com)\/open-apis\/bot\/v2\/hook\/[A-Za-z0-9_-]{8,}$/i.test(hook)) return;
  const job = fetchBodyWithTimeout(hook, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ msg_type: "text", content: { text: String(text || "").slice(0, 1200) } }),
  }, 4000, "text").catch(() => {});
  if (context && typeof context.waitUntil === "function") {
    try { context.waitUntil(job); } catch {}
  }
}

// 轻量 O(1) 鉴权：0 次 kv.list()！用于高频 query_order 轮询，彻底保护免费 KV 月配额！
async function authenticateStudioUserLight(request, body, secret, kv) {
  const authHeader = String(request.headers.get("authorization") || "");
  const rawTok = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : String(body?.sessionToken || "").trim();
  const tok = await verifySessionToken(secret, rawTok);
  if (!tok) return { ok: false, status: 401, kicked: true, error: "请先用手机号验证码登录后再开通或续费会员" };
  if (!kv) return { ok: false, status: 503, transientError: true, error: "云端存储暂不可用，请稍后重试" };

  const devHash = (await sha256Hex(`dev|${tok.did}`)).slice(0, 16);
  const [userRes, banRes, revRecRes, legacyGovRes, revSidRes, devKeyRes] = await Promise.all([
    kvGetObjStrict(kv, `studio_u_${tok.phone}`),
    kvGetObjStrict(kv, `studio_ban_${tok.phone}`),
    kvGetObjStrict(kv, `studio_rev_${tok.phone}`),
    kvGetObjStrict(kv, `studio_gov_${tok.phone}`),
    kvGetObjStrict(kv, `studio_revsid_${tok.sid}`),
    kvGetObjStrict(kv, `studio_dev_${tok.phone}_${devHash}`),
  ]);
  if (!userRes.ok || !banRes.ok || !revRecRes.ok || !legacyGovRes.ok || !revSidRes.ok || !devKeyRes.ok) {
    return { ok: false, status: 503, transientError: true, error: "账号状态核验暂忙，请稍后重试" };
  }
  if (revSidRes.found) return { ok: false, status: 401, kicked: true, error: "当前登录已退出，请重新验证手机号登录" };
  if (!userRes.found || !userRes.value || String(userRes.value.uid || "") !== String(tok.uid || "")) {
    return { ok: false, status: 401, kicked: true, error: "登录态异常，请重新验证手机号登录" };
  }
  const banRec = banRes.value;
  const g = legacyGovRes.value || {};
  const banned = banRec ? Boolean(banRec.banned) : (g.banned !== undefined ? Boolean(g.banned) : Boolean(userRes.value.banned));
  const banReason = banRec ? String(banRec.banReason || "") : String(g.banReason || userRes.value.banReason || "");
  if (banned) return { ok: false, status: 403, kicked: true, banned: true, error: banReason || "该账号已被暂停使用，暂无法充值" };

  const sessionRev = Math.max(1, Number(revRecRes.value?.sessionRev || 0), Number(g.sessionRev || 0), Number(userRes.value.sessionRev || 0));
  if (sessionRev !== Number(tok.rev || 0)) {
    return { ok: false, status: 401, kicked: true, error: "登录状态已重置，请重新验证手机号登录" };
  }
  const devicesClearedAt = Math.max(0, Number(revRecRes.value?.devicesClearedAt || 0), Number(g.devicesClearedAt || 0));
  let devValid = false;
  if (devKeyRes.found && devKeyRes.value) {
    const dk = devKeyRes.value;
    const issued = Number(dk.issuedAtMs || 0);
    devValid = !dk.revoked && dk.deviceId === tok.did && dk.sid === tok.sid && (!devicesClearedAt || issued > devicesClearedAt) && (!dk.expMs || Date.now() <= Number(dk.expMs));
  } else {
    const activeDevs = filterActiveDevices(userRes.value.devices, devicesClearedAt);
    devValid = Boolean(activeDevs.find((d) => d && d.deviceId === tok.did && d.sid === tok.sid));
  }
  if (!devValid) return { ok: false, status: 401, kicked: true, error: "当前电脑登录已失效，请重新验证手机号登录" };
  return { ok: true, tok, user: userRes.value, banRec, revRec: revRecRes.value, legacyGov: legacyGovRes.value };
}

async function computeFreshVipForPhone(kv, phone, { banRec, revRec, legacyGov, legacyUser }) {
  const [admRes, entRes] = await Promise.all([
    listPrefixValuesStrict(kv, `studio_admvip_${phone}_`),
    listPrefixValuesStrict(kv, `studio_ent_${phone}_`),
  ]);
  if (!admRes.ok || !entRes.ok) return { ok: false, error: "ledger_read_failed" };
  const refSetRes = await loadRefOrderSetStrict(kv, entRes.items);
  if (!refSetRes.ok) return { ok: false, error: "ref_read_failed" };
  const state = computeUserLedgerState({
    banRec,
    revRec,
    admEvents: admRes.items,
    entEvents: entRes.items,
    refOrderSet: refSetRes.refSet,
    legacyGov,
    legacyUser,
  });
  return { ok: true, state, admItems: admRes.items, entItems: entRes.items, refOrderSet: refSetRes.refSet };
}

async function settlePaidOrderStrict({ context, env, kv, ord, paidFeeCents, tradeNo, paidAtMs }) {
  if (Number(paidFeeCents) !== Number(ord.amountCents)) return { ok: false, status: 400, error: "amount mismatch" };
  const orderId = ord.orderId;
  const nowMs = Date.now();
  const entKey = `studio_ent_${ord.phone}_${orderId}`;
  const paidKey = `studio_paid_${orderId}`;
  const refKey = `studio_ref_${orderId}`;
  const refDoneKey = `studio_refdone_${orderId}`;
  const ordKey = `studio_ord_${orderId}`;

  const [existingEntRes, existingPaidRes, existingRefRes, existingRefDoneRes, userRes, banRes, legacyGovRes, admRes, entListRes] = await Promise.all([
    kvGetObjStrict(kv, entKey),
    kvGetObjStrict(kv, paidKey),
    kvGetObjStrict(kv, refKey),
    kvGetObjStrict(kv, refDoneKey),
    kvGetObjStrict(kv, `studio_u_${ord.phone}`),
    kvGetObjStrict(kv, `studio_ban_${ord.phone}`),
    kvGetObjStrict(kv, `studio_gov_${ord.phone}`),
    listPrefixValuesStrict(kv, `studio_admvip_${ord.phone}_`),
    listPrefixValuesStrict(kv, `studio_ent_${ord.phone}_`),
  ]);
  if (!existingEntRes.ok || !existingPaidRes.ok || !existingRefRes.ok || !existingRefDoneRes.ok || !userRes.ok || !banRes.ok || !legacyGovRes.ok || !admRes.ok || !entListRes.ok) {
    return { ok: false, status: 503, retry: true };
  }
  const refSetRes = await loadRefOrderSetStrict(kv, entListRes.items);
  if (!refSetRes.ok) return { ok: false, status: 503, retry: true };
  const refOrderSet = refSetRes.refSet;
  if (existingRefRes.found || existingRefDoneRes.found) refOrderSet.add(orderId);

  // P0-01 根治：与 pay-notify.js 严格共用同一结算规则 —— 账号暂不可见时永久停留在可自愈的 paid_provisioning（永不写不可逆待退款），账号同步后立即可正常开通；仅真实 uid 冲突才进入待退款！
  const userUidMismatch = Boolean(userRes.found && userRes.value && ord.uid && String(userRes.value.uid || "") !== String(ord.uid));
  const userMissing = !userRes.found || !userRes.value;
  const ACCOUNT_SYNC_ALERT_MS = 180 * 1000;
  const missingSinceMs = Number(ord.accountMissingSinceMs || nowMs);
  const preState = computeUserLedgerState({
    banRec: banRes.value,
    admEvents: admRes.items,
    entEvents: entListRes.items.filter((e) => e.orderId !== orderId),
    refOrderSet,
    legacyGov: legacyGovRes.value,
    legacyUser: userRes.value,
    nowMs,
  });

  let entRec = existingEntRes.found ? existingEntRes.value : null;
  const alreadyCommittedPaid = Boolean(
    !existingRefRes.found
    && !existingRefDoneRes.found
    && (existingPaidRes.found || (entRec && entRec.status === "active" && ord.status === "paid"))
  );
  // R01: 只要已存在不可逆 studio_paid_ 证明（或旧单已是 active+paid）且无退款键，绝不因旧快照+后续永久升级/封禁而反转待退款！
  if (alreadyCommittedPaid) {
    const pObj = existingPaidRes.value || {};
    if (ord.status !== "paid") {
      const wRepair = await kvPutStrict(kv, ordKey, {
        ...ord,
        status: "paid",
        needsRefund: false,
        refundReason: "",
        paidAt: pObj.paidAt || entRec?.paidAt || ord.paidAt || new Date(paidAtMs).toISOString(),
        paidAtMs: pObj.paidAtMs || entRec?.paidAtMs || paidAtMs,
        grantedAt: pObj.grantedAt || entRec?.grantedAt || new Date(nowMs).toISOString(),
        tradeNo: tradeNo || pObj.tradeNo || entRec?.tradeNo || ord.tradeNo || "",
        newVipExpiresAt: pObj.newVipExpiresAt || ord.newVipExpiresAt || null,
      });
      if (!wRepair.ok) return { ok: false, status: 503, retry: true };
    }
    return {
      ok: true,
      finalRef: null,
      status: "paid",
      newVipExpiresAt: pObj.newVipExpiresAt || ord.newVipExpiresAt || null,
      paidAt: pObj.paidAt || entRec?.paidAt || ord.paidAt || "",
    };
  }
  const isFirst = !entRec;
  if (userMissing && !entRec && !existingRefRes.found && !existingRefDoneRes.found && !preState.banned && !preState.isPermanent) {
    const needAlert = !ord.accountSyncAlerted && (nowMs - missingSinceMs >= ACCOUNT_SYNC_ALERT_MS);
    await kvPutStrict(kv, ordKey, {
      ...ord,
      status: "paid_provisioning",
      needsRefund: false,
      refundReason: "",
      provisioningReason: "awaiting_account_sync",
      accountMissingSinceMs: missingSinceMs,
      accountSyncAlerted: Boolean(ord.accountSyncAlerted || needAlert),
      paidAt: ord.paidAt || new Date(paidAtMs).toISOString(),
      paidAtMs: ord.paidAtMs || paidAtMs,
      tradeNo: tradeNo || ord.tradeNo || "",
    });
    if (needAlert) {
      dispatchFeishuNonBlocking(
        context,
        env,
        `⏳【付款待账号同步提醒】¥${ord.amountYuan}\n订单号：${orderId}\n手机：${maskPhone(ord.phone)}\n说明：已收款超过 3 分钟但云端暂未读到账号档案，订单保持「权益补发中」，账号同步后将自动开通（未误入退款）。`
      );
    }
    return { ok: false, status: 503, retry: true, provisioning: true };
  }
  let refundReason = existingRefRes.found ? String(existingRefRes.value.reason || "") : "";
  if (!refundReason) {
    if (preState.banned) refundReason = "banned_user_late_pay";
    else if (!entRec && preState.isPermanent) refundReason = "permanent_vip_late_pay";
    else if (!entRec && userUidMismatch) refundReason = "account_missing_or_mismatch";
  }

  let refRec = existingRefRes.found ? existingRefRes.value : null;
  let refDoneRec = existingRefDoneRes.found ? existingRefDoneRes.value : null;
  const needsRefundVerdict = Boolean(refDoneRec || refRec || refundReason || entRec?.status === "needs_refund");
  const paidAtIso = entRec?.paidAt || new Date(paidAtMs).toISOString();
  const grantedAtIso = entRec?.grantedAt || new Date(nowMs).toISOString();

  const buildEntObj = (isRef) => ({
    orderId,
    phone: ord.phone,
    uid: ord.uid,
    planId: ord.planId,
    planName: ord.planName,
    channel: ord.channel || "wechat",
    mchId: ord.mchId || "",
    amountCents: ord.amountCents,
    amountYuan: ord.amountYuan,
    days: ord.days,
    paidAtMs: entRec?.paidAtMs || paidAtMs,
    paidAt: paidAtIso,
    tradeNo,
    status: isRef ? "needs_refund" : "active",
    refundReason: isRef ? (refundReason || entRec?.refundReason || "late_pay_review") : "",
    grantedAt: grantedAtIso,
  });

  // 分支 A：已判定需退款 -> 写 studio_ref_ 前先做 happens-before 复检 paidKey（防止并行快照读穿导致已提交订单被误判待退款！）
  if (needsRefundVerdict) {
    if (!refRec && !refDoneRec) {
      const recheckPaid = await kvGetObjStrict(kv, paidKey);
      if (!recheckPaid.ok) return { ok: false, status: 503, retry: true };
      if (recheckPaid.found && recheckPaid.value) {
        if (ord.status !== "paid") {
          const wRepA = await kvPutStrict(kv, ordKey, {
            ...ord,
            status: "paid",
            needsRefund: false,
            refundReason: "",
            paidAt: recheckPaid.value.paidAt || paidAtIso,
            paidAtMs: recheckPaid.value.paidAtMs || paidAtMs,
            grantedAt: recheckPaid.value.grantedAt || grantedAtIso,
            tradeNo: tradeNo || recheckPaid.value.tradeNo || ord.tradeNo || "",
            newVipExpiresAt: recheckPaid.value.newVipExpiresAt || ord.newVipExpiresAt || null,
          });
          if (!wRepA.ok) return { ok: false, status: 503, retry: true, provisioning: true };
        }
        return {
          ok: true,
          finalRef: null,
          status: "paid",
          newVipExpiresAt: recheckPaid.value.newVipExpiresAt || ord.newVipExpiresAt || null,
          paidAt: recheckPaid.value.paidAt || paidAtIso,
        };
      }
    }
    refOrderSet.add(orderId);
    if (!refRec && !refDoneRec) {
      refRec = {
        orderId,
        phone: ord.phone,
        uid: ord.uid,
        planId: ord.planId,
        planName: ord.planName,
        channel: ord.channel || "wechat",
        amountCents: ord.amountCents,
        amountYuan: ord.amountYuan,
        days: ord.days,
        tradeNo,
        reason: refundReason || entRec?.refundReason || "late_pay_review",
        status: "pending_refund",
        paidAt: paidAtIso,
        createdAt: new Date(nowMs).toISOString(),
        resolvedAt: null,
        resolvedNote: "",
      };
      const wRef = await kvPutStrict(kv, refKey, refRec);
      if (!wRef.ok) return { ok: false, status: 503, retry: true };
    }
    if (!entRec) {
      entRec = buildEntObj(true);
      const wEnt = await kvPutStrict(kv, entKey, entRec);
      if (!wEnt.ok) return { ok: false, status: 503, retry: true };
    }
    const checkDone1 = await kvGetObjStrict(kv, refDoneKey);
    if (!checkDone1.ok) return { ok: false, status: 503, retry: true };
    if (checkDone1.found) refDoneRec = checkDone1.value;
    let stA = (refDoneRec || refRec?.status === "refunded")
      ? "refunded"
      : (refRec?.reason === "banned_user_late_pay" ? "paid_but_banned" : "paid_needs_refund");
    const wOrdA = await kvPutStrict(kv, ordKey, {
      ...ord,
      status: stA,
      needsRefund: stA !== "refunded",
      refundReason: refRec ? String(refRec.reason || "") : "",
      paidAt: paidAtIso,
      paidAtMs: entRec.paidAtMs,
      grantedAt: grantedAtIso,
      tradeNo: tradeNo || ord.tradeNo || "",
      newVipExpiresAt: null,
    });
    if (!wOrdA.ok) return { ok: false, status: 503, retry: true };
    if (stA !== "refunded") {
      const checkDone2 = await kvGetObjStrict(kv, refDoneKey);
      if (!checkDone2.ok) return { ok: false, status: 503, retry: true };
      if (checkDone2.found && checkDone2.value) {
        refDoneRec = checkDone2.value;
        stA = "refunded";
        const wOrdDone = await kvPutStrict(kv, ordKey, {
          ...ord,
          status: "refunded",
          needsRefund: false,
          refundedAt: refDoneRec.resolvedAt || new Date().toISOString(),
          refundReason: refRec ? String(refRec.reason || "") : "",
          paidAt: paidAtIso,
          paidAtMs: entRec.paidAtMs,
          grantedAt: grantedAtIso,
          tradeNo: tradeNo || ord.tradeNo || "",
          newVipExpiresAt: null,
        });
        if (!wOrdDone.ok) return { ok: false, status: 503, retry: true };
      }
    }
    return { ok: true, finalRef: refDoneRec || refRec, status: stA, newVipExpiresAt: null, paidAt: paidAtIso };
  }

  // 分支 B（正常入账严格两阶段提交，R02：先写 paid_provisioning -> 落盘 active studio_ent_ -> 升格 paid）：
  const candEnt = entRec || buildEntObj(false);
  const allEntsPreview = entListRes.items.filter((e) => e.orderId !== orderId).concat([candEnt]);
  const previewState = computeUserLedgerState({
    banRec: banRes.value,
    admEvents: admRes.items,
    entEvents: allEntsPreview,
    refOrderSet,
    legacyGov: legacyGovRes.value,
    legacyUser: userRes.value,
    nowMs,
  });

  if (ord.status !== "paid" && ord.status !== "paid_provisioning") {
    const wOrdProv = await kvPutStrict(kv, ordKey, {
      ...ord,
      status: "paid_provisioning",
      needsRefund: false,
      refundReason: "",
      paidAt: paidAtIso,
      paidAtMs: candEnt.paidAtMs,
      grantedAt: grantedAtIso,
      tradeNo: tradeNo || ord.tradeNo || "",
      newVipExpiresAt: previewState.vipExpiresAt,
    });
    if (!wOrdProv.ok) return { ok: false, status: 503, retry: true };
  }

  // 阶段 2（写入 active studio_ent_ 之前复检 ban + ref + refdone + paid）
  const [midBan, midRef, midDone, midPaid] = await Promise.all([
    kvGetObjStrict(kv, `studio_ban_${ord.phone}`),
    kvGetObjStrict(kv, refKey),
    kvGetObjStrict(kv, refDoneKey),
    kvGetObjStrict(kv, paidKey),
  ]);
  if (!midBan.ok || !midRef.ok || !midDone.ok || !midPaid.ok) return { ok: false, status: 503, retry: true };
  if (midPaid.found && !midRef.found && !midDone.found) {
    const wRepairMid = await kvPutStrict(kv, ordKey, {
      ...ord,
      status: "paid",
      needsRefund: false,
      refundReason: "",
      paidAt: midPaid.value?.paidAt || paidAtIso,
      paidAtMs: midPaid.value?.paidAtMs || candEnt.paidAtMs,
      grantedAt: midPaid.value?.grantedAt || grantedAtIso,
      tradeNo: tradeNo || midPaid.value?.tradeNo || ord.tradeNo || "",
      newVipExpiresAt: midPaid.value?.newVipExpiresAt || previewState.vipExpiresAt,
    });
    if (!wRepairMid.ok) return { ok: false, status: 503, retry: true };
    return { ok: true, finalRef: null, status: "paid", newVipExpiresAt: midPaid.value?.newVipExpiresAt || previewState.vipExpiresAt, paidAt: midPaid.value?.paidAt || paidAtIso };
  }
  let effDone = midDone.found ? midDone.value : null;
  let effRef = midRef.found ? midRef.value : null;
  if (!effDone && !effRef && midBan.found && midBan.value?.banned) {
    const midPaid2 = await kvGetObjStrict(kv, paidKey);
    if (!midPaid2.ok) return { ok: false, status: 503, retry: true, provisioning: true };
    if (midPaid2.found && midPaid2.value) {
      const wRepMid2 = await kvPutStrict(kv, ordKey, {
        ...ord,
        status: "paid",
        needsRefund: false,
        refundReason: "",
        paidAt: midPaid2.value.paidAt || paidAtIso,
        paidAtMs: midPaid2.value.paidAtMs || candEnt.paidAtMs,
        grantedAt: midPaid2.value.grantedAt || grantedAtIso,
        tradeNo: tradeNo || midPaid2.value.tradeNo || ord.tradeNo || "",
        newVipExpiresAt: midPaid2.value.newVipExpiresAt || previewState.vipExpiresAt,
      });
      if (!wRepMid2.ok) return { ok: false, status: 503, retry: true, provisioning: true };
      return { ok: true, finalRef: null, status: "paid", newVipExpiresAt: midPaid2.value.newVipExpiresAt || previewState.vipExpiresAt, paidAt: midPaid2.value.paidAt || paidAtIso };
    }
    effRef = {
      orderId,
      phone: ord.phone,
      uid: ord.uid,
      planId: ord.planId,
      planName: ord.planName,
      channel: ord.channel || "wechat",
      amountCents: ord.amountCents,
      amountYuan: ord.amountYuan,
      days: ord.days,
      tradeNo,
      reason: "banned_user_late_pay",
      status: "pending_refund",
      paidAt: paidAtIso,
      createdAt: new Date(nowMs).toISOString(),
      resolvedAt: null,
      resolvedNote: "",
    };
    const wMidRef = await kvPutStrict(kv, refKey, effRef);
    if (!wMidRef.ok) return { ok: false, status: 503, retry: true };
  }
  if (effDone || effRef) {
    let effStatus = (effDone || effRef?.status === "refunded")
      ? "refunded"
      : (effRef?.reason === "banned_user_late_pay" ? "paid_but_banned" : "paid_needs_refund");
    const wOrdFix = await kvPutStrict(kv, ordKey, {
      ...ord,
      status: effStatus,
      needsRefund: effStatus !== "refunded",
      refundReason: effRef ? String(effRef.reason || "") : "",
      paidAt: paidAtIso,
      paidAtMs: candEnt.paidAtMs,
      grantedAt: grantedAtIso,
      tradeNo: tradeNo || ord.tradeNo || "",
      newVipExpiresAt: null,
    });
    if (!wOrdFix.ok) return { ok: false, status: 503, retry: true };
    if (effStatus !== "refunded") {
      const postFixDone = await kvGetObjStrict(kv, refDoneKey);
      if (!postFixDone.ok) return { ok: false, status: 503, retry: true };
      if (postFixDone.found && postFixDone.value) {
        effDone = postFixDone.value;
        effStatus = "refunded";
        const wRefDoneOrd = await kvPutStrict(kv, ordKey, {
          ...ord,
          status: "refunded",
          needsRefund: false,
          refundedAt: effDone.resolvedAt || new Date().toISOString(),
          refundReason: effRef ? String(effRef.reason || "") : "",
          paidAt: paidAtIso,
          paidAtMs: candEnt.paidAtMs,
          grantedAt: grantedAtIso,
          tradeNo: tradeNo || ord.tradeNo || "",
          newVipExpiresAt: null,
        });
        if (!wRefDoneOrd.ok) return { ok: false, status: 503, retry: true };
      }
    }
    return { ok: true, finalRef: effDone || effRef, status: effStatus, newVipExpiresAt: null, paidAt: paidAtIso };
  }

  // 阶段 3（确认未封禁且无退款裁决后才落盘 active studio_ent_！）
  if (!entRec) {
    entRec = candEnt;
    const wEnt = await kvPutStrict(kv, entKey, entRec);
    if (!wEnt.ok) return { ok: false, status: 503, retry: true, provisioning: true };
  }

  // 阶段 4：落盘 active 凭证后复检 ban + ref + refdone + paid
  const [finBan, finRef, finDone, finPaid] = await Promise.all([
    kvGetObjStrict(kv, `studio_ban_${ord.phone}`),
    kvGetObjStrict(kv, refKey),
    kvGetObjStrict(kv, refDoneKey),
    kvGetObjStrict(kv, paidKey),
  ]);
  if (!finBan.ok || !finRef.ok || !finDone.ok || !finPaid.ok) return { ok: false, status: 503, retry: true, provisioning: true };
  if (finPaid.found && !finRef.found && !finDone.found) {
    const wRepairFin = await kvPutStrict(kv, ordKey, {
      ...ord,
      status: "paid",
      needsRefund: false,
      refundReason: "",
      paidAt: finPaid.value?.paidAt || paidAtIso,
      paidAtMs: finPaid.value?.paidAtMs || entRec.paidAtMs,
      grantedAt: finPaid.value?.grantedAt || grantedAtIso,
      tradeNo: tradeNo || finPaid.value?.tradeNo || ord.tradeNo || "",
      newVipExpiresAt: finPaid.value?.newVipExpiresAt || previewState.vipExpiresAt,
    });
    if (!wRepairFin.ok) return { ok: false, status: 503, retry: true, provisioning: true };
    return { ok: true, finalRef: null, status: "paid", newVipExpiresAt: finPaid.value?.newVipExpiresAt || previewState.vipExpiresAt, paidAt: finPaid.value?.paidAt || paidAtIso };
  }
  effDone = finDone.found ? finDone.value : null;
  effRef = finRef.found ? finRef.value : null;
  if (!effDone && !effRef && finBan.found && finBan.value?.banned) {
    const finPaid2 = await kvGetObjStrict(kv, paidKey);
    if (!finPaid2.ok) return { ok: false, status: 503, retry: true, provisioning: true };
    if (finPaid2.found && finPaid2.value) {
      const wRepFin2 = await kvPutStrict(kv, ordKey, {
        ...ord,
        status: "paid",
        needsRefund: false,
        refundReason: "",
        paidAt: finPaid2.value.paidAt || paidAtIso,
        paidAtMs: finPaid2.value.paidAtMs || entRec.paidAtMs,
        grantedAt: finPaid2.value.grantedAt || grantedAtIso,
        tradeNo: tradeNo || finPaid2.value.tradeNo || ord.tradeNo || "",
        newVipExpiresAt: finPaid2.value.newVipExpiresAt || previewState.vipExpiresAt,
      });
      if (!wRepFin2.ok) return { ok: false, status: 503, retry: true, provisioning: true };
      return { ok: true, finalRef: null, status: "paid", newVipExpiresAt: finPaid2.value.newVipExpiresAt || previewState.vipExpiresAt, paidAt: finPaid2.value.paidAt || paidAtIso };
    }
    effRef = {
      orderId,
      phone: ord.phone,
      uid: ord.uid,
      planId: ord.planId,
      planName: ord.planName,
      channel: ord.channel || "wechat",
      amountCents: ord.amountCents,
      amountYuan: ord.amountYuan,
      days: ord.days,
      tradeNo,
      reason: "banned_user_late_pay",
      status: "pending_refund",
      paidAt: paidAtIso,
      createdAt: new Date(nowMs).toISOString(),
      resolvedAt: null,
      resolvedNote: "",
    };
    const wFinRef = await kvPutStrict(kv, refKey, effRef);
    if (!wFinRef.ok) return { ok: false, status: 503, retry: true };
  }
  if (effDone || effRef) {
    let effStatus = (effDone || effRef?.status === "refunded")
      ? "refunded"
      : (effRef?.reason === "banned_user_late_pay" ? "paid_but_banned" : "paid_needs_refund");
    const wOrdFix2 = await kvPutStrict(kv, ordKey, {
      ...ord,
      status: effStatus,
      needsRefund: effStatus !== "refunded",
      refundReason: effRef ? String(effRef.reason || "") : "",
      paidAt: paidAtIso,
      paidAtMs: entRec.paidAtMs,
      grantedAt: grantedAtIso,
      tradeNo: tradeNo || ord.tradeNo || "",
      newVipExpiresAt: null,
    });
    if (!wOrdFix2.ok) return { ok: false, status: 503, retry: true };
    if (effStatus !== "refunded") {
      const postFixDone2 = await kvGetObjStrict(kv, refDoneKey);
      if (!postFixDone2.ok) return { ok: false, status: 503, retry: true };
      if (postFixDone2.found && postFixDone2.value) {
        effDone = postFixDone2.value;
        effStatus = "refunded";
        const wRefDoneOrd2 = await kvPutStrict(kv, ordKey, {
          ...ord,
          status: "refunded",
          needsRefund: false,
          refundedAt: effDone.resolvedAt || new Date().toISOString(),
          refundReason: effRef ? String(effRef.reason || "") : "",
          paidAt: paidAtIso,
          paidAtMs: entRec.paidAtMs,
          grantedAt: grantedAtIso,
          tradeNo: tradeNo || ord.tradeNo || "",
          newVipExpiresAt: null,
        });
        if (!wRefDoneOrd2.ok) return { ok: false, status: 503, retry: true };
      }
    }
    return { ok: true, finalRef: effDone || effRef, status: effStatus, newVipExpiresAt: null, paidAt: paidAtIso };
  }

  // 阶段 5（单点线性化终态提交）：先落盘不可逆 studio_paid_ 证明（唯一提交点）-> 升格 studio_ord_ 为 paid
  // 提交后仅复检已存在的 studio_ref_ / studio_refdone_（绝不因提交之后的后续封禁反向撤销已入账实收！）
  const wPaidProof = await kvPutStrict(kv, paidKey, {
    orderId,
    phone: ord.phone,
    uid: ord.uid,
    channel: ord.channel || "wechat",
    amountCents: ord.amountCents,
    amountYuan: ord.amountYuan,
    paidAt: paidAtIso,
    paidAtMs: entRec.paidAtMs,
    grantedAt: grantedAtIso,
    tradeNo: tradeNo || ord.tradeNo || "",
    newVipExpiresAt: previewState.vipExpiresAt,
  });
  if (!wPaidProof.ok) return { ok: false, status: 503, retry: true, provisioning: true };
  const wOrdCommit = await kvPutStrict(kv, ordKey, {
    ...ord,
    status: "paid",
    needsRefund: false,
    refundReason: "",
    paidAt: paidAtIso,
    paidAtMs: entRec.paidAtMs,
    grantedAt: grantedAtIso,
    tradeNo: tradeNo || ord.tradeNo || "",
    newVipExpiresAt: previewState.vipExpiresAt,
  });
  if (!wOrdCommit.ok) return { ok: false, status: 503, retry: true, provisioning: true };
  const [postRef, postDone] = await Promise.all([
    kvGetObjStrict(kv, refKey),
    kvGetObjStrict(kv, refDoneKey),
  ]);
  if (!postRef.ok || !postDone.ok) return { ok: false, status: 503, retry: true, provisioning: true };
  const rObj = postRef.found ? postRef.value : null;
  if (postDone.found || rObj) {
    let stFin = (postDone.found || rObj?.status === "refunded")
      ? "refunded"
      : (rObj?.reason === "banned_user_late_pay" ? "paid_but_banned" : "paid_needs_refund");
    const wRevert = await kvPutStrict(kv, ordKey, {
      ...ord,
      status: stFin,
      needsRefund: stFin !== "refunded",
      refundedAt: postDone.found ? (postDone.value?.resolvedAt || new Date().toISOString()) : undefined,
      refundReason: rObj ? String(rObj.reason || "") : "",
      paidAt: paidAtIso,
      paidAtMs: entRec.paidAtMs,
      grantedAt: grantedAtIso,
      tradeNo: tradeNo || ord.tradeNo || "",
      newVipExpiresAt: null,
    });
    if (!wRevert.ok) return { ok: false, status: 503, retry: true };
    if (stFin !== "refunded") {
      const postRevDone = await kvGetObjStrict(kv, refDoneKey);
      if (!postRevDone.ok) return { ok: false, status: 503, retry: true };
      if (postRevDone.found && postRevDone.value) {
        stFin = "refunded";
        const wRevDone = await kvPutStrict(kv, ordKey, {
          ...ord,
          status: "refunded",
          needsRefund: false,
          refundedAt: postRevDone.value.resolvedAt || new Date().toISOString(),
          refundReason: rObj ? String(rObj.reason || "") : "",
          paidAt: paidAtIso,
          paidAtMs: entRec.paidAtMs,
          grantedAt: grantedAtIso,
          tradeNo: tradeNo || ord.tradeNo || "",
          newVipExpiresAt: null,
        });
        if (!wRevDone.ok) return { ok: false, status: 503, retry: true };
        return { ok: true, finalRef: postRevDone.value, status: "refunded", newVipExpiresAt: null, paidAt: paidAtIso };
      }
    }
    return { ok: true, finalRef: (postDone.found ? postDone.value : rObj), status: stFin, newVipExpiresAt: null, paidAt: paidAtIso };
  }

  await ensureFeishuQueueIdempotent(kv, ord, paidAtIso);
  if (isFirst) {
    const chLabel = ord.channel === "alipay" ? (ord.provider === "alipay_official" ? "支付宝官方" : "支付宝") : "微信";
    const { pretty } = bjTimeParts(nowMs);
    dispatchFeishuNonBlocking(
      context,
      env,
      `💰【软件${chLabel}自动收款到账】¥${ord.amountYuan}\n套餐：${ord.planName}（+${ord.days} 天）\n手机：${maskPhone(ord.phone)}（软件 VIP ＋ 官网 310+ 页总仓已秒开，完整号见官网后台）\n订单号：${orderId}\n时间：${pretty}`
    );
  }
  return { ok: true, finalRef: null, status: "paid", newVipExpiresAt: previewState.vipExpiresAt, paidAt: paidAtIso };
}

export async function onRequestGet(context) {
  const { env } = context;
  const kv = resolveStudioKv(env);
  const plansRes = await readPlansStrict(kv);
  if (!plansRes.ok) return json({ ok: false, error: "读取套餐价格暂忙，请稍后重试" }, 503);
  const payCfg = await getPayChannels(env);
  const enabledPlans = plansRes.plans.filter((p) => p.enabled === true);
  return json({
    ok: true,
    payConfigured: Boolean(kv && payCfg.configured && enabledPlans.length > 0),
    channels: payCfg.channels,
    providers: payCfg.providers,
    plans: enabledPlans,
    allPlans: plansRes.plans,
    vipVaultHint: buildVaultHint(plansRes.plans),
    wikiUrl: "https://guijiyeren.com/wiki/",
    supportWechat: "guijiyeren",
  });
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const kv = resolveStudioKv(env);

  let body;
  try { body = await request.json(); }
  catch { return json({ ok: false, error: "请求格式异常" }, 400); }
  const action = String(body?.action || "plans").trim();
  if (action === "plans") return await onRequestGet(context);

  const secret = await getSessionSecret(env);
  if (!secret) return json({ ok: false, error: "云端账号服务尚未就绪，请联系作者" }, 503);

  if (action === "my_wiki_pass") {
    const auth = await authenticateStudioUserLight(request, body, secret, kv);
    if (!auth.ok) return json({ ok: false, kicked: Boolean(auth.kicked), banned: Boolean(auth.banned), transientError: Boolean(auth.transientError), error: auth.error }, auth.status);
    const ledger = await computeFreshVipForPhone(kv, auth.tok.phone, {
      banRec: auth.banRec, revRec: auth.revRec, legacyGov: auth.legacyGov, legacyUser: auth.user,
    });
    if (!ledger.ok) return json({ ok: false, transientError: true, error: "核验会员状态暂忙，请稍后重试" }, 503);
    if (!ledger.state.vipActive) {
      return json({ ok: false, error: "开通 VIP 实战会员后即可自动获取 310+ 页官网同步总仓专属授权码。" }, 403);
    }
    const wikiLicenseCode = await issueVerifiedWikiLicenseStrict({
      env,
      kv,
      phone: auth.tok.phone,
      uid: auth.tok.uid,
    });
    if (!wikiLicenseCode) return json({ ok: false, error: "官网同步总仓授权码服务暂未就绪或账号状态已变更，请稍后再试" }, 403);
    return json({
      ok: true,
      wikiLicenseCode,
      wikiUrl: "https://guijiyeren.com/wiki/",
      vipExpiresAt: ledger.state.vipExpiresAt,
      isPermanent: ledger.state.isPermanent,
    });
  }

  if (action === "create_order") {
    const auth = await authenticateStudioUserLight(request, body, secret, kv);
    if (!auth.ok) return json({ ok: false, kicked: Boolean(auth.kicked), banned: Boolean(auth.banned), transientError: Boolean(auth.transientError), error: auth.error }, auth.status);

    const ledger = await computeFreshVipForPhone(kv, auth.tok.phone, {
      banRec: auth.banRec, revRec: auth.revRec, legacyGov: auth.legacyGov, legacyUser: auth.user,
    });
    if (!ledger.ok) return json({ ok: false, transientError: true, error: "核验会员状态暂忙，请稍后重试" }, 503);
    if (ledger.state.isPermanent) {
      return json({ ok: false, alreadyPermanent: true, error: "您当前已是永久专业会员，无需重复充值。" }, 409);
    }

    const payCfg = await getPayChannels(env);
    if (!payCfg.configured) {
      return json({ ok: false, payNotConfigured: true, error: "在线收银台正在维护中，请点下方联系作者微信开通，或直接输入已有会员授权码。" }, 503);
    }

    const plansRes = await readPlansStrict(kv);
    if (!plansRes.ok) return json({ ok: false, transientError: true, error: "读取最新套餐价格失败，请稍后重试" }, 503);
    const planId = sanitizeText(body.planId || "", 24);
    const plan = plansRes.plans.find((p) => p.id === planId && p.enabled === true);
    if (!plan) return json({ ok: false, error: "所选套餐已调整或暂不可售，请刷新后重选" }, 400);

    // O03: 价格/天数一致性校验——若老板在买家选单期间实时改价，明确返回 409 让客户端刷新确认，绝不静默按新价扣款！
    const planCentsCheck = Math.round(plan.priceCny * 100);
    if (body.expectedPriceCny !== undefined && body.expectedPriceCny !== null && body.expectedPriceCny !== "") {
      const expCents = Math.round(Number(body.expectedPriceCny) * 100);
      const expDaysProvided = body.expectedDays !== undefined && body.expectedDays !== null && body.expectedDays !== "";
      const expDays = expDaysProvided ? Math.round(Number(body.expectedDays)) : plan.days;
      if (!Number.isFinite(expCents) || expCents !== planCentsCheck || !Number.isFinite(expDays) || expDays !== plan.days) {
        return json({
          ok: false,
          priceChanged: true,
          latestPriceCny: plan.priceCny,
          latestDays: plan.days,
          error: "套餐价格或有效期刚刚已更新，已为您刷新最新方案，请核对后再点支付。",
        }, 409);
      }
    }

    const { hourKey } = bjTimeParts();
    const rateKey = `studio_ordrate_${hourKey}_${auth.tok.phone}`;
    const rateRes = await kvGetObjStrict(kv, rateKey);
    if (!rateRes.ok) return json({ ok: false, transientError: true, error: "下单限流服务暂忙，请稍后重试" }, 503);
    const curOrders = readExpiringInt(rateRes.value);
    if (curOrders >= 12) return json({ ok: false, error: "本小时下单次数过多，请稍后再试" }, 429);
    const wRate = await kvPutStrict(kv, rateKey, { v: curOrders + 1, exp: Date.now() + 4000 * 1000 });
    if (!wRate.ok) return json({ ok: false, transientError: true, error: "下单服务暂忙，请稍后重试" }, 503);

    const reqChannel = String(body.channel || "").trim().toLowerCase();
    const actualChannel = payCfg.channels.includes(reqChannel) ? reqChannel : payCfg.channels[0];
    const provider = payCfg.providers[actualChannel] || "";

    const orderId = `GYS${Date.now().toString(36).toUpperCase()}${randomHex(4).toUpperCase()}`;
    const amountCents = Math.round(plan.priceCny * 100);
    const amountYuan = Number((amountCents / 100).toFixed(2));
    const feeStr = amountYuan.toFixed(2);
    const notifyUrl = resolveSafeNotifyUrl(env);
    const returnUrl = resolveSafeReturnUrl(env, body.webOrigin);
    const wechatId = sanitizeText(body.wechatId || "", 48);
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    if (provider === "alipay_official" && payCfg.alipayOfficial) {
      const expireMs = nowMs + 15 * 60 * 1000;
      const expiresAt = new Date(expireMs).toISOString();
      let payUrl = "";
      try {
        payUrl = await buildAlipayPagePayUrl(payCfg.alipayOfficial, {
          orderId,
          feeStr,
          subject: `硅基野人-${plan.name}`,
          notifyUrl,
          returnUrl,
          nowMs,
          expireMs,
        });
      } catch {
        return json({ ok: false, transientError: true, error: "支付宝收款签名生成失败，请稍后重试" }, 502);
      }

      const orderRec = {
        orderId,
        phone: auth.tok.phone,
        uid: auth.tok.uid,
        planId: plan.id,
        planName: plan.name,
        amountCents,
        amountYuan,
        days: plan.days,
        channel: "alipay",
        provider: "alipay_official",
        mchId: payCfg.alipayOfficial.appId,
        ...(wechatId ? { wechatId } : {}),
        status: "pending",
        needsRefund: false,
        refundReason: "",
        createdAt: nowIso,
        expiresAt,
        paidAt: null,
        paidAtMs: 0,
        grantedAt: null,
        tradeNo: "",
        newVipExpiresAt: null,
      };
      const wOrd = await kvPutStrict(kv, `studio_ord_${orderId}`, orderRec);
      if (!wOrd.ok) return json({ ok: false, transientError: true, error: "保存订单记录失败，请勿付款并重试" }, 503);

      return json({
        ok: true,
        orderId,
        planId: plan.id,
        planName: plan.name,
        amountYuan,
        amountCents,
        days: plan.days,
        channel: "alipay",
        provider: "alipay_official",
        payUrl,
        codeUrl: "",
        qrImg: "",
        expiresAt,
      });
    }

    const useAli = actualChannel === "alipay";
    const mchId = useAli ? payCfg.aliMchId : payCfg.wxMchId;
    const mchKey = useAli ? payCfg.aliKey : payCfg.wxKey;
    const endpoint = useAli ? "https://api.ltzf.cn/api/alipay/native" : "https://api.ltzf.cn/api/wxpay/native";
    const expiresAt = new Date(nowMs + 10 * 60 * 1000).toISOString();

    const reqSigned = {
      mch_id: mchId,
      out_trade_no: orderId,
      total_fee: feeStr,
      body: `硅基野人软件-${plan.name}`,
      timestamp: String(Math.floor(nowMs / 1000)),
      notify_url: notifyUrl,
    };
    const formObj = {
      ...reqSigned,
      attach: `${plan.id}_${auth.tok.uid}`,
      time_expire: "10m",
      sign: lantuSign(reqSigned, mchKey),
    };

    let lantuResp;
    try {
      const resp = await fetchBodyWithTimeout(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(formObj).toString(),
      }, 10000, "json");
      lantuResp = resp.data;
    } catch {
      return json({ ok: false, transientError: true, error: "连接收款网关超时，请稍后重试" }, 502);
    }

    if (!lantuResp || Number(lantuResp.code) !== 0 || !lantuResp.data) {
      return json({ ok: false, error: sanitizeText(lantuResp?.msg || "创建付款码失败，请稍后重试", 100) }, 502);
    }
    const d = lantuResp.data;
    let qrImg = "";
    let codeUrl = "";
    if (typeof d === "string") {
      const ds = d.trim();
      if (/^weixin:\/\//i.test(ds) || /^https?:\/\/qr\.alipay\.com\//i.test(ds)) codeUrl = ds;
      else qrImg = ds;
    } else if (d && typeof d === "object") {
      qrImg = String(d.QRcode_url || d.qr_code || "").trim();
      codeUrl = String(d.code_url || "").trim();
    }
    if (!qrImg && !codeUrl) return json({ ok: false, error: "收款网关未返回有效二维码，请稍后重试" }, 502);

    const orderRec = {
      orderId,
      phone: auth.tok.phone,
      uid: auth.tok.uid,
      planId: plan.id,
      planName: plan.name,
      amountCents,
      amountYuan,
      days: plan.days,
      channel: actualChannel,
      provider: useAli ? "lantu_alipay" : "lantu_wechat",
      mchId,
      ...(wechatId ? { wechatId } : {}),
      status: "pending",
      needsRefund: false,
      refundReason: "",
      createdAt: nowIso,
      expiresAt,
      paidAt: null,
      paidAtMs: 0,
      grantedAt: null,
      tradeNo: "",
      newVipExpiresAt: null,
    };
    const wOrd = await kvPutStrict(kv, `studio_ord_${orderId}`, orderRec);
    if (!wOrd.ok) return json({ ok: false, transientError: true, error: "保存订单记录失败，请勿支付刚才的二维码并重试" }, 503);

    return json({ ok: true, orderId, planId: plan.id, planName: plan.name, amountYuan, amountCents, days: plan.days, channel: actualChannel, provider: orderRec.provider, codeUrl, qrImg, payUrl: "", expiresAt });
  }

  // P1-R2-07: 高频轮询零 kv.list()！全部 O(1) kv.get，只在到账后才算一次最新到期日！
  if (action === "query_order") {
    const auth = await authenticateStudioUserLight(request, body, secret, kv);
    if (!auth.ok) return json({ ok: false, kicked: Boolean(auth.kicked), banned: Boolean(auth.banned), transientError: Boolean(auth.transientError), error: auth.error }, auth.status);

    const orderId = sanitizeText(body.orderId || "", 40);
    if (!/^[A-Za-z0-9_]{8,40}$/.test(orderId)) return json({ ok: false, error: "订单号格式不正确" }, 400);

    const [ordRes, entRes, paidRes, refRes, refDoneRes] = await Promise.all([
      kvGetObjStrict(kv, `studio_ord_${orderId}`),
      kvGetObjStrict(kv, `studio_ent_${auth.tok.phone}_${orderId}`),
      kvGetObjStrict(kv, `studio_paid_${orderId}`),
      kvGetObjStrict(kv, `studio_ref_${orderId}`),
      kvGetObjStrict(kv, `studio_refdone_${orderId}`),
    ]);
    if (!ordRes.ok || !entRes.ok || !paidRes.ok || !refRes.ok || !refDoneRes.ok) return json({ ok: false, transientError: true, error: "查询订单状态暂忙，请稍后重试" }, 503);
    if (!ordRes.found || !ordRes.value) return json({ ok: false, error: "未找到该订单记录" }, 404);
    const ord = ordRes.value;
    if (ord.phone !== auth.tok.phone || ord.uid !== auth.tok.uid) return json({ ok: false, error: "无权查询该订单" }, 403);

    // 1. 单调格最高优先级：studio_refdone_ > studio_ref_ > studio_ent_！
    if (refDoneRes.found && refDoneRes.value) {
      const done = refDoneRes.value;
      if (ord.status !== "refunded") {
        const wFix = await kvPutStrict(kv, `studio_ord_${orderId}`, { ...ord, status: "refunded", needsRefund: false, refundedAt: done.resolvedAt || new Date().toISOString() });
        if (!wFix.ok) return json({ ok: false, transientError: true, error: "订单退款状态同步中，请稍后重试" }, 503);
      }
      return json({ ok: true, orderId, status: "refunded", needsRefund: false, error: "该笔订单已原路退款处理完成。" });
    }
    if (refRes.found && refRes.value) {
      const rf = refRes.value;
      if (rf.status === "refunded") {
        if (ord.status !== "refunded") {
          const wFix = await kvPutStrict(kv, `studio_ord_${orderId}`, { ...ord, status: "refunded", needsRefund: false, refundedAt: rf.resolvedAt || new Date().toISOString() });
          if (!wFix.ok) return json({ ok: false, transientError: true, error: "订单退款状态同步中，请稍后重试" }, 503);
        }
        return json({ ok: true, orderId, status: "refunded", needsRefund: false, error: "该笔订单已原路退款处理完成。" });
      }
      let refStatus = rf.reason === "banned_user_late_pay" ? "paid_but_banned" : "paid_needs_refund";
      if (ord.status !== refStatus || !ord.needsRefund) {
        const wFix = await kvPutStrict(kv, `studio_ord_${orderId}`, { ...ord, status: refStatus, needsRefund: true, refundReason: rf.reason || "" });
        if (!wFix.ok) return json({ ok: false, transientError: true, error: "退款队列同步中，请稍后重试" }, 503);
        const postRefDone = await kvGetObjStrict(kv, `studio_refdone_${orderId}`);
        if (!postRefDone.ok) return json({ ok: false, transientError: true, error: "退款完成态核验暂忙，请稍后重试" }, 503);
        if (postRefDone.found && postRefDone.value) {
          const wDone = await kvPutStrict(kv, `studio_ord_${orderId}`, {
            ...ord,
            status: "refunded",
            needsRefund: false,
            refundedAt: postRefDone.value.resolvedAt || new Date().toISOString(),
            refundReason: rf.reason || "",
          });
          if (!wDone.ok) return json({ ok: false, transientError: true, error: "订单退款状态同步中，请稍后重试" }, 503);
          return json({ ok: true, orderId, status: "refunded", needsRefund: false, error: "该笔订单已原路退款处理完成。" });
        }
      }
      return json({
        ok: true,
        orderId,
        status: refStatus,
        needsRefund: true,
        error: rf.reason === "permanent_vip_late_pay"
          ? "您当前已是永久专业会员，本笔重复付款已列入后台待退款核对，请联系作者安排原路退回。"
          : "该笔付款已列入后台待退款核对，请联系作者处理。",
      });
    }

    // 2. 已有收款凭证 studio_ent_<phone>_<orderId>：若上次 studio_ord_ 写失败，此处严格补写并校验（P0-R2-03）！
    if (entRes.found && entRes.value) {
      const en = entRes.value;
      if (en.status === "needs_refund") {
        // 凭证标记需退款但缺少 studio_ref_ -> 立即补齐退款队列键，失败返回 503！
        const repaired = await settlePaidOrderStrict({ context, env, kv, ord, paidFeeCents: ord.amountCents, tradeNo: en.tradeNo || "", paidAtMs: en.paidAtMs || Date.now() });
        if (!repaired.ok) return json({ ok: false, transientError: true, error: "退款记录写入暂忙，请稍后重试" }, 503);
        return json({
          ok: true,
          orderId,
          status: repaired.status,
          needsRefund: repaired.status !== "refunded",
          error: repaired.status === "refunded" ? "该笔订单已原路退款处理完成。" : "该笔付款已列入后台待退款核对，请联系作者处理。",
        });
      }
      // 计算最新真实到期时间（仅到账后做这一次账本汇总）
      const ledger = await computeFreshVipForPhone(kv, auth.tok.phone, { banRec: auth.banRec, revRec: auth.revRec, legacyGov: auth.legacyGov, legacyUser: auth.user });
      if (!ledger.ok) return json({ ok: false, transientError: true, error: "核验会员有效期暂忙，请稍后重试" }, 503);
      // 再次防止在读 refRes 与算 ledger 之间的极短窗口被并发写进 studio_ref_ / studio_refdone_（单调格：refdone 永远最优先！）
      if (ledger.refOrderSet && ledger.refOrderSet.has(orderId)) {
        const [rfNow, doneNow] = await Promise.all([
          kvGetObjStrict(kv, `studio_ref_${orderId}`),
          kvGetObjStrict(kv, `studio_refdone_${orderId}`),
        ]);
        if (!rfNow.ok || !doneNow.ok) {
          return json({ ok: false, transientError: true, error: "订单状态同步中，请稍后重试" }, 503);
        }
        if (doneNow.found && doneNow.value) {
          if (ord.status !== "refunded") {
            const wDoneOrd = await kvPutStrict(kv, `studio_ord_${orderId}`, {
              ...ord,
              status: "refunded",
              needsRefund: false,
              refundedAt: doneNow.value.resolvedAt || new Date().toISOString(),
              refundReason: rfNow.found && rfNow.value ? String(rfNow.value.reason || "") : (ord.refundReason || ""),
            });
            if (!wDoneOrd.ok) return json({ ok: false, transientError: true, error: "订单退款状态同步中，请稍后重试" }, 503);
          }
          return json({ ok: true, orderId, status: "refunded", needsRefund: false, error: "该笔订单已原路退款处理完成。" });
        }
        if (rfNow.found && rfNow.value) {
          const st = rfNow.value.status === "refunded" ? "refunded" : (rfNow.value.reason === "banned_user_late_pay" ? "paid_but_banned" : "paid_needs_refund");
          return json({
            ok: true,
            orderId,
            status: st,
            needsRefund: st !== "refunded",
            error: st === "refunded" ? "该笔订单已原路退款处理完成。" : "该笔付款已列入后台待退款核对，请联系作者处理。",
          });
        }
        return json({ ok: false, transientError: true, error: "订单状态同步中，请稍后重试" }, 503);
      }
      if (ord.status !== "paid" || !ord.paidAt || !paidRes.found) {
        if (!paidRes.found) {
          // 写 studio_paid_ 提交点之前先复检 ban / ref / refdone / paidKey：未提交前被封禁则绝不写 studio_paid_！
          const [preBan, preRef, preDone, prePaid2] = await Promise.all([
            kvGetObjStrict(kv, `studio_ban_${ord.phone}`),
            kvGetObjStrict(kv, `studio_ref_${orderId}`),
            kvGetObjStrict(kv, `studio_refdone_${orderId}`),
            kvGetObjStrict(kv, `studio_paid_${orderId}`),
          ]);
          if (!preBan.ok || !preRef.ok || !preDone.ok || !prePaid2.ok) {
            if (ord.status === "paid_provisioning") {
              return json({ ok: true, orderId, status: "paid_provisioning", planName: ord.planName, amountYuan: ord.amountYuan, days: ord.days, channel: ord.channel || "wechat", message: "已收到您的付款，正在为您自动同步会员权益，请稍候片刻，切勿重复扫码。" });
            }
            return json({ ok: false, transientError: true, error: "订单状态终检暂忙，请稍后重试" }, 503);
          }
          let alreadyPaidSeq = Boolean(prePaid2.found);
          if (!alreadyPaidSeq && !preDone.found && !preRef.found && preBan.found && preBan.value?.banned) {
            // R02: 写 studio_ref_ 前做顺序 happens-before 复检 studio_paid_，杜绝并行快照读穿导致已入账订单被后续封禁反悔！
            const prePaidSeq = await kvGetObjStrict(kv, `studio_paid_${orderId}`);
            if (!prePaidSeq.ok) {
              if (ord.status === "paid_provisioning") {
                return json({ ok: true, orderId, status: "paid_provisioning", planName: ord.planName, amountYuan: ord.amountYuan, days: ord.days, channel: ord.channel || "wechat", message: "已收到您的付款，正在为您自动同步会员权益，请稍候片刻，切勿重复扫码。" });
              }
              return json({ ok: false, transientError: true, error: "订单状态终检暂忙，请稍后重试" }, 503);
            }
            if (prePaidSeq.found && prePaidSeq.value) alreadyPaidSeq = true;
          }
          if (!alreadyPaidSeq && (preDone.found || preRef.found || (preBan.found && preBan.value?.banned))) {
            let lateRefPre = preRef.found ? preRef.value : null;
            if (!preDone.found && !lateRefPre && preBan.found && preBan.value?.banned) {
              lateRefPre = {
                orderId,
                phone: ord.phone,
                uid: ord.uid,
                planId: ord.planId,
                planName: ord.planName,
                channel: ord.channel || "wechat",
                amountCents: ord.amountCents,
                amountYuan: ord.amountYuan,
                days: ord.days,
                tradeNo: en.tradeNo || ord.tradeNo || "",
                reason: "banned_user_late_pay",
                status: "pending_refund",
                paidAt: en.paidAt,
                createdAt: new Date().toISOString(),
                resolvedAt: null,
                resolvedNote: "",
              };
              const wLrPre = await kvPutStrict(kv, `studio_ref_${orderId}`, lateRefPre);
              if (!wLrPre.ok) return json({ ok: false, transientError: true, error: "退款记录落盘暂忙，请稍后重试" }, 503);
            }
            let stPre = (preDone.found || lateRefPre?.status === "refunded")
              ? "refunded"
              : (lateRefPre?.reason === "banned_user_late_pay" ? "paid_but_banned" : "paid_needs_refund");
            const wBackPre = await kvPutStrict(kv, `studio_ord_${orderId}`, {
              ...ord,
              status: stPre,
              needsRefund: stPre !== "refunded",
              refundedAt: preDone.found ? (preDone.value?.resolvedAt || new Date().toISOString()) : undefined,
              refundReason: lateRefPre ? String(lateRefPre.reason || "") : "",
              paidAt: en.paidAt,
              paidAtMs: en.paidAtMs,
              grantedAt: en.grantedAt,
              tradeNo: en.tradeNo || ord.tradeNo || "",
              newVipExpiresAt: null,
            });
            if (!wBackPre.ok) return json({ ok: false, transientError: true, error: "订单状态同步中，请稍后重试" }, 503);
            if (stPre !== "refunded") {
              const postDonePre = await kvGetObjStrict(kv, `studio_refdone_${orderId}`);
              if (!postDonePre.ok) return json({ ok: false, transientError: true, error: "订单状态终检暂忙，请稍后重试" }, 503);
              if (postDonePre.found && postDonePre.value) {
                stPre = "refunded";
                const wDonePre = await kvPutStrict(kv, `studio_ord_${orderId}`, {
                  ...ord,
                  status: "refunded",
                  needsRefund: false,
                  refundedAt: postDonePre.value.resolvedAt || new Date().toISOString(),
                  refundReason: lateRefPre ? String(lateRefPre.reason || "") : "",
                  paidAt: en.paidAt,
                  paidAtMs: en.paidAtMs,
                  grantedAt: en.grantedAt,
                  tradeNo: en.tradeNo || ord.tradeNo || "",
                  newVipExpiresAt: null,
                });
                if (!wDonePre.ok) return json({ ok: false, transientError: true, error: "订单状态同步中，请稍后重试" }, 503);
              }
            }
            return json({
              ok: true,
              orderId,
              status: stPre,
              needsRefund: stPre !== "refunded",
              error: stPre === "refunded" ? "该笔订单已原路退款处理完成。" : "该笔付款已列入后台待退款核对，请联系作者处理。",
            });
          }
          if (!alreadyPaidSeq) {
            const wPaidFix = await kvPutStrict(kv, `studio_paid_${orderId}`, {
              orderId,
              phone: ord.phone,
              uid: ord.uid,
              channel: ord.channel || "wechat",
              amountCents: ord.amountCents,
              amountYuan: ord.amountYuan,
              paidAt: en.paidAt,
              paidAtMs: en.paidAtMs,
              grantedAt: en.grantedAt,
              tradeNo: en.tradeNo || ord.tradeNo || "",
              newVipExpiresAt: ledger.state.vipExpiresAt,
            });
            if (!wPaidFix.ok) {
              if (ord.status === "paid_provisioning") {
                return json({
                  ok: true,
                  orderId,
                  status: "paid_provisioning",
                  planName: ord.planName,
                  amountYuan: ord.amountYuan,
                  days: ord.days,
                  channel: ord.channel || "wechat",
                  message: "已收到您的付款，正在为您自动同步会员权益，请稍候片刻，切勿重复扫码。",
                });
              }
              return json({ ok: false, transientError: true, error: "订单状态落盘暂忙，请稍后自动重试" }, 503);
            }
          }
        }
        const wFix = await kvPutStrict(kv, `studio_ord_${orderId}`, {
          ...ord,
          status: "paid",
          needsRefund: false,
          paidAt: en.paidAt,
          paidAtMs: en.paidAtMs,
          grantedAt: en.grantedAt,
          tradeNo: en.tradeNo || ord.tradeNo || "",
          newVipExpiresAt: ledger.state.vipExpiresAt,
        });
        if (!wFix.ok) {
          if (ord.status === "paid_provisioning") {
            return json({
              ok: true,
              orderId,
              status: "paid_provisioning",
              planName: ord.planName,
              amountYuan: ord.amountYuan,
              days: ord.days,
              channel: ord.channel || "wechat",
              message: "已收到您的付款，正在为您自动同步会员权益，请稍候片刻，切勿重复扫码。",
            });
          }
          return json({ ok: false, transientError: true, error: "订单状态落盘暂忙，请稍后自动重试" }, 503);
        }
        const [fRef, fDone] = await Promise.all([
          kvGetObjStrict(kv, `studio_ref_${orderId}`),
          kvGetObjStrict(kv, `studio_refdone_${orderId}`),
        ]);
        if (!fRef.ok || !fDone.ok) return json({ ok: false, transientError: true, error: "订单状态终检暂忙，请稍后重试" }, 503);
        const lateRef = fRef.found ? fRef.value : null;
        if (fDone.found || lateRef) {
          const st = (fDone.found || lateRef?.status === "refunded")
            ? "refunded"
            : (lateRef?.reason === "banned_user_late_pay" ? "paid_but_banned" : "paid_needs_refund");
          const wBack = await kvPutStrict(kv, `studio_ord_${orderId}`, {
            ...ord,
            status: st,
            needsRefund: st !== "refunded",
            refundReason: lateRef ? String(lateRef.reason || "") : "",
            paidAt: en.paidAt,
            paidAtMs: en.paidAtMs,
            grantedAt: en.grantedAt,
            tradeNo: en.tradeNo || ord.tradeNo || "",
            newVipExpiresAt: null,
          });
          if (!wBack.ok) return json({ ok: false, transientError: true, error: "订单状态同步中，请稍后重试" }, 503);
          let finalSt = st;
          if (finalSt !== "refunded") {
            const postBackDone = await kvGetObjStrict(kv, `studio_refdone_${orderId}`);
            if (!postBackDone.ok) return json({ ok: false, transientError: true, error: "订单状态终检暂忙，请稍后重试" }, 503);
            if (postBackDone.found && postBackDone.value) {
              const wBackDone = await kvPutStrict(kv, `studio_ord_${orderId}`, {
                ...ord,
                status: "refunded",
                needsRefund: false,
                refundedAt: postBackDone.value.resolvedAt || new Date().toISOString(),
                refundReason: lateRef ? String(lateRef.reason || "") : "",
                paidAt: en.paidAt,
                paidAtMs: en.paidAtMs,
                grantedAt: en.grantedAt,
                tradeNo: en.tradeNo || ord.tradeNo || "",
                newVipExpiresAt: null,
              });
              if (!wBackDone.ok) return json({ ok: false, transientError: true, error: "订单状态同步中，请稍后重试" }, 503);
              finalSt = "refunded";
            }
          }
          return json({
            ok: true,
            orderId,
            status: finalSt,
            needsRefund: finalSt !== "refunded",
            error: finalSt === "refunded" ? "该笔订单已原路退款处理完成。" : "该笔付款已列入后台待退款核对，请联系作者处理。",
          });
        }
      }
      await ensureFeishuQueueIdempotent(kv, ord, en.paidAt || ord.paidAt || "");
      const effExpIso = ledger.state.vipExpiresAt || ord.newVipExpiresAt || null;
      const [wikiLicenseCode, feishuQ] = await Promise.all([
        issueVerifiedWikiLicenseStrict({
          env,
          kv,
          phone: auth.tok.phone,
          uid: auth.tok.uid,
          orderId,
        }),
        readFeishuQueueStatus(kv, orderId),
      ]);
      return json({
        ok: true,
        orderId,
        creditedOrderId: orderId,
        status: "paid",
        planName: ord.planName,
        amountYuan: ord.amountYuan,
        days: ord.days,
        channel: ord.channel || "wechat",
        provider: ord.provider || "",
        vipExpiresAt: effExpIso,
        paidAt: en.paidAt || ord.paidAt || "",
        wikiLicenseCode,
        wikiUrl: "https://guijiyeren.com/wiki/",
        ...feishuQ,
      });
    }

    if (ord.status === "refunded") {
      return json({ ok: true, orderId, status: "refunded", needsRefund: false, error: "该笔订单已原路退款处理完成。" });
    }

    // 2.5 (R02): 已收到通道付款通知但权益账本写入曾短暂波动（paid_provisioning）-> 立即尝试自动补发权益，绝不误报过期让买家重复付款！
    if (ord.status === "paid_provisioning") {
      const healed = await settlePaidOrderStrict({
        context,
        env,
        kv,
        ord,
        paidFeeCents: ord.amountCents,
        tradeNo: ord.tradeNo || "",
        paidAtMs: Number(ord.paidAtMs || Date.parse(ord.paidAt || "") || Date.now()),
      });
      if (healed.ok) {
        if (healed.finalRef) {
          return json({
            ok: true,
            orderId,
            status: healed.status,
            needsRefund: healed.status !== "refunded",
            error: healed.status === "refunded" ? "该笔订单已原路退款处理完成。" : "该笔付款已列入后台待退款核对，请联系作者安排原路退回。",
          });
        }
        const [wikiLicenseCode, feishuQ] = await Promise.all([
          issueVerifiedWikiLicenseStrict({
            env,
            kv,
            phone: auth.tok.phone,
            uid: auth.tok.uid,
            orderId,
          }),
          readFeishuQueueStatus(kv, orderId),
        ]);
        return json({
          ok: true,
          orderId,
          creditedOrderId: orderId,
          status: "paid",
          planName: ord.planName,
          amountYuan: ord.amountYuan,
          days: ord.days,
          channel: ord.channel || "wechat",
          provider: ord.provider || "",
          vipExpiresAt: healed.newVipExpiresAt || null,
          paidAt: healed.paidAt || ord.paidAt || "",
          wikiLicenseCode,
          wikiUrl: "https://guijiyeren.com/wiki/",
          ...feishuQ,
        });
      }
      return json({
        ok: true,
        orderId,
        status: "paid_provisioning",
        planName: ord.planName,
        amountYuan: ord.amountYuan,
        days: ord.days,
        channel: ord.channel || "wechat",
        message: "已收到您的付款，正在为您自动开通会员，请稍候片刻，切勿重复扫码。",
      });
    }

    // 3. 主动查单兜底：
    //    (a) 支付宝官方（alipay_official）默认启用 alipay.trade.query + RSA2 严格验签，与异步回调互为双保险！
    //    (b) 蓝兔支付需开启 LANTU_ENABLE_ACTIVE_QUERY=1 后启用（严格限制为显式蓝兔订单）。
    const payCfg = await getPayChannels(env);
    const createdMs = Date.parse(ord.createdAt || "") || 0;
    let alipayQueryFailed = false;

    if (
      ord.provider === "alipay_official"
      && ord.channel === "alipay"
      && payCfg.alipayOfficial
      && equalLengthCompare(ord.mchId || "", payCfg.alipayOfficial.appId)
      && Date.now() - createdMs >= 4000
    ) {
      let aliQ = null;
      try {
        aliQ = await queryAlipayTradeStrict(payCfg.alipayOfficial, ord.orderId);
      } catch {
        aliQ = { ok: false, error: "alipay_network_error" };
      }
      if (!aliQ || !aliQ.ok || !aliQ.node) {
        alipayQueryFailed = true;
      } else if (String(aliQ.node.code) === "10000") {
        const ts = String(aliQ.node.trade_status || "").trim();
        const amtStr = String(aliQ.node.total_amount || "").trim();
        const tradeNo = sanitizeText(aliQ.node.trade_no || "", 64);
        if (ts === "TRADE_SUCCESS" || ts === "TRADE_FINISHED") {
          const orderMatches = equalLengthCompare(String(aliQ.node.out_trade_no || "").trim(), ord.orderId);
          const sellerOk = !payCfg.alipayOfficial.sellerId || !aliQ.node.seller_id || equalLengthCompare(String(aliQ.node.seller_id).trim(), payCfg.alipayOfficial.sellerId);
          const tradeNoOk = Boolean(tradeNo && (!ord.tradeNo || equalLengthCompare(ord.tradeNo, tradeNo)));
          const amtFmtOk = /^\d+(\.\d{1,2})?$/.test(amtStr);
          const paidFeeCents = amtFmtOk ? Math.round(Number(amtStr) * 100) : -1;
          if (!orderMatches || !sellerOk || !tradeNoOk || paidFeeCents !== Number(ord.amountCents)) {
            dispatchFeishuNonBlocking(
              context,
              env,
              `🚨【支付宝查单核对异常】订单号：${orderId}\n期望：¥${ord.amountYuan}\n支付宝返回：¥${amtStr} / tradeNo=${tradeNo}\n请人工核对！`
            );
            return json({
              ok: false,
              reconcileRequired: true,
              error: "支付宝回执核对异常，如您已付款请切勿重复支付，请联系作者凭订单号核实处理。",
            }, 409);
          }
          const g = await settlePaidOrderStrict({
            context,
            env,
            kv,
            ord,
            paidFeeCents,
            tradeNo,
            paidAtMs: parsePaidAtMs(aliQ.node.send_pay_date, Date.now()),
          });
          if (!g.ok) {
            if (g.provisioning) {
              return json({
                ok: true,
                orderId,
                status: "paid_provisioning",
                planName: ord.planName,
                amountYuan: ord.amountYuan,
                days: ord.days,
                channel: "alipay",
                provider: "alipay_official",
                message: "已收到您的支付宝付款，正在为您自动开通会员，请稍候片刻，切勿重复付款。",
              });
            }
            return json({ ok: false, transientError: true, error: "已收到付款，账务落盘暂忙，正在自动重试…" }, g.status || 503);
          }
          if (g.finalRef) {
            return json({ ok: true, orderId, status: g.status, needsRefund: g.status !== "refunded", error: g.status === "refunded" ? "该笔订单已原路退款处理完成。" : "该笔付款已列入后台待退款核对，请联系作者安排原路退回。" });
          }
          const [wikiLicenseCode, feishuQ] = await Promise.all([
            issueVerifiedWikiLicenseStrict({
              env,
              kv,
              phone: auth.tok.phone,
              uid: auth.tok.uid,
              orderId,
            }),
            readFeishuQueueStatus(kv, orderId),
          ]);
          return json({
            ok: true,
            orderId,
            creditedOrderId: orderId,
            status: "paid",
            planName: ord.planName,
            amountYuan: ord.amountYuan,
            days: ord.days,
            channel: "alipay",
            provider: "alipay_official",
            vipExpiresAt: g.newVipExpiresAt || null,
            paidAt: g.paidAt || "",
            wikiLicenseCode,
            wikiUrl: "https://guijiyeren.com/wiki/",
            ...feishuQ,
          });
        }
      } else if (String(aliQ.node.sub_code || "") !== "ACQ.TRADE_NOT_EXIST") {
        alipayQueryFailed = true;
      }
    } else if (
      ord.provider === "lantu_wechat"
      || ord.provider === "lantu_alipay"
      || (!ord.provider && (ord.channel === "wechat" || ord.channel === "alipay"))
    ) {
      const isAliOrd = ord.channel === "alipay";
      const qMchId = isAliOrd ? payCfg.aliMchId : payCfg.wxMchId;
      const qMchKey = isAliOrd ? payCfg.aliKey : payCfg.wxKey;
      const mchMatches = Boolean(qMchId && (!ord.mchId || equalLengthCompare(ord.mchId, qMchId)));
      const qEndpoint = isAliOrd ? "https://api.ltzf.cn/api/alipay/get_pay_order" : "https://api.ltzf.cn/api/wxpay/get_pay_order";
      if (String(env?.LANTU_ENABLE_ACTIVE_QUERY || "") === "1" && mchMatches && qMchId && qMchKey && Date.now() - createdMs >= 8000) {
        let qJson = null;
        try {
          const qParams = { mch_id: qMchId, out_trade_no: ord.orderId, timestamp: String(Math.floor(Date.now() / 1000)) };
          const qResp = await fetchBodyWithTimeout(qEndpoint, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({ ...qParams, sign: lantuSign(qParams, qMchKey) }).toString(),
          }, 5000, "json");
          qJson = qResp.data;
        } catch {}
        if (qJson && Number(qJson.code) === 0 && qJson.data && Number(qJson.data.pay_status) === 1) {
          const paidFeeCents = Math.round(Number(qJson.data.total_fee) * 100);
          const g = await settlePaidOrderStrict({
            context,
            env,
            kv,
            ord,
            paidFeeCents,
            tradeNo: sanitizeText(qJson.data.pay_no || qJson.data.order_no || "", 64),
            paidAtMs: parsePaidAtMs(qJson.data.success_time, Date.now()),
          });
          if (!g.ok) {
            if (g.provisioning) {
              return json({
                ok: true,
                orderId,
                status: "paid_provisioning",
                planName: ord.planName,
                amountYuan: ord.amountYuan,
                days: ord.days,
                channel: ord.channel || "wechat",
                message: "已收到您的付款，正在为您自动开通会员，请稍候片刻，切勿重复扫码。",
              });
            }
            return json({ ok: false, transientError: true, error: "已收到付款，账务落盘暂忙，正在自动重试…" }, g.status || 503);
          }
          if (g.finalRef) {
            return json({ ok: true, orderId, status: g.status, needsRefund: g.status !== "refunded", error: g.status === "refunded" ? "该笔订单已原路退款处理完成。" : "该笔付款已列入后台待退款核对，请联系作者安排原路退回。" });
          }
          const [wikiLicenseCode, feishuQ] = await Promise.all([
            issueVerifiedWikiLicenseStrict({
              env,
              kv,
              phone: auth.tok.phone,
              uid: auth.tok.uid,
              orderId,
            }),
            readFeishuQueueStatus(kv, orderId),
          ]);
          return json({ ok: true, orderId, creditedOrderId: orderId, status: "paid", planName: ord.planName, amountYuan: ord.amountYuan, days: ord.days, channel: ord.channel || "wechat", vipExpiresAt: g.newVipExpiresAt || null, paidAt: g.paidAt || "", wikiLicenseCode, wikiUrl: "https://guijiyeren.com/wiki/", ...feishuQ });
        }
      }
    }

    const expMs = Date.parse(ord.expiresAt || "") || 0;
    const isExpired = expMs > 0 && Date.now() > expMs;
    if (isExpired && alipayQueryFailed) {
      return json({
        ok: false,
        transientError: true,
        reconcileRequired: true,
        error: "暂无法连接支付宝完成最终到账核验，如您已付款请勿重复支付，请稍后点「我已付款，立即核验」或联系作者。",
      }, 503);
    }
    if (isExpired) {
      // R02: 返回 expired 之前做一次实时 O(1) 终检，绝不允许并发已进入 paid_provisioning / paid 的订单因旧 pending 快照被误报过期！
      const [freshOrd, freshEnt, freshPaid, freshRef, freshDone] = await Promise.all([
        kvGetObjStrict(kv, `studio_ord_${orderId}`),
        kvGetObjStrict(kv, `studio_ent_${auth.tok.phone}_${orderId}`),
        kvGetObjStrict(kv, `studio_paid_${orderId}`),
        kvGetObjStrict(kv, `studio_ref_${orderId}`),
        kvGetObjStrict(kv, `studio_refdone_${orderId}`),
      ]);
      if (!freshOrd.ok || !freshEnt.ok || !freshPaid.ok || !freshRef.ok || !freshDone.ok) {
        return json({ ok: false, transientError: true, error: "终态核验暂忙，请稍后重试" }, 503);
      }
      if (freshDone.found && freshDone.value) {
        return json({ ok: true, orderId, status: "refunded", needsRefund: false, error: "该笔订单已原路退款处理完成。" });
      }
      if (freshRef.found && freshRef.value) {
        const rf = freshRef.value;
        const st = rf.status === "refunded" ? "refunded" : (rf.reason === "banned_user_late_pay" ? "paid_but_banned" : "paid_needs_refund");
        return json({ ok: true, orderId, status: st, needsRefund: st !== "refunded", error: st === "refunded" ? "该笔订单已原路退款处理完成。" : "该笔付款已列入后台待退款核对，请联系作者处理。" });
      }
      if (freshPaid.found || freshEnt.found || freshOrd.value?.status === "paid_provisioning" || freshOrd.value?.status === "paid") {
        return json({
          ok: true,
          orderId,
          status: "paid_provisioning",
          planName: ord.planName,
          amountYuan: ord.amountYuan,
          days: ord.days,
          channel: ord.channel || "wechat",
          message: "已收到您的付款，正在为您自动开通会员，请稍候片刻，切勿重复扫码。",
        });
      }
    }
    return json({ ok: true, orderId, status: isExpired ? "expired" : "pending", planName: ord.planName, amountYuan: ord.amountYuan, days: ord.days, channel: ord.channel || "wechat", expiresAt: ord.expiresAt });
  }

  return json({ ok: false, error: "不支持的操作类型" }, 400);
}
