/* EdgeOne Pages Edge Function: /api/wiki/media?f=kb-m1/m/xxxx.enc
 * 仅代理白名单分片仓库中的 AES-256-GCM 加密媒体块（.enc），启用 EdgeOne 边缘长缓存以保障国内秒开。
 * 绝不暴露任何明文或密钥；所有内容均在访客浏览器本地解密。
 */
const ALLOWED_RE = /^(kb-m[1-9]\d{0,2})\/(m\/[a-zA-Z0-9_./-]+\.enc)$/;
const UPSTREAM_TIMEOUT_MS = 15000;

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const f = (url.searchParams.get("f") || "").trim();
  const m = ALLOWED_RE.exec(f);
  if (!m || f.includes("..")) {
    return new Response("Invalid media path", {
      status: 400,
      headers: { "Cache-Control": "no-store" }
    });
  }
  const shard = m[1];
  const rel = m[2];

  // 优先 GitHub Pages 与 raw.githubusercontent（避开 jsDelivr 超 500MB 分片 403 限流），jsDelivr 仅作末位兜底
  const upstreams = [
    `https://guijiyeren.github.io/${shard}/${rel}`,
    `https://raw.githubusercontent.com/guijiyeren/${shard}/main/${rel}`,
    `https://cdn.jsdelivr.net/gh/guijiyeren/${shard}@main/${rel}`
  ];

  let sawUpstreamError = false;

  for (const target of upstreams) {
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const tid = ctrl ? setTimeout(() => ctrl.abort(), UPSTREAM_TIMEOUT_MS) : null;
    try {
      const resp = await fetch(target, {
        headers: { "User-Agent": "guijiyeren-edge-proxy/1.1" },
        signal: ctrl ? ctrl.signal : undefined
      });
      if (tid) clearTimeout(tid);
      if (resp.ok) {
        const ct = (resp.headers.get("content-type") || "").toLowerCase();
        const clRaw = resp.headers.get("content-length");
        const clNum = clRaw !== null ? Number(clRaw) : NaN;
        // 拒绝上游错误 HTML 页或过短畸形体，防止错误内容进入 30 天缓存
        if (ct.includes("text/html") || (!Number.isNaN(clNum) && clNum <= 28)) {
          sawUpstreamError = true;
          continue;
        }
        const headers = new Headers();
        headers.set("Content-Type", "application/octet-stream");
        headers.set("Cache-Control", "public, max-age=2592000, immutable");
        headers.set("Pages-Cache-Control", "s-maxage=2592000");
        headers.set("Access-Control-Allow-Origin", "*");
        if (clRaw) headers.set("Content-Length", clRaw);
        return new Response(resp.body, { status: 200, headers });
      }
      if (resp.status >= 500 || resp.status === 403 || resp.status === 429) {
        sawUpstreamError = true;
      }
    } catch (_) {
      if (tid) clearTimeout(tid);
      sawUpstreamError = true;
    }
  }

  return new Response(sawUpstreamError ? "Upstream media error" : "Media not found", {
    status: sawUpstreamError ? 502 : 404,
    headers: { "Cache-Control": "no-store", "Pages-Cache-Control": "no-store" }
  });
}
