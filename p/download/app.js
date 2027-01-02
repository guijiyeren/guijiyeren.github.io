(function () {
  const SECTIONS = window.FEISHU_SECTIONS || [];
  const META = window.MEDIA_STUDIO_META || {
    canonicalUrl: "https://guijiyeren.com/p/download/#media-studio",
    feishuLibrary: "https://guijiyeren.feishu.cn/wiki/Si02wJ6PhioYXek4zLOcfmygnBj",
    keywords: "自研软件 硅基野人自媒体全自动系统 V3.5.13 Windows",
    screenshots: []
  };

  let toastTimer;
  function showToast(msg) {
    let el = document.getElementById("gy-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "gy-toast";
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2400);
  }

  async function copyText(text, okMsg) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(okMsg || "已复制到剪贴板");
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
        showToast(okMsg || "已复制到剪贴板");
      } catch {
        window.prompt("请手动复制：", text);
      }
      ta.remove();
    }
  }

  // Lightbox (supports single wall image or multi-slide software screenshots)
  let galleryList = [];
  let galleryIdx = 0;
  function ensureLightbox() {
    let modal = document.getElementById("gy-lightbox");
    if (modal) return modal;
    modal = document.createElement("div");
    modal.id = "gy-lightbox";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.innerHTML =
      '<div class="gy-lb-backdrop"></div>' +
      '<div class="gy-lb-dialog">' +
      '<button type="button" class="gy-lb-close" aria-label="关闭大图">✕ 关闭</button>' +
      '<div class="gy-lb-imgwrap"><img src="" alt=""><span class="gy-lb-badge"></span></div>' +
      '<div class="gy-lb-foot">' +
      '<div class="gy-lb-meta"><strong></strong><p></p></div>' +
      '<div class="gy-lb-nav" hidden><button type="button" data-step="-1">← 上一张</button><span class="gy-lb-pos"></span><button type="button" data-step="1">下一张 →</button></div>' +
      '</div></div>';
    document.body.appendChild(modal);
    const close = () => {
      modal.classList.remove("open");
      document.body.style.overflow = "";
    };
    modal.querySelector(".gy-lb-backdrop").onclick = close;
    modal.querySelector(".gy-lb-close").onclick = close;
    modal.querySelector(".gy-lb-nav").addEventListener("click", (e) => {
      const b = e.target.closest("[data-step]");
      if (!b || galleryList.length < 2) return;
      galleryIdx = (galleryIdx + Number(b.dataset.step) + galleryList.length) % galleryList.length;
      renderSlide(modal);
    });
    document.addEventListener("keydown", (e) => {
      if (!modal.classList.contains("open")) return;
      if (e.key === "Escape") close();
      if (e.key === "ArrowLeft" && galleryList.length > 1) {
        galleryIdx = (galleryIdx - 1 + galleryList.length) % galleryList.length;
        renderSlide(modal);
      }
      if (e.key === "ArrowRight" && galleryList.length > 1) {
        galleryIdx = (galleryIdx + 1) % galleryList.length;
        renderSlide(modal);
      }
    });
    return modal;
  }

  function renderSlide(modal) {
    const cur = galleryList[galleryIdx];
    if (!cur) return;
    const img = modal.querySelector("img");
    img.src = cur.src;
    img.alt = cur.title || "";
    modal.querySelector(".gy-lb-badge").textContent = cur.badge || "软件界面示例";
    modal.querySelector("strong").textContent = cur.title || "";
    modal.querySelector("p").textContent = cur.caption || "";
    const nav = modal.querySelector(".gy-lb-nav");
    if (galleryList.length > 1) {
      nav.hidden = false;
      modal.querySelector(".gy-lb-pos").textContent = `${galleryIdx + 1} / ${galleryList.length}`;
    } else {
      nav.hidden = true;
    }
  }

  function openGallery(items, startIdx) {
    const modal = ensureLightbox();
    galleryList = items;
    galleryIdx = startIdx || 0;
    renderSlide(modal);
    modal.classList.add("open");
    document.body.style.overflow = "hidden";
  }

  // If netdisk auto-swapper replaced official link, clean up the "审核中" text automatically
  const swCard = document.getElementById("media-studio");
  if (swCard && !swCard.querySelector('[data-channel="official"]')) {
    const infoEl = swCard.querySelector(".info");
    if (infoEl) infoEl.textContent = "Windows 10/11 64位 · 约 205 MB";
    const statusText = swCard.querySelector(".sw-chan-status");
    if (statusText) statusText.textContent = "网盘通道已启用";
  }

  const norm = (s) => (s || "").toLowerCase().replace(/\s+/g, "");
  const cleanFileLabel = (filename) => {
    const m = filename.match(/\.([a-zA-Z0-9]+)$/);
    return {
      ext: m ? m[1].toUpperCase() : "文件",
      base: filename.replace(/\.[a-zA-Z0-9]+$/, "").replace(/_/g, " ")
    };
  };

  const CAT_LIST = [
    { num: "00", category: "自研软件", count: "1" },
    ...SECTIONS.map((s) => ({ num: s.num, category: s.category, count: s.items.length ? String(s.items.length) : "合集" }))
  ];
  const totalCount = 1 + SECTIONS.reduce((acc, s) => acc + s.items.length, 0);

  let curCat = "全部";
  const openDrawers = new Set();

  const sideAll = document.getElementById("side-all");
  const sideCats = document.getElementById("side-cats");
  const mCats = document.getElementById("m-cats");
  const groupSw = document.getElementById("group-software");
  const feishuFeed = document.getElementById("feishu-feed");
  const emptyBox = document.getElementById("empty-box");
  const qInput = document.getElementById("q");
  const qClear = document.getElementById("q-clear");
  const pageTitle = document.getElementById("page-title");
  const pageSub = document.getElementById("page-sub");

  function renderNav() {
    sideAll.innerHTML =
      `<button type="button" class="nav-item" data-cat="全部" aria-pressed="${curCat === '全部'}">` +
      `<span class="ni-l"><span class="ni-name">全部免费资源</span></span>` +
      `<span class="ni-cnt">${totalCount}+</span></button>`;

    sideCats.innerHTML = CAT_LIST.map((c) =>
      `<button type="button" class="nav-item" data-cat="${c.category}" aria-pressed="${curCat === c.category}">` +
      `<span class="ni-l"><span class="ni-num">${c.num}</span><span class="ni-name">${c.category}</span></span>` +
      `<span class="ni-cnt">${c.count}</span></button>`
    ).join("");

    mCats.innerHTML = [
      `<button type="button" data-cat="全部" aria-pressed="${curCat === '全部'}">全部 (${totalCount}+)</button>`,
      ...CAT_LIST.map((c) =>
        `<button type="button" data-cat="${c.category}" aria-pressed="${curCat === c.category}">${c.category}${c.count !== '合集' ? ' (' + c.count + ')' : ''}</button>`
      )
    ].join("");
  }

  function renderSectionCard(s, q, autoExpand) {
    const isExpanded = autoExpand || openDrawers.has(s.id);
    const matched = q ? s.items.filter((it) => norm(it.name + it.kind).includes(q)) : s.items;
    const showItems = matched.length ? matched : s.items;

    const thumb = s.cover
      ? `<button type="button" class="res-thumb" data-wall="${s.id}" aria-label="放大查看 ${s.category} 视觉预览墙">` +
        `<img src="${s.cover}" alt="${s.title} 预览图" loading="lazy">` +
        `<span class="thumb-badge">成品实拍墙 · 点击大图</span></button>`
      : `<div class="thumb-text-cover"><b>07 · PROMPTS</b><span>复刻提示词库</span><small>往期视频指令集中存档</small></div>`;

    const drawer = s.items.length
      ? `<div class="res-drawer" id="drawer-${s.id}" ${isExpanded ? "" : "hidden"}>` +
        `<div class="file-list-head">` +
        `<span>${q && matched.length ? `匹配到 ${matched.length} 项（共 ${s.items.length} 项）` : `共 ${s.items.length} 份已公开附件（点击直达飞书对应分区展开下载）`}</span>` +
        `<a href="${s.url}" target="_blank" rel="noopener">在飞书中查看整组 ↗</a></div>` +
        `<div class="file-grid">${showItems.map((it) => {
          const { base, ext } = cleanFileLabel(it.name);
          const hit = !!(q && norm(it.name + it.kind).includes(q));
          return `<a class="file-row ${hit ? "hit" : ""}" href="${it.url || s.url}" target="_blank" rel="noopener" title="${it.name}">` +
            `<span class="file-name">${base}</span><span class="file-ext">${ext}</span></a>`;
        }).join("")}</div></div>`
      : "";

    return (
      `<article class="res-item" id="sec-${s.id}">` +
      `<div class="res-main">${thumb}` +
      `<div class="res-info">` +
      `<div class="res-meta"><span class="tag-cat">${s.num} · ${s.category}</span><span class="tag-ver">${s.badge}</span><span>${s.format}</span></div>` +
      `<div class="res-title-row"><h2>${s.title}</h2></div>` +
      `<p class="res-desc">${s.summary}</p>` +
      `<div class="res-links">` +
      (s.cover ? `<button type="button" class="link-btn" data-wall="${s.id}">查看大图预览</button>` : "") +
      (s.items.length ? `<button type="button" class="link-btn ${isExpanded ? "active" : ""}" data-toggle="${s.id}" aria-expanded="${isExpanded}">${isExpanded ? `收起全部 ${s.items.length} 项 ▴` : `展开清单 (${s.items.length}) ▾`}</button>` : "") +
      `</div></div>` +
      `<div class="res-act">` +
      `<a class="btn-dl outline" href="${s.url}" target="_blank" rel="noopener">${s.items.length ? "前往飞书下载 ↗" : "前往飞书复制 ↗"}</a>` +
      `<div class="info">飞书公开免费直取</div>` +
      `</div></div>${drawer}</article>`
    );
  }

  function renderAll() {
    const rawQ = qInput.value.trim();
    const q = norm(rawQ);
    qClear.hidden = !rawQ;

    const swMatch = (curCat === "全部" || curCat === "自研软件") && (!q || norm(META.keywords).includes(q));
    groupSw.hidden = !swMatch;

    const matchedSecs = SECTIONS.filter((s) => {
      if (curCat !== "全部" && s.category !== curCat) return false;
      if (!q) return true;
      return norm(s.category + s.title + s.summary + s.items.map((i) => i.name).join(" ")).includes(q);
    });

    const autoExpand = curCat !== "全部" || !!q;

    if (matchedSecs.length) {
      feishuFeed.hidden = false;
      feishuFeed.innerHTML =
        `<section class="date-group">` +
        `<div class="date-label"><span class="date-dot old" aria-hidden="true"></span>` +
        `<span class="date-text">2026-12-29</span><span class="date-note">视频同款成品库同步整理</span><span class="date-line" aria-hidden="true"></span></div>` +
        `<div class="res-list">${matchedSecs.map((s) => renderSectionCard(s, q, autoExpand)).join("")}</div>` +
        `</section>`;
    } else {
      feishuFeed.hidden = true;
      feishuFeed.innerHTML = "";
    }

    const hitGroups = (swMatch ? 1 : 0) + matchedSecs.length;
    const hitItems = (swMatch ? 1 : 0) + matchedSecs.reduce((sum, s) => {
      if (!q) return sum + (s.items.length || 1);
      const c = s.items.filter((it) => norm(it.name + it.kind).includes(q)).length;
      return sum + (c || s.items.length || 1);
    }, 0);

    pageTitle.textContent = rawQ ? `搜索「${rawQ}」` : (curCat === "全部" ? "全部免费资源" : curCat);
    pageSub.textContent = hitGroups
      ? (rawQ ? `在 ${hitGroups} 个分类中找到相关资源（共 ${hitItems} 项）` : `共 ${hitGroups} 个板块 · ${hitItems}+ 份公开成品 · 最新更新排在最前`)
      : `没有找到与「${rawQ}」匹配的资源`;

    emptyBox.hidden = hitGroups > 0;
    if (!hitGroups) {
      document.getElementById("empty-title").textContent = `没有找到「${rawQ}」`;
    }
  }

  function update() {
    renderNav();
    renderAll();
  }

  [sideAll, sideCats, mCats].forEach((el) =>
    el.addEventListener("click", (e) => {
      const b = e.target.closest("[data-cat]");
      if (!b) return;
      curCat = b.dataset.cat;
      qInput.value = "";
      update();
      window.scrollTo({ top: 0, behavior: "smooth" });
    })
  );

  qInput.addEventListener("input", () => {
    if (qInput.value.trim()) curCat = "全部";
    update();
  });
  qClear.onclick = () => {
    qInput.value = "";
    curCat = "全部";
    update();
    qInput.focus();
  };
  document.getElementById("empty-reset").onclick = () => {
    qInput.value = "";
    curCat = "全部";
    update();
  };

  // Delegated actions for both static software card & dynamic Feishu sections
  document.querySelector(".main").addEventListener("click", (e) => {
    if (e.target.closest("[data-sw-gallery]")) {
      openGallery(
        META.screenshots.map((x) => ({ ...x, badge: "软件界面示例" })),
        0
      );
      return;
    }
    const wall = e.target.closest("[data-wall]");
    if (wall) {
      const sec = SECTIONS.find((x) => x.id === wall.dataset.wall);
      if (sec && sec.cover) {
        openGallery([{ src: sec.cover, title: sec.title, caption: sec.summary, badge: "成品实拍墙" }], 0);
      }
      return;
    }
    const tog = e.target.closest("[data-toggle]");
    if (tog) {
      const id = tog.dataset.toggle;
      const drawer = document.getElementById("drawer-" + id);
      if (!drawer) return;
      const willOpen = drawer.hidden;
      drawer.hidden = !willOpen;
      if (willOpen) openDrawers.add(id);
      else openDrawers.delete(id);
      tog.classList.toggle("active", willOpen);
      tog.setAttribute("aria-expanded", String(willOpen));
      if (id === "media-studio") {
        tog.textContent = willOpen ? "收起说明与校验 ▴" : "更新说明与校验 ▾";
      } else {
        const sec = SECTIONS.find((x) => x.id === id);
        tog.textContent = willOpen ? `收起全部 ${sec.items.length} 项 ▴` : `展开清单 (${sec.items.length}) ▾`;
      }
      return;
    }
    if (e.target.closest("[data-copy-url]")) {
      copyText(META.canonicalUrl, "已复制下载页地址，可发到电脑打开");
      return;
    }
    const sha = e.target.closest("[data-copy-sha]");
    if (sha) {
      copyText(sha.dataset.copySha, "已复制 SHA-256 校验值");
    }
  });

  // Hash anchor support (e.g. #media-studio from Feishu 02 / 04)
  function jumpHash() {
    if (location.hash === "#media-studio") {
      curCat = "全部";
      qInput.value = "";
      update();
      document.getElementById("media-studio")?.scrollIntoView({ block: "start" });
    }
  }
  window.addEventListener("hashchange", jumpHash);
  window.addEventListener("pageshow", jumpHash);

  update();
})();
