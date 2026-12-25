// 选意象、翻原句都只查本站词库；读者点「请梦客对读」时才发送这一对已选原句。
(() => {
  const topics = ['月', '梦', '水', '雨', '花', '愁'];
  const reading = window.LiyuGuideReading;

  function element(tag, className, text = '') {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.textContent = text;
    return node;
  }

  function button(text, action, primary = false) {
    const node = element('button', primary ? 'is-primary' : '', text);
    node.type = 'button';
    node.onclick = action;
    return node;
  }

  function excerpt(work, keyword) {
    const article = element('article', 'ai-compare-work');
    const line = element('blockquote', 'ai-compare-line');
    // 逐段还原命中字眼和标点，同一句出现多次也保留原顺序。
    work.line.split(keyword).forEach((part, index) => {
      if (index) line.append(element('mark', '', keyword));
      line.append(part);
    });
    const source = element('a', 'ai-compare-source', `《${work.title}》 ↗`);
    source.href = work.href;
    source.target = '_blank';
    source.rel = 'noopener';
    source.setAttribute('aria-label', `在新页面展卷读《${work.title}》`);
    article.append(line, source);
    return article;
  }

  function mount(container, {request, context, continueChat}) {
    const root = element('section', 'ai-compare');
    root.setAttribute('aria-label', '意象对读');
    container.replaceChildren(root);
    const choices = element('div', 'ai-compare-topics');
    choices.setAttribute('role', 'group');
    choices.setAttribute('aria-label', '选择意象');
    const search = element('form', 'ai-compare-search');
    const input = element('input');
    input.type = 'text';
    input.autocomplete = 'off';
    input.placeholder = '另寻一景，如「东风」';
    input.setAttribute('aria-label', '自选意象，输入一至十二个汉字');
    const submit = element('button', '', '寻句');
    submit.type = 'submit';
    search.append(input, submit);
    const meta = element('p', 'ai-compare-meta');
    meta.setAttribute('role', 'status');
    const pair = element('div', 'ai-compare-pair');
    const result = element('div', 'ai-compare-result');
    result.setAttribute('role', 'status');
    const actions = element('div', 'ai-compare-actions');
    const dual = element('div', 'ai-compare-dual');
    const dualField = element('form', 'ai-compare-dual-form');
    const dualLeft = element('select', 'ai-compare-dual-select');
    const dualRight = element('select', 'ai-compare-dual-select');
    const dualMeta = element('p', 'ai-compare-dual-meta');
    dualLeft.setAttribute('aria-label', '选第一阕');
    dualRight.setAttribute('aria-label', '选第二阕');
    let works, revision = 0;

    function show(keyword, matches, index = 0) {
      // 换组、换词或离开工具后，迟到的解读不能出现在新的两句下。
      const current = ++revision;
      result.hidden = true;
      result.replaceChildren();
      actions.replaceChildren();
      actions.hidden = matches.length < 2;
      pair.hidden = !matches.length;
      const first = matches[index];
      const second = matches.length > 1 ? matches[(index + 1) % matches.length] : null;
      pair.replaceChildren(...[first, second].filter(Boolean).map(work => excerpt(work, keyword)));
      if (matches.length < 2) {
        meta.textContent = matches.length ? `「${keyword}」只见于一阕，换个字再试试。` :
          keyword ? `词库里未找到「${keyword}」，试试「月」或「水」。` : '请输入一至十二个汉字。';
        return;
      }
      meta.textContent = `「${keyword}」入词 · 共 ${matches.length} 阕`;
      if (matches.length > 2) {
        const next = button('换一组', () => {
          show(keyword, matches, (index + 1) % matches.length);
          actions.firstElementChild.focus({preventScroll:true});
        });
        actions.append(next);
      }
      const ask = button('请梦客对读', compare, true);
      actions.append(ask);

      async function compare() {
        if (ask.disabled) return;
        ask.disabled = true;
        result.hidden = false;
        result.replaceChildren(element('p', 'ai-compare-status', '正在对照两阕原词…'));
        const active = () => root.parentNode === container && revision === current;
        try {
          const data = await request({
            action:'compare_poems', keyword,
            poemSlug:first.slug, line:first.line, otherSlug:second.slug, otherLine:second.line,
          });
          if (!active()) return;
          // 前句与后句的次序也是解读依据，必须逐条核对，不能拿同词牌的另一首来替代。
          const verified = [first, second].every((work, i) => {
            const source = data?.sources?.[i];
            return source?.slug === work.slug && source.line === work.line && source.title === work.title;
          });
          if (!verified || data.action !== 'compare_poems' || typeof data.answer !== 'string' || !data.answer.trim()) {
            throw new Error('原句未核合');
          }
          const local = data.model === 'rule';
          result.replaceChildren(element('small', '', local ? '本地导读' : '梦客对读 · AI'), element('p', '', data.answer));
          const question = `请对读《${first.title}》的「${first.line}」和《${second.title}》的「${second.line}」，两句如何写「${keyword}」？`;
          ask.replaceWith(button('接着问', () => {
            if (active()) continueChat(question, local ? `本地导读：${data.answer}` : data.answer);
          }, true));
        } catch {
          if (!active()) return;
          result.replaceChildren(element('p', 'ai-compare-status', '这次未能取得可核对的解读。'));
          ask.textContent = '重试对读';
          ask.disabled = false;
        }
      }
    }

    function choose(value) {
      const keyword = /^\p{Script=Han}{1,12}$/u.test(value) ? value : '';
      for (const option of choices.children) option.setAttribute('aria-pressed', String(option.textContent === keyword));
      input.value = topics.includes(keyword) ? '' : value;
      input.setAttribute('aria-invalid', String(!keyword));
      show(keyword, reading.pick(works, keyword));
    }

    // 任选双词：不按意象检索，直接挑两阕，各取含共同字眼的一句对读。
    function dualOption(work, index) {
      const first = work.content.split(/[，。？、！]/u, 1)[0];
      const option = document.createElement('option');
      option.value = String(index);
      option.textContent = `${work.tune}·${first}`;
      return option;
    }
    function dualChoose(event) {
      if (event) event.preventDefault();
      const first = works[Number(dualLeft.value)];
      const second = works[Number(dualRight.value)];
      if (!first || !second || first === second) {
        dualMeta.textContent = '请选两首不同的词。';
        pair.hidden = actions.hidden = true;
        result.hidden = true;
        return;
      }
      // 先找常用意象共字，再退到任意共同汉字；几乎任意两阕都有共同字。
      const common = [...topics, '风', '春', '夜', '山', '楼', '香', '酒', '心', '江', '归']
        .find(word => first.content.includes(word) && second.content.includes(word)) ||
        [...first.content.replace(/[^\p{Script=Han}]/gu, '')]
          .find(char => second.content.includes(char)) || '';
      if (!common) {
        dualMeta.textContent = '这两阕没有共同字眼，请换一组。';
        pair.hidden = actions.hidden = true;
        result.hidden = true;
        return;
      }
      const lineOf = work => reading.pick([work], common)[0]?.line;
      const leftLine = lineOf(first), rightLine = lineOf(second);
      if (!leftLine || !rightLine) {
        dualMeta.textContent = '未能取到共同字眼的原句。';
        pair.hidden = actions.hidden = true;
        result.hidden = true;
        return;
      }
      const leftWork = { ...first, line: leftLine };
      const rightWork = { ...second, line: rightLine };
      pair.replaceChildren(excerpt(leftWork, common), excerpt(rightWork, common));
      pair.hidden = false;
      dualMeta.textContent = `共同字眼「${common}」`;
      result.hidden = true;
      actions.replaceChildren();
      const ask = button('请梦客对读', compare, true);
      actions.append(ask);
      actions.hidden = false;

      async function compare() {
        if (ask.disabled) return;
        ask.disabled = true;
        const current = ++revision;
        result.hidden = false;
        result.replaceChildren(element('p', 'ai-compare-status', '正在对照两阕原词…'));
        try {
          const data = await request({
            action: 'compare_poems', keyword: common,
            poemSlug: leftWork.slug, line: leftLine, otherSlug: rightWork.slug, otherLine: rightLine,
          });
          if (!(root.parentNode === container) || revision !== current) return;
          const verified = [leftWork, rightWork].every((work, i) => {
            const source = data?.sources?.[i];
            return source?.slug === work.slug && source.line === work.line && source.title === work.title;
          });
          if (!verified || data.action !== 'compare_poems' || typeof data.answer !== 'string' || !data.answer.trim()) {
            throw new Error('原句未核合');
          }
          const local = data.model === 'rule';
          result.replaceChildren(element('small', '', local ? '本地导读' : '梦客对读 · AI'), element('p', '', data.answer));
          const question = `请对读《${leftWork.title}》的「${leftLine}」和《${rightWork.title}》的「${rightLine}」，两句如何写「${common}」？`;
          ask.replaceWith(button('接着问', () => continueChat(question, local ? `本地导读：${data.answer}` : data.answer), true));
        } catch {
          if (!(root.parentNode === container) || revision !== current) return;
          result.replaceChildren(element('p', 'ai-compare-status', '这次未能取得可核对的解读。'));
          ask.textContent = '重试对读';
          ask.disabled = false;
        }
      }
    }
    for (const word of topics) choices.append(button(word, () => choose(word)));
    search.onsubmit = event => {
      event.preventDefault();
      choose(input.value.trim());
    };

    async function load() {
      const status = element('p', 'ai-compare-status', '正在翻阅词库…');
      status.setAttribute('role', 'status');
      root.replaceChildren(status);
      try {
        const library = await reading.load();
        if (root.parentNode !== container) return;
        const here = context?.();
        const focus = library.find(work => work.slug === here?.slug || work.title === here?.title);
        // 让当前读到的那一阕排在首位；若它不含常用意象，再从同样可查的字眼中选取。
        works = focus ? [focus, ...library.filter(work => work !== focus)] : library;
        const initial = focus && [...topics, '风', '春', '夜', '山', '楼', '香', '酒', '心'].find(word =>
          focus.content.includes(word) && reading.pick(works, word).length >= 2);
        works.forEach((work, index) => {
          dualLeft.append(dualOption(work, index));
          dualRight.append(dualOption(work, index));
        });
        const focusIndex = Math.max(0, works.indexOf(focus));
        dualLeft.value = String(focusIndex);
        dualRight.value = String(focusIndex === 0 ? 1 : 0);
        dualField.append(dualLeft, element('span', '', '—'), dualRight, button('对照', dualChoose));
        dual.append(dualField, dualMeta);
        dualField.onsubmit = dualChoose;
        dualLeft.onchange = dualChoose;
        dualRight.onchange = dualChoose;
        root.replaceChildren(choices, search, dual, meta, pair, result, actions);
        choose(initial || topics[0]);
      } catch {
        if (root.parentNode !== container) return;
        status.textContent = '暂时无法翻阅词库。';
        actions.replaceChildren(button('重新取词', load, true));
        root.replaceChildren(status, actions);
      }
    }

    load();
    return () => {
      revision++;
      root.remove();
    };
  }

  window.LiyuGuideCompare = {mount};
})();
