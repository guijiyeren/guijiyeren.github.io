/* ==========================================================================
   SILICON SAVAGE (硅基野人) · V15 统一飞书 21 组海报案例库（Apple 高定版）
   - 全站 21 组（7×3 满排）统一暗黑海报封面，涵盖 5 大核心赛道
   - 零自测残留、零个人非商用片，支持画册 / 看板 / 清单三视图与悬停即播
   ========================================================================== */

window.SS_V15_DATA = {
  version: "v15",
  feishuShowroomUrl: "https://guijiyeren.feishu.cn/wiki/VkhMw5GgiihDeEkqvkxcPczZnog",
  feishuBriefUrl: "https://guijiyeren.feishu.cn/share/base/form/shrcnfPx2W8wNmfkM3vxRbRyizg",
  email: "154647@qq.com",

  tracks: [
    { id: "b2b",    name: "工业与空间", full: "工业制造与商业空间", color: "#0071e3" },
    { id: "drama",  name: "短剧与影视", full: "4K 短剧与影视大片",  color: "#ff6900" },
    { id: "health", name: "大健康医疗", full: "大健康与医疗品牌",   color: "#10b981" },
    { id: "ecom",   name: "电商与产品", full: "电商服装与产品视觉", color: "#f59e0b" },
    { id: "venue",  name: "门店与文旅", full: "实体门店与体育文旅", color: "#8b5cf6" }
  ],

  heroReels: [
    { id: "bowo-20th",     tab: "东方博沃全案",  title: "东方博沃 · 20 周年集团 3D 与短剧全案",  cover: "./assets/cases/bowo-campus.webp",        video: "./assets/loops/hero-bowo-v5.mp4" },
    { id: "zhiang-box",    tab: "雪山工业大片",  title: "知昂户外 · 100% 锁产品雪山荒野大片",    cover: "./assets/cases/zhiang-snow.webp",        video: "./assets/loops/loop-zhiang.mp4" },
    { id: "shenxin-stone", tab: "申鑫奢石宫殿",  title: "杭州申鑫奢石 · 60fps 奢石宫殿大片",     cover: "./assets/cases/cover-shenxin-v6.webp",   video: "./assets/loops/loop-shenxin-v6.mp4" },
    { id: "ssw-sports",    tab: "4K60 史诗贺岁", title: "双水湾体育公园 · 真 4K60 史诗贺岁大片", cover: "./assets/cases/ssw-fireworks.webp",      video: "./assets/loops/loop-ssw-v5.mp4" },
    { id: "wuye-outfit",   tab: "女装实景穿搭",  title: "品牌女装 · 80+ 条同脸实景穿搭与口播闭环", cover: "./assets/cases/ecom-snow-cabin.webp?v=20261219-v3", video: "./assets/loops/wuye-outfit-v5.mp4" }
  ],

  cases: [
    {
      id: "bowo-20th", no: "01", track: "b2b", trackName: "工业制造与商业空间",
      client: "东方博沃 DFPower", title: "东方博沃 20 周年集团全案",
      deliverShort: "4 条大片短剧 · 54 款表情包 · 3D 官网与手册",
      cover: "./assets/feishu-covers/fc-01-bowo.jpg",
      hoverVideo: "./assets/loops/hero-bowo-v5.mp4",
      summary: "一次性包揽 20 周年电影级 3D 宣传片、院线国漫《西北台区》、真人短剧《2 毫秒救场》、BOWO 小蓝人 3D 科普、54 款双套微信表情包、公司大 PPT 与集团官网。",
      videos: [
        { label: "20 周年 3D 旗舰宣传片", src: "./assets/reels/reel-bowo.mp4", poster: "./assets/cases/bowo-3d-cabinet.webp" },
        { label: "国漫《西北台区》＋ 真人《2 毫秒救场》", src: "./assets/reels/reel-bowo-dramas-v8.mp4", poster: "./assets/cases/cover-bowo-dramas-v8.webp" },
        { label: "小蓝人 3D 科普与 54 款表情包", src: "./assets/reels/reel-bowo-ip-v8.mp4", poster: "./assets/cases/cover-bowo-ip-v8.webp" }
      ],
      deliverables: ["20 周年旗舰 3D 宣传片与机柜拆解", "院线国漫《西北台区》＋真人短剧《2 毫秒救场》", "BOWO 小蓝人 3D 科普 ＋ 54 款微信表情包", "集团官网重构 ＋ 公司大 PPT ＋ DVR 产品手册"],
      stills: [
        { src: "./assets/cases/bowo-3d-cabinet.webp", cap: "3D 精密机柜拆解" },
        { src: "./assets/cases/bowo-emojis-54.webp", cap: "54 款企业微信表情包全览" },
        { src: "./assets/cases/bowo-dr-anime1.webp", cap: "院线国漫《西北台区》" },
        { src: "./assets/cases/bowo-dr-live1.webp", cap: "真人短剧《2 毫秒救场》" },
        { src: "./assets/cases/bowo-ip-s01.webp", cap: "小蓝人 3D 科普动画" },
        { src: "./assets/cases/bowo-website.webp", cap: "20 周年企业官网提案" }
      ]
    },
    {
      id: "shenxin-stone", no: "02", track: "b2b", trackName: "工业制造与商业空间",
      client: "杭州申鑫奢石", title: "高端奢石展厅 60fps 大片与短剧",
      deliverShort: "60fps 实体大板长廊 · 原声口型短剧 · 30 集连载策划",
      cover: "./assets/feishu-covers/fc-05-shenxin.jpg",
      hoverVideo: "./assets/loops/loop-shenxin-v6.mp4",
      summary: "100% 忠实高端奢石展厅大板纹理与空间纵深，交付 60fps 震撼展厅大片、原生口型同步品牌短剧《石头不说谎》及 30 集行业短剧策划。",
      videos: [{ label: "奢石展厅大片 ＋ 短剧《石头不说谎》", src: "./assets/reels/reel-shenxin-v6.mp4", poster: "./assets/cases/cover-shenxin-v6.webp" }],
      deliverables: ["60fps 实体奢石展厅震撼宣传片", "原声口型同步品牌短剧《石头不说谎》第 1 集", "30 集连载选题策划 ＋ 多版平台封面"],
      stills: [
        { src: "./assets/cases/shenxin-hall.webp", cap: "奢石宫殿全景运镜" },
        { src: "./assets/cases/shenxin-corridor.webp", cap: "实体大板长廊实景还原" },
        { src: "./assets/cases/shenxin-goldwall.webp", cap: "鎏金奢石背景墙" },
        { src: "./assets/cases/shenxin-jade.webp", cap: "透光翡翠大板特写" },
        { src: "./assets/cases/shenxin-drama1.webp", cap: "《石头不说谎》剧照" }
      ]
    },
    {
      id: "xinghong-design", no: "03", track: "b2b", trackName: "工业制造与商业空间",
      client: "兴弘室内设计培训", title: "V4 真 4K60 旗舰宣传片 ＋ 反差爆款短剧",
      deliverShort: "真 4K60 横竖双版大片 · 玄武岩 3D 沙盘 · 真 4K 反差短剧",
      cover: "./assets/feishu-covers/fc-16-xinghong.jpg",
      hoverVideo: "./assets/loops/loop-xinghong.mp4?v=20261209b",
      summary: "为深圳华美居建材城实操培训品牌打造双引擎交付：V4 真 4K60 纯净字幕旗舰宣传片融合玄武岩暗金 3D 沙盘、CAD 蓝图线框一镜蜕变实景豪宅与 15 年一线创始人锁脸带教，同步交付 55 秒真 4K 反差爆款获客短剧《两块板材反杀拿大单》。",
      videos: [
        { label: "V4 真 4K60 旗舰宣传片", src: "./assets/reels/reel-xinghong-flagship.mp4?v=20261209b", poster: "./assets/cases/xh-maquette.webp" },
        { label: "真 4K 反差短剧《两块板材反杀》", src: "./assets/reels/reel-xinghong-drama.mp4?v=20261209b", poster: "./assets/cases/xh-drama.webp" }
      ],
      deliverables: [
        "V4 真 4K60 官网横屏 ＋ 竖屏投流双版旗舰宣传片",
        "Blender 4.2 玄武岩暗金 3D 沙盘 ＋ CAD 蓝图线框一镜蜕变实景空间",
        "55 秒真 4K 反差爆款获客短剧《两块板材反杀拿大单》",
        "16:9 / 3:4 / 9:16 多平台爆款封面与合规发布文案"
      ],
      stills: [
        { src: "./assets/cases/xh-maquette.webp", cap: "Blender 玄武岩暗金 3D 沙盘" },
        { src: "./assets/cases/xh-morph.webp", cap: "CAD 蓝图线框一镜蜕变实景餐厨" },
        { src: "./assets/cases/xh-materials.webp", cap: "建材城真材实料手感微距" },
        { src: "./assets/cases/xh-mentor.webp", cap: "15 年一线创始人双屏 1 对 1 带教" },
        { src: "./assets/cases/xh-living.webp", cap: "毛坯线框蜕变实景豪宅客厅" },
        { src: "./assets/cases/xh-drama.webp", cap: "真 4K 反差短剧《两块板材反杀》剧照三联" }
      ]
    },
    {
      id: "bakang-20th", no: "04", track: "health", trackName: "大健康与医疗品牌",
      client: "北京疤康 · 四城连锁医疗", title: "二十周年 4K 形象片 ＋ 反转微短剧",
      deliverShort: "4K 连锁品牌形象片 · 抖音反转短剧 · 3D 诊室提案",
      cover: "./assets/feishu-covers/fc-02-bakang.jpg",
      hoverVideo: "./assets/loops/loop-bakang-v5.mp4",
      summary: "服务京蓉汉穗四城连锁医疗品牌，交付二十周年 4K 超清品牌形象片、电影级反转微短剧《每月消失的周末》V2 及高精度锁脸剧照。",
      videos: [{ label: "二十周年 4K 形象片 ＋ 反转短剧精华", src: "./assets/reels/reel-bakang.mp4", poster: "./assets/cases/bakang-3d.webp" }],
      deliverables: ["二十周年 4K 连锁品牌形象宣传片", "抖音电影级反转微短剧《每月消失的周末》", "3D 诊室空间可视化 ＋ 高精度锁脸剧照"],
      stills: [
        { src: "./assets/cases/bakang-3d.webp", cap: "医疗 3D 空间与机理" },
        { src: "./assets/cases/bakang-skin.webp", cap: "微距修复质感可视化" },
        { src: "./assets/cases/bakang-s01.webp", cap: "形象片温暖叙事画面" },
        { src: "./assets/cases/bakang-s04.webp", cap: "现代专业诊疗环境" }
      ]
    },
    {
      id: "xpc-4k", no: "05", track: "drama", trackName: "4K 短剧与影视大片",
      client: "新片场 · 影视品牌样片", title: "4K 院线级大屏品牌旗舰宣传大片",
      deliverShort: "40 秒真 4K 大屏 · 204° 弧形 18 屏环幕 · 交响定音",
      cover: "./assets/feishu-covers/fc-03-xpc.jpg",
      hoverVideo: "./assets/loops/loop-xpc-v5.mp4",
      summary: "一线大案快切开场＋204° 弧形 18 屏 3D 环幕殿堂＋动态交互产品卡＋录音棚级配音与交响定音，专为品牌发布会与官网首屏镇场打造。",
      videos: [{ label: "4K 院线级大屏品牌宣传大片", src: "./assets/reels/reel-xpc.mp4", poster: "./assets/cases/xpc-epic.webp" }],
      deliverables: ["40 秒真 4K 院线级品牌旗舰大片", "204° 弧形 18 屏 3D 环幕视效", "录音棚级原声配音与交响混音"],
      stills: [
        { src: "./assets/cases/xpc-epic.webp", cap: "电影感大屏视觉开篇" },
        { src: "./assets/cases/xpc-studio.webp", cap: "弧形影视片场调度" },
        { src: "./assets/cases/xpc-camera.webp", cap: "电影机微距金属质感" },
        { src: "./assets/cases/xpc-sunset-car.webp", cap: "黄昏公路高动态镜头" }
      ]
    },
    {
      id: "brand-drama", no: "06", track: "drama", trackName: "4K 短剧与影视大片",
      client: "硅基野人 · 品牌 AI 短剧", title: "品牌 AI 短剧与漫剧全案（古风＋春节亲情＋红果带货）",
      deliverShort: "高燃古风漫剧 · 春节亲情红袜双短剧 · 红果带货反转",
      cover: "./assets/feishu-covers/fc-04-drama-v3.jpg",
      hoverVideo: "./assets/loops/loop-brand-drama-v8.mp4",
      summary: "覆盖古风高燃 AI 漫剧《正在打包皇上上门招驸马》V4、春节红袜子亲情反转带货双短剧（《妈妈的本命年》《嘴硬的老爸》）及红果风《复古圣诞袜》强钩子带货短剧，免去演员剧组成本，3–7 工作日交初稿。",
      videos: [
        { label: "古风漫剧《招驸马》＋ 品牌短剧精华", src: "./assets/reels/reel-brand-drama-v8.mp4", poster: "./assets/cases/cover-brand-drama-v8.webp" },
        { label: "《妈妈的本命年》春节亲情反转带货短剧", src: "./assets/reels/reel-brand-mom-socks.mp4?v=20261213", poster: "./assets/cases/bd-mom-socks.webp" },
        { label: "《嘴硬的老爸》春节亲情反转带货短剧", src: "./assets/reels/reel-brand-dad-socks.mp4?v=20261213", poster: "./assets/cases/bd-dad-socks.webp" },
        { label: "复古圣诞袜 · 红果强反转带货短剧", src: "./assets/reels/reel-brand-socks.mp4?v=20261210", poster: "./assets/cases/bd-socks.webp" }
      ],
      deliverables: [
        "古风高燃 AI 漫剧《皇上上门招驸马》V4 整片",
        "春节红袜子亲情反转带货双短剧（《妈妈的本命年》《嘴硬的老爸》）",
        "红果强钩子带货微短剧《复古圣诞袜》与多行业品牌短剧定制",
        "固定角色定妆表 ＋ 抖音视频号高点击封面"
      ],
      stills: [
        { src: "./assets/cases/bd-mom-socks.webp", cap: "春节亲情带货短剧 · 《妈妈的本命年》" },
        { src: "./assets/cases/bd-dad-socks.webp", cap: "春节亲情带货短剧 · 《嘴硬的老爸》" },
        { src: "./assets/cases/bd-socks.webp", cap: "复古圣诞袜 · 红果高转化反转带货短剧" },
        { src: "./assets/cases/bd-zfm-hall.webp", cap: "金銮殿大场景" },
        { src: "./assets/cases/bd-zfm-throne.webp", cap: "古风高燃特写光影" },
        { src: "./assets/cases/bd-zfm-warehouse.webp", cap: "电商打包现场反差穿越" },
        { src: "./assets/cases/bd-bk-corridor.webp", cap: "品牌微短剧电影调色" }
      ]
    },
    {
      id: "wuye-outfit", no: "07", track: "ecom", trackName: "电商服装与产品视觉",
      client: "品牌女装 · 服装电商实盘", title: "AI 同脸实景穿搭（80+ 条）与国风高定美学大片",
      deliverShort: "雪地木屋多实景换装 · 中式巨物/鹊桥仙 4K · 15 套高定写真",
      cover: "./assets/feishu-covers/fc-06-wuye.jpg?v=20261219-v3",
      hoverVideo: "./assets/loops/wuye-outfit-v5.mp4",
      summary: "锁定同一真人级虚拟模特人脸，凭单品实拍原衣图稳定量产 80+ 条雪地木屋、石墙、冬日暖光等多实景穿搭与街头口播带货，并进一步拓展至真 4K《中式意境巨物美学》、35 秒真 4K 古风诗词大片《鹊桥仙》及 2K 满配 15 套高级感写真 OOTD。",
      videos: [
        { label: "雪地木屋羽绒服实景穿搭（60fps 母版直出）", src: "./assets/reels/ecom-snow-cabin.mp4?v=20261219-v3", poster: "./assets/cases/ecom-snow-cabin.webp?v=20261219-v3" },
        { label: "雪地石墙冰蓝羽绒服穿搭（同脸换装演示）", src: "./assets/reels/ecom-snow-wall.mp4?v=20261219-v3", poster: "./assets/cases/ecom-snow-wall.webp?v=20261219-v3" },
        { label: "冬日暖光木屋毛绒穿搭（同脸室内实景）", src: "./assets/reels/ecom-cafe-fur.mp4?v=20261219-v3", poster: "./assets/cases/ecom-cafe-fur.webp?v=20261219-v3" },
        { label: "六大实景穿搭 ＋ AI 街头口播全闭环", src: "./assets/reels/reel-wuye-v6.mp4", poster: "./assets/cases/cover-wuye-outfit-v5.webp" },
        { label: "中式意境巨物美学（真 4K 国风大片）", src: "./assets/reels/reel-wuye-giant.mp4?v=20261213", poster: "./assets/cases/wuye-giant.webp" },
        { label: "《鹊桥仙》35 秒真 4K 古风诗词电影大片", src: "./assets/reels/reel-wuye-poem.mp4?v=20261213", poster: "./assets/cases/wuye-poem.webp" },
        { label: "15 套高级感写真 OOTD（2K 满配动态）", src: "./assets/reels/reel-wuye-ootd15.mp4?v=20261213", poster: "./assets/cases/wuye-ootd15.webp" }
      ],
      deliverables: [
        "同脸虚拟模特 × 雪地/木屋/街拍等多实景动态穿搭（稳定量产 80+ 条）与口播带货",
        "真 4K 品牌美学大片：《中式意境巨物美学》＋《鹊桥仙》古风诗词大片",
        "2K 满配 15 套高级感写真 OOTD 复刻与多平台主图动效包"
      ],
      stills: [
        { src: "./assets/cases/ecom-snow-cabin.webp?v=20261219-v3", cap: "雪地木屋实景羽绒服穿搭 · 自然光影" },
        { src: "./assets/cases/ecom-snow-wall.webp?v=20261219-v3", cap: "雪地石墙冰蓝羽绒服 · 同脸零塑料感" },
        { src: "./assets/cases/ecom-cafe-fur.webp?v=20261219-v3", cap: "暖光木屋冬日穿搭 · 毛绒肌理实拍质感" },
        { src: "./assets/cases/wuye-giant.webp", cap: "中式意境巨物美学 · 4K 电影级视觉" },
        { src: "./assets/cases/wuye-poem.webp", cap: "《鹊桥仙》35 秒真 4K 古风诗词大片" },
        { src: "./assets/cases/wuye-ootd15.webp", cap: "15 套高级感写真 OOTD · 全程同脸锁定" }
      ]
    },
    {
      id: "ssw-sports", no: "08", track: "venue", trackName: "实体门店与体育文旅",
      client: "长沙双水湾体育公园", title: "真 4K60 史诗贺岁大片 ＋ 离线 IP 全案",
      deliverShort: "4K60 横竖双版 · 2.5D 冠军视差 · 离线 HTML 提案",
      cover: "./assets/feishu-covers/fc-07-ssw.jpg",
      hoverVideo: "./assets/loops/loop-ssw-v5.mp4",
      summary: "真 4K60 帧横屏＋60fps 原生竖屏双版史诗贺岁大片，配套纯离线 HTML 交互品牌 IP 全案与 11 张场馆灯光精修商用大图。",
      videos: [{ label: "真 4K60 史诗贺岁大片精华", src: "./assets/reels/reel-ssw.mp4", poster: "./assets/cases/cover-ssw-v5.webp" }],
      deliverables: ["真 4K60 横屏 ＋ 60fps 竖屏双版贺岁大片", "纯离线 HTML 可交互品牌 IP 升级提案", "11 张场馆精修商用大图与多平台封面"],
      stills: [
        { src: "./assets/cases/ssw-imax.webp", cap: "场馆史诗灯光全景" },
        { src: "./assets/cases/ssw-legends.webp", cap: "羽球传奇 2.5D 视差卡点" },
        { src: "./assets/cases/ssw-venue3d.webp", cap: "场馆 3D 鸟瞰规划" },
        { src: "./assets/cases/ssw-fireworks.webp", cap: "跨年烟花盛典压轴" }
      ]
    },
    {
      id: "salmon-retail", no: "09", track: "venue", trackName: "实体门店与体育文旅",
      client: "辽源嘉峰皇冠三文鱼", title: "实体门店获客大片 ＋ 12 张美食精修",
      deliverShort: "门店获客旗舰片 · 门头去杂精修 · 12 张美团大图",
      cover: "./assets/feishu-covers/fc-08-salmon.jpg",
      hoverVideo: "./assets/loops/loop-salmon-v5.mp4",
      summary: "实体生鲜门店全套获客交付：门头摆正去空调外机精校旗舰宣传片，配 12 张暗黑石板法罗群岛冰鲜拼盘与三文鱼蛋糕商用大图。",
      videos: [{ label: "皇冠三文鱼门店获客旗舰大片", src: "./assets/reels/reel-salmon-v5.mp4", poster: "./assets/cases/cover-salmon-v5.webp" }],
      deliverables: ["1080P 门店获客旗舰宣传片（门头精校去杂）", "12 张冰鲜拼盘与创意三文鱼蛋糕美团大图", "抖音同城团购与朋友圈封面"],
      stills: [
        { src: "./assets/cases/salmon-blackgold.webp", cap: "黑金石板刺身旗舰主图" },
        { src: "./assets/cases/salmon-cake.webp", cap: "创意三文鱼生日蛋糕" },
        { src: "./assets/cases/salmon-platter.webp", cap: "法罗群岛厚切拼盘" },
        { src: "./assets/cases/salmon-counter.webp", cap: "明亮整洁明档实景还原" }
      ]
    },
    {
      id: "zhiang-box", no: "10", track: "ecom", trackName: "电商服装与产品视觉",
      client: "知昂户外车载保温箱", title: "100% 锁产品结构双画幅工业大片",
      deliverShort: "白底图变雪山荒野大片 · 16:9 ＋ 3:4 双版 · 10 张大图",
      cover: "./assets/feishu-covers/fc-09-zhiang.jpg",
      hoverVideo: "./assets/loops/loop-zhiang.mp4",
      summary: "仅凭 4 张白底产品图，零误差锁定箱体卡扣、棱角与比例，交付雪山荒野/越野后备箱/黑岩棚拍双画幅电影大片与 10 张商用大图。",
      videos: [{ label: "雪山荒野与黑岩工业设计大片", src: "./assets/reels/reel-zhiang.mp4", poster: "./assets/cases/zhiang-hero.webp" }],
      deliverables: ["16:9 官网横屏 ＋ 3:4 小红书竖屏双版大片", "雪山/越野车/露营/黑岩 10 张商用详情大图", "100% 锁定工业结构零穿帮人工质检"],
      stills: [
        { src: "./assets/cases/zhiang-hero.webp", cap: "火山黑岩工业设计主图" },
        { src: "./assets/cases/zhiang-snow.webp", cap: "雪山荒野实景质感" },
        { src: "./assets/cases/zhiang-trunk.webp", cap: "越野后备箱真实装载" },
        { src: "./assets/cases/zhiang-camp.webp", cap: "暮色湖畔露营大片" }
      ]
    },
    {
      id: "jingzhou-plaza", no: "11", track: "b2b", trackName: "工业制造与商业空间",
      client: "靖州鑫汇中央广场", title: "商业综合体旺铺招商大片与 3D 沙盘",
      deliverShort: "旺铺招商旗舰片 · 3D 鎏金区位沙盘 · 6 组空间精修",
      cover: "./assets/feishu-covers/fc-10-jz.jpg",
      hoverVideo: "./assets/loops/loop-jz-v5.mp4",
      summary: "面向商业综合体旺铺招商，输出竖屏招商旗舰大片、3D 鎏金城市区位沙盘与 6 组临街及三楼旺铺实景精修对比图。",
      videos: [{ label: "旺铺招商旗舰大片与 3D 沙盘", src: "./assets/reels/reel-jz-v5.mp4", poster: "./assets/cases/cover-jz-v5.webp" }],
      deliverables: ["商业综合体旺铺招商竖屏旗舰片", "3D 鎏金城市区位沙盘动画", "6 组旺铺实景精修商用大图"],
      stills: [
        { src: "./assets/cases/jz-plaza.webp", cap: "繁华夜景外立面精修" },
        { src: "./assets/cases/jz-mall.webp", cap: "中庭商业动线空间" },
        { src: "./assets/cases/jz-street.webp", cap: "临街金铺实景焕新" },
        { src: "./assets/cases/jz-s03.webp", cap: "3D 鎏金区位商圈" }
      ]
    },
    {
      id: "julan-eye", no: "12", track: "health", trackName: "大健康与医疗品牌",
      client: "橘蓝® · 大健康护眼", title: "4K 适老大字大片 ＋ 家庭短剧 ＋ 主图矩阵",
      deliverShort: "56 秒 4K 适老大片 · 真人家庭短剧 · 1:1 电商主图",
      cover: "./assets/feishu-covers/fc-11-julan.jpg",
      hoverVideo: "./assets/loops/loop-julan-v5.mp4",
      summary: "大健康单品三端视频全矩阵：56 秒 4K 适老大字版品牌大片、真人家庭反转短剧《老爸的小秘密》及 1:1 电商详情主图视频。",
      videos: [{ label: "4K 适老大字大片 ＋ 家庭短剧 ＋ 主图", src: "./assets/reels/reel-julan.mp4", poster: "./assets/cases/cover-julan-v5.webp" }],
      deliverables: ["56 秒 4K 适老大字版商业大片（V7.2）", "真人家庭反转短剧《老爸的小秘密》（V8.5）", "1:1 电商主图视频与质感棚拍图"],
      stills: [
        { src: "./assets/cases/julan-product.webp", cap: "产品工业质感棚拍" },
        { src: "./assets/cases/julan-splash.webp", cap: "植物成分高速液体动效" },
        { src: "./assets/cases/julan-morning.webp", cap: "温馨适老使用场景" },
        { src: "./assets/cases/julan-orbit.webp", cap: "眼部舒缓三维科技视觉" }
      ]
    },
    {
      id: "flu-cartoon", no: "13", track: "health", trackName: "大健康与医疗品牌",
      client: "医院 3D 卡通科普", title: "《流感小怪闯关失败》3D IP 科普大片",
      deliverShort: "原创 3D 角色体系 · 40 秒丝滑 1080P 科普动画",
      cover: "./assets/feishu-covers/fc-12-flu.jpg",
      hoverVideo: "./assets/loops/loop-flu-v5.mp4",
      summary: "原创反派 IP「流小霸」双皮肤定妆、「疫苗铠甲卫士」与一家五口 3D 角色体系，输出 40 秒 1080P 电影级健康科普轻喜剧动画。",
      videos: [{ label: "《流感小怪闯关失败》3D 科普动画", src: "./assets/reels/reel-flu-v5.mp4", poster: "./assets/cases/cover-flu-v5.webp" }],
      deliverables: ["全套原创 3D IP 角色定妆设定", "40 秒 1080P 3D 科普轻喜剧大片", "医院展板与公众号科普海报原图"],
      stills: [
        { src: "./assets/cases/flu-shield-v5.webp", cap: "疫苗铠甲卫士拦截" },
        { src: "./assets/cases/flu-family-v5.webp", cap: "一家五口原创角色" },
        { src: "./assets/cases/flu-skate-v5.webp", cap: "趣味动画追逐镜头" },
        { src: "./assets/cases/flu-boss-sheet.webp", cap: "反派与护卫角色设定" }
      ]
    },
    {
      id: "haoshi-laile", no: "14", track: "ecom", trackName: "电商服装与产品视觉",
      client: "好食来了", title: "全品类真 4K 鲜果五谷与科普带货矩阵（28 款）",
      deliverShort: "28 款稳定量产 · 鲜果＋五谷＋坚果肉食＋科普全覆盖",
      cover: "./assets/feishu-covers/fc-14-haoshi-v2.jpg",
      hoverVideo: "./assets/loops/loop-haoshi.mp4?v=20261209c",
      summary: "围绕生鲜与日常好食高转化带货打造的真 4K 全网通用矩阵：已稳定批量出品 28 款爆品（14 款当季鲜果＋创意五谷 4 条真 4K 如五常大米微缩小人国/黑土玉米/黄金小米/明绿豆＋外星人科普水果＋坚果果干烤肠＋应季指南），全片升级无黑底纯净字幕与零店名设计，随时换挂精选联盟高评分链接。",
      videos: [
        { label: "五常大米·微缩", src: "./assets/reels/reel-haoshi-rice.mp4?v=20261213", poster: "./assets/cases/haoshi-rice.webp" },
        { label: "黑土甜糯玉米", src: "./assets/reels/reel-haoshi-corn.mp4?v=20261213", poster: "./assets/cases/haoshi-corn.webp" },
        { label: "沁州黄金小米", src: "./assets/reels/reel-haoshi-millet.mp4?v=20261213", poster: "./assets/cases/haoshi-millet.webp" },
        { label: "外星科普苹果", src: "./assets/reels/reel-haoshi-alien-apple.mp4?v=20261213", poster: "./assets/cases/haoshi-alien-apple.webp" },
        { label: "丹东 99 红颜草莓", src: "./assets/reels/reel-haoshi-strawberry.mp4?v=20261209c", poster: "./assets/cases/haoshi-strawberry.webp" },
        { label: "智利车厘子", src: "./assets/reels/reel-haoshi-cherry.mp4?v=20261209c", poster: "./assets/cases/haoshi-cherry.webp" },
        { label: "陕西绿心猕猴桃", src: "./assets/reels/reel-haoshi-kiwi.mp4?v=20261209c", poster: "./assets/cases/haoshi-kiwi.webp" },
        { label: "海南贵妃芒", src: "./assets/reels/reel-haoshi-mango.mp4?v=20261209c", poster: "./assets/cases/haoshi-mango.webp" },
        { label: "黄金秋月梨", src: "./assets/reels/reel-haoshi-pear.mp4?v=20261210", poster: "./assets/cases/haoshi-pear.webp" },
        { label: "原色无漂白开心果", src: "./assets/reels/reel-haoshi-pistachio.mp4?v=20261209c", poster: "./assets/cases/haoshi-pistachio.webp" },
        { label: "富平霜降流心柿饼", src: "./assets/reels/reel-haoshi-persimmon.mp4?v=20261210", poster: "./assets/cases/haoshi-persimmon.webp" },
        { label: "火山石纯肉爆汁烤肠", src: "./assets/reels/reel-haoshi-sausage.mp4?v=20261209c", poster: "./assets/cases/haoshi-sausage.webp" }
      ],
      deliverables: [
        "28 款鲜果＋创意五谷＋坚果果干肉食＋外星科普全品类真 4K 带货母版（精选 12 款代表作试看）",
        "微缩小人国创意大片 ＋ 高速爆汁食欲微距 ＋ 无黑底纯净字幕升级",
        "微信直发高清版 ＋ 无字纯画面母版 ＋ 9:16 封面与合规挂车文案"
      ],
      stills: [
        { src: "./assets/cases/haoshi-rice.webp", cap: "东北五常稻花香大米 · 微缩小人国创意大片" },
        { src: "./assets/cases/haoshi-corn.webp", cap: "东北黑土甜糯玉米 · 蓝天凌空剥衣" },
        { src: "./assets/cases/haoshi-millet.webp", cap: "山西沁州黄金小米 · 倾泻流沙金粒" },
        { src: "./assets/cases/haoshi-alien-apple.webp", cap: "外星科普系列 · 阿克苏冰糖心苹果" },
        { src: "./assets/cases/haoshi-trio-cover.webp", cap: "四色鲜果真 4K 爆汁矩阵全景" },
        { src: "./assets/cases/haoshi-food-trio.webp", cap: "跨品类扩展 · 开心果 × 流心柿饼 × 火山石烤肠" },
        { src: "./assets/cases/haoshi-pear.webp", cap: "黄金秋月梨 · 脆甜爆汁微距" },
        { src: "./assets/cases/haoshi-persimmon.webp", cap: "富平霜降流心柿饼 · 蜜心拉丝特写" },
        { src: "./assets/cases/haoshi-strawberry.webp", cap: "丹东 99 红颜草莓 · 暴雪大棚与红心爆汁" },
        { src: "./assets/cases/haoshi-cherry.webp", cap: "智利车厘子 · 冰水黑紫脆响微距" }
      ]
    },
    {
      id: "salon-zhuji", no: "15", track: "venue", trackName: "实体门店与体育文旅",
      client: "诸暨手艺人 SALON", title: "十年老店 4K 反差爆款短剧 ＋ 重装实景全案",
      deliverShort: "V3 提速真 4K 反差短剧 · V7 真声质感 · V6 金线动效三片齐发",
      cover: "./assets/feishu-covers/fc-15-salon-v7.jpg",
      hoverVideo: "./assets/loops/loop-salon-drama-v3.mp4?v=20261210",
      summary: "严格遵守实体老店“100% 实景零假网图”红线，打造三线组合拳：最新 V3 提速爽感真 4K 反差获客短剧把磨砂隔间、免费拿铁花茶点心自然藏进强剧情里；配套 V7 主理人真声质感版与 V6 59 秒 60fps 建筑金线扫描炫酷加长版，完整覆盖种草引流与门面形象。",
      videos: [
        { label: "V3 提速真 4K 反差爆款短剧（最新定稿）", src: "./assets/reels/reel-salon-drama-v3.mp4?v=20261210", poster: "./assets/cases/salon-drama-1.webp" },
        { label: "V7 主理人真声质感实拍版", src: "./assets/reels/reel-salon-v7.mp4?v=20261210", poster: "./assets/cases/salon-v7-poster.webp" },
        { label: "V6 59 秒炫酷动效加长版（建筑金线扫描）", src: "./assets/reels/reel-salon-v6-59s.mp4", poster: "./assets/cases/cover-salon-v6.webp?v=v6" }
      ],
      deliverables: [
        "V3 提速爽感全片真 4K 反差获客短剧（实景植入磨砂私密工位与免费茶歇）",
        "V7 主理人真声质感实拍宣传片 ＋ V6 59 秒 1080P60 建筑金线扫描动效版",
        "红枫门头 / 原木大翻窗 / 360° 环形中岛 / 双窗头皮 SPA 全套精修与封面"
      ],
      stills: [
        { src: "./assets/cases/salon-drama-1.webp", cap: "4K 反差短剧 · 红枫门头高钩子开场" },
        { src: "./assets/cases/salon-drama-2.webp", cap: "4K 反差短剧 · 免费拿铁花茶与甜品茶歇实景" },
        { src: "./assets/cases/salon-drama-3.webp", cap: "4K 反差短剧 · 十年手艺老店重装收尾" },
        { src: "./assets/cases/salon-ext.webp?v=v6", cap: "红枫门头 × 原木悬挑大翻窗金线扫描" },
        { src: "./assets/cases/salon-lobby.webp?v=v6", cap: "360° 环形烫染中岛 · 14 席宽敞工位" },
        { src: "./assets/cases/salon-chairs.webp?v=v6", cap: "弧形暖木洗护长廊 × 双窗独立头皮 SPA" },
        { src: "./assets/cases/salon-facade.webp?v=v6", cap: "玫瑰花茶咖啡水吧 × 临窗真皮沙发茶歇" }
      ]
    },
    {
      id: "jieqi-kitchen", no: "16", track: "health", trackName: "大健康与医疗品牌",
      client: "节气厨房", title: "真假中药 3D 小人 ＋ 外星人实拍桑椹科普四片全案",
      deliverShort: "3D 拟人药材 · 35mm 电影女外星人实拍 · 四片全系标杆",
      cover: "./assets/feishu-covers/fc-17-jieqi.jpg",
      hoverVideo: "./assets/loops/loop-jieqi.mp4?v=20261209c",
      summary: "面向中医养生与药食同源赛道的四片全系标杆：涵盖超写实 3D 药材小人辨析《真假中药》、60 帧数据动效＋水彩动画《桑椹药食同源》，以及全新升级的 35mm 电影实拍感双片《桑椹到底有多离谱》（女外星人原生开口版＋纯科普爆梗对话版），全程锁脸自然开口。",
      videos: [
        { label: "真假中药 · 3D 药材小人科普", src: "./assets/reels/reel-jieqi-herb.mp4", poster: "./assets/cases/jieqi-herbs-1.webp" },
        { label: "桑椹搭配 · 药食同源与养生茶", src: "./assets/reels/reel-jieqi-mulberry.mp4", poster: "./assets/cases/jieqi-mulberry-1.webp" },
        { label: "桑椹离谱科普 · 35mm 电影女外星人版", src: "./assets/reels/reel-jieqi-alien-drama.mp4?v=20261209c", poster: "./assets/cases/jieqi-alien-drama.webp" },
        { label: "桑椹离谱科普 · 纯科普爆梗对话版", src: "./assets/reels/reel-jieqi-alien-science.mp4?v=20261209c", poster: "./assets/cases/jieqi-alien-science.webp" }
      ],
      deliverables: [
        "《真假中药·3D 药材小人版》真 4K 超采科普成片与 5 组外形对比卡",
        "《桑椹搭配·药食同源》60 帧数据动效、水彩冻干动画与 3 款手绘茶方卡",
        "《桑椹到底有多离谱》35mm 电影实拍女外星人版 ＋ 纯科普爆梗对话双片（原生开口锁脸）",
        "全系四片微信直发版 ＋ 1080P 无字纯画面母版 ＋ 9:16 竖屏爆款封面与文案"
      ],
      stills: [
        { src: "./assets/cases/jieqi-trio-cover.webp", cap: "节气厨房 · 中药小人与桑椹茶饮全景" },
        { src: "./assets/cases/jieqi-alien-drama.webp", cap: "35mm 电影实拍 · 女外星人果园探秘与三壶桑椹茶室" },
        { src: "./assets/cases/jieqi-alien-science.webp", cap: "爆梗科普对话 · 铁桶桑椹对比蓝莓与巨型桑椹实拍" },
        { src: "./assets/cases/jieqi-herbs-1.webp", cap: "五组中药双胞胎 3D 拟人同框" },
        { src: "./assets/cases/jieqi-herbs-2.webp", cap: "丹参 · 麦冬 · 黄芪超写实纹理细节" },
        { src: "./assets/cases/jieqi-mulberry-1.webp", cap: "花青素微距 × 水彩冻干 × 酥脆断面" },
        { src: "./assets/cases/jieqi-mulberry-2.webp", cap: "三款经典药食同源养生茶实景" },
        { src: "./assets/cases/jieqi-covers.webp", cap: "四片 9:16 竖屏爆款封面合集" }
      ]
    },
    {
      id: "hanlinfu-estate", no: "17", track: "b2b", trackName: "工业制造与商业空间",
      client: "中建·翰林府", title: "精装样板间 AI 补软装漫游宣传片",
      deliverShort: "空房实拍 AI 补软装 · 100% 不动硬装 · 66 秒横屏楼盘漫游",
      cover: "./assets/feishu-covers/fc-18-hanlinfu.jpg",
      hoverVideo: "./assets/loops/loop-hanlinfu.mp4?v=20261213",
      summary: "基于客户实拍精装空房样板间照片，严守“只补软装、不动硬装与户型结构”红线，用 AI 补齐温馨居住感并生成 66 秒 16:9 流畅漫游宣传片，配套沉稳旁白、原创配乐、户型面积标牌与合规广告法免责提示。",
      videos: [
        { label: "中建·翰林府 66 秒精装样板间宣传片", src: "./assets/reels/reel-hanlinfu.mp4?v=20261213", poster: "./assets/cases/hlf-02.webp" }
      ],
      deliverables: [
        "16:9 1080P 66 秒精装样板间全景漫游宣传片（含微信直发版）",
        "实拍空房 AI 补软装精修（100% 忠实原始硬装、窗位与空间尺度）",
        "园区/江景/配套实拍运镜 ＋ 广告法合规免责与面积标注"
      ],
      stills: [
        { src: "./assets/cases/hlf-02.webp", cap: "实拍样板间 AI 补齐餐客厅软装" },
        { src: "./assets/cases/hlf-03.webp", cap: "119㎡ 户型实景软装与面积标牌" },
        { src: "./assets/cases/hlf-01.webp", cap: "社区园林景观实景运镜" },
        { src: "./assets/cases/hlf-04.webp", cap: "周边教育配套实拍展示" }
      ]
    },
    {
      id: "hengxiutang-rose", no: "18", track: "health", trackName: "大健康与医疗品牌",
      client: "恒修堂 · 冻干墨红玫瑰", title: "新品上市 4K 实拍精剪与原声旁白宣传片",
      deliverShort: "48 段 4K 实拍精剪 · 冲泡绽放微距 · 温柔旁白与原创配乐",
      cover: "./assets/feishu-covers/fc-19-hengxiutang.jpg",
      hoverVideo: "./assets/loops/loop-hengxiutang.mp4?v=20261213",
      summary: "结合品牌方 48 段 4K 实拍花茶素材与 AI 编排旁白配乐，按开罐、挑花、冲泡绽放、茶汤透亮到捧杯品饮的叙事节奏精剪 45 秒竖屏新品宣传片，零虚假包装、合规表述直达种草转化。",
      videos: [
        { label: "恒修堂冻干墨红玫瑰 · 45 秒实拍旁白宣传片", src: "./assets/reels/reel-hengxiutang.mp4?v=20261213", poster: "./assets/cases/hxt-02.webp" }
      ],
      deliverables: [
        "45 秒 9:16 竖屏新品上市实拍旁白宣传片（高清版＋微信直发版）",
        "48 段 4K 实拍素材精准选镜、旋正校色与节奏精剪",
        "温柔女声原声旁白 ＋ 定制纯音乐配乐 ＋ 逐句纯净字幕"
      ],
      stills: [
        { src: "./assets/cases/hxt-01.webp", cap: "实拍开罐与冻干整朵花冠" },
        { src: "./assets/cases/hxt-02.webp", cap: "云南高原冻干墨红玫瑰细节" },
        { src: "./assets/cases/hxt-03.webp", cap: "沸水冲泡瞬间花瓣舒展与透亮茶汤" },
        { src: "./assets/cases/hxt-04.webp", cap: "杯中绽放微距与品牌落版" }
      ]
    },
    {
      id: "dairy-tvc-demo", no: "19", track: "ecom", trackName: "电商服装与产品视觉",
      client: "乳品快消 · CG 广告技术样片", title: "4K60 流体 CG 广告 ＋ 千万级草原 TVC 分镜静帧与动效",
      deliverShort: "4K60 流体特效 · 线稿直出 4K 商业静帧 · 2000fps 奶浪动效",
      cover: "./assets/feishu-covers/fc-21-dairy.jpg",
      hoverVideo: "./assets/loops/loop-dairy-cg.mp4?v=20261213",
      summary: "面向快消与乳品大牌比稿打造的顶尖视效技术演示样片（非品牌官方投放）：包含 28 秒真 4K60 流体分子 CG 创意广告，以及由手绘分镜草图直出的 5 帧千万级 4K 黄金晨光草原 TVC 静帧与 2000fps 雕塑奶浪动态实演。",
      videos: [
        { label: "4K60 乳品流体 CG 级创意广告（技术样片）", src: "./assets/reels/reel-dairy-cg.mp4?v=20261213", poster: "./assets/cases/dairy-01.webp" },
        { label: "千万级 TVC 奶液翻腾与丝绸涟漪动态实演", src: "./assets/reels/reel-dairy-wave.mp4?v=20261213", poster: "./assets/cases/dairy-05.webp" }
      ],
      deliverables: [
        "28 秒真 4K60 流体特效 CG 级创意广告技术样片（非官方商业投放）",
        "手绘线稿直出 5 帧千万级国际 TVC 4K 晨光草原商业静帧（零抠图感）",
        "2000fps 高速奶浪翻腾与丝绸俯视涟漪动态镜头实演"
      ],
      stills: [
        { src: "./assets/cases/dairy-01.webp", cap: "4K60 乳品流体分子特效 CG 视觉" },
        { src: "./assets/cases/dairy-02.webp", cap: "草原黄金晨光逆光融合商业静帧" },
        { src: "./assets/cases/dairy-03.webp", cap: "低机位晨光草坪人物动态静帧" },
        { src: "./assets/cases/dairy-04.webp", cap: "航拍大地艺术 · 野雏菊时钟奇观" },
        { src: "./assets/cases/dairy-05.webp", cap: "2000fps 黄金逆光雕塑奶浪微距" },
        { src: "./assets/cases/dairy-06.webp", cap: "俯视丝绸奶液层叠涟漪商业视觉" }
      ]
    },
    {
      id: "seven-cities-4k", no: "20", track: "venue", trackName: "实体门店与体育文旅",
      client: "七城 4K 圆弧文旅视觉大片", title: "杭州 / 长沙 / 北京 / 三亚等 7 座城市真 4K 地标大片",
      deliverShort: "7 座城市齐发 · 真 4K 原曲卡点弧光转场 · 适配文旅政务宣传",
      cover: "./assets/feishu-covers/fc-22-cities.jpg",
      hoverVideo: "./assets/loops/loop-cities-4k.mp4?v=20261213",
      summary: "面向城市文旅、景区推广与地方品牌形象打造的七城真 4K 弧线视觉大片系列（覆盖杭州、长沙、北京、三亚、诸暨、连云港、怀化），以标志性地标、非遗美食与夜景华灯严卡鼓点无缝弧光转场，可快速定制任意城市或景区专属版。",
      videos: [
        { label: "人间杭州", src: "./assets/reels/reel-city-hangzhou.mp4?v=20261213", poster: "./assets/cases/city-hz.webp" },
        { label: "烟火长沙", src: "./assets/reels/reel-city-changsha.mp4?v=20261213", poster: "./assets/cases/city-cs.webp" },
        { label: "古都北京", src: "./assets/reels/reel-city-beijing.mp4?v=20261213", poster: "./assets/cases/city-bj.webp" },
        { label: "浪漫三亚", src: "./assets/reels/reel-city-sanya.mp4?v=20261213", poster: "./assets/cases/city-sy.webp" },
        { label: "大美诸暨", src: "./assets/reels/reel-city-zhuji.mp4?v=20261213", poster: "./assets/cases/city-zj.webp" },
        { label: "山海连云港", src: "./assets/reels/reel-city-lianyungang.mp4?v=20261213", poster: "./assets/cases/city-lyg.webp" },
        { label: "大美怀化", src: "./assets/reels/reel-city-huaihua.mp4?v=20261213", poster: "./assets/cases/city-hh.webp" }
      ],
      deliverables: [
        "7 座城市真 4K 20 秒圆弧视觉大片（杭州/长沙/北京/三亚/诸暨/连云港/怀化）",
        "城市地标、四季风光、非遗文化与夜色华灯严卡鼓点弧光转场",
        "支持 3–5 天按任意城市/景区/园区定制专属 4K 宣传大片与海报"
      ],
      stills: [
        { src: "./assets/cases/city-hz.webp", cap: "人间杭州 · 三潭印月与西湖晨光" },
        { src: "./assets/cases/city-cs.webp", cap: "烟火长沙 · 岳麓枫林漫山红遍" },
        { src: "./assets/cases/city-bj.webp", cap: "古都北京 · 景山牡丹与紫禁金辉" },
        { src: "./assets/cases/city-sy.webp", cap: "浪漫三亚 · 椰林晚霞鎏金海岸" },
        { src: "./assets/cases/city-zj.webp", cap: "大美诸暨 · 五泄飞瀑银练石崖" },
        { src: "./assets/cases/city-lyg.webp", cap: "山海连云港 · 海州古城黛瓦飞檐" },
        { src: "./assets/cases/city-hh.webp", cap: "大美怀化 · 皇都鼓楼与雪峰云海" }
      ]
    },
    {
      id: "guohuo-dramas", no: "21", track: "drama", trackName: "4K 短剧与影视大片",
      client: "国货品牌 · 情感带货微短剧", title: "强冲突情感反转带货短剧矩阵（3 支爆款全案）",
      deliverShort: "新疆棉红袜撕合同 · 铁盒太奶霜 · 春节婆媳黑金糊",
      cover: "./assets/feishu-covers/fc-23-guohuo-drama.jpg",
      hoverVideo: "./assets/loops/loop-guohuo-drama.mp4?v=20261219",
      summary: "面向国货日用、护肤与年货食品打造的强情绪冲突带货微短剧矩阵：以真实职场与家庭反转剧情抓住前 3 秒完播，把产品卖点自然嵌进高潮剧情，全程 AI 锁脸无演员剧组成本，快速批量测试投流爆款。",
      videos: [
        { label: "新疆棉红袜撕合同", src: "./assets/reels/reel-guohuo-socks.mp4?v=20261219", poster: "./assets/cases/gh-socks-1.webp" },
        { label: "万紫千红铁盒太奶霜", src: "./assets/reels/reel-guohuo-cream.mp4?v=20261219", poster: "./assets/cases/gh-cream-1.webp" },
        { label: "春节婆媳黑金糊", src: "./assets/reels/reel-guohuo-paste.mp4?v=20261219", poster: "./assets/cases/gh-paste-1.webp" }
      ],
      deliverables: [
        "3 支强情绪反转带货微短剧成片（新疆棉红袜 / 铁盒太奶霜 / 春节婆媳黑金糊）",
        "固定主角跨镜锁脸 ＋ 电影级打光运镜 ＋ 原生情绪配音",
        "全套 3:4 与 4:3 高点击剧场封面 ＋ 多平台投流文案"
      ],
      stills: [
        { src: "./assets/cases/gh-socks-1.webp", cap: "《新疆棉红袜撕合同》· 外商施压剪标冲突开场" },
        { src: "./assets/cases/gh-socks-2.webp", cap: "《新疆棉红袜撕合同》· 老厂长当场撕碎合同高燃瞬间" },
        { src: "./assets/cases/gh-cream-1.webp", cap: "《铁盒太奶霜》· 专柜冲突孙女护奶奶" },
        { src: "./assets/cases/gh-cream-2.webp", cap: "《铁盒太奶霜》· 老作坊铜锅熬脂品牌溯源" },
        { src: "./assets/cases/gh-paste-1.webp", cap: "《春节婆媳黑金糊》· 温情家庭生活剧场" },
        { src: "./assets/cases/gh-paste-2.webp", cap: "《春节婆媳黑金糊》· 浓稠热气高食欲特写" }
      ]
    }
  ]
};
