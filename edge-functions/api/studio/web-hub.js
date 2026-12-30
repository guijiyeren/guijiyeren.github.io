/* EdgeOne Pages Edge Function: /api/studio/web-hub
 * 硅基野人自媒体全自动系统 · 线上网页旗舰版专属云端枢纽
 * 功能清单：
 *   1. hotnews          : 实时聚合公开热榜资讯（IT之家 / 36Kr / 百度 / B站热搜，10分钟边缘缓存）
 *   2. bili_popular     : 实时拉取 B 站公开热门与爆款榜单
 *   3. bili_search      : B 站实时关键词搜索（按最新/播放排序）
 *   4. bili_detail      : 提取 B 站视频详情 + 前 30 条高赞热评（打通「+ 我的导入」）
 *   5. fetch_article    : 安全抓取公众号/公开网页文章正文（严格防 SSRF）
 *   6. director_recipe  : 核心写稿/分镜/短剧导演/一鱼多吃秘方云端下发（防前端扒秘方，VIP配方严格云端鉴权）
 *   7. proxy_llm        : 白名单官方大模型 CORS 透明中转（仅用于智谱等少数跨域受限平台，零存储密钥）
 *   8. calendar_get/save: 已登录用户「每日出片日历」跨设备云端同步（独立键 studio_cal_<uid>，绝不触碰治理键）
 */

import { getStore } from "@edgeone/pages-blob";

const UA_DESKTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

// 允许中转的官方大模型白名单主机（默认 DeepSeek/豆包/千问/Kimi/硅基流动/RunningHub 走用户浏览器直连，此列表仅作兜底中转）
const ALLOWED_LLM_HOSTS = new Set([
  "open.bigmodel.cn",
  "api.deepseek.com",
  "dashscope.aliyuncs.com",
  "ark.cn-beijing.volces.com",
  "api.moonshot.cn",
  "api.siliconflow.cn",
  "api.minimaxi.com",
  "api.minimax.chat",
  "api.openai.com",
  "generativelanguage.googleapis.com",
]);

// 边缘实例内存短缓存，减少对上游公开源的重复请求
const memCache = {
  hotnews: { at: 0, data: null },
  biliPop: { at: 0, data: null },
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

function cleanText(s, max = 240) {
  return String(s ?? "")
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/[\x00-\x1f\x7f\u200b-\u200f\ufeff]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function fmtCount(n) {
  const v = Number(n);
  if (!Number.isFinite(v) || v < 0) return "—";
  if (v < 10000) return String(Math.round(v));
  if (v >= 1e8) return (v / 1e8).toFixed(1).replace(/\.0$/, "") + "亿";
  return (v / 1e4).toFixed(1).replace(/\.0$/, "") + "万";
}

function fmtDur(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

function safeCoverUrl(u) {
  const raw = String(u || "").trim();
  if (!raw) return "";
  const full = raw.startsWith("//") ? "https:" + raw : raw.replace(/^http:\/\//i, "https://");
  try {
    const parsed = new URL(full);
    if (parsed.protocol !== "https:") return "";
    if (!/(?:hdslb\.com|qpic\.cn|mmbiz\.qpic\.cn)$/i.test(parsed.hostname)) return "";
    return parsed.href;
  } catch {
    return "";
  }
}

function isBlockedPublicUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl || "").trim());
    if (u.protocol !== "https:" && u.protocol !== "http:") return true;
    const h = u.hostname.toLowerCase();
    if (!h || h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") || h.endsWith(".arpa")) return true;
    // 拦截所有 IPv4 / IPv6 字面量防止 SSRF
    if (/^(\d{1,3}\.){3}\d{1,3}$/.test(h)) return true;
    if (h.includes(":") || h.startsWith("[")) return true;
    if (/^\d+$/.test(h) || /^0x/i.test(h)) return true;
    return false;
  } catch {
    return true;
  }
}

async function fetchWithTimeout(url, opts = {}, timeoutMs = 8000) {
  const ac = new AbortController();
  const tm = setTimeout(() => ac.abort(), timeoutMs);
  try {
    return await fetch(url, { ...opts, signal: ac.signal });
  } finally {
    clearTimeout(tm);
  }
}

/* ==================== 会话与 VIP 鉴权（严格兼容 auth.js / pay.js） ==================== */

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

function equalLengthCompare(a, b) {
  const sa = String(a || "");
  const sb = String(b || "");
  if (!sa || !sb || sa.length !== sb.length) return false;
  let diff = 0;
  for (let i = 0; i < sa.length; i++) diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  return diff === 0;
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
  if (!secret || !raw.startsWith("GYRS1.")) return null;
  const parts = raw.split(".");
  if (parts.length !== 3) return null;
  const expectedSig = await hmacSha256B64u(secret, `GYRS-SESS-V2|${parts[1]}`);
  if (!equalLengthCompare(expectedSig, parts[2])) return null;
  try {
    const obj = JSON.parse(b64urlDecodeToStr(parts[1]));
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return null;
    if (!obj.phone || !obj.uid || !obj.did || !obj.sid) return null;
    if (!Number.isFinite(Number(obj.exp)) || Date.now() > Number(obj.exp)) return null;
    return obj;
  } catch {
    return null;
  }
}

let _cachedKv = null;
function resolveKv(env) {
  for (const name of ["STUDIO_KV", "WIKI_KV"]) {
    if (env && env[name] && typeof env[name].get === "function") return env[name];
    if (typeof globalThis !== "undefined" && globalThis[name] && typeof globalThis[name].get === "function") return globalThis[name];
  }
  if (_cachedKv) return _cachedKv;
  try {
    const store = getStore({ name: "studio-kv", consistency: "strong" });
    _cachedKv = {
      async get(key) {
        return await store.get(String(key), { type: "text", consistency: "strong" });
      },
      async put(key, val) {
        await store.set(String(key), String(val), { cacheControl: "no-store" });
      },
      async list(opts = {}) {
        const res = await store.list({
          prefix: opts.prefix || "",
          limit: opts.limit || 200,
          paginate: false,
          consistency: "strong",
        });
        const blobs = Array.isArray(res?.blobs) ? res.blobs : [];
        return { keys: blobs.map((b) => ({ name: b.key })) };
      },
    };
    return _cachedKv;
  } catch {
    return null;
  }
}

async function kvGetJson(kv, key) {
  if (!kv) return null;
  try {
    const raw = await kv.get(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function resolveAuthAndVip(request, body, env) {
  const authHeader = String(request.headers.get("authorization") || "");
  const rawTok = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : String(body?.sessionToken || "").trim();
  if (!rawTok) return { loggedIn: false, vipActive: false, tok: null };
  const secret = await getSessionSecret(env);
  const tok = await verifySessionToken(secret, rawTok);
  if (!tok) return { loggedIn: false, vipActive: false, tok: null };
  const kv = resolveKv(env);
  if (!kv) return { loggedIn: true, vipActive: false, tok };
  const [revSid, banRec, userRec, govRec, vipRec] = await Promise.all([
    kvGetJson(kv, `studio_revsid_${tok.sid}`),
    kvGetJson(kv, `studio_ban_${tok.phone}`),
    kvGetJson(kv, `studio_u_${tok.phone}`),
    kvGetJson(kv, `studio_gov_${tok.phone}`),
    kvGetJson(kv, `studio_vip_${tok.phone}`),
  ]);
  if (revSid || banRec?.banned || govRec?.banned) {
    return { loggedIn: false, vipActive: false, kicked: true, tok: null };
  }
  const tier = vipRec?.tier || govRec?.tier || userRec?.tier || "free";
  const expIso = vipRec?.vipExpiresAt ?? govRec?.vipExpiresAt ?? userRec?.vipExpiresAt ?? null;
  const nowMs = Date.now();
  let vipActive = false;
  if (tier === "vip" || tier === "pro") {
    vipActive = !expIso || (Number.isFinite(Date.parse(expIso)) && Date.parse(expIso) > nowMs);
  }
  // 同时兼容付费收款单凭证 studio_ent_<phone>_*
  if (!vipActive) {
    try {
      const entList = await kv.list({ prefix: `studio_ent_${tok.phone}_`, limit: 20 });
      const keys = Array.isArray(entList?.keys) ? entList.keys : [];
      for (const k of keys) {
        const ent = await kvGetJson(kv, k.name || k.key);
        if (ent && ent.status === "granted" && Number(ent.days || 0) > 0) {
          const [rf, rfDone] = await Promise.all([
            kvGetJson(kv, `studio_ref_${ent.orderId}`),
            kvGetJson(kv, `studio_refdone_${ent.orderId}`),
          ]);
          if (!rf && !rfDone) {
            const paidMs = Number(ent.paidAtMs || Date.parse(ent.paidAt || "") || 0);
            if (paidMs > 0 && paidMs + Number(ent.days) * 86400 * 1000 > nowMs) {
              vipActive = true;
              break;
            }
          }
        }
      }
    } catch {}
  }
  return { loggedIn: true, vipActive, tok };
}

/* ==================== 1. 公开热榜聚合 ==================== */

async function fetchLiveHotNews() {
  const now = Date.now();
  if (memCache.hotnews.data && now - memCache.hotnews.at < 10 * 60 * 1000) {
    return memCache.hotnews.data;
  }
  const items = [];
  const tasks = [
    // B站热搜
    fetchWithTimeout("https://s.search.bilibili.com/main/hotword", {
      headers: { "User-Agent": UA_DESKTOP, Referer: "https://www.bilibili.com/" },
    }, 6000)
      .then((r) => r.ok ? r.json() : null)
      .then((j) => {
        const list = Array.isArray(j?.list) ? j.list : [];
        list.slice(0, 15).forEach((x, idx) => {
          const title = cleanText(x.show_name || x.keyword, 90);
          if (!title) return;
          items.push({
            id: `bhs_${idx}_${title.slice(0, 12)}`,
            board: "B站热搜",
            boardId: "bilibili",
            title,
            summary: `B站实时热门话题 #${idx + 1}：适合做热点解读、观点快评或工具科普切入。`,
            url: `https://search.bilibili.com/all?keyword=${encodeURIComponent(x.keyword || title)}`,
            source: "B站热搜",
            time: new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10),
          });
        });
      })
      .catch(() => {}),

    // 百度实时热搜
    fetchWithTimeout("https://top.baidu.com/api/board?platform=wise&tab=realtime", {
      headers: { "User-Agent": UA_DESKTOP, Referer: "https://top.baidu.com/" },
    }, 6000)
      .then((r) => r.ok ? r.json() : null)
      .then((j) => {
        const cards = j?.data?.cards?.[0]?.content || [];
        cards.slice(0, 15).forEach((x, idx) => {
          const title = cleanText(x.word || x.query, 90);
          if (!title) return;
          items.push({
            id: `bd_${idx}_${title.slice(0, 12)}`,
            board: "百度热搜",
            boardId: "baidu",
            title,
            summary: cleanText(x.desc || `百度实时热榜第 ${idx + 1} 位，全网高关注度热点。`, 180),
            url: x.url || `https://www.baidu.com/s?wd=${encodeURIComponent(title)}`,
            source: "百度热搜",
            time: new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10),
          });
        });
      })
      .catch(() => {}),

    // IT之家 RSS（AI与科技一手资讯）
    fetchWithTimeout("https://www.ithome.com/rss/", {
      headers: { "User-Agent": UA_DESKTOP },
    }, 6000)
      .then((r) => r.ok ? r.text() : "")
      .then((xml) => {
        if (!xml) return;
        const blocks = xml.match(/<item>[\s\S]*?<\/item>/gi) || [];
        blocks.slice(0, 18).forEach((blk, idx) => {
          const tm = blk.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i);
          const lm = blk.match(/<link>([\s\S]*?)<\/link>/i);
          const dm = blk.match(/<description>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/description>/i);
          const title = cleanText(tm?.[1] || "", 100);
          if (!title) return;
          items.push({
            id: `ith_${idx}_${title.slice(0, 12)}`,
            board: "AI与科技前沿",
            boardId: "aihot",
            title,
            summary: cleanText(dm?.[1] || title, 180),
            url: cleanText(lm?.[1] || "", 300),
            source: "IT之家",
            time: new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10),
          });
        });
      })
      .catch(() => {}),

    // 36氪快讯 RSS
    fetchWithTimeout("https://36kr.com/feed", {
      headers: { "User-Agent": UA_DESKTOP },
    }, 6000)
      .then((r) => r.ok ? r.text() : "")
      .then((xml) => {
        if (!xml) return;
        const blocks = xml.match(/<item>[\s\S]*?<\/item>/gi) || [];
        blocks.slice(0, 15).forEach((blk, idx) => {
          const tm = blk.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i);
          const lm = blk.match(/<link>([\s\S]*?)<\/link>/i);
          const dm = blk.match(/<description>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/description>/i);
          const title = cleanText(tm?.[1] || "", 100);
          if (!title) return;
          items.push({
            id: `36k_${idx}_${title.slice(0, 12)}`,
            board: "商业创投",
            boardId: "biz",
            title,
            summary: cleanText(dm?.[1] || title, 180),
            url: cleanText(lm?.[1] || "", 300),
            source: "36氪",
            time: new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10),
          });
        });
      })
      .catch(() => {}),
  ];

  await Promise.allSettled(tasks);
  // 去重
  const seen = new Set();
  const deduped = [];
  for (const it of items) {
    const k = it.title.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    deduped.push(it);
  }
  const payload = {
    ok: true,
    live: deduped.length > 0,
    updatedAt: new Date().toISOString(),
    items: deduped,
  };
  if (deduped.length > 0) {
    memCache.hotnews = { at: now, data: payload };
  }
  return payload;
}

/* ==================== 2. B 站公开爆款 / 搜索 / 详情热评 ==================== */

async function fetchBiliPopular() {
  const now = Date.now();
  if (memCache.biliPop.data && now - memCache.biliPop.at < 10 * 60 * 1000) {
    return memCache.biliPop.data;
  }
  try {
    const resp = await fetchWithTimeout("https://api.bilibili.com/x/web-interface/popular?ps=30&pn=1", {
      headers: {
        "User-Agent": UA_DESKTOP,
        Referer: "https://www.bilibili.com/",
        Accept: "application/json",
      },
    }, 7000);
    if (!resp.ok) return { ok: false, items: [], error: `B站热门暂不可用 (${resp.status})` };
    const j = await resp.json();
    const list = Array.isArray(j?.data?.list) ? j.data.list : [];
    const items = list.map((v) => ({
      id: v.bvid || String(v.aid || ""),
      bvid: v.bvid || "",
      title: cleanText(v.title, 100),
      author: cleanText(v.owner?.name || "", 40),
      views: fmtCount(v.stat?.view),
      likes: fmtCount(v.stat?.like),
      rawView: Number(v.stat?.view || 0),
      rawLike: Number(v.stat?.like || 0),
      duration: fmtDur(v.duration),
      durationSec: Number(v.duration || 0),
      cover: safeCoverUrl(v.pic),
      url: v.bvid ? `https://www.bilibili.com/video/${v.bvid}` : "",
      tag: cleanText(v.tname || "综合热门", 24),
      desc: cleanText(v.desc || v.rcmd_reason?.content || "", 180),
      pubdate: v.pubdate ? new Date(v.pubdate * 1000).toISOString().slice(0, 10) : "",
    })).filter((x) => x.bvid && x.title);
    const out = { ok: true, live: true, updatedAt: new Date().toISOString(), items };
    if (items.length) memCache.biliPop = { at: now, data: out };
    return out;
  } catch {
    return { ok: false, items: [], error: "拉取B站热门超时，已切换精选缓存" };
  }
}

async function getBiliCookieHeader() {
  try {
    const r = await fetchWithTimeout("https://api.bilibili.com/x/frontend/finger/spi", {
      headers: { "User-Agent": UA_DESKTOP, Referer: "https://www.bilibili.com/" },
    }, 4000);
    if (r.ok) {
      const j = await r.json().catch(() => null);
      if (j?.data?.b_3) {
        return `buvid3=${j.data.b_3}; buvid4=${j.data.b_4 || ""};`;
      }
    }
  } catch {}
  return "buvid3=GYRWEB20261230ABCDEF1234567890infoc;";
}

async function fetchBiliSearch(keyword, order = "totalrank") {
  const q = cleanText(keyword, 40);
  if (!q) return { ok: false, items: [], error: "请输入搜索关键词" };
  const safeOrder = ["totalrank", "click", "pubdate", "stow"].includes(order) ? order : "totalrank";
  try {
    const cookie = await getBiliCookieHeader();
    const url = `https://api.bilibili.com/x/web-interface/search/type?search_type=video&keyword=${encodeURIComponent(q)}&order=${safeOrder}&page=1&page_size=24`;
    const resp = await fetchWithTimeout(url, {
      headers: {
        "User-Agent": UA_DESKTOP,
        Referer: "https://search.bilibili.com/",
        Accept: "application/json",
        Cookie: cookie,
      },
    }, 8000);
    if (!resp.ok) return { ok: false, items: [], error: `B站搜索暂忙 (${resp.status})` };
    const j = await resp.json();
    const list = Array.isArray(j?.data?.result) ? j.data.result : [];
    const items = list.map((v) => ({
      id: v.bvid || String(v.aid || ""),
      bvid: v.bvid || "",
      title: cleanText(v.title, 100),
      author: cleanText(v.author || "", 40),
      views: fmtCount(v.play),
      likes: fmtCount(v.like || v.favorites),
      rawView: Number(v.play || 0),
      duration: String(v.duration || ""),
      cover: safeCoverUrl(v.pic),
      url: v.bvid ? `https://www.bilibili.com/video/${v.bvid}` : "",
      tag: cleanText(v.typename || q, 24),
      desc: cleanText(v.description || "", 180),
      pubdate: v.pubdate ? new Date(v.pubdate * 1000).toISOString().slice(0, 10) : "",
    })).filter((x) => x.bvid && x.title);
    return { ok: true, live: true, keyword: q, items };
  } catch {
    return { ok: false, items: [], error: "搜索请求超时，请稍后再试" };
  }
}

async function fetchBiliDetailAndComments(rawInput) {
  const s = String(rawInput || "").trim();
  const bvMatch = s.match(/BV[0-9A-Za-z]{10}/);
  if (!bvMatch) return { ok: false, error: "未识别到有效的 B 站视频 BV 号（请粘贴含 BVxxx 的链接）" };
  const bvid = bvMatch[0];
  try {
    const cookie = await getBiliCookieHeader();
    const biliHeaders = {
      "User-Agent": UA_DESKTOP,
      Referer: `https://www.bilibili.com/video/${bvid}`,
      Origin: "https://www.bilibili.com",
      Accept: "application/json, text/plain, */*",
      "Accept-Language": "zh-CN,zh;q=0.9",
      Cookie: cookie,
    };
    let d = null;
    const viewResp = await fetchWithTimeout(`https://api.bilibili.com/x/web-interface/view?bvid=${bvid}`, {
      headers: biliHeaders,
    }, 7000);
    if (viewResp.ok) {
      const vj = await viewResp.json().catch(() => null);
      if (vj?.data?.aid) d = vj.data;
    }
    // 兜底：若 API 遇 412，直接从公开视频页 HTML 提取元数据与 aid
    if (!d) {
      const htmlResp = await fetchWithTimeout(`https://www.bilibili.com/video/${bvid}`, {
        headers: { "User-Agent": UA_DESKTOP, "Accept-Language": "zh-CN,zh;q=0.9", Cookie: cookie },
      }, 8000);
      if (htmlResp.ok) {
        const html = await htmlResp.text();
        const tm = html.match(/<meta[^>]+itemprop=["']name["'][^>]+content=["']([^"']+)["']/i) || html.match(/<title>([\s\S]*?)<\/title>/i);
        const dm = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i);
        const am = html.match(/"aid"\s*:\s*(\d{5,15})/);
        const om = html.match(/"owner"\s*:\s*\{[^}]*"name"\s*:\s*"([^"]+)"/);
        const im = html.match(/<meta[^>]+itemprop=["']image["'][^>]+content=["']([^"']+)["']/i);
        if (tm?.[1]) {
          d = {
            aid: am ? Number(am[1]) : 0,
            title: cleanText(tm[1].replace(/_哔哩哔哩_bilibili$/i, ""), 120),
            desc: cleanText(dm?.[1] || "", 1000),
            owner: { name: cleanText(om?.[1] || "UP主", 40) },
            pic: im?.[1] || "",
            duration: 0,
            stat: {},
          };
        }
      }
    }
    if (!d) return { ok: false, error: "B 站当前对该视频开启临时限流，请稍后再试或直接粘贴视频文案导入" };

    // 拉取前 30 条高赞评论，提炼观众真实痛点
    let comments = [];
    if (d.aid) {
      try {
        const repResp = await fetchWithTimeout(`https://api.bilibili.com/x/v2/reply?type=1&oid=${d.aid}&sort=2&ps=30&pn=1`, {
          headers: biliHeaders,
        }, 6000);
        if (repResp.ok) {
          const rj = await repResp.json();
          const replies = Array.isArray(rj?.data?.replies) ? rj.data.replies : [];
          comments = replies.slice(0, 30).map((r) => ({
            author: cleanText(r.member?.uname || "观众", 24),
            likes: Number(r.like || 0),
            text: cleanText(r.content?.message || "", 260),
          })).filter((c) => c.text.length >= 2);
        }
      } catch {}
    }

    return {
      ok: true,
      bvid,
      aid: d.aid || 0,
      title: cleanText(d.title, 120),
      author: cleanText(d.owner?.name || "", 40),
      cover: safeCoverUrl(d.pic),
      duration: fmtDur(d.duration),
      durationSec: Number(d.duration || 0),
      views: fmtCount(d.stat?.view),
      likes: fmtCount(d.stat?.like),
      favs: fmtCount(d.stat?.favorite),
      desc: cleanText(d.desc || "", 1200),
      url: `https://www.bilibili.com/video/${bvid}`,
      embedUrl: `https://player.bilibili.com/player.html?bvid=${bvid}&high_quality=1&autoplay=0`,
      comments,
    };
  } catch {
    return { ok: false, error: "连接 B 站读取视频详情超时，请稍后再试" };
  }
}

/* ==================== 3. 安全网页/公众号文章正文抓取 ==================== */

async function fetchPublicArticle(rawUrl) {
  const url = String(rawUrl || "").trim();
  if (isBlockedPublicUrl(url)) {
    return { ok: false, error: "仅支持抓取公开可访问的 https 网页或公众号文章链接" };
  }
  try {
    const resp = await fetchWithTimeout(url, {
      headers: {
        "User-Agent": UA_DESKTOP,
        Accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh;q=0.9",
      },
      redirect: "follow",
    }, 9000);
    if (!resp.ok) return { ok: false, error: `文章抓取失败（HTTP ${resp.status}）` };
    if (resp.url && isBlockedPublicUrl(resp.url)) {
      return { ok: false, error: "目标跳转地址不在公开安全范围内，已拦截" };
    }
    const html = (await resp.text()).slice(0, 1500000);
    const titleMatch =
      html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
      html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) ||
      html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = cleanText(titleMatch?.[1] || "导入文章", 120);

    // 优先抽取公众号 js_content 或 <article>
    let bodyHtml = html;
    const wxMatch = html.match(/<div[^>]+id=["']js_content["'][^>]*>([\s\S]*?)<\/div>\s*<script/i);
    const artMatch = html.match(/<article[^>]*>([\s\S]*?)<\/article>/i);
    if (wxMatch) bodyHtml = wxMatch[1];
    else if (artMatch) bodyHtml = artMatch[1];

    const stripped = bodyHtml
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
      .replace(/<\/(p|div|li|h1|h2|h3|h4|blockquote|br|tr)>/gi, "\n")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, " ");

    const lines = stripped
      .split(/\n+/)
      .map((l) => cleanText(l, 500))
      .filter((l) => l.length >= 6);
    const content = lines.join("\n").slice(0, 12000);
    if (content.length < 20) {
      return { ok: false, error: "未能提取到有效正文（该网站可能需要登录或开启了反爬），建议直接复制全文粘贴导入" };
    }
    return {
      ok: true,
      title,
      url,
      charCount: content.length,
      excerpt: content.slice(0, 260),
      content,
    };
  } catch {
    return { ok: false, error: "抓取文章超时或被对方站点限制，建议直接复制全文粘贴到导入框" };
  }
}

/* ==================== 4. 老板核心写稿与分镜导演秘方（云端保护不外露） ==================== */

function buildProtectedRecipe({ kind, track = "edu", styleName = "", genre = "ai_gf", segCount = 6, segSec = 5, vipActive = false }) {
  const safeCount = Math.max(3, Math.min(24, Number(segCount) || 6));
  const safeSec = Math.max(4, Math.min(12, Number(segSec) || 5));

  if (kind === "framework") {
    return {
      ok: true,
      systemPrompt: [
        "你是硅基野人金牌短视频总编，擅长用极简大白话把干货和新闻写成高完播、高收藏的口播爆款。",
        "严格要求：1) 禁止以「大家好/哈喽/今天我们来分享」等废话开场，第1句必须3秒抛反常识结论或具体数字痛点；",
        "2) 全文口语化、短句有力、去掉AI翻译腔和鸡汤套话，每句话12~26字方便朗读和打花字；",
        `3) 适配赛道：${track === "news" ? "深度新闻/科技财经快评（事实→冲击→对普通人的直接影响）" : "高留存知识干货/实操方法（痛点→3步照搬动作→避坑提醒）"}；`,
        styleName ? `4) 匹配画面风格「${cleanText(styleName, 40)}」的节奏和气口；` : "",
        '5) 严格输出合法 JSON（不要 Markdown 代码块）：{"title":"高点击标题(18字内)","hook":"前3秒强钩子口播","body":"分条主体口播(用换行隔开，每行1个独立镜头)","outro":"自然互动收尾CTA","tags":["#标签1","#标签2","#标签3"],"coverMain":"封面主大字(8字内)","coverSub":"封面副标题(14字内)"}。',
      ].filter(Boolean).join("\n"),
    };
  }

  if (kind === "storyboard") {
    return {
      ok: true,
      systemPrompt: [
        "你是顶级短视频分镜导演，请把用户口播稿拆成可直接逐帧渲染的高留存分镜表。",
        `目标拆为约 ${safeCount} 个镜头，视觉风格：${cleanText(styleName || "现代科普", 40)}。`,
        "每镜必须指定最合适的版式 kind：opener(开场大字钩子) / number(放大核心数字) / compare(前后对比双栏) / steps(步骤清单) / quote(高能金句) / points(要点宫格) / cta(结尾行动引导)。",
        "禁止连续两镜使用相同版式，保证视觉节拍丰富、绝不沦为纯白PPT！",
        '严格输出纯 JSON 数组：[{"kind":"opener","tag":"4字角标","headline":"镜头大标题(12字内)","say":"本镜口播原文","highlight":"画面核心数字或关键词(8字内)","bullets":["要点1","要点2"],"left":"对比左项","right":"对比右项"}]。',
      ].join("\n"),
    };
  }

  if (kind === "repurpose") {
    return {
      ok: true,
      systemPrompt: [
        "你是全平台一鱼多吃内容操盘手，请根据这条视频口播稿，一次生成 3 套可直接发布的图文成品：",
        "1) 小红书爆款图文笔记（强情绪标题 + 清晰分点干货 + 收藏引导 + 5个精准标签）；",
        "2) 微信公众号深度长文（完整叙事结构 + 3个小标题 + 可落地的实操清单 + 金句结尾）；",
        "3) 置顶评论区互动神回复 3 条（引发观众争论或主动留资/关注）。",
        '严格输出合法 JSON：{"xhsTitle":"","xhsBody":"","xhsTags":[],"wxTitle":"","wxBody":"","topComments":["","",""]}。',
      ].join("\n"),
    };
  }

  if (kind === "analyze_comments") {
    return {
      ok: true,
      systemPrompt: [
        "你是短视频爆款选题雷达分析师，请从这批真实观众高赞评论中挖出最值钱的 3 个选题切入点。",
        '严格输出合法 JSON：{"painPoints":["观众最大痛点1","痛点2","痛点3"],"hotAngles":[{"title":"直接能拍的爆款标题","hook":"前3秒开场白","why":"为什么会爆"}],"summary":"一句话总判断"}。',
      ].join("\n"),
    };
  }

  if (kind === "drama_script") {
    if (!vipActive) {
      return { ok: false, vipRequired: true, error: "真人短剧导演编剧秘方为 VIP 专享，开通三端通用会员后即可解锁" };
    }
    const genreDesc = {
      ai_gf: "现代科幻/AI女友情感反转短剧（暖光书房vs冷蓝雨夜，电影大近景浅景深）",
      ancient: "古装国风悬疑/信物反转短剧（暖黄灯笼vs青黛烟雨，严禁现代物品）",
      fruit: "高山果园农产品亲情反转带货短剧（前冲突→进果园→手剥爆汁特写→产地直发挂车）",
      guochao: "老厂国货硬气反转带货短剧（撕合同强钩子→车间实料→细节微距实测→工厂价下单）",
      alien: "外星观察员硬核知识科普短剧（科幻轨道舱全息台，幽默拆穿地球人误区）",
    }[genre] || "电影级真人反转短剧";

    return {
      ok: true,
      systemPrompt: [
        `你是硅基野人金牌 AI 真人短剧导演（专属题材：${genreDesc}）。`,
        `请按严格电影分镜标准创作 ${safeCount} 镜短剧脚本（每镜约 ${safeSec} 秒）：`,
        "核心铁律：1) 第1镜必须是强冲突钩子（suggestedTier=max）；中间安排1个情绪呼吸环境空镜（slotMask=['broll']，audioMode='silent'，dialogue=''，suggestedTier='free'）；高潮反转镜设为 max；其余主线对白设为 mid；",
        "2) 按镜精确分配出场人物/商品槽位 slotMask（从 lead / partner / product / broll 中选，纯冲突镜绝不乱塞商品图！）；",
        "3) 每镜台词控制在 14~22 个中文字（保证 5 秒内清晰说完不截尾字），画面描述具体到光线、景别、微表情和动作，1~2人近景特写防蜡像感。",
        '严格输出合法 JSON：{"title":"短剧剧名","publishCopy":"抖音发布文案含话题","shots":[{"role":"镜头作用","shotType":"景别构图","slotMask":["lead"],"visualDesc":"画面具体动作与光影描述","dialogue":"中文台词(空镜留空)","audioMode":"dialogue或silent","suggestedTier":"max或mid或free"}]}。',
      ].join("\n"),
    };
  }

  return { ok: false, error: "未知配方类型" };
}

/* ==================== 主入口 ==================== */

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const action = String(url.searchParams.get("action") || "").trim();
  if (action === "hotnews") return json(await fetchLiveHotNews());
  if (action === "bili_popular") return json(await fetchBiliPopular());
  if (action === "bili_search") {
    return json(await fetchBiliSearch(url.searchParams.get("q") || "", url.searchParams.get("order") || "totalrank"));
  }
  return json({ ok: true, service: "guijiyeren-studio-web-hub", version: "3.5.13-web" });
}

export async function onRequestPost(context) {
  const { request, env } = context;
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "请求格式异常" }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) body = {};
  const action = String(body.action || "").trim();

  if (action === "hotnews") {
    return json(await fetchLiveHotNews());
  }

  if (action === "bili_popular") {
    return json(await fetchBiliPopular());
  }

  if (action === "bili_search") {
    return json(await fetchBiliSearch(body.keyword || body.q || "", body.order || "totalrank"));
  }

  if (action === "bili_detail") {
    return json(await fetchBiliDetailAndComments(body.url || body.bvid || ""));
  }

  if (action === "fetch_article") {
    return json(await fetchPublicArticle(body.url || ""));
  }

  if (action === "director_recipe") {
    const auth = await resolveAuthAndVip(request, body, env);
    const kind = String(body.kind || "framework").trim();
    if (kind === "drama_script" && !auth.vipActive) {
      return json({ ok: false, vipRequired: true, error: "VIP 真人短剧导演编剧仅限三端通用 VIP 会员使用，请先登录或开通会员" }, 403);
    }
    return json(buildProtectedRecipe({
      kind,
      track: body.track,
      styleName: body.styleName,
      genre: body.genre,
      segCount: body.segCount,
      segSec: body.segSec,
      vipActive: auth.vipActive,
    }));
  }

  if (action === "proxy_llm") {
    const endpoint = String(body.endpoint || "").trim();
    const apiKey = String(body.apiKey || "").trim();
    const payload = body.payload;
    if (!endpoint || !apiKey || !payload || typeof payload !== "object") {
      return json({ ok: false, error: "缺少必要的大模型调用参数" }, 400);
    }
    let parsed;
    try {
      parsed = new URL(endpoint);
    } catch {
      return json({ ok: false, error: "模型接口地址格式不正确" }, 400);
    }
    if (parsed.protocol !== "https:" || !ALLOWED_LLM_HOSTS.has(parsed.hostname.toLowerCase())) {
      return json({ ok: false, error: "该中转接口仅放行官方白名单大模型地址" }, 403);
    }
    try {
      const up = await fetchWithTimeout(parsed.href, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(payload),
      }, 45000);
      const txt = await up.text();
      return new Response(txt, {
        status: up.status,
        headers: {
          "Content-Type": up.headers.get("content-type") || "application/json; charset=utf-8",
          "Cache-Control": "no-store",
        },
      });
    } catch {
      return json({ ok: false, error: "连接大模型接口超时，请核对网络或模型地址后重试" }, 502);
    }
  }

  if (action === "calendar_get" || action === "calendar_save") {
    const auth = await resolveAuthAndVip(request, body, env);
    if (!auth.loggedIn || !auth.tok?.uid) {
      return json({ ok: false, error: "请先用手机号登录后同步每日出片日历" }, 401);
    }
    const kv = resolveKv(env);
    if (!kv) return json({ ok: true, items: [], localOnly: true });
    const calKey = `studio_cal_${auth.tok.uid}`;
    if (action === "calendar_get") {
      const data = await kvGetJson(kv, calKey);
      return json({ ok: true, items: Array.isArray(data?.items) ? data.items : [], updatedAt: data?.updatedAt || null });
    }
    const rawItems = Array.isArray(body.items) ? body.items.slice(0, 180) : [];
    const safeItems = rawItems.map((x) => ({
      id: cleanText(x?.id || "", 40),
      date: /^\d{4}-\d{2}-\d{2}$/.test(String(x?.date || "")) ? String(x.date) : "",
      title: cleanText(x?.title || "", 80),
      track: x?.track === "news" ? "news" : (x?.track === "drama" ? "drama" : "edu"),
      status: ["planned", "draft", "done"].includes(x?.status) ? x.status : "planned",
      note: cleanText(x?.note || "", 160),
    })).filter((x) => x.id && x.date && x.title);
    await kv.put(calKey, JSON.stringify({ items: safeItems, updatedAt: new Date().toISOString() }));
    return json({ ok: true, count: safeItems.length });
  }

  return json({ ok: false, error: "不支持的操作类型" }, 400);
}
