/* 硅基野人自媒体全自动系统 · 线上旗舰版 V3.5.13-Web
 * 外部 AI 全直连引擎（所有 API Key 均仅保存在用户浏览器，不上传老板服务器）：
 *   1. 6+ 主流写稿大模型直连（DeepSeek / 通义千问 / 豆包 / Kimi / 硅基流动 / 自定义 OpenAI 兼容 + 智谱同源透明兜底）
 *   2. RunningHub 完整浏览器直连客户端：
 *      - 0扣费实时查人民币钱包余额 & 密钥类型校验 (/uc/openapi/accountStatus)
 *      - 0扣费实时官方报价 (/openapi/v2/price-preview/*)
 *      - 二进制上传参考定妆照/商品实物图 (/openapi/v2/media/upload/binary，带会话缓存)
 *      - 即梦 5.5 文生图定妆 / 锁脸图生图（全剧连戏不换脸）
 *      - 金鱼 MiniMax H3 A/B/C 三档原声图生视频（含确认0元0币失败切官方 H3 兜底与钱包余额硬闸门）
 *      - 阿里万相 3.0 (480P / 720P) & RH Upscale 4K 高清放大
 *   3. 语音合成支持（用户自定义 OpenAI 兼容 TTS 直出 MP3 + 浏览器中文语音免费兜底）
 */
window.StudioAI = (function () {
  "use strict";

  const RH_BASE = "https://www.runninghub.cn";
  const RH_PROFILES = {
    "text-to-image": { name: "即梦 5.5 文生图定妆(2K)", route: "/seedream-v5.5/text-to-image", refCny: 0.23 },
    "image-to-image": { name: "即梦 5.5 锁脸图生图(2K)", route: "/seedream-v5.5/image-to-image", refCny: 0.28 },
    "jinyu-h3": { name: "金鱼 MiniMax H3 原声主力", route: "/run/ai-app/2110357037929558018", refCny: 0.63 },
    "h3-max-turbo": { name: "官方 MiniMax H3 兜底", route: "/minimax/h3-max-turbo/image-to-video", refCny: 1.10 },
    "image-to-video-480p": { name: "阿里万相 3.0 (480P)", route: "/alibaba/wan-3.0/image-to-video", refCny: 1.05 },
    "image-to-video-720p": { name: "阿里万相 3.0 (720P原声)", route: "/alibaba/wan-3.0/image-to-video", refCny: 2.10 },
    "upscale-video": { name: "RH 4K 高清放大", route: "/rhart-video/rh-upscale/enhance-frame", refCny: 0.40 },
  };

  const JINYU_TIERS = {
    budget: { id: "budget", short: "A 省钱档", label: "A 省钱试样 (0.8MP/8步)", mp: "0.8", steps: "8", refCny: 0.33, ceil: 0.55 },
    mid: { id: "mid", short: "B 黄金主力", label: "B 黄金主力 (2K/10步·推荐)", mp: "2.0", steps: "10", refCny: 0.63, ceil: 0.95 },
    max: { id: "max", short: "C 电影顶配", label: "C 电影顶配 (2K/20步)", mp: "2.0", steps: "20", refCny: 0.95, ceil: 1.35 },
  };

  const JINYU_ASPECT = {
    "16x9": "16:9 (Widescreen)",
    "9x16": "9:16 (Portrait Widescreen)",
    "3x4": "3:4 (Portrait Standard)",
    "4x3": "4:3 (Standard)",
    "1x1": "1:1 (Square)",
  };

  const JINYU_BASE_NODES = [
    ["252", "aspect_ratio", "9:16 (Portrait Widescreen)"],
    ["252", "megapixels", "2.0"],
    ["261", "scheduler", "simple"],
    ["261", "steps", "10"],
    ["49", "image", "None"],
    ["50", "image", "None"],
    ["43", "image", "None"],
    ["19", "image", "None"],
    ["23", "image", "None"],
    ["48", "audio", "None"],
    ["14", "audio", "None"],
    ["15", "audio", "None"],
    ["27", "video", ""],
  ];
  const JINYU_EXTRA_NODES = ["49", "50", "43", "19", "23"];
  const _rhUploadCache = new Map();

  function maskKey(k) {
    const s = String(k || "").trim();
    if (!s) return "";
    if (s.length <= 8) return "****";
    return `${s.slice(0, 4)}***${s.slice(-4)}`;
  }

  /* ==================== 一、写稿大模型调用 ==================== */

  function resolveActiveLlm() {
    const cfg = window.StudioDB.getApiConfig();
    const id = cfg.activeProvider || "deepseek";
    const meta = window.StudioConfig.LLM_PROVIDERS.find((p) => p.id === id) || window.StudioConfig.LLM_PROVIDERS[0];
    const saved = (cfg.providers && cfg.providers[id]) || {};
    return {
      id,
      name: meta.name,
      endpoint: (saved.endpoint || meta.endpoint || "").trim(),
      model: (saved.model || meta.defaultModel || "").trim(),
      apiKey: (saved.apiKey || "").trim(),
      directCors: meta.directCors !== false,
      inPerM: meta.inPerM || 2.0,
      outPerM: meta.outPerM || 8.0,
    };
  }

  async function chatLlm({ systemPrompt = "", userPrompt = "", temperature = 0.7, maxTokens = 2200, override = null }) {
    const llm = override || resolveActiveLlm();
    if (!llm.apiKey) throw new Error(`尚未填入 ${llm.name} 的 API Key，请点左侧「AI 模型设置」填入你自己的密钥`);
    if (!llm.endpoint) throw new Error(`请先填写 ${llm.name} 的接口地址`);

    const messages = [];
    if (systemPrompt) messages.push({ role: "system", content: systemPrompt });
    messages.push({ role: "user", content: userPrompt });
    const payload = {
      model: llm.model,
      messages,
      temperature,
      max_tokens: maxTokens,
    };

    let data = null;
    let status = 0;

    if (llm.directCors) {
      try {
        const resp = await fetch(llm.endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${llm.apiKey}`,
          },
          body: JSON.stringify(payload),
        });
        status = resp.status;
        data = await resp.json().catch(() => ({}));
      } catch (e) {
        // 浏览器跨域受限时自动尝试官方白名单轻中转
        const pr = await window.StudioCloud.proxyLlm(llm.endpoint, llm.apiKey, payload);
        status = pr.status;
        data = pr.data;
      }
    } else {
      const pr = await window.StudioCloud.proxyLlm(llm.endpoint, llm.apiKey, payload);
      status = pr.status;
      data = pr.data;
    }

    if (status < 200 || status >= 300) {
      const msg = data?.error?.message || data?.error || data?.msg || `HTTP ${status}`;
      throw new Error(`${llm.name} 调用失败：${String(msg).slice(0, 120)}`);
    }

    const content = data?.choices?.[0]?.message?.content || "";
    if (!content) throw new Error(`${llm.name} 返回内容为空，请重试`);

    const inTok = Number(data?.usage?.prompt_tokens || Math.round((systemPrompt.length + userPrompt.length) * 0.8));
    const outTok = Number(data?.usage?.completion_tokens || Math.round(content.length * 0.9));
    const cny = (inTok / 1e6) * llm.inPerM + (outTok / 1e6) * llm.outPerM;
    window.StudioDB.recordUsage({ tokens: inTok + outTok, cny, count: 1 });

    return { content, inTok, outTok, cny, model: llm.model, provider: llm.name };
  }

  function extractJson(text, expectArray = false) {
    const cleaned = String(text || "").replace(/```json\s*/gi, "").replace(/```/g, "").trim();
    const re = expectArray ? /\[[\s\S]*\]/ : /\{[\s\S]*\}/;
    const m = cleaned.match(re);
    if (!m) return null;
    try { return JSON.parse(m[0]); } catch { return null; }
  }

  async function testLlmProvider(override) {
    const r = await chatLlm({
      override,
      systemPrompt: "只需回复两个字：正常",
      userPrompt: "测试连接",
      maxTokens: 16,
      temperature: 0,
    });
    return { ok: true, reply: r.content.trim().slice(0, 30), model: r.model };
  }

  /* ==================== 二、RunningHub 完整浏览器直连 ==================== */

  function parseNonNeg(v) {
    if (typeof v === "number") return Number.isFinite(v) && v >= 0 ? v : null;
    if (typeof v === "string" && /^\d+(?:\.\d+)?$/.test(v.trim())) return Number(v.trim());
    return null;
  }

  async function rhPost(route, body, apiKey) {
    const k = String(apiKey || "").trim();
    if (!k || k.length < 10) throw new Error("请先填入 RunningHub「企业级-共享」API Key");
    const resp = await fetch(RH_BASE + route, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${k}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(body),
    });
    const data = await resp.json().catch(() => ({}));
    if (resp.status === 401 || resp.status === 403) {
      throw new Error("RunningHub 密钥无效或不是「企业级-共享」密钥，请核对后重试");
    }
    if (!resp.ok) {
      throw new Error(`RunningHub 接口返回 ${resp.status}${data?.errorMessage ? "：" + data.errorMessage : ""}`);
    }
    return data;
  }

  async function rhGetAccountStatus(apiKey) {
    const k = String(apiKey || "").trim();
    if (!k || k.length < 10) return { ok: false, error: "请输入有效的 RunningHub「企业级-共享」API Key" };
    try {
      const resp = await fetch(RH_BASE + "/uc/openapi/accountStatus", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ apikey: k }),
      });
      const j = await resp.json().catch(() => ({}));
      if (!resp.ok || (j.code !== 0 && j.code !== "0") || !j.data) {
        const code = Number(j.code ?? j.errorCode);
        if (code === 801 || code === 1014) {
          return { ok: false, wrongKeyType: true, error: "你粘贴的是「消费级/会员」密钥，拍短剧需要「企业级-共享」密钥（免开会员，钱包充几元即可按量拍片）。" };
        }
        return { ok: false, error: j.msg || j.errorMessage || `密钥校验失败（码 ${j.code || resp.status}）` };
      }
      const d = j.data;
      const apiType = String(d.apiType || "UNKNOWN").toUpperCase();
      const isConsumer = ["NORMAL", "CONSUMER", "FREE", "MEMBER"].includes(apiType);
      const isExclusive = ["EXCLUSIVE", "DEDICATED"].includes(apiType);
      const isShared = ["SHARED", "ENTERPRISE", "CORP", "ENTERPRISE_SHARED"].includes(apiType);
      if (isConsumer || isExclusive || !isShared) {
        return { ok: false, wrongKeyType: true, error: `检测到密钥类型为 ${apiType}，请切换到「企业级-共享」栏创建并复制共享密钥。` };
      }
      const remainMoney = parseNonNeg(d.remainMoney);
      const walletCny = remainMoney !== null ? Math.floor(remainMoney * 100 + 1e-9) / 100 : 0;
      return {
        ok: true,
        apiType,
        walletCny,
        remainCoins: parseNonNeg(d.remainCoins) || 0,
        remainPoint: parseNonNeg(d.remainPoint) || 0,
        currentTaskCounts: parseNonNeg(d.currentTaskCounts) || 0,
        checkedAt: new Date().toISOString(),
      };
    } catch (e) {
      return { ok: false, error: `无法连接 RunningHub 查余额：${e?.message || "网络异常"}` };
    }
  }

  async function rhQuoteLive(apiKey, profileId, payload) {
    const prof = RH_PROFILES[profileId];
    if (!prof) return { ok: false, error: "未知模型" };
    if (profileId === "jinyu-h3") return { ok: true, priceCny: prof.refCny, estimated: true };
    try {
      const res = await rhPost("/openapi/v2/price-preview" + prof.route, payload, apiKey);
      if (res.errorCode || res.estimatedPrice === undefined) {
        return { ok: false, error: `询价失败（码 ${res.errorCode || res.code || "未知"}）` };
      }
      const p = parseNonNeg(res.estimatedPrice);
      if (p === null) return { ok: false, error: "询价格式异常" };
      return { ok: true, priceCny: Number(p.toFixed(4)), live: true };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  }

  async function rhUploadBlob(apiKey, blob, filename = "input.png") {
    const k = String(apiKey || "").trim();
    const cacheKey = `${k.slice(-6)}_${blob.size}_${filename}`;
    const hit = _rhUploadCache.get(cacheKey);
    if (hit) return hit;

    const fd = new FormData();
    fd.append("file", blob, filename);
    const resp = await fetch(RH_BASE + "/openapi/v2/media/upload/binary", {
      method: "POST",
      headers: { Authorization: `Bearer ${k}` },
      body: fd,
    });
    const j = await resp.json().catch(() => ({}));
    const downloadUrl = j?.data?.download_url;
    const fileName = String(j?.data?.fileName || "").trim();
    if (j.code !== 0 || !downloadUrl) {
      throw new Error(`RunningHub 上传素材失败：${j.msg || resp.status}`);
    }
    const res = { downloadUrl, fileName };
    _rhUploadCache.set(cacheKey, res);
    return res;
  }

  async function rhPollTask(apiKey, taskId, { maxWaitMs = 300000, signal = null, onLog = () => {} } = {}) {
    const deadline = Date.now() + maxWaitMs;
    let step = 0;
    while (Date.now() < deadline) {
      if (signal?.aborted) throw new Error("已取消");
      await new Promise((r) => setTimeout(r, step < 3 ? 2500 : 4500));
      step++;
      if (signal?.aborted) throw new Error("已取消");
      const st = await rhPost("/openapi/v2/query", { taskId }, apiKey);
      const status = String(st.status || "").toUpperCase();
      const u = st.usage || {};
      const m1 = parseNonNeg(u.consumeMoney);
      const m2 = parseNonNeg(u.thirdPartyConsumeMoney);
      const coins = parseNonNeg(u.consumeCoins);
      const actualCny = (m1 !== null || m2 !== null) ? Number(((m1 || 0) + (m2 || 0)).toFixed(4)) : null;
      const exactZero = m1 === 0 && m2 === 0 && coins === 0;

      if (status === "SUCCESS") {
        const results = Array.isArray(st.results) ? st.results : [];
        if (actualCny !== null) window.StudioDB.recordUsage({ cny: actualCny, count: 1 });
        return { ok: true, results, actualCny, consumeCoins: coins || 0 };
      }
      if (status === "FAILED" || status === "ERROR" || status === "CANCELLED") {
        return {
          ok: false,
          status,
          errorCode: String(st.errorCode || status),
          errorMessage: `云端任务失败（${st.errorCode || status}）`,
          actualCny,
          confirmedZeroCharge: status !== "CANCELLED" && exactZero,
        };
      }
      if (step % 3 === 0) onLog(`云端渲染排队中（任务 ${taskId.slice(-6)} · 第 ${step} 次查询）…`);
    }
    throw new Error(`任务 ${taskId} 等待超时，已停止重试防止重复扣费`);
  }

  function buildDramaPrompt({ title = "", say = "", genre = "ai_gf", shotType = "", visualDesc = "", roleNotes = "", isCast = false, castRole = "lead", isVideo = false, nativeAudio = true }) {
    const gMap = {
      ancient: "Chinese prestige period drama 35mm film still, warm amber lantern light contrasting cool misty courtyard twilight, authentic Tang/Song Hanfu, zero modern objects",
      ai_gf: "ARRI 35mm modern sci-fi romance film still, warm amber bedside lamp vs cool nocturnal blue window light, subtle minimalist silver ear-cuff with faint blue micro-LED",
      fruit: "Grounded Chinese rural family cinema still, golden morning mountain orchard sunlight vs warm home kitchen, real hands & juicy fresh fruit texture",
      guochao: "High-contrast Chinese commercial cinema drama still, crisp daylight textile workshop & warm family lighting, authentic tactile fabric detail",
      alien: "Cinematic sci-fi knowledge studio film still, orbital observation deck overlooking glowing blue Earth horizon, friendly silver-skinned alien science narrator in sleek cream suit with golden holographic model",
    };
    const style = gMap[genre] || gMap.ai_gf;
    const anti = "真实35mm胶片自然肤质毛孔与发丝光影，85mm浅景深，绝无蜡像感，严禁出现任何文字、字幕或水印";
    if (isCast) {
      const hint = castRole === "partner" ? "温婉清澈搭档半身定妆照" : "电影感主角半身定妆照";
      return `${style}，${title ? `《${title}》` : ""}${hint}，全新原创自然演员面孔，正脸微侧闭嘴微笑，手不遮脸，${anti}`;
    }
    if (isVideo) {
      const speech = nativeAudio && say
        ? `，0.4秒起仅当前说话人自然说出中文台词「${say}」，4.3秒前从容说完，其余人物保持静默倾听，口型精准贴合`
        : "，全程静默自然微表情，无对白";
      return `${style}，${roleNotes ? roleNotes + "，" : ""}${visualDesc || title}，${shotType || "近景特写"}${speech}，24fps电影级平稳微推，严禁生成任何字幕文字`;
    }
    return `${style}，${roleNotes ? roleNotes + "，" : ""}${visualDesc || say || title}，${shotType || "电影大近景特写"}，首帧自然闭嘴、手不遮脸，${anti}`;
  }

  async function rhGenerateImage(apiKey, { prompt, aspect = "9x16", refUrls = [], walletCny = null, signal = null, onLog = () => {} }) {
    const isLand = aspect === "16x9";
    const useLock = Array.isArray(refUrls) && refUrls.length > 0;
    const profId = useLock ? "image-to-image" : "text-to-image";
    const payload = {
      prompt: String(prompt || "").slice(0, 800),
      ...(useLock ? { imageUrls: refUrls.slice(0, 6) } : {}),
      width: isLand ? 2048 : 1152,
      height: isLand ? 1152 : 2048,
      resolution: "2K",
      outputFormat: "png",
      watermark: "false",
      background: "auto",
    };
    const q = await rhQuoteLive(apiKey, profId, payload);
    if (!q.ok) throw new Error(q.error);
    if (walletCny !== null && q.priceCny > walletCny + 1e-6) {
      throw new Error(`RunningHub 钱包余额不足（剩余 ¥${walletCny.toFixed(2)}，本次报价 ¥${q.priceCny.toFixed(2)}），已拦截未扣费`);
    }
    onLog(`提交 ${RH_PROFILES[profId].name}（实时报价 ¥${q.priceCny.toFixed(2)}）…`);
    const sub = await rhPost("/openapi/v2" + RH_PROFILES[profId].route, payload, apiKey);
    if (sub.errorCode || !sub.taskId) throw new Error(`生图提交失败（${sub.errorCode || "无任务号"}）`);
    const done = await rhPollTask(apiKey, sub.taskId, { maxWaitMs: 150000, signal, onLog });
    if (!done.ok) throw new Error(done.errorMessage);
    const url = done.results.find((x) => /^https:\/\//i.test(String(x?.url || "")))?.url;
    if (!url) throw new Error("RunningHub 未返回图片地址");
    return { ok: true, url, taskId: sub.taskId, actualCny: done.actualCny ?? q.priceCny };
  }

  async function rhGenerateJinyuH3(apiKey, { prompt, firstFrameFileName, firstFrameUrl, lockRefFileNames = [], aspect = "9x16", duration = 5, tier = "mid", walletCny = null, signal = null, onLog = () => {} }) {
    const t = JINYU_TIERS[tier] || JINYU_TIERS.mid;
    const dur = Math.max(5, Math.min(10, Number(duration) || 5));
    const est = Number((t.refCny * (dur / 5)).toFixed(2));
    if (walletCny !== null && est > walletCny + 1e-6) {
      throw new Error(`RunningHub 钱包余额不足（剩余 ¥${walletCny.toFixed(2)}，本镜预估 ¥${est.toFixed(2)}），已拦截未扣费`);
    }

    const overrides = new Map([
      ["252:aspect_ratio", JINYU_ASPECT[aspect] || JINYU_ASPECT["9x16"]],
      ["252:megapixels", t.mp],
      ["261:steps", t.steps],
    ]);
    lockRefFileNames.slice(0, JINYU_EXTRA_NODES.length).forEach((fn, i) => {
      if (fn) overrides.set(`${JINYU_EXTRA_NODES[i]}:image`, fn);
    });
    const nodeInfoList = JINYU_BASE_NODES.map(([nodeId, fieldName, defVal]) => ({
      nodeId,
      fieldName,
      fieldValue: overrides.has(`${nodeId}:${fieldName}`) ? overrides.get(`${nodeId}:${fieldName}`) : defVal,
    }));
    nodeInfoList.push(
      { nodeId: "259", fieldName: "value", fieldValue: String(dur) },
      { nodeId: "51", fieldName: "image", fieldValue: firstFrameFileName },
      { nodeId: "263", fieldName: "text", fieldValue: String(prompt || "").slice(0, 1800) }
    );

    onLog(`提交金鱼 H3（${t.short} · ${dur}秒 · 预估 ¥${est.toFixed(2)}）…`);
    const sub = await rhPost("/openapi/v2" + RH_PROFILES["jinyu-h3"].route, {
      nodeInfoList,
      instanceType: "plus",
      usePersonalQueue: "false",
    }, apiKey);
    if (sub.errorCode || !sub.taskId) throw new Error(`金鱼 H3 提交被拒（码 ${sub.errorCode || "无任务号"}）`);
    const done = await rhPollTask(apiKey, sub.taskId, { maxWaitMs: 360000, signal, onLog });

    if (done.ok) {
      const url = done.results.find((x) => /\.(mp4|mov)/i.test(String(x?.url || "")))?.url
        || done.results.find((x) => /^https:\/\//i.test(String(x?.url || "")))?.url;
      if (!url) throw new Error("金鱼 H3 未返回视频地址");
      return { ok: true, url, taskId: sub.taskId, actualCny: done.actualCny ?? est, hasNativeAudio: true, model: `jinyu-h3-${t.id}` };
    }

    // 仅在明确失败且确认 0 元 0 币时切官方 H3 兜底
    if (done.confirmedZeroCharge && firstFrameUrl) {
      onLog("金鱼通道未扣费失败，自动切官方 MiniMax H3 兜底…");
      const fbPayload = { prompt: String(prompt || "").slice(0, 1200), firstFrameUrl, resolution: "480P", duration: dur === 10 ? 10 : 5 };
      const fbSub = await rhPost("/openapi/v2" + RH_PROFILES["h3-max-turbo"].route, fbPayload, apiKey);
      if (fbSub.taskId) {
        const fbDone = await rhPollTask(apiKey, fbSub.taskId, { maxWaitMs: 360000, signal, onLog });
        if (fbDone.ok) {
          const fbUrl = fbDone.results.find((x) => /^https:\/\//i.test(String(x?.url || "")))?.url;
          if (fbUrl) return { ok: true, url: fbUrl, taskId: fbSub.taskId, actualCny: fbDone.actualCny ?? 1.1, hasNativeAudio: false, model: "h3-max-turbo" };
        }
      }
    }
    throw new Error(done.errorMessage);
  }

  async function rhUpscale4K(apiKey, { videoUrl, walletCny = null, signal = null, onLog = () => {} }) {
    const payload = { fileUrl: videoUrl, model: "max", resolution: "4k", outputFps: "1x" };
    const q = await rhQuoteLive(apiKey, "upscale-video", payload);
    if (!q.ok) throw new Error(q.error);
    if (walletCny !== null && q.priceCny > walletCny + 1e-6) {
      throw new Error(`钱包余额不足（剩 ¥${walletCny.toFixed(2)}，4K 放大报价 ¥${q.priceCny.toFixed(2)}）`);
    }
    onLog(`提交 RH 4K 高清放大（实时报价 ¥${q.priceCny.toFixed(2)}）…`);
    const sub = await rhPost("/openapi/v2" + RH_PROFILES["upscale-video"].route, payload, apiKey);
    if (sub.errorCode || !sub.taskId) throw new Error(`4K 放大提交失败（${sub.errorCode || "未知"}）`);
    const done = await rhPollTask(apiKey, sub.taskId, { maxWaitMs: 360000, signal, onLog });
    if (!done.ok) throw new Error(done.errorMessage);
    const url = done.results.find((x) => /^https:\/\//i.test(String(x?.url || "")))?.url;
    if (!url) throw new Error("未返回 4K 视频地址");
    return { ok: true, url, taskId: sub.taskId, actualCny: done.actualCny ?? q.priceCny };
  }

  // 三档黄金混配精算器（与桌面版 V3.5.13 完全同步）
  function planDramaBudget({ shots = [], mode = "smart_mix", hasLeadRef = false, segSec = 5 }) {
    const durRatio = Math.max(5, Math.min(10, Number(segSec) || 5)) / 5;
    const castCny = hasLeadRef ? 0 : 0.23;
    const imgUnit = 0.28;
    let imgTotal = 0, vidTotal = 0;
    const planned = shots.map((sh, i) => {
      let tier = sh.tier || (mode === "smart_mix" ? (sh.suggestedTier || (i === 0 ? "max" : "mid")) : mode);
      if (sh.slotMask?.includes("broll") && mode === "smart_mix") tier = "free";
      const imgCny = tier === "free" ? 0 : imgUnit;
      const vidCny = tier === "free" ? 0
        : tier === "budget" ? Number((0.33 * durRatio).toFixed(2))
        : tier === "max" ? Number((0.95 * durRatio).toFixed(2))
        : Number((0.63 * durRatio).toFixed(2));
      imgTotal += imgCny;
      vidTotal += vidCny;
      return { ...sh, tier, imgCny, vidCny, totalCny: Number((imgCny + vidCny).toFixed(2)) };
    });
    const grandTotal = Number((castCny + imgTotal + vidTotal).toFixed(2));
    const fullMax = Number((castCny + shots.length * (imgUnit + 0.95 * durRatio)).toFixed(2));
    const saved = Math.max(0, Number((fullMax - grandTotal).toFixed(2)));
    return {
      castCny,
      imgTotal: Number(imgTotal.toFixed(2)),
      vidTotal: Number(vidTotal.toFixed(2)),
      grandTotal,
      saved,
      savedPct: fullMax > 0 ? Math.round((saved / fullMax) * 100) : 0,
      shots: planned,
    };
  }

  /* ==================== 三、可选用户自带 TTS 语音合成（OpenAI/硅基流动兼容直出 MP3） ==================== */
  async function synthesizeUserTts(text) {
    const cfg = window.StudioDB.getApiConfig();
    if (cfg.ttsMode !== "openai_compat" || !cfg.ttsEndpoint || !cfg.ttsKey) return null;
    try {
      const resp = await fetch(cfg.ttsEndpoint.trim(), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${cfg.ttsKey.trim()}`,
        },
        body: JSON.stringify({
          model: cfg.ttsModel || "FunAudioLLM/CosyVoice2-0.5B",
          input: String(text || "").trim(),
          voice: cfg.ttsVoice || "FunAudioLLM/CosyVoice2-0.5B:alex",
          response_format: "mp3",
        }),
      });
      if (!resp.ok) return null;
      return await resp.blob();
    } catch {
      return null;
    }
  }

  return {
    RH_PROFILES,
    JINYU_TIERS,
    maskKey,
    resolveActiveLlm,
    chatLlm,
    extractJson,
    testLlmProvider,
    rhGetAccountStatus,
    rhQuoteLive,
    rhUploadBlob,
    rhPollTask,
    buildDramaPrompt,
    rhGenerateImage,
    rhGenerateJinyuH3,
    rhUpscale4K,
    planDramaBudget,
    synthesizeUserTts,
  };
})();
