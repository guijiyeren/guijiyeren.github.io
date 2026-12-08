/* ==========================================================================
   SILICON SAVAGE (硅基野人) · 企业直连留言表（沿用原站直推通道 → QQ邮箱/微信提醒）
   - 保留广告垃圾词防刷拦截；允许企业客户在联系方式或留言中正常填写微信号/手机号
   ========================================================================== */
(function () {
  var form = document.getElementById("msgForm");
  if (!form) return;
  var statusEl = document.getElementById("msgStatus");
  var btn = document.getElementById("msgSubmit");

  function setStatus(text, type) {
    if (!statusEl) return;
    statusEl.textContent = text;
    statusEl.className = "mf-status" + (type ? " " + type : "");
  }

  var openedAt = Date.now();
  var SCAM = [
    /(代开|假发票|税票抵扣|专票代开)/i,
    /(网贷|放款|下款|秒批|黑户|过桥垫资)/i,
    /(刷单|好评返现|兼职刷)/i,
    /(博彩|菠菜|时时彩|六合彩|棋牌|跑分|洗码)/i,
    /(USDT|泰达币|虚拟币|挖矿|带单|喊单|稳赚|包赔)/i,
    /(办假证|假证|刻章|代考|考试答案)/i,
    /(黑客|破解|外挂|私服|套现|水军|删帖)/i,
    /(代孕|捐卵|楼凤|约炮|包夜)/i
  ];

  function normText(t) {
    return String(t || "").replace(/[\s\u200b-\u200f\ufeff]/g, "").toLowerCase();
  }

  var COOLDOWN = 60000;
  form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var fd = new FormData(form);
    if (fd.get("_honey")) return;

    var name = (fd.get("name") || "").toString().trim();
    var contact = (fd.get("contact") || "").toString().trim();
    var msg = (fd.get("message") || "").toString().trim();

    if (!contact) {
      setStatus("请填写您的微信号或手机号，方便本人直接联系您。", "err");
      return;
    }
    if (!msg) {
      setStatus("请简单写一句您想做的视频、电商图或外包需求。", "err");
      return;
    }
    if (Date.now() - openedAt < 2000) {
      setStatus("请稍等两秒再点发送。", "err");
      return;
    }

    var plain = normText(name + " " + msg);
    for (var i = 0; i < SCAM.length; i++) {
      if (SCAM[i].test(plain)) {
        setStatus("检测到疑似垃圾推广内容，未发送。正常企业合作请简述行业与需求。", "err");
        return;
      }
    }

    try {
      var last = Number(localStorage.getItem("guiji_msg_last") || 0);
      if (Date.now() - last < COOLDOWN) {
        setStatus("刚才已经发送成功啦，请等 1 分钟后再发新留言。", "err");
        return;
      }
    } catch (e) {}

    btn.disabled = true;
    var oldTxt = btn.textContent;
    btn.textContent = "正在直发到老板微信提醒…";
    setStatus("", "");

    var FS_URL = "https://formsubmit.co/ajax/" + String.fromCharCode(49, 53, 52, 54, 52, 55, 64, 113, 113, 46, 99, 111, 109);
    fetch(FS_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify({
        称呼与公司: name || "企业客户",
        微信或手机号: contact,
        项目需求: msg,
        _subject: "【企业合作留言】来自 guijiyeren.com",
        _template: "table",
        _captcha: "false"
      })
    })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        var ok = j && (j.success === true || j.success === "true");
        if (ok) {
          form.reset();
          try { localStorage.setItem("guiji_msg_last", String(Date.now())); } catch (e) {}
          setStatus("已直发成功！老板手机微信已收到提醒，工作日 24 小时内直接加您微信对接。", "ok");
        } else {
          setStatus("发送未成功，请直接复制右侧邮箱 154647@qq.com 或点飞书评估表提交。", "err");
        }
      })
      .catch(function () {
        setStatus("当前网络波动，请稍后再试，或直接发邮件至 154647@qq.com。", "err");
      })
      .finally(function () {
        btn.disabled = false;
        btn.textContent = oldTxt;
      });
  });
})();
