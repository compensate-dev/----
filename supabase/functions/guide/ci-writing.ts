// 前端与服务端共用站内词谱和旧声字表。只信任所选调名、片段与原稿，
// 字数、平仄和韵位一律从本站底本重建，不能由浏览器或模型改写。
import "../../../js/ci-patterns.js";
import "../../../js/ci-prosody.js";

type Tune = {
  id: string; name: string; lines: string[]; tones: string[]; split: number; rhymes: string; tip: string;
};
type DraftLine = { text: string; start: number; end: number; offsets: number[] };
const { ciPatterns, ciProsody } = globalThis as typeof globalThis & {
  ciPatterns: Tune[];
  ciProsody: {
    parse: (text: string, lengths: number[]) => DraftLine[];
    tone: (char: string) => string;
    pingChars: string[];
    zeChars: string[];
  };
};

export class DraftError extends Error {}

export const readWriting = (input: Record<string, unknown>) => {
  const { draft, patternId, scope } = input;
  if (typeof draft !== "string" || draft.length > 480 || !/\p{Script=Han}/u.test(draft)) {
    throw new DraftError("请先写下起句，习作最多 480 字符。");
  }
  const tune = ciPatterns.find((item) => item.id === patternId);
  if (!tune) {
    if (patternId != null || scope != null) throw new DraftError("请重新选择站内词牌。");
    return { draft, spec: null, rows: ciProsody.parse(draft, []) };
  }
  if (scope !== "all" && (!tune.split || (scope !== "first" && scope !== "last"))) {
    throw new DraftError("此词牌没有所选片段，请重新选谱。");
  }
  const from = scope === "last" ? tune.split : 0;
  const end = scope === "first" ? tune.split : tune.tones.length;
  const tones = tune.tones.slice(from, end);
  const spec = {
    tune, scope, from, tones, rhymes: tune.rhymes.slice(from, end),
    part: scope === "first" ? "上片" : scope === "last" ? "下片" : "全阕",
  };
  return { draft, spec, rows: ciProsody.parse(draft, tones.map((row) => row.length)) };
};

type Writing = ReturnType<typeof readWriting>;

// 问答提问到断句、平仄、押韵时，把当前词牌的站内练习谱交给模型，
// 让答案与练习页使用同一底本；不含读者草稿，只含公开词谱。
export const patternSpecText = (input: Record<string, unknown>) => {
  const { patternId, scope } = input;
  if (typeof patternId !== "string" || !patternId) return "";
  const tune = ciPatterns.find((item) => item.id === patternId);
  if (!tune) return "";
  const from = scope === "last" ? tune.split : 0;
  const end = scope === "first" ? tune.split : tune.tones.length;
  const part = scope === "first" ? "上片" : scope === "last" ? "下片" : "全阕";
  const rows = tune.tones.slice(from, end).map((tone, i) => {
    const rhyme = tune.rhymes.slice(from, end)[i];
    const line = tune.lines.slice(from, end)[i];
    return `${i + 1}. ${tone.length}字 ${tone} 韵${rhyme} ｜范句：${line}`;
  });
  return `站内练习谱《${tune.name}》${part}（读者正按它练习，断句、平仄、韵位以此为准）：
${rows.join("\n")}
说明：中＝可平可仄；同字母韵号同韵；范句行末标点只表原词句读，不限制创作。`;
};

// 仅向页面返回可行动的原因，避免代理地址、密钥或上游响应原文进入界面。
export const writingFailure = (error: unknown) => {
  const { status, code, name } = (error ?? {}) as { status?: number; code?: string; name?: string };
  if (code === "LOCAL_DOWN") return "本地模型未启动，请先打开 Ollama";
  if (code === "MODEL_UNSET") return "尚未配置 AI 服务";
  if (status === 402) return "AI 服务额度不足";
  if (status === 401 || status === 403) return "AI 服务授权失败";
  if (status === 429) return "AI 服务请求过于频繁，请稍后再试";
  if (status === 404) return "当前 AI 模型或服务地址不可用";
  if (status === 400 || status === 422) return "AI 服务不支持当前请求";
  if (name === "AbortError" || name === "TimeoutError") return "AI 服务响应超时";
  if (name === "SyntaxError" || code === "BAD_REVIEW") return "AI 评语未通过格式校验";
  return "暂时无法连接 AI 服务";
};

// 未收录或须依语境读音的字只能列为待考，不凭谱面反推读音。
const inspectTones = (line: string, rule: string, skip = 0) => {
  const wrong: string[] = [], unknown: string[] = [];
  [...line].forEach((char, i) => {
    if (i < skip || !rule[i] || rule[i] === "中") return;
    const tone = ciProsody.tone(char);
    if (!tone) unknown.push(char);
    else if (tone !== rule[i]) wrong.push(`第${i + 1}字「${char}」为${tone}，宜${rule[i]}`);
  });
  return { wrong, unknown };
};

// 修稿轮给每个错位列出同声候选字，让模型有据可换，避免反复重写同一句。
const toneCandidates = (line: string, rule: string, skip = 0) => {
  const map = new Map<number, string[]>();
  [...line].forEach((char, i) => {
    if (i < skip || !rule[i] || rule[i] === "中") return;
    const tone = ciProsody.tone(char);
    if (tone && tone !== rule[i]) {
      const pool = rule[i] === "平" ? ciProsody.pingChars : ciProsody.zeChars;
      map.set(i + 1, pool.filter((candidate) => candidate !== char).slice(0, 8));
    }
  });
  return map;
};

export const localWritingReview = ({ rows, spec }: Writing, reason: string) => {
  const lengths = rows.map((row) => row.offsets.length);
  const total = lengths.reduce((sum, length) => sum + length, 0);
  const base = { action: "studio", model: "rule", local: true, reason };
  if (!spec) {
    return {
      ...base, labels: ["字数", "句数", "最长句"], scores: [`${total} 字`, `${rows.length} 句`, `${Math.max(...lengths)} 字`],
      comment: `自由题不设词谱。按标点和换行分句，各句字数为 ${lengths.slice(0, 12).join("、")}${rows.length > 12 ? "…" : ""}。`,
      next: rows.length === 1 ? "在语意转折处试加一处停顿，再读一遍。" : "读一遍最长的一句，看看语意转折处是否需要另起一句。",
    };
  }
  const { tones, tune, part } = spec;
  const counts = tones.map((tone, i) => inspectTones(rows[i]?.text ?? "", tone));
  const complete = tones.filter((tone, i) => lengths[i] === tone.length).length;
  const wrong = counts.reduce((n, row) => n + row.wrong.length, 0);
  const unknown = counts.reduce((n, row) => n + row.unknown.length, 0);
  const mismatch = tones.findIndex((tone, i) => lengths[i] !== tone.length);
  const conflict = counts.findIndex((row) => row.wrong.length);
  let next = tune.tip;
  if (rows.length > tones.length) next = `所选范围有 ${tones.length} 句，当前多出 ${rows.length - tones.length} 句，请先核对分句。`;
  else if (mismatch !== -1) next = `先看第 ${mismatch + 1} 句：应为 ${tones[mismatch].length} 字，现有 ${lengths[mismatch] ?? 0} 字。用标点或换行分句。`;
  else if (conflict !== -1) next = `第 ${conflict + 1} 句${counts[conflict].wrong[0]}。试换一个意思相近的字。`;
  return {
    ...base, labels: ["字数", "句长相合", "平仄待改"],
    scores: [`${total}/${tones.join("").length}`, `${complete}/${tones.length}`, `${wrong} 字`],
    comment: `《${tune.name}》${part}，句式 ${tones.map((tone) => tone.length).join("、")} 字。按站内字表初校，另有 ${unknown} 字读音待考。未评意境与用韵。`,
    next,
  };
};

// 范词一组往往只有两个韵字，如《虞美人》下片的「在、改」。参照戈载
// 《词林正韵》分部补入常用字，平仄分列，不把范词的具体用字误当作唯一解。
const rhymeExamples = [
  "风空红东同中钟宫龙桐鸿松丛栊穷浓踪蓬", "送梦动冻弄共",
  "江窗霜光阳香乡黄凉长堂妆芳郎塘茫墙伤", "往望上唱放浪向想巷",
  "归飞西低依离衣枝时知诗眉丝微晖迷啼迟稀吹", "水里泪意醉岁事似味翠",
  "书鱼疏初居无孤湖珠如", "雾去雨暮路露语树处渡舞絮许户",
  "阶鞋开来台苔哀埋怀钗斋涯", "在改海外待带奈耐再爱黛彩采碍",
  "春尘人身新君云闻村魂门昏痕真", "恨问尽信鬓忍稳",
  "山寒闲残阑间天年烟怜边前圆船还颜欢眠斑丹泉", "见颤断乱半满晚远浅岸怨散雁面院盼暖",
  "桥箫潮宵消高遥飘桃", "了少晓小照笑鸟早老到抱",
  "河歌波多何罗娥萝磨戈", "花家霞沙斜茶", "夜下画也马野写",
  "声明生晴平清情灯城庭星亭青成凭行", "影冷景静镜井永",
  "愁流楼舟秋钩头游留州洲柔幽浮收鸥悠眸羞休", "柳酒有手首后旧瘦袖漏又久守",
  "心深音林琴金衾吟寻阴临", "南帘含衔帆檐衫",
  "雪月别绝缺彻屑节灭切",
];
const rhymeSets = new Map<string, string[]>();
for (const row of rhymeExamples) {
  const chars = [...row];
  for (const char of chars) rhymeSets.set(char, chars);
}
const sampleEndings = (tune: Tune, group: string) =>
  tune.lines.flatMap((line, i) => tune.rhymes[i] === group ? [line.at(-2)!] : []);
// 跨词牌的甲韵并不等同，只有共享范字时才合并候选集。
for (const tune of ciPatterns) {
  for (const group of new Set(tune.rhymes)) {
    if (group === "-") continue;
    const sample = sampleEndings(tune, group);
    const merged = [...new Set(sample.flatMap((char) => rhymeSets.get(char) ?? [char]))];
    for (const char of merged) rhymeSets.set(char, merged);
  }
}

export const prepareContinuation = ({ draft, spec, rows }: Writing) => {
  if (!spec) throw new DraftError("请先选定词牌再请梦客续写。");
  if (!/^[\p{Script=Han}，。！？；：,.!?;:\s]+$/u.test(draft) || !/^\s*\p{Script=Han}/u.test(draft)) {
    throw new DraftError("续写只支持汉字、分句标点和换行，请先整理起句。");
  }
  const { tune, tones, rhymes, from } = spec;
  if (rows.length > tones.length) throw new DraftError(`当前有 ${rows.length} 句，所选范围只有 ${tones.length} 句，请先调整断句。`);
  const notes: string[] = [];
  const groups = new Map<string, string[]>();
  const endings: string[] = [], breaks: string[] = [];
  const prefixes = tones.map((rule, i) => {
    const row = rows[i], size = row?.offsets.length ?? 0;
    if (size > rule.length) throw new DraftError(`第 ${i + 1} 句已超过 ${rule.length} 字，请先调整。`);
    // 只让模型补汉字。已有标点和换行由服务端接回，避免改写用户的问句和句读。
    const gap = row ? draft.slice(row.end, rows[i + 1]?.start) : "";
    const mark = gap.trim();
    if (mark.length > 1) throw new DraftError(`第 ${i + 1} 句请只保留一个句末标点。`);
    endings.push(mark || tune.lines[from + i].at(-1)!);
    breaks.push(gap.includes("\n") || i + 1 + from === tune.split ? "\n" : "");
    if (!row) return "";
    const check = inspectTones(row.text, rule);
    if (check.wrong.length) notes.push(`原稿第 ${i + 1} 句${check.wrong.join("；")}，已保留。`);
    const group = rhymes[i];
    if (size === rule.length && group !== "-") {
      const last = [...row.text].at(-1)!;
      const known = rhymeSets.get(last);
      if (!known) notes.push(`原稿韵脚「${last}」未收在常用韵组，需另核韵部。`);
      else if (ciProsody.tone(last) && ciProsody.tone(last) !== rule.at(-1)) {
        notes.push(`原稿韵脚「${last}」与谱定平仄不合，续笔仍依谱选韵。`);
      }
      else if (groups.has(group) && !groups.get(group)!.includes(last)) {
        throw new DraftError(`第 ${i + 1} 句的「${last}」与已写韵脚分属不同韵组，请先核对。`);
      } else groups.set(group, known);
    }
    return row.text;
  });
  if (tones.every((tone, i) => tone.length === rows[i]?.offsets.length)) {
    throw new DraftError("所选范围已填满，可请梦客评阅或留出字位再续写。");
  }
  const slots = tones.map((tone, i) => {
    const rhyme = rhymes[i];
    if (rhyme === "-") return "";
    // 《长相思》的前两个短句不只是同韵，还要原字相叠。
    if (tune.id === "chang" && from === 0 && i < 2 && rows[0].offsets.length === tones[0].length) {
      const fixed = [...rows[0].text].at(-1)!;
      if (i === 1 && rows[1]?.offsets.length === tone.length && !rows[1].text.endsWith(fixed)) {
        throw new DraftError("《长相思》头两句须用同一个字收尾，请先核对。");
      }
      return fixed;
    }
    const sample = sampleEndings(tune, rhyme);
    const candidates = groups.get(rhyme) ?? rhymeSets.get(sample[0]) ?? sample;
    const choices = candidates.filter((char) => !ciProsody.tone(char) || ciProsody.tone(char) === tone.at(-1));
    if (!choices.length) throw new DraftError(`第 ${i + 1} 句缺少同声韵脚，请先复核原稿。`);
    return choices.join("");
  });
  return { spec, prefixes, endings, breaks, slots, notes };
};

type Continuation = ReturnType<typeof prepareContinuation>;
export const continuationPrompt = ({ spec, prefixes, slots }: Continuation) => {
  const rules = spec.tones.map((tone, i) => {
    const fixed = prefixes[i];
    const blanks = tone.length - [...fixed].length;
    return `${i + 1}. ${tone.length}字 ${tone} ｜${fixed}${"□".repeat(blanks)}｜` +
      (blanks && slots[i] ? `韵${spec.rhymes[i]}，末字从「${slots[i]}」选` : "");
  });
  return `《${spec.tune.name}》${spec.part}。${spec.tune.tip}\n${rules.join("\n")}`;
};

const readCandidateJson = (raw: string) => {
  try {
    return JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/gi, ""));
  } catch { return null; }
};
const sourceTexts = (originals: string[]) => originals.concat(ciPatterns.map((tune) => tune.lines.join("")))
  .map((text) => text.replace(/[^\p{Script=Han}]/gu, ""));
const needsEcho = (plan: Continuation) => plan.spec.tune.id === "chang" && plan.spec.from === 0;
// 与任一范句连续同六字即视为搬抄，防止改一两个字冒充新作。
// 返回与范词连续相同的第一处六字窗口，供修稿轮点名修改，避免模型只换末字。
const copyWindow = (line: string, corpus: string[]) => {
  for (let start = 0; start + 6 <= [...line].length; start++) {
    const window = [...line].slice(start, start + 6).join("");
    if (corpus.some((text) => text.includes(window))) return window;
  }
  return "";
};
const inspectLine = (line: string, i: number, { spec, prefixes, slots }: Continuation, corpus: string[]) => {
  const rule = spec.tones[i], prefix = prefixes[i], start = [...prefix].length;
  const size = [...line].length;
  if (size !== rule.length) return [`应为${rule.length}字，现有${size}字`];
  if (!line.startsWith(prefix)) return ["原有字不可改动"];
  if (size === start) return [];
  const issues = inspectTones(line, rule, start).wrong;
  if (slots[i] && !slots[i].includes([...line].at(-1)!)) issues.push(`末字须从${slots[i]}中选`);
  if (size >= 3 && corpus.some((text) => text.includes(line))) issues.push("不可照搬原词");
  if (size >= 6 && copyWindow(line, corpus)) {
    issues.push(`「${copyWindow(line, corpus)}」与范词连续相同，须改其中至少两个字`);
  }
  return issues;
};

// 同一份稿里不许把已成的整句再塞进另一句（如末句照套前句七字），
// 保持“续写”而不是拼凑；两短句叠韵的《长相思》不受影响。
const repeatsSibling = (line: string, i: number, kept: string[]) =>
  [...line].length >= 5 && kept.some((other, j) =>
    j !== i && other && [...other].length >= 5 && line.includes(other));

// 模型只产生汉字；改动既有文字、错谱和整句照搬底本都不能作为一份新习作交还。
export const checkContinuation = (raw: string, plan: Continuation, originals: string[]) => {
  const { spec, prefixes, endings, breaks } = plan;
  const parsed = readCandidateJson(raw);
  const lines: unknown = Array.isArray(parsed) ? parsed : parsed?.lines;
  if (!Array.isArray(lines) || lines.length !== spec.tones.length || !lines.every((line) =>
      typeof line === "string" && /^\p{Script=Han}{1,16}$/u.test(line))) {
    throw new DraftError(`请按所选范围返回 ${spec.tones.length} 句纯汉字，不加标点。`);
  }
  const words: string[] = lines;
  const problems: string[] = [];
  let unknown = 0;
  const corpus = sourceTexts(originals);
  words.forEach((line, i) => {
    for (const issue of inspectLine(line, i, plan, corpus)) problems.push(`第${i + 1}句${issue}`);
    unknown += inspectTones(line, spec.tones[i], [...prefixes[i]].length).unknown.length;
  });
  if (needsEcho(plan) && [...words[0]].at(-1) !== [...words[1]].at(-1)) {
    problems.push("头两句须以同一个字收尾");
  }
  if (corpus.some((text) => text.includes(words.join("")))) problems.push("不能直接使用原词");
  words.forEach((line, i) => {
    if (repeatsSibling(line, i, words)) problems.push(`第${i + 1}句重复套用本稿另一句`);
  });
  if (problems.length) throw new DraftError(problems.slice(0, 10).join("；"));
  const finished = words.map((line, i) => line + endings[i]);
  const notes = [...plan.notes];
  if (unknown) notes.push(`续写中有 ${unknown} 个定声字位读音待考，建议结合语境复核。`);
  notes.push("已按站内练习谱检查句长、已知平仄和常用韵脚，非完整韵书校勘。");
  return {
    action: "ci_continue", patternId: spec.tune.id, scope: spec.scope, label: "AI 拟作 · 非李煜原词",
    lines: finished, text: finished.map((line, i) => line + breaks[i]).join("").trim(), notes,
  };
};

// 每次续写独立保存已通过的整句。修改轮只接受待改行的完整备选句，
// 不靠程序拼接零散字词；最后再执行一次全稿复核，避免跨句叠韵或抄录漏网。
export const revisionSession = (plan: Continuation, originals: string[]) => {
  const corpus = sourceTexts(originals);
  const kept = plan.prefixes.map((prefix, i) => [...prefix].length === plan.spec.tones[i].length ? prefix : "");
  const stalled = kept.map(() => ({ line: "", issues: ["缺少完整句"] }));
  const pending = () => kept.flatMap((line, i) => line ? [] : [i]);
  const accept = (raw: string) => {
    const parsed = readCandidateJson(raw);
    const rows = Array.isArray(parsed) ? parsed : parsed?.lines;
    const missing = pending();
    for (const [order, i] of missing.entries()) {
      const proposed = parsed?.repairs?.[i + 1] ?? (Array.isArray(rows) ?
        (rows.length === kept.length ? rows[i] : rows.length === missing.length ? rows[order] : null) : null);
      const options = Array.isArray(proposed) ? proposed.slice(0, 3) : [proposed];
      for (const line of options) {
        if (typeof line !== "string" || !/^\p{Script=Han}{1,16}$/u.test(line)) continue;
        const issues = inspectLine(line, i, plan, corpus);
        if (repeatsSibling(line, i, kept)) issues.push("与本稿另一句重复，请换写法");
        const peer = kept[1 - i];
        if (needsEcho(plan) && i < 2 && peer && [...line].at(-1) !== [...peer].at(-1)) {
          issues.push(`末字要和另一个三字句同用「${[...peer].at(-1)}」`);
        }
        if (!issues.length) {
          kept[i] = line;
          break;
        }
        if (!stalled[i].line || issues.length <= stalled[i].issues.length) stalled[i] = { line, issues };
      }
    }
    const next = pending()[0];
    if (next !== undefined) throw new DraftError(`第${next + 1}句${stalled[next].issues[0]}`);
    return checkContinuation(JSON.stringify({ lines: kept }), plan, originals);
  };
  const prompt = () => {
    const entries = pending().map((i) => {
      const { line, issues } = stalled[i];
      const rule = plan.spec.tones[i];
      const prefix = plan.prefixes[i];
      const prefixNote = prefix ? `此句须以「${prefix}」开头，原有字一字不改。` : "";
      const help = [...toneCandidates(line, rule, [...prefix].length)]
        .map(([position, chars]) => `第${position}字不得沿用「${[...line][position - 1]}」，可换「${chars.join("、")}」等`)
        .join("；");
      const tail = plan.slots[i] ? `末字必须落在「${[...plan.slots[i]].slice(0, 12).join("、")}」等同韵字内。` : "";
      return `第${i + 1}句（须正好 ${rule.length} 个汉字）${rule}：${line || "缺句"}。${issues.join("；")}。${prefixNote}${tail}${help}`;
    });
    const context = kept.map((line, i) => line || `〔待改${i + 1}〕`).join("，");
    const example = Object.fromEntries(pending().map((i) => [i + 1, ["候选一", "候选二", "候选三"]]));
    const text = `成稿上下文：${context}。\n只改下列句子，已定句不要重写：\n${entries.join("\n")}
    每句给三种合乎上下文的完整候选句，优先保留原意，改动有问题的词组，三种候选在错位处用不同字。遇「与范词重复」时，重复处的字必须换掉至少两个，不得只改最后一个字。注意风、东、秋、山、云、江、春、心、归、烟、花、流为平；夜、雨、月、梦、故、远、旧、晚、落、去、尽、又、满、冷、断、过为仄。保留读者起句和各句指定韵脚。
    交回前先逐句数清字数，与要求差一个字都不可交回。只返回以原行号为键的 JSON 对象，不带标点的纯汉字句：${JSON.stringify({ repairs: example })}`;
    return text;
  };
  return { accept, prompt };
};
