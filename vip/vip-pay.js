/* 硅基野人 VIP 成交首页 V4 · 六幕叙事 + 四专注弹窗 + 全自动三端收银引擎 */
(function (win, doc) {
  'use strict';

  var WIKI_SESSION_KEY = 'guiji_wiki_session_v2';
  var WEB_SESS_KEY = 'gyr_vip_web_sess';
  var WEB_DID_KEY = 'gyr_vip_web_did';
  var PENDING_ORDER_KEY = 'gyr_vip_pending_order';
  var DEFAULT_WIKI_TTL_MS = 7 * 24 * 3600 * 1000;
  var FEISHU_FALLBACK_URL = 'https://guijiyeren.feishu.cn/wiki/XO5rwmM83iJ28VktYo9ctM12nYd';
  var IS_WX_WEBVIEW = /MicroMessenger/i.test(navigator.userAgent || '');
  var IS_WINDOWS = /Windows/i.test(navigator.userAgent || '') && !/Phone/i.test(navigator.userAgent || '');

  var SW_TABS = {
    topics: {
      img: '/vip/assets/sw-topics.webp',
      alt: '爆款选题真实界面',
      title: '今天拍什么，先看看市场在关注什么。',
      desc: '每日自动更新综合精选、短剧带货与热门资讯，快速筛选低粉高赞对标视频与热点星系图，选题不再拍脑袋。'
    },
    import: {
      img: '/vip/assets/sw-import.webp',
      alt: '导入拆解真实界面',
      title: '贴个链接，或者把视频拖进来。',
      desc: '支持 B 站、抖音、网页文章链接与本地 MP4 直接拖入，免费离线听写逐字稿与镜头节奏，把好作品拆成自己的素材库。'
    },
    oneclick: {
      img: '/vip/assets/sw-oneclick.webp',
      alt: '一句成片真实界面',
      title: '说一句想法，做成新闻或真人短剧。',
      desc: 'VIP 专属一句成片工作流，支持新闻资讯与真人短剧（可上传自己的人脸形象），内置 5 类实拍样片与每日出片日历，让成片节奏清晰可控。'
    },
    tools: {
      img: '/vip/assets/sw-tools8.webp',
      alt: '8 款纯本地实用工具真实界面',
      title: '日常剪辑，能在本机做的就别多花钱。',
      desc: '内置 8 款纯本地免费工具：爆款封面工坊、原片拆解划字切短片、口播剪气口降噪、画幅去重、多镜头混剪、违禁词扫雷与灵感库。'
    }
  };

  var FALLBACK_SEATS = {
    total: 50,
    members: [
      { no: 33, masked: 'z**z', date: '2026.12.28', status: '飞书总仓已开通' },
      { no: 32, masked: '程**', date: '2026.12.28', status: '飞书总仓已开通' },
      { no: 31, masked: '沈**', date: '2026.12.28', status: '飞书总仓已开通' }
    ]
  };

  var state = {
    deviceId: '',
    sessionToken: '',
    user: null,
    activeModal: '',
    activeSwTab: 'oneclick',
    heroInView: true,
    closeInView: false,

    // Captcha & cooldowns (separate for checkout vs member modal)
    coChallengeToken: '',
    mChallengeToken: '',
    coCooldown: 0,
    coCooldownTimer: null,
    mCooldown: 0,
    mCooldownTimer: null,

    // Pay config & order state
    plans: [
      { id: 'studio_y1', name: '硅基野人 VIP 实战会员（年卡）', priceCny: 299, days: 365, enabled: true }
    ],
    selectedPlanId: 'studio_y1',
    channels: ['alipay'],
    selectedChannel: 'alipay',
    payConfigured: true,
    supportWechat: 'guijiyeren',
    orderId: '',
    orderChannel: 'alipay',
    orderExpiresMs: 0,
    feishuSpaceUrl: FEISHU_FALLBACK_URL,
    latestDownloadUrl: '',
    latestVersion: '3.5.13',
    wikiLicenseCode: '',
    wikiUnlockedReady: false,
    seatsData: FALLBACK_SEATS,

    pollTimer: null,
    feishuPollTimer: null,
    countdownTimer: null,
    pollBusy: false
  };

  function $(id) { return doc.getElementById(id); }

  function isTrustedUrl(u) {
    try {
      var p = new URL(String(u || '').trim());
      return p.protocol === 'https:' || p.protocol === 'http:';
    } catch (e) { return false; }
  }

  function normalizePhone(raw) {
    var s = String(raw || '').replace(/[\s\-()]/g, '');
    if (s.indexOf('+86') === 0) s = s.slice(3);
    else if (s.indexOf('0086') === 0) s = s.slice(4);
    else if (s.length === 13 && s.indexOf('86') === 0) s = s.slice(2);
    return s;
  }

  function maskPhone(m) {
    return m && m.length === 11 ? (m.slice(0, 3) + '****' + m.slice(7)) : (m || '');
  }

  function showBox(id, msg) {
    var el = $(id);
    if (!el) return;
    el.hidden = !msg;
    el.textContent = msg || '';
  }

  function getOrCreateDeviceId() {
    var saved = '';
    try { saved = localStorage.getItem(WEB_DID_KEY) || ''; } catch (e) {}
    if (/^[A-Za-z0-9._:-]{12,64}$/.test(saved)) return saved;
    var hex = '';
    try {
      var buf = new Uint8Array(12);
      crypto.getRandomValues(buf);
      for (var i = 0; i < buf.length; i++) hex += buf[i].toString(16).padStart(2, '0');
    } catch (e) {
      hex = String(Date.now().toString(16)) + Math.random().toString(16).slice(2, 14);
    }
    var did = 'web_vip_' + hex;
    try { localStorage.setItem(WEB_DID_KEY, did); } catch (e) {}
    return did;
  }

  function saveWebSession(token, user) {
    state.sessionToken = token || '';
    state.user = user || null;
    try {
      if (token) {
        var raw = JSON.stringify({ token: token, user: user || null, ts: Date.now() });
        sessionStorage.setItem(WEB_SESS_KEY, raw);
        localStorage.setItem(WEB_SESS_KEY, raw);
      } else {
        sessionStorage.removeItem(WEB_SESS_KEY);
        localStorage.removeItem(WEB_SESS_KEY);
      }
    } catch (e) {}
  }

  function readSavedWebSession() {
    try {
      var raw = sessionStorage.getItem(WEB_SESS_KEY) || localStorage.getItem(WEB_SESS_KEY) || '';
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || !parsed.token) return null;
      if (parsed.ts && Date.now() - Number(parsed.ts) > 23 * 3600 * 1000) return null;
      return parsed;
    } catch (e) { return null; }
  }

  function savePendingOrder(orderObj) {
    try {
      if (orderObj && orderObj.orderId) {
        var raw = JSON.stringify(Object.assign({ ts: Date.now() }, orderObj));
        sessionStorage.setItem(PENDING_ORDER_KEY, raw);
        localStorage.setItem(PENDING_ORDER_KEY, raw);
      } else {
        sessionStorage.removeItem(PENDING_ORDER_KEY);
        localStorage.removeItem(PENDING_ORDER_KEY);
      }
    } catch (e) {}
  }

  function readPendingOrder() {
    try {
      var raw = sessionStorage.getItem(PENDING_ORDER_KEY) || localStorage.getItem(PENDING_ORDER_KEY) || '';
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || !parsed.orderId) return null;
      if (parsed.ts && Date.now() - Number(parsed.ts) > 30 * 60 * 1000) return null;
      return parsed;
    } catch (e) { return null; }
  }

  function clearPollTimers() {
    if (state.pollTimer) { clearInterval(state.pollTimer); state.pollTimer = null; }
    if (state.feishuPollTimer) { clearInterval(state.feishuPollTimer); state.feishuPollTimer = null; }
    if (state.countdownTimer) { clearInterval(state.countdownTimer); state.countdownTimer = null; }
  }

  async function postJson(url, payload, token) {
    var headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    var res = await fetch(url, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify(payload || {}),
      cache: 'no-store'
    });
    var ct = (res.headers.get('content-type') || '').toLowerCase();
    var data = ct.indexOf('application/json') >= 0 ? await res.json().catch(function () { return null; }) : null;
    return { ok: res.ok, status: res.status, data: data };
  }

  function getActivePlan() {
    for (var i = 0; i < state.plans.length; i++) {
      if (state.plans[i].id === state.selectedPlanId) return state.plans[i];
    }
    return state.plans[0] || { id: 'studio_y1', name: '硅基野人 VIP 实战会员（年卡）', priceCny: 299, days: 365 };
  }

  /* ===== Sticky Single-CTA Controller (Max 1 Red CTA Per Viewport!) ===== */
  function updateStickyVisibility() {
    var anyModalOpen = Boolean(state.activeModal) || !$('imgLightbox').hidden;
    var showMiddleCta = !anyModalOpen && !state.heroInView && !state.closeInView;
    $('stickyBuyBtn').hidden = !showMiddleCta;
    $('mobileBar').hidden = !showMiddleCta;
  }

  /* ===== Modal Manager (Scroll Lock + Focus + Escape) ===== */
  function closeAllModals() {
    ['checkoutModal', 'memberModal', 'downloadModal', 'readerModal'].forEach(function (id) {
      $(id).hidden = true;
    });
    state.activeModal = '';
    doc.body.classList.remove('modal-open');
    updateStickyVisibility();
  }

  function openModal(id) {
    closeAllModals();
    $(id).hidden = false;
    state.activeModal = id;
    doc.body.classList.add('modal-open');
    updateStickyVisibility();
  }

  function openLightbox(src, caption) {
    $('lightboxImg').src = src;
    $('lightboxCap').textContent = caption ? (caption + ' · 点击任意处关闭') : '点击任意处关闭';
    $('imgLightbox').hidden = false;
    doc.body.classList.add('modal-open');
    updateStickyVisibility();
  }

  function closeLightbox() {
    $('imgLightbox').hidden = true;
    if (!state.activeModal) doc.body.classList.remove('modal-open');
    updateStickyVisibility();
  }

  function openCheckoutModal(skipRestorePending) {
    openModal('checkoutModal');
    renderCheckoutModal();
    if (!skipRestorePending && state.sessionToken) {
      var pending = readPendingOrder();
      if (pending && pending.orderId && !state.orderId) {
        enterPayStage(pending);
        pollOrderStatus(false, false);
        return;
      }
    }
    if (!state.orderId) {
      setCheckoutStep(1);
      if (!state.sessionToken && !state.coChallengeToken) loadCaptcha('co');
    }
  }

  function openMemberModal() {
    openModal('memberModal');
    renderMemberModal();
    if (!state.sessionToken && !state.mChallengeToken) loadCaptcha('m');
  }

  function openDownloadModal() {
    renderDownloadModal();
    openModal('downloadModal');
  }

  function openReaderModal(mode) {
    var card = $('readerModalCard');
    var isSeats = mode === 'seats';
    card.classList.toggle('is-seats', isSeats);
    card.classList.toggle('is-reader', !isSeats);
    $('letterFullView').hidden = isSeats;
    $('seatsFullView').hidden = !isSeats;
    $('readerModalTitle').textContent = isSeats ? '创始会员脱敏登记墙' : '硅基野人亲笔信（完整四章）';
    if (isSeats) renderSeatsModalGrid();
    openModal('readerModal');
  }

  /* ===== Software Tabs (Progressive Single-Screen Switch) ===== */
  function switchSwTab(key) {
    var item = SW_TABS[key];
    if (!item || key === state.activeSwTab) return;
    state.activeSwTab = key;
    var tabs = doc.querySelectorAll('[data-sw-tab]');
    for (var i = 0; i < tabs.length; i++) {
      var active = tabs[i].getAttribute('data-sw-tab') === key;
      tabs[i].classList.toggle('is-active', active);
      tabs[i].setAttribute('aria-selected', active ? 'true' : 'false');
    }
    var stage = $('swStage');
    stage.classList.add('is-fading');
    setTimeout(function () {
      $('swStageImg').src = item.img;
      $('swStageImg').alt = item.alt;
      $('swStageTitle').textContent = item.title;
      $('swStageDesc').textContent = item.desc;
      stage.classList.remove('is-fading');
    }, 110);
  }

  /* ===== Accordions (Single-Open Per Group) ===== */
  function initAccordions() {
    var groups = doc.querySelectorAll('[data-accordion]');
    for (var g = 0; g < groups.length; g++) {
      (function (group) {
        var items = group.querySelectorAll('.acc-item');
        for (var i = 0; i < items.length; i++) {
          (function (item) {
            var btn = item.querySelector('.acc-trigger');
            var panel = item.querySelector('.acc-panel');
            if (!btn || !panel) return;
            btn.addEventListener('click', function () {
              var willOpen = !item.classList.contains('is-open');
              for (var j = 0; j < items.length; j++) {
                items[j].classList.remove('is-open');
                var b = items[j].querySelector('.acc-trigger');
                var p = items[j].querySelector('.acc-panel');
                if (b) b.setAttribute('aria-expanded', 'false');
                if (p) p.hidden = true;
              }
              if (willOpen) {
                item.classList.add('is-open');
                btn.setAttribute('aria-expanded', 'true');
                panel.hidden = false;
              }
            });
          })(items[i]);
        }
      })(groups[g]);
    }
  }

  /* ===== Live Data: Seats, Wiki Count, Pay Config, Software Version ===== */
  function renderSeatsSummary() {
    var d = state.seatsData || FALLBACK_SEATS;
    var total = Number(d.total || 50);
    var members = Array.isArray(d.members) ? d.members.slice() : [];
    members.sort(function (a, b) { return Number(b.no || 0) - Number(a.no || 0); });
    var taken = members.length ? Math.max(members.length, Number(members[0].no || 0)) : 33;
    var latestDate = (members[0] && members[0].date) ? members[0].date : '2026.12.28';
    var isFull = taken >= total;

    $('founderPromoBlock').hidden = isFull;
    $('closeEyebrow').textContent = isFull ? '标准年度会员 · 三端通用' : ('创始体验期 · 前 ' + total + ' 名');
    $('seatCountText').textContent = taken + ' / ' + total;
    $('seatProgressBar').setAttribute('aria-valuenow', String(taken));
    $('seatProgressBar').setAttribute('aria-valuemax', String(total));
    $('seatProgressFill').style.width = Math.min(100, Math.round((taken / total) * 100)) + '%';
    $('seatUpdatedDate').textContent = '同步飞书脱敏台账 · 截至 ' + latestDate;
    $('coSeatBadge').textContent = isFull ? '标准年度会员' : ('已登记 ' + taken + ' / ' + total);
  }

  function renderSeatsModalGrid() {
    var d = state.seatsData || FALLBACK_SEATS;
    var total = Number(d.total || 50);
    var members = Array.isArray(d.members) ? d.members.slice() : [];
    members.sort(function (a, b) { return Number(b.no || 0) - Number(a.no || 0); });
    var taken = members.length ? Math.max(members.length, Number(members[0].no || 0)) : 33;
    var latestDate = (members[0] && members[0].date) ? members[0].date : '2026.12.28';

    $('seatsWallDesc').textContent = '截至 ' + latestDate + ' 已登记 ' + taken + ' / ' + total + ' 位。仅展示脱敏标识与登记日期，保护每一位会员隐私。';

    var grid = $('seatGrid');
    while (grid.firstChild) grid.removeChild(grid.firstChild);
    for (var i = 1; i <= total; i++) {
      var cell = doc.createElement('div');
      cell.className = 'seat-cell ' + (i <= taken ? 'taken' : 'open');
      cell.textContent = String(i).padStart(2, '0');
      grid.appendChild(cell);
    }

    var listEl = $('memberList');
    while (listEl.firstChild) listEl.removeChild(listEl.firstChild);
    members.forEach(function (m) {
      var row = doc.createElement('div');
      row.className = 'm-row';
      row.innerHTML = '<div class="m-left"><span class="m-no"></span><span class="m-name"></span></div><span class="m-date"></span>';
      row.querySelector('.m-no').textContent = 'NO.' + String(m.no || '').padStart(3, '0');
      row.querySelector('.m-name').textContent = m.masked || '***';
      row.querySelector('.m-date').textContent = m.date || '';
      listEl.appendChild(row);
    });
  }

  async function loadSeatsData() {
    try {
      var res = await fetch('/vip/seats.json?t=' + Date.now(), { cache: 'no-store' });
      var data = await res.json();
      if (res.ok && data && Array.isArray(data.members) && data.members.length) {
        state.seatsData = data;
        renderSeatsSummary();
      }
    } catch (e) {}
  }

  async function loadWikiMeta() {
    try {
      var res = await fetch('/wiki/data/build-meta.json?t=' + Date.now(), { cache: 'no-store' });
      var data = await res.json();
      if (res.ok && data && Number(data.vipCount) > 0) {
        var vc = String(data.vipCount);
        $('heroPagesCount').textContent = vc;
        $('metricPages').textContent = vc;
      }
    } catch (e) {}
  }

  function renderPriceSync() {
    var plan = getActivePlan();
    var pStr = '¥' + plan.priceCny;
    var uStr = plan.days >= 360 ? '/年' : ('/' + plan.days + '天');

    $('heroBuyBtn').textContent = '立即开通 VIP · ' + pStr + uStr;
    $('stickyBuyBtn').textContent = '立即开通 · ' + pStr;
    $('closeBuyBtn').textContent = '立即开通 VIP · ' + pStr + uStr;
    $('letterGoBuyBtn').textContent = '立即开通 VIP · ' + pStr + uStr;
    $('closePriceVal').textContent = pStr;
    $('closePriceUnit').textContent = plan.days >= 360 ? '/ 年' : ('/ ' + plan.days + ' 天');
    $('floatPriceNow').textContent = pStr;
    $('coPriceNow').textContent = pStr;
    $('coPriceUnit').textContent = plan.days >= 360 ? '/ 年' : ('/ ' + plan.days + ' 天');

    var listEl = $('planList');
    while (listEl.firstChild) listEl.removeChild(listEl.firstChild);
    listEl.hidden = state.plans.length <= 1;
    state.plans.forEach(function (p) {
      var btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'plan-item' + (p.id === plan.id ? ' is-on' : '');
      btn.innerHTML = '<div><span class="p-name"></span><span class="p-badge"></span></div><div class="p-price"></div>';
      btn.querySelector('.p-name').textContent = p.name;
      btn.querySelector('.p-badge').textContent = p.days + ' 天三端有效';
      btn.querySelector('.p-price').textContent = '¥' + p.priceCny;
      btn.addEventListener('click', function () {
        state.selectedPlanId = p.id;
        renderPriceSync();
        renderCheckoutModal();
      });
      listEl.appendChild(btn);
    });
  }

  async function loadPayConfig() {
    try {
      var res = await fetch('/api/studio/pay', { cache: 'no-store' });
      var data = await res.json();
      if (!res.ok || !data || !data.ok) return;
      state.payConfigured = Boolean(data.payConfigured);
      if (Array.isArray(data.channels) && data.channels.length) state.channels = data.channels;
      if (data.supportWechat) {
        state.supportWechat = String(data.supportWechat).trim();
        $('bossWxId').textContent = state.supportWechat;
      }
      if (Array.isArray(data.plans) && data.plans.length) {
        state.plans = data.plans;
        if (!state.plans.some(function (p) { return p.id === state.selectedPlanId; })) {
          state.selectedPlanId = state.plans[0].id;
        }
      }
      renderPriceSync();
      renderCheckoutModal();
    } catch (e) {}
  }

  function renderDownloadModal() {
    var verTag = 'V' + state.latestVersion;
    $('dlVerText').textContent = verTag;
    var hasUrl = Boolean(state.latestDownloadUrl && isTrustedUrl(state.latestDownloadUrl));
    var link = $('dlPrimaryLink');
    var copyBtn = $('dlCopyBtn');

    if (IS_WINDOWS) {
      $('dlMobileNotice').hidden = true;
      link.hidden = false;
      copyBtn.hidden = true;
      link.href = hasUrl ? state.latestDownloadUrl : 'https://guijiyeren.com/';
      link.textContent = '下载 Windows 版（' + verTag + '）';
    } else {
      $('dlMobileNotice').hidden = false;
      link.hidden = true;
      copyBtn.hidden = false;
      copyBtn.textContent = '复制电脑版下载地址';
    }
  }

  async function loadLatestSoftwareInfo() {
    try {
      var res = await fetch('/api/studio/update', { cache: 'no-store' });
      var data = await res.json();
      if (!res.ok || !data) return;
      var ver = String(data.latestVersion || data.version || '').trim();
      var url = String(data.downloadUrl || '').trim();
      if (ver) {
        state.latestVersion = ver;
        $('heroSwVer').textContent = 'V' + ver;
        $('swVerBadge').textContent = 'V' + ver;
        $('letterSwVer').textContent = 'V' + ver;
      }
      if (isTrustedUrl(url)) state.latestDownloadUrl = url;
      renderDownloadModal();
    } catch (e) {}
  }

  /* ===== Checkout Modal Rendering ===== */
  function setCheckoutStep(num) {
    $('stepForm').hidden = num !== 1;
    $('stepPay').hidden = num !== 2;
    $('stepDone').hidden = num !== 3;
  }

  function renderCheckoutModal() {
    var loggedIn = Boolean(state.sessionToken && state.user);
    var isVip = Boolean(loggedIn && state.user.vipActive);
    var isPerm = Boolean(loggedIn && state.user.isPermanent);

    $('authedBar').hidden = !loggedIn;
    if (loggedIn) $('authedPhoneMask').textContent = state.user.maskedPhone || maskPhone(state.user.phone);

    $('existingVipCard').hidden = !isVip;
    if (isVip) {
      $('existingVipDesc').textContent = isPerm
        ? '您为永久 VIP 会员，软件与 311 页总仓均可直接使用。'
        : ('当前有效期至 ' + String(state.user.vipExpiresAt || '').slice(0, 10) + '，可直接进入总仓，或在下方续费。');
    }

    $('smsFieldsWrap').hidden = loggedIn;
    $('unifiedCheckoutForm').hidden = loggedIn && isPerm;

    // Channel visibility: NEVER show unconfigured WeChat button (Codex Red-Flag #6)
    var hasAli = state.channels.indexOf('alipay') >= 0;
    var hasWx = state.channels.indexOf('wechat') >= 0;
    if (state.selectedChannel === 'wechat' && !hasWx && hasAli) state.selectedChannel = 'alipay';
    if (state.selectedChannel === 'alipay' && !hasAli && hasWx) state.selectedChannel = 'wechat';

    var multi = hasAli && hasWx;
    $('channelSingleRow').hidden = multi;
    $('channelMultiRow').hidden = !multi;
    if (!multi) {
      $('channelSingleLabel').textContent = hasWx ? '微信支付' : (hasAli ? '支付宝官方支付' : '支付通道维护中');
    } else {
      $('chAlipayBtn').classList.toggle('is-on', state.selectedChannel === 'alipay');
      $('chWechatBtn').classList.toggle('is-on', state.selectedChannel === 'wechat');
    }

    $('wxBrowserTip').hidden = !(IS_WX_WEBVIEW && state.selectedChannel === 'alipay' && !(loggedIn && isPerm));

    var plan = getActivePlan();
    var btn = $('primaryActionBtn');
    if (!state.payConfigured) {
      btn.disabled = true;
      btn.textContent = '收银台维护中';
    } else {
      btn.disabled = false;
      var verb = isVip ? '续费' : '去';
      btn.textContent = state.selectedChannel === 'wechat'
        ? (verb + '微信支付 ¥' + plan.priceCny)
        : (verb + '支付宝支付 ¥' + plan.priceCny);
    }
  }

  function renderMemberModal() {
    var loggedIn = Boolean(state.sessionToken && state.user);
    var isVip = Boolean(loggedIn && state.user.vipActive);
    $('memberAuthedView').hidden = !loggedIn;
    $('memberLoginForm').hidden = loggedIn;

    if (loggedIn) {
      $('memberPhoneMask').textContent = state.user.maskedPhone || maskPhone(state.user.phone);
      $('memberActiveBox').hidden = !isVip;
      $('memberExpiredBox').hidden = isVip;
      $('memberGoBuyBtn').hidden = isVip;
      if (isVip) {
        $('memberActiveDesc').textContent = state.user.isPermanent
          ? '永久 VIP 会员，点击即可免密直进 311 页总仓。'
          : ('有效期至 ' + String(state.user.vipExpiresAt || '').slice(0, 10) + '，点击即可免密直进 311 页总仓。');
      }
    }
  }

  /* ===== Captcha & SMS (Shared Logic for Checkout & Member Modals) ===== */
  async function loadCaptcha(scope, attempt) {
    var isMember = scope === 'm';
    var imgEl = $(isMember ? 'mCaptchaImg' : 'captchaImg');
    var loadEl = $(isMember ? 'mCaptchaLoading' : 'captchaLoading');
    var errId = isMember ? 'mFormErr' : 'formErr';
    var tries = Number(attempt || 0);
    if (isMember) state.mChallengeToken = '';
    else state.coChallengeToken = '';

    imgEl.hidden = true;
    loadEl.hidden = false;
    loadEl.textContent = '加载中…';

    try {
      var r = await postJson('/api/studio/auth', { action: 'challenge' });
      if (r.ok && r.data && r.data.ok && r.data.svgDataUrl) {
        if (isMember) state.mChallengeToken = r.data.challengeToken || '';
        else state.coChallengeToken = r.data.challengeToken || '';
        imgEl.src = r.data.svgDataUrl;
        imgEl.hidden = false;
        loadEl.hidden = true;
        return;
      }
      if (tries < 1) return loadCaptcha(scope, tries + 1);
      loadEl.textContent = '点此重试';
      showBox(errId, (r.data && r.data.error) || '加载图形码失败，请点图刷新');
    } catch (e) {
      if (tries < 1) return loadCaptcha(scope, tries + 1);
      loadEl.textContent = '点此重试';
      showBox(errId, '网络波动，请点图重试');
    }
  }

  function startCooldown(scope, sec) {
    var isMember = scope === 'm';
    var btn = $(isMember ? 'mSendSmsBtn' : 'sendSmsBtn');
    if (isMember && state.mCooldownTimer) { clearInterval(state.mCooldownTimer); state.mCooldownTimer = null; }
    if (!isMember && state.coCooldownTimer) { clearInterval(state.coCooldownTimer); state.coCooldownTimer = null; }

    var left = Math.max(1, Number(sec || 60));
    function tick() {
      if (left <= 0) {
        if (isMember && state.mCooldownTimer) { clearInterval(state.mCooldownTimer); state.mCooldownTimer = null; }
        if (!isMember && state.coCooldownTimer) { clearInterval(state.coCooldownTimer); state.coCooldownTimer = null; }
        btn.disabled = false;
        btn.textContent = '重新获取';
        return;
      }
      btn.disabled = true;
      btn.textContent = left + 's 后重发';
      left -= 1;
    }
    tick();
    var timer = setInterval(tick, 1000);
    if (isMember) state.mCooldownTimer = timer;
    else state.coCooldownTimer = timer;
  }

  async function handleSendSms(scope) {
    var isMember = scope === 'm';
    var phoneEl = $(isMember ? 'mLoginPhone' : 'loginPhone');
    var capEl = $(isMember ? 'mCaptchaAnswer' : 'captchaAnswer');
    var smsEl = $(isMember ? 'mSmsCode' : 'smsCode');
    var btn = $(isMember ? 'mSendSmsBtn' : 'sendSmsBtn');
    var errId = isMember ? 'mFormErr' : 'formErr';
    var okId = isMember ? 'mFormOk' : 'formOk';
    var token = isMember ? state.mChallengeToken : state.coChallengeToken;

    showBox(errId, '');
    showBox(okId, '');

    var phone = normalizePhone(phoneEl.value);
    var ans = String(capEl.value || '').trim().toUpperCase();
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      showBox(errId, '请输入正确的 11 位手机号');
      phoneEl.focus();
      return;
    }
    if (!/^[A-Z0-9]{4}$/.test(ans)) {
      showBox(errId, '请先输入左侧 4 位图形验证码');
      capEl.focus();
      return;
    }
    if (!isMember && !$('agreeTermsChk').checked) {
      showBox(errId, '请先勾选下方会员服务说明确认框');
      return;
    }

    btn.disabled = true;
    btn.textContent = '发送中…';
    try {
      var r = await postJson('/api/studio/auth', {
        action: 'send_code',
        phone: phone,
        deviceId: state.deviceId,
        challengeToken: token,
        captchaAnswer: ans,
        agreeTerms: true
      });
      if (r.data && r.data.refreshCaptcha) {
        capEl.value = '';
        loadCaptcha(scope);
      }
      if (!r.ok || !r.data || !r.data.ok) {
        if (r.data && r.data.cooldownSec) startCooldown(scope, r.data.cooldownSec);
        else { btn.disabled = false; btn.textContent = '获取验证码'; }
        showBox(errId, (r.data && r.data.error) || '短信发送失败，请稍后重试');
        return;
      }
      showBox(okId, '验证码已发至 ' + (r.data.maskedPhone || maskPhone(phone)) + '，请留意【恒创联众】短信。');
      startCooldown(scope, r.data.cooldownSec || 60);
      smsEl.focus();
    } catch (e) {
      btn.disabled = false;
      btn.textContent = '获取验证码';
      showBox(errId, '网络异常，请稍后重试');
    }
  }

  /* ===== Wiki 1-Second Session Bridge ===== */
  async function exchangeWikiLicenseToSession(licenseCode) {
    if (!licenseCode) return false;
    state.wikiLicenseCode = licenseCode;
    try {
      var r = await postJson('/api/wiki/auth', { type: 'license', credential: licenseCode });
      if (r.ok && r.data && r.data.ok && r.data.dek) {
        var payload = JSON.stringify({
          dek: r.data.dek,
          plan: r.data.plan || 'wiki-full',
          label: r.data.label || 'VIP 会员同步授权',
          mode: 'vip_auto_pay',
          expiresAt: Date.now() + DEFAULT_WIKI_TTL_MS
        });
        sessionStorage.setItem(WIKI_SESSION_KEY, payload);
        localStorage.setItem(WIKI_SESSION_KEY, payload);
        state.wikiUnlockedReady = true;
        return true;
      }
    } catch (e) {}
    return false;
  }

  async function fetchExistingWikiPass() {
    if (!state.sessionToken) return false;
    try {
      var r = await postJson('/api/studio/pay', { action: 'my_wiki_pass' }, state.sessionToken);
      if (r.ok && r.data && r.data.ok && r.data.wikiLicenseCode) {
        return await exchangeWikiLicenseToSession(r.data.wikiLicenseCode);
      }
    } catch (e) {}
    return false;
  }

  async function enterUnlockedWiki(btnEl, errBoxId) {
    var oldTxt = btnEl ? btnEl.textContent : '';
    if (btnEl) {
      btnEl.disabled = true;
      btnEl.textContent = '正在进入总仓…';
    }
    try {
      if (!state.wikiUnlockedReady) {
        if (!state.wikiLicenseCode) await fetchExistingWikiPass();
        else await exchangeWikiLicenseToSession(state.wikiLicenseCode);
      }
      if (state.wikiUnlockedReady) {
        win.location.href = '/wiki/';
        return;
      }
      if (errBoxId) showBox(errBoxId, '官网授权同步暂忙，请稍后重试或联系微信 ' + state.supportWechat);
      else win.location.href = '/wiki/';
    } finally {
      if (btnEl) { btnEl.disabled = false; btnEl.textContent = oldTxt; }
    }
  }

  /* ===== Member Login Form Submit ===== */
  async function onMemberSubmit(ev) {
    ev.preventDefault();
    showBox('mFormErr', '');
    showBox('mFormOk', '');
    var phone = normalizePhone($('mLoginPhone').value);
    var code = String($('mSmsCode').value || '').trim();
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      showBox('mFormErr', '请先输入 11 位手机号');
      $('mLoginPhone').focus();
      return;
    }
    if (!/^\d{6}$/.test(code)) {
      showBox('mFormErr', '请先获取并填入 6 位短信验证码');
      $('mSmsCode').focus();
      return;
    }

    var btn = $('mSubmitBtn');
    btn.disabled = true;
    btn.textContent = '正在验证身份…';
    try {
      var lr = await postJson('/api/studio/auth', {
        action: 'verify_login',
        phone: phone,
        code: code,
        deviceId: state.deviceId,
        deviceName: 'VIP老会员登录',
        appVersion: 'web-vip',
        agreeTerms: true,
        remember: false
      });
      if (!lr.ok || !lr.data || !lr.data.ok || !lr.data.sessionToken) {
        showBox('mFormErr', (lr.data && lr.data.error) || '验证码核验失败，请检查后重试');
        return;
      }
      saveWebSession(lr.data.sessionToken, lr.data.user);
      $('mSmsCode').value = '';
      renderMemberModal();
      renderCheckoutModal();

      if (lr.data.user && lr.data.user.vipActive) {
        btn.textContent = '验证成功，正在进总仓…';
        var unlocked = await fetchExistingWikiPass();
        if (unlocked) {
          win.location.href = '/wiki/';
          return;
        }
        showBox('mFormErr', '已识别 VIP，但总仓授权同步暂忙，请点上方按钮重试。');
      }
    } catch (e) {
      showBox('mFormErr', '网络异常，请稍后重试');
    } finally {
      btn.disabled = false;
      btn.textContent = '验证并进入总仓';
    }
  }

  /* ===== Checkout Unified Submit ===== */
  async function onCheckoutSubmit(ev) {
    ev.preventDefault();
    showBox('formErr', '');
    showBox('formOk', '');

    var btn = $('primaryActionBtn');
    var justLoggedIn = false;

    if (!state.sessionToken) {
      var phone = normalizePhone($('loginPhone').value);
      var code = String($('smsCode').value || '').trim();
      if (!/^1[3-9]\d{9}$/.test(phone)) {
        showBox('formErr', '请先输入 11 位手机号');
        $('loginPhone').focus();
        return;
      }
      if (!/^\d{6}$/.test(code)) {
        showBox('formErr', '请先获取并填入 6 位短信验证码');
        $('smsCode').focus();
        return;
      }
      if (!$('agreeTermsChk').checked) {
        showBox('formErr', '请先勾选会员服务说明确认框');
        return;
      }
      btn.disabled = true;
      btn.textContent = '正在验证手机号…';
      try {
        var lr = await postJson('/api/studio/auth', {
          action: 'verify_login',
          phone: phone,
          code: code,
          deviceId: state.deviceId,
          deviceName: 'VIP官网收银台',
          appVersion: 'web-vip',
          agreeTerms: true,
          remember: false
        });
        if (!lr.ok || !lr.data || !lr.data.ok || !lr.data.sessionToken) {
          showBox('formErr', (lr.data && lr.data.error) || '短信验证码核验失败，请检查后重试');
          renderCheckoutModal();
          return;
        }
        saveWebSession(lr.data.sessionToken, lr.data.user);
        $('smsCode').value = '';
        justLoggedIn = true;
        renderCheckoutModal();
        renderMemberModal();
      } catch (e) {
        showBox('formErr', '网络异常，请稍后重试');
        renderCheckoutModal();
        return;
      }
    }

    if (justLoggedIn && state.user && state.user.vipActive) {
      await fetchExistingWikiPass();
      showBox('formOk', '识别到您已是 VIP 会员，可直接点上方进入总仓；如需续费再点下方支付。');
      renderCheckoutModal();
      return;
    }

    if (state.channels.indexOf(state.selectedChannel) < 0) {
      showBox('formErr', '当前支付通道暂不可用，请刷新后重试');
      renderCheckoutModal();
      return;
    }

    var plan = getActivePlan();
    btn.disabled = true;
    btn.textContent = '正在拉起官方收银台…';

    try {
      var r = await postJson('/api/studio/pay', {
        action: 'create_order',
        planId: plan.id,
        channel: state.selectedChannel,
        expectedPriceCny: plan.priceCny,
        expectedDays: plan.days,
        webOrigin: win.location.origin
      }, state.sessionToken);

      if (r.status === 401 || (r.data && r.data.kicked)) {
        saveWebSession('', null);
        renderCheckoutModal();
        loadCaptcha('co');
        showBox('formErr', (r.data && r.data.error) || '登录态已过期，请重新验证手机号');
        return;
      }
      if (r.data && r.data.priceChanged) {
        await loadPayConfig();
        showBox('formErr', r.data.error || '价格已更新，请核对后再点支付');
        return;
      }
      if (!r.ok || !r.data || !r.data.ok) {
        showBox('formErr', (r.data && r.data.error) || '创建收款单失败，请稍后重试');
        return;
      }

      savePendingOrder({
        orderId: r.data.orderId,
        channel: r.data.channel,
        amountYuan: r.data.amountYuan,
        expiresAt: r.data.expiresAt,
        payUrl: r.data.payUrl || ''
      });
      enterPayStage(r.data);

      if (r.data.payUrl && isTrustedUrl(r.data.payUrl) && !IS_WX_WEBVIEW) {
        try { win.open(r.data.payUrl, '_blank', 'noopener,noreferrer'); } catch (e) {}
      }
    } catch (e) {
      showBox('formErr', '网络异常，请稍后重试');
    } finally {
      renderCheckoutModal();
    }
  }

  /* ===== Step 2 & Step 3 Polling & Recovery ===== */
  function renderFeishuStatus(feishuStatus, spaceUrl) {
    var badge = $('feishuStatusBadge');
    var desc = $('feishuStatusDesc');
    var btn = $('openFeishuBtn');
    btn.href = (spaceUrl && isTrustedUrl(spaceUrl)) ? spaceUrl : state.feishuSpaceUrl;

    if (feishuStatus === 'granted') {
      badge.className = 's-val';
      badge.textContent = '已开通';
      desc.textContent = '飞书原版总仓已自动开通，请用同一手机号登录飞书直接查阅。';
      btn.hidden = false;
      if (state.feishuPollTimer) { clearInterval(state.feishuPollTimer); state.feishuPollTimer = null; }
      return;
    }
    if (feishuStatus === 'needs_contact') {
      badge.className = 's-val is-warn';
      badge.textContent = '需核对手机号';
      desc.textContent = '官网总仓与软件已开通。如飞书关闭了手机号搜索，开启后报订单号 ' + state.orderId + ' 给作者微信 ' + state.supportWechat + ' 即可补拉。';
      btn.hidden = true;
      if (state.feishuPollTimer) { clearInterval(state.feishuPollTimer); state.feishuPollTimer = null; }
      return;
    }
    badge.className = 's-val is-wait';
    badge.textContent = '正在同步（每 5 分钟）';
    desc.textContent = '后台每 5 分钟自动按同手机号拉入飞书总仓；等待期间可直接点下方进入官网同步总仓。';
    btn.hidden = true;
  }

  async function showSuccessStage(data) {
    clearPollTimers();
    savePendingOrder(null);
    setCheckoutStep(3);

    var code = data.wikiLicenseCode || state.wikiLicenseCode || '';
    $('doneLicenseCode').textContent = code || '正在同步…';
    $('doneOrderInline').textContent = state.orderId || '-';
    $('bossWxId').textContent = state.supportWechat || 'guijiyeren';
    $('doneExpireHint').textContent = data.vipExpiresAt
      ? ('有效期至 ' + String(data.vipExpiresAt).slice(0, 10) + '（三端同步有效）')
      : '年度三端权益已同步生效';

    var unlocked = code ? await exchangeWikiLicenseToSession(code) : false;
    $('wikiUnlockBadge').textContent = unlocked ? '已解锁' : '点击同步';
    renderFeishuStatus(data.feishuStatus || 'pending', data.feishuSpaceUrl);

    if ((data.feishuStatus || 'pending') === 'pending' && state.orderId && state.sessionToken) {
      state.feishuPollTimer = setInterval(function () { pollOrderStatus(true, false); }, 6000);
    }
    if (state.sessionToken) {
      postJson('/api/studio/auth', { action: 'me' }, state.sessionToken).then(function (me) {
        if (me.ok && me.data && me.data.ok && me.data.user) saveWebSession(state.sessionToken, me.data.user);
      }).catch(function () {});
    }
  }

  async function pollOrderStatus(feishuOnly, manualClick) {
    if (!state.orderId || !state.sessionToken) return;
    if (state.pollBusy && !manualClick) return;
    state.pollBusy = true;
    try {
      var r = await postJson('/api/studio/pay', { action: 'query_order', orderId: state.orderId }, state.sessionToken);
      if (!r.data) return;
      if (r.status === 401 || r.data.kicked) {
        clearPollTimers();
        showBox('payErr', r.data.error || '登录态失效，请重新验证');
        return;
      }
      if (!r.ok || !r.data.ok) {
        if (manualClick) showBox('payErr', r.data.error || '查单暂忙，请稍后重试');
        return;
      }
      var st = r.data.status;
      if (st === 'paid') {
        showBox('payErr', '');
        if (feishuOnly) renderFeishuStatus(r.data.feishuStatus || 'pending', r.data.feishuSpaceUrl);
        else await showSuccessStage(r.data);
        return;
      }
      if (st === 'paid_provisioning') {
        $('pollText').textContent = '已收到付款，正在自动同步三端权限…';
        return;
      }
      if (st === 'expired') {
        clearPollTimers();
        savePendingOrder(null);
        state.orderId = '';
        $('pollText').textContent = '订单已超时未付款，请返回重新下单';
        return;
      }
      if (st === 'refunded' || st === 'paid_needs_refund' || st === 'paid_but_banned') {
        clearPollTimers();
        savePendingOrder(null);
        state.orderId = '';
        showBox('payErr', r.data.error || '该笔订单已进入退款/核对流程，请联系作者处理。');
        return;
      }
      if (manualClick) showBox('payErr', '暂未收到到账回执，刚付完请稍候 3～5 秒自动刷新。');
    } catch (e) {
      if (manualClick) showBox('payErr', '网络波动，请稍后重试');
    } finally {
      state.pollBusy = false;
    }
  }

  function startPayPolling(expiresAtIso) {
    clearPollTimers();
    state.orderExpiresMs = Date.parse(expiresAtIso || '') || (Date.now() + 15 * 60 * 1000);
    function tick() {
      var remain = Math.max(0, Math.floor((state.orderExpiresMs - Date.now()) / 1000));
      var m = String(Math.floor(remain / 60)).padStart(2, '0');
      var s = String(remain % 60).padStart(2, '0');
      if (remain <= 0) {
        $('pollText').textContent = '正在做最终核验…';
        pollOrderStatus(false, false);
        return;
      }
      $('pollText').textContent = '等待付款回执，付完自动放行（剩余 ' + m + ':' + s + '）';
    }
    tick();
    state.countdownTimer = setInterval(tick, 1000);
    state.pollTimer = setInterval(function () { pollOrderStatus(false, false); }, 2500);
  }

  function enterPayStage(ordData) {
    state.orderId = ordData.orderId || '';
    state.orderChannel = ordData.channel || 'alipay';
    showBox('payErr', '');

    $('payOrderId').textContent = state.orderId;
    $('payPhoneMask').textContent = state.user ? (state.user.maskedPhone || maskPhone(state.user.phone)) : '-';
    $('payAmountText').textContent = '¥' + Number(ordData.amountYuan || getActivePlan().priceCny).toFixed(2);

    var isAliUrl = Boolean(ordData.payUrl && isTrustedUrl(ordData.payUrl));
    $('alipayStage').hidden = !isAliUrl;
    $('qrStage').hidden = isAliUrl;

    if (isAliUrl) {
      $('alipayOpenBtn').href = ordData.payUrl;
      $('alipaySameTabBtn').href = ordData.payUrl;
    } else {
      var frame = $('qrFrame');
      while (frame.firstChild) frame.removeChild(frame.firstChild);
      if (ordData.qrImg && isTrustedUrl(ordData.qrImg)) {
        var img = doc.createElement('img');
        img.src = ordData.qrImg;
        img.alt = '微信支付二维码';
        frame.appendChild(img);
      }
    }

    setCheckoutStep(2);
    startPayPolling(ordData.expiresAt);
  }

  async function onLogoutSwitch(targetScope) {
    var tok = state.sessionToken;
    clearPollTimers();
    savePendingOrder(null);
    saveWebSession('', null);
    state.orderId = '';
    state.wikiLicenseCode = '';
    state.wikiUnlockedReady = false;
    showBox('formErr', '');
    showBox('formOk', '');
    showBox('mFormErr', '');
    showBox('mFormOk', '');
    setCheckoutStep(1);
    renderCheckoutModal();
    renderMemberModal();
    loadCaptcha(targetScope || 'co');
    if (tok) postJson('/api/studio/auth', { action: 'logout' }, tok).catch(function () {});
  }

  async function restoreSessionAndRoute() {
    var params = new URLSearchParams(win.location.search || '');
    var retOid = String(params.get('return_order') || '').trim();
    var wantsCheckout = Boolean(retOid) || params.get('direct') === '1' || win.location.hash === '#checkout';

    var saved = readSavedWebSession();
    if (saved && saved.token) {
      try {
        var r = await postJson('/api/studio/auth', { action: 'me' }, saved.token);
        if (r.ok && r.data && r.data.ok && r.data.user) {
          saveWebSession(saved.token, r.data.user);
          if (r.data.user.vipActive) fetchExistingWikiPass();
          var pending = readPendingOrder();
          var targetOid = /^[A-Za-z0-9_]{8,40}$/.test(retOid) ? retOid : (pending ? pending.orderId : '');
          if (targetOid && (retOid || wantsCheckout)) {
            openModal('checkoutModal');
            renderCheckoutModal();
            enterPayStage({
              orderId: targetOid,
              channel: (pending && pending.channel) || 'alipay',
              amountYuan: (pending && pending.amountYuan) || getActivePlan().priceCny,
              expiresAt: (pending && pending.expiresAt) || new Date(Date.now() + 10 * 60 * 1000).toISOString(),
              payUrl: (pending && pending.payUrl) || ''
            });
            pollOrderStatus(false, false);
            return;
          }
          if (wantsCheckout) openCheckoutModal(false);
          return;
        }
      } catch (e) {}
      saveWebSession('', null);
    }

    if (wantsCheckout) openCheckoutModal(true);
  }

  function bindCopy(btnId, textFn, feedbackText) {
    var btn = $(btnId);
    if (!btn) return;
    btn.addEventListener('click', function () {
      var val = textFn();
      if (!val) return;
      if (navigator.clipboard) navigator.clipboard.writeText(val).catch(function () {});
      var orig = btn.textContent;
      btn.textContent = feedbackText || '已复制';
      setTimeout(function () { btn.textContent = orig; }, 2000);
    });
  }

  function initObservers() {
    if (!('IntersectionObserver' in win)) return;
    var heroObs = new IntersectionObserver(function (entries) {
      state.heroInView = entries[0].isIntersecting;
      updateStickyVisibility();
    }, { threshold: 0.05 });
    heroObs.observe($('heroBuyBtn'));

    var closeObs = new IntersectionObserver(function (entries) {
      state.closeInView = entries[0].isIntersecting;
      updateStickyVisibility();
    }, { threshold: 0.05 });
    closeObs.observe($('closeBuyBtn'));
  }

  function init() {
    state.deviceId = getOrCreateDeviceId();

    // Primary Buy Triggers (All open Checkout Modal + warm captcha on hover)
    ['heroBuyBtn', 'stickyBuyBtn', 'closeBuyBtn', 'mobileBuyBtn', 'letterGoBuyBtn'].forEach(function (id) {
      var el = $(id);
      el.addEventListener('click', function () { openCheckoutModal(false); });
      el.addEventListener('pointerenter', function () {
        if (!state.sessionToken && !state.coChallengeToken) loadCaptcha('co');
      }, { once: true });
    });

    // Member Triggers
    ['topMemberBtn', 'footerMemberBtn'].forEach(function (id) {
      $(id).addEventListener('click', openMemberModal);
    });
    $('switchToMemberBtn').addEventListener('click', openMemberModal);
    $('memberGoBuyBtn').addEventListener('click', function () { openCheckoutModal(false); });

    // Download Triggers
    ['openDownloadBtn', 'footerDownloadBtn', 'doneOpenDownloadBtn'].forEach(function (id) {
      $(id).addEventListener('click', openDownloadModal);
    });
    bindCopy('dlCopyBtn', function () {
      return state.latestDownloadUrl || 'https://vip.guijiyeren.com/';
    }, '已复制，发到电脑浏览器打开即下');

    // Reader & Seats Wall Triggers
    $('openFullLetterBtn').addEventListener('click', function () { openReaderModal('letter'); });
    $('openSeatsWallBtn').addEventListener('click', function () { openReaderModal('seats'); });

    // Lightbox Triggers
    $('heroShotZoom').addEventListener('click', function () {
      openLightbox('/vip/assets/sw-oneclick.webp', '《硅基野人自媒体全自动系统》一句成片真实界面');
    });
    $('swStageZoom').addEventListener('click', function () {
      var cur = SW_TABS[state.activeSwTab] || SW_TABS.oneclick;
      openLightbox(cur.img, cur.alt);
    });
    $('openWallZoomBtn').addEventListener('click', function () {
      openLightbox('/vip/assets/software-wall.webp', '《硅基野人自媒体全自动系统》6 大核心模块全景实机图');
    });
    $('vaultShotZoom').addEventListener('click', function () {
      openLightbox('/vip/assets/vault-video.webp', '第 239 期 90 秒黑金实战战报实景');
    });
    $('imgLightbox').addEventListener('click', closeLightbox);

    // Modal Backdrop & Close Buttons
    doc.querySelectorAll('[data-close-modal]').forEach(function (btn) {
      btn.addEventListener('click', closeAllModals);
    });
    ['checkoutModal', 'memberModal', 'downloadModal', 'readerModal'].forEach(function (id) {
      $(id).addEventListener('click', function (e) {
        if (e.target === $(id)) closeAllModals();
      });
    });
    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (!$('imgLightbox').hidden) closeLightbox();
        else if (state.activeModal) closeAllModals();
      }
    });

    // Software Tabs
    doc.querySelectorAll('[data-sw-tab]').forEach(function (tab) {
      tab.addEventListener('click', function () {
        switchSwTab(tab.getAttribute('data-sw-tab'));
      });
    });

    // Checkout Modal Events
    $('captchaRefreshBtn').addEventListener('click', function () { loadCaptcha('co'); });
    $('sendSmsBtn').addEventListener('click', function () { handleSendSms('co'); });
    $('captchaAnswer').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); handleSendSms('co'); }
    });
    $('unifiedCheckoutForm').addEventListener('submit', onCheckoutSubmit);
    $('switchPhoneBtn').addEventListener('click', function () { onLogoutSwitch('co'); });
    $('chAlipayBtn').addEventListener('click', function () {
      state.selectedChannel = 'alipay';
      renderCheckoutModal();
    });
    $('chWechatBtn').addEventListener('click', function () {
      state.selectedChannel = 'wechat';
      renderCheckoutModal();
    });
    $('manualVerifyBtn').addEventListener('click', function () { pollOrderStatus(false, true); });
    $('backFormBtn').addEventListener('click', function () {
      clearPollTimers();
      savePendingOrder(null);
      state.orderId = '';
      setCheckoutStep(1);
    });
    $('fastEnterWikiBtn').addEventListener('click', function () { enterUnlockedWiki($('fastEnterWikiBtn'), 'formErr'); });
    $('enterWikiBtn').addEventListener('click', function () { enterUnlockedWiki($('enterWikiBtn'), 'doneErr'); });
    $('toggleOrderDetailsBtn').addEventListener('click', function () {
      var box = $('doneDetailsBox');
      box.hidden = !box.hidden;
      $('toggleOrderDetailsBtn').textContent = box.hidden ? '查看订单与授权详情 ▾' : '收起订单与授权详情 ▴';
    });
    bindCopy('copyCodeBtn', function () { return $('doneLicenseCode').textContent || ''; }, '已复制');
    bindCopy('copyBossWxBtn', function () { return $('bossWxId').textContent || 'guijiyeren'; }, '已复制');

    // Member Modal Events
    $('mCaptchaRefreshBtn').addEventListener('click', function () { loadCaptcha('m'); });
    $('mSendSmsBtn').addEventListener('click', function () { handleSendSms('m'); });
    $('mCaptchaAnswer').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); handleSendSms('m'); }
    });
    $('memberLoginForm').addEventListener('submit', onMemberSubmit);
    $('memberSwitchPhoneBtn').addEventListener('click', function () { onLogoutSwitch('m'); });
    $('memberEnterWikiBtn').addEventListener('click', function () { enterUnlockedWiki($('memberEnterWikiBtn'), 'memberAuthedErr'); });

    initAccordions();
    initObservers();
    renderSeatsSummary();
    renderPriceSync();
    renderDownloadModal();
    loadSeatsData();
    loadWikiMeta();
    loadPayConfig();
    loadLatestSoftwareInfo();
    restoreSessionAndRoute();
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})(window, document);
