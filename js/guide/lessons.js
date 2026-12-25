// 浏览器和本机服务共用同一份出题与导学规则，确保选项和原句的核对标准一致。
const PHASE_LABEL = {
  early: "南唐盛时，宫中宴乐",
  middle: "在位中期，国势渐衰",
  late: "国破之后，囚居汴京",
};

export const phaseLabel = (phase) => PHASE_LABEL[phase ?? ""] ?? "难以据词断定";

// 词句按句读切开，保留句末标点，供诵读标记使用
export const splitPoemLines = (content) =>
  (content.match(/[^。！？]+[。！？]?/g) ?? [])
    .map((line) => line.trim())
    .filter(Boolean);

// 意象兜底：meta 缺失时，用 keywords 到原句里找
export const imagesOf = (poem, meta) => {
  if (meta?.images?.length) return meta.images;
  const lines = splitPoemLines(poem.content);
  return (poem.keywords ?? []).slice(0, 3).map((word) => ({
    word,
    line: lines.find((line) => line.includes(word)) ?? "",
    note: "由词作关键词提取",
  }));
};

const hashSeed = (text) => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

const prng = (seed) => {
  let a = seed || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const shuffle = (list, rand) => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

const toOptions = (correct, distractors, rand) => {
  const texts = shuffle([correct, ...distractors.filter((d) => d && d !== correct)].slice(0, 4), rand);
  const options = texts.map((text, index) => ({ id: "abcd"[index], text }));
  return { options, answerId: options.find((o) => o.text === correct)?.id ?? "a" };
};

export const buildQuiz = (
  poems,
  metas,
  kind,
  count = 3,
  seed = "",
  poemSlug = "",
) => {
  const rand = prng(hashSeed(`${seed}|${kind}|${poemSlug}`));
  const pool = poemSlug ? poems.filter((p) => p.slug === poemSlug) : shuffle(poems, rand);
  const allImages = Object.values(metas).flatMap((m) => m.images ?? []).map((i) => i.word);
  const allCrafts = Object.values(metas).flatMap((m) => m.craft ?? []).map((c) => c.name);
  const items = [];

  for (const poem of pool) {
    if (items.length >= Math.max(1, Math.min(5, count))) break;
    const meta = metas[poem.slug];
    let item = null;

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

export const tutorFocus = (level) =>
  level <= 1 ? "observation" : level === 2 ? "craft" : "emotion";

export const tutorFallback = (level, poem, meta) => {
  const lines = splitPoemLines(poem.content);
  const craft = meta?.craft?.[0];
  const prompts = {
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
