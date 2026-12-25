// 课堂育人线 · 纯逻辑层
// 不碰网络、不依赖 index.ts，可被 node --test 直接覆盖。
// 负责：学案骨架、随堂小测、引用核对、诗教三阶提示文案。

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export type CraftItem = { name: string; line: string; note: string };
export type ImageItem = { word: string; line: string; note: string };
export type PoemMeta = {
  rhymeChars?: string[];
  craft?: CraftItem[];
  images?: ImageItem[];
};
export type Poem = {
  slug: string;
  title: string;
  tune?: string;
  year?: number;
  phase?: string;
  content: string;
  translation?: string;
  background?: string;
  appreciation?: string;
  keywords?: string[];
};

export type LessonSection = {
  id: string;
  kind: string;
  title: string;
  prompt?: string;
  answer?: string;
  reveal?: "teacher";
  lines?: { text: string; pause: boolean; rhyme: boolean }[];
  rows?: ImageItem[];
  citations?: Citation[];
};
export type Citation = { book: string; juan: string; quote?: string; url?: string; tierLabel?: string };
export type Lesson = {
  poem: { slug: string; title: string; tune: string; year: number | null; content: string };
  grade: "junior" | "senior";
  objectives: string[];
  sections: LessonSection[];
  citations: Citation[];
  teacherNote: string;
};

export type QuizOption = { id: string; text: string };
export type QuizItem = {
  id: string;
  kind: "date" | "imagery" | "craft" | "quote";
  stem: string;
  options: QuizOption[];
  answerId: string;
  explain: string;
  citations: Citation[];
};

const PHASE_LABEL: Record<string, string> = {
  early: "南唐盛时，宫中宴乐",
  middle: "在位中期，国势渐衰",
  late: "国破之后，囚居汴京",
};

export const phaseLabel = (phase?: string): string => PHASE_LABEL[phase ?? ""] ?? "难以据词断定";

// 词句按句读切开，保留句末标点，供诵读标记使用
export const splitPoemLines = (content: string): string[] =>
  (content.match(/[^。！？]+[。！？]?/g) ?? [])
    .map((line) => line.trim())
    .filter(Boolean);

export const buildRhythmLines = (poem: Poem, meta?: PoemMeta) => {
  const rhymes = new Set(meta?.rhymeChars ?? []);
  return splitPoemLines(poem.content).map((text) => {
    const last = text.replace(/[。！？，、；：]/g, "").slice(-1);
    return { text, pause: /[。！？]$/.test(text), rhyme: rhymes.has(last) };
  });
};

let metaCache: { dir: string; data: Record<string, PoemMeta> } | null = null;
export const loadPoemMeta = (rootDir: string): Record<string, PoemMeta> => {
  if (metaCache && metaCache.dir === rootDir) return metaCache.data;
  const file = join(rootDir, "data", "teaching", "poem-meta.json");
  let data: Record<string, PoemMeta> = {};
  try {
    if (existsSync(file)) data = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    console.warn("poem-meta.json 读取失败，lesson/quiz 将降级", error);
  }
  metaCache = { dir: rootDir, data };
  return data;
};

// 意象兜底：meta 缺失时，用 keywords 到原句里找
const imagesOf = (poem: Poem, meta?: PoemMeta): ImageItem[] => {
  if (meta?.images?.length) return meta.images;
  const lines = splitPoemLines(poem.content);
  return (poem.keywords ?? []).slice(0, 3).map((word) => ({
    word,
    line: lines.find((line) => line.includes(word)) ?? "",
    note: "由词作关键词提取",
  }));
};

const objectivesFor = (grade: "junior" | "senior"): string[] =>
  grade === "senior"
    ? [
        "语言建构：读准句读与韵脚，能用自己的话复述词意",
        "思维发展：能就词中一处矛盾或转折提出可讨论的问题",
        "审美鉴赏：辨析至少两种手法，并说明其表达效果",
        "文化传承：把词作放回 937—978 的时间线中理解",
      ]
    : [
        "语言建构：读准字音、句读，背下名句",
        "思维发展：能找出词中写了哪些景物",
        "审美鉴赏：说出一个意象为什么打动人",
        "文化传承：知道这首词写于怎样的时候",
      ];

const writingTask = (grade: "junior" | "senior", poem: Poem): string =>
  grade === "senior"
    ? `借鉴《${poem.tune ?? poem.title}》的写法，用「以景结情」写两句写愁的话，不直接出现「愁」字，不超过 40 字。`
    : `用 30 字写一件让你想起「${poem.keywords?.[0] ?? "这首词"}」的小事，不用现成词句。`;

export const buildLesson = (
  poem: Poem,
  meta: PoemMeta | undefined,
  grade: "junior" | "senior",
  focus?: string[],
): Lesson => {
  const wanted = new Set(focus?.length ? focus : ["preview", "recite", "imagery", "craft", "history", "writing"]);
  const lines = splitPoemLines(poem.content);
  const images = imagesOf(poem, meta);
  const craft = meta?.craft?.[0];
  const sections: LessonSection[] = [];

  if (wanted.has("preview")) {
    const key = poem.keywords?.[0] ?? images[0]?.word ?? "全词";
    sections.push({
      id: "preview",
      kind: "question",
      title: "预习一问",
      prompt: `通读全词，找出写到「${key}」的句子，并想想它出现在上片还是下片。`,
      answer: poem.appreciation ?? poem.translation ?? "",
      reveal: "teacher",
    });
  }

  if (wanted.has("recite")) {
    sections.push({
      id: "recite",
      kind: "rhythm",
      title: "诵读标记",
      prompt: "「／」处停顿，标红的字押韵；先默读一遍，再齐读。",
      lines: buildRhythmLines(poem, meta),
    });
  }

  if (wanted.has("imagery")) {
    sections.push({
      id: "imagery",
      kind: "table",
      title: "意象梳理",
      prompt: "把意象与原句对上，再说说它让你想到什么。",
      rows: images,
    });
  }

  if (wanted.has("craft")) {
    sections.push({
      id: "craft",
      kind: "analysis",
      title: "手法辨析",
      prompt: craft
        ? `这首词用了「${craft.name}」。请先找到「${craft.line}」，再说说它为什么这样写。`
        : "找出你认为写得最好的一句，说说它用了什么写法。",
      answer: craft ? `${craft.line}——${craft.note}` : poem.appreciation ?? "",
      reveal: "teacher",
      citations: [],
    });
  }

  if (wanted.has("history")) {
    sections.push({
      id: "history",
      kind: "context",
      title: "知人论世",
      prompt: `这首词约作于 ${poem.year ?? "?"} 年（${phaseLabel(poem.phase)}）。结合时代背景，说说作者为何写「${poem.keywords?.[0] ?? "这一句"}」。`,
      answer: poem.background ?? "这一节史料未载，可改为提问训练。",
      reveal: "teacher",
      citations: [],
    });
  }

  if (wanted.has("writing")) {
    sections.push({
      id: "writing",
      kind: "task",
      title: "迁移写作",
      prompt: writingTask(grade, poem),
    });
  }

  return {
    poem: {
      slug: poem.slug,
      title: poem.title,
      tune: poem.tune ?? "",
      year: poem.year ?? null,
      content: poem.content,
    },
    grade,
    objectives: objectivesFor(grade),
    sections,
    citations: [],
    teacherNote: "史实句均标注出处；学生版默认隐藏「教师可见」的参考答案；缺注释时请以原典为准。",
  };
};

// ---------- 随堂小测 ----------

const hashSeed = (text: string): number => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

const prng = (seed: number): (() => number) => {
  let a = seed || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const shuffle = <T>(list: T[], rand: () => number): T[] => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

const toOptions = (correct: string, distractors: string[], rand: () => number) => {
  const texts = shuffle([correct, ...distractors.filter((d) => d && d !== correct)].slice(0, 4), rand);
  const options = texts.map((text, index) => ({ id: "abcd"[index], text }));
  return { options, answerId: options.find((o) => o.text === correct)?.id ?? "a" };
};

export const buildQuiz = (
  poems: Poem[],
  metas: Record<string, PoemMeta>,
  kind: "date" | "imagery" | "craft" | "quote",
  count = 3,
  seed = "",
  poemSlug = "",
): QuizItem[] => {
  const rand = prng(hashSeed(`${seed}|${kind}|${poemSlug}`));
  const pool = poemSlug ? poems.filter((p) => p.slug === poemSlug) : shuffle(poems, rand);
  const allImages = Object.values(metas).flatMap((m) => m.images ?? []).map((i) => i.word);
  const allCrafts = Object.values(metas).flatMap((m) => m.craft ?? []).map((c) => c.name);
  const items: QuizItem[] = [];

  for (const poem of pool) {
    if (items.length >= Math.max(1, Math.min(5, count))) break;
    const meta = metas[poem.slug];
    let item: QuizItem | null = null;

    if (kind === "date" && poem.phase && PHASE_LABEL[poem.phase]) {
      const correct = PHASE_LABEL[poem.phase];
      const others = Object.values(PHASE_LABEL).filter((label) => label !== correct).slice(0, 2);
      const { options, answerId } = toOptions(correct, [...others, "难以据词断定"], rand);
      item = {
        id: `q-${hashSeed(`${seed}|${poem.slug}|date`).toString(16)}`,
        kind,
        stem: `《${poem.title}》最可能作于哪一时期？`,
        options,
        answerId,
        explain: `据词中「${poem.keywords?.[0] ?? "景物"}」与${poem.year ?? "?"}年的背景判断：${correct}。`,
        citations: [],
      };
    } else if (kind === "imagery") {
      const images = imagesOf(poem, meta);
      const picked = images[Math.floor(rand() * images.length)];
      if (picked && picked.line) {
        const { options, answerId } = toOptions(picked.word, shuffle(allImages, rand), rand);
        item = {
          id: `q-${hashSeed(`${seed}|${poem.slug}|imagery`).toString(16)}`,
          kind,
          stem: `「${picked.line}」中的主要意象是？`,
          options,
          answerId,
          explain: `${picked.word}：${picked.note || "见原句"}`,
          citations: [],
        };
      }
    } else if (kind === "craft") {
      const craft = meta?.craft?.[0];
      if (craft) {
        const { options, answerId } = toOptions(craft.name, shuffle(allCrafts, rand), rand);
        item = {
          id: `q-${hashSeed(`${seed}|${poem.slug}|craft`).toString(16)}`,
          kind,
          stem: `「${craft.line}」主要用了哪种手法？`,
          options,
          answerId,
          explain: `${craft.name}：${craft.note}`,
          citations: [],
        };
      }
    } else if (kind === "quote") {
      // 辨原句：答案句取自该阕正文，干扰句取站内其他词作的等长原句，避免生造词句。
      const sentences = poem.content.split(/[。！？；]/u)
        .map((part) => part.trim())
        .filter((part) => /\p{Script=Han}{5,12}/u.test(part));
      if (sentences.length) {
        const picked = sentences[Math.floor(rand() * sentences.length)];
        const bank = poems.filter((p) => p.slug !== poem.slug)
          .flatMap((p) => p.content.split(/[。！？；]/u).map((part) => part.trim())
            .filter((part) => /\p{Script=Han}{5,12}/u.test(part)));
        const distractors = shuffle(bank, rand)
          .sort((a, b) => Math.abs([...a].length - [...picked].length) - Math.abs([...b].length - [...picked].length))
          .slice(0, 3);
        const { options, answerId } = toOptions(picked, distractors, rand);
        item = {
          id: `q-${hashSeed(`${seed}|${poem.slug}|quote`).toString(16)}`,
          kind,
          stem: `下列哪一句出自《${poem.title}》？`,
          options,
          answerId,
          explain: `${picked}：见《${poem.title}》原词。`,
          citations: [],
        };
      }
    }

    if (item) items.push(item);
  }

  return items;
};

export const gradeQuiz = (item: QuizItem, choiceId: string) => ({
  correct: item.answerId === choiceId,
  answerId: item.answerId,
  explain: item.explain,
  citations: item.citations,
});

// ---------- 引用核对 ----------

const stripForCompare = (text: string): string =>
  text.replace(/[\s，。！？、；：…·「」“”《》（）()〔〕【】,.:;!?"'—-]/g, "");

const SIMPLIFY: Record<string, string> = {
  後: "后", 來: "来", 國: "国", 軍: "军", 戰: "战", 將: "将", 於: "于", 無: "无",
  開: "开", 關: "关", 東: "东", 馬: "马", 見: "见", 車: "车", 長: "长", 門: "门",
  問: "问", 間: "间", 陳: "陈", 劉: "刘", 張: "张", 楊: "杨", 趙: "赵", 錢: "钱",
  孫: "孙", 鄭: "郑", 吳: "吴", 韓: "韩", 興: "兴", 業: "业", 義: "义", 禮: "礼",
  樂: "乐", 書: "书", 學: "学", 進: "进", 遠: "远", 還: "还", 過: "过", 達: "达",
  運: "运", 選: "选", 邊: "边", 師: "师", 帶: "带", 歸: "归", 當: "当", 歲: "岁",
  歷: "历", 應: "应", 處: "处", 實: "实", 寶: "宝", 宮: "宫", 親: "亲", 愛: "爱",
  兒: "儿", 萬: "万", 觀: "观", 權: "权", 產: "产", 節: "节", 圍: "围", 圖: "图",
  園: "园", 遺: "遗", 燈: "灯", 燒: "烧", 淚: "泪", 畫: "画", 鳳: "凤", 龍: "龙",
  稱: "称", 繼: "继", 續: "续", 總: "总", 聖: "圣", 賢: "贤", 舊: "旧", 傳: "传",
  記: "记", 論: "论", 語: "语", 詔: "诏", 據: "据", 違: "违", 遷: "迁", 殺: "杀",
  賜: "赐", 藥: "药", 牽: "牵", 機: "机", 詩: "诗", 詞: "词", 賦: "赋", 難: "难",
  離: "离", 顧: "顾", 願: "愿", 亂: "乱", 憂: "忧", 驚: "惊", 懼: "惧",
};

const normalizeForCompare = (text: string): string =>
  stripForCompare(text)
    .split("")
    .map((ch) => SIMPLIFY[ch] ?? ch)
    .join("");

export type CiteResult = {
  claim: string;
  quote: string;
  cited: { book: string; juan: string };
  status: "verified" | "mismatch" | "not_found" | "unreferenced";
  evidence: { text: string; url: string } | null;
  note: string;
};

const sentenceAround = (text: string, index: number, length: number): string => {
  const start = Math.max(
    text.lastIndexOf("。", index),
    text.lastIndexOf("！", index),
    text.lastIndexOf("？", index),
    text.lastIndexOf("；", index),
    text.lastIndexOf("\n", index),
  ) + 1;
  const stops = [text.indexOf("。", index + length), text.indexOf("！", index + length), text.indexOf("？", index + length)]
    .filter((n) => n >= 0);
  const end = stops.length ? Math.min(...stops) + 1 : text.length;
  return text.slice(start, end).trim();
};

export const checkCitations = (
  text: string,
  lookup: (book: string, juan: string) => { text: string; url: string } | null,
): { checks: CiteResult[]; summary: { total: number; verified: number; mismatch: number; not_found: number; unreferenced: number } } => {
  const checks: CiteResult[] = [];
  const seen = new Set<string>();
  const citedSpans: { start: number; end: number }[] = [];
  const citeRe = /《([^《》\n]{1,16}?)(?:[·・/／]?\s*(卷[0-9零〇一二三四五六七八九十百]{1,6}))?》/g;
  let match: RegExpExecArray | null;

  while ((match = citeRe.exec(text)) !== null) {
    const book = match[1].trim();
    const juan = (match[2] ?? "").replace(/^第/, "").trim();
    const sentence = sentenceAround(text, match.index, match[0].length);
    const quote = (sentence.match(/「([^」]{2,40})」/) ?? sentence.match(/“([^”]{2,40})”/) ?? [])[1] ?? "";
    const key = `${book}|${juan}|${quote}`;
    if (!seen.has(key)) {
      seen.add(key);
      const found = juan ? lookup(book, juan) : null;
      let status: CiteResult["status"] = "not_found";
      let note = "";
      if (!juan) {
        note = "未标卷次，无法核对；请补《书名·卷X》。";
      } else if (!found) {
        note = "四库未收此卷，或卷次无法定位。";
      } else if (quote && !normalizeForCompare(found.text).includes(normalizeForCompare(quote))) {
        status = "mismatch";
        note = "卷次可定位，但引文与原文不符。";
      } else {
        status = "verified";
        note = quote ? "卷内可检得该引文。" : "书卷存在；建议补一处原文以增强可信度。";
      }
      checks.push({
        claim: sentence.replace(/「[^」]*」|“[^”]*”/g, "").trim() || sentence,
        quote,
        cited: { book, juan },
        status,
        evidence: found ? { text: found.text.slice(0, 320), url: found.url } : null,
        note,
      });
    }
    citedSpans.push({ start: match.index, end: match.index + match[0].length });
  }

  // 有引文但没标出处：只提醒，不判真伪
  const quoteRe = /「([^」]{4,60})」/g;
  let q: RegExpExecArray | null;
  while ((q = quoteRe.exec(text)) !== null) {
    const inside = citedSpans.some((span) => q!.index >= span.start && q!.index <= span.end);
    if (inside) continue;
    const key = `|${q[1]}`;
    if (seen.has(key)) continue;
    seen.add(key);
    checks.push({
      claim: sentenceAround(text, q.index, q[0].length).replace(/「[^」]*」/g, "").trim(),
      quote: q[1],
      cited: { book: "", juan: "" },
      status: "unreferenced",
      evidence: null,
      note: "此处有引文但未标出处，请补《书名·卷X》。",
    });
  }

  const summary = {
    total: checks.length,
    verified: checks.filter((c) => c.status === "verified").length,
    mismatch: checks.filter((c) => c.status === "mismatch").length,
    not_found: checks.filter((c) => c.status === "not_found").length,
    unreferenced: checks.filter((c) => c.status === "unreferenced").length,
  };
  return { checks, summary };
};

// ---------- 诗教三阶提示 ----------

export const tutorFocus = (level: number): "observation" | "craft" | "emotion" =>
  level <= 1 ? "observation" : level === 2 ? "craft" : "emotion";

export const buildTutorInstruction = (
  level: number,
  poem: Poem,
  message: string,
  meta?: PoemMeta,
): string => {
  const craft = meta?.craft?.[0];
  const levelRule = level <= 1
    ? "只问一个『你看到了什么』式的观察问题，不解释、不评价、不翻译、不给结论。"
    : level === 2
      ? `只给一条手法或结构上的线索（可提到「${craft?.name ?? "写法"}」），仍用问题结尾，不给完整答案。`
      : "可以点到情感与主旨，但仍先问一句，再给不超过 80 字的参考说法。";
  return `学生在读《${poem.title}》，问：「${message || "这首词怎么读"}」。
这是第 ${level} 阶提示。${levelRule}
要求：
① 只输出一段话，40—90 字，结尾必须是一个问句；
② 不写整首译文，不逐句翻译，不用「表达了」「表现了」这类赏析腔；
③ 只依据下面的词作，不许补充史料没有的内容：
${poem.content}
${poem.appreciation ? `参考赏析：${poem.appreciation}` : ""}`;
};

export const tutorFallback = (level: number, poem: Poem, meta?: PoemMeta) => {
  const lines = splitPoemLines(poem.content);
  const craft = meta?.craft?.[0];
  const prompts: Record<number, string> = {
    1: `先只看开头两句：${lines[0] ?? ""} 这里面反复出现的是什么？`,
    2: craft
      ? `注意「${craft.line}」这一句，它用了「${craft.name}」。你能说说它为什么这样写吗？`
      : "找一找上下片之间，哪一处意思忽然转了？",
    3: `把这首词放回 ${poem.year ?? "那一年"}：它写的只是一个人的愁，还是更大的东西？`,
  };
  return {
    level,
    focus: tutorFocus(level),
    prompt: prompts[level] ?? prompts[1],
    lookAt: lines.slice(0, 2),
    followUps: level < 3 ? ["再读一遍下片，有没有一个字的语气变了？"] : ["如果只留一句，你会留哪一句？为什么？"],
  };
};

// ---------- 自主作词 · 梦客戏评 ----------

export type CritiqueDimension = { key: string; label: string; score: number };
export type Critique = {
  total: number;
  dimensions: CritiqueDimension[];
  comment: string;
  suggestion: string;
  disclaimer: string;
};

const CRITIQUE_DISCLAIMER = "梦客戏评，只作游戏，不作学业评价。";

const CRITIQUE_IMAGERY = [
  "春水", "一江", "月", "西楼", "梧桐", "落花", "东风", "故国", "朱颜",
  "流水", "小楼", "帘", "雨", "梦", "雁", "梅", "竹", "烟", "秋", "风",
];

const clampScore = (score: number): number => Math.max(0, Math.min(100, Math.round(score)));

// 模型偶尔会多写几句，这里只认固定标号，解析失败就交给本地兜底
export const parseCritique = (text: string): Critique | null => {
  const readNumber = (label: string): number | null => {
    const match = text.match(new RegExp(`${label}\\s*[：:]\\s*(\\d{1,3})`));
    return match ? clampScore(Number(match[1])) : null;
  };
  const total = readNumber("总分");
  if (total === null) return null;

  const dimensions: CritiqueDimension[] = [
    { key: "imagery", label: "意象", score: readNumber("意象") ?? total },
    { key: "language", label: "语言", score: readNumber("语言") ?? total },
    { key: "emotion", label: "情致", score: readNumber("情致") ?? total },
    { key: "rhythm", label: "声律", score: readNumber("声律") ?? total },
  ];
  const comment = (text.match(/评语\s*[：:]\s*([\s\S]*?)(?=\n\s*建议\s*[：:]|$)/)?.[1] ?? "").trim();
  const suggestion = (text.match(/建议\s*[：:]\s*([\s\S]*)$/)?.[1] ?? "").trim();

  return {
    total,
    dimensions,
    comment: comment || "这一句有风，也有你自己的心事。",
    suggestion: suggestion || "若再收一收，留一处不说尽，余味会更长。",
    disclaimer: CRITIQUE_DISCLAIMER,
  };
};

// 残句（去掉标点后不足四字）按游戏规则封顶 70，避免模型对片语给出过高分数
export const capCritiqueByLength = (text: string, critique: Critique): Critique => {
  const effective = text.replace(/[\s\p{P}]/gu, "").length;
  if (effective > 3 || critique.total <= 70) return critique;
  return {
    ...critique,
    total: 70,
    dimensions: critique.dimensions.map((item) => ({ ...item, score: Math.min(item.score, 70) })),
  };
};

// 无模型时的本地戏评：只看意象密度、句数与篇幅，保证功能可用
export const fallbackCritique = (text: string): Critique => {
  const hits = CRITIQUE_IMAGERY.filter((word) => text.includes(word));
  const lineCount = text.split(/[。！？\n]/).filter((line) => line.trim()).length;
  const total = clampScore(
    Math.max(55, Math.min(92, 60 + Math.min(18, hits.length * 5) + Math.min(8, lineCount * 2) + (text.trim().length >= 12 ? 4 : 0))),
  );
  return {
    total,
    dimensions: [
      { key: "imagery", label: "意象", score: clampScore(60 + hits.length * 8) },
      { key: "language", label: "语言", score: clampScore(64 + Math.min(12, text.length / 4)) },
      { key: "emotion", label: "情致", score: clampScore(66 + lineCount) },
      { key: "rhythm", label: "声律", score: clampScore(58 + Math.min(10, lineCount * 3)) },
    ],
    comment: hits.length
      ? `「${hits[0]}」落得轻，也落得准，读到这里我停了一下。`
      : "这一句还有话没说完，倒也好；词本来就不必说尽。",
    suggestion: "若再收一收，留一处不说尽，余味会更长。",
    disclaimer: CRITIQUE_DISCLAIMER,
  };
};
