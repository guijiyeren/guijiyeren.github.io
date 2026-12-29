/* EdgeOne Pages Edge Function: /api/studio/auth
 * 硅基野人自媒体全自动系统 · 云端手机短信验证码登录、独立会话校验与防刷止损接口（Codex R2 全量根治版）
 * 架构级防竞态隔离：
 *   - studio_u_<phone>        : 仅由 auth.js 写入（登录会话与设备列表）
 *   - studio_gov_<phone>      : 仅由 admin.js 写入（VIP 会员、封禁、sessionRev、devicesClearedAt），auth.js 严格只读 -> 登录绝不可能反覆封禁或会员！
 *   - studio_act_<phone>      : 仅由心跳遥测写入（lastSeenAt / appVersion / rhBound）
 *   - studio_cfg_sms_enabled  : 仅由 set_sms_enabled 写入（紧急暂停开关）
 *   - studio_cfg_sms_cap      : 仅由 set_sms_cap 写入（每日条数封顶）
 */

import { getStore } from "@edgeone/pages-blob";

const EMPTY_SHA256 = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
const ALIYUN_HOST = "dypnsapi.aliyuncs.com";
const ALIYUN_VERSION = "2017-05-25";
const DEFAULT_SMS_SIGN = "恒创联众";
const DEFAULT_SMS_TEMPLATE = "100001";
const DEFAULT_SMS_PARAM = '{"code":"##code##","min":"5"}';
const CHAL_CHARS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

const GLYPH_STROKES = {
  "2": ["M2,4 L12,4 L12,11 L2,11 L2,20 L13,20"],
  "3": ["M2,4 L12,4 L12,11 L5,11", "M12,11 L12,20 L2,20"],
  "4": ["M10,3 L2,14 L14,14", "M10,3 L10,20"],
  "5": ["M12,4 L3,4 L3,11 L12,11 L12,20 L2,20"],
  "6": ["M12,4 L3,4 L3,20 L12,20 L12,11 L3,11"],
  "7": ["M2,4 L13,4 L6,20"],
  "8": ["M3,4 L12,4 L12,20 L3,20 Z", "M3,12 L12,12"],
  "9": ["M12,12 L3,12 L3,4 L12,4 L12,20 L3,20"],
  "A": ["M2,20 L7.5,3 L13,20", "M4,14 L11,14"],
  "B": ["M3,4 L3,20 L11,20 L12,15 L10,12 L3,12", "M3,4 L10,4 L11,8 L10,12"],
  "C": ["M13,5 L4,5 L2,12 L4,19 L13,19"],
  "D": ["M3,4 L3,20 L10,20 L13,12 L10,4 Z"],
  "E": ["M13,4 L3,4 L3,20 L13,20", "M3,12 L11,12"],
  "F": ["M13,4 L3,4 L3,20", "M3,12 L11,12"],
  "G": ["M13,5 L4,5 L2,12 L4,19 L13,19 L13,12 L8,12"],
  "H": ["M3,4 L3,20", "M12,4 L12,20", "M3,12 L12,12"],
  "J": ["M11,4 L11,17 L8,20 L3,18"],
  "K": ["M3,4 L3,20", "M13,4 L4,12 L13,20"],
  "L": ["M3,4 L3,20 L13,20"],
  "M": ["M2,20 L2,4 L7.5,13 L13,4 L13,20"],
  "N": ["M2,20 L2,4 L13,20 L13,4"],
  "P": ["M3,20 L3,4 L11,4 L13,8 L11,13 L3,13"],
  "Q": ["M3,4 L12,4 L12,19 L3,19 Z", "M9,15 L14,21"],
  "R": ["M3,20 L3,4 L11,4 L13,8 L11,12 L3,12", "M8,12 L13,20"],
  "S": ["M12,4 L3,4 L3,11 L12,12 L12,20 L2,20"],
  "T": ["M1,4 L14,4", "M7.5,4 L7.5,20"],
  "U": ["M3,4 L3,18 L7.5,20 L12,18 L12,4"],
  "V": ["M2,4 L7.5,20 L13,4"],
  "W": ["M1,4 L4,20 L7.5,10 L11,20 L14,4"],
  "X": ["M2,4 L13,20", "M13,4 L2,20"],
  "Y": ["M2,4 L7.5,12 L13,4", "M7.5,12 L7.5,20"],
  "Z": ["M2,4 L13,4 L2,20 L13,20"],
};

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

function hasAliyunConfig(env) {
  return Boolean(String(env?.ALIYUN_ACCESS_KEY_ID || "").trim() && String(env?.ALIYUN_ACCESS_KEY_SECRET || "").trim());
}

function hasAtomicRedis(env) {
  const u = String(env?.STUDIO_ATOMIC_REDIS_URL || "").trim();
  const t = String(env?.STUDIO_ATOMIC_REDIS_TOKEN || "").trim();
  return Boolean(u.startsWith("https://") && t);
}

const VALID_CN_MOBILE_PREFIX = /^(13[0-9]|14[5-9]|15[0-35-9]|16[2567]|17[0-8]|18[0-9]|19[0-35-9])\d{8}$/;

function isObviousFakePhone(phone) {
  if (!phone || phone.length !== 11) return true;
  if (phone === "13800138000" || phone === "13800000000" || phone === "13900000000") return true;
  const tail8 = phone.slice(3);
  if (/(\d)\1{6,}/.test(tail8)) return true; // 7+ 连号，如 0000000 / 1111111 / 8888888
  if (/^0{6}\d{2}$/.test(tail8)) return true; // 000000xx 测试号段
  if (/^(01234567|12345678|23456789|98765432|87654321|76543210|12341234|11112222|00001111)$/.test(tail8)) return true;
  return false;
}

function normalizePhone(raw) {
  let s = String(raw || "").replace(/[\s\-()]/g, "");
  if (s.startsWith("+86")) s = s.slice(3);
  else if (s.startsWith("0086")) s = s.slice(4);
  else if (s.length === 13 && s.startsWith("86")) s = s.slice(2);
  if (!VALID_CN_MOBILE_PREFIX.test(s)) return "";
  if (isObviousFakePhone(s)) return "";
  return s;
}

function maskPhone(p) {
  return p && p.length === 11 ? `${p.slice(0, 3)}****${p.slice(7)}` : "";
}

function sanitizeText(raw, maxLen = 64) {
  return String(raw || "").replace(/[\x00-\x1f\x7f<>]/g, "").trim().slice(0, maxLen);
}

function sanitizeDeviceId(raw) {
  const s = String(raw || "").trim();
  return /^[A-Za-z0-9._:-]{8,80}$/.test(s) ? s : "";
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
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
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

function randomHex(byteLen = 16) {
  const b = new Uint8Array(byteLen);
  crypto.getRandomValues(b);
  return bytesToHex(b);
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

async function hmacSha256B64u(secret, msg) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(String(secret)), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(String(msg)));
  return b64urlEncode(new Uint8Array(sig));
}

async function getSessionSecret(env) {
  const dedicated = String(env?.STUDIO_SESSION_SECRET || "").trim();
  if (dedicated.length >= 16) return dedicated;
  const fallback = String(env?.WIKI_ADMIN_TOKEN || "").trim();
  if (!fallback) return "";
  return await hmacSha256Hex(fallback, "GYR-STUDIO-SESSION-KEY-DERIVE-V1");
}

function bjTimeParts(nowMs = Date.now()) {
  const d = new Date(nowMs + 8 * 3600 * 1000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  const m10 = String(Math.floor(d.getUTCMinutes() / 10));
  return {
    dayKey: `${y}${m}${day}`,
    hourKey: `${y}${m}${day}${hh}`,
    tenMinKey: `${y}${m}${day}${hh}${m10}`,
    pretty: `${y}-${m}-${day} ${hh}:${mm}`,
  };
}

function canonicalizeIpv6Prefix64(raw) {
  let s = String(raw || "").toLowerCase().trim();
  if (!s.includes(":")) return s;
  const pct = s.indexOf("%");
  if (pct >= 0) s = s.slice(0, pct);
  const parts = s.split("::");
  if (parts.length > 2) return s;
  const left = parts[0] ? parts[0].split(":").filter(Boolean) : [];
  const right = parts.length === 2 && parts[1] ? parts[1].split(":").filter(Boolean) : [];
  const missing = 8 - (left.length + right.length);
  if (missing < 0) return s;
  const full = [...left, ...Array(missing).fill("0"), ...right].slice(0, 8).map((g) => g.padStart(4, "0"));
  if (full.length < 4) return s;
  return `${full.slice(0, 4).join(":")}::/64`;
}

// P1-04: 仅 EdgeOne 官方属性 request.eo.clientIp 视为可信 IP；IPv6 归并至 /64 防 2^64 轮换绕过；缺失时统一走共享严格窄桶
function getAuthoritativeClientIp(request) {
  const eoIp = (request && request.eo && typeof request.eo.clientIp === "string") ? request.eo.clientIp.trim() : "";
  if (eoIp) {
    const norm = eoIp.toLowerCase().replace(/^::ffff:/, "").slice(0, 64);
    if (/^[0-9a-f.:]{3,64}$/.test(norm)) {
      return { ip: norm.includes(":") ? canonicalizeIpv6Prefix64(norm) : norm, trusted: true };
    }
  }
  return { ip: "untrusted_fallback", trusted: false };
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

async function callAliyunDypnsapi(env, action, params) {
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
    rawPreview: sanitizeText(rawText, 240),
    malformed: !parsed || typeof parsed !== "object" || Array.isArray(parsed),
  };
}

function dispatchFeishuNonBlocking(context, env, text) {
  const run = (async () => {
    try {
      const hook = String(env?.FEISHU_STUDIO_WEBHOOK || env?.FEISHU_WEBHOOK_URL || "").trim();
      if (!/^https:\/\/open\.(feishu\.cn|larksuite\.com)\/open-apis\/bot\/v2\/hook\/[A-Za-z0-9_-]{8,}$/i.test(hook)) {
        return false;
      }
      const r = await fetchBodyWithTimeout(hook, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ msg_type: "text", content: { text: String(text || "").slice(0, 1200) } }),
      }, 2500, "json");
      const j = r.data;
      return Boolean(r.ok && j && (j.code === 0 || j.StatusCode === 0));
    } catch {
      return false;
    }
  })();
  if (context && typeof context.waitUntil === "function") {
    try { context.waitUntil(run); return; } catch {}
  }
  run.catch(() => {});
}

function jitterSvgPath(d, randBytes, seedRef) {
  let idx = seedRef.i;
  const nextJitter = (amp = 1.1) => {
    const b = randBytes[idx++ % randBytes.length];
    return (((b / 255) * 2 - 1) * amp);
  };
  let lastX = 0;
  let lastY = 0;
  const out = String(d).replace(/([ML])\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/g, (_m, cmd, xs, ys) => {
    const x = +(Number(xs) + nextJitter(1.05)).toFixed(1);
    const y = +(Number(ys) + nextJitter(1.05)).toFixed(1);
    let seg;
    if (cmd === "L" && (randBytes[idx++ % randBytes.length] & 1) === 1) {
      const cx = +(((lastX + x) / 2) + nextJitter(1.25)).toFixed(1);
      const cy = +(((lastY + y) / 2) + nextJitter(1.25)).toFixed(1);
      seg = `Q${cx},${cy} ${x},${y}`;
    } else {
      seg = `${cmd}${x},${y}`;
    }
    lastX = x;
    lastY = y;
    return seg;
  });
  seedRef.i = idx;
  return out;
}

function buildVectorCaptchaSvg(code) {
  const rand = new Uint8Array(128);
  crypto.getRandomValues(rand);
  const seedRef = { i: 40 };
  const palette = ["#1e3a8a", "#065f46", "#5b21b6", "#9a3412", "#881337"];
  const groups = String(code).split("").map((ch, idx) => {
    const strokes = GLYPH_STROKES[ch] || GLYPH_STROKES["8"];
    const tx = 13 + idx * 27 + (rand[idx] % 5);
    const ty = 8 + (rand[idx + 4] % 6);
    const rot = (rand[idx + 8] % 29) - 14;
    const sk = ((rand[idx + 12] % 15) - 7);
    const col = palette[rand[idx + 16] % palette.length];
    const sw = (2.15 + (rand[idx + 20] % 7) * 0.1).toFixed(2);
    const dStr = strokes.map((d) => `<path d="${jitterSvgPath(d, rand, seedRef)}" fill="none" stroke="${col}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`).join("");
    return `<g transform="translate(${tx},${ty}) rotate(${rot} 7 11) skewX(${sk})">${dStr}</g>`;
  }).join("");
  const lines = [0, 1, 2, 3].map((i) => {
    const y1 = 4 + (rand[24 + i * 3] % 34);
    const cy = 3 + (rand[25 + i * 3] % 36);
    const y2 = 4 + (rand[26 + i * 3] % 34);
    return `<path d="M3 ${y1} Q63 ${cy} 123 ${y2}" stroke="#94a3b8" stroke-width="1.2" fill="none" opacity="0.58"/>`;
  }).join("");
  const dots = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
    const cx = 8 + (rand[100 + i] % 110);
    const cy = 5 + (rand[108 + i] % 32);
    const r = (1.0 + (rand[116 + i] % 5) * 0.15).toFixed(2);
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#64748b" opacity="0.52"/>`;
  }).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="126" height="42" viewBox="0 0 126 42"><rect width="126" height="42" rx="8" fill="#f1f5f9"/>${lines}${dots}${groups}</svg>`;
  return "data:image/svg+xml;base64," + btoa(svg);
}

// P1-02: 严格要求 JSON 为非 null 普通对象，绝不把存坏的 "null"/"[]" 当成空账号覆盖重建！
async function kvGetObjStrict(kv, key) {
  try {
    const raw = await kv.get(key);
    if (raw === null || raw === undefined) {
      return { ok: true, found: false, value: null };
    }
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

function readExpiringInt(rec, nowMs = Date.now()) {
  if (!rec || typeof rec !== "object") return 0;
  const exp = Number(rec.exp || 0);
  if (exp > 0 && nowMs >= exp) return 0;
  const n = Number(rec.v || 0);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

async function redisEval(env, script, keys, args) {
  const url = String(env.STUDIO_ATOMIC_REDIS_URL).replace(/\/+$/, "");
  const token = String(env.STUDIO_ATOMIC_REDIS_TOKEN).trim();
  const cmd = ["EVAL", script, String(keys.length), ...keys, ...args.map(String)];
  const r = await fetchBodyWithTimeout(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmd),
  }, 4000, "json");
  const j = r.data;
  if (!r.ok || !j || j.error) throw new Error(j?.error || `redis_${r.status}`);
  return j.result;
}

const LUA_ATOMIC_RESERVE_SMS = `
if redis.call('EXISTS', KEYS[1]) == 1 then return {'CHAL_USED', 0} end
local cd = redis.call('TTL', KEYS[2])
if cd > 0 then return {'COOLDOWN', cd} end
if redis.call('EXISTS', KEYS[8]) == 1 then return {'IP_BURST', 5} end
local pCnt = tonumber(redis.call('GET', KEYS[3]) or '0')
if pCnt >= tonumber(ARGV[1]) then return {'PHONE_CAP', pCnt} end
local ipH = tonumber(redis.call('GET', KEYS[4]) or '0')
if ipH >= tonumber(ARGV[2]) then return {'IP_H_CAP', ipH} end
local ipD = tonumber(redis.call('GET', KEYS[5]) or '0')
if ipD >= tonumber(ARGV[3]) then return {'IP_D_CAP', ipD} end
local dCnt = tonumber(redis.call('GET', KEYS[6]) or '0')
if dCnt >= tonumber(ARGV[4]) then return {'DEV_CAP', dCnt} end
local aCnt = tonumber(redis.call('GET', KEYS[7]) or '0')
if aCnt >= tonumber(ARGV[5]) then return {'GLOBAL_CAP', aCnt} end
if redis.call('SISMEMBER', KEYS[9], ARGV[6]) == 0 and tonumber(redis.call('SCARD', KEYS[9]) or '0') >= tonumber(ARGV[7]) then return {'IP_SPRAY_CAP', 0} end
if redis.call('SISMEMBER', KEYS[10], ARGV[6]) == 0 and tonumber(redis.call('SCARD', KEYS[10]) or '0') >= tonumber(ARGV[8]) then return {'IP_SPRAY_CAP', 0} end
redis.call('SET', KEYS[1], '1', 'EX', 300)
redis.call('SET', KEYS[2], '1', 'EX', 60)
redis.call('SET', KEYS[8], '1', 'EX', 5)
redis.call('INCR', KEYS[3]); redis.call('EXPIRE', KEYS[3], 172800)
redis.call('INCR', KEYS[4]); redis.call('EXPIRE', KEYS[4], 4000)
redis.call('INCR', KEYS[5]); redis.call('EXPIRE', KEYS[5], 172800)
redis.call('INCR', KEYS[6]); redis.call('EXPIRE', KEYS[6], 172800)
redis.call('SADD', KEYS[9], ARGV[6]); redis.call('EXPIRE', KEYS[9], 4000)
redis.call('SADD', KEYS[10], ARGV[6]); redis.call('EXPIRE', KEYS[10], 172800)
local nextAll = redis.call('INCR', KEYS[7]); redis.call('EXPIRE', KEYS[7], 172800)
return {'OK', nextAll}
`;

// 同 V8 实例内的同步并发护栏（0 额外存储写，瞬间拦住单实例内百并发重放/突发）
const _inFlightNonces = new Set();
const _inFlightPhones = new Set();
const _inFlightIps = new Set();
const _isolateChalRate = new Map();

function checkIsolateChalRate(ipKey, cap) {
  const now = Date.now();
  if (_isolateChalRate.size > 4000) {
    for (const [k, v] of _isolateChalRate) {
      if (now >= v.exp) _isolateChalRate.delete(k);
    }
    if (_isolateChalRate.size > 4000) _isolateChalRate.clear();
  }
  const cur = _isolateChalRate.get(ipKey);
  if (!cur || now >= cur.exp) {
    _isolateChalRate.set(ipKey, { v: 1, exp: now + 600 * 1000 });
    return true;
  }
  if (cur.v >= cap) return false;
  cur.v += 1;
  return true;
}

function readDistinctPhones(rec, nowMs = Date.now()) {
  if (!rec || typeof rec !== "object") return [];
  const exp = Number(rec.exp || 0);
  if (exp > 0 && nowMs >= exp) return [];
  return Array.isArray(rec.phones) ? rec.phones.filter((x) => typeof x === "string").slice(0, 20) : [];
}

async function reserveSmsQuota({ env, kv, nonce, phone, ipHash, ipTrusted, devHash, dayKey, hourKey, dailyCap }) {
  const kChal = `studio_chal_${nonce}`;
  const kCd = `studio_cd_${phone}`;
  const kPhone = `studio_cnt_p_${dayKey}_${phone}`;
  const kIpH = `studio_cnt_iph_${hourKey}_${ipHash}`;
  const kIpD = `studio_cnt_ipd_${dayKey}_${ipHash}`;
  const kDev = `studio_cnt_dev_${dayKey}_${devHash}`;
  const kAll = `studio_cnt_all_${dayKey}`;
  const kIpBurst = `studio_ipburst_${ipHash}`;
  const kIpHSet = `studio_siph_${hourKey}_${ipHash}`;
  const kIpDSet = `studio_sipd_${dayKey}_${ipHash}`;
  const ipHourCap = ipTrusted ? 6 : 3;
  const ipDayCap = ipTrusted ? 12 : 6;
  const ipHourDistinctCap = ipTrusted ? 3 : 2;
  const ipDayDistinctCap = ipTrusted ? 5 : 3;
  const devDayCap = 5;
  const phoneTag = (await sha256Hex(`ptag|${phone}`)).slice(0, 10);

  if (_inFlightNonces.has(nonce)) return { ok: false, reason: "CHAL_USED" };
  if (_inFlightPhones.has(phone)) return { ok: false, reason: "COOLDOWN", value: 60 };
  if (_inFlightIps.has(ipHash)) return { ok: false, reason: "IP_BURST" };
  _inFlightNonces.add(nonce);
  _inFlightPhones.add(phone);
  _inFlightIps.add(ipHash);

  try {
    if (hasAtomicRedis(env)) {
      try {
        const res = await redisEval(
          env,
          LUA_ATOMIC_RESERVE_SMS,
          [kChal, kCd, kPhone, kIpH, kIpD, kDev, kAll, kIpBurst, kIpHSet, kIpDSet],
          [5, ipHourCap, ipDayCap, devDayCap, dailyCap, phoneTag, ipHourDistinctCap, ipDayDistinctCap]
        );
        const tag = String(Array.isArray(res) ? res[0] : "");
        const val = Number(Array.isArray(res) ? res[1] : 0);
        if (tag === "OK") {
          const nowR = Date.now();
          const [wCd] = await Promise.all([
            kvPutStrict(kv, kCd, { v: 1, sentAt: nowR, exp: nowR + 60 * 1000 }),
            kvPutStrict(kv, kAll, { v: val, exp: nowR + 172800000 }).catch(() => ({ ok: true })),
          ]);
          if (!wCd.ok) return { ok: false, reason: "STORAGE_UNAVAILABLE" };
          return { ok: true, nextAll: val, atomic: true };
        }
        return { ok: false, reason: tag, value: val };
      } catch {
        return { ok: false, reason: "STORAGE_UNAVAILABLE" };
      }
    }

    const now = Date.now();
    // 强制先读 kChal 与 kIpBurst（EdgeOne Pages Blob 底层不支持 onlyIfNew 互斥锁，必须读后验再写）
    const [rChal, rCd, rBurst, rPhone, rIpH, rIpD, rDev, rAll] = await Promise.all([
      kvGetObjStrict(kv, kChal),
      kvGetObjStrict(kv, kCd),
      kvGetObjStrict(kv, kIpBurst),
      kvGetObjStrict(kv, kPhone),
      kvGetObjStrict(kv, kIpH),
      kvGetObjStrict(kv, kIpD),
      kvGetObjStrict(kv, kDev),
      kvGetObjStrict(kv, kAll),
    ]);
    if (!rChal.ok || !rCd.ok || !rBurst.ok || !rPhone.ok || !rIpH.ok || !rIpD.ok || !rDev.ok || !rAll.ok) {
      return { ok: false, reason: "STORAGE_UNAVAILABLE" };
    }
    if (rChal.found && (!rChal.value?.exp || now < Number(rChal.value.exp))) {
      return { ok: false, reason: "CHAL_USED" };
    }
    if (rCd.found && Number(rCd.value?.exp || 0) > now) {
      return { ok: false, reason: "COOLDOWN", value: Math.max(1, Math.ceil((Number(rCd.value.exp) - now) / 1000)) };
    }
    if (rBurst.found && Number(rBurst.value?.exp || 0) > now) {
      return { ok: false, reason: "IP_BURST" };
    }
    const phoneCnt = readExpiringInt(rPhone.value, now);
    const ipHCnt = readExpiringInt(rIpH.value, now);
    const ipDCnt = readExpiringInt(rIpD.value, now);
    const devCnt = readExpiringInt(rDev.value, now);
    const allCnt = readExpiringInt(rAll.value, now);
    const ipHPhones = readDistinctPhones(rIpH.value, now);
    const ipDPhones = readDistinctPhones(rIpD.value, now);

    if (phoneCnt >= 5) return { ok: false, reason: "PHONE_CAP" };
    if (ipHCnt >= ipHourCap) return { ok: false, reason: "IP_H_CAP" };
    if (ipDCnt >= ipDayCap) return { ok: false, reason: "IP_D_CAP" };
    if (!ipHPhones.includes(phoneTag) && ipHPhones.length >= ipHourDistinctCap) return { ok: false, reason: "IP_SPRAY_CAP" };
    if (!ipDPhones.includes(phoneTag) && ipDPhones.length >= ipDayDistinctCap) return { ok: false, reason: "IP_SPRAY_CAP" };
    if (devCnt >= devDayCap) return { ok: false, reason: "DEV_CAP" };
    if (allCnt >= dailyCap) return { ok: false, reason: "GLOBAL_CAP", value: allCnt };

    const nextIpHPhones = ipHPhones.includes(phoneTag) ? ipHPhones : [...ipHPhones, phoneTag];
    const nextIpDPhones = ipDPhones.includes(phoneTag) ? ipDPhones : [...ipDPhones, phoneTag];
    const nextAll = allCnt + 1;
    const writes = await Promise.all([
      kvPutStrict(kv, kChal, { v: 1, exp: now + 300 * 1000 }),
      kvPutStrict(kv, kCd, { v: 1, sentAt: now, exp: now + 60 * 1000 }),
      kvPutStrict(kv, kIpBurst, { v: 1, exp: now + 5 * 1000 }),
      kvPutStrict(kv, kPhone, { v: phoneCnt + 1, exp: now + 172800 * 1000 }),
      kvPutStrict(kv, kIpH, { v: ipHCnt + 1, phones: nextIpHPhones, exp: now + 4000 * 1000 }),
      kvPutStrict(kv, kIpD, { v: ipDCnt + 1, phones: nextIpDPhones, exp: now + 172800 * 1000 }),
      kvPutStrict(kv, kDev, { v: devCnt + 1, exp: now + 172800 * 1000 }),
      kvPutStrict(kv, kAll, { v: nextAll, exp: now + 172800 * 1000 }),
    ]);
    if (writes.some((w) => !w.ok)) return { ok: false, reason: "STORAGE_UNAVAILABLE" };
    return { ok: true, nextAll, atomic: false };
  } finally {
    _inFlightNonces.delete(nonce);
    _inFlightPhones.delete(phone);
    _inFlightIps.delete(ipHash);
  }
}

const LUA_ATOMIC_ROLLBACK_SMS = `
if redis.call('SET', KEYS[1], '1', 'NX', 'EX', 600) == false then return 0 end
redis.call('DEL', KEYS[2])
for i = 3, #KEYS do
  local v = tonumber(redis.call('GET', KEYS[i]) or '0')
  if v > 1 then redis.call('DECR', KEYS[i]) else redis.call('DEL', KEYS[i]) end
end
return 1
`;

async function rollbackSmsQuotaOnUpstreamFailure({ env, kv, atomic, nonce, phone, ipHash, devHash, dayKey, hourKey }) {
  try {
    const now = Date.now();
    const kCd = `studio_cd_${phone}`;
    const kPhone = `studio_cnt_p_${dayKey}_${phone}`;
    const kIpH = ipHash && hourKey ? `studio_cnt_iph_${hourKey}_${ipHash}` : "";
    const kIpD = ipHash ? `studio_cnt_ipd_${dayKey}_${ipHash}` : "";
    const kDev = `studio_cnt_dev_${dayKey}_${devHash}`;
    const kAll = `studio_cnt_all_${dayKey}`;
    if (atomic && hasAtomicRedis(env)) {
      const kRbGuard = `studio_rb_${nonce || (phone + "_" + Math.floor(now / 1000))}`;
      const rKeys = [kRbGuard, kCd, kPhone, kDev, kAll];
      if (kIpH) rKeys.push(kIpH);
      if (kIpD) rKeys.push(kIpD);
      await redisEval(env, LUA_ATOMIC_ROLLBACK_SMS, rKeys, []).catch(() => {});
    }
    const [rPhone, rDev, rAll] = await Promise.all([
      kvGetObjStrict(kv, kPhone),
      kvGetObjStrict(kv, kDev),
      kvGetObjStrict(kv, kAll),
    ]);
    const tasks = [
      kvPutStrict(kv, kCd, { v: 0, sentAt: 0, exp: 0 }),
    ];
    if (rPhone.ok && rPhone.found) {
      tasks.push(kvPutStrict(kv, kPhone, { v: Math.max(0, readExpiringInt(rPhone.value, now) - 1), exp: now + 172800 * 1000 }));
    }
    if (rDev.ok && rDev.found) {
      tasks.push(kvPutStrict(kv, kDev, { v: Math.max(0, readExpiringInt(rDev.value, now) - 1), exp: now + 172800 * 1000 }));
    }
    if (rAll.ok && rAll.found) {
      tasks.push(kvPutStrict(kv, kAll, { v: Math.max(0, readExpiringInt(rAll.value, now) - 1), exp: now + 172800 * 1000 }));
    }
    await Promise.all(tasks);
  } catch {}
}

async function signSessionToken(secret, payload) {
  const bodyB64 = b64urlEncode(JSON.stringify(payload));
  const sig = await hmacSha256B64u(secret, `GYRS-SESS-V2|${bodyB64}`);
  return `GYRS1.${bodyB64}.${sig}`;
}

async function verifySessionToken(secret, token) {
  const parts = String(token || "").trim().split(".");
  if (parts.length !== 3 || parts[0] !== "GYRS1") return null;
  const expected = await hmacSha256B64u(secret, `GYRS-SESS-V2|${parts[1]}`);
  if (!equalLengthCompare(expected, parts[2])) return null;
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

// 权威分键事件溯源只读合并：studio_ban_ + studio_rev_ + studio_maxdev_ + studio_admvip_* + studio_ent_* - studio_ref_* + 永久兼容旧基准
async function readAuthoritativeGov(kv, phone, legacyUser = null) {
  const [banRes, revRes, maxDevRes, legacyGovRes, admRes, entRes] = await Promise.all([
    kvGetObjStrict(kv, `studio_ban_${phone}`),
    kvGetObjStrict(kv, `studio_rev_${phone}`),
    kvGetObjStrict(kv, `studio_maxdev_${phone}`),
    kvGetObjStrict(kv, `studio_gov_${phone}`),
    listPrefixValuesStrict(kv, `studio_admvip_${phone}_`),
    listPrefixValuesStrict(kv, `studio_ent_${phone}_`),
  ]);
  if (!banRes.ok || !revRes.ok || !maxDevRes.ok || !legacyGovRes.ok || !admRes.ok || !entRes.ok) {
    return { ok: false, error: "gov_read_failed" };
  }
  const refSetRes = await loadRefOrderSetStrict(kv, entRes.items);
  if (!refSetRes.ok) return { ok: false, error: "ref_read_failed" };
  const refOrderSet = refSetRes.refSet;

  const banRec = banRes.value;
  const revRec = revRes.value;
  const g = legacyGovRes.value && typeof legacyGovRes.value === "object" ? legacyGovRes.value : {};
  const u = legacyUser && typeof legacyUser === "object" ? legacyUser : {};
  const nowMs = Date.now();
  const banned = banRec ? Boolean(banRec.banned) : (g.banned !== undefined ? Boolean(g.banned) : Boolean(u.banned));
  const banReason = banRec ? String(banRec.banReason || "") : (g.banReason !== undefined ? String(g.banReason || "") : String(u.banReason || ""));
  const sessionRev = Math.max(1, Number(revRec?.sessionRev || 0), Number(g.sessionRev || 0), Number(u.sessionRev || 0));
  const devicesClearedAt = Math.max(0, Number(revRec?.devicesClearedAt || 0), Number(g.devicesClearedAt || 0));
  const maxDevices = Math.max(1, Math.min(10, Number(maxDevRes.value?.maxDevices || revRec?.maxDevices || g.maxDevices || u.maxDevices || 3)));

  const legacyBase = g.tier !== undefined ? g : u;
  let isPermanent = Boolean(legacyBase && legacyBase.tier === "vip" && !legacyBase.vipExpiresAt);
  let expMs = 0;
  if (legacyBase && legacyBase.tier === "vip" && legacyBase.vipExpiresAt) {
    const p = Date.parse(legacyBase.vipExpiresAt);
    if (Number.isFinite(p)) expMs = p;
  }
  const events = [];
  for (const ev of admRes.items) {
    if (!ev || typeof ev !== "object") continue;
    events.push({ ts: Number(ev.ts || Date.parse(ev.iso || "") || 0), sortId: `A_${String(ev.id || "")}`, kind: String(ev.kind || ""), days: Number(ev.days || 0) });
  }
  for (const en of entRes.items) {
    if (!en || typeof en !== "object" || en.status === "needs_refund") continue;
    if (refOrderSet.has(en.orderId)) continue; // 退款裁决键永远高于收款凭证！
    events.push({ ts: Number(en.paidAtMs || Date.parse(en.paidAt || "") || 0), sortId: `P_${String(en.orderId || "")}`, kind: "grant", days: Number(en.days || 0), orderId: en.orderId });
  }
  events.sort((a, b) => (a.ts - b.ts) || a.sortId.localeCompare(b.sortId));
  const creditedOrderIds = [];
  for (const ev of events) {
    if (ev.kind === "revoke") { isPermanent = false; expMs = 0; creditedOrderIds.length = 0; }
    else if (ev.kind === "permanent") { isPermanent = true; expMs = 0; }
    else if (ev.kind === "grant" && ev.days > 0 && !isPermanent) {
      const base = expMs > ev.ts ? expMs : ev.ts;
      expMs = base + ev.days * 86400000;
      if (ev.orderId) creditedOrderIds.push(ev.orderId);
    }
  }
  const vipActive = !banned && (isPermanent || expMs > nowMs);
  return {
    ok: true,
    gov: {
      banned,
      banReason,
      sessionRev,
      tier: vipActive ? "vip" : "free",
      vipExpiresAt: vipActive ? (isPermanent ? null : new Date(expMs).toISOString()) : null,
      creditedOrderIds: vipActive ? creditedOrderIds.slice(-100) : [],
      maxDevices,
      devicesClearedAt,
    },
  };
}

function isVipActive(gov) {
  if (!gov || gov.banned === true || gov.tier !== "vip") return false;
  if (!gov.vipExpiresAt) return true;
  const expMs = Date.parse(gov.vipExpiresAt);
  return Number.isFinite(expMs) && expMs > Date.now();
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

function publicUserShape(user, gov) {
  const vipActive = isVipActive(gov);
  const activeDevs = filterActiveDevices(user.devices, gov.devicesClearedAt);
  let vipDaysLeft = null;
  if (vipActive && gov.vipExpiresAt) {
    const expMs = Date.parse(gov.vipExpiresAt);
    if (Number.isFinite(expMs)) {
      vipDaysLeft = Math.max(0, Math.ceil((expMs - Date.now()) / 86400000));
    }
  }
  return {
    uid: user.uid,
    account: user.phone,
    maskedPhone: maskPhone(user.phone),
    nickname: user.nickname || `创作者_${String(user.phone || "").slice(-4)}`,
    tier: vipActive ? "vip" : "free",
    vipActive,
    vipExpiresAt: vipActive ? (gov.vipExpiresAt || null) : null,
    vipDaysLeft,
    creditedOrderIds: Array.isArray(gov.creditedOrderIds) ? gov.creditedOrderIds : [],
    deviceCount: activeDevs.length,
    maxDevices: gov.maxDevices,
    createdAt: user.createdAt || "",
    lastLoginAt: user.lastLoginAt || "",
  };
}

async function readAnnouncementSafe(kv) {
  if (!kv) return "";
  const r = await kvGetObjStrict(kv, "studio_cfg_upd");
  if (!r.ok || !r.found) return "";
  return sanitizeText(r.value?.announcement || "", 200);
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

export async function onRequestPost(context) {
  const { request, env } = context;
  const secret = await getSessionSecret(env);
  if (!secret) {
    return json({ ok: false, error: "云端账号服务密钥尚未就绪，请联系管理员" }, 503);
  }
  const kv = resolveStudioKv(env);
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "请求格式异常" }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) body = {};
  const action = String(body.action || "").trim();
  const unitPrice = Math.max(0.01, Math.min(1, Number(env?.SMS_UNIT_PRICE_CNY || 0.06)));

  // 1. 图形防刷验证码（未鉴权接口走实例内存滑窗限流，避免恶意刷图打爆 Pages Blob 复合写配额！）
  if (action === "challenge") {
    if (!kv) {
      return json({ ok: false, smsNotConfigured: true, transientError: true, error: "云端存储空间尚未绑定，暂无法发放验证码" }, 503);
    }
    const { tenMinKey } = bjTimeParts();
    const { ip, trusted } = getAuthoritativeClientIp(request);
    let smsEnabled = true;
    const ipHash = (await sha256Hex(`chal_ip|${ip}`)).slice(0, 16);
    const cap = trusted ? 20 : 8;
    if (!checkIsolateChalRate(`${tenMinKey}_${ipHash}`, cap)) {
      return json({ ok: false, error: "获取图形验证码过于频繁，请几分钟后再试" }, 429);
    }
    const sr = await kvGetObjStrict(kv, "studio_cfg_sms_enabled");
    if (!sr.ok) {
      return json({ ok: false, transientError: true, error: "验证服务暂忙，请稍后重试" }, 503);
    }
    if (sr.found && sr.value?.enabled === false) smsEnabled = false;

    const rnd = new Uint8Array(4);
    crypto.getRandomValues(rnd);
    let code = "";
    for (let i = 0; i < 4; i++) code += CHAL_CHARS[rnd[i] % CHAL_CHARS.length];
    const nonce = randomHex(12);
    const exp = Date.now() + 180 * 1000;
    const ansHash = await hmacSha256Hex(secret, `GYRS-ANS-V2|${nonce}|${code}`);
    const payloadB64 = b64urlEncode(JSON.stringify({ n: nonce, h: ansHash, exp }));
    const sig = await hmacSha256B64u(secret, `GYRS-CHAL-V2|${payloadB64}`);

    return json({
      ok: true,
      challengeToken: `${payloadB64}.${sig}`,
      svgDataUrl: buildVectorCaptchaSvg(code),
      expiresInSec: 180,
      smsConfigured: hasAliyunConfig(env) && Boolean(kv),
      smsEnabled,
    });
  }

  // 2. 发送手机短信验证码
  if (action === "send_code") {
    if (!kv) return json({ ok: false, smsNotConfigured: true, error: "云端存储空间尚未绑定，暂无法发送短信" }, 503);
    if (!hasAliyunConfig(env)) {
      return json({ ok: false, smsNotConfigured: true, error: "阿里云个人短信通道尚未填入密钥，请先完成 5 分钟开通配置" }, 503);
    }
    const [enRes, capRes] = await Promise.all([
      kvGetObjStrict(kv, "studio_cfg_sms_enabled"),
      kvGetObjStrict(kv, "studio_cfg_sms_cap"),
    ]);
    if (!enRes.ok || !capRes.ok) {
      return json({ ok: false, transientError: true, error: "短信风控配置读取暂忙，已暂停发送以保护额度，请稍后重试" }, 503);
    }
    if (enRes.found && enRes.value?.enabled === false) {
      return json({ ok: false, error: "短信发送通道当前已由管理员暂停，请稍后再试或联系作者" }, 503);
    }
    if (body.agreeTerms !== true) {
      return json({ ok: false, error: "请先勾选同意《用户协议与隐私政策》" }, 400);
    }
    const phone = normalizePhone(body.phone);
    if (!phone) return json({ ok: false, error: "请输入正确的 11 位中国大陆手机号" }, 400);
    const deviceId = sanitizeDeviceId(body.deviceId);
    if (!deviceId) return json({ ok: false, error: "缺少本机设备标识，请刷新后重试" }, 400);

    const chalParts = String(body.challengeToken || "").trim().split(".");
    const userAns = String(body.captchaAnswer || "").trim().toUpperCase();
    if (chalParts.length !== 2 || !/^[A-Z0-9]{4}$/.test(userAns)) {
      return json({ ok: false, refreshCaptcha: true, error: "请输入正确的 4 位图形验证码" }, 400);
    }
    const expectedChalSig = await hmacSha256B64u(secret, `GYRS-CHAL-V2|${chalParts[0]}`);
    if (!equalLengthCompare(expectedChalSig, chalParts[1])) {
      return json({ ok: false, refreshCaptcha: true, error: "图形验证码无效，请点图刷新后重试" }, 400);
    }
    let chalObj;
    try { chalObj = JSON.parse(b64urlDecodeToStr(chalParts[0])); }
    catch { return json({ ok: false, refreshCaptcha: true, error: "图形验证码无效，请刷新重试" }, 400); }
    if (!chalObj?.n || !chalObj?.h || !Number.isFinite(Number(chalObj.exp)) || Date.now() > Number(chalObj.exp)) {
      return json({ ok: false, refreshCaptcha: true, error: "图形验证码已过期，请点击图片刷新" }, 400);
    }
    const calcAnsHash = await hmacSha256Hex(secret, `GYRS-ANS-V2|${chalObj.n}|${userAns}`);
    if (!equalLengthCompare(calcAnsHash, chalObj.h)) {
      return json({ ok: false, refreshCaptcha: true, error: "图形验证码填错了，请重新输入" }, 400);
    }

    // 检查独立封禁键 studio_ban_<phone>（含兼容旧 studio_gov_ / studio_u_）：已封禁一律发短信前拦截
    const [banRes, govRes, legacyU] = await Promise.all([
      kvGetObjStrict(kv, `studio_ban_${phone}`),
      kvGetObjStrict(kv, `studio_gov_${phone}`),
      kvGetObjStrict(kv, `studio_u_${phone}`),
    ]);
    if (!banRes.ok || !govRes.ok || !legacyU.ok) {
      return json({ ok: false, transientError: true, error: "账号状态读取暂忙，请稍后重试" }, 503);
    }
    const isBannedNow = banRes.found ? Boolean(banRes.value?.banned) : (govRes.value?.banned !== undefined ? Boolean(govRes.value.banned) : Boolean(legacyU.value?.banned));
    const banReasonNow = banRes.found ? String(banRes.value?.banReason || "") : String(govRes.value?.banReason || legacyU.value?.banReason || "");
    if (isBannedNow) {
      return json({ ok: false, error: banReasonNow || "该手机号账号已被暂停使用，请联系作者处理" }, 403);
    }

    const { dayKey, hourKey, pretty } = bjTimeParts();
    const { ip, trusted } = getAuthoritativeClientIp(request);
    const ipHash = (await sha256Hex(`ip|${ip}`)).slice(0, 16);
    const devHash = (await sha256Hex(`dev|${deviceId}`)).slice(0, 16);
    const dailyCap = Math.max(10, Math.min(1000, Number(capRes.value?.dailyCap || 50)));

    const rsv = await reserveSmsQuota({
      env, kv, nonce: chalObj.n, phone, ipHash, ipTrusted: trusted, devHash, dayKey, hourKey, dailyCap,
    });
    if (!rsv.ok) {
      if (rsv.reason === "CHAL_USED") return json({ ok: false, refreshCaptcha: true, error: "该图形验证码已使用，请刷新后再发" }, 400);
      if (rsv.reason === "COOLDOWN") return json({ ok: false, cooldownSec: rsv.value || 60, refreshCaptcha: true, error: `发送太频繁啦，请 ${rsv.value || 60} 秒后再试` }, 429);
      if (rsv.reason === "PHONE_CAP") return json({ ok: false, refreshCaptcha: true, error: "该手机号今日验证码次数已达上限（5 次），请明天再试" }, 429);
      if (rsv.reason === "IP_SPRAY_CAP") return json({ ok: false, refreshCaptcha: true, error: "当前网络已向过多不同手机号请求验证码，请稍后再试" }, 429);
      if (rsv.reason === "IP_BURST") return json({ ok: false, refreshCaptcha: true, error: "操作过于频繁，请 5 秒后再试" }, 429);
      if (rsv.reason === "IP_H_CAP" || rsv.reason === "IP_D_CAP") return json({ ok: false, refreshCaptcha: true, error: "当前网络发送验证码过于频繁，请稍后再试" }, 429);
      if (rsv.reason === "DEV_CAP") return json({ ok: false, refreshCaptcha: true, error: "当前电脑今日发送验证码已达上限（5 次），请明天再试" }, 429);
      if (rsv.reason === "GLOBAL_CAP") {
        const alKey = `studio_alert_${dayKey}_100`;
        const alr = await kvGetObjStrict(kv, alKey);
        if (alr.ok && (!alr.found || Date.now() >= Number(alr.value?.exp || 0))) {
          await kvPutStrict(kv, alKey, { v: 1, exp: Date.now() + 172800000 });
          dispatchFeishuNonBlocking(context, env, `🚨【软件短信日封顶已触发】今日预占已达上限 ${dailyCap} 条（约 ¥${(dailyCap * unitPrice).toFixed(2)}），已自动熔断止损！时间：${pretty}`);
        }
        return json({ ok: false, refreshCaptcha: true, error: "今日全站短信额度已达保护上限，请联系作者或明日再试" }, 429);
      }
      return json({ ok: false, transientError: true, error: "防刷额度服务暂忙，已暂停发送短信，请稍后重试" }, 503);
    }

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

    let aliRes;
    try {
      aliRes = await callAliyunDypnsapi(env, "SendSmsVerifyCode", smsParams);
    } catch (err) {
      const errDetail = sanitizeText(`${err?.name || "Error"}: ${err?.message || "unknown"}`, 160);
      const isTimeoutUnknown = String(err?.name || "") === "AbortError" || /timeout|abort/i.test(errDetail);
      const tasks = [
        kvPutStrict(kv, "studio_last_sms_diag", {
          at: new Date().toISOString(),
          source: "send_code",
          phoneMasked: maskPhone(phone),
          signName: smsParams.SignName,
          templateCode: smsParams.TemplateCode,
          ok: false,
          httpStatus: 0,
          aliCode: isTimeoutUnknown ? "TIMEOUT_UNKNOWN" : "EXCEPTION",
          aliMessage: errDetail,
          requestId: "",
        }).catch(() => {}),
      ];
      // P1-11: 发送结果未知的超时不盲目回退冷却与额度，防止重发扣双倍短信费；确定未发出的异常才补偿回滚原存储
      if (!isTimeoutUnknown) {
        tasks.push(rollbackSmsQuotaOnUpstreamFailure({ env, kv, atomic: rsv.atomic, nonce: chalObj.n, phone, ipHash, devHash, dayKey, hourKey }));
      }
      await Promise.all(tasks);
      return json({
        ok: false,
        deliveryUnknown: isTimeoutUnknown,
        refreshCaptcha: true,
        error: isTimeoutUnknown
          ? "短信通道响应较慢（短信可能已发出）。若手机收到【恒创联众】验证码可直接填入登录，未收到请 60 秒后重试"
          : `连接短信通道异常（${err?.name || "error"}），请稍后重试或联系作者`,
      }, 502);
    }

    const codeResp = String(aliRes?.data?.Code || "");
    const aliMsg = sanitizeText(aliRes?.data?.Message || aliRes?.rawPreview || "", 160);
    const reqId = sanitizeText(aliRes?.data?.RequestId || "", 80);
    const bizId = sanitizeText(aliRes?.data?.Model?.BizId || "", 80);
    if (aliRes.malformed || aliRes.httpStatus !== 200 || codeResp !== "OK" || aliRes?.data?.Success === false) {
      const isFreqLimit = /BUSINESS_LIMIT_CONTROL|FREQUENCY/i.test(codeResp + " " + aliMsg);
      const cleanup = [
        kvPutStrict(kv, "studio_last_sms_diag", {
          at: new Date().toISOString(),
          source: "send_code",
          phoneMasked: maskPhone(phone),
          signName: smsParams.SignName,
          templateCode: smsParams.TemplateCode,
          ok: false,
          httpStatus: aliRes.httpStatus,
          aliCode: codeResp || String(aliRes.httpStatus),
          aliMessage: aliMsg,
          requestId: reqId,
        }).catch(() => {}),
      ];
      if (!isFreqLimit) {
        cleanup.push(rollbackSmsQuotaOnUpstreamFailure({ env, kv, atomic: rsv.atomic, nonce: chalObj.n, phone, ipHash, devHash, dayKey, hourKey }));
      }
      await Promise.all(cleanup);
      if (isFreqLimit) {
        return json({ ok: false, refreshCaptcha: true, error: "运营商提示该号码发送过于频繁，请稍后再试" }, 429);
      }
      return json({ ok: false, refreshCaptcha: true, error: `短信发送失败（${codeResp || aliRes.httpStatus}${aliMsg ? ": " + aliMsg.slice(0, 60) : ""}），请核对手机号或联系作者` }, 502);
    }

    // P1-10: 阿里云已确认 OK 后立刻返回成功给客户端，统计/诊断/飞书额度提醒放异步后台任务，绝不因二次存储延迟拖超时！
    const postSendJob = (async () => {
      try {
        await kvPutStrict(kv, "studio_last_sms_diag", {
          at: new Date().toISOString(),
          source: "send_code",
          phoneMasked: maskPhone(phone),
          signName: smsParams.SignName,
          templateCode: smsParams.TemplateCode,
          ok: true,
          httpStatus: aliRes.httpStatus,
          aliCode: codeResp,
          aliMessage: aliMsg,
          requestId: reqId,
          bizId,
        }).catch(() => {});

        const subKey = `studio_cnt_sub_${dayKey}`;
        const subCur = await kvGetObjStrict(kv, subKey);
        if (subCur.ok) {
          await kvPutStrict(kv, subKey, { v: readExpiringInt(subCur.value) + 1, exp: Date.now() + 172800000 }).catch(() => {});
        }

        const pct = Math.floor((rsv.nextAll / dailyCap) * 100);
        for (const mark of [50, 80]) {
          if (pct >= mark) {
            const mk = `studio_alert_${dayKey}_${mark}`;
            const mr = await kvGetObjStrict(kv, mk);
            if (mr.ok && (!mr.found || Date.now() >= Number(mr.value?.exp || 0))) {
              await kvPutStrict(kv, mk, { v: 1, exp: Date.now() + 172800000 }).catch(() => {});
              dispatchFeishuNonBlocking(context, env, `⚠️【软件短信额度提醒】今日已用 ${rsv.nextAll}/${dailyCap} 条（${mark}%，约 ¥${(rsv.nextAll * unitPrice).toFixed(2)}），最新触发：${maskPhone(phone)}，时间：${pretty}`);
            }
          }
        }
      } catch {}
    })();
    if (context && typeof context.waitUntil === "function") {
      try { context.waitUntil(postSendJob); } catch {}
    } else {
      await Promise.race([postSendJob, new Promise((r) => setTimeout(r, 1200))]);
    }

    return json({ ok: true, refreshCaptcha: true, maskedPhone: maskPhone(phone), cooldownSec: 60, validSec: 300 });
  }

  // 3. 核验短信验证码并登录/自动注册（严格分离 studio_gov_*，永不反覆管理员封禁或会员！）
  if (action === "verify_login") {
    if (!kv) return json({ ok: false, error: "云端存储空间尚未绑定" }, 503);
    if (!hasAliyunConfig(env)) {
      return json({ ok: false, smsNotConfigured: true, error: "阿里云个人短信通道尚未配置完成" }, 503);
    }
    if (body.agreeTerms !== true) {
      return json({ ok: false, error: "请先勾选同意《用户协议与隐私政策》" }, 400);
    }
    const phone = normalizePhone(body.phone);
    if (!phone) return json({ ok: false, error: "请输入正确的 11 位手机号" }, 400);
    const code = String(body.code || "").trim();
    if (!/^\d{6}$/.test(code)) return json({ ok: false, error: "请输入 6 位数字短信验证码" }, 400);
    const deviceId = sanitizeDeviceId(body.deviceId);
    if (!deviceId) return json({ ok: false, error: "缺少设备标识，请重试" }, 400);
    const deviceName = sanitizeText(body.deviceName || "Windows 电脑", 48) || "Windows 电脑";
    const appVersion = sanitizeText(body.appVersion || "", 24);
    const remember = body.remember !== false;

    const failKey = `studio_vfail_${phone}`;
    const userKey = `studio_u_${phone}`;
    const cdKey = `studio_cd_${phone}`;
    const [failRes, preUserRes, cdRes] = await Promise.all([
      kvGetObjStrict(kv, failKey),
      kvGetObjStrict(kv, userKey),
      kvGetObjStrict(kv, cdKey),
    ]);
    if (!failRes.ok || !preUserRes.ok || !cdRes.ok) {
      return json({ ok: false, transientError: true, error: "账号服务暂忙，请稍后重试（原有会员权益绝对安全）" }, 503);
    }
    const nowVerifyMs = Date.now();
    const sentAtMs = Number(cdRes.value?.sentAt || (cdRes.value?.exp ? Number(cdRes.value.exp) - 60000 : 0));
    if (!cdRes.found || !Number.isFinite(sentAtMs) || nowVerifyMs - sentAtMs > 600000) {
      return json({ ok: false, error: "请先点击「获取验证码」收到短信后再登录" }, 400);
    }
    const preGovRead = await readAuthoritativeGov(kv, phone, preUserRes.value);
    if (!preGovRead.ok) {
      return json({ ok: false, transientError: true, error: "账号服务暂忙，请稍后重试（原有会员权益绝对安全）" }, 503);
    }
    const fails = readExpiringInt(failRes.value);
    if (fails >= 5) {
      return json({ ok: false, error: "验证码连续输错过多，请 10 分钟后重新获取" }, 429);
    }
    const preGov = preGovRead.gov;
    if (preGov.banned) {
      return json({ ok: false, error: preGov.banReason || "该手机号账号已被暂停使用，如有疑问请联系作者" }, 403);
    }

    const checkParams = { PhoneNumber: phone, CountryCode: "86", VerifyCode: code };
    const scheme = String(env?.ALIYUN_SMS_SCHEME_NAME || "").trim();
    if (scheme) checkParams.SchemeName = scheme;

    let aliRes;
    try {
      aliRes = await callAliyunDypnsapi(env, "CheckSmsVerifyCode", checkParams);
    } catch {
      return json({ ok: false, transientError: true, error: "核验短信超时，请稍后重试（不会累计输错次数）" }, 502);
    }

    // P1-05: 仅在明确 200+OK 且 VerifyResult 明确返回非 PASS（或阿里云明确返回验证码错误码）时才计为客户输错；429/5xx/畸形响应一律不计错！
    if (aliRes.malformed || aliRes.httpStatus === 429 || aliRes.httpStatus >= 500) {
      return json({ ok: false, transientError: true, error: `短信核验通道暂时异常（${aliRes.httpStatus}），请稍后重试` }, 502);
    }
    const aliCode = typeof aliRes.data?.Code === "string" ? aliRes.data.Code : "";
    const rawVr = aliRes.data?.Model?.VerifyResult;
    const verifyResult = typeof rawVr === "string" ? rawVr.trim().toUpperCase() : "";
    const isKnownWrongResult = verifyResult === "UNKNOWN" || verifyResult === "FAIL" || verifyResult === "EXPIRED";
    const isGenuineWrongOtp =
      (aliRes.httpStatus === 200 && aliCode === "OK" && isKnownWrongResult) ||
      /^isv\.(VERIFY_CODE|CODE_EXPIRED|MOBILE_COUNT|ValidateFail)/i.test(aliCode);
    const passed = aliRes.httpStatus === 200 && aliCode === "OK" && verifyResult === "PASS";

    if (!passed) {
      if (!isGenuineWrongOtp) {
        return json({ ok: false, transientError: true, error: `短信核验通道返回异常（${aliCode || aliRes.httpStatus}），请稍后重试` }, 502);
      }
      const wf = await kvPutStrict(kv, failKey, { v: fails + 1, exp: Date.now() + 600 * 1000 });
      if (!wf.ok) return json({ ok: false, transientError: true, error: "核验服务暂忙，请稍后重试" }, 503);
      return json({ ok: false, error: "短信验证码不正确或已过期，请核对后重试" }, 400);
    }
    await kvPutStrict(kv, failKey, { v: 0, exp: Date.now() + 1000 }).catch(() => {});

    // P0 根治：通过阿里云核验后、写会话前，重新读取权威分键治理态与 studio_u_<phone>！
    const freshUserRes = await kvGetObjStrict(kv, userKey);
    if (!freshUserRes.ok) {
      return json({ ok: false, transientError: true, error: "账号治理状态核验暂忙，请稍后重试" }, 503);
    }
    const freshGovRead = await readAuthoritativeGov(kv, phone, freshUserRes.value);
    if (!freshGovRead.ok) {
      return json({ ok: false, transientError: true, error: "账号治理状态核验暂忙，请稍后重试" }, 503);
    }
    const gov = freshGovRead.gov;
    if (gov.banned) {
      return json({ ok: false, error: gov.banReason || "该手机号账号已被暂停使用，如有疑问请联系作者" }, 403);
    }

    const existing = freshUserRes.found ? freshUserRes.value : null;
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const { pretty } = bjTimeParts(nowMs);
    const sid = randomHex(12);
    const ttlMs = remember ? 90 * 86400 * 1000 : 24 * 3600 * 1000;
    const expMs = nowMs + ttlMs;
    const isNew = !existing;
    const wasFirstLogin = !existing || !existing.lastLoginAt;

    // P1-R2-06: 合并独立设备键 studio_dev_<phone>_* 与历史 devices[]，双设备并发登录写各自独立键永不互踩 401！
    const devHash = (await sha256Hex(`dev|${deviceId}`)).slice(0, 16);
    const devPrefixRes = await listPrefixValuesStrict(kv, `studio_dev_${phone}_`, 5);
    if (!devPrefixRes.ok) {
      return json({ ok: false, transientError: true, error: "设备列表核验暂忙，请稍后重试" }, 503);
    }
    const devById = new Map();
    for (const d of filterActiveDevices(existing?.devices, gov.devicesClearedAt, nowMs)) {
      if (d && d.deviceId) devById.set(d.deviceId, d);
    }
    for (const d of (devPrefixRes.items || [])) {
      if (!d || !d.deviceId) continue;
      if (d.revoked) { devById.delete(d.deviceId); continue; }
      if (d.expMs && Number.isFinite(Number(d.expMs)) && nowMs > Number(d.expMs)) { devById.delete(d.deviceId); continue; }
      if (gov.devicesClearedAt && Number(d.issuedAtMs || 0) <= gov.devicesClearedAt) { devById.delete(d.deviceId); continue; }
      devById.set(d.deviceId, d);
    }
    const rawDevs = Array.from(devById.values());
    const revChecks = await Promise.all(
      rawDevs.map((d) =>
        d && typeof d.sid === "string" && /^[A-Za-z0-9_]{8,64}$/.test(d.sid)
          ? kvGetObjStrict(kv, `studio_revsid_${d.sid}`)
          : Promise.resolve({ ok: true, found: false })
      )
    );
    if (revChecks.some((r) => !r.ok)) {
      return json({ ok: false, transientError: true, error: "设备会话状态核验暂忙，请稍后重试" }, 503);
    }
    const devs = rawDevs.filter((_, i) => !revChecks[i].found);
    const curDevRec = { deviceId, deviceName, sid, issuedAtMs: nowMs, expMs, revoked: false, appVersion, firstSeenAt: devById.get(deviceId)?.firstSeenAt || nowIso, lastSeenAt: nowIso };
    const idx = devs.findIndex((d) => d && d.deviceId === deviceId);
    if (idx >= 0) {
      devs[idx] = curDevRec;
    } else if (devs.length >= gov.maxDevices) {
      return json({
        ok: false,
        deviceLimitReached: true,
        error: `该手机号已绑定 ${devs.length}/${gov.maxDevices} 台电脑；请先在旧电脑点「退出登录」，或联系作者一键解绑旧设备`,
      }, 403);
    } else {
      devs.push(curDevRec);
    }

    // P0-R2-02 根治：永久原样保留旧 studio_u_<phone> 上的历史治理基准字段，绝不因新分键存在而丢弃旧会员 100 天或永久基准！
    const legacyPreserve = {};
    if (existing) {
      for (const k of ["banned", "banReason", "sessionRev", "tier", "vipExpiresAt", "maxDevices", "devicesClearedAt", "remark"]) {
        if (existing[k] !== undefined) legacyPreserve[k] = existing[k];
      }
    }
    const nextUser = {
      ...legacyPreserve,
      uid: existing?.uid || `G${nowMs.toString(36).toUpperCase()}${randomHex(2).toUpperCase()}`,
      phone,
      nickname: existing?.nickname || `创作者_${phone.slice(-4)}`,
      devices: devs,
      createdAt: existing?.createdAt || nowIso,
      lastLoginAt: nowIso,
    };

    const [wDev, wUser] = await Promise.all([
      kvPutStrict(kv, `studio_dev_${phone}_${devHash}`, curDevRec),
      kvPutStrict(kv, userKey, nextUser),
    ]);
    if (!wDev.ok || !wUser.ok) {
      return json({ ok: false, transientError: true, error: "保存云端账号档案失败，请稍后重试" }, 503);
    }
    await kvPutStrict(kv, `studio_act_${phone}`, {
      lastSeenAt: nowIso,
      appVersion,
      rhBound: Boolean(body.rhBound),
    }).catch(() => {});

    const sessionToken = await signSessionToken(secret, {
      uid: nextUser.uid,
      phone: nextUser.phone,
      rev: gov.sessionRev,
      did: deviceId,
      sid,
      iat: nowMs,
      exp: expMs,
    });

    if (wasFirstLogin) {
      dispatchFeishuNonBlocking(
        context,
        env,
        `🎉【硅基野人软件 · ${isNew ? "新用户手机注册" : "预开会员首次登录"}】\n编号：${nextUser.uid}\n手机：${maskPhone(phone)}（完整号仅在官网后台查看）\n版本：V${appVersion || "3.5.0"}\n时间：${pretty}`
      );
    }

    const announcement = await readAnnouncementSafe(kv);
    return json({ ok: true, isNew, sessionToken, user: publicUserShape(nextUser, gov), announcement });
  }

  // 4. 校验会话与同步会员/封禁/公告状态
  if (action === "me") {
    const authHeader = String(request.headers.get("authorization") || "");
    const rawTok = authHeader.toLowerCase().startsWith("bearer ") ? authHeader.slice(7).trim() : String(body.sessionToken || "").trim();
    const tok = await verifySessionToken(secret, rawTok);
    if (!tok) {
      return json({ ok: false, kicked: true, reason: "登录状态已过期，请重新用手机号验证登录" }, 401);
    }
    if (!kv) {
      return json({ ok: false, transientError: true, error: "云端存储暂不可用" }, 503);
    }
    const devHashMe = (await sha256Hex(`dev|${tok.did}`)).slice(0, 16);
    const [userRes, revRes, devKeyRes] = await Promise.all([
      kvGetObjStrict(kv, `studio_u_${tok.phone}`),
      kvGetObjStrict(kv, `studio_revsid_${tok.sid}`),
      kvGetObjStrict(kv, `studio_dev_${tok.phone}_${devHashMe}`),
    ]);
    if (!userRes.ok || !revRes.ok || !devKeyRes.ok) {
      return json({ ok: false, transientError: true, error: "云端账号库暂时繁忙，请稍后再同步" }, 503);
    }
    if (revRes.found) {
      return json({ ok: false, kicked: true, reason: "当前会话已退出登录，请重新用手机号验证登录" }, 401);
    }
    if (!userRes.found || !userRes.value) {
      return json({ ok: false, kicked: true, reason: "账号记录不存在，请重新验证登录" }, 401);
    }
    const user = userRes.value;
    const govRead = await readAuthoritativeGov(kv, tok.phone, user);
    if (!govRead.ok) {
      return json({ ok: false, transientError: true, error: "云端账号库暂时繁忙，请稍后再同步" }, 503);
    }
    const gov = govRead.gov;
    if (gov.banned) {
      return json({ ok: false, kicked: true, banned: true, reason: gov.banReason || "该账号已被暂停使用，如有疑问请联系作者" }, 403);
    }
    if (String(user.uid || "") !== String(tok.uid || "")) {
      return json({ ok: false, kicked: true, reason: "账号标识不匹配，请重新验证登录" }, 401);
    }
    if (gov.sessionRev !== Number(tok.rev || 0)) {
      return json({ ok: false, kicked: true, reason: "登录状态已被管理员重置，请重新验证手机号登录" }, 401);
    }
    let devMatch = false;
    if (devKeyRes.found && devKeyRes.value) {
      const dk = devKeyRes.value;
      devMatch = !dk.revoked && dk.deviceId === tok.did && dk.sid === tok.sid && (!gov.devicesClearedAt || Number(dk.issuedAtMs || 0) > gov.devicesClearedAt) && (!dk.expMs || Date.now() <= Number(dk.expMs));
    } else {
      const activeDevs = filterActiveDevices(user.devices, gov.devicesClearedAt);
      devMatch = Boolean(activeDevs.find((d) => d && d.deviceId === tok.did && d.sid === tok.sid));
    }
    if (!devMatch) {
      return json({ ok: false, kicked: true, reason: "当前会话已注销或电脑已解绑，请重新验证手机号登录" }, 401);
    }

    const appVersion = sanitizeText(body.appVersion || "", 24);
    const rhBoundProvided = typeof body.rhBound === "boolean";
    const actKey = `studio_act_${tok.phone}`;
    const actRes = await kvGetObjStrict(kv, actKey);
    const curAct = (actRes.ok && actRes.found && actRes.value) ? actRes.value : {};
    const lastSeenMs = Date.parse(curAct.lastSeenAt || "") || 0;
    const needActWrite =
      (appVersion && appVersion !== curAct.appVersion) ||
      (rhBoundProvided && body.rhBound !== Boolean(curAct.rhBound)) ||
      (Date.now() - lastSeenMs > 6 * 3600 * 1000);
    if (needActWrite) {
      await kvPutStrict(kv, actKey, {
        lastSeenAt: new Date().toISOString(),
        appVersion: appVersion || curAct.appVersion || "",
        rhBound: rhBoundProvided ? body.rhBound : Boolean(curAct.rhBound),
      }).catch(() => {});
    }

    const announcement = await readAnnouncementSafe(kv);
    return json({ ok: true, user: publicUserShape(user, gov), announcement });
  }

  // 5. 退出登录（P2-09: 即使 sessionRev 已变更，只要 uid+did+sid 匹配依然顺手移除残留设备槽位再汇报 released:true）
  if (action === "logout") {
    const authHeader = String(request.headers.get("authorization") || "");
    const rawTok = authHeader.toLowerCase().startsWith("bearer ") ? authHeader.slice(7).trim() : String(body.sessionToken || "").trim();
    const tok = await verifySessionToken(secret, rawTok);
    if (!tok) {
      return json({ ok: true, released: true, alreadyExpired: true });
    }
    if (!kv) {
      return json({ ok: false, released: false, transientError: true, error: "云端存储暂不可用，未能释放绑定名额" }, 503);
    }
    // R3 P1: 先写入独立会话吊销墓碑 studio_revsid_<sid>，再校验同设备是否仍为本 sid 后才吊销设备键（防旧会话迟到退出误杀新会话）
    const devHashLo = (await sha256Hex(`dev|${tok.did}`)).slice(0, 16);
    const devKeyLo = `studio_dev_${tok.phone}_${devHashLo}`;
    const [wRev, curDevLo] = await Promise.all([
      kvPutStrict(kv, `studio_revsid_${tok.sid}`, { v: 1, exp: Number(tok.exp || Date.now()) + 3600 * 1000 }),
      kvGetObjStrict(kv, devKeyLo),
    ]);
    if (!wRev.ok || !curDevLo.ok) {
      return json({ ok: false, released: false, transientError: true, error: "吊销当前会话失败，请稍后重试" }, 503);
    }
    if (!curDevLo.found || curDevLo.value?.sid === tok.sid) {
      const wDevLo = await kvPutStrict(kv, devKeyLo, { deviceId: tok.did, sid: tok.sid, revoked: true, revokedAt: new Date().toISOString() });
      if (!wDevLo.ok) {
        return json({ ok: false, released: false, transientError: true, error: "吊销当前会话失败，请稍后重试" }, 503);
      }
    }
    const userKey = `studio_u_${tok.phone}`;
    const userRes = await kvGetObjStrict(kv, userKey);
    if (!userRes.ok) {
      return json({ ok: false, released: false, transientError: true, error: "云端账号库暂忙，稍后会自动补释放绑定名额" }, 503);
    }
    if (!userRes.found || !userRes.value) {
      return json({ ok: true, released: true });
    }
    const user = userRes.value;
    if (String(user.uid || "") !== String(tok.uid || "")) {
      return json({ ok: true, released: true, alreadyRevoked: true });
    }
    const devs = Array.isArray(user.devices) ? user.devices : [];
    const nextDevs = devs.filter((d) => !(d && d.deviceId === tok.did && d.sid === tok.sid));
    if (nextDevs.length !== devs.length) {
      const w = await kvPutStrict(kv, userKey, { ...user, devices: nextDevs });
      if (!w.ok) {
        return json({ ok: false, released: false, transientError: true, error: "释放云端绑定名额失败，请稍后重试" }, 503);
      }
    }
    return json({ ok: true, released: true });
  }

  return json({ ok: false, error: "不支持的请求类型" }, 400);
}
