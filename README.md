# 一梦江愁 · 李煜词境

> 名字化自《虞美人》的「问君能有几多愁？恰似一江春水向东流」——取「一江」之水，写尽一场「梦」里的愁。
>
> 这是一个以李煜（937—978）为主线的中文沉浸式文史站点。读者以第一人称「梦客」的身份翻开一本水墨书，沿 937—978 的时间轴读词、看生平、逛意象、听吟诵、走行迹，最后在笺语墙留下一句话。站内任何一处都能叫出 AI 侍读「梦客」追问：他以李煜本人的口吻作答，答必给出处——点明哪本书、哪一卷，可点开原典核对；查不到就直说「史料未载」；各书记载不一时把分歧摆出来，不替读者下结论。

- 在线演示：<https://web-production-e6033138.up.railway.app>
- 演示视频：<https://v.douyin.com/xYcEVjCfTfs/>
- 代码仓库：<https://github.com/compensate-dev/---->
- 技术文档：[docs/技术文档.pdf](docs/技术文档.pdf)（22 页，含评分对照与接口契约）

---

## 一、内容规模

| 类别 | 规模 | 数据文件 |
| --- | --- | --- |
| 词作 | 22 首（原文、译意、背景、意象、韵脚标注），书架 22 卷 | [`data/liyu-data.json`](data/liyu-data.json) |
| 史 | 470 卷四库史书全文，切 5059 块，3949 条 2048 维向量 | [`data/history/`](data/history/) |
| 地 | 金陵、钟山、洪州、采石矶、江舟、汴京、北邙山七站水墨地图 | `liyu-data.json` |
| 人 | 16 位人物档案卡 | [`data/facts.json`](data/facts.json) |
| 时间轴 | 937—978 十段生平 | `liyu-data.json` |
| 书法 | 20 幅李煜词句习帖（二维画廊 + 三维回廊） | [`js/ink-collection.js`](js/ink-collection.js) |
| 填词 | 14 个词牌练习谱（断句、平仄、押韵逐字提示） | [`js/ci-patterns.js`](js/ci-patterns.js) |
| 文创 | 六件概念器物（仅陈列，不售卖） | [`dev/atelier/products.js`](dev/atelier/products.js) |
| 教辅 | 每首词的韵脚、手法、意象标注与诵读学案 | [`data/teaching/poem-meta.json`](data/teaching/poem-meta.json) |

站内 22 首词作：虞美人·春花秋月何时了、浪淘沙令·帘外雨潺潺、相见欢·无言独上西楼、相见欢·林花谢了春红、破阵子·四十年来家国、乌夜啼·昨夜风兼雨、望江南·多少恨、望江南·多少泪、望江南·闲梦远、清平乐·别来春半、玉楼春·晚妆初了明肌雪、一斛珠·晓妆初过、捣练子令·深院静、长相思·一重山、菩萨蛮·花明月暗笼轻雾、子夜歌·人生愁恨何能免、浪淘沙·往事只堪哀、虞美人·风回小院庭芜绿、谢新恩·冉冉秋光留不住、临江仙·樱桃落尽春归去、渔父·浪花有意千里雪、阮郎归·呈郑王十二弟。

## 二、页面与阅读动线

共 9 个页面。首页为总入口，推荐按「叙事 → 词学 → 文创」的顺序阅读（首页有蒙版聚光灯分步引导，第 4 步高亮 AI 梦客印章）：

```mermaid
flowchart LR
    A[首页] --> B[南唐卷首]
    B --> C[江山旧梦]
    C --> D[帘外余音]
    D --> E[春水长流]
    E --> F[笺语墙]
    A -.-> G[词学书斋]
    A -.-> H[水墨行迹]
    A -.-> I[文创雅集]
```

### 2.1 首页（`index.html`）

开场是遮罩揭示动画，揭幕后进入「李煜词选」水墨场景：天空、远山、城阙、孤舟、四阕名句翻页（页角 01/04）。三扇门分别通向南唐卷首、词学书斋、文创雅集，都保留原生链接，脚本未加载时也能直接进站。顶栏有「听曲」「小序」「重温序章」；背景音乐为《弱水三千（箫与笛）》（`assets/audio/home-background.flac`），支持断点续播——从首页去子页面时暂停、回首页从原进度继续，遮罩揭示动画结束后自动开始播放。

### 2.2 叙事 · 南唐卷首（[`pages/story.html`](pages/story.html)）

纸伞开场：一把用 Three.js 建模的纸伞入场，在空中旋转后落到底面化作轮盘，旋转它来选择进入叙事。叙事正文是水墨折页，随滚动逐段展开；页内嵌入书法视频背景（`assets/video/calligraphy-background.mp4`）。页面背景音乐与叙事其他各页共用 `background-music.mp3`，支持跨页续播。

### 2.3 江山旧梦（[`pages/life.html`](pages/life.html)）

937—978 时间轴，十段生平：937 金陵初生、954 东宫琴瑟（娥皇入府）、961 即位、964 昭惠长恨（大周后逝）、971 去唐号称江南国主、974 采石浮桥（宋军渡江）、975 金陵城破、976 汴京囚居、978 七夕绝唱、978 北邙归处。每段支持年份锚点直达（如 `life.html#y975`）；首屏右侧有「水墨行迹」入口签，悬停展开提示、16 秒自动收起，可从三维地图原路返回。

### 2.4 帘外余音（[`pages/wanxiang.html`](pages/wanxiang.html)）

视频首屏（`wanxiang-hero.mp4`）加竖排大字水印；主体是意象图谱与 16 位人物肖像卡（李昪、李璟、李煜、钟皇后、周娥皇、小周后、周宗、李弘冀、李从善、李从谦、李仲寓、李仲宣、陈乔、赵匡胤、赵光义、樊若水）。页末「从词到物」通向文创雅集。

### 2.5 水墨行迹（[`pages/map.html`](pages/map.html)）

全屏纸片式三维水墨地图（Three.js）：金陵宫阙、钟山林泉、洪州城郭、采石矶崖、一叶江舟、汴京小楼、北邙松柏七站加一个全景机位。拖拽旋转、点朱砂点或底部「按年顺游」指引即可飞往各站，站内配人事卡；墨形用预抠图面片叠出浮雕纵深，水面是实时着色器。纹理预生成在 [`js/map-textures.js`](js/map-textures.js)，零网络请求。

### 2.6 词学书斋（[`pages/learn.html`](pages/learn.html)）

大厅三选课（书法评鉴、填词写作、吟诵练习），悬浮词句随选课切换：

- **书法展厅**：20 幅李煜词句习帖。二维画廊可滚动浏览，点「步入回廊」进入三维雨天庭院——雨丝、迎雨面水洼波纹、湿润反光石板、晚霞云雾、摇灯、落叶、浮萍、枯荷、太湖石与红枫俱全；支持漫步／观庭／总览三种视角与展签导航。回廊内配兰亭伴奏（`lanting-accompaniment.mp3`）和音乐播放器。
- **书法评鉴**：上传临作照片（20MB 以内 JPG/PNG/WebP，本地重编码后再发送），视觉模型按笔画、结体、章法评阅。
- **填词写作**：14 个词牌任选，逐字提示断句、平仄、押韵；写一字可「李煜续写」，四字以上可请李煜评分；逐句校谱、分色预览、换稿、采纳与撤销；古音仅常用字初校，生僻字标「待考」。词谱与后端续写共用 [`js/ci-patterns.js`](js/ci-patterns.js) 同一底本。
- **吟诵练习**：录音上传，按时长、停连、强弱点评；无模型时退回本机节奏分析。

### 2.7 文创雅集（[`pages/wenwu.html`](pages/wenwu.html)）

六件概念器物：浣花春水笺、月钩梧桐签、春水东流卷、春花秋月帖、落花流水纹、「煜」字小印。每卡可问梦客；部分器物带滚动展映（书签月钩、印章散合、胶带落花为预渲染序列帧）。页面只做概念陈列，不卖、不标价、无购买入口。

### 2.8 春水长流与笺语墙（[`pages/finale.html`](pages/finale.html)、[`pages/jianyu.html`](pages/jianyu.html)）

春水长流（原「终幕」）是 978 年七夕的滚动叙事，配主题曲 `finale-theme.mp3`，滚到底有「去笺语墙」；笺语墙独立成页，可提笔留言、请梦客回一句、分享（回复与分享文案只使用站内已有词句）。留言只上传读者主动点下的那一条。

## 三、AI 梦客

前端经同源 `POST /api/guide` 调用，`action` 区分意图；所有模型密钥只留在服务端。每个页面自动识别上下文（南唐卷首、词学书斋、江山旧梦、帘外余音、水墨行迹、概念器物铺、春水长流、笺语墙），梦客的开场白、示例问题与导览气泡随页面切换。

### 3.1 面板与跨页记忆

面板有四个主模式：问答、查词、三阶导学、核对引文，另有意象对读与随堂小测入口。每条回答带「听」按钮（站内朗读接口）；跨页最近三轮问答留在本机 `sessionStorage`，点「接着上一页的话题」一键带回，可随时清空，从不自动发送；其他模块可发 `liyu:guide-hint` 事件触发只冒一次的气泡。

### 3.2 对读者开放的能力

| 能力 | 说明 |
| --- | --- |
| 问答 | 自由提问人、事、词、史，回答附引文、四库对照、人物卡与思考步骤 |
| 查词 | 按词牌、意象、词句找词，向量 + 关键词双通道召回 |
| 三阶导学 | 预览、精读、深究的递进引导，按诗教三阶组织 |
| 意象对读 | 任选双词，自动找共同字眼取原句对读，解说只落在两句底本内 |
| 随堂小测 | 意象、手法、辨原句三种题型，答案与干扰句均为站内原词句 |
| 核对引文 | 逐卷核对史书引文与卷次，书卷可定位才判定 verified |
| 争议辨析 | 遇「牵机药」类争议，按正史／笔记／一般看法三层作答并标注性质 |
| 填词续写与评分 | 按当前词牌断句、平仄、押韵续写与打分，可换稿、采纳、撤销 |
| 书法评鉴 | 上传临作照片，由视觉模型评阅（其余场景无需视觉模型） |
| 吟诵点评 | 录音后从时长、停连、强弱等维度点评 |
| 续句、回笺、分享 | 只化用站内已有词句，不新造；回笺带出处 |
| 朗读 | 三通道降级：GLM-TTS → 本机语音 → 浏览器语音 |

### 3.3 一次问答的完整流程

1. **规范化与输入闸**：截断超长输入，内容安全词表与提示注入句式命中即拦，返回 `blocked`。
2. **时间闸**：问 978 年以后的人与事直接明说不知道，不再进入检索。
3. **史实卡注入**：命中人物时注入档案卡（写明关系、史实、出处、慎言点），约束模型不张冠李戴。
4. **史事问题前置检索**：史事类问句先用本地四库检索并核对引文。
5. **Agent 工具循环**：模型自主决定调哪件工具、调几次（默认最多 4 轮，`AGENT_ROUNDS` 可调 2—5），每轮调用渲染为「梦客查过」。
6. **输出闸与事实核对**：敏感词打码；答案过事实闸（辈分、年份、死地葬地等）与年岁正向核对，违规则改写。
7. **引文核对与四库对照**：抽取答案中点名的书卷并取原文；各库记法冲突时标出。
8. **缓存与审计**：同问题再次提问命中缓存返回 `cached`；每次调用写入 `logs/guide.jsonl` 审计日志（已 Git 忽略）。

### 3.4 后端工具（7 件）

| 工具 | 干什么 | 主要参数 |
| --- | --- | --- |
| `search_poems` | 词库关键词检索 | `keyword` |
| `get_poem_detail` | 取一首词的完整资料 | `slug` |
| `get_timeline_event` | 查生平时间轴的一段（937—978） | `key`（年份／段落键） |
| `get_location` | 查行迹七站之一的人事 | `slug`（如 `bianjing`） |
| `navigate_to` | 发「前往」动作卡，带读者跳页 | `page`、`label`、`anchor`/`spot` |
| `search_history` | 本地四库语料分级检索 | `query`、可选 `book` |
| `fetch_history_online` | 维基文库白名单抓卷，切块入索引后再答 | `query`、可选 `book`、`juan` |

### 3.5 四库分级检索

| 层 | 库别 | 书目 | 块数 | 用途 |
| --- | --- | --- | --- | --- |
| A | 正史 | 旧五代史、新五代史、资治通鉴、宋史、五代会要等 | 3371 | 向量 + 关键词，默认必查 |
| B | 别史／杂史 | 陆游南唐书、马令南唐书、吴越备史、江表志、江南别录等 | 437 | 向量 + 关键词 |
| C | 野史 | 南唐近事、江南野史、钓矶立谈等 | 141 | 仅野史类问题放开 |
| D | 十国春秋 | 十国春秋 | 1110 | 只做关键词／交叉核对，不向量化 |

### 3.6 边界与安全

史实截止 978 年；模型不得编造词句与史实；回答里点了哪一卷才核对哪一卷；文创不卖、不标价、不导购；留言只上传读者点下的那一条；李煜自称「梦客」、第一人称用「我」。

## 四、技术架构

```text
浏览器（多页静态站 + 原生 JS + Three.js）
        │  same-origin fetch：POST /api/guide
        ▼
Node 服务（server/index.mjs，单进程、零第三方依赖）
        ├── 静态托管：Range 请求、MIME、私有路径拦截、防目录穿越
        └── /api/guide ──► supabase/functions/guide/index.ts（业务主体）
                              ├── 输入闸（内容安全、注入检测、长度）
                              ├── 事实闸与时间闸（辈分关系、年份、止于 978）
                              ├── Agent 工具循环（7 工具，默认 4 轮）
                              ├── 四库 RAG（余弦相似度 + 分级权重 + 关键词兜底）
                              └── 引文核对 / 四库对照 / 争议辨析 / 人物卡
        │
        ▼
模型服务：对话 deepseek-chat（OpenAI 兼容）、向量 embedding-3；本地 Ollama 可选
```

要点：

- **同一份业务代码，本地与云端一致**：AI 逻辑全在 `supabase/functions/guide/index.ts`，Node 侧用极薄的 Deno 兼容壳（`globalThis.Deno` 的 `env`／`serve`）直接 `import` 同一文件，避免「本地能跑、线上走样」。
- **零运行时依赖**：服务端只用 Node 内置模块，`npm install` 实际不装任何包。
- **RAG 不引入向量数据库**：5059 块直接用内存索引 + 余弦相似度；向量索引首次检索时加载并常驻内存。
- **静态托管细节**：媒体文件走 206 Range 分段响应（音频可拖动进度）；`/server`、`/scripts`、`/supabase`、`/tests`、`/logs` 与 `.env.local`、史料向量等私有路径一律不对外；防目录穿越。
- **前端零 CDN**：Three.js 内置在 [`js/three.min.js`](js/three.min.js)，字体、图片、音频全部本地化；动态资源路径从 `document.currentScript.src` 推导，`file://` 直接双击也能浏览（AI 能力需要本地服务）。
- **懒加载与降级**：三维回廊的构建包按需注入；动效全面尊重 `prefers-reduced-motion`；触屏、窄屏有独立版式。

### 4.1 关键数据文件

| 文件 | 规模 | 说明 |
| --- | --- | --- |
| `data/liyu-data.json` | 30 KB | 22 首词、10 段时间轴、七站行迹 |
| `data/facts.json` | 17 KB | 16 位人物与事件事实库 |
| `data/vectors.json` | 555 KB | 22 首词的语义向量，支撑词作检索 |
| `data/teaching/poem-meta.json` | 16 KB | 韵脚、手法、意象标注与诵读学案 |
| `data/history/sources.json` | 15 MB | 470 卷史书全文与来源 |
| `data/history/chunks.json` | 16 MB | 5059 个切块 |
| `data/history/vectors.json` | 97 MB | 3949 条 2048 维向量（D 库不向量化） |

## 五、快速开始

要求 Node.js ≥ 22.18（推荐 22 LTS / 24，用于原生加载 TypeScript）。无需安装第三方依赖。

```powershell
# 1) 准备密钥（浏览静态页面不需要密钥，AI 能力需要）
copy .env.example .env.local
# 编辑 .env.local，填入真实密钥

# 2) 启动
node server/index.mjs
# 或
npm start

# 3) 打开
# http://localhost:53422
```

### 5.1 环境变量

模板见 [`.env.example`](.env.example)，复制为 `.env.local` 后填写。`.env.local` 已被 Git 忽略，密钥绝不入库。

| 变量 | 必填 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `GUIDE_API_KEY` | 是 | 空 | 对话模型密钥（服务端专用） |
| `GUIDE_API_BASE` | 是 | 智谱 OpenAPI 地址 | OpenAI 兼容接口地址 |
| `GUIDE_MODEL` | 否 | `glm-4-flash` | 对话模型名，现网用 `deepseek-chat` |
| `EMBED_API_KEY` | 否 | 空 | 向量模型密钥；缺省退化为关键词检索 |
| `EMBED_API_BASE` | 否 | 智谱 OpenAPI 地址 | 向量接口地址，模型固定 `embedding-3` |
| `AGENT_ROUNDS` | 否 | 4 | Agent 工具轮数（2—5） |
| `TTS_PROVIDER` | 否 | 空 | 设为 `glm` 时优先 GLM-TTS 朗读 |
| `PORT` | 否 | 53422 | 监听端口，云平台由平台注入 |
| `LIYU_LOCAL_MODEL` | 否 | 空 | 填模型名即切到本机 Ollama，如 `qwen2.5:7b` |
| `LIYU_LOCAL_BASE` | 否 | `http://127.0.0.1:11434` | Ollama 服务地址 |
| `LOCAL_EMBED_BASE/KEY/MODEL` | 否 | 空 | 本地向量模型（本地模式默认关远程向量） |
| `STUDIO_VISION_BASE/KEY/MODEL` | 否 | 空 | 本地 OpenAI 兼容视觉模型（书法评鉴用） |

没有本地密钥但想临时浏览时，可设 `LIYU_REMOTE_GUIDE_URL` 指向远端 `/api/guide`，`scripts/start.ps1` 会自动配上比赛服务的默认地址。

### 5.2 本地模型（离线演示，可选）

默认配置走云端 DeepSeek + 智谱，不受本地模式影响。要在没有外网的环境演示，先自行安装 [Ollama](https://ollama.com/download) 并拉取模型：

```powershell
powershell -ExecutionPolicy Bypass -File scripts\start-local.ps1                 # 默认 qwen2.5:7b
powershell -ExecutionPolicy Bypass -File scripts\start-local.ps1 -Model qwen2.5:3b -Port 53423
```

脚本流程：检测 Ollama（未安装给出安装提示）→ 未运行时后台拉起 `ollama serve` → 模型缺失时自动 `ollama pull` → 检查端口占用 → 只给本次进程设置 `LIYU_LOCAL_MODEL`／`LIYU_LOCAL_BASE`。它不修改 `.env.local`，建议用 `-Port 53423` 与联网版并行，互不干扰。

本地模式行为：无需对话密钥、超时放宽（前端请求超时 150 秒）、模型不支持 Function Calling 时自动降级为无工具直答、向量检索默认关闭并退回关键词／本地字库、视觉评鉴未配置时不依赖云端。仓库不随附模型权重，本地模式的协议适配已由模拟端点测试覆盖，真机推理质量取决于所选模型，7B 级模型在古汉语与严格 JSON 输出上弱于 deepseek-chat。

## 六、测试

```powershell
npm test          # 178 个单元与适配用例
npm run test:smoke   # 冒烟测试：先起服务，再验证首页与 /api/guide
```

| 文件 | 用例 | 覆盖内容 |
| --- | --- | --- |
| `tests/ai-guide.test.ts` | 140 | 人格、输入输出闸、时间闸、事实闸、史实卡、双通道检索、四库分层、引文核对、争议三层、缓存 |
| `tests/teaching.test.ts` | 25 | 标注数据、诵读分句、三阶学案、随堂小测四题型、判题 |
| `tests/guide-reading.test.mjs` | 3 | 对读链接定位、跨页指引 |
| `tests/ci-writing.test.ts` | 8 | 十四词牌谱选取、断句平仄校验、续写与评分、本地校谱兜底 |
| `tests/local-model.test.mjs` | 1 | 本地模型协议适配：工具调用、降级、评分回传 |
| `tests/demo.test.mjs` | 1 | 仅在本机验证演示口令、文件访问范围、音视频分段和梦客接口 |
| `tests/smoke.mjs` | 5 | 起服务后实测：语义检索、正常问答、违规拦截、注入拦截、缓存命中 |

冒烟测试会真实调用 `deepseek-chat`，需要 `.env.local` 配好密钥；线上实测（2026-11-17）：首页 200、`search` 命中 6 首、`ask` 正常作答、引文 1 条、四库对照 2 条。

## 七、部署

本项目的向量检索在常驻 Node 进程中运行，语料约 130 MB。**课堂或评审临时演示可直接用本机，见 7.3**，无需容器、云服务器或上传语料。长期托管时再考虑能运行常驻进程并存放语料的环境。

### 7.1 Railway（仓库已配置）

[`railway.json`](railway.json) 已配好 Nixpacks 构建、`npm start`、健康检查 `/`、失败自动重启。上传遵守 [`.railwayignore`](.railwayignore)：排除 `.env.local`、`logs/`、缓存与 `dev/` 开发工程，但**必须包含** `data/history/`，否则引文与四库对照失效。

```powershell
railway login
railway init --name yijiang-chunshui
railway add --service web
railway variables --set "GUIDE_API_KEY=..."    # 逐项写入服务变量，勿写进仓库
railway up --service web
railway domain --service web                   # 绑定域名，端口与 PORT 一致
```

注意：忽略规则里的目录名要写 `/functions/` 这种带前导斜杠的形式，否则会连带排除 `supabase/functions/`；平台只注入 `PORT`，服务端已按该变量监听。

### 7.2 Docker 镜像（任意容器平台）

仓库自带 [`Dockerfile`](Dockerfile) 与 [`.dockerignore`](.dockerignore)。语料不在 Git 里，构建前先打包：

```powershell
powershell -ExecutionPolicy Bypass -File scripts\package-history.ps1   # 生成 history.tar.gz（勿提交）
docker build -t yijiang-chunshui .
docker run -d --name yijiang -p 53422:53422 `
  -e GUIDE_API_KEY=... -e GUIDE_API_BASE=... -e GUIDE_MODEL=deepseek-chat `
  -e EMBED_API_KEY=... -e EMBED_API_BASE=... yijiang-chunshui
```

镜像基于 `node:22-alpine`、零 npm 依赖，可直接用于腾讯云轻量应用服务器、腾讯云 CloudBase 云托管、Fly.io 或任何支持 Docker 的平台；建议实例内存 ≥ 512MB（向量索引常驻）。

### 7.3 临时公网演示（本机 + Cloudflare 隧道）

网站和四库在本机运行，访客通过 [Cloudflare Quick Tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/trycloudflare/) 的临时 HTTPS 网址访问。隧道免费、无需注册或购买域名；梦客使用的云模型仍按原有账户计费。

Windows 下需有 Node.js 和 `cloudflared`。本机优先使用 `%LOCALAPPDATA%\Yijiang\cloudflared.exe`，其次查找系统 PATH。换电脑且没有客户端时可执行 `winget install --id Cloudflare.cloudflared -e`，安装后重新打开终端。项目根目录中可用：

```powershell
npm.cmd run demo:preview   # 仅在本机预演口令登录，不开隧道；按 Ctrl+C 退出
npm.cmd run demo           # 正式分享；Windows 也可以双击 scripts\start-demo.bat
```

1. 演示命令自动启动独立的本机服务，使用随机回环端口。无需先运行 `npm start`，也无需把日常开发端口 `53422` 暴露到公网。
2. 等待客户端连接成功，把窗口中的 `https://…trycloudflare.com` 地址、用户名 `guest` 和本次随机口令交给评审。先在手机上关闭 Wi-Fi，用移动网络打开链接试一下。只在电脑上看到本机预览地址不代表已可从外网访问。
3. 演示期间电脑须保持开机联网、避免休眠。按 **Ctrl+C** 停止本次服务和隧道。下次分享使用新网址和新口令，原有本机开发服务不受影响。

演示模式只提供站点页面、前端资源、公开词库和同源 `POST /api/guide`。源码工程、内部文档、日志、密钥和四库原始文件不在开放范围内。接口请求体上限 2 MiB，沿用每个 IP 每分钟 20 次的限制。临时隧道只用于测试或演示，没有可用性保证；如长时间连不上，检查当前网络能否向外连接 7844 端口，或换手机热点再试。

## 八、数据管线

线上运行不依赖这些脚本，只有改动语料时才需要在本机重跑（需 `.env.local` 里的密钥）。全部脚本读密钥、产物写回 `data/`：

| 脚本 | 作用 | 什么时候跑 |
| --- | --- | --- |
| `scripts/sync-history.mjs` | 抓维基文库史书全文并切块，`--rebuild` 可离线重分块 | 增补书目卷次时 |
| `scripts/build-history-embeddings.mjs` | 史料切块向量化，断点续跑 | `chunks.json` 变动后 |
| `scripts/sync-facts.mjs` | 抓维基百科条目并入事实库 | 事实库加条目时 |
| `scripts/sync-sogou.mjs` | 搜狗百科条目兜底抓取 | 维基来源缺失时 |
| `scripts/build-embeddings.mjs` | 词库向量化，已生成的只更新不重算 | 词作增改后 |
| `scripts/start.ps1`、`scripts/start-local.ps1` | 本机启动／离线启动 | 随时 |

注意：Node 26 的全局 `fetch` 连不上 Wikisource，同步脚本已改用 `node:https`；`data/history/vectors.json` 约 97MB，已由 `.gitignore` 排除，部署时由 `.railwayignore` 的否定规则带上；向量化按 8 条一批调用，上游不收数组时自动退回逐条。

## 九、开发工程

两个需要打包的前端模块收在 [`dev/`](dev/) 下，各自独立安装依赖（`npm install`），产出已提交到 `js/` 的构建文件。

### 9.1 文创展映 · [`dev/atelier/`](dev/atelier/)

React 19 + Vite 7 + Tailwind CSS 4 + framer-motion + GSAP。`npm run build` 产出 [`js/wenwu-build/atelier.js`](js/wenwu-build/atelier.js)（约 483KB）与 `atelier.css`；`products.js` 定义六件器物，`sequence.js` 用滚动位置驱动预渲染序列帧展映。文创页只用构建产物，不依赖工程目录。

### 9.2 书法回廊 · [`dev/gallery/`](dev/gallery/)

React 19 + React Three Fiber + drei + three 0.187 + three-mesh-bvh + Vite 8。

- `npm run build` 产出 [`js/ink-build/hall.js`](js/ink-build/hall.js)（约 1.3MB）与 `hall-local.js`（内嵌贴图基带，供 `file://` 离线浏览）。源码按模块拆分：`architecture`（回廊结构）、`rain`（雨与水洼）、`sky/dusk/mist`（晚霞云雾）、`maples/geese/duckweed/lotus`（植被动态）、`occlusion`（烘焙遮挡）、`film`（后期）等。
- `npm run export` 生成根目录 [`墨迹回廊.html`](墨迹回廊.html) 单文件离线版（代码、图片、书帖预览全部内嵌，约 9.8MB）。

站点自身（`pages/`、`css/`、`js/` 其余文件）不需要任何构建步骤；改完这两个工程后重新构建即可，构建输出与站点现网一致。

## 十、目录结构

```text
一江春水/
├── index.html                 首页
├── pages/                     8 个子页面
│   ├── story.html             叙事 · 南唐卷首（纸伞开场）
│   ├── life.html              江山旧梦（937—978 时间轴）
│   ├── wanxiang.html          帘外余音（意象与人物）
│   ├── learn.html             词学书斋（书库/书法/填词/吟诵）
│   ├── map.html               水墨行迹（三维地图）
│   ├── wenwu.html             文创雅集（概念器物）
│   ├── finale.html            春水长流（终幕）
│   └── jianyu.html            笺语墙
├── css/                       全局样式与各馆样式
│   ├── style.css              全局样式与响应式（2300+ 行）
│   ├── portal.css、moon-scroll.css   首页序章与月光滚动
│   ├── ci-*.css               书架、读词、吟诵、填词工作台
│   ├── ink-*.css              书法展厅与回廊
│   ├── study*.css             书斋大厅与分步引导
│   └── guide/                 梦客面板（companion.css、cards.css）
├── js/                        站点脚本（全部原生 JS，零构建）
│   ├── script.js              共用脚本与首页舞台（3100+ 行）
│   ├── ai-guide.js            AI 梦客交互（1700+ 行）
│   ├── guide/                 context/reading/compare/quiz 三阶导学
│   ├── ci-*.js、studio.js      书架、读词、吟诵、填词工作台
│   ├── ink-*.js               书法画廊、回廊加载、习帖数据
│   ├── ink-build/、wenwu-build/   dev/ 工程的构建产物
│   ├── map-textures.js        水墨地图预生成纹理
│   └── three.min.js           Three.js 运行时（本地化）
├── assets/                    字体、图像、音频、视频（本地化，无 CDN）
├── data/                      词库、事实库、教学标注、四库语料与向量
├── server/
│   ├── index.mjs              静态托管 + /api/guide + Deno 兼容壳
│   └── demo.mjs               临时演示的口令验证、资源范围与隧道管理
├── supabase/
│   └── functions/guide/       index.ts（AI 主体）、teaching.ts、ci-writing.ts
├── scripts/                   语料同步、向量化与启动脚本
├── tests/                     178 个用例 + 冒烟脚本
├── dev/                       两个需打包的开发工程
├── docs/                      技术文档 PDF 与 HTML 源文件
├── .env.example               环境变量模板（无真值，可提交）
├── .railwayignore、railway.json   云端上传与部署配置
└── package.json               零依赖，start / test 脚本
```

## 十一、内容立场

| 原则 | 做法 |
| --- | --- |
| 史实优先 | 叙事截止 978 年；无据时明确回答「史料未载」 |
| 出处可查 | 回答点了哪一卷，才核对并展示哪一卷原文 |
| 争议分层 | 正史／笔记／一般看法三层作答并标注性质 |
| 文创克制 | 概念陈列：不卖、不标价、不导购、无购买入口 |
| 隐私克制 | 留言只上传读者点下的那一条 |

## 十二、常见问题

- **启动报 `ERR_UNKNOWN_FILE_EXTENSION`？** Node 低于 22.18，不能原生加载 `.ts`，升级即可。
- **端口 53422 被占用？** 在 `.env.local` 里改 `PORT`，云端由平台注入。
- **不填向量密钥？** 检索退化为关键词匹配，问答不受影响。
- **不填对话密钥？** 站点正常浏览，AI 侍读不可用；配了 `LIYU_REMOTE_GUIDE_URL` 会转发到远端服务。
- **本地模型未启动的提示？** 先运行 Ollama，或执行 `scripts/start-local.ps1`（会检查、拉起并拉取模型）。
- **朗读没声音？** 依次走 GLM-TTS → 本机语音 → 浏览器语音，服务器端通常落到浏览器语音；本地 Windows 检查系统 TTS 语音包。
- **第一次提问慢？** 97MB 向量索引首次检索时加载进内存，之后常驻走内存余弦比对。
- **音乐没有跨页续播？** 续播依赖同源服务与 `sessionStorage`；直接双击 `file://` 打开时部分能力（AI、续播）需要本地服务。
- **线上 AI 返回 500？** 先查 Railway 服务变量是否配全，再看平台日志里的业务审计行；本地用 `npm run test:smoke` 复现。
- **哪些东西绝不能提交？** `.env.local`（密钥）、`logs/`、`data/history/`（大文件）、压缩包与安装包；提交前先 `git status` 按文件添加，不要 `git add -A`。

## 十三、赛事与团队

传智杯 · AI WEB 网页开发挑战赛，主选方向「RAG 知识问答系统」，兼具「AI Agent 智能助手」。团队「前端要秃头」（编号 44071，B 组），来自四川工商学院（眉山校区），指导老师邱敏；队长胡建铭（参赛编号 2084908），队员文骏豪、雷吴玲。联系邮箱 sc159515@qq.com。

## 十四、版权与素材声明

本站为学生竞赛作品，第三方素材按来源如实声明：部分配图来自互联网公开渠道（涉及游戏《燕云十六声》《忘川风华录》、电视剧《庆余年》、戏曲《天上人间李后主》的画面）与 Unsplash、Pexels、Pixabay 等图库，部分配图由 AI 图像生成工具创作并作 AIGC 标识；站内视频片段均取自《燕云十六声》宣传片，由作者剪辑调色配合页面叙事，不独立传播、不用于商业用途。上述素材仅用于非商业竞赛展示、教学与评审交流，如相关权利人认为存在侵权，请通过 sc159515@qq.com 联系，核实后将在 48 小时内删除或替换。
