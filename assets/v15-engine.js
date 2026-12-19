/* ==========================================================================
   SILICON SAVAGE · V15 纯净飞书统一海报画廊引擎（零多余叠字 / 悬停平滑播片）
   - 画册视图：直接呈现 3:2 飞书原版统一暗黑海报（零重复文字、零角标噪音）
   - 看板视图：5 大赛道均衡分栏（每栏满 3 组），紧凑 3:2 可播海报
   - 清单视图：极简索引履历表，一眼扫完客户、交付物与在线试看
   - 悬停 180ms 淡入静音预览视频（零位移不抖动）；点击弹出多视频影院抽屉
   ========================================================================== */

(function () {
  const D = window.SS_V15_DATA;
  if (!D) return;

  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fineHover = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  let activeTrack = 'all';
  let activeView = 'gallery';
  let hoverTimer = null;
  let playingBox = null;
  let modalCase = null;

  const esc = (s) =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  function stopHover() {
    clearTimeout(hoverTimer);
    if (!playingBox) return;
    const v = playingBox.querySelector('video');
    playingBox.classList.remove('is-playing');
    if (v) { try { v.pause(); } catch (e) {} }
    playingBox = null;
  }

  function startHover(box) {
    if (reduced || !fineHover || playingBox === box) return;
    stopHover();
    hoverTimer = setTimeout(() => {
      const v = box.querySelector('video');
      if (!v) return;
      const src = v.getAttribute('data-src');
      if (src && !v.getAttribute('src')) v.setAttribute('src', src);
      v.currentTime = 0;
      playingBox = box;
      const p = v.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          if (playingBox === box) box.classList.add('is-playing');
        }).catch(() => {});
      } else {
        box.classList.add('is-playing');
      }
    }, 180);
  }

  function bindHovers(root) {
    root.querySelectorAll('.pcard[data-hover="1"]').forEach((box) => {
      box.addEventListener('mouseenter', () => startHover(box));
      box.addEventListener('mouseleave', () => stopHover());
    });
  }

  function filtered() {
    return activeTrack === 'all' ? D.cases : D.cases.filter((c) => c.track === activeTrack);
  }

  function renderGallery() {
    stopHover();
    const host = document.getElementById('v15GalleryStage');
    if (!host) return;
    const list = filtered();

    if (activeView === 'gallery') {
      host.innerHTML = `<div class="v15-poster-grid">${list.map((c) => `
        <article class="pcard" data-hover="1" data-case-id="${esc(c.id)}" onclick="window.SS_V15.openModal('${esc(c.id)}')" aria-label="${esc(c.client)} ${esc(c.title)}">
          <img class="pcard-img" src="${esc(c.cover)}" alt="${esc(c.client)} · ${esc(c.title)}" loading="lazy">
          <video class="pcard-vid" data-src="${esc(c.hoverVideo)}" muted loop playsinline preload="none"></video>
          <span class="pcard-glass-play" aria-hidden="true"><i>▶</i><em>预览中</em></span>
        </article>
      `).join('')}</div>`;
      bindHovers(host);
      return;
    }

    if (activeView === 'board') {
      const tracks = activeTrack === 'all' ? D.tracks : D.tracks.filter((t) => t.id === activeTrack);
      host.innerHTML = `<div class="v15-kb-scroll"><div class="v15-kb-board${tracks.length === 1 ? ' single' : ''}">${tracks.map((t) => {
        const items = D.cases.filter((c) => c.track === t.id);
        return `
          <div class="v15-kb-col">
            <div class="v15-kb-head">
              <span class="dot" style="background:${t.color}"></span>
              <strong>${esc(t.name)}</strong>
              <em>${items.length}</em>
            </div>
            <div class="v15-kb-list">${items.map((c) => `
              <article class="pcard kb" data-hover="1" data-case-id="${esc(c.id)}" onclick="window.SS_V15.openModal('${esc(c.id)}')">
                <img class="pcard-img" src="${esc(c.cover)}" alt="${esc(c.title)}" loading="lazy">
                <video class="pcard-vid" data-src="${esc(c.hoverVideo)}" muted loop playsinline preload="none"></video>
                <span class="pcard-glass-play sm" aria-hidden="true"><i>▶</i><em>播放</em></span>
              </article>
            `).join('')}</div>
          </div>
        `;
      }).join('')}</div></div>`;
      bindHovers(host);
      return;
    }

    if (activeView === 'index') {
      host.innerHTML = `
        <div class="v15-idx-wrap">
          <table class="v15-idx-table">
            <thead>
              <tr><th>案例海报</th><th>客户与项目</th><th>行业赛道</th><th>核心交付</th><th>播放</th></tr>
            </thead>
            <tbody>${list.map((c) => `
              <tr onclick="window.SS_V15.openModal('${esc(c.id)}')">
                <td class="td-thumb"><img src="${esc(c.cover)}" alt="${esc(c.client)}" loading="lazy"></td>
                <td class="td-title"><strong>${esc(c.client)}</strong><span>${esc(c.title)}</span></td>
                <td class="td-track">${esc(c.trackName)}</td>
                <td class="td-deliv">${esc(c.deliverShort)}</td>
                <td class="td-act"><button type="button">▶ 看片</button></td>
              </tr>
            `).join('')}</tbody>
          </table>
        </div>
      `;
    }
  }

  function renderToolbar() {
    const bar = document.getElementById('v15Toolbar');
    if (!bar) return;
    const pills = [
      `<button type="button" class="v15-pill active" data-tr="all" onclick="window.SS_V15.setTrack('all')">全部 <em>${D.cases.length}</em></button>`,
      ...D.tracks.map((t) => {
        const n = D.cases.filter((c) => c.track === t.id).length;
        return `<button type="button" class="v15-pill" data-tr="${t.id}" onclick="window.SS_V15.setTrack('${t.id}')">${esc(t.name)} <em>${n}</em></button>`;
      })
    ].join('');

    bar.innerHTML = `
      <div class="v15-bar-inner">
        <div class="v15-pills" role="tablist">${pills}</div>
        <div class="v15-bar-right">
          <div class="v15-views" role="tablist">
            <button type="button" class="v15-vbtn active" data-vw="gallery" onclick="window.SS_V15.setView('gallery')">画册</button>
            <button type="button" class="v15-vbtn" data-vw="board" onclick="window.SS_V15.setView('board')">看板</button>
            <button type="button" class="v15-vbtn" data-vw="index" onclick="window.SS_V15.setView('index')">清单</button>
          </div>
        </div>
      </div>
    `;
  }

  function syncButtons() {
    document.querySelectorAll('[data-tr]').forEach((b) => b.classList.toggle('active', b.getAttribute('data-tr') === activeTrack));
    document.querySelectorAll('[data-vw]').forEach((b) => b.classList.toggle('active', b.getAttribute('data-vw') === activeView));
  }

  /* ---------------- MULTI-VIDEO CINEMA MODAL ---------------- */
  function ensureModal() {
    if (document.getElementById('v15Modal')) return;
    const el = document.createElement('div');
    el.id = 'v15Modal';
    el.className = 'v15-modal';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.innerHTML = `
      <div class="v15-mbox">
        <button type="button" class="v15-mclose" onclick="window.SS_V15.closeModal()" aria-label="关闭">×</button>
        <div class="v15-mvis">
          <div class="v15-mvtabs" id="v15MvTabs"></div>
          <div class="v15-mstage" id="v15MStage"></div>
          <div class="v15-mcap" id="v15MCap"></div>
          <div class="v15-mthumbs" id="v15MThumbs"></div>
        </div>
        <div class="v15-minfo">
          <div class="v15-mscroll">
            <div class="v15-mtrack" id="v15MTrack"></div>
            <h3 id="v15MTitle"></h3>
            <p class="v15-msum" id="v15MSum"></p>
            <div class="v15-mdeliv-hd">本案真实交付</div>
            <ul class="v15-mdeliv" id="v15MDeliv"></ul>
          </div>
          <div class="v15-mfoot">
            <button type="button" class="v15-mbtn-pri" id="v15MInq">咨询同款方案与报价</button>
          </div>
        </div>
      </div>
    `;
    el.addEventListener('click', (e) => { if (e.target === el) closeModal(); });
    document.body.appendChild(el);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && el.classList.contains('open')) closeModal(); });
  }

  function showVideo(idx) {
    if (!modalCase) return;
    const v = modalCase.videos[idx] || modalCase.videos[0];
    document.getElementById('v15MStage').innerHTML = `<video src="${esc(v.src)}" poster="${esc(v.poster)}" controls autoplay playsinline></video>`;
    document.getElementById('v15MCap').textContent = v.label;
    document.querySelectorAll('#v15MvTabs button').forEach((b, i) => b.classList.toggle('active', i === idx));
    document.querySelectorAll('#v15MThumbs button').forEach((b) => b.classList.remove('active'));
  }

  function showStill(idx) {
    if (!modalCase) return;
    const s = modalCase.stills[idx];
    if (!s) return;
    document.getElementById('v15MStage').innerHTML = `<img src="${esc(s.src)}" alt="${esc(s.cap)}">`;
    document.getElementById('v15MCap').textContent = s.cap;
    document.querySelectorAll('#v15MvTabs button').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('#v15MThumbs button').forEach((b, i) => b.classList.toggle('active', i === idx));
  }

  function openModal(id) {
    stopHover();
    ensureModal();
    const c = D.cases.find((x) => x.id === id);
    if (!c) return;
    modalCase = c;
    document.getElementById('v15MvTabs').innerHTML = c.videos.map((v, i) =>
      `<button type="button" class="${i === 0 ? 'active' : ''}" onclick="window.SS_V15.showVideo(${i})">▶ ${esc(v.label)}</button>`
    ).join('');
    document.getElementById('v15MThumbs').innerHTML = c.stills.map((s, i) =>
      `<button type="button" onclick="window.SS_V15.showStill(${i})" title="${esc(s.cap)}"><img src="${esc(s.src)}" alt="${esc(s.cap)}"></button>`
    ).join('');
    document.getElementById('v15MTrack').textContent = c.trackName;
    document.getElementById('v15MTitle').textContent = `${c.client} · ${c.title}`;
    document.getElementById('v15MSum').textContent = c.summary;
    document.getElementById('v15MDeliv').innerHTML = c.deliverables.map((d) => `<li>${esc(d)}</li>`).join('');
    document.getElementById('v15MInq').onclick = () => { closeModal(); inquire(`${c.client}（${c.title}）`); };
    showVideo(0);
    document.getElementById('v15Modal').classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  function closeModal() {
    const el = document.getElementById('v15Modal');
    if (!el) return;
    const v = el.querySelector('video');
    if (v) { try { v.pause(); } catch (e) {} }
    el.classList.remove('open');
    document.body.style.overflow = '';
  }

  function inquire(topic) {
    const sec = document.getElementById('contact');
    if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const hint = document.getElementById('contactTopicHint');
    if (hint && topic) {
      hint.textContent = `已选意向：${topic} — 请在下方点选服务并留下微信或手机，本人直接对接`;
      hint.classList.add('active');
    }
  }

  /* ---------------- MODULE 02 · REAL AVATAR SNOW & WINTER OUTFIT VIDEO DEMO ---------------- */
  const ECOM_DEMOS = [
    {
      title: '雪地木屋实景羽绒服穿搭（同脸实拍级演示）',
      meta: '单件原衣图直出 · 阳光雪景与自然肤质零塑料感',
      src: './assets/reels/ecom-snow-cabin.mp4?v=20261219-v3',
      poster: './assets/cases/ecom-snow-cabin.webp?v=20261219-v3',
      ratio: 'vertical'
    },
    {
      title: '雪地石墙冰蓝羽绒服穿搭（同脸换装演示）',
      meta: '同一虚拟模特人脸跨场景换装 · 围巾版型与发丝自然真实',
      src: './assets/reels/ecom-snow-wall.mp4?v=20261219-v3',
      poster: './assets/cases/ecom-snow-wall.webp?v=20261219-v3',
      ratio: 'vertical'
    },
    {
      title: '暖光木屋毛绒外套冬日穿搭（同脸室内实景）',
      meta: '毛绒纹理、雪地靴落地投影与自然步态一次过检',
      src: './assets/reels/ecom-cafe-fur.mp4?v=20261219-v3',
      poster: './assets/cases/ecom-cafe-fur.webp?v=20261219-v3',
      ratio: 'vertical'
    }
  ];
  let ecomIdx = 0;

  function setEcomDemo(idx, unmute) {
    const vid = document.getElementById('ecomDemoVid');
    const title = document.getElementById('ecomDemoTitle');
    const meta = document.getElementById('ecomDemoMeta');
    const soundBtn = document.getElementById('ecomSoundBtn');
    const stage = document.getElementById('ecomDemoStage');
    if (!vid) return;
    ecomIdx = ((idx % ECOM_DEMOS.length) + ECOM_DEMOS.length) % ECOM_DEMOS.length;
    const item = ECOM_DEMOS[ecomIdx];
    if (stage) stage.classList.toggle('is-wide', item.ratio === 'wide');
    vid.poster = item.poster;
    vid.src = item.src;
    vid.muted = !unmute;
    vid.loop = true;
    if (title) title.textContent = item.title;
    if (meta) meta.textContent = item.meta;
    if (soundBtn) soundBtn.textContent = vid.muted ? '🔇 点开声音' : '🔊 播放中';
    document.querySelectorAll('[data-edemo]').forEach((b, i) => b.classList.toggle('active', i === ecomIdx));
    if (!reduced || unmute) {
      const p = vid.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
  }

  function toggleEcomSound() {
    const vid = document.getElementById('ecomDemoVid');
    const soundBtn = document.getElementById('ecomSoundBtn');
    if (!vid) return;
    if (!vid.getAttribute('src')) {
      setEcomDemo(ecomIdx, true);
      return;
    }
    if (vid.paused) {
      vid.muted = false;
      vid.play().catch(() => {});
    } else {
      vid.muted = !vid.muted;
    }
    if (soundBtn) soundBtn.textContent = vid.muted ? '🔇 点开声音' : '🔊 播放中';
  }

  function openEcomModal() {
    const vid = document.getElementById('ecomDemoVid');
    if (vid) { try { vid.pause(); } catch (e) {} }
    ensureModal();
    modalCase = {
      id: 'ecom-demo',
      trackName: '02 · 电商自动化产线实拍级演示',
      client: '品牌女装实盘',
      title: '雪地与冬日多场景同脸 AI 实景穿搭成片',
      summary: '凭单张服装实拍图，即可稳定生成同脸真肤质、自然光影与全身版型的实景穿搭视频，直接用于抖音、小红书与电商店铺主图。',
      videos: ECOM_DEMOS.map((d) => ({ label: d.title, src: d.src, poster: d.poster })),
      deliverables: [
        '雪地木屋、石墙雪景、暖光木屋等多实景同脸量产',
        '全程露正脸、自然手部与全身版型展示，零塑料假感',
        '支持单款试水体验（¥1,680 起），满意升级批量月框或整条产线'
      ],
      stills: [
        { src: './assets/cases/ecom-snow-cabin.webp?v=20261219-v3', cap: '雪地木屋实景羽绒服穿搭 · 成片帧' },
        { src: './assets/cases/ecom-snow-wall.webp?v=20261219-v3', cap: '雪地石墙冰蓝羽绒服 · 同脸换装帧' },
        { src: './assets/cases/ecom-cafe-fur.webp?v=20261219-v3', cap: '暖光木屋毛绒穿搭 · 室内实景帧' },
        { src: './assets/cases/wuye-outfit-s1.webp', cap: '都市夜景羽绒服街拍' }
      ]
    };
    document.getElementById('v15MvTabs').innerHTML = modalCase.videos.map((v, i) =>
      `<button type="button" class="${i === ecomIdx ? 'active' : ''}" onclick="window.SS_V15.showVideo(${i})">▶ ${esc(v.label)}</button>`
    ).join('');
    document.getElementById('v15MThumbs').innerHTML = modalCase.stills.map((s, i) =>
      `<button type="button" onclick="window.SS_V15.showStill(${i})" title="${esc(s.cap)}"><img src="${esc(s.src)}" alt="${esc(s.cap)}"></button>`
    ).join('');
    document.getElementById('v15MTrack').textContent = modalCase.trackName;
    document.getElementById('v15MTitle').textContent = `${modalCase.client} · ${modalCase.title}`;
    document.getElementById('v15MSum').textContent = modalCase.summary;
    document.getElementById('v15MDeliv').innerHTML = modalCase.deliverables.map((d) => `<li>${esc(d)}</li>`).join('');
    document.getElementById('v15MInq').onclick = () => { closeModal(); inquire('电商自动化产线 · 单款试水 ¥1,680 起'); };
    showVideo(ecomIdx);
    document.getElementById('v15Modal').classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  /* ---------------- APPLE-GRADE AUTO-ROTATING 6-REEL HERO CAROUSEL ---------------- */
  let heroIdx = 0;
  let heroPaused = false;
  let heroTimer = null;
  let heroVideoDelay = null;
  const HERO_INTERVAL = 5500;

  function scheduleNextHero() {
    clearTimeout(heroTimer);
    if (heroPaused || reduced) return;
    heroTimer = setTimeout(() => {
      setHeroReel((heroIdx + 1) % D.heroReels.length);
    }, HERO_INTERVAL);
  }

  function setHeroReel(idx) {
    const total = D.heroReels.length;
    heroIdx = ((idx % total) + total) % total;
    const r = D.heroReels[heroIdx];
    const stage = document.getElementById('heroOpen');
    const vid = document.getElementById('heroVid');
    const img = document.getElementById('heroImg');
    const cap = document.getElementById('heroCapTitle');
    const moreBtn = document.getElementById('heroMoreBtn');

    clearTimeout(heroVideoDelay);
    if (stage) stage.classList.remove('vid-on');
    if (img) {
      img.classList.add('fading');
      img.src = r.cover;
      img.alt = r.title;
      requestAnimationFrame(() => img.classList.remove('fading'));
    }
    if (vid) {
      try { vid.pause(); } catch (e) {}
      vid.poster = r.cover;
      if (!reduced && !heroPaused) {
        // Show the razor-sharp cinema keyframe cleanly for 1.2s, then crossfade seamlessly into motion!
        heroVideoDelay = setTimeout(() => {
          vid.src = r.video;
          const p = vid.play();
          if (p && typeof p.then === 'function') {
            p.then(() => { if (stage && !heroPaused) stage.classList.add('vid-on'); }).catch(() => {});
          }
        }, 1150);
      }
    }
    if (cap) cap.textContent = r.title;
    if (stage) stage.onclick = () => openModal(r.id);
    if (moreBtn) moreBtn.onclick = () => openModal(r.id);

    document.querySelectorAll('[data-htab]').forEach((b, i) => {
      const isAct = i === heroIdx;
      b.classList.toggle('active', isAct);
      const fill = b.querySelector('.a-rprog');
      if (fill) {
        fill.style.transition = 'none';
        fill.style.width = '0%';
        if (isAct && !heroPaused && !reduced) {
          void fill.offsetWidth;
          fill.style.transition = `width ${HERO_INTERVAL}ms linear`;
          fill.style.width = '100%';
        }
      }
    });
    scheduleNextHero();
  }

  function stepHero(delta) {
    setHeroReel(heroIdx + delta);
  }

  function toggleHeroPause(btn) {
    heroPaused = !heroPaused;
    const vid = document.getElementById('heroVid');
    const stage = document.getElementById('heroOpen');
    if (btn) btn.textContent = heroPaused ? '▶' : '❚❚';
    if (heroPaused) {
      clearTimeout(heroTimer);
      clearTimeout(heroVideoDelay);
      if (vid) { try { vid.pause(); } catch (e) {} }
      if (stage) stage.classList.remove('vid-on');
      document.querySelectorAll('.a-rprog').forEach((f) => { f.style.transition = 'none'; f.style.width = '0%'; });
    } else {
      setHeroReel(heroIdx);
    }
  }

  function copyEmail(btn) {
    const done = () => {
      const orig = btn.textContent;
      btn.textContent = '已复制 ✓';
      setTimeout(() => (btn.textContent = orig), 1800);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(D.email).then(done).catch(done);
    } else { done(); }
  }

  window.SS_V15 = {
    init() {
      renderToolbar();
      syncButtons();
      renderGallery();
      if (document.getElementById('heroVid')) setHeroReel(0);
      if (document.getElementById('ecomDemoVid')) setEcomDemo(0, false);
    },
    setTrack(t) { activeTrack = t; syncButtons(); renderGallery(); },
    setView(v) { activeView = v; syncButtons(); renderGallery(); },
    openModal, closeModal, showVideo, showStill, inquire, setHeroReel, stepHero, toggleHeroPause, setEcomDemo, toggleEcomSound, openEcomModal, copyEmail
  };
})();
