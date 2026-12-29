/* EdgeOne Pages Edge Function: /api/studio/update
 * 桌面软件实时检查更新清单接口：优先读取老板在官网后台保存的最新版信息，未配置时回退默认清单。
 */

import { getStore } from "@edgeone/pages-blob";

const FALLBACK_MANIFEST = {
  version: "3.5.5",
  latestVersion: "3.5.5",
  minVersion: "1.0.0",
  notes: "V3.5.5：爆款选题支持访客试看前 3 行（12 条），手机号 1 步免费注册即解锁全库、我的导入、1-2-3-4 步出片与 8 款本地工具无限次导出。",
  downloadUrl: "",
  updaterFeedUrl: "",
  sha256: "",
  announcement: "",
  updatedAt: "2026-12-24",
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

let _cachedBlobKv = null;
function resolveBlobKvFallback() {
  if (_cachedBlobKv) return _cachedBlobKv;
  try {
    const store = getStore({ name: "studio-kv", consistency: "strong" });
    const MAX_CONCURRENCY = 3;
    const MAX_QUEUE = 120;
    const OP_TIMEOUT_MS = 8000;
    const NON_RETRY_CODES = new Set(["QUOTA_EXCEEDED", "INVALID_KEY", "INVALID_STORE_NAME", "MISSING_ENVIRONMENT", "CREDENTIAL_ERROR", "MISSING_PROJECT_ID"]);
    let active = 0;
    const queue = [];
    const runLimited = (fn) => new Promise((resolve, reject) => {
      if (queue.length >= MAX_QUEUE) return reject(new Error("blob_queue_full"));
      const exec = () => {
        active++;
        let tm;
        const raced = Promise.race([
          Promise.resolve().then(fn),
          new Promise((_, rej) => { tm = setTimeout(() => rej(new Error("blob_op_timeout")), OP_TIMEOUT_MS); }),
        ]);
        raced
          .then(resolve, reject)
          .finally(() => {
            clearTimeout(tm);
            active--;
            if (queue.length > 0 && active < MAX_CONCURRENCY) {
              const next = queue.shift();
              next();
            }
          });
      };
      if (active < MAX_CONCURRENCY) exec();
      else queue.push(exec);
    });
    const retryRead = async (fn) => {
      try {
        return await runLimited(fn);
      } catch (e) {
        const sc = Number(e?.statusCode || 0);
        if (NON_RETRY_CODES.has(String(e?.code || "")) || (sc >= 400 && sc < 500 && sc !== 429 && sc !== 408)) throw e;
        await new Promise((r) => setTimeout(r, 250 + Math.floor(Math.random() * 150)));
        return await runLimited(fn);
      }
    };
    _cachedBlobKv = {
      async get(key) {
        return await retryRead(() => store.get(String(key), { type: "text", consistency: "strong" }));
      },
      async put(key, val) {
        await runLimited(() => store.set(String(key), String(val), { cacheControl: "no-store" }));
      },
      async delete(key) {
        await runLimited(() => store.delete(String(key)));
      },
      async list(opts = {}) {
        const res = await retryRead(() => store.list({
          prefix: opts.prefix || "",
          limit: opts.limit || 200,
          cursor: opts.cursor || undefined,
          paginate: false,
          consistency: "strong",
        }));
        const blobs = Array.isArray(res?.blobs) ? res.blobs : [];
        return {
          keys: blobs.map((b) => ({ name: b.key, key: b.key })),
          cursor: res?.cursor || "",
          list_complete: !res?.cursor,
        };
      },
    };
    return _cachedBlobKv;
  } catch {
    return null;
  }
}

function resolveStudioKv(env) {
  for (const name of ["STUDIO_KV", "WIKI_KV"]) {
    if (env && env[name] && typeof env[name].get === "function") return env[name];
    if (typeof globalThis !== "undefined" && globalThis[name] && typeof globalThis[name].get === "function") return globalThis[name];
  }
  try { if (typeof STUDIO_KV !== "undefined" && STUDIO_KV && typeof STUDIO_KV.get === "function") return STUDIO_KV; } catch {}
  try { if (typeof WIKI_KV !== "undefined" && WIKI_KV && typeof WIKI_KV.get === "function") return WIKI_KV; } catch {}
  return resolveBlobKvFallback();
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
    updaterFeedUrl: String(m.updaterFeedUrl || ""),
    sha256: String(m.sha256 || ""),
    announcement: String(m.announcement || ""),
    updatedAt: String(m.updatedAt || ""),
  });
}
