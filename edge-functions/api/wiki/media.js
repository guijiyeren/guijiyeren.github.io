/* EdgeOne Pages Edge Function: /api/wiki/media?f=kb-m1/m/xxxx.enc
 * 仅代理白名单分片仓库中的 AES-256-GCM 加密媒体块（.enc），启用 EdgeOne 边缘长缓存以保障国内秒开。
 * 绝不暴露任何明文或密钥；所有内容均在访客浏览器本地解密。
 */
const ALLOWED_RE = /^(kb-m\d+)\/(m\/[a-zA-Z0-9_./-]+\.enc)$/;

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const f = (url.searchParams.get("f") || "").trim();
  const m = ALLOWED_RE.exec(f);
  if (!m || f.includes("..")) {
    return new Response("Invalid media path", { status: 400 });
  }
  const shard = m[1];
  const rel = m[2];

  const upstreams = [
    `https://guijiyeren.github.io/${shard}/${rel}`,
    `https://cdn.jsdelivr.net/gh/guijiyeren/${shard}@main/${rel}`,
    `https://raw.githubusercontent.com/guijiyeren/${shard}/main/${rel}`
  ];

  for (const target of upstreams) {
    try {
      const resp = await fetch(target, {
        headers: { "User-Agent": "guijiyeren-edge-proxy/1.0" }
      });
      if (resp.ok) {
        const headers = new Headers();
        headers.set("Content-Type", "application/octet-stream");
        headers.set("Cache-Control", "public, max-age=2592000, immutable");
        headers.set("Pages-Cache-Control", "s-maxage=2592000");
        headers.set("Access-Control-Allow-Origin", "*");
        const cl = resp.headers.get("content-length");
        if (cl) headers.set("Content-Length", cl);
        return new Response(resp.body, { status: 200, headers });
      }
    } catch (_) {}
  }

  return new Response("Media not found", {
    status: 404,
    headers: { "Cache-Control": "no-store" }
  });
}
