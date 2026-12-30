/* 硅基野人自媒体全自动系统 · 线上旗舰版 V3.5.13-Web
 * 零服务器算力成本的浏览器原生 Canvas 2D + Web Audio 视频渲染与导出引擎：
 *   - 20 套差异化美术画风皮肤（结构/边框/底纹/投影/印章/扫描线/切角全面差异化）
 *   - 20 套逐帧动效（3D翻页/重锤砸落/打字机/激光扫描/赛博故障/相机快门/中线裂屏/双层升起/百叶窗/光圈等）
 *   - 5 套爆款卡拉 OK 逐字高亮花字皮肤
 *   - 实时预览 + 一键导出高清视频文件（优先原生 MP4，自动兼容 WebM）+ 20 首商用 BGM 混音闪避
 *   - 3:4 / 4:3 高清双比例封面导出 + 视频抽帧配图 + 画幅转换防限流微去重 + 多镜头拼接直出
 */
window.StudioRenderer = (function () {
  "use strict";

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, p) => a + (b - a) * p;
  const easeOut = (p) => 1 - Math.pow(1 - clamp(p), 3);
  const easeBack = (p) => {
    const t = clamp(p);
    const c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  };

  function getStyle(code) {
    return window.StudioConfig.STYLES.find((s) => s.code === code) || window.StudioConfig.STYLES[0];
  }
  function getMotion(code) {
    return window.StudioConfig.MOTIONS.find((m) => m.code === code) || window.StudioConfig.MOTIONS[0];
  }
  function getSubSkin(id) {
    return window.StudioConfig.SUB_SKINS.find((s) => s.id === id) || window.StudioConfig.SUB_SKINS[0];
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function wrapLines(ctx, text, maxW, maxLines = 4) {
    const chars = Array.from(String(text || ""));
    const lines = [];
    let cur = "";
    for (const ch of chars) {
      if (ch === "\n") {
        lines.push(cur);
        cur = "";
        continue;
      }
      if (ctx.measureText(cur + ch).width > maxW && cur) {
        lines.push(cur);
        cur = ch;
        if (lines.length >= maxLines) break;
      } else {
        cur += ch;
      }
    }
    if (cur && lines.length < maxLines) lines.push(cur);
    return lines;
  }

  /* ==================== 背景与 20 套强结构皮肤绘制 ==================== */
  function drawBackground(ctx, W, H, st, t) {
    ctx.save();
    ctx.fillStyle = st.bg;
    ctx.fillRect(0, 0, W, H);

    const u = Math.min(W, H) / 100;

    if (st.mode === "blueprint") {
      // 建筑工程蓝图双层方格
      ctx.strokeStyle = "rgba(147,197,253,0.16)";
      ctx.lineWidth = 1;
      const step = Math.round(u * 3.5);
      for (let x = 0; x < W; x += step) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
      for (let y = 0; y < H; y += step) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      ctx.strokeStyle = "rgba(191,219,254,0.34)";
      const big = step * 4;
      for (let x = 0; x < W; x += big) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
      for (let y = 0; y < H; y += big) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    } else if (st.mode === "brutalist") {
      // 波普圆点矩阵
      ctx.fillStyle = "rgba(9,9,11,0.14)";
      const sp = u * 4;
      for (let x = sp / 2; x < W; x += sp) {
        for (let y = sp / 2; y < H; y += sp) {
          ctx.beginPath();
          ctx.arc(x, y, Math.max(1.2, u * 0.28), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (st.mode === "inkwash") {
      // 水墨宣纸晕染 + 竖格纹
      const g1 = ctx.createRadialGradient(W * 0.15, H * 0.16, 0, W * 0.15, H * 0.16, W * 0.6);
      g1.addColorStop(0, "rgba(28,25,23,0.12)");
      g1.addColorStop(1, "transparent");
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = "rgba(120,104,84,0.14)";
      ctx.lineWidth = 1;
      for (let x = u * 8; x < W; x += u * 8) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
      }
    } else if (st.mode === "terminal" || st.mode === "vhs") {
      // CRT 扫描线
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      if (st.mode === "vhs") {
        grad.addColorStop(0, "#120524");
        grad.addColorStop(0.55, "#280c49");
        grad.addColorStop(1, "#3d1042");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W, H);
      }
      ctx.fillStyle = st.mode === "terminal" ? "rgba(34,197,94,0.08)" : "rgba(255,255,255,0.05)";
      for (let y = 0; y < H; y += 5) ctx.fillRect(0, y, W, 1.5);
    } else if (st.mode === "cyberhud") {
      // 赛博霓虹光晕 + 雷达网
      const g1 = ctx.createRadialGradient(W * 0.15, H * 0.15, 0, W * 0.15, H * 0.15, W * 0.65);
      g1.addColorStop(0, "rgba(244,63,94,0.24)");
      g1.addColorStop(1, "transparent");
      ctx.fillStyle = g1; ctx.fillRect(0, 0, W, H);
      const g2 = ctx.createRadialGradient(W * 0.85, H * 0.85, 0, W * 0.85, H * 0.85, W * 0.65);
      g2.addColorStop(0, "rgba(6,182,212,0.25)");
      g2.addColorStop(1, "transparent");
      ctx.fillStyle = g2; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = "rgba(6,182,212,0.12)";
      const sp = u * 6;
      for (let x = 0; x < W; x += sp) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
      for (let y = 0; y < H; y += sp) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    } else if (st.mode === "bauhaus") {
      ctx.fillStyle = "#1d4ed8";
      ctx.fillRect(0, 0, W * 0.032, H);
      ctx.fillStyle = "#eab308";
      ctx.fillRect(0, 0, W, H * 0.024);
    } else if (st.mode === "chalkboard") {
      const g = ctx.createRadialGradient(W * 0.5, H * 0.42, 0, W * 0.5, H * 0.42, Math.max(W, H) * 0.7);
      g.addColorStop(0, "#233c31");
      g.addColorStop(1, "#12211a");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    } else {
      // 柔和动态氛围光斑
      const cx = W * (0.2 + 0.06 * Math.sin(t * 0.8));
      const cy = H * (0.2 + 0.05 * Math.cos(t * 0.7));
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, W * 0.65);
      g.addColorStop(0, st.accent + "28");
      g.addColorStop(1, "transparent");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  }

  function drawStyledCard(ctx, x, y, w, h, st, u) {
    ctx.save();
    if (st.mode === "brutalist") {
      ctx.fillStyle = "#09090b";
      ctx.fillRect(x + u * 1.4, y + u * 1.4, w, h);
      ctx.fillStyle = st.card;
      ctx.fillRect(x, y, w, h);
      ctx.lineWidth = Math.max(3, u * 0.55);
      ctx.strokeStyle = "#09090b";
      ctx.strokeRect(x, y, w, h);
      ctx.fillStyle = "#facc15";
      ctx.fillRect(x, y, w * 0.5, u * 1.3);
      ctx.fillStyle = "#2563eb";
      ctx.fillRect(x + w * 0.5, y, w * 0.5, u * 1.3);
    } else if (st.mode === "bauhaus") {
      ctx.fillStyle = "#1d4ed8";
      ctx.fillRect(x + u * 1.2, y + u * 1.2, w, h);
      ctx.fillStyle = st.card;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = "#e11d48";
      ctx.fillRect(x, y, u * 1.5, h);
      ctx.lineWidth = Math.max(2, u * 0.35);
      ctx.strokeStyle = "#111111";
      ctx.strokeRect(x, y, w, h);
    } else if (st.mode === "cyberhud") {
      const cut = u * 2.8;
      ctx.beginPath();
      ctx.moveTo(x + cut, y);
      ctx.lineTo(x + w, y);
      ctx.lineTo(x + w, y + h - cut);
      ctx.lineTo(x + w - cut, y + h);
      ctx.lineTo(x, y + h);
      ctx.lineTo(x, y + cut);
      ctx.closePath();
      ctx.fillStyle = st.card;
      ctx.fill();
      ctx.lineWidth = Math.max(2, u * 0.28);
      ctx.strokeStyle = st.accent;
      ctx.stroke();
      ctx.fillStyle = st.accent2;
      ctx.fillRect(x, y + cut, u * 0.6, h - cut * 2);
    } else if (st.mode === "blueprint" || st.mode === "chalkboard") {
      roundRectPath(ctx, x, y, w, h, u * 1.2);
      ctx.fillStyle = st.card;
      ctx.fill();
      ctx.setLineDash([u * 1.4, u * 0.9]);
      ctx.lineWidth = Math.max(2, u * 0.3);
      ctx.strokeStyle = st.line;
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (st.mode === "inkwash") {
      ctx.shadowColor = "rgba(28,25,23,0.16)";
      ctx.shadowBlur = u * 3;
      ctx.fillStyle = st.card;
      ctx.fillRect(x, y, w, h);
      ctx.shadowBlur = 0;
      ctx.lineWidth = Math.max(2, u * 0.3);
      ctx.strokeStyle = "#44403c";
      ctx.strokeRect(x, y, w, h);
      ctx.lineWidth = 1;
      ctx.strokeRect(x + u * 0.9, y + u * 0.9, w - u * 1.8, h - u * 1.8);
    } else if (st.mode === "vhs") {
      roundRectPath(ctx, x + u * 0.6, y, w, h, u * 1.5);
      ctx.strokeStyle = "rgba(6,182,212,0.55)";
      ctx.lineWidth = u * 0.3;
      ctx.stroke();
      roundRectPath(ctx, x - u * 0.6, y, w, h, u * 1.5);
      ctx.strokeStyle = "rgba(245,158,11,0.55)";
      ctx.stroke();
      roundRectPath(ctx, x, y, w, h, u * 1.5);
      ctx.fillStyle = st.card;
      ctx.fill();
      ctx.strokeStyle = st.accent;
      ctx.stroke();
    } else {
      ctx.shadowColor = "rgba(15,23,42,0.16)";
      ctx.shadowBlur = u * 3.5;
      ctx.shadowOffsetY = u * 1.2;
      roundRectPath(ctx, x, y, w, h, u * 2.4);
      ctx.fillStyle = st.card;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.lineWidth = Math.max(1.5, u * 0.2);
      ctx.strokeStyle = st.line;
      ctx.stroke();
      // 顶部主题彩条
      const grad = ctx.createLinearGradient(x, y, x + w, y);
      grad.addColorStop(0, st.accent);
      grad.addColorStop(1, st.accent2);
      ctx.fillStyle = grad;
      roundRectPath(ctx, x + u * 2, y, w - u * 4, u * 0.75, u * 0.4);
      ctx.fill();
    }
    ctx.restore();
  }

  /* ==================== 核心逐帧绘制函数（预览 + 导出 100% 逐帧一致！） ==================== */
  function renderFrame(ctx, W, H, opts) {
    const {
      storyboard = [],
      t = 0,
      styleCode = "VS13",
      motionCode = "MC14",
      subSkinId = "gold",
      brandTitle = "硅基野人",
      customImages = [],
    } = opts;

    const st = getStyle(styleCode);
    const mt = getMotion(motionCode);
    const skin = getSubSkin(subSkinId);
    const u = Math.min(W, H) / 100;
    const isVert = H >= W;

    // 定位当前镜头
    let acc = 0;
    let scIdx = 0;
    let localT = 0;
    let totalDur = 0;
    for (let i = 0; i < storyboard.length; i++) {
      const d = Number(storyboard[i].dur) || 3.5;
      totalDur += d;
    }
    for (let i = 0; i < storyboard.length; i++) {
      const d = Number(storyboard[i].dur) || 3.5;
      if (t <= acc + d || i === storyboard.length - 1) {
        scIdx = i;
        localT = Math.max(0, t - acc);
        break;
      }
      acc += d;
    }
    const sc = storyboard[scIdx] || { kind: "opener", tag: "硅基野人", headline: brandTitle, say: "请输入口播文案开始创作", highlight: "AI", bullets: [], dur: 4 };
    const scDur = Number(sc.dur) || 3.5;
    const pIn = clamp(localT / 0.55);
    const pScene = clamp(localT / scDur);

    drawBackground(ctx, W, H, st, t);

    // 顶部进度条与频道导航
    ctx.save();
    ctx.fillStyle = st.accent;
    ctx.fillRect(0, 0, W * clamp(t / Math.max(0.1, totalDur)), u * 0.65);

    ctx.font = `800 ${Math.round(u * 2.4)}px "PingFang SC","Microsoft YaHei UI",sans-serif`;
    ctx.fillStyle = st.muted;
    ctx.textBaseline = "middle";
    ctx.fillText(`● ${brandTitle}`, W * 0.06, H * 0.055);
    const chapTxt = `${String(scIdx + 1).padStart(2, "0")} / ${String(Math.max(1, storyboard.length)).padStart(2, "0")}`;
    ctx.textAlign = "right";
    ctx.fillText(chapTxt, W * 0.94, H * 0.055);
    ctx.textAlign = "left";
    ctx.restore();

    // 卡片外框位置
    const cx = isVert ? W * 0.065 : W * 0.09;
    const cy = isVert ? H * 0.12 : H * 0.13;
    const cw = isVert ? W * 0.87 : W * 0.82;
    const ch = isVert ? H * 0.58 : H * 0.62;

    // 应用 20 套动效变换
    ctx.save();
    if (mt.fx === "flip3d") {
      const sx = lerp(0.08, 1, easeOut(pIn));
      ctx.translate(W / 2, H / 2);
      ctx.scale(sx, 1);
      ctx.translate(-W / 2, -H / 2);
    } else if (mt.fx === "push" || mt.fx === "whip") {
      const dx = (1 - easeOut(pIn)) * W * 0.36;
      ctx.translate(dx, 0);
    } else if (mt.fx === "zoom") {
      const scf = lerp(0.84, 1, easeBack(pIn));
      ctx.translate(W / 2, H / 2);
      ctx.scale(scf, scf);
      ctx.translate(-W / 2, -H / 2);
    } else if (mt.fx === "slam" && localT < 0.45) {
      const scf = lerp(1.38, 1, easeOut(localT / 0.32));
      const shake = localT > 0.25 && localT < 0.42 ? Math.sin(localT * 120) * u * 0.9 : 0;
      ctx.translate(W / 2 + shake, H / 2 + shake);
      ctx.scale(scf, scf);
      ctx.translate(-W / 2, -H / 2);
    } else if (mt.fx === "split" && pIn < 1) {
      const openW = W * easeOut(pIn);
      ctx.beginPath();
      ctx.rect((W - openW) / 2, 0, openW, H);
      ctx.clip();
    } else if (mt.fx === "iris" && pIn < 1) {
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, Math.hypot(W, H) * 0.6 * easeOut(pIn), 0, Math.PI * 2);
      ctx.clip();
    } else if (mt.fx === "blinds" && pIn < 1) {
      const bands = 6;
      const bh = H / bands;
      ctx.beginPath();
      for (let b = 0; b < bands; b++) ctx.rect(0, b * bh, W, bh * easeOut(pIn));
      ctx.clip();
    }

    drawStyledCard(ctx, cx, cy, cw, ch, st, u);

    // 可选配图（若用户传了自定义图或 AI 生成了实拍图）
    const shotImg = customImages[scIdx];
    if (shotImg && shotImg.complete && shotImg.naturalWidth > 0) {
      ctx.save();
      roundRectPath(ctx, cx + u * 2, cy + u * 2, cw - u * 4, ch - u * 4, u * 1.4);
      ctx.clip();
      const imgR = shotImg.naturalWidth / shotImg.naturalHeight;
      const boxR = (cw - u * 4) / (ch - u * 4);
      let dw = cw - u * 4, dh = ch - u * 4, ox = cx + u * 2, oy = cy + u * 2;
      const kb = 1 + pScene * 0.06;
      if (imgR > boxR) { dw = dh * imgR; ox -= (dw - (cw - u * 4)) / 2; }
      else { dh = dw / imgR; oy -= (dh - (ch - u * 4)) / 2; }
      ctx.translate(cx + cw / 2, cy + ch / 2);
      ctx.scale(kb, kb);
      ctx.drawImage(shotImg, ox - (cx + cw / 2), oy - (cy + ch / 2), dw, dh);
      ctx.fillStyle = "rgba(0,0,0,0.44)";
      ctx.fillRect(-cw / 2, -ch / 2, cw, ch);
      ctx.restore();
    }

    // 卡片内部排版（按 kind 区分开场 / 大数字 / 对比 / 步骤 / 要点 / 金句 / CTA，杜绝单调PPT！）
    const padX = cx + u * 4.5;
    const innerW = cw - u * 9;
    const inkColor = (shotImg && shotImg.complete) ? "#ffffff" : st.ink;
    const mutedColor = (shotImg && shotImg.complete) ? "rgba(255,255,255,0.82)" : st.muted;

    // 顶部角标胶囊
    const tagTxt = (st.mode === "terminal" ? ">_ " : "") + (sc.tag || `镜 ${scIdx + 1}`);
    ctx.font = `800 ${Math.round(u * 2.6)}px "PingFang SC","Microsoft YaHei UI",sans-serif`;
    const tagW = Math.min(innerW, ctx.measureText(tagTxt).width + u * 4.4);
    const tagX = cx + (cw - tagW) / 2;
    const tagY = cy + u * 4.5;
    roundRectPath(ctx, tagX, tagY, tagW, u * 5.2, st.mode === "bauhaus" || st.mode === "brutalist" ? 4 : u * 2.6);
    ctx.fillStyle = st.mode === "inkwash" ? "#b91c1c" : st.accent;
    ctx.fill();
    ctx.fillStyle = (st.mode === "brutalist" || st.mode === "chalkboard") ? "#09090b" : "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(tagTxt, cx + cw / 2, tagY + u * 2.65);

    // 标题文本（支持打字机与对冲升起动效）
    let headline = sc.headline || sc.say.slice(0, 14);
    if (mt.fx === "typewriter") {
      const n = Math.max(1, Math.round(headline.length * clamp(localT / 0.9)));
      headline = headline.slice(0, n) + (Math.floor(t * 5) % 2 === 0 && n < (sc.headline || "").length ? "▌" : "");
    }
    const titleYOffset = mt.fx === "splitrise" ? (1 - easeOut(pIn)) * u * 5 : 0;

    if (sc.kind === "number" && sc.highlight) {
      // 大数字冲击排版
      ctx.font = `900 ${Math.round(u * (isVert ? 12.5 : 11))}px "DIN Alternate","Segoe UI",sans-serif`;
      ctx.fillStyle = st.accent;
      ctx.fillText(sc.highlight, cx + cw / 2, cy + ch * 0.44 + titleYOffset);
      ctx.font = `800 ${Math.round(u * (isVert ? 5.0 : 4.6))}px "PingFang SC","Microsoft YaHei UI",sans-serif`;
      ctx.fillStyle = inkColor;
      const hLines = wrapLines(ctx, headline, innerW, 2);
      hLines.forEach((ln, idx) => ctx.fillText(ln, cx + cw / 2, cy + ch * 0.65 + idx * u * 6.5));
    } else if (sc.kind === "compare") {
      // 前后对比双栏卡
      ctx.font = `900 ${Math.round(u * 4.8)}px "PingFang SC","Microsoft YaHei UI",sans-serif`;
      ctx.fillStyle = inkColor;
      ctx.fillText(headline.slice(0, 16), cx + cw / 2, cy + ch * 0.28 + titleYOffset);

      const bw = (innerW - u * 3) / 2;
      const bh = ch * 0.42;
      const by = cy + ch * 0.40;
      const drawCol = (bx, label, txt, colAccent) => {
        roundRectPath(ctx, bx, by, bw, bh, u * 1.6);
        ctx.fillStyle = colAccent + "20";
        ctx.fill();
        ctx.strokeStyle = colAccent;
        ctx.lineWidth = Math.max(1.5, u * 0.22);
        ctx.stroke();
        ctx.font = `800 ${Math.round(u * 2.5)}px "PingFang SC",sans-serif`;
        ctx.fillStyle = colAccent;
        ctx.fillText(label, bx + bw / 2, by + u * 4.2);
        ctx.font = `700 ${Math.round(u * 3.1)}px "PingFang SC",sans-serif`;
        ctx.fillStyle = inkColor;
        wrapLines(ctx, txt, bw - u * 3, 3).forEach((ln, k) => ctx.fillText(ln, bx + bw / 2, by + u * 9.5 + k * u * 4.4));
      };
      drawCol(padX, "对比前", sc.left || "耗时低效", st.muted);
      drawCol(padX + bw + u * 3, "升级后", sc.right || "一键提效", st.accent);
    } else if (sc.kind === "steps" || sc.kind === "points") {
      // 步骤清单/要点流
      ctx.font = `900 ${Math.round(u * 5.0)}px "PingFang SC","Microsoft YaHei UI",sans-serif`;
      ctx.fillStyle = inkColor;
      ctx.fillText(headline.slice(0, 16), cx + cw / 2, cy + ch * 0.27 + titleYOffset);
      const bullets = (sc.bullets && sc.bullets.length ? sc.bullets : [sc.say]).slice(0, 3);
      ctx.textAlign = "left";
      bullets.forEach((b, k) => {
        const bp = clamp((localT - k * 0.28) / 0.4);
        const by = cy + ch * 0.40 + k * (ch * 0.165);
        ctx.save();
        ctx.globalAlpha = easeOut(bp);
        roundRectPath(ctx, padX, by, innerW, ch * 0.135, u * 1.4);
        ctx.fillStyle = st.accent + "18";
        ctx.fill();
        ctx.fillStyle = st.accent;
        roundRectPath(ctx, padX + u * 1.6, by + (ch * 0.135 - u * 4) / 2, u * 4, u * 4, u * 0.9);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.font = `800 ${Math.round(u * 2.4)}px sans-serif`;
        ctx.textAlign = "center";
        ctx.fillText(String(k + 1), padX + u * 3.6, by + ch * 0.068);
        ctx.textAlign = "left";
        ctx.fillStyle = inkColor;
        ctx.font = `700 ${Math.round(u * 3.0)}px "PingFang SC",sans-serif`;
        const line = wrapLines(ctx, b, innerW - u * 8.5, 1)[0] || b;
        ctx.fillText(line, padX + u * 7.2, by + ch * 0.068);
        ctx.restore();
      });
      ctx.textAlign = "center";
    } else {
      // 开场钩子 / 金句 / 收尾大字排版（自适应字号防溢出卡片内框）
      const hlLen = Array.from(headline).length;
      const baseScale = hlLen > 14 ? (isVert ? 5.2 : 4.8) : (hlLen > 9 ? (isVert ? 5.8 : 5.4) : (isVert ? 6.6 : 6.0));
      ctx.font = `900 ${Math.round(u * baseScale)}px "PingFang SC","Microsoft YaHei UI",sans-serif`;
      ctx.fillStyle = inkColor;
      const lines = wrapLines(ctx, headline, innerW * 0.92, 3);
      const lineStep = u * (baseScale * 1.28);
      const startY = cy + ch * 0.42 - ((lines.length - 1) * lineStep * 0.45) + titleYOffset;
      lines.forEach((ln, idx) => ctx.fillText(ln, cx + cw / 2, startY + idx * lineStep));

      // 手绘波浪装饰线
      ctx.beginPath();
      const ly = startY + lines.length * lineStep * 0.92;
      ctx.moveTo(cx + cw * 0.25, ly);
      ctx.quadraticCurveTo(cx + cw * 0.5, ly - u * 2.2, cx + cw * 0.75, ly);
      ctx.strokeStyle = st.accent;
      ctx.lineWidth = Math.max(3, u * 0.65);
      ctx.lineCap = "round";
      ctx.stroke();

      ctx.font = `600 ${Math.round(u * 3.0)}px "PingFang SC",sans-serif`;
      ctx.fillStyle = mutedColor;
      const subLines = wrapLines(ctx, sc.say, innerW * 0.88, 2);
      subLines.forEach((ln, idx) => ctx.fillText(ln, cx + cw / 2, ly + u * 5.0 + idx * u * 4.4));
    }

    // 氛围叠加特效：激光扫描 / 赛博故障 / 快门
    if (mt.fx === "scan") {
      const sy = cy + ((t * 0.45) % 1) * ch;
      const lg = ctx.createLinearGradient(0, sy - u * 3, 0, sy + u * 3);
      lg.addColorStop(0, "transparent");
      lg.addColorStop(0.5, st.accent + "88");
      lg.addColorStop(1, "transparent");
      ctx.fillStyle = lg;
      ctx.fillRect(cx, sy - u * 3, cw, u * 6);
    } else if (mt.fx === "glitch" && localT < 0.35) {
      ctx.fillStyle = "rgba(6,182,212,0.28)";
      ctx.fillRect(cx + Math.sin(t * 90) * u * 3, cy + ch * 0.3, cw, u * 2.2);
      ctx.fillStyle = "rgba(244,63,94,0.28)";
      ctx.fillRect(cx - Math.sin(t * 90) * u * 3, cy + ch * 0.62, cw, u * 2.2);
    } else if (mt.fx === "shutter" && localT < 0.28) {
      const k = 1 - localT / 0.28;
      ctx.fillStyle = "#09090b";
      ctx.fillRect(0, 0, W, H * 0.5 * k);
      ctx.fillRect(0, H - H * 0.5 * k, W, H * 0.5 * k);
    }

    ctx.restore();

    // 底部 5 套卡拉 OK 逐字高亮花字字幕
    const say = String(sc.say || "").trim();
    if (say) {
      ctx.save();
      const subFont = Math.round(u * (isVert ? 3.9 : 3.5));
      ctx.font = `900 ${subFont}px "PingFang SC","Microsoft YaHei UI",sans-serif`;
      const sLines = wrapLines(ctx, say, W * 0.86, 2);
      const lineH = subFont * 1.4;
      const boxH = sLines.length * lineH + u * 2.8;
      const boxY = isVert ? H * 0.76 : H * 0.80;
      const maxLineW = Math.max(...sLines.map((l) => ctx.measureText(l).width));
      const boxW = Math.min(W * 0.92, maxLineW + u * 5.2);

      roundRectPath(ctx, (W - boxW) / 2, boxY, boxW, boxH, u * 1.8);
      ctx.fillStyle = skin.pill;
      ctx.fill();

      // 逐字卡拉 OK 进度
      const totalChars = sLines.reduce((acc2, l) => acc2 + Array.from(l).length, 0);
      const activeCount = Math.round(totalChars * clamp(pScene * 1.08));
      let charCursor = 0;
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";

      sLines.forEach((ln, li) => {
        const chars = Array.from(ln);
        const lw = ctx.measureText(ln).width;
        let curX = (W - lw) / 2;
        const curY = boxY + u * 1.4 + li * lineH + lineH / 2;
        for (const ch of chars) {
          const isLit = charCursor < activeCount;
          if (skin.stroke !== "transparent") {
            ctx.lineWidth = Math.max(2, u * 0.45);
            ctx.strokeStyle = skin.stroke;
            ctx.strokeText(ch, curX, curY);
          }
          ctx.fillStyle = isLit ? skin.active : skin.fg;
          ctx.fillText(ch, curX, curY);
          curX += ctx.measureText(ch).width;
          charCursor++;
        }
      });
      ctx.restore();
    }
  }

  /* ==================== 双比例高清封面生成（3:4 竖封 / 4:3 横封 / 自定义） ==================== */
  function renderCoverDataUrl({ mainText = "爆款标题", subText = "副标题一句话讲清价值", tagText = "硅基野人", styleCode = "VS13", ratio = "3x4", bgImage = null }) {
    const dims = {
      "3x4": [900, 1200],
      "4x3": [1200, 900],
      "9x16": [1080, 1920],
      "16x9": [1920, 1080],
    }[ratio] || [900, 1200];
    const [W, H] = dims;
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const ctx = c.getContext("2d");
    const st = getStyle(styleCode);
    const u = Math.min(W, H) / 100;

    drawBackground(ctx, W, H, st, 0.5);

    if (bgImage && bgImage.complete && bgImage.naturalWidth > 0) {
      const ir = bgImage.naturalWidth / bgImage.naturalHeight;
      const br = W / H;
      let dw = W, dh = H, ox = 0, oy = 0;
      if (ir > br) { dw = H * ir; ox = -(dw - W) / 2; }
      else { dh = W / ir; oy = -(dh - H) / 2; }
      ctx.drawImage(bgImage, ox, oy, dw, dh);
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, "rgba(0,0,0,0.28)");
      grad.addColorStop(1, "rgba(0,0,0,0.78)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
    } else {
      drawStyledCard(ctx, W * 0.08, H * 0.10, W * 0.84, H * 0.80, st, u);
    }

    const fg = bgImage ? "#ffffff" : st.ink;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // 标签
    if (tagText) {
      ctx.font = `800 ${Math.round(u * 3.4)}px "PingFang SC",sans-serif`;
      const tw = ctx.measureText(tagText).width + u * 6;
      roundRectPath(ctx, (W - tw) / 2, H * 0.22, tw, u * 6.8, u * 3.4);
      ctx.fillStyle = st.accent;
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.fillText(tagText, W / 2, H * 0.22 + u * 3.45);
    }

    // 主大字
    ctx.font = `900 ${Math.round(u * 10.5)}px "PingFang SC","Microsoft YaHei UI",sans-serif`;
    const mLines = wrapLines(ctx, mainText, W * 0.74, 3);
    const startY = H * 0.50 - ((mLines.length - 1) * u * 6.5);
    mLines.forEach((ln, i) => {
      if (bgImage) {
        ctx.lineWidth = u * 1.1;
        ctx.strokeStyle = "rgba(0,0,0,0.7)";
        ctx.strokeText(ln, W / 2, startY + i * u * 13);
      }
      ctx.fillStyle = i === mLines.length - 1 ? st.accent : fg;
      ctx.fillText(ln, W / 2, startY + i * u * 13);
    });

    // 副标题
    if (subText) {
      ctx.font = `700 ${Math.round(u * 4.2)}px "PingFang SC",sans-serif`;
      ctx.fillStyle = bgImage ? "#f8fafc" : st.muted;
      wrapLines(ctx, subText, W * 0.72, 2).forEach((ln, i) => {
        ctx.fillText(ln, W / 2, H * 0.76 + i * u * 5.8);
      });
    }

    return c.toDataURL("image/png");
  }

  /* ==================== 浏览器原生真视频导出（MP4 优先，WebM 兜底，含真实 BGM + 可选配音混音！） ==================== */
  function pickSupportedMime() {
    const cands = [
      "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
      "video/mp4",
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm",
    ];
    for (const m of cands) {
      if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m)) return m;
    }
    return "";
  }

  async function exportAnimationVideo({
    storyboard = [],
    styleCode = "VS13",
    motionCode = "MC14",
    subSkinId = "gold",
    bgmId = "kb-01",
    aspect = "9x16",
    quality = "480p",
    brandTitle = "硅基野人",
    customImages = [],
    voiceBlobs = [],
    onProgress = () => {},
    signal = null,
  }) {
    if (!storyboard.length) throw new Error("请先填写口播文案再导出视频");
    const mimeType = pickSupportedMime();
    if (!mimeType) throw new Error("当前浏览器不支持直接录像导出，请使用最新版 Chrome / Edge / Safari 浏览器");

    const dims = {
      "9x16:480p": [480, 854],
      "9x16:720p": [720, 1280],
      "9x16:1080p": [1080, 1920],
      "16x9:480p": [854, 480],
      "16x9:720p": [1280, 720],
      "16x9:1080p": [1920, 1080],
    }[`${aspect}:${quality}`] || [720, 1280];
    const [W, H] = dims;

    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    const totalDur = storyboard.reduce((s, x) => s + (Number(x.dur) || 3.5), 0);

    // 音频混合器（BGM 闪避 + 可选配音轨）
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const actx = new AudioCtx();
    const dest = actx.createMediaStreamDestination();
    const bgmSources = [];

    const bgmObj = window.StudioConfig.BGMS.find((b) => b.id === bgmId);
    if (bgmObj && bgmObj.audio) {
      try {
        const res = await fetch(bgmObj.audio);
        if (res.ok) {
          const arrBuf = await res.arrayBuffer();
          const audioBuf = await actx.decodeAudioData(arrBuf);
          const src = actx.createBufferSource();
          src.buffer = audioBuf;
          src.loop = true;
          const gain = actx.createGain();
          gain.gain.value = voiceBlobs.some(Boolean) ? 0.18 : 0.42;
          src.connect(gain);
          gain.connect(dest);
          src.start(0);
          bgmSources.push(src);
        }
      } catch {}
    }

    // 若有用户自带 TTS 合成的配音片段，精确按每镜起始时间排入混音轨
    if (voiceBlobs.some(Boolean)) {
      let cursor = 0;
      for (let i = 0; i < storyboard.length; i++) {
        const vb = voiceBlobs[i];
        const dur = Number(storyboard[i].dur) || 3.5;
        if (vb) {
          try {
            const ab = await vb.arrayBuffer();
            const buf = await actx.decodeAudioData(ab);
            const s = actx.createBufferSource();
            s.buffer = buf;
            const g = actx.createGain();
            g.gain.value = 1.0;
            s.connect(g);
            g.connect(dest);
            s.start(actx.currentTime + cursor + 0.05);
            bgmSources.push(s);
          } catch {}
        }
        cursor += dur;
      }
    }

    const vStream = canvas.captureStream(30);
    const tracks = [...vStream.getVideoTracks(), ...dest.stream.getAudioTracks()];
    const mixed = new MediaStream(tracks);
    const chunks = [];
    const rec = new MediaRecorder(mixed, {
      mimeType,
      videoBitsPerSecond: quality === "1080p" ? 6000000 : (quality === "720p" ? 3200000 : 1800000),
    });
    rec.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunks.push(e.data); };

    const donePromise = new Promise((resolve, reject) => {
      rec.onstop = () => {
        bgmSources.forEach((s) => { try { s.stop(); } catch {} });
        actx.close().catch(() => {});
        const blob = new Blob(chunks, { type: mimeType.split(";")[0] });
        resolve({ blob, mime: mimeType.split(";")[0], ext: mimeType.includes("mp4") ? "mp4" : "webm", duration: totalDur, width: W, height: H });
      };
      rec.onerror = (e) => reject(new Error("录制编码中断：" + (e?.error?.message || "未知错误")));
    });

    rec.start(250);
    const t0 = performance.now();

    return await new Promise((resolve, reject) => {
      let stopped = false;
      const finish = (cancelled = false) => {
        if (stopped) return;
        stopped = true;
        if (rec.state !== "inactive") rec.stop();
        if (cancelled) reject(new Error("已取消导出"));
        else donePromise.then(resolve, reject);
      };
      if (signal) signal.addEventListener("abort", () => finish(true), { once: true });

      function tick() {
        if (stopped) return;
        const elapsed = (performance.now() - t0) / 1000;
        if (elapsed >= totalDur) {
          renderFrame(ctx, W, H, { storyboard, t: totalDur, styleCode, motionCode, subSkinId, brandTitle, customImages });
          onProgress(100, "编码封装完成…");
          finish(false);
          return;
        }
        renderFrame(ctx, W, H, { storyboard, t: elapsed, styleCode, motionCode, subSkinId, brandTitle, customImages });
        onProgress(Math.min(99, Math.round((elapsed / totalDur) * 100)), `正在逐帧合成 ${elapsed.toFixed(1)}s / ${totalDur.toFixed(1)}s`);
        requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    });
  }

  /* ==================== 多段视频拼接 / 转画幅与防限流微去重 ==================== */
  async function concatOrTransformVideos({ filesOrUrls = [], aspect = "9x16", antiDup = false, subtitles = [], bgmId = "", onProgress = () => {} }) {
    if (!filesOrUrls.length) throw new Error("请至少选择 1 段视频");
    const mimeType = pickSupportedMime();
    if (!mimeType) throw new Error("当前浏览器不支持视频重编码导出");

    const [W, H] = aspect === "16x9" ? [1280, 720] : [720, 1280];
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const actx = new AudioCtx();
    const dest = actx.createMediaStreamDestination();

    const vStream = canvas.captureStream(30);
    const mixed = new MediaStream([...vStream.getVideoTracks(), ...dest.stream.getAudioTracks()]);
    const chunks = [];
    const rec = new MediaRecorder(mixed, { mimeType, videoBitsPerSecond: 4200000 });
    rec.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunks.push(e.data); };

    const doneP = new Promise((resolve) => {
      rec.onstop = () => {
        actx.close().catch(() => {});
        resolve({ blob: new Blob(chunks, { type: mimeType.split(";")[0] }), mime: mimeType.split(";")[0], ext: mimeType.includes("mp4") ? "mp4" : "webm" });
      };
    });

    rec.start(250);

    for (let i = 0; i < filesOrUrls.length; i++) {
      const item = filesOrUrls[i];
      const url = typeof item === "string" ? item : URL.createObjectURL(item);
      const vid = document.createElement("video");
      vid.crossOrigin = "anonymous";
      vid.src = url;
      vid.playsInline = true;
      await new Promise((res, rej) => {
        vid.onloadedmetadata = res;
        vid.onerror = () => rej(new Error(`第 ${i + 1} 段视频加载失败（跨域或格式不兼容）`));
      });
      try {
        const srcNode = actx.createMediaElementSource(vid);
        srcNode.connect(dest);
      } catch {}

      await vid.play();
      const subTxt = subtitles[i] || "";

      await new Promise((res) => {
        function drawLoop() {
          if (vid.ended || vid.paused) { res(); return; }
          // 虚化铺底 + 居中主画面（防黑边）
          ctx.fillStyle = "#09090b";
          ctx.fillRect(0, 0, W, H);
          const vr = vid.videoWidth / Math.max(1, vid.videoHeight);
          const cr = W / H;
          const zoom = antiDup ? 1.03 : 1.0;

          ctx.save();
          ctx.filter = antiDup ? "blur(18px) brightness(0.45) contrast(1.04)" : "blur(18px) brightness(0.45)";
          let bw = W, bh = H;
          if (vr > cr) { bw = H * vr; } else { bh = W / vr; }
          ctx.drawImage(vid, (W - bw) / 2, (H - bh) / 2, bw, bh);
          ctx.restore();

          ctx.save();
          if (antiDup) ctx.filter = "contrast(1.03) saturate(1.04)";
          let dw = W, dh = H;
          if (vr > cr) { dh = W / vr; } else { dw = H * vr; }
          dw *= zoom; dh *= zoom;
          ctx.drawImage(vid, (W - dw) / 2, (H - dh) / 2, dw, dh);
          ctx.restore();

          if (subTxt) {
            const u = Math.min(W, H) / 100;
            ctx.font = `900 ${Math.round(u * 4.2)}px "PingFang SC",sans-serif`;
            ctx.textAlign = "center";
            ctx.lineWidth = u * 0.6;
            ctx.strokeStyle = "#000";
            ctx.strokeText(subTxt.slice(0, 22), W / 2, H * 0.85);
            ctx.fillStyle = "#facc15";
            ctx.fillText(subTxt.slice(0, 22), W / 2, H * 0.85);
          }

          const pct = Math.round(((i + (vid.currentTime / Math.max(0.1, vid.duration))) / filesOrUrls.length) * 100);
          onProgress(Math.min(99, pct), `正在拼接处理第 ${i + 1}/${filesOrUrls.length} 段…`);
          requestAnimationFrame(drawLoop);
        }
        requestAnimationFrame(drawLoop);
      });
      if (typeof item !== "string") URL.revokeObjectURL(url);
    }

    onProgress(100, "视频封装完成！");
    rec.stop();
    return await doneP;
  }

  /* ==================== 从视频或分镜自动抽取 4 张高清图文配图（给「一鱼多吃」用） ==================== */
  async function extractFourFrames(work) {
    // 1. 优先从真实视频 Blob 抽 4 帧
    if (work.videoBlob instanceof Blob && work.videoBlob.size > 5000) {
      try {
        const url = URL.createObjectURL(work.videoBlob);
        const vid = document.createElement("video");
        vid.src = url;
        vid.muted = true;
        await new Promise((res, rej) => { vid.onloadedmetadata = res; vid.onerror = rej; });
        const dur = Math.max(1, vid.duration || 4);
        const c = document.createElement("canvas");
        c.width = vid.videoWidth || 720;
        c.height = vid.videoHeight || 1280;
        const ctx = c.getContext("2d");
        const imgs = [];
        for (const ratio of [0.12, 0.36, 0.62, 0.86]) {
          vid.currentTime = Math.min(dur - 0.1, dur * ratio);
          await new Promise((res) => { vid.onseeked = res; setTimeout(res, 600); });
          ctx.drawImage(vid, 0, 0, c.width, c.height);
          imgs.push(c.toDataURL("image/jpeg", 0.86));
        }
        URL.revokeObjectURL(url);
        if (imgs.length === 4) return imgs;
      } catch {}
    }
    // 2. 从分镜画面实时高精度渲染 4 张 3:4 爆款配图
    const sb = Array.isArray(work.storyboard) && work.storyboard.length
      ? work.storyboard
      : window.StudioConfig.scriptToStoryboard(work.title, work.script, work.track || "edu");
    const total = sb.reduce((s, x) => s + (Number(x.dur) || 3.5), 0);
    const c = document.createElement("canvas");
    c.width = 720;
    c.height = 960;
    const ctx = c.getContext("2d");
    const out = [];
    for (const r of [0.08, 0.34, 0.62, 0.88]) {
      renderFrame(ctx, 720, 960, {
        storyboard: sb,
        t: total * r,
        styleCode: work.styleCode || "VS13",
        motionCode: work.motionCode || "MC14",
        subSkinId: work.subSkin || "gold",
        brandTitle: "硅基野人",
      });
      out.push(c.toDataURL("image/jpeg", 0.88));
    }
    return out;
  }

  return {
    renderFrame,
    renderCoverDataUrl,
    exportAnimationVideo,
    concatOrTransformVideos,
    extractFourFrames,
  };
})();
