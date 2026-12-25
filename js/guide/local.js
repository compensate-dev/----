// 没有后端时用站内公开数据给出可核对的导读；明确标注为规则结果，不冒充云端梦客。
import { buildQuiz, imagesOf, tutorFallback } from './lessons.js';

const slimPoem = (poem) => ({
  slug: poem.slug,
  title: poem.title,
  tune: poem.tune,
  year: poem.year,
  content: poem.content,
});

const han = (value) => String(value ?? '').replace(/[^\p{Script=Han}A-Za-z0-9]/gu, '').toLowerCase();

let metaPromise;
async function loadMeta() {
  if (!metaPromise) {
    metaPromise = fetch(new URL('../../data/teaching/poem-meta.json', import.meta.url))
      .then((response) => (response.ok ? response.json() : {}))
      .catch(() => ({}));
  }
  return metaPromise;
}

function pickPoem(payload, poems) {
  if (payload.poemSlug) {
    const exact = poems.find((poem) => poem.slug === payload.poemSlug);
    if (exact) return exact;
  }
  const question = String(payload.message ?? '');
  if (!question) return null;
  let best = null;
  let bestScore = 0;
  for (const poem of poems) {
    let score = 0;
    if (question.includes(poem.tune || '')) score += 5;
    if (question.includes(poem.title)) score += 8;
    for (const word of poem.keywords ?? []) {
      if (word && question.includes(word)) score += 3;
    }
    for (const char of new Set(han(question))) {
      if ('的了是在我你他这和与又问为什么哪'.includes(char)) continue;
      if (poem.content.includes(char)) score += 1;
    }
    if (score > bestScore) {
      best = poem;
      bestScore = score;
    }
  }
  return bestScore >= 3 ? best : null;
}

function findEvent(question, events) {
  const year = question.match(/(?:^|\D)(93[7-9]|9[4-7]\d|978)(?:\D|$)/u)?.[1];
  if (year) {
    const exact = events.find((event) => String(event.year) === year);
    if (exact) return exact;
  }
  const named = events.find((event) => {
    const title = String(event.title ?? '').split('｜')[0].replace(/[·\s]/g, '');
    return title && question.includes(title.slice(-2));
  });
  return named || null;
}

function timelineAnswer(question, events) {
  if (!/(生平|一生|大事|转折|节点|年表|初读)/u.test(question)) return null;
  const wanted = question.includes('初读') ? ['961', '975', '976'] : ['937', '975', '978'];
  const rows = wanted.map((key) => events.find((event) => event.key === key)).filter(Boolean);
  if (!rows.length) return null;
  return {
    answer: `【站内导读】${rows.map((event) =>
      `${event.year} 年，${String(event.title).split('｜')[0]}（${event.detail}）`
    ).join(' ')}`,
    cards: rows.map((event) => ({
      type: 'navigate',
      page: 'life',
      href: 'pages/life.html',
      anchor: `y${event.key}`,
      label: `去看 ${event.year} 年 · ${String(event.title).split('｜')[0]}`,
    })),
    sources: [],
  };
}

function poemAnswer(poem, meta, question) {
  const bits = [`《${poem.title}》原文是「${poem.content}」`];
  if (poem.background) bits.push(`写作背景：${poem.background}`);
  if (poem.appreciation) bits.push(`站内赏析：${poem.appreciation}`);
  const image = imagesOf(poem, meta).find((item) =>
    question.includes(item.word) || question.includes(item.line?.slice(0, 4) ?? '')
  );
  if (image?.note) bits.push(`关于「${image.word}」：${image.note}`);
  if (meta?.craft?.[0]?.line && question.includes(meta.craft[0].line.slice(0, 4))) {
    bits.push(`手法提示：${meta.craft[0].name}——${meta.craft[0].note}`);
  }
  return `【站内导读】${bits.join(' ')}`;
}

export async function readFromSite(payload, library) {
  const poems = Array.isArray(library?.poems) ? library.poems : [];
  const events = Array.isArray(library?.events) ? library.events : [];
  const action = String(payload?.action || 'ask');

  if (action === 'quiz') {
    const metas = await loadMeta();
    const kind = ['imagery', 'craft', 'quote', 'date'].includes(payload.kind) ? payload.kind : 'imagery';
    const items = buildQuiz(
      poems,
      metas,
      kind,
      Math.max(1, Math.min(5, Number(payload.count) || 3)),
      String(payload.seed || ''),
      String(payload.poemSlug || ''),
    );
    return { action, items, model: 'rule', local: true };
  }

  if (action === 'search') {
    const keyword = String(payload.message || '').trim();
    const hits = keyword
      ? poems.filter((poem) =>
        `${poem.title}${poem.tune}${poem.content}${(poem.keywords || []).join('')}`
          .toLowerCase()
          .includes(keyword.toLowerCase())
      ).slice(0, 6)
      : [];
    return {
      action,
      answer: hits.length
        ? `站内词库找到 ${hits.length} 阕相关作品。`
        : '站内词库没有直接匹配；可换一个意象，如「春水」「月」「梧桐」。',
      sources: hits.map(slimPoem),
      model: 'rule',
      local: true,
    };
  }

  const meta = await loadMeta();
  if (action === 'tutor') {
    const poem = pickPoem(payload, poems);
    if (!poem) {
      return { action, error: '请写明想读哪一阕，例如《相见欢·无言独上西楼》。', local: true };
    }
    const level = Math.max(1, Math.min(3, Number(payload.hintLevel) || 1));
    const hint = tutorFallback(level, poem, meta[poem.slug]);
    const data = { action, hint, model: 'rule', local: true };
    if (level === 3 && payload.reveal) {
      const craft = meta[poem.slug]?.craft?.[0];
      data.answer = craft
        ? `可先看「${craft.line}」：${craft.name}——${craft.note}`
        : poem.appreciation || poem.background || '请回到原词，结合上下片说出你的依据。';
    }
    return data;
  }

  if (action === 'compare_poems') {
    const first = poems.find((poem) => poem.slug === payload.poemSlug);
    const second = poems.find((poem) => poem.slug === payload.otherSlug);
    const keyword = String(payload.keyword || '');
    if (!first || !second || !keyword || !payload.line || !payload.otherLine
      || !first.content.includes(payload.line) || !second.content.includes(payload.otherLine)) {
      return { action, error: '这两句没有通过站内原词核对，请重新选择。', local: true };
    }
    return {
      action,
      model: 'rule',
      local: true,
      keyword,
      sources: [
        { slug: first.slug, title: first.title, tune: first.tune, year: first.year, content: first.content, line: payload.line },
        { slug: second.slug, title: second.title, tune: second.tune, year: second.year, content: second.content, line: payload.otherLine },
      ],
      answer: `【站内导读】两阕都写到「${keyword}」。《${first.title}》用「${payload.line}」，《${second.title}》用「${payload.otherLine}」。先把两句放回各自上下片，再比较这一字眼分别落在什么动作、对象或情绪里。`,
    };
  }

  if (action !== 'ask') {
    throw Object.assign(new Error('此功能需要接入 AI 服务。'), { unavailable: true });
  }

  const question = String(payload.message || '').trim();
  const event = findEvent(question, events);
  if (event) {
    return {
      action,
      model: 'rule',
      local: true,
      answer: `【站内导读】${event.year} 年：${event.title}。${event.detail}`,
      cards: [{
        type: 'navigate', page: 'life', href: 'pages/life.html',
        anchor: `y${event.key}`, label: `去看 ${event.year} 年`,
      }],
      sources: [],
    };
  }

  const timeline = timelineAnswer(question, events);
  if (timeline) return { action, model: 'rule', local: true, ...timeline };

  const poem = pickPoem(payload, poems);
  if (poem) {
    return {
      action,
      model: 'rule',
      local: true,
      answer: poemAnswer(poem, meta[poem.slug], question),
      cards: [{
        type: 'navigate', page: 'learn', href: 'pages/learn.html#voice',
        label: `去吟诵书架读《${poem.title}》`,
      }],
      sources: [slimPoem(poem)],
    };
  }

  return {
    action,
    model: 'rule',
    local: true,
    answer: '【站内导读】当前没有连接到生成模型。站内可以查阅 22 首词与 10 段年表；可试着输入一个年份（如 975），或一首词的篇名（如《相见欢》）。',
    cards: [],
    sources: [],
  };
}
