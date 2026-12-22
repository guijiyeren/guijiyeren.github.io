/* EdgeOne Pages Edge Function: /api/studio/auth
 * 硅基野人自媒体全自动系统 · 云端手机短信验证码登录、独立会话校验与防刷止损接口（Codex R2 全量根治版）
 * 架构级防竞态隔离：
 *   - studio_u_<phone>        : 仅由 auth.js 写入（登录会话与设备列表）
 *   - studio_gov_<phone>      : 仅由 admin.js 写入（VIP 会员、封禁、sessionRev、devicesClearedAt），auth.js 严格只读 -> 登录绝不可能反覆封禁或会员！
 *   - studio_act_<phone>      : 仅由心跳遥测写入（lastSeenAt / appVersion / rhBound）
 *   - studio_cfg_sms_enabled  : 仅由 set_sms_enabled 写入（紧急暂停开关）
 *   - studio_cfg_sms_cap      : 仅由 set_sms_cap 写入（每日条数封顶）
 */

const EMPTY_SHA256 = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
const ALIYUN_HOST = "dypnsapi.aliyuncs.com";
const ALIYUN_VERSION = "2017-05-25";
const DEFAULT_SMS_SIGN = "速通互联验证码";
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

function normalizePhone(raw) {
  let s = String(raw || "").replace(/[\s\-()]/g, "");
  if (s.startsWith("+86")) s = s.slice(3);
  else if (s.startsWith("0086")) s = s.slice(4);
  else if (s.length === 13 && s.startsWith("86")) s = s.slice(2);
  return /^1[3-9]\d{9}$/.test(s) ? s : "";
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

// P1-04: 仅 EdgeOne 官方属性 request.eo.clientIp 视为可信 IP；缺失时即使有头回退也标 trusted=false 走严格窄额度
function getAuthoritativeClientIp(request) {
  const eoIp = (request && request.eo && typeof request.eo.clientIp === "string") ? request.eo.clientIp.trim() : "";
  if (eoIp) {
    const norm = eoIp.toLowerCase().replace(/^::ffff:/, "").slice(0, 64);
    if (/^[0-9a-f.:]{3,64}$/.test(norm)) return { ip: norm, trusted: true };
  }
  const hdrIp = String(request.headers.get("eo-connecting-ip") || "").trim().toLowerCase().replace(/^::ffff:/, "").slice(0, 64);
  if (hdrIp && /^[0-9a-f.:]{3,64}$/.test(hdrIp)) {
    return { ip: `untrusted_${hdrIp}`, trusted: false };
  }
  return { ip: "unknown", trusted: false };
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
  const resp = await fetch(url, {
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
    signal: AbortSignal.timeout(10000),
  });
  const parsed = await resp.json().catch(() => null);
  return { httpStatus: resp.status, data: parsed, malformed: !parsed || typeof parsed !== "object" || Array.isArray(parsed) };
}

function dispatchFeishuNonBlocking(context, env, text) {
  const run = (async () => {
    try {
      const hook = String(env?.FEISHU_STUDIO_WEBHOOK || "").trim();
      if (!/^https:\/\/open\.(feishu\.cn|larksuite\.com)\/open-apis\/bot\/v2\/hook\/[A-Za-z0-9_-]{8,}$/i.test(hook)) {
        return false;
      }
      const r = await fetch(hook, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ msg_type: "text", content: { text: String(text || "").slice(0, 1200) } }),
        signal: AbortSignal.timeout(2500),
      });
      const j = await r.json().catch(() => null);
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

function buildVectorCaptchaSvg(code) {
  const rand = new Uint8Array(40);
  crypto.getRandomValues(rand);
  const palette = ["#1e3a8a", "#065f46", "#5b21b6", "#9a3412", "#881337"];
  const groups = String(code).split("").map((ch, idx) => {
    const strokes = GLYPH_STROKES[ch] || GLYPH_STROKES["8"];
    const tx = 14 + idx * 27 + (rand[idx] % 4);
    const ty = 9 + (rand[idx + 4] % 5);
    const rot = (rand[idx + 8] % 27) - 13;
    const sk = ((rand[idx + 12] % 13) - 6);
    const col = palette[rand[idx + 16] % palette.length];
    const dStr = strokes.map((d) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`).join("");
    return `<g transform="translate(${tx},${ty}) rotate(${rot} 7 11) skewX(${sk})">${dStr}</g>`;
  }).join("");
  const lines = [0, 1, 2].map((i) => {
    const y1 = 5 + (rand[20 + i * 3] % 32);
    const cy = 4 + (rand[21 + i * 3] % 34);
    const y2 = 5 + (rand[22 + i * 3] % 32);
    return `<path d="M4 ${y1} Q63 ${cy} 122 ${y2}" stroke="#94a3b8" stroke-width="1.25" fill="none" opacity="0.6"/>`;
  }).join("");
  const dots = [0, 1, 2, 3, 4, 5].map((i) => {
    const cx = 10 + (rand[30 + i] % 108);
    const cy = 6 + (rand[34 + (i % 6)] % 30);
    return `<circle cx="${cx}" cy="${cy}" r="1.2" fill="#64748b" opacity="0.55"/>`;
  }).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="126" height="42" viewBox="0 0 126 42"><rect width="126" height="42" rx="8" fill="#f1f5f9"/>${lines}${dots}${groups}</svg>`;
  return "data:image/svg+xml;base64," + btoa(svg);
}

// P1-02: 严格要求 JSON 为非 null 普通对象，绝不把存坏的 "null"/"[]" 当成空账号覆盖重建！
async function kvGetObjStrict(kv, key) {
  try {
    const raw = await kv.get(key);
    if (raw === null || raw === undefined || raw === "") {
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
  const r = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmd),
    signal: AbortSignal.timeout(4000),
  });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j || j.error) throw new Error(j?.error || `redis_${r.status}`);
  return j.result;
}

const LUA_ATOMIC_RESERVE_SMS = `
if redis.call('EXISTS', KEYS[1]) == 1 then return {'CHAL_USED', 0} end
local cd = redis.call('TTL', KEYS[2])
if cd > 0 then return {'COOLDOWN', cd} end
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
redis.call('SET', KEYS[1], '1', 'EX', 300)
redis.call('SET', KEYS[2], '1', 'EX', 60)
redis.call('INCR', KEYS[3]); redis.call('EXPIRE', KEYS[3], 172800)
redis.call('INCR', KEYS[4]); redis.call('EXPIRE', KEYS[4], 4000)
redis.call('INCR', KEYS[5]); redis.call('EXPIRE', KEYS[5], 172800)
redis.call('INCR', KEYS[6]); redis.call('EXPIRE', KEYS[6], 172800)
local nextAll = redis.call('INCR', KEYS[7]); redis.call('EXPIRE', KEYS[7], 172800)
return {'OK', nextAll}
`;

async function reserveSmsQuota({ env, kv, nonce, phone, ipHash, ipTrusted, devHash, dayKey, hourKey, dailyCap }) {
  const kChal = `studio_chal_${nonce}`;
  const kCd = `studio_cd_${phone}`;
  const kPhone = `studio_cnt_p_${dayKey}_${phone}`;
  const kIpH = `studio_cnt_iph_${hourKey}_${ipHash}`;
  const kIpD = `studio_cnt_ipd_${dayKey}_${ipHash}`;
  const kDev = `studio_cnt_dev_${dayKey}_${devHash}`;
  const kAll = `studio_cnt_all_${dayKey}`;
  const ipHourCap = ipTrusted ? 15 : 5;
  const ipDayCap = ipTrusted ? 30 : 10;

  if (hasAtomicRedis(env)) {
    try {
      const res = await redisEval(env, LUA_ATOMIC_RESERVE_SMS, [kChal, kCd, kPhone, kIpH, kIpD, kDev, kAll], [5, ipHourCap, ipDayCap, 8, dailyCap]);
      const tag = String(Array.isArray(res) ? res[0] : "");
      const val = Number(Array.isArray(res) ? res[1] : 0);
      if (tag === "OK") {
        await kvPutStrict(kv, kAll, { v: val, exp: Date.now() + 172800000 }).catch(() => {});
        return { ok: true, nextAll: val, atomic: true };
      }
      return { ok: false, reason: tag, value: val };
    } catch {
      return { ok: false, reason: "STORAGE_UNAVAILABLE" };
    }
  }

  const now = Date.now();
  const [rChal, rCd, rPhone, rIpH, rIpD, rDev, rAll] = await Promise.all([
    kvGetObjStrict(kv, kChal),
    kvGetObjStrict(kv, kCd),
    kvGetObjStrict(kv, kPhone),
    kvGetObjStrict(kv, kIpH),
    kvGetObjStrict(kv, kIpD),
    kvGetObjStrict(kv, kDev),
    kvGetObjStrict(kv, kAll),
  ]);
  if (!rChal.ok || !rCd.ok || !rPhone.ok || !rIpH.ok || !rIpD.ok || !rDev.ok || !rAll.ok) {
    return { ok: false, reason: "STORAGE_UNAVAILABLE" };
  }
  if (rChal.found && (!rChal.value?.exp || now < Number(rChal.value.exp))) {
    return { ok: false, reason: "CHAL_USED" };
  }
  if (rCd.found && Number(rCd.value?.exp || 0) > now) {
    return { ok: false, reason: "COOLDOWN", value: Math.max(1, Math.ceil((Number(rCd.value.exp) - now) / 1000)) };
  }
  const phoneCnt = readExpiringInt(rPhone.value, now);
  const ipHCnt = readExpiringInt(rIpH.value, now);
  const ipDCnt = readExpiringInt(rIpD.value, now);
  const devCnt = readExpiringInt(rDev.value, now);
  const allCnt = readExpiringInt(rAll.value, now);

  if (phoneCnt >= 5) return { ok: false, reason: "PHONE_CAP" };
  if (ipHCnt >= ipHourCap) return { ok: false, reason: "IP_H_CAP" };
  if (ipDCnt >= ipDayCap) return { ok: false, reason: "IP_D_CAP" };
  if (devCnt >= 8) return { ok: false, reason: "DEV_CAP" };
  if (allCnt >= dailyCap) return { ok: false, reason: "GLOBAL_CAP", value: allCnt };

  const nextAll = allCnt + 1;
  const writes = await Promise.all([
    kvPutStrict(kv, kChal, { v: 1, exp: now + 300 * 1000 }),
    kvPutStrict(kv, kCd, { v: 1, exp: now + 60 * 1000 }),
    kvPutStrict(kv, kPhone, { v: phoneCnt + 1, exp: now + 172800 * 1000 }),
    kvPutStrict(kv, kIpH, { v: ipHCnt + 1, exp: now + 4000 * 1000 }),
    kvPutStrict(kv, kIpD, { v: ipDCnt + 1, exp: now + 172800 * 1000 }),
    kvPutStrict(kv, kDev, { v: devCnt + 1, exp: now + 172800 * 1000 }),
    kvPutStrict(kv, kAll, { v: nextAll, exp: now + 172800 * 1000 }),
  ]);
  if (writes.some((w) => !w.ok)) return { ok: false, reason: "STORAGE_UNAVAILABLE" };
  return { ok: true, nextAll, atomic: false };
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
    if (!obj.phone || !obj.uid || !obj.did || typeof obj.sid !== "string" || !/^[A-Za-z0-9_-]{8,64}$/.test(obj.sid)) return null;
    if (!Number.isFinite(Number(obj.exp)) || Date.now() > Number(obj.exp)) return null;
    return obj;
  } catch {
    return null;
  }
}

// 权威治理态严格只读合并（studio_gov_<phone> 永远优先于 studio_u_<phone>，auth.js 从不写 studio_gov_*）
function resolveGov(gov, legacyUser = null) {
  const g = gov && typeof gov === "object" ? gov : {};
  const u = legacyUser && typeof legacyUser === "object" ? legacyUser : {};
  return {
    banned: g.banned !== undefined ? Boolean(g.banned) : Boolean(u.banned),
    banReason: g.banReason !== undefined ? String(g.banReason || "") : String(u.banReason || ""),
    sessionRev: Math.max(1, Number(g.sessionRev || u.sessionRev || 1)),
    tier: g.tier !== undefined ? g.tier : (u.tier || "free"),
    vipExpiresAt: g.tier !== undefined ? (g.vipExpiresAt || null) : (u.vipExpiresAt || null),
    maxDevices: Math.max(1, Math.min(10, Number(g.maxDevices || u.maxDevices || 3))),
    devicesClearedAt: Number(g.devicesClearedAt || 0),
  };
}

function isVipActive(gov) {
  if (!gov || gov.banned === true || gov.tier !== "vip") return false;
  if (!gov.vipExpiresAt) return true;
  const expMs = Date.parse(gov.vipExpiresAt);
  return Number.isFinite(expMs) && expMs > Date.now();
}

function filterActiveDevices(devices, clearedAtMs) {
  const list = Array.isArray(devices) ? devices : [];
  if (!clearedAtMs) return list.filter((d) => d && d.deviceId);
  return list.filter((d) => {
    if (!d || !d.deviceId) return false;
    const issued = Number(d.issuedAtMs || Date.parse(d.lastSeenAt || d.firstSeenAt || "") || 0);
    return issued > clearedAtMs;
  });
}

function publicUserShape(user, gov) {
  const vipActive = isVipActive(gov);
  const activeDevs = filterActiveDevices(user.devices, gov.devicesClearedAt);
  return {
    uid: user.uid,
    account: user.phone,
    maskedPhone: maskPhone(user.phone),
    nickname: user.nickname || `创作者_${String(user.phone || "").slice(-4)}`,
    tier: vipActive ? "vip" : "free",
    vipActive,
    vipExpiresAt: vipActive ? (gov.vipExpiresAt || null) : null,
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

function resolveStudioKv(env) {
  for (const name of ["STUDIO_KV", "WIKI_KV"]) {
    if (env && env[name] && typeof env[name].get === "function") return env[name];
    if (typeof globalThis !== "undefined" && globalThis[name] && typeof globalThis[name].get === "function") return globalThis[name];
  }
  try { if (typeof STUDIO_KV !== "undefined" && STUDIO_KV && typeof STUDIO_KV.get === "function") return STUDIO_KV; } catch {}
  try { if (typeof WIKI_KV !== "undefined" && WIKI_KV && typeof WIKI_KV.get === "function") return WIKI_KV; } catch {}
  return null;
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
  const action = String(body?.action || "").trim();
  const unitPrice = Math.max(0.01, Math.min(1, Number(env?.SMS_UNIT_PRICE_CNY || 0.06)));

  // 1. 图形防刷验证码（P1-03: 缺失 KV 绑定或存储故障一律 fail-closed 503，绝不放行未计数的签发）
  if (action === "challenge") {
    if (!kv) {
      return json({ ok: false, smsNotConfigured: true, transientError: true, error: "云端存储空间尚未绑定，暂无法发放验证码" }, 503);
    }
    const { tenMinKey } = bjTimeParts();
    const { ip, trusted } = getAuthoritativeClientIp(request);
    let smsEnabled = true;
    const ipHash = (await sha256Hex(`chal_ip|${ip}`)).slice(0, 16);
    const ck = `studio_chalrate_${tenMinKey}_${ipHash}`;
    const [cr, sr] = await Promise.all([
      kvGetObjStrict(kv, ck),
      kvGetObjStrict(kv, "studio_cfg_sms_enabled"),
    ]);
    if (!cr.ok || !sr.ok) {
      return json({ ok: false, transientError: true, error: "验证服务暂忙，请稍后重试" }, 503);
    }
    const cur = readExpiringInt(cr.value);
    const cap = trusted ? 30 : 10;
    if (cur >= cap) {
      return json({ ok: false, error: "获取图形验证码过于频繁，请几分钟后再试" }, 429);
    }
    const wr = await kvPutStrict(kv, ck, { v: cur + 1, exp: Date.now() + 700 * 1000 });
    if (!wr.ok) {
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

    // 检查独立治理键 studio_gov_<phone>（含兼容旧 studio_u_<phone>）：已封禁一律发短信前拦截
    const [govRes, legacyU] = await Promise.all([
      kvGetObjStrict(kv, `studio_gov_${phone}`),
      kvGetObjStrict(kv, `studio_u_${phone}`),
    ]);
    if (!govRes.ok || !legacyU.ok) {
      return json({ ok: false, transientError: true, error: "账号状态读取暂忙，请稍后重试" }, 503);
    }
    const gov = resolveGov(govRes.value, legacyU.value);
    if (gov.banned) {
      return json({ ok: false, error: gov.banReason || "该手机号账号已被暂停使用，请联系作者处理" }, 403);
    }

    const { dayKey, hourKey, pretty } = bjTimeParts();
    const { ip, trusted } = getAuthoritativeClientIp(request);
    const ipHash = (await sha256Hex(`ip|${ip}`)).slice(0, 16);
    const devHash = (await sha256Hex(`dev|${deviceId}`)).slice(0, 16);
    const dailyCap = Math.max(10, Math.min(1000, Number(capRes.value?.dailyCap || 100)));

    const rsv = await reserveSmsQuota({
      env, kv, nonce: chalObj.n, phone, ipHash, ipTrusted: trusted, devHash, dayKey, hourKey, dailyCap,
    });
    if (!rsv.ok) {
      if (rsv.reason === "CHAL_USED") return json({ ok: false, refreshCaptcha: true, error: "该图形验证码已使用，请刷新后再发" }, 400);
      if (rsv.reason === "COOLDOWN") return json({ ok: false, cooldownSec: rsv.value || 60, refreshCaptcha: true, error: `发送太频繁啦，请 ${rsv.value || 60} 秒后再试` }, 429);
      if (rsv.reason === "PHONE_CAP") return json({ ok: false, refreshCaptcha: true, error: "该手机号今日验证码次数已达上限（5 次），请明天再试" }, 429);
      if (rsv.reason === "IP_H_CAP" || rsv.reason === "IP_D_CAP") return json({ ok: false, refreshCaptcha: true, error: "当前网络发送验证码过于频繁，请稍后再试" }, 429);
      if (rsv.reason === "DEV_CAP") return json({ ok: false, refreshCaptcha: true, error: "当前电脑今日发送验证码已达上限，请明天再试" }, 429);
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
    } catch {
      return json({ ok: false, refreshCaptcha: true, error: "连接短信通道超时，请检查网络后稍重试" }, 502);
    }

    const codeResp = String(aliRes?.data?.Code || "");
    if (aliRes.malformed || aliRes.httpStatus !== 200 || codeResp !== "OK" || aliRes?.data?.Success === false) {
      const aliMsg = sanitizeText(aliRes?.data?.Message || "", 120);
      if (/BUSINESS_LIMIT_CONTROL|FREQUENCY/i.test(codeResp + " " + aliMsg)) {
        return json({ ok: false, refreshCaptcha: true, error: "运营商提示该号码发送过于频繁，请稍后再试" }, 429);
      }
      return json({ ok: false, refreshCaptcha: true, error: `短信发送失败（${codeResp || aliRes.httpStatus}），请核对手机号或联系作者` }, 502);
    }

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
          await kvPutStrict(kv, mk, { v: 1, exp: Date.now() + 172800000 });
          dispatchFeishuNonBlocking(context, env, `⚠️【软件短信额度提醒】今日已用 ${rsv.nextAll}/${dailyCap} 条（${mark}%，约 ¥${(rsv.nextAll * unitPrice).toFixed(2)}），最新触发：${maskPhone(phone)}，时间：${pretty}`);
        }
      }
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
    const govKey = `studio_gov_${phone}`;
    const [failRes, preGovRes, preUserRes] = await Promise.all([
      kvGetObjStrict(kv, failKey),
      kvGetObjStrict(kv, govKey),
      kvGetObjStrict(kv, userKey),
    ]);
    if (!failRes.ok || !preGovRes.ok || !preUserRes.ok) {
      return json({ ok: false, transientError: true, error: "账号服务暂忙，请稍后重试（原有会员权益绝对安全）" }, 503);
    }
    const fails = readExpiringInt(failRes.value);
    if (fails >= 5) {
      return json({ ok: false, error: "验证码连续输错过多，请 10 分钟后重新获取" }, 429);
    }
    const preGov = resolveGov(preGovRes.value, preUserRes.value);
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
      /^isv\.(VERIFY_CODE|CODE_EXPIRED|MOBILE_COUNT)/i.test(aliCode);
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

    // P0 根治：通过阿里云核验后、写会话前，重新读取权威 studio_gov_<phone> 与 studio_u_<phone>！
    // 若审核期间管理员刚封禁该号，立即拦下并绝不触碰 studio_gov_<phone>！
    const [freshGovRes, freshUserRes] = await Promise.all([
      kvGetObjStrict(kv, govKey),
      kvGetObjStrict(kv, userKey),
    ]);
    if (!freshGovRes.ok || !freshUserRes.ok) {
      return json({ ok: false, transientError: true, error: "账号治理状态核验暂忙，请稍后重试" }, 503);
    }
    const gov = resolveGov(freshGovRes.value, freshUserRes.value);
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

    // 仅保留 devicesClearedAt 之后且未被独立墓碑 studio_revsid_<sid> 吊销的有效设备，杜绝并发登录复活已退出会话
    const rawDevs = filterActiveDevices(existing?.devices, gov.devicesClearedAt);
    const revChecks = await Promise.all(
      rawDevs.map((d) =>
        d && typeof d.sid === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(d.sid)
          ? kvGetObjStrict(kv, `studio_revsid_${d.sid}`)
          : Promise.resolve({ ok: true, found: false })
      )
    );
    if (revChecks.some((r) => !r.ok)) {
      return json({ ok: false, transientError: true, error: "设备会话状态核验暂忙，请稍后重试" }, 503);
    }
    const devs = rawDevs.filter((_, i) => !revChecks[i].found);
    const idx = devs.findIndex((d) => d && d.deviceId === deviceId);
    if (idx >= 0) {
      devs[idx] = { ...devs[idx], deviceName, sid, issuedAtMs: nowMs, appVersion: appVersion || devs[idx].appVersion || "", lastSeenAt: nowIso };
    } else if (devs.length >= gov.maxDevices) {
      return json({
        ok: false,
        deviceLimitReached: true,
        error: `该手机号已绑定 ${devs.length}/${gov.maxDevices} 台电脑；请先在旧电脑点「退出登录」，或联系作者一键解绑旧设备`,
      }, 403);
    } else {
      devs.push({ deviceId, deviceName, sid, issuedAtMs: nowMs, appVersion, firstSeenAt: nowIso, lastSeenAt: nowIso });
    }

    // 严格保持单写者模型（auth.js 永不写 studio_gov_*）：
    // 若历史老账号尚无 studio_gov_<phone>，只读原样保留旧治理字段不丢弃；一旦管理员写入 studio_gov_<phone> 则后者拥有 100% 权威。
    const legacyPreserve = {};
    if (!freshGovRes.found && existing) {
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

    const wUser = await kvPutStrict(kv, userKey, nextUser);
    if (!wUser.ok) {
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
        `🎉【硅基野人软件 · ${isNew ? "新用户手机注册" : "预开会员首次登录"}】\n编号：${nextUser.uid}\n手机：${maskPhone(phone)}（完整号仅在官网后台查看）\n版本：V${appVersion || "3.4.0"}\n时间：${pretty}`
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
    const [userRes, govRes, revRes] = await Promise.all([
      kvGetObjStrict(kv, `studio_u_${tok.phone}`),
      kvGetObjStrict(kv, `studio_gov_${tok.phone}`),
      kvGetObjStrict(kv, `studio_revsid_${tok.sid}`),
    ]);
    if (!userRes.ok || !govRes.ok || !revRes.ok) {
      return json({ ok: false, transientError: true, error: "云端账号库暂时繁忙，请稍后再同步" }, 503);
    }
    if (revRes.found) {
      return json({ ok: false, kicked: true, reason: "当前会话已退出登录，请重新用手机号验证登录" }, 401);
    }
    if (!userRes.found || !userRes.value) {
      return json({ ok: false, kicked: true, reason: "账号记录不存在，请重新验证登录" }, 401);
    }
    const user = userRes.value;
    const gov = resolveGov(govRes.value, user);
    if (gov.banned) {
      return json({ ok: false, kicked: true, banned: true, reason: gov.banReason || "该账号已被暂停使用，如有疑问请联系作者" }, 403);
    }
    if (String(user.uid || "") !== String(tok.uid || "")) {
      return json({ ok: false, kicked: true, reason: "账号标识不匹配，请重新验证登录" }, 401);
    }
    if (gov.sessionRev !== Number(tok.rev || 0)) {
      return json({ ok: false, kicked: true, reason: "登录状态已被管理员重置，请重新验证手机号登录" }, 401);
    }
    const activeDevs = filterActiveDevices(user.devices, gov.devicesClearedAt);
    const devMatch = activeDevs.find((d) => d && d.deviceId === tok.did && d.sid === tok.sid);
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
    // R3 P1: 先写入独立会话吊销墓碑 studio_revsid_<sid>，确保即便并发设备登录覆写 studio_u_<phone>，已退出会话也永不复活！
    const wRev = await kvPutStrict(kv, `studio_revsid_${tok.sid}`, { v: 1, exp: Number(tok.exp || Date.now()) + 3600 * 1000 });
    if (!wRev.ok) {
      return json({ ok: false, released: false, transientError: true, error: "吊销当前会话失败，请稍后重试" }, 503);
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
