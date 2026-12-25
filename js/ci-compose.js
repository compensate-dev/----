// 选调、读谱与习作共用一个词谱切片；句中小停不另算一句。
(() => {
  const q = selector => document.querySelector(selector);
  const tunes = window.ciPatterns;
  const cabinet = q('#ci-cabinet'), shelf = q('.cw-shelf'), row = q('.cw-row');
  const folio = q('#ci-folio'), plate = q('.cw-plate'), leaf = q('.cw-leaf');
  const workshop = q('.workshop'), draft = q('#draft'), tabs = q('.cw-tabs');
  const reference = q('.cw-reference'), reviewTab = q('[data-panel="review"]');
  const continueButton = q('.cw-continue'), undo = q('.cw-undo');
  const preview = q('#cw-continuation'), previewState = q('#cw-preview-state');
  const adopt = q('.cw-adopt'), retry = q('.cw-retry'), preserve = q('.cw-preserve');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const wrap = i => (i + tunes.length) % tunes.length;
  const number = n => String(n).padStart(2, '0');
  const numeral = [...'一二三四五六七八九十','十一','十二','十三','十四'];
  const catalogue = q('#cw-catalogue'), sort = q('.cw-sort');
  const scopes = {all:'全阕', first:'上片', last:'下片'};
  let selected = tunes.findIndex(t => t.id === 'yu'), scope = 'all';
  let practice, parsed, panel, gesture, turning = false;
  const drafts = new Map();
  let pending, proposal, original;

  function node(tag, className, text) {
    const el = document.createElement(tag);
    el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }
  function pattern(tune, part) {
    const from = part === 'last' ? tune.split : 0;
    const end = part === 'first' ? tune.split : tune.lines.length;
    const tones = tune.tones.slice(from, end);
    return {tune, part, from, tones, lengths:tones.map(s => s.length),
      total:tones.join('').length, rhymes:tune.rhymes.slice(from, end)};
  }

  // 封面和展开后的左页使用同一套图层，抽出时题签始终跟随封面。
  const books = tunes.map((tune, i) => {
    const button = node('button', 'cw-book');
    button.type = 'button';
    button.setAttribute('aria-label', `展开《${tune.name}》词谱`);
    button.setAttribute('aria-haspopup', 'dialog');
    const volume = node('span', 'cw-binding');
    const cover = node('span', 'cw-cover');
    cover.dataset.art = tune.id;
    cover.append(node('span','cw-title-slip',tune.name), node('span','cw-imprint','南唐'),
      node('span','cw-colophon',`词谱　卷${numeral[i]}`));
    volume.append(cover, node('span','cw-pages'), node('span','cw-head'));
    button.append(volume);
    row.append(button);
    button.onanimationend = () => button.classList.remove('cw-arriving');
    button.onclick = () => openBook(i);
    return button;
  });

  function listTunes() {
    const order = tunes.map((tune,i) => ({...pattern(tune,'all'),i}));
    if (sort.getAttribute('aria-pressed') === 'true') order.sort((a,b) => a.total - b.total);
    q('.cw-directory').replaceChildren(...order.map(({tune,total,i}) => {
      const entry = node('button','cw-entry');
      entry.type = 'button';
      entry.setAttribute('aria-current',String(i === selected));
      const cover = node('span','cw-cover');
      cover.dataset.art = tune.id;
      const heading = node('span','cw-entry-title');
      heading.append(node('strong','',tune.name),node('span','',tune.lines[0].slice(0,-1)));
      entry.append(cover,heading,node('span','cw-entry-size',`${tune.lines.length} 句 · ${total} 字`));
      entry.onclick = () => {
        catalogue.close();
        select(i);
        folio.classList.add('cw-from-index');
        openBook(i,true);
      };
      return entry;
    }));
    q('.cw-directory').scrollTop = 0;
  }
  q('.cw-edition').onclick = () => { listTunes(); catalogue.showModal(); };
  sort.onclick = () => {
    const bySize = sort.getAttribute('aria-pressed') !== 'true';
    sort.setAttribute('aria-pressed',String(bySize));
    sort.textContent = bySize ? '按卷次排列' : '按字数排列';
    listTunes();
  };
  catalogue.onclick = e => { if (e.target === catalogue || e.target.closest('.cw-dismiss')) catalogue.close(); };
  catalogue.onkeydown = e => {
    if (e.key === 'Escape') { e.preventDefault(); catalogue.close(); }
  };

  function select(index, focus = false) {
    selected = wrap(index);
    const tune = tunes[selected];
    books.forEach((book,i) => {
      const middle = Math.floor(books.length / 2);
      const slot = wrap(i - selected + middle) - middle;
      const jump = Math.abs(Number(book.dataset.slot) - slot) > middle;
      book.classList.toggle('cw-wrap', jump);
      book.style.setProperty('--slot', slot);
      book.style.setProperty('--side', Math.sign(slot));
      book.style.setProperty('--rise-index', Math.max(-4, Math.min(4,slot)));
      book.dataset.slot = slot;
      book.style.zIndex = books.length - slot;
      book.tabIndex = slot === 0 ? 0 : -1;
      book.setAttribute('aria-current', String(slot === 0));
    });
    q('.cw-current strong').textContent = tune.name;
    q('.cw-current span').textContent = `${tune.split ? '双调' : '单调'} · ${tune.tones.join('').length} 字`;
    q('.cw-counter b').textContent = number(selected + 1);
    q('.cw-counter em').textContent = number(tunes.length);
    q('.cw-counter').style.setProperty('--fraction', (selected + 1) / tunes.length);
    if (focus) books[selected].focus({preventScroll:true});
  }
  q('.cw-index').addEventListener('click', e => {
    const button = e.target.closest('button');
    if (!button) return;
    if (button.dataset.cwStep) select(selected + Number(button.dataset.cwStep));
    else openBook(selected);
  });
  shelf.onpointerdown = e => {
    if (e.isPrimary && e.button === 0) gesture = {id:e.pointerId, x:e.clientX, y:e.clientY};
  };
  shelf.onpointermove = e => {
    if (gesture?.id !== e.pointerId) return;
    const dx = e.clientX - gesture.x;
    if (!gesture.drag && Math.abs(dx) > Math.max(8, Math.abs(e.clientY - gesture.y))) {
      shelf.setPointerCapture(e.pointerId);
      gesture.drag = true;
      row.classList.add('cw-drag');
    }
    if (gesture.drag) row.style.translate = `${dx * .72}px ${-dx * .09}px`;
  };
  shelf.onpointerup = shelf.onpointercancel = shelf.onlostpointercapture = e => {
    if (gesture?.id !== e.pointerId) return;
    const dx = e.clientX - gesture.x;
    if (gesture.drag && Math.abs(dx) > 24 && e.type === 'pointerup') {
      const steps = Math.round(Math.abs(dx) / (books[selected].offsetWidth * .5));
      select(selected - Math.sign(dx) * Math.max(1,Math.min(steps,4)));
    }
    row.classList.remove('cw-drag');
    row.style.translate = '';
    gesture = null;
  };
  document.addEventListener('keydown', e => {
    if (cabinet.hidden || catalogue.open || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key === 'Escape' && folio.open) {
      e.preventDefault();
      closeBook();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const step = e.key === 'ArrowLeft' ? -1 : 1;
      e.preventDefault();
      if (folio.open) turn(step);
      else select(selected + step, true);
    } else if (e.key === 'Enter' && e.target === document.body && !folio.open) openBook(selected);
  });

  function fillFolio() {
    const tune = tunes[selected];
    plate.replaceChildren(books[selected].querySelector('.cw-cover').cloneNode(true));
    q('.cw-volume').textContent = `卷${numeral[selected]}　·　点句细读`;
    q('.cw-author').textContent = `范词 · ${tune.author}`;
    q('#cw-name').textContent = tune.name;
    const options = q('.cw-scope');
    options.replaceChildren();
    if (tune.split) for (const [key, label] of Object.entries(scopes)) {
      const button = node('button','',label);
      button.type = 'button';
      button.dataset.scope = key;
      button.onclick = () => readPart(key);
      options.append(button);
    }
    readPart('all');
  }
  function readPart(part) {
    scope = part;
    const current = pattern(tunes[selected], part);
    for (const button of q('.cw-scope').children)
      button.setAttribute('aria-pressed', String(button.dataset.scope === part));
    q('.cw-summary').textContent = `${current.total} 字 · ${current.tones.length} 句　${current.tune.rhyme}`;
    const lines = q('.cw-leaf .cw-lines');
    renderLines(lines, current);
    q('.cw-leaf .cw-advice').textContent = current.tune.tip;
    lines.scrollTop = 0;
    q('.cw-start').firstChild.textContent = `${draftText(current) ? '继续' : '依谱'}填词 `;
  }
  function turn(step) {
    if (turning) return;
    clearFolio();
    select(selected + step);
    books[selected].classList.add('cw-out');
    fillFolio();
    if (!folio.contains(document.activeElement)) q('.cw-turn').focus({preventScroll:true});
    if (!still.matches) plate.animate([{transform:`rotateY(${step * -24}deg)`,opacity:.4},
      {transform:'none',opacity:1}], {duration:350,easing:'ease-out'});
  }
  q('.cw-turn').onclick = () => turn(1);

  // 从书列中实际点击的那本起飞。对齐投影中心，再绕中缝打开右页。
  function fly(closing) {
    if (still.matches || !plate.offsetWidth) return Promise.resolve();
    for (const el of [plate,leaf]) for (const motion of el.getAnimations()) motion.cancel();
    if (matchMedia('(max-width:720px)').matches) {
      const motion = q('.cw-spread').animate([
        {opacity:0, transform:'translateY(32px) scale(.93)'},
        {opacity:1, transform:'none'}
      ], {duration:closing ? 220 : 360, direction:closing ? 'reverse' : 'normal',easing:'ease-out'});
      return motion.finished.catch(() => {});
    }
    const binding = books[selected].firstElementChild;
    const source = books[selected].getBoundingClientRect(), target = plate.getBoundingClientRect();
    const x = source.x + source.width / 2 - target.x - target.width / 2;
    const y = source.y + source.height / 2 - target.y - target.height / 2;
    const scale = `scale(${binding.offsetWidth / target.width},${binding.offsetHeight / target.height})`;
    const timing = {duration:closing ? 390 : 650, easing:'cubic-bezier(.22,.68,.22,1)',
      direction:closing ? 'reverse' : 'normal',fill:'both'};
    const cover = plate.animate([
      {transform:`translate(${x}px,${y}px) ${getComputedStyle(binding).transform} ${scale}`},
      {transform:`translate(${x*.76}px,${y*.72-35}px) rotateX(-10deg) rotateY(-34deg) ${scale}`,offset:.24},
      {transform:'none'}
    ],timing);
    const page = leaf.animate([
      {transform:'rotateY(-91deg)',opacity:0}, {transform:'rotateY(-89deg)',opacity:0,offset:.28},
      {transform:'rotateY(-63deg)',opacity:1,offset:.48}, {transform:'none',opacity:1}
    ],timing);
    return Promise.allSettled([cover.finished,page.finished]).then(() => {
      cover.cancel();
      page.cancel();
    });
  }
  function openBook(index, preview = false) {
    if (folio.open || turning) return;
    for (const book of books) book.classList.remove('cw-arriving');
    selected = index;
    fillFolio();
    folio.showModal();
    books[selected].classList.add('cw-out');
    if (!preview) fly(false);
  }
  async function closeBook() {
    if (turning || !folio.open) return;
    turning = true;
    folio.classList.add('cw-shutting');
    await fly(true);
    if (folio.open) folio.close();
    turning = false;
  }
  function clearFolio() {
    for (const book of books) book.classList.remove('cw-out');
    folio.classList.remove('cw-shutting','cw-from-index');
    for (const el of [plate,leaf]) for (const animation of el.getAnimations()) animation.cancel();
  }
  folio.onclose = () => {
    if (folio.open) return;
    clearFolio();
    if (!cabinet.hidden) select(selected, !q('#study-tour').open);
  };
  folio.oncancel = e => { e.preventDefault(); closeBook(); };
  folio.onclick = e => { if (e.target === folio) closeBook(); };
  q('.cw-close').onclick = closeBook;

  function explain(line, tune, index) {
    const last = i => tune.lines[i].at(-2);
    const rhymed = tune.rhymes[index] !== '-';
    const peers = tune.lines.flatMap((_,j) =>
      j !== index && tune.rhymes[j] === tune.rhymes[index] ? [last(j)] : []);
    const part = tune.split ? (index < tune.split ? '上片' : '下片') : '';
    const position = index < tune.split ? index : index - tune.split;
    const tone = tune.tones[index].at(-1);
    const pause = [...tune.pauses[index]].join('、');
    const rhyme = !rhymed ? '此句不入韵' : `与「${peers.join('、')}」同韵`;
    const active = line.getAttribute('aria-pressed') !== 'true';
    for (const item of line.parentElement.children)
      item.setAttribute('aria-pressed',String(active && item === line));
    q('.cw-leaf .cw-advice').textContent = active ?
      `${part}第${numeral[position]}句，按${pause}字小停。「${last(index)}」收${tone}声，${rhyme}。` : tune.tip;
  }

  // 范词与习作按同一字位排版。上行为字，下行为谱；韵脚按韵组编号。
  function renderLines(container, spec, input) {
    const {tune, from, tones, rhymes} = spec;
    const teaching = !input && container.closest('.cw-leaf');
    const fragment = document.createDocumentFragment();
    let wrong = 0, unknown = 0, complete = 0;
    tones.forEach((rule, i) => {
      const index = i + from;
      const text = input ? input[i]?.text || '' : tune.lines[index].slice(0,-1);
      const chars = [...text];
      const line = node(input || teaching ? 'button' : 'div','cw-line');
      if (i && index === tune.split) line.classList.add('cw-divider');
      if (input || teaching) line.type = 'button';
      if (input) {
        line.onclick = event => locate(i, event.target.closest('[data-pos]')?.dataset.pos);
        if (chars.length === rule.length) complete++;
      } else if (teaching) {
        line.setAttribute('aria-pressed','false');
        line.title = '细读本句的停顿与押韵';
        line.onclick = () => explain(line,tune,index);
      }
      const length = chars.length === rule.length || !input ? `${rule.length}字` : `${chars.length}/${rule.length}`;
      line.append(node('span','cw-size',length));
      const group = node('span','cw-verse');
      const beats = [...tune.pauses[index]].map(Number);
      let stop = beats.shift();
      [...rule].forEach((tone, j) => {
        if (j === stop) {
          group.append(node('span','cw-pause','／'));
          stop += beats.shift();
        }
        const cell = node('span','cw-cell');
        cell.dataset.pos = j;
        const char = chars[j], mark = node('b','',tone);
        mark.dataset.tone = tone;
        if (input && char && tone !== '中') {
          const actual = window.ciProsody.tone(char);
          if (!actual || actual !== tone) {
            cell.classList.add(actual ? 'cw-wrong' : 'cw-unknown');
            cell.title = actual ? `${char}为${actual}，谱位为${tone}` : `${char}读音待考，谱位为${tone}`;
            if (actual) wrong++;
            else unknown++;
          }
        }
        if (j === rule.length - 1 && rhymes[i] !== '-') cell.classList.add('cw-end');
        cell.append(node('span',char ? '' : 'cw-blank',char || '·'),mark);
        group.append(cell);
      });
      if (chars.length > rule.length) group.append(node('span','cw-extra',`+${chars.length - rule.length}`));
      const rhyme = rhymes[i] === '-' ? '' : `韵${'甲乙丙丁'['ABCD'.indexOf(rhymes[i])]}`;
      line.append(group,node('span','cw-rhyme',rhyme));
      fragment.append(line);
    });
    container.replaceChildren(fragment);
    return {wrong, unknown, complete};
  }
  function locate(i, position) {
    const line = parsed[i], pos = line?.offsets[position];
    draft.focus();
    if (pos !== undefined) draft.setSelectionRange(pos,pos + String.fromCodePoint(draft.value.codePointAt(pos)).length);
    else if (line) draft.setSelectionRange(line.start,line.end);
    else draft.setSelectionRange(draft.value.length,draft.value.length);
  }
  function trackLine() {
    if (workshop.hidden || panel !== 'check' || !practice) return;
    const lines = q('.cw-reference .cw-lines');
    const cursor = draft.selectionStart;
    let index = parsed.findIndex(line => line.end >= cursor);
    if (index < 0) index = parsed.length;
    const active = lines.children[index];
    lines.querySelector('.cw-active')?.classList.remove('cw-active');
    if (!active) return;
    active.classList.add('cw-active');
    const top = active.getBoundingClientRect().top - lines.getBoundingClientRect().top;
    if (top < 0) lines.scrollTop += top;
    else if (top + active.offsetHeight > lines.clientHeight) lines.scrollTop += top + active.offsetHeight - lines.clientHeight;
  }
  draft.addEventListener('selectionchange',trackLine);
  const key = (spec = practice) => spec ? `${spec.tune.id}:${spec.part}` : 'free';
  const storageKey = spec => `ci:writing:${key(spec)}`;
  function draftText(spec) {
    if (drafts.has(key(spec))) return drafts.get(key(spec));
    try { return localStorage.getItem(storageKey(spec)) || ''; } catch { return ''; }
  }
  function save() {
    drafts.set(key(),draft.value);
    try {
      if (draft.value) localStorage.setItem(storageKey(),draft.value);
      else localStorage.removeItem(storageKey());
      q('.cw-saved').textContent = draft.value ? '草稿已存于本机' : '';
    } catch { q('.cw-saved').textContent = '仅本页暂存'; }
  }

  // 评分与续写都只发送当前词牌的这份习作。不同范围的草稿不会相互补入。
  function fields() {
    return practice ? {patternId:practice.tune.id, scope:practice.part, draft:draft.value} : {draft:draft.value};
  }
  function syncContinue() {
    continueButton.hidden = !practice || workshop.hidden || q('#composition').hidden;
    if (continueButton.hidden) return;
    const extra = parsed.findIndex((line,i) => line.offsets.length > (practice.lengths[i] || 0));
    const hint = !parsed.length ? '先写下一个字，再请梦客续写。' :
      extra >= 0 ? `第${extra + 1}句超出词谱，请先检查断句。` :
      practice.lengths.every((n,i) => parsed[i]?.offsets.length === n) ? '所选词谱已经写满。' : '';
    continueButton.disabled = !!hint || q('#review').disabled;
    continueButton.title = hint || '保留已写的字，按所选词牌补全空位。';
    // 触屏上看不到悬停提示，超出字位时在书案下方直接说明哪一句需要先改。
    if (extra >= 0 && !q('#notice').textContent) q('#notice').textContent = hint;
  }
  function dismissPreview() {
    pending?.abort();
    pending = proposal = null;
    if (preview.open) preview.close();
  }
  function showProposal(data, sent) {
    // 即使服务端返回成功，也要确认每句字数和原有字位，防止另一幅词谱的结果覆盖手稿。
    const text = data.text;
    const lines = typeof text === 'string' && window.ciProsody.parse(text, practice.lengths);
    if (data.action !== 'ci_continue' || data.patternId !== sent.patternId || data.scope !== sent.scope ||
        !lines || text.length > draft.maxLength || lines.length !== practice.lengths.length ||
        lines.some((line,i) => line.offsets.length !== practice.lengths[i] || !line.text.startsWith(parsed[i]?.text || ''))) {
      throw Error('这一稿未能对齐原句和词谱，已保留你的习作，请重试。');
    }
    q('.cw-preview-lines').replaceChildren(...lines.map((line,i) => {
      const part = node('p', i && i + practice.from === practice.tune.split ? 'cw-break' : '');
      const cut = line.offsets[parsed[i]?.offsets.length || 0] ?? line.end;
      part.append(text.slice(line.start,cut),node('em','',text.slice(cut,line.end)),
        text.slice(line.end,lines[i + 1]?.start).trim());
      return part;
    }));
    const note = q('.cw-preview-note');
    note.textContent = Array.isArray(data.notes) ? data.notes.join('　') : '';
    note.hidden = !note.textContent;
    proposal = {before:sent.draft, after:text};
    previewState.textContent = '墨色为原稿，朱色为续笔。采纳后仍可撤销。';
    retry.textContent = '换一稿';
    adopt.hidden = false;
  }
  async function continueDraft() {
    if (!practice || continueButton.disabled || pending) return;
    const sent = fields();
    const controller = new AbortController();
    // 本地模型续写首轮要加载权重，给足两分半；云端仍会很快返回。
    const timer = setTimeout(() => controller.abort(), 150000);
    pending = controller;
    proposal = null;
    q('#cw-preview-title').textContent = `《${practice.tune.name}》· ${scopes[practice.part]}`;
    previewState.textContent = `梦客正在依谱续写，核对 ${practice.tones.length} 句、${practice.total} 字…`;
    q('.cw-preview-lines').replaceChildren();
    q('.cw-preview-note').hidden = adopt.hidden = retry.hidden = true;
    preserve.textContent = '取消续写';
    if (!preview.open) preview.showModal();
    preserve.focus({preventScroll:true});
    try {
      const response = await fetch(window.LIYU_AI_ENDPOINT || '/api/guide', {
        method:'POST', headers:{'Content-Type':'application/json'}, signal:controller.signal,
        body:JSON.stringify({action:'ci_continue',page:'learn',...sent})
      });
      const data = await response.json();
      if (pending !== controller || !preview.open || draft.value !== sent.draft) return;
      if (!response.ok) throw Error(data.error || '本次续写未完成，请重试。');
      showProposal(data,sent);
    } catch (error) {
      if (pending !== controller) return;
      previewState.textContent = error.name === 'Error' ? error.message :
        controller.signal.aborted ? '续写等候超时，原稿仍在。' : '暂时无法连接续写服务，原稿仍在。';
      retry.textContent = '重新续写';
    } finally {
      clearTimeout(timer);
      if (pending === controller) {
        pending = null;
        preserve.textContent = '保留原稿';
        retry.hidden = false;
      }
    }
  }
  continueButton.onclick = retry.onclick = continueDraft;
  preserve.onclick = dismissPreview;
  preview.onclose = () => { if (!preview.open) dismissPreview(); };
  window.addEventListener('pagehide',dismissPreview);
  function applyDraft(text) {
    draft.value = text;
    save();
    updateDraft();
    draft.focus({preventScroll:true});
  }
  adopt.onclick = () => {
    if (!proposal || draft.value !== proposal.before) return dismissPreview();
    const {before,after} = proposal;
    dismissPreview();
    applyDraft(after);
    original = before;
    undo.hidden = false;
    q('#notice').textContent = '已采纳 AI 续笔，可在再次编辑前撤销。';
  };
  undo.onclick = () => {
    if (original !== undefined) applyDraft(original);
  };
  function showPanel(name) {
    panel = name;
    for (const button of tabs.children)
      button.setAttribute('aria-pressed',String(button.dataset.panel === name));
    workshop.dataset.panel = name;
    reference.hidden = name === 'review';
    if (reference.hidden) return;
    const sample = name === 'sample';
    const check = renderLines(q('.cw-reference .cw-lines'),practice,sample ? null : parsed);
    const overflow = parsed.length - practice.tones.length;
    q('.cw-status').textContent = sample ? `${practice.tune.author} · ${practice.tune.rhyme}` :
      [`句长相合 ${check.complete}/${practice.tones.length}`,overflow>0 ? `多 ${overflow} 句` : '',
       check.wrong ? `${check.wrong} 字平仄待改` : '',check.unknown ? `${check.unknown} 字待考` : ''].filter(Boolean).join('　');
    q('.cw-reference .cw-advice').textContent = sample ? practice.tune.tip :
      '下行为谱，中可平可仄。朱底提示平仄不合，点线为读音待考。韵号相同处宜同韵，韵部请自行核对。';
    if (!sample) trackLine();
  }
  for (const button of tabs.children) button.onclick = () => showPanel(button.dataset.panel);
  function updateDraft() {
    window.ciCompose.onEdit();
    // 原稿撤销仅针对刚才的采纳，避免抹掉读者其后手动增改的文字。
    original = undefined;
    undo.hidden = true;
    reviewTab.textContent = '李煜批笺';
    reviewTab.disabled = true;
    parsed = window.ciProsody.parse(draft.value,practice?.lengths || []);
    const sizes = parsed.map(line => line.offsets.length);
    // 一阕刚成形时提示一次：可交给梦客评阅，也可顺着续写。
    if (practice && sizes.length === practice.lengths.length &&
        practice.lengths.every((n,i) => sizes[i] === n)) {
      window.dispatchEvent(new CustomEvent('liyu:guide-hint', {
        detail: {
          key: `ci-complete:${practice.tune.id}:${practice.part}`,
          text: '这一阕已经成形了。交给梦客评一评，或让他依着谱顺下去。',
          question: '请评一评我这一阕。',
        },
      }));
    }
    const count = sizes.reduce((sum,n) => sum + n, 0);
    q('#count').textContent = practice ? `已写 ${count} / ${practice.total} 字　·　${parsed.length} 句` :
      `${count} 字　·　${parsed.length} 句`;
    q('.cw-copy').disabled = !draft.value.trim();
    syncContinue();
    showPanel(practice ? (panel === 'sample' ? 'sample' : 'check') : 'review');
  }
  draft.oninput = e => {
    if (e.isComposing) return;
    save();
    updateDraft();
  };
  draft.oncompositionstart = () => window.ciCompose.onEdit();
  draft.oncompositionend = () => { save(); updateDraft(); };
  function begin(spec, preview = false) {
    if (turning) return;
    practice = spec;
    if (folio.open) folio.close();
    cabinet.hidden = true;
    workshop.hidden = false;
    tabs.hidden = !spec;
    panel = 'check';
    draft.value = draftText(spec);
    q('.cw-saved').textContent = draft.value ? '已恢复草稿' : '';
    const art = spec && getComputedStyle(books[selected].querySelector('.cw-cover')).getPropertyValue('--art');
    q('#composition').style.setProperty('--illustration',art || 'url(../assets/image/recite-spring-river.jpg)');
    q('#cw-work-title').textContent = spec ? `${spec.tune.name} · ${scopes[spec.part]}` : '自由写作';
    q('#prompt').textContent = spec ? `句式 ${spec.lengths.join('、')} 字。连写按谱断句，也可用标点或换行分句。写一字可续写，满四字可评分。` :
      '不拘词牌与字数。写眼前一处风景，寄一件心事。';
    updateDraft();
    window.scrollTo(0,0);
    if (!preview) draft.focus({preventScroll:true});
  }
  q('.cw-start').onclick = () => begin(pattern(tunes[selected],scope));
  q('.cw-free').onclick = () => begin(null);
  q('.cw-back').onclick = () => {
    window.ciCompose.onEdit();
    workshop.hidden = true;
    cabinet.hidden = false;
    select(selected,true);
    window.scrollTo(0,0);
  };
  q('.cw-copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(draft.value);
      q('.cw-saved').textContent = '习作已复制';
    } catch {
      draft.select();
      q('.cw-saved').textContent = '已选中全文，请手动复制';
    }
  };
  window.ciCompose = {
    key, fields, syncContinue,
    // 教学只切换视图，不弹出手机键盘，也不改写已有草稿。
    preview(stage) {
      for (const book of books) book.classList.remove('cw-arriving');
      if (!workshop.hidden) q('.cw-back').click();
      if (stage === 'draft') begin(pattern(tunes[selected],'all'),true);
      else if (stage === 'folio') openBook(selected,true);
      else if (folio.open) folio.close();
    },
    setActive(active) {
      dismissPreview();
      continueButton.hidden = true;
      clearFolio();
      cabinet.hidden = !active;
      tabs.hidden = reference.hidden = true;
      delete workshop.dataset.panel;
      if (active) {
        select(selected);
        if (!still.matches) for (const book of books) book.classList.add('cw-arriving');
      }
    },
    showReview(local = false) {
      reviewTab.textContent = local ? '本地校谱' : '李煜批笺';
      reviewTab.disabled = false;
      showPanel('review');
    },
    message() {
      const header = practice ?
        `《${practice.tune.name}》${scopes[practice.part]}，句长${practice.lengths.join('、')}。谱：${practice.tones.join('，')}（中可平仄）。韵位${practice.rhymes}，同字母同韵，-不押。实际句长${parsed.slice(0,11).map(line=>line.offsets.length).join('、')}，共${parsed.length}句。请结合断句、用韵和平仄评析。` :
        '自由题，不限字数。';
      return `${header}习作：${draft.value}`;
    }
  };
})();
