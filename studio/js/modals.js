/* 硅基野人自媒体全自动系统 · 线上旗舰版 V3.5.13-Web
 * 全套商业弹窗与交互工具：
 *   1. 手机号短信验证码登录/自动注册弹窗（直连 /api/studio/auth 图形码 + 阿里云【恒创联众】短信）
 *   2. VIP 会员收银台弹窗（直连 /api/studio/pay 支付宝官方 Vibe Pay + 蓝兔扫码 + 自动到账 + 310+页官网加密总仓授权码）
 *   3. AI 模型与 RunningHub 密钥设置弹窗（全部仅存本机浏览器，实时测通与查真钱包余额）
 *   4. 用户中心弹窗（账号/VIP同步、用量热力图、备份还原、5卡品牌阵地、桌面旗舰版入口）
 *   5. 一鱼多吃转图文弹窗（自动抽 4 张图 + 小红书笔记 + 公众号长文 + 置顶评论话术）
 *   6. 右侧参考素材抽屉（我的导入笔记/热评一键插入口播稿）
 *   7. 8 款实用工具全功能交互弹窗（封面工坊 / 划字切分 / 违禁词扫雷与便签 / 画幅防限流去重 / 多镜头混剪 / 免费配音室 / 60套会动网页 / 200条人生指南）
 */
window.StudioModals = (function () {
  "use strict";

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function toast(msg, ms = 3200) {
    const wrap = document.getElementById("toastWrap");
    if (!wrap) return;
    const el = document.createElement("div");
    el.className = "toast-item";
    el.textContent = String(msg || "");
    wrap.appendChild(el);
    setTimeout(() => { el.remove(); }, ms);
  }

  function openModal({ title = "", bodyHtml = "", footHtml = "", wide = false, onClose = null }) {
    const root = document.getElementById("modalRoot");
    root.innerHTML = `
      <div class="modal-backdrop" id="activeModalBackdrop">
        <div class="modal-box ${wide ? "wide" : ""}" role="dialog" aria-modal="true">
          <div class="modal-head">
            <div class="modal-title">${esc(title)}</div>
            <button class="modal-close" id="btnModalClose" type="button" aria-label="关闭">✕</button>
          </div>
          <div class="modal-body" id="activeModalBody">${bodyHtml}</div>
          ${footHtml ? `<div class="modal-foot" id="activeModalFoot">${footHtml}</div>` : ""}
        </div>
      </div>`;
    const close = () => {
      root.innerHTML = "";
      if (typeof onClose === "function") onClose();
    };
    document.getElementById("btnModalClose")?.addEventListener("click", close);
    document.getElementById("activeModalBackdrop")?.addEventListener("click", (e) => {
      if (e.target.id === "activeModalBackdrop") close();
    });
    return { close, body: document.getElementById("activeModalBody") };
  }

  function closeModal() {
    const root = document.getElementById("modalRoot");
    if (root) root.innerHTML = "";
  }

  function downloadDataUrl(dataUrl, filename) {
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function downloadBlob(blob, filename) {
    const u = URL.createObjectURL(blob);
    downloadDataUrl(u, filename);
    setTimeout(() => URL.revokeObjectURL(u), 8000);
  }

  async function copyText(txt, tip = "已复制到剪贴板") {
    try {
      await navigator.clipboard.writeText(String(txt || ""));
      toast(tip);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = String(txt || "");
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      toast(tip);
    }
  }

  /* ==================== 1. 手机号短信验证码登录弹窗 ==================== */
  async function openLoginModal(onSuccess) {
    let challengeToken = "";
    let cdTimer = null;

    const modal = openModal({
      title: "手机号登录 / 免费注册（与桌面版账号互通）",
      bodyHtml: `
        <div class="stack">
          <div class="hint" style="background:var(--surface-2);padding:10px 12px;border-radius:10px;">
            用手机号收 1 条 6 位短信验证码（由阿里云官方通道【恒创联众】发出），<strong>永久免费解锁全库选题、开始出片、制作工厂、我的作品与 8 款工具</strong>；若已在桌面版或官网开过 VIP，登录后自动同步会员权益！
          </div>
          <label class="field">
            <span class="field-label">11 位中国大陆手机号</span>
            <input class="input" id="lgPhone" type="tel" maxlength="11" placeholder="请输入手机号" autocomplete="tel" />
          </label>
          <div class="row" style="align-items:flex-end;">
            <label class="field" style="flex:1;">
              <span class="field-label">4 位图形防刷验证码</span>
              <input class="input" id="lgCaptcha" type="text" maxlength="4" placeholder="输入右侧字符（不区分大小写）" />
            </label>
            <button type="button" id="lgCaptchaImgBtn" title="点击换一张" style="height:40px;width:128px;border-radius:9px;border:1px solid var(--border-strong);overflow:hidden;background:#f8fafc;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
              <span class="hint">加载中…</span>
            </button>
          </div>
          <div class="row" style="align-items:flex-end;">
            <label class="field" style="flex:1;">
              <span class="field-label">6 位短信验证码</span>
              <input class="input" id="lgCode" type="text" maxlength="6" placeholder="点击右侧获取验证码" />
            </label>
            <button class="btn primary" id="lgSendBtn" type="button" style="height:40px;min-width:128px;">获取验证码</button>
          </div>
          <label class="row" style="font-size:12.5px;color:var(--muted);cursor:pointer;">
            <input type="checkbox" id="lgRemember" checked /> <span>90 天内记住登录状态（公共电脑请取消勾选）</span>
          </label>
          <label class="row" style="font-size:12.5px;color:var(--muted);cursor:pointer;">
            <input type="checkbox" id="lgAgree" checked /> <span>我已阅读并同意 <a href="/studio-terms.html" target="_blank">《用户协议与隐私政策》</a></span>
          </label>
          <div id="lgErr" class="hint" style="color:var(--danger);font-weight:650;" hidden></div>
          <div class="row" style="justify-content:space-between;padding-top:4px;">
            <button class="btn" id="lgBrowseBtn" type="button">先逛逛再登录</button>
            <button class="btn brand lg" id="lgSubmitBtn" type="button" style="min-width:160px;">立即登录 / 注册</button>
          </div>
        </div>
      `,
      onClose: () => { if (cdTimer) clearInterval(cdTimer); },
    });

    const errEl = document.getElementById("lgErr");
    const showErr = (m) => { errEl.textContent = m; errEl.hidden = !m; };

    async function loadCaptcha() {
      const btn = document.getElementById("lgCaptchaImgBtn");
      if (!btn) return;
      btn.innerHTML = '<span class="hint">刷新中…</span>';
      try {
        const res = await window.StudioCloud.getChallenge();
        if (res?.ok && res.svgDataUrl) {
          challengeToken = res.challengeToken;
          btn.innerHTML = `<img src="${res.svgDataUrl}" alt="图形验证码" style="width:100%;height:100%;object-fit:contain;" />`;
        } else {
          btn.innerHTML = '<span class="hint">点此重试</span>';
          showErr(res?.error || "获取图形验证码失败，请点图重试");
        }
      } catch {
        btn.innerHTML = '<span class="hint">网络异常</span>';
        showErr("当前为本地离线模式，部署上线后自动连通阿里云短信通道");
      }
    }

    document.getElementById("lgCaptchaImgBtn")?.addEventListener("click", loadCaptcha);
    document.getElementById("lgBrowseBtn")?.addEventListener("click", modal.close);

    document.getElementById("lgSendBtn")?.addEventListener("click", async () => {
      showErr("");
      const phone = document.getElementById("lgPhone").value.trim();
      const captchaAnswer = document.getElementById("lgCaptcha").value.trim();
      const agreeTerms = document.getElementById("lgAgree").checked;
      if (!/^1[3-9]\d{9}$/.test(phone)) return showErr("请输入正确的 11 位中国大陆手机号");
      if (!captchaAnswer || captchaAnswer.length < 4) return showErr("请先填写 4 位图形验证码");
      if (!agreeTerms) return showErr("请先勾选同意用户协议与隐私政策");

      const sendBtn = document.getElementById("lgSendBtn");
      sendBtn.disabled = true;
      sendBtn.textContent = "发送中…";
      try {
        const res = await window.StudioCloud.sendSmsCode({ phone, challengeToken, captchaAnswer, agreeTerms });
        if (res?.refreshCaptcha) loadCaptcha();
        if (!res?.ok) {
          sendBtn.disabled = false;
          sendBtn.textContent = "获取验证码";
          return showErr(res?.error || "短信发送失败，请重试");
        }
        toast("短信验证码已由【恒创联众】发出，请注意查收");
        let left = Number(res.cooldownSec || 60);
        sendBtn.textContent = `${left}s 后重发`;
        cdTimer = setInterval(() => {
          left--;
          if (left <= 0) {
            clearInterval(cdTimer);
            cdTimer = null;
            sendBtn.disabled = false;
            sendBtn.textContent = "重新获取";
          } else {
            sendBtn.textContent = `${left}s 后重发`;
          }
        }, 1000);
      } catch {
        sendBtn.disabled = false;
        sendBtn.textContent = "获取验证码";
        showErr("连接云端短信通道失败，请检查网络后重试");
      }
    });

    document.getElementById("lgSubmitBtn")?.addEventListener("click", async () => {
      showErr("");
      const phone = document.getElementById("lgPhone").value.trim();
      const code = document.getElementById("lgCode").value.trim();
      const remember = document.getElementById("lgRemember").checked;
      const agreeTerms = document.getElementById("lgAgree").checked;
      if (!/^1[3-9]\d{9}$/.test(phone)) return showErr("请输入正确的 11 位手机号");
      if (!/^\d{6}$/.test(code)) return showErr("请输入 6 位数字短信验证码");
      if (!agreeTerms) return showErr("请先勾选同意用户协议与隐私政策");

      const btn = document.getElementById("lgSubmitBtn");
      btn.disabled = true;
      btn.textContent = "核验中…";
      try {
        const res = await window.StudioCloud.verifyLogin({ phone, code, remember, agreeTerms });
        if (!res?.ok) {
          btn.disabled = false;
          btn.textContent = "立即登录 / 注册";
          return showErr(res?.error || "登录失败，请核对验证码");
        }
        modal.close();
        toast(res.isNew ? "欢迎加入硅基野人！全量免费创作流已解锁" : "登录成功，会员状态已云端同步");
        if (typeof onSuccess === "function") onSuccess(res.user);
      } catch {
        btn.disabled = false;
        btn.textContent = "立即登录 / 注册";
        showErr("登录服务暂忙，请稍后重试");
      }
    });

    loadCaptcha();
  }

  /* ==================== 2. VIP 收银台弹窗（支付宝官方 Vibe Pay + 官网加密总仓授权码） ==================== */
  async function openVipPayModal(onUpgraded) {
    const user = window.StudioCloud.getCachedUser();
    if (!window.StudioCloud.getToken() || !user) {
      toast("请先用手机号登录，开通后会员将绑定你的手机号、桌面与网页三端通用");
      return openLoginModal(() => openVipPayModal(onUpgraded));
    }

    let pollTimer = null;
    const modal = openModal({
      title: "开通硅基野人 VIP 实战会员（三端通用）",
      wide: true,
      bodyHtml: `<div class="stack" id="vipPayWrap"><div class="hint">正在读取实时官方套餐与收款通道…</div></div>`,
      onClose: () => { if (pollTimer) clearInterval(pollTimer); },
    });

    const wrap = document.getElementById("vipPayWrap");
    let plansData = null;
    try {
      plansData = await window.StudioCloud.getPayPlans();
    } catch {
      plansData = { ok: false, error: "无法连接收银台，请稍后再试" };
    }

    if (!plansData?.ok) {
      wrap.innerHTML = `<div class="card"><div class="hint" style="color:var(--danger);">${esc(plansData?.error || "读取套餐失败")}</div></div>`;
      return;
    }

    const plans = plansData.plans || [];
    let selectedPlan = plans[0] || null;
    const channels = plansData.channels || [];
    let selectedChannel = channels[0] || "alipay";

    function renderPayUi(orderInfo = null, wikiPass = null) {
      const isVip = Boolean(user.vipActive);
      const expTxt = user.isPermanent ? "永久有效" : (user.vipExpiresAt ? String(user.vipExpiresAt).slice(0, 10) : "未开通");
      wrap.innerHTML = `
        <div class="card" style="background:var(--vip-bg);border-color:var(--vip-border);">
          <div class="row between wrap">
            <div>
              <div style="font-weight:800;font-size:14.5px;color:var(--vip);">一次开通，三端同步通用</div>
              <div class="hint" style="margin-top:3px;color:var(--ink-2);">${esc(plansData.vipVaultHint || "网页版 + Windows 桌面版 VIP + 310+ 页官网加密实战库")}</div>
            </div>
            <span class="pill vip">${isVip ? `当前 VIP · ${esc(expTxt)}` : "当前：免费注册版"}</span>
          </div>
        </div>

        ${isVip ? `
          <div class="card">
            <div class="card-head">
              <div>
                <div class="card-title">310+ 页官网加密实战总仓 · 专属授权码</div>
                <div class="card-sub">VIP 会员专属福利，支持一键复制前往官网知识库解锁全部 310+ 页实战教程与源码</div>
              </div>
              <button class="btn brand sm" id="btnFetchWikiPass" type="button">获取我的官网总仓授权码</button>
            </div>
            <div id="wikiPassArea">${wikiPass ? `<div class="row between wrap" style="background:var(--surface-2);padding:10px 12px;border-radius:10px;">
              <code style="font-family:var(--mono);font-size:13px;word-break:break-all;">${esc(wikiPass.wikiLicenseCode)}</code>
              <div class="row">
                <button class="btn sm primary" id="btnCopyWikiPass" type="button">复制授权码</button>
                <a class="btn sm" href="${esc(wikiPass.wikiUrl || "https://guijiyeren.com/wiki/")}" target="_blank">打开加密库 ↗</a>
              </div>
            </div>` : `<div class="hint">点击右上角按钮即可自动签发与你手机号绑定的专属授权码。</div>`}</div>
          </div>
        ` : ""}

        ${!orderInfo ? `
          <div class="grid-3">
            ${plans.map((p) => `
              <button type="button" class="card" data-plan-id="${esc(p.id)}" style="text-align:left;cursor:pointer;border:2px solid ${selectedPlan?.id === p.id ? "var(--brand)" : "var(--border)"};">
                <div class="row between">
                  <strong style="font-size:14.5px;">${esc(p.name)}</strong>
                  ${p.badge ? `<span class="pill vip">${esc(p.badge)}</span>` : ""}
                </div>
                <div style="font-size:28px;font-weight:900;margin:10px 0 4px;color:var(--ink);">¥${esc(p.priceCny)}</div>
                <div class="hint">有效期 ${esc(p.days)} 天 · 续费自动顺延叠加</div>
              </button>
            `).join("")}
          </div>
          <div class="row between wrap" style="margin-top:4px;">
            <div class="row wrap">
              ${channels.map((ch) => `
                <button type="button" class="btn sm ${selectedChannel === ch ? "primary" : ""}" data-pay-ch="${esc(ch)}">
                  ${ch === "alipay" ? "支付宝官方支付（推荐）" : "微信扫码支付"}
                </button>
              `).join("")}
              <input class="input" id="payWechatId" placeholder="选填：你的微信号（方便同步飞书实战总仓权限）" style="width:280px;" />
            </div>
            <button class="btn vip lg" id="btnCreatePayOrder" type="button" ${!plansData.payConfigured || !selectedPlan ? "disabled" : ""}>
              ${selectedPlan ? `去支付 ¥${selectedPlan.priceCny} 立即开通` : "暂不可购"}
            </button>
          </div>
          <div id="payErrBox" class="hint" style="color:var(--danger);font-weight:650;" hidden></div>
        ` : `
          <div class="card" style="text-align:center;">
            <div style="font-size:16px;font-weight:800;margin-bottom:6px;">订单已创建：${esc(orderInfo.planName)} · ¥${esc(orderInfo.amountYuan)}</div>
            <div class="hint" style="margin-bottom:14px;">订单号：${esc(orderInfo.orderId)} · 支付完成后本页会自动识别到账并立刻解锁 VIP！</div>
            ${orderInfo.payUrl ? `
              <div class="stack" style="align-items:center;">
                <a class="btn brand lg" href="${esc(orderInfo.payUrl)}" target="_blank" rel="noopener">前往支付宝官方收银台完成付款 ↗</a>
                <div class="hint">已在新标签页为您打开支付宝收银台，扫码或登录付完后回来等待 3 秒自动到账。</div>
              </div>
            ` : (orderInfo.qrImg ? `
              <img src="${esc(orderInfo.qrImg)}" alt="收款二维码" style="width:220px;height:220px;margin:0 auto 10px;border-radius:12px;border:1px solid var(--border);" />
              <div class="hint">请用手机${orderInfo.channel === "alipay" ? "支付宝" : "微信"}扫码完成付款</div>
            ` : `<div class="hint">请复制付款链接：${esc(orderInfo.codeUrl || "")}</div>`)}
            <div class="row" style="justify-content:center;margin-top:16px;">
              <button class="btn sm" id="btnManualCheckOrder" type="button">我已付完，立刻核验到账</button>
              <button class="btn sm" id="btnCancelPayOrder" type="button">换个套餐</button>
            </div>
            <div id="payPollStatus" class="hint" style="margin-top:10px;color:var(--brand);font-weight:650;">正在自动监听付款到账状态…</div>
          </div>
        `}
      `;

      wrap.querySelectorAll("[data-plan-id]").forEach((btn) => {
        btn.addEventListener("click", () => {
          selectedPlan = plans.find((x) => x.id === btn.dataset.planId) || selectedPlan;
          renderPayUi(null, wikiPass);
        });
      });
      wrap.querySelectorAll("[data-pay-ch]").forEach((btn) => {
        btn.addEventListener("click", () => {
          selectedChannel = btn.dataset.payCh;
          renderPayUi(null, wikiPass);
        });
      });
      document.getElementById("btnFetchWikiPass")?.addEventListener("click", async () => {
        const b = document.getElementById("btnFetchWikiPass");
        b.disabled = true; b.textContent = "签发中…";
        const r = await window.StudioCloud.getMyWikiPass();
        if (r?.ok) renderPayUi(orderInfo, r);
        else { b.disabled = false; b.textContent = "获取我的官网总仓授权码"; toast(r?.error || "获取失败"); }
      });
      document.getElementById("btnCopyWikiPass")?.addEventListener("click", () => {
        copyText(wikiPass?.wikiLicenseCode || "", "官网加密总仓授权码已复制");
      });

      document.getElementById("btnCreatePayOrder")?.addEventListener("click", async () => {
        const errBox = document.getElementById("payErrBox");
        errBox.hidden = true;
        const btn = document.getElementById("btnCreatePayOrder");
        btn.disabled = true; btn.textContent = "创建订单中…";
        const wechatId = document.getElementById("payWechatId")?.value.trim() || "";
        const res = await window.StudioCloud.createOrder({
          planId: selectedPlan.id,
          channel: selectedChannel,
          expectedPriceCny: selectedPlan.priceCny,
          expectedDays: selectedPlan.days,
          wechatId,
        });
        if (!res?.ok) {
          btn.disabled = false; btn.textContent = `去支付 ¥${selectedPlan.priceCny} 立即开通`;
          errBox.textContent = res?.error || "下单失败，请稍后重试";
          errBox.hidden = false;
          return;
        }
        if (res.payUrl) window.open(res.payUrl, "_blank", "noopener");
        renderPayUi(res, wikiPass);

        const checkOnce = async () => {
          const qr = await window.StudioCloud.queryOrder(res.orderId);
          const stEl = document.getElementById("payPollStatus");
          if (qr?.ok && qr.status === "paid") {
            if (pollTimer) clearInterval(pollTimer);
            const me = await window.StudioCloud.syncMe();
            toast("🎉 付款到账！VIP 实战会员已自动生效（三端同步）", 5000);
            if (typeof onUpgraded === "function") onUpgraded(me?.user);
            modal.close();
            return;
          }
          if (qr?.status === "refunded" || qr?.status === "expired") {
            if (pollTimer) clearInterval(pollTimer);
            if (stEl) stEl.textContent = qr.error || "订单已结束";
          }
        };
        pollTimer = setInterval(checkOnce, 3500);
        document.getElementById("btnManualCheckOrder")?.addEventListener("click", checkOnce);
        document.getElementById("btnCancelPayOrder")?.addEventListener("click", () => {
          if (pollTimer) clearInterval(pollTimer);
          renderPayUi(null, wikiPass);
        });
      });
    }

    renderPayUi();
  }

  /* ==================== 3. AI 模型与 RunningHub 密钥设置弹窗 ==================== */
  function openModelsModal(onChanged) {
    const cfg = window.StudioDB.getApiConfig();
    let activeTab = "llm";
    let selProv = cfg.activeProvider || "deepseek";

    const modal = openModal({
      title: "AI 模型与密钥设置（仅存在你自己的浏览器，绝不上传）",
      wide: true,
      bodyHtml: `<div class="stack" id="modelsModalWrap"></div>`,
    });

    function render() {
      const cur = window.StudioDB.getApiConfig();
      const wrap = document.getElementById("modelsModalWrap");
      const provMeta = window.StudioConfig.LLM_PROVIDERS.find((p) => p.id === selProv) || window.StudioConfig.LLM_PROVIDERS[0];
      const savedProv = (cur.providers && cur.providers[selProv]) || {};
      const rhAcct = cur.rhAccount;

      wrap.innerHTML = `
        <div class="row between wrap">
          <div class="tabs">
            <button class="tab-btn ${activeTab === "llm" ? "active" : ""}" data-mtab="llm" type="button">写稿大模型（DeepSeek/豆包等）</button>
            <button class="tab-btn ${activeTab === "rh" ? "active" : ""}" data-mtab="rh" type="button">真人短剧引擎（RunningHub）</button>
            <button class="tab-btn ${activeTab === "tts" ? "active" : ""}" data-mtab="tts" type="button">语音配音设置</button>
          </div>
          <span class="pill ok">🔒 零上传 · 密钥仅存本机</span>
        </div>

        ${activeTab === "llm" ? `
          <div class="prov-grid">
            ${window.StudioConfig.LLM_PROVIDERS.map((p) => {
              const hasKey = Boolean(cur.providers?.[p.id]?.apiKey);
              return `
                <button type="button" class="prov-tile ${selProv === p.id ? "active" : ""}" data-prov="${esc(p.id)}">
                  <span class="prov-logo"><img src="${esc(p.logo)}" alt="${esc(p.name)}" /></span>
                  <div style="min-width:0;flex:1;">
                    <div style="font-weight:750;font-size:13px;">${esc(p.name)}</div>
                    <div class="hint" style="font-size:11px;">${hasKey ? "✅ 已填密钥" : esc(p.badge)}</div>
                  </div>
                </button>`;
            }).join("")}
          </div>

          <div class="card">
            <div class="card-head">
              <div>
                <div class="card-title">${esc(provMeta.name)} 配置</div>
                <div class="card-sub">${provMeta.directCors ? "浏览器直连官方接口 · 约 " + provMeta.inPerM + " 元/百万字" : "同源加密透传（零记录）"}</div>
              </div>
              ${provMeta.consoleUrl ? `<a class="btn sm" href="${esc(provMeta.consoleUrl)}" target="_blank" rel="noopener">去官网拿 API Key ↗</a>` : ""}
            </div>
            <div class="stack">
              <label class="field">
                <span class="field-label">API Key（填你自己的，随用随扣官方余额）</span>
                <input class="input" id="mLlmKey" type="password" value="${esc(savedProv.apiKey || "")}" placeholder="粘贴以 sk- 开头的密钥" />
              </label>
              <div class="grid-2">
                <label class="field">
                  <span class="field-label">模型名称</span>
                  <input class="input" id="mLlmModel" type="text" value="${esc(savedProv.model || provMeta.defaultModel)}" />
                </label>
                <label class="field">
                  <span class="field-label">接口地址</span>
                  <input class="input" id="mLlmEndpoint" type="text" value="${esc(savedProv.endpoint || provMeta.endpoint)}" placeholder="https://.../v1/chat/completions" />
                </label>
              </div>
              <div class="row between wrap">
                <div class="row">
                  <button class="btn primary" id="btnSaveLlm" type="button">保存并设为当前写稿模型</button>
                  <button class="btn" id="btnTestLlm" type="button">一键测试连通</button>
                </div>
                <button class="btn sm danger" id="btnClearLlm" type="button">清除本模型密钥</button>
              </div>
              <div id="mLlmStatus" class="hint"></div>
            </div>
          </div>
        ` : activeTab === "rh" ? `
          <div class="card">
            <div class="card-head">
              <div>
                <div class="card-title">RunningHub 真人短剧 & 2K 生图 / 4K 放大引擎</div>
                <div class="card-sub">免费注册即可用（无需开通会员）· 复制「企业级-共享」密钥并充值几元钱包即可按量拍片</div>
              </div>
              <div class="row">
                <a class="btn sm brand" href="${esc(window.StudioConfig.RH_INVITE_URL)}" target="_blank" rel="noopener">1. 免费注册领积分 ↗</a>
                <a class="btn sm" href="${esc(window.StudioConfig.RH_SHARED_KEYS_URL)}" target="_blank" rel="noopener">2. 打开共享密钥页 ↗</a>
              </div>
            </div>
            <div class="stack">
              <label class="field">
                <span class="field-label">RunningHub「企业级-共享」API Key</span>
                <input class="input" id="mRhKey" type="password" value="${esc(cur.rhKey || "")}" placeholder="粘贴你的 RunningHub 企业级-共享密钥" />
              </label>
              <div class="row between wrap">
                <div class="row">
                  <button class="btn primary" id="btnSaveTestRh" type="button">绑定并实查钱包余额（¥0 扣费）</button>
                  <button class="btn sm danger" id="btnClearRh" type="button">解绑清除</button>
                </div>
                ${rhAcct ? `<span class="pill ok">钱包余额 ¥${Number(rhAcct.walletCny || 0).toFixed(2)} · 积分 ${Number(rhAcct.remainPoint || 0)}</span>` : `<span class="pill">尚未绑定</span>`}
              </div>
              <div id="mRhStatus" class="hint">${rhAcct ? `上次校验：${String(rhAcct.checkedAt || "").slice(0, 19).replace("T", " ")} · 密钥类型：${rhAcct.apiType}` : "提示：浏览器直接连接 RunningHub 官方接口校验并拍片，你的密钥绝不会发给硅基野人服务器。"}</div>
            </div>
          </div>
        ` : `
          <div class="card">
            <div class="card-title" style="margin-bottom:8px;">配音模式设置</div>
            <div class="stack">
              <label class="row" style="cursor:pointer;">
                <input type="radio" name="ttsMode" value="browser" ${cur.ttsMode !== "openai_compat" ? "checked" : ""} />
                <span><strong>默认免费模式</strong>：浏览器内置中文真人朗读试听 + 导出时混入 20 首原创商用 BGM（¥0 免配置）</span>
              </label>
              <label class="row" style="cursor:pointer;">
                <input type="radio" name="ttsMode" value="openai_compat" ${cur.ttsMode === "openai_compat" ? "checked" : ""} />
                <span><strong>进阶自定义 TTS 密钥</strong>（如硅基流动 CosyVoice / OpenAI TTS，导出视频时自动把高清人声精准混进 MP4！）</span>
              </label>
              <div class="grid-2">
                <label class="field">
                  <span class="field-label">TTS 接口地址</span>
                  <input class="input" id="mTtsEndpoint" value="${esc(cur.ttsEndpoint || "https://api.siliconflow.cn/v1/audio/speech")}" />
                </label>
                <label class="field">
                  <span class="field-label">TTS API Key</span>
                  <input class="input" id="mTtsKey" type="password" value="${esc(cur.ttsKey || "")}" placeholder="填入你的硅基流动/OpenAI密钥" />
                </label>
                <label class="field">
                  <span class="field-label">语音模型</span>
                  <input class="input" id="mTtsModel" value="${esc(cur.ttsModel || "FunAudioLLM/CosyVoice2-0.5B")}" />
                </label>
                <label class="field">
                  <span class="field-label">音色名称</span>
                  <input class="input" id="mTtsVoice" value="${esc(cur.ttsVoice || "FunAudioLLM/CosyVoice2-0.5B:alex")}" />
                </label>
              </div>
              <div class="row">
                <button class="btn primary" id="btnSaveTts" type="button">保存配音设置</button>
              </div>
            </div>
          </div>
        `}
      `;

      wrap.querySelectorAll("[data-mtab]").forEach((b) => {
        b.addEventListener("click", () => { activeTab = b.dataset.mtab; render(); });
      });
      wrap.querySelectorAll("[data-prov]").forEach((b) => {
        b.addEventListener("click", () => { selProv = b.dataset.prov; render(); });
      });

      document.getElementById("btnSaveLlm")?.addEventListener("click", () => {
        const apiKey = document.getElementById("mLlmKey").value.trim();
        const model = document.getElementById("mLlmModel").value.trim();
        const endpoint = document.getElementById("mLlmEndpoint").value.trim();
        window.StudioDB.saveApiConfig({
          activeProvider: selProv,
          providers: { [selProv]: { apiKey, model, endpoint } },
        });
        toast(`已保存 ${provMeta.name} 并设为当前写稿模型`);
        if (typeof onChanged === "function") onChanged();
        render();
      });

      document.getElementById("btnTestLlm")?.addEventListener("click", async () => {
        const st = document.getElementById("mLlmStatus");
        const apiKey = document.getElementById("mLlmKey").value.trim();
        const model = document.getElementById("mLlmModel").value.trim();
        const endpoint = document.getElementById("mLlmEndpoint").value.trim();
        st.textContent = "正在直连测试…";
        try {
          const r = await window.StudioAI.testLlmProvider({
            id: selProv, name: provMeta.name, apiKey, model, endpoint,
            directCors: provMeta.directCors, inPerM: provMeta.inPerM, outPerM: provMeta.outPerM,
          });
          window.StudioDB.saveApiConfig({
            activeProvider: selProv,
            providers: { [selProv]: { apiKey, model, endpoint } },
          });
          st.innerHTML = `<span style="color:var(--ok);font-weight:700;">✅ 连通成功！模型 ${esc(r.model)} 回复：${esc(r.reply)}（已自动保存）</span>`;
          if (typeof onChanged === "function") onChanged();
        } catch (e) {
          st.innerHTML = `<span style="color:var(--danger);font-weight:700;">❌ ${esc(e.message)}</span>`;
        }
      });

      document.getElementById("btnClearLlm")?.addEventListener("click", () => {
        window.StudioDB.saveApiConfig({ providers: { [selProv]: { apiKey: "", model: provMeta.defaultModel, endpoint: provMeta.endpoint } } });
        toast(`已清除 ${provMeta.name} 密钥`);
        if (typeof onChanged === "function") onChanged();
        render();
      });

      document.getElementById("btnSaveTestRh")?.addEventListener("click", async () => {
        const st = document.getElementById("mRhStatus");
        const key = document.getElementById("mRhKey").value.trim();
        st.textContent = "正在直连 RunningHub 查验密钥类型与人民币钱包余额（0 扣费）…";
        const r = await window.StudioAI.rhGetAccountStatus(key);
        if (!r.ok) {
          st.innerHTML = `<span style="color:var(--danger);font-weight:700;">❌ ${esc(r.error)}</span>`;
          return;
        }
        window.StudioDB.saveApiConfig({ rhKey: key, rhAccount: r });
        toast(`RunningHub 绑定成功！钱包余额 ¥${r.walletCny.toFixed(2)}`);
        if (typeof onChanged === "function") onChanged();
        render();
      });

      document.getElementById("btnClearRh")?.addEventListener("click", () => {
        window.StudioDB.saveApiConfig({ rhKey: "", rhAccount: null });
        toast("已清除 RunningHub 密钥");
        if (typeof onChanged === "function") onChanged();
        render();
      });

      document.getElementById("btnSaveTts")?.addEventListener("click", () => {
        const ttsMode = wrap.querySelector('input[name="ttsMode"]:checked')?.value || "browser";
        window.StudioDB.saveApiConfig({
          ttsMode,
          ttsEndpoint: document.getElementById("mTtsEndpoint").value.trim(),
          ttsKey: document.getElementById("mTtsKey").value.trim(),
          ttsModel: document.getElementById("mTtsModel").value.trim(),
          ttsVoice: document.getElementById("mTtsVoice").value.trim(),
        });
        toast("配音设置已保存");
        if (typeof onChanged === "function") onChanged();
      });
    }

    render();
    return modal;
  }

  /* ==================== 4. 用户中心弹窗 ==================== */
  function openUserCenterModal(onAuthChanged) {
    const user = window.StudioCloud.getCachedUser();
    const usage = window.StudioDB.getUsage();
    const loggedIn = Boolean(window.StudioCloud.getToken() && user);

    // 构造最近 35 天热力图
    const days = [];
    for (let i = 34; i >= 0; i--) {
      const d = new Date(Date.now() + 8 * 3600 * 1000 - i * 86400000).toISOString().slice(0, 10);
      const cnt = Number(usage.byDay?.[d] || 0);
      const lv = cnt >= 8 ? "l3" : (cnt >= 3 ? "l2" : (cnt >= 1 ? "l1" : ""));
      days.push(`<div class="hm-cell ${lv}" title="${d}：调用 ${cnt} 次"></div>`);
    }

    const modal = openModal({
      title: "用户中心 · 账号同步与数据管理",
      wide: true,
      bodyHtml: `
        <div class="stack">
          <div class="card">
            <div class="row between wrap">
              <div class="row">
                <div class="user-av" style="width:46px;height:46px;font-size:16px;">${loggedIn ? esc((user.nickname || "会").slice(-2)) : "访"}</div>
                <div>
                  <div style="font-size:16px;font-weight:800;">${loggedIn ? esc(user.nickname || user.phoneMasked) : "访客浏览模式"}</div>
                  <div class="hint">${loggedIn ? `手机号：${esc(user.phoneMasked || "")} · 编号：${esc(user.uid || "")}` : "登录后免费解锁全部选题、出片与三端会员同步"}</div>
                </div>
              </div>
              <div class="row wrap">
                ${loggedIn ? `
                  <button class="btn sm" id="ucSyncBtn" type="button">刷新会员状态</button>
                  <button class="btn sm vip" id="ucVipBtn" type="button">${user.vipActive ? "续费 / 查看官网加密库码" : "开通三端 VIP"}</button>
                  <button class="btn sm danger" id="ucLogoutBtn" type="button">退出登录</button>
                ` : `
                  <button class="btn primary" id="ucLoginBtn" type="button">手机号验证码登录</button>
                `}
              </div>
            </div>
          </div>

          <div class="grid-2">
            <div class="card">
              <div class="card-title" style="margin-bottom:8px;">AI 用量热力图（近 35 天 · 仅统计本机调用）</div>
              <div class="heatmap" style="margin-bottom:10px;">${days.join("")}</div>
              <div class="row between">
                <span class="hint">累计调用 <strong>${usage.totalCalls || 0}</strong> 次 · 估算费用 <strong>¥${Number(usage.totalCny || 0).toFixed(3)}</strong></span>
                <button class="btn sm" id="ucResetUsage" type="button">清零统计</button>
              </div>
            </div>

            <div class="card">
              <div class="card-title" style="margin-bottom:8px;">本地数据备份与桌面旗舰版</div>
              <div class="hint" style="margin-bottom:10px;">网页版所有作品、导入笔记与日历存在当前浏览器；换设备可一键导出 JSON 备份。</div>
              <div class="row wrap">
                <button class="btn sm primary" id="ucExportBtn" type="button">导出备份 JSON</button>
                <button class="btn sm" id="ucImportBtn" type="button">还原备份</button>
                <a class="btn sm" href="${esc(window.StudioConfig.DESKTOP_DOWNLOAD_URL)}" target="_blank" rel="noopener">下载 Windows 桌面版 ↗</a>
              </div>
              <input type="file" id="ucImportFile" accept=".json" hidden />
            </div>
          </div>

          <div class="card">
            <div class="card-title" style="margin-bottom:10px;">硅基野人官方品牌阵地</div>
            <div class="brand-matrix">
              <a class="brand-tile" href="https://guijiyeren.com/" target="_blank" rel="noopener">
                <img src="./assets/brand/official-logo.png" alt="官网" />
                <strong style="font-size:12.5px;">硅基野人官网</strong>
                <span class="hint" style="font-size:11px;">案例与商业服务</span>
              </a>
              <a class="brand-tile" href="https://guijiyeren.com/wiki/" target="_blank" rel="noopener">
                <img src="./assets/brand/icon-feishu.png" alt="知识库" />
                <strong style="font-size:12.5px;">310+页加密总仓</strong>
                <span class="hint" style="font-size:11px;">VIP 授权码直入</span>
              </a>
              <a class="brand-tile" href="https://guijiyeren.com/vip/" target="_blank" rel="noopener">
                <img src="./assets/brand/guijiyeren-avatar.png" alt="VIP" />
                <strong style="font-size:12.5px;">实战会员详情</strong>
                <span class="hint" style="font-size:11px;">一次开通三端通</span>
              </a>
              <a class="brand-tile" href="https://www.douyin.com/user/MS4wLjABAAAA0aUK8BArKOrt4GfMkZU4HUgbaqVOThYjFF3yOPJmoXibLHKliBfilrwYB5jQJ3H_" target="_blank" rel="noopener">
                <img src="./assets/brand/icon-douyin.png" alt="抖音" />
                <strong style="font-size:12.5px;">抖音主号</strong>
                <span class="hint" style="font-size:11px;">AI 实战干货</span>
              </a>
              <a class="brand-tile" href="https://www.runninghub.cn?inviteCode=529950ff" target="_blank" rel="noopener">
                <img src="./assets/provider-logos/runninghub.png" alt="RunningHub" />
                <strong style="font-size:12.5px;">RunningHub 算力</strong>
                <span class="hint" style="font-size:11px;">邀请注册领福利</span>
              </a>
            </div>
          </div>
        </div>
      `,
    });

    document.getElementById("ucLoginBtn")?.addEventListener("click", () => {
      modal.close();
      openLoginModal(onAuthChanged);
    });
    document.getElementById("ucVipBtn")?.addEventListener("click", () => {
      modal.close();
      openVipPayModal(onAuthChanged);
    });
    document.getElementById("ucSyncBtn")?.addEventListener("click", async () => {
      const r = await window.StudioCloud.syncMe();
      if (r?.ok) { toast("云端账号与会员状态已同步最新"); onAuthChanged?.(); modal.close(); openUserCenterModal(onAuthChanged); }
      else toast(r?.error || r?.reason || "同步失败");
    });
    document.getElementById("ucLogoutBtn")?.addEventListener("click", async () => {
      await window.StudioCloud.logout();
      toast("已安全退出登录并释放设备名额");
      onAuthChanged?.();
      modal.close();
    });
    document.getElementById("ucResetUsage")?.addEventListener("click", () => {
      window.StudioDB.resetUsage();
      toast("用量统计已清零");
      modal.close();
      openUserCenterModal(onAuthChanged);
    });
    document.getElementById("ucExportBtn")?.addEventListener("click", async () => {
      const data = await window.StudioDB.exportWorkspaceJson();
      downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }), `硅基野人工作区备份_${new Date().toISOString().slice(0, 10)}.json`);
      toast("工作区备份 JSON 已下载");
    });
    document.getElementById("ucImportBtn")?.addEventListener("click", () => document.getElementById("ucImportFile").click());
    document.getElementById("ucImportFile")?.addEventListener("change", async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      try {
        const obj = JSON.parse(await f.text());
        await window.StudioDB.importWorkspaceJson(obj);
        toast("备份已还原！页面数据已刷新");
        onAuthChanged?.();
        modal.close();
      } catch (err) {
        toast("还原失败：" + err.message);
      }
    });
  }

  /* ==================== 5. 一鱼多吃转图文弹窗 ==================== */
  async function openRepurposeModal(work, onSaved) {
    const modal = openModal({
      title: `一鱼多吃转图文 · ${work.title || "未命名作品"}`,
      wide: true,
      bodyHtml: `<div class="stack" id="repWrap"><div class="hint">正在抽取 4 张高清画面配图并生成小红书 + 公众号图文…</div></div>`,
    });

    const wrap = document.getElementById("repWrap");
    const frames = await window.StudioRenderer.extractFourFrames(work);
    let rep = work.repurpose || null;

    function buildLocalFallback() {
      const lines = String(work.script || "").split(/\n+/).map((x) => x.trim()).filter(Boolean);
      return {
        xhsTitle: `🔥 ${work.title || "干货拆解"}（建议收藏）`,
        xhsBody: lines.map((l, i) => `${i === 0 ? "💡 " : `${i}. `}${l}`).join("\n\n") + "\n\n👇 觉得有用先点收藏，评论区聊聊你的想法！",
        xhsTags: work.tags?.length ? work.tags : ["#自媒体干货", "#AI提效", "#一人公司", "#实用分享"],
        wxTitle: `${work.title || "原创分享"}：看懂这几步，效率直接翻倍`,
        wxBody: `今天把这条高赞内容整理成文字版，方便大家反复对照实操：\n\n${lines.map((l, i) => `### 第 ${i + 1} 点\n${l}`).join("\n\n")}\n\n---\n写在最后：行动永远比收藏值钱，今天就挑其中一步动手试试！`,
        topComments: [
          "把最核心的 3 步整理在正文里了，建议先收藏防走丢！",
          "你平时卡在哪一步最多？评论区打出来，下期专门拆解！",
          "想要同款工作流模板的朋友，点个关注看主页置顶。",
        ],
      };
    }

    async function generateWithAi() {
      const llm = window.StudioAI.resolveActiveLlm();
      if (!llm.apiKey) {
        rep = buildLocalFallback();
        return { usedAi: false };
      }
      const recipe = await window.StudioCloud.getDirectorRecipe({ kind: "repurpose" }).catch(() => null);
      const sys = recipe?.systemPrompt || "你是全平台图文操盘手，输出 JSON：{xhsTitle,xhsBody,xhsTags,wxTitle,wxBody,topComments}";
      const res = await window.StudioAI.chatLlm({
        systemPrompt: sys,
        userPrompt: `视频标题：${work.title}\n口播稿：\n${work.script}`,
      });
      const parsed = window.StudioAI.extractJson(res.content, false);
      rep = parsed && parsed.xhsTitle ? parsed : buildLocalFallback();
      return { usedAi: true, cost: res.cny };
    }

    if (!rep) {
      try {
        await generateWithAi();
      } catch {
        rep = buildLocalFallback();
      }
      work.repurpose = rep;
      await window.StudioDB.idbPut("works", work);
      onSaved?.();
    }

    function render() {
      wrap.innerHTML = `
        <div class="row between wrap">
          <span class="hint">已自动抽取 4 张高清画面配图，并生成小红书图文 + 公众号长文 + 置顶评论</span>
          <button class="btn sm brand" id="btnRegenRepAi" type="button">用 AI 重新精写图文</button>
        </div>
        <div class="grid-4">
          ${frames.map((img, i) => `
            <div class="card" style="padding:8px;">
              <img src="${img}" alt="配图${i + 1}" style="border-radius:8px;width:100%;aspect-ratio:3/4;object-fit:cover;" />
              <button class="btn sm full" data-dl-frame="${i}" type="button" style="margin-top:6px;">下载配图 ${i + 1}</button>
            </div>
          `).join("")}
        </div>
        <div class="grid-2">
          <div class="card">
            <div class="card-head">
              <div class="card-title">小红书爆款图文笔记</div>
              <button class="btn sm primary" id="btnCopyXhs" type="button">一键复制全文</button>
            </div>
            <textarea class="textarea" id="repXhsTxt" style="min-height:220px;">${esc(`${rep.xhsTitle}\n\n${rep.xhsBody}\n\n${(rep.xhsTags || []).join(" ")}`)}</textarea>
          </div>
          <div class="card">
            <div class="card-head">
              <div class="card-title">微信公众号长文</div>
              <button class="btn sm primary" id="btnCopyWx" type="button">一键复制长文</button>
            </div>
            <textarea class="textarea" id="repWxTxt" style="min-height:220px;">${esc(`${rep.wxTitle}\n\n${rep.wxBody}`)}</textarea>
          </div>
        </div>
        <div class="card">
          <div class="card-title" style="margin-bottom:8px;">评论区神置顶话术（点按即复制）</div>
          <div class="stack">
            ${(rep.topComments || []).map((c, idx) => `
              <div class="row between" style="background:var(--surface-2);padding:9px 12px;border-radius:9px;">
                <span>${idx + 1}. ${esc(c)}</span>
                <button class="btn sm" data-copy-cmt="${idx}" type="button">复制</button>
              </div>
            `).join("")}
          </div>
        </div>
      `;

      wrap.querySelectorAll("[data-dl-frame]").forEach((b) => {
        b.addEventListener("click", () => downloadDataUrl(frames[Number(b.dataset.dlFrame)], `${work.title || "配图"}_${Number(b.dataset.dlFrame) + 1}.jpg`));
      });
      document.getElementById("btnCopyXhs")?.addEventListener("click", () => copyText(document.getElementById("repXhsTxt").value, "小红书图文已复制"));
      document.getElementById("btnCopyWx")?.addEventListener("click", () => copyText(document.getElementById("repWxTxt").value, "公众号长文已复制"));
      wrap.querySelectorAll("[data-copy-cmt]").forEach((b) => {
        b.addEventListener("click", () => copyText(rep.topComments[Number(b.dataset.copyCmt)] || "", "置顶话术已复制"));
      });
      document.getElementById("btnRegenRepAi")?.addEventListener("click", async () => {
        const b = document.getElementById("btnRegenRepAi");
        b.disabled = true; b.textContent = "AI 精写中…";
        try {
          const r = await generateWithAi();
          work.repurpose = rep;
          await window.StudioDB.idbPut("works", work);
          toast(r.usedAi ? "AI 已重新精写三平台图文" : "未填写稿密钥，已使用高转化模板生成");
          render();
        } catch (e) {
          b.disabled = false; b.textContent = "用 AI 重新精写图文";
          toast(e.message);
        }
      });
    }

    render();
    return modal;
  }

  /* ==================== 6. 右侧滑出参考素材抽屉 ==================== */
  async function openReferenceDrawer(onInsertText) {
    const imports = await window.StudioDB.idbGetAll("imports");
    const notes = window.StudioDB.getNotes();
    const root = document.getElementById("drawerRoot");

    root.innerHTML = `
      <div class="drawer-backdrop" id="refDrawerMask">
        <div class="drawer-panel">
          <div class="drawer-head">
            <div>
              <div style="font-weight:800;font-size:15px;">参考素材与灵感抽屉</div>
              <div class="hint">并排对照不遮挡，点「插入口播」直写左侧稿件</div>
            </div>
            <button class="modal-close" id="btnCloseDrawer" type="button">✕</button>
          </div>
          <div class="drawer-body stack">
            <div style="font-weight:750;font-size:13px;">我的导入（${imports.length} 条）</div>
            ${imports.length ? imports.map((it) => `
              <div class="card" style="padding:12px;">
                <div style="font-weight:750;font-size:13px;margin-bottom:4px;">${esc(it.title)}</div>
                <div class="hint" style="margin-bottom:8px;">${esc((it.notes || it.content || "").slice(0, 140))}</div>
                <div class="row wrap">
                  <button class="btn sm primary" data-ins-imp="${esc(it.id)}" type="button">插入到口播稿</button>
                  ${it.comments?.length ? `<button class="btn sm" data-ins-cmt="${esc(it.id)}" type="button">插入热评痛点</button>` : ""}
                </div>
              </div>
            `).join("") : `<div class="hint">还没有导入内容，可在「爆款选题 → + 我的导入」粘贴 B 站/公众号链接或文案。</div>`}

            <div style="font-weight:750;font-size:13px;margin-top:8px;">灵感便签（${notes.length} 条）</div>
            ${notes.length ? notes.map((n, i) => `
              <div class="card" style="padding:10px 12px;">
                <div style="font-size:13px;margin-bottom:6px;">${esc(n.text)}</div>
                <button class="btn sm" data-ins-note="${i}" type="button">插入到口播稿</button>
              </div>
            `).join("") : `<div class="hint">暂无灵感便签，可在「工具合集 → 违禁词与灵感便签」随手记。</div>`}
          </div>
        </div>
      </div>`;

    const close = () => { root.innerHTML = ""; };
    document.getElementById("btnCloseDrawer")?.addEventListener("click", close);
    document.getElementById("refDrawerMask")?.addEventListener("click", (e) => { if (e.target.id === "refDrawerMask") close(); });
    root.querySelectorAll("[data-ins-imp]").forEach((b) => {
      b.addEventListener("click", () => {
        const it = imports.find((x) => x.id === b.dataset.insImp);
        if (it) { onInsertText(it.notes || (it.content || "").slice(0, 320)); toast("已插入左侧口播稿"); }
      });
    });
    root.querySelectorAll("[data-ins-cmt]").forEach((b) => {
      b.addEventListener("click", () => {
        const it = imports.find((x) => x.id === b.dataset.insCmt);
        if (it?.comments?.length) {
          onInsertText("观众热评核心关切：\n" + it.comments.slice(0, 5).map((c) => `- ${c.text}`).join("\n"));
          toast("已插入观众高赞热评");
        }
      });
    });
    root.querySelectorAll("[data-ins-note]").forEach((b) => {
      b.addEventListener("click", () => {
        const n = notes[Number(b.dataset.insNote)];
        if (n) { onInsertText(n.text); toast("已插入便签内容"); }
      });
    });
  }

  /* ==================== 7. 8 款实用工具弹窗 ==================== */
  async function openToolModal(toolId) {
    if (toolId === "cover") {
      let bgImg = null;
      openModal({
        title: "爆款封面工坊（3:4 / 4:3 / 9:16 / 16:9 高清直出）",
        wide: true,
        bodyHtml: `
          <div class="grid-2">
            <div class="stack">
              <label class="field"><span class="field-label">封面主大字（建议 6～12 字）</span><input class="input" id="cvMain" value="AI 效率翻 10 倍" /></label>
              <label class="field"><span class="field-label">副标题补充</span><input class="input" id="cvSub" value="普通人直接抄作业的 3 个神技" /></label>
              <label class="field"><span class="field-label">顶部角标</span><input class="input" id="cvTag" value="实测干货" /></label>
              <div class="grid-2">
                <label class="field"><span class="field-label">画面比例</span>
                  <select class="select" id="cvRatio">
                    <option value="3x4">3:4 竖封（小红书/抖音）</option>
                    <option value="4x3">4:3 横封（B站/公众号）</option>
                    <option value="9x16">9:16 全屏竖封</option>
                    <option value="16x9">16:9 宽屏横封</option>
                  </select>
                </label>
                <label class="field"><span class="field-label">美术画风（20 套同步）</span>
                  <select class="select" id="cvStyle">
                    ${window.StudioConfig.STYLES.map((s) => `<option value="${s.code}">${s.code} · ${esc(s.name)}</option>`).join("")}
                  </select>
                </label>
              </div>
              <label class="field"><span class="field-label">可选底图（传照片/截图当背景）</span><input class="input" id="cvBgFile" type="file" accept="image/*" /></label>
              <div class="row">
                <button class="btn primary" id="cvDlBtn" type="button">下载高清 PNG 封面</button>
                <button class="btn sm" id="cvClearBg" type="button">清除底图</button>
              </div>
            </div>
            <div class="stage-shell">
              <img id="cvPreviewImg" alt="封面预览" style="max-height:420px;border-radius:10px;box-shadow:var(--shadow-md);" />
            </div>
          </div>
        `,
      });
      const redraw = () => {
        const url = window.StudioRenderer.renderCoverDataUrl({
          mainText: document.getElementById("cvMain").value,
          subText: document.getElementById("cvSub").value,
          tagText: document.getElementById("cvTag").value,
          ratio: document.getElementById("cvRatio").value,
          styleCode: document.getElementById("cvStyle").value,
          bgImage: bgImg,
        });
        document.getElementById("cvPreviewImg").src = url;
        return url;
      };
      ["cvMain", "cvSub", "cvTag", "cvRatio", "cvStyle"].forEach((id) => document.getElementById(id)?.addEventListener("input", redraw));
      document.getElementById("cvBgFile")?.addEventListener("change", (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const im = new Image();
        im.onload = () => { bgImg = im; redraw(); };
        im.src = URL.createObjectURL(f);
      });
      document.getElementById("cvClearBg")?.addEventListener("click", () => { bgImg = null; document.getElementById("cvBgFile").value = ""; redraw(); });
      document.getElementById("cvDlBtn")?.addEventListener("click", () => {
        downloadDataUrl(redraw(), `爆款封面_${document.getElementById("cvRatio").value}.png`);
        toast("高清封面 PNG 已导出");
      });
      redraw();
      return;
    }

    if (toolId === "banned") {
      const notes = window.StudioDB.getNotes();
      openModal({
        title: "违禁词扫雷与灵感便签",
        wide: true,
        bodyHtml: `
          <div class="grid-2">
            <div class="stack">
              <div style="font-weight:750;">广告法极限词 & 限流雷区实时扫描</div>
              <textarea class="textarea" id="bnInput" style="min-height:190px;" placeholder="粘贴你的口播稿、标题或商品卖点，自动揪出极限词与引流敏感词…"></textarea>
              <div class="row">
                <button class="btn primary" id="bnScanBtn" type="button">立刻扫雷</button>
                <button class="btn" id="bnCleanBtn" type="button">一键净化替换高危词</button>
              </div>
              <div id="bnRes" class="card" style="padding:12px;">等待扫描…</div>
            </div>
            <div class="stack">
              <div style="font-weight:750;">随时记灵感便签（自动同步到「开始出片」参考抽屉）</div>
              <div class="row">
                <input class="input" id="noteNewTxt" placeholder="记一句爆款金句或突发选题…" />
                <button class="btn brand" id="noteAddBtn" type="button">记下</button>
              </div>
              <div id="noteList" class="stack" style="max-height:280px;overflow-y:auto;"></div>
            </div>
          </div>
        `,
      });
      const renderNotes = () => {
        const arr = window.StudioDB.getNotes();
        document.getElementById("noteList").innerHTML = arr.length
          ? arr.map((n, i) => `<div class="row between" style="background:var(--surface-2);padding:8px 10px;border-radius:9px;">
              <span style="font-size:13px;">${esc(n.text)}</span>
              <button class="btn sm danger" data-del-n="${i}" type="button">删</button>
            </div>`).join("")
          : `<div class="hint">还没有便签，想到好点子随时记在这里。</div>`;
        document.querySelectorAll("[data-del-n]").forEach((b) => {
          b.addEventListener("click", () => {
            const cur = window.StudioDB.getNotes();
            cur.splice(Number(b.dataset.delN), 1);
            window.StudioDB.saveNotes(cur);
            renderNotes();
          });
        });
      };
      document.getElementById("bnScanBtn")?.addEventListener("click", () => {
        const hits = window.StudioConfig.scanBannedWords(document.getElementById("bnInput").value);
        document.getElementById("bnRes").innerHTML = hits.length
          ? `<div style="color:var(--danger);font-weight:750;margin-bottom:6px;">发现 ${hits.length} 处风险词：</div>` + hits.map((h) => `<span class="pill danger" style="margin:2px;">${esc(h.word)} (${esc(h.category)})</span>`).join("")
          : `<span style="color:var(--ok);font-weight:750;">✅ 绿灯通过！未发现常见极限词与限流词。</span>`;
      });
      document.getElementById("bnCleanBtn")?.addEventListener("click", () => {
        let t = document.getElementById("bnInput").value;
        const map = { "第一": "头部", "唯一": "少见", "最强": "非常强", "最佳": "很适合", "顶级": "高阶", "100%": "超高比例", "绝对": "非常", "加微信": "看主页", "稳赚不赔": "相对稳健", "躺赚": "轻松变现" };
        Object.entries(map).forEach(([k, v]) => { t = t.split(k).join(v); });
        document.getElementById("bnInput").value = t;
        document.getElementById("bnScanBtn").click();
        toast("已自动替换常见高危极限词");
      });
      document.getElementById("noteAddBtn")?.addEventListener("click", () => {
        const v = document.getElementById("noteNewTxt").value.trim();
        if (!v) return;
        const arr = window.StudioDB.getNotes();
        arr.unshift({ id: Date.now(), text: v, at: new Date().toISOString() });
        window.StudioDB.saveNotes(arr);
        document.getElementById("noteNewTxt").value = "";
        renderNotes();
      });
      renderNotes();
      return;
    }

    if (toolId === "captions") {
      openModal({
        title: "字幕断句纠错 & 长文案划字切片",
        wide: true,
        bodyHtml: `
          <div class="stack">
            <div class="hint">自动把口语废话、常见错别字和过长句拆成适合短视频展示与配音的短句，还能一键导出标准 SRT 字幕文件！</div>
            <textarea class="textarea" id="capIn" style="min-height:150px;" placeholder="粘贴长篇口播或访谈文字…"></textarea>
            <div class="row wrap">
              <button class="btn primary" id="capCleanBtn" type="button">智能断句与错字纠偏</button>
              <button class="btn brand" id="capSrtBtn" type="button">导出标准 .srt 字幕文件</button>
              <button class="btn" id="capCopyBtn" type="button">复制整理后文本</button>
            </div>
            <textarea class="textarea" id="capOut" style="min-height:150px;" placeholder="整理结果会显示在这里…"></textarea>
          </div>
        `,
      });
      document.getElementById("capCleanBtn")?.addEventListener("click", () => {
        document.getElementById("capOut").value = window.StudioConfig.cleanAndWrapScript(document.getElementById("capIn").value);
        toast("断句纠错完成");
      });
      document.getElementById("capCopyBtn")?.addEventListener("click", () => copyText(document.getElementById("capOut").value));
      document.getElementById("capSrtBtn")?.addEventListener("click", () => {
        const lines = (document.getElementById("capOut").value || document.getElementById("capIn").value).split(/\n+/).map((x) => x.trim()).filter(Boolean);
        if (!lines.length) return toast("请先输入文本");
        const fmt = (s) => {
          const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sc = Math.floor(s % 60), ms = Math.round((s % 1) * 1000);
          return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sc).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
        };
        let cur = 0;
        const srt = lines.map((l, i) => {
          const dur = Math.max(1.8, l.length / 4.3);
          const blk = `${i + 1}\n${fmt(cur)} --> ${fmt(cur + dur)}\n${l}\n`;
          cur += dur;
          return blk;
        }).join("\n");
        downloadBlob(new Blob([srt], { type: "text/plain;charset=utf-8" }), "整理字幕.srt");
        toast("SRT 字幕文件已下载");
      });
      return;
    }

    if (toolId === "transform" || toolId === "concat") {
      const isConcat = toolId === "concat";
      openModal({
        title: isConcat ? "多镜头混剪室（多段视频直拼导出）" : "画幅转换（转竖屏/转横屏）与防限流微去重",
        wide: true,
        bodyHtml: `
          <div class="stack">
            <div class="hint">${isConcat ? "选择 2 段或以上本地 MP4/WebM 片段，纯浏览器本地直接拼接成一条完整视频（带虚化背景防黑边，绝不上传你的原片）。" : "把横屏转 9:16 竖屏（自动高斯虚化背景防黑边）或竖屏转 16:9 横屏，可选开启防限流微去重（微缩放+色彩微调+重编码）。"}</div>
            <label class="field">
              <span class="field-label">${isConcat ? "选择多段视频（按顺序拼接）" : "选择要处理的本地视频"}</span>
              <input class="input" id="vtFiles" type="file" accept="video/mp4,video/webm,video/quicktime" ${isConcat ? "multiple" : ""} />
            </label>
            <div class="row wrap">
              <label class="field" style="width:200px;"><span class="field-label">目标画幅</span>
                <select class="select" id="vtAspect">
                  <option value="9x16">9:16 竖屏（抖音/视频号）</option>
                  <option value="16x9">16:9 横屏（B站/西瓜）</option>
                </select>
              </label>
              <label class="row" style="margin-top:20px;cursor:pointer;">
                <input type="checkbox" id="vtAntiDup" checked /> <span>开启防限流微去重（微放 3% + 调色 + 重编码）</span>
              </label>
            </div>
            <div class="progress-bar"><div class="progress-fill" id="vtProg" style="width:0%"></div></div>
            <div id="vtStat" class="hint">就绪，全部在你的浏览器本机完成处理</div>
            <div class="row">
              <button class="btn primary" id="vtRunBtn" type="button">开始合成并导出视频</button>
            </div>
            <video id="vtPreview" controls style="width:100%;max-height:280px;border-radius:10px;background:#000;" hidden></video>
          </div>
        `,
      });
      document.getElementById("vtRunBtn")?.addEventListener("click", async () => {
        const files = Array.from(document.getElementById("vtFiles").files || []);
        if (!files.length) return toast("请先选择视频文件");
        const btn = document.getElementById("vtRunBtn");
        btn.disabled = true; btn.textContent = "处理中…";
        try {
          const res = await window.StudioRenderer.concatOrTransformVideos({
            filesOrUrls: files,
            aspect: document.getElementById("vtAspect").value,
            antiDup: document.getElementById("vtAntiDup").checked,
            onProgress: (p, msg) => {
              document.getElementById("vtProg").style.width = p + "%";
              document.getElementById("vtStat").textContent = msg;
            },
          });
          const v = document.getElementById("vtPreview");
          v.src = URL.createObjectURL(res.blob);
          v.hidden = false;
          downloadBlob(res.blob, `${isConcat ? "多镜头混剪" : "画幅去重成片"}_${Date.now()}.${res.ext}`);
          toast("处理完成！视频已自动下载");
        } catch (e) {
          toast("处理失败：" + e.message);
        } finally {
          btn.disabled = false; btn.textContent = "开始合成并导出视频";
        }
      });
      return;
    }

    if (toolId === "voice") {
      openModal({
        title: "口播配音试听与语速测算室",
        wide: true,
        bodyHtml: `
          <div class="stack">
            <div class="hint">实时测算口播稿时长（按爆款短视频 4.3 字/秒黄金节奏），支持免费中文语音现场试听；若在「模型密钥 → 语音配音」填了硅基流动/OpenAI 密钥，还能一键合成高清 MP3 下载！</div>
            <textarea class="textarea" id="vcText" style="min-height:130px;">普通人做自媒体最容易踩的坑，就是花三天研究设备，却不肯花十分钟打磨前 3 秒钩子。</textarea>
            <div class="row wrap">
              <span class="pill brand" id="vcStats">字数 42 · 预估时长 10 秒</span>
              <label class="row" style="font-size:12.5px;">语速 <input id="vcRate" type="range" min="0.8" max="1.4" step="0.05" value="1.08" /> <span id="vcRateVal">1.08x</span></label>
            </div>
            <div class="row wrap">
              <button class="btn primary" id="vcSpeakBtn" type="button">▶ 免费中文朗读试听</button>
              <button class="btn" id="vcStopBtn" type="button">■ 停止</button>
              <button class="btn brand" id="vcTtsDlBtn" type="button">用我的 TTS 密钥导出 MP3</button>
            </div>
          </div>
        `,
      });
      const updateStats = () => {
        const len = document.getElementById("vcText").value.replace(/\s+/g, "").length;
        const rate = Number(document.getElementById("vcRate").value || 1.08);
        document.getElementById("vcRateVal").textContent = rate.toFixed(2) + "x";
        document.getElementById("vcStats").textContent = `字数 ${len} · 预估时长 ${Math.max(1, Math.round(len / (4.3 * rate)))} 秒`;
      };
      document.getElementById("vcText")?.addEventListener("input", updateStats);
      document.getElementById("vcRate")?.addEventListener("input", updateStats);
      document.getElementById("vcSpeakBtn")?.addEventListener("click", () => {
        if (!window.speechSynthesis) return toast("当前浏览器不支持语音朗读");
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(document.getElementById("vcText").value);
        u.lang = "zh-CN";
        u.rate = Number(document.getElementById("vcRate").value || 1.08);
        window.speechSynthesis.speak(u);
      });
      document.getElementById("vcStopBtn")?.addEventListener("click", () => window.speechSynthesis?.cancel());
      document.getElementById("vcTtsDlBtn")?.addEventListener("click", async () => {
        const blob = await window.StudioAI.synthesizeUserTts(document.getElementById("vcText").value);
        if (!blob) return toast("请先点左侧「模型密钥 → 语音配音」启用并填入你的 TTS 密钥");
        downloadBlob(blob, `口播配音_${Date.now()}.mp3`);
        toast("高清 MP3 配音已导出");
      });
      updateStats();
      return;
    }

    if (toolId === "huidong") {
      const data = await fetch("./data/huidong50.json").then((r) => r.json()).catch(() => []);
      openModal({
        title: `会动网页精选灵感库（${data.length} 套可交互酷站）`,
        wide: true,
        bodyHtml: `
          <div class="stack">
            <input class="input" id="hdSearch" placeholder="搜关键词，例如：3D、物理、AI、机械…" />
            <div class="grid-3" id="hdGrid" style="max-height:60vh;overflow-y:auto;"></div>
          </div>
        `,
      });
      const renderHd = (q = "") => {
        const kw = q.trim().toLowerCase();
        const list = kw ? data.filter((x) => `${x.name} ${x.cat} ${x.summary} ${(x.tags || []).join(" ")}`.toLowerCase().includes(kw)) : data;
        document.getElementById("hdGrid").innerHTML = list.map((x) => {
          const poster = String(x.poster || "").replace("./tools-data/", "./assets/");
          return `
            <a class="topic-card" href="${esc(x.url)}" target="_blank" rel="noopener" style="color:inherit;text-decoration:none;">
              <div class="topic-cover">
                <img src="${esc(poster)}" alt="${esc(x.name)}" loading="lazy" />
                <span class="cover-tag">${esc(x.cat || "交互")}</span>
              </div>
              <div class="topic-body">
                <div class="topic-title">${esc(x.name)}</div>
                <div class="hint" style="font-size:11.5px;">${esc((x.summary || "").slice(0, 62))}</div>
              </div>
            </a>`;
        }).join("");
      };
      document.getElementById("hdSearch")?.addEventListener("input", (e) => renderHd(e.target.value));
      renderHd();
      return;
    }

    if (toolId === "rensheng") {
      const raw = await fetch("./data/rensheng.json").then((r) => r.json()).catch(() => ({}));
      const items = Array.isArray(raw) ? raw : (Array.isArray(raw.items) ? raw.items : []);
      const catNames = {};
      if (Array.isArray(raw?.planets)) {
        raw.planets.forEach((p) => { if (p?.id) catNames[p.id] = p.name || p.id; });
      }
      openModal({
        title: `高性价比人生指南（${items.length} 条爆款选题金矿）`,
        wide: true,
        bodyHtml: `
          <div class="stack">
            <input class="input" id="rsSearch" placeholder="按关键词检索（如：健康、理财、沟通、效率…）" />
            <div class="grid-2" id="rsGrid" style="max-height:60vh;overflow-y:auto;"></div>
          </div>
        `,
      });
      const renderRs = (q = "") => {
        const kw = q.trim().toLowerCase();
        const list = (kw ? items.filter((x) => JSON.stringify(x).toLowerCase().includes(kw)) : items).slice(0, 60);
        document.getElementById("rsGrid").innerHTML = list.map((x, idx) => `
          <div class="card" style="padding:12px;">
            <div class="row between" style="margin-bottom:4px;">
              <strong style="font-size:13.5px;">${esc(x.title || x.name || `建议 #${idx + 1}`)}</strong>
              <span class="pill">${esc(catNames[x.cat] || x.category || x.cat || "生活")}</span>
            </div>
            ${x.badge ? `<div class="hint" style="font-size:11px;color:var(--brand);margin-bottom:4px;">${esc(x.badge)}</div>` : ""}
            <div class="hint" style="margin-bottom:8px;">${esc((x.summary || x.desc || x.content || "").slice(0, 120))}</div>
            <button class="btn sm primary" data-rs-use="${idx}" type="button">一键转选题去写稿</button>
          </div>
        `).join("");
        document.querySelectorAll("[data-rs-use]").forEach((b) => {
          b.addEventListener("click", () => {
            const it = list[Number(b.dataset.rsUse)];
            closeModal();
            window.StudioApp?.sendToCreate?.({
              title: it.title || it.name || "",
              seedText: it.summary || it.desc || it.content || "",
              track: "edu",
            });
          });
        });
      };
      document.getElementById("rsSearch")?.addEventListener("input", (e) => renderRs(e.target.value));
      renderRs();
    }
  }

  return {
    esc,
    toast,
    openModal,
    closeModal,
    downloadDataUrl,
    downloadBlob,
    copyText,
    openLoginModal,
    openVipPayModal,
    openModelsModal,
    openUserCenterModal,
    openRepurposeModal,
    openReferenceDrawer,
    openToolModal,
  };
})();
