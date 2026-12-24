// 从脚本所在目录定位词库，让首页和各分卷使用同一套原文与展卷地址。
(() => {
  const site = new URL('../../', document.currentScript.src);
  let pending;

  function toWork(poem) {
    // 书架按词牌和首句认卷；题下注未必是首句，且同一词牌下常有多首。
    const first = poem.content.split(/[，。？、！]/u, 1)[0];
    const target = new URL('pages/learn.html', site);
    target.searchParams.set('read', `${poem.tune}·${first}`);
    target.hash = 'voice';
    return { ...poem, href: target.href };
  }

  function load() {
    // 仅在读者打开对读时取词；并发请求共用一份结果，断网后可直接重试。
    if (!pending) {
      pending = fetch(new URL('data/liyu-data.json', site))
        .then(response => {
          if (!response.ok) throw new Error('词库暂未取到，请稍后重试。');
          return response.json();
        })
        .then(({ poems }) => poems.map(toWork))
        .catch(error => {
          pending = null;
          throw error;
        });
    }
    return pending;
  }

  function pick(works, keyword) {
    const word = String(keyword ?? '').trim();
    // 与对读接口采用同一限制，避免把标点、指令或整段问题带入意象。
    if (!/^\p{Script=Han}{1,12}$/u.test(word)) return [];
    const matches = [];
    for (const work of works) {
      // 从正文截取连续原句，保留原标点；题名、译文及关键词命中均不能当作引文。
      const line = work.content.match(/[^。！？；]+[。！？；]?/gu)?.find(text => text.includes(word));
      if (line) matches.push({ ...work, line });
    }
    // 每阕只取一句。优先让首组对读跨越两个时期，词库不足时不补写。
    const contrast = matches.findIndex(work => work.phase !== matches[0].phase);
    if (contrast > 1) {
      const [other] = matches.splice(contrast, 1);
      matches.splice(1, 0, other);
    }
    return matches;
  }

  window.LiyuGuideReading = { load, pick };
})();
