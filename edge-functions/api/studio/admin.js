/* EdgeOne Pages Edge Function: /api/studio/admin
 * 硅基野人软件用户管理、会员开关、短信日封顶止损、版本发布与飞书通知测试后台接口（Codex R2 全量根治版）
 * - 独立治理键 studio_gov_<phone>（与登录设备键 studio_u_<phone> 物理隔离，彻底杜绝并发覆盖封禁/会员！）
 * - 独立短信开关键 studio_cfg_sms_enabled 与限额键 studio_cfg_sms_cap（物理隔离，修改上限绝不可能反开暂停开关！）
 */

const ALLOWED_VIP_DAYS = new Set([0, 7, 30, 90, 180, 365, 730]);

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

async function signAdminSession(serverToken, remember) {
  const ttlMs = remember ? 7 * 86400 * 1000 : 8 * 3600 * 1000;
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

async function kvGetObjStrict(kv, key) {
  try {
    const raw = await kv.get(key);
    if (raw === null || raw === undefined || raw === "") return { ok: true, found: false, value: null };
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

async function sendFeishu(env, text) {
  const hook = String(env?.FEISHU_STUDIO_WEBHOOK || "").trim();
  if (!/^https:\/\/open\.(feishu\.cn|larksuite\.com)\/open-apis\/bot\/v2\/hook\/[A-Za-z0-9_-]{8,}$/i.test(hook)) {
    return { ok: false, error: "尚未配置有效的飞书群机器人 Webhook（环境变量 FEISHU_STUDIO_WEBHOOK）" };
  }
  try {
    const r = await fetch(hook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ msg_type: "text", content: { text: String(text || "").slice(0, 1200) } }),
      signal: AbortSignal.timeout(4500),
    });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j || (j.code !== 0 && j.StatusCode !== 0)) {
      return { ok: false, error: `飞书返回异常：${j?.msg || r.status}` };
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: `连接飞书失败：${e?.message || "超时"}` };
  }
}

async function listPrefixPhones(kv, prefix) {
  const set = new Set();
  let cursor = undefined;
  let truncated = false;
  for (let page = 0; page < 50; page++) {
    const res = await kv.list({ prefix, limit: 200, ...(cursor ? { cursor } : {}) });
    const keys = Array.isArray(res?.keys) ? res.keys : [];
    for (const item of keys) {
      const name = String(item?.name || item?.key || item || "");
      if (name.startsWith(prefix)) {
        const p = normalizePhone(name.slice(prefix.length));
        if (p) set.add(p);
      }
    }
    if (!res?.cursor || res?.list_complete === true || keys.length === 0) break;
    cursor = res.cursor;
    if (page === 49) truncated = true;
  }
  return { phones: set, truncated };
}

async function listAllUserPhonesStrict(kv) {
  if (typeof kv.list !== "function") {
    return { ok: false, error: "当前 KV 绑定不支持前缀列表查询" };
  }
  try {
    const [uRes, gRes] = await Promise.all([
      listPrefixPhones(kv, "studio_u_"),
      listPrefixPhones(kv, "studio_gov_"),
    ]);
    const merged = new Set([...uRes.phones, ...gRes.phones]);
    return { ok: true, phones: Array.from(merged), truncated: Boolean(uRes.truncated || gRes.truncated) };
  } catch (e) {
    return { ok: false, error: e?.message || "kv_list_failed" };
  }
}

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
    remark: g.remark !== undefined ? String(g.remark || "") : String(u.remark || ""),
    createdAt: String(g.createdAt || u.createdAt || ""),
  };
}

function isVipActive(gov) {
  if (!gov || gov.banned === true || gov.tier !== "vip") return false;
  if (!gov.vipExpiresAt) return true;
  const ms = Date.parse(gov.vipExpiresAt);
  return Number.isFinite(ms) && ms > Date.now();
}

function countActiveDevices(devices, clearedAtMs) {
  const list = Array.isArray(devices) ? devices : [];
  if (!clearedAtMs) return list.filter((d) => d && d.deviceId).length;
  return list.filter((d) => {
    if (!d || !d.deviceId) return false;
    const issued = Number(d.issuedAtMs || Date.parse(d.lastSeenAt || d.firstSeenAt || "") || 0);
    return issued > clearedAtMs;
  }).length;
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
  const serverToken = String(env?.WIKI_ADMIN_TOKEN || "").trim();
  if (!serverToken) {
    return json({ ok: false, error: "云端尚未配置 WIKI_ADMIN_TOKEN" }, 503);
  }
  let body;
  try { body = await request.json(); } catch { body = {}; }
  const action = String(body.action || "overview");

  if (action === "admin_login") {
    const pass = String(body.password || body.adminToken || "").trim();
    if (!equalLengthCompare(pass, serverToken)) {
      return json({ ok: false, error: "管理密码不正确" }, 401);
    }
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
  const hasAtomicRedis = Boolean(String(env?.STUDIO_ATOMIC_REDIS_URL || "").trim().startsWith("https://") && String(env?.STUDIO_ATOMIC_REDIS_TOKEN || "").trim());
  const hasDedicatedSecret = String(env?.STUDIO_SESSION_SECRET || "").trim().length >= 16;
  const hasFeishuWebhook = /^https:\/\/open\.(feishu\.cn|larksuite\.com)\/open-apis\/bot\/v2\/hook\/[A-Za-z0-9_-]{8,}$/i.test(String(env?.FEISHU_STUDIO_WEBHOOK || "").trim());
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
    let smsDailyCap = 100;
    let smsCapRev = 0;
    let updateConfig = { version: "3.4.0", minVersion: "1.0.0", notes: "", downloadUrl: "", sha256: "", announcement: "", updatedAt: "" };
    let allUsers = [];
    let listTruncated = false;

    if (hasKv) {
      const [rResv, rSub, rEn, rCap, rUpd, rPhones] = await Promise.all([
        kvGetObjStrict(kv, `studio_cnt_all_${dayKey}`),
        kvGetObjStrict(kv, `studio_cnt_sub_${dayKey}`),
        kvGetObjStrict(kv, "studio_cfg_sms_enabled"),
        kvGetObjStrict(kv, "studio_cfg_sms_cap"),
        kvGetObjStrict(kv, "studio_cfg_upd"),
        listAllUserPhonesStrict(kv),
      ]);
      if (!rResv.ok || !rSub.ok || !rEn.ok || !rCap.ok || !rUpd.ok || !rPhones.ok) {
        return json({ ok: false, error: "云端存储读取暂忙，请稍后点击刷新重试" }, 503);
      }
      smsReservedToday = readExpiringInt(rResv.value);
      smsSubmittedToday = readExpiringInt(rSub.value);
      if (rEn.found && rEn.value) {
        smsEnabled = rEn.value.enabled !== false;
        smsEnabledRev = Number(rEn.value.rev || 0);
      }
      if (rCap.found && rCap.value) {
        smsDailyCap = Math.max(10, Math.min(1000, Number(rCap.value.dailyCap || 100)));
        smsCapRev = Number(rCap.value.rev || 0);
      }
      if (rUpd.found && rUpd.value) updateConfig = { ...updateConfig, ...rUpd.value };
      listTruncated = Boolean(rPhones.truncated);

      const phones = rPhones.phones;
      for (let i = 0; i < phones.length; i += 50) {
        const slice = phones.slice(i, i + 50);
        const batch = await Promise.all(slice.map(async (p) => {
          const [ur, gr, ar] = await Promise.all([
            kvGetObjStrict(kv, `studio_u_${p}`),
            kvGetObjStrict(kv, `studio_gov_${p}`),
            kvGetObjStrict(kv, `studio_act_${p}`),
          ]);
          const govCorrupt = !gr.ok;
          const userCorrupt = !ur.ok;
          const u = (ur.ok && ur.found) ? ur.value : null;
          const gRaw = (gr.ok && gr.found) ? gr.value : null;
          if (!u && !gRaw && !govCorrupt && !userCorrupt) return null;
          const gov = resolveGov(gRaw, u);
          const act = (ar.ok && ar.found) ? ar.value : {};
          const vipOn = !govCorrupt && isVipActive(gov);
          return {
            uid: u?.uid || gRaw?.uid || `G_PRE_${p.slice(-4)}`,
            phone: p,
            nickname: u?.nickname || `创作者_${p.slice(-4)}`,
            tier: govCorrupt ? "corrupt" : (vipOn ? "vip" : "free"),
            govCorrupt,
            userCorrupt,
            isPermanentVip: Boolean(vipOn && !gov.vipExpiresAt),
            vipExpiresAt: govCorrupt ? null : (gov.vipExpiresAt || null),
            banned: !govCorrupt && gov.banned,
            banReason: govCorrupt ? "治理档案损坏或暂不可读" : gov.banReason,
            deviceCount: countActiveDevices(u?.devices, gov.devicesClearedAt),
            maxDevices: gov.maxDevices,
            rhBound: Boolean(act.rhBound),
            appVersion: act.appVersion || "",
            remark: govCorrupt ? "⚠️ 治理档案异常/暂不可读，请核查" : gov.remark,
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
      hasAtomicRedis,
      hasDedicatedSecret,
      hasFeishuWebhook,
      quotaMode: hasAtomicRedis ? "atomic_redis" : "kv_best_effort",
      unitPriceCny: unitPrice,
      signName: String(env?.ALIYUN_SMS_SIGN_NAME || "速通互联验证码"),
      templateCode: String(env?.ALIYUN_SMS_TEMPLATE_CODE || "100001"),
      smsToday: smsReservedToday,
      smsReservedToday,
      smsSubmittedToday,
      smsDailyCap,
      smsEnabled,
      smsEnabledRev,
      smsCapRev,
      estTodayCostCny: Number((smsSubmittedToday * unitPrice).toFixed(2)),
      estMaxReservedCostCny: Number((smsReservedToday * unitPrice).toFixed(2)),
      updateConfig,
      stats: { totalUsers, vipUsers, bannedUsers, corruptRecords, totalFiltered, page: safePage, pageSize, totalPages, truncated: listTruncated },
      users: pageUsers,
    });
  }

  if (action === "test_feishu") {
    const res = await sendFeishu(env, `✅【硅基野人官网后台 · 飞书提醒测试成功】\n以后有新用户手机注册、开通会员或短信额度预警，都会第一时间推到你这里。\n时间：${pretty}`);
    return json(res, res.ok ? 200 : 400);
  }

  if (!hasKv) {
    return json({ ok: false, error: "尚未绑定 WIKI_KV 存储空间，无法保存更改" }, 503);
  }

  // P1-08 物理隔离：紧急暂停开关与每日限额分存两个独立键，并发修改互不覆写！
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
    const curRes = await kvGetObjStrict(kv, "studio_cfg_sms_cap");
    if (!curRes.ok) return json({ ok: false, error: "读取每日限额失败，请重试" }, 503);
    const cur = curRes.found ? curRes.value : { dailyCap: 100, rev: 0 };
    if (body.expectedRev !== undefined && Number(body.expectedRev) !== Number(cur.rev || 0)) {
      return json({ ok: false, conflict: true, error: "每日限额已被其他窗口修改，请刷新确认后再保存" }, 409);
    }
    const next = {
      dailyCap: Math.max(10, Math.min(1000, Math.floor(Number(body.dailyCap || 100)))),
      rev: Number(cur.rev || 0) + 1,
      updatedAt: new Date().toISOString(),
    };
    const w = await kvPutStrict(kv, "studio_cfg_sms_cap", next);
    if (!w.ok) return json({ ok: false, error: "保存每日限额失败，请重试" }, 503);
    return json({ ok: true, smsDailyCap: next.dailyCap, smsCapRev: next.rev });
  }

  if (action === "set_update") {
    const curRes = await kvGetObjStrict(kv, "studio_cfg_upd");
    if (!curRes.ok) return json({ ok: false, error: "读取旧版本配置失败，请稍后重试" }, 503);
    const prev = curRes.found && curRes.value ? curRes.value : {};
    const version = String(body.version || "").trim();
    const minVersion = String(body.minVersion || "1.0.0").trim();
    const semverRe = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
    if (!semverRe.test(version)) return json({ ok: false, error: "最新版本号格式不正确（例如：3.4.0）" }, 400);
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
    let sha256 = "";
    if (body.clearSha256 === true) {
      sha256 = "";
    } else if (typeof body.sha256 === "string" && body.sha256.trim()) {
      sha256 = body.sha256.trim().toLowerCase();
      if (!/^[a-f0-9]{64}$/.test(sha256)) {
        return json({ ok: false, error: "SHA-256 校验值应为 64 位十六进制字符（可留空）" }, 400);
      }
    } else if (body.sha256 === undefined && prev.version === version && prev.sha256) {
      sha256 = String(prev.sha256);
    }
    const notes = sanitizeText(body.notes || "", 600);
    const announcement = sanitizeText(body.announcement || "", 200);
    const cfg = { version, latestVersion: version, minVersion, notes, downloadUrl, sha256, announcement, updatedAt: isoDate };
    const w = await kvPutStrict(kv, "studio_cfg_upd", cfg);
    if (!w.ok) return json({ ok: false, error: "保存版本配置失败，请重试" }, 503);
    return json({ ok: true, updateConfig: cfg });
  }

  // P0 根治：所有管理员对用户的写操作只写独立权威键 studio_gov_<phone>，绝不与登录写 studio_u_<phone> 冲突！
  if (action === "set_user") {
    const phone = normalizePhone(body.phone);
    if (!phone) return json({ ok: false, error: "手机号格式不正确" }, 400);
    const sub = String(body.subAction || "").trim();

    // P2-04: 先检查幂等，仅在写盘真正成功后才标记幂等，失败重试绝不被吞掉！
    const reqId = sanitizeText(body.requestId || "", 48).replace(/[^A-Za-z0-9_-]/g, "");
    const idemKey = reqId ? `studio_idem_${reqId}` : "";
    if (idemKey) {
      const ir = await kvGetObjStrict(kv, idemKey);
      if (!ir.ok) return json({ ok: false, error: "幂等状态检查失败，请稍后重试" }, 503);
      if (ir.found && Date.now() < Number(ir.value?.exp || 0)) {
        return json({ ok: true, duplicateIgnored: true });
      }
    }

    const govKey = `studio_gov_${phone}`;
    const userKey = `studio_u_${phone}`;
    const [govRes, userRes] = await Promise.all([kvGetObjStrict(kv, govKey), kvGetObjStrict(kv, userKey)]);
    if (!govRes.ok || !userRes.ok) return json({ ok: false, error: "读取用户档案失败，请稍后重试" }, 503);
    if (!govRes.found && !userRes.found && sub !== "grant_vip") {
      return json({ ok: false, error: "未找到该手机号用户记录" }, 404);
    }
    const gov = resolveGov(govRes.value, userRes.value);
    const nowIso = new Date().toISOString();
    if (!gov.createdAt) gov.createdAt = nowIso;

    let feishuNotice = "";
    if (sub === "grant_vip") {
      const daysNum = Number(body.days);
      if (!Number.isInteger(daysNum) || !ALLOWED_VIP_DAYS.has(daysNum)) {
        return json({ ok: false, error: "仅支持开通标准会员档位（0=永久，或 7/30/90/180/365/730 天）" }, 400);
      }
      if (gov.tier === "vip" && !gov.vipExpiresAt && daysNum > 0) {
        return json({ ok: false, error: "该用户已是永久专业会员，已拦截有限时长覆盖（如确需降级请先点「撤会员」）" }, 409);
      }
      gov.tier = "vip";
      if (daysNum === 0) {
        gov.vipExpiresAt = null;
      } else {
        const baseMs = gov.vipExpiresAt && Date.parse(gov.vipExpiresAt) > Date.now() ? Date.parse(gov.vipExpiresAt) : Date.now();
        gov.vipExpiresAt = new Date(baseMs + daysNum * 86400 * 1000).toISOString();
      }
      if (typeof body.remark === "string" && body.remark.trim()) gov.remark = sanitizeText(body.remark, 120);
      else if (!gov.remark && !userRes.found) gov.remark = "老板后台预开通";
      feishuNotice = `💎【会员开通】${maskPhone(phone)} 已开通专业会员（${daysNum === 0 ? "永久" : daysNum + " 天"}），时间：${pretty}`;
    } else if (sub === "revoke_vip") {
      gov.tier = "free";
      gov.vipExpiresAt = null;
    } else if (sub === "ban") {
      gov.banned = true;
      gov.banReason = sanitizeText(body.reason || "该账号已退费停用或暂停服务，如有疑问请联系作者", 120);
      gov.sessionRev = gov.sessionRev + 1;
      feishuNotice = `🚫【账号封停】${maskPhone(phone)} 已被停用并强制下线，时间：${pretty}`;
    } else if (sub === "unban") {
      gov.banned = false;
      gov.banReason = "";
    } else if (sub === "force_logout") {
      gov.sessionRev = gov.sessionRev + 1;
    } else if (sub === "clear_devices") {
      gov.devicesClearedAt = Date.now();
      gov.sessionRev = gov.sessionRev + 1;
    } else if (sub === "set_remark") {
      gov.remark = sanitizeText(body.remark || "", 120);
      if (body.maxDevices !== undefined) {
        gov.maxDevices = Math.max(1, Math.min(10, Math.floor(Number(body.maxDevices) || 3)));
      }
    } else {
      return json({ ok: false, error: "不支持的用户操作" }, 400);
    }

    gov.updatedAt = nowIso;
    const w = await kvPutStrict(kv, govKey, gov);
    if (!w.ok) return json({ ok: false, error: "保存治理状态失败，请重试" }, 503);

    if (idemKey) {
      await kvPutStrict(kv, idemKey, { v: 1, exp: Date.now() + 600 * 1000 }).catch(() => {});
    }
    if (feishuNotice) await sendFeishu(env, feishuNotice).catch(() => {});
    return json({ ok: true, phone, governance: gov });
  }

  return json({ ok: false, error: "不支持的操作类型" }, 400);
}
