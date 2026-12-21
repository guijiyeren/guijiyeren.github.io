/* 硅基野人 · 双知识库端到端加密阅读器（免费公开库 + VIP 收费总仓 1:1、分片多源加速、多维表格画册、PPT/音视频/HLS 本地解密） */
(function () {
  'use strict';

  var Auth = window.GuijiWikiAuth;
  var BLANK_IMG = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  var FREE_HOME_NODE = 'LJ5UwgCwziAVUpkqYKTcTsbXnwg';
  var VIP_HOME_NODE = 'XO5rwmM83iJ28VktYo9ctM12nYd';
  var VIRTUAL_HLS_PREFIX = 'https://enc-hls.local/';

  var session = null;
  var buildId = '';
  var manifest = null;
  var activeKb = 'vip';
  var lastNodeByKb = {};
  var nodeMap = {};
  var parentMap = {};
  var searchIndex = null;
  var activeNode = null;
  var activeFrag = '';
  var activeMedia = {};
  var blobCache = new Map();
  var activeHlsInstances = [];
  var imgObserver = null;
  var tocObserver = null;
  var loadSeq = 0;
  var MAX_BLOB_CACHE = 180;
  var fontSizes = [14.5, 15.5, 16.5, 18];
  var fontIdx = 1;

  // ====== 主题同步 ======
  function toggleTheme() {
    var html = document.documentElement;
    var next = html.getAttribute('data-theme') === 'night' ? 'day' : 'night';
    html.setAttribute('data-theme', next);
    try { localStorage.setItem('guiji_theme', next); } catch (e) {}
  }
  ['gateThemeBtn', 'appThemeBtn'].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) el.addEventListener('click', toggleTheme);
  });

  // ====== 门禁 UI ======
  var gateEl = document.getElementById('wkGate');
  var appEl = document.getElementById('wkApp');
  var tabBtns = document.querySelectorAll('[data-gate-tab]');
  var tabPanels = document.querySelectorAll('[data-gate-panel]');

  tabBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var t = btn.getAttribute('data-gate-tab');
      tabBtns.forEach(function (b) {
        var on = b.getAttribute('data-gate-tab') === t;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      tabPanels.forEach(function (p) {
        p.classList.toggle('is-on', p.getAttribute('data-gate-panel') === t);
      });
    });
  });

  var pwInput = document.getElementById('passcodeInput');
  var togglePwBtn = document.getElementById('togglePwBtn');
  if (togglePwBtn && pwInput) {
    togglePwBtn.addEventListener('click', function () {
      var show = pwInput.type === 'password';
      pwInput.type = show ? 'text' : 'password';
      togglePwBtn.textContent = show ? '隐藏' : '显示';
    });
  }

  document.getElementById('passcodeForm').addEventListener('submit', async function (ev) {
    ev.preventDefault();
    var errEl = document.getElementById('passcodeErr');
    var btn = document.getElementById('passcodeSubmit');
    errEl.textContent = '';
    btn.disabled = true;
    btn.textContent = '正在解密验证…';
    try {
      var remember = document.getElementById('rememberPass').checked;
      var s = await Auth.unlockWithPasscode(pwInput.value, remember, './');
      await bootReader(s);
      pwInput.value = '';
    } catch (e) {
      errEl.textContent = e.message || '密码验证失败';
    } finally {
      btn.disabled = false;
      btn.textContent = '立即解锁双知识库 →';
    }
  });

  document.getElementById('licenseForm').addEventListener('submit', async function (ev) {
    ev.preventDefault();
    var errEl = document.getElementById('licenseErr');
    var btn = document.getElementById('licenseSubmit');
    var inp = document.getElementById('licenseInput');
    errEl.textContent = '';
    btn.disabled = true;
    btn.textContent = '正在核验授权码…';
    try {
      var remember = document.getElementById('rememberLicense').checked;
      var s = await Auth.unlockWithLicense(inp.value, remember, './');
      await bootReader(s);
    } catch (e) {
      errEl.textContent = e.message || '授权码验证失败';
    } finally {
      btn.disabled = false;
      btn.textContent = '验证授权码进入 →';
    }
  });

  document.getElementById('lockBtn').addEventListener('click', function () {
    document.documentElement.classList.remove('wk-has-session');
    Auth.lockSession();
    location.reload();
  });

  // ====== 多源加密资源拉取与本地解密 ======
  function resolveMediaUrls(ref) {
    if (!ref || ref.charAt(0) !== '@') {
      var url = ref;
      if (buildId && url.indexOf('data/') === 0 && url.indexOf('?') < 0) {
        url += '?v=' + encodeURIComponent(buildId);
      }
      return [url];
    }
    var stripped = ref.slice(1); // "kb-m1/m/xxxx.enc"
    var slashIdx = stripped.indexOf('/');
    var shard = stripped.slice(0, slashIdx);
    var rel = stripped.slice(slashIdx + 1);
    var host = (location.hostname || '').toLowerCase();

    var ghPagesUrl = 'https://guijiyeren.github.io/' + shard + '/' + rel;
    var jsdUrl = 'https://cdn.jsdelivr.net/gh/guijiyeren/' + shard + '@main/' + rel;

    if (host === 'localhost' || host === '127.0.0.1') {
      return ['/_shards/' + shard + '/' + rel, ghPagesUrl, jsdUrl];
    }
    if (host === 'guijiyeren.github.io') {
      return [ghPagesUrl, jsdUrl];
    }
    // Custom domain (guijiyeren.com): EdgeOne domestic edge proxy (30-day cache, avoids jsDelivr >500MB 403) -> GH Pages -> jsDelivr fallback
    return ['/api/wiki/media?f=' + encodeURIComponent(shard + '/' + rel), ghPagesUrl, jsdUrl];
  }

  async function fetchDecryptedBytes(ref) {
    var urls = resolveMediaUrls(ref);
    var fetcher = Auth.fetchWithRetry || fetch;
    var lastErr = null;
    for (var i = 0; i < urls.length; i++) {
      try {
        var res = await fetcher(urls[i], {}, i === 0 ? 2 : 1, 60000);
        if (!res.ok) {
          lastErr = new Error('HTTP ' + res.status);
          continue;
        }
        var buf = await res.arrayBuffer();
        if (!buf || buf.byteLength <= 28) {
          lastErr = new Error('空密文');
          continue;
        }
        return await Auth.decryptBytes(session.cryptoKey, buf);
      } catch (e) {
        lastErr = e;
        if (e && e.name === 'OperationError' && i === urls.length - 1) throw e;
      }
    }
    throw lastErr || new Error('加密资源拉取失败');
  }

  async function fetchDecryptedJson(relPath) {
    var plain = await fetchDecryptedBytes(relPath);
    return JSON.parse(new TextDecoder().decode(plain));
  }

  async function getMediaBlobUrl(ref, mime) {
    if (blobCache.has(ref)) {
      var hit = blobCache.get(ref);
      blobCache.delete(ref);
      blobCache.set(ref, hit);
      return hit;
    }
    var plain = await fetchDecryptedBytes(ref);
    var blob = new Blob([plain], { type: mime || 'application/octet-stream' });
    var url = URL.createObjectURL(blob);
    blobCache.set(ref, url);
    while (blobCache.size > MAX_BLOB_CACHE) {
      var oldestKey = blobCache.keys().next().value;
      var oldestUrl = blobCache.get(oldestKey);
      blobCache.delete(oldestKey);
      if (oldestUrl) {
        try {
          var inDom = document.querySelector('img[src="' + oldestUrl + '"], video[src="' + oldestUrl + '"], audio[src="' + oldestUrl + '"]');
          if (!inDom) URL.revokeObjectURL(oldestUrl);
        } catch (e) {}
      }
    }
    return url;
  }

  function cleanupMediaPlayers() {
    activeHlsInstances.forEach(function (h) {
      try { h.destroy(); } catch (e) {}
    });
    activeHlsInstances = [];
    if (imgObserver) { imgObserver.disconnect(); imgObserver = null; }
    if (tocObserver) { tocObserver.disconnect(); tocObserver = null; }
  }

  // ====== 双库辅助 ======
  function getActiveSpace() {
    if (manifest && manifest.spaces && manifest.spaces[activeKb]) {
      return manifest.spaces[activeKb];
    }
    return {
      key: 'vip',
      name: '实战知识库',
      count: (manifest && manifest.count) || 0,
      homeNode: (manifest && manifest.homeNode) || VIP_HOME_NODE,
      tree: (manifest && manifest.tree) || [],
      flat: (manifest && manifest.flat) || []
    };
  }

  function syncKbSwitcherUI() {
    document.querySelectorAll('[data-kb]').forEach(function (btn) {
      var on = btn.getAttribute('data-kb') === activeKb;
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    var sp = getActiveSpace();
    document.getElementById('treeCount').textContent =
      sp.name + ' · 共 ' + sp.count + ' 页 · 已本地解密';
  }

  function switchKb(kbKey, pushUrl) {
    if (!manifest || !manifest.spaces || !manifest.spaces[kbKey]) return;
    activeKb = kbKey;
    syncKbSwitcherUI();
    var targetNode = lastNodeByKb[kbKey] || manifest.spaces[kbKey].homeNode;
    if (!targetNode && manifest.spaces[kbKey].flat && manifest.spaces[kbKey].flat.length) {
      targetNode = manifest.spaces[kbKey].flat[0].node_token;
    }
    loadPage(targetNode, '', pushUrl !== false);
  }

  document.querySelectorAll('[data-kb]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var kb = btn.getAttribute('data-kb');
      switchKb(kb, true);
      closeMobileSidebar();
    });
  });

  // ====== 启动阅读器 ======
  async function bootReader(unlockedSession) {
    session = unlockedSession;
    try {
      var metaRes = await fetch('data/build-meta.json?t=' + Date.now(), { cache: 'no-store' });
      if (metaRes.ok) {
        var meta = await metaRes.json();
        buildId = meta.buildId || '';
      }
    } catch (e) {}

    try {
      manifest = await fetchDecryptedJson('data/manifest.enc');
    } catch (e) {
      var msg = String((e && e.message) || '');
      if (e && (e.name === 'OperationError' || msg.indexOf('加密') >= 0)) {
        Auth.lockSession();
        throw new Error('密钥已变更或会话过期，请重新验证');
      }
      throw new Error('网络波动导致目录加载超时，请再点一次「立即解锁双知识库」');
    }

    nodeMap = {};
    parentMap = {};
    (manifest.flat || []).forEach(function (n) {
      nodeMap[n.node_token] = n;
      if (n.parent_node_token) parentMap[n.node_token] = n.parent_node_token;
    });

    if (manifest.spaces) {
      var fc = (manifest.spaces.free && manifest.spaces.free.count) || 0;
      var vc = (manifest.spaces.vip && manifest.spaces.vip.count) || 0;
      ['kbCntFree', 'kbCntFreeSb'].forEach(function (id) {
        var el = document.getElementById(id);
        if (el) el.textContent = fc ? ('(' + fc + ')') : '';
      });
      ['kbCntVip', 'kbCntVipSb'].forEach(function (id) {
        var el = document.getElementById(id);
        if (el) el.textContent = vc ? ('(' + vc + ')') : '';
      });
      var sl = document.getElementById('searchLongLabel');
      if (sl) sl.textContent = '🔍 搜索双库全部 ' + manifest.count + ' 页笔记、复盘与案例…';
    }

    gateEl.hidden = true;
    document.documentElement.classList.add('wk-has-session');
    appEl.hidden = false;
    appEl.classList.remove('wk-entering');
    void appEl.offsetWidth;
    appEl.classList.add('wk-entering');
    window.scrollTo(0, 0);

    var target = parseRoute();
    activeKb = target.kb;
    syncKbSwitcherUI();
    await loadPage(target.node, target.frag, false);
    // 后台静默预热双库搜索索引，让 Ctrl+K 做到秒搜
    setTimeout(function () {
      if (session && !searchIndex && !searchLoading) {
        searchLoading = fetchDecryptedJson('data/search.enc').then(function (d) {
          searchIndex = d;
          return d;
        }).catch(function () { searchLoading = null; });
      }
    }, 2000);
  }

  function parseRoute() {
    var sp = new URLSearchParams(location.search);
    var reqKb = (sp.get('kb') || '').toLowerCase();
    var p = sp.get('p') || '';
    var kb = (reqKb === 'free' || reqKb === 'vip') ? reqKb : ((manifest && manifest.defaultKb) || 'vip');

    if (p && nodeMap[p]) {
      kb = nodeMap[p].kb || kb;
    } else if (manifest && manifest.spaces && manifest.spaces[kb]) {
      p = manifest.spaces[kb].homeNode;
      if (!nodeMap[p] && manifest.spaces[kb].flat && manifest.spaces[kb].flat.length) {
        p = manifest.spaces[kb].flat[0].node_token;
      }
    } else {
      p = (manifest && manifest.homeNode) || VIP_HOME_NODE;
    }
    var frag = (location.hash || '').replace(/^#/, '');
    return { kb: kb, node: p, frag: frag };
  }

  window.addEventListener('popstate', function () {
    if (!manifest) return;
    var r = parseRoute();
    activeKb = r.kb;
    syncKbSwitcherUI();
    loadPage(r.node, r.frag, false);
  });

  // ====== 目录树渲染与筛选 ======
  var expandedSet = new Set();
  function expandAncestors(ntok) {
    var cur = parentMap[ntok];
    while (cur) {
      expandedSet.add(cur);
      cur = parentMap[cur];
    }
  }

  function renderTree(nodes, filterText) {
    var treeEl = document.getElementById('wkTree');
    var q = (filterText || '').trim().toLowerCase();

    function matchesSubtree(node) {
      if (!q) return true;
      if (node.title.toLowerCase().indexOf(q) >= 0) return true;
      return (node.children || []).some(matchesSubtree);
    }

    function buildBranch(list) {
      var ul = document.createElement('div');
      list.forEach(function (n) {
        if (!matchesSubtree(n)) return;
        var hasKids = n.children && n.children.length > 0;
        var isOpen = q ? true : expandedSet.has(n.node_token);

        var wrap = document.createElement('div');
        wrap.className = 'wk-tree-item';

        var row = document.createElement('div');
        row.className = 'wk-tree-row' + (n.node_token === activeNode ? ' is-active' : '');
        row.setAttribute('data-node', n.node_token);

        if (hasKids) {
          var exp = document.createElement('button');
          exp.type = 'button';
          exp.className = 'wk-tree-exp';
          exp.textContent = isOpen ? '▾' : '▸';
          exp.setAttribute('aria-label', '展开或折叠');
          exp.addEventListener('click', function (ev) {
            ev.stopPropagation();
            if (expandedSet.has(n.node_token)) expandedSet.delete(n.node_token);
            else expandedSet.add(n.node_token);
            renderTree(getActiveSpace().tree || [], document.getElementById('treeFilter').value);
          });
          row.appendChild(exp);
        } else {
          var sp = document.createElement('span');
          sp.className = 'wk-tree-spacer';
          row.appendChild(sp);
        }

        var lbl = document.createElement('span');
        lbl.className = 'wk-tree-label';
        lbl.textContent = n.title;
        lbl.title = n.title;
        row.appendChild(lbl);

        row.addEventListener('click', function () {
          if (hasKids && !expandedSet.has(n.node_token)) expandedSet.add(n.node_token);
          loadPage(n.node_token, '', true);
          closeMobileSidebar();
        });

        wrap.appendChild(row);

        if (hasKids) {
          var childBox = document.createElement('div');
          childBox.className = 'wk-tree-children';
          childBox.hidden = !isOpen;
          childBox.appendChild(buildBranch(n.children));
          wrap.appendChild(childBox);
        }
        ul.appendChild(wrap);
      });
      return ul;
    }

    treeEl.innerHTML = '';
    treeEl.appendChild(buildBranch(nodes));
  }

  document.getElementById('treeFilter').addEventListener('input', function (ev) {
    renderTree(getActiveSpace().tree || [], ev.target.value);
  });

  // 移动端侧栏
  var sidebarEl = document.getElementById('wkSidebar');
  var sidebarMask = document.getElementById('sidebarMask');
  function closeMobileSidebar() {
    sidebarEl.classList.remove('is-open');
    sidebarMask.classList.remove('is-open');
  }
  document.getElementById('sidebarToggle').addEventListener('click', function () {
    var open = !sidebarEl.classList.contains('is-open');
    sidebarEl.classList.toggle('is-open', open);
    sidebarMask.classList.toggle('is-open', open);
  });
  sidebarMask.addEventListener('click', closeMobileSidebar);

  // ====== 加载并渲染单页 ======
  async function loadPage(ntok, frag, pushUrl) {
    if (!ntok) return;
    var mySeq = ++loadSeq;
    cleanupMediaPlayers();
    activeNode = ntok;
    activeFrag = frag || '';
    if (nodeMap[ntok] && nodeMap[ntok].kb && nodeMap[ntok].kb !== activeKb) {
      activeKb = nodeMap[ntok].kb;
      syncKbSwitcherUI();
    }
    lastNodeByKb[activeKb] = ntok;
    expandAncestors(ntok);
    renderTree(getActiveSpace().tree || [], document.getElementById('treeFilter').value);

    if (pushUrl) {
      var nextUrl = '?kb=' + encodeURIComponent(activeKb) + '&p=' + encodeURIComponent(ntok) + (activeFrag ? '#' + encodeURIComponent(activeFrag) : '');
      history.pushState({ kb: activeKb, node: ntok, frag: activeFrag }, '', nextUrl);
    }

    var bodyEl = document.getElementById('wkDocBody');
    var titleEl = document.getElementById('wkDocTitle');
    titleEl.textContent = (nodeMap[ntok] && nodeMap[ntok].title) || '加载中…';
    bodyEl.innerHTML = '<p style="color:var(--muted)">正在本地解密内容…</p>';

    var page;
    try {
      page = await fetchDecryptedJson('data/pages/' + ntok + '.enc');
    } catch (e) {
      if (mySeq !== loadSeq) return;
      bodyEl.innerHTML = '<div style="padding:18px;border:1px solid var(--line);border-radius:12px">' +
        '<p style="color:var(--muted);margin-bottom:10px">页面加载遇到网络波动，暂未拉取成功。</p>' +
        '<button type="button" class="wk-m-btn primary" id="wkRetryPageBtn">重新加载本页</button>' +
      '</div>';
      var rbtn = document.getElementById('wkRetryPageBtn');
      if (rbtn) rbtn.addEventListener('click', function () { loadPage(ntok, activeFrag, false); });
      return;
    }
    if (mySeq !== loadSeq) return;

    activeMedia = page.media || {};
    var curSp = getActiveSpace();
    var spHome = curSp.homeNode || (activeKb === 'free' ? FREE_HOME_NODE : VIP_HOME_NODE);
    document.title = page.title + ' · ' + (page.kbName || curSp.name) + ' · 硅基野人';

    // 面包屑
    var crumbsEl = document.getElementById('wkCrumbs');
    var badgeCls = activeKb === 'vip' ? 'wk-kb-badge is-vip' : 'wk-kb-badge is-free';
    var badgeTxt = activeKb === 'vip' ? '👑 VIP 收费总仓' : '🆓 免费公开库';
    var crumbParts = [
      '<span class="' + badgeCls + '">' + badgeTxt + '</span>',
      '<a href="?kb=' + activeKb + '&p=' + spHome + '" class="wk-link-internal" data-node="' + spHome + '">首页</a>'
    ];
    (page.ancestors || []).forEach(function (a) {
      if (a.node_token === spHome) return;
      crumbParts.push('<span>/</span><a href="?kb=' + activeKb + '&p=' + a.node_token + '" class="wk-link-internal" data-node="' + a.node_token + '">' + escHtml(a.title) + '</a>');
    });
    crumbsEl.innerHTML = crumbParts.join(' ');

    titleEl.textContent = page.title;
    var mins = Math.max(1, Math.round((page.charCount || 300) / 450));
    document.getElementById('wkDocMeta').innerHTML =
      '<span>约 ' + (page.charCount || 0) + ' 字</span>' +
      '<span>预计阅读 ' + mins + ' 分钟</span>' +
      (manifest.generatedAt ? '<span>最近同步 ' + escHtml(manifest.generatedAt) + '</span>' : '');

    bodyEl.innerHTML = page.html.replace(/(<img\b[^>]*?)\ssrc=""/g, '$1 src="' + BLANK_IMG + '" data-loading="1"');

    // 子页面导航卡
    var chBox = document.getElementById('wkChildrenBox');
    if (page.children && page.children.length) {
      chBox.hidden = false;
      chBox.innerHTML = '<h3>本栏目下级页面（' + page.children.length + '）</h3><div class="wk-children-grid">' +
        page.children.map(function (c) {
          return '<a class="wk-child-pill wk-link-internal" href="?kb=' + activeKb + '&p=' + c.node_token + '" data-node="' + c.node_token + '">' + escHtml(c.title) + '</a>';
        }).join('') + '</div>';
    } else {
      chBox.hidden = true;
      chBox.innerHTML = '';
    }

    // 上下篇
    var pnEl = document.getElementById('wkPrevNext');
    var pnHtml = '';
    if (page.prev) {
      pnHtml += '<a class="wk-pn-card prev wk-link-internal" href="?kb=' + activeKb + '&p=' + page.prev.node_token + '" data-node="' + page.prev.node_token + '"><small>← 上一篇</small><b>' + escHtml(page.prev.title) + '</b></a>';
    } else {
      pnHtml += '<div></div>';
    }
    if (page.next) {
      pnHtml += '<a class="wk-pn-card next wk-link-internal" href="?kb=' + activeKb + '&p=' + page.next.node_token + '" data-node="' + page.next.node_token + '"><small>下一篇 →</small><b>' + escHtml(page.next.title) + '</b></a>';
    }
    pnEl.innerHTML = pnHtml;

    renderToc(page.toc || []);
    bindInternalLinks(document.getElementById('wkArticle'));
    bindCodeCopy(bodyEl);
    hydrateImages(bodyEl);
    hydrateMediaSlots(bodyEl);

    if (activeFrag) {
      setTimeout(function () {
        var targetEl = document.getElementById(activeFrag);
        if (targetEl) targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        else window.scrollTo(0, 0);
      }, 60);
    } else {
      window.scrollTo(0, 0);
    }
  }

  function renderToc(toc) {
    var el = document.getElementById('wkTocList');
    if (!toc.length) {
      el.innerHTML = '<div style="font-size:12px;color:var(--muted)">本页无分级标题</div>';
      return;
    }
    el.innerHTML = toc.map(function (t) {
      return '<a class="wk-toc-link lvl-' + t.level + '" href="#' + escHtml(t.id) + '" data-toc-id="' + escHtml(t.id) + '">' + escHtml(t.text) + '</a>';
    }).join('');
    el.querySelectorAll('a').forEach(function (a) {
      a.addEventListener('click', function (ev) {
        ev.preventDefault();
        var tid = a.getAttribute('data-toc-id');
        var target = document.getElementById(tid);
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });

    if ('IntersectionObserver' in window) {
      tocObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          var id = en.target.id;
          el.querySelectorAll('.wk-toc-link').forEach(function (l) {
            l.classList.toggle('is-on', l.getAttribute('data-toc-id') === id);
          });
        });
      }, { rootMargin: '-64px 0px -70% 0px' });
      toc.forEach(function (t) {
        var h = document.getElementById(t.id);
        if (h) tocObserver.observe(h);
      });
    }
  }

  function bindInternalLinks(scope) {
    scope.querySelectorAll('a.wk-link-internal').forEach(function (a) {
      a.addEventListener('click', function (ev) {
        if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
        ev.preventDefault();
        var ntok = a.getAttribute('data-node');
        var frag = a.getAttribute('data-frag') || '';
        loadPage(ntok, frag, true);
      });
    });
    scope.querySelectorAll('a.wk-file-link').forEach(function (a) {
      a.addEventListener('click', function (ev) {
        ev.preventDefault();
        var slot = a.getAttribute('data-media-slot');
        var info = activeMedia[slot];
        if (info && info.encFiles && info.encFiles.length) {
          if (info.mode === 'byte_parts') {
            triggerMergedDownload(info.encFiles, info.name, info.mime, a);
          } else {
            triggerDownload(info.encFiles[0], info.name, info.mime, a);
          }
        }
      });
    });
  }

  function bindCodeCopy(scope) {
    scope.querySelectorAll('.wk-copy-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var box = btn.closest('.wk-code-box');
        var code = box ? box.querySelector('code') : null;
        if (!code) return;
        var text = code.textContent || '';
        function showTip(msg) {
          btn.textContent = msg;
          setTimeout(function () { btn.textContent = '复制'; }, 1800);
        }
        function fallbackCopy() {
          try {
            var ta = document.createElement('textarea');
            ta.value = text;
            ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
            document.body.appendChild(ta);
            ta.focus();
            ta.select();
            var ok = document.execCommand && document.execCommand('copy');
            document.body.removeChild(ta);
            showTip(ok ? '✓ 已复制' : '复制受限');
          } catch (e) {
            showTip('复制受限');
          }
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(function () { showTip('✓ 已复制'); }).catch(fallbackCopy);
        } else {
          fallbackCopy();
        }
      });
    });
  }

  // ====== 图片懒加载解密与灯箱 ======
  function observeLazyImg(img, ref, mime) {
    async function load() {
      if (img.dataset.loaded) return;
      img.dataset.loaded = '1';
      img.removeAttribute('loading');
      try {
        img.src = await getMediaBlobUrl(ref, mime);
        img.removeAttribute('data-loading');
      } catch (e) {
        img.removeAttribute('data-loading');
        img.alt = '图片解密失败';
      }
    }
    if ('IntersectionObserver' in window) {
      if (!imgObserver) {
        imgObserver = new IntersectionObserver(function (entries) {
          entries.forEach(function (en) {
            if (!en.isIntersecting) return;
            var fn = en.target._wkLoad;
            if (fn) fn();
            imgObserver.unobserve(en.target);
          });
        }, { rootMargin: '1200px 0px' });
      }
      img._wkLoad = load;
      imgObserver.observe(img);
    } else {
      load();
    }
  }

  function hydrateImages(scope) {
    var imgs = Array.prototype.slice.call(scope.querySelectorAll('img.wk-img[data-slot]'));
    imgs.forEach(function (img, idx) {
      var slot = img.getAttribute('data-slot');
      var info = activeMedia[slot];
      if (!info || !info.enc) {
        img.removeAttribute('data-loading');
        return;
      }
      if (idx < 4) {
        img.dataset.loaded = '1';
        img.removeAttribute('loading');
        getMediaBlobUrl(info.enc, info.mime).then(function (u) {
          img.src = u;
          img.removeAttribute('data-loading');
        }).catch(function () {
          img.removeAttribute('data-loading');
          img.alt = '图片解密失败';
        });
      } else {
        observeLazyImg(img, info.enc, info.mime);
      }
    });

    scope.querySelectorAll('img.wk-zoomable').forEach(function (im) {
      im.addEventListener('click', function () {
        if (!im.src || im.getAttribute('data-loading') === '1') return;
        openLightbox(im.src, im.alt);
      });
    });
  }

  var lbMask = document.getElementById('wkLightbox');
  var lbImg = document.getElementById('lbImg');
  var lbCap = document.getElementById('lbCap');
  function openLightbox(src, cap) {
    lbImg.src = src;
    lbCap.textContent = cap || '';
    lbMask.hidden = false;
    lbMask.setAttribute('aria-hidden', 'false');
  }
  function closeLightbox() {
    lbMask.hidden = true;
    lbMask.setAttribute('aria-hidden', 'true');
  }
  document.getElementById('lbClose').addEventListener('click', closeLightbox);
  lbMask.addEventListener('click', function (ev) { if (ev.target === lbMask) closeLightbox(); });

  // ====== 音视频 / PPT / 附件 / 多维表格画册槽位渲染 ======
  function hydrateMediaSlots(scope) {
    scope.querySelectorAll('.wk-media-slot[data-slot]').forEach(function (box) {
      var slot = box.getAttribute('data-slot');
      var info = activeMedia[slot];
      if (!info) return;
      if (info.type === 'audio') renderAudioSlot(box, info);
      else if (info.type === 'pptx') renderPptxSlot(box, info);
      else if (info.type === 'video') renderVideoSlot(box, info);
      else if (info.type === 'bitable') renderBitableSlot(box, info);
      else renderFileSlot(box, info);
    });
  }

  async function triggerDownload(encPath, filename, mime, btnEl) {
    var oldTxt = btnEl ? btnEl.textContent : '';
    if (btnEl) { btnEl.disabled = true; btnEl.textContent = '解密下载中…'; }
    try {
      var url = await getMediaBlobUrl(encPath, mime);
      var a = document.createElement('a');
      a.href = url;
      a.download = filename || 'file';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } finally {
      if (btnEl) { btnEl.disabled = false; btnEl.textContent = oldTxt; }
    }
  }

  async function triggerMergedDownload(encFiles, filename, mime, btnEl) {
    var oldTxt = btnEl ? btnEl.textContent : '';
    if (btnEl) { btnEl.disabled = true; }
    try {
      var parts = [];
      for (var i = 0; i < encFiles.length; i++) {
        if (btnEl) btnEl.textContent = '解密下载中 (' + (i + 1) + '/' + encFiles.length + ')…';
        var buf = await fetchDecryptedBytes(encFiles[i]);
        parts.push(buf);
      }
      var blob = new Blob(parts, { type: mime || 'application/octet-stream' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = filename || 'file';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    } finally {
      if (btnEl) { btnEl.disabled = false; btnEl.textContent = oldTxt; }
    }
  }

  function renderAudioSlot(box, info) {
    var files = info.encFiles || [];
    var curIdx = 0;
    box.innerHTML =
      '<div class="wk-m-head">' +
        '<div class="wk-m-title">🎧 <span>' + escHtml(info.name) + '</span></div>' +
        '<div class="wk-m-actions">' +
          '<span class="wk-m-meta">' + fmtSize(info.size) + '</span>' +
          '<button type="button" class="wk-m-btn" data-spd>1.0x</button>' +
          '<button type="button" class="wk-m-btn" data-dl>下载音频</button>' +
        '</div>' +
      '</div>' +
      '<div class="wk-audio-body">' +
        '<button type="button" class="wk-m-btn primary" data-load>▶ 解密播放音频</button>' +
        '<audio controls preload="none" hidden style="width:100%"></audio>' +
      '</div>' +
      (files.length > 1 ? '<div class="wk-audio-parts"></div>' : '');

    var audioEl = box.querySelector('audio');
    var loadBtn = box.querySelector('[data-load]');
    var spdBtn = box.querySelector('[data-spd]');
    var dlBtn = box.querySelector('[data-dl]');
    var speeds = [1, 1.25, 1.5, 2];
    var spdIdx = 0;

    async function loadTrack(idx, autoplay) {
      curIdx = idx;
      loadBtn.disabled = true;
      loadBtn.textContent = '解密加载中…';
      try {
        var url = await getMediaBlobUrl(files[idx], info.mime);
        audioEl.src = url;
        audioEl.hidden = false;
        audioEl.playbackRate = speeds[spdIdx];
        loadBtn.hidden = true;
        if (autoplay) audioEl.play().catch(function () {});
      } catch (e) {
        loadBtn.disabled = false;
        loadBtn.textContent = '加载失败，重试';
      }
    }

    loadBtn.addEventListener('click', function () { loadTrack(curIdx, true); });
    spdBtn.addEventListener('click', function () {
      spdIdx = (spdIdx + 1) % speeds.length;
      spdBtn.textContent = speeds[spdIdx] + 'x';
      audioEl.playbackRate = speeds[spdIdx];
    });
    dlBtn.addEventListener('click', function () {
      var dlName = files.length > 1 ? ('part' + (curIdx + 1) + '-' + info.name) : info.name;
      triggerDownload(files[curIdx], dlName, info.mime, dlBtn);
    });
    if (files.length > 1) {
      var partsWrap = box.querySelector('.wk-audio-parts');
      files.forEach(function (_, idx) {
        var pb = document.createElement('button');
        pb.type = 'button';
        pb.className = 'wk-m-btn' + (idx === 0 ? ' primary' : '');
        pb.textContent = '第 ' + (idx + 1) + ' 段';
        pb.addEventListener('click', function () {
          partsWrap.querySelectorAll('button').forEach(function (b, k) { b.classList.toggle('primary', k === idx); });
          loadTrack(idx, true);
        });
        partsWrap.appendChild(pb);
      });
    }
  }

  function renderPptxSlot(box, info) {
    if (info.mode === 'fallback' || !(info.slides && info.slides.length)) {
      var pages = info.fallbackPages || [];
      box.innerHTML =
        '<div class="wk-m-head"><div class="wk-m-title">📊 <span>' + escHtml(info.name) + '</span></div>' +
        '<div class="wk-m-actions">' + (info.origEnc ? '<button type="button" class="wk-m-btn primary" data-dl-ppt>下载原 PPTX</button>' : '') + '</div></div>' +
        '<div class="wk-ppt-fallback">' + pages.map(function (p) {
          return '<div class="wk-ppt-fb-card"><b>第 ' + p.page + ' 页</b><div>' + p.texts.map(escHtml).join('<br>') + '</div></div>';
        }).join('') + '</div>';
      var fbBtn = box.querySelector('[data-dl-ppt]');
      if (fbBtn) fbBtn.addEventListener('click', function () { triggerDownload(info.origEnc, info.name, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', fbBtn); });
      return;
    }

    var slides = info.slides;
    var cur = 0;
    box.innerHTML =
      '<div class="wk-m-head">' +
        '<div class="wk-m-title">📊 <span>' + escHtml(info.name) + '</span></div>' +
        '<div class="wk-m-actions">' +
          '<span class="wk-m-meta">' + slides.length + ' 页</span>' +
          '<button type="button" class="wk-m-btn" data-full>⛶ 全屏演示</button>' +
          (info.origEnc ? '<button type="button" class="wk-m-btn primary" data-dl-ppt>下载原 PPTX</button>' : '') +
        '</div>' +
      '</div>' +
      '<div class="wk-ppt-stage"><img alt="幻灯片" loading="lazy"></div>' +
      '<div class="wk-ppt-bar">' +
        '<div class="wk-ppt-nav">' +
          '<button type="button" class="wk-m-btn" data-prev>‹ 上一页</button>' +
          '<span data-page>1 / ' + slides.length + '</span>' +
          '<button type="button" class="wk-m-btn" data-next>下一页 ›</button>' +
        '</div>' +
        '<span class="wk-m-meta">点击图片或按全屏可放大浏览</span>' +
      '</div>';

    var imgEl = box.querySelector('.wk-ppt-stage img');
    var pageEl = box.querySelector('[data-page]');

    async function showSlide(i) {
      cur = ((i % slides.length) + slides.length) % slides.length;
      pageEl.textContent = (cur + 1) + ' / ' + slides.length;
      try {
        imgEl.src = await getMediaBlobUrl(slides[cur], 'image/webp');
        if (cur + 1 < slides.length) getMediaBlobUrl(slides[cur + 1], 'image/webp').catch(function () {});
      } catch (e) {}
    }

    box.querySelector('[data-prev]').addEventListener('click', function () { showSlide(cur - 1); });
    box.querySelector('[data-next]').addEventListener('click', function () { showSlide(cur + 1); });
    var dlBtn = box.querySelector('[data-dl-ppt]');
    if (dlBtn) dlBtn.addEventListener('click', function () {
      triggerDownload(info.origEnc, info.name, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', dlBtn);
    });
    box.querySelector('[data-full]').addEventListener('click', function () {
      openPptFullscreen(info.name, slides, cur, showSlide);
    });
    imgEl.addEventListener('click', function () {
      openPptFullscreen(info.name, slides, cur, showSlide);
    });

    if ('IntersectionObserver' in window) {
      var ob = new IntersectionObserver(function (ens) {
        if (ens[0].isIntersecting) { showSlide(0); ob.disconnect(); }
      }, { rootMargin: '250px 0px' });
      ob.observe(box);
    } else {
      showSlide(0);
    }
  }

  // PPT 全屏模态框
  var pptModal = document.getElementById('pptModal');
  var pptModalState = null;
  function openPptFullscreen(title, slides, startIdx, syncFn) {
    pptModalState = { slides: slides, idx: startIdx, sync: syncFn };
    document.getElementById('pptModalTitle').textContent = title;
    pptModal.hidden = false;
    pptModal.setAttribute('aria-hidden', 'false');
    renderPptModalSlide();
  }
  async function renderPptModalSlide() {
    if (!pptModalState) return;
    var s = pptModalState;
    s.idx = ((s.idx % s.slides.length) + s.slides.length) % s.slides.length;
    document.getElementById('pptModalPage').textContent = (s.idx + 1) + ' / ' + s.slides.length;
    document.getElementById('pptModalImg').src = await getMediaBlobUrl(s.slides[s.idx], 'image/webp');
    if (s.sync) s.sync(s.idx);
  }
  document.getElementById('pptModalPrev').addEventListener('click', function () { if (pptModalState) { pptModalState.idx--; renderPptModalSlide(); } });
  document.getElementById('pptModalNext').addEventListener('click', function () { if (pptModalState) { pptModalState.idx++; renderPptModalSlide(); } });
  document.getElementById('pptModalClose').addEventListener('click', function () {
    pptModal.hidden = true;
    pptModal.setAttribute('aria-hidden', 'true');
    pptModalState = null;
  });

  function renderVideoSlot(box, info) {
    box.innerHTML =
      '<div class="wk-m-head">' +
        '<div class="wk-m-title">🎬 <span>' + escHtml(info.name) + '</span></div>' +
        '<div class="wk-m-actions"><span class="wk-m-meta">' + fmtSize(info.size) + (info.mode === 'hls' ? ' · 分段秒播' : '') + '</span></div>' +
      '</div>' +
      '<div class="wk-video-wrap">' +
        '<div class="wk-video-poster"><img alt="视频封面"><button type="button" class="wk-play-fab">▶ 点击播放视频</button></div>' +
        '<video controls playsinline hidden></video>' +
      '</div>';

    var posterBox = box.querySelector('.wk-video-poster');
    var posterImg = posterBox.querySelector('img');
    var playBtn = posterBox.querySelector('.wk-play-fab');
    var videoEl = box.querySelector('video');

    if (info.posterEnc) {
      observeLazyImg(posterImg, info.posterEnc, 'image/webp');
    }

    posterBox.addEventListener('click', async function () {
      playBtn.disabled = true;
      playBtn.textContent = '正在解密加载…';
      try {
        await playEncryptedVideo(info, videoEl, posterBox);
      } catch (e) {
        playBtn.disabled = false;
        playBtn.textContent = '加载失败，点此重试';
      }
    });
  }

  async function playEncryptedVideo(info, videoEl, posterBox) {
    if (info.mode === 'mp4') {
      var url = await getMediaBlobUrl(info.enc, 'video/mp4');
      if (posterBox) posterBox.hidden = true;
      videoEl.hidden = false;
      videoEl.src = url;
      videoEl.play().catch(function () {});
    } else if (winHlsAvailable()) {
      startEncryptedHls(info.playlistEnc, videoEl, posterBox);
    } else {
      throw new Error('当前浏览器不支持分段加密视频');
    }
  }

  function winHlsAvailable() {
    return typeof window.Hls !== 'undefined' && window.Hls.isSupported();
  }

  function startEncryptedHls(playlistEncRef, videoEl, posterBox) {
    function MultiOriginEncryptedLoader() {
      this.aborted = false;
    }
    MultiOriginEncryptedLoader.prototype.destroy = function () { this.aborted = true; };
    MultiOriginEncryptedLoader.prototype.abort = function () { this.aborted = true; };
    MultiOriginEncryptedLoader.prototype.load = function (context, config, callbacks) {
      var self = this;
      var t0 = performance.now();
      var rawUrl = context.url || '';
      var ref = rawUrl.indexOf(VIRTUAL_HLS_PREFIX) === 0 ? rawUrl.slice(VIRTUAL_HLS_PREFIX.length) : rawUrl;
      var wantText = context.responseType !== 'arraybuffer';
      fetchDecryptedBytes(ref).then(function (plainBuf) {
        if (self.aborted) return;
        var now = performance.now();
        var data = wantText ? new TextDecoder().decode(plainBuf) : plainBuf;
        var stats = {
          aborted: false,
          loaded: plainBuf.byteLength,
          total: plainBuf.byteLength,
          trequest: t0,
          tfirst: now,
          tload: now,
          loading: { start: t0, first: now, end: now },
          parsing: { start: now, end: now },
          buffering: { start: 0, first: 0, end: 0 }
        };
        callbacks.onSuccess({ url: rawUrl, data: data }, stats, context, null);
      }).catch(function (err) {
        if (self.aborted) return;
        callbacks.onError({ code: 500, text: (err && err.message) || '解密失败' }, context, null);
      });
    };

    var hls = new window.Hls({ loader: MultiOriginEncryptedLoader });
    activeHlsInstances.push(hls);
    hls.loadSource(VIRTUAL_HLS_PREFIX + playlistEncRef);
    hls.attachMedia(videoEl);
    hls.on(window.Hls.Events.MANIFEST_PARSED, function () {
      if (posterBox) posterBox.hidden = true;
      videoEl.hidden = false;
      videoEl.play().catch(function () {});
    });
  }

  function renderFileSlot(box, info) {
    var files = info.encFiles || [];
    box.innerHTML =
      '<div class="wk-file-body">' +
        '<div class="wk-m-title">📦 <span>' + escHtml(info.name) + '</span> <span class="wk-m-meta">(' + fmtSize(info.size) + ')</span></div>' +
        '<div class="wk-m-actions"></div>' +
      '</div>';
    var act = box.querySelector('.wk-m-actions');
    if (info.mode === 'byte_parts' && files.length > 1) {
      var mb = document.createElement('button');
      mb.type = 'button';
      mb.className = 'wk-m-btn primary';
      mb.textContent = '解密下载完整文件';
      mb.addEventListener('click', function () {
        triggerMergedDownload(files, info.name, info.mime, mb);
      });
      act.appendChild(mb);
      return;
    }
    files.forEach(function (f, idx) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'wk-m-btn primary';
      b.textContent = files.length > 1 ? ('下载分卷 ' + (idx + 1)) : '解密下载文件';
      b.addEventListener('click', function () {
        var dlName = files.length > 1 ? ('part' + (idx + 1) + '-' + info.name) : info.name;
        triggerDownload(f, dlName, info.mime, b);
      });
      act.appendChild(b);
    });
  }

  // ====== 1:1 飞书多维表格内嵌画册 ======
  function renderBitableSlot(box, info) {
    var cards = info.cards || [];
    box.innerHTML =
      '<div class="wk-bt-head">' +
        '<div class="wk-bt-title">🗂️ <span>' + escHtml(info.title || '数据画册') + '</span> <span class="wk-m-meta">共 ' + cards.length + ' 条</span></div>' +
        '<input type="search" class="wk-bt-filter" placeholder="筛选画册关键词…">' +
      '</div>' +
      '<div class="wk-bt-grid"></div>';

    var grid = box.querySelector('.wk-bt-grid');
    var filterInp = box.querySelector('.wk-bt-filter');

    function drawCards(q) {
      var kw = (q || '').trim().toLowerCase();
      grid.innerHTML = '';
      cards.forEach(function (c) {
        if (kw) {
          var hay = (c.title + ' ' + (c.tags || []).join(' ') + ' ' + (c.meta || []).map(function (m) { return m.v; }).join(' ')).toLowerCase();
          if (hay.indexOf(kw) < 0) return;
        }
        var el = document.createElement('div');
        el.className = 'wk-bt-card';

        if (c.cover && c.cover.enc) {
          var cov = document.createElement('div');
          cov.className = 'wk-bt-cover';
          var im = document.createElement('img');
          im.src = BLANK_IMG;
          im.alt = c.title || '封面';
          im.setAttribute('data-loading', '1');
          observeLazyImg(im, c.cover.enc, c.cover.mime);
          cov.addEventListener('click', function () {
            if (im.src && im.src !== BLANK_IMG) openLightbox(im.src, c.title);
          });
          cov.appendChild(im);
          el.appendChild(cov);
        }

        var body = document.createElement('div');
        body.className = 'wk-bt-body';
        var titleDiv = document.createElement('div');
        titleDiv.className = 'wk-bt-card-title';
        titleDiv.textContent = (c.order ? ('#' + c.order + ' ') : '') + (c.title || '未命名');
        body.appendChild(titleDiv);

        if ((c.tags && c.tags.length) || c.date) {
          var tagsDiv = document.createElement('div');
          tagsDiv.className = 'wk-bt-tags';
          (c.tags || []).forEach(function (tg) {
            var sp = document.createElement('span');
            sp.className = 'wk-bt-tag';
            sp.textContent = tg;
            tagsDiv.appendChild(sp);
          });
          if (c.date) {
            var dp = document.createElement('span');
            dp.className = 'wk-m-meta';
            dp.textContent = c.date;
            tagsDiv.appendChild(dp);
          }
          body.appendChild(tagsDiv);
        }

        (c.meta || []).forEach(function (m) {
          var md = document.createElement('div');
          md.className = 'wk-bt-meta';
          md.innerHTML = '<b>' + escHtml(m.k) + '：</b>' + escHtml(m.v);
          body.appendChild(md);
        });

        if (c.gallery && c.gallery.length) {
          var thWrap = document.createElement('div');
          thWrap.className = 'wk-bt-thumbs';
          c.gallery.forEach(function (g) {
            var gim = document.createElement('img');
            gim.src = BLANK_IMG;
            gim.alt = g.name || '图集';
            observeLazyImg(gim, g.enc, g.mime);
            gim.addEventListener('click', function () {
              if (gim.src && gim.src !== BLANK_IMG) openLightbox(gim.src, g.name || c.title);
            });
            thWrap.appendChild(gim);
          });
          body.appendChild(thWrap);
        }

        if (c.videos && c.videos.length) {
          var vWrap = document.createElement('div');
          vWrap.className = 'wk-bt-videos';
          c.videos.forEach(function (vd) {
            var vi = document.createElement('div');
            vi.className = 'wk-bt-vitem';
            vi.innerHTML =
              '<div class="wk-bt-vrow">' +
                '<span class="wk-bt-vname" title="' + escHtml(vd.name) + '">🎬 ' + escHtml(vd.name) + '</span>' +
                '<button type="button" class="wk-m-btn primary" data-vplay>▶ 播放</button>' +
              '</div>' +
              '<video controls playsinline hidden></video>';
            var pbtn = vi.querySelector('[data-vplay]');
            var vel = vi.querySelector('video');
            pbtn.addEventListener('click', async function () {
              if (!vel.hidden) {
                vel.pause();
                vel.hidden = true;
                pbtn.textContent = '▶ 播放';
                return;
              }
              pbtn.disabled = true;
              pbtn.textContent = '解密中…';
              try {
                await playEncryptedVideo(vd, vel, null);
                pbtn.disabled = false;
                pbtn.textContent = '收起';
              } catch (e) {
                pbtn.disabled = false;
                pbtn.textContent = '重试';
              }
            });
            vWrap.appendChild(vi);
          });
          body.appendChild(vWrap);
        }

        if (c.links && c.links.length) {
          var lWrap = document.createElement('div');
          lWrap.className = 'wk-bt-links';
          c.links.forEach(function (lk) {
            var a = document.createElement('a');
            a.className = 'wk-bt-link';
            a.href = lk.url;
            a.target = '_blank';
            a.rel = 'noopener';
            a.textContent = lk.label;
            lWrap.appendChild(a);
          });
          body.appendChild(lWrap);
        }

        el.appendChild(body);
        grid.appendChild(el);
      });
    }

    drawCards('');
    filterInp.addEventListener('input', function () { drawCards(filterInp.value); });
  }

  // ====== 全文搜索（跨免费库 + VIP 双库） ======
  var searchModal = document.getElementById('searchModal');
  var searchInput = document.getElementById('searchModalInput');
  var searchResults = document.getElementById('searchResults');
  var searchStatus = document.getElementById('searchStatus');
  var searchLoading = null;

  function runSearch() {
    if (!searchIndex) return;
    var q = searchInput.value.trim();
    if (!q) {
      searchResults.innerHTML = '';
      searchStatus.textContent = '双库共 ' + searchIndex.length + ' 页索引就绪，输入关键词秒搜';
      return;
    }
    var terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    var hits = [];
    searchIndex.forEach(function (doc) {
      var tl = doc.title.toLowerCase();
      var tx = doc.text.toLowerCase();
      var score = 0;
      for (var i = 0; i < terms.length; i++) {
        var term = terms[i];
        var inTitle = tl.indexOf(term) >= 0;
        var pos = tx.indexOf(term);
        if (!inTitle && pos < 0) return;
        score += (inTitle ? 10 : 0) + (pos >= 0 ? 2 : 0);
      }
      hits.push({ doc: doc, score: score, pos: Math.max(0, tx.indexOf(terms[0])) });
    });
    hits.sort(function (a, b) { return b.score - a.score; });
    searchStatus.textContent = '在双库中找到 ' + hits.length + ' 篇相关页面';
    searchResults.innerHTML = hits.slice(0, 40).map(function (h) {
      var start = Math.max(0, h.pos - 30);
      var snip = h.doc.text.slice(start, start + 110);
      var kbTag = h.doc.kb === 'free'
        ? '<span class="wk-sr-kb-tag is-free">免费库</span>'
        : '<span class="wk-sr-kb-tag is-vip">VIP</span>';
      return '<a class="wk-sr-item" href="?kb=' + (h.doc.kb || 'vip') + '&p=' + h.doc.t + '" data-node="' + h.doc.t + '">' +
        '<div class="wk-sr-title">' + kbTag + highlightText(h.doc.title, terms) + '</div>' +
        '<div class="wk-sr-path">' + escHtml(h.doc.path) + '</div>' +
        '<div class="wk-sr-snip">' + highlightText(snip, terms) + '…</div>' +
      '</a>';
    }).join('');
    searchResults.querySelectorAll('a').forEach(function (a) {
      a.addEventListener('click', function (ev) {
        ev.preventDefault();
        closeSearchModal();
        loadPage(a.getAttribute('data-node'), '', true);
      });
    });
  }

  async function openSearchModal() {
    searchModal.hidden = false;
    searchModal.setAttribute('aria-hidden', 'false');
    searchInput.focus();
    if (!searchIndex && session) {
      searchStatus.textContent = '正在解密加载双库全文索引…';
      try {
        if (!searchLoading) {
          searchLoading = fetchDecryptedJson('data/search.enc').then(function (d) {
            searchIndex = d;
            return d;
          });
        }
        await searchLoading;
        if (!searchIndex) {
          searchLoading = null;
          searchStatus.textContent = '索引加载遇到波动，请关闭后重新点击搜索';
          return;
        }
        runSearch();
      } catch (e) {
        searchLoading = null;
        searchStatus.textContent = '索引加载遇到波动，请关闭重试';
      }
    } else if (searchIndex) {
      runSearch();
    }
  }
  function closeSearchModal() {
    searchModal.hidden = true;
    searchModal.setAttribute('aria-hidden', 'true');
  }
  document.getElementById('searchOpenBtn').addEventListener('click', openSearchModal);
  document.getElementById('searchCloseBtn').addEventListener('click', closeSearchModal);
  searchModal.addEventListener('click', function (ev) { if (ev.target === searchModal) closeSearchModal(); });
  searchInput.addEventListener('input', runSearch);

  function highlightText(str, terms) {
    var safe = escHtml(str);
    terms.forEach(function (t) {
      if (!t) return;
      var re = new RegExp('(' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi');
      safe = safe.replace(re, '<mark>$1</mark>');
    });
    return safe;
  }

  // ====== 配套模板与交付包下载 ======
  var packsModal = document.getElementById('packsModal');
  var packsList = document.getElementById('packsList');
  var packsCache = null;

  async function openPacksModal() {
    if (!packsModal) return;
    packsModal.hidden = false;
    packsModal.setAttribute('aria-hidden', 'false');
    if (!packsCache) {
      packsList.innerHTML = '<div style="color:var(--muted);font-size:13px">正在读取清单…</div>';
      try {
        var r = await (Auth.fetchWithRetry || fetch)('data/packs.json?t=' + Date.now(), { cache: 'no-store' }, 2, 10000);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        packsCache = await r.json();
      } catch (e) {
        packsList.innerHTML = '<div style="color:#dc2626;font-size:13px">暂时无法加载清单，请刷新重试。</div>';
        return;
      }
    }
    var items = (packsCache && packsCache.packs) || [];
    if (!items.length) {
      packsList.innerHTML = '<div style="color:var(--muted);font-size:13px">暂无可下载资料包</div>';
      return;
    }
    packsList.innerHTML = items.map(function (pk, idx) {
      return '<div style="border:1px solid var(--line);border-radius:12px;padding:14px;background:var(--surface2);display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">' +
        '<div style="flex:1 1 260px;min-width:0">' +
          '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><b>📦 ' + escHtml(pk.name) + '</b><span style="font-size:11px;padding:2px 8px;border-radius:999px;background:var(--blue-soft);color:var(--blue);font-weight:700">' + escHtml(pk.plan) + '</span></div>' +
          '<div style="font-size:12.5px;color:var(--ink2);margin-top:5px">' + escHtml(pk.desc) + '</div>' +
          '<div style="font-size:11.5px;color:var(--muted);margin-top:4px">压缩包：' + escHtml(pk.filename) + '（' + fmtSize(pk.size) + '）</div>' +
        '</div>' +
        '<button type="button" class="wk-m-btn primary" data-pack-idx="' + idx + '">解密下载 →</button>' +
      '</div>';
    }).join('');
    packsList.querySelectorAll('[data-pack-idx]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var pk = items[Number(btn.getAttribute('data-pack-idx'))];
        if (pk) triggerDownload(pk.encPath, pk.filename, 'application/zip', btn);
      });
    });
  }
  function closePacksModal() {
    if (!packsModal) return;
    packsModal.hidden = true;
    packsModal.setAttribute('aria-hidden', 'true');
  }
  var openPacksBtn = document.getElementById('openPacksBtn');
  if (openPacksBtn) openPacksBtn.addEventListener('click', openPacksModal);
  var packsCloseBtn = document.getElementById('packsCloseBtn');
  if (packsCloseBtn) packsCloseBtn.addEventListener('click', closePacksModal);
  if (packsModal) packsModal.addEventListener('click', function (ev) { if (ev.target === packsModal) closePacksModal(); });

  // 字号调节 & 键盘快捷键
  document.getElementById('fontSizeBtn').addEventListener('click', function () {
    fontIdx = (fontIdx + 1) % fontSizes.length;
    document.documentElement.style.setProperty('--doc-font', fontSizes[fontIdx] + 'px');
  });

  document.addEventListener('keydown', function (ev) {
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') {
      if (session) { ev.preventDefault(); openSearchModal(); }
    } else if (ev.key === 'Escape') {
      if (!searchModal.hidden) closeSearchModal();
      if (packsModal && !packsModal.hidden) closePacksModal();
      if (!lbMask.hidden) closeLightbox();
      if (!pptModal.hidden) document.getElementById('pptModalClose').click();
    } else if (!pptModal.hidden && pptModalState) {
      if (ev.key === 'ArrowLeft') { pptModalState.idx--; renderPptModalSlide(); }
      if (ev.key === 'ArrowRight') { pptModalState.idx++; renderPptModalSlide(); }
    }
  });

  function escHtml(s) {
    return String(s || '').replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function fmtSize(num) {
    if (!num) return '';
    if (num < 1024) return num + ' B';
    if (num < 1024 * 1024) return (num / 1024).toFixed(1) + ' KB';
    return (num / 1024 / 1024).toFixed(1) + ' MB';
  }

  // ====== 启动检查与预热配置 ======
  Auth.loadAuthConfig('./').catch(function () {});
  Auth.tryRestoreSession().then(function (restored) {
    if (restored) {
      bootReader(restored).catch(function () {
        document.documentElement.classList.remove('wk-has-session');
        gateEl.hidden = false;
        appEl.hidden = true;
      });
    } else {
      document.documentElement.classList.remove('wk-has-session');
      gateEl.hidden = false;
      appEl.hidden = true;
    }
  });
})();
