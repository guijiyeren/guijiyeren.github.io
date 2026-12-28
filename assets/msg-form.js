/* ==========================================================================
   SILICON SAVAGE (硅基野人) · 统一留言入口（直连官方飞书评估表，不暴露私人邮箱）
   ========================================================================== */
(function () {
  var FEISHU_FORM_URL = "https://guijiyeren.feishu.cn/share/base/form/shrcnfPx2W8wNmfkM3vxRbRyizg";
  var form = document.getElementById("msgForm");
  if (!form) return;
  var statusEl = document.getElementById("msgStatus");

  function setStatus(text, type) {
    if (!statusEl) return;
    statusEl.textContent = text;
    statusEl.className = "mf-status" + (type ? " " + type : "");
  }

  form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    setStatus("已切换至官方飞书直连留言表，正在为你打开…", "ok");
    window.open(FEISHU_FORM_URL, "_blank", "noopener");
  });
})();
