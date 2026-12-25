// 每一列单独交给语音引擎。只用真正的起止事件换句，句读之间留白。
(() => {
  window.createCiRecital = (dialog, poem, turnPage) => {
    const synth = window.speechSynthesis;
    const bar = document.createElement('div');
    bar.className = 'ci-recital';
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', '词卷朗读');
    bar.innerHTML = `
      <button type="button" class="ci-play">
        <svg viewBox="0 0 40 40" aria-hidden="true">
          <circle cx="20" cy="20" r="18"/>
          <path class="ci-triangle" d="M16 12 28 20 16 28Z"/>
          <path class="ci-pause" d="M14 13h4v14h-4zm8 0h4v14h-4z"/>
        </svg><span>朗读</span>
      </button>
      <div class="ci-score" aria-hidden="true"></div>
      <span class="ci-count"></span>
      <label class="ci-voice">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10v4m4-8v12m5-15v18m5-15v12m4-8v4"/></svg>
        <select aria-label="朗读音色" title="朗读音色"><option value="">中文</option></select>
      </label>
      <select aria-label="朗读语速" title="朗读语速" class="ci-rate">
        <option value=".65">慢读</option><option value=".82" selected>舒缓</option>
        <option value="1">常速</option><option value="1.2">轻快</option>
      </select>
      <button type="button" class="ci-cycle" aria-pressed="false" title="读完后自动翻到下一阕">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11V9a4 4 0 0 1 4-4h13m-4-4 4 4-4 4m5 4v2a4 4 0 0 1-4 4H4m4 4-4-4 4-4"/></svg>连读
      </button>
      <span class="ci-recital-note" role="status"></span>`;
    dialog.append(bar);
    const play = bar.querySelector('.ci-play');
    const label = play.querySelector('span');
    const note = bar.querySelector('.ci-recital-note');
    const count = bar.querySelector('.ci-count');
    const score = bar.querySelector('.ci-score');
    const voice = bar.querySelector('.ci-voice select');
    const rate = bar.querySelector('.ci-rate');
    const cycle = bar.querySelector('.ci-cycle');
    // 音色不显示人名，按声线显示为男声 / 女声 / 幼声等；兼容 Edge 英文拼音名与中文名
    const alias = {
      Huihui:'Huihui', 慧慧:'Huihui', Kangkang:'Kangkang', 康康:'Kangkang', Yaoyao:'Yaoyao', 瑶瑶:'Yaoyao',
      Xiaoxiao:'Xiaoxiao', 晓晓:'Xiaoxiao', Xiaoyi:'Xiaoyi', 晓伊:'Xiaoyi',
      Yunjian:'Yunjian', 云健:'Yunjian', Yunxi:'Yunxi', 云希:'Yunxi',
      Yunxia:'Yunxia', 云夏:'Yunxia', Yunyang:'Yunyang', 云扬:'Yunyang',
      Xiaobei:'Xiaobei', 晓北:'Xiaobei', Xiaoni:'Xiaoni', 晓妮:'Xiaoni',
      HiuGaai:'HiuGaai', 晓佳:'HiuGaai', 曉佳:'HiuGaai',
      HiuMaan:'HiuMaan', 晓曼:'HiuMaan', 曉曼:'HiuMaan',
      WanLung:'WanLung', 云龙:'WanLung', 雲龍:'WanLung',
      HsiaoChen:'HsiaoChen', 晓臻:'HsiaoChen', 曉臻:'HsiaoChen',
      YunJhe:'YunJhe', 云哲:'YunJhe', 雲哲:'YunJhe',
      HsiaoYu:'HsiaoYu', 晓雨:'HsiaoYu', 曉雨:'HsiaoYu'
    };
    const traits = {
      Huihui:'女声', Kangkang:'男声', Yaoyao:'幼声·女童',
      Xiaoxiao:'女声', Xiaoyi:'女声', Yunjian:'男声', Yunxi:'男声', Yunxia:'幼声·男童', Yunyang:'男声',
      Xiaobei:'女声', Xiaoni:'女声',
      HiuGaai:'女声', HiuMaan:'女声', WanLung:'男声',
      HsiaoChen:'女声', YunJhe:'男声', HsiaoYu:'女声'
    };
    // 方言与地区音色在声线前标出对应方言
    const dialect = lang => {
      const l = String(lang || '').toLowerCase();
      if (l.startsWith('zh-cn-liaoning')) return '东北';
      if (l.startsWith('zh-cn-shaanxi')) return '陕西';
      if (l.startsWith('zh-hk')) return '粤语';
      if (l.startsWith('zh-tw')) return '台湾';
      return '';
    };
    let voices = [], lines = [], index = 0, current = null, timer, watchdog;
    let state = 'idle', sequence = false, betweenLines = false;

    function refreshVoices() {
      const wanted = voice.value;
      voices = (synth?.getVoices() || [])
        .filter(v => /^(zh|cmn)(-|_|$)/i.test(v.lang))
        .sort((a,b) => priority(b) - priority(a));
      function priority(v) {
        return (/^(zh[-_](CN|Hans)|cmn)/i.test(v.lang) ? 4 : 0) + (v.localService ? 2 : 0) + Number(v.default);
      }
      // 同类别有多个音色时追加序号：女声1、女声2……
      const items = voices.map(v => {
        const short = v.name.replace(/^(Microsoft|Google|Apple)\s+/i,'').split(/ - | Online|\s*\(/)[0];
        const key = alias[short];
        const base = (dialect(v.lang) || '') + (key ? traits[key] : short);
        return {v, base};
      });
      const total = {}, used = {};
      items.forEach(({base}) => { total[base] = (total[base] || 0) + 1; });
      voice.replaceChildren(...items.map(({v, base}) => {
        const label = total[base] > 1 ? base + (used[base] = (used[base] || 0) + 1) : base;
        return new Option(label, v.voiceURI);
      }));
      if (!voices.length) voice.add(new Option('中文', ''));
      if (voices.some(v => v.voiceURI === wanted)) voice.value = wanted;
      voice.disabled = voices.length < 2;
    }
    refreshVoices();
    synth?.addEventListener('voiceschanged', refreshVoices);

    function display(next, message = '') {
      state = next;
      dialog.dataset.recital = next;
      const active = next === 'reading' || next === 'paused' || next === 'waiting';
      label.textContent = {idle:'朗读', waiting:'暂停', reading:'暂停', paused:'继续', ended:'重听', error:'重试'}[next];
      count.textContent = `${String(next === 'idle' ? 0 : index + 1).padStart(2,'0')} / ${String(lines.length).padStart(2,'0')}`;
      note.textContent = message || (next === 'idle' ? '轻点词句，从此处听' : '');
      for (let i = 0; i < lines.length; i++) {
        const selected = active && index === i;
        const line = poem.children[i];
        if (selected) line.setAttribute('aria-current','true');
        else line.removeAttribute('aria-current');
        const part = score.children[i];
        part.classList.toggle('ci-sounding', selected);
        part.classList.toggle('ci-heard', (active && i < index) || next === 'ended');
      }
    }

    function cancel() {
      clearTimeout(timer);
      clearTimeout(watchdog);
      betweenLines = false;
      // 先废弃引用：cancel 触发的旧回调不能续读下一句。
      if (current) {
        current = null;
        synth.cancel();
        if (synth.paused) synth.resume();
      }
    }
    function stop() {
      cancel();
      index = 0;
      display('idle');
    }
    function fail(message) {
      cancel();
      display('error', message);
    }
    function speak(i, attempt = 0) {
      cancel();
      index = i;
      if (!synth || !window.SpeechSynthesisUtterance) return fail('此浏览器不支持朗读，请换用系统浏览器。');
      if (document.getElementById('listen')?.disabled || document.getElementById('record')?.disabled)
        return fail('请先结束练习区的录音，再听词。');
      if (!voices.length) refreshVoices();
      if (!voices.length && synth.getVoices().length) return fail('未找到中文声音，请在系统中添加中文语音后重试。');
      const utterance = new SpeechSynthesisUtterance(lines[i]);
      current = utterance;
      const selected = voices[voice.selectedIndex];
      const online = Boolean(selected && !selected.localService);
      if (selected) utterance.voice = selected;
      utterance.lang = selected?.lang || 'zh-CN';
      utterance.rate = Number(rate.value);
      utterance.onstart = () => {
        if (current !== utterance) return;
        clearTimeout(watchdog);
        if (state !== 'paused') display('reading');
      };
      utterance.onerror = event => {
        if (current !== utterance) return;
        // Edge 在线自然音色首次连接常返回 synthesis-failed，稍候重试即可出声。
        if (online && attempt < 2 && /^(synthesis-failed|network)$/.test(event.error)) {
          current = null;
          clearTimeout(watchdog);
          display('waiting', '正在连接在线音色…');
          timer = setTimeout(() => speak(i, attempt + 1), 900);
          return;
        }
        fail(online ? '在线音色未能连接，请检查网络后重试，或换用本地音色。'
          : /voice|language/.test(event.error) ? '中文语音不可用，请更换音色或安装中文语音。' : '未能播放，请更换音色或重试。');
      };
      utterance.onend = () => {
        if (current !== utterance) return;
        current = null;
        clearTimeout(watchdog);
        if (state === 'paused') return;
        if (i === lines.length - 1) {
          display('ended', '一阕读罢');
          if (sequence) timer = setTimeout(turnPage, 1250);
        } else {
          const rest = /[。！？]$/.test(lines[i]) ? 440 : 180;
          betweenLines = true;
          timer = setTimeout(() => speak(i + 1), rest);
        }
      };
      display('waiting', online ? '正在连接在线音色…' : '');
      watchdog = setTimeout(() => fail(online ? '在线音色未响应，请检查网络后重试，或换用本地音色。' : '语音未响应，请检查中文语音设置后重试。'), online ? 9000 : 6500);
      try {
        if (synth.paused) synth.resume();
        synth.speak(utterance);
      } catch {
        fail('此设备未能启动朗读，请重试。');
      }
    }
    play.onclick = () => {
      if (state === 'reading' || state === 'waiting') {
        clearTimeout(timer);
        if (state === 'waiting') cancel();
        else if (current) synth.pause();
        display('paused');
      } else if (state === 'paused' && betweenLines) {
        speak(index + 1);
      } else if (state === 'paused' && current) {
        synth.resume();
        display('reading');
      } else {
        speak(state === 'ended' ? 0 : index);
      }
    };
    voice.onchange = rate.onchange = () => {
      if (state === 'reading' || state === 'waiting') speak(index);
      else if (state === 'paused' && current) cancel();
    };
    cycle.onclick = () => {
      sequence = !sequence;
      cycle.setAttribute('aria-pressed', String(sequence));
      if (!sequence && state === 'ended') clearTimeout(timer);
    };
    function load(text, autoplay) {
      lines = text;
      bar.inert = poem.inert = false;
      poem.replaceChildren(...lines.map((line, i) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = line;
        button.setAttribute('aria-label', `从此处朗读：${line}`);
        button.onclick = () => speak(i);
        return button;
      }));
      // 波形按每列字数分段，与实际播放进度一一对应。
      score.replaceChildren(...lines.map((line, i) => {
        const part = document.createElement('span');
        part.style.flexGrow = line.length;
        for (let k = 0; k < line.length; k++) {
          const tick = document.createElement('i');
          tick.style.height = `${24 + (line.charCodeAt(k) % 72)}%`;
          tick.style.animationDelay = `${-(i + k) * .18}s`;
          part.append(tick);
        }
        return part;
      }));
      index = 0;
      if (autoplay) speak(0);
      else display('idle');
    }
    return {load, stop, play, bar};
  };
})();
