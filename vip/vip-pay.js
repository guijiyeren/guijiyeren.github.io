/* 硅基野人 · vip.guijiyeren.com 统一三端 VIP 自助收银引擎（v2 · 实接 /api/studio/auth + /api/studio/pay + /api/wiki/auth） */
(function (win, doc) {
  'use strict';

  var WIKI_SESSION_KEY = 'guiji_wiki_session_v2';
  var WEB_SESS_KEY = 'gyr_vip_web_sess';
  var WEB_DID_KEY = 'gyr_vip_web_did';
  var PENDING_ORDER_KEY = 'gyr_vip_pending_order';
  var DEFAULT_WIKI_TTL_MS = 7 * 24 * 3600 * 1000;
  var FEISHU_FALLBACK_URL = 'https://guijiyeren.feishu.cn/wiki/XO5rwmM83iJ28VktYo9ctM12nYd';
  var IS_WX_WEBVIEW = /MicroMessenger/i.test(navigator.userAgent || '');

  var state = {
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
    orderId: '',
    orderChannel: 'alipay',
    orderExpiresMs: 0,
    feishuSpaceUrl: FEISHU_FALLBACK_URL,
    latestDownloadUrl: '',
    latestVersion: '',
    wikiLicenseCode: '',
    wikiUnlockedReady: false,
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

  function renderHeroAndPlans() {
    var plan = getActivePlan();
    var priceStr = '¥' + plan.priceCny;
    var unitStr = plan.days >= 360 ? '/ 年' : ('/ ' + plan.days + ' 天');

    $('tierBadge').textContent = (plan.badge || '三端通用') + ' · ' + plan.days + ' 天';
    $('priceNow').textContent = priceStr;
    $('priceUnit').textContent = unitStr;
    $('priceOrig').hidden = plan.days < 360;
    if ($('floatPriceNow')) $('floatPriceNow').textContent = priceStr;
    if ($('overviewPriceVal')) {
      $('overviewPriceVal').innerHTML = priceStr + ' <small>/ ' + plan.days + '天（一次开通三端通用）</small>';
    }
    $('st2').textContent = '2. 付款 ' + priceStr;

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
          renderChannelUI();
        });
        listEl.appendChild(btn);
      });
    }
  }

  function renderChannelUI() {
    var hasAli = state.channels.indexOf('alipay') >= 0;
    var hasWx = state.channels.indexOf('wechat') >= 0;

    if (state.selectedChannel === 'wechat' && !hasWx && hasAli) state.selectedChannel = 'alipay';
    if (state.selectedChannel === 'alipay' && !hasAli && hasWx) state.selectedChannel = 'wechat';

    var aliBtn = $('chAlipayBtn');
    var wxBtn = $('chWechatBtn');
    var aliSub = $('chAlipaySub');
    var wxSub = $('chWechatSub');

    if (aliBtn) {
      aliBtn.classList.toggle('is-on', state.selectedChannel === 'alipay' && hasAli);
      aliBtn.classList.toggle('is-pending', !hasAli);
      if (aliSub) aliSub.textContent = hasAli ? '官方直连 · 秒开' : '通道维护中';
    }
    if (wxBtn) {
      wxBtn.classList.toggle('is-on', state.selectedChannel === 'wechat' && hasWx);
      wxBtn.classList.toggle('is-pending', !hasWx);
      if (wxSub) wxSub.textContent = hasWx ? '微信扫码 · 秒开' : '商户接入中';
    }

    if ($('wxBrowserTip')) {
      $('wxBrowserTip').hidden = !(IS_WX_WEBVIEW && state.selectedChannel === 'alipay');
    }

    var plan = getActivePlan();
    var submitBtn = $('submitOrderBtn');
    if (submitBtn) {
      if (!state.payConfigured) {
        submitBtn.disabled = true;
        submitBtn.textContent = '收银台维护中，请稍后再试';
      } else {
        submitBtn.disabled = false;
        var verb = state.user && state.user.vipActive ? '续费' : '开通';
        submitBtn.textContent = state.selectedChannel === 'wechat'
          ? ('立即生成微信付款码（' + verb + '）· ¥' + plan.priceCny + ' →')
          : ('立即前往支付宝安全付款（' + verb + '）· ¥' + plan.priceCny + ' →');
      }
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
      if (Array.isArray(data.plans) && data.plans.length) {
        state.plans = data.plans;
        var found = state.plans.some(function (p) { return p.id === state.selectedPlanId; });
        if (!found) state.selectedPlanId = state.plans[0].id;
      }
      if (data.vipVaultHint && $('heroSub')) $('heroSub').textContent = data.vipVaultHint;
      renderHeroAndPlans();
      renderChannelUI();
    } catch (e) {}
  }

  async function loadLatestSoftwareInfo() {
    try {
      var res = await fetch('/api/studio/update', { cache: 'no-store' });
      var data = await res.json();
      if (!res.ok || !data) return;
      var ver = String(data.latestVersion || data.version || '').trim();
      var url = String(data.downloadUrl || '').trim();
      if (isTrustedUrl(url)) {
        state.latestDownloadUrl = url;
        state.latestVersion = ver;
        var label = '下载最新版 Windows 桌面软件' + (ver ? '（V' + ver + '）' : '') + ' →';
        [$('existingDownloadBtn'), $('doneDownloadBtn')].forEach(function (a) {
          if (!a) return;
          a.href = url;
          a.textContent = label;
          a.hidden = false;
        });
      }
    } catch (e) {}
  }

  async function loadCaptcha() {
    state.challengeToken = '';
    try {
      var r = await postJson('/api/studio/auth', { action: 'challenge' });
      if (r.ok && r.data && r.data.ok && r.data.svgDataUrl) {
        state.challengeToken = r.data.challengeToken || '';
        $('captchaImg').src = r.data.svgDataUrl;
        if (r.data.smsEnabled === false) {
          showBox('loginErr', '短信通道当前由管理员临时暂停，请稍后再试或联系作者。');
        }
      } else {
        showBox('loginErr', (r.data && r.data.error) || '加载图形验证码失败，请点击图片刷新');
      }
    } catch (e) {
      showBox('loginErr', '网络波动，请点击图形验证码重试');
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
    showBox('loginErr', '');
    showBox('loginOk', '');
    var phone = normalizePhone($('loginPhone').value);
    var ans = String($('captchaAnswer').value || '').trim().toUpperCase();
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      showBox('loginErr', '请输入正确的 11 位中国大陆手机号');
      $('loginPhone').focus();
      return;
    }
    if (!/^[A-Z0-9]{4}$/.test(ans)) {
      showBox('loginErr', '请先输入左侧 4 位图形验证码');
      $('captchaAnswer').focus();
      return;
    }
    if (!$('agreeTermsChk').checked) {
      showBox('loginErr', '请先勾选同意下方的服务说明与隐私保护');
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
        showBox('loginErr', (r.data && r.data.error) || '短信发送失败，请稍后重试');
        return;
      }
      showBox('loginOk', '验证码已发至 ' + (r.data.maskedPhone || maskPhone(phone)) + '，请查收【恒创联众】短信并填入下方。');
      startSmsCooldown(r.data.cooldownSec || 60);
      $('smsCode').focus();
    } catch (e) {
      btn.disabled = false;
      btn.textContent = '获取验证码';
      showBox('loginErr', '网络异常，请稍后重试');
    }
  }

  async function onVerifyLogin(ev) {
    ev.preventDefault();
    showBox('loginErr', '');
    showBox('loginOk', '');
    var phone = normalizePhone($('loginPhone').value);
    var code = String($('smsCode').value || '').trim();
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      showBox('loginErr', '请输入正确的 11 位手机号');
      $('loginPhone').focus();
      return;
    }
    if (!/^\d{6}$/.test(code)) {
      showBox('loginErr', '请输入短信收到的 6 位数字验证码');
      $('smsCode').focus();
      return;
    }
    if (!$('agreeTermsChk').checked) {
      showBox('loginErr', '请先勾选同意服务说明与隐私保护');
      return;
    }
    var btn = $('verifyLoginBtn');
    btn.disabled = true;
    btn.textContent = '正在验证手机号…';
    try {
      var r = await postJson('/api/studio/auth', {
        action: 'verify_login',
        phone: phone,
        code: code,
        deviceId: state.deviceId,
        deviceName: 'VIP官网收银台',
        appVersion: 'web-vip',
        agreeTerms: true,
        remember: false
      });
      if (!r.ok || !r.data || !r.data.ok || !r.data.sessionToken) {
        showBox('loginErr', (r.data && r.data.error) || '短信验证码核验失败，请核对后重试');
        return;
      }
      saveWebSession(r.data.sessionToken, r.data.user);
      $('smsCode').value = '';
      renderAuthedState();
      if (r.data.user && r.data.user.vipActive) {
        fetchAndUnlockExistingWikiPass();
      }
    } catch (e) {
      showBox('loginErr', '网络异常，请稍后重试');
    } finally {
      btn.disabled = false;
      btn.textContent = '验证手机号，进入下一步 →';
    }
  }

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
    if (!state.sessionToken) return;
    try {
      var r = await postJson('/api/studio/pay', { action: 'my_wiki_pass' }, state.sessionToken);
      if (r.ok && r.data && r.data.ok && r.data.wikiLicenseCode) {
        $('existingLicenseCode').textContent = r.data.wikiLicenseCode;
        $('existingCodeBox').hidden = false;
        await exchangeWikiLicenseToSession(r.data.wikiLicenseCode);
      }
    } catch (e) {}
  }

  function renderAuthedState() {
    var loggedIn = Boolean(state.sessionToken && state.user);
    $('smsLoginForm').hidden = loggedIn;
    $('authedPanel').hidden = !loggedIn;
    if (!loggedIn) {
      loadCaptcha();
      return;
    }

    var u = state.user;
    $('authedPhoneMask').textContent = u.maskedPhone || maskPhone(u.phone);

    var isVip = Boolean(u.vipActive);
    var isPerm = Boolean(u.isPermanent);
    $('existingVipCard').hidden = !isVip;
    if (isVip) {
      var expText = isPerm
        ? '您的账号为永久 VIP 会员，软件与 310+ 页官网同步总仓均可直接使用。'
        : ('有效期至 ' + String(u.vipExpiresAt || '').slice(0, 10) + '，可直接 1 秒进总仓或继续续费延长有效期。');
      $('existingVipDesc').textContent = expText;
    }

    $('vipOrderForm').hidden = isPerm;
    $('planLabel').textContent = isVip ? '续费延长 VIP 有效期' : '选择开通方案';
    renderHeroAndPlans();
    renderChannelUI();
  }

  async function onSwitchPhone() {
    var tok = state.sessionToken;
    clearPollTimers();
    savePendingOrder(null);
    saveWebSession('', null);
    state.wikiLicenseCode = '';
    state.wikiUnlockedReady = false;
    setStep(1);
    renderAuthedState();
    if (tok) {
      postJson('/api/studio/auth', { action: 'logout' }, tok).catch(function () {});
    }
  }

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
      desc.textContent = '账号 ' + (state.user ? (state.user.maskedPhone || maskPhone(state.user.phone)) : '') + ' 已自动加入 310+ 页飞书 VIP 总仓，点下方按钮用同手机号登录飞书即可浏览。';
      btn.hidden = false;
      if (state.feishuPollTimer) { clearInterval(state.feishuPollTimer); state.feishuPollTimer = null; }
      return;
    }

    card.classList.remove('is-ok');
    if (feishuStatus === 'needs_contact') {
      title.textContent = '飞书查不到该手机号，请顺手核对';
      desc.textContent = '您的桌面软件 VIP 与 310+ 页官网同步总仓已秒开！如飞书关闭了「通过手机号找到我」，请在飞书设置开启后报订单号 ' + state.orderId + '，立即为您免费补拉。';
      btn.hidden = true;
      if (state.feishuPollTimer) { clearInterval(state.feishuPollTimer); state.feishuPollTimer = null; }
      return;
    }

    title.textContent = '⏳ 正在为您自动开通飞书私密 VIP 总仓…';
    desc.textContent = '已加入自动开通队列，后台小管家每 5 分钟内自动拉入并通知；等待期间您可以先点上方按钮逛 310+ 页官网同步总仓。';
    btn.hidden = true;
  }

  async function enterUnlockedWiki(btnEl) {
    var oldTxt = btnEl ? btnEl.textContent : '';
    if (btnEl) {
      btnEl.disabled = true;
      btnEl.textContent = '正在写入同步总仓钥匙…';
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

  async function showSuccessStage(data) {
    clearPollTimers();
    savePendingOrder(null);
    setStep(3);

    var code = data.wikiLicenseCode || state.wikiLicenseCode || '';
    $('doneLicenseCode').textContent = code || '正在同步授权码…';
    if (data.vipExpiresAt) {
      $('doneExpireHint').textContent = '会员有效期至：' + String(data.vipExpiresAt).slice(0, 10) + '（三端同步有效）';
    } else {
      $('doneExpireHint').textContent = '三端同步有效';
    }
    if (state.user) {
      $('softSyncDesc').textContent = '手机号 ' + (state.user.maskedPhone || maskPhone(state.user.phone)) + ' 已自动升级软件 VIP，打开《硅基野人自媒体全自动系统》桌面软件直接用该手机号登录即可使用。';
    }

    if (code) {
      await exchangeWikiLicenseToSession(code);
    }

    renderFeishuStatus(data.feishuStatus || 'pending', data.feishuNote, data.feishuSpaceUrl);

    if ((data.feishuStatus || 'pending') === 'pending' && state.orderId && state.sessionToken) {
      state.feishuPollTimer = setInterval(function () {
        pollOrderStatus(true);
      }, 6000);
    }

    // 同步刷新本地用户信息缓存
    if (state.sessionToken) {
      postJson('/api/studio/auth', { action: 'me' }, state.sessionToken).then(function (me) {
        if (me.ok && me.data && me.data.ok && me.data.user) {
          saveWebSession(state.sessionToken, me.data.user);
        }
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
        if (feishuOnly) {
          renderFeishuStatus(r.data.feishuStatus || 'pending', r.data.feishuNote, r.data.feishuSpaceUrl);
        } else {
          await showSuccessStage(r.data);
        }
        return;
      }
      if (st === 'paid_provisioning') {
        showBox('payErr', '');
        $('pollText').textContent = r.data.message || '已收到付款，正在自动为您同步三端会员权益…';
        return;
      }
      if (st === 'expired') {
        clearPollTimers();
        savePendingOrder(null);
        $('pollText').textContent = '本笔订单已超时未付款，请返回重新发起下单';
        return;
      }
      if (st === 'refunded' || st === 'paid_needs_refund' || st === 'paid_but_banned') {
        clearPollTimers();
        savePendingOrder(null);
        showBox('payErr', r.data.error || '该笔订单已进入退款/核对流程，请联系作者处理。');
        return;
      }
      if (manualClick) {
        showBox('payErr', '暂未收到到账回执（如刚完成付款请等 3～5 秒自动刷新）。');
      }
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
        $('pollText').textContent = '本笔订单已到超时时间，正在做最终核验…';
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
        tip.style.fontSize = '13px';
        tip.style.color = '#4c463f';
        tip.style.padding = '10px';
        tip.textContent = '付款链接已生成，请使用微信扫码完成支付';
        frame.appendChild(tip);
      }
    }

    setStep(2);
    startPayPolling(ordData.expiresAt);
  }

  async function onCreateOrder(ev) {
    ev.preventDefault();
    showBox('formErr', '');
    showBox('chNoticeBox', '');

    if (!state.sessionToken) {
      renderAuthedState();
      return;
    }
    if (state.channels.indexOf(state.selectedChannel) < 0) {
      showBox('formErr', state.selectedChannel === 'wechat'
        ? '微信支付商户号正在接入中，请先切换到「支付宝支付」（同样 1 秒开通三端会员）。'
        : '当前支付通道暂不可用，请切换另一种支付方式。');
      return;
    }

    var plan = getActivePlan();
    var btn = $('submitOrderBtn');
    btn.disabled = true;
    btn.textContent = '正在创建官方安全收银单…';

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
        renderAuthedState();
        showBox('loginErr', (r.data && r.data.error) || '登录态已过期，请重新验证手机号');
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

      // 电脑端自动拉起支付宝官方收银台新窗口；若被拦截用户可直接点蓝钮
      if (r.data.payUrl && isTrustedUrl(r.data.payUrl) && !IS_WX_WEBVIEW) {
        try { win.open(r.data.payUrl, '_blank', 'noopener,noreferrer'); } catch (e) {}
      }
    } catch (e) {
      showBox('formErr', '网络异常，请稍后重试');
    } finally {
      renderChannelUI();
    }
  }

  function setupSalesLetterMode() {
    var params = new URLSearchParams(win.location.search || '');
    var isDirect = params.get('direct') === '1'
      || params.get('from') === 'feishu'
      || Boolean(params.get('return_order'))
      || win.location.hash === '#checkout';
    var letter = $('salesLetter');
    var floatBar = $('floatBar');
    var toggleWrap = $('directToggleWrap');
    var toggleBtn = $('toggleLetterBtn');
    var topJump = $('topJumpBtn');

    if (isDirect && letter) {
      letter.hidden = true;
      if (floatBar) floatBar.hidden = true;
      if (toggleWrap) toggleWrap.hidden = false;
      if (topJump) topJump.hidden = true;
    }

    if (toggleBtn && letter) {
      toggleBtn.addEventListener('click', function () {
        var nowHidden = !letter.hidden;
        letter.hidden = nowHidden;
        toggleBtn.textContent = nowHidden
          ? '想再看一遍完整介绍？点此展开 5 联实战说明 ↓'
          : '收起 5 联实战说明 ↑';
        if (!nowHidden) letter.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }

    if (!isDirect && floatBar && $('checkout') && 'IntersectionObserver' in win) {
      var io = new IntersectionObserver(function (entries) {
        var visible = entries.some(function (e) { return e.isIntersecting; });
        floatBar.hidden = visible;
      }, { threshold: 0.15 });
      io.observe($('checkout'));
    }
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

  async function restoreSessionAndReturnOrder() {
    var saved = readSavedWebSession();
    if (!saved || !saved.token) {
      renderAuthedState();
      return;
    }
    try {
      var r = await postJson('/api/studio/auth', { action: 'me' }, saved.token);
      if (r.ok && r.data && r.data.ok && r.data.user) {
        saveWebSession(saved.token, r.data.user);
        renderAuthedState();
        if (r.data.user.vipActive) {
          fetchAndUnlockExistingWikiPass();
        }
        // 若刚从支付宝官方收银台跳回，立即进入实时查单核验！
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
    renderAuthedState();
  }

  function init() {
    state.deviceId = getOrCreateDeviceId();
    setupSalesLetterMode();

    $('captchaRefreshBtn').addEventListener('click', loadCaptcha);
    $('sendSmsBtn').addEventListener('click', onSendSms);
    $('smsLoginForm').addEventListener('submit', onVerifyLogin);
    $('switchPhoneBtn').addEventListener('click', onSwitchPhone);
    $('vipOrderForm').addEventListener('submit', onCreateOrder);

    $('chAlipayBtn').addEventListener('click', function () {
      showBox('formErr', '');
      showBox('chNoticeBox', '');
      if (state.channels.indexOf('alipay') < 0) {
        showBox('chNoticeBox', '支付宝通道当前维护中，请选择其他已开启的支付方式。');
        return;
      }
      state.selectedChannel = 'alipay';
      renderChannelUI();
    });

    $('chWechatBtn').addEventListener('click', function () {
      showBox('formErr', '');
      if (state.channels.indexOf('wechat') < 0) {
        showBox('chNoticeBox', '微信支付商户号正在接入中，当前请先用「支付宝支付」官方收银台付款（同样 1 秒自动开通软件 VIP、310+ 页总仓和飞书总仓）。');
        return;
      }
      showBox('chNoticeBox', '');
      state.selectedChannel = 'wechat';
      renderChannelUI();
    });

    $('manualVerifyBtn').addEventListener('click', function () {
      pollOrderStatus(false, true);
    });

    $('backFormBtn').addEventListener('click', function () {
      clearPollTimers();
      savePendingOrder(null);
      setStep(1);
    });

    $('fastEnterWikiBtn').addEventListener('click', function () {
      enterUnlockedWiki($('fastEnterWikiBtn'));
    });

    $('enterWikiBtn').addEventListener('click', function () {
      enterUnlockedWiki($('enterWikiBtn'));
    });

    bindCopy('copyCodeBtn', function () { return $('doneLicenseCode').textContent || ''; });
    bindCopy('copyExistingCodeBtn', function () { return $('existingLicenseCode').textContent || ''; });

    renderHeroAndPlans();
    renderChannelUI();
    loadPayConfig();
    loadLatestSoftwareInfo();
    restoreSessionAndReturnOrder();
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})(window, document);
