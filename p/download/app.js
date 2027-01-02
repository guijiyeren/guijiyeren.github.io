(function () {
  const ITEMS = window.CATALOG_ITEMS || [];
  const META = window.MEDIA_STUDIO_META || {
    canonicalUrl: "https://guijiyeren.com/p/download/#media-studio",
    keywords: "原创自研软件 自研软件 硅基野人自媒体全自动系统 V3.5.13 Windows",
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

  // Lightbox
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
    modal.querySelector(".gy-lb-badge").textContent = cur.badge || "界面示例";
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

  // Auto-clean pending text once netdisk swapper replaces official button on #media-studio
  const swCard = document.getElementById("media-studio");
  if (swCard && !swCard.querySelector('[data-channel="official"]')) {
    const infoEl = swCard.querySelector(".info");
    if (infoEl) infoEl.textContent = "Windows 10/11 64位 · 约 205 MB";
    const statusText = swCard.querySelector(".sw-chan-status");
    if (statusText) statusText.textContent = "网盘通道已启用";
  }

  // All 8 categories: EXACTLY 6 Chinese characters each!
  const CAT_DEFS = [
    { num: "00", category: "原创自研软件", theme: "sw" },
    { num: "01", category: "解压互动游戏", theme: "c1" },
    { num: "02", category: "趣味互动卡片", theme: "c2" },
    { num: "03", category: "同款技能合集", theme: "c3" },
    { num: "04", category: "实战工具桌宠", theme: "c4" },
    { num: "05", category: "三维课件大屏", theme: "c5" },
    { num: "06", category: "打包合集彩蛋", theme: "c6" },
    { num: "07", category: "复刻提示词库", theme: "c7" }
  ];

  const themeOf = (cat) => (CAT_DEFS.find((c) => c.category === cat) || { theme: "c1" }).theme;
  const countByCat = (cat) => (cat === "原创自研软件" ? 1 : ITEMS.filter((x) => x.category === cat).length);
  const totalCount = 1 + ITEMS.length;

  const norm = (s) => (s || "").toLowerCase().replace(/\s+/g, "");

  let curCat = "全部";
  const PAGE_SIZE = 18;
  let visibleLimit = PAGE_SIZE;

  const sideAll = document.getElementById("side-all");
  const sideCats = document.getElementById("side-cats");
  const mCats = document.getElementById("m-cats");
  const groupSw = document.getElementById("group-software");
  const itemsFeed = document.getElementById("items-feed");
  const loadMoreWrap = document.getElementById("load-more-wrap");
  const btnLoadMore = document.getElementById("btn-load-more");
  const emptyBox = document.getElementById("empty-box");
  const qInput = document.getElementById("q");
  const qClear = document.getElementById("q-clear");
  const pageTitle = document.getElementById("page-title");
  const pageSub = document.getElementById("page-sub");

  function renderNav() {
    sideAll.innerHTML =
      `<button type="button" class="nav-item" data-cat="全部" aria-pressed="${curCat === '全部'}">` +
      `<span class="ni-l"><span class="ni-name">全部免费资源</span></span>` +
      `<span class="ni-cnt">${totalCount}</span></button>`;

    sideCats.innerHTML = CAT_DEFS.map((c) => {
      const cnt = countByCat(c.category);
      return (
        `<button type="button" class="nav-item" data-cat="${c.category}" aria-pressed="${curCat === c.category}">` +
        `<span class="ni-l"><span class="ni-num">${c.num}</span><span class="ni-name">${c.category}</span></span>` +
        `<span class="ni-cnt">${cnt}</span></button>`
      );
    }).join("");

    mCats.innerHTML = [
      `<button type="button" data-cat="全部" aria-pressed="${curCat === '全部'}">全部 (${totalCount})</button>`,
      ...CAT_DEFS.map((c) => {
        const cnt = countByCat(c.category);
        return `<button type="button" data-cat="${c.category}" aria-pressed="${curCat === c.category}">${c.category} (${cnt})</button>`;
      })
    ].join("");
  }

  function renderItemCard(it) {
    const theme = themeOf(it.category);
    const isPortrait = it.orient === "portrait";
    let thumbHtml = "";
    if (it.cover && isPortrait) {
      thumbHtml =
        `<button type="button" class="res-thumb is-portrait" data-item-zoom="${it.id}" aria-label="查看大图：${it.title}">` +
        `<img class="thumb-bg" src="${it.cover}" alt="" aria-hidden="true" loading="lazy">` +
        `<img class="thumb-fg" src="${it.cover}" alt="${it.title}" loading="lazy">` +
        `<span class="orient-tag">竖版</span></button>`;
    } else if (it.cover) {
      thumbHtml =
        `<button type="button" class="res-thumb is-landscape" data-item-zoom="${it.id}" aria-label="查看大图：${it.title}">` +
        `<img src="${it.cover}" alt="${it.title}" loading="lazy"></button>`;
    } else {
      thumbHtml =
        `<div class="thumb-card-typo theme-${theme}">` +
        `<span class="tct-top"><b>${it.issue || it.num}</b><em>${it.format}</em></span>` +
        `<strong>${it.title}</strong>` +
        `<small>${it.category}</small></div>`;
    }

    // Netdisk-ready action slot: renders real Quark / Baidu buttons once URLs are filled, NEVER redirects to Feishu!
    let actHtml = "";
    if (it.quarkUrl || it.baiduUrl) {
      if (it.quarkUrl) {
        actHtml += `<a class="cta" data-channel="quark" href="${it.quarkUrl}" target="_blank" rel="noopener noreferrer">夸克网盘下载<svg class="ico" aria-hidden="true"><use href="#get"/></svg></a>`;
      }
      if (it.baiduUrl) {
        actHtml += `<a class="cta" data-channel="baidu" href="${it.baiduUrl}" target="_blank" rel="noopener noreferrer">百度网盘下载<svg class="ico" aria-hidden="true"><use href="#get"/></svg></a>`;
      }
      actHtml += `<div class="info">${it.format} · ${it.size}</div>`;
    } else {
      actHtml =
        `<div class="btn-wait" aria-disabled="true">网盘即将开放</div>` +
        `<div class="info">百度/夸克审核通过后挂载</div>`;
    }

    return (
      `<article class="res-item" id="${it.id}">` +
      `<div class="res-main">${thumbHtml}` +
      `<div class="res-info">` +
      `<div class="res-meta">` +
      `<span class="tag-cat ${theme}">${it.category}</span>` +
      `<span class="tag-ver">${it.format}</span>` +
      `<span>${it.size}</span>` +
      `<span>更新 ${it.date}</span>` +
      `</div>` +
      `<div class="res-title-row"><h2>${it.title}</h2></div>` +
      `<p class="res-desc">${it.summary}</p>` +
      `</div>` +
      `<div class="res-act">${actHtml}</div>` +
      `</div></article>`
    );
  }

  function renderFeed() {
    const rawQ = qInput.value.trim();
    const q = norm(rawQ);
    qClear.hidden = !rawQ;

    const swMatch =
      (curCat === "全部" || curCat === "原创自研软件") &&
      (!q || norm(META.keywords).includes(q));
    groupSw.hidden = !swMatch;

    const matchedItems = ITEMS.filter((it) => {
      if (curCat !== "全部" && it.category !== curCat) return false;
      if (!q) return true;
      return norm(it.title + it.category + it.summary + it.fileName + it.format + it.date).includes(q);
    }).sort((a, b) => b.date.localeCompare(a.date));

    const totalMatches = (swMatch ? 1 : 0) + matchedItems.length;
    const shownItems = matchedItems.slice(0, visibleLimit);
    const remaining = matchedItems.length - shownItems.length;

    pageTitle.textContent = rawQ ? `搜索「${rawQ}」` : curCat === "全部" ? "全部免费资源" : curCat;
    pageSub.textContent = totalMatches
      ? rawQ
        ? `共找到 ${totalMatches} 项匹配资源 · 按最近更新时间排列`
        : `共 ${totalMatches} 项资源 · 哪个刚更新一眼看清（每项独立配图）`
      : `没有找到与「${rawQ}」匹配的资源`;

    emptyBox.hidden = totalMatches > 0;
    if (!totalMatches) {
      document.getElementById("empty-title").textContent = `没有找到「${rawQ}」`;
    }

    if (!shownItems.length) {
      itemsFeed.innerHTML = "";
      loadMoreWrap.hidden = true;
      return;
    }

    // Group individual items by their own update date (newest date on top!)
    const groups = new Map();
    for (const it of shownItems) {
      if (!groups.has(it.date)) groups.set(it.date, []);
      groups.get(it.date).push(it);
    }

    const usePortraitGrid = curCat === "趣味互动卡片" && !rawQ;

    itemsFeed.innerHTML = [...groups.entries()]
      .map(([date, list], idx) => {
        const isFirstAndNoSw = idx === 0 && !swMatch;
        return (
          `<section class="date-group">` +
          `<div class="date-label">` +
          `<span class="date-dot ${isFirstAndNoSw ? "" : "old"}" aria-hidden="true"></span>` +
          `<span class="date-text">${date}</span>` +
          `<span class="date-note">${date === "2026-12-29" ? "本批更新" : "更新"} · ${list.length} 项${usePortraitGrid ? " · 竖版视图" : ""}</span>` +
          `<span class="date-line" aria-hidden="true"></span></div>` +
          `<div class="res-list ${usePortraitGrid ? "is-portrait-grid" : ""}">${list.map(renderItemCard).join("")}</div>` +
          `</section>`
        );
      })
      .join("");

    if (remaining > 0) {
      loadMoreWrap.hidden = false;
      btnLoadMore.textContent = `加载更多资源（还有 ${remaining} 项）`;
    } else {
      loadMoreWrap.hidden = true;
    }
  }

  function update() {
    renderNav();
    renderFeed();
  }

  [sideAll, sideCats, mCats].forEach((el) =>
    el.addEventListener("click", (e) => {
      const b = e.target.closest("[data-cat]");
      if (!b) return;
      curCat = b.dataset.cat;
      qInput.value = "";
      visibleLimit = PAGE_SIZE;
      update();
      window.scrollTo({ top: 0, behavior: "smooth" });
    })
  );

  qInput.addEventListener("input", () => {
    if (qInput.value.trim()) curCat = "全部";
    visibleLimit = PAGE_SIZE;
    update();
  });
  qClear.onclick = () => {
    qInput.value = "";
    curCat = "全部";
    visibleLimit = PAGE_SIZE;
    update();
    qInput.focus();
  };
  document.getElementById("empty-reset").onclick = () => {
    qInput.value = "";
    curCat = "全部";
    visibleLimit = PAGE_SIZE;
    update();
  };
  btnLoadMore.onclick = () => {
    visibleLimit += 24;
    renderFeed();
  };

  document.querySelector(".main").addEventListener("click", (e) => {
    if (e.target.closest("[data-sw-gallery]")) {
      openGallery(
        META.screenshots.map((x) => ({ ...x, badge: "软件界面示例" })),
        0
      );
      return;
    }
    const iz = e.target.closest("[data-item-zoom]");
    if (iz) {
      const item = ITEMS.find((x) => x.id === iz.dataset.itemZoom);
      if (item && item.cover) {
        openGallery([{ src: item.cover, title: item.title, caption: item.summary, badge: item.category }], 0);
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
      tog.classList.toggle("active", willOpen);
      tog.setAttribute("aria-expanded", String(willOpen));
      tog.textContent = willOpen ? "收起说明与校验 ▴" : "更新说明与校验 ▾";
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

  function jumpHash() {
    if (location.hash === "#media-studio") {
      curCat = "全部";
      qInput.value = "";
      visibleLimit = PAGE_SIZE;
      update();
      document.getElementById("media-studio")?.scrollIntoView({ block: "start" });
    }
  }
  window.addEventListener("hashchange", jumpHash);
  window.addEventListener("pageshow", jumpHash);

  update();
})();
