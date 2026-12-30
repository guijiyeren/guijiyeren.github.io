/* 硅基野人自媒体全自动系统 · 线上旗舰版 V3.5.13-Web
 * 全量静态配置：20 画风 / 20 动效 / 20 商用配乐 / 5 大真人短剧题材 / 大模型目录 / 6 维预检与违禁词扫雷
 */
window.StudioConfig = (function () {
  "use strict";

  const APP_VERSION = "3.5.13-web";
  const RH_INVITE_URL = "https://www.runninghub.cn?inviteCode=529950ff";
  const RH_SHARED_KEYS_URL = "https://www.runninghub.cn/call-api/bill-task?tab=keys&type=shared";
  const DESKTOP_DOWNLOAD_URL = "https://guijiyeren-releases.oss-cn-beijing.aliyuncs.com/media-studio/硅基野人自媒体全自动系统-V3.5.13-Windows安装包.exe";

  // 20 套强差异化画风（与桌面版 V3.5.13 100% 同步）
  const STYLES = [
    { code: "VS01", theme: "paper", track: "edu", name: "贴纸风科普", tag: "知识 · 高赞首选", suitable: "科普拆解、好物测评", bg: "#f3ece1", card: "#fffdf8", ink: "#2a1f17", muted: "#8a7764", accent: "#c2410c", accent2: "#0f766e", line: "#eadcc8", mode: "sticker" },
    { code: "VS02", theme: "clean", track: "edu", name: "形变动画", tag: "知识 · 丝滑演化", suitable: "概念转换、品牌片头", bg: "#f2f6fb", card: "#ffffff", ink: "#0f1b2d", muted: "#6b7a90", accent: "#2563eb", accent2: "#16a34a", line: "#d9e4f2", mode: "clean" },
    { code: "VS03", theme: "mint", track: "edu", name: "扁平矢量", tag: "知识 · 现代科普", suitable: "商业逻辑、方法论干货", bg: "#eef6f2", card: "#ffffff", ink: "#12261d", muted: "#5f7a6c", accent: "#0f766e", accent2: "#d97706", line: "#cfe6da", mode: "clean" },
    { code: "VS04", theme: "aurora", track: "edu", name: "等轴 2.5D", tag: "知识 · 微缩立体", suitable: "系统架构、效率工作流", bg: "#0b1020", card: "#141b33", ink: "#f8fafc", muted: "#94a3b8", accent: "#818cf8", accent2: "#22d3ee", line: "rgba(129,140,248,0.4)", mode: "dark-glow" },
    { code: "VS05", theme: "editorial", track: "edu", name: "逐帧手绘", tag: "知识 · 手绘纸感", suitable: "温情故事、深度观点", bg: "#f7f4ee", card: "#ffffff", ink: "#1c1917", muted: "#78716c", accent: "#dc2626", accent2: "#1d4ed8", line: "#e4ddd1", mode: "editorial" },
    { code: "VS06", theme: "slate", track: "edu", name: "图解科普", tag: "知识 · 结构拆解", suitable: "硬核科普、数据拆解", bg: "#0f172a", card: "#1e293b", ink: "#f8fafc", muted: "#cbd5e1", accent: "#38bdf8", accent2: "#34d399", line: "rgba(148,163,184,0.35)", mode: "grid" },
    { code: "VS07", theme: "editorial", track: "news", name: "杂志编辑", tag: "资讯 · 深度周刊", suitable: "商业人物、心理洞察", bg: "#f5f1e8", card: "#fffdf9", ink: "#181512", muted: "#6c655c", accent: "#b91c1c", accent2: "#1e3a8a", line: "#d6cdc0", mode: "editorial" },
    { code: "VS08", theme: "red", track: "news", name: "报纸数据图解", tag: "资讯 · 数据快评", suitable: "财经快评、行业趋势", bg: "#14090b", card: "#221014", ink: "#fff5f5", muted: "#fca5a5", accent: "#ef4444", accent2: "#f59e0b", line: "rgba(239,68,68,0.45)", mode: "grid" },
    { code: "VS09", theme: "sunset", track: "news", name: "档案纪录片", tag: "资讯 · 深度起底", suitable: "商业往事、行业起底", bg: "#1f1812", card: "#2c2219", ink: "#fef3c7", muted: "#d6b98c", accent: "#f59e0b", accent2: "#ef4444", line: "rgba(245,158,11,0.4)", mode: "archive" },
    { code: "VS10", theme: "teal", track: "news", name: "液态玻璃浅色", tag: "资讯 · 通透光感", suitable: "AI新品评测、软件讲解", bg: "#eaf4f8", card: "rgba(255,255,255,0.88)", ink: "#0f172a", muted: "#475569", accent: "#0284c7", accent2: "#14b8a6", line: "#bae6fd", mode: "glass" },
    { code: "VS11", theme: "obsidian", track: "news", name: "暗黑极简科技", tag: "资讯 · 发布会风", suitable: "大模型快讯、重磅发布", bg: "#09090c", card: "#16161c", ink: "#faf8f2", muted: "#a8a29e", accent: "#d4af37", accent2: "#f59e0b", line: "rgba(212,175,55,0.45)", mode: "dark-glow" },
    { code: "VS12", theme: "crimson", track: "news", name: "中国红剪纸", tag: "资讯 · 东方国风", suitable: "传统文化、国货故事", bg: "#2b0909", card: "#450d0d", ink: "#fff7ed", muted: "#fecaca", accent: "#facc15", accent2: "#ef4444", line: "rgba(250,204,21,0.5)", mode: "editorial" },
    { code: "VS13", theme: "brutalist", track: "edu", name: "新野兽派海报", tag: "知识 · 粗框波普", suitable: "犀利观点、痛点反常识", bg: "#fefce8", card: "#ffffff", ink: "#09090b", muted: "#3f3f46", accent: "#2563eb", accent2: "#facc15", line: "#09090b", mode: "brutalist" },
    { code: "VS14", theme: "blueprint", track: "edu", name: "工程蓝图方格", tag: "知识 · 硬核拆解", suitable: "AI工作流、商业模型", bg: "#0a2463", card: "#0d2f7a", ink: "#f0f9ff", muted: "#93c5fd", accent: "#38bdf8", accent2: "#fde047", line: "rgba(191,219,254,0.7)", mode: "blueprint" },
    { code: "VS15", theme: "inkwash", track: "edu", name: "水墨宣纸书法", tag: "知识 · 东方雅韵", suitable: "国学人文、深度思考", bg: "#f4ede1", card: "#fbf7ef", ink: "#1c1917", muted: "#6b635a", accent: "#b91c1c", accent2: "#3f6212", line: "#57534e", mode: "inkwash" },
    { code: "VS16", theme: "terminal", track: "edu", name: "极客终端代码", tag: "知识 · 极客黑客", suitable: "AI提示词、效率工具", bg: "#040a07", card: "#07150e", ink: "#dcfce7", muted: "#86efac", accent: "#22c55e", accent2: "#06b6d4", line: "rgba(34,197,94,0.65)", mode: "terminal" },
    { code: "VS17", theme: "cyberhud", track: "news", name: "赛博朋克 HUD", tag: "资讯 · 未来战情", suitable: "AI芯片、前沿科技", bg: "#090616", card: "#140e2e", ink: "#f8fafc", muted: "#c4b5fd", accent: "#06b6d4", accent2: "#f43f5e", line: "#06b6d4", mode: "cyberhud" },
    { code: "VS18", theme: "vhs", track: "news", name: "复古蒸汽波 VHS", tag: "资讯 · 90s录像带", suitable: "怀旧商业史、文娱盘点", bg: "#130726", card: "#210e42", ink: "#fff7ed", muted: "#f9a8d4", accent: "#ec4899", accent2: "#f59e0b", line: "#ec4899", mode: "vhs" },
    { code: "VS19", theme: "chalkboard", track: "news", name: "教室粉笔黑板", tag: "资讯 · 黑板板书", suitable: "经济算账、避坑课堂", bg: "#16261f", card: "#1c3128", ink: "#f8fafc", muted: "#cbd5e1", accent: "#fde047", accent2: "#fb7185", line: "rgba(248,250,252,0.65)", mode: "chalkboard" },
    { code: "VS20", theme: "bauhaus", track: "news", name: "包豪斯几何构成", tag: "资讯 · 现代构成", suitable: "品牌分析、行业报告", bg: "#f4f1ea", card: "#ffffff", ink: "#111111", muted: "#52525b", accent: "#e11d48", accent2: "#1d4ed8", line: "#111111", mode: "bauhaus" },
  ];

  // 20 套逐帧动效（直接驱动浏览器 Canvas 逐帧渲染！）
  const MOTIONS = [
    { code: "MC01", fx: "grid", track: "edu", name: "Bento 宫格点亮", desc: "苹果发布会级网格错峰亮起，适合要点清单" },
    { code: "MC02", fx: "push", track: "edu", name: "前后实测对比拉杆", desc: "左右滑杆揭开对比，教程与测评王炸" },
    { code: "MC03", fx: "flip3d", track: "edu", name: "卡片翻面揭示", desc: "3D 空间翻转揭晓背面核心结论" },
    { code: "MC04", fx: "bars", track: "edu", name: "节拍步骤清单流", desc: "随节奏逐行亮起关键词并联动柱状进度" },
    { code: "MC05", fx: "blinds", track: "edu", name: "多卡叠落扇展", desc: "信息卡片百叶窗式扇形展开，适合合集" },
    { code: "MC06", fx: "typewriter", track: "edu", name: "毛玻璃胶囊打字", desc: "悬浮玻璃内匀速敲出核心金句与提示词" },
    { code: "MC07", fx: "zoom", track: "news", name: "多源情报线束汇聚", desc: "镜头穿越聚焦多路数据核心结论" },
    { code: "MC08", fx: "wave", track: "news", name: "话题词打字变胶囊", desc: "热搜话题波浪弹跳实体化成高对比胶囊" },
    { code: "MC09", fx: "counter", track: "news", name: "弧形表盘数字揭示", desc: "核心数据高速滚动定格，冲击力拉满" },
    { code: "MC10", fx: "wipe", track: "news", name: "原文文档逐行显影", desc: "文字遮罩擦出显影，适合报告与政策解读" },
    { code: "MC11", fx: "iris", track: "news", name: "圆心光圈匹配切", desc: "圆形光圈炸开丝滑转场进入下个镜头" },
    { code: "MC12", fx: "whip", track: "news", name: "线条接力横移转场", desc: "快甩动感横移切入新卡，一气呵成" },
    { code: "MC13", fx: "flip3d", track: "edu", name: "3D 立体翻页转场", desc: "整张画布沿纵轴立体翻页，告别死板硬切" },
    { code: "MC14", fx: "slam", track: "edu", name: "巨字重锤砸落入场", desc: "核心标题高空急坠微震，前 3 秒强留人" },
    { code: "MC15", fx: "typewriter", track: "edu", name: "打字机光标逐字现", desc: "闪烁方块光标逐字敲击，干货聚焦感强" },
    { code: "MC16", fx: "scan", track: "edu", name: "激光扫描线聚焦", desc: "全屏扫描激光束配精密四角瞄准框" },
    { code: "MC17", fx: "glitch", track: "news", name: "赛博故障冲击切", desc: "红青 RGB 色差分离与横切错位冲击" },
    { code: "MC18", fx: "shutter", track: "news", name: "相机快门对焦切", desc: "单反双叶片快门咔嚓合拢闪开下镜" },
    { code: "MC19", fx: "split", track: "news", name: "中线裂屏揭幕切", desc: "正中亮线左右对开揭幕，大片级仪式感" },
    { code: "MC20", fx: "splitrise", track: "news", name: "双层字幕对冲升起", desc: "标题从隐藏基线利落弹升定格，纪录片质感" },
  ];

  // 20 首真实免署名商用 BGM（已同步至 ./assets/bgm/，全量真可播放与混音）
  const BGMS = [
    { id: "nb-01", code: "NB01", track: "news", name: "Headline Pulse（头条新闻脉冲）", bpm: "108 BPM", audio: "./assets/bgm/news_01_Headline_Pulse.mp3", note: "原创播报打底曲，人声分离度极佳" },
    { id: "nb-02", code: "NB02", track: "news", name: "Silicon Ticker（硅基科技快讯）", bpm: "116 BPM", audio: "./assets/bgm/news_02_Silicon_Ticker.mp3", note: "利落科技脉冲节拍，适配 AI 新品快讯" },
    { id: "nb-03", code: "NB03", track: "news", name: "Market Brief（财经简报推进）", bpm: "96 BPM", audio: "./assets/bgm/news_03_Market_Brief.mp3", note: "稳健低频推进，适合财报与趋势拆解" },
    { id: "nb-04", code: "NB04", track: "news", name: "Breaking Wire（突发连线节拍）", bpm: "122 BPM", audio: "./assets/bgm/news_04_Breaking_Wire.mp3", note: "紧迫感无缝循环，适合 60 秒热点快报" },
    { id: "nb-05", code: "NB05", track: "news", name: "Deep Probe（深度调查低频）", bpm: "92 BPM", audio: "./assets/bgm/news_05_Deep_Probe.mp3", note: "悬疑质感低音线条，适合避坑与内幕起底" },
    { id: "nb-06", code: "NB06", track: "news", name: "Impact Flash（高能重拳鼓点）", bpm: "118 BPM", audio: "./assets/bgm/news_06_Impact_Flash.mp3", note: "强鼓点高爽感，适合大厂对决与高能开场" },
    { id: "nb-07", code: "NB07", track: "news", name: "KO Impact（重拳爆发节拍）", bpm: "118 BPM", audio: "./assets/bgm/news_07_KO_Impact.mp3", note: "强劲重鼓推进，适合硬核辟谣与反常识" },
    { id: "nb-08", code: "NB08", track: "news", name: "Tech House（硬核科技浩室）", bpm: "118 BPM", audio: "./assets/bgm/news_08_Tech_House.mp3", note: "利落电子科技脉冲，适合 AI 工具评测" },
    { id: "nb-09", code: "NB09", track: "news", name: "Dark Score（暗黑影院低频）", bpm: "99 BPM", audio: "./assets/bgm/news_09_Dark_Score.mp3", note: "沉浸电影感低音，适合商业悬案与警示" },
    { id: "nb-10", code: "NB10", track: "news", name: "Cinematic Space（深空科幻脉冲）", bpm: "123 BPM", audio: "./assets/bgm/news_10_Cinematic_Space.mp3", note: "宏大未来科技氛围，适合大模型与宏观" },
    { id: "kb-01", code: "KB01", track: "edu", name: "Warm Study（温暖电钢干货）", bpm: "92 BPM", audio: "./assets/bgm/edu_01_Warm_Study.mp3", note: "最百搭的工具教程与方法论铺底曲" },
    { id: "kb-02", code: "KB02", track: "edu", name: "Clear Steps（清晰步骤律动）", bpm: "102 BPM", audio: "./assets/bgm/edu_02_Clear_Steps.mp3", note: "轻快不抢声，高密度步骤拆解越听越顺" },
    { id: "kb-03", code: "KB03", track: "edu", name: "Smart Flow（轻快效率节拍）", bpm: "108 BPM", audio: "./assets/bgm/edu_03_Smart_Flow.mp3", note: "明快活力律动，适合生活技巧与效率演示" },
    { id: "kb-04", code: "KB04", track: "edu", name: "Morning Notes（晨间笔记轻音）", bpm: "96 BPM", audio: "./assets/bgm/edu_04_Morning_Notes.mp3", note: "通透舒缓电钢和弦，适合知识卡片与笔记" },
    { id: "kb-05", code: "KB05", track: "edu", name: "Focus Groove（沉浸思考鼓点）", bpm: "98 BPM", audio: "./assets/bgm/edu_05_Focus_Groove.mp3", note: "丝滑高质感律动，年轻观众完播率稳" },
    { id: "kb-06", code: "KB06", track: "edu", name: "Deep Explain（深度拆解氛围）", bpm: "90 BPM", audio: "./assets/bgm/edu_06_Deep_Explain.mp3", note: "开阔通透铺底，适合深度长讲解视频" },
    { id: "kb-07", code: "KB07", track: "edu", name: "Skyline Chic（都市轻奢节拍）", bpm: "128 BPM", audio: "./assets/bgm/edu_07_Skyline_Chic.mp3", note: "明快都市质感，适合好物测评与穿搭生活" },
    { id: "kb-08", code: "KB08", track: "edu", name: "HipHop Beat（强节奏干货鼓点）", bpm: "96 BPM", audio: "./assets/bgm/edu_08_HipHop_Beat.mp3", note: "干脆说唱鼓点，配新野兽派画风极上头" },
    { id: "kb-09", code: "KB09", track: "edu", name: "港风古韵破局（东方国风配乐）", bpm: "国风", audio: "./assets/bgm/edu_09_Guofeng_Pipa.mp3", note: "东方古韵旋律，配水墨书法与国货带货绝配" },
    { id: "kb-10", code: "KB10", track: "edu", name: "深情钢琴弦乐（温情故事伴奏）", bpm: "温情", audio: "./assets/bgm/edu_10_Piano_Strings.mp3", note: "细腻钢琴弦乐不抢声，适合走心复盘故事" },
  ];

  // 5 套卡拉 OK 逐字高亮花字皮肤
  const SUB_SKINS = [
    { id: "gold", name: "爆款黑金高光", fg: "#ffffff", active: "#facc15", stroke: "#09090b", pill: "rgba(9,9,11,0.72)" },
    { id: "cyan", name: "科技青蓝霓虹", fg: "#f8fafc", active: "#38bdf8", stroke: "#0f172a", pill: "rgba(15,23,42,0.78)" },
    { id: "pop", name: "热辣红黄撞色", fg: "#ffffff", active: "#fb923c", stroke: "#450a0a", pill: "rgba(185,28,28,0.82)" },
    { id: "clean", name: "极简白底黑字", fg: "#111318", active: "#2563eb", stroke: "transparent", pill: "rgba(255,255,255,0.92)" },
    { id: "mint", name: "清爽薄荷高亮", fg: "#f0fdf4", active: "#4ade80", stroke: "#052e16", pill: "rgba(6,78,59,0.8)" },
  ];

  // 写稿大模型目录（浏览器直连优先，智谱自动走同源轻中转，绝不落盘用户密钥）
  const LLM_PROVIDERS = [
    { id: "deepseek", name: "DeepSeek", badge: "首推 · 约1分/条", logo: "./assets/provider-logos/deepseek.png", endpoint: "https://api.deepseek.com/v1/chat/completions", defaultModel: "deepseek-chat", directCors: true, inPerM: 2.0, outPerM: 8.0, consoleUrl: "https://platform.deepseek.com/api_keys" },
    { id: "qwen", name: "通义千问", badge: "新号送额度", logo: "./assets/provider-logos/qwen.png", endpoint: "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions", defaultModel: "qwen-plus", directCors: true, inPerM: 0.8, outPerM: 2.0, consoleUrl: "https://bailian.console.aliyun.com/" },
    { id: "doubao", name: "豆包 · 火山方舟", badge: "中文顺口", logo: "./assets/provider-logos/doubao.png", endpoint: "https://ark.cn-beijing.volces.com/api/v3/chat/completions", defaultModel: "doubao-1-5-pro-32k-250115", directCors: true, inPerM: 0.8, outPerM: 2.0, consoleUrl: "https://console.volcengine.com/ark" },
    { id: "kimi", name: "Kimi 月之暗面", badge: "长文拆解稳", logo: "./assets/provider-logos/kimi.png", endpoint: "https://api.moonshot.cn/v1/chat/completions", defaultModel: "moonshot-v1-8k", directCors: true, inPerM: 4.0, outPerM: 16.0, consoleUrl: "https://platform.moonshot.cn/console/api-keys" },
    { id: "siliconflow", name: "硅基流动", badge: "多模型合集", logo: "./assets/provider-logos/siliconflow.png", endpoint: "https://api.siliconflow.cn/v1/chat/completions", defaultModel: "deepseek-ai/DeepSeek-V3", directCors: true, inPerM: 2.0, outPerM: 8.0, consoleUrl: "https://cloud.siliconflow.cn/account/ak" },
    { id: "zhipu", name: "智谱清言", badge: "免费入门", logo: "./assets/provider-logos/zhipu.png", endpoint: "https://open.bigmodel.cn/api/paas/v4/chat/completions", defaultModel: "glm-4-flash", directCors: false, inPerM: 0.5, outPerM: 0.5, consoleUrl: "https://open.bigmodel.cn/usercenter/apikeys" },
    { id: "custom", name: "自定义 OpenAI 接口", badge: "支持任意中转", logo: "./assets/provider-logos/custom.png", endpoint: "", defaultModel: "gpt-4o-mini", directCors: true, inPerM: 2.0, outPerM: 8.0, consoleUrl: "" },
  ];

  // 五大真人短剧导演题材（与桌面版 V3.5.13 严格同步）
  const DRAMA_GENRES = {
    ai_gf: {
      id: "ai_gf", name: "现代科幻 / AI 女友", aspect: "16x9", needProduct: false,
      slots: { lead: "男主/主角定妆照", partner: "AI女友/搭档定妆照", product: "关键道具照（选填）" },
      beats: [
        { role: "开场反差钩子", shotType: "双人中近景", slotMask: ["lead", "partner"], visualDesc: "深夜暖光书房里，主角停下手头动作抬头与AI伴侣四目相对，眼神藏着疲惫与试探", dialogue: "你连心跳都没有，怎么会懂人怕失去？", suggestedTier: "max" },
        { role: "细节温柔回应", shotType: "搭档大特写", slotMask: ["partner"], visualDesc: "柔和窗光落在脸庞与耳后极细微蓝光耳夹上，神情克制温柔，指尖轻放一杯温水", dialogue: "我不懂害怕，但我记得你每次熬夜的时间。", suggestedTier: "mid" },
        { role: "回忆冷光冲突", shotType: "主角近景", slotMask: ["lead"], visualDesc: "冷蓝雨夜窗边反光，主角神色微沉，低头摩挲一张旧照片", dialogue: "以前我也信誓旦旦，后来才发现人都会走。", suggestedTier: "mid" },
        { role: "反转高潮特写", shotType: "双人近景特写", slotMask: ["partner", "lead"], visualDesc: "暖金灯光下搭档郑重递出珍藏相框与备忘纸条，眼神真诚清澈", dialogue: "这三年你忘了的每个纪念日，我都替你留着。", suggestedTier: "max" },
        { role: "情绪呼吸空镜", shotType: "环境意境空镜", slotMask: ["broll"], visualDesc: "深夜窗外细雨与屋内暖色台灯交织，桌角热茶升起袅袅白雾", dialogue: "", audioMode: "silent", suggestedTier: "free" },
        { role: "深情金句收尾", shotType: "双人暖光特写", slotMask: ["lead", "partner"], visualDesc: "主角眼眶微红露出释怀微笑，二人并肩看向窗外晨光", dialogue: "原来最笨的代码，把陪伴写成了永远。", suggestedTier: "mid" },
      ],
    },
    ancient: {
      id: "ancient", name: "古装剧 / 国风奇谈", aspect: "9x16", needProduct: false,
      slots: { lead: "古装主角定妆照", partner: "古装搭档定妆照", product: "古风信物/道具（选填）" },
      beats: [
        { role: "雨夜悬念开场", shotType: "主角大近景", slotMask: ["lead"], visualDesc: "檐下暖黄灯笼映照雪夜微风，主角衣袂轻扬抬眼望向来人神色微凝", dialogue: "三年前这一盏灯，你可还记得为何而留？", suggestedTier: "max" },
        { role: "故人现身反打", shotType: "搭档近景特写", slotMask: ["partner"], visualDesc: "青黛烟雨长廊中，搭档素手执伞微抬眸，眉目如画暗藏锋芒", dialogue: "山河几度秋，我从未忘过那夜的约定。", suggestedTier: "mid" },
        { role: "交锋起承转折", shotType: "双人过肩反打", slotMask: ["lead", "partner"], visualDesc: "烛火摇曳古木桌案旁，主角沉声逼问眼神锐利克制", dialogue: "世人皆言人心易变，你今日为何独身赴约？", suggestedTier: "mid" },
        { role: "信物反转高潮", shotType: "近景情感特写", slotMask: ["partner", "lead"], visualDesc: "暖烛光下递出一枚温润古玉佩，指尖微颤情绪瞬间击穿防线", dialogue: "这半块旧玉替我守了三年，今日物归原主。", suggestedTier: "max" },
        { role: "国风意境空镜", shotType: "古韵环境空镜", slotMask: ["broll"], visualDesc: "古亭飞檐飘落细雪，暖红灯笼在青石板水洼中荡起涟漪", dialogue: "", audioMode: "silent", suggestedTier: "free" },
        { role: "余韵点题收尾", shotType: "双人同框近景", slotMask: ["lead", "partner"], visualDesc: "晨曦穿透雕花木窗，二人相视浅笑并肩踏出古院", dialogue: "前路风雪再大，往后与君共赴便是。", suggestedTier: "mid" },
      ],
    },
    fruit: {
      id: "fruit", name: "水果 / 农产品带货短剧", aspect: "9x16", needProduct: true,
      slots: { lead: "果农/家人主角照", partner: "长辈/亲人配角照", product: "真实水果实物图（推荐）" },
      beats: [
        { role: "亲情冲突开场", shotType: "过肩近景反打", slotMask: ["lead", "partner"], visualDesc: "质朴家中饭桌冷暖光对比，长辈神情失落试探，气氛瞬间拉满悬念", dialogue: "拆迁款还没影呢，你们就都不愿上门了？", suggestedTier: "max" },
        { role: "委屈隐忍回应", shotType: "主角近景特写", slotMask: ["lead"], visualDesc: "主角站在暖光门口风尘仆仆却眼神诚恳，轻轻放下手里竹筐", dialogue: "妈，钱不钱的不重要，山里头茬果子熟了。", suggestedTier: "mid" },
        { role: "晨光果园转场", shotType: "主角果园近景", slotMask: ["lead", "product"], visualDesc: "清晨金色阳光洒满高山果园，主角捧起带露水鲜果自然微笑展示", dialogue: "这果子不打蜡不催熟，全是山坡晒足日头的。", suggestedTier: "mid" },
        { role: "剥皮爆汁高潮", shotType: "手部微距爆汁特写", slotMask: ["product"], visualDesc: "真实粗糙双手在自然晨光下徒手剥开薄皮鲜果，饱满果肉晶莹爆汁", dialogue: "你看这薄皮大果肉，一口咬下去全是清甜汁水！", suggestedTier: "max" },
        { role: "果园生态空镜", shotType: "山野晨光空镜", slotMask: ["broll"], visualDesc: "高山果园云雾散开，金色朝阳照亮满枝沉甸甸的鲜果与露珠", dialogue: "", audioMode: "silent", suggestedTier: "free" },
        { role: "朴实暖心挂车", shotType: "双人暖光试吃特写", slotMask: ["partner", "lead", "product"], visualDesc: "长辈咬下一口眼睛一亮笑出皱纹，主角递上一整箱现摘鲜果", dialogue: "坏果包赔产地直发，给家里老人带一箱尝尝鲜！", suggestedTier: "mid" },
      ],
    },
    guochao: {
      id: "guochao", name: "国货反转带货短剧", aspect: "9x16", needProduct: true,
      slots: { lead: "厂长/国货主角照", partner: "质疑对手照", product: "真实国货商品图（推荐）" },
      beats: [
        { role: "0-3秒撕合同钩子", shotType: "双人冲突近景", slotMask: ["partner", "lead"], visualDesc: "冷色调会议室里对手拍合同满脸轻蔑，厂长目光如炬毫不退让", dialogue: "嫌弃咱国货卖不上价？这单生意我不做了！", suggestedTier: "max" },
        { role: "硬气反击定调", shotType: "主角大近景", slotMask: ["lead"], visualDesc: "厂长转身走向明亮车间，眼神坚定带着老手艺人的骨气", dialogue: "咱自家老厂做了二十年，好坏让老百姓说了算。", suggestedTier: "mid" },
        { role: "车间真材实料", shotType: "主角+商品近景", slotMask: ["lead", "product"], visualDesc: "自然阳光洒进整洁车间，主角双手拉扯展示厚实细腻国货成品", dialogue: "纯棉加密织法，怎么拉扯都不松垮不起球。", suggestedTier: "mid" },
        { role: "实测细节反转", shotType: "商品微距特写", slotMask: ["product", "lead"], visualDesc: "明亮光线下清晰特写商品精工细节与透气质感，纹理纤毫毕现", dialogue: "翻开内里你细看，一针一线全是实打实的良心料！", suggestedTier: "max" },
        { role: "车间匠心空镜", shotType: "厂区光影空镜", slotMask: ["broll"], visualDesc: "阳光斜照车间整齐排列的成品货架与运转织机", dialogue: "", audioMode: "silent", suggestedTier: "free" },
        { role: "痛快下单收口", shotType: "主角暖光特写", slotMask: ["lead", "product"], visualDesc: "厂长在暖色展台前真诚微笑举起实惠礼盒装，亲切实在", dialogue: "不赚中间差价直接工厂价发，趁有现货抓紧带走！", suggestedTier: "mid" },
      ],
    },
    alien: {
      id: "alien", name: "外星科普硬核知识", aspect: "9x16", needProduct: false,
      slots: { lead: "外星观察员主角照", partner: "地球搭档照（可选）", product: "科幻科普道具（可选）" },
      beats: [
        { role: "反常识吐槽开场", shotType: "双人科幻近景", slotMask: ["lead", "partner"], visualDesc: "太空轨道舱蓝色地球窗景前，银肤科幻外星观察员指着全息模型拆穿地球人误区", dialogue: "外星人看傻，九成人用AI全错了！把火箭当三轮车骑！", suggestedTier: "max" },
        { role: "星际视角转场", shotType: "轨道俯瞰空镜", slotMask: ["broll"], visualDesc: "高空轨道俯瞰蔚蓝地球夜景，璀璨城市光网与淡蓝全息光流交织", dialogue: "", audioMode: "silent", suggestedTier: "free" },
        { role: "核心误区拆穿", shotType: "主角比划近景", slotMask: ["lead", "partner"], visualDesc: "外星观察员轻挥指尖散开杂乱碎片，耐心点破提问笼统的根源", dialogue: "别只丢一句帮我写方案！不给背景它只能凑一堆套话。", suggestedTier: "mid" },
        { role: "三步硬核方法", shotType: "全息模型特写", slotMask: ["lead", "product"], visualDesc: "控制台三枚金色发光节点依次点亮，外星观察员微笑比出三根手指", dialogue: "记住三句话：先给身份、再喂好例子、最后让它反问你！", suggestedTier: "max" },
        { role: "前后对比实证", shotType: "双人惊喜特写", slotMask: ["lead", "partner"], visualDesc: "全息台绽放清晰金色星图，地球搭档眼睛一亮脱口惊叹", dialogue: "光多加这一句，它立马像换了个大脑，拿来就能直接用！", suggestedTier: "mid" },
        { role: "外星互动收尾", shotType: "主角微笑特写", slotMask: ["lead", "partner"], visualDesc: "金蓝双色科幻光晕下，外星观察员与搭档默契看向镜头抛出提问", dialogue: "这三句指挥法赶紧收藏试试，下期想拆啥评论区告诉我！", suggestedTier: "mid" },
      ],
    },
  };

  // 广告法违禁词 / 平台限流雷区词扫雷库
  const BANNED_RULES = [
    { level: "high", category: "广告法极限词", words: ["第一", "唯一", "最强", "最佳", "顶级", "极致", "国家级", "世界级", "全网最低", "史上最", "100%", "百分百", "绝对", "万能", "永久有效", "根治", "包治百病", "特效", "立竿见影", "零风险"] },
    { level: "mid", category: "平台引流敏感词", words: ["加微信", "加V", "vx", "薇信", "私信领钱", "稳赚不赔", "躺赚", "日入过万", "月入十万", "暴富", "一夜暴富", "刷单", "灰色项目", "破解版"] },
    { level: "low", category: "虚假紧迫感慎用", words: ["最后一天", "错过后悔一辈子", "马上涨价", "秒杀全网", "全网疯抢"] },
  ];

  function scanBannedWords(text) {
    const raw = String(text || "");
    const hits = [];
    for (const grp of BANNED_RULES) {
      for (const w of grp.words) {
        if (raw.includes(w)) {
          hits.push({ word: w, level: grp.level, category: grp.category });
        }
      }
    }
    return hits;
  }

  function cleanAndWrapScript(text) {
    let s = String(text || "").replace(/\r\n/g, "\n").trim();
    const fixes = [
      [/归期野人|规诫人|硅基也人/g, "硅基野人"],
      [/深度求索|迪普西克/g, "DeepSeek"],
      [/抖因|斗音/g, "抖音"],
      [/小红数/g, "小红书"],
      [/剪应|减映/g, "剪映"],
      [/[，,]{2,}/g, "，"],
      [/[。\.]{2,}/g, "。"],
      [/(那个|就是|然后|其实|嗯+|呃+)\1+/g, "$1"],
    ];
    for (const [re, rep] of fixes) s = s.replace(re, rep);
    const lines = s
      .split(/\n+/)
      .flatMap((line) => line.split(/(?<=[。！？!?])/))
      .map((x) => x.trim())
      .filter(Boolean);
    return lines.join("\n");
  }

  function preflightCheck({ title = "", script = "", styleCode = "VS01", motionCode = "MC01" }) {
    const lines = String(script || "").split(/\n+/).map((x) => x.trim()).filter(Boolean);
    const totalChars = lines.join("").length;
    const estSec = Math.max(8, Math.round(totalChars / 4.3));
    const issues = [];
    let score = 100;

    if (!title.trim()) { score -= 12; issues.push("缺少视频主标题，建议填一句 18 字内吸睛标题。"); }
    if (lines.length < 3) { score -= 20; issues.push("口播分段太少（不足 3 镜），建议拆成 4～8 句节奏更紧凑。"); }
    if (lines[0] && /^(大家好|哈喽|今天我[们]?来|欢迎来到|今天分享一下|本期视频)/.test(lines[0])) {
      score -= 15;
      issues.push("前 3 秒开头偏弱（套话开场），建议直接抛反常识结论或痛点数字！");
    }
    const longLine = lines.find((l) => l.length > 42);
    if (longLine) {
      score -= 10;
      issues.push(`存在超长单句（${longLine.length} 字），建议点「智能断句纠错」拆分防字幕遮屏。`);
    }
    const last = lines[lines.length - 1] || "";
    if (last && !/(关注|收藏|点赞|评论区|下期|试试|留言|拿去用|转发)/.test(last)) {
      score -= 8;
      issues.push("结尾缺少互动引导（收藏/评论/关注），建议补一句自然行动引导。");
    }
    const banned = scanBannedWords(title + "\n" + script);
    if (banned.length) {
      score -= Math.min(25, banned.length * 8);
      issues.push(`扫出 ${banned.length} 个限流/违禁敏感词：${banned.slice(0, 5).map((x) => x.word).join("、")}`);
    }
    score = Math.max(35, score);
    return {
      score,
      grade: score >= 88 ? "高留存绿灯" : (score >= 70 ? "建议微调" : "存在废片/限流风险"),
      lineCount: lines.length,
      charCount: totalChars,
      estSec,
      banned,
      issues,
      style: STYLES.find((s) => s.code === styleCode) || STYLES[0],
      motion: MOTIONS.find((m) => m.code === motionCode) || MOTIONS[0],
    };
  }

  function scriptToStoryboard(title, script, track = "edu") {
    const lines = String(script || "")
      .split(/\n+/)
      .map((x) => x.trim())
      .filter(Boolean);
    if (!lines.length) return [];
    const midKinds = track === "news"
      ? ["number", "compare", "quote", "steps", "points"]
      : ["steps", "points", "compare", "number", "quote"];

    return lines.map((say, idx) => {
      let kind = "points";
      if (idx === 0) kind = "opener";
      else if (idx === lines.length - 1 && lines.length >= 3) kind = "cta";
      else {
        const hasNum = /\d+(?:\.\d+)?\s*(?:%|％|万|亿|倍|元|天|分钟|秒|小时|套|步|个)/.test(say);
        kind = hasNum ? "number" : midKinds[(idx - 1) % midKinds.length];
      }
      const numMatch = say.match(/\d+(?:\.\d+)?\s*(?:%|％|万|亿|倍|元|天|分钟|秒|小时|套|步|个)?/);
      const parts = say.split(/[，、；：,:]/).map((s) => s.trim()).filter((s) => s.length >= 2);
      const dur = Math.max(2.6, Math.min(8.5, Number((say.length / 4.2 + 0.5).toFixed(2))));
      return {
        idx: idx + 1,
        kind,
        tag: idx === 0 ? (track === "news" ? "热点速报" : "核心结论") : (idx === lines.length - 1 ? "立刻行动" : `第 ${idx + 1} 镜`),
        headline: idx === 0 ? (title || parts[0] || say.slice(0, 14)) : (parts[0] || say.slice(0, 14)).slice(0, 16),
        say,
        highlight: numMatch ? numMatch[0] : (parts[1] || parts[0] || "").slice(0, 10),
        bullets: parts.slice(0, 3),
        left: parts[0] || "旧做法 · 耗时费力",
        right: parts[1] || "新方法 · 效率翻倍",
        dur,
      };
    });
  }

  return {
    APP_VERSION,
    RH_INVITE_URL,
    RH_SHARED_KEYS_URL,
    DESKTOP_DOWNLOAD_URL,
    STYLES,
    MOTIONS,
    BGMS,
    SUB_SKINS,
    LLM_PROVIDERS,
    DRAMA_GENRES,
    BANNED_RULES,
    scanBannedWords,
    cleanAndWrapScript,
    preflightCheck,
    scriptToStoryboard,
  };
})();
