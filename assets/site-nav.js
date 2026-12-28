/* 全站子页面顶栏：高度同步 + 白天/夜晚开关 + 全站自动访客人数(UV)与访问次数(PV)统计 + 防护脚本 */
(function () {
  var html = document.documentElement;

  function setNavHeight() {
    var nav = document.querySelector('.site-nav');
    if (!nav) return;
    var h = Math.round(nav.getBoundingClientRect().height || nav.offsetHeight || 60);
    html.style.setProperty('--site-nav-h', h + 'px');
  }

  function isDark() {
    return html.classList.contains('dark') || html.getAttribute('data-theme') === 'night';
  }

  function syncThemeButton() {
    var btn = document.querySelector('.site-nav .sn-theme');
    if (!btn) return;
    btn.setAttribute('aria-pressed', isDark() ? 'true' : 'false');
    btn.title = isDark() ? '切换到白天' : '切换到夜晚';
  }

  function setTheme(dark) {
    html.classList.toggle('dark', dark);
    html.setAttribute('data-theme', dark ? 'night' : 'day');
    try {
      localStorage.setItem('theme', dark ? 'dark' : 'light');
      localStorage.setItem('guiji_theme', dark ? 'night' : 'day');
    } catch (e) {}
    syncThemeButton();
  }

  function setupTheme() {
    var btn = document.querySelector('.site-nav .sn-theme');
    if (!btn) return;
    syncThemeButton();
    btn.addEventListener('click', function () { setTheme(!isDark()); });
  }

  function trackVisit() {
    // 已停用第三方公开无鉴权计数接口，改用 EdgeOne 控制台私密统计
  }

  function init() {
    setNavHeight();
    setupTheme();
    trackVisit();
    if (!document.querySelector('script[src*="site-guard.js"]')) {
      var gs = document.createElement('script');
      gs.src = (location.pathname === '/' || (location.pathname.endsWith('/index.html') && location.pathname.split('/').length <= 2)) ? 'assets/site-guard.js' : '../assets/site-guard.js';
      gs.defer = true;
      document.body.appendChild(gs);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  window.addEventListener('resize', setNavHeight);
})();
