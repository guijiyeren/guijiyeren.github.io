/* EdgeOne Pages Edge Function: /api/studio/pay-notify
 * 硅基野人桌面软件 V3.5.12 支付宝官方 Vibe Pay（RSA2）＋蓝兔支付专用无查询参数异步回调接口。
 *
 * 核心铁律：
 *   1. 回调地址严格无查询参数（https://guijiyeren.com/api/studio/pay-notify），同时兼容支付宝官方 RSA2 与蓝兔支付。
 *   2. 退款裁决键 studio_ref_<orderId> 永远高于收款凭证键 studio_ent_<phone>_<orderId>：
 *      即使并发主动补查与回调交错，只要写入了 studio_ref_<orderId>，该笔款项在任何接口均严格视为待退款/已退款（0 天数、0 实收）。
 *   3. 账号不存在或 uid 不匹配、账号已封停、已是永久会员 -> 一律写入 studio_ref_<orderId> 进入退款队列，绝不发放权益。
 *   4. 支付宝退款通知（含 out_biz_no / gmt_refund / refund_fee>0）或 TRADE_CLOSED / WAIT_BUYER_PAY 绝不发放权益，返回 200 "success"。
 *   5. 全部关键写入严格检查 ok:true，任一失败返回 HTTP 500，绝不返回虚假 success/SUCCESS。
 */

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

function alipayNotifySignContent(params) {
  const keys = Object.keys(params || {})
    .filter((k) => {
      if (k === "sign" || k === "sign_type") return false;
      const v = params[k];
      return v !== undefined && v !== null && String(v) !== "";
    })
    .sort((a, b) => (a < b ? -1 : (a > b ? 1 : 0)));
  return keys.map((k) => `${k}=${params[k]}`).join("&");
}

async function alipayVerifyNotifyRsa2(params, alipayPubKeyB64) {
  if (!params || String(params.sign_type || "").trim().toUpperCase() !== "RSA2") return false;
  const signB64 = String(params.sign || "").trim();
  if (!signB64 || !alipayPubKeyB64) return false;
  try {
    const pubKey = await crypto.subtle.importKey(
      "spki",
      base64ToUint8(alipayPubKeyB64),
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"]
    );
    const content = alipayNotifySignContent(params);
    return await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      pubKey,
      base64ToUint8(signB64),
      new TextEncoder().encode(content)
    );
  } catch {
    return false;
  }
}

function getAlipayOfficialConfig(env) {
  const appId = String(env?.ALIPAY_APP_ID || "").trim();
  const publicKey = stripPemKey(env?.ALIPAY_PUBLIC_KEY || "");
  const sellerId = String(env?.ALIPAY_SELLER_ID || "").trim();
  if (!/^\d{14,24}$/.test(appId) || publicKey.length < 200) return null;
  return { appId, publicKey, sellerId };
}

async function ensureFeishuQueueIdempotent(kv, ord, paidAtIso, notifyChannel, notifyProvider) {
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
    channel: notifyChannel || ord.channel || "alipay",
    provider: notifyProvider || ord.provider || "",
    paidAt: paidAtIso || ord.paidAt || new Date().toISOString(),
    status: "pending",
    createdAt: new Date().toISOString(),
  });
  return Boolean(w.ok);
}

function getLantuChannels(env) {
  const isLantuLegacy = String(env?.PAY_PROVIDER || "").trim().toLowerCase() === "lantu";
  const wxMchId = String(env?.LANTU_WX_MCH_ID || (isLantuLegacy ? env?.PAY_APP_ID : "") || "").trim();
  const wxKey = String(env?.LANTU_WX_KEY || (isLantuLegacy ? env?.PAY_SECRET : "") || "").trim();
  const aliMchId = String(env?.LANTU_ALI_MCH_ID || "").trim();
  const aliKey = String(env?.LANTU_ALI_KEY || "").trim();
  const channels = [];
  if (wxMchId && wxKey) channels.push("wechat");
  if (aliMchId && aliKey) channels.push("alipay");
  return { wxMchId, wxKey, aliMchId, aliKey, channels, configured: channels.length > 0 };
}

function bjTimePretty(nowMs = Date.now()) {
  const bj = new Date(nowMs + 8 * 3600 * 1000);
  const y = bj.getUTCFullYear();
  const m = String(bj.getUTCMonth() + 1).padStart(2, "0");
  const d = String(bj.getUTCDate()).padStart(2, "0");
  const h = String(bj.getUTCHours()).padStart(2, "0");
  const mi = String(bj.getUTCMinutes()).padStart(2, "0");
  return { date: `${y}-${m}-${d}`, pretty: `${y}-${m}-${d} ${h}:${mi}` };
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
      return { ok: false, corrupt: true, error: "storage_corrupt" };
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

function computeUserLedgerState({ banRec, admEvents, entEvents, refOrderSet, legacyGov, legacyUser, nowMs = Date.now() }) {
  const banned = banRec ? Boolean(banRec.banned) : (legacyGov?.banned !== undefined ? Boolean(legacyGov.banned) : Boolean(legacyUser?.banned));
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
    if (refOrderSet && refOrderSet.has(en.orderId)) continue; // 退款裁决键永远优先于收款凭证！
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
    isPermanent: Boolean(isPermanent),
    vipActive,
    vipExpiresAt: vipActive ? (isPermanent ? null : new Date(expMs).toISOString()) : null,
  };
}

async function fetchBodyWithTimeout(url, init = {}, timeoutMs = 4000, mode = "text") {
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

export async function onRequestPost(context) {
  const { request, env } = context;
  const kv = resolveStudioKv(env);
  if (!kv) return new Response("RETRY_NO_KV", { status: 500 });

  const ct = (request.headers.get("content-type") || "").toLowerCase();
  let payload = {};
  if (ct.includes("application/json")) {
    payload = await request.json().catch(() => ({}));
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) payload = {};
  } else if (ct.includes("multipart/form-data")) {
    const fd = await request.formData().catch(() => null);
    if (fd) for (const [k, v] of fd.entries()) payload[k] = String(v);
  } else {
    const txt = await request.text().catch(() => "");
    if (txt.includes("=")) {
      for (const [k, v] of new URLSearchParams(txt).entries()) payload[k] = v;
    }
  }

  const isAlipayOfficialNotify = Boolean(
    String(payload.app_id || "").trim()
    && String(payload.out_trade_no || "").trim()
    && !String(payload.mch_id || "").trim()
  );
  const okAck = isAlipayOfficialNotify ? "success" : "SUCCESS";
  const retryAck = (tag) => (isAlipayOfficialNotify ? "fail" : tag);

  let notifyChannel = "wechat";
  let notifyProvider = "";
  let mchIdGot = "";
  let orderId = "";
  let paidFeeCents = 0;
  let paidAtRaw = "";
  let tradeNo = "";

  let isAlipayRefundEvent = false;
  let alipayRefundFull = false;
  let alipayRefundCents = 0;

  if (isAlipayOfficialNotify) {
    const alipayCfg = getAlipayOfficialConfig(env);
    if (!alipayCfg) return new Response("fail", { status: 500 });
    const appIdGot = String(payload.app_id || "").trim();
    if (!equalLengthCompare(appIdGot, alipayCfg.appId)) return new Response("fail", { status: 403 });
    if (alipayCfg.sellerId && payload.seller_id && !equalLengthCompare(String(payload.seller_id).trim(), alipayCfg.sellerId)) {
      return new Response("fail", { status: 403 });
    }
    const sigValid = await alipayVerifyNotifyRsa2(payload, alipayCfg.publicKey);
    if (!sigValid) return new Response("fail", { status: 403 });

    const tradeStatus = String(payload.trade_status || "").trim();
    const refundFeeStr = String(payload.refund_fee || "").trim();
    const hasRefundSignal = Boolean(
      String(payload.out_biz_no || "").trim()
      || String(payload.gmt_refund || "").trim()
      || (refundFeeStr && /^\d+(\.\d{1,2})?$/.test(refundFeeStr) && Number(refundFeeStr) > 0)
    );
    if (tradeStatus === "WAIT_BUYER_PAY") {
      return new Response("success", { status: 200 });
    }
    const amtStr = String(payload.total_amount || "").trim();
    if (!/^\d+(\.\d{1,2})?$/.test(amtStr)) return new Response("fail", { status: 400 });

    notifyChannel = "alipay";
    notifyProvider = "alipay_official";
    mchIdGot = appIdGot;
    orderId = sanitizeText(payload.out_trade_no || "", 40);
    paidFeeCents = Math.round(Number(amtStr) * 100);
    paidAtRaw = payload.gmt_payment || payload.notify_time || "";
    tradeNo = sanitizeText(payload.trade_no || "", 64);
    if (!tradeNo) return new Response("fail", { status: 400 });

    if (hasRefundSignal) {
      isAlipayRefundEvent = true;
      alipayRefundCents = (refundFeeStr && /^\d+(\.\d{1,2})?$/.test(refundFeeStr)) ? Math.round(Number(refundFeeStr) * 100) : paidFeeCents;
      alipayRefundFull = Boolean(tradeStatus === "TRADE_CLOSED" || alipayRefundCents >= paidFeeCents);
    } else if (tradeStatus === "TRADE_CLOSED") {
      // 未付款超时关闭（无退款字段）：绝不发放权益，也绝不抹除已入账订单
      return new Response("success", { status: 200 });
    } else if (tradeStatus !== "TRADE_SUCCESS" && tradeStatus !== "TRADE_FINISHED") {
      return new Response("fail", { status: 400 });
    }
  } else {
    const lantu = getLantuChannels(env);
    mchIdGot = String(payload.mch_id || "").trim();
    const isWx = Boolean(lantu.wxMchId && equalLengthCompare(mchIdGot, lantu.wxMchId));
    const isAli = Boolean(lantu.aliMchId && equalLengthCompare(mchIdGot, lantu.aliMchId));
    if (!isWx && !isAli) return new Response("invalid merchant", { status: 403 });
    const mchKey = isAli ? lantu.aliKey : lantu.wxKey;
    if (!mchKey) return new Response("missing key", { status: 500 });

    const reqFields = ["code", "timestamp", "mch_id", "order_no", "out_trade_no", "pay_no", "total_fee"];
    const signedObj = {};
    for (const f of reqFields) {
      if (payload[f] !== undefined && payload[f] !== "") signedObj[f] = payload[f];
    }
    const expectedSign = lantuSign(signedObj, mchKey);
    const gotSign = String(payload.sign || "").trim().toUpperCase();
    if (!equalLengthCompare(gotSign, expectedSign)) return new Response("invalid signature", { status: 403 });
    if (String(payload.code) !== "0") return new Response("FAIL", { status: 400 });

    notifyChannel = isAli ? "alipay" : "wechat";
    notifyProvider = isAli ? "lantu_alipay" : "lantu_wechat";
    orderId = sanitizeText(payload.out_trade_no || "", 40);
    paidFeeCents = Math.round(Number(payload.total_fee) * 100);
    paidAtRaw = payload.success_time || "";
    tradeNo = sanitizeText(payload.pay_no || payload.order_no || "", 64);
  }

  if (!/^[A-Za-z0-9_]{8,40}$/.test(orderId)) return new Response(isAlipayOfficialNotify ? "fail" : "invalid order", { status: 400 });

  const ordKey = `studio_ord_${orderId}`;
  const ordRes = await kvGetObjStrict(kv, ordKey);
  if (!ordRes.ok) return new Response(retryAck("RETRY"), { status: 500 });
  if (!ordRes.found || !ordRes.value) return new Response(isAlipayOfficialNotify ? "fail" : "order not found", { status: 404 });
  const ord = ordRes.value;

  if (ord.mchId && !equalLengthCompare(ord.mchId, mchIdGot)) return new Response(isAlipayOfficialNotify ? "fail" : "merchant mismatch", { status: 403 });
  if (ord.channel && ord.channel !== notifyChannel) return new Response(isAlipayOfficialNotify ? "fail" : "channel mismatch", { status: 403 });
  if (ord.provider && notifyProvider && ord.provider !== notifyProvider) return new Response(isAlipayOfficialNotify ? "fail" : "provider mismatch", { status: 403 });
  if (isAlipayOfficialNotify && !ord.provider) return new Response("fail", { status: 403 });
  if (ord.tradeNo && tradeNo && !equalLengthCompare(ord.tradeNo, tradeNo)) return new Response(isAlipayOfficialNotify ? "fail" : "trade mismatch", { status: 403 });
  if (!Number.isFinite(paidFeeCents) || paidFeeCents <= 0 || paidFeeCents !== Number(ord.amountCents)) {
    return new Response(isAlipayOfficialNotify ? "fail" : "amount mismatch", { status: 400 });
  }

  // 支付宝官方已验签退款通知：严禁静默忽略！全额退款立即写入不可逆 studio_refdone_ 撤销权益；部分退款写入 studio_ref_ 隔离并告警！
  if (isAlipayRefundEvent) {
    const nowIsoRef = new Date().toISOString();
    const refKeyAl = `studio_ref_${orderId}`;
    const refDoneKeyAl = `studio_refdone_${orderId}`;
    const [curRefAl, curDoneAl] = await Promise.all([
      kvGetObjStrict(kv, refKeyAl),
      kvGetObjStrict(kv, refDoneKeyAl),
    ]);
    if (!curRefAl.ok || !curDoneAl.ok) return new Response("fail", { status: 500 });
    const isAlreadyDone = curDoneAl.found;
    const isFullNow = alipayRefundFull || isAlreadyDone;
    const refObj = {
      orderId,
      phone: ord.phone,
      uid: ord.uid,
      planId: ord.planId,
      planName: ord.planName,
      channel: "alipay",
      amountCents: ord.amountCents,
      amountYuan: ord.amountYuan,
      refundCents: alipayRefundCents,
      days: ord.days,
      tradeNo,
      reason: isFullNow ? "alipay_full_refund_notify" : "alipay_partial_refund_notify",
      status: isFullNow ? "refunded" : "pending_refund",
      paidAt: ord.paidAt || nowIsoRef,
      createdAt: curRefAl.value?.createdAt || nowIsoRef,
      resolvedAt: isFullNow ? (curDoneAl.value?.resolvedAt || nowIsoRef) : null,
      resolvedNote: isFullNow ? "支付宝官方全额退款回执自动入账" : `支付宝部分退款 ¥${(alipayRefundCents / 100).toFixed(2)}，待人工核对`,
    };
    const wRefAl = await kvPutStrict(kv, refKeyAl, refObj);
    if (!wRefAl.ok) return new Response("fail", { status: 500 });
    if (isFullNow && !isAlreadyDone) {
      const wDoneAl = await kvPutStrict(kv, refDoneKeyAl, {
        orderId,
        phone: ord.phone,
        status: "refunded",
        resolvedAt: nowIsoRef,
        resolvedNote: refObj.resolvedNote,
      });
      if (!wDoneAl.ok) return new Response("fail", { status: 500 });
    }
    const wOrdRefAl = await kvPutStrict(kv, ordKey, {
      ...ord,
      channel: "alipay",
      status: isFullNow ? "refunded" : "paid_needs_refund",
      needsRefund: !isFullNow,
      refundedAt: isFullNow ? nowIsoRef : ord.refundedAt,
      refundReason: refObj.reason,
      tradeNo: tradeNo || ord.tradeNo || "",
      newVipExpiresAt: null,
    });
    if (!wOrdRefAl.ok) return new Response("fail", { status: 500 });
    const wRevLic = await kvPutStrict(kv, `studio_wikilic_rev_${ord.phone}`, { revokedAtMs: Date.now(), updatedAt: nowIsoRef });
    if (!wRevLic.ok) return new Response("fail", { status: 500 });
    if (!curRefAl.found || (isFullNow && !isAlreadyDone)) {
      const { pretty } = bjTimePretty(Date.now());
      dispatchFeishuNonBlocking(
        context,
        env,
        `↩️【支付宝${isFullNow ? "全额退款已自动撤销权益" : "部分退款待核对"}】¥${(alipayRefundCents / 100).toFixed(2)}\n订单号：${orderId}\n手机：${maskPhone(ord.phone)}\n时间：${pretty}`
      );
    }
    return new Response("success", { status: 200 });
  }

  const nowMs = Date.now();
  const paidAtMs = parsePaidAtMs(paidAtRaw, nowMs);
  const paidAtIso = new Date(paidAtMs).toISOString();
  const entKey = `studio_ent_${ord.phone}_${orderId}`;
  const paidKey = `studio_paid_${orderId}`;
  const refKey = `studio_ref_${orderId}`;
  const refDoneKey = `studio_refdone_${orderId}`;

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
    return new Response(retryAck("RETRY_KV_READ"), { status: 500 });
  }

  const refSetRes = await loadRefOrderSetStrict(kv, entListRes.items);
  if (!refSetRes.ok) return new Response(retryAck("RETRY_REF_READ"), { status: 500 });
  const refOrderSet = refSetRes.refSet;
  if (existingRefRes.found || existingRefDoneRes.found) refOrderSet.add(orderId);

  // P0-01 根治：区分「账号存在且 uid 冲突（立即拦发入退款队列）」与「账号记录暂不可见（KV 最终一致性延迟）」！
  // 只有已登录真实账号才能通过 create_order 生成订单；若结算时暂未读到 studio_u_<phone>，永不写入不可逆 studio_ref_ 永久锁死退款，
  // 而是保持 paid_provisioning，一旦账号记录同步可读（无论 5 秒还是 5 分钟后）下次重试/查单自动正常入账发放 VIP！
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
  // R01: 只要已存在不可逆 studio_paid_ 提交证明（或旧单已是 active+paid）且无退款键，
  // 哪怕本次回调拿着旧 pending 快照、且用户之后升了永久会员或被封禁，也绝不反转为待退款或抹除已入账实收！
  if (alreadyCommittedPaid) {
    await ensureFeishuQueueIdempotent(kv, ord, existingPaidRes.value?.paidAt || entRec?.paidAt || paidAtIso, notifyChannel, notifyProvider);
    if (ord.status !== "paid") {
      const wRepair = await kvPutStrict(kv, ordKey, {
        ...ord,
        channel: notifyChannel,
        status: "paid",
        needsRefund: false,
        refundReason: "",
        paidAt: existingPaidRes.value?.paidAt || entRec?.paidAt || paidAtIso,
        paidAtMs: existingPaidRes.value?.paidAtMs || entRec?.paidAtMs || paidAtMs,
        grantedAt: existingPaidRes.value?.grantedAt || entRec?.grantedAt || new Date(nowMs).toISOString(),
        tradeNo: tradeNo || existingPaidRes.value?.tradeNo || entRec?.tradeNo || ord.tradeNo || "",
        newVipExpiresAt: existingPaidRes.value?.newVipExpiresAt || ord.newVipExpiresAt || null,
      });
      if (!wRepair.ok) return new Response(retryAck("RETRY_ORD_REPAIR"), { status: 500 });
    }
    return new Response(okAck, { status: 200 });
  }
  const isFirstReceipt = !entRec;
  // 若账号暂不可读（且无封停/永久会员/既有退款裁决），始终停留在可自动自愈的 paid_provisioning，超过 180 秒仅通知飞书提醒人工关注，绝不写入不可逆待退款锁死自动入账！
  if (userMissing && !entRec && !existingRefRes.found && !existingRefDoneRes.found && !preState.banned && !preState.isPermanent) {
    const needAlert = !ord.accountSyncAlerted && (nowMs - missingSinceMs >= ACCOUNT_SYNC_ALERT_MS);
    await kvPutStrict(kv, ordKey, {
      ...ord,
      channel: notifyChannel,
      status: "paid_provisioning",
      needsRefund: false,
      refundReason: "",
      provisioningReason: "awaiting_account_sync",
      accountMissingSinceMs: missingSinceMs,
      accountSyncAlerted: Boolean(ord.accountSyncAlerted || needAlert),
      paidAt: ord.paidAt || paidAtIso,
      paidAtMs: ord.paidAtMs || paidAtMs,
      tradeNo: tradeNo || ord.tradeNo || "",
    });
    if (needAlert) {
      const { pretty } = bjTimePretty(nowMs);
      dispatchFeishuNonBlocking(
        context,
        env,
        `⏳【付款待账号同步提醒】¥${ord.amountYuan}\n订单号：${orderId}\n手机：${maskPhone(ord.phone)}\n说明：已收款超过 3 分钟但云端暂未读到账号档案，订单保持「权益补发中」，账号同步后将自动开通（未误入退款）。\n时间：${pretty}`
      );
    }
    return new Response(retryAck("RETRY_ACCOUNT_SYNC"), { status: 500 });
  }
  let refundReason = existingRefRes.found ? String(existingRefRes.value.reason || "") : "";
  if (!refundReason) {
    if (preState.banned) refundReason = "banned_user_late_pay";
    else if (!entRec && preState.isPermanent) refundReason = "permanent_vip_late_pay";
    else if (!entRec && userUidMismatch) refundReason = "account_missing_or_mismatch";
  }

  // 1. 单调状态格：区分「需退款分支」与「正常两阶段提交分支」
  let refRec = existingRefRes.found ? existingRefRes.value : null;
  let refDoneRec = existingRefDoneRes.found ? existingRefDoneRes.value : null;
  const needsRefundVerdict = Boolean(refDoneRec || refRec || refundReason || entRec?.status === "needs_refund");
  const effPaidAtIso = entRec?.paidAt || paidAtIso;
  const effPaidAtMs = entRec?.paidAtMs || paidAtMs;
  const effGrantedAtIso = entRec?.grantedAt || new Date(nowMs).toISOString();

  const buildEntObj = (isRef) => ({
    orderId,
    phone: ord.phone,
    uid: ord.uid,
    planId: ord.planId,
    planName: ord.planName,
    channel: notifyChannel,
    mchId: mchIdGot,
    amountCents: ord.amountCents,
    amountYuan: ord.amountYuan,
    days: ord.days,
    paidAtMs: effPaidAtMs,
    paidAt: effPaidAtIso,
    tradeNo,
    status: isRef ? "needs_refund" : "active",
    refundReason: isRef ? (refundReason || entRec?.refundReason || "late_pay_review") : "",
    grantedAt: effGrantedAtIso,
  });

  // 分支 A：需退款路径 -> 写 studio_ref_ 前先做 happens-before 复检 paidKey（防止并行快照读穿导致已提交订单被误判待退款！）
  if (needsRefundVerdict) {
    if (!refRec && !refDoneRec) {
      const recheckPaid = await kvGetObjStrict(kv, paidKey);
      if (!recheckPaid.ok) return new Response(retryAck("RETRY_PAID_RECHECK"), { status: 500 });
      if (recheckPaid.found && recheckPaid.value) {
        if (ord.status !== "paid") {
          const wRepA = await kvPutStrict(kv, ordKey, {
            ...ord,
            channel: notifyChannel,
            status: "paid",
            needsRefund: false,
            refundReason: "",
            paidAt: recheckPaid.value.paidAt || effPaidAtIso,
            paidAtMs: recheckPaid.value.paidAtMs || effPaidAtMs,
            grantedAt: recheckPaid.value.grantedAt || effGrantedAtIso,
            tradeNo: tradeNo || recheckPaid.value.tradeNo || ord.tradeNo || "",
            newVipExpiresAt: recheckPaid.value.newVipExpiresAt || ord.newVipExpiresAt || null,
          });
          if (!wRepA.ok) return new Response(retryAck("RETRY_ORD_REPAIR"), { status: 500 });
        }
        return new Response(okAck, { status: 200 });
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
        channel: notifyChannel,
        amountCents: ord.amountCents,
        amountYuan: ord.amountYuan,
        days: ord.days,
        tradeNo,
        reason: refundReason || entRec?.refundReason || "late_pay_review",
        status: "pending_refund",
        paidAt: effPaidAtIso,
        createdAt: new Date(nowMs).toISOString(),
        resolvedAt: null,
        resolvedNote: "",
      };
      const wRef = await kvPutStrict(kv, refKey, refRec);
      if (!wRef.ok) return new Response(retryAck("RETRY_REF_WRITE"), { status: 500 });
    }
    if (!entRec) {
      entRec = buildEntObj(true);
      const wEnt = await kvPutStrict(kv, entKey, entRec);
      if (!wEnt.ok) return new Response(retryAck("RETRY_ENT_WRITE"), { status: 500 });
    }
    const done1 = await kvGetObjStrict(kv, refDoneKey);
    if (!done1.ok) return new Response(retryAck("RETRY_POST_REF"), { status: 500 });
    if (done1.found) refDoneRec = done1.value;
    let stA = (refDoneRec || refRec?.status === "refunded")
      ? "refunded"
      : (refRec?.reason === "banned_user_late_pay" ? "paid_but_banned" : "paid_needs_refund");
    const wOrdA = await kvPutStrict(kv, ordKey, {
      ...ord,
      channel: notifyChannel,
      status: stA,
      needsRefund: stA !== "refunded",
      refundReason: refRec ? String(refRec.reason || "") : "",
      paidAt: effPaidAtIso,
      paidAtMs: effPaidAtMs,
      grantedAt: effGrantedAtIso,
      tradeNo: tradeNo || ord.tradeNo || "",
      newVipExpiresAt: null,
    });
    if (!wOrdA.ok) return new Response(retryAck("RETRY_ORD_WRITE"), { status: 500 });
    if (stA !== "refunded") {
      const done2 = await kvGetObjStrict(kv, refDoneKey);
      if (!done2.ok) return new Response(retryAck("RETRY_ORD_POST"), { status: 500 });
      if (done2.found && done2.value) {
        refDoneRec = done2.value;
        stA = "refunded";
        const wOrdDone = await kvPutStrict(kv, ordKey, {
          ...ord,
          channel: notifyChannel,
          status: "refunded",
          needsRefund: false,
          refundedAt: refDoneRec.resolvedAt || new Date().toISOString(),
          refundReason: refRec ? String(refRec.reason || "") : "",
          paidAt: effPaidAtIso,
          paidAtMs: effPaidAtMs,
          grantedAt: effGrantedAtIso,
          tradeNo: tradeNo || ord.tradeNo || "",
          newVipExpiresAt: null,
        });
        if (!wOrdDone.ok) return new Response(retryAck("RETRY_ORD_FIX_DONE"), { status: 500 });
      }
    }
    if (isFirstReceipt && refRec && !refDoneRec && refRec.status !== "refunded") {
      const chLabel = notifyChannel === "alipay" ? "支付宝" : "微信";
      const { pretty } = bjTimePretty(nowMs);
      const reasonCn = refRec.reason === "banned_user_late_pay"
        ? "账号处于封停态，系统已拦截自动解封"
        : (refRec.reason === "permanent_vip_late_pay" ? "该用户已是永久会员，本次支付无新增权益" : "账号不存在或档案与下单人不匹配");
      dispatchFeishuNonBlocking(
        context,
        env,
        `🚨【待原路退款核对 · ${chLabel}】¥${ord.amountYuan}\n订单号：${orderId}\n套餐：${ord.planName}\n手机：${maskPhone(ord.phone)}\n原因：${reasonCn}，已自动列入后台「待退款队列」。\n时间：${pretty}`
      );
    }
    return new Response(okAck, { status: 200 });
  }

  // 分支 B（正常入账严格两阶段提交，R02：先写 paid_provisioning 过渡态 -> 落盘 active studio_ent_ -> 升格 paid）：
  // 阶段 1：先写 studio_ord_ 为 paid_provisioning（绝不提前写成 paid，避免尚未发放权益就被计入已实收或被误判为过期！）
  const candEnt = entRec || buildEntObj(false);
  const allEntsPreview = entListRes.items.filter((e) => e.orderId !== orderId).concat([candEnt]);
  const postState = computeUserLedgerState({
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
      channel: notifyChannel,
      status: "paid_provisioning",
      needsRefund: false,
      refundReason: "",
      paidAt: effPaidAtIso,
      paidAtMs: effPaidAtMs,
      grantedAt: effGrantedAtIso,
      tradeNo: tradeNo || ord.tradeNo || "",
      newVipExpiresAt: postState.vipExpiresAt,
    });
    if (!wOrdProv.ok) return new Response(retryAck("RETRY_ORD_WRITE"), { status: 500 });
  }

  // 阶段 2（写入 active studio_ent_ 之前复检 ban + ref + refdone + paid）：发现已正式提交直接放行，发现封禁/退款立刻中止激活！
  const [midBan, midRef, midDone, midPaid] = await Promise.all([
    kvGetObjStrict(kv, `studio_ban_${ord.phone}`),
    kvGetObjStrict(kv, refKey),
    kvGetObjStrict(kv, refDoneKey),
    kvGetObjStrict(kv, paidKey),
  ]);
  if (!midBan.ok || !midRef.ok || !midDone.ok || !midPaid.ok) return new Response(retryAck("RETRY_POST_REF"), { status: 500 });
  if (midPaid.found && !midRef.found && !midDone.found) {
    const wRepairMid = await kvPutStrict(kv, ordKey, {
      ...ord,
      channel: notifyChannel,
      status: "paid",
      needsRefund: false,
      refundReason: "",
      paidAt: midPaid.value?.paidAt || effPaidAtIso,
      paidAtMs: midPaid.value?.paidAtMs || effPaidAtMs,
      grantedAt: midPaid.value?.grantedAt || effGrantedAtIso,
      tradeNo: tradeNo || midPaid.value?.tradeNo || ord.tradeNo || "",
      newVipExpiresAt: midPaid.value?.newVipExpiresAt || postState.vipExpiresAt,
    });
    if (!wRepairMid.ok) return new Response(retryAck("RETRY_ORD_REPAIR"), { status: 500 });
    return new Response(okAck, { status: 200 });
  }
  let finalRefDone = midDone.found ? midDone.value : null;
  let finalRef = midRef.found ? midRef.value : null;
  if (!finalRefDone && !finalRef && midBan.found && midBan.value?.banned) {
    // 写 studio_ref_ 前做 happens-before 复检 paidKey：若并发结算已跨过提交点，绝不反悔！
    const midPaid2 = await kvGetObjStrict(kv, paidKey);
    if (!midPaid2.ok) return new Response(retryAck("RETRY_PAID_RECHECK"), { status: 500 });
    if (midPaid2.found && midPaid2.value) {
      const wRepMid2 = await kvPutStrict(kv, ordKey, {
        ...ord,
        channel: notifyChannel,
        status: "paid",
        needsRefund: false,
        refundReason: "",
        paidAt: midPaid2.value.paidAt || effPaidAtIso,
        paidAtMs: midPaid2.value.paidAtMs || effPaidAtMs,
        grantedAt: midPaid2.value.grantedAt || effGrantedAtIso,
        tradeNo: tradeNo || midPaid2.value.tradeNo || ord.tradeNo || "",
        newVipExpiresAt: midPaid2.value.newVipExpiresAt || postState.vipExpiresAt,
      });
      if (!wRepMid2.ok) return new Response(retryAck("RETRY_ORD_REPAIR"), { status: 500 });
      return new Response(okAck, { status: 200 });
    }
    finalRef = {
      orderId,
      phone: ord.phone,
      uid: ord.uid,
      planId: ord.planId,
      planName: ord.planName,
      channel: notifyChannel,
      amountCents: ord.amountCents,
      amountYuan: ord.amountYuan,
      days: ord.days,
      tradeNo,
      reason: "banned_user_late_pay",
      status: "pending_refund",
      paidAt: effPaidAtIso,
      createdAt: new Date(nowMs).toISOString(),
      resolvedAt: null,
      resolvedNote: "",
    };
    const wLateRef = await kvPutStrict(kv, refKey, finalRef);
    if (!wLateRef.ok) return new Response(retryAck("RETRY_REF_WRITE"), { status: 500 });
  }
  if (finalRefDone || finalRef) {
    let effOrdStatus = (finalRefDone || finalRef?.status === "refunded")
      ? "refunded"
      : (finalRef?.reason === "banned_user_late_pay" ? "paid_but_banned" : "paid_needs_refund");
    const wOrdFix = await kvPutStrict(kv, ordKey, {
      ...ord,
      channel: notifyChannel,
      status: effOrdStatus,
      needsRefund: effOrdStatus !== "refunded",
      refundReason: finalRef ? String(finalRef.reason || "") : "",
      paidAt: effPaidAtIso,
      paidAtMs: effPaidAtMs,
      grantedAt: effGrantedAtIso,
      tradeNo: tradeNo || ord.tradeNo || "",
      newVipExpiresAt: null,
    });
    if (!wOrdFix.ok) return new Response(retryAck("RETRY_ORD_FIX"), { status: 500 });
    if (effOrdStatus !== "refunded") {
      const postFixDone = await kvGetObjStrict(kv, refDoneKey);
      if (!postFixDone.ok) return new Response(retryAck("RETRY_ORD_FIX_DONE"), { status: 500 });
      if (postFixDone.found && postFixDone.value) {
        finalRefDone = postFixDone.value;
        const wFixDone = await kvPutStrict(kv, ordKey, {
          ...ord,
          channel: notifyChannel,
          status: "refunded",
          needsRefund: false,
          refundedAt: postFixDone.value.resolvedAt || new Date().toISOString(),
          refundReason: finalRef ? String(finalRef.reason || "") : "",
          paidAt: effPaidAtIso,
          paidAtMs: effPaidAtMs,
          grantedAt: effGrantedAtIso,
          tradeNo: tradeNo || ord.tradeNo || "",
          newVipExpiresAt: null,
        });
        if (!wFixDone.ok) return new Response(retryAck("RETRY_ORD_FIX_DONE"), { status: 500 });
      }
    }
    return new Response(okAck, { status: 200 });
  }

  // 阶段 3（确认未封禁且无退款裁决后才落盘 active studio_ent_！）
  if (!entRec) {
    entRec = candEnt;
    const wEnt = await kvPutStrict(kv, entKey, entRec);
    if (!wEnt.ok) return new Response(retryAck("RETRY_ENT_WRITE"), { status: 500 });
  }

  // 阶段 4：落盘 active 凭证后复检 ban + ref + refdone + paid
  const [finBan, finRef, finDone, finPaid] = await Promise.all([
    kvGetObjStrict(kv, `studio_ban_${ord.phone}`),
    kvGetObjStrict(kv, refKey),
    kvGetObjStrict(kv, refDoneKey),
    kvGetObjStrict(kv, paidKey),
  ]);
  if (!finBan.ok || !finRef.ok || !finDone.ok || !finPaid.ok) return new Response(retryAck("RETRY_ORD_POST"), { status: 500 });
  if (finPaid.found && !finRef.found && !finDone.found) {
    const wRepairFin = await kvPutStrict(kv, ordKey, {
      ...ord,
      channel: notifyChannel,
      status: "paid",
      needsRefund: false,
      refundReason: "",
      paidAt: finPaid.value?.paidAt || effPaidAtIso,
      paidAtMs: finPaid.value?.paidAtMs || effPaidAtMs,
      grantedAt: finPaid.value?.grantedAt || effGrantedAtIso,
      tradeNo: tradeNo || finPaid.value?.tradeNo || ord.tradeNo || "",
      newVipExpiresAt: finPaid.value?.newVipExpiresAt || postState.vipExpiresAt,
    });
    if (!wRepairFin.ok) return new Response(retryAck("RETRY_ORD_REPAIR"), { status: 500 });
    return new Response(okAck, { status: 200 });
  }
  finalRefDone = finDone.found ? finDone.value : null;
  finalRef = finRef.found ? finRef.value : null;
  if (!finalRefDone && !finalRef && finBan.found && finBan.value?.banned) {
    // 写 studio_ref_ 前做 happens-before 复检 paidKey：若并发结算已跨过提交点，绝不反悔！
    const finPaid2 = await kvGetObjStrict(kv, paidKey);
    if (!finPaid2.ok) return new Response(retryAck("RETRY_PAID_RECHECK"), { status: 500 });
    if (finPaid2.found && finPaid2.value) {
      const wRepFin2 = await kvPutStrict(kv, ordKey, {
        ...ord,
        channel: notifyChannel,
        status: "paid",
        needsRefund: false,
        refundReason: "",
        paidAt: finPaid2.value.paidAt || effPaidAtIso,
        paidAtMs: finPaid2.value.paidAtMs || effPaidAtMs,
        grantedAt: finPaid2.value.grantedAt || effGrantedAtIso,
        tradeNo: tradeNo || finPaid2.value.tradeNo || ord.tradeNo || "",
        newVipExpiresAt: finPaid2.value.newVipExpiresAt || postState.vipExpiresAt,
      });
      if (!wRepFin2.ok) return new Response(retryAck("RETRY_ORD_REPAIR"), { status: 500 });
      return new Response(okAck, { status: 200 });
    }
    finalRef = {
      orderId,
      phone: ord.phone,
      uid: ord.uid,
      planId: ord.planId,
      planName: ord.planName,
      channel: notifyChannel,
      amountCents: ord.amountCents,
      amountYuan: ord.amountYuan,
      days: ord.days,
      tradeNo,
      reason: "banned_user_late_pay",
      status: "pending_refund",
      paidAt: effPaidAtIso,
      createdAt: new Date(nowMs).toISOString(),
      resolvedAt: null,
      resolvedNote: "",
    };
    const wLate2 = await kvPutStrict(kv, refKey, finalRef);
    if (!wLate2.ok) return new Response(retryAck("RETRY_REF_WRITE"), { status: 500 });
  }
  if (finalRefDone || finalRef) {
    let effOrdStatus2 = (finalRefDone || finalRef?.status === "refunded")
      ? "refunded"
      : (finalRef?.reason === "banned_user_late_pay" ? "paid_but_banned" : "paid_needs_refund");
    const wOrdFix2 = await kvPutStrict(kv, ordKey, {
      ...ord,
      channel: notifyChannel,
      status: effOrdStatus2,
      needsRefund: effOrdStatus2 !== "refunded",
      refundReason: finalRef ? String(finalRef.reason || "") : "",
      paidAt: effPaidAtIso,
      paidAtMs: effPaidAtMs,
      grantedAt: effGrantedAtIso,
      tradeNo: tradeNo || ord.tradeNo || "",
      newVipExpiresAt: null,
    });
    if (!wOrdFix2.ok) return new Response(retryAck("RETRY_ORD_FIX"), { status: 500 });
    if (effOrdStatus2 !== "refunded") {
      const postFixDone2 = await kvGetObjStrict(kv, refDoneKey);
      if (!postFixDone2.ok) return new Response(retryAck("RETRY_ORD_FIX_DONE"), { status: 500 });
      if (postFixDone2.found && postFixDone2.value) {
        finalRefDone = postFixDone2.value;
        const wFixDone2 = await kvPutStrict(kv, ordKey, {
          ...ord,
          channel: notifyChannel,
          status: "refunded",
          needsRefund: false,
          refundedAt: postFixDone2.value.resolvedAt || new Date().toISOString(),
          refundReason: finalRef ? String(finalRef.reason || "") : "",
          paidAt: effPaidAtIso,
          paidAtMs: effPaidAtMs,
          grantedAt: effGrantedAtIso,
          tradeNo: tradeNo || ord.tradeNo || "",
          newVipExpiresAt: null,
        });
        if (!wFixDone2.ok) return new Response(retryAck("RETRY_ORD_FIX_DONE"), { status: 500 });
      }
    }
    return new Response(okAck, { status: 200 });
  }

  // 阶段 5（单点线性化终态提交）：先落盘不可逆 studio_paid_ 证明（唯一提交点），再升格 studio_ord_ 为 paid；
  // 提交后仅复检已存在的 studio_ref_ / studio_refdone_（绝不因提交之后的后续封禁反向撤销已入账实收！）
  const wPaidProof = await kvPutStrict(kv, paidKey, {
    orderId,
    phone: ord.phone,
    uid: ord.uid,
    channel: notifyChannel,
    amountCents: ord.amountCents,
    amountYuan: ord.amountYuan,
    paidAt: effPaidAtIso,
    paidAtMs: effPaidAtMs,
    grantedAt: effGrantedAtIso,
    tradeNo: tradeNo || ord.tradeNo || "",
    newVipExpiresAt: postState.vipExpiresAt,
  });
  if (!wPaidProof.ok) return new Response(retryAck("RETRY_PAID_PROOF"), { status: 500 });
  const wOrdCommit = await kvPutStrict(kv, ordKey, {
    ...ord,
    channel: notifyChannel,
    status: "paid",
    needsRefund: false,
    refundReason: "",
    paidAt: effPaidAtIso,
    paidAtMs: effPaidAtMs,
    grantedAt: effGrantedAtIso,
    tradeNo: tradeNo || ord.tradeNo || "",
    newVipExpiresAt: postState.vipExpiresAt,
  });
  if (!wOrdCommit.ok) return new Response(retryAck("RETRY_ORD_COMMIT"), { status: 500 });
  const [postRef, postDone] = await Promise.all([
    kvGetObjStrict(kv, refKey),
    kvGetObjStrict(kv, refDoneKey),
  ]);
  if (!postRef.ok || !postDone.ok) return new Response(retryAck("RETRY_ORD_POST_CHECK"), { status: 500 });
  const rObj = postRef.found ? postRef.value : null;
  if (postDone.found || rObj) {
    let stFin = (postDone.found || rObj?.status === "refunded")
      ? "refunded"
      : (rObj?.reason === "banned_user_late_pay" ? "paid_but_banned" : "paid_needs_refund");
    const wRevert = await kvPutStrict(kv, ordKey, {
      ...ord,
      channel: notifyChannel,
      status: stFin,
      needsRefund: stFin !== "refunded",
      refundedAt: postDone.found ? (postDone.value?.resolvedAt || new Date().toISOString()) : undefined,
      refundReason: rObj ? String(rObj.reason || "") : "",
      paidAt: effPaidAtIso,
      paidAtMs: effPaidAtMs,
      grantedAt: effGrantedAtIso,
      tradeNo: tradeNo || ord.tradeNo || "",
      newVipExpiresAt: null,
    });
    if (!wRevert.ok) return new Response(retryAck("RETRY_ORD_FIX"), { status: 500 });
    if (stFin !== "refunded") {
      const postRevDone = await kvGetObjStrict(kv, refDoneKey);
      if (!postRevDone.ok) return new Response(retryAck("RETRY_ORD_FIX_DONE"), { status: 500 });
      if (postRevDone.found && postRevDone.value) {
        const wRevDone = await kvPutStrict(kv, ordKey, {
          ...ord,
          channel: notifyChannel,
          status: "refunded",
          needsRefund: false,
          refundedAt: postRevDone.value.resolvedAt || new Date().toISOString(),
          refundReason: rObj ? String(rObj.reason || "") : "",
          paidAt: effPaidAtIso,
          paidAtMs: effPaidAtMs,
          grantedAt: effGrantedAtIso,
          tradeNo: tradeNo || ord.tradeNo || "",
          newVipExpiresAt: null,
        });
        if (!wRevDone.ok) return new Response(retryAck("RETRY_ORD_FIX_DONE"), { status: 500 });
      }
    }
    return new Response(okAck, { status: 200 });
  }

  await ensureFeishuQueueIdempotent(kv, ord, effPaidAtIso, notifyChannel, notifyProvider);
  if (isFirstReceipt) {
    const chLabel = notifyChannel === "alipay" ? (notifyProvider === "alipay_official" ? "支付宝官方" : "支付宝") : "微信";
    const { pretty } = bjTimePretty(nowMs);
    const expLabel = postState.vipExpiresAt ? bjTimePretty(Date.parse(postState.vipExpiresAt)).date : "永久有效";
    dispatchFeishuNonBlocking(
      context,
      env,
      `💰【软件${chLabel}自动收款到账】¥${ord.amountYuan}\n套餐：${ord.planName}（+${ord.days} 天）\n手机：${maskPhone(ord.phone)}（软件 VIP ＋ 官网 310+ 页总仓已秒开，完整号见官网后台）\n新到期日：${expLabel}\n订单号：${orderId}\n时间：${pretty}`
    );
  }

  return new Response(okAck, { status: 200 });
}
