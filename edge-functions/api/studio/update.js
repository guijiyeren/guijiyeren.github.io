/* EdgeOne Pages Edge Function: /api/studio/update
 * 桌面软件实时检查更新清单接口：优先读取老板在官网后台保存的最新版信息，未配置时回退默认清单。
 */

const FALLBACK_MANIFEST = {
  version: "3.5.1",
  latestVersion: "3.5.1",
  minVersion: "1.0.0",
  notes: "V3.5.1：加固收银台自动续费与两阶段入账一致性，修复暗色模式文字可读性与后台手机排版，付款后通常数秒内自动到账。",
  downloadUrl: "",
  sha256: "",
  announcement: "",
  updatedAt: "2026-12-23",
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function resolveStudioKv(env) {
  for (const name of ["STUDIO_KV", "WIKI_KV"]) {
    if (env && env[name] && typeof env[name].get === "function") return env[name];
    if (typeof globalThis !== "undefined" && globalThis[name] && typeof globalThis[name].get === "function") return globalThis[name];
  }
  try { if (typeof STUDIO_KV !== "undefined" && STUDIO_KV && typeof STUDIO_KV.get === "function") return STUDIO_KV; } catch {}
  try { if (typeof WIKI_KV !== "undefined" && WIKI_KV && typeof WIKI_KV.get === "function") return WIKI_KV; } catch {}
  return null;
}

export async function onRequestGet(context) {
  const { env } = context;
  const kv = resolveStudioKv(env);
  let stored = null;
  if (kv) {
    try {
      const raw = await kv.get("studio_cfg_upd");
      if (raw) stored = JSON.parse(raw);
    } catch {
      return json({ ok: false, error: "更新清单读取暂忙，请稍后重试" }, 503);
    }
  }
  const m = stored && typeof stored === "object" && stored.version ? stored : FALLBACK_MANIFEST;
  return json({
    version: String(m.version || FALLBACK_MANIFEST.version),
    latestVersion: String(m.version || FALLBACK_MANIFEST.version),
    minVersion: String(m.minVersion || "1.0.0"),
    notes: String(m.notes || ""),
    downloadUrl: String(m.downloadUrl || ""),
    sha256: String(m.sha256 || ""),
    announcement: String(m.announcement || ""),
    updatedAt: String(m.updatedAt || ""),
  });
}
