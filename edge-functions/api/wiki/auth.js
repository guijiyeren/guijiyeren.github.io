/* EdgeOne Pages Edge Function: /api/wiki/auth
 * 环境变量未配置时返回 { fallback: "envelope" }，前端无缝降级到本地 WebCrypto 解密 auth.json。
 * 环境变量（在 EdgeOne 控制台设置，切勿写进仓库）：
 *   WIKI_DEK_B64   - 与本地 .secrets/wiki_master.key 一致的 Base64 主密钥
 *   WIKI_PASSCODE  - 可选，覆盖口令；设为 DISABLED 则停用口令仅允许授权码
 *   WIKI_KV        - 可选，绑定 EdgeOne KV 命名空间，用于验证在线售卖的动态授权码
 */
import { getStore } from "@edgeone/pages-blob";

let _cachedBlobKv = null;
function resolveStudioKv(env) {
  for (const name of ["STUDIO_KV", "WIKI_KV"]) {
    if (env && env[name] && typeof env[name].get === "function") return env[name];
    if (typeof globalThis !== "undefined" && globalThis[name] && typeof globalThis[name].get === "function") return globalThis[name];
  }
  try { if (typeof STUDIO_KV !== "undefined" && STUDIO_KV && typeof STUDIO_KV.get === "function") return STUDIO_KV; } catch {}
  try { if (typeof WIKI_KV !== "undefined" && WIKI_KV && typeof WIKI_KV.get === "function") return WIKI_KV; } catch {}
  if (_cachedBlobKv) return _cachedBlobKv;
  try {
    const store = getStore({ name: "studio-kv", consistency: "strong" });
    _cachedBlobKv = {
      async get(key) { return await store.get(String(key), { type: "text", consistency: "strong" }); },
    };
    return _cachedBlobKv;
  } catch {
    return null;
  }
}

async function kvGetObjSafe(kv, key) {
  try {
    const raw = await kv.get(key);
    if (raw === null || raw === undefined) return { ok: true, found: false, value: null };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return { ok: false, error: "corrupt" };
    return { ok: true, found: true, value: parsed };
  } catch {
    return { ok: false, error: "unavailable" };
  }
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

function safeEqual(a, b) {
  const sa = String(a || "");
  const sb = String(b || "");
  if (!sa || !sb || sa.length !== sb.length) return false;
  let diff = 0;
  for (let i = 0; i < sa.length; i++) diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  return diff === 0;
}

async function hmacHex(secret, msg) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
  return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, "0")).join("").toUpperCase();
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const dekB64 = env && env.WIKI_DEK_B64;
  if (!dekB64) {
    return json({ fallback: "envelope" });
  }

  let body;
  try {
    body = await request.json();
  } catch (e) {
    return json({ ok: false, error: "请求格式无效" }, 400);
  }

  const type = String(body.type || "");
  const cred = String(body.credential || "").trim();
  if (!cred) {
    return json({ ok: false, error: "请输入口令或授权码" }, 400);
  }

  if (type === "passcode") {
    const serverPass = env.WIKI_PASSCODE;
    if (!serverPass) return json({ fallback: "envelope" });
    if (serverPass === "DISABLED") {
      return json({ ok: false, error: "公开口令已停用，请使用正式授权码登录" }, 403);
    }
    if (cred === serverPass) {
      return json({ ok: true, dek: dekB64, plan: "full", label: "口令访问" });
    }
    return json({ ok: false, error: "访问密码不正确" }, 401);
  }

  if (type === "license") {
    const norm = cred.toUpperCase();
    if (env.WIKI_KV) {
      const raw = await env.WIKI_KV.get("lic:" + norm);
      if (raw) {
        try {
          const lic = JSON.parse(raw);
          if (lic.status !== "active") {
            return json({ ok: false, error: "该授权码已停用" }, 403);
          }
          if (lic.expiresAt && Date.parse(lic.expiresAt) < Date.now()) {
            return json({ ok: false, error: "该授权码已过期，请续费" }, 403);
          }
          return json({ ok: true, dek: dekB64, plan: lic.plan || "wiki-full", label: lic.label || "正式授权" });
        } catch (e) {
          return json({ ok: false, error: "授权记录损坏，请联系客服" }, 500);
        }
      }
    }

    // Studio 签发的可撤销授权码（GJS2-...）：严格强制 KV 实时核验（绝不回退无状态放行！）
    if (norm.startsWith("GJS2-") && env.WIKI_ADMIN_TOKEN) {
      const parts = norm.split("-");
      if (parts.length === 4 && /^\d{8}$/.test(parts[1]) && /^[A-Z0-9]{6}$/.test(parts[2]) && /^[A-F0-9]{10}$/.test(parts[3])) {
        const expected = (await hmacHex(env.WIKI_ADMIN_TOKEN, "GJS2|" + parts[1] + "|" + parts[2])).slice(0, 10);
        if (safeEqual(parts[3], expected)) {
          const skv = resolveStudioKv(env);
          if (!skv) return json({ ok: false, error: "云端授权核验服务暂不可用，请稍后重试" }, 503);
          const safeKey = `studio_wikilic_${norm.replace(/[^A-Za-z0-9]/g, "_")}`;
          const licRes = await kvGetObjSafe(skv, safeKey);
          if (!licRes.ok) return json({ ok: false, error: "云端授权状态核验暂忙，请稍后重试" }, 503);
          if (!licRes.found || !licRes.value) {
            return json({ ok: false, error: "该授权码无效或已失效，请在软件内重新获取" }, 403);
          }
          const lic = licRes.value;
          if (lic.status !== "active") {
            return json({ ok: false, error: "该授权码已停用或已退款撤销" }, 403);
          }
          if (lic.expiresAt) {
            const expMs = Date.parse(lic.expiresAt);
            if (!Number.isFinite(expMs) || expMs <= Date.now()) {
              return json({ ok: false, error: "该授权码已过期，请续费" }, 403);
            }
          }
          const phone = String(lic.phone || "");
          const uid = String(lic.uid || "");
          const orderId = String(lic.orderId || "");
          if (!phone || !uid) {
            return json({ ok: false, error: "授权记录异常，请在软件内重新获取" }, 403);
          }
          const [banR, revR, uR, refR, refDoneR, paidR] = await Promise.all([
            kvGetObjSafe(skv, `studio_ban_${phone}`),
            kvGetObjSafe(skv, `studio_wikilic_rev_${phone}`),
            kvGetObjSafe(skv, `studio_u_${phone}`),
            orderId ? kvGetObjSafe(skv, `studio_ref_${orderId}`) : Promise.resolve({ ok: true, found: false }),
            orderId ? kvGetObjSafe(skv, `studio_refdone_${orderId}`) : Promise.resolve({ ok: true, found: false }),
            orderId ? kvGetObjSafe(skv, `studio_paid_${orderId}`) : Promise.resolve({ ok: true, found: false }),
          ]);
          if (!banR.ok || !revR.ok || !uR.ok || !refR.ok || !refDoneR.ok || !paidR.ok) {
            return json({ ok: false, error: "云端授权状态核验暂忙，请稍后重试" }, 503);
          }
          if (banR.found && banR.value?.banned) {
            return json({ ok: false, error: "该账号已停用，授权码已失效" }, 403);
          }
          if (revR.found && Number(revR.value?.revokedAtMs || 0) >= Number(lic.issuedAtMs || 0)) {
            return json({ ok: false, error: "该账号会员权限已变更或订单已退款，授权码已失效" }, 403);
          }
          if (!uR.found || !uR.value || String(uR.value.uid || "") !== uid) {
            return json({ ok: false, error: "该授权码与当前账号档案不匹配" }, 403);
          }
          if (orderId && (refR.found || refDoneR.found || !paidR.found)) {
            return json({ ok: false, error: "该订单已退款或未完成结算，授权码已失效" }, 403);
          }
          return json({ ok: true, dek: dekB64, plan: "wiki-full", label: "VIP 会员同步授权" });
        }
      }
      return json({ ok: false, error: "授权码无效，请核对后重试" }, 403);
    }

    if (norm.startsWith("GJ2-") && env.WIKI_ADMIN_TOKEN) {
      const parts = norm.split("-");
      if (parts.length === 4 && /^\d{8}$/.test(parts[1]) && /^[A-Z0-9]{6}$/.test(parts[2]) && /^[A-F0-9]{10}$/.test(parts[3])) {
        const expected = (await hmacHex(env.WIKI_ADMIN_TOKEN, "GJ2|" + parts[1] + "|" + parts[2])).slice(0, 10);
        if (safeEqual(parts[3], expected)) {
          if (parts[1] !== "00000000") {
            const today = new Date().toISOString().slice(0, 10).replace(/-/g, "");
            if (parts[1] < today) {
              return json({ ok: false, error: "该授权码已过期，请续费" }, 403);
            }
          }
          return json({ ok: true, dek: dekB64, plan: "wiki-full", label: "云端签发授权" });
        }
      }
    }

    return json({ fallback: "envelope" });
  }

  return json({ ok: false, error: "不支持的认证类型" }, 400);
}
