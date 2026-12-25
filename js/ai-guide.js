// 一梦江愁 · AI 梦客（前端组件）
// 面板共用同一条问答线；读到哪一卷、对读选句和小测分别由 guide 目录下的模块维护。
// 只有读者主动发问时才提交问题；不抓取页面正文、留言墙和书斋习作。
(() => {
  // 保持同源请求，让下载版由本地服务安全转发，线上版则由 Railway 直接处理。
  const ENDPOINT = window.LIYU_AI_ENDPOINT || "/api/guide";

  // 直接打开文件不会运行本地 API 服务，因此提示评委用启动脚本进入页面。
  const explainError = (error) => {
    if (location.protocol === "file:") {
      return "AI 需要本地页面服务：请运行 scripts\\start.ps1，再从 http://localhost:53422 打开本站。";
    }
    if (/Failed to fetch|NetworkError|Load failed/i.test(error?.message || "")) {
      return "无法连接 AI 服务，请确认本地服务仍在运行且网络可用。";
    }
    return (error && error.message) || "未知错误";
  };

  // 会话标识：同一标签页内复用，便于把问答日志串起来（匿名，不含任何个人信息）
  let sessionId = "";
  try {
    sessionId = sessionStorage.getItem("liyu-ai-session") || "";
    if (!sessionId) {
      sessionId = `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      sessionStorage.setItem("liyu-ai-session", sessionId);
    }
  } catch (error) {
    sessionId = `s-${Date.now().toString(36)}`;
  }

  // sessionStorage 读写的小封装：隐私模式下不可用时静默降级为「每次都提示」
  const store = {
    get(key) {
      try { return sessionStorage.getItem(key); } catch (error) { return null; }
    },
    set(key, value) {
      try { sessionStorage.setItem(key, value); } catch (error) { /* 忽略 */ }
    },
  };

  // 按页面给出情境：页面名 + 开场白 + 三条最常问的引导 + 读到某处时的主动搭话
  // hints[].sel 是该处段落的选择器（取页面上第一个匹配元素）；
  // text 是印章旁浮出的话；question 是点「问问他」后自动替你发的问题
  const PAGES = {
    index: {
      name: "一梦江愁",
      lead: "我是梦客。你可以从眼前这句词问起，也可以挑一个字，看我在不同的词里怎样写它。",
      chips: ["初读李煜，先读哪一阕？", "金陵和汴京在词里有什么不同？"],
      hints: [],
    },
    learn: {
      name: "词学书斋",
      lead: "我是梦客。读词先看字，再听声。遇到难解的一句，我可以陪你分三步读。",
      chips: ["词牌和词题有什么区别？", "从哪一句开始练习断句？"],
      hints: [],
    },
    jianyu: {
      name: "笺语墙",
      lead: "我是梦客。想让我回笺，请点那一笺旁的「请梦客回一句」。这里可以另问词意。",
      chips: ["李煜如何写离别？", "哪阕词写到了书信？"],
      hints: [],
    },
    story: {
      name: "南唐卷首",
      greet: "我是一路陪你读词的 AI 梦客。读到哪一句不明白，点右下角这方「梦」印问我。",
      lead: "我是梦客。这一程从一场梦开始，你想先问什么？",
      chips: ["用一句话介绍李煜", "你为什么被叫作词中之帝", "从哪一幕开始看比较好", "南唐是个什么样的国家", "你是怎样一步步失去南唐的"],
      hints: [
        { sel: ".mood-form", text: "心里那句说不出的话，写在这里，我替你续。", question: "我心里有一句话却不知怎么落笔，帮我想个开头。" },
      ],
    },
    life: {
      name: "江山旧梦",
      greet: "937 到 978，一生不过四十二年。我陪你慢慢看。",
      lead: "937 到 978，一生不过四十二年。关于这段身世，你可以问我。",
      chips: ["937 到 978 发生了什么", "你为什么守不住南唐", "小周后是个怎样的人", "韩熙载是个怎样的人", "潘佑是怎么死的"],
      hints: [
        { sel: "#y937", text: "937 年，我出生在金陵。点选年份，看看后来发生了什么。", question: "你出生那年，南唐是什么样子？" },
        { sel: "#y978b", text: "读到这里，不妨把记载与传说分开来看。", question: "关于李煜之死，哪些有史料可核？" },
      ],
      // 段落语境：读到哪一段，快捷问题与解读就跟到哪一段（sel 指向时间轴各节点）
      sections: [
        { sel: "#y937", key: "937", chips: ["重瞳是怎么回事", "你出生时南唐是什么样子", "小时候在宫里读什么书", "南唐是怎么建国的", "你的祖父李昪是个怎样的人"],
          interpret: "我生在七夕。宫里人说重瞳是圣人之相，可排行第六的孩子，原轮不到江山。", question: "你出生时，真的一目重瞳吗？" },
        { sel: "#y954", key: "954", chips: ["娥皇是怎样的人", "《霓裳羽衣》是怎么重订的", "那时候的宫宴是什么样子", "娥皇和你差了几岁", "《霓裳羽衣》原本是残谱吗"],
          interpret: "娥皇嫁进来那年，我十八岁。我们一起把《霓裳羽衣》的残谱一段段补回去，那是最亮的日子。", question: "大周后娥皇是怎样的人？" },
        { sel: "#y961", key: "961", chips: ["你不是长子为什么继位", "即位那年宋朝已经多强", "父亲为什么迁都洪州", "弘冀是怎么死的", "父亲留给你的是怎样的南唐"],
          interpret: "父亲在洪州去了，我二十五岁，在灵前接的这个位子。说是皇帝，其实已经要对北边称臣。", question: "你即位时南唐的处境有多难？" },
        { sel: "#y964", key: "964", chips: ["娥皇病重时你在做什么", "仲宣那时候怎么样了", "小周后是那时候进宫的吗", "你为娥皇写过挽辞吗", "娥皇死后你过着什么日子"],
          interpret: "昭惠走的那年，仲宣也没保住。我写诔文，落款是「鳏夫煜」——那是我第一次知道，词救不了人。", question: "大周后病逝对你意味着什么？" },
        { sel: "#y971", key: "971", chips: ["从善为什么被扣在汴京", "江南国主和皇帝差在哪", "那几年为什么还要岁贡", "为什么派从善去朝贡", "去国号是哪一年的事"],
          interpret: "从善被扣在汴京回不来。我上表削了唐号，改叫江南国主——名分这种东西，是让出去的。", question: "削去唐号是哪一年的事？" },
        { sel: "#y974", key: "974", chips: ["樊若水是谁", "长江天险为什么没守住", "金陵被围了多久", "林仁肇是怎么死的", "皇甫继勋瞒了什么"],
          interpret: "樊若水把江面量给宋人看，浮桥一架，天险就成了路。三千里山河，输在一道桥上。", question: "采石浮桥是怎么一回事？" },
        { sel: "#y975", key: "975", chips: ["《破阵子》写的是这一天吗", "辞庙是什么意思", "城破后宫里人去了哪里", "曹彬是怎么待你的", "城破那天你在哪里"],
          interpret: "城破那天，我肉袒出降。教坊的乐工还在奏别离歌，我听着，直到听不见。", question: "金陵城破那天是怎样的？" },
        { sel: "#y976", key: "976", chips: ["「违命侯」是什么意思", "只以眼泪洗面是真的吗", "《相见欢》写于汴京吗", "汴京的日子是怎么过的", "赵匡胤对你怎样"],
          interpret: "「违命侯」三个字，是人家给的院子，也是给的罪名。西楼的月亮，我在汴京看了三年。", question: "汴京囚居的日子是怎样的？" },
        { sel: "#y978", key: "978", chips: ["牵机药是史实还是传说", "《虞美人》是最后一首词吗", "七夕对你意味着什么"],
          interpret: "读到七夕，先问一问：关于这一夜，史书究竟写了什么？", question: "关于李煜之死，正史与笔记有何不同？" },
        { sel: "#y978b", key: "978b", chips: ["北邙在哪里", "《虞美人》是最后一首词吗", "徐铉最后见过你吗"],
          interpret: "这一卷读至北邙。想核对史书中的记载，可以问我。", question: "李煜的葬地有何记载？" },
      ],
    },
    wanxiang: {
      name: "帘外余音",
      greet: "后人一直在重写我。戏台上那个我，有几分真，你看了再问我。",
      lead: "后人一直在重写我。戏台上的那个我，有几分真？",
      chips: ["戏曲里的李煜可信吗", "为什么后人反复写你", "《天上人间》演的是什么"],
      hints: [
        { sel: ".screen-world", text: "他们把我画了一遍又一遍。哪一幅像我，你说了算。", question: "后世这些演绎里，哪些最贴近真实的你？" },
      ],
      // 段落语境：这一页是三种目光 → 五场重写 → 余音未绝，按块推进
      sections: [
        { sel: "#many-views", key: "views", chips: ["史书里的你是什么样", "为什么后人读出的你各不相同", "哪一种更接近真实的你"],
          interpret: "他们看我的目光分三种：史书里是失国的君主，词里是把愁写成江水的人，如今又成了被反复重画的影子。", question: "后世眼中的你和真实的你差多少？" },
        { sel: "#screen-world", key: "screen", chips: ["戏台上的李煜可信吗", "《天上人间》演的是什么", "为什么游戏总把你画得很风流"],
          interpret: "一幅旧画像，四场当代的重逢。画上的我都不是我，可每一笔都照见了画的人。", question: "这些演绎里，哪个最接近我？" },
        { sel: ".living-echo", key: "echo", chips: ["为什么至今还有人写你", "词为什么能活得比人久", "后人续写的句子像你吗"],
          interpret: "词没有写完，后来的人替我续。他们写的不是我，是我留下的那点余音。", question: "为什么这么多年过去，还有人写我？" },
      ],
    },
    map: {
      name: "水墨行迹",
      greet: "点一站，我陪你读一段南唐旧事。",
      lead: "从金陵到汴京，挑一处地名，看看词与史怎样相遇。",
      chips: ["你一生去过哪些地方", "金陵为什么守不住", "北邙在哪儿"],
      hints: [
        { sel: ".map-guide-card", text: "按图索骥，顺着我的脚步走一遍南唐。", question: "按你的足迹，最该先看哪一站？" },
      ],
      // 地图页没有滚动段落：当前「读到的地方」= 笺卡上展开的站点（match 匹配站点名）
      sections: [
        { match: "金陵", key: "jinling", chips: ["金陵宫苑是什么样子", "975 年金陵城怎么破的", "今天的南京还有南唐遗迹吗"],
          interpret: "金陵是我一辈子的开头和结尾。宫苑、城破、辞庙，都在这一城。", question: "金陵对你来说意味着什么？" },
        { match: "钟山", key: "zhongshan", chips: ["钟山在哪里", "南唐人游山是什么景象", "你写过钟山吗"],
          interpret: "钟山在金陵城外。我当年登高远望的地方，如今只剩一片青。", question: "钟山和南唐有什么关系？" },
        { match: "洪州", key: "hongzhou", chips: ["洪州是现在的哪里", "迁都没起到作用吗", "父亲是个怎样的君主"],
          interpret: "父亲把都城迁去洪州，说是避其锋芒。他死在那里，我从那里被抬回金陵即位。", question: "南唐为什么迁都洪州？" },
        { match: "采石", key: "caishi", chips: ["采石矶在哪", "浮桥渡江有多快", "当时守军在做什么"],
          interpret: "采石矶的江面最窄。樊若水就在那里，替宋人量出了一条浮桥。", question: "采石矶之战是怎么输的？" },
        { match: "江舟", key: "jiangzhou", chips: ["北上走了多久", "《望江南》是在江上写的吗", "随行的还有谁"],
          interpret: "辞庙北上那条船，走的就是这段江。两岸还是江南，我已经不是江南国主了。", question: "辞庙北上时你在船上想什么？" },
        { match: "汴京", key: "bianjing", chips: ["违命侯府在哪里", "为什么囚居反而词写得最好", "宋太宗对你怎样"],
          interpret: "汴京的宅子叫府，其实是笼子。我的好词，多半是在那三年里熬出来的。", question: "汴京囚居的日子是怎样的？" },
        { match: "北邙", key: "beimang", chips: ["北邙山葬了哪些名人", "墓今天还在吗", "洛阳和金陵哪个更像归宿"],
          interpret: "北邙山多的是王侯将相的土。我添了一座，挨着洛阳。", question: "你为什么会葬在北邙山？" },
      ],
    },
    wenwu: {
      name: "概念器物铺",
      greet: "这六件器物，都是从词里取出来的。哪一件的来路、材质、用场，都可以问我。",
      lead: "这六件器物，都是从词里取出来的。想细问哪一件，都可以。",
      chips: [
        "这六件器物分别出自哪句词",
        "「浣花春水笺」为什么选《虞美人》",
        "「月钩梧桐签」的钩月怎么做的",
        "为什么这些器物不售卖",
        "器物纹样怎样表现词中的意象",
      ],
      hints: [
        { sel: ".shop-shell", text: "六件器物按词意排开。想细问哪一件，我讲给你听。", question: "这六件器物里，哪一件最接近你心里的那个李煜？" },
      ],
    },
    finale: {
      name: "春水长流",
      greet: "梦到这里就醒了。还有想问的，最后问吧。",
      lead: "梦到这里，江山就远了。最后想问什么，都可以。",
      chips: ["用一句话总结这场梦", "你最想留下的是什么", "如果重来一次会怎样"],
      hints: [
        { sel: ".finale-scroll", text: "梦要醒了。还有想问的，最后问吧。", question: "如果重来一次，你最想改变什么？" },
      ],
    },
  };

  const pageKey = location.pathname.split("/").pop().replace(/\.html$/, "") || "index";
  const page = PAGES[pageKey] || PAGES.story;
  const context = window.LiyuGuideContext;
  let scene = context.read();

  // 跨页只提供手动接续；未点「接着问」之前，新页面的提问不携带上一页的对话。
  // 最近三轮留在本机 sessionStorage，只在本标签页可读，可随时清空。
  const history = [];
  const lastKey = "liyu-guide:last-turn";
  const memoryKey = "liyu-guide:memory";

  // ---------- 构建界面 ----------
  // 「梦客」印章素材：按本 JS 的位置解析资源路径，首页与 pages/ 子目录都能用
  const SEAL_IMG = new URL("../assets/image/mengke-seal.png", document.currentScript.src).href;
  const root = document.createElement("div");
  root.className = "ai-guide-root";
  root.dataset.guidePage = pageKey;
  root.hidden = !!scene.hidden;
  root.innerHTML = `
    <button class="ai-guide-seal" type="button" aria-expanded="false" aria-controls="aiGuidePanel" aria-label="打开 AI 梦客（可拖动）">
      <img class="ai-guide-seal-img" src="${SEAL_IMG}" alt="" aria-hidden="true">
      <span class="ai-guide-seal-label">AI 梦客 · 可拖动</span>
    </button>
    <div class="ai-guide-bubble" role="status" hidden></div>
    <section class="ai-guide-panel" id="aiGuidePanel" role="dialog" aria-modal="false" aria-label="AI 梦客" hidden>
      <div class="ai-guide-head">
        <img class="ai-guide-mark" alt="" src="${SEAL_IMG}">
        <div class="ai-guide-title"><b>梦客</b><span>AI 伴读</span><small class="ai-guide-page"></small></div>
        <button class="ai-guide-reset" type="button" title="清除本次问答与上次接续记录" aria-label="清除问答记录" hidden>清空问答</button>
        <button class="ai-guide-close" type="button" aria-label="关闭 AI 梦客">×</button>
      </div>
      <div class="ai-guide-tabs" role="group" aria-label="梦客伴读方式">
        <button type="button" data-view="chat" aria-pressed="true"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h18v13H10l-5 4v-4H3zM7 9h10M7 13h5"/></svg>问梦客</button>
        <button type="button" data-view="compare" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1v14M6 8v7M18 8v7"/></svg>意象对读</button>
        <button type="button" data-view="quiz" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12v9H3V5h9M8 16l1-4L19 2l3 3-10 10zM17 4l3 3"/></svg>随堂小测</button>
      </div>
      <div class="ai-guide-chat">
      <div class="ai-guide-body">
        <div class="ai-guide-welcome">
          <p class="ai-guide-lead"></p>
          <div class="ai-guide-chips" aria-label="你可以这样问"></div>
          <div class="ai-guide-paths"></div>
          <button type="button" class="ai-guide-resume" hidden></button>
        </div>
        <div class="ai-guide-log" role="log" aria-live="polite"></div>
      </div>
      <form class="ai-guide-form">
        <div class="ai-guide-modes" role="group" aria-label="回答方式">
          <button type="button" class="is-on" data-mode="ask" aria-pressed="true">问答</button>
          <button type="button" data-mode="search" aria-pressed="false">查词</button>
          <button type="button" data-mode="tutor" aria-pressed="false">三阶导学</button>
          <button type="button" class="ai-guide-cite-toggle" data-mode="cite_check" aria-pressed="false" title="核对史书引文与卷次">核对引文</button>
        </div>
        <div class="ai-guide-inputrow">
          <input class="ai-guide-input" type="text" maxlength="800" placeholder="问词、问人、问这一年……" aria-label="向李煜提问">
          <button class="ai-guide-voice" type="button" aria-label="开始语音输入" aria-pressed="false" title="语音输入需联网、允许麦克风并使用 HTTPS 或 localhost，推荐 Chrome 或 Edge">
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="12" rx="3"></rect><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21m-4 0h8"></path></svg>
          </button>
          <button class="ai-guide-send" type="submit">问</button>
        </div>
        <p class="ai-guide-voice-status" role="status" aria-live="polite" hidden></p>
      </form>
      <p class="ai-guide-note">AI 伴读 · 史实与词句请核对原文</p>
      </div>
      <div class="ai-guide-tool" data-tool="compare" hidden></div>
      <div class="ai-guide-tool" data-tool="quiz" hidden></div>
      <section class="ai-guide-leaf" aria-label="引文原文" hidden>
        <div class="ai-guide-leaf-head">
          <b class="ai-guide-leaf-title">原文</b>
          <button class="ai-guide-leaf-close" type="button" aria-label="收起原文">×</button>
        </div>
        <p class="ai-guide-leaf-meta"></p>
        <p class="ai-guide-leaf-text"></p>
        <div class="ai-guide-leaf-foot">
          <a class="ai-guide-leaf-link" href="#" target="_blank" rel="noopener">维基文库 ↗</a>
        </div>
      </section>
    </section>
  `;
  document.body.append(root);

  const seal = root.querySelector(".ai-guide-seal");
  const panel = root.querySelector(".ai-guide-panel");
  const bubble = root.querySelector(".ai-guide-bubble");
  const scrollArea = root.querySelector(".ai-guide-body");
  const body = root.querySelector(".ai-guide-log");
  const chips = root.querySelector(".ai-guide-chips");
  const form = root.querySelector(".ai-guide-form");
  const input = root.querySelector(".ai-guide-input");
  const voiceButton = root.querySelector(".ai-guide-voice");
  const voiceStatus = root.querySelector(".ai-guide-voice-status");
  const send = root.querySelector(".ai-guide-send");
  const closeBtn = root.querySelector(".ai-guide-close");
  const modeButtons = root.querySelectorAll(".ai-guide-modes button");
  const reset = root.querySelector(".ai-guide-reset");
  const resume = root.querySelector(".ai-guide-resume");
  const welcome = root.querySelector(".ai-guide-welcome");
  const leaf = root.querySelector(".ai-guide-leaf");
  const leafTitle = root.querySelector(".ai-guide-leaf-title");
  const leafMeta = root.querySelector(".ai-guide-leaf-meta");
  const leafText = root.querySelector(".ai-guide-leaf-text");
  const leafLink = root.querySelector(".ai-guide-leaf-link");
  const leafClose = root.querySelector(".ai-guide-leaf-close");

  // 当前模式：问答 / 检索 / 导学
  let mode = "ask";
  // 请求中标记，避免重复提交
  let busy = false;
  let speechRecognition = null;
  let voiceListening = false;
  let voiceStatusTimer = 0;
  let voiceError = false;
  let silentVoiceEnd = false;
  let voiceBaseText = "";

  const setVoiceListening = (listening) => {
    voiceListening = listening;
    voiceButton.classList.toggle("is-listening", listening);
    voiceButton.setAttribute("aria-pressed", String(listening));
    voiceButton.setAttribute("aria-label", listening ? "停止语音输入" : "开始语音输入");
    voiceButton.title = listening ? "停止语音输入" : "语音输入";
  };

  const showVoiceStatus = (text, isError = false) => {
    window.clearTimeout(voiceStatusTimer);
    voiceStatus.textContent = text;
    voiceStatus.hidden = !text;
    voiceStatus.classList.toggle("is-error", isError);
    if (text && !voiceListening) {
      voiceStatusTimer = window.setTimeout(() => { voiceStatus.hidden = true; }, 5000);
    }
  };

  const stopVoiceInput = (abort = false) => {
    if (!speechRecognition) return;
    if (abort) {
      silentVoiceEnd = true;
      setVoiceListening(false);
      window.clearTimeout(voiceStatusTimer);
      voiceStatus.hidden = true;
    }
    try {
      if (abort) speechRecognition.abort();
      else speechRecognition.stop();
    } catch (error) {
      setVoiceListening(false);
      speechRecognition = null;
      silentVoiceEnd = false;
    }
  };

  voiceButton.addEventListener("click", () => {
    if (voiceListening) {
      stopVoiceInput();
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      showVoiceStatus("当前浏览器不支持语音输入，请尝试最新版 Chrome 或 Edge。", true);
      return;
    }
    if (!window.isSecureContext) {
      showVoiceStatus("语音输入需要在 HTTPS 页面或 localhost 中使用。", true);
      return;
    }

    const recognition = new SpeechRecognition();
    speechRecognition = recognition;
    voiceBaseText = input.value.trim();
    voiceError = false;
    silentVoiceEnd = false;
    recognition.lang = "zh-CN";
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setVoiceListening(true);
      showVoiceStatus("正在听，请开始说话……");
    };
    recognition.onresult = (event) => {
      let finalText = "";
      let interimText = "";
      for (let index = 0; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (result.isFinal) finalText += result[0].transcript;
        else interimText += result[0].transcript;
      }
      const transcript = [finalText, interimText].filter(Boolean).join("");
      input.value = [voiceBaseText, transcript].filter(Boolean).join(" ").slice(0, 800);
      if (finalText) showVoiceStatus("已识别，可编辑后发送。");
    };
    recognition.onerror = (event) => {
      voiceError = true;
      const messages = {
        "not-allowed": "麦克风权限未开启，请在浏览器设置中允许使用麦克风。",
        "service-not-allowed": "浏览器未允许语音识别服务。",
        "audio-capture": "没有检测到可用的麦克风。",
        "no-speech": "没有听到语音，请再试一次。",
        network: "语音识别服务暂不可用，请检查网络后重试。",
      };
      setVoiceListening(false);
      showVoiceStatus(messages[event.error] || "语音输入暂不可用，请重试。", true);
    };
    recognition.onend = () => {
      const hadInput = input.value.trim().length > voiceBaseText.length;
      const keepSilent = silentVoiceEnd;
      silentVoiceEnd = false;
      setVoiceListening(false);
      if (speechRecognition === recognition) speechRecognition = null;
      if (voiceError || keepSilent) return;
      showVoiceStatus(hadInput ? "语音已填入，可编辑后发送。" : "没有识别到语音，请再试一次。", !hadInput);
    };

    try {
      setVoiceListening(true);
      showVoiceStatus("正在连接麦克风……");
      recognition.start();
    } catch (error) {
      setVoiceListening(false);
      speechRecognition = null;
      showVoiceStatus("无法启动语音输入，请检查麦克风权限后重试。", true);
    }
  });

  // ---------- 印章拖拽 ----------
  // 位置只记在本次浏览（sessionStorage）：新开一次网站仍回右下角，页内拖动不丢
  const POS_KEY = "liyu-ai-seal-pos";
  const EDGE_GAP = 10;

  // 把坐标收进可视范围内，防止拖到屏幕外或窗口缩放后丢失
  const clampPos = (x, y) => ({
    x: Math.min(Math.max(x, EDGE_GAP), Math.max(EDGE_GAP, window.innerWidth - (seal.offsetWidth || 56) - EDGE_GAP)),
    y: Math.min(Math.max(y, EDGE_GAP), Math.max(EDGE_GAP, window.innerHeight - (seal.offsetHeight || 56) - EDGE_GAP)),
  });

  // 应用坐标：从「右下角默认」切换为「显式定位」
  const applyPos = (x, y) => {
    const pos = clampPos(x, y);
    root.style.left = `${pos.x}px`;
    root.style.top = `${pos.y}px`;
    root.style.right = "auto";
    root.style.bottom = "auto";
    return pos;
  };

  // 读取本次浏览里拖到的位置；没有则用默认位（CSS 的 right/bottom）反推出坐标，便于统一处理
  const initPos = () => {
    let saved = null;
    try { saved = JSON.parse(sessionStorage.getItem(POS_KEY) || "null"); } catch (error) { saved = null; }
    if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
      applyPos(saved.x, saved.y);
      return;
    }
    // 未拖动过的印章始终跟随各页留白，切入弹窗、横竖屏切换时也不写死坐标。
  };

  // 拖拽：pointer 事件，移动超过 6px 才算拖，否则视为点击
  let dragging = false;
  let dragMoved = false;
  let dragOffsetX = 0;
  let dragOffsetY = 0;

  seal.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    dragging = true;
    dragMoved = false;
    const rect = seal.getBoundingClientRect();
    dragOffsetX = event.clientX - rect.left;
    dragOffsetY = event.clientY - rect.top;
    seal.setPointerCapture(event.pointerId);
  });

  seal.addEventListener("pointermove", (event) => {
    if (!dragging) return;
    if (!dragMoved && Math.hypot(event.movementX, event.movementY) < 1) {
      // 用累计位移判断更稳：下面用与起点的距离判定
    }
    const x = event.clientX - dragOffsetX;
    const y = event.clientY - dragOffsetY;
    const rect = seal.getBoundingClientRect();
    if (!dragMoved && Math.hypot(event.clientX - (rect.left + dragOffsetX), event.clientY - (rect.top + dragOffsetY)) < 6) return;
    if (!dragMoved) {
      dragMoved = true;
      root.classList.add("is-dragging");
      // 拖起时收起气泡，免得跟着跑
      hideBubble();
    }
    applyPos(x, y);
  });

  const endDrag = (event) => {
    if (!dragging) return;
    dragging = false;
    root.classList.remove("is-dragging");
    if (dragMoved) {
      const rect = seal.getBoundingClientRect();
      const pos = clampPos(rect.left, rect.top);
      applyPos(pos.x, pos.y);
      try { sessionStorage.setItem(POS_KEY, JSON.stringify(pos)); } catch (error) { /* 忽略 */ }
      // 拖动结束后 suppress 紧接着的 click（否则会误开面板）
      event.preventDefault();
      event.stopPropagation();
      suppressClick = true;
      window.setTimeout(() => { suppressClick = false; }, 80);
    }
  };
  seal.addEventListener("pointerup", endDrag);
  seal.addEventListener("pointercancel", endDrag);

  // 窗口缩放时把印章收回来
  window.addEventListener("resize", () => {
    if (!panel.hidden) placePanel();
    if (!root.style.left) return;
    const rect = seal.getBoundingClientRect();
    if (!rect.width || !rect.height) return; // 隐藏时（首页未开卷）不量位置，保持右下角默认
    const pos = clampPos(rect.left, rect.top);
    applyPos(pos.x, pos.y);
  });

  // ---------- 面板定位：以印章为锚，朝上优先、没地方就朝下 ----------
  const placePanel = () => {
    const rect = seal.getBoundingClientRect();
    // 输入法弹起时以可见窗口为准，短屏允许面板盖住印章，右上角仍能收起。
    const viewport = window.visualViewport;
    const w = viewport?.width || innerWidth;
    const h = viewport?.height || innerHeight;
    const gap = w < 560 || h < 500 ? 8 : 18;
    const width = Math.min(418, w - gap * 2);
    const height = Math.min(638, h - gap * 2);
    const x = (viewport?.offsetLeft || 0) + gap;
    const y = (viewport?.offsetTop || 0) + gap;
    const right = x + w - width - gap * 2;
    const bottom = y + h - height - gap * 2;
    const anchor = rect.width && rect.left < w / 2 ? rect.left : (rect.width ? rect.right - width : right);
    const left = Math.max(x, Math.min(anchor, right));
    const top = rect.top - height - 12 >= y ? rect.top - height - 12 : bottom;
    panel.style.left = `${left}px`;
    panel.style.top = `${top}px`;
    panel.style.width = `${width}px`;
    panel.style.height = `${height}px`;
  };
  const alignPanel = () => { if (!panel.hidden) placePanel(); };
  window.visualViewport?.addEventListener("resize", alignPanel);
  window.visualViewport?.addEventListener("scroll", alignPanel);

  // ---------- 引导气泡 ----------
  // 一句话 + 「问问他」， anchored 到印章；同一时刻只出现一条，后来的排队
  let bubbleTimer = 0;
  const bubbleQueue = [];

  const placeBubble = () => {
    const rect = seal.getBoundingClientRect();
    const width = Math.min(300, window.innerWidth - 32);
    bubble.style.width = `${width}px`;
    // 先量高度：短暂可见但不透明
    const bRect = bubble.getBoundingClientRect();
    let left = rect.right - width;
    if (rect.left + rect.width / 2 < window.innerWidth / 2) left = rect.left;
    left = Math.min(Math.max(left, 12), Math.max(12, window.innerWidth - width - 12));
    let top = rect.top - 14 - bRect.height;
    if (top < 12) top = rect.bottom + 14;
    bubble.style.left = `${left}px`;
    bubble.style.top = `${top}px`;
  };

  const hideBubble = () => {
    window.clearTimeout(bubbleTimer);
    bubble.classList.remove("is-on");
    window.setTimeout(() => { bubble.hidden = true; }, 220);
    // 当前这条没了，稍等放下一条
    window.setTimeout(flushBubbleQueue, 600);
  };

  const flushBubbleQueue = () => {
    if (root.hidden || !bubble.hidden || !bubbleQueue.length) return;
    // 面板开着时不打扰，等关上再说
    if (!panel.hidden) return;
    const item = bubbleQueue.shift();
    showBubbleNow(item.text, item.question);
  };

  const showBubbleNow = (text, question) => {
    bubble.innerHTML = "";
    const p = document.createElement("p");
    p.className = "ai-guide-bubble-text";
    p.textContent = text;
    const actions = document.createElement("div");
    actions.className = "ai-guide-bubble-actions";
    const askBtn = document.createElement("button");
    askBtn.type = "button";
    askBtn.className = "ai-guide-bubble-ask";
    askBtn.textContent = "问问他";
    askBtn.addEventListener("click", () => {
      hideBubble();
      open();
      input.value = question;
      submit("ask");
    });
    const dismissBtn = document.createElement("button");
    dismissBtn.type = "button";
    dismissBtn.className = "ai-guide-bubble-dismiss";
    dismissBtn.setAttribute("aria-label", "知道了");
    dismissBtn.textContent = "知道了";
    dismissBtn.addEventListener("click", hideBubble);
    actions.append(askBtn, dismissBtn);
    bubble.append(p, actions);
    bubble.hidden = true;
    // 先 hidden 量高度再定位，最后淡入
    requestAnimationFrame(() => {
      bubble.hidden = false;
      bubble.style.visibility = "hidden";
      placeBubble();
      bubble.style.visibility = "";
      bubble.classList.add("is-on");
    });
    // 10 秒后自己收起来，不赖着不走
    window.clearTimeout(bubbleTimer);
    bubbleTimer = window.setTimeout(hideBubble, 10000);
  };

  // 每条引导只说一次（按 key 记忆）；面板打开时先入队
  const sayOnce = (key, text, question) => {
    if (store.get(key)) return;
    store.set(key, "1");
    if (bubble.hidden && panel.hidden) showBubbleNow(text, question);
    else bubbleQueue.push({ text, question });
  };

  // 语境解读专用：面板没开就直接顶掉当前气泡（如进站招呼），不排队。
  // 读者已经停在某一段，这段的解读比泛泛的招呼更要紧；面板开着则照常入队不打扰
  const sayNow = (key, text, question) => {
    if (store.get(key)) return;
    store.set(key, "1");
    if (panel.hidden) showBubbleNow(text, question);
    else bubbleQueue.push({ text, question });
  };

  // 追加一条消息气泡：who 为 me / seer（李煜） / system
  // 回答带「听」：调站内朗读服务读这条回答，点其他条会自动切换。
  let speaker = null;
  const stopSpeak = () => {
    if (!speaker) return;
    speaker.pause();
    speaker = null;
    document.querySelectorAll(".ai-guide-listen.is-reading").forEach((button) => {
      button.classList.remove("is-reading");
      button.textContent = "听";
      button.disabled = false;
    });
  };
  const readAloud = async (button, text) => {
    if (speaker) { stopSpeak(); return; }
    button.classList.add("is-reading");
    button.textContent = "读中…";
    button.disabled = true;
    try {
      const response = await fetch(ENDPOINT, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "speak", text: text.slice(0, 380) }),
      });
      if (!response.ok) throw new Error("read");
      const url = URL.createObjectURL(await response.blob());
      const audio = new Audio(url);
      speaker = audio;
      const done = () => {
        speaker = null;
        URL.revokeObjectURL(url);
        button.classList.remove("is-reading");
        button.textContent = "听";
        button.disabled = false;
      };
      audio.onended = done;
      audio.onerror = done;
      await audio.play();
    } catch {
      stopSpeak();
      button.title = "这条暂时读不出来";
    }
  };
  const appendMessage = (who, text) => {
    if (who === "me") {
      welcome.hidden = true;
      reset.hidden = false;
    }
    const wrap = document.createElement("div");
    wrap.className = `ai-guide-msg is-${who}`;
    const bubbleP = document.createElement("p");
    bubbleP.textContent = text;
    if (who === "seer") {
      const actions = document.createElement("div");
      actions.className = "ai-guide-msg-actions";
      const listen = document.createElement("button");
      listen.type = "button";
      listen.className = "ai-guide-listen";
      listen.textContent = "听";
      listen.setAttribute("aria-label", "朗读这条回答");
      listen.addEventListener("click", () => readAloud(listen, text));
      actions.append(listen);
      wrap.append(bubbleP, actions);
    } else {
      wrap.append(bubbleP);
    }
    body.append(wrap);
    scrollArea.scrollTop = scrollArea.scrollHeight;
    return wrap;
  };

  // 检索结果卡：标题、年份、原句，点击可继续追问
  const appendSources = (title, sources) => {
    if (!sources || !sources.length) return;
    const group = document.createElement("div");
    group.className = "ai-guide-sources";
    const label = document.createElement("span");
    label.className = "ai-guide-sources-label";
    label.textContent = title;
    group.append(label);
    sources.forEach((item) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "ai-guide-source";
      const head = document.createElement("b");
      head.textContent = `《${item.title}》`;
      const meta = document.createElement("small");
      meta.textContent = item.year ? `${item.year} 年` : "";
      const line = document.createElement("em");
      line.textContent = (item.content || "").slice(0, 42) + ((item.content || "").length > 42 ? "……" : "");
      card.append(head, meta, line);
      // 点击词卡：把问题填进输入框并直接追问
      card.addEventListener("click", () => {
        input.value = `《${item.title}》写了什么？`;
        submit("ask");
      });
      group.append(card);
    });
    body.append(group);
  };

  // ---------- Agent 动作卡 ----------
  // 后端 guide 函数的 Agent 循环会产出两类卡：
  //   navigate：带路卡（跳某一页 / life 年份锚点 / map 站点直达）
  //   poem：词卡（点击自动追问这首词）
  const inPages = /\/pages\//.test(location.pathname);
  // 静态页面与梦客服务可能分批更新，旧回答中的带路卡只显示现有站内目的地。
  const guideTargets = new Set([
    "index.html", ...Object.keys(PAGES).map((key) => `pages/${key}.html`),
    "pages/jianyu.html", "pages/learn.html", "pages/learn.html#voice",
    "pages/learn.html#brush", "pages/learn.html#write",
  ]);

  // 跟随带路卡：同页走平滑交互（不整页刷新），跨页拼相对站点根的路径
  const followNavigate = (card) => {
    if (card.page === pageKey) {
      // 年份共用同一块画面，先选中，再定位到年表。
      if (card.page === "life" && card.anchor) {
        const el = document.getElementById(card.anchor);
        if (el) {
          const timeline = el.closest("#timeline");
          if (timeline && el.matches(".timeline-item")) {
            el.dispatchEvent(new Event("timeline:select", { bubbles: true }));
          }
          (timeline || el).scrollIntoView({ block: "start" });
          return;
        }
      }
      // 同在水墨行迹：直接触发该站的镜头飞行（等同点朱砂点）
      if (card.page === "map" && card.spot) {
        const dot = document.querySelector(`.dot-btn[data-go="${card.spot}"]`);
        if (dot) {
          dot.click();
          return;
        }
      }
    }
    let href = (inPages ? "../" : "") + (card.href || "index.html");
    if (card.page === "map" && card.spot) href += `#spot=${card.spot}`;
    else if (card.anchor) href += `#${card.anchor}`;
    location.href = href;
  };

  // 渲染动作卡组：排在回答之后、来源词之前
  const appendCards = (cards) => {
    if (!Array.isArray(cards) || !cards.length) return;
    const group = document.createElement("div");
    group.className = "ai-guide-cards";
    cards.forEach((card) => {
      if (!card || typeof card !== "object") return;
      if (card.type === "person") {
        group.append(buildPersonCard(card));
        return;
      }
      const btn = document.createElement("button");
      btn.type = "button";
      const label = document.createElement("span");
      label.className = "ai-guide-card-label";
      const arrow = document.createElement("i");
      if (card.type === "navigate") {
        if (!guideTargets.has(card.href)) return;
        btn.className = "ai-guide-card is-navigate";
        label.textContent = card.label || "去看看";
        arrow.textContent = "↗";
        btn.append(label, arrow);
        btn.addEventListener("click", () => followNavigate(card));
      } else if (card.type === "poem") {
        btn.className = "ai-guide-card is-poem";
        label.textContent = `读《${card.title}》`;
        arrow.textContent = card.year ? `${card.year} 年` : "";
        btn.append(label, arrow);
        // 词卡：把追问写进输入框并直接发问
        btn.addEventListener("click", () => {
          input.value = `《${card.title}》写了什么？`;
          submit("ask");
        });
      } else {
        return; // 未知卡型直接跳过
      }
      group.append(btn);
    });
    if (!group.children.length) return;
    body.append(group);
  };

  // ---------- Agent 步骤与正史出处 ----------
  // 后端把每次工具调用记成一步（tool / args / hits），这里折成一行小字，
  // 让读者看见「梦客查过什么」；查到正史的，再附上可回溯的出处链接。
  const TOOL_LABELS = {
    search_poems: "词库",
    get_poem_detail: "词卡",
    get_timeline_event: "年表",
    get_location: "行迹",
    navigate_to: "带路",
    search_history: "正史",
    fetch_history_online: "在线",
  };

  const appendSteps = (steps, history) => {
    const rows = (Array.isArray(steps) ? steps : []).filter((step) => step && step.tool);
    const cites = (Array.isArray(history) ? history : []).filter((item) => item && item.book);
    if (!rows.length && !cites.length) return;
    const group = document.createElement("div");
    group.className = "ai-guide-steps";
    const label = document.createElement("span");
    label.className = "ai-guide-steps-label";
    label.textContent = "梦客查过";
    group.append(label);
    rows.slice(0, 6).forEach((step) => {
      const chip = document.createElement("span");
      chip.className = "ai-guide-step" + (step.ok === false ? " is-miss" : "");
      const name = TOOL_LABELS[step.tool] || "工具";
      const arg = step.args ? `「${step.args}」` : "";
      const result = step.ok === false ? "未查到" : `${step.hits} 条`;
      chip.textContent = `${name}${arg} · ${result}`;
      group.append(chip);
    });
    cites.slice(0, 3).forEach((item) => {
      const link = document.createElement("a");
      link.className = "ai-guide-cite";
      link.href = item.url || "#";
      link.target = "_blank";
      link.rel = "noopener";
      link.textContent = `《${item.book}·${item.juan}》`;
      link.title = item.title ? `《${item.book}》${item.juan} · ${item.title}` : `《${item.book}》${item.juan}`;
      group.append(link);
    });
    body.append(group);
  };

  // ---------- 引文展卷 / 四库对照 / 人物卡 ----------
  // 引文侧栏：点回答里点名的《书名·卷X》，从右侧展开这一卷的原文与文库出处
  const closeLeaf = () => {
    leaf.classList.remove("is-on");
    window.setTimeout(() => {
      if (!leaf.classList.contains("is-on")) leaf.hidden = true;
    }, 220);
  };

  const openLeaf = (title, meta, text, url) => {
    leafTitle.textContent = title || "原文";
    leafMeta.textContent = meta || "";
    leafText.textContent = text || "这一卷原文没有取到。";
    leafLink.href = url || "#";
    leafLink.hidden = !url;
    leaf.hidden = false;
    requestAnimationFrame(() => leaf.classList.add("is-on"));
  };

  leafClose.addEventListener("click", closeLeaf);

  // 滚轮：在窗头、快捷问、输入区上滚动也带着会话区走；会话区滚到尽头就放行给页面
  panel.addEventListener("wheel", (event) => {
    if (event.deltaY === 0) return;
    if (event.target.closest(".ai-guide-body, .ai-guide-leaf, .ai-guide-tool")) return;
    const area = panel.querySelector(".ai-guide-tool:not([hidden])") || scrollArea;
    const max = area.scrollHeight - area.clientHeight;
    if (max <= 1) return;
    const atTop = area.scrollTop <= 0 && event.deltaY < 0;
    const atEnd = area.scrollTop >= max - 1 && event.deltaY > 0;
    if (atTop || atEnd) return; // 尽头交给页面，继续滚动不会被吞掉
    area.scrollTop += event.deltaY;
    event.preventDefault();
  }, { passive: false });

  // 引文条目：回答里点名的卷，点一下展开原文，读者可自行核对
  const appendCitations = (citations) => {
    const list = (Array.isArray(citations) ? citations : []).filter((c) => c && c.text);
    if (!list.length) return;
    const group = document.createElement("div");
    group.className = "ai-guide-cites";
    const label = document.createElement("span");
    label.className = "ai-guide-cites-label";
    label.textContent = "原文核对";
    group.append(label);
    list.forEach((c) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ai-guide-quote";
      btn.textContent = `《${c.book}·${c.juan}》`;
      btn.title = "展开这一卷的原文";
      btn.addEventListener("click", () => openLeaf(`《${c.book}·${c.juan}》`, c.tierLabel || "", c.text, c.url));
      group.append(btn);
    });
    body.append(group);
  };

  // 四库对照：折叠区里按库别并排，每条都可点开原文
  const appendCompare = (groups, conflict) => {
    const list = (Array.isArray(groups) ? groups : []).filter((g) => g && Array.isArray(g.items) && g.items.length);
    if (!list.length) return;
    const box = document.createElement("details");
    box.className = "ai-guide-compare";
    const head = document.createElement("summary");
    head.textContent = `四库对照 · ${list.length} 库`;
    box.append(head);
    if (conflict) {
      const note = document.createElement("p");
      note.className = "ai-guide-compare-note";
      note.textContent = "各库对同一事的记法有出入，可逐条比对。";
      box.append(note);
    }
    list.forEach((g) => {
      const row = document.createElement("div");
      row.className = `ai-guide-tier is-${String(g.tier || "A").toLowerCase()}`;
      const tag = document.createElement("span");
      tag.className = "ai-guide-tier-tag";
      tag.textContent = g.tierLabel || `库${g.tier}`;
      row.append(tag);
      g.items.forEach((item) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "ai-guide-tier-item";
        const book = document.createElement("b");
        book.textContent = `《${item.book}·${item.juan}》`;
        const text = document.createElement("em");
        text.textContent = item.text || "";
        btn.append(book, text);
        btn.addEventListener("click", () => openLeaf(`《${item.book}·${item.juan}》`, g.tierLabel || "", item.text, item.url));
        row.append(btn);
      });
      box.append(row);
    });
    body.append(box);
  };

  // 争议辨析徽标：本轮按「正史记载 / 笔记传闻 / 一般看法」三层作答
  const appendDispute = () => {
    const tag = document.createElement("p");
    tag.className = "ai-guide-dispute";
    tag.textContent = "争议辨析 · 正史记载 / 笔记传闻 / 一般看法";
    body.append(tag);
  };

  // 人物档案卡：一句话档案 + 两条可点追问（有年份锚点的可直达时间轴）
  const buildPersonCard = (card) => {
    const box = document.createElement("div");
    box.className = "ai-guide-person";
    const head = document.createElement("p");
    head.className = "ai-guide-person-head";
    const name = document.createElement("b");
    name.textContent = card.name || "";
    const title = document.createElement("small");
    title.textContent = card.title || "";
    head.append(name, title);
    const archive = document.createElement("p");
    archive.className = "ai-guide-person-archive";
    archive.textContent = card.archive || "";
    const asks = document.createElement("div");
    asks.className = "ai-guide-person-asks";
    (card.asks || []).slice(0, 3).forEach((q) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = q;
      btn.addEventListener("click", () => {
        input.value = q;
        submit("ask");
      });
      asks.append(btn);
    });
    if (card.anchor) {
      const go = document.createElement("button");
      go.type = "button";
      go.className = "ai-guide-person-go";
      go.textContent = "看这一年 ↗";
      go.addEventListener("click", () => followNavigate({ page: "life", href: "pages/life.html", anchor: card.anchor }));
      asks.append(go);
    }
    box.append(head, archive, asks);
    return box;
  };

  // 只有题签跟随页面变化，已经聊过的话题由读者决定是否接续。
  let liveChips = null;
  const renderChips = () => {
    const title = scene.title || "虞美人·春花秋月何时了";
    const suggestions = {
      ask: [...scene.prompts, ...(liveChips || page.chips)],
      search: ["春水", "月", "梧桐"],
      tutor: [`《${title}》先看哪处景物？`, `《${title}》的语气在哪里转折？`],
      cite_check: [],
    };
    const lead = {
      ask: page.lead,
      search: "输入一个意象、一句词，或点选下方的字眼，在站内词库中寻找相关作品。",
      tutor: "从观察、手法到情感，我会一次给你一个提示。也可以写下另一首词的完整题名。",
      cite_check: "贴入带有史书名和卷次的引文，我会逐条核对出处。请保留《书名·卷次》和引号中的原文。",
    };
    root.querySelector(".ai-guide-lead").textContent = lead[mode];
    chips.replaceChildren();
    [...new Set(suggestions[mode])].slice(0, 3).forEach((text) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "ai-guide-chip";
      chip.textContent = text;
      chip.addEventListener("click", () => submit(mode, text));
      chips.append(chip);
    });
    const paths = root.querySelector(".ai-guide-paths");
    paths.replaceChildren();
    for (const { label, href } of scene.links) {
      const link = document.createElement("a");
      link.href = href;
      link.textContent = `${label} ↗`;
      link.addEventListener("click", () => close());
      paths.append(link);
    }
  };

  const request = async (payload) => {
    const response = await fetch(ENDPOINT, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, page: scene.label, sessionId }),
      // 本地模型首轮加载较慢，留足等待；云端一般两三秒即回，不受影响。
      signal: AbortSignal.timeout(150000),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "梦客暂未应答，请稍后再试。");
    return data;
  };

  // 对话只在本标签页留最近一问一答。留言页单独隔离，避免把回笺带到下一页。
  const readMemory = () => {
    try {
      const parsed = JSON.parse(store.get(memoryKey));
      if (Array.isArray(parsed?.turns)) {
        return {
          page: String(parsed.page || ""),
          turns: parsed.turns
            .filter((turn) => typeof turn?.question === "string" && typeof turn?.answer === "string")
            .slice(-3),
        };
      }
    } catch { /* 损坏的旧记录不进入请求。 */ }
    return { page: "", turns: [] };
  };
  const remember = (question, answer) => {
    history.push({ role: "user", content: question }, { role: "assistant", content: answer });
    if (history.length > 6) history.splice(0, history.length - 6);
    if (pageKey !== "jianyu") {
      const memory = readMemory();
      memory.page = pageKey;
      memory.turns.push({ question, answer });
      store.set(memoryKey, JSON.stringify(memory));
      // 旧字段保留最后一条，老版本页面仍能接住最近一问。
      store.set(lastKey, JSON.stringify({ question, answer }));
    }
  };
  const offerResume = () => {
    if (pageKey === "jianyu" || body.childElementCount) return;
    const memory = readMemory();
    if (!memory.turns.length) {
      try {
        const old = JSON.parse(store.get(lastKey));
        if (typeof old?.question === "string" && typeof old?.answer === "string") {
          memory.turns.push({ question: old.question, answer: old.answer });
        }
      } catch { /* 旧字段损坏则跳过 */ }
    }
    resume.hidden = reset.hidden = !memory.turns.length;
    if (!memory.turns.length) return;
    const tail = memory.turns[memory.turns.length - 1];
    const label = memory.page && memory.page !== pageKey
      ? `接着上一页的话题 · ${tail.question}` : `接着问 · ${tail.question}`;
    resume.textContent = label;
    resume.onclick = () => continueMemory(memory);
  };
  const tools = Array.from(panel.querySelectorAll(".ai-guide-tool"));
  const tabs = Array.from(panel.querySelectorAll("[data-view]"));
  const chat = panel.querySelector(".ai-guide-chat");
  const showView = (name) => {
    chat.hidden = name !== "chat";
    if (chat.hidden) stopVoiceInput(true);
    tabs.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.view === name)));
    for (const tool of tools) {
      tool.hidden = tool.dataset.tool !== name;
      if (tool.hidden || tool.firstChild) continue;
      // 小测与对读按首次点选加载，回到上一个标签仍保留作答和已选词句。
      const plugin = name === "quiz" ? window.LiyuGuideQuiz : window.LiyuGuideCompare;
      plugin.mount(tool, {
        request, context: () => scene, continueChat,
        ask(question) {
          showView("chat");
          if (busy) { input.value = question; return; }
          submit("ask", question);
        },
      });
    }
  };
  const continueChat = (question, answer) => {
    showView("chat");
    if (busy) {
      input.value = question;
      return;
    }
    setMode("ask");
    history.length = 0;
    appendMessage("me", question);
    appendMessage("seer", answer);
    remember(question, answer);
    input.focus({ preventScroll: true });
  };
  // 跨页接续：把最近几轮原样铺回对话，读者接着问时一并带给梦客。
  const continueMemory = (memory) => {
    showView("chat");
    setMode("ask");
    if (busy) { input.focus({ preventScroll: true }); return; }
    history.length = 0;
    welcome.hidden = true;
    reset.hidden = false;
    for (const turn of memory.turns) {
      history.push({ role: "user", content: turn.question }, { role: "assistant", content: turn.answer });
      appendMessage("me", turn.question);
      appendMessage("seer", turn.answer);
    }
    input.focus({ preventScroll: true });
  };
  tabs.forEach(button => button.addEventListener("click", () => showView(button.dataset.view)));
  reset.addEventListener("click", () => {
    if (busy) return;
    history.length = 0;
    body.replaceChildren();
    input.value = "";
    if (pageKey !== "jianyu") {
      store.set(lastKey, "");
      store.set(memoryKey, "");
    }
    reset.hidden = resume.hidden = true;
    welcome.hidden = false;
    showView("chat");
    setMode("ask");
    scrollArea.scrollTop = 0;
  });

  // 打开面板：收起时用 hidden 避免占位与误触
  const open = () => {
    hideBubble();
    if (scene.hidden) return;
    placePanel();
    panel.hidden = false;
    // 下一帧加类，触发淡入与位移过渡
    requestAnimationFrame(() => panel.classList.add("is-on"));
    root.classList.add("is-open");
    seal.setAttribute("aria-expanded", "true");
    offerResume();
    // 手机打开时先让读者选问题，避免软键盘遮住推荐入口。
    closeBtn.focus({ preventScroll: true });
    document.dispatchEvent(new Event("guide:visibility"));
  };

  const close = () => {
    stopSpeak();
    stopVoiceInput(true);
    closeLeaf();
    panel.classList.remove("is-on");
    root.classList.remove("is-open");
    seal.setAttribute("aria-expanded", "false");
    // 等过渡结束再隐藏
    window.setTimeout(() => {
      if (!root.classList.contains("is-open")) panel.hidden = true;
      flushBubbleQueue();
    }, 240);
    if (!root.hidden) seal.focus({ preventScroll: true });
    document.dispatchEvent(new Event("guide:visibility"));
  };

  let suppressClick = false;
  seal.addEventListener("click", () => {
    // 拖拽刚结束时的那一次 click 不算数
    if (suppressClick) return;
    if (!root.classList.contains("is-open")) open();
    else close();
  });
  closeBtn.addEventListener("click", close);

  // 阅读窗口、年表和封面都有自己的翻页快捷键；梦客内的输入不能翻动底下的书。
  root.addEventListener("keydown", (event) => {
    event.stopPropagation();
    if (event.key !== "Escape" || event.isComposing || panel.hidden) return;
    event.preventDefault();
    if (leaf.classList.contains("is-on")) closeLeaf();
    else close();
  });
  for (const type of ["touchstart", "touchend", "wheel"]) {
    root.addEventListener(type, event => event.stopPropagation(), { passive: true });
  }

  // 核对引文也是一种独立模式，选中后按回车或点提交得到同一种结果。
  const setMode = (next) => {
    mode = next;
    modeButtons.forEach(button => {
      const selected = button.dataset.mode === mode;
      button.classList.toggle("is-on", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    if (mode === "cite_check") {
      input.placeholder = "贴上要核对的文字，如「《南唐书·卷三》……」";
    } else if (mode === "search") {
      input.placeholder = "输入意象或词句，如「春水」「西楼」";
    } else if (mode === "tutor") {
      input.placeholder = scene.title ? "问这一阕，或另写词名……" : "带上词名，如《清平乐》如何写离恨？";
    } else {
      input.placeholder = "问词、问人、问这一年……";
    }
    send.textContent = { ask: "问", search: "查", tutor: "读", cite_check: "核" }[mode];
    renderChips();
  };

  // 引用核对结果：按状态打标，附 note 与可点的原文链接
  const CITE_STATUS_LABEL = {
    verified: "可核",
    mismatch: "引文不符",
    not_found: "查无此卷",
    unreferenced: "未标出处",
  };
  const renderCiteChecks = (checks, summary) => {
    const list = (Array.isArray(checks) ? checks : []).filter(Boolean);
    const box = document.createElement("section");
    box.className = "ai-guide-citecheck";
    box.setAttribute("aria-label", "引用核对结果");
    const label = document.createElement("span");
    label.className = "ai-guide-citecheck-label";
    label.textContent = summary && summary.total ? `引用核对 · ${summary.total} 处` : "引用核对";
    box.append(label);
    if (!list.length) {
      const empty = document.createElement("p");
      empty.className = "ai-guide-citecheck-empty";
      empty.textContent = "没有检到可核对的引文。";
      box.append(empty);
    }
    list.forEach((check) => {
      const status = Object.prototype.hasOwnProperty.call(CITE_STATUS_LABEL, check.status)
        ? check.status
        : "not_found";
      const item = document.createElement("div");
      item.className = "ai-guide-check";
      const tag = document.createElement("span");
      tag.className = `cite-tag is-${status.replace(/_/g, "-")}`;
      tag.textContent = CITE_STATUS_LABEL[status];
      const claim = document.createElement("p");
      claim.className = "ai-guide-check-claim";
      claim.textContent = check.claim || check.quote || "（此项无正文）";
      item.append(tag, claim);
      if (check.cited && check.cited.book) {
        const cited = document.createElement("p");
        cited.className = "ai-guide-check-cited";
        cited.textContent = `出处：《${check.cited.book}${check.cited.juan ? `·${check.cited.juan}` : ""}》`;
        item.append(cited);
      }
      if (check.quote) {
        const quote = document.createElement("p");
        quote.className = "ai-guide-check-quote";
        quote.textContent = `「${check.quote}」`;
        item.append(quote);
      }
      if (check.note) {
        const note = document.createElement("p");
        note.className = "ai-guide-check-note";
        note.textContent = check.note;
        item.append(note);
      }
      if (check.evidence && check.evidence.url) {
        const link = document.createElement("a");
        link.className = "ai-guide-check-link";
        link.href = check.evidence.url;
        link.target = "_blank";
        link.rel = "noopener";
        link.textContent = "查看原文 ↗";
        item.append(link);
      }
      box.append(item);
    });
    body.append(box);
    scrollArea.scrollTop = scrollArea.scrollHeight;
  };

  // 导学模式：三阶提示；answer 只在第三阶且用户点「看参考答案」后才显示
  const TUTOR_FOCUS_LABEL = { observation: "观察", craft: "手法", emotion: "情感" };
  // 读者显式点名另一阕时，不能拿当前画面的词作覆盖它；同调多首交给服务端辨认。
  const activePoem = async (text, here) => {
    const named = text.match(/《([^》]+)》/)?.[1];
    if (!named && !here.title) return;
    if (here.slug && (!named || named === here.title || named === here.title.split("·")[0])) return here.slug;
    try {
      const works = await window.LiyuGuideReading.load();
      return works.find(work => work.title === (named || here.title))?.slug;
    } catch { return; }
  };
  const setBusy = (on) => {
    busy = on;
    reset.disabled = send.disabled = on;
    body.setAttribute("aria-busy", String(on));
  };
  const submitTutor = async (text) => {
    if (!text || busy) return;
    const here = scene;
    appendMessage("me", text);
    setBusy(true);
    const loading = appendMessage("system", "梦客在想，怎样引你自己读出来……");
    loading.classList.add("is-loading");
    const poemSlug = await activePoem(text, here);

    let card = null;
    let revealed = false;
    let pending = false;

    const renderHint = (data, level) => {
      const hint = data.hint || {};
      if (!card) {
        card = document.createElement("section");
        card.className = "ai-guide-tutor";
        card.setAttribute("aria-live", "polite");
        body.append(card);
      }
      card.innerHTML = "";
      const focusText = TUTOR_FOCUS_LABEL[hint.focus] || "";
      const head = document.createElement("p");
      head.className = "ai-guide-tutor-level";
      head.textContent = `导学 · 第 ${level} 阶${focusText ? ` · ${focusText}` : ""}`;
      const prompt = document.createElement("p");
      prompt.className = "ai-guide-tutor-prompt";
      prompt.textContent = hint.prompt || "先说说你读到了什么？";
      const actions = document.createElement("div");
      actions.className = "ai-guide-tutor-actions";
      if (level < 3) {
        const more = document.createElement("button");
        more.type = "button";
        more.className = "ai-guide-tutor-more";
        more.textContent = "再想一想";
        more.addEventListener("click", () => request(level + 1, false));
        actions.append(more);
      } else if (!revealed) {
        const show = document.createElement("button");
        show.type = "button";
        show.className = "ai-guide-tutor-reveal";
        show.textContent = "看参考答案";
        show.addEventListener("click", () => request(3, true));
        actions.append(show);
      }
      card.append(head, prompt);
      if (actions.children.length) card.append(actions);
      // 关键闸门：未到第三阶或未点击前，answer 绝不进入页面
      if (revealed && level === 3 && data.answer) {
        const details = document.createElement("details");
        details.className = "ai-guide-answer answer-reveal";
        details.open = !document.body.classList.contains("class-mode") && !document.body.classList.contains("student-mode");
        const summary = document.createElement("summary");
        summary.textContent = "参考答案";
        const answer = document.createElement("p");
        answer.textContent = data.answer;
        details.append(summary, answer);
        card.append(details);
      }
      scrollArea.scrollTop = scrollArea.scrollHeight;
    };

    const request = async (level, reveal) => {
      if (pending || (busy && card)) return;
      pending = true;
      setBusy(true);
      if (card) card.querySelectorAll("button").forEach((button) => (button.disabled = true));
      try {
        const response = await fetch(ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "tutor",
            poemSlug,
            message: text,
            hintLevel: level,
            reveal: Boolean(reveal),
            page: here.label,
            sessionId,
          }),
        });
        const data = await response.json();
        if (!response.ok || !data.hint) {
          appendMessage("system", data.error || data.answer || "暂时没有导学提示。");
          return;
        }
        if (reveal && !data.answer) {
          appendMessage("system", "参考解读暂未取到，仍可重试。");
          return;
        }
        if (reveal) revealed = true;
        loading.remove();
        renderHint(data, level);
      } catch (error) {
        appendMessage("system", `暂时没接上：${explainError(error)}`);
      } finally {
        pending = false;
        setBusy(false);
        if (card) card.querySelectorAll("button").forEach((button) => (button.disabled = false));
      }
    };

    try {
      await request(1, false);
    } finally {
      loading.remove();
      setBusy(false);
    }
  };

  // 模式切换：检索只返回词库，不调用模型
  modeButtons.forEach((button) => {
    button.addEventListener("click", () => setMode(button.dataset.mode));
  });

  // 发送问答：统一处理 loading、错误与结果渲染
  // 写作页提问断句、平仄、押韵时，把当前词牌与片段带出去，后端按站内练习谱作答。
  const patternRef = (snap) => {
    const parts = (snap?.id || "").split(":");
    const id = parts[1], scope = parts[2];
    if (!id || id === "free" || !window.ciPatterns?.some((item) => item.id === id)) return undefined;
    return ["first", "last", "all"].includes(scope) ? { patternId: id, scope } : undefined;
  };
  const submit = async (action = mode, preset) => {
    const text = (preset ?? input.value).trim();
    if (!text || busy) return;
    if (!preset) input.value = "";
    if (action !== mode) setMode(action);
    // 导学走独立的三阶流程，保留原有问答 / 检索逻辑不动
    if (action === "tutor") {
      submitTutor(text);
      return;
    }
    const here = scene;
    const question = appendMessage("me", text);
    setBusy(true);
    const loading = appendMessage("system", action === "ask" ? "梦客正在斟酌……" : "正在查阅原文……");
    loading.classList.add("is-loading");

    try {
      const data = await request({
        action, message: text,
        poemSlug: action === "ask" ? await activePoem(text, here) : undefined,
        pattern: action === "ask" ? patternRef(here) : undefined,
        history: action === "ask" && pageKey !== "jianyu" ? history.slice(-6) : [],
      });
      loading.remove();
      if (data.blocked) {
        appendMessage("system", data.answer);
        return;
      }

      // 引用核对：只渲染逐条核对结果，不走回答气泡
      if (action === "cite_check") {
        renderCiteChecks(data.checks, data.summary);
        return;
      }

      const answer = data.answer || "这一处我没有答上来。";
      appendMessage("seer", answer);
      // 争议辨析徽标 → 引文核对 → 四库对照，再交代查过什么与动作卡
      if (action === "ask" && data.dispute) appendDispute();
      if (action === "ask") appendCitations(data.citations);
      if (action === "ask") appendCompare(data.compare, data.compareConflict);
      if (action === "ask") appendSteps(data.steps, data.history);
      if (action === "search") {
        appendSources(`检索到 ${(data.sources || []).length} 阕相关词作`, data.sources);
      } else {
        // Agent 动作卡（带路 / 词卡）排在来源词之前
        appendCards(data.cards);
        // 问答也附上引用的词作，便于顺着读下去
        appendSources("可继续读的词作", data.sources);
        // 记录上下文，供下一轮追问
        if (data.model !== "time-gate" && data.answer) remember(text, answer);
      }
      // 长回答常附数张引文卡，停在回答的开头，避免读者先看到最末一张卡。
      scrollArea.scrollTop = question.offsetTop - 12;
    } catch (error) {
      loading.remove();
      const failed = appendMessage("system", `暂时没接上：${explainError(error)}`);
      const retry = document.createElement("button");
      retry.type = "button";
      retry.textContent = "重试";
      retry.onclick = () => { if (!busy) { failed.remove(); submit(action, text); } };
      failed.append(retry);
    } finally {
      setBusy(false);
    }
  };

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    submit();
  });

  // 输入回车直接发送（输入框已是单行，天然支持）
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.isComposing && event.keyCode !== 229) {
      event.preventDefault();
      submit();
    }
  });

  // 站内其它模块（文创卡、正文入口）可派发 ai-guide-ask 事件，
  // 把一句预设问题直接交给梦客：打开面板、填入、发问
  document.addEventListener("ai-guide-ask", (event) => {
    const question = event.detail?.question;
    if (!question) return;
    if (!root.classList.contains("is-open")) open();
    showView("chat");
    if (busy) input.value = question;
    else submit("ask", question);
  });

  // ---------- 南唐卷首「心情笺」的 AI 伴写 / 解读 / 评分 ----------
  // 结果先落在表单下方的小笺里，可一键采纳，不打断原有的「随风去」提交流程。
  const initWriteTools = () => {
    document.querySelectorAll(".mood-form").forEach((formEl) => {
      const field = formEl.querySelector("textarea");
      const feedback = formEl.querySelector(".mood-feedback");
      if (!field || !feedback) return;

      // 工具条：语气与站点一致
      const tools = document.createElement("div");
      tools.className = "ai-write-tools";
      tools.innerHTML = `
        <button type="button" data-ai-action="compose">让李煜续成一首词</button>
        <button type="button" data-ai-action="interpret">请李煜解读</button>
        <button type="button" data-ai-action="critique">请李煜打分</button>
      `;
      // 结果笺：默认隐藏，拿到回答后再展开
      const resultBox = document.createElement("div");
      resultBox.className = "ai-write-result";
      resultBox.setAttribute("aria-live", "polite");
      resultBox.hidden = true;
      feedback.before(tools, resultBox);

      // 在结果笺里写一句轻提示（loading / error）
      const setHint = (text, isError) => {
        resultBox.hidden = false;
        resultBox.classList.toggle("is-error", Boolean(isError));
        resultBox.innerHTML = "";
        const p = document.createElement("p");
        p.className = "ai-write-hint";
        p.textContent = text;
        resultBox.append(p);
      };

      // 把回答渲染成小笺：正文 + 操作按钮
      const renderAnswer = (action, answer) => {
        resultBox.hidden = false;
        resultBox.classList.remove("is-error");
        resultBox.innerHTML = "";
        const tag = document.createElement("span");
        tag.className = "ai-write-tag";
        tag.textContent = action === "compose" ? "李煜续写" : "李煜解读";
        const text = document.createElement("p");
        text.className = "ai-write-text";
        text.textContent = answer;
        resultBox.append(tag, text);

        const actions = document.createElement("div");
        actions.className = "ai-write-actions";
        if (action === "compose") {
          // 采纳续写：另起一行接在读者开头之后，并把光标移回文本末尾
          const adopt = document.createElement("button");
          adopt.type = "button";
          adopt.textContent = "接在开头后面";
          adopt.addEventListener("click", () => {
            const base = field.value.trim();
            field.value = base ? `${base}\n${answer}` : answer;
            field.dispatchEvent(new Event("input", { bubbles: true }));
            field.focus();
            resultBox.hidden = true;
          });
          actions.append(adopt);
        }
        const dismiss = document.createElement("button");
        dismiss.type = "button";
        dismiss.textContent = "收起";
        dismiss.addEventListener("click", () => {
          resultBox.hidden = true;
        });
        actions.append(dismiss);
        resultBox.append(actions);
      };

      // 戏评小笺：大分数 + 四维 + 评语 + 一处建议
      const renderCritique = (critique) => {
        if (!critique || typeof critique.total !== "number") {
          setHint("这一句还没评出来，再试一次。", true);
          return;
        }
        resultBox.hidden = false;
        resultBox.classList.remove("is-error");
        resultBox.innerHTML = "";
        const tag = document.createElement("span");
        tag.className = "ai-write-tag";
        tag.textContent = "李煜戏评";

        const head = document.createElement("div");
        head.className = "ai-critique-head";
        const score = document.createElement("strong");
        score.className = "ai-critique-score";
        score.textContent = String(critique.total);
        const unit = document.createElement("span");
        unit.className = "ai-critique-unit";
        unit.textContent = "分";
        head.append(score, unit);

        const dims = document.createElement("div");
        dims.className = "ai-critique-dims";
        (critique.dimensions || []).forEach((item) => {
          const row = document.createElement("span");
          row.className = "ai-critique-dim";
          const label = document.createElement("i");
          label.textContent = item.label;
          const value = document.createElement("b");
          value.textContent = String(item.score);
          row.append(label, value);
          dims.append(row);
        });

        const comment = document.createElement("p");
        comment.className = "ai-write-text";
        comment.textContent = critique.comment || "";
        resultBox.append(tag, head, dims, comment);

        if (critique.suggestion) {
          const suggestion = document.createElement("p");
          suggestion.className = "ai-critique-suggest";
          suggestion.textContent = `可改之处：${critique.suggestion}`;
          resultBox.append(suggestion);
        }
        if (critique.disclaimer) {
          const note = document.createElement("p");
          note.className = "ai-critique-note";
          note.textContent = critique.disclaimer;
          resultBox.append(note);
        }

        const actions = document.createElement("div");
        actions.className = "ai-write-actions";
        const revise = document.createElement("button");
        revise.type = "button";
        revise.textContent = "再改一改";
        revise.addEventListener("click", () => {
          resultBox.hidden = true;
          field.focus();
        });
        const dismiss = document.createElement("button");
        dismiss.type = "button";
        dismiss.textContent = "收起";
        dismiss.addEventListener("click", () => {
          resultBox.hidden = true;
        });
        actions.append(revise, dismiss);
        resultBox.append(actions);
      };

      // 请求：动作由按钮 data-ai-action 决定
      const run = async (action) => {
        const text = field.value.trim();
        if (!text) {
          setHint("先写下一句，再交给李煜。", true);
          field.focus();
          return;
        }
        setHint(
          action === "compose"
            ? "李煜正在顺着这句续下去……"
            : action === "critique"
              ? "李煜正在为这一句打分……"
              : "李煜正在读这一句……",
          false,
        );
        tools.querySelectorAll("button").forEach((button) => (button.disabled = true));
        try {
          const response = await fetch(ENDPOINT, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action, message: text, page: page.name, sessionId }),
          });
          const data = await response.json();
          if (!response.ok) throw new Error(data.error || "请求失败");
          if (action === "critique") renderCritique(data.critique);
          else renderAnswer(action, data.answer || "这一句我没有接上。");
        } catch (error) {
          setHint(`暂时没接上：${explainError(error)}`, true);
        } finally {
          tools.querySelectorAll("button").forEach((button) => (button.disabled = false));
        }
      };

      tools.querySelectorAll("button").forEach((button) => {
        button.addEventListener("click", () => run(button.dataset.aiAction));
      });
    });
  };

  // ---------- 引导：进站招呼 + 读到哪说到哪 ----------

  // 首页抵达动画结束前印章仍隐藏，必须等 arrival-lock 解除后再触发一次性招呼。
  const whenSealVisible = (callback) => {
    if (!document.body.classList.contains("home-page")) {
      callback();
      return;
    }
    const isSealVisible = () =>
      document.body.classList.contains("book-opened") &&
      !document.body.classList.contains("arrival-lock") &&
      seal.getClientRects().length > 0;
    if (isSealVisible()) {
      callback();
      return;
    }
    // 等封面打开且抵达遮罩收起，避免气泡在隐藏状态下被记成「已经说过」。
    const observer = new MutationObserver(() => {
      if (!isSealVisible()) return;
      observer.disconnect();
      callback();
    });
    observer.observe(document.body, { attributes: true, attributeFilter: ["class"] });
  };

  // 进站招呼：每次会话每页只说一次，2.6 秒后轻声出现
  const initGreeting = () => {
    whenSealVisible(() => {
      window.setTimeout(() => {
        const key = `liyu-ai-greet-${pageKey}`;
        sayOnce(key, page.greet, page.chips[0]);
      }, 2600);
    });
  };

  // 段落搭话：滚动到关键段落时，印章旁浮出一句话（每处每次会话只说一次）
  const initScrollHints = () => {
    if (!("IntersectionObserver" in window)) return;
    page.hints.forEach((hint, index) => {
      const target = document.querySelector(hint.sel);
      if (!target) return;
      const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          observer.disconnect();
          sayOnce(`liyu-ai-hint-${pageKey}-${index}`, hint.text, hint.question);
        });
      }, { threshold: 0.35 });
      observer.observe(target);
    });
  };

  // ---------- 段落语境：读到哪一段，关键词与解读跟到哪一段 ----------
  // 年表只跟随当前可见的年份，其他长页取离视口中心最近的段落；
  // map 页没有滚动段落：取笺卡上展开的站点名为正在读的段落。
  // 进入段落时立即换快捷问题；在同一段停留 1.2 秒以上，印章旁才浮出这段的解读
  //（停留门槛防止快速划过时气泡连珠炮；解读内容本地预写，零延迟零花费）
  const initSectionGuide = () => {
    const sections = page.sections;
    if (!sections || !sections.length) return;
    let activeKey = "";
    let dwellTimer = 0;

    const applySection = (sec) => {
      if (!sec || sec.key === activeKey) return;
      activeKey = sec.key;
      liveChips = sec.chips;
      // 面板开过客才需要即时刷新快捷问题；没开过则等首次打开时自然生效
      renderChips();
      window.clearTimeout(dwellTimer);
      dwellTimer = window.setTimeout(() => {
        if (activeKey === sec.key) {
          sayNow(`liyu-ai-sec-${pageKey}-${sec.key}`, sec.interpret, sec.question);
        }
      }, 1200);
    };

    // 地图页：监听笺卡上的站点名变化
    if (pageKey === "map") {
      const nameEl = document.querySelector("[data-spot-name]");
      if (!nameEl) return;
      const sync = () => {
        const name = (nameEl.textContent || "").trim();
        if (!name) return;
        const sec = sections.find((s) => name.includes(s.match));
        if (sec) applySection(sec);
      };
      new MutationObserver(sync).observe(nameEl, { childList: true, characterData: true, subtree: true });
      sync();
      return;
    }

    // 长页：滚动时找离视口中心最近的段落
    const items = sections
      .map((s) => ({ ...s, el: document.querySelector(s.sel) }))
      .filter((s) => s.el);
    if (!items.length) return;
    const timeline = pageKey === "life" && document.getElementById("timeline");
    let ticking = false;
    const check = () => {
      ticking = false;
      const mid = window.innerHeight / 2;
      let best = null;
      let bestDist = Infinity;
      items.forEach((s) => {
        if (timeline && (s.el.hidden || !s.el.classList.contains("is-active"))) return;
        const rect = s.el.getBoundingClientRect();
        if (timeline && (!rect.height || rect.bottom <= 0 || rect.top >= window.innerHeight)) return;
        const dist = Math.abs(rect.top + rect.height / 2 - mid);
        if (dist < bestDist) {
          bestDist = dist;
          best = s;
        }
      });
      // 最近的段落也得在大半屏之内才算「正在读」；都不在就恢复页面默认关键词
      if (best && (timeline || bestDist < window.innerHeight * 0.75)) {
        applySection(best);
      } else if (activeKey) {
        window.clearTimeout(dwellTimer);
        activeKey = "";
        liveChips = null;
        renderChips();
      }
    };
    const scheduleCheck = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(check);
      }
    };
    window.addEventListener("scroll", scheduleCheck, { passive: true });
    if (timeline) {
      timeline.addEventListener("timeline:change", scheduleCheck);
      window.addEventListener("resize", scheduleCheck);
    }
    check();
  };

  // ---------- 启动 ----------
  context.watch(next => {
    scene = next;
    root.hidden = next.hidden;
    // 浏览器会隔离原生模态框之外的控件，陪读应随书页入卷，并在合卷后回到原位。
    const host = next.host || document.body;
    if (root.parentNode !== host) host.append(root);
    if (next.hidden && root.classList.contains("is-open")) close();
    root.querySelector(".ai-guide-page").textContent = next.label;
    setMode(mode);
    alignPanel();
  });
  initPos();
  initWriteTools();
  // 阅读和练习场景保留安静的入口，原叙事里的段落旁白只在阅读对应章节时出现。
  // 其他模块（如填词写完一阕）可发提示事件，梦客按 key 只冒一次，不自动提问。
  window.addEventListener("liyu:guide-hint", (event) => {
    const { key, text, question } = event.detail || {};
    if (typeof key === "string" && typeof text === "string") sayOnce(`hint-${key}`, text, question);
  });
  if (!["index", "learn", "jianyu", "wenwu"].includes(pageKey)) {
    initGreeting();
    initScrollHints();
    initSectionGuide();
  }
})();
