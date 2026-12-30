/* 硅基野人 · vip.guijiyeren.com 自适应旗舰主页 ＋ 无痛一步开通三端收银引擎（v3） */
(function (win, doc) {
  'use strict';

  var WIKI_SESSION_KEY = 'guiji_wiki_session_v2';
  var WEB_SESS_KEY = 'gyr_vip_web_sess';
  var WEB_DID_KEY = 'gyr_vip_web_did';
  var PENDING_ORDER_KEY = 'gyr_vip_pending_order';
  var DEFAULT_WIKI_TTL_MS = 7 * 24 * 3600 * 1000;
  var FEISHU_FALLBACK_URL = 'https://guijiyeren.feishu.cn/wiki/XO5rwmM83iJ28VktYo9ctM12nYd';
  var IS_WX_WEBVIEW = /MicroMessenger/i.test(navigator.userAgent || '');
  var IS_MOBILE = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');

  var FALLBACK_SEATS = {
    total: 50,
    members: [
      { no: 33, masked: 'z**z', date: '2026.12.28', status: '飞书总仓已开通' },
      { no: 32, masked: '程**', date: '2026.12.28', status: '飞书总仓已开通' },
      { no: 31, masked: '沈**', date: '2026.12.28', status: '飞书总仓已开通' },
      { no: 30, masked: '许**', date: '2026.12.28', status: '飞书总仓已开通' },
      { no: 29, masked: '宫**', date: '2026.12.26', status: '飞书总仓已开通' },
      { no: 28, masked: '星**强', date: '2026.12.24', status: '飞书总仓已开通' }
    ]
  };

  var state = {
    mode: 'buy', // 'buy' | 'member'
    deviceId: '',
    sessionToken: '',
    user: null,
    challengeToken: '',
    smsCooldown: 0,
    smsCooldownTimer: null,
    plans: [
      { id: 'studio_y1', name: '硅基野人 VIP 实战会员（年卡）', priceCny: 299, days: 365, badge: '创始早鸟 · 三端通用', enabled: true }
    ],
    selectedPlanId: 'studio_y1',
    channels: ['alipay'],
    providers: { alipay: 'alipay_official' },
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
    showAllMembers: false,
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
    } catch (e) {
      return false;
    }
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
    } catch (e) {
      return null;
    }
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
    } catch (e) {
      return null;
    }
  }

  function clearPollTimers() {
    if (state.pollTimer) { clearInterval(state.pollTimer); state.pollTimer = null; }
    if (state.feishuPollTimer) { clearInterval(state.feishuPollTimer); state.feishuPollTimer = null; }
    if (state.countdownTimer) { clearInterval(state.countdownTimer); state.countdownTimer = null; }
  }

  function setStep(num) {
    $('stepForm').hidden = num !== 1;
    $('stepPay').hidden = num !== 2;
    $('stepDone').hidden = num !== 3;
    $('st1').classList.toggle('is-on', num === 1);
    $('st2').classList.toggle('is-on', num === 2);
    $('st3').classList.toggle('is-on', num === 3);
  }

  function showBox(id, msg) {
    var el = $(id);
    if (!el) return;
    if (!msg) {
      el.hidden = true;
      el.textContent = '';
      return;
    }
    el.textContent = msg;
    el.hidden = false;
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
    return state.plans[0] || { id: 'studio_y1', name: '硅基野人 VIP 实战会员（年卡）', priceCny: 299, days: 365, badge: '创始早鸟 · 三端通用' };
  }

  /* ===== 33/50 Founders Seat Wall Renderer (Synced with /vip/seats.json) ===== */
  function renderSeatsWall() {
    var d = state.seatsData || FALLBACK_SEATS;
    var total = Number(d.total || 50);
    var members = Array.isArray(d.members) ? d.members.slice() : [];
    members.sort(function (a, b) { return Number(b.no || 0) - Number(a.no || 0); });
    var taken = members.length ? Math.max(members.length, Number(members[0].no || 0)) : 33;
    var remain = Math.max(0, total - taken);
    var latestDate = (members[0] && members[0].date) ? members[0].date : '2026.12.28';

    if ($('heroSeatPill')) $('heroSeatPill').textContent = '🔥 创始体验期 · 已登记 ' + taken + ' / ' + total + ' 位（剩余 ' + remain + ' 席）';
    if ($('heroSeatStat')) $('heroSeatStat').textContent = taken + ' / ' + total;
    if ($('coSeatBadge')) $('coSeatBadge').textContent = '创始仅剩 ' + remain + ' 席';
    if ($('floatPriceSub')) $('floatPriceSub').textContent = '三端通用 · 创始仅剩 ' + remain + ' 席';
    if ($('seatUpdatedDate')) $('seatUpdatedDate').textContent = '同步截至 ' + latestDate;
    if ($('seatHeadline')) {
      $('seatHeadline').innerHTML = '已登记 ' + taken + ' / ' + total + ' 位 <small>仅剩 ' + remain + ' 席</small>';
    }
    if ($('seatProgressFill')) {
      $('seatProgressFill').style.width = Math.min(100, Math.round((taken / total) * 100)) + '%';
    }

    var grid = $('seatGrid');
    if (grid) {
      while (grid.firstChild) grid.removeChild(grid.firstChild);
      for (var i = 1; i <= total; i++) {
        var cell = doc.createElement('div');
        var isTaken = i <= taken;
        cell.className = 'seat-cell ' + (isTaken ? 'taken' : 'open');
        var numStr = String(i).padStart(2, '0');
        cell.innerHTML = numStr + '<small>' + (isTaken ? '登记' : '待席') + '</small>';
        grid.appendChild(cell);
      }
    }

    var listEl = $('memberList');
    var toggleBtn = $('toggleAllMembersBtn');
    if (listEl) {
      while (listEl.firstChild) listEl.removeChild(listEl.firstChild);
      var showList = state.showAllMembers ? members : members.slice(0, 6);
      showList.forEach(function (m) {
        var row = doc.createElement('div');
        row.className = 'm-row';
        var noStr = 'NO.' + String(m.no || '').padStart(3, '0');
        row.innerHTML =
          '<div class="m-left">' +
            '<span class="m-no"></span>' +
            '<span class="m-name"></span>' +
            '<span class="m-date"></span>' +
          '</div>' +
          '<span class="m-ok"></span>';
        row.querySelector('.m-no').textContent = noStr;
        row.querySelector('.m-name').textContent = '会员 ' + (m.masked || '***');
        row.querySelector('.m-date').textContent = (m.date || '') + ' 开通';
        row.querySelector('.m-ok').textContent = '✓ ' + (m.status || '飞书总仓已开通');
        listEl.appendChild(row);
      });
    }
    if (toggleBtn) {
      if (members.length <= 6) {
        toggleBtn.hidden = true;
      } else {
        toggleBtn.hidden = false;
        toggleBtn.textContent = state.showAllMembers
          ? '收起完整创始会员记录 ↑'
          : ('展开查看全部 ' + members.length + ' 位已登记创始会员 ↓');
      }
    }
  }

  async function loadSeatsData() {
    try {
      var res = await fetch('/vip/seats.json?t=' + Date.now(), { cache: 'no-store' });
      var data = await res.json();
      if (res.ok && data && Array.isArray(data.members) && data.members.length) {
        state.seatsData = data;
        renderSeatsWall();
      }
    } catch (e) {}
  }

  /* ===== Plan, Channel & Mode Rendering ===== */
  function renderHeroAndPlans() {
    var plan = getActivePlan();
    var priceStr = '¥' + plan.priceCny;
    var unitStr = plan.days >= 360 ? '/ 年' : ('/ ' + plan.days + ' 天');

    $('priceNow').textContent = priceStr;
    $('priceUnit').textContent = unitStr;
    $('priceOrig').hidden = plan.days < 360;
    if ($('floatPriceNow')) $('floatPriceNow').textContent = priceStr;
    $('st2').textContent = '2. 付 ' + priceStr;

    var listEl = $('planList');
    if (listEl) {
      while (listEl.firstChild) listEl.removeChild(listEl.firstChild);
      state.plans.forEach(function (p) {
        var btn = doc.createElement('button');
        btn.type = 'button';
        btn.className = 'plan-item' + (p.id === plan.id ? ' is-on' : '');
        btn.innerHTML =
          '<div><span class="p-name"></span><span class="p-badge"></span></div>' +
          '<div class="p-price"></div>';
        btn.querySelector('.p-name').textContent = p.name;
        btn.querySelector('.p-badge').textContent = (p.badge ? p.badge + ' · ' : '') + p.days + ' 天三端有效';
        btn.querySelector('.p-price').innerHTML = '¥' + p.priceCny + ' <small>/' + p.days + '天</small>';
        btn.addEventListener('click', function () {
          state.selectedPlanId = p.id;
          renderHeroAndPlans();
          renderCheckoutState();
        });
        listEl.appendChild(btn);
      });
    }
  }

  function renderCheckoutState() {
    var loggedIn = Boolean(state.sessionToken && state.user);
    var isVip = Boolean(loggedIn && state.user.vipActive);
    var isPerm = Boolean(loggedIn && state.user.isPermanent);
    var isMemberMode = state.mode === 'member';

    $('tabBuyBtn').classList.toggle('is-on', !isMemberMode);
    $('tabBuyBtn').setAttribute('aria-selected', !isMemberMode ? 'true' : 'false');
    $('tabMemberBtn').classList.toggle('is-on', isMemberMode);
    $('tabMemberBtn').setAttribute('aria-selected', isMemberMode ? 'true' : 'false');

    $('authedBar').hidden = !loggedIn;
    if (loggedIn) {
      $('authedPhoneMask').textContent = state.user.maskedPhone || maskPhone(state.user.phone);
    }

    $('existingVipCard').hidden = !isVip;
    if (isVip) {
      $('existingVipDesc').textContent = isPerm
        ? '您为永久 VIP 会员，桌面软件与 311 页官网同步总仓均可直接使用。'
        : ('有效期至 ' + String(state.user.vipExpiresAt || '').slice(0, 10) + '，点下面直接 1 秒进 311 页总仓，也可续费再加 365 天。');
    }

    $('memberModeTip').hidden = !(isMemberMode && !loggedIn);
    $('smsFieldsWrap').hidden = loggedIn;

    var hidePurchase = isMemberMode || isPerm;
    $('purchaseFieldsWrap').hidden = hidePurchase;
    $('wechatIdWrap').hidden = hidePurchase;
    $('agreeWrap').hidden = loggedIn && isMemberMode;
    $('unifiedCheckoutForm').hidden = (loggedIn && isPerm) || (loggedIn && isVip && isMemberMode);

    $('planLabel').textContent = isVip ? '续费延长 VIP 有效期' : '开通方案';

    var hasAli = state.channels.indexOf('alipay') >= 0;
    var hasWx = state.channels.indexOf('wechat') >= 0;
    if (state.selectedChannel === 'wechat' && !hasWx && hasAli) state.selectedChannel = 'alipay';
    if (state.selectedChannel === 'alipay' && !hasAli && hasWx) state.selectedChannel = 'wechat';

    $('chAlipayBtn').classList.toggle('is-on', state.selectedChannel === 'alipay' && hasAli);
    $('chAlipayBtn').classList.toggle('is-pending', !hasAli);
    $('chAlipaySub').textContent = hasAli ? '官方直连 · 秒开' : '通道维护中';

    $('chWechatBtn').classList.toggle('is-on', state.selectedChannel === 'wechat' && hasWx);
    $('chWechatBtn').classList.toggle('is-pending', !hasWx);
    $('chWechatSub').textContent = hasWx ? '微信扫码 · 秒开' : '商户接入中';

    $('wxBrowserTip').hidden = !(IS_WX_WEBVIEW && state.selectedChannel === 'alipay' && !hidePurchase);

    var plan = getActivePlan();
    var btn = $('primaryActionBtn');
    if (isMemberMode) {
      btn.className = 'btn btn-dark';
      btn.disabled = false;
      btn.textContent = loggedIn ? '检查 VIP 状态并进入总仓 →' : '验证手机号，1 秒直进 311 页总仓 →';
    } else if (!state.payConfigured) {
      btn.className = 'btn btn-pay';
      btn.disabled = true;
      btn.textContent = '收银台维护中，请稍后再试';
    } else {
      btn.className = 'btn btn-pay';
      btn.disabled = false;
      var verb = isVip ? '续费' : (loggedIn ? '立即' : '验证并');
      btn.textContent = state.selectedChannel === 'wechat'
        ? (verb + '生成微信付款码 · ¥' + plan.priceCny + ' →')
        : (verb + '前往支付宝安全付款 · ¥' + plan.priceCny + ' →');
    }
  }

  async function loadPayConfig() {
    try {
      var res = await fetch('/api/studio/pay', { cache: 'no-store' });
      var data = await res.json();
      if (!res.ok || !data || !data.ok) return;
      state.payConfigured = Boolean(data.payConfigured);
      if (Array.isArray(data.channels) && data.channels.length) state.channels = data.channels;
      if (data.providers && typeof data.providers === 'object') state.providers = data.providers;
      if (data.supportWechat) {
        state.supportWechat = String(data.supportWechat).trim();
        if ($('bossWxId')) $('bossWxId').textContent = state.supportWechat;
      }
      if (Array.isArray(data.plans) && data.plans.length) {
        state.plans = data.plans;
        var found = state.plans.some(function (p) { return p.id === state.selectedPlanId; });
        if (!found) state.selectedPlanId = state.plans[0].id;
      }
      if (data.vipVaultHint && $('heroSub')) $('heroSub').textContent = data.vipVaultHint;
      renderHeroAndPlans();
      renderCheckoutState();
    } catch (e) {}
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
        if ($('heroSwVer')) $('heroSwVer').textContent = 'V' + ver;
        if ($('swVerTitle')) $('swVerTitle').textContent = 'V' + ver;
        if ($('swDlTitle')) $('swDlTitle').textContent = '立即免费下载《硅基野人自媒体全自动系统》最新版（V' + ver + '）';
      }
      if (isTrustedUrl(url)) {
        state.latestDownloadUrl = url;
        var label = '⬇ 下载最新版 Windows 桌面软件（V' + state.latestVersion + '）';
        [$('existingDownloadBtn'), $('doneDownloadBtn')].forEach(function (a) {
          if (!a) return;
          a.href = url;
          a.textContent = label;
          a.hidden = false;
        });
        var mainDl = $('mainDownloadBtn');
        var heroDl = $('heroDownloadBtn');
        if (IS_MOBILE) {
          if (mainDl) {
            mainDl.removeAttribute('href');
            mainDl.textContent = '📋 手机端：一键复制电脑版下载网址';
            mainDl.onclick = function (e) { e.preventDefault(); copyDownloadUrl(mainDl); };
          }
          if (heroDl) {
            heroDl.textContent = '📋 手机端：复制软件电脑版下载网址';
            heroDl.onclick = function (e) { e.preventDefault(); copyDownloadUrl(heroDl); };
          }
          if ($('swDlSub')) {
            $('swDlSub').textContent = '本软件为 Windows 电脑版，复制链接发到微信「文件传输助手」在电脑直接高速下载。';
          }
        } else {
          if (mainDl) {
            mainDl.href = url;
            mainDl.textContent = '⬇ 立即免费下载安装包（V' + state.latestVersion + '）';
          }
          if (heroDl) {
            heroDl.href = url;
            heroDl.setAttribute('target', '_blank');
            heroDl.setAttribute('rel', 'noopener noreferrer');
            heroDl.textContent = '⬇ 免费下载 Windows 桌面软件（V' + state.latestVersion + '）';
          }
        }
      }
    } catch (e) {}
  }

  function copyDownloadUrl(btnEl) {
    var target = state.latestDownloadUrl || (win.location.origin + '/vip/#software');
    if (navigator.clipboard) navigator.clipboard.writeText(target).catch(function () {});
    if (btnEl) {
      var orig = btnEl.textContent;
      btnEl.textContent = '✅ 已复制，发到电脑浏览器打开即可下载';
      setTimeout(function () { btnEl.textContent = orig; }, 2200);
    }
  }

  /* ===== SMS Captcha & Verification ===== */
  async function loadCaptcha() {
    state.challengeToken = '';
    try {
      var r = await postJson('/api/studio/auth', { action: 'challenge' });
      if (r.ok && r.data && r.data.ok && r.data.svgDataUrl) {
        state.challengeToken = r.data.challengeToken || '';
        $('captchaImg').src = r.data.svgDataUrl;
        if (r.data.smsEnabled === false) {
          showBox('formErr', '短信通道当前由管理员临时暂停，请稍后再试或联系作者。');
        }
      } else {
        showBox('formErr', (r.data && r.data.error) || '加载图形验证码失败，请点图刷新');
      }
    } catch (e) {
      showBox('formErr', '网络波动，请点图形验证码刷新重试');
    }
  }

  function startSmsCooldown(sec) {
    if (state.smsCooldownTimer) { clearInterval(state.smsCooldownTimer); state.smsCooldownTimer = null; }
    state.smsCooldown = Math.max(1, Number(sec || 60));
    var btn = $('sendSmsBtn');
    function tick() {
      if (state.smsCooldown <= 0) {
        clearInterval(state.smsCooldownTimer);
        state.smsCooldownTimer = null;
        btn.disabled = false;
        btn.textContent = '重新获取';
        return;
      }
      btn.disabled = true;
      btn.textContent = state.smsCooldown + 's 后重发';
      state.smsCooldown -= 1;
    }
    tick();
    state.smsCooldownTimer = setInterval(tick, 1000);
  }

  async function onSendSms() {
    showBox('formErr', '');
    showBox('formOk', '');
    var phone = normalizePhone($('loginPhone').value);
    var ans = String($('captchaAnswer').value || '').trim().toUpperCase();
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      showBox('formErr', '请输入正确的 11 位中国大陆手机号');
      $('loginPhone').focus();
      return;
    }
    if (!/^[A-Z0-9]{4}$/.test(ans)) {
      showBox('formErr', '请先输入左侧 4 位图形防刷码');
      $('captchaAnswer').focus();
      return;
    }
    if (!$('agreeTermsChk').checked) {
      showBox('formErr', '请先勾选同意下方服务说明');
      return;
    }
    var btn = $('sendSmsBtn');
    btn.disabled = true;
    btn.textContent = '发送中…';
    try {
      var r = await postJson('/api/studio/auth', {
        action: 'send_code',
        phone: phone,
        deviceId: state.deviceId,
        challengeToken: state.challengeToken,
        captchaAnswer: ans,
        agreeTerms: true
      });
      if (r.data && r.data.refreshCaptcha) {
        $('captchaAnswer').value = '';
        loadCaptcha();
      }
      if (!r.ok || !r.data || !r.data.ok) {
        if (r.data && r.data.cooldownSec) startSmsCooldown(r.data.cooldownSec);
        else { btn.disabled = false; btn.textContent = '获取验证码'; }
        showBox('formErr', (r.data && r.data.error) || '短信发送失败，请稍后重试');
        return;
      }
      showBox('formOk', '验证码已发至 ' + (r.data.maskedPhone || maskPhone(phone)) + '，请查收【恒创联众】短信并填入下方。');
      startSmsCooldown(r.data.cooldownSec || 60);
      $('smsCode').focus();
    } catch (e) {
      btn.disabled = false;
      btn.textContent = '获取验证码';
      showBox('formErr', '网络异常，请稍后重试');
    }
  }

  /* ===== Wiki Auto-Unlock Bridge (Writes guiji_wiki_session_v2 on Same Origin!) ===== */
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

  async function fetchAndUnlockExistingWikiPass() {
    if (!state.sessionToken) return false;
    try {
      var r = await postJson('/api/studio/pay', { action: 'my_wiki_pass' }, state.sessionToken);
      if (r.ok && r.data && r.data.ok && r.data.wikiLicenseCode) {
        $('existingLicenseCode').textContent = r.data.wikiLicenseCode;
        $('existingCodeBox').hidden = false;
        return await exchangeWikiLicenseToSession(r.data.wikiLicenseCode);
      }
    } catch (e) {}
    return false;
  }

  async function enterUnlockedWiki(btnEl) {
    var oldTxt = btnEl ? btnEl.textContent : '';
    if (btnEl) {
      btnEl.disabled = true;
      btnEl.textContent = '正在写入同步总仓解锁钥匙…';
    }
    try {
      if (!state.wikiUnlockedReady) {
        if (!state.wikiLicenseCode && state.sessionToken) {
          var r = await postJson('/api/studio/pay', { action: 'my_wiki_pass' }, state.sessionToken);
          if (r.ok && r.data && r.data.ok && r.data.wikiLicenseCode) {
            state.wikiLicenseCode = r.data.wikiLicenseCode;
          }
        }
        if (state.wikiLicenseCode) {
          await exchangeWikiLicenseToSession(state.wikiLicenseCode);
        }
      }
      win.location.href = '/wiki/';
    } finally {
      if (btnEl) {
        btnEl.disabled = false;
        btnEl.textContent = oldTxt;
      }
    }
  }

  /* ===== Painless 1-Click Unified Submit (Verify SMS + Smart VIP Check + Instant Order!) ===== */
  async function onUnifiedSubmit(ev) {
    ev.preventDefault();
    showBox('formErr', '');
    showBox('formOk', '');
    showBox('chNoticeBox', '');

    var btn = $('primaryActionBtn');
    var justLoggedIn = false;

    // 1. If not verified yet, verify SMS right inside this single button click!
    if (!state.sessionToken) {
      var phone = normalizePhone($('loginPhone').value);
      var code = String($('smsCode').value || '').trim();
      if (!/^1[3-9]\d{9}$/.test(phone)) {
        showBox('formErr', '请先输入正确的 11 位手机号');
        $('loginPhone').focus();
        return;
      }
      if (!/^\d{6}$/.test(code)) {
        showBox('formErr', '请先点「获取验证码」并输入收到的 6 位短信验证码');
        $('smsCode').focus();
        return;
      }
      if (!$('agreeTermsChk').checked) {
        showBox('formErr', '请先勾选同意服务说明');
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
          showBox('formErr', (lr.data && lr.data.error) || '短信验证码核验失败，请核对后重试');
          renderCheckoutState();
          return;
        }
        saveWebSession(lr.data.sessionToken, lr.data.user);
        $('smsCode').value = '';
        justLoggedIn = true;
        renderCheckoutState();
      } catch (e) {
        showBox('formErr', '验证网络异常，请稍后重试');
        renderCheckoutState();
        return;
      }
    }

    // 2. Member Lookup Mode -> if VIP, auto-unlock & enter /wiki/ in 1 second!
    if (state.mode === 'member') {
      if (state.user && state.user.vipActive) {
        btn.disabled = true;
        btn.textContent = '✅ 已识别 VIP，正在直进 311 页总仓…';
        await fetchAndUnlockExistingWikiPass();
        win.location.href = '/wiki/';
        return;
      }
      showBox('formOk', '手机号已验证，该账号当前尚未开通 VIP；可直接切换到左侧「立即开通 VIP」一步开通。');
      state.mode = 'buy';
      renderCheckoutState();
      return;
    }

    // 3. Buy Mode safety guard: if newly verified user is ALREADY VIP, show Fast-Track instead of charging blindly!
    if (justLoggedIn && state.user && state.user.vipActive) {
      await fetchAndUnlockExistingWikiPass();
      showBox('formOk', '🎉 识别到您已是 VIP 会员！可直接点上方金色按钮 1 秒进 311 页总仓，如需续费再点下方付款按钮即可。');
      renderCheckoutState();
      return;
    }

    // 4. Create Order directly on /api/studio/pay!
    if (state.channels.indexOf(state.selectedChannel) < 0) {
      showBox('formErr', state.selectedChannel === 'wechat'
        ? '微信支付商户号正在接入中，请先切换到「支付宝支付」（同样 1 秒自动开通三端会员）。'
        : '当前支付通道暂不可用，请切换另一种支付方式。');
      renderCheckoutState();
      return;
    }

    var plan = getActivePlan();
    btn.disabled = true;
    btn.textContent = '正在拉起官方安全收银台…';

    try {
      var r = await postJson('/api/studio/pay', {
        action: 'create_order',
        planId: plan.id,
        channel: state.selectedChannel,
        expectedPriceCny: plan.priceCny,
        expectedDays: plan.days,
        webOrigin: win.location.origin,
        wechatId: String($('wechatId').value || '').trim()
      }, state.sessionToken);

      if (r.status === 401 || (r.data && r.data.kicked)) {
        saveWebSession('', null);
        renderCheckoutState();
        loadCaptcha();
        showBox('formErr', (r.data && r.data.error) || '登录态已过期，请重新验证手机号');
        return;
      }
      if (r.data && r.data.priceChanged) {
        await loadPayConfig();
        showBox('formErr', r.data.error || '套餐价格刚刚更新，已为您刷新最新方案，请核对后再点支付。');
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
      showBox('formErr', '下单网络异常，请稍后重试');
    } finally {
      renderCheckoutState();
    }
  }

  /* ===== Step 2 & Step 3 Order Polling & Success ===== */
  function renderFeishuStatus(feishuStatus, note, spaceUrl) {
    var card = $('feishuCard');
    var title = $('feishuStatusTitle');
    var desc = $('feishuStatusDesc');
    var btn = $('openFeishuBtn');
    var url = (spaceUrl && isTrustedUrl(spaceUrl)) ? spaceUrl : state.feishuSpaceUrl;
    btn.href = url;

    if (feishuStatus === 'granted') {
      card.classList.add('is-ok');
      title.textContent = '✅ 飞书私密 VIP 总仓已自动开通！';
      desc.textContent = '账号 ' + (state.user ? (state.user.maskedPhone || maskPhone(state.user.phone)) : '') + ' 已获得 311 页飞书原版总仓权限，点下方用同手机号登录飞书即可浏览。';
      btn.hidden = false;
      if (state.feishuPollTimer) { clearInterval(state.feishuPollTimer); state.feishuPollTimer = null; }
      return;
    }

    card.classList.remove('is-ok');
    if (feishuStatus === 'needs_contact') {
      title.textContent = '飞书暂未搜到该手机号，请顺手核对';
      desc.textContent = '您的软件 VIP 与 311 页官网同步总仓已秒开！如飞书关闭了「通过手机号找到我」，开启后报订单号 ' + state.orderId + ' 立即为您免费补拉。';
      btn.hidden = true;
      if (state.feishuPollTimer) { clearInterval(state.feishuPollTimer); state.feishuPollTimer = null; }
      return;
    }

    title.textContent = '⏳ 正在为您自动开通飞书私密 VIP 总仓…';
    desc.textContent = '已加入自动开通队列，后台小管家每 5 分钟内自动拉入并通知；等待期间可先点上方直接逛 311 页官网同步总仓。';
    btn.hidden = true;
  }

  async function showSuccessStage(data) {
    clearPollTimers();
    savePendingOrder(null);
    setStep(3);

    var code = data.wikiLicenseCode || state.wikiLicenseCode || '';
    $('doneLicenseCode').textContent = code || '正在同步授权码…';
    $('doneOrderInline').textContent = state.orderId || '-';
    if ($('bossWxId')) $('bossWxId').textContent = state.supportWechat || 'guijiyeren';
    if (data.vipExpiresAt) {
      $('doneExpireHint').textContent = '会员有效期至：' + String(data.vipExpiresAt).slice(0, 10) + '（三端同步有效）';
    } else {
      $('doneExpireHint').textContent = '三端同步有效';
    }
    if (state.user) {
      $('softSyncDesc').textContent = '手机号 ' + (state.user.maskedPhone || maskPhone(state.user.phone)) + ' 已自动升级软件 VIP，打开《硅基野人自媒体全自动系统》用同手机号登录即可使用。';
    }

    if (code) await exchangeWikiLicenseToSession(code);
    renderFeishuStatus(data.feishuStatus || 'pending', data.feishuNote, data.feishuSpaceUrl);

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
        showBox('payErr', r.data.error || '登录状态已失效，请重新验证手机号');
        return;
      }
      if (!r.ok || !r.data.ok) {
        if (manualClick) showBox('payErr', r.data.error || '查单暂忙，请稍后重试');
        return;
      }
      var st = r.data.status;
      if (st === 'paid') {
        showBox('payErr', '');
        if (feishuOnly) renderFeishuStatus(r.data.feishuStatus || 'pending', r.data.feishuNote, r.data.feishuSpaceUrl);
        else await showSuccessStage(r.data);
        return;
      }
      if (st === 'paid_provisioning') {
        showBox('payErr', '');
        $('pollText').textContent = r.data.message || '已收到付款，正在自动同步三端会员权益…';
        return;
      }
      if (st === 'expired') {
        clearPollTimers();
        savePendingOrder(null);
        $('pollText').textContent = '本笔订单已超时未付款，请返回重新下单';
        return;
      }
      if (st === 'refunded' || st === 'paid_needs_refund' || st === 'paid_but_banned') {
        clearPollTimers();
        savePendingOrder(null);
        showBox('payErr', r.data.error || '该笔订单已进入退款/核对流程，请联系作者处理。');
        return;
      }
      if (manualClick) showBox('payErr', '暂未收到到账回执（刚付完请稍等 3～5 秒自动刷新）。');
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
        $('pollText').textContent = '正在做最终到账核验…';
        pollOrderStatus(false, false);
        return;
      }
      $('pollText').textContent = '请完成付款，付完 1 秒自动放行（剩余 ' + m + ':' + s + '）';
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
    $('payChannelLabel').textContent = state.orderChannel === 'wechat' ? '微信支付' : '支付宝官方收银台';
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
      } else if (ordData.codeUrl) {
        var tip = doc.createElement('div');
        tip.style.fontSize = '12.5px';
        tip.style.color = '#4c463f';
        tip.style.padding = '10px';
        tip.textContent = '付款链接已生成，请使用微信扫码完成支付';
        frame.appendChild(tip);
      }
    }

    setStep(2);
    startPayPolling(ordData.expiresAt);
  }

  async function onSwitchPhone() {
    var tok = state.sessionToken;
    clearPollTimers();
    savePendingOrder(null);
    saveWebSession('', null);
    state.wikiLicenseCode = '';
    state.wikiUnlockedReady = false;
    showBox('formErr', '');
    showBox('formOk', '');
    setStep(1);
    renderCheckoutState();
    loadCaptcha();
    if (tok) postJson('/api/studio/auth', { action: 'logout' }, tok).catch(function () {});
  }

  async function restoreSessionAndReturnOrder() {
    var saved = readSavedWebSession();
    if (!saved || !saved.token) {
      renderCheckoutState();
      loadCaptcha();
      return;
    }
    try {
      var r = await postJson('/api/studio/auth', { action: 'me' }, saved.token);
      if (r.ok && r.data && r.data.ok && r.data.user) {
        saveWebSession(saved.token, r.data.user);
        renderCheckoutState();
        if (r.data.user.vipActive) fetchAndUnlockExistingWikiPass();

        var params = new URLSearchParams(win.location.search || '');
        var retOid = String(params.get('return_order') || '').trim();
        var pending = readPendingOrder();
        var targetOid = /^[A-Za-z0-9_]{8,40}$/.test(retOid) ? retOid : (pending ? pending.orderId : '');
        if (targetOid) {
          enterPayStage({
            orderId: targetOid,
            channel: (pending && pending.channel) || 'alipay',
            amountYuan: (pending && pending.amountYuan) || getActivePlan().priceCny,
            expiresAt: (pending && pending.expiresAt) || new Date(Date.now() + 10 * 60 * 1000).toISOString(),
            payUrl: (pending && pending.payUrl) || ''
          });
          pollOrderStatus(false, false);
        }
        return;
      }
    } catch (e) {}
    saveWebSession('', null);
    renderCheckoutState();
    loadCaptcha();
  }

  function bindCopy(btnId, textFn) {
    var btn = $(btnId);
    if (!btn) return;
    btn.addEventListener('click', function () {
      var val = textFn();
      if (!val) return;
      if (navigator.clipboard) navigator.clipboard.writeText(val).catch(function () {});
      var orig = btn.textContent;
      btn.textContent = '已复制';
      setTimeout(function () { btn.textContent = orig; }, 1800);
    });
  }

  function init() {
    state.deviceId = getOrCreateDeviceId();

    // Mode tabs
    $('tabBuyBtn').addEventListener('click', function () {
      state.mode = 'buy';
      showBox('formErr', '');
      showBox('formOk', '');
      renderCheckoutState();
    });
    $('tabMemberBtn').addEventListener('click', function () {
      state.mode = 'member';
      showBox('formErr', '');
      showBox('formOk', '');
      renderCheckoutState();
    });
    $('heroMemberFastBtn').addEventListener('click', function () {
      state.mode = 'member';
      showBox('formErr', '');
      showBox('formOk', '');
      renderCheckoutState();
      $('checkout').scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (!state.sessionToken && $('loginPhone')) $('loginPhone').focus();
    });

    // Software wall lightbox
    var lb = $('imgLightbox');
    var lbImg = $('lightboxImg');
    if ($('swWallZoom') && lb && lbImg) {
      $('swWallZoom').addEventListener('click', function () {
        lbImg.src = '/vip/assets/software-wall.webp';
        lb.hidden = false;
      });
      lb.addEventListener('click', function () { lb.hidden = true; });
    }

    $('copyDlLinkBtn').addEventListener('click', function () { copyDownloadUrl($('copyDlLinkBtn')); });

    $('toggleAllMembersBtn').addEventListener('click', function () {
      state.showAllMembers = !state.showAllMembers;
      renderSeatsWall();
    });

    // Auth & checkout actions
    $('captchaRefreshBtn').addEventListener('click', loadCaptcha);
    $('sendSmsBtn').addEventListener('click', onSendSms);
    $('unifiedCheckoutForm').addEventListener('submit', onUnifiedSubmit);
    $('switchPhoneBtn').addEventListener('click', onSwitchPhone);

    // Smooth UX: pressing Enter in captcha sends SMS immediately
    $('captchaAnswer').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        onSendSms();
      }
    });

    $('chAlipayBtn').addEventListener('click', function () {
      showBox('formErr', '');
      showBox('chNoticeBox', '');
      if (state.channels.indexOf('alipay') < 0) {
        showBox('chNoticeBox', '支付宝通道当前维护中，请选择其他已开启的支付方式。');
        return;
      }
      state.selectedChannel = 'alipay';
      renderCheckoutState();
    });

    $('chWechatBtn').addEventListener('click', function () {
      showBox('formErr', '');
      if (state.channels.indexOf('wechat') < 0) {
        showBox('chNoticeBox', '微信支付商户号正在接入中，当前请用「支付宝支付」官方收银台（同样 1 秒自动开通软件 VIP、311 页总仓和飞书总仓）。');
        return;
      }
      showBox('chNoticeBox', '');
      state.selectedChannel = 'wechat';
      renderCheckoutState();
    });

    $('manualVerifyBtn').addEventListener('click', function () { pollOrderStatus(false, true); });
    $('backFormBtn').addEventListener('click', function () {
      clearPollTimers();
      savePendingOrder(null);
      setStep(1);
    });

    $('fastEnterWikiBtn').addEventListener('click', function () { enterUnlockedWiki($('fastEnterWikiBtn')); });
    $('enterWikiBtn').addEventListener('click', function () { enterUnlockedWiki($('enterWikiBtn')); });

    bindCopy('copyCodeBtn', function () { return $('doneLicenseCode').textContent || ''; });
    bindCopy('copyExistingCodeBtn', function () { return $('existingLicenseCode').textContent || ''; });
    bindCopy('copyBossWxBtn', function () { return $('bossWxId').textContent || 'guijiyeren'; });

    // Mobile bar auto-hide when checkout is visible
    if ($('mobileBar') && $('checkout') && 'IntersectionObserver' in win) {
      var io = new IntersectionObserver(function (entries) {
        var vis = entries.some(function (e) { return e.isIntersecting; });
        $('mobileBar').hidden = vis;
      }, { threshold: 0.15 });
      io.observe($('checkout'));
    }

    renderSeatsWall();
    renderHeroAndPlans();
    renderCheckoutState();
    loadSeatsData();
    loadPayConfig();
    loadLatestSoftwareInfo();
    restoreSessionAndReturnOrder();
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})(window, document);
