/* 硅基野人自媒体全自动系统 · 线上旗舰版 V3.5.13-Web
 * 浏览器本地持久层（IndexedDB + LocalStorage）：
 *   - 绝不上传用户 API Key 到老板服务器，全部安全保存在用户自己浏览器内
 *   - 制作工厂 / 我的作品 / 我的导入 / 每日日历 / 灵感便签 / 每日用量热力图 全部持久化
 *   - 开箱自动预置 1 条真实官方案例（删掉后永不重复弹出）
 */
window.StudioDB = (function () {
  "use strict";

  const DB_NAME = "gyr_media_studio_web_v3513";
  const DB_VER = 1;
  const KEY_KEYS = "gyr_web_api_keys_v1";
  const KEY_PREFS = "gyr_web_prefs_v1";
  const KEY_USAGE = "gyr_web_usage_v1";
  const KEY_NOTES = "gyr_web_notes_v1";
  const KEY_SEEDED = "gyr_web_demo_seeded_v1";

  let _dbPromise = null;

  function openDB() {
    if (_dbPromise) return _dbPromise;
    _dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VER);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const name of ["factory", "works", "imports", "calendar"]) {
          if (!db.objectStoreNames.contains(name)) {
            db.createObjectStore(name, { keyPath: "id" });
          }
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return _dbPromise;
  }

  async function idbGetAll(storeName) {
    try {
      const db = await openDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, "readonly");
        const req = tx.objectStore(storeName).getAll();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
        req.onerror = () => reject(req.error);
      });
    } catch {
      return [];
    }
  }

  async function idbPut(storeName, record) {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, "readwrite");
      tx.objectStore(storeName).put(record);
      tx.oncomplete = () => resolve(record);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function idbDelete(storeName, id) {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, "readwrite");
      tx.objectStore(storeName).delete(id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  function lsGet(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function lsSet(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {}
  }

  /* ==================== API 密钥（仅存用户本机浏览器） ==================== */
  function getApiConfig() {
    const def = {
      activeProvider: "deepseek",
      providers: {},
      rhKey: "",
      rhAccount: null,
      ttsMode: "browser", // browser | openai_compat
      ttsEndpoint: "",
      ttsKey: "",
      ttsModel: "FunAudioLLM/CosyVoice2-0.5B",
      ttsVoice: "FunAudioLLM/CosyVoice2-0.5B:alex",
    };
    return Object.assign(def, lsGet(KEY_KEYS, {}));
  }

  function saveApiConfig(patch) {
    const cur = getApiConfig();
    const next = {
      ...cur,
      ...patch,
      providers: { ...(cur.providers || {}), ...(patch.providers || {}) },
    };
    lsSet(KEY_KEYS, next);
    return next;
  }

  /* ==================== 偏好设置 ==================== */
  function getPrefs() {
    return Object.assign({
      theme: "light",
      styleCode: "VS13",
      motionCode: "MC14",
      bgmId: "kb-01",
      subSkin: "gold",
      aspect: "9x16",
      track: "edu",
      pinnedVisuals: {},
    }, lsGet(KEY_PREFS, {}));
  }

  function savePrefs(patch) {
    const next = { ...getPrefs(), ...patch };
    lsSet(KEY_PREFS, next);
    return next;
  }

  /* ==================== 每日用量与热力图 ==================== */
  function getUsage() {
    return Object.assign({ totalCalls: 0, totalTokens: 0, totalCny: 0, byDay: {} }, lsGet(KEY_USAGE, {}));
  }

  function recordUsage({ tokens = 0, cny = 0, count = 1 }) {
    const u = getUsage();
    const day = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
    u.totalCalls = (u.totalCalls || 0) + count;
    u.totalTokens = (u.totalTokens || 0) + Math.round(tokens || 0);
    u.totalCny = Number(((u.totalCny || 0) + (Number(cny) || 0)).toFixed(4));
    u.byDay = u.byDay || {};
    u.byDay[day] = (u.byDay[day] || 0) + count;
    lsSet(KEY_USAGE, u);
    return u;
  }

  function resetUsage() {
    const blank = { totalCalls: 0, totalTokens: 0, totalCny: 0, byDay: {} };
    lsSet(KEY_USAGE, blank);
    return blank;
  }

  /* ==================== 灵感便签 ==================== */
  function getNotes() {
    return lsGet(KEY_NOTES, []);
  }

  function saveNotes(arr) {
    lsSet(KEY_NOTES, arr);
    return arr;
  }

  /* ==================== 开箱官方示例作品（仅首进种一次，删后永不复活） ==================== */
  async function ensureInitialDemo() {
    if (localStorage.getItem(KEY_SEEDED) === "1") return;
    const existing = await idbGetAll("factory");
    if (existing.length > 0) {
      localStorage.setItem(KEY_SEEDED, "1");
      return;
    }
    const now = new Date().toISOString();
    const demoScript = [
      "AI 算力大跳水，普通人做视频的成本直接暴跌 90%！",
      "过去拍一条高清短片动辄花几千元请团队，现在用好工具一顿早餐钱就能跑通。",
      "第一，用爆款选题库 3 分钟锁定自带流量的切入点，绝不凭感觉瞎拍。",
      "第二，AI 写成高留存口播稿，配 20 套差异化画风和动效，彻底告别单调白板。",
      "第三，成片一键转小红书图文和公众号长文，一份内容吃三份流量红利。",
      "点个收藏立刻动手试一条，评论区聊聊你最想做的赛道！",
    ].join("\n");

    const demoItem = {
      id: "demo_news_v3513",
      isDemo: true,
      title: "AI 算力大跳水：普通人做自媒体成本暴跌 90%",
      track: "news",
      aspect: "9x16",
      styleCode: "VS17",
      motionCode: "MC14",
      bgmId: "nb-02",
      subSkin: "gold",
      script: demoScript,
      storyboard: window.StudioConfig.scriptToStoryboard("AI 算力大跳水：成本暴跌 90%", demoScript, "news"),
      tags: ["#AI自媒体", "#一人公司", "#效率工具"],
      coverMain: "AI 成本暴跌 90%",
      coverSub: "普通人也能日更爆款视频",
      createdAt: now,
      updatedAt: now,
      status: "draft",
      videoBlob: null,
      videoMime: "",
      repurpose: null,
    };
    await idbPut("factory", demoItem);
    await idbPut("works", { ...demoItem, id: "demo_work_v3513", status: "final" });
    localStorage.setItem(KEY_SEEDED, "1");
  }

  /* ==================== 完整工作区 JSON 备份与还原 ==================== */
  async function exportWorkspaceJson() {
    const [factory, works, imports, calendar] = await Promise.all([
      idbGetAll("factory"),
      idbGetAll("works"),
      idbGetAll("imports"),
      idbGetAll("calendar"),
    ]);
    // 剔除二进制大 Blob，保留完整脚本、分镜、笔记、图文和日历，轻巧秒导
    const stripBlob = (list) => list.map((x) => {
      const c = { ...x };
      delete c.videoBlob;
      return c;
    });
    return {
      schema: "gyr-studio-web-backup-v1",
      exportedAt: new Date().toISOString(),
      prefs: getPrefs(),
      usage: getUsage(),
      notes: getNotes(),
      factory: stripBlob(factory),
      works: stripBlob(works),
      imports: stripBlob(imports),
      calendar,
    };
  }

  async function importWorkspaceJson(obj) {
    if (!obj || obj.schema !== "gyr-studio-web-backup-v1") {
      throw new Error("备份文件格式不正确，请选择本工作台导出的 JSON 文件");
    }
    if (obj.prefs) savePrefs(obj.prefs);
    if (Array.isArray(obj.notes)) saveNotes(obj.notes);
    for (const store of ["factory", "works", "imports", "calendar"]) {
      const arr = Array.isArray(obj[store]) ? obj[store] : [];
      for (const item of arr) {
        if (item && item.id) await idbPut(store, item);
      }
    }
    return true;
  }

  return {
    idbGetAll,
    idbPut,
    idbDelete,
    getApiConfig,
    saveApiConfig,
    getPrefs,
    savePrefs,
    getUsage,
    recordUsage,
    resetUsage,
    getNotes,
    saveNotes,
    ensureInitialDemo,
    exportWorkspaceJson,
    importWorkspaceJson,
  };
})();
