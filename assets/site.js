/* ==========================================================================
   SILICON SAVAGE (硅基野人) · V5 UNOBSTRUCTED GALLERY, CALM MOTION & REELS
   - Hero: Single calm curated 4-work showcase with smooth fade switching
   - Below the fold: 100% unobstructed 16:10 covers at rest -> Hover 4.5s preview
     -> Click opens Lightbox with 11–16s multi-scene Highlight Reel + 6–7 stills
   ========================================================================== */

const prefersReducedMotion =
  window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const canFineHover =
  window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

/* ==========================================================================
   1. HERO CURATED 4-WORK SHOWCASE SWITCHER (ONLY ACTIVE ANIMATED STAGE)
   ========================================================================== */
const HERO_SLIDES = [
  {
    id: 'bowo',
    code: '01',
    tab: '东方博沃全案',
    title: '东方博沃 · 20 周年集团全案（大片 / 双短剧 / 3D）',
    meta: '工业制造与 B2B · 重点标杆全案 · 3 组完整交付专题',
    cover: './assets/cases/bowo-3d-cabinet.webp',
    video: './assets/loops/hero-bowo-v5.mp4',
    actionType: 'dossier',
    actionTarget: 'bowo-flagship',
    actionLabel: '看 15s 精华与 6 图 ↗'
  },
  {
    id: 'scifi',
    code: '02',
    tab: '4K 锁脸短剧',
    title: '4K 锁脸科幻短剧 ·《九成人用 AI 全错了》＋《明年接班》',
    meta: '影视传媒与品牌短剧 · 同一主角跨镜零飘移 · 院线级强反转连载',
    cover: './assets/cases/cover-scifi-drama-v8.webp',
    video: './assets/loops/loop-scifi-drama-v8.mp4',
    actionType: 'dossier',
    actionTarget: 'scifi-drama-4k',
    actionLabel: '看 9s 精华与 6 图 ↗'
  },
  {
    id: 'shenxin',
    code: '03',
    tab: '奢石展厅全案',
    title: '杭州申鑫奢石 · 60fps 奢石宫殿大片与《石头不说谎》短剧',
    meta: '建材家居与高端展厅 · 实体大板长廊实景还原 · 原生口型同步短剧',
    cover: './assets/cases/cover-shenxin-v6.webp',
    video: './assets/loops/loop-shenxin-v6.mp4',
    actionType: 'dossier',
    actionTarget: 'shenxin-marble',
    actionLabel: '看 9s 精华与 6 图 ↗'
  },
  {
    id: 'wuye',
    code: '04',
    tab: '电商穿搭口播',
    title: '雾野柚柚 · 同一人物六大实景穿搭量产 72+ 条与 AI 口播',
    meta: '电商服装与产品 · 零外拍锁版型同脸 · 实景换装短片与街头口播带货',
    cover: './assets/cases/cover-wuye-outfit-v5.webp',
    video: './assets/loops/wuye-outfit-v5.mp4',
    actionType: 'dossier',
    actionTarget: 'wuye-youyou-ecom',
    actionLabel: '看 9s 精华与 7 图 ↗'
  }
];

const HERO_DURATION_MS = 8500;
const heroState = {
  idx: 0,
  paused: prefersReducedMotion,
  hoverPaused: false,
  timer: null,
  elapsed: 0,
  lastTick: 0,
  reqId: 0
};

function initHeroShowcase() {
  const frame = document.getElementById('heroReelFrame');
  const vid = document.getElementById('heroReelVid');
  const stage = document.getElementById('heroStage');
  if (!frame || !vid || !stage) return;

  stage.addEventListener('pointerenter', () => { heroState.hoverPaused = true; });
  stage.addEventListener('pointerleave', () => {
    heroState.hoverPaused = false;
    heroState.lastTick = performance.now();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      vid.pause();
      stopAllBelowFoldVideos();
    } else if (!heroState.paused) {
      vid.play().catch(() => {});
      heroState.lastTick = performance.now();
    }
  });

  setHeroSlide(0, false);

  if (!prefersReducedMotion) {
    heroState.lastTick = performance.now();
    heroState.timer = setInterval(tickHeroProgress, 120);
  }
}

function tickHeroProgress() {
  const modal = document.getElementById('caseModal');
  if (heroState.paused || heroState.hoverPaused || document.hidden || (modal && modal.classList.contains('open'))) {
    heroState.lastTick = performance.now();
    return;
  }
  const now = performance.now();
  heroState.elapsed += now - heroState.lastTick;
  heroState.lastTick = now;

  const bar = document.getElementById('heroProgressBar');
  const pct = Math.min(100, (heroState.elapsed / HERO_DURATION_MS) * 100);
  if (bar) bar.style.width = pct.toFixed(1) + '%';

  if (heroState.elapsed >= HERO_DURATION_MS) {
    setHeroSlide((heroState.idx + 1) % HERO_SLIDES.length, false);
  }
}

function setHeroSlide(index, manual = true) {
  const slide = HERO_SLIDES[index];
  if (!slide) return;

  heroState.idx = index;
  heroState.elapsed = 0;
  heroState.lastTick = performance.now();
  const reqId = ++heroState.reqId;

  const frame = document.getElementById('heroReelFrame');
  const cover = document.getElementById('heroReelCover');
  const vid = document.getElementById('heroReelVid');
  const titleEl = document.getElementById('heroReelTitle');
  const metaEl = document.getElementById('heroReelMeta');
  const linkEl = document.getElementById('heroReelLink');
  const bar = document.getElementById('heroProgressBar');

  if (bar) bar.style.width = '0%';
  if (titleEl) titleEl.textContent = slide.title;
  if (metaEl) metaEl.textContent = slide.meta;
  if (linkEl) {
    linkEl.textContent = slide.actionLabel;
    linkEl.onclick = (e) => {
      e.preventDefault();
      if (slide.actionType === 'dossier') openCaseDossier(slide.actionTarget, 0);
      else selectPillar(slide.actionTarget, true);
    };
  }

  document.querySelectorAll('.hero-reel-tabs .hswitch').forEach((btn, i) => {
    btn.classList.toggle('active', i === index);
    btn.setAttribute('aria-selected', i === index ? 'true' : 'false');
  });

  if (frame) frame.classList.remove('video-ready');
  if (cover) {
    cover.src = slide.cover;
    cover.alt = slide.title;
  }

  if (vid) {
    vid.pause();
    vid.setAttribute('poster', slide.cover);
    if (!heroState.paused) {
      vid.setAttribute('src', slide.video);
      vid.load();
      const onReady = () => {
        if (heroState.reqId !== reqId) return;
        vid.removeEventListener('playing', onReady);
        if (frame) frame.classList.add('video-ready');
      };
      vid.addEventListener('playing', onReady);
      vid.play().catch(() => {});
    } else {
      vid.removeAttribute('src');
    }
  }
}

function toggleHeroReel(btn) {
  const vid = document.getElementById('heroReelVid');
  const frame = document.getElementById('heroReelFrame');
  if (!vid) return;

  heroState.paused = !heroState.paused;
  if (heroState.paused) {
    vid.pause();
    if (frame) frame.classList.remove('video-ready');
    btn.textContent = '▶ 播放';
  } else {
    const slide = HERO_SLIDES[heroState.idx];
    if (slide && !vid.getAttribute('src')) {
      vid.setAttribute('src', slide.video);
      vid.load();
    }
    vid.play().then(() => {
      if (frame) frame.classList.add('video-ready');
    }).catch(() => {});
    heroState.lastTick = performance.now();
    btn.textContent = '❚❚ 暂停';
  }
}

/* ==========================================================================
   2. BELOW-THE-FOLD CALM HOVER-TO-PLAY CONTROLLER (ZERO AUTOPLAY JITTER!)
   ========================================================================== */
const hoverState = {
  timer: null,
  activeCard: null,
  reqId: 0
};

function stopCardPreview(card) {
  if (!card) return;
  const media = card.querySelector('.gcard-media');
  const vid = media ? media.querySelector('video.hover-vid') : null;
  if (vid) {
    vid.pause();
    vid.currentTime = 0;
  }
  if (media) media.classList.remove('is-playing');
}

function stopAllBelowFoldVideos() {
  clearTimeout(hoverState.timer);
  hoverState.reqId++;
  if (hoverState.activeCard) {
    stopCardPreview(hoverState.activeCard);
    hoverState.activeCard = null;
  }
  document.querySelectorAll('.media-mode-pane.is-playing').forEach(pane => {
    const v = pane.querySelector('video.stage-vid');
    if (v) v.pause();
    pane.classList.remove('is-playing');
  });
  document.querySelectorAll('.stage-play-btn').forEach(btn => {
    btn.classList.remove('is-playing');
    btn.textContent = btn.dataset.playLabel || '▶ 播放实测样片';
  });
}

function bindCardHoverPreview(card) {
  if (!card || !canFineHover || prefersReducedMotion) return;
  const media = card.querySelector('.gcard-media');
  const previewSrc = media ? media.dataset.preview : null;
  if (!media || !previewSrc) return;

  card.addEventListener('pointerenter', () => {
    clearTimeout(hoverState.timer);
    const reqId = ++hoverState.reqId;

    hoverState.timer = setTimeout(() => {
      if (hoverState.reqId !== reqId) return;
      if (hoverState.activeCard && hoverState.activeCard !== card) {
        stopCardPreview(hoverState.activeCard);
      }
      hoverState.activeCard = card;

      let vid = media.querySelector('video.hover-vid');
      if (!vid) {
        vid = document.createElement('video');
        vid.className = 'hover-vid';
        vid.muted = true;
        vid.loop = true;
        vid.playsInline = true;
        vid.preload = 'auto';
        vid.src = previewSrc;
        media.appendChild(vid);
      }

      const reveal = () => {
        if (hoverState.reqId !== reqId) {
          vid.pause();
          return;
        }
        vid.removeEventListener('playing', reveal);
        media.classList.add('is-playing');
      };
      vid.addEventListener('playing', reveal);
      vid.play().catch(() => {});
    }, 160);
  });

  card.addEventListener('pointerleave', () => {
    clearTimeout(hoverState.timer);
    hoverState.reqId++;
    stopCardPreview(card);
    if (hoverState.activeCard === card) hoverState.activeCard = null;
  });
}

/* ==========================================================================
   3. FOUR PIPELINES STAGE & CONTACT HELPERS (ZERO OVERLAYS OVER ARTWORK!)
   ========================================================================== */
function selectPillar(key, scrollIntoView = false) {
  stopAllBelowFoldVideos();
  document.querySelectorAll('.pillar-tabs .ptab').forEach(b => {
    b.classList.toggle('active', b.dataset.tab === key);
  });
  document.querySelectorAll('.stage-panel').forEach(p => {
    p.classList.toggle('active', p.id === 'panel-' + key);
  });
  if (scrollIntoView) {
    const el = document.getElementById('pipelines');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function setStageMode(btn, mode) {
  stopAllBelowFoldVideos();
  btn.parentElement.querySelectorAll('.lsw').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');

  const container = btn.closest('.stage-vis, .hero-vis-card');
  if (!container) return;

  let activePane = null;
  container.querySelectorAll('.media-mode-pane').forEach(p => {
    const match = p.dataset.mode === mode;
    p.classList.toggle('active', match);
    if (match) activePane = p;
  });

  const labelEl = container.querySelector('.stage-ctrl-label');
  if (labelEl && activePane && activePane.dataset.label) {
    labelEl.textContent = activePane.dataset.label;
  }

  const playBtn = container.querySelector('.stage-ctrl-bar .stage-play-btn');
  if (playBtn) {
    const hasVid = !!(activePane && activePane.querySelector('video.stage-vid'));
    playBtn.classList.toggle('is-hidden', !hasVid);
  }
}

function toggleStageVideo(btn) {
  const container = btn.closest('.stage-vis, .hero-vis-card') || btn.closest('.media-mode-pane');
  if (!container) return;
  const pane = container.classList.contains('media-mode-pane')
    ? container
    : container.querySelector('.media-mode-pane.active');
  if (!pane) return;
  const vid = pane.querySelector('video.stage-vid');
  if (!vid) return;

  const playLbl = btn.dataset.playLabel || '▶ 播放实测样片';
  const pauseLbl = btn.dataset.pauseLabel || '❚❚ 暂停样片';

  if (pane.classList.contains('is-playing')) {
    vid.pause();
    pane.classList.remove('is-playing');
    btn.classList.remove('is-playing');
    btn.textContent = playLbl;
  } else {
    stopAllBelowFoldVideos();
    if (!vid.getAttribute('src') && vid.dataset.src) {
      vid.setAttribute('src', vid.dataset.src);
      vid.load();
    }
    vid.play().then(() => {
      pane.classList.add('is-playing');
      btn.classList.add('is-playing');
      btn.textContent = pauseLbl;
    }).catch(() => {});
  }
}

function copyBusinessEmail(btn) {
  const email = '154647@qq.com';
  const done = () => {
    const old = btn.textContent;
    btn.textContent = '已复制 154647@qq.com ✓';
    setTimeout(() => { btn.textContent = old; }, 2200);
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(email).then(done).catch(() => {
      const ta = document.createElement('textarea');
      ta.value = email;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      done();
    });
  } else {
    done();
  }
}

const SW_MODS = {
  topic: {
    t: '行业爆款选题结构拆解',
    d: '自动抓取对标高完播结构与开场钩子，输出可直接确认开拍的商业选题排期。',
    tags: ['日采对标结构', '高留存开头拆解']
  },
  script: {
    t: '去 AI 味商业口播脚本',
    d: '彻底清除播音腔与空话套话，按品牌真实行业口吻输出高转化口播文案。',
    tags: ['彻底去 AI 味', '保留一线实操细节']
  },
  review: {
    t: '双 AI 跨家审稿 · 合规预检',
    d: '写稿与审稿模型分离，开机前筛查广告法常见极限词与高危表述，降低拒审返工风险。',
    tags: ['违禁词自动标红', '开机前先过合规关']
  },
  cover: {
    t: '双比例防裁切封面排字',
    d: '同步输出 3:4 竖版与 4:3 横版商业封面，贴合手机首屏安全区一眼抓人。',
    tags: ['3:4 / 4:3 双版齐出', '手机首屏防裁切']
  },
  pub: {
    t: '多平台标题与话题批量适配',
    d: '按各平台规范自动改写标题与话题标签，一套商业成片高效复用全渠道。',
    tags: ['一套成片多端复用', '减少重复人工操作']
  }
};

function selectMod(k) {
  const m = SW_MODS[k];
  if (!m) return;
  document.querySelectorAll('.atab').forEach(b => b.classList.toggle('active', b.dataset.mod === k));
  const t = document.getElementById('swTitle');
  const d = document.getElementById('swDesc');
  const g = document.getElementById('swTags');
  if (t) t.textContent = m.t;
  if (d) d.textContent = m.d;
  if (g) g.innerHTML = m.tags.map(x => `<b>${x}</b>`).join('');
}

/* ==========================================================================
   4. INDUSTRY-FIRST -> CLIENT-NAME GALLERY (PURE UNOBSTRUCTED 16:10 COVERS)
   ========================================================================== */
const caseState = {
  filter: 'all',
  activeCase: null,
  slideIdx: 0
};

function initCaseGallery() {
  const data = window.SS_CASES_DATA;
  const tabsEl = document.getElementById('caseFilterTabs');
  const hostEl = document.getElementById('industryGroupsHost');
  if (!data || !tabsEl || !hostEl) return;

  const counts = {};
  data.cases.forEach(c => { counts[c.industry] = (counts[c.industry] || 0) + 1; });

  const allTab = `<button class="ptab active" type="button" data-ind="all" onclick="filterIndustry('all')">全部八大行业<em>${data.cases.length}</em></button>`;
  const indTabs = data.industries.map(ind => {
    const cnt = counts[ind.id] || 0;
    return `<button class="ptab" type="button" data-ind="${ind.id}" onclick="filterIndustry('${ind.id}')">${ind.short}<em>${cnt}</em></button>`;
  }).join('');

  tabsEl.innerHTML = allTab + indTabs;
  renderIndustryGroups();
}

function filterIndustry(indId) {
  stopAllBelowFoldVideos();
  caseState.filter = indId;
  document.querySelectorAll('#caseFilterTabs .ptab').forEach(b => {
    b.classList.toggle('active', b.dataset.ind === indId);
  });
  renderIndustryGroups();
}

function renderSingleIndustryCard(c) {
  const specTags = (c.specs || []).slice(0, 2).map(s => `<span>${s.k} · ${s.v}</span>`).join('');
  return `
    <article class="gcard feature-row" onclick="openCaseDossier('${c.id}', 0)" tabindex="0" role="button" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openCaseDossier('${c.id}', 0);}">
      <div class="gcard-media" data-preview="${c.loop}">
        <img class="case-cover" src="${c.cover}" alt="${c.brand} ${c.title}" loading="lazy">
      </div>
      <div class="gcard-body">
        <div>
          <div class="gcard-client-row">
            <span class="gcard-client">${c.brand}</span>
            <span class="gcard-count">片花 + ${c.gallery.length} 图</span>
          </div>
          <h4 class="gcard-title" style="margin-top:10px;">${c.title}</h4>
          <p class="gcard-summary">${c.summary}</p>
          <div class="gcard-specs-line">${specTags}</div>
        </div>
        <div class="gcard-action">
          <span>悬停快览 · 点开看精华片花与 ${c.gallery.length} 张大图</span>
          <span>→</span>
        </div>
      </div>
    </article>`;
}

function renderCompactCard(c) {
  return `
    <article class="gcard" onclick="openCaseDossier('${c.id}', 0)" tabindex="0" role="button" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openCaseDossier('${c.id}', 0);}">
      <div class="gcard-media" data-preview="${c.loop}">
        <img class="case-cover" src="${c.cover}" alt="${c.brand} ${c.title}" loading="lazy">
      </div>
      <div class="gcard-body">
        <div class="gcard-client-row">
          <span class="gcard-client">${c.brand}</span>
          <span class="gcard-count">片花 + ${c.gallery.length} 图</span>
        </div>
        <h4 class="gcard-title">${c.title}</h4>
        <p class="gcard-deliver">${c.deliverShort}</p>
        <div class="gcard-action"><span>悬停快览 · 看精华与 ${c.gallery.length} 图</span><span>→</span></div>
      </div>
    </article>`;
}

function renderIndustryGroups() {
  const data = window.SS_CASES_DATA;
  const hostEl = document.getElementById('industryGroupsHost');
  if (!data || !hostEl) return;

  const visibleIndustries = caseState.filter === 'all'
    ? data.industries
    : data.industries.filter(ind => ind.id === caseState.filter);
  const totalInd = String(data.industries.length).padStart(2, '0');

  hostEl.innerHTML = visibleIndustries.map(ind => {
    const items = data.cases.filter(c => c.industry === ind.id);
    if (!items.length) return '';
    const bodyHtml = items.length === 1
      ? renderSingleIndustryCard(items[0])
      : items.length === 2
        ? `<div class="ind-grid-2">${items.map(renderCompactCard).join('')}</div>`
        : `<div class="ind-grid-3">${items.map(renderCompactCard).join('')}</div>`;

    return `
      <div class="ind-group" id="ind-${ind.id}">
        <div class="ind-header">
          <div class="ind-title-wrap">
            <span class="ind-code mono">${ind.code} / ${totalInd}</span>
            <h3>${ind.label}</h3>
          </div>
          <span class="ind-sub">${ind.sub}</span>
        </div>
        ${bodyHtml}
      </div>`;
  }).join('');

  hostEl.querySelectorAll('.gcard').forEach(bindCardHoverPreview);
}

/* ==========================================================================
   5. ARCHITECTURAL LIGHTBOX MODAL (11–16s HIGHLIGHT REEL + 6–7 CURATED STILLS)
   ========================================================================== */
function openCaseDossier(caseId, startIdx = 0) {
  const data = window.SS_CASES_DATA;
  const modal = document.getElementById('caseModal');
  if (!data || !modal) return;
  const c = data.cases.find(item => item.id === caseId);
  if (!c) return;

  stopAllBelowFoldVideos();
  const heroVid = document.getElementById('heroReelVid');
  if (heroVid) heroVid.pause();

  caseState.activeCase = c;
  caseState.slideIdx = startIdx;

  document.getElementById('cmInd').textContent = `${c.industryLabel} · ${c.brand} · ${c.statusTag || '商业交付'}`;
  document.getElementById('cmTitle').textContent = c.title;
  document.getElementById('cmClient').textContent = c.client;
  document.getElementById('cmDesc').textContent = c.summary;
  document.getElementById('cmSpecs').innerHTML = c.specs.map(s =>
    `<div class="cspec"><span>${s.k}</span><strong>${s.v}</strong></div>`
  ).join('');
  document.getElementById('cmDeliv').innerHTML = c.deliverables.map(d => `<li>${d}</li>`).join('');

  renderDossierSlide(startIdx);
  modal.classList.add('open');
  document.body.style.overflow = 'hidden';
}

function renderDossierSlide(idx) {
  const c = caseState.activeCase;
  if (!c) return;
  const total = 1 + c.gallery.length;
  caseState.slideIdx = (idx + total) % total;

  const stage = document.getElementById('cmStage');
  const cap = document.getElementById('cmCap');
  const thumbs = document.getElementById('cmThumbs');

  if (stage) {
    if (caseState.slideIdx === 0) {
      const autoAttr = prefersReducedMotion ? '' : 'autoplay';
      const src = c.reel || c.loop;
      stage.innerHTML = `<video src="${src}" poster="${c.cover}" ${autoAttr} loop muted playsinline controls style="width:100%;height:100%;object-fit:contain;"></video>`;
      if (cap) cap.textContent = `多镜精华片花 · ${c.brand}（可拖动进度条查看，下方翻看 ${c.gallery.length} 张高清核心图）`;
    } else {
      const g = c.gallery[caseState.slideIdx - 1];
      stage.innerHTML = `<img src="${g.img}" alt="${g.caption}">`;
      if (cap) cap.textContent = `精选核心图 ${caseState.slideIdx} / ${c.gallery.length} · ${g.caption}`;
    }
  }

  if (thumbs) {
    const loopBtn = `
      <button class="cthumb ${caseState.slideIdx === 0 ? 'active' : ''}" type="button" onclick="renderDossierSlide(0)" aria-label="精华片花">
        <img src="${c.cover}" alt="精华片花">
        <span class="cthumb-tag">精华片花</span>
      </button>`;
    const stillBtns = c.gallery.map((g, i) => `
      <button class="cthumb ${caseState.slideIdx === i + 1 ? 'active' : ''}" type="button" onclick="renderDossierSlide(${i + 1})" aria-label="精选图 ${i + 1}">
        <img src="${g.img}" alt="${g.caption}">
      </button>`).join('');
    thumbs.innerHTML = loopBtn + stillBtns;
  }
}

function closeCaseDossier() {
  const modal = document.getElementById('caseModal');
  if (!modal) return;
  modal.querySelectorAll('video').forEach(v => v.pause());
  modal.classList.remove('open');
  document.body.style.overflow = '';

  const heroVid = document.getElementById('heroReelVid');
  if (heroVid && !heroState.paused) heroVid.play().catch(() => {});
}

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeCaseDossier();
  const cm = document.getElementById('caseModal');
  if (cm && cm.classList.contains('open')) {
    if (e.key === 'ArrowRight') renderDossierSlide(caseState.slideIdx + 1);
    if (e.key === 'ArrowLeft') renderDossierSlide(caseState.slideIdx - 1);
  }
});

document.addEventListener('DOMContentLoaded', () => {
  initHeroShowcase();
  initCaseGallery();
});
