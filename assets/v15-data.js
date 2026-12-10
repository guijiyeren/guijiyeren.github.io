/* ==========================================================================
   SILICON SAVAGE (硅基野人) · V15 统一飞书 15 海报案例库（Apple / Xiaomi 高定版）
   - 12 张直接沿用飞书《10｜行业商业案例》原版暗黑海报封面 + 3 张完全同语法补齐
   - 5 大赛道 × 3 组 = 15 组真实商业交付，零自测残留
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
    { id: "wuye-outfit",   tab: "雾野柚柚实盘",  title: "雾野柚柚 · 72+ 条实景穿搭与口播闭环",   cover: "./assets/cases/cover-wuye-outfit-v5.webp", video: "./assets/loops/wuye-outfit-v5.mp4" }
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
      client: "硅基野人 · 品牌 AI 短剧", title: "品牌 AI 短剧与漫剧全案（古风＋4K 科幻＋红果带货）",
      deliverShort: "高燃古风漫剧 · 4K 锁脸科幻短剧 · 红果带货反转短剧",
      cover: "./assets/feishu-covers/fc-04-drama-v2.jpg",
      hoverVideo: "./assets/loops/loop-brand-drama-v8.mp4",
      summary: "覆盖古风高燃 AI 漫剧《正在打包皇上上门招驸马》V4、4K 跨镜锁脸科幻反转短剧及红果风《复古圣诞袜》强钩子带货短剧，免去演员剧组成本，3–7 工作日交初稿。",
      videos: [
        { label: "古风漫剧《招驸马》＋ 品牌短剧精华", src: "./assets/reels/reel-brand-drama-v8.mp4", poster: "./assets/cases/cover-brand-drama-v8.webp" },
        { label: "4K 锁脸科幻反转短剧（跨镜同脸同框）", src: "./assets/reels/reel-brand-scifi-4k.mp4?v=20261210", poster: "./assets/cases/bd-scifi-4k.webp" },
        { label: "复古圣诞袜 · 红果强反转带货短剧", src: "./assets/reels/reel-brand-socks.mp4?v=20261210", poster: "./assets/cases/bd-socks.webp" }
      ],
      deliverables: [
        "古风高燃 AI 漫剧《皇上上门招驸马》V4 整片",
        "4K 跨镜头锁脸科幻反转短剧（同脸同框零漂移）",
        "红果强钩子带货微短剧《复古圣诞袜》与多行业品牌短剧定制",
        "固定角色定妆表 ＋ 抖音视频号高点击封面"
      ],
      stills: [
        { src: "./assets/cases/bd-scifi-4k.webp", cap: "4K 锁脸科幻反转短剧 · 同脸同框零漂移" },
        { src: "./assets/cases/bd-socks.webp", cap: "复古圣诞袜 · 红果高转化反转带货短剧" },
        { src: "./assets/cases/bd-zfm-hall.webp", cap: "金銮殿大场景" },
        { src: "./assets/cases/bd-zfm-throne.webp", cap: "古风高燃特写光影" },
        { src: "./assets/cases/bd-zfm-warehouse.webp", cap: "电商打包现场反差穿越" },
        { src: "./assets/cases/bd-bk-corridor.webp", cap: "品牌微短剧电影调色" }
      ]
    },
    {
      id: "wuye-outfit", no: "07", track: "ecom", trackName: "电商服装与产品视觉",
      client: "雾野柚柚 · 服装电商实盘", title: "AI 同脸六大实景穿搭（72+ 条）与口播带货",
      deliverShort: "一图换装 6 大实景 · 已量产 72+ 条 · AI 模特口播",
      cover: "./assets/feishu-covers/fc-06-wuye.jpg",
      hoverVideo: "./assets/loops/wuye-outfit-v5.mp4",
      summary: "锁定同一真人级虚拟模特人脸，仅凭单品实拍原衣图批量生成雪地/夜景/书店/木门六大实景穿搭视频与 AI 模特街头口播带货全闭环。",
      videos: [
        { label: "六大实景穿搭 ＋ AI 街头口播全闭环", src: "./assets/reels/reel-wuye-v6.mp4", poster: "./assets/cases/cover-wuye-outfit-v5.webp" },
        { label: "三场景服装电商主图动效快览", src: "./assets/loops/wuye-ecom-v5.mp4", poster: "./assets/cases/cover-wuye-ecom-v5.webp" }
      ],
      deliverables: ["同脸虚拟模特 × 六大实景动态穿搭（稳定量产 72+ 条）", "AI 模特开口讲卖点街头口播带货视频", "三平台主图与 5 秒展示动效包"],
      stills: [
        { src: "./assets/cases/wuye-outfit-s1.webp", cap: "都市夜景羽绒服街拍" },
        { src: "./assets/cases/wuye-outfit-s2.webp", cap: "书店木梯穿搭细节" },
        { src: "./assets/cases/wuye-outfit-s3.webp", cap: "木门试衣间氛围感" },
        { src: "./assets/cases/wuye-ecom-s1.webp", cap: "高转化电商详情主图" }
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
      client: "好食来了", title: "全品类真 4K 鲜果好食爆汁带货矩阵",
      deliverShort: "17 款稳定量产 · 鲜果＋坚果果干肉食全覆盖 · 全网通用",
      cover: "./assets/feishu-covers/fc-14-haoshi.jpg",
      hoverVideo: "./assets/loops/loop-haoshi.mp4?v=20261209c",
      summary: "围绕生鲜与日常好食高转化带货打造的真 4K 全网通用矩阵：已稳定批量出品 17 款爆品（14 款当季鲜果含最新黄金秋月梨＋原色开心果、富平流心柿饼、火山石纯肉烤肠等跨品类好食），全片升级无黑底纯净字幕与零店名设计，随时换挂精选联盟高评分链接。",
      videos: [
        { label: "丹东 99 红颜草莓", src: "./assets/reels/reel-haoshi-strawberry.mp4?v=20261209c", poster: "./assets/cases/haoshi-strawberry.webp" },
        { label: "智利车厘子", src: "./assets/reels/reel-haoshi-cherry.mp4?v=20261209c", poster: "./assets/cases/haoshi-cherry.webp" },
        { label: "陕西绿心猕猴桃", src: "./assets/reels/reel-haoshi-kiwi.mp4?v=20261209c", poster: "./assets/cases/haoshi-kiwi.webp" },
        { label: "海南贵妃芒", src: "./assets/reels/reel-haoshi-mango.mp4?v=20261209c", poster: "./assets/cases/haoshi-mango.webp" },
        { label: "黄金秋月梨（新品）", src: "./assets/reels/reel-haoshi-pear.mp4?v=20261210", poster: "./assets/cases/haoshi-pear.webp" },
        { label: "原色无漂白开心果", src: "./assets/reels/reel-haoshi-pistachio.mp4?v=20261209c", poster: "./assets/cases/haoshi-pistachio.webp" },
        { label: "富平霜降流心柿饼", src: "./assets/reels/reel-haoshi-persimmon.mp4?v=20261210", poster: "./assets/cases/haoshi-persimmon.webp" },
        { label: "火山石纯肉爆汁烤肠", src: "./assets/reels/reel-haoshi-sausage.mp4?v=20261209c", poster: "./assets/cases/haoshi-sausage.webp" }
      ],
      deliverables: [
        "17 款鲜果＋坚果/果干/肉食全品类真 4K 带货母版（精选 8 款跨品类代表作试看）",
        "微距高速爆汁食欲画面 ＋ 产地溯源电影质感 ＋ 无黑底纯净字幕升级",
        "微信直发高清版 ＋ 无字纯画面母版 ＋ 9:16 封面与合规挂车文案"
      ],
      stills: [
        { src: "./assets/cases/haoshi-trio-cover.webp", cap: "四色鲜果真 4K 爆汁矩阵全景" },
        { src: "./assets/cases/haoshi-food-trio.webp", cap: "跨品类扩展 · 开心果 × 流心柿饼 × 火山石烤肠" },
        { src: "./assets/cases/haoshi-pear.webp", cap: "黄金秋月梨 · 脆甜爆汁微距新品" },
        { src: "./assets/cases/haoshi-persimmon.webp", cap: "富平霜降流心柿饼 · 蜜心拉丝特写" },
        { src: "./assets/cases/haoshi-pistachio.webp", cap: "原色无漂白开心果 · 手剥翠绿果仁微距" },
        { src: "./assets/cases/haoshi-sausage.webp", cap: "火山石纯肉爆汁烤肠 · 铸铁烤炙焦脆剪开" },
        { src: "./assets/cases/haoshi-strawberry.webp", cap: "丹东 99 红颜草莓 · 暴雪大棚与红心爆汁" },
        { src: "./assets/cases/haoshi-cherry.webp", cap: "智利车厘子 · 冰水黑紫脆响微距" },
        { src: "./assets/cases/haoshi-kiwi.webp", cap: "陕西绿心猕猴桃 · 翡翠绿迎光爆汁" },
        { src: "./assets/cases/haoshi-mango.webp", cap: "海南贵妃芒 · 热带金黄格切浓香" },
        { src: "./assets/cases/haoshi-more.webp", cap: "冰糖心苹果 × 云南蓝莓 × 年货礼盒批量矩阵" }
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
    }
  ]
};
