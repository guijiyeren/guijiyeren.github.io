/* ==========================================================================
   SILICON SAVAGE (硅基野人) · PERSONAL FLAGSHIP INTERACTIVE CONTROLLER
   - Hero: Single calm 4-slide Founder Showroom (only animated stage on page)
   - Below fold: 0 auto-playing videos at rest; calm hover preview on commercial
     proof cards & explicit click-to-play on pipeline stages
   - Interactive Feishu VIP Vault viewer + 2027 Boss Course 16-Lesson Syllabus
   ========================================================================== */

const pPrefersReduced =
  window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const pCanHover =
  window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

/* 1. HERO 4-SLIDE FOUNDER SHOWROOM */
const P_HERO_SLIDES = [
  {
    title: '飞书实战双库 · 13 页免费公开 ＋ 257 页黑金 VIP 总仓',
    meta: '截至 2026-12-21 · 186 期万字原味复盘每日同步灾备 · 免登录先免费验货',
    cover: '../assets/personal/p-vip-vault.webp',
    video: null,
    linkHref: '#feishu',
    linkLabel: '查看 13 页免费地图 ↓'
  },
  {
    title: '个人 AI 协同工作台 · 一人一台电脑调度多 AI 干活',
    meta: 'Obsidian 总控台 ＋ 飞书工作/生活双独立助理 ＋ 教训本防再犯',
    cover: '../assets/p-workbench.webp',
    video: null,
    linkHref: '#pipelines',
    linkLabel: '拆解四大实业线 ↓'
  },
  {
    title: '雾野柚柚 · 自有品牌 AI 穿搭与多场景电商实盘',
    meta: '同一人物跨 6 大真实场景控脸换装 · 手机拍原衣零外拍直出成片',
    cover: '../assets/cases/cover-wuye-outfit-v5.webp',
    video: '../assets/loops/wuye-outfit-v5.mp4',
    linkHref: '#pipelines',
    linkLabel: '看四大实盘演示 ↓'
  },
  {
    title: '真交付硬底气 · 跨行业真实商业片与 3D 交付案例',
    meta: '东方博沃 3D 机柜 · 北京疤康 · 医院 3D 卡通 · 双水湾 4K 双烟花',
    cover: '../assets/cases/bowo-3d-cabinet.webp',
    video: '../assets/loops/hero-bowo-v5.mp4',
    linkHref: '#commercial',
    linkLabel: '看商业真交付底气 ↓'
  }
];

const P_HERO_MS = 8500;
const pHeroState = {
  idx: 0,
  paused: pPrefersReduced,
  hoverPaused: false,
  elapsed: 0,
  lastTick: 0,
  reqId: 0
};

function initPersonalHero() {
  const stage = document.getElementById('pHeroStage');
  const vid = document.getElementById('pHeroVid');
  if (!stage || !vid) return;

  stage.addEventListener('pointerenter', () => { pHeroState.hoverPaused = true; });
  stage.addEventListener('pointerleave', () => {
    pHeroState.hoverPaused = false;
    pHeroState.lastTick = performance.now();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      vid.pause();
      stopAllPersonalBelowVideos();
    } else if (!pHeroState.paused) {
      if (vid.getAttribute('src')) vid.play().catch(() => {});
      pHeroState.lastTick = performance.now();
    }
  });

  setPersonalSlide(0);
  if (!pPrefersReduced) {
    pHeroState.lastTick = performance.now();
    setInterval(tickPersonalHero, 120);
  }
}

function tickPersonalHero() {
  if (pHeroState.paused || pHeroState.hoverPaused || document.hidden) {
    pHeroState.lastTick = performance.now();
    return;
  }
  const now = performance.now();
  pHeroState.elapsed += now - pHeroState.lastTick;
  pHeroState.lastTick = now;

  const bar = document.getElementById('pHeroProgress');
  if (bar) bar.style.width = Math.min(100, (pHeroState.elapsed / P_HERO_MS) * 100).toFixed(1) + '%';

  if (pHeroState.elapsed >= P_HERO_MS) {
    setPersonalSlide((pHeroState.idx + 1) % P_HERO_SLIDES.length);
  }
}

function setPersonalSlide(index) {
  const s = P_HERO_SLIDES[index];
  if (!s) return;

  pHeroState.idx = index;
  pHeroState.elapsed = 0;
  pHeroState.lastTick = performance.now();
  const reqId = ++pHeroState.reqId;

  const frame = document.getElementById('pHeroFrame');
  const cover = document.getElementById('pHeroCover');
  const vid = document.getElementById('pHeroVid');
  const titleEl = document.getElementById('pHeroTitle');
  const metaEl = document.getElementById('pHeroMeta');
  const linkEl = document.getElementById('pHeroLink');
  const bar = document.getElementById('pHeroProgress');

  if (bar) bar.style.width = '0%';
  if (titleEl) titleEl.textContent = s.title;
  if (metaEl) metaEl.textContent = s.meta;
  if (linkEl) {
    linkEl.textContent = s.linkLabel;
    linkEl.setAttribute('href', s.linkHref);
  }

  document.querySelectorAll('#pHeroTabs .hswitch').forEach((b, i) => {
    b.classList.toggle('active', i === index);
    b.setAttribute('aria-selected', i === index ? 'true' : 'false');
  });

  if (frame) frame.classList.remove('video-ready');
  if (cover) {
    cover.src = s.cover;
    cover.alt = s.title;
  }
  if (vid) {
    vid.pause();
    if (s.video && !pHeroState.paused) {
      vid.setAttribute('poster', s.cover);
      vid.setAttribute('src', s.video);
      vid.load();
      const onPlay = () => {
        if (pHeroState.reqId !== reqId) return;
        vid.removeEventListener('playing', onPlay);
        if (frame) frame.classList.add('video-ready');
      };
      vid.addEventListener('playing', onPlay);
      vid.play().catch(() => {});
    } else {
      vid.removeAttribute('src');
    }
  }
}

function togglePersonalHero(btn) {
  const vid = document.getElementById('pHeroVid');
  const frame = document.getElementById('pHeroFrame');
  pHeroState.paused = !pHeroState.paused;
  if (pHeroState.paused) {
    if (vid) vid.pause();
    if (frame) frame.classList.remove('video-ready');
    btn.textContent = '▶ 播放';
  } else {
    const s = P_HERO_SLIDES[pHeroState.idx];
    if (s && s.video && vid) {
      if (!vid.getAttribute('src')) {
        vid.setAttribute('src', s.video);
        vid.load();
      }
      vid.play().then(() => { if (frame) frame.classList.add('video-ready'); }).catch(() => {});
    }
    pHeroState.lastTick = performance.now();
    btn.textContent = '❚❚ 暂停';
  }
}

/* 2. FEISHU VIP VAULT PREVIEW SWITCHER */
function switchVaultPreview(btn, key) {
  btn.parentElement.querySelectorAll('.lsw').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  document.querySelectorAll('#vipVaultVis img').forEach(im => {
    im.classList.toggle('active', im.dataset.vkey === key);
  });
}

/* 3. FOUR PIPELINES STAGE + ON-DEMAND PLAY (ZERO AUTOPLAY BELOW FOLD) */
function stopAllPersonalBelowVideos() {
  document.querySelectorAll('.media-mode-pane.is-playing').forEach(pane => {
    const v = pane.querySelector('video.stage-vid');
    if (v) v.pause();
    pane.classList.remove('is-playing');
  });
  document.querySelectorAll('.stage-play-btn').forEach(b => {
    b.classList.remove('is-playing');
    b.textContent = b.dataset.playLabel || '▶ 播放实测样片';
  });
  document.querySelectorAll('.proof-card .gcard-media.is-playing').forEach(m => {
    const v = m.querySelector('video.hover-vid');
    if (v) { v.pause(); v.currentTime = 0; }
    m.classList.remove('is-playing');
  });
}

function selectPersonalPillar(key) {
  stopAllPersonalBelowVideos();
  document.querySelectorAll('#pPillarTabs .ptab').forEach(b => {
    b.classList.toggle('active', b.dataset.tab === key);
  });
  document.querySelectorAll('#pipelines .stage-panel').forEach(p => {
    p.classList.toggle('active', p.id === 'p-panel-' + key);
  });
}

function setPersonalStageMode(btn, mode) {
  stopAllPersonalBelowVideos();
  btn.parentElement.querySelectorAll('.lsw').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  const container = btn.closest('.stage-vis');
  if (!container) return;

  let activePane = null;
  container.querySelectorAll('.media-mode-pane').forEach(p => {
    const ok = p.dataset.mode === mode;
    p.classList.toggle('active', ok);
    if (ok) activePane = p;
  });

  const lbl = container.querySelector('.stage-ctrl-label');
  if (lbl && activePane && activePane.dataset.label) lbl.textContent = activePane.dataset.label;

  const playBtn = container.querySelector('.stage-ctrl-bar .stage-play-btn');
  if (playBtn) {
    const hasVid = !!(activePane && activePane.querySelector('video.stage-vid'));
    playBtn.classList.toggle('is-hidden', !hasVid);
  }
}

function togglePersonalStageVideo(btn) {
  const container = btn.closest('.stage-vis');
  if (!container) return;
  const pane = container.querySelector('.media-mode-pane.active');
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
    stopAllPersonalBelowVideos();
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

/* 4. CALM HOVER-TO-PLAY ON COMMERCIAL PROOF CARDS */
function initProofHover() {
  if (!pCanHover || pPrefersReduced) return;
  let timer = null;
  let active = null;
  let req = 0;

  document.querySelectorAll('.proof-card').forEach(card => {
    const media = card.querySelector('.gcard-media');
    const src = media ? media.dataset.preview : null;
    if (!media || !src) return;

    card.addEventListener('pointerenter', () => {
      clearTimeout(timer);
      const id = ++req;
      timer = setTimeout(() => {
        if (req !== id) return;
        if (active && active !== media) {
          const ov = active.querySelector('video.hover-vid');
          if (ov) { ov.pause(); ov.currentTime = 0; }
          active.classList.remove('is-playing');
        }
        active = media;
        let vid = media.querySelector('video.hover-vid');
        if (!vid) {
          vid = document.createElement('video');
          vid.className = 'hover-vid';
          vid.muted = true;
          vid.loop = true;
          vid.playsInline = true;
          vid.preload = 'auto';
          vid.src = src;
          media.appendChild(vid);
        }
        const show = () => {
          if (req !== id) { vid.pause(); return; }
          vid.removeEventListener('playing', show);
          media.classList.add('is-playing');
        };
        vid.addEventListener('playing', show);
        vid.play().catch(() => {});
      }, 160);
    });

    card.addEventListener('pointerleave', () => {
      clearTimeout(timer);
      req++;
      const vid = media.querySelector('video.hover-vid');
      if (vid) { vid.pause(); vid.currentTime = 0; }
      media.classList.remove('is-playing');
      if (active === media) active = null;
    });
  });
}

/* 5. 2027 AI BOSS COURSE · 4-PART 16-LESSON SYLLABUS */
const BOSS_SYLLABUS = {
  p1: [
    { no: '第 01 节', take: '看懂自家最先上 AI 的 4 个环节', title: '先看我这一年用 AI 干成的事', desc: '拉过自家 4 条实业线＋多行业商业全案真实省钱账，不谈虚概念，先建立真信任。' },
    { no: '第 02 节', take: '带走《老板避坑 5 不买清单》', title: '花小钱买经验，哪些坑别自己踩', desc: '拆透招错人、乱买年费与全交 AI 不验货的五大烧钱坑，翻开真实教训本逐条复盘。' },
    { no: '第 03 节', take: '带走派活「三句话标准法」', title: '老板别亲手干，要学会定标准', desc: '把老板从熬夜抠图剪片里拉出来，切回定要求、定合格线、最终拍板的董事长位置。' },
    { no: '第 04 节', take: '带走《岗位留存文件夹模板》', title: '人会走，AI 干活的规矩留得下', desc: '把干活样板与避坑规矩写成标准文档，新员工或新 AI 第一天读完就能按老规矩出活。' }
  ],
  p2: [
    { no: '第 05 节', take: '附月更《2027 选型表 · 文字栏》', title: '写方案写文案：2027 顶尖 AI 怎么挑', desc: '分清重活决策与日常批量写稿分别用哪家模型，现场演示怎么验数字、查出处不瞎编。' },
    { no: '第 06 节', take: '带走《视频与数字人验收 3 标准》', title: '拍视频短剧数字人：2027 谁最能打', desc: '拆清主流视频模型与数字人各自长短板，同图同词对比翻车与合格片，算清真实抽卡总价。' },
    { no: '第 07 节', take: '带走《商品图与 3D 零失真验货单》', title: '商品图穿搭和 3D：怎么选才不失真', desc: '解决电商最怕的货不对板与色差变脸，现场演雾野柚柚穿搭锁版型与 3D 展示闭环。' },
    { no: '第 08 节', take: '带走《建站与小工具验收清单》', title: '造官网做小工具：一句话出样怎么验', desc: '省掉几万外包建站费，一天先看可点真样机，盯死手机适配、表单收信与改字效率。' }
  ],
  p3: [
    { no: '第 09 节', take: '带走《新品上新省钱分工表》', title: '电商与实体新品：怎么少拍少改省大头', desc: '十年电商实盘分工：哪步必须手机真拍留原件，哪步交 AI 批出场景图与短视频。' },
    { no: '第 10 节', take: '带走《企业全案物料拆解单》', title: '企业宣传片外包：换成短剧更有人看', desc: '把几万块没人看的传统宣传片，升级成一套卖点吃出大片、短剧、科普与手册的组合拳。' },
    { no: '第 11 节', take: '带走《老板轻量自媒体周运行表》', title: '自媒体获客：一份素材怎么多平台跑', desc: '老板不用天天出镜守号，定好样板让一份真实素材自动出横竖封面并发多平台。' },
    { no: '第 12 节', take: '带走《杂活交 AI 安全顺序表》', title: '客服、报表、对账：先甩哪件杂活最稳', desc: '严守「先只读汇总＋写草稿、严禁直接改账乱回」红线，把重复杂活安全交给 AI。' }
  ],
  p4: [
    { no: '第 13 节', take: '模板① 派活单 ＋ 模板② 验收单', title: 'AI 会瞎编？派活单＋先验货再放行', desc: '先下带边界的派活单，干完让第二家 AI 对照原件挑错，合格才交到老板面前。' },
    { no: '第 14 节', take: '模板③ 公司教训本模板', title: '建自家教训本，AI 越用越像老员工', desc: '公司踩一次坑记一行进教训本，派活前先读再干，彻底解决同一个错误反复犯的麻烦。' },
    { no: '第 15 节', take: '模板④ 三道硬刹车审批清单', title: '出门远程控全局：花钱外发删资料必点头', desc: '不用守着电脑，手机一句话远程派活看结果；凡涉花钱、对外发、删改重要资料必须老板点头。' },
    { no: '第 16 节', take: '模板⑤ 30 天省钱试跑计划表', title: '带走你公司的 30 天省钱试跑计划', desc: '回去只挑 1 个最花钱或最费人的环节试跑 30 天，定好预算、验收日与集体直播用法。' }
  ]
};

function renderBossSyllabus(partKey, btn) {
  if (btn) {
    btn.parentElement.querySelectorAll('.syl-tab').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
  }
  const host = document.getElementById('bossSyllabusGrid');
  const list = BOSS_SYLLABUS[partKey] || BOSS_SYLLABUS.p1;
  if (!host) return;
  host.innerHTML = list.map(item => `
    <div class="syl-item">
      <div class="syl-item-top">
        <span class="syl-no">${item.no}</span>
        <span class="syl-take">${item.take}</span>
      </div>
      <strong>${item.title}</strong>
      <p>${item.desc}</p>
    </div>
  `).join('');
}

function copyPersonalEmail(btn) {
  const email = '154647@qq.com';
  const done = () => {
    const old = btn.textContent;
    btn.textContent = '已复制 154647@qq.com ✓';
    setTimeout(() => { btn.textContent = old; }, 2200);
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(email).then(done).catch(done);
  } else {
    done();
  }
}

document.addEventListener('DOMContentLoaded', () => {
  initPersonalHero();
  initProofHover();
  renderBossSyllabus('p1');
});
