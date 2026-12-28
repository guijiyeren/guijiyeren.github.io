/* 全站子页面公用底部挂载器：关于我 / 联系方式 / 官方飞书直连留言 / 页脚（零私人邮箱、零无鉴权第三方依赖） */
(function () {
  var host = document.querySelector('[data-site-footer]');
  if (!host) return;
  var base = host.getAttribute('data-base') || '../';
  var FEISHU_FORM_URL = 'https://guijiyeren.feishu.cn/share/base/form/shrcnfPx2W8wNmfkM3vxRbRyizg';

  host.innerHTML =
    '<div class="sf-band">' +
      '<section id="about-brief">' +
        '<div class="sf-wrap">' +
          '<div class="sf-head"><div class="eyebrow2">About Me</div><h2>关于我</h2></div>' +
          '<div class="sf-about-card">' +
            '<img src="' + base + 'assets/logo.png" alt="硅基野人" loading="lazy" decoding="async">' +
            '<div class="sf-about-body">' +
              '<h3>硅基野人 · 10 年电商人，正在实战 AI 无人公司</h3>' +
              '<p>一个碳基老板带一群硅基员工，把电商与内容流程拆给 AI 跑，工具与实战持续沉淀。</p>' +
            '</div>' +
            '<a class="sf-about-go" href="' + base + 'p/">查看个人实战官网 →</a>' +
          '</div>' +
        '</div>' +
      '</section>' +
      '<section id="follow">' +
        '<div class="sf-wrap">' +
          '<div class="sf-head"><div class="eyebrow2">Contact</div><h2>联系方式</h2></div>' +
          '<div class="sf-contacts" style="grid-template-columns:repeat(3,minmax(0,1fr))">' +
            '<a class="sf-contact-card" href="' + base + '"><img src="' + base + 'assets/logo.png" alt="企业官网" loading="lazy" decoding="async"><span>企业官网首页</span></a>' +
            '<a class="sf-contact-card" href="' + base + 'wiki/"><img src="' + base + 'assets/icon-feishu.png" alt="实战知识库" loading="lazy" decoding="async"><span>实战知识库</span></a>' +
            '<a class="sf-contact-card" href="' + FEISHU_FORM_URL + '" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="color:#2563eb"><path d="M21 12a8.5 8.5 0 0 1-8.5 8.5H5L3 22v-6.5A8.5 8.5 0 0 1 12.5 3.5h0A8.5 8.5 0 0 1 21 12z"/></svg><span>给我留言 ↗</span></a>' +
          '</div>' +
        '</div>' +
      '</section>' +
      '<section id="message">' +
        '<div class="sf-wrap">' +
          '<div class="sf-head"><div class="eyebrow2">Message</div><h2>给我留言</h2><p>有问题、想合作或咨询会员，点下方按钮直接填写官方飞书留言表，提交后直推本人手机提醒，不公开展示。</p></div>' +
          '<div style="margin-top:16px"><a class="btn-primary" href="' + FEISHU_FORM_URL + '" target="_blank" rel="noopener" style="display:inline-flex;align-items:center;gap:8px;padding:12px 24px;border-radius:12px;text-decoration:none">打开在线留言表 ↗</a></div>' +
        '</div>' +
      '</section>' +
      '<footer id="page-end"><div class="in"><div>© 2026 <b>硅基野人</b> · 内容由 AI 参与生产，我负责拍板</div><div><a href="' + base + 'wiki/">实战知识库</a> · <a href="' + base + 'p/">个人实战官网</a> · <a href="' + base + '">返回首页</a></div></div></footer>' +
    '</div>';
})();
