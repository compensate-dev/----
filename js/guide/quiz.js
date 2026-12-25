// 小测取自站内教学标注。只把读者主动点选的原句交给梦客详解，答题过程留在本页。
(() => {
  function element(tag, className, text = '') {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.textContent = text;
    return node;
  }

  function button(label, action, primary = false) {
    const node = element('button', primary ? 'is-primary' : '', label);
    node.type = 'button';
    node.onclick = action;
    return node;
  }

  function source(work) {
    const link = element('a', 'ai-quiz-source', `《${work.title}》 ↗`);
    link.href = work.href;
    // 另页展卷，回看原文后仍能接着答这一题。
    link.target = '_blank';
    link.rel = 'noopener';
    return link;
  }

  function check(item, works) {
    // 辨原句：题干只点名篇名，答案须是该阕原句，干扰句须是站内其他词作的原句。
    if (item?.kind === 'quote') {
      const title = /^下列哪一句出自《([^》]+)》？$/u.exec(item.stem)?.[1];
      const owners = title && works.filter(work => work.title === title);
      if (owners?.length !== 1) return null;
      const work = owners[0];
      const answer = item.options.find(option => option.id === item.answerId)?.text;
      if (!answer || !work.content.includes(answer) || !item.explain?.startsWith(`${answer}：`)) return null;
      const choices = [...new Set(item.options.map(option => option.text))]
        .filter(text => text === answer ||
          (works.some(other => other.slug !== work.slug && other.content.includes(text)) &&
            !work.content.includes(text)));
      if (choices.length < 2) return null;
      return { kind: 'quote', work, line: answer, imagery: false, answer, choices,
        note: item.explain.slice(answer.length + 1), stem: item.stem };
    }
    if (!['imagery', 'craft'].includes(item?.kind) || !Array.isArray(item.options)) return null;
    const line = /^「([^」]+)」/u.exec(item.stem)?.[1];
    const owners = line && works.filter(work => work.content.includes(line));
    if (owners?.length !== 1) return null;
    const work = owners[0];
    const answer = item.options.find(option => option.id === item.answerId)?.text;
    const imagery = item.kind === 'imagery';
    // 词句须逐字可查；不把提炼后的意象当作原文，也不显示别阕的引语。
    if (!answer || (imagery && !line.includes(answer)) || !item.explain?.startsWith(`${answer}：`)) return null;
    for (const [, quote] of item.explain.matchAll(/「([^」]+)」/gu)) {
      if (!work.content.includes(quote)) return null;
    }
    // 题库的干扰项可能重名，或和答案同时出现在原句里，需去掉有歧义的选项。
    const choices = [...new Set(item.options.map(option => option.text))]
      .filter(text => text && (text === answer || !imagery || !line.includes(text)));
    if (choices.length < 2) return null;
    return { kind: item.kind, work, line, imagery, choices, answer,
      note: item.explain.slice(answer.length + 1), stem: '' };
  }

  function mount(container, { request, ask, context }) {
    const root = element('section', 'ai-quiz');
    root.setAttribute('aria-label', '梦客小测');
    container.replaceChildren(root);

    function round(questions, review = false) {
      const missed = [];
      let index = 0;

      function finish() {
        const score = element('h3', 'ai-quiz-score', `答对 ${questions.length - missed.length} / ${questions.length} 题`);
        score.tabIndex = -1;
        const actions = element('div', 'ai-quiz-actions');
        if (missed.length) actions.append(button('重练错题', () => round(missed.map(entry => entry.question), true)));
        actions.append(button('再来一组', load, true));
        root.replaceChildren(score, actions, element('p', 'ai-quiz-meta', missed.length ? '错题回顾' : '本组全对'));
        for (const { question, choice } of missed) {
          const card = element('div', 'ai-quiz-review');
          card.append(element('strong', '', question.line), element('p', '', `你选了「${choice}」。参考答案：${question.answer}。`),
            element('p', '', question.note), source(question.work));
          root.append(card);
        }
        score.focus();
      }

      function show() {
        const question = questions[index];
        const { line, work, imagery, answer, note, choices, kind, stem: questionStem } = question;
        const isQuote = kind === 'quote';
        const meta = element('p', 'ai-quiz-meta', `${review ? '错题重练 · ' : ''}${isQuote ? '辨原句' : imagery ? '辨意象' : '品手法'}　${index + 1} / ${questions.length}`);
        const quote = element('blockquote', 'ai-quiz-line', line);
        quote.tabIndex = -1;
        const stem = element('p', 'ai-quiz-stem', isQuote ? questionStem : imagery ? '这句词写到了哪个意象？' : '这句词主要用了哪种手法？');
        const options = element('div', 'ai-quiz-options');
        options.setAttribute('role', 'group');
        options.setAttribute('aria-label', stem.textContent);
        const buttons = choices.map((text, i) => {
          const option = button(text, () => grade(text));
          option.prepend(element('b', '', '甲乙丙丁'[i]));
          return option;
        });
        options.append(...buttons);
        // 辨原句不先展示答案句与出处，免得泄底。
        root.replaceChildren(...(isQuote ? [meta, stem] : [meta, quote, source(work), stem]), options);
        if (index || review) (isQuote ? stem : quote).focus();

        function grade(choice) {
          const correct = choice === answer;
          if (!correct) missed.push({ question, choice });
          buttons.forEach((option, i) => {
            option.disabled = true;
            if (choices[i] === answer) option.classList.add('is-correct');
            else if (choices[i] === choice) option.classList.add('is-wrong');
          });
          const feedback = element('div', 'ai-quiz-feedback');
          feedback.tabIndex = -1;
          feedback.append(element('strong', '', `${correct ? '答对了' : '未答对'} · 参考答案：${answer}`), element('p', '', note));
          const actions = element('div', 'ai-quiz-actions');
          const explain = isQuote ? `「${answer}」这句好在哪` : imagery ? `「${answer}」这个意象寄托了怎样的感情` : `为什么可以从「${answer}」的角度来读`;
          actions.append(button('请梦客详解', () => ask(`《${work.title}》中「${line}」，${explain}？请结合原词讲解。`)),
            button(index + 1 === questions.length ? '查看成绩' : '下一题', () => {
              index += 1;
              if (index === questions.length) finish();
              else show();
            }, true));
          root.append(feedback, actions);
          feedback.focus();
        }
      }
      show();
    }

    async function load() {
      const status = element('p', 'ai-quiz-status', '正在核对原词…');
      status.setAttribute('role', 'status');
      root.replaceChildren(status);
      try {
        const works = await window.LiyuGuideReading.load();
        if (root.parentNode !== container) return;
        const here = context?.();
        const focus = works.find(work => work.slug === here?.slug || work.title === here?.title);
        const seed = Date.now().toString(36);
        // 只在题库中核到篇名后才限定首题，绝不直接传页面文字或读者填写的内容。
        const [images, crafts, quotes] = await Promise.all([
          request({ action: 'quiz', kind: 'imagery', seed, count: 5 }),
          request({ action: 'quiz', kind: 'craft', seed, count: focus ? 1 : 5, ...(focus && { poemSlug: focus.slug }) }),
          request({ action: 'quiz', kind: 'quote', seed, count: 5 }),
        ]);
        if (root.parentNode !== container) return;
        const verify = batch => batch.items.map(item => check(item, works)).filter(Boolean);
        const imagery = verify(images);
        const craft = verify(crafts);
        const quote = verify(quotes);
        // 题型轮替混入，辨原句不会一直排在后头被同词去重跳过。
        const weave = (...groups) => {
          const out = [];
          const longest = Math.max(...groups.map(group => group.length));
          for (let i = 0; i < longest; i += 1) {
            for (const group of groups) if (group[i]) out.push(group[i]);
          }
          return out;
        };
        const pool = focus
          ? [...craft, ...weave(quote, imagery)]
          : weave(imagery, craft, quote);
        const questions = [];
        for (const item of pool) {
          if (item && !questions.some(other => other.work.slug === item.work.slug)) questions.push(item);
          if (questions.length === 3) break;
        }
        if (!questions.length) throw new Error('没有可核验的题目');
        round(questions);
      } catch {
        status.textContent = '暂时没能取到可核对的小测题。';
        const actions = element('div', 'ai-quiz-actions');
        actions.append(button('重新取题', load, true));
        root.replaceChildren(status, actions);
      }
    }

    load();
    return () => root.remove();
  }

  window.LiyuGuideQuiz = { mount };
})();
