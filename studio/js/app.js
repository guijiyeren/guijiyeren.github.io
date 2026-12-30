/* 硅基野人自媒体全自动系统 · 线上旗舰版 V3.5.13-Web
 * 主应用控制器：7 大全打通视图（爆款选题 / 开始出片 / VIP 一句成片与日历 / 制作工厂 / 我的作品 / 视觉特效库 / 工具合集）
 */
window.StudioApp = (function () {
  "use strict";

  const { esc, toast, downloadDataUrl, downloadBlob } = window.StudioModals;

  const state = {
    view: "topics",
    topicTab: "综合精选",
    topicSearch: "",
    biliItems: [],
    dramaItems: [],
    newsItems: [],
    liveNewsLoaded: false,
    liveBiliLoaded: false,
    imports: [],
    factory: [],
    works: [],
    calendar: [],
    calMonthOffset: 0,
    user: null,
    // 开始出片状态
    create: {
      title: "AI 算力大跳水：普通人做自媒体成本暴跌 90%",
      track: "edu",
      aspect: "9x16",
      styleCode: "VS13",
      motionCode: "MC14",
      bgmId: "kb-01",
      subSkin: "gold",
      script: [
        "AI 算力大跳水，普通人做视频的成本直接暴跌 90%！",
        "过去拍一条高清短片动辄花几千元，现在用好工具一顿早餐钱就能跑通。",
        "第一，先从爆款选题库找准高流量切入点，绝不靠拍脑袋瞎猜。",
        "第二，用 AI 写成高留存口播稿，一键配齐 20 套差异化画风和动效。",
        "第三，成片一键转小红书图文和公众号长文，一条内容吃三份流量！",
        "点个收藏立刻动手试一条，评论区聊聊你最想做的赛道！",
      ].join("\n"),
      tags: ["#AI自媒体", "#一人公司", "#效率工具"],
      coverMain: "AI 成本暴跌 90%",
      coverSub: "普通人也能日更爆款",
      customImages: [],
      storyboard: [],
      playing: false,
      playTime: 0.6,
      exporting: false,
      editingFactoryId: "",
    },
    // VIP 一句成片状态
    vipTab: "drama", // drama | news | calendar
    drama: {
      genre: "ai_gf",
      title: "深夜最笨的代码",
      aspect: "9x16",
      mode: "smart_mix",
      segSec: 5,
      castFiles: { lead: null, partner: null, product: null },
      castPreviews: { lead: "", partner: "", product: "" },
      shots: [],
      logs: [],
      running: false,
      mergedBlob: null,
      mergedMime: "",
    },
    // 视觉库筛选
    visualTab: "style", // style | component | bgm
    playingBgmId: "",
    rafId: 0,
  };

  function isLoggedIn() {
    return Boolean(window.StudioCloud.getToken() && state.user);
  }

  function isVip() {
    return Boolean(isLoggedIn() && state.user?.vipActive);
  }

  function requireLogin(actionName, cb) {
    if (isLoggedIn()) return cb();
    toast(`「${actionName}」需手机号免费登录后使用（10 秒搞定，全量永久免费）`);
    window.StudioModals.openLoginModal(async (u) => {
      state.user = u;
      refreshChrome();
      await syncCloudCalendar();
      cb();
    });
  }

  function requireVip(actionName, cb) {
    if (!isLoggedIn()) {
      return requireLogin(actionName, () => requireVip(actionName, cb));
    }
    if (isVip()) return cb();
    toast(`「${actionName}」为三端通用 VIP 专享功能`);
    window.StudioModals.openVipPayModal((u) => {
      if (u) state.user = u;
      refreshChrome();
      if (isVip()) cb();
    });
  }

  /* ==================== 顶部与侧栏状态刷新 ==================== */
  function refreshChrome() {
    const u = state.user;
    const logged = isLoggedIn();
    const vip = isVip();
    const av = document.getElementById("sbUserAv");
    const nm = document.getElementById("sbUserName");
    const tr = document.getElementById("sbUserTier");
    const btnLogin = document.getElementById("btnTopLogin");
    const btnVip = document.getElementById("btnTopVip");

    if (logged) {
      av.textContent = (u.nickname || "会").slice(-2);
      nm.textContent = u.nickname || u.phoneMasked || "已登录用户";
      tr.textContent = vip
        ? `VIP 有效至 ${u.isPermanent ? "永久" : String(u.vipExpiresAt || "").slice(0, 10)}`
        : "免费注册版 · 创作流全解锁";
      tr.className = "user-tier" + (vip ? " vip-on" : "");
      btnLogin.textContent = u.phoneMasked || "个人中心";
      btnVip.textContent = vip ? "👑 VIP 权益" : "开通 VIP";
    } else {
      av.textContent = "访";
      nm.textContent = "未登录 · 访客试看";
      tr.textContent = "点此用手机号免费登录";
      tr.className = "user-tier";
      btnLogin.textContent = "手机号登录";
      btnVip.textContent = "开通 VIP";
    }

    const llm = window.StudioAI.resolveActiveLlm();
    document.getElementById("dotLlm").className = "dot" + (llm.apiKey ? " ok" : "");
    document.getElementById("txtLlm").textContent = llm.apiKey ? `${llm.name} 已连` : "填自己的写稿密钥";

    const cfg = window.StudioDB.getApiConfig();
    const hasRh = Boolean(cfg.rhKey);
    document.getElementById("dotRh").className = "dot" + (hasRh ? " vip" : "");
    document.getElementById("txtRh").textContent = hasRh
      ? `RunningHub ¥${Number(cfg.rhAccount?.walletCny ?? 0).toFixed(2)}`
      : "绑 RunningHub 密钥";

    document.getElementById("navFactoryCount").textContent = String(state.factory.length);
    document.getElementById("navWorksCount").textContent = String(state.works.length);

    document.querySelectorAll("#sidebarNav .nav-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.view === state.view);
    });
  }

  function applyTheme(theme) {
    const t = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", t);
    window.StudioDB.savePrefs({ theme: t });
  }

  function stopAnimLoop() {
    if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = 0;
    }
    state.create.playing = false;
  }

  function navigate(view) {
    stopAnimLoop();
    state.view = view;
    document.getElementById("sidebar").classList.remove("open");
    document.getElementById("sidebarMask").classList.remove("open");
    const titles = {
      topics: ["爆款选题", "每日实时更新 · 找准流量切入点一键出稿"],
      create: ["开始出片", "写稿改稿 → 20 套画风动效实时预览 → 浏览器直出视频与双封面"],
      factory: ["制作工厂", "试播、逐段改口播重渲染，满意后再点「定稿入库」"],
      works: ["我的作品", "定稿成品库 · 下载视频/封面 · 一鱼多吃一键转小红书与公众号图文"],
      vip: ["一句成片 & 每日出片日历", "VIP 真人短剧全流程（RunningHub 直连）＋ 新闻一键出片 ＋ 整月排期日历"],
      visuals: ["视觉特效库（60 套）", "20 套强差异化画风 × 20 套逐帧动效 × 20 首原创免署名商用配乐"],
      tools: ["工具合集（8 款）", "免下载纯网页即用：封面工坊 / 扫雷便签 / 划字字幕 / 去重混剪 / 会动网页 / 人生指南"],
    };
    const [t, sub] = titles[view] || ["硅基野人", ""];
    document.getElementById("topbarTitle").textContent = t;
    document.getElementById("topbarSub").textContent = sub;
    refreshChrome();
    renderCurrentView();
    document.getElementById("mainScroll").scrollTop = 0;
  }

  function sendToCreate({ title = "", seedText = "", track = "edu" }) {
    if (title) state.create.title = title;
    if (seedText) state.create.script = window.StudioConfig.cleanAndWrapScript(seedText);
    state.create.track = track === "news" ? "news" : "edu";
    state.create.editingFactoryId = "";
    state.create.storyboard = window.StudioConfig.scriptToStoryboard(state.create.title, state.create.script, state.create.track);
    navigate("create");
    toast("已带入「开始出片」，可直接 AI 扩写或立刻渲染预览");
  }

  /* ==================== 视图 1：爆款选题（4 栏 + 实时热榜/B站/热评导入） ==================== */
  function renderTopics(root) {
    const logged = isLoggedIn();
    const tabs = ["综合精选", "短剧带货", "热门资讯", "+ 我的导入"];

    root.innerHTML = `
      <div class="stack">
        <div class="card" style="padding:14px 16px;">
          <div class="row between wrap">
            <div class="tabs">
              ${tabs.map((t) => `<button class="tab-btn ${state.topicTab === t ? "active" : ""}" data-ttab="${esc(t)}" type="button">${esc(t)}</button>`).join("")}
            </div>
            <div class="row wrap">
              <input class="input" id="tpSearchInput" value="${esc(state.topicSearch)}" placeholder="搜爆款关键词（如：AI工具、带货…）" style="width:230px;" />
              <button class="btn sm primary" id="tpSearchBtn" type="button">搜索</button>
              <button class="btn sm" id="tpRefreshBtn" type="button">↻ 实时刷新</button>
            </div>
          </div>
        </div>
        <div id="topicBody"></div>
      </div>
    `;

    root.querySelectorAll("[data-ttab]").forEach((b) => {
      b.addEventListener("click", () => { state.topicTab = b.dataset.ttab; renderTopics(root); });
    });

    const doSearch = async () => {
      state.topicSearch = document.getElementById("tpSearchInput").value.trim();
      if (state.topicTab === "综合精选" && state.topicSearch) {
        requireLogin("全网关键词直搜", async () => {
          toast(`正在实时搜索 B 站「${state.topicSearch}」…`);
          const res = await window.StudioCloud.searchBili(state.topicSearch);
          if (res?.ok && res.items?.length) {
            state.biliItems = res.items;
            state.liveBiliLoaded = true;
            toast(`已拉回 ${res.items.length} 条最新真实爆款`);
          } else {
            toast(res?.error || "已按本地精选库过滤");
          }
          renderTopics(root);
        });
        return;
      }
      renderTopics(root);
    };
    document.getElementById("tpSearchBtn")?.addEventListener("click", doSearch);
    document.getElementById("tpSearchInput")?.addEventListener("keydown", (e) => { if (e.key === "Enter") doSearch(); });
    document.getElementById("tpRefreshBtn")?.addEventListener("click", async () => {
      toast("正在实时拉取全网最新榜单…");
      const [hn, bp] = await Promise.all([window.StudioCloud.fetchHotNews(), window.StudioCloud.fetchBiliPopular()]);
      if (hn?.items?.length) { state.newsItems = hn.items; state.liveNewsLoaded = true; }
      if (bp?.items?.length) { state.biliItems = bp.items; state.liveBiliLoaded = true; }
      toast("实时爆款与热榜已刷新");
      renderTopics(root);
    });

    const body = document.getElementById("topicBody");

    if (state.topicTab === "+ 我的导入") {
      renderMyImports(body);
      return;
    }

    const kw = state.topicSearch.toLowerCase();

    if (state.topicTab === "热门资讯") {
      let list = state.newsItems;
      if (kw) list = list.filter((x) => `${x.title} ${x.summary} ${x.board}`.toLowerCase().includes(kw));
      const visible = logged ? list : list.slice(0, 12);
      body.innerHTML = `
        <div class="news-list">
          ${visible.map((n, i) => `
            <div class="news-row">
              <div class="row between">
                <span class="pill brand">${esc(n.board || n.source || "热榜")}</span>
                <span class="hint">${esc(n.time || "")}</span>
              </div>
              <div class="news-row-title">${esc(n.title)}</div>
              <div class="news-row-desc">${esc(n.summary || "")}</div>
              <div class="row between" style="margin-top:4px;">
                <a class="hint" href="${esc(n.url)}" target="_blank" rel="noopener">查看原文 ↗</a>
                <button class="btn sm primary" data-news-go="${i}" type="button">一键拆解出稿</button>
              </div>
            </div>
          `).join("")}
        </div>
        ${!logged && list.length > 12 ? renderGuestGate(list.length) : ""}
      `;
      body.querySelectorAll("[data-news-go]").forEach((b) => {
        b.addEventListener("click", () => {
          const item = visible[Number(b.dataset.newsGo)];
          requireLogin("拆解热点出稿", () => sendToCreate({
            title: item.title,
            seedText: `${item.title}。\n${item.summary || ""}\n这件事对普通人最直接的影响是什么？评论区聊聊你的看法！`,
            track: "news",
          }));
        });
      });
      bindGuestGate(body);
      return;
    }

    // 综合精选 / 短剧带货（4 列图文卡）
    const isDrama = state.topicTab === "短剧带货";
    let list = isDrama ? state.dramaItems : state.biliItems;
    if (kw) list = list.filter((x) => `${x.title} ${x.author} ${x.tag}`.toLowerCase().includes(kw));
    const visible = logged ? list : list.slice(0, 12);

    body.innerHTML = `
      <div class="grid-4">
        ${visible.map((v, idx) => {
          const cover = String(v.cover || "").replace("./tools-data/", "./assets/");
          const durStr = /^\d+$/.test(String(v.duration || ""))
            ? `${Math.floor(Number(v.duration) / 60)}:${String(Number(v.duration) % 60).padStart(2, "0")}`
            : String(v.duration || "");
          return `
            <div class="topic-card">
              <div class="topic-cover">
                <img src="${esc(cover)}" alt="${esc(v.title)}" loading="lazy" onerror="this.style.display='none'" />
                <span class="cover-tag">${esc(v.tag || (isDrama ? "带货短剧" : "爆款"))}</span>
                ${durStr ? `<span class="cover-dur">${esc(durStr)}</span>` : ""}
              </div>
              <div class="topic-body">
                <div class="topic-title">${esc(v.title)}</div>
                <div class="topic-meta">
                  <span>${esc(v.author || "创作者")}</span>
                  <span>▶ ${esc(v.views || "热播")}</span>
                </div>
              </div>
              <div class="topic-acts">
                <button class="btn sm primary" style="flex:1;" data-v-use="${idx}" type="button">${isDrama ? "仿写同款短剧" : "一键拆解出稿"}</button>
                ${v.url ? `<a class="btn sm" href="${esc(v.url)}" target="_blank" rel="noopener" title="看原片">↗</a>` : ""}
              </div>
            </div>`;
        }).join("")}
      </div>
      ${!logged && list.length > 12 ? renderGuestGate(list.length) : ""}
    `;

    body.querySelectorAll("[data-v-use]").forEach((b) => {
      b.addEventListener("click", () => {
        const it = visible[Number(b.dataset.vUse)];
        requireLogin("爆款拆解出稿", () => {
          if (isDrama) {
            state.drama.title = it.title.slice(0, 20);
            state.vipTab = "drama";
            navigate("vip");
            toast("已带入真人短剧工作台，可直接 AI 生成同款反转分镜");
          } else {
            sendToCreate({
              title: it.title,
              seedText: `参考爆款《${it.title}》：\n${it.desc || it.hook || "前 3 秒抛出核心痛点，中段拆解 3 个实战干货步骤，结尾自然引导收藏关注。"}`,
              track: "edu",
            });
          }
        });
      });
    });
    bindGuestGate(body);
  }

  function renderGuestGate(total) {
    return `
      <div class="guest-gate">
        <div style="font-size:15px;font-weight:800;">访客免费试看前 12 条（共 ${total} 条实时精选）</div>
        <div class="hint">用手机号收 1 条验证码即可免费注册登录，永久解锁全库爆款选题、+我的导入与全量出片！</div>
        <button class="btn brand" data-guest-login type="button">10 秒手机号免费登录解锁</button>
      </div>`;
  }

  function bindGuestGate(container) {
    container.querySelector("[data-guest-login]")?.addEventListener("click", () => {
      window.StudioModals.openLoginModal((u) => { state.user = u; refreshChrome(); renderCurrentView(); });
    });
  }

  function renderMyImports(container) {
    container.innerHTML = `
      <div class="stack">
        <div class="card">
          <div class="card-head">
            <div>
              <div class="card-title">+ 我的导入（B 站链接抓前 30 条热评 / 公众号文章提取 / 自定义文案灵感）</div>
              <div class="card-sub">导入后可划线记笔记、用 AI 提炼观众痛点，并在「开始出片」右侧抽屉里随时一键插入！</div>
            </div>
          </div>
          <div class="stack">
            <div class="row wrap">
              <input class="input" id="impUrl" placeholder="粘贴 B 站视频链接（含 BV 号）或公众号/新闻文章链接…" style="flex:1;min-width:260px;" />
              <button class="btn primary" id="impFetchBtn" type="button">抓取链接与热评</button>
            </div>
            <div class="row wrap">
              <input class="input" id="impManualTitle" placeholder="或者直接存一条灵感标题…" style="width:240px;" />
              <input class="input" id="impManualText" placeholder="粘贴抖音口令、口播灵感或参考笔记…" style="flex:1;min-width:240px;" />
              <button class="btn" id="impAddManualBtn" type="button">保存灵感卡</button>
            </div>
          </div>
        </div>

        <div class="grid-2" id="impList">
          ${state.imports.length ? state.imports.map((it) => `
            <div class="card">
              <div class="row between" style="margin-bottom:6px;">
                <strong style="font-size:14.5px;">${esc(it.title)}</strong>
                <span class="pill brand">${esc(it.kindLabel || "导入")}</span>
              </div>
              ${it.comments?.length ? `<div class="hint" style="margin-bottom:6px;">🔥 已抓取 ${it.comments.length} 条高赞热评：${esc(it.comments[0].text.slice(0, 50))}…</div>` : ""}
              <textarea class="textarea" data-imp-note="${esc(it.id)}" style="min-height:80px;" placeholder="在这里记下你的划线重点与拆解思路…">${esc(it.notes || (it.content || "").slice(0, 400))}</textarea>
              <div class="row between wrap" style="margin-top:8px;">
                <div class="row wrap">
                  <button class="btn sm primary" data-imp-go="${esc(it.id)}" type="button">带入开始出片</button>
                  ${it.comments?.length ? `<button class="btn sm brand" data-imp-ai="${esc(it.id)}" type="button">AI 挖热评痛点</button>` : ""}
                </div>
                <button class="btn sm danger" data-imp-del="${esc(it.id)}" type="button">删除</button>
              </div>
            </div>
          `).join("") : `<div class="card hint" style="grid-column:1/-1;text-align:center;padding:30px;">暂无导入内容，试试粘贴任意一条 B 站视频或公众号链接吧！</div>`}
        </div>
      </div>
    `;

    document.getElementById("impFetchBtn")?.addEventListener("click", () => {
      requireLogin("抓取链接与热评", async () => {
        const u = document.getElementById("impUrl").value.trim();
        if (!u) return toast("请先粘贴链接");
        const btn = document.getElementById("impFetchBtn");
        btn.disabled = true; btn.textContent = "抓取中…";
        try {
          let rec = null;
          if (/BV[0-9A-Za-z]{10}/.test(u)) {
            const d = await window.StudioCloud.fetchBiliDetail(u);
            if (!d?.ok) throw new Error(d?.error || "抓取 B 站信息失败");
            rec = {
              id: "imp_" + Date.now(),
              kindLabel: `B站 · ${d.views}`,
              title: d.title,
              url: d.url,
              content: d.desc,
              notes: `作者：${d.author}（播放 ${d.views} / 点赞 ${d.likes}）\n简介：${d.desc}\n\n高赞热评精选：\n` + (d.comments || []).slice(0, 6).map((c) => `- ${c.text}`).join("\n"),
              comments: d.comments || [],
              createdAt: new Date().toISOString(),
            };
          } else {
            const a = await window.StudioCloud.fetchArticle(u);
            if (!a?.ok) throw new Error(a?.error || "抓取文章失败");
            rec = {
              id: "imp_" + Date.now(),
              kindLabel: "文章导入",
              title: a.title,
              url: a.url,
              content: a.content,
              notes: a.content.slice(0, 1000),
              comments: [],
              createdAt: new Date().toISOString(),
            };
          }
          await window.StudioDB.idbPut("imports", rec);
          state.imports.unshift(rec);
          toast(`导入成功！已存为「${rec.title.slice(0, 16)}」`);
          renderMyImports(container);
        } catch (e) {
          toast(e.message);
        } finally {
          btn.disabled = false; btn.textContent = "抓取链接与热评";
        }
      });
    });

    document.getElementById("impAddManualBtn")?.addEventListener("click", async () => {
      const t = document.getElementById("impManualTitle").value.trim() || "灵感笔记";
      const c = document.getElementById("impManualText").value.trim();
      if (!c) return toast("请填写灵感内容");
      const rec = { id: "imp_" + Date.now(), kindLabel: "手工灵感", title: t, content: c, notes: c, comments: [], createdAt: new Date().toISOString() };
      await window.StudioDB.idbPut("imports", rec);
      state.imports.unshift(rec);
      toast("已保存灵感卡");
      renderMyImports(container);
    });

    container.querySelectorAll("[data-imp-note]").forEach((ta) => {
      ta.addEventListener("change", async () => {
        const it = state.imports.find((x) => x.id === ta.dataset.impNote);
        if (it) { it.notes = ta.value; await window.StudioDB.idbPut("imports", it); }
      });
    });
    container.querySelectorAll("[data-imp-go]").forEach((b) => {
      b.addEventListener("click", () => {
        const it = state.imports.find((x) => x.id === b.dataset.impGo);
        if (it) sendToCreate({ title: it.title, seedText: it.notes || it.content, track: "edu" });
      });
    });
    container.querySelectorAll("[data-imp-ai]").forEach((b) => {
      b.addEventListener("click", async () => {
        const it = state.imports.find((x) => x.id === b.dataset.impAi);
        if (!it) return;
        b.disabled = true; b.textContent = "AI 分析中…";
        try {
          const recp = await window.StudioCloud.getDirectorRecipe({ kind: "analyze_comments" }).catch(() => null);
          const res = await window.StudioAI.chatLlm({
            systemPrompt: recp?.systemPrompt || "分析评论痛点，输出 JSON:{painPoints:[],hotAngles:[{title,hook}],summary}",
            userPrompt: `视频：${it.title}\n前 20 条热评：\n` + it.comments.slice(0, 20).map((c) => `- ${c.text}`).join("\n"),
          });
          const j = window.StudioAI.extractJson(res.content, false);
          if (j) {
            it.notes = `【AI 热评痛点提炼】\n${(j.painPoints || []).map((p, i) => `${i + 1}. ${p}`).join("\n")}\n\n【推荐爆款切入】\n${(j.hotAngles || []).map((a) => `• ${a.title}\n  开头：${a.hook}`).join("\n")}\n\n` + it.notes;
            await window.StudioDB.idbPut("imports", it);
            toast("已从观众热评中挖出 3 个爆款切入点！");
            renderMyImports(container);
          }
        } catch (e) {
          toast(e.message);
          b.disabled = false; b.textContent = "AI 挖热评痛点";
        }
      });
    });
    container.querySelectorAll("[data-imp-del]").forEach((b) => {
      b.addEventListener("click", async () => {
        await window.StudioDB.idbDelete("imports", b.dataset.impDel);
        state.imports = state.imports.filter((x) => x.id !== b.dataset.impDel);
        renderMyImports(container);
      });
    });
  }

  /* ==================== 视图 2：开始出片（极简 3 步 + 实时动画舞台 + 真视频导出） ==================== */
  function renderCreate(root) {
    const cr = state.create;
    if (!cr.storyboard.length) {
      cr.storyboard = window.StudioConfig.scriptToStoryboard(cr.title, cr.script, cr.track);
    }
    const pf = window.StudioConfig.preflightCheck({ title: cr.title, script: cr.script, styleCode: cr.styleCode, motionCode: cr.motionCode });
    const totalDur = cr.storyboard.reduce((s, x) => s + (Number(x.dur) || 3.5), 0);

    root.innerHTML = `
      <div class="split-create">
        <!-- 左栏：极简 3 步创作 -->
        <div class="stack">
          <div class="card">
            <div class="card-head">
              <div>
                <div class="card-title">第 1 步 · 主题与高留存口播稿</div>
                <div class="card-sub">每行 1 个镜头 · 不填 AI 密钥也能免费直接渲染，填你自己的 DeepSeek 约 1 分钱/条</div>
              </div>
              <button class="btn sm" id="crOpenRefDrawer" type="button">📎 参考素材抽屉</button>
            </div>
            <div class="stack">
              <div class="row wrap">
                <input class="input" id="crTitle" value="${esc(cr.title)}" placeholder="输入视频主标题或你想讲的一句话主题…" style="flex:1;min-width:220px;" />
                <select class="select" id="crTrack" style="width:128px;">
                  <option value="edu" ${cr.track === "edu" ? "selected" : ""}>知识干货</option>
                  <option value="news" ${cr.track === "news" ? "selected" : ""}>新闻资讯</option>
                </select>
                <button class="btn brand" id="crAiWriteBtn" type="button">✨ AI 写爆款稿</button>
              </div>
              <textarea class="textarea" id="crScript" style="min-height:175px;" placeholder="每行写一句口播，系统会自动匹配开场钩子、大数字、前后对比、步骤清单与收尾引导…">${esc(cr.script)}</textarea>
              <div class="row between wrap">
                <div class="row wrap">
                  <button class="btn sm" id="crCleanBtn" type="button">智能断句纠错</button>
                  <button class="btn sm" id="crAiBoardBtn" type="button">AI 精拆多版式分镜</button>
                  <button class="btn sm" id="crPickImgsBtn" type="button">挂自定义背景图 (${cr.customImages.length})</button>
                  <input type="file" id="crImgInput" accept="image/*" multiple hidden />
                </div>
                <span class="pill ${pf.score >= 88 ? "ok" : (pf.score >= 70 ? "warn" : "danger")}">防 PPT 预检 ${pf.score} 分 · ${pf.lineCount} 镜 / 约 ${pf.estSec} 秒</span>
              </div>
              ${pf.issues.length ? `<div class="hint" style="background:var(--warn-bg);color:var(--warn);padding:8px 11px;border-radius:9px;">💡 提分建议：${esc(pf.issues[0])}</div>` : ""}
            </div>
          </div>

          <div class="card">
            <div class="card-title" style="margin-bottom:12px;">第 2 步 · 挑选画风、动效、花字与商用配乐（同步 V3.5.13 全 60 套）</div>
            <div class="grid-2">
              <label class="field">
                <span class="field-label">视觉画风（20 套差异化皮肤）</span>
                <select class="select" id="crStyle">
                  ${window.StudioConfig.STYLES.map((s) => `<option value="${s.code}" ${cr.styleCode === s.code ? "selected" : ""}>${s.code} · ${esc(s.name)}（${esc(s.tag)}）</option>`).join("")}
                </select>
              </label>
              <label class="field">
                <span class="field-label">逐帧动效（20 套真实转场）</span>
                <select class="select" id="crMotion">
                  ${window.StudioConfig.MOTIONS.map((m) => `<option value="${m.code}" ${cr.motionCode === m.code ? "selected" : ""}>${m.code} · ${esc(m.name)}</option>`).join("")}
                </select>
              </label>
              <label class="field">
                <span class="field-label">原创商用配乐（20 首免版权）</span>
                <select class="select" id="crBgm">
                  <option value="">无背景音乐</option>
                  ${window.StudioConfig.BGMS.map((b) => `<option value="${b.id}" ${cr.bgmId === b.id ? "selected" : ""}>${b.code} · ${esc(b.name)}</option>`).join("")}
                </select>
              </label>
              <label class="field">
                <span class="field-label">卡拉 OK 逐字花字 & 画幅</span>
                <div class="row">
                  <select class="select" id="crSubSkin">
                    ${window.StudioConfig.SUB_SKINS.map((sk) => `<option value="${sk.id}" ${cr.subSkin === sk.id ? "selected" : ""}>${esc(sk.name)}</option>`).join("")}
                  </select>
                  <select class="select" id="crAspect" style="width:120px;">
                    <option value="9x16" ${cr.aspect === "9x16" ? "selected" : ""}>9:16 竖屏</option>
                    <option value="16x9" ${cr.aspect === "16x9" ? "selected" : ""}>16:9 横屏</option>
                  </select>
                </div>
              </label>
            </div>
          </div>

          <div class="card">
            <div class="card-head">
              <div>
                <div class="card-title">第 3 步 · 零费用本机浏览器直接渲染导出成片</div>
                <div class="card-sub">全程在你的浏览器本地算力合成（老板零算力费、你零额外花费），同时存入「制作工厂」并出双比例封面</div>
              </div>
            </div>
            <div class="stack">
              <div class="row wrap">
                <button class="btn primary lg" id="crExport480Btn" type="button" ${cr.exporting ? "disabled" : ""}>⚡ 极速出 480P 免费样片</button>
                <button class="btn brand lg" id="crExport1080Btn" type="button" ${cr.exporting ? "disabled" : ""}>🎬 导出 1080P 高清成片</button>
                <button class="btn" id="crDlCoversBtn" type="button">🖼 导出 3:4 & 4:3 双封面</button>
                <button class="btn" id="crSaveDraftBtn" type="button">💾 存进制作工厂</button>
              </div>
              <div class="progress-bar"><div class="progress-fill" id="crExportProg" style="width:0%"></div></div>
              <div id="crExportStat" class="hint">就绪 · 预览满意直接点导出，自动混入所选商用配乐（如已配置 TTS 密钥将同步混入高清人声）</div>
            </div>
          </div>
        </div>

        <!-- 右栏：实时动画预览舞台 -->
        <div class="stage-shell" style="position:sticky;top:0;">
          <div class="row between" style="width:100%;">
            <strong style="font-size:14px;">实时逐帧预览舞台（所见即导出）</strong>
            <span class="pill" id="crTimeBadge">0.0s / ${totalDur.toFixed(1)}s</span>
          </div>
          <div class="stage-canvas-wrap">
            <canvas id="crPreviewCanvas" width="${cr.aspect === "16x9" ? 640 : 360}" height="${cr.aspect === "16x9" ? 360 : 640}"></canvas>
          </div>
          <div class="stage-controls">
            <input class="stage-scrub" id="crScrub" type="range" min="0" max="${totalDur.toFixed(2)}" step="0.05" value="${cr.playTime.toFixed(2)}" />
            <div class="row between">
              <div class="row">
                <button class="btn sm primary" id="crPlayBtn" type="button">▶ 播放预览（含配乐）</button>
                <button class="btn sm" id="crSpeakPreviewBtn" type="button">🔊 听口播</button>
              </div>
              <button class="btn sm" id="crResetTimeBtn" type="button">⏮ 回开头</button>
            </div>
          </div>
        </div>
      </div>
    `;

    const canvas = document.getElementById("crPreviewCanvas");
    const ctx = canvas.getContext("2d");

    function drawNow(t = cr.playTime) {
      window.StudioRenderer.renderFrame(ctx, canvas.width, canvas.height, {
        storyboard: cr.storyboard,
        t,
        styleCode: cr.styleCode,
        motionCode: cr.motionCode,
        subSkinId: cr.subSkin,
        brandTitle: "硅基野人",
        customImages: cr.customImages,
      });
      const td = cr.storyboard.reduce((s, x) => s + (Number(x.dur) || 3.5), 0);
      const badge = document.getElementById("crTimeBadge");
      if (badge) badge.textContent = `${t.toFixed(1)}s / ${td.toFixed(1)}s`;
      const sc = document.getElementById("crScrub");
      if (sc) sc.value = String(t.toFixed(2));
    }

    function syncInputs() {
      cr.title = document.getElementById("crTitle").value;
      cr.track = document.getElementById("crTrack").value;
      cr.script = document.getElementById("crScript").value;
      cr.styleCode = document.getElementById("crStyle").value;
      cr.motionCode = document.getElementById("crMotion").value;
      cr.bgmId = document.getElementById("crBgm").value;
      cr.subSkin = document.getElementById("crSubSkin").value;
      cr.aspect = document.getElementById("crAspect").value;
      cr.storyboard = window.StudioConfig.scriptToStoryboard(cr.title, cr.script, cr.track);
      window.StudioDB.savePrefs({ styleCode: cr.styleCode, motionCode: cr.motionCode, bgmId: cr.bgmId, subSkin: cr.subSkin, aspect: cr.aspect, track: cr.track });
    }

    ["crTitle", "crScript", "crStyle", "crMotion", "crBgm", "crSubSkin"].forEach((id) => {
      document.getElementById(id)?.addEventListener("input", () => {
        syncInputs();
        drawNow(0.6);
      });
    });
    ["crTrack", "crAspect"].forEach((id) => {
      document.getElementById(id)?.addEventListener("change", () => {
        syncInputs();
        renderCreate(root);
      });
    });

    document.getElementById("crScrub")?.addEventListener("input", (e) => {
      cr.playTime = Number(e.target.value);
      drawNow(cr.playTime);
    });

    document.getElementById("crResetTimeBtn")?.addEventListener("click", () => {
      stopAnimLoop();
      cr.playTime = 0;
      const au = document.getElementById("globalAudio");
      if (au) au.pause();
      drawNow(0);
    });

    document.getElementById("crPlayBtn")?.addEventListener("click", () => {
      const btn = document.getElementById("crPlayBtn");
      const au = document.getElementById("globalAudio");
      if (cr.playing) {
        stopAnimLoop();
        au.pause();
        btn.textContent = "▶ 播放预览（含配乐）";
        return;
      }
      cr.playing = true;
      btn.textContent = "⏸ 暂停预览";
      const bgm = window.StudioConfig.BGMS.find((b) => b.id === cr.bgmId);
      if (bgm) {
        au.src = bgm.audio;
        au.volume = 0.35;
        au.currentTime = 0;
        au.play().catch(() => {});
      }
      const td = cr.storyboard.reduce((s, x) => s + (Number(x.dur) || 3.5), 0);
      if (cr.playTime >= td - 0.1) cr.playTime = 0;
      let last = performance.now();
      const loop = (now) => {
        if (!cr.playing) return;
        const dt = (now - last) / 1000;
        last = now;
        cr.playTime += dt;
        if (cr.playTime >= td) {
          cr.playTime = 0;
          cr.playing = false;
          au.pause();
          btn.textContent = "▶ 播放预览（含配乐）";
          drawNow(0);
          return;
        }
        drawNow(cr.playTime);
        state.rafId = requestAnimationFrame(loop);
      };
      state.rafId = requestAnimationFrame(loop);
    });

    document.getElementById("crSpeakPreviewBtn")?.addEventListener("click", () => {
      if (!window.speechSynthesis) return toast("当前浏览器不支持语音试听");
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(cr.script);
      u.lang = "zh-CN";
      u.rate = 1.08;
      window.speechSynthesis.speak(u);
      toast("正在朗读当前口播稿…");
    });

    document.getElementById("crCleanBtn")?.addEventListener("click", () => {
      cr.script = window.StudioConfig.cleanAndWrapScript(document.getElementById("crScript").value);
      cr.storyboard = window.StudioConfig.scriptToStoryboard(cr.title, cr.script, cr.track);
      renderCreate(root);
      toast("已完成智能断句与错字纠偏");
    });

    document.getElementById("crOpenRefDrawer")?.addEventListener("click", () => {
      window.StudioModals.openReferenceDrawer((txt) => {
        const ta = document.getElementById("crScript");
        ta.value = (ta.value ? ta.value + "\n" : "") + txt;
        syncInputs();
        drawNow(0);
      });
    });

    document.getElementById("crPickImgsBtn")?.addEventListener("click", () => document.getElementById("crImgInput").click());
    document.getElementById("crImgInput")?.addEventListener("change", (e) => {
      const files = Array.from(e.target.files || []).slice(0, 12);
      cr.customImages = files.map((f) => {
        const im = new Image();
        im.onload = () => drawNow(cr.playTime);
        im.src = URL.createObjectURL(f);
        return im;
      });
      toast(`已挂载 ${files.length} 张实拍/背景图到对应镜头`);
      renderCreate(root);
    });

    document.getElementById("crAiWriteBtn")?.addEventListener("click", async () => {
      syncInputs();
      if (!cr.title.trim()) return toast("请先在标题框填一句主题");
      const btn = document.getElementById("crAiWriteBtn");
      btn.disabled = true; btn.textContent = "AI 撰稿中…";
      try {
        const stObj = window.StudioConfig.STYLES.find((s) => s.code === cr.styleCode);
        const recipe = await window.StudioCloud.getDirectorRecipe({
          kind: "framework",
          track: cr.track,
          styleName: stObj?.name || "",
        }).catch(() => null);
        const res = await window.StudioAI.chatLlm({
          systemPrompt: recipe?.systemPrompt || "你是金牌短视频编剧，严格返回 JSON:{title,hook,body,outro,tags,coverMain,coverSub}",
          userPrompt: `主题：${cr.title}\n补充参考素材：\n${cr.script.slice(0, 800)}`,
        });
        const j = window.StudioAI.extractJson(res.content, false);
        if (!j) throw new Error("AI 返回格式不标准，请重试一次");
        cr.title = j.title || cr.title;
        cr.script = [j.hook, j.body, j.outro].filter(Boolean).join("\n");
        cr.tags = Array.isArray(j.tags) ? j.tags : cr.tags;
        cr.coverMain = j.coverMain || cr.title.slice(0, 10);
        cr.coverSub = j.coverSub || "";
        cr.storyboard = window.StudioConfig.scriptToStoryboard(cr.title, cr.script, cr.track);
        toast(`✨ AI 爆款稿已生成（花费约 ¥${res.cny.toFixed(4)}）`);
        renderCreate(root);
      } catch (e) {
        toast(e.message);
        if (/尚未填入/.test(e.message)) window.StudioModals.openModelsModal(refreshChrome);
      } finally {
        btn.disabled = false; btn.textContent = "✨ AI 写爆款稿";
      }
    });

    document.getElementById("crAiBoardBtn")?.addEventListener("click", async () => {
      syncInputs();
      const btn = document.getElementById("crAiBoardBtn");
      btn.disabled = true; btn.textContent = "AI 精拆中…";
      try {
        const stObj = window.StudioConfig.STYLES.find((s) => s.code === cr.styleCode);
        const recipe = await window.StudioCloud.getDirectorRecipe({
          kind: "storyboard",
          track: cr.track,
          styleName: stObj?.name || "",
          segCount: Math.max(4, cr.script.split(/\n+/).filter(Boolean).length),
        }).catch(() => null);
        const res = await window.StudioAI.chatLlm({
          systemPrompt: recipe?.systemPrompt || "拆解成多版式分镜 JSON 数组",
          userPrompt: `标题：${cr.title}\n口播稿：\n${cr.script}`,
        });
        const arr = window.StudioAI.extractJson(res.content, true);
        if (!Array.isArray(arr) || !arr.length) throw new Error("分镜格式解析失败，请重试");
        cr.storyboard = arr.map((x, i) => ({
          ...x,
          idx: i + 1,
          dur: Math.max(2.6, Math.min(8.5, Number((String(x.say || "").length / 4.2 + 0.5).toFixed(2)))),
        }));
        toast(`✨ AI 已精拆为 ${cr.storyboard.length} 个差异化版式镜头`);
        renderCreate(root);
      } catch (e) {
        toast(e.message);
      } finally {
        btn.disabled = false; btn.textContent = "AI 精拆多版式分镜";
      }
    });

    async function saveToFactory(videoBlob = null, videoMime = "") {
      syncInputs();
      const id = cr.editingFactoryId || ("fac_" + Date.now());
      const now = new Date().toISOString();
      const rec = {
        id,
        title: cr.title || "未命名作品",
        track: cr.track,
        aspect: cr.aspect,
        styleCode: cr.styleCode,
        motionCode: cr.motionCode,
        bgmId: cr.bgmId,
        subSkin: cr.subSkin,
        script: cr.script,
        storyboard: cr.storyboard,
        tags: cr.tags,
        coverMain: cr.coverMain || cr.title.slice(0, 10),
        coverSub: cr.coverSub || "",
        createdAt: now,
        updatedAt: now,
        status: "draft",
        videoBlob,
        videoMime,
      };
      await window.StudioDB.idbPut("factory", rec);
      state.factory = await window.StudioDB.idbGetAll("factory");
      refreshChrome();
      return rec;
    }

    async function runExport(quality) {
      requireLogin("渲染导出视频", async () => {
        syncInputs();
        stopAnimLoop();
        cr.exporting = true;
        const pBar = document.getElementById("crExportProg");
        const pStat = document.getElementById("crExportStat");
        document.getElementById("crExport480Btn").disabled = true;
        document.getElementById("crExport1080Btn").disabled = true;
        try {
          // 如用户配置了自定义 TTS 密钥，逐镜先合成高清 MP3 语音轨
          const cfg = window.StudioDB.getApiConfig();
          const voiceBlobs = [];
          if (cfg.ttsMode === "openai_compat" && cfg.ttsKey) {
            pStat.textContent = "正在调用你的 TTS 密钥逐句合成高清人声…";
            for (let i = 0; i < cr.storyboard.length; i++) {
              const b = await window.StudioAI.synthesizeUserTts(cr.storyboard[i].say);
              voiceBlobs.push(b);
            }
          }
          const res = await window.StudioRenderer.exportAnimationVideo({
            storyboard: cr.storyboard,
            styleCode: cr.styleCode,
            motionCode: cr.motionCode,
            subSkinId: cr.subSkin,
            bgmId: cr.bgmId,
            aspect: cr.aspect,
            quality,
            brandTitle: "硅基野人",
            customImages: cr.customImages,
            voiceBlobs,
            onProgress: (pct, msg) => {
              if (pBar) pBar.style.width = pct + "%";
              if (pStat) pStat.textContent = msg;
            },
          });
          await saveToFactory(res.blob, res.mime);
          downloadBlob(res.blob, `${(cr.title || "成片").replace(/[\\/:*?"<>|]/g, "_")}_${quality}.${res.ext}`);
          toast(`🎉 ${quality.toUpperCase()} 成片已导出下载，并自动存入「制作工厂」！`, 4500);
        } catch (e) {
          toast("导出失败：" + e.message);
        } finally {
          cr.exporting = false;
          if (document.getElementById("crExport480Btn")) document.getElementById("crExport480Btn").disabled = false;
          if (document.getElementById("crExport1080Btn")) document.getElementById("crExport1080Btn").disabled = false;
        }
      });
    }

    document.getElementById("crExport480Btn")?.addEventListener("click", () => runExport("480p"));
    document.getElementById("crExport1080Btn")?.addEventListener("click", () => runExport("1080p"));
    document.getElementById("crSaveDraftBtn")?.addEventListener("click", async () => {
      await saveToFactory();
      toast("已存入「制作工厂」，可随时逐段微调或定稿入库");
    });
    document.getElementById("crDlCoversBtn")?.addEventListener("click", () => {
      syncInputs();
      const c34 = window.StudioRenderer.renderCoverDataUrl({ mainText: cr.coverMain || cr.title.slice(0, 12), subText: cr.coverSub || "硅基野人原创出品", tagText: cr.track === "news" ? "深度快评" : "实操干货", styleCode: cr.styleCode, ratio: "3x4" });
      const c43 = window.StudioRenderer.renderCoverDataUrl({ mainText: cr.coverMain || cr.title.slice(0, 12), subText: cr.coverSub || "硅基野人原创出品", tagText: cr.track === "news" ? "深度快评" : "实操干货", styleCode: cr.styleCode, ratio: "4x3" });
      downloadDataUrl(c34, `${cr.title.slice(0, 14)}_3x4竖封.png`);
      setTimeout(() => downloadDataUrl(c43, `${cr.title.slice(0, 14)}_4x3横封.png`), 300);
      toast("3:4 竖封与 4:3 横封已全部导出");
    });

    drawNow(cr.playTime);
  }

  /* ==================== 视图 3：制作工厂（试播 / 逐段改稿重渲 / 定稿入库） ==================== */
  function renderFactory(root) {
    const list = [...state.factory].sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
    root.innerHTML = `
      <div class="stack">
        <div class="card">
          <div class="row between wrap">
            <div>
              <div class="card-title">制作工厂（共 ${list.length} 份草稿/试片）</div>
              <div class="card-sub">新出的视频先在这里试播、逐段改词重渲；确认满意点「定稿入库」才会进入「我的作品」</div>
            </div>
            <button class="btn primary sm" id="facNewBtn" type="button">+ 去开始出片</button>
          </div>
        </div>
        ${list.length ? `<div class="grid-2">${list.map((it) => `
          <div class="card">
            <div class="row between" style="margin-bottom:8px;">
              <strong style="font-size:15px;">${esc(it.title)}</strong>
              <span class="pill ${it.videoBlob ? "ok" : ""}">${it.videoBlob ? "已渲染成品" : "脚本草稿"}</span>
            </div>
            <div class="hint" style="margin-bottom:8px;">${esc(it.styleCode || "VS13")} · ${esc(it.motionCode || "MC14")} · ${(it.storyboard || []).length} 镜 · ${String(it.updatedAt || "").slice(0, 16).replace("T", " ")}</div>
            ${it.videoBlob ? `<video controls style="width:100%;max-height:220px;border-radius:10px;background:#000;margin-bottom:10px;" data-blob-vid="${esc(it.id)}"></video>` : `<div class="hint" style="background:var(--surface-2);padding:10px 12px;border-radius:10px;margin-bottom:10px;max-height:84px;overflow:hidden;">${esc((it.script || "").slice(0, 140))}…</div>`}
            <div class="row between wrap">
              <div class="row wrap">
                <button class="btn sm primary" data-fac-edit="${esc(it.id)}" type="button">逐段改稿重渲</button>
                <button class="btn sm brand" data-fac-fin="${esc(it.id)}" type="button">✓ 定稿入库</button>
                ${it.videoBlob ? `<button class="btn sm" data-fac-dl="${esc(it.id)}" type="button">下载视频</button>` : ""}
              </div>
              <button class="btn sm danger" data-fac-del="${esc(it.id)}" type="button">删除废稿</button>
            </div>
          </div>
        `).join("")}</div>` : `<div class="card hint" style="text-align:center;padding:36px;">制作工厂空空如也，点右上角去创作你的第一条视频吧！</div>`}
      </div>
    `;

    list.forEach((it) => {
      if (it.videoBlob instanceof Blob) {
        const v = root.querySelector(`[data-blob-vid="${it.id}"]`);
        if (v) v.src = URL.createObjectURL(it.videoBlob);
      }
    });

    document.getElementById("facNewBtn")?.addEventListener("click", () => navigate("create"));
    root.querySelectorAll("[data-fac-edit]").forEach((b) => {
      b.addEventListener("click", () => {
        const it = state.factory.find((x) => x.id === b.dataset.facEdit);
        if (!it) return;
        Object.assign(state.create, {
          title: it.title, track: it.track || "edu", aspect: it.aspect || "9x16",
          styleCode: it.styleCode || "VS13", motionCode: it.motionCode || "MC14",
          bgmId: it.bgmId || "kb-01", subSkin: it.subSkin || "gold",
          script: it.script || "", storyboard: it.storyboard || [],
          editingFactoryId: it.id, playTime: 0,
        });
        navigate("create");
        toast("已载入该草稿，修改口播或画风即可重新渲染");
      });
    });
    root.querySelectorAll("[data-fac-fin]").forEach((b) => {
      b.addEventListener("click", async () => {
        const it = state.factory.find((x) => x.id === b.dataset.facFin);
        if (!it) return;
        const finalItem = { ...it, id: "work_" + Date.now(), status: "final", finalizedAt: new Date().toISOString() };
        await window.StudioDB.idbPut("works", finalItem);
        state.works = await window.StudioDB.idbGetAll("works");
        // 同时写入今日出片日历
        const today = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
        const calItem = { id: "cal_" + Date.now(), date: today, title: it.title, track: it.track || "edu", status: "done", note: "已定稿入库" };
        await window.StudioDB.idbPut("calendar", calItem);
        state.calendar = await window.StudioDB.idbGetAll("calendar");
        window.StudioCloud.saveCloudCalendar(state.calendar);
        refreshChrome();
        toast("🎉 已定稿入库至「我的作品」，并自动打卡今日出片日历！");
      });
    });
    root.querySelectorAll("[data-fac-dl]").forEach((b) => {
      b.addEventListener("click", () => {
        const it = state.factory.find((x) => x.id === b.dataset.facDl);
        if (it?.videoBlob) downloadBlob(it.videoBlob, `${it.title}.${it.videoMime?.includes("mp4") ? "mp4" : "webm"}`);
      });
    });
    root.querySelectorAll("[data-fac-del]").forEach((b) => {
      b.addEventListener("click", async () => {
        await window.StudioDB.idbDelete("factory", b.dataset.facDel);
        state.factory = state.factory.filter((x) => x.id !== b.dataset.facDel);
        refreshChrome();
        renderFactory(root);
        toast("已清理该草稿");
      });
    });
  }

  /* ==================== 视图 4：我的作品（定稿成品库 + 一鱼多吃转图文） ==================== */
  function renderWorks(root) {
    const list = [...state.works].sort((a, b) => String(b.updatedAt || b.createdAt || "").localeCompare(String(a.updatedAt || a.createdAt || "")));
    root.innerHTML = `
      <div class="stack">
        <div class="card">
          <div class="row between wrap">
            <div>
              <div class="card-title">我的作品（共 ${list.length} 件定稿成品）</div>
              <div class="card-sub">每条成片都支持一键「转图文」：自动抽 4 张高清配图 + 小红书笔记 + 公众号长文 + 置顶评论话术！</div>
            </div>
            <span class="pill ok">零平台账号风险 · 纯本地掌控成品</span>
          </div>
        </div>
        ${list.length ? `<div class="grid-2">${list.map((it) => `
          <div class="card">
            <div class="row between" style="margin-bottom:6px;">
              <strong style="font-size:15px;">${esc(it.title)}</strong>
              <span class="pill ${it.isDemo ? "brand" : "ok"}">${it.isDemo ? "官方案例 · 删后不复弹" : "定稿成品"}</span>
            </div>
            <div class="hint" style="margin-bottom:10px;">${esc(it.styleCode || "VS17")} · ${esc((it.tags || []).join(" "))}</div>
            ${it.videoBlob ? `<video controls style="width:100%;max-height:220px;border-radius:10px;background:#000;margin-bottom:10px;" data-work-vid="${esc(it.id)}"></video>` : `<div class="hint" style="background:var(--surface-2);padding:10px 12px;border-radius:10px;margin-bottom:10px;">${esc((it.script || "").slice(0, 140))}…</div>`}
            <div class="row between wrap">
              <div class="row wrap">
                <button class="btn sm brand" data-wk-rep="${esc(it.id)}" type="button">🐟 一鱼多吃转图文</button>
                <button class="btn sm" data-wk-cov="${esc(it.id)}" type="button">下载双封面</button>
                ${it.videoBlob ? `<button class="btn sm primary" data-wk-dl="${esc(it.id)}" type="button">下载成片</button>` : ""}
              </div>
              <button class="btn sm danger" data-wk-del="${esc(it.id)}" type="button">删除</button>
            </div>
          </div>
        `).join("")}</div>` : `<div class="card hint" style="text-align:center;padding:36px;">还没有定稿作品，在「制作工厂」满意后点「定稿入库」即可归档到这里。</div>`}
      </div>
    `;

    list.forEach((it) => {
      if (it.videoBlob instanceof Blob) {
        const v = root.querySelector(`[data-work-vid="${it.id}"]`);
        if (v) v.src = URL.createObjectURL(it.videoBlob);
      }
    });

    root.querySelectorAll("[data-wk-rep]").forEach((b) => {
      b.addEventListener("click", () => {
        const it = state.works.find((x) => x.id === b.dataset.wkRep);
        if (it) window.StudioModals.openRepurposeModal(it, () => renderWorks(root));
      });
    });
    root.querySelectorAll("[data-wk-cov]").forEach((b) => {
      b.addEventListener("click", () => {
        const it = state.works.find((x) => x.id === b.dataset.wkCov);
        if (!it) return;
        const c34 = window.StudioRenderer.renderCoverDataUrl({ mainText: it.coverMain || it.title.slice(0, 12), subText: it.coverSub || "硅基野人原创出品", styleCode: it.styleCode || "VS17", ratio: "3x4" });
        downloadDataUrl(c34, `${it.title.slice(0, 14)}_3x4封面.png`);
        toast("3:4 封面已下载");
      });
    });
    root.querySelectorAll("[data-wk-dl]").forEach((b) => {
      b.addEventListener("click", () => {
        const it = state.works.find((x) => x.id === b.dataset.wkDl);
        if (it?.videoBlob) downloadBlob(it.videoBlob, `${it.title}.${it.videoMime?.includes("mp4") ? "mp4" : "webm"}`);
      });
    });
    root.querySelectorAll("[data-wk-del]").forEach((b) => {
      b.addEventListener("click", async () => {
        await window.StudioDB.idbDelete("works", b.dataset.wkDel);
        state.works = state.works.filter((x) => x.id !== b.dataset.wkDel);
        refreshChrome();
        renderWorks(root);
        toast("已删除作品");
      });
    });
  }

  /* ==================== 视图 5：VIP 一句成片（真人短剧五大题材 + 每日出片日历） ==================== */
  function renderVip(root) {
    const dr = state.drama;
    const genreDef = window.StudioConfig.DRAMA_GENRES[dr.genre] || window.StudioConfig.DRAMA_GENRES.ai_gf;
    if (!dr.shots.length) {
      dr.shots = genreDef.beats.map((b, i) => ({ ...b, idx: i + 1, tier: b.suggestedTier, imageUrl: "", videoUrl: "", status: "idle" }));
    }
    const budget = window.StudioAI.planDramaBudget({
      shots: dr.shots,
      mode: dr.mode,
      hasLeadRef: Boolean(dr.castFiles.lead),
      segSec: dr.segSec,
    });
    const cfg = window.StudioDB.getApiConfig();

    root.innerHTML = `
      <div class="stack">
        <div class="card" style="padding:14px 16px;">
          <div class="row between wrap">
            <div class="tabs">
              <button class="tab-btn ${state.vipTab === "drama" ? "active" : ""}" data-vtab="drama" type="button">🎬 VIP 真人短剧一句成片（五大题材）</button>
              <button class="tab-btn ${state.vipTab === "calendar" ? "active" : ""}" data-vtab="calendar" type="button">📅 每日出片日历（云端同步）</button>
            </div>
            <div class="row wrap">
              <span class="pill ${isVip() ? "vip" : ""}">${isVip() ? "👑 VIP 权益已激活" : "预览模式 · 开拍需三端 VIP"}</span>
              ${!isVip() ? `<button class="btn sm vip" id="vipOpenPayInline" type="button">开通三端通用 VIP</button>` : ""}
            </div>
          </div>
        </div>
        <div id="vipBody"></div>
      </div>
    `;

    root.querySelectorAll("[data-vtab]").forEach((b) => {
      b.addEventListener("click", () => { state.vipTab = b.dataset.vtab; renderVip(root); });
    });
    document.getElementById("vipOpenPayInline")?.addEventListener("click", () => {
      window.StudioModals.openVipPayModal((u) => { if (u) state.user = u; refreshChrome(); renderVip(root); });
    });

    const body = document.getElementById("vipBody");
    if (state.vipTab === "calendar") {
      renderCalendar(body);
      return;
    }

    // VIP 真人短剧全流程
    body.innerHTML = `
      <div class="stack">
        <div class="card">
          <div class="card-head">
            <div>
              <div class="card-title">第 1 步 · 选五大题材、传主角/商品定妆照（即梦 5.5 锁脸连戏不换脸）</div>
              <div class="card-sub">使用你自己的 RunningHub 企业共享密钥直连出片 · 黄金混配直省 29%～38% 算力费</div>
            </div>
            <button class="btn sm" id="drOpenRhCfg" type="button">${cfg.rhKey ? `RunningHub 余额 ¥${Number(cfg.rhAccount?.walletCny ?? 0).toFixed(2)}` : "⚙ 绑定 RunningHub 密钥"}</button>
          </div>
          <div class="stack">
            <div class="row wrap">
              ${Object.values(window.StudioConfig.DRAMA_GENRES).map((g) => `
                <button class="btn sm ${dr.genre === g.id ? "primary" : ""}" data-dr-genre="${g.id}" type="button">${esc(g.name)}</button>
              `).join("")}
            </div>
            <div class="grid-3">
              <label class="field"><span class="field-label">短剧剧名 / 一句话创意</span><input class="input" id="drTitle" value="${esc(dr.title)}" /></label>
              <label class="field"><span class="field-label">画质混配档位</span>
                <select class="select" id="drMode">
                  <option value="smart_mix" ${dr.mode === "smart_mix" ? "selected" : ""}>黄金混配（推荐：70%主力+20%顶配+10%免费空镜）</option>
                  <option value="budget" ${dr.mode === "budget" ? "selected" : ""}>全片 A 省钱试样档（0.8MP/8步）</option>
                  <option value="mid" ${dr.mode === "mid" ? "selected" : ""}>全片 B 黄金主力档（2K/10步）</option>
                  <option value="max" ${dr.mode === "max" ? "selected" : ""}>全片 C 电影顶配档（2K/20步）</option>
                </select>
              </label>
              <label class="field"><span class="field-label">画幅与单镜时长</span>
                <div class="row">
                  <select class="select" id="drAspect">
                    <option value="9x16" ${dr.aspect === "9x16" ? "selected" : ""}>9:16 竖屏</option>
                    <option value="16x9" ${dr.aspect === "16x9" ? "selected" : ""}>16:9 横屏</option>
                  </select>
                  <select class="select" id="drSec">
                    <option value="5" ${dr.segSec === 5 ? "selected" : ""}>5 秒/镜</option>
                    <option value="8" ${dr.segSec === 8 ? "selected" : ""}>8 秒/镜</option>
                    <option value="10" ${dr.segSec === 10 ? "selected" : ""}>10 秒/镜</option>
                  </select>
                </div>
              </label>
            </div>

            <!-- 人货三槽精准锁图 -->
            <div class="grid-3">
              ${["lead", "partner", "product"].map((slot) => `
                <div class="card" style="padding:10px 12px;background:var(--surface-2);">
                  <div class="row between" style="margin-bottom:6px;">
                    <span style="font-size:12.5px;font-weight:750;">${esc(genreDef.slots[slot])}</span>
                    ${slot === "lead" ? `<button class="btn sm brand" id="drGenLeadBtn" type="button">AI 生定妆 ¥0.23</button>` : ""}
                  </div>
                  <div class="row">
                    ${dr.castPreviews[slot] ? `<img src="${dr.castPreviews[slot]}" style="width:46px;height:60px;object-fit:cover;border-radius:6px;border:1px solid var(--border);" />` : `<div style="width:46px;height:60px;border-radius:6px;border:1px dashed var(--border-strong);display:flex;align-items:center;justify-content:center;font-size:11px;color:var(--muted);">空槽</div>`}
                    <input type="file" data-cast-slot="${slot}" accept="image/*" style="font-size:12px;flex:1;min-width:0;" />
                  </div>
                </div>
              `).join("")}
            </div>

            <div class="row between wrap">
              <div class="row wrap">
                <button class="btn brand" id="drAiScriptBtn" type="button">✨ VIP AI 编剧重写分镜</button>
                <span class="pill vip">预估总算力 ¥${budget.grandTotal.toFixed(2)}（比全顶配省 ¥${budget.saved.toFixed(2)} / ${budget.savedPct}%）</span>
              </div>
              <button class="btn vip lg" id="drRunAllBtn" type="button" ${dr.running ? "disabled" : ""}>🚀 按明码预算一键拍全剧</button>
            </div>
          </div>
        </div>

        <!-- 第 2 步：双列大卡分镜（支持逐镜单独调档、单镜重拍、单镜 4K 放大） -->
        <div class="grid-2">
          ${budget.shots.map((sh, i) => `
            <div class="shot-card">
              <div class="row between">
                <strong>第 ${i + 1} 镜 · ${esc(sh.role || "镜头")} <span class="hint">(${esc(sh.shotType || "")})</span></strong>
                <div class="row">
                  <select class="select" data-shot-tier="${i}" style="padding:3px 8px;font-size:12px;width:auto;">
                    <option value="max" ${sh.tier === "max" ? "selected" : ""}>C 顶配 ¥${sh.tier === "max" ? sh.totalCny : "1.23"}</option>
                    <option value="mid" ${sh.tier === "mid" ? "selected" : ""}>B 主力 ¥${sh.tier === "mid" ? sh.totalCny : "0.91"}</option>
                    <option value="budget" ${sh.tier === "budget" ? "selected" : ""}>A 省钱 ¥${sh.tier === "budget" ? sh.totalCny : "0.61"}</option>
                    <option value="free" ${sh.tier === "free" ? "selected" : ""}>免费空镜 ¥0</option>
                  </select>
                </div>
              </div>
              <div class="shot-card-media">
                <div class="shot-thumb">
                  ${sh.videoUrl ? `<video src="${esc(sh.videoUrl)}" controls muted loop playsinline></video>` : (sh.imageUrl ? `<img src="${esc(sh.imageUrl)}" />` : `<span>${sh.tier === "free" ? "免费意境空镜" : "待拍摄"}</span>`)}
                </div>
                <div class="stack" style="gap:7px;">
                  <textarea class="textarea" data-shot-vis="${i}" style="min-height:54px;font-size:12.5px;" placeholder="画面描述">${esc(sh.visualDesc || "")}</textarea>
                  <input class="input" data-shot-dlg="${i}" value="${esc(sh.dialogue || "")}" placeholder="${sh.tier === "free" ? "空镜无对白，留给配乐呼吸" : "本镜原声中文台词（14~22字）"}" style="font-size:12.5px;" />
                  <div class="row wrap">
                    <button class="btn sm primary" data-shot-shoot="${i}" type="button" ${dr.running ? "disabled" : ""}>单镜试拍</button>
                    ${sh.videoUrl ? `<button class="btn sm brand" data-shot-4k="${i}" type="button">4K 放大</button>` : ""}
                    ${sh.videoUrl ? `<a class="btn sm" href="${esc(sh.videoUrl)}" target="_blank" download>下载本镜</a>` : ""}
                  </div>
                </div>
              </div>
            </div>
          `).join("")}
        </div>

        <!-- 实时日志与整剧合成 -->
        <div class="card">
          <div class="row between wrap" style="margin-bottom:8px;">
            <div class="card-title">拍摄进度与浏览器一键拼全片</div>
            <button class="btn primary" id="drConcatBtn" type="button" ${dr.shots.some((s) => s.videoUrl) ? "" : "disabled"}>🎞 把已拍镜头拼成完整成片并下载</button>
          </div>
          <div class="log-box" id="drLogBox">${esc(dr.logs.length ? dr.logs.join("\n") : "提示：所有扣费均直走你自己的 RunningHub 企业共享钱包，每镜拍前均做余额硬校验，余额不足自动拦截 0 扣费。")}</div>
        </div>
      </div>
    `;

    const addLog = (msg) => {
      dr.logs.push(`[${new Date().toTimeString().slice(0, 8)}] ${msg}`);
      const box = document.getElementById("drLogBox");
      if (box) { box.textContent = dr.logs.join("\n"); box.scrollTop = box.scrollHeight; }
    };

    document.getElementById("drOpenRhCfg")?.addEventListener("click", () => window.StudioModals.openModelsModal(() => { refreshChrome(); renderVip(root); }));
    body.querySelectorAll("[data-dr-genre]").forEach((b) => {
      b.addEventListener("click", () => {
        dr.genre = b.dataset.drGenre;
        const g = window.StudioConfig.DRAMA_GENRES[dr.genre];
        dr.aspect = g.aspect;
        dr.shots = g.beats.map((bt, i) => ({ ...bt, idx: i + 1, tier: bt.suggestedTier, imageUrl: "", videoUrl: "" }));
        renderVip(root);
      });
    });
    document.getElementById("drTitle")?.addEventListener("input", (e) => { dr.title = e.target.value; });
    document.getElementById("drMode")?.addEventListener("change", (e) => { dr.mode = e.target.value; dr.shots.forEach((s) => delete s.tier); renderVip(root); });
    document.getElementById("drAspect")?.addEventListener("change", (e) => { dr.aspect = e.target.value; });
    document.getElementById("drSec")?.addEventListener("change", (e) => { dr.segSec = Number(e.target.value); renderVip(root); });

    body.querySelectorAll("[data-cast-slot]").forEach((inp) => {
      inp.addEventListener("change", (e) => {
        const slot = inp.dataset.castSlot;
        const f = e.target.files?.[0];
        if (!f) return;
        dr.castFiles[slot] = f;
        dr.castPreviews[slot] = URL.createObjectURL(f);
        renderVip(root);
      });
    });
    body.querySelectorAll("[data-shot-tier]").forEach((sel) => {
      sel.addEventListener("change", () => { dr.shots[Number(sel.dataset.shotTier)].tier = sel.value; renderVip(root); });
    });
    body.querySelectorAll("[data-shot-vis]").forEach((ta) => {
      ta.addEventListener("input", () => { dr.shots[Number(ta.dataset.shotVis)].visualDesc = ta.value; });
    });
    body.querySelectorAll("[data-shot-dlg]").forEach((inp) => {
      inp.addEventListener("input", () => { dr.shots[Number(inp.dataset.shotDlg)].dialogue = inp.value; });
    });

    document.getElementById("drGenLeadBtn")?.addEventListener("click", () => {
      requireVip("AI 一键生成主角定妆照", async () => {
        const rhKey = window.StudioDB.getApiConfig().rhKey;
        if (!rhKey) return window.StudioModals.openModelsModal(refreshChrome);
        addLog("正在检查 RunningHub 钱包余额并生成即梦 5.5 主角定妆照…");
        try {
          const acct = await window.StudioAI.rhGetAccountStatus(rhKey);
          if (!acct.ok) throw new Error(acct.error);
          const prompt = window.StudioAI.buildDramaPrompt({ title: dr.title, genre: dr.genre, isCast: true, castRole: "lead" });
          const r = await window.StudioAI.rhGenerateImage(rhKey, { prompt, aspect: dr.aspect, walletCny: acct.walletCny, onLog: addLog });
          const blob = await fetch(r.url).then((x) => x.blob());
          dr.castFiles.lead = blob;
          dr.castPreviews.lead = r.url;
          addLog(`✅ 主角定妆照生成成功（实耗约 ¥${Number(r.actualCny || 0.23).toFixed(2)}）`);
          renderVip(root);
        } catch (e) {
          addLog("❌ " + e.message);
          toast(e.message);
        }
      });
    });

    document.getElementById("drAiScriptBtn")?.addEventListener("click", () => {
      requireVip("VIP 导演编剧", async () => {
        addLog("正在向云端拉取 VIP 专属导演秘方并调用你的写稿大模型创作分镜…");
        try {
          const recp = await window.StudioCloud.getDirectorRecipe({ kind: "drama_script", genre: dr.genre, segCount: 6, segSec: dr.segSec });
          if (!recp?.ok) throw new Error(recp?.error || "获取 VIP 导演秘方失败");
          const res = await window.StudioAI.chatLlm({
            systemPrompt: recp.systemPrompt,
            userPrompt: `剧名/创意：${dr.title}\n请输出 6 镜紧凑反转短剧分镜。`,
          });
          const j = window.StudioAI.extractJson(res.content, false);
          if (!j?.shots?.length) throw new Error("分镜脚本格式异常，请重试");
          dr.title = j.title || dr.title;
          dr.shots = j.shots.map((s, i) => ({ ...s, idx: i + 1, tier: s.suggestedTier || "mid", imageUrl: "", videoUrl: "" }));
          addLog(`✅ VIP 导演已写出《${dr.title}》共 ${dr.shots.length} 镜分镜`);
          renderVip(root);
        } catch (e) {
          addLog("❌ " + e.message);
          toast(e.message);
        }
      });
    });

    async function shootSingleShot(index) {
      const rhKey = window.StudioDB.getApiConfig().rhKey;
      if (!rhKey) {
        toast("请先绑定你自己的 RunningHub 企业共享密钥");
        return window.StudioModals.openModelsModal(refreshChrome);
      }
      const sh = budget.shots[index];
      if (!sh || sh.tier === "free") {
        addLog(`第 ${index + 1} 镜为免费空镜，跳过云端算力扣费`);
        return;
      }
      const acct = await window.StudioAI.rhGetAccountStatus(rhKey);
      if (!acct.ok) throw new Error(acct.error);
      window.StudioDB.saveApiConfig({ rhAccount: acct });
      refreshChrome();

      // 上传本镜所需角色/商品槽位参考图
      const refUrls = [];
      const refFileNames = [];
      const roleNotes = [];
      const mask = Array.isArray(sh.slotMask) ? sh.slotMask : ["lead"];
      for (const slot of mask) {
        const f = dr.castFiles[slot];
        if (f) {
          const up = await window.StudioAI.rhUploadBlob(rhKey, f, `${slot}.png`);
          refUrls.push(up.downloadUrl);
          if (up.fileName) refFileNames.push(up.fileName);
          roleNotes.push(slot === "product" ? "锁定商品外观细节" : (slot === "partner" ? "锁定搭档人物脸型" : "锁定主角人物脸型"));
        }
      }

      addLog(`🎬 第 ${index + 1} 镜开拍：先出即梦 5.5 2K 锁脸首帧…`);
      const imgPrompt = window.StudioAI.buildDramaPrompt({
        title: dr.title, say: sh.dialogue, genre: dr.genre,
        shotType: sh.shotType, visualDesc: sh.visualDesc, roleNotes: roleNotes.join("，"),
        isVideo: false,
      });
      const imgRes = await window.StudioAI.rhGenerateImage(rhKey, {
        prompt: imgPrompt, aspect: dr.aspect, refUrls, walletCny: acct.walletCny, onLog: addLog,
      });
      dr.shots[index].imageUrl = imgRes.url;

      addLog(`✅ 第 ${index + 1} 镜首帧就绪，正在上传首帧并调用金鱼 H3（${sh.tier}档）生成原声视频…`);
      const firstBlob = await fetch(imgRes.url).then((r) => r.blob());
      const firstUp = await window.StudioAI.rhUploadBlob(rhKey, firstBlob, `shot_${index + 1}_first.png`);
      const vidPrompt = window.StudioAI.buildDramaPrompt({
        title: dr.title, say: sh.dialogue, genre: dr.genre,
        shotType: sh.shotType, visualDesc: sh.visualDesc, roleNotes: roleNotes.join("，"),
        isVideo: true, nativeAudio: Boolean(sh.dialogue),
      });
      const vidRes = await window.StudioAI.rhGenerateJinyuH3(rhKey, {
        prompt: vidPrompt,
        firstFrameFileName: firstUp.fileName,
        firstFrameUrl: firstUp.downloadUrl,
        lockRefFileNames: refFileNames,
        aspect: dr.aspect,
        duration: dr.segSec,
        tier: sh.tier,
        walletCny: Math.max(0, acct.walletCny - Number(imgRes.actualCny || 0.28)),
        onLog: addLog,
      });
      dr.shots[index].videoUrl = vidRes.url;
      addLog(`🎉 第 ${index + 1} 镜原声视频完成（实耗约 ¥${(Number(imgRes.actualCny || 0.28) + Number(vidRes.actualCny || 0.63)).toFixed(2)}）`);
    }

    body.querySelectorAll("[data-shot-shoot]").forEach((b) => {
      b.addEventListener("click", () => {
        requireVip("真人短剧单镜试拍", async () => {
          dr.running = true;
          try { await shootSingleShot(Number(b.dataset.shotShoot)); }
          catch (e) { addLog("❌ " + e.message); toast(e.message); }
          finally { dr.running = false; renderVip(root); }
        });
      });
    });

    body.querySelectorAll("[data-shot-4k]").forEach((b) => {
      b.addEventListener("click", () => {
        requireVip("4K 高清放大", async () => {
          const idx = Number(b.dataset.shot4k);
          const rhKey = window.StudioDB.getApiConfig().rhKey;
          try {
            const acct = await window.StudioAI.rhGetAccountStatus(rhKey);
            const r = await window.StudioAI.rhUpscale4K(rhKey, { videoUrl: dr.shots[idx].videoUrl, walletCny: acct.walletCny, onLog: addLog });
            dr.shots[idx].videoUrl = r.url;
            addLog(`✅ 第 ${idx + 1} 镜已升级 4K 超清！`);
            renderVip(root);
          } catch (e) { addLog("❌ " + e.message); toast(e.message); }
        });
      });
    });

    document.getElementById("drRunAllBtn")?.addEventListener("click", () => {
      requireVip("VIP 一键拍全剧", async () => {
        if (!confirm(`确认按预估约 ¥${budget.grandTotal.toFixed(2)}（从你的 RunningHub 钱包实扣）拍摄全部 ${budget.shots.length} 镜吗？`)) return;
        dr.running = true;
        renderVip(root);
        try {
          for (let i = 0; i < dr.shots.length; i++) {
            if (dr.shots[i].videoUrl) continue;
            await shootSingleShot(i);
          }
          toast("🎉 全部镜头拍摄完成！可点击下方一键拼接完整短剧成片");
        } catch (e) {
          addLog("❌ 已中断防超支：" + e.message);
          toast(e.message);
        } finally {
          dr.running = false;
          renderVip(root);
        }
      });
    });

    document.getElementById("drConcatBtn")?.addEventListener("click", async () => {
      const urls = dr.shots.map((s) => s.videoUrl).filter(Boolean);
      const subs = dr.shots.filter((s) => s.videoUrl).map((s) => s.dialogue || "");
      if (!urls.length) return toast("还没有已拍好的镜头");
      addLog(`正在浏览器本机把 ${urls.length} 段镜头拼成完整短剧成片…`);
      try {
        const res = await window.StudioRenderer.concatOrTransformVideos({
          filesOrUrls: urls,
          aspect: dr.aspect,
          subtitles: subs,
          onProgress: (p, m) => addLog(`${p}% · ${m}`),
        });
        downloadBlob(res.blob, `${dr.title || "真人短剧"}_成片.${res.ext}`);
        addLog("🎉 整剧拼接完成并已自动下载！");
        toast("🎉 完整真人短剧已拼接下载！");
      } catch (e) {
        addLog("❌ 拼接失败（部分云端链接受跨域限制时，请直接点每镜的「下载本镜」后用「多镜头混剪室」本地拼）：" + e.message);
        toast("已提示备用拼接方式，请看下方日志");
      }
    });
  }

  function renderCalendar(container) {
    const base = new Date();
    const target = new Date(base.getFullYear(), base.getMonth() + state.calMonthOffset, 1);
    const y = target.getFullYear(), m = target.getMonth();
    const firstDow = target.getDay();
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const todayStr = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);

    const cells = [];
    for (let i = 0; i < firstDow; i++) cells.push(`<div class="cal-cell other"></div>`);
    for (let d = 1; d <= daysInMonth; d++) {
      const ds = `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const dayItems = state.calendar.filter((x) => x.date === ds);
      cells.push(`
        <div class="cal-cell ${ds === todayStr ? "today" : ""}" data-cal-date="${ds}">
          <div class="cal-day-num"><span>${d}</span>${ds === todayStr ? `<span class="web-badge">今</span>` : ""}</div>
          ${dayItems.slice(0, 3).map((x) => `<div class="cal-item ${x.status === "done" ? "done" : (x.track === "drama" ? "drama" : "")}" title="${esc(x.title)}">${x.status === "done" ? "✓ " : ""}${esc(x.title)}</div>`).join("")}
        </div>
      `);
    }

    container.innerHTML = `
      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">${y} 年 ${m + 1} 月 · 每日出片日历（点任意日期添加排期）</div>
            <div class="card-sub">登录后自动云端同步，手机和电脑随时查看每天该拍什么、已出几条</div>
          </div>
          <div class="row">
            <button class="btn sm" id="calPrevBtn" type="button">← 上月</button>
            <button class="btn sm" id="calTodayBtn" type="button">回到本月</button>
            <button class="btn sm" id="calNextBtn" type="button">下月 →</button>
          </div>
        </div>
        <div class="cal-grid" style="margin-bottom:6px;">
          ${["日", "一", "二", "三", "四", "五", "六"].map((w) => `<div class="cal-head-cell">周${w}</div>`).join("")}
        </div>
        <div class="cal-grid">${cells.join("")}</div>
      </div>
    `;

    document.getElementById("calPrevBtn")?.addEventListener("click", () => { state.calMonthOffset--; renderCalendar(container); });
    document.getElementById("calTodayBtn")?.addEventListener("click", () => { state.calMonthOffset = 0; renderCalendar(container); });
    document.getElementById("calNextBtn")?.addEventListener("click", () => { state.calMonthOffset++; renderCalendar(container); });
    container.querySelectorAll("[data-cal-date]").forEach((cell) => {
      cell.addEventListener("click", () => {
        const ds = cell.dataset.calDate;
        const dayItems = state.calendar.filter((x) => x.date === ds);
        window.StudioModals.openModal({
          title: `${ds} 出片计划`,
          bodyHtml: `
            <div class="stack">
              <div class="row">
                <input class="input" id="calNewTitle" placeholder="新增当天待拍选题…" />
                <select class="select" id="calNewTrack" style="width:110px;">
                  <option value="edu">知识</option>
                  <option value="news">资讯</option>
                  <option value="drama">短剧</option>
                </select>
                <button class="btn primary" id="calAddBtn" type="button">添加</button>
              </div>
              <div class="stack">
                ${dayItems.length ? dayItems.map((x) => `
                  <div class="row between" style="background:var(--surface-2);padding:9px 12px;border-radius:9px;">
                    <span>${x.status === "done" ? "✅ " : "📌 "}${esc(x.title)}</span>
                    <div class="row">
                      <button class="btn sm" data-cal-go="${esc(x.id)}" type="button">去出片</button>
                      <button class="btn sm danger" data-cal-del="${esc(x.id)}" type="button">删</button>
                    </div>
                  </div>
                `).join("") : `<div class="hint">当天暂无安排，上方输入选题即可加入排期。</div>`}
              </div>
            </div>
          `,
        });
        document.getElementById("calAddBtn")?.addEventListener("click", async () => {
          const t = document.getElementById("calNewTitle").value.trim();
          if (!t) return;
          const rec = { id: "cal_" + Date.now(), date: ds, title: t, track: document.getElementById("calNewTrack").value, status: "planned", note: "" };
          await window.StudioDB.idbPut("calendar", rec);
          state.calendar.push(rec);
          window.StudioCloud.saveCloudCalendar(state.calendar);
          window.StudioModals.closeModal();
          renderCalendar(container);
          toast("已加入每日出片日历");
        });
        document.querySelectorAll("[data-cal-go]").forEach((b) => {
          b.addEventListener("click", () => {
            const it = state.calendar.find((x) => x.id === b.dataset.calGo);
            window.StudioModals.closeModal();
            if (it) sendToCreate({ title: it.title, track: it.track === "news" ? "news" : "edu" });
          });
        });
        document.querySelectorAll("[data-cal-del]").forEach((b) => {
          b.addEventListener("click", async () => {
            await window.StudioDB.idbDelete("calendar", b.dataset.calDel);
            state.calendar = state.calendar.filter((x) => x.id !== b.dataset.calDel);
            window.StudioCloud.saveCloudCalendar(state.calendar);
            window.StudioModals.closeModal();
            renderCalendar(container);
          });
        });
      });
    });
  }

  /* ==================== 视图 6：视觉特效库（20 画风 + 20 动效 + 20 真实配乐试听） ==================== */
  function renderVisuals(root) {
    root.innerHTML = `
      <div class="stack">
        <div class="card" style="padding:14px 16px;">
          <div class="row between wrap">
            <div class="tabs">
              <button class="tab-btn ${state.visualTab === "style" ? "active" : ""}" data-vistab="style" type="button">🎨 20 套差异化画风</button>
              <button class="tab-btn ${state.visualTab === "component" ? "active" : ""}" data-vistab="component" type="button">⚡ 20 套逐帧动效</button>
              <button class="tab-btn ${state.visualTab === "bgm" ? "active" : ""}" data-vistab="bgm" type="button">🎵 20 首原创商用配乐</button>
            </div>
            <span class="pill ok">点「固定选用」立即生效到「开始出片」</span>
          </div>
        </div>
        <div id="visGrid"></div>
      </div>
    `;

    root.querySelectorAll("[data-vistab]").forEach((b) => {
      b.addEventListener("click", () => { state.visualTab = b.dataset.vistab; renderVisuals(root); });
    });

    const grid = document.getElementById("visGrid");

    if (state.visualTab === "bgm") {
      grid.innerHTML = `<div class="grid-2">${window.StudioConfig.BGMS.map((b) => `
        <div class="bgm-card ${state.create.bgmId === b.id ? "selected" : ""}">
          <button class="bgm-play" data-bgm-play="${b.id}" type="button">${state.playingBgmId === b.id ? "■" : "▶"}</button>
          <div style="flex:1;min-width:0;">
            <div style="font-weight:750;font-size:13.5px;">${b.code} · ${esc(b.name)}</div>
            <div class="hint" style="font-size:12px;">${esc(b.bpm)} · 免署名商用 · ${esc(b.note)}</div>
          </div>
          <button class="btn sm ${state.create.bgmId === b.id ? "primary" : ""}" data-bgm-use="${b.id}" type="button">${state.create.bgmId === b.id ? "✓ 已选用" : "选用"}</button>
        </div>
      `).join("")}</div>`;

      grid.querySelectorAll("[data-bgm-play]").forEach((b) => {
        b.addEventListener("click", () => {
          const au = document.getElementById("globalAudio");
          const id = b.dataset.bgmPlay;
          if (state.playingBgmId === id) {
            au.pause(); state.playingBgmId = "";
          } else {
            const obj = window.StudioConfig.BGMS.find((x) => x.id === id);
            if (obj) { au.src = obj.audio; au.volume = 0.7; au.play().catch(() => toast("音频加载中，请重试")); state.playingBgmId = id; }
          }
          renderVisuals(root);
        });
      });
      grid.querySelectorAll("[data-bgm-use]").forEach((b) => {
        b.addEventListener("click", () => {
          state.create.bgmId = b.dataset.bgmUse;
          window.StudioDB.savePrefs({ bgmId: state.create.bgmId });
          toast("已固定选用该商用配乐");
          renderVisuals(root);
        });
      });
      return;
    }

    if (state.visualTab === "style") {
      grid.innerHTML = `<div class="grid-4">${window.StudioConfig.STYLES.map((s) => `
        <div class="visual-card ${state.create.styleCode === s.code ? "selected" : ""}">
          <div class="visual-preview"><canvas data-st-canvas="${s.code}" width="320" height="200"></canvas></div>
          <div class="visual-info">
            <div class="visual-name"><span>${s.code} · ${esc(s.name)}</span><span class="pill">${s.track === "news" ? "资讯" : "知识"}</span></div>
            <div class="visual-note">适合：${esc(s.suitable)}</div>
            <button class="btn sm ${state.create.styleCode === s.code ? "primary" : ""}" data-st-use="${s.code}" type="button" style="margin-top:auto;">${state.create.styleCode === s.code ? "✓ 当前画风" : "固定选用"}</button>
          </div>
        </div>
      `).join("")}</div>`;

      window.StudioConfig.STYLES.forEach((s) => {
        const cv = grid.querySelector(`[data-st-canvas="${s.code}"]`);
        if (cv) {
          window.StudioRenderer.renderFrame(cv.getContext("2d"), 320, 200, {
            storyboard: [{ kind: "opener", tag: s.code, headline: s.name, say: s.suitable, dur: 4 }],
            t: 1.4, styleCode: s.code, motionCode: "MC01", subSkinId: "gold", brandTitle: "硅基野人",
          });
        }
      });
      grid.querySelectorAll("[data-st-use]").forEach((b) => {
        b.addEventListener("click", () => {
          state.create.styleCode = b.dataset.stUse;
          window.StudioDB.savePrefs({ styleCode: state.create.styleCode });
          toast(`已切换出片画风为 ${state.create.styleCode}`);
          renderVisuals(root);
        });
      });
      return;
    }

    // 20 套动效
    grid.innerHTML = `<div class="grid-4">${window.StudioConfig.MOTIONS.map((m) => `
      <div class="visual-card ${state.create.motionCode === m.code ? "selected" : ""}">
        <div class="visual-preview"><canvas data-mt-canvas="${m.code}" width="320" height="200"></canvas></div>
        <div class="visual-info">
          <div class="visual-name"><span>${m.code} · ${esc(m.name)}</span></div>
          <div class="visual-note">${esc(m.desc)}</div>
          <button class="btn sm ${state.create.motionCode === m.code ? "primary" : ""}" data-mt-use="${m.code}" type="button" style="margin-top:auto;">${state.create.motionCode === m.code ? "✓ 当前动效" : "固定选用"}</button>
        </div>
      </div>
    `).join("")}</div>`;

    window.StudioConfig.MOTIONS.forEach((m, idx) => {
      const cv = grid.querySelector(`[data-mt-canvas="${m.code}"]`);
      if (cv) {
        const st = window.StudioConfig.STYLES[idx % window.StudioConfig.STYLES.length];
        window.StudioRenderer.renderFrame(cv.getContext("2d"), 320, 200, {
          storyboard: [{ kind: idx % 2 === 0 ? "number" : "compare", tag: m.code, headline: m.name, highlight: "300%", left: "传统剪辑", right: "一键动效", say: m.desc, dur: 4 }],
          t: 0.35, styleCode: st.code, motionCode: m.code, subSkinId: "gold", brandTitle: "硅基野人",
        });
      }
    });
    grid.querySelectorAll("[data-mt-use]").forEach((b) => {
      b.addEventListener("click", () => {
        state.create.motionCode = b.dataset.mtUse;
        window.StudioDB.savePrefs({ motionCode: state.create.motionCode });
        toast(`已固定选用动效 ${state.create.motionCode}`);
        renderVisuals(root);
      });
    });
  }

  /* ==================== 视图 7：工具合集（8 款实用工具） ==================== */
  function renderTools(root) {
    const tools = [
      { id: "cover", icon: "🖼", name: "爆款封面工坊", desc: "20 套画风 + 传底图，3:4 / 4:3 / 9:16 / 16:9 高清 PNG 封面直出" },
      { id: "captions", icon: "✂", name: "断句纠错与 SRT 字幕", desc: "自动纠错口语废话、智能断短句并一键导出标准 .srt 字幕文件" },
      { id: "banned", icon: "🛡", name: "违禁词扫雷与灵感便签", desc: "广告法极限词/引流敏感词实时扫雷替换，随手记灵感同步到出片页" },
      { id: "transform", icon: "📐", name: "画幅转换与防限流去重", desc: "横竖屏互转自动高斯虚化背景防黑边，支持微缩放调色防限流重编码" },
      { id: "concat", icon: "🎞", name: "多镜头混剪室", desc: "浏览器本地直接把多段 MP4 片段顺序拼接导出，原片绝不上传" },
      { id: "voice", icon: "🎙", name: "配音试听与语速测算", desc: "精准算出口播时长，免费中文语音现场试听或用自带 TTS 导 MP3" },
      { id: "huidong", icon: "🌐", name: "60 套会动网页精选", desc: "精选 60 个顶级 3D 交互与硬核科普酷站，找视觉灵感一眼停不住" },
      { id: "rensheng", icon: "🪐", name: "200 条高性价比人生指南", desc: "按分类检索爆款人生建议，点一下直接变成你的下一条口播选题" },
    ];
    root.innerHTML = `
      <div class="stack">
        <div class="tool-grid">
          ${tools.map((t) => `
            <button type="button" class="tool-card" data-open-tool="${t.id}">
              <div class="tool-icon" style="font-size:20px;">${t.icon}</div>
              <strong style="font-size:15px;">${esc(t.name)}</strong>
              <div class="hint">${esc(t.desc)}</div>
            </button>
          `).join("")}
        </div>
        <div class="card">
          <div class="row between wrap">
            <div>
              <div class="card-title">需要离线大原片听写（Whisper）或批量本地重活？</div>
              <div class="card-sub">网页版与 Windows 桌面旗舰版账号、会员权益完全打通，可按需搭配使用</div>
            </div>
            <a class="btn sm primary" href="${esc(window.StudioConfig.DESKTOP_DOWNLOAD_URL)}" target="_blank" rel="noopener">下载 Windows 桌面版 V3.5.13 ↗</a>
          </div>
        </div>
      </div>
    `;
    root.querySelectorAll("[data-open-tool]").forEach((b) => {
      b.addEventListener("click", () => window.StudioModals.openToolModal(b.dataset.openTool));
    });
  }

  function renderCurrentView() {
    const root = document.getElementById("viewRoot");
    if (!root) return;
    if (state.view === "topics") renderTopics(root);
    else if (state.view === "create") renderCreate(root);
    else if (state.view === "factory") renderFactory(root);
    else if (state.view === "works") renderWorks(root);
    else if (state.view === "vip") renderVip(root);
    else if (state.view === "visuals") renderVisuals(root);
    else if (state.view === "tools") renderTools(root);
  }

  async function syncCloudCalendar() {
    if (!isLoggedIn()) return;
    const r = await window.StudioCloud.getCloudCalendar();
    if (r?.ok && Array.isArray(r.items) && r.items.length) {
      for (const it of r.items) await window.StudioDB.idbPut("calendar", it);
      state.calendar = await window.StudioDB.idbGetAll("calendar");
    }
  }

  /* ==================== 应用初始化 ==================== */
  async function boot() {
    const prefs = window.StudioDB.getPrefs();
    applyTheme(prefs.theme);
    Object.assign(state.create, {
      styleCode: prefs.styleCode || "VS13",
      motionCode: prefs.motionCode || "MC14",
      bgmId: prefs.bgmId || "kb-01",
      subSkin: prefs.subSkin || "gold",
      aspect: prefs.aspect || "9x16",
      track: prefs.track || "edu",
    });

    await window.StudioDB.ensureInitialDemo();
    const [fac, wks, imps, cals, seedBili, seedTopics, seedNews] = await Promise.all([
      window.StudioDB.idbGetAll("factory"),
      window.StudioDB.idbGetAll("works"),
      window.StudioDB.idbGetAll("imports"),
      window.StudioDB.idbGetAll("calendar"),
      fetch("./data/bili_seed.json").then((r) => r.json()).catch(() => ({ items: [] })),
      fetch("./data/topics180.json").then((r) => r.json()).catch(() => ({ drama: [] })),
      fetch("./data/hotnews_fallback.json").then((r) => r.json()).catch(() => ({ items: [] })),
    ]);

    state.factory = fac;
    state.works = wks;
    state.imports = imps;
    state.calendar = cals;
    state.biliItems = seedBili.items || [];
    state.dramaItems = seedTopics.drama || [];
    state.newsItems = seedNews.items || [];
    state.user = window.StudioCloud.getCachedUser();

    // 绑定导航与顶栏事件
    document.querySelectorAll("#sidebarNav .nav-btn").forEach((b) => {
      b.addEventListener("click", () => navigate(b.dataset.view));
    });
    document.getElementById("btnMenuToggle")?.addEventListener("click", () => {
      document.getElementById("sidebar").classList.toggle("open");
      document.getElementById("sidebarMask").classList.toggle("open");
    });
    document.getElementById("sidebarMask")?.addEventListener("click", () => {
      document.getElementById("sidebar").classList.remove("open");
      document.getElementById("sidebarMask").classList.remove("open");
    });
    document.getElementById("btnToggleTheme")?.addEventListener("click", () => {
      const cur = document.documentElement.getAttribute("data-theme");
      applyTheme(cur === "dark" ? "light" : "dark");
    });
    document.getElementById("btnOpenModels")?.addEventListener("click", () => window.StudioModals.openModelsModal(() => { refreshChrome(); renderCurrentView(); }));
    document.getElementById("chipLlmStatus")?.addEventListener("click", () => window.StudioModals.openModelsModal(() => { refreshChrome(); renderCurrentView(); }));
    document.getElementById("chipRhStatus")?.addEventListener("click", () => window.StudioModals.openModelsModal(() => { refreshChrome(); renderCurrentView(); }));
    document.getElementById("btnOpenUserCenter")?.addEventListener("click", () => window.StudioModals.openUserCenterModal(() => { state.user = window.StudioCloud.getCachedUser(); refreshChrome(); renderCurrentView(); }));
    document.getElementById("btnTopLogin")?.addEventListener("click", () => {
      if (isLoggedIn()) window.StudioModals.openUserCenterModal(() => { state.user = window.StudioCloud.getCachedUser(); refreshChrome(); renderCurrentView(); });
      else window.StudioModals.openLoginModal(async (u) => { state.user = u; refreshChrome(); await syncCloudCalendar(); renderCurrentView(); });
    });
    document.getElementById("btnTopVip")?.addEventListener("click", () => {
      window.StudioModals.openVipPayModal((u) => { if (u) state.user = u; refreshChrome(); renderCurrentView(); });
    });

    refreshChrome();
    renderCurrentView();

    // 后台静默同步云端账号态与实时最新热榜（绝不卡住首屏秒开！）
    if (window.StudioCloud.getToken()) {
      window.StudioCloud.syncMe().then(async (res) => {
        if (res?.kicked) {
          state.user = null;
          toast(res.reason || "登录状态已过期，请重新登录");
        } else if (res?.ok && res.user) {
          state.user = res.user;
          await syncCloudCalendar();
        }
        refreshChrome();
      });
    }
    Promise.all([window.StudioCloud.fetchHotNews(), window.StudioCloud.fetchBiliPopular()]).then(([hn, bp]) => {
      let changed = false;
      if (hn?.items?.length) { state.newsItems = hn.items; state.liveNewsLoaded = true; changed = true; }
      if (bp?.items?.length) { state.biliItems = bp.items; state.liveBiliLoaded = true; changed = true; }
      if (changed && state.view === "topics") renderCurrentView();
    });
  }

  document.addEventListener("DOMContentLoaded", boot);

  return {
    navigate,
    sendToCreate,
    refreshChrome,
  };
})();
