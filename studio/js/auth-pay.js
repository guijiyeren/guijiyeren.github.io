/* 硅基野人自媒体全自动系统 · 线上旗舰版 V3.5.13-Web
 * 100% 真打通现有官网云端接口：
 *   - /api/studio/auth    : 图形防刷码 + 阿里云【恒创联众】短信验证码注册/登录 + 云端 VIP 同步 + 退出释放名额
 *   - /api/studio/pay     : 动态套餐读取 + 支付宝官方 Vibe Pay 网页收银台 + 蓝兔扫码 + 实时查单到账 + 310+页官网加密总仓授权码
 *   - /api/studio/web-hub : 真实热榜 + B站爆款/搜索/热评 + 公众号文章抓取 + 云端防盗核心秘方 + 日历同步
 */
window.StudioCloud = (function () {
  "use strict";

  const KEY_TOKEN = "gyr_studio_web_token_v1";
  const KEY_USER = "gyr_studio_web_user_v1";
  const KEY_DEVICE = "gyr_studio_web_device_v1";

  function getDeviceId() {
    let id = localStorage.getItem(KEY_DEVICE);
    if (id && /^WEB_[A-Za-z0-9]{16,32}$/.test(id)) return id;
    const rnd = new Uint8Array(12);
    crypto.getRandomValues(rnd);
    id = "WEB_" + Array.from(rnd).map((b) => b.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(KEY_DEVICE, id);
    return id;
  }

  function getDeviceName() {
    const ua = navigator.userAgent || "";
    const os = /iPhone|iPad/i.test(ua) ? "iOS" : (/Android/i.test(ua) ? "Android" : (/Mac/i.test(ua) ? "Mac" : "Windows"));
    const br = /Edg\//i.test(ua) ? "Edge" : (/Chrome\//i.test(ua) ? "Chrome" : (/Safari\//i.test(ua) ? "Safari" : "Browser"));
    return `网页端 · ${os} ${br}`;
  }

  function getToken() {
    return localStorage.getItem(KEY_TOKEN) || sessionStorage.getItem(KEY_TOKEN) || "";
  }

  function setSession(token, user, remember = true) {
    if (token) {
      if (remember) {
        localStorage.setItem(KEY_TOKEN, token);
        sessionStorage.removeItem(KEY_TOKEN);
      } else {
        sessionStorage.setItem(KEY_TOKEN, token);
        localStorage.removeItem(KEY_TOKEN);
      }
    }
    if (user) {
      localStorage.setItem(KEY_USER, JSON.stringify(user));
    }
  }

  function clearSession() {
    localStorage.removeItem(KEY_TOKEN);
    sessionStorage.removeItem(KEY_TOKEN);
    localStorage.removeItem(KEY_USER);
  }

  function getCachedUser() {
    try {
      const raw = localStorage.getItem(KEY_USER);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  async function postJson(url, payload, withAuth = false) {
    const headers = { "Content-Type": "application/json" };
    if (withAuth) {
      const tok = getToken();
      if (tok) headers.Authorization = `Bearer ${tok}`;
    }
    const resp = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(payload || {}),
      cache: "no-store",
    });
    const text = await resp.text();
    let data = {};
    try { data = JSON.parse(text); } catch {}
    return { status: resp.status, ok: resp.ok && data.ok !== false, data };
  }

  /* ==================== 手机号短信登录与账号同步 ==================== */

  async function getChallenge() {
    const r = await postJson("/api/studio/auth", { action: "challenge" });
    return r.data;
  }

  async function sendSmsCode({ phone, challengeToken, captchaAnswer, agreeTerms = true }) {
    const r = await postJson("/api/studio/auth", {
      action: "send_code",
      phone,
      deviceId: getDeviceId(),
      challengeToken,
      captchaAnswer,
      agreeTerms: Boolean(agreeTerms),
    });
    return r.data;
  }

  async function verifyLogin({ phone, code, remember = true, agreeTerms = true }) {
    const rhBound = Boolean(window.StudioDB?.getApiConfig?.().rhKey);
    const r = await postJson("/api/studio/auth", {
      action: "verify_login",
      phone,
      code,
      deviceId: getDeviceId(),
      deviceName: getDeviceName(),
      appVersion: window.StudioConfig.APP_VERSION,
      remember,
      agreeTerms: Boolean(agreeTerms),
      rhBound,
    });
    if (r.data?.ok && r.data.sessionToken && r.data.user) {
      setSession(r.data.sessionToken, r.data.user, remember);
    }
    return r.data;
  }

  async function syncMe() {
    const tok = getToken();
    if (!tok) return { ok: false, loggedOut: true };
    const rhBound = Boolean(window.StudioDB?.getApiConfig?.().rhKey);
    try {
      const r = await postJson("/api/studio/auth", {
        action: "me",
        appVersion: window.StudioConfig.APP_VERSION,
        rhBound,
      }, true);
      if (r.data?.kicked) {
        clearSession();
        return r.data;
      }
      if (r.data?.ok && r.data.user) {
        localStorage.setItem(KEY_USER, JSON.stringify(r.data.user));
      }
      return r.data;
    } catch {
      return { ok: false, transientError: true, error: "网络波动，暂使用本地缓存态" };
    }
  }

  async function logout() {
    const tok = getToken();
    if (tok) {
      try {
        await postJson("/api/studio/auth", { action: "logout" }, true);
      } catch {}
    }
    clearSession();
    return { ok: true };
  }

  /* ==================== VIP 收银台（支付宝 Vibe Pay + 蓝兔 + 官网加密总仓授权码） ==================== */

  async function getPayPlans() {
    const resp = await fetch("/api/studio/pay", { cache: "no-store" });
    return await resp.json().catch(() => ({ ok: false, error: "读取套餐失败" }));
  }

  async function createOrder({ planId, channel = "alipay", expectedPriceCny, expectedDays, wechatId = "" }) {
    const r = await postJson("/api/studio/pay", {
      action: "create_order",
      planId,
      channel,
      expectedPriceCny,
      expectedDays,
      wechatId,
      webOrigin: location.origin,
    }, true);
    return r.data;
  }

  async function queryOrder(orderId) {
    const r = await postJson("/api/studio/pay", {
      action: "query_order",
      orderId,
    }, true);
    return r.data;
  }

  async function getMyWikiPass() {
    const r = await postJson("/api/studio/pay", {
      action: "my_wiki_pass",
    }, true);
    return r.data;
  }

  /* ==================== 云端枢纽（实时热榜 / B站 / 文章抓取 / 秘方 / 日历） ==================== */

  async function fetchHotNews() {
    try {
      const r = await postJson("/api/studio/web-hub", { action: "hotnews" });
      if (r.data?.ok && Array.isArray(r.data.items) && r.data.items.length) return r.data;
    } catch {}
    return { ok: false, items: [] };
  }

  async function fetchBiliPopular() {
    try {
      const r = await postJson("/api/studio/web-hub", { action: "bili_popular" });
      if (r.data?.ok && Array.isArray(r.data.items) && r.data.items.length) return r.data;
    } catch {}
    return { ok: false, items: [] };
  }

  async function searchBili(keyword, order = "totalrank") {
    const r = await postJson("/api/studio/web-hub", { action: "bili_search", keyword, order });
    return r.data;
  }

  async function fetchBiliDetail(urlOrBv) {
    const r = await postJson("/api/studio/web-hub", { action: "bili_detail", url: urlOrBv });
    return r.data;
  }

  async function fetchArticle(url) {
    const r = await postJson("/api/studio/web-hub", { action: "fetch_article", url });
    return r.data;
  }

  async function getDirectorRecipe(params) {
    const r = await postJson("/api/studio/web-hub", { action: "director_recipe", ...params }, true);
    return r.data;
  }

  async function proxyLlm(endpoint, apiKey, payload) {
    const resp = await fetch("/api/studio/web-hub", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "proxy_llm", endpoint, apiKey, payload }),
      cache: "no-store",
    });
    const text = await resp.text();
    let data = {};
    try { data = JSON.parse(text); } catch {}
    return { status: resp.status, ok: resp.ok, data, rawText: text };
  }

  async function getCloudCalendar() {
    if (!getToken()) return { ok: false, items: [] };
    try {
      const r = await postJson("/api/studio/web-hub", { action: "calendar_get" }, true);
      return r.data;
    } catch {
      return { ok: false, items: [] };
    }
  }

  async function saveCloudCalendar(items) {
    if (!getToken()) return { ok: false };
    try {
      const r = await postJson("/api/studio/web-hub", { action: "calendar_save", items }, true);
      return r.data;
    } catch {
      return { ok: false };
    }
  }

  return {
    getDeviceId,
    getDeviceName,
    getToken,
    getCachedUser,
    clearSession,
    getChallenge,
    sendSmsCode,
    verifyLogin,
    syncMe,
    logout,
    getPayPlans,
    createOrder,
    queryOrder,
    getMyWikiPass,
    fetchHotNews,
    fetchBiliPopular,
    searchBili,
    fetchBiliDetail,
    fetchArticle,
    getDirectorRecipe,
    proxyLlm,
    getCloudCalendar,
    saveCloudCalendar,
  };
})();
