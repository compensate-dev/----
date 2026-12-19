// 书架和长卷共用封面及篇目顺序。
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const numeral = n => {
    const digits = '一二三四五六七八九';
    const tens = Math.floor(n / 10);
    return (tens ? (digits[tens - 1] === '一' ? '' : digits[tens - 1]) + '十' : '') +
      (digits[n % 10 - 1] || '');
  };

  window.createCiReader = ({books, makeCover, onChange, onPractice}) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'ci-reader';
    dialog.setAttribute('aria-labelledby', 'ci-reader-title');
    dialog.innerHTML = `
      <article class="ci-manuscript">
        <div class="ci-painting" aria-hidden="true"></div>
        <div class="ci-reader-book" aria-hidden="true"></div>
        <div class="ci-reader-copy">
          <h2 id="ci-reader-title"></h2>
          <span class="ci-by">南唐　李煜</span>
          <p class="ci-stanzas"></p>
          <span class="ci-sign" aria-hidden="true">重光</span>
        </div>
        <div class="ci-folio" aria-hidden="true"></div>
      </article>
      <div class="ci-rods" aria-hidden="true"><i></i><i></i></div>
      <div class="ci-reader-bar">
        <button type="button" class="ci-return" autofocus>合卷 <kbd>Esc</kbd></button>
        <button type="button" class="ci-imitate" aria-haspopup="dialog">吟诵练习</button>
        <button type="button" aria-label="上一首"><svg viewBox="0 0 32 14" aria-hidden="true"><path d="M31 7H1l8-6"/></svg></button>
        <span class="ci-progress" aria-live="polite" aria-atomic="true"></span>
        <button type="button" aria-label="下一首"><svg viewBox="0 0 32 14" aria-hidden="true"><path d="M1 7h30l-8-6"/></svg></button>
      </div>`;
    document.body.append(dialog);
    const get = selector => dialog.querySelector(selector);
    const [back, imitate, prev, next] = dialog.querySelectorAll('.ci-reader-bar button');
    const poem = get('.ci-stanzas');
    const paper = get('.ci-manuscript');
    let index, sourceIndex, trigger, timer, touch, closing = false;
    const foldTime = 230;
    dialog.style.setProperty('--fold-time', `${foldTime}ms`);

    const recital = window.createCiRecital(dialog, poem, () => fold(1, true));

    function unfold(autoplay) {
      const book = books[index];
      paper.style.setProperty('--wash', book.color);
      const picture = get('.ci-painting');
      picture.style.backgroundImage = `url("${book.image}")`;
      picture.style.backgroundPosition = book.pos;
      get('.ci-reader-book').replaceChildren(makeCover(book));
      get('#ci-reader-title').textContent = book.tune;
      get('.ci-progress').textContent = `${String(index + 1).padStart(2, '0')}  /  ${books.length}`;
      get('.ci-folio').textContent = numeral(index + 1);

      // 长行只在标点处断开，第一列原文即为金色题句。
      const lines = book.text.trim().split(/\s*\n\s*/).flatMap(line =>
        line.length > 11 ? line.split(/(?<=[，。！？；])/u) : [line]
      ).filter(Boolean);
      poem.style.setProperty('--columns', lines.length);
      poem.style.setProperty('--longest', Math.max(...lines.map(line => line.length)));
      recital.load(lines, autoplay);
      // showModal 后的第一帧由 CSS @starting-style 定义合卷起点。
      dialog.classList.add('ci-unfolded');
    }

    function fold(step = 0, autoplay = false) {
      if (closing || !dialog.open) return;
      recital.stop();
      recital.bar.inert = true;
      poem.inert = true;
      closing = !step;
      index = (index + step + books.length) % books.length;
      clearTimeout(timer);
      dialog.classList.remove('ci-unfolded');
      const finish = () => {
        if (closing) dialog.close();
        else unfold(autoplay);
      };
      if (reduced.matches) finish();
      else timer = setTimeout(finish, foldTime);
    }
    back.onclick = () => fold();
    imitate.onclick = () => {
      if (!dialog.classList.contains('ci-unfolded')) return;
      recital.stop();
      onPractice(index);
    };
    prev.onclick = () => fold(-1);
    next.onclick = () => fold(1);
    dialog.oncancel = event => {
      event.preventDefault();
      fold();
    };
    dialog.onclose = () => {
      clearTimeout(timer);
      recital.stop();
      document.documentElement.classList.remove('ci-reading');
      // 翻卷期间不同时驱动被遮住的书架做 3D 动画。
      if (index !== sourceIndex) trigger = onChange(index);
      if (trigger?.isConnected) trigger.focus({preventScroll:true});
      trigger = touch = null;
    };
    window.addEventListener('pagehide', () => {
      if (!dialog.open) return;
      clearTimeout(timer);
      recital.stop();
      dialog.close();
    });
    dialog.onkeydown = event => {
      if (event.altKey || event.metaKey || event.ctrlKey) return;
      if (event.target.matches('select')) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        fold();
        return;
      }
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
      event.stopPropagation();
      event.preventDefault();
      if (!event.repeat) fold(event.key === 'ArrowRight' ? 1 : -1);
    };
    dialog.ontouchstart = event => {
      touch = event.touches.length === 1 && !recital.bar.contains(event.target) ? event.touches[0] : null;
    };
    dialog.ontouchend = event => {
      if (!touch) return;
      const end = event.changedTouches[0];
      const dx = end.clientX - touch.clientX;
      if (Math.abs(dx) > Math.max(50, 2 * Math.abs(end.clientY - touch.clientY))) fold(dx < 0 ? 1 : -1);
      touch = null;
    };
    return (i, source, autoplay = false) => {
      if (dialog.open) return;
      index = i;
      sourceIndex = i;
      trigger = source;
      closing = false;
      document.documentElement.classList.add('ci-reading');
      document.getElementById('playback')?.pause();
      window.speechSynthesis?.cancel();
      dialog.showModal();
      unfold(autoplay);
      recital.play.focus({preventScroll:true});
    };
  };
})();
