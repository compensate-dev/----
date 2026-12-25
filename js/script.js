// 全站交互总入口：整体包在一个立即执行函数里，避免向全局暴露变量。
// 各功能块按需自检元素是否存在，同一份脚本可被所有页面共用而互不打扰。
// 全站音频过渡工具：背景音乐、封面序曲与终幕配乐共用
// fadeTo 负责音量缓动（播放/暂停/交接时不出现突兀的断点）；
// createLoopingPlayer 用两条同源音轨在循环交界处交叉淡化，让长曲反复播放也听不出接缝。
(() => {
  const fades = new WeakMap();
  const players = new WeakMap();
  const clamp = (value) => Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));

  const fadeTo = (element, target, duration = 900) => {
    if (!element) return Promise.resolve();
    const to = clamp(target);
    const running = fades.get(element);
    if (running) {
      window.clearInterval(running.timer);
      fades.delete(element);
      running.resolve();
    }
    const from = clamp(element.volume);
    if (!(duration > 0) || Math.abs(to - from) < 0.004) {
      element.volume = to;
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      const startedAt = performance.now();
      const timer = window.setInterval(() => {
        const progress = Math.min(1, (performance.now() - startedAt) / duration);
        const eased = progress * progress * (3 - 2 * progress); // smoothstep，起落更柔
        element.volume = from + (to - from) * eased;
        if (progress < 1) return;
        window.clearInterval(timer);
        fades.delete(element);
        element.volume = to;
        resolve();
      }, 40);
      // 用定时器而非 rAF：标签页切到后台时音量过渡也能走完，不会停在半途
      fades.set(element, { timer, resolve });
    });
  };

  const createLoopingPlayer = (primary, options = {}) => {
    if (!primary) return null;
    const crossfade = Math.max(0, Number(options.crossfade) || 0);
    const source = primary.currentSrc || primary.src;
    // 移动端（触屏粗指针）改用原生 loop：交叉淡化依赖「新建 Audio 元素后在无手势环境 play()」，
    // iOS / 安卓会拦截这种播放，备用轨起不来，一曲放完就彻底静音——这正是移动端音乐不连续的根因。
    // 桌面端浏览器允许非手势播放，仍保留交叉淡化以消除循环接缝。
    // 粗指针之外再兜一层 UA 判断：部分安卓 WebView 的 matchMedia 不可靠，
    // 双保险确保手机端一定走原生 loop
    const useNativeLoop = (typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches)
      || /iPhone|iPad|iPod|Android|Mobile/i.test(navigator.userAgent || "");
    if (useNativeLoop) {
      primary.loop = true;
      primary.setAttribute("loop", "");
    } else {
      primary.loop = false;
      primary.removeAttribute("loop");
    }

    let active = primary;
    let standby = null;
    let target = clamp(primary.volume);
    let playing = false;
    let switching = false;
    let generation = 0;
    const timeListeners = [];

    // 备用音轨按需创建：临近循环点才加载，避免每次进站都预载整段音轨
    const ensureStandby = () => {
      if (standby) return standby;
      standby = new Audio(source);
      standby.preload = "auto";
      standby.volume = 0;
      standby.addEventListener("timeupdate", handleTime);
      standby.addEventListener("ended", handleEnded);
      return standby;
    };

    const crossfadeLoop = () => {
      switching = true;
      const token = generation;
      const next = ensureStandby();
      next.pause();
      next.currentTime = 0;
      next.volume = 0;
      const commit = () => {
        fadeTo(next, target, crossfade * 1000);
        fadeTo(active, 0, crossfade * 1000).then(() => {
          if (token !== generation || !playing) {
            switching = false;
            next.pause();
            return;
          }
          const finished = active;
          active = next;
          standby = finished;
          finished.pause();
          finished.currentTime = 0;
          finished.volume = 0;
          active.volume = target;
          switching = false;
        });
      };
      const started = next.play();
      if (started && typeof started.then === "function") {
        started.then(commit).catch(() => {
          // 备用音轨被自动播放策略拦下时放弃换轨，让主音轨继续放，避免整页突然没声
          switching = false;
          next.pause();
          next.volume = 0;
        });
      } else {
        commit();
      }
    };

    function handleTime() {
      if (!playing) return;
      const element = active;
      timeListeners.forEach((callback) => callback(element));
      if (useNativeLoop) return; // 原生循环不需要提前交叉淡化
      if (switching || crossfade <= 0) return;
      const duration = element.duration;
      if (!Number.isFinite(duration) || duration < crossfade * 2.2) return;
      if (duration - element.currentTime <= crossfade) crossfadeLoop();
    }

    function handleEnded(event) {
      // 原生循环由浏览器续播，不会触发 ended；此处只服务桌面端兜底
      if (useNativeLoop) return;
      // 时长信息缺失导致没来得及交叉淡化时兜底：直接从下一段开头轻接上
      if (!playing || switching || event.target !== active) return;
      const next = ensureStandby();
      next.currentTime = 0;
      next.volume = 0;
      const started = next.play();
      if (started && typeof started.catch === "function") started.catch(() => {});
      fadeTo(next, target, 800);
      const finished = active;
      active = next;
      standby = finished;
      finished.volume = 0;
      active.volume = target;
    }

    primary.addEventListener("timeupdate", handleTime);
    primary.addEventListener("ended", handleEnded);

    const player = {
      play({ fade = 2400, restart = false } = {}) {
        if (playing && !active.paused) {
          if (!switching && active.volume < target) fadeTo(active, target, fade);
          return Promise.resolve();
        }
        generation += 1;
        playing = true;
        if (restart) active.currentTime = 0;
        active.volume = 0;
        const started = active.play();
        const ramp = () => {
          if (playing) fadeTo(active, target, fade);
        };
        if (started && typeof started.then === "function") {
          return started.then(ramp).catch((error) => {
            playing = false;
            throw error;
          });
        }
        ramp();
        return Promise.resolve();
      },
      pause({ fade = 900 } = {}) {
        generation += 1;
        const token = generation;
        playing = false;
        switching = false;
        const elements = [active, standby].filter(Boolean);
        return Promise.all(elements.map((element) => fadeTo(element, 0, fade))).then(() => {
          // 淡出途中若用户又点了开启（或再次暂停），交给最新一次操作收尾
          if (token !== generation) return;
          elements.forEach((element) => element.pause());
          active.volume = target;
          if (standby) standby.volume = 0;
        });
      },
      setVolume(value) {
        target = clamp(value);
        if (!playing) {
          active.volume = target;
          return;
        }
        if (!switching) fadeTo(active, target, 240);
      },
      seek(value) {
        if (active) active.currentTime = Math.max(0, value);
      },
      currentTime() {
        return active ? active.currentTime : 0;
      },
      isPlaying() {
        return playing;
      },
      onTime(callback) {
        timeListeners.push(callback);
      }
    };
    // 移动端切后台、锁屏或来电时，系统会暂停音频；回到页面若仍处于「应播放」状态就自动接上，
    // 避免用户切出去再回来时音乐已经停住、需要重新点开关
    const resumeIfNeeded = () => {
      if (!playing || !active.paused) return;
      const started = active.play();
      if (started && typeof started.catch === "function") started.catch(() => {});
    };
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") resumeIfNeeded();
    });
    window.addEventListener("pageshow", resumeIfNeeded);

    players.set(primary, player);
    return player;
  };

  // 离场淡出：交给播放器暂停，正在发声的那条音轨（含循环切换后的备用轨）都会淡出
  const fadeOut = (primary, duration = 400) => {
    const player = primary ? players.get(primary) : null;
    if (player) return player.pause({ fade: duration });
    return fadeTo(primary, 0, duration).then(() => primary?.pause());
  };

  window.liyuAudio = { fadeTo, fadeOut, clamp, createLoopingPlayer };
})();

(() => {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const narrative = document.body.classList.contains("narrative");
  // 只在帘外余音页取回位置，避免共用脚本在文创页提前消费这次性记录。
  if (document.querySelector(".concept-entry-btn")) {
    window.addEventListener("pageshow", () => {
      const savedScroll = sessionStorage.getItem("liyu-wanxiang-scroll");
      if (savedScroll === null) return;
      sessionStorage.removeItem("liyu-wanxiang-scroll");
      const y = Number(savedScroll);
      if (!Number.isFinite(y) || y <= 0) return;

      // 返回时视频和字体可能仍改变页面高度，短暂重试直到用户开始操作。
      const restore = () => window.scrollTo(0, y);
      const timers = [0, 250, 700, 1300].map((delay) => window.setTimeout(restore, delay));
      const stopRestore = () => {
        timers.forEach(window.clearTimeout);
        ["wheel", "touchstart", "pointerdown", "keydown"].forEach((eventName) => {
          window.removeEventListener(eventName, stopRestore);
        });
      };
      ["wheel", "touchstart", "pointerdown", "keydown"].forEach((eventName) => {
        window.addEventListener(eventName, stopRestore, { once: true, passive: true });
      });
    });
  }
  // 资源基址：script.js 位于 js/，会被根页面与 pages/ 子页共同引用；
  // 动态图片路径按脚本自身 URL 推导，避免相对页面 URL 在子页里解析失败（file:// 同样适用）
  const ASSET_IMAGE = new URL("../assets/image/", document.currentScript.src).href;
  // 点击互动可用的书法字条（assets/image 下的竖排透明字）
  const CLICK_GLYPHS = ["01", "02", "03", "04", "06", "08", "09", "11"];
  // 页面加载完成后闲时预载，避免首次点击时字条延迟出现（字条互动仅首页使用）
  if (document.body.classList.contains("home-page")) {
    window.addEventListener("load", () => {
      CLICK_GLYPHS.forEach((id) => { const img = new Image(); img.src = `${ASSET_IMAGE}calligraphy-added-${id}.png`; });
    });
  }

  document.addEventListener("click", (event) => {
    // AI 侍读与写作小笺属于浮层控件，不触发全站点击涟漪/墨晕，免得盖住小窗内容
    if (reducedMotion || event.target.closest("input, textarea, select, audio, video, .ai-guide-root, .ai-write-tools, .ai-write-result")) return;
    // 按钮本身反馈按压和选中状态，不让字条或涟漪遮住下一步操作。
    if (narrative && (!event.detail || event.target.closest("a, button, [role=button], dialog, .finale-stage, .media-deck, .timeline-narrative"))) return;
    const link = event.target.closest("a[href]");
    if (link) {
      const url = new URL(link.href, location.href);
      if (url.origin === location.origin && url.pathname.endsWith(".html")
        && (url.pathname !== location.pathname || url.search !== location.search)) return;
    }
    const ripple = document.createElement("span");
    ripple.className = "click-ripple";
    ripple.setAttribute("aria-hidden", "true");
    ripple.style.setProperty("--ripple-x", `${event.clientX}px`);
    ripple.style.setProperty("--ripple-y", `${event.clientY}px`);
    document.body.append(ripple);
    window.setTimeout(() => ripple.remove(), 1100);

    // 墨晕与书法字条仅属于首页叙事体验，其他页面保持原有点击反馈
    if (!document.body.classList.contains("home-page")) return;

    // 墨点晕染：一小团淡墨自落点散开，似笔落宣纸
    const ink = document.createElement("span");
    ink.className = "click-ink";
    ink.setAttribute("aria-hidden", "true");
    ink.style.setProperty("--ink-x", `${event.clientX}px`);
    ink.style.setProperty("--ink-y", `${event.clientY}px`);
    document.body.append(ink);
    window.setTimeout(() => ink.remove(), 1500);

    // 书法字条浮出：随机一列词中字自落点升起、缓缓散去
    const glyph = document.createElement("img");
    glyph.className = "click-glyph";
    glyph.src = `${ASSET_IMAGE}calligraphy-added-${CLICK_GLYPHS[Math.floor(Math.random() * CLICK_GLYPHS.length)]}.png`;
    glyph.alt = "";
    glyph.setAttribute("aria-hidden", "true");
    glyph.style.setProperty("--glyph-x", `${event.clientX}px`);
    glyph.style.setProperty("--glyph-y", `${event.clientY}px`);
    glyph.style.setProperty("--glyph-rot", `${(Math.random() * 10 - 5).toFixed(1)}deg`);
    glyph.style.setProperty("--glyph-drift", `${(Math.random() * 40 - 20).toFixed(0)}px`);
    document.body.append(glyph);
    window.setTimeout(() => glyph.remove(), 2200);
  });

  const menuButton = document.querySelector(".menu-toggle");
  const nav = document.querySelector(".main-nav");
  if (menuButton && nav) {
    // 移动端菜单：支持点外部/按 Esc/旋屏收起，并在展开时锁住正文滚动
    const isMobileNav = () => window.matchMedia("(max-width: 700px)").matches;
    const setMenu = (open) => {
      nav.classList.toggle("open", open);
      menuButton.setAttribute("aria-expanded", String(open));
      menuButton.setAttribute("aria-label", open ? "关闭导航" : "打开导航");
      if (narrative) menuButton.textContent = open ? "×" : "☰";
      // 只在窄屏锁滚动，桌面端菜单常驻不受影响
      if (isMobileNav()) document.body.style.overflow = open ? "hidden" : "";
    };
    menuButton.addEventListener("click", (event) => {
      event.stopPropagation(); // 阻止冒泡到 document，避免刚打开就被「点外部」逻辑关掉
      setMenu(!nav.classList.contains("open"));
    });
    // 点任一导航项后立即收起，避免跳转前菜单仍覆盖在页面上
    nav.addEventListener("click", (event) => {
      if (event.target.closest("a")) setMenu(false);
    });
    // 点菜单以外的区域收起（托盘/遮罩手感）
    document.addEventListener("pointerdown", (event) => {
      if (!nav.classList.contains("open")) return;
      if (nav.contains(event.target) || menuButton.contains(event.target)) return;
      setMenu(false);
    });
    // 键盘 Esc 收起
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && nav.classList.contains("open")) {
        setMenu(false);
        if (narrative) menuButton.focus({ preventScroll:true });
      }
    });
    // 旋屏/拉宽到桌面断点时收起并解除滚动锁
    window.addEventListener("resize", () => {
      if (!isMobileNav() && nav.classList.contains("open")) {
        setMenu(false);
        if (narrative) document.body.style.overflow = "";
      }
    });
  }

  const audio = document.querySelector(".background-audio");
  const introAudio = document.querySelector(".intro-audio");
  const soundButtons = document.querySelectorAll(".sound-toggle");
  const volumeSlider = document.querySelector(".volume-slider");
  if (narrative && volumeSlider) {
    const volume = volumeSlider.closest(".volume-control");
    const showLevel = () => {
      volume.dataset.level = `${Math.round(volumeSlider.valueAsNumber * 100)}%`;
      volumeSlider.setAttribute("aria-valuetext", volume.dataset.level);
      volumeSlider.style.setProperty("--level", volume.dataset.level);
    };
    volumeSlider.addEventListener("input", showLevel);
    window.requestAnimationFrame(showLevel);
    const icon = document.querySelector(".sound-icon");
    icon.setAttribute("aria-hidden","true");
    icon.innerHTML = "<i></i><i></i><i></i><i></i>";
  }
  let audioEnabled = sessionStorage.getItem("liyu-audio-enabled") !== "false";
  // 封面入场尚未完成时，背景音乐不自动播放，等待音频一（intro-audio）结束后接续
  const coverIntroPending = Boolean(document.querySelector(".book-opening")) && sessionStorage.getItem("liyu-home-intro-completed-v2") !== "true";
  // 跨页续播：同时记录播放位置与写入时刻，新页面按离开的时长补上进度，听感上音乐没有停过
  const audioTimeKey = "liyu-audio-time";
  const audioStampKey = "liyu-audio-time-at";
  const saveAudioPosition = (time) => {
    if (!Number.isFinite(time)) return;
    if (time > 0) sessionStorage.setItem(audioTimeKey, String(time));
    sessionStorage.setItem(audioStampKey, String(Date.now()));
  };
  const readResumePosition = (duration = 0) => {
    const saved = Number(sessionStorage.getItem(audioTimeKey) || 0);
    if (!(saved > 0)) return 0;
    const stamp = Number(sessionStorage.getItem(audioStampKey) || 0);
    let position = saved + (stamp > 0 ? Math.max(0, Date.now() - stamp) / 1000 : 0);
    if (Number.isFinite(duration) && duration > 0) {
      position %= duration;
      // 别正好落在循环交叉淡化的尾巴上，否则一进页面就触发换轨，容易出现哑音
      if (position > duration - 4) position -= duration - 4;
      if (position < 0) position = 0;
    }
    return position;
  };
  const updateSoundControls = (playing, message) => {
    soundButtons.forEach((button) => {
      button.setAttribute("aria-pressed", String(playing));
      button.setAttribute("aria-label", playing ? "关闭背景音乐" : "开启背景音乐");
      const status = button.querySelector(".sound-status");
      if (status) status.textContent = message || (playing ? "音乐开启" : "开启音乐");
    });
  };
  // 背景音乐默认音量（0.6，可在音量条上自行调节）
  const musicVolume = () => Number(volumeSlider?.value ?? 0.6);
  // 背景音乐交由脚本接管：进站淡入、暂停淡出、循环交界交叉淡化
  const music = audio ? window.liyuAudio.createLoopingPlayer(audio, { crossfade: 3.2 }) : null;
  const startBackgroundMusic = () => {
    if (!music || !audioEnabled) return;
    music.play({ fade: 2600 }).then(() => {
      if (!narrative || music.isPlaying()) updateSoundControls(true);
    }).catch(() => {
      updateSoundControls(false, "点击开启");
    });
  };
  if (music) {
    // 关掉浏览器原生自动播放，统一从 0 音量淡入，避免一进页面就骤然出声
    audio.autoplay = false;
    audio.removeAttribute("autoplay");
    // preload="none" 时 loadedmetadata 一直不触发，续播逻辑等不到；
    // 只预取元数据，不去整首下载，避免翻页时被大文件拖成白屏
    audio.preload = "metadata";
    const savedVolume = sessionStorage.getItem("liyu-audio-volume");
    if (volumeSlider && savedVolume !== null) volumeSlider.value = savedVolume;
    music.setVolume(musicVolume());
    audio.muted = false;
    updateSoundControls(false, audioEnabled ? "点击开启" : "音乐关闭");
    audio.addEventListener("error", () => {
      updateSoundControls(false, "音频加载失败");
    });
    if (volumeSlider) {
      volumeSlider.addEventListener("input", () => {
        const value = Number(volumeSlider.value);
        music.setVolume(value);
        if (introAudio && !introAudio.paused) window.liyuAudio.fadeTo(introAudio, introVolume(value), 240);
        sessionStorage.setItem("liyu-audio-volume", volumeSlider.value);
      });
    }
    const restoreAudioPosition = () => {
      const resumeAt = readResumePosition(Number.isFinite(audio.duration) ? audio.duration : 0);
      if (!(resumeAt > 0)) {
        if (audioEnabled && !coverIntroPending) startBackgroundMusic();
        return;
      }
      // 元数据刚到位时，AAC 还没有可跳转区间，seek 常常被落回 0；
      // 数据可播后再校正一次，确保真的从上次的位置接上
      const seekToResume = () => {
        if (Math.abs(audio.currentTime - resumeAt) > 0.5) music.seek(resumeAt);
      };
      seekToResume();
      if (audioEnabled && !coverIntroPending) startBackgroundMusic();
      if (audio.readyState < 3) audio.addEventListener("canplay", seekToResume, { once: true });
      audio.addEventListener("playing", seekToResume, { once: true });
    };
    if (audio.readyState >= 1) restoreAudioPosition();
    else audio.addEventListener("loadedmetadata", restoreAudioPosition, { once: true });
    music.onTime((element) => {
      saveAudioPosition(element.currentTime);
    });
    window.addEventListener("pagehide", () => {
      // 播放中记的是实时位置；已暂停时记的是暂停位置（时间戳刷新，回来不会凭空跳进度）
      saveAudioPosition(music.currentTime());
    });
    soundButtons.forEach((button) => {
      button.addEventListener("click", () => {
        audioEnabled = !music.isPlaying();
        sessionStorage.setItem("liyu-audio-enabled", String(audioEnabled));
        if (audioEnabled) {
          startBackgroundMusic();
        } else if (narrative) {
          updateSoundControls(false, "音乐关闭");
          music.pause({ fade: 380 });
        } else {
          music.pause({ fade: 900 }).then(() => updateSoundControls(false));
        }
      });
    });
    // 自动播放被拦截时，等用户手势再补播；不注销监听，避免首次手势正好被拦在门外
    document.addEventListener("pointerdown", (event) => {
      if (audioEnabled && !coverIntroPending && !music.isPlaying() && !event.target.closest(".sound-toggle") && !event.target.closest(".book-opening")) startBackgroundMusic();
    });
    document.addEventListener("keydown", (event) => {
      if (audioEnabled && !coverIntroPending && !music.isPlaying() && !event.target.closest("input, textarea, button, a")) startBackgroundMusic();
    });
    // 有些环境里新页面的首屏视频起播会抢占音频会话，把背景音乐顶停；
    // 只要不是用户主动关音乐、也不是正在翻页，就把它接回来
    audio.addEventListener("pause", () => {
      if (!audioEnabled || coverIntroPending) return;
      if (document.visibilityState !== "visible") return;
      if (document.documentElement.classList.contains("page-transitioning")) return;
      window.setTimeout(() => {
        if (!audioEnabled || music.isPlaying()) return;
        if (document.documentElement.classList.contains("page-transitioning")) return;
        startBackgroundMusic();
      }, 600);
    });
    // 首屏视频按需加载：进入视口才开始缓冲播放，离开即暂停，避免整页常驻解码缓冲
    document.querySelectorAll(".life-hero-video, .wanxiang-hero-video").forEach((video) => {
      if (reducedMotion) return;
      video.addEventListener("play", () => {
        if (audioEnabled && !coverIntroPending && !music.isPlaying()) startBackgroundMusic();
      });
      const hero = video.closest(".subhero");
      let inView = !("IntersectionObserver" in window);
      const syncVideo = () => {
        if (document.hidden || !inView || hero.inert) video.pause();
        else if (video.paused) video.play().catch(() => {});
      };
      // 在后台打开或浏览器拦截自动播放时，回到页面、首次交互均可恢复。
      document.addEventListener("visibilitychange", syncVideo);
      document.addEventListener("pointerdown", syncVideo, { once: true });
      hero.addEventListener("chapter:cover", syncVideo);
      if (inView) return syncVideo();
      const io = new IntersectionObserver((entries) => {
        inView = entries[entries.length - 1].intersectionRatio >= 0.12;
        syncVideo();
      }, { threshold: 0.12 });
      io.observe(video);
    });
    // 入场自动播放偶发被拦时补一次，避免新页面一片安静
    window.setTimeout(() => {
      if (audioEnabled && !coverIntroPending && !music.isPlaying()) startBackgroundMusic();
    }, 1200);
  }
  // 音频一：封面点击后淡入，结束前与背景音乐交叉淡化接续
  const introVolume = (volume = musicVolume()) => Math.min(1, volume * 1.4);
  let introPlaying = false;
  let introHandingOff = false;
  const startIntroAudio = () => {
    if (!introAudio) {
      startBackgroundMusic();
      return;
    }
    introPlaying = true;
    introAudio.volume = 0;
    const fadeIntroIn = () => window.liyuAudio.fadeTo(introAudio, introVolume(), 1400);
    try {
      const playPromise = introAudio.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.then(fadeIntroIn).catch(() => {
          introPlaying = false;
          startBackgroundMusic();
        });
      } else {
        fadeIntroIn();
      }
    } catch (error) {
      introPlaying = false;
      startBackgroundMusic();
    }
  };
  if (introAudio && !introAudio.dataset.introBound) {
    introAudio.dataset.introBound = "1";
    introAudio.addEventListener("timeupdate", () => {
      if (!introPlaying || introHandingOff) return;
      const remaining = introAudio.duration - introAudio.currentTime;
      if (!Number.isFinite(remaining) || remaining > 2.6) return;
      introHandingOff = true;
      introPlaying = false;
      // 序曲尾音淡出，背景音乐同时从零淡入，两段声音交叠而不留空拍
      window.liyuAudio.fadeTo(introAudio, 0, remaining * 1000 + 200);
      startBackgroundMusic();
    });
    introAudio.addEventListener("ended", () => {
      introPlaying = false;
      if (!introHandingOff) startBackgroundMusic();
    });
  }

  // 首页 hero 云雾：脱离首屏裁剪，以半速慢移越过边界，飘入第二部分（他把无常，写成了永恒）后消散
  (() => {
    const stage = document.querySelector(".cloud-stage");
    const hero = document.querySelector(".hero");
    const intro = document.querySelector(".intro");
    if (!stage || !hero) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let ticking = false;
    const measure = () => {
      stage.style.setProperty("--hero-h", `${hero.offsetHeight}px`);
    };
    const updateClouds = () => {
      ticking = false;
      const heroH = hero.offsetHeight;
      const introH = intro ? intro.offsetHeight : 0;
      const scroll = Math.min(heroH + introH, Math.max(0, -hero.getBoundingClientRect().top));
      if (reduce) {
        // 降级：云雾静止在首屏底部，随页面文档正常滚走，不做慢移与消散
        stage.style.setProperty("--cloud-ty", "0px");
        stage.style.setProperty("--cloud-tx", "0px");
        stage.style.setProperty("--cloud-fade", "0");
        return;
      }
      // 纵向：只以页面一半的速度上升，视觉上云雾滞留并飘入第二部分
      const ty = scroll * 0.5;
      // 消散区间：首屏滚过 62% 开始变淡，进入 intro 后散尽（窄屏区间更长）
      const fadeStart = heroH * 0.62;
      const fadeEnd = heroH + introH * (window.innerWidth <= 700 ? 0.55 : 0.42);
      const fadeRaw = Math.min(1, Math.max(0, (scroll - fadeStart) / Math.max(1, fadeEnd - fadeStart)));
      const fade = fadeRaw * fadeRaw * (3 - 2 * fadeRaw); // smoothstep
      // 行进中持续向两侧外飘，消散时再散开一些
      const travel = Math.min(1, scroll / heroH);
      const tx = travel * 34 + fade * 30;
      stage.style.setProperty("--cloud-ty", `${ty.toFixed(1)}px`);
      stage.style.setProperty("--cloud-tx", `${tx.toFixed(1)}px`);
      stage.style.setProperty("--cloud-fade", fade.toFixed(3));
    };
    const requestUpdate = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(updateClouds);
    };
    window.addEventListener("scroll", requestUpdate, { passive: true });
    window.addEventListener("resize", () => { measure(); requestUpdate(); });
    measure();
    updateClouds();
  })();

  // 内页首屏「故事画」式钉合：首屏吸顶期间，下一区块从视口底上浮到顶的过程记为 0→1，
  // 写入 --hero-p 驱动视频慢推与标题褪色；reduced-motion 下不启用（CSS 自动恢复静态）
  (() => {
    const stages = Array.from(document.querySelectorAll(".subhero-stage"));
    if (!stages.length) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let ticking = false;
    const updateStages = () => {
      ticking = false;
      const vh = window.innerHeight || 1;
      stages.forEach((stage) => {
        const hero = stage.querySelector(".subhero");
        const cover = hero?.nextElementSibling;
        if (!hero || !cover) return;
        const top = cover.getBoundingClientRect().top;
        const p = Math.min(1, Math.max(0, 1 - top / vh));
        hero.style.setProperty("--hero-p", p.toFixed(4));
        // sticky 画面被下一节挡住时仍会被观察器判为可见。
        if (narrative && hero.inert !== (p > .54)) {
          hero.inert = p > .54;
          hero.dispatchEvent(new Event("chapter:cover"));
        }
      });
    };
    const requestUpdate = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(updateStages);
    };
    window.addEventListener("scroll", requestUpdate, { passive: true });
    window.addEventListener("resize", requestUpdate);
    updateStages();
  })();

  document.querySelectorAll(".chapter-entries a").forEach(link => {
    link.addEventListener("click", event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = document.querySelector(link.hash);
      if (!target) return;
      event.preventDefault();
      const tab = target.querySelector('[role="tab"][aria-selected="true"]');
      // 再次下探时保留已选年份，书影和记忆可以独立分享。
      history.replaceState(history.state, "", tab ? `#${tab.getAttribute("aria-controls")}` : link.hash);
      if (!tab) target.tabIndex = -1;
      (tab || target).focus({ preventScroll: true });
      target.scrollIntoView({ behavior: reducedMotion ? "instant" : "smooth" });
    });
  });

  // 书影流转区滚动视差：按区块进出视口进度写 --glide-p（0=刚进，1=将出），
  // 驱动巨字「影」/轮播/标题三层差速漂移；reduced-motion 不启用，CSS 走静态默认值
  (() => {
    const zone = document.querySelector(".screen-world");
    if (!zone) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const rect = zone.getBoundingClientRect();
      const vh = window.innerHeight || 1;
      const p = Math.min(1, Math.max(0, (vh - rect.top) / (vh + rect.height)));
      zone.style.setProperty("--glide-p", p.toFixed(4));
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    update();
  })();

  // 两山开合：按卷首词牌卡与帘外余音记忆卡进出视口的进度
  // 各自写 --part-p（0=刚进，1=将出），驱动山影向两侧退开、渐隐消散；
  // reduced-motion 不启用，山影保持静态
  (() => {
    const zones = Array.from(document.querySelectorAll(".feature-section, .memory-section"));
    if (!zones.length) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    document.documentElement.classList.add("part-js");
    if (window.matchMedia("(pointer: fine)").matches) {
      let pRaf = 0, gx = 0, gy = 0;
      const writeG = () => {
        pRaf = 0;
        document.documentElement.style.setProperty("--part-px", gx.toFixed(3));
        document.documentElement.style.setProperty("--part-py", gy.toFixed(3));
      };
      window.addEventListener("pointermove", (event) => {
        gx = (event.clientX / window.innerWidth) * 2 - 1;
        gy = (event.clientY / window.innerHeight) * 2 - 1;
        if (!pRaf) pRaf = requestAnimationFrame(writeG);
      }, { passive: true });
    }
    let raf = 0;
    const update = () => {
      raf = 0;
      const vh = window.innerHeight || 1;
      for (const zone of zones) {
        const rect = zone.getBoundingClientRect();
        const p = Math.min(1, Math.max(0, (vh - rect.top) / (vh + rect.height)));
        zone.style.setProperty("--part-p", p.toFixed(4));
      }
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    update();
  })();

  const bookOpening = document.querySelector(".book-opening");
  const bookOpenButton = document.querySelector(".book-open-button");
  const calligraphySequence = document.querySelector(".calligraphy-sequence");
  if (bookOpening && bookOpenButton && calligraphySequence) {
    const introStorageKey = "liyu-home-intro-completed-v2";
    const calligraphyBackground = calligraphySequence.querySelector(".calligraphy-background");
    const inkInterlude = document.querySelector(".ink-interlude");
    const arrivalInterlude = document.querySelector(".arrival-interlude");
    const inkCanvas = inkInterlude?.querySelector(".ink-canvas");
    const inkContext = inkCanvas?.getContext("2d");
    // 原手迹 flight-07、flight-03 裁成 4 × 3 字帖；读到「了」稍停，再续左行。
    const prepareCalligraphy = () => {
      // 借翻开书封的半秒预载原片，跳过序章时不请求视频。
      if (calligraphyBackground) {
        calligraphyBackground.preload = "auto";
        calligraphyBackground.load();
      }
      const atlas = new Image();
      atlas.src = `${ASSET_IMAGE}story-yumeiren.png`;
      const beats = [120, 420, 650, 900, 1230, 1440, 1690, 2220, 2490, 2760, 2980, 3270];
      let index = 0;
      calligraphySequence.querySelectorAll(".calligraphy-line").forEach((line) => {
        const glyphs = Array.from(line.textContent.trim(), (character) => {
          const glyph = document.createElement("span");
          glyph.textContent = character;
          glyph.style.setProperty("--beat", `${beats[index]}ms`);
          glyph.style.backgroundPosition = `${index % 4 * 100 / 3}% ${Math.floor(index / 4) * 50}%`;
          index++;
          return glyph;
        });
        line.replaceChildren(...glyphs);
      });
      // 加载慢或图片不可用时仍以本地书法字体起笔，不阻塞翻书。
      atlas.decode().then(() => {
        if (!calligraphySequence.classList.contains("is-active")) {
          calligraphySequence.style.setProperty("--manuscript", `url("${atlas.src}")`);
          calligraphySequence.classList.add("has-manuscript");
        }
      }).catch(() => {});
    };
    const startInkAnimation = () => {
      if (!inkCanvas || !inkContext) throw new Error("The ink interlude canvas is unavailable.");
      const context = inkContext;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      let width = 0;
      let height = 0;
      let frameId = 0;
      let previousFrame = 0;
      let time = 0;
      const mouse = { x: -9999, y: -9999 };
      const particleCount = window.innerWidth < 700 ? 42 : 90;
      const strokeCount = window.innerWidth < 700 ? 12 : 28;
      const random = (min, max) => min + Math.random() * (max - min);
      const resize = () => {
        width = window.innerWidth;
        height = window.innerHeight;
        inkCanvas.width = Math.round(width * dpr);
        inkCanvas.height = Math.round(height * dpr);
        context.setTransform(dpr, 0, 0, dpr, 0, 0);
      };
      const noise = (x, y, t) => (
        Math.sin(x * 0.003 + t * 0.4)
        + Math.cos(y * 0.0035 - t * 0.3)
        + Math.sin((x + y) * 0.002 + t * 0.15)
      ) / 3;
      const makeParticle = (initial = false) => {
        const maxLife = random(300, 900);
        return {
          x: Math.random() * width,
          y: initial ? Math.random() * height : height + Math.random() * 120,
          radius: random(30, 90),
          baseAlpha: random(0.025, 0.08),
          alpha: 0,
          life: initial ? Math.random() * maxLife : 0,
          maxLife,
          vx: 0,
          vy: random(-0.33, -0.08),
          hue: random(185, 215),
          saturation: random(3, 10),
          lightness: random(42, 62)
        };
      };
      const makeStroke = () => ({
        x: Math.random() * width,
        y: random(height * 0.2, height * 0.8),
        width: random(60, 200),
        height: random(10, 50),
        alpha: random(0.025, 0.065),
        vx: random(-0.075, 0.075),
        vy: random(-0.04, 0.04),
        rotation: Math.random() * Math.PI * 2,
        rotationSpeed: random(-0.001, 0.001),
        life: Math.random() * 1000,
        maxLife: random(400, 1200),
        currentAlpha: 0
      });
      resize();
      let particles = Array.from({ length: particleCount }, () => makeParticle(true));
      let strokes = Array.from({ length: strokeCount }, makeStroke);
      const onResize = () => {
        resize();
        particles = Array.from({ length: particleCount }, () => makeParticle(true));
        strokes = Array.from({ length: strokeCount }, makeStroke);
      };
      const onPointerMove = (event) => {
        mouse.x = event.clientX;
        mouse.y = event.clientY;
      };
      const drawParticle = (particle) => {
        if (particle.alpha <= 0.005) return;
        const gradient = context.createRadialGradient(
          particle.x, particle.y, 0,
          particle.x, particle.y, particle.radius
        );
        gradient.addColorStop(0, `hsla(${particle.hue}, ${particle.saturation}%, ${particle.lightness}%, ${particle.alpha})`);
        gradient.addColorStop(1, `hsla(${particle.hue}, ${particle.saturation}%, ${particle.lightness}%, 0)`);
        context.globalCompositeOperation = "screen";
        context.fillStyle = gradient;
        context.beginPath();
        context.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
        context.fill();
      };
      const drawStroke = (stroke) => {
        if (stroke.currentAlpha < 0.005) return;
        context.save();
        context.translate(stroke.x, stroke.y);
        context.rotate(stroke.rotation);
        context.globalCompositeOperation = "screen";
        const gradient = context.createRadialGradient(0, 0, 0, 0, 0, stroke.width / 2);
        gradient.addColorStop(0, `rgba(115, 127, 132, ${stroke.currentAlpha})`);
        gradient.addColorStop(0.5, `rgba(87, 100, 108, ${stroke.currentAlpha * 0.6})`);
        gradient.addColorStop(1, "rgba(70, 80, 88, 0)");
        context.fillStyle = gradient;
        context.beginPath();
        context.ellipse(0, 0, stroke.width / 2, stroke.height / 2, 0, 0, Math.PI * 2);
        context.fill();
        context.restore();
      };
      const render = (now) => {
        const frameScale = previousFrame ? Math.min((now - previousFrame) / 16.67, 2) : 1;
        previousFrame = now;
        time += 0.01 * frameScale;
        context.globalCompositeOperation = "destination-out";
        context.fillStyle = "rgba(0, 0, 0, 0.12)";
        context.fillRect(0, 0, width, height);
        for (const particle of particles) {
          particle.life += frameScale;
          const field = noise(particle.x, particle.y, time);
          particle.vx += field * 0.02 * frameScale;
          particle.vy += Math.sin(time * 0.4 + particle.x * 0.01) * 0.005 * frameScale;
          particle.vx *= Math.pow(0.98, frameScale);
          particle.vy *= Math.pow(0.99, frameScale);
          const dx = particle.x - mouse.x;
          const dy = particle.y - mouse.y;
          const distance = Math.hypot(dx, dy);
          if (distance < 160 && distance > 0) {
            const force = (160 - distance) / 160 * frameScale * 0.18;
            particle.vx += dx / distance * force;
            particle.vy += dy / distance * force;
          }
          particle.x += particle.vx * frameScale;
          particle.y += particle.vy * frameScale;
          particle.alpha = particle.baseAlpha * Math.sin(Math.PI * particle.life / particle.maxLife);
          if (particle.life > particle.maxLife || particle.y < -particle.radius * 2) {
            Object.assign(particle, makeParticle());
          }
          drawParticle(particle);
        }
        for (const stroke of strokes) {
          stroke.life += frameScale;
          const field = noise(stroke.x, stroke.y, time * 0.7);
          stroke.vx += field * 0.008 * frameScale;
          stroke.vy += Math.cos(time * 0.3 + stroke.y * 0.005) * 0.004 * frameScale;
          stroke.vx *= Math.pow(0.99, frameScale);
          stroke.vy *= Math.pow(0.99, frameScale);
          stroke.x += stroke.vx * frameScale;
          stroke.y += stroke.vy * frameScale;
          stroke.rotation += stroke.rotationSpeed * frameScale;
          stroke.currentAlpha = stroke.alpha * Math.sin(Math.PI * stroke.life / stroke.maxLife);
          if (stroke.life > stroke.maxLife) Object.assign(stroke, makeStroke());
          drawStroke(stroke);
        }
        frameId = window.requestAnimationFrame(render);
      };
      window.addEventListener("resize", onResize);
      window.addEventListener("pointermove", onPointerMove, { passive: true });
      frameId = window.requestAnimationFrame(render);
      return () => {
        window.cancelAnimationFrame(frameId);
        window.removeEventListener("resize", onResize);
        window.removeEventListener("pointermove", onPointerMove);
      };
    };
    const previewUmbrella = location.hash === "#umbrella";
    const showArrivalInterlude = async () => {
      try {
        document.body.classList.add("arrival-lock");
        arrivalInterlude.removeAttribute("aria-hidden");
        arrivalInterlude.inert = false;
        arrivalInterlude.classList.add("is-visible");
        await window.playUmbrellaGuide(arrivalInterlude, reducedMotion);
      } catch (error) {
        console.error("伞下流年未能播放", error);
      } finally {
        if (previewUmbrella) history.replaceState(history.state, "", location.pathname + location.search);
        document.body.classList.remove("arrival-lock");
        arrivalInterlude?.remove();
        revealHome();
        document.getElementById("main-content")?.focus({ preventScroll: true });
      }
    };
    const runCalligraphySequence = async () => {
      const wait = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));
      // 按原片长度落款，播放受限时也能按时进入墨迹插页。
      calligraphySequence.classList.add("is-active");
      calligraphyBackground?.play().catch(() => {});
      await wait(5550);
      const stopInkAnimation = startInkAnimation();
      inkInterlude.classList.add("is-visible");
      await wait(650);
      calligraphyBackground?.pause();
      calligraphySequence.remove();
      await wait(2750);
      stopInkAnimation();
      // 用导引的绢面盖住墨迹，再撤掉底层，避免中途露出正文底色。
      const guide = showArrivalInterlude();
      await wait(650);
      inkInterlude.remove();
      await guide;
    };
    let homeRevealPromise;
    const revealHome = () => {
      if (homeRevealPromise) return homeRevealPromise;
      sessionStorage.setItem(introStorageKey, "true");
      calligraphySequence.classList.add("is-revealing");
      document.body.classList.add("book-opened");
      document.querySelectorAll("header[inert], main[inert], footer[inert], audio[inert]").forEach((element) => element.removeAttribute("inert"));
      homeRevealPromise = new Promise((resolve) => {
        window.setTimeout(() => {
          calligraphyBackground?.pause();
          calligraphySequence.remove();
          inkInterlude?.remove();
          bookOpening.remove();
          resolve();
        }, reducedMotion ? 0 : 1500);
      });
      return homeRevealPromise;
    };
    if (previewUmbrella) {
      bookOpening.remove();
      calligraphySequence.remove();
      inkInterlude?.remove();
      showArrivalInterlude();
    } else if (sessionStorage.getItem(introStorageKey) === "true") {
      if (document.documentElement.dataset.passage) document.body.classList.add("book-return");
      document.body.classList.add("book-opened");
      bookOpening.remove();
      calligraphySequence.remove();
      inkInterlude?.remove();
      arrivalInterlude?.remove();
      document.querySelectorAll("header[inert], main[inert], footer[inert], audio[inert]").forEach((element) => element.removeAttribute("inert"));
      document.querySelector(".hero-actions a")?.focus({ preventScroll: true });
    } else {
      bookOpenButton.addEventListener("click", () => {
        bookOpenButton.disabled = true;
        startIntroAudio();
        if (reducedMotion) {
          bookOpening.remove();
          showArrivalInterlude();
          return;
        }
        prepareCalligraphy();
        bookOpening.classList.add("is-opening");
        window.setTimeout(async () => {
          try {
            bookOpening.classList.add("is-leaving");
            window.setTimeout(() => bookOpening.remove(), 400);
            await runCalligraphySequence();
          } catch (error) {
            console.error("The calligraphy intro could not be completed.", error);
            inkInterlude?.remove();
            arrivalInterlude?.remove();
            revealHome().then(() => {
              document.querySelector(".hero-actions a")?.focus({ preventScroll: true });
            });
          }
        }, 500);
      });
    }
  }

  let activePageRipple = null;
  const startPageRipple = (origin = {}) => {
    if (reducedMotion) return { ready: Promise.resolve(), finish: () => {} };
    document.querySelectorAll(".page-ripple").forEach((ripple) => ripple.remove());
    const ripple = document.createElement("div");
    ripple.className = "page-ripple";
    ripple.setAttribute("aria-hidden", "true");
    ripple.style.setProperty("--ripple-x", `${origin.x ?? window.innerWidth / 2}px`);
    ripple.style.setProperty("--ripple-y", `${origin.y ?? window.innerHeight / 2}px`);
    document.body.append(ripple);
    document.documentElement.classList.add("page-transitioning");
    activePageRipple = ripple;
    return {
      ready: new Promise((resolve) => window.setTimeout(resolve, 240)),
      finish: () => {
        if (activePageRipple !== ripple) {
          ripple.remove();
          return;
        }
        activePageRipple = null;
        document.documentElement.classList.remove("page-transitioning");
        window.setTimeout(() => ripple.remove(), 850);
      }
    };
  };
  {
    const savedOrigin = sessionStorage.getItem("liyu-page-ripple-origin");
    if (savedOrigin) {
      sessionStorage.removeItem("liyu-page-ripple-origin");
      const [x, y] = savedOrigin.split(",").map(Number);
      const ripple = startPageRipple({
        x: Number.isFinite(x) ? x : window.innerWidth / 2,
        y: Number.isFinite(y) ? y : window.innerHeight / 2
      });
      // 新页面只保留水波，立即解除正文的“半白”过渡态，避免落地瞬间像白屏
      document.documentElement.classList.remove("page-transitioning");
      window.setTimeout(ripple.finish, 240);
    }
  }
  // 整页跳转前先让声音淡出，避免旧页音乐被瞬间掐断；新页面从续播位置再淡入
  const fadeSiteAudioBeforeExit = (duration = 340) => {
    document.querySelectorAll(".background-audio, .finale-audio").forEach((element) => {
      window.liyuAudio.fadeOut(element, duration);
    });
  };
  const finaleAudioPositionKey = "liyu-finale-theme-time";
  const finaleAudioTransferKey = "liyu-finale-theme-transfer";
  const isFinaleAudioPage = (pathname) => /\/(?:finale|jianyu)\.html$/.test(pathname);
  // 站内翻页一律整页加载（水波动效照旧，只是不再就地替换 <main>）。
  // 之前那版只换 main：新页面的脚本不会重新执行，首页的滚轮接管会一直留在 body 上
  // （子页滚不动、却出现首页换幕效果），页头的相对链接也还按旧目录解析（子页再点就 404）。
  let leaving = false;
  const goWithRipple = (url, origin) => {
    if (leaving) return;
    leaving = narrative;
    if (!narrative || (!reducedMotion && /\/(?:story|life|wanxiang|finale|jianyu|map)\.html$/.test(url.pathname))) {
      sessionStorage.setItem("liyu-page-ripple-origin", `${origin.x},${origin.y}`);
    }
    startPageRipple(origin);
    if (document.querySelector(".finale-audio") && isFinaleAudioPage(url.pathname)) {
      sessionStorage.setItem(finaleAudioTransferKey, "1");
    } else {
      sessionStorage.removeItem(finaleAudioTransferKey);
    }
    const delay = narrative ? (reducedMotion ? 0 : 220) : (reducedMotion ? 340 : 520);
    fadeSiteAudioBeforeExit(Math.min(340, delay));
    window.setTimeout(() => location.assign(url.href), delay);
    // 兜底：万一下载/跳转被拖住或拦下，别让旧页一直停在正文被压白的过渡态
    window.setTimeout(() => {
      leaving = false;
      document.documentElement.classList.remove("page-transitioning");
    }, delay + 1500);
  };
  document.addEventListener("click", (event) => {
    const link = event.target.closest("a[href]");
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (link.target && link.target !== "_self" || link.hasAttribute("download")) return;
    const url = new URL(link.href, location.href);
    if (url.origin !== location.origin || !url.pathname.endsWith(".html")) return;
    if (url.pathname === location.pathname && url.search === location.search) return;
    event.preventDefault();
    if (narrative && !event.detail) {
      const rect = link.getBoundingClientRect();
      goWithRipple(url, { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
    } else {
      goWithRipple(url, { x: event.clientX, y: event.clientY });
    }
  });
  window.addEventListener("pageshow", event => {
    if (!narrative || !event.persisted) return;
    leaving = false;
    activePageRipple?.remove();
    activePageRipple = null;
    document.documentElement.classList.remove("page-transitioning");
    if (music && sessionStorage.getItem("liyu-audio-enabled") !== "false" && !coverIntroPending) startBackgroundMusic();
  });
  // 后退/前进同样整页重载，避免沿用上一页替换过的 DOM 与旧监听
  window.addEventListener("popstate", () => {
    if (narrative) return;
    if (document.querySelector(".finale-audio") && isFinaleAudioPage(location.pathname)) {
      sessionStorage.setItem(finaleAudioTransferKey, "1");
    } else {
      sessionStorage.removeItem(finaleAudioTransferKey);
    }
    if (location.protocol !== "file:" && location.pathname.endsWith(".html")) location.reload();
  });

  const initializeTimeline = () => {
    const root = document.querySelector(".timeline-narrative");
    if (!root) return;
    const rail = root.querySelector(".timeline-years");
    const pager = root.querySelector(".timeline-pager");
    const items = [...root.querySelectorAll(".timeline-item")];
    const paintings = root.querySelectorAll(".timeline-scene-bg");
    const paintingRead = root.querySelector(".painting-read");
    const count = root.querySelector(".timeline-count");
    let current = -1;

    const tabs = items.map((item, index) => {
      const tab = document.createElement("button");
      tab.type = "button";
      tab.id = `tab-${item.id}`;
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-controls", item.id);
      item.setAttribute("role", "tabpanel");
      item.setAttribute("aria-labelledby", tab.id);
      const eventName = document.createElement("span");
      eventName.textContent = item.querySelector(".timeline-label").textContent.split("·").pop().trim();
      tab.title = item.querySelector("h2").textContent;
      tab.append(item.querySelector(".timeline-year").textContent, eventName);
      tab.addEventListener("click", () => select(index));
      rail.append(tab);
      return tab;
    });
    function select(index, updateAddress = true) {
      if (!items[index] || current === index) return;
      root.dataset.direction = index < current ? "back" : "forward";
      current = index;
      const active = items[index];
      items.forEach((item, i) => {
        item.hidden = i !== index;
        item.classList.toggle("is-active", i === index);
        tabs[i].tabIndex = i === index ? 0 : -1;
        tabs[i].setAttribute("aria-selected", String(i === index));
      });
      // 七夕绝唱与北邙归葬同在 978 年，沿用各自的插图与深链接。
      const key = active.dataset.sceneKey || active.querySelector(".timeline-year").textContent;
      paintings.forEach(bg => bg.classList.toggle("is-active", bg.dataset.year === key));
      paintingRead.setAttribute("aria-label", `看画读故事：${tabs[index].title}`);
      count.textContent = `${String(index + 1).padStart(2, "0")} / ${items.length}`;
      for (const button of pager.querySelectorAll("button")) {
        const adjacent = tabs[index + Number(button.dataset.step)];
        button.disabled = !adjacent;
        button.title = adjacent ? `${button.getAttribute("aria-label")} · ${adjacent.title}` : "";
        if (button.disabled && button === document.activeElement) tabs[index].focus({ preventScroll: true });
      }
      if (updateAddress) {
        history.replaceState(history.state, "", `#${active.id}`);
        if (!reducedMotion) {
          count.animate([{opacity:.3}, {opacity:1}], { duration:220 });
          tabs[index].animate([{color:"#c87838"}, {color:"#923d29"}], {duration:360});
        }
      }
      root.dispatchEvent(new Event("timeline:change", { bubbles: true }));
    }
    root.addEventListener("keydown", event => {
      const last = items.length - 1;
      const next = { ArrowLeft: current ? current - 1 : last, ArrowRight: current === last ? 0 : current + 1, Home: 0, End: last }[event.key];
      if (next === undefined || event.altKey || event.metaKey || event.ctrlKey) return;
      event.preventDefault();
      const keepReading = event.target.matches(".timeline-card");
      select(next);
      if (keepReading) items[next].querySelector(".timeline-card").focus({ preventScroll: true });
      else if (rail.contains(event.target)) tabs[next].focus({ preventScroll: true });
    });
    pager.addEventListener("click", event => {
      const button = event.target.closest("[data-step]");
      if (button) select(current + Number(button.dataset.step));
    });
    root.addEventListener("timeline:select", event => select(items.indexOf(event.target)));
    // 横向拖画才进入翻页。轻点原画可直接展读；触摸纵向仍交给浏览器。
    const scene = root.querySelector(".timeline-scene");
    let drag = null;
    let suppressClick = false;
    paintingRead.hidden = false;
    paintingRead.addEventListener("pointerdown", event => {
      if (event.button !== 0 || !event.isPrimary) return;
      suppressClick = false;
      drag = { id:event.pointerId, x:event.clientX, y:event.clientY, at:performance.now(), from:current };
      paintingRead.setPointerCapture(event.pointerId);
    });
    paintingRead.addEventListener("pointermove", event => {
      if (!drag || event.pointerId !== drag.id) return;
      const dx = event.clientX - drag.x;
      if (!suppressClick && Math.abs(dx) <= Math.max(7, Math.abs(event.clientY - drag.y))) return;
      suppressClick = true;
      if (reducedMotion) return;
      const offset = items[drag.from - Math.sign(dx)] ? dx * .36 : dx * .08;
      scene.style.translate = `${Math.max(-65, Math.min(65,offset))}px 0`;
      scene.classList.add("is-dragging");
    });
    const release = event => {
      if (event.pointerId !== drag?.id) return;
      scene.classList.remove("is-dragging");
      scene.style.removeProperty("translate");
      const dx = event.clientX - drag.x;
      const threshold = performance.now() - drag.at < 260 ? 24 : Math.min(65, paintingRead.clientWidth * .16);
      if (event.type === "pointerup" && current === drag.from && suppressClick && Math.abs(dx) >= threshold) {
        select(current - Math.sign(dx));
      }
      drag = null;
    };
    paintingRead.addEventListener("pointerup", release);
    paintingRead.addEventListener("lostpointercapture", release);
    paintingRead.addEventListener("click", event => {
      if (event.detail && suppressClick) event.stopImmediatePropagation();
      suppressClick = false;
    });
    const selectAnchor = () => {
      const index = items.findIndex(item => `#${item.id}` === location.hash);
      if (index >= 0) {
        select(index, false);
        // 直接打开年份链接时，浏览器还会原生定位到文章，给上方的年份栏和画面留位。
        const offset = items[index].getBoundingClientRect().top - root.getBoundingClientRect().top;
        items[index].style.scrollMarginTop = `${offset + parseFloat(getComputedStyle(root).scrollMarginTop)}px`;
        root.scrollIntoView({ behavior: "instant", block: "start" });
      } else if (current === -1 || location.hash === "#timeline") select(0, false);
    };
    pager.hidden = false;
    selectAnchor();
    initializeTimelineStories(items, tabs, select, paintingRead, () => current);
    window.addEventListener("hashchange", selectAnchor);
  };

  let revealObserver;
  let scrollUiInitialized = false;
  let parallaxElements = [];
  const initializeScrollInteractions = () => {
    let progress = document.querySelector(".reading-progress");
    let topButton = document.querySelector(".back-to-top");
    if (!progress) {
      progress = document.createElement("div");
      progress.className = "reading-progress";
      progress.setAttribute("aria-hidden", "true");
      document.body.append(progress);
    }
    if (!topButton) {
      topButton = document.createElement("button");
      topButton.className = "back-to-top";
      topButton.type = "button";
      topButton.setAttribute("aria-label", "回到页面顶部");
      topButton.title = "回到页面顶部";
      topButton.textContent = "↑";
      topButton.hidden = true;
      document.body.append(topButton);
      topButton.addEventListener("click", () => window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" }));
    }
    if (!scrollUiInitialized) {
      let scrollTicking = false;
      const updateScrollUi = () => {
        const scrollable = document.documentElement.scrollHeight - window.innerHeight;
        progress.style.transform = `scaleX(${scrollable > 0 ? window.scrollY / scrollable : 0})`;
        topButton.hidden = window.scrollY < 420;
        const viewportCenter = window.innerHeight * 0.5;
        parallaxElements.forEach((el) => {
          const rect = el.getBoundingClientRect();
          const elementCenter = rect.top + rect.height * 0.5;
          const delta = elementCenter - viewportCenter;
          const speed = parseFloat(el.dataset.parallaxSpeed || "1");
          el.style.setProperty("--scroll-y", `${(delta * speed * 0.12).toFixed(1)}px`);
        });
        scrollTicking = false;
      };
      window.addEventListener("scroll", () => {
        if (!scrollTicking) {
          window.requestAnimationFrame(updateScrollUi);
          scrollTicking = true;
        }
      }, { passive: true });
      window.addEventListener("resize", updateScrollUi);
      scrollUiInitialized = true;
      updateScrollUi();
    }

    revealObserver?.disconnect();
    // 首页词卡：在 reveal 绑定前包裹独立视差层，避免与卡片入场/hover 的 transform 冲突
    document.querySelectorAll(".poem-grid > .poem-card").forEach((card) => {
      if (card.parentElement?.classList.contains("poem-card-layer")) return;
      const layer = document.createElement("div");
      layer.className = "poem-card-layer";
      card.parentNode.insertBefore(layer, card);
      layer.appendChild(card);
    });
    const revealTargets = document.querySelectorAll(".poem-card, .media-card, .memory-line article, .intro-card");
    if (reducedMotion || !("IntersectionObserver" in window)) {
      revealTargets.forEach((element) => element.classList.add("is-visible"));
      return;
    }
    revealObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: [0.08, 0.2], rootMargin: "0px 0px -9% 0px" });
    revealTargets.forEach((element, index) => {
      element.classList.add("reveal-on-scroll");
      element.style.setProperty("--reveal-delay", `${(index % 3) * 80}ms`);
      revealObserver.observe(element);
    });

    // 滚动视差：给标题与装饰层按视口位置施加 --scroll-y
    if (!reducedMotion) {
      const parallaxSelector = ".hero h1, .hero .eyebrow, .hero-art, .section-wrap:not(.story) h2, .section-kicker, .closing h2, .memory-lead h2, .bg-parallax, .intro, .afterlife-section, .closing, .screen-world, .poet-portrait, .note-ornament, .echo-quote, .closing-pine";
      parallaxElements = Array.from(document.querySelectorAll(parallaxSelector)).map((el) => {
        let speed = "1";
        let cls = "scroll-parallax";
        if (el.classList.contains("bg-parallax")) { speed = "0.35"; cls = "scroll-parallax-bg"; }
        else if (el.matches(".intro, .story, .afterlife-section, .closing, .screen-world")) { speed = "0.35"; cls = "bg-drift"; }
        else if (el.matches(".poet-portrait")) { speed = "0.5"; cls = "img-parallax"; }
        else if (el.matches(".note-ornament, .echo-quote")) { speed = "0.4"; cls = "scroll-parallax-slow"; }
        else if (el.classList.contains("closing-pine")) { speed = "0.6"; cls = "scroll-parallax"; }
        else if (el.classList.contains("hero-art")) { speed = "0.55"; cls = "hero-art-scroll"; }
        el.classList.add(cls);
        el.dataset.parallaxSpeed = speed;
        return el;
      });
      // 首页四张词卡：各异系数，滚动时如词笺错落浮起
      const cardSpeeds = ["0.35", "0.95", "0.15", "0.7"];
      document.querySelectorAll(".poem-card-layer").forEach((layer, index) => {
        layer.classList.add("scroll-parallax");
        layer.dataset.parallaxSpeed = cardSpeeds[index % cardSpeeds.length];
        parallaxElements.push(layer);
      });
      // 万象记忆卡：三张卡片错落系数，滚动时如卡片依次浮起
      const memorySpeeds = ["0.4", "0.85", "0.2"];
      document.querySelectorAll(".memory-line article").forEach((article, index) => {
        article.classList.add("scroll-parallax");
        article.dataset.parallaxSpeed = memorySpeeds[index % memorySpeeds.length];
        parallaxElements.push(article);
      });
    } else {
      parallaxElements = [];
    }
  };

  // 首页 hero：指针驱动多层视差（底景最慢、人物中速、灯笼前景最快）
  const initializeHeroPointerParallax = () => {
    const hero = document.querySelector(".hero");
    if (!hero) return;
    // 立绘层按底图 object-fit:cover 的实际渲染矩形复位（源图 768 方图中的位置 130,46 545x660）
    const base = hero.querySelector(".hero-base");
    const figureLayer = hero.querySelector(".hero-figure-layer");
    if (base && figureLayer) {
      let layoutPending = false;
      const placeFigure = () => {
        layoutPending = false;
        const frame = figureLayer.parentElement.getBoundingClientRect();
        const natW = base.naturalWidth || 768;
        const natH = base.naturalHeight || 768;
        const scale = Math.max(frame.width / natW, frame.height / natH);
        const renderedW = natW * scale;
        const renderedH = natH * scale;
        const x0 = (frame.width - renderedW) / 2;
        const y0 = (frame.height - renderedH) / 2;
        figureLayer.style.left = `${(x0 + 130 * scale).toFixed(1)}px`;
        figureLayer.style.top = `${(y0 + 46 * scale).toFixed(1)}px`;
        figureLayer.style.width = `${(545 * scale).toFixed(1)}px`;
        figureLayer.style.height = `${(660 * scale).toFixed(1)}px`;
      };
      const schedulePlace = () => {
        if (!layoutPending) {
          layoutPending = true;
          window.requestAnimationFrame(placeFigure);
        }
      };
      if (base.complete) schedulePlace();
      else base.addEventListener("load", schedulePlace, { once: true });
      window.addEventListener("resize", schedulePlace);
    }
    if (reducedMotion || window.matchMedia("(pointer:coarse)").matches) return;
    let rafPending = false;
    let targetX = 0;
    let targetY = 0;
    const apply = () => {
      rafPending = false;
      hero.style.setProperty("--hero-px", targetX.toFixed(3));
      hero.style.setProperty("--hero-py", targetY.toFixed(3));
    };
    const schedule = () => {
      if (!rafPending) {
        rafPending = true;
        window.requestAnimationFrame(apply);
      }
    };
    hero.addEventListener("pointermove", (event) => {
      if (event.pointerType === "touch" || event.pointerType === "pen") return;
      const rect = hero.getBoundingClientRect();
      targetX = Math.min(1, Math.max(-1, ((event.clientX - rect.left) / rect.width) * 2 - 1));
      targetY = Math.min(1, Math.max(-1, ((event.clientY - rect.top) / rect.height) * 2 - 1));
      schedule();
    });
    hero.addEventListener("pointerleave", () => {
      targetX = 0;
      targetY = 0;
      schedule();
    });
  };

  const timelineStories = [
    {
      period: "937 · 金陵",
      title: "生于南唐，长于宫苑",
      paragraphs: [
        "李煜生于南唐都城金陵，初名从嘉，七夕之夜降于宫苑。祖父李昪代吴建唐，父李璟是为中主；南唐承接江南文脉，宫廷中诗书、音乐、书画相互滋养，烈祖、中主两代皆好文翰。",
        "他生得丰额骈齿、一目重瞳——史书称之为奇相，却也因这份「帝王之相」，招来长兄太子弘冀的猜忌。他因而自号「钟隐」「莲峰居士」，志在山水经籍，远离权力之侧。",
        "少年李煜的教养是全方位的：诗文、音律、书画、鉴赏无所不工。这份艺术修养之深，后来既成就了他的词，也常常被史家看作他不谙政事的注脚——才华与江山，从他出生起便同负一身。",
        "读他早期描写宫廷夜宴的词作，语言明丽、意象细密，声色光影如在目前。那些词不只是繁华的装饰，也保存了南唐宫廷审美的最后一段好时光。"
      ],
      poem: "红日已高三丈透，金炉次第添香兽。",
      poemNote: "《浣溪沙》"
    },
    {
      period: "954 · 金陵",
      title: "娥皇入府，丝竹正欢",
      paragraphs: [
        "十八岁那年，李煜迎娶周宗长女周娥皇。她通书史、善歌舞、尤工琵琶，史载中主曾赐焦桐琵琶以为贺——这桩婚姻起初是政治联姻，结局却成了难得的知音相守。",
        "两人最著名的一段佳话，是重订《霓裳羽衣曲》。这支盛唐大曲至南唐仅存残谱，娥皇凭残谱以琵琶弹奏补缀，使开元遗音复闻于世。宫中夜宴因此有了盛唐气象的余响。",
        "这一时期的词，几乎句句有光：晚妆、明肌、春殿、鱼贯的嫔娥，嚼碎了红茸笑向檀郎的闺中憨态。语言轻倩婉丽，情致旖旎而不失分寸。",
        "后世论者常以「艳科」轻视这些早期作品。但正是在这段安稳欢愉的岁月里，他把词的音律打磨得纯熟、把意象锤炼得精准——没有这份技艺的储蓄，便没有亡国后那些血泪之作。"
      ],
      poem: "烂嚼红茸，笑向檀郎唾。",
      poemNote: "《一斛珠》"
    },
    {
      period: "961 · 金陵",
      title: "仓促登上帝位",
      paragraphs: [
        "变故接连而至：959年，太子弘冀暴卒——他数月前刚刚毒杀叔父景遂，旋即病亡，史书多以为疑。储位之争烟消云散，李煜被改封吴王、居东宫，反而成了事实上的长子。",
        "961年二月，中主李璟迫于后周兵锋迁都洪州，立李煜为太子、留金陵监国；六月，中主病逝于洪州。二十五岁的李煜在金陵柩前即位，史称后主。",
        "他接手的南唐，已是去帝号、奉正朔、岁贡不绝的属国之局：北方的宋刚刚代周而立，兵锋所指，天下侧目。新君的一切举措，都在这架夹缝中的天平上称量。",
        "即位初期的词仍见宴游与柔美——春殿嫔娥、雪夜焚香。这不是不知愁，而是江南宫廷最后的从容。纸面越华丽，纸下的愁云便越值得细看。"
      ],
      poem: "晚妆初了明肌雪，春殿嫔娥鱼贯列。",
      poemNote: "《玉楼春》"
    },
    {
      period: "964 · 金陵",
      title: "大周后逝，仲宣夭折",
      paragraphs: [
        "964年，与他词曲相和十年的昭惠周后病重。相传病中她曾见小周后入宫，深受刺激；同年冬，次子仲宣——那个传说中五岁能诵《孝经》的神童——受惊夭折。雪上加霜，昭惠后于十一月病逝。",
        "李煜哀悼骨立，亲自撰写诔文，题为《昭惠周后诔》，洋洋数千言，落款不称帝号，自署「鳏夫煜」。一个国君以「鳏夫」自名，这是他一生最私人的哀恸。",
        "失去了音律上的知音与生活里的伴侣，他的词从此多了一层追忆与空凉。先前词中的欢愉是「进行时」的，此后却渐渐变成「回忆时」的——这个语感的变化，是理解他词风演进的关键。",
        "数年之后，其妹小周后入宫继立为后。宫中再次有了丝竹，但国势日蹙、旧痛未消，那点光亮照不进越来越紧的时代夹缝里。"
      ],
      poem: "别来春半，触目愁肠断。",
      poemNote: "《清平乐》"
    },
    {
      period: "971 · 金陵",
      title: "去唐号，称江南国主",
      paragraphs: [
        "971年，弟弟郑王李从善入贡汴京，被宋太祖扣留不归。这是明确的信号：宋已把南唐视作囊中之物，只待时日。",
        "李煜的反应是退让：上表削去「唐」国号，改称「江南国主」；贬损仪制、改易官名，宫殿去除鸱吻以示不敢僭越，岁贡规模只增不减。他几乎把一个政权能自我矮化的部分都做了。",
        "这些姿态换不来安全。宋的方针早已定下——「卧榻之侧，岂容他人鼾睡」。李煜的每一次退让，在宋的日程表里只是延缓了统一战争的日期，却改变不了结局。",
        "梦境成了唯一的还乡路：梦里的上苑车如流水马如龙，醒来却是对宋称臣的江南国主。梦里梦外的落差，后来成为他词中最动人的结构之一。"
      ],
      poem: "还似旧时游上苑，车如流水马如龙。",
      poemNote: "《忆江南》"
    },
    {
      period: "974 · 采石矶",
      title: "大军踏江，金陵成孤岛",
      paragraphs: [
        "宋人樊若水（后赐名知古）早年在南唐不得志，暗中以丝绳度江，精确测得采石矶江面宽度，随后入宋献策：于此处架浮桥，大军可如履平地渡江。",
        "974年冬，曹彬、潘美率军十万，战船相连、上铺竹筏，三日之内于采石矶江面架成浮桥。大军踏桥而渡，如履坦途——长江天险，一夜之间成了通途。",
        "采石矶一破，金陵顿成孤城。南唐君臣尚在议和、纳贡、乞延缓之间徘徊，而宋军的部署步步收紧。天险既失，所谓「三千里地山河」，在军事地图上只剩下一个被围困的圆点。",
        "后来李煜在词里追写这个王朝的底账：四十年的国祚、三千里的山河、凤阁龙楼的旧日——所有这些，都终结在一道浮桥踏江的冬天。"
      ],
      poem: "四十年来家国，三千里地山河。",
      poemNote: "《破阵子》"
    },
    {
      period: "975 · 金陵",
      title: "故国山河，一朝易主",
      paragraphs: [
        "围城自974年冬持续到975年冬，城中渐至米尽、愁思日深。975年十一月廿七，金陵城破；李煜肉袒出降——这是献俘之礼：袒露上身、口衔玉璧，以示自缚请罪。",
        "离宫之际，教坊乐工奏起别离的曲子，宫娥啼泣相送。他后来在《破阵子》里追写这一幕，几乎不作修饰，只把「仓皇」二字留给四十年家国的落幕。",
        "「垂泪对宫娥」历来聚讼纷纭：论者或责其不哭宗庙社稷、独对宫娥。但细读便知——宗庙、社稷在词人那里化作宫娥与教坊的具体面孔，国亡于是有了体温。这正是他作为词人与作为君主的不同。",
        "金陵的宫阙、钟山的林泉、秦淮的灯影，从此都只能出现在梦里。一叶舟载着他顺江而下、转道北上——那是他第一次以囚徒的身份看这条江。"
      ],
      poem: "最是仓皇辞庙日，教坊犹奏别离歌，垂泪对宫娥。",
      poemNote: "《破阵子·四十年来家国》"
    },
    {
      period: "976 · 汴京",
      title: "违命侯，泪洗面",
      paragraphs: [
        "976年正月，李煜被押至汴京，宋太祖封他为「违命侯」——这个封号本身就是羞辱：一生文雅，终以「违命」名世。同年十月，太祖崩，晋王赵光义即位，是为太宗。",
        "太宗即位后去其「违命侯」之号，改封陇西公。名分稍正，处境未改：府第有司看守，行动不获自由，与旧臣往来皆成禁忌。",
        "他在给金陵旧宫人的信里写道：「此中日夕，只以眼泪洗面。」昔日一国之主，如今以泪度日——这不是修辞，是他留给后世的实况自述。",
        "正是在这样的日子里，词成了他唯一的疆土。《相见欢》里无言独上西楼，月如弯钩，梧桐深院锁住的不只是清秋，也是一个失去了所有去处的灵魂。"
      ],
      poem: "无言独上西楼，月如钩。寂寞梧桐深院锁清秋。",
      poemNote: "《相见欢》"
    },
    {
      period: "978 · 汴京",
      title: "一江春水，词成人逝",
      paragraphs: [
        "978年七夕，是李煜四十二岁生日。囚居的生辰，他让故妓在府中作乐，写下《虞美人》：春花秋月何时了——以问句起头，以一江春水收束，把无尽的愁绪第一次写成了有方向、有流量的实体。",
        "词声闻于外，传到宋太宗耳中。史载是夜李煜暴卒，后世多传为太宗赐牵机药所致——牵机药发时，人头足相就如牵机状，其状至惨。此说细节或有传闻成分，但他的死与这首词直接相关，是历代史家的共识。",
        "《虞美人》因此被称作他的绝命词。六个字一句、九个字一句的往复，像不肯停下的追问；问君能有几多愁，问的哪里是愁，问的是一生。",
        "他死后，这个曾在江南设宗庙社稷的词人，只剩下一卷词集流传。而那卷词里最重的一页，恰恰写于生命最后一夜。"
      ],
      poem: "问君能有几多愁？恰似一江春水向东流。",
      poemNote: "《虞美人·春花秋月何时了》"
    },
    {
      period: "978 · 北邙",
      title: "王礼归葬，词心不朽",
      paragraphs: [
        "李煜死后，宋廷追封吴王，以王礼葬于洛阳北邙山——生于七夕，死于七夕，葬于北邙，他的一生在符号意义上都像一首词的结构。",
        "小周后哀毁骨立，不久亦逝，与后主相继归葬。江南旧臣有设奠相送者，旧宫人闻讯恸哭——他们送别的不只是故主，也是那个再也回不去的江南。",
        "千年来，他的词名愈盛：王国维《人间词话》说「词至李后主而眼界始大，感慨遂深，遂变伶工之词而为士大夫之词」，又说他的词「真所谓以血书者也」。一个亡国之君，最终以词在文学史上获得了另一种「国祚」。",
        "流水落花春去也，天上人间。北邙的孤冢挡不住这些句子——它们越过千年，仍在每一个春水东流的时刻，抵达新的读者。"
      ],
      poem: "流水落花春去也，天上人间。",
      poemNote: "《浪淘沙令》"
    }
  ];

  const initializeTimelineStories = (items, tabs, select, paintingRead, current) => {
    const dialog = document.querySelector(".timeline-story-dialog");
    if (!dialog) return;
    const closeButton = dialog.querySelector(".timeline-story-close");
    const kicker = dialog.querySelector(".timeline-story-kicker");
    const title = dialog.querySelector("#timeline-story-title");
    const content = dialog.querySelector(".timeline-story-content");
    const cards = items.map(item => item.querySelector(".timeline-card"));
    const position = dialog.querySelector(".story-position");
    const turns = dialog.querySelectorAll("[data-step]");
    let fromPainting = false;
    function read(index, step = 0) {
      const story = timelineStories[index];
      if (!story) return;
      select(index);
      kicker.textContent = story.period;
      title.textContent = story.title;
      content.replaceChildren();
      story.paragraphs.forEach(text => {
        const paragraph = document.createElement("p");
        paragraph.textContent = text;
        content.append(paragraph);
      });
      const quote = document.createElement("blockquote");
      quote.textContent = `“${story.poem}”`;
      const attribution = document.createElement("span");
      attribution.className = "timeline-story-attribution";
      attribution.textContent = story.poemNote;
      content.append(quote, attribution);
      position.textContent = `${String(index + 1).padStart(2, "0")} / ${items.length}`;
      turns.forEach(button => {
        const dir = Number(button.dataset.step);
        const tab = tabs[index + dir];
        button.disabled = !tab;
        button.querySelector("b").textContent = tab ? `${tab.firstChild.data} · ${tab.lastChild.textContent}` : (dir > 0 ? "卷终" : "卷首");
      });
      if (!dialog.open) dialog.showModal();
      dialog.scrollTop = 0;
      if (!step || document.activeElement.disabled || document.activeElement === document.body) closeButton.focus({preventScroll:true});
      if (step && !reducedMotion) {
        content.getAnimations().forEach(animation => animation.cancel());
        content.animate([{opacity:.35,translate:`${step * 14}px 0`},{opacity:1,translate:"0 0"}],{duration:260,easing:"ease-out"});
      }
    }
    closeButton.addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", event => {
      if (event.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right ||
          event.clientY < box.top || event.clientY > box.bottom) dialog.close();
    });
    dialog.addEventListener("close", () => {
      (fromPainting ? paintingRead : cards[current()]).focus({ preventScroll:true });
    });
    dialog.addEventListener("keydown", event => {
      if (event.key === "Escape") {
        event.preventDefault();
        dialog.close();
        return;
      }
      if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
      const step = {ArrowRight:1, ArrowLeft:-1}[event.key];
      if (!step) return;
      event.preventDefault();
      read(current() + step, step);
    });
    turns.forEach(button => button.addEventListener("click", () => {
      const step = Number(button.dataset.step);
      read(current() + step, step);
    }));
    for (const trigger of [...cards, paintingRead]) {
      trigger.addEventListener("click", () => {
        fromPainting = trigger === paintingRead;
        read(current());
      });
    }
  };

  const memoryStories = [
    {
      kicker: "HISTORY · SOUTHERN TANG",
      title: "南唐末主：从金陵到汴京",
      paragraphs: [
        "李煜于961年继位。南唐当时已处于北宋持续扩张的压力之下，他以称臣、纳贡等方式求取喘息空间，但最终未能扭转国势。",
        "975年，宋军攻取金陵，南唐灭亡。李煜被俘后迁居汴京，曾受封违命侯。由君主成为异乡囚居者，这一身份与生活的骤变，构成理解其后期词作的重要背景。",
        "从史实看，政权覆亡有复杂的军事与政治原因，不宜简化为个人性格的结果。时间轴记录的是可考的大事；作品呈现的，则是这些变故如何转化为一个人的记忆与感受。"
      ]
    },
    {
      kicker: "POETRY · IMAGERY & VOICE",
      title: "词句中的他：把愁写成江水",
      paragraphs: [
        "李煜前期词多写宫廷宴乐、男女情思与日常感受，语言婉丽；南唐覆亡后，故国、往事与身世之痛进入作品，词境变得沉郁开阔。",
        "他善于把抽象情绪化成可感的景象：春花秋月让时间与往事浮现，深院梧桐衬出孤寂，流水则使愁绪有了方向与绵延感。",
        "《虞美人》结尾以“一江春水”比喻无尽愁绪，既是个人哀思，也因意象明白而富有余韵，成为后世反复传诵的名句。"
      ]
    },
    {
      kicker: "AFTERLIFE · READERS & ADAPTATIONS",
      title: "今人心中的他：被不断重新看见",
      paragraphs: [
        "李煜离开千年后，读者仍会在他的词里辨认离别、怀旧与无常。每个时代带着自己的经验阅读，因此会照见不同侧面的词人。",
        "舞台、影视、游戏与网络创作也不断重述李煜：有的突出帝王身份，有的聚焦亡国后的漂泊，也有的从他的词句出发，讲述普通人的离愁。",
        "这些当代形象属于艺术演绎，并非李煜真实容貌或生平史料的直接记录。把史实与想象区分开来，既能欣赏再创作，也能回到作品本身，继续读出新的理解。"
      ]
    }
  ];

  const initializeMemoryStories = () => {
    const dialog = document.querySelector(".memory-story-dialog");
    if (!dialog || dialog.dataset.initialized) return;
    dialog.dataset.initialized = "true";
    const closeButton = dialog.querySelector(".memory-story-close");
    const kicker = dialog.querySelector(".memory-story-kicker");
    const title = dialog.querySelector("#memory-story-title");
    const content = dialog.querySelector(".memory-story-content");
    const image = dialog.querySelector(".memory-story-image");
    const counter = dialog.querySelector(".memory-index");
    const cards = Array.from(document.querySelectorAll(".memory-line article"));
    const carousel = document.querySelector(".media-carousel");
    const portraits = Array.from(carousel.querySelectorAll(".media-art"), trigger => {
      const index = trigger.closest(".media-slide").dataset.index;
      const caption = carousel.querySelector(`.media-caption[data-slide="${index}"]`);
      return {
        trigger, artwork: trigger.querySelector("img"),
        kicker: caption.querySelector("span").textContent,
        title: caption.querySelector("h3").textContent,
        paragraphs: Array.from(caption.querySelectorAll("h4, p, small"), el => el.textContent.trim())
      };
    });
    let collection, current, returnFocus;
    const showStory = (items, index) => {
      collection = items;
      current = (index + items.length) % items.length;
      const story = items[current];
      counter.textContent = `${String(current + 1).padStart(2, "0")} / ${String(items.length).padStart(2, "0")}`;
      kicker.textContent = story.kicker;
      title.textContent = story.title;
      content.replaceChildren();
      story.paragraphs.forEach((text) => {
        const paragraph = document.createElement("p");
        paragraph.textContent = text;
        content.append(paragraph);
      });
      if (story.artwork) {
        carousel.dispatchEvent(new CustomEvent("portrait:select", { detail: current }));
        returnFocus = story.trigger;
        image.src = story.artwork.currentSrc || story.artwork.src;
        image.alt = story.artwork.alt;
        image.hidden = false;
      } else {
        const card = cards[current];
        const button = card.querySelector(".memory-open-hint");
        if (!dialog.open) returnFocus = button;
        card.classList.add("has-read");
        button.textContent = "重读故事";
        button.setAttribute("aria-label", `重读故事：${card.querySelector("h3").textContent}`);
        image.hidden = true;
        image.removeAttribute("src");
        image.alt = "";
      }
      if (!dialog.open) {
        dialog.showModal();
        closeButton.focus({ preventScroll: true });
      } else if (!reducedMotion) {
        content.animate?.([{ opacity: .2, translate: "0 6px" }, { opacity: 1, translate: "none" }], { duration: 230 });
      }
      dialog.scrollTop = 0;
    };

    closeButton.addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", event => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    });
    dialog.addEventListener("close", () => returnFocus?.focus({ preventScroll: true }));
    dialog.querySelectorAll("[data-turn]").forEach(button => {
      button.addEventListener("click", () => showStory(collection, current + Number(button.dataset.turn)));
    });
    dialog.addEventListener("keydown", event => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === "Escape") {
        event.preventDefault();
        dialog.close();
        return;
      }
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      showStory(collection, current + (event.key === "ArrowRight" ? 1 : -1));
    });
    cards.forEach((card, index) => {
      card.addEventListener("click", event => {
        if (!event.target.closest("a")) showStory(memoryStories, index);
      });
    });
    portraits.forEach(({ trigger }, index) => {
      trigger.addEventListener("click", () => showStory(portraits, index));
      trigger.addEventListener("keydown", event => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        trigger.click();
      });
    });
  };

  const initializeBambooLeaves = () => {
    const canvas = document.querySelector(".bamboo-leaves");
    if (!canvas || reducedMotion || canvas.dataset.initialized === "true") return;
    canvas.dataset.initialized = "true";
    const context = canvas.getContext("2d");
    if (!context) return;
    let width = 0;
    let height = 0;
    let dpr = 1;
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const leafCount = window.innerWidth <= 700 ? 9 : 18;
    const rand = (min, max) => min + Math.random() * (max - min);
    const makeLeaf = (fromTop) => ({
      x: rand(-40, width + 40),
      y: fromTop ? rand(-120, -10) : rand(0, height),
      baseX: 0,
      vx: rand(-0.18, 0.18),
      vy: rand(0.32, 0.85),
      size: rand(16, 34),
      rotation: rand(0, Math.PI * 2),
      rotationSpeed: rand(-0.006, 0.006),
      opacity: rand(0.42, 0.82),
      phase: rand(0, Math.PI * 2),
      swingSpeed: rand(0.004, 0.012),
      swingAmp: rand(8, 26),
      flip: rand(0, Math.PI * 2),
      flipSpeed: rand(0.003, 0.011),
      hueShift: Math.random()
    });
    let leaves = Array.from({ length: leafCount }, () => makeLeaf(true));
    const drawLeaf = (leaf) => {
      context.save();
      context.translate(leaf.x, leaf.y);
      context.rotate(leaf.rotation);
      const flipScale = Math.abs(Math.cos(leaf.flip));
      context.scale(flipScale * 0.9 + 0.1, 1);
      const s = leaf.size;
      // 金竹渐变：根深、尖亮
      const gold = leaf.hueShift > 0.5 ? "#c7aa77" : "#b8955f";
      const goldLight = leaf.hueShift > 0.5 ? "#e7cc8e" : "#d9b974";
      const gradient = context.createLinearGradient(0, -s * 0.5, 0, s * 0.5);
      gradient.addColorStop(0, goldLight);
      gradient.addColorStop(0.5, gold);
      gradient.addColorStop(1, "rgba(120,92,48,0.85)");
      context.fillStyle = gradient;
      context.globalAlpha = leaf.opacity;
      // 竹叶形：两端尖的细长梭形
      context.beginPath();
      context.moveTo(0, -s * 0.5);
      context.bezierCurveTo(s * 0.16, -s * 0.2, s * 0.16, s * 0.2, 0, s * 0.5);
      context.bezierCurveTo(-s * 0.16, s * 0.2, -s * 0.16, -s * 0.2, 0, -s * 0.5);
      context.closePath();
      context.fill();
      // 中脉
      context.globalAlpha = leaf.opacity * 0.5;
      context.strokeStyle = "rgba(90,66,28,0.7)";
      context.lineWidth = Math.max(0.5, s * 0.04);
      context.beginPath();
      context.moveTo(0, -s * 0.46);
      context.lineTo(0, s * 0.46);
      context.stroke();
      context.restore();
    };
    let running = true;
    let last = performance.now();
    const render = (now) => {
      if (!running) return;
      const dt = Math.min(48, now - last) / 16.67;
      last = now;
      context.clearRect(0, 0, width, height);
      leaves.forEach((leaf) => {
        leaf.phase += leaf.swingSpeed * dt;
        leaf.flip += leaf.flipSpeed * dt;
        leaf.x += (leaf.vx + Math.sin(leaf.phase) * leaf.swingAmp * 0.02) * dt;
        leaf.y += leaf.vy * dt;
        leaf.rotation += leaf.rotationSpeed * dt;
        if (leaf.y > height + 60 || leaf.x < -80 || leaf.x > width + 80) {
          Object.assign(leaf, makeLeaf(true));
          leaf.y = rand(-100, -20);
          leaf.x = rand(-20, width + 20);
        }
        drawLeaf(leaf);
      });
      window.requestAnimationFrame(render);
    };
    window.requestAnimationFrame(render);
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        running = false;
      } else if (!running) {
        running = true;
        last = performance.now();
        window.requestAnimationFrame(render);
      }
    });
  };

  const initializeDepthInteractions = () => {
    if (reducedMotion || window.innerWidth <= 700 || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    /* 悬浮微倾斜 + 轻微放大的作用于这些卡片；首屏主画框 .hero-art 已移出，避免鼠标移到图上时画面突然放大 */
    document.querySelectorAll(".poem-card, .memory-line article, .intro-card").forEach((surface) => {
      if (surface.dataset.depthInitialized === "true") return;
      surface.dataset.depthInitialized = "true";
      surface.classList.add("depth-surface");
      const resetTilt = () => {
        surface.classList.remove("is-depth-active");
        surface.style.removeProperty("--depth-rotation");
      };
      surface.addEventListener("pointermove", (event) => {
        if (event.pointerType === "touch") return;
        const bounds = surface.getBoundingClientRect();
        const horizontal = ((event.clientX - bounds.left) / bounds.width - 0.5) * 2;
        const vertical = ((event.clientY - bounds.top) / bounds.height - 0.5) * 2;
        const tiltX = -vertical * 2.4;
        const tiltY = horizontal * 2.4;
        const angle = Math.hypot(tiltX, tiltY);
        const axisX = angle ? tiltX / angle : 0;
        const axisY = angle ? tiltY / angle : 1;
        surface.style.setProperty("--depth-rotation", `${axisX.toFixed(3)} ${axisY.toFixed(3)} 0 ${angle.toFixed(2)}deg`);
        surface.classList.add("is-depth-active");
      });
      surface.addEventListener("pointerleave", resetTilt);
      surface.addEventListener("pointercancel", resetTilt);
    });
  };

  const initializeMagneticButtons = () => {
    if (reducedMotion || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    document.querySelectorAll(".button-dark, .book-open-button").forEach((button) => {
      if (button.dataset.magnetReady === "true") return;
      button.dataset.magnetReady = "true";
      const reset = () => {
        button.style.removeProperty("--mag-x");
        button.style.removeProperty("--mag-y");
      };
      button.addEventListener("pointermove", (event) => {
        if (event.pointerType === "touch") return;
        const bounds = button.getBoundingClientRect();
        const dx = ((event.clientX - bounds.left) / bounds.width - 0.5) * 2;
        const dy = ((event.clientY - bounds.top) / bounds.height - 0.5) * 2;
        button.style.setProperty("--mag-x", `${(dx * 3.4).toFixed(1)}px`);
        button.style.setProperty("--mag-y", `${(dy * 2.6).toFixed(1)}px`);
      });
      button.addEventListener("pointerleave", reset);
      button.addEventListener("pointercancel", reset);
    });
  };

  function initializePageContent() {
  initializeScrollInteractions();
  initializeHeroPointerParallax();
  initializeTimeline();
  initializeBambooLeaves();
  initializeDepthInteractions();
  initializeMagneticButtons();
  initializeMemoryStories();

  const setupCounter = (fieldId, countId, max) => {
    const field = document.getElementById(fieldId);
    const count = document.getElementById(countId);
    if (!field || !count) return;
    const update = () => { count.textContent = `${field.value.length} / ${max}`; };
    field.addEventListener("input", update);
    update();
  };
  setupCounter("mood", "mood-count", 80);

  /* ---------- f68 表单反馈：抖动 + 两态文案（ok 绿 / err 朱砂） + 轻浮入场 ---------- */
  // 抖动提示：移除→强制重排→重挂 shake 动画，保证连续点击也能重复播
  const shakeField = (field) => {
    field.classList.remove("shake");
    void field.offsetWidth;
    field.classList.add("shake");
    field.addEventListener("animationend", () => field.classList.remove("shake"), { once: true });
  };
  // 写入反馈文案并切换两态配色，支持 animate 的浏览器再补一段淡入上浮
  const showFeedback = (el, message, state) => {
    if (!el) return;
    el.textContent = message;
    el.classList.toggle("is-ok", state === "ok");
    el.classList.toggle("is-err", state === "err");
    if (typeof el.animate === "function") {
      el.animate([{ opacity: 0, transform: "translateY(5px)" }, { opacity: 1, transform: "none" }], { duration: 320, easing: "ease-out" });
    }
  };

  document.querySelector(".mood-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const field = document.getElementById("mood");
    const feedback = document.querySelector(".mood-feedback");
    if (!field.value.trim()) {
      showFeedback(feedback, "写下一点心情，再让它随春水而去。", "err");
      shakeField(field); // 空提交：抖动文本框 + 朱砂错误文案
      field.focus();
      return;
    }
    showFeedback(feedback, "收到了。愿这份心情，在词里找到回声。", "ok"); // 成功：墨绿文案 + 淡入上浮
    field.value = "";
    document.getElementById("mood-count").textContent = "0 / 80";
  });

  // 侧栏抽屉的滚轮：抽屉开着时滚轮只归抽屉——正文原生滚动，窗头上也能带着正文走；
  // 并拦住事件冒泡，免得首页的切幕监听把滚轮当成「翻上一幕/下一幕」
  const wireDrawerWheel = (drawer) => {
    drawer.addEventListener("wheel", (event) => {
      event.stopPropagation();
      if (event.target.closest && event.target.closest(".shop-drawer-body")) return;
      const bodyEl = drawer.querySelector(".shop-drawer-body");
      if (!bodyEl || !event.deltaY) return;
      const max = bodyEl.scrollHeight - bodyEl.clientHeight;
      if (max <= 1) return;
      const atTop = bodyEl.scrollTop <= 0 && event.deltaY < 0;
      const atEnd = bodyEl.scrollTop >= max - 1 && event.deltaY > 0;
      if (atTop || atEnd) return;
      bodyEl.scrollTop += event.deltaY;
      event.preventDefault();
    }, { passive: false });
  };

  // 从词到物：把概念陈列做成「器物铺」——可以逛、可以挑、可以细看、可以收进案头，
  // 但始终只做概念模拟：不标价、不售卖、不导购、不设购买/下单入口，也不收集任何交易信息。
  (function initializeConceptGallery() {
    const gallery = document.querySelector("[data-concept-gallery]");
    if (!gallery) return;
    const goods = [
      {
        id: "jian", cat: "文房", img: ASSET_IMAGE + "shop-paper.jpg", alt: "浣花春水笺概念图：带春水暗纹的宣纸信笺",
        meta: "文房信笺 · 灵感《虞美人》", name: "浣花春水笺",
        desc: "一套八张的仿古宣笺，以「一江春水」波纹作暗纹，落梅点缀纸角。",
        story: "提笔写信时，愁绪也化作了东流的水。纸张选了偏暖的米色，写墨不洇，适合钢笔与毛笔。",
        verse: "问君能有几多愁？恰似一江春水向东流。",
        specs: [["材质", "仿古宣纸 · 手工染色"], ["尺寸", "16 × 26 cm · 一套八张"], ["工艺", "水波纹暗花 + 落梅洒金"], ["适合", "书信、题词、装框"]],
        question: "若把《虞美人》的春水做成信笺，你会题哪一句在上面？"
      },
      {
        id: "qian", cat: "佩饰", img: ASSET_IMAGE + "shop-bookmark.jpg", alt: "月钩梧桐书签概念图：弯月梧桐造型的黄铜楠木书签",
        meta: "流苏书签 · 灵感《相见欢》", name: "月钩梧桐签",
        desc: "黄铜为钩月，楠木作梧桐，垂一缕墨色流苏。",
        story: "「无言独上西楼」的那夜月色，从此夹在正在读的那一页。铜面做旧，木纹保留手磨的哑光。",
        verse: "无言独上西楼，月如钩。",
        specs: [["材质", "黄铜 · 楠木 · 真丝流苏"], ["尺寸", "长 12 cm · 宽 2.4 cm"], ["工艺", "錾刻弯月 · 木作打磨"], ["适合", "夹书、作礼、案头清供"]],
        question: "「无言独上西楼，月如钩」做成书签，你觉得合适吗？"
      },
      {
        id: "juan", cat: "陈设", img: ASSET_IMAGE + "shop-scroll.jpg", alt: "春水东流卷轴概念图：绘有江山孤舟的中式水墨挂轴",
        meta: "卷轴壁纸 · 灵感《虞美人》", name: "春水东流卷",
        desc: "远山、孤舟与东流江水展开在屏幕上，愁有了形状，也有了归处。",
        story: "一款可打印的数字长卷壁纸，亦可装裱为案头小挂轴。留白比画面更多，挂起来不压屋子。",
        verse: "一江春水向东流。",
        specs: [["材质", "纸本水墨 · 数字版可打印"], ["尺寸", "展开 90 × 32 cm"], ["工艺", "淡墨层层积染"], ["适合", "案头悬挂、屏保壁纸"]],
        question: "把「一江春水向东流」做成卷轴，你会怎么布景？"
      },
      {
        id: "tie", cat: "纸品", img: ASSET_IMAGE + "shop-postcard.jpg", alt: "春花秋月明信片概念图：四张一套的水墨词意明信片",
        meta: "词意明信片 · 灵感四阕代表作", name: "春花秋月帖",
        desc: "四阕词、四帧景：春水花月、深院梧桐、暮雨归梦、落梅春草。",
        story: "背面印词，正面入画，寄给此刻想念的人。一套四张，刚好写下一整年的四时心事。",
        verse: "春花秋月何时了？往事知多少。",
        specs: [["材质", "艺术微喷纸 · 四张一套"], ["尺寸", "10 × 15 cm"], ["工艺", "背面印词 · 正面水墨"], ["适合", "寄赠、收藏、夹册"]],
        question: "用四阕词做一套明信片，你会选哪四句？"
      },
      {
        id: "jiao", cat: "文房", img: ASSET_IMAGE + "shop-tape.jpg", alt: "落花流水胶带概念图：绘有落花春水纹样的三卷和纸胶带",
        meta: "和纸胶带 · 灵感《浪淘沙令》", name: "落花流水纹",
        desc: "「流水落花春去也」化作两卷手账胶带：一卷落花，一卷水纹。",
        story: "贴在日记边角，给普通的一天盖上词的落款。和纸易撕，不伤纸面，可以反复调整位置。",
        verse: "流水落花春去也，天上人间。",
        specs: [["材质", "和纸 · 三卷一套"], ["尺寸", "宽 1.5 cm · 长 5 m"], ["工艺", "双色套印"], ["适合", "手账、封口、装饰"]],
        question: "「流水落花春去也」做成胶带纹样，像不像你当时的心境？"
      },
      {
        id: "yin", cat: "陈设", img: ASSET_IMAGE + "shop-seal.jpg", alt: "煜字朱砂闲章概念图：石质印章与朱砂拓印",
        meta: "朱砂闲章 · 灵感词帝之名", name: "「煜」字小印",
        desc: "一方朱文小印，刻他的名字，也刻「一江春水」四字作引首章。",
        story: "盖在书的扉页，像与千年前的词人同署了一页。石料保留天然的细碎纹理，每一方都不一样。",
        verse: "剪不断，理还乱，是离愁。",
        specs: [["材质", "青田石 · 朱砂"], ["尺寸", "2 × 2 cm"], ["工艺", "朱文篆刻"], ["适合", "扉页、书画引首"]],
        question: "若给自己刻一方印，你会刻哪几个字？"
      }
    ];

    // 「案头」= 概念版的收藏夹：只存在本机浏览器，不联网、不涉及交易
    const DESK_KEY = "liyu-wenwu-desk-v1";
    const readDesk = () => {
      try {
        const list = JSON.parse(localStorage.getItem(DESK_KEY));
        return Array.isArray(list) ? list.filter((id) => goods.some((g) => g.id === id)) : [];
      } catch { return []; }
    };
    const writeDesk = (list) => {
      try { localStorage.setItem(DESK_KEY, JSON.stringify(list)); } catch { }
    };
    let desk = readDesk();
    let lastCount = -1; // 用于给案头数字做一次「跳动」反馈

    const cats = ["全部", "文房", "纸品", "佩饰", "陈设"];
    const marks = ["壹", "贰", "叁", "肆", "伍", "陆"]; // 展签上的序号，像博物馆的编号牌
    const cardHtml = (item, index) => `
      <article class="concept-card" data-cat="${item.cat}" data-index="${index}">
        <button class="concept-art" type="button" data-open="${item.id}" aria-label="细看 ${item.name}">
          <img src="${item.img}" alt="${item.alt}" loading="lazy" decoding="async">
          <span class="concept-ribbon">概念 · 非卖</span>
          <span class="concept-no">NO.${String(index + 1).padStart(2, "0")}</span>
          <span class="concept-mark" aria-hidden="true">${marks[index]}</span>
          <span class="concept-zoom">细看 <i>＋</i></span>
        </button>
        <div class="concept-body">
          <div class="concept-topline">
            <p class="concept-meta">${item.meta}</p>
            <span class="concept-cat">${item.cat}</span>
          </div>
          <h3><button class="concept-name" type="button" data-open="${item.id}">${item.name}</button></h3>
          <p class="concept-desc">${item.desc}</p>
          <div class="concept-actions">
            <button class="concept-ask" type="button" data-question="${item.question}">问梦客 <span>↗</span></button>
            <button class="concept-save" type="button" data-save="${item.id}" aria-pressed="false">收入案头</button>
          </div>
        </div>
      </article>`;

    gallery.innerHTML = `
      <div class="shop-bar">
        <div class="shop-filters" role="group" aria-label="按用途挑选">
          ${cats.map((cat, index) => `<button class="shop-chip${index === 0 ? " is-active" : ""}" type="button" data-cat="${cat}" aria-pressed="${index === 0}">${cat}</button>`).join("")}
        </div>
        <button class="shop-desk-btn" type="button" data-desk-open>案头 <b data-desk-count>0</b></button>
      </div>
      <div class="shop-grid">${goods.map((item, index) => cardHtml(item, index)).join("")}</div>
      <div class="shop-detail" data-detail hidden>
        <div class="shop-veil" data-close></div>
        <button class="shop-close" type="button" data-close aria-label="关闭详情">×</button>
        <aside class="shop-panel" role="dialog" aria-modal="true" aria-label="器物详情">
          <div class="shop-panel-art">
            <img data-detail-img src="" alt="">
            <span class="shop-panel-tag" data-detail-tag></span>
            <span class="shop-panel-mark" data-detail-mark aria-hidden="true"></span>
          </div>
          <div class="shop-panel-body">
            <span class="shop-panel-kicker">概念陈列 · 非卖品</span>
            <h2 data-detail-name></h2>
            <p class="shop-panel-verse" data-detail-verse></p>
            <p class="shop-panel-desc" data-detail-desc></p>
            <dl class="shop-specs" data-detail-specs></dl>
            <div class="shop-panel-actions">
              <button class="shop-save-lg" type="button" data-detail-save>收入案头</button>
              <button class="shop-ask-lg" type="button" data-detail-ask>问梦客 <span>↗</span></button>
            </div>
            <p class="shop-panel-note">只是概念稿：不售卖、不标价，也没有购买或下单入口。</p>
          </div>
        </aside>
      </div>
      <div class="shop-desk" data-desk hidden>
        <div class="shop-veil" data-desk-close></div>
        <aside class="shop-desk-panel" role="dialog" aria-modal="true" aria-label="案头清单">
          <div class="shop-desk-head"><h2>案头</h2><button class="shop-close" type="button" data-desk-close aria-label="关闭案头">×</button></div>
          <p class="shop-desk-lead">你挑中的器物会先放在这里，只记在这台设备上。</p>
          <div class="shop-desk-list" data-desk-list></div>
        </aside>
      </div>`;

    const detail = gallery.querySelector("[data-detail]");
    const deskLayer = gallery.querySelector("[data-desk]");
    const countEl = gallery.querySelector("[data-desk-count]");
    const detailSave = gallery.querySelector("[data-detail-save]");
    const detailAsk = gallery.querySelector("[data-detail-ask]");
    // 弹层挂到 body：留在 .wenwu-shelf 内会被其 z-index:2 的层叠上下文压住，
    // 连吸顶导航都会盖住右上角关闭键。
    document.body.append(detail, deskLayer);
    let current = null;
    let lastFocus = null;

    const findGoods = (id) => goods.find((item) => item.id === id);
    const isSaved = (id) => desk.includes(id);

    // 同步所有「收入案头」按钮与角标，保证卡片与详情页状态一致
    const syncSaveState = () => {
      gallery.querySelectorAll("[data-save]").forEach((button) => {
        const saved = isSaved(button.dataset.save);
        button.classList.toggle("is-saved", saved);
        button.setAttribute("aria-pressed", String(saved));
        button.textContent = saved ? "已收案头" : "收入案头";
      });
      if (current) {
        const saved = isSaved(current.id);
        detailSave.classList.toggle("is-saved", saved);
        detailSave.setAttribute("aria-pressed", String(saved));
        detailSave.textContent = saved ? "已收案头 · 点此移出" : "收入案头";
      }
      if (countEl) {
        const next = desk.length;
        countEl.textContent = String(next);
        // 数量变化时轻跳一下，让「收入/移出」有即时反馈
        if (lastCount >= 0 && next !== lastCount) {
          countEl.classList.remove("is-pop");
          void countEl.offsetWidth;
          countEl.classList.add("is-pop");
        }
        lastCount = next;
      }
      renderDeskList();
    };

    const renderDeskList = () => {
      const list = deskLayer.querySelector("[data-desk-list]");
      if (!list) return;
      if (!desk.length) {
        list.innerHTML = `<p class="shop-desk-empty">案头还空着。<br>在器物铺里挑一件，点「收入案头」。</p>`;
        return;
      }
      list.innerHTML = desk.map((id) => {
        const item = findGoods(id);
        if (!item) return "";
        return `
          <article class="shop-desk-item">
            <img src="${item.img}" alt="${item.alt}" loading="lazy">
            <div class="shop-desk-meta"><h3>${item.name}</h3><p>${item.meta}</p></div>
            <button class="shop-desk-look" type="button" data-desk-look="${item.id}">细看</button>
            <button class="shop-desk-remove" type="button" data-desk-remove="${item.id}">移出</button>
          </article>`;
      }).join("");
    };

    const openDetail = (id) => {
      const item = findGoods(id);
      if (!item) return;
      current = item;
      lastFocus = document.activeElement;
      detail.querySelector("[data-detail-img]").src = item.img;
      detail.querySelector("[data-detail-img]").alt = item.alt;
      detail.querySelector("[data-detail-name]").textContent = item.name;
      const itemIndex = goods.indexOf(item);
      detail.querySelector("[data-detail-tag]").textContent = `NO.${String(itemIndex + 1).padStart(2, "0")} · ${item.cat} · 概念非卖`;
      detail.querySelector("[data-detail-mark]").textContent = marks[itemIndex] || "";
      detail.querySelector("[data-detail-verse]").textContent = item.verse;
      detail.querySelector("[data-detail-desc]").textContent = item.story;
      detail.querySelector("[data-detail-specs]").innerHTML = item.specs
        .map(([key, value]) => `<div><dt>${key}</dt><dd>${value}</dd></div>`).join("");
      detailAsk.dataset.question = item.question;
      detail.hidden = false;
      document.body.classList.add("shop-locked");
      syncSaveState();
      // 打开后把焦点放到关闭键，键盘与读屏用户可直接退出
      setTimeout(() => detail.querySelector(".shop-close").focus(), 40);
    };

    const closeDetail = () => {
      detail.hidden = true;
      current = null;
      document.body.classList.remove("shop-locked");
      if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus();
    };

    const closeDesk = () => {
      deskLayer.hidden = true;
      document.body.classList.remove("shop-locked");
    };

    const toggleSave = (id) => {
      desk = isSaved(id) ? desk.filter((item) => item !== id) : [id, ...desk];
      writeDesk(desk);
      syncSaveState();
    };

    // 弹层已挂到 body，事件委托必须挂在 document，否则关闭/遮罩点击收不到
    document.addEventListener("click", (event) => {
      const target = event.target.closest("button");
      if (!target) {
        // 点遮罩关闭（遮罩本身不是按钮）
        if (event.target.hasAttribute("data-close")) closeDetail();
        if (event.target.hasAttribute("data-desk-close")) closeDesk();
        return;
      }
      if (target.dataset.cat) {
        gallery.querySelectorAll(".shop-chip").forEach((chip) => {
          const active = chip === target;
          chip.classList.toggle("is-active", active);
          chip.setAttribute("aria-pressed", String(active));
        });
        const cat = target.dataset.cat;
        gallery.querySelectorAll(".concept-card").forEach((card) => {
          card.classList.toggle("is-hidden", cat !== "全部" && card.dataset.cat !== cat);
        });
      }
      if (target.dataset.open) openDetail(target.dataset.open);
      if (target.dataset.save) toggleSave(target.dataset.save);
      if (target.hasAttribute("data-detail-save") && current) toggleSave(current.id);
      if (target.hasAttribute("data-detail-ask") && current) {
        document.dispatchEvent(new CustomEvent("ai-guide-ask", { detail: { question: current.question } }));
      }
      if (target.dataset.question) {
        document.dispatchEvent(new CustomEvent("ai-guide-ask", { detail: { question: target.dataset.question } }));
      }
      if (target.hasAttribute("data-desk-open")) {
        deskLayer.hidden = false;
        document.body.classList.add("shop-locked");
        renderDeskList();
        setTimeout(() => deskLayer.querySelector(".shop-close").focus(), 40);
      }
      if (target.dataset.deskLook) {
        closeDesk();
        openDetail(target.dataset.deskLook);
      }
      if (target.dataset.deskRemove) toggleSave(target.dataset.deskRemove);
      if (target.hasAttribute("data-close")) closeDetail();
      if (target.hasAttribute("data-desk-close")) closeDesk();
    });

    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      if (!detail.hidden) closeDetail();
      else if (!deskLayer.hidden) closeDesk();
    });

    // 滚动入场：展品依次亮起；系统开启「减少动态效果」时直接全部显示
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const cards = Array.prototype.slice.call(gallery.querySelectorAll(".concept-card"));
    if (reduceMotion || !("IntersectionObserver" in window)) {
      cards.forEach((card) => card.classList.add("is-in"));
    } else {
      const io = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-in");
          io.unobserve(entry.target);
        });
      }, { threshold: 0.16, rootMargin: "0px 0px -6% 0px" });
      cards.forEach((card, index) => {
        // 同一行错开一点，像展厅里灯逐格亮起
        card.style.transitionDelay = `${(index % 3) * 70}ms`;
        io.observe(card);
      });
    }

    // 桌面端：图片上跟随鼠标的暖光，模拟展厅顶灯扫过纸面
    gallery.addEventListener("pointermove", (event) => {
      const art = event.target.closest(".concept-art");
      if (!art) return;
      const rect = art.getBoundingClientRect();
      art.style.setProperty("--mx", `${event.clientX - rect.left}px`);
      art.style.setProperty("--my", `${event.clientY - rect.top}px`);
    }, { passive: true });

    syncSaveState();
  })();

  // 笺语墙：终幕页末。留言仍只存本机；点「请梦客回一句」只把该条交给 AI，不上传整墙。
  (function initializeJianyuWall() {
    const wall = document.querySelector("[data-jianyu-wall]");
    if (!wall) return;
    const STORAGE_KEY = "liyu-jianyu-v1";
    const presets = [
      { name: "金陵访客", time: "示范笺语", text: "读到「一江春水向东流」，才知愁绪也可以这样浩浩荡荡，流过千年仍不歇。" },
      { name: "西楼听雨", time: "示范笺语", text: "无言独上西楼，月如钩。今夜案头重读，恍与词人同看一钩残月。" },
      { name: "江南旧客", time: "示范笺语", text: "流水落花春去也，天上人间。愿每个读词的人，都有一刻安宁。" }
    ];
    const loadMine = () => {
      try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; }
      catch { return []; }
    };
    const saveMine = (list) => {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); } catch { }
    };
    const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));

    // 回笺缓存：同一句话的回复留在本次会话里，重绘墙时不会丢
    const replies = new Map();
    const renderWall = () => {
      const mine = loadMine();
      const items = [
        ...mine.map((item) => ({ name: "读词人", tag: "我的", time: item.time, text: item.text, mine: true })),
        ...presets.map((item) => ({ name: item.name, tag: "", time: item.time, text: item.text, mine: false }))
      ];
      wall.innerHTML = items.map((item) => {
        const reply = replies.get(item.text);
        return `
        <article class="jianyu-msg${item.mine ? " is-mine" : ""}">
          <p class="jianyu-msg-text">${escapeHtml(item.text)}</p>
          <div class="jianyu-msg-meta"><span class="jianyu-msg-name">${escapeHtml(item.name)}${item.tag ? `<span class="jianyu-mine-tag">${item.tag}</span>` : ""}</span><span class="jianyu-msg-time">${escapeHtml(item.time)}</span></div>
          <div class="jianyu-msg-actions"><button class="jianyu-ask" type="button" data-text="${escapeHtml(item.text)}">请梦客回一句</button><span class="jianyu-ask-hint">只把这一条交给梦客</span></div>
          <div class="jianyu-reply"${reply ? "" : " hidden"}>${reply ? `<b>梦客回笺</b><p>${escapeHtml(reply)}</p>` : ""}</div>
        </article>`;
      }).join("");

      wall.querySelectorAll(".jianyu-ask").forEach((button) => {
        button.addEventListener("click", async () => {
          const article = button.closest(".jianyu-msg");
          const replyBox = article.querySelector(".jianyu-reply");
          const text = button.dataset.text;
          replyBox.hidden = false;
          replyBox.innerHTML = `<b>梦客回笺</b><p class="is-loading">梦客正在提笔……</p>`;
          button.disabled = true;
          try {
            const response = await fetch("/api/guide", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "reply", message: text, page: "春水长流" })
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || "请求失败");
            const answer = data.answer || "这一笺，我一时没接上。";
            replies.set(text, answer);
            replyBox.innerHTML = `<b>梦客回笺</b><p>${escapeHtml(answer)}</p>`;
          } catch (error) {
            replyBox.innerHTML = `<b>梦客回笺</b><p class="is-error">暂时没接上：${escapeHtml(error.message || "请稍后再试")}</p>`;
          } finally {
            button.disabled = false;
          }
        });
      });
    };

    // 书写抽屉：无常驻小签，只由墙上的「提笔留一句」打开
    const mask = document.createElement("div");
    mask.className = "shop-mask";
    mask.setAttribute("aria-hidden", "true");

    const drawer = document.createElement("aside");
    drawer.className = "shop-drawer jy-drawer";
    drawer.setAttribute("role", "dialog");
    drawer.setAttribute("aria-modal", "true");
    drawer.setAttribute("aria-label", "笺语留言：本地笺筒");
    drawer.innerHTML = `
      <div class="shop-drawer-head">
        <span class="shop-drawer-seal" aria-hidden="true">笺</span>
        <div><h2>笺语留言</h2><small>LOCAL LETTERS · 本地笺筒</small></div>
        <button class="shop-drawer-close" type="button" aria-label="关闭笺语留言">×</button>
      </div>
      <div class="shop-drawer-body">
        <form class="jy-write">
          <label for="jy-input">提笔留一句</label>
          <textarea id="jy-input" maxlength="100" placeholder="此刻读到哪一句，心里有波澜？（100 字以内）"></textarea>
          <div class="jy-write-foot">
            <span class="jy-count">0 / 100 · 仅存本机</span>
            <button class="jy-submit" type="submit">留下笺语</button>
          </div>
        </form>
        <div class="jy-note" role="note">
          <b>原型说明</b>
          本留言模块为交互原型，采用浏览器本地存储实现，留言仅保存在用户本机，无公共数据存储服务器，不提供公开可见的评论发布，用于演示用户互动设计思路。
        </div>
      </div>`;

    const toast = document.createElement("div");
    toast.className = "jy-toast";
    toast.setAttribute("role", "status");
    document.body.append(mask, drawer, toast);
    wireDrawerWheel(drawer);

    let drawerOpen = false;
    let lastFocused = null;
    let toastTimer = null;
    const showToast = (message) => {
      toast.textContent = message;
      toast.classList.add("is-show");
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toast.classList.remove("is-show"), 2200);
    };
    const openDrawer = () => {
      drawerOpen = true;
      lastFocused = document.activeElement;
      drawer.classList.add("is-open");
      mask.classList.add("is-open");
      document.body.style.overflow = "hidden";
      drawer.querySelector(".shop-drawer-close").focus();
    };
    const closeDrawer = () => {
      if (!drawerOpen) return;
      drawerOpen = false;
      drawer.classList.remove("is-open");
      mask.classList.remove("is-open");
      document.body.style.overflow = "";
      if (lastFocused && typeof lastFocused.focus === "function") lastFocused.focus();
    };
    document.querySelectorAll("[data-jianyu-open]").forEach((button) => button.addEventListener("click", openDrawer));
    mask.addEventListener("click", closeDrawer);
    drawer.querySelector(".shop-drawer-close").addEventListener("click", closeDrawer);
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && drawerOpen) closeDrawer();
    });

    const textarea = drawer.querySelector("#jy-input");
    const counter = drawer.querySelector(".jy-count");
    textarea.addEventListener("input", () => {
      counter.textContent = `${textarea.value.length} / 100 · 仅存本机`;
    });
    drawer.querySelector(".jy-write").addEventListener("submit", (event) => {
      event.preventDefault();
      const text = textarea.value.trim();
      if (!text) {
        textarea.focus();
        return;
      }
      const mine = loadMine();
      const now = new Date();
      const time = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, "0")}.${String(now.getDate()).padStart(2, "0")}`;
      mine.unshift({ text, time });
      saveMine(mine);
      textarea.value = "";
      counter.textContent = "0 / 100 · 仅存本机";
      renderWall();
      closeDrawer();
      showToast("已存入本机 · 墙下添了一笺");
    });

    renderWall();
  })();

  // 分享词境：不再常驻侧栏，改为页脚的行内按钮；AI 只代拟一句由站内词句组成的分享语
  (function initializeInlineShare() {
    const rows = [...document.querySelectorAll(".share-inline")];
    // 首页整屏叙事，分享放进页脚；内页在页末 NEXT 之后补一节；终幕的分享写在 HTML 里
    const isHome = document.body.classList.contains("home-page");
    const homeFooter = isHome ? document.querySelector(".site-footer") : null;
    const nextStep = !isHome ? document.querySelector(".next-step") : null;
    if (!rows.length && !homeFooter && !nextStep) return;
    const shareUrl = () => narrative ? location.href : location.href.split("#")[0];
    const pageTitle = document.title || "一梦江愁·李煜词境";
    const pageDesc = document.querySelector('meta[name="description"]')?.content || pageTitle;
    const shareText = `${pageTitle}｜${pageDesc}`;

    const toast = document.createElement("div");
    toast.className = "jy-toast";
    toast.setAttribute("role", "status");
    document.body.append(toast);
    let toastTimer = null;
    const showToast = (message) => {
      toast.textContent = message;
      toast.classList.add("is-show");
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toast.classList.remove("is-show"), 2200);
    };

    // 拟语浮笺：页脚与终幕共用
    const box = document.createElement("div");
    box.className = "share-draft-toast";
    box.setAttribute("role", "status");
    box.hidden = true;
    box.innerHTML = `<p class="share-draft-text"></p><div class="share-draft-actions"><button type="button" data-share-copy>复制这句</button><button type="button" data-share-close>收起</button></div>`;
    document.body.append(box);
    const draftText = box.querySelector(".share-draft-text");

    const writeClipboard = async (text) => {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        const helper = document.createElement("textarea");
        helper.value = text;
        helper.style.position = "fixed";
        helper.style.opacity = "0";
        document.body.appendChild(helper);
        helper.select();
        try { return document.execCommand("copy"); }
        catch { return false; }
        finally { helper.remove(); }
      }
    };

    const copyLink = async () => {
      showToast((await writeClipboard(shareUrl())) ? "词境链接已复制" : "复制失败，请手动复制地址栏链接");
    };

    const requestDraft = async (button) => {
      button.disabled = true;
      box.hidden = false;
      box.classList.remove("is-error");
      draftText.textContent = "梦客正在想一句……";
      try {
        const response = await fetch("/api/guide", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "share", message: pageTitle, page: pageTitle.split("｜")[0] })
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "请求失败");
        draftText.textContent = data.answer || "这一句，我一时没想好。";
      } catch (error) {
        box.classList.add("is-error");
        draftText.textContent = `暂时没接上：${error.message || "请稍后再试"}`;
      } finally {
        button.disabled = false;
      }
    };

    box.querySelector("[data-share-copy]").addEventListener("click", async () => {
      const text = draftText.textContent.trim();
      if (!text) return;
      showToast((await writeClipboard(`${text}\n${shareUrl()}`)) ? "分享语与链接已复制" : "复制失败，请手动选择文字");
      box.hidden = true;
    });
    box.querySelector("[data-share-close]").addEventListener("click", () => { box.hidden = true; });

    const shareButtonMarkup = `
      <button type="button" class="share-inline-btn" data-share="link">复制链接</button>
      <button type="button" class="share-inline-btn" data-share="system" hidden>系统分享</button>
      <button type="button" class="share-inline-btn" data-share="draft">请梦客拟分享语</button>`;

    const wireRow = (row) => {
      if (row.dataset.ready) return;
      row.dataset.ready = "1";
      const systemButton = row.querySelector('[data-share="system"]');
      if (systemButton && navigator.share) systemButton.hidden = false;
      row.querySelectorAll(".share-inline-btn").forEach((button) => {
        button.addEventListener("click", () => {
          const kind = button.dataset.share;
          if (kind === "link") { copyLink(); return; }
          if (kind === "system") {
            if (navigator.share) navigator.share({ title: pageTitle, text: shareText, url: shareUrl() }).catch(() => { });
            return;
          }
          if (kind === "draft") requestDraft(button);
        });
      });
    };

    if (nextStep) {
      const section = document.createElement("section");
      section.className = "share-section section-wrap";
      section.setAttribute("aria-label", "分享词境");
      section.innerHTML = `<div class="share-section-copy"><span class="section-kicker">SHARE <span>THE RIVER</span></span><p>把这一程春水，递给下一位读词的人。</p></div><div class="share-inline"></div>`;
      nextStep.after(section);
      rows.push(section.querySelector(".share-inline"));
    } else if (homeFooter) {
      const row = document.createElement("div");
      row.className = "share-inline share-inline-foot";
      row.setAttribute("aria-label", "分享词境");
      homeFooter.insertBefore(row, homeFooter.querySelector("a:last-of-type") || null);
      rows.push(row);
    }
    rows.forEach((row) => {
      if (!row.children.length) {
        row.innerHTML = shareButtonMarkup;
      }
      wireRow(row);
    });
  })();

  // 水墨行迹：月色故人页专属侧签。点击直接进入 map.html 新页面，加载后从右缘弹出。
  (function initializeMapTab() {
    if (!document.body.classList.contains("life-page")) return; // 仅月色故人页出现
    // 进入地图前记住来处页面与滚动位置，供地图页「返回词境」原路返回
    const rememberReturn = () => {
      try { sessionStorage.setItem("liyu-map-return", JSON.stringify({ href: location.href, scroll: window.scrollY })); } catch (error) { /* 隐私模式禁用存储时忽略 */ }
    };
    const gotoMap = () => { rememberReturn(); location.href = "map.html"; };
    // 首屏的「云游水墨行迹」按钮同样记录来处，返回时回到时间轴原位。
    document.querySelectorAll(".chapter-trail").forEach((link) => link.addEventListener("click", rememberReturn));
    const mapTab = document.createElement("button");
    mapTab.type = "button";
    mapTab.className = "shop-tab map-tab";
    mapTab.setAttribute("aria-label", "江山旧梦专属板块：进入水墨行迹，云游李煜生平地图");
    mapTab.innerHTML = "<span class=\"map-tab-seal\" aria-hidden=\"true\">迹</span>江山旧梦<small>水墨行迹 · 云游生平</small>";
    mapTab.addEventListener("click", gotoMap);

    // 本次会话首次进入时，在侧签旁浮出一次引导提示；入画或关掉后不再出现。
    const hintKey = "liyu:map-hint-seen";
    let hintSeen = false;
    try { hintSeen = sessionStorage.getItem(hintKey) === "1"; } catch (error) { hintSeen = false; }
    let hintTimer = 0;
    let hint = null;
    const dismissHint = () => {
      window.clearTimeout(hintTimer);
      try { sessionStorage.setItem(hintKey, "1"); } catch (error) { /* 忽略 */ }
      mapTab.classList.remove("is-hinting");
      if (!hint) return;
      hint.classList.remove("is-in");
      const node = hint;
      hint = null;
      window.setTimeout(() => node.remove(), 420);
    };
    if (!hintSeen) {
      hint = document.createElement("aside");
      hint.className = "map-hint";
      hint.setAttribute("role", "status");
      hint.setAttribute("aria-label", "水墨行迹提示");
      hint.innerHTML = "<span class=\"map-hint-kicker\">山水里的生平</span><strong>水墨行迹</strong><p>从金陵到北邙山，八个站点，一图入画。</p><button type=\"button\" class=\"map-hint-go\">入画云游 →</button><button type=\"button\" class=\"map-hint-close\" aria-label=\"关闭提示\">×</button>";
      hint.querySelector(".map-hint-go").addEventListener("click", () => { dismissHint(); gotoMap(); });
      hint.querySelector(".map-hint-close").addEventListener("click", dismissHint);
      mapTab.addEventListener("click", dismissHint);
      document.body.append(hint);
    }
    document.body.appendChild(mapTab);
    setTimeout(() => mapTab.classList.add("is-in"), 150); // 跳出动画
    if (hint) {
      mapTab.classList.add("is-hinting");
      setTimeout(() => hint?.classList.add("is-in"), 1150);
      hintTimer = setTimeout(dismissHint, 16000);
    }
  })();

  // 水墨行迹往返：地图页「返回词境」回到进入地图的那个页面与滚动位置，不再固定回首页
  (function initializeMapReturn() {
    const isLifePage = document.body.classList.contains("life-page");
    const isMapPage = document.body.classList.contains("map-page");
    // 回到月色故人后：读一次性标记，加载完成立即跳回离开时的位置
    if (isLifePage) {
      const pending = sessionStorage.getItem("liyu-scroll-restore");
      if (!pending) return;
      sessionStorage.removeItem("liyu-scroll-restore");
      window.addEventListener("load", () => {
        // 临时关掉平滑滚动，避免复位时一路滑过整段时间轴
        const root = document.documentElement;
        const previous = root.style.scrollBehavior;
        root.style.scrollBehavior = "auto";
        window.scrollTo(0, Number(pending) || 0);
        requestAnimationFrame(() => { root.style.scrollBehavior = previous; });
      });
      return;
    }
    if (!isMapPage) return;
    const back = document.getElementById("mapBack");
    if (!back) return;
    let saved = null;
    try { saved = JSON.parse(sessionStorage.getItem("liyu-map-return") || "null"); } catch (error) { saved = null; }
    if (!saved || typeof saved.href !== "string") return; // 直接打开地图页时仍回首页
    back.href = saved.href; // 中键/新标签打开也回到来处
    back.addEventListener("click", (event) => {
      // 左键与键盘激活时写入待复位滚动值；右键或组合键交给浏览器默认行为
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
      sessionStorage.setItem("liyu-scroll-restore", String(saved.scroll || 0));
    });
  })();

  // 入场须知：首次进入首页先提醒「戴耳机 / 多用滚轮 / 半沉浸」，关闭后本次会话不再出现
  (function initializeEnterNotice() {
    if (!document.body.classList.contains("home-page") || location.hash === "#umbrella") return;
    const notice = document.getElementById("enterNotice");
    if (!notice) return;
    const STORAGE_KEY = "liyu-enter-notice-seen";
    let seen = false;
    try { seen = sessionStorage.getItem(STORAGE_KEY) === "1"; } catch (error) { seen = false; }
    if (seen) return;
    const button = notice.querySelector(".enter-notice-btn");
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      notice.classList.remove("is-on");
      try { sessionStorage.setItem(STORAGE_KEY, "1"); } catch (error) { /* 隐私模式禁用存储时忽略 */ }
      window.setTimeout(() => { notice.hidden = true; }, 440);
      // 关闭后把键盘焦点交还封面按钮，避免焦点悬空
      document.querySelector(".book-open-button")?.focus({ preventScroll: true });
    };
    notice.hidden = false;
    requestAnimationFrame(() => notice.classList.add("is-on"));
    button?.focus({ preventScroll: true });
    button?.addEventListener("click", close);
    // 点卡片外空白或按 Esc 也可关闭，提示不会挡住进入封面
    notice.addEventListener("click", (event) => { if (event.target === notice) close(); });
    window.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || closed) return;
      event.preventDefault();
      close();
    });
  })();

  }
  initializePageContent();
})();

// 终幕：按钮和键盘只改变真实滚动位置，落字、续读进度和江上月影都跟随同一进度。
(() => {
  const scrollBox = document.querySelector(".finale-scroll");
  if (!scrollBox) return;
  const stage = scrollBox.querySelector(".finale-stage");
  const inner = stage.querySelector(".finale-inner");
  const advance = stage.querySelector(".finale-advance");
  const label = advance.querySelector("span");
  const actions = stage.querySelector(".finale-actions");
  const share = stage.querySelector(".finale-share");
  const moon = stage.querySelector(".finale-moon");
  const water = stage.querySelector(".finale-water");
  const ctx = water.getContext("2d");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const stops = [0, .30, .67, 1];
  const labels = ["轻触续读", "再读一段", "读至尾声"];
  let guided = false, p = 0, px = 0, py = 0, frame = 0, pointerMoved = false;
  let width, height, reflection, wave;

  // 碎金随月位、手势缓动，停下后只保留静态倒影，不常驻绘制循环。
  const drawWater = now => {
    if (!ctx || !width || !height) return;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = ctx.strokeStyle = "#ffe2a4";
    const x = reflection - px * 10;
    const age = wave ? (now - wave.at) / 1400 : 1;
    const reach = Math.min(148, width * .22);
    for (let i = 1; i < 150; i++) {
      const depth = (i + .74 * Math.sin(i * 9.2)) / 150;
      const phase = i * 13.63 + p * 8 + py;
      const spread = reach * (.18 + depth * .48);
      const cx = x + spread * Math.sin(i * 71) * (.6 + .4 * Math.cos(i * 4.2)) + 7 * Math.cos(phase);
      const drift = age < 1 ? Math.cos((cx - wave.x) * .105 - age * 15) * (1 - age) : 0;
      const glint = Math.pow(Math.sin(phase), 4);
      ctx.globalAlpha = (.06 + glint * .39) * Math.sin(Math.PI * depth);
      const length = spread * (.16 + .11 * Math.sin(i * 8.9));
      ctx.fillRect(cx - length / 2 + drift * 7, depth * height + drift * 2, length, .5 + depth);
    }
    if (age >= 1) { wave = null; return; }
    for (let i = 0; i < 3; i++) {
      const t = age - i * .11;
      if (t < 0) continue;
      const r = reach * (1 - (1 - t) ** 3);
      ctx.globalAlpha = .62 * (1 - age) ** 2;
      ctx.beginPath();
      ctx.ellipse(wave.x, wave.y, r, r * .16, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
  function update(now) {
    frame = 0;
    if (pointerMoved) {
      pointerMoved = false;
      scrollBox.style.setProperty("--px", px.toFixed(3));
      scrollBox.style.setProperty("--py", py.toFixed(3));
    }
    const range = document.documentElement.scrollHeight - innerHeight;
    const next = guided && range > 0 ? Math.min(1, Math.max(0, scrollY / range)) : 1;
    if (p !== next) {
      p = next;
      scrollBox.style.setProperty("--finale-p", p.toFixed(4));
      const atEnd = p >= .78;
      actions.inert = !atEnd;
      share.inert = p < .86;
      if (atEnd && document.activeElement === advance) actions.querySelector("a").focus({ preventScroll: true });
      advance.hidden = atEnd;
      if (!atEnd) {
        const text = labels[stops.findIndex(stop => stop > p + .012) - 1];
        if (label.textContent !== text) label.textContent = text;
      }
    }
    drawWater(now);
    if (wave) schedule();
  }
  const layout = () => {
    // 短屏、横屏或字号放大导致内容放不下时，整篇自然排开，避免被 sticky 舞台裁去。
    const available = innerHeight - document.querySelector(".site-header").offsetHeight;
    guided = !reduced.matches && inner.offsetHeight <= available;
    scrollBox.classList.toggle("is-guided", guided);
    if (!guided) {
      wave = null;
      px = py = 0;
      scrollBox.style.removeProperty("--px");
      scrollBox.style.removeProperty("--py");
    }
    width = water.clientWidth;
    height = water.clientHeight;
    reflection = moon.offsetLeft + moon.offsetWidth / 2;
    const scale = Math.min(devicePixelRatio, 2);
    water.width = Math.round(width * scale);
    water.height = Math.round(height * scale);
    ctx?.setTransform(scale, 0, 0, scale, 0, 0);
    p = -1;
    schedule();
  };
  const turn = back => {
    const stop = back ? stops.filter(value => value < p - .012).pop() : stops.find(value => value > p + .012);
    if (stop === undefined) return;
    window.scrollTo({ top: stop * (document.documentElement.scrollHeight - innerHeight), behavior: "smooth" });
  };
  const ripple = (x, y) => {
    if (!ctx) return;
    wave = { x, y, at: performance.now() };
    schedule();
  };
  stage.addEventListener("click", event => {
    if (!guided || event.target.closest("a,.finale-share")) return;
    if (!event.target.closest(".finale-advance") && window.getSelection()?.isCollapsed === false) return;
    const y = event.clientY - water.getBoundingClientRect().top;
    ripple(event.detail ? event.clientX : reflection, y > 0 ? y : height * .45);
    if (!advance.hidden) turn(false);
  });
  document.addEventListener("keydown", event => {
    if (!guided || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (!event.target.matches("body,#main-content,.finale-advance,.finale-actions a")) return;
    const back = event.key === "ArrowLeft";
    const read = (event.key === "Enter" || event.key === " ") && event.target.matches("body,#main-content");
    if (!back && (advance.hidden || !(read || event.key === "ArrowRight"))) return;
    event.preventDefault();
    if (event.repeat) return;
    ripple(reflection, height * .45);
    turn(back);
  });
  stage.addEventListener("pointermove", event => {
    if (!guided || event.pointerType !== "mouse") return;
    px = event.clientX / innerWidth * 2 - 1;
    py = event.clientY / innerHeight * 2 - 1;
    pointerMoved = true;
    const y = event.clientY - water.getBoundingClientRect().top;
    if (y > 0 && (!wave || performance.now() - wave.at > 420)) ripple(event.clientX, y);
    schedule();
  }, { passive: true });
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", layout);
  reduced.addEventListener("change", layout);
  if ("ResizeObserver" in window) new ResizeObserver(layout).observe(inner);
  layout();
})();

// 终幕页尾声配乐：finale.html 不挂全站背景音乐（.background-audio），进入即淡入独立尾声曲；
// 循环交界交叉淡化，页头开关淡出/淡入，音量沿用全站滑杆设置；
// 尊重全局静音（liyu-audio-enabled=false 则不自动播，显示"点击开启"）；不写背景音乐进度键，
// 返回首页后原曲仍从上次进度接续。浏览器自动播放策略拦截时由首次点击/按键兜底触发。
(() => {
  const finaleAudio = document.querySelector(".finale-audio");
  if (!finaleAudio) return;
  const positionKey = "liyu-finale-theme-time";
  const transferKey = "liyu-finale-theme-transfer";
  const shouldResume = sessionStorage.getItem(transferKey) === "1";
  const savedPosition = shouldResume ? Number(sessionStorage.getItem(positionKey) || 0) : 0;
  sessionStorage.removeItem(transferKey);
  sessionStorage.removeItem(positionKey);
  const finaleButtons = document.querySelectorAll(".sound-toggle");
  const finaleSlider = document.querySelector(".volume-slider");
  let finaleEnabled = sessionStorage.getItem("liyu-audio-enabled") !== "false";
  const updateFinale = (playing, message) => {
    finaleButtons.forEach((button) => {
      button.setAttribute("aria-pressed", String(playing));
      button.setAttribute("aria-label", playing ? "关闭背景音乐" : "开启背景音乐");
      const status = button.querySelector(".sound-status");
      if (status) status.textContent = message || (playing ? "音乐开启" : "音乐关闭");
    });
  };
  const savedFinaleVolume = sessionStorage.getItem("liyu-audio-volume");
  if (finaleSlider && savedFinaleVolume !== null) finaleSlider.value = savedFinaleVolume;
  const finaleMusic = window.liyuAudio.createLoopingPlayer(finaleAudio, { crossfade: 3 });
  finaleMusic.setVolume(Number(finaleSlider?.value || 0.32));
  finaleMusic.onTime((element) => {
    sessionStorage.setItem(positionKey, String(element.currentTime));
  });
  window.addEventListener("pagehide", () => {
    sessionStorage.setItem(positionKey, String(finaleMusic.currentTime()));
  });
  const playFinale = () => {
    finaleMusic.play({ fade: 3000 }).then(() => {
      if (finaleMusic.isPlaying()) updateFinale(true);
    }).catch(() => updateFinale(false, "点击开启"));
  };
  let finaleInitialized = false;
  const initializeFinaleMusic = () => {
    if (finaleInitialized) return;
    finaleInitialized = true;
    if (savedPosition > 0) {
      const duration = finaleAudio.duration;
      finaleMusic.seek(Number.isFinite(duration) && duration > 0 ? savedPosition % duration : savedPosition);
    }
    if (finaleEnabled) playFinale();
    else updateFinale(false, "点击开启");
  };
  if (savedPosition > 0 && finaleAudio.readyState < 1) {
    finaleAudio.addEventListener("loadedmetadata", initializeFinaleMusic, { once: true });
    finaleAudio.addEventListener("error", initializeFinaleMusic, { once: true });
    window.setTimeout(initializeFinaleMusic, 3000);
  } else {
    initializeFinaleMusic();
  }
  document.addEventListener("pointerdown", event => {
    if (finaleEnabled && !finaleMusic.isPlaying() && !event.target.closest(".sound-toggle")) playFinale();
  }, { once: true });
  document.addEventListener("keydown", (event) => {
    if (finaleEnabled && !finaleMusic.isPlaying() && !event.target.closest("input, textarea, button, a")) playFinale();
  }, { once: true });
  if (finaleSlider) finaleSlider.addEventListener("input", () => {
    finaleMusic.setVolume(Number(finaleSlider.value));
    sessionStorage.setItem("liyu-audio-volume", finaleSlider.value);
  });
  finaleButtons.forEach((button) => button.addEventListener("click", () => {
    finaleEnabled = !finaleMusic.isPlaying();
    sessionStorage.setItem("liyu-audio-enabled", String(finaleEnabled));
    if (finaleEnabled) playFinale();
    else {
      updateFinale(false);
      finaleMusic.pause({ fade: 380 });
    }
  }));
})();

// 南唐卷首「词间一戏 · 拾字成句」：字笺按原句次序拾取，五阕皆圆后显示阅读入口。
// 仅在卷首的 .verse-game 内运行，不触碰入场动画与既有交互。
(() => {
  const game = document.querySelector(".verse-game");
  if (!game) return;
  const ROUNDS = [
    { name: "第一阕 · 虞美人", title: "虞美人", caption: "春花秋月何时了，往事知多少。", tiles: ["春花", "秋月", "何时了", "往事", "知多少"] },
    { name: "第二阕 · 相见欢", title: "相见欢", caption: "剪不断，理还乱，是离愁。别是一般滋味在心头。", tiles: ["剪不断", "理还乱", "是离愁", "别是", "一般滋味", "在心头"] },
    { name: "第三阕 · 浪淘沙令", title: "浪淘沙令", caption: "流水落花春去也，天上人间。", tiles: ["流水", "落花", "春去也", "天上", "人间"] },
    // 第四阕《清平乐·别来春半》：字笺多一张，接续全戏
    { name: "第四阕 · 清平乐", title: "清平乐", caption: "离恨恰如春草，更行更远还生。", tiles: ["离恨", "恰如", "春草", "更行", "更远", "还生"] },
    // 第五阕《破阵子·四十年来家国》：句长笺少，难度回落，收在亡国之痛上
    { name: "第五阕 · 破阵子", title: "破阵子", caption: "四十年来家国，三千里地山河。", tiles: ["四十年来", "家国", "三千里地", "山河"] }
  ];
  const stage = game.querySelector(".verse-stage");
  const roundName = game.querySelector(".verse-round-name");
  const dots = Array.from(game.querySelectorAll(".verse-round-dots i"));
  const assemble = game.querySelector(".verse-assemble");
  const pool = game.querySelector(".verse-pool");
  const feedback = game.querySelector(".verse-feedback");
  const doneList = game.querySelector(".verse-done");
  const gameLink = game.querySelector(".verse-game-link");
  const shuffleButton = game.querySelector(".verse-shuffle");
  const restartButton = game.querySelector(".verse-restart");
  const finale = game.querySelector(".verse-finale");
  if (!stage || !roundName || !assemble || !pool) return;

  let roundIndex = 0;
  let picked = 0;
  let locked = false;
  let roundToken = 0;

  const setFeedback = (message, state) => {
    if (!feedback) return;
    feedback.textContent = message;
    feedback.classList.toggle("is-ok", state === "ok");
    feedback.classList.toggle("is-err", state === "err");
  };
  const shuffled = (list) => {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };
  const renderDots = () => {
    dots.forEach((dot, i) => dot.classList.toggle("is-on", i < roundIndex || (i === roundIndex && roundIndex < ROUNDS.length)));
  };
  const renderRound = () => {
    const round = ROUNDS[roundIndex];
    picked = 0;
    locked = false;
    roundName.textContent = round.name;
    assemble.classList.remove("is-complete");
    assemble.innerHTML = "";
    pool.innerHTML = "";
    shuffled(round.tiles.map((text, order) => ({ text, order }))).forEach(({ text, order }) => {
      const tile = document.createElement("button");
      tile.type = "button";
      tile.className = "verse-tile";
      tile.textContent = text;
      tile.dataset.order = String(order);
      tile.addEventListener("click", () => pickTile(tile));
      pool.appendChild(tile);
    });
    renderDots();
    setFeedback("", "");
  };
  const completeRound = () => {
    locked = true;
    assemble.classList.add("is-complete");
    const round = ROUNDS[roundIndex];
    if (doneList) {
      const item = document.createElement("li");
      const title = document.createElement("b");
      title.textContent = round.title;
      item.append(title, document.createTextNode(round.caption));
      doneList.appendChild(item);
    }
    dots.forEach((dot, i) => dot.classList.toggle("is-on", i <= roundIndex));
    if (roundIndex >= ROUNDS.length - 1) {
      roundName.textContent = "五阕皆圆 · 词心已拾回";
      setFeedback("五阕皆圆。散落的句子，都归了位。", "ok");
      if (gameLink) gameLink.hidden = false;
      // 末阕落定后稍等一拍，让玩家看清最后一句，再让墨色自顶流下、贺词浮现
      window.setTimeout(() => {
        finale?.removeAttribute("inert"); // 贺词此刻才进入无障碍树，可被读到、可点「再拾一遍」
        stage.classList.add("is-finale");
      }, 620);
      return;
    }
    setFeedback("一阕已圆——下一句，还在水面等你。", "ok");
    const token = ++roundToken;
    window.setTimeout(() => {
      if (token !== roundToken) return;
      roundIndex += 1;
      renderRound();
    }, 1400);
  };
  const pickTile = (tile) => {
    if (locked || tile.classList.contains("is-taken")) return;
    const round = ROUNDS[roundIndex];
    if (Number(tile.dataset.order) !== picked) {
      tile.classList.remove("is-wrong");
      void tile.offsetWidth;
      tile.classList.add("is-wrong");
      tile.addEventListener("animationend", () => tile.classList.remove("is-wrong"), { once: true });
      setFeedback("顺序还差一点——再读一遍这句词。", "err");
      return;
    }
    tile.classList.add("is-taken");
    tile.disabled = true;
    const placed = document.createElement("span");
    placed.className = "verse-placed";
    placed.textContent = round.tiles[picked];
    assemble.appendChild(placed);
    picked += 1;
    setFeedback(picked < round.tiles.length ? "落字成句。" : "", "ok");
    if (picked >= round.tiles.length) completeRound();
  };
  shuffleButton?.addEventListener("click", () => {
    if (locked) return;
    const remaining = Array.from(pool.querySelectorAll(".verse-tile:not(.is-taken)"));
    shuffled(remaining).forEach((tile) => pool.appendChild(tile));
    setFeedback("字笺已随水重洗。", "");
  });
  // 重来：收起墨色贺词、清空拾得录，回到首阕
  const restartGame = () => {
    roundToken += 1;
    roundIndex = 0;
    stage.classList.remove("is-finale");
    finale?.setAttribute("inert", ""); // 收起贺词时重新移出无障碍树
    if (doneList) doneList.innerHTML = "";
    if (gameLink) gameLink.hidden = true;
    renderRound();
    setFeedback("从首阕重来。", "");
  };
  restartButton?.addEventListener("click", restartGame);
  // 贺词里的「再拾一遍」与上方的「从首阕重来」同一逻辑
  game.querySelector(".verse-finale-again")?.addEventListener("click", restartGame);
  renderRound();
})();

// 首页叙事主线「五折引子」：滚动入视淡入 + 墨线描边。独立于既有 reveal 体系，仅作用于 .narrative-thread。
(() => {
  const threads = document.querySelectorAll(".narrative-thread");
  if (!threads.length) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) {
    threads.forEach((el) => el.classList.add("is-visible"));
    return;
  }
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-visible");
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.35, rootMargin: "0px 0px -6% 0px" });
  threads.forEach((el) => observer.observe(el));
})();

// 首页结尾「心情河灯」：mood 表单投递成功时，放一盏载有心事的灯顺水流去。
// capture 阶段监听，抢在既有处理清空文本框之前读取内容；reduced-motion 不放灯。
(() => {
  const moodForm = document.querySelector(".mood-form");
  const river = document.querySelector(".closing-river");
  if (!moodForm || !river) return;
  moodForm.addEventListener("submit", () => {
    const field = document.getElementById("mood");
    const text = (field?.value || "").trim();
    if (!text) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const lantern = document.createElement("span");
    lantern.className = "mood-lantern";
    const img = document.createElement("img");
    img.src = "assets/image/hero-lantern-7.png";
    img.alt = "";
    const label = document.createElement("b");
    label.textContent = text.length > 14 ? `${text.slice(0, 14)}…` : text;
    lantern.append(img, label);
    lantern.style.setProperty("--ml-dur", `${(11 + Math.random() * 4).toFixed(1)}s`);
    lantern.style.bottom = `${(8 + Math.random() * 16).toFixed(0)}px`;
    river.appendChild(lantern);
    lantern.addEventListener("animationend", () => lantern.remove());
  }, true);
})();

// ================= 首页整屏舞台重塑（f76）：一幕一景 · 自纵深飞来切幕 + three.js 氛围长卷 + 拖动墨痕 =================
// 只作用于首页（.home-page）；入场动画、既有区块、样式与链接全部保留，其他页面不受影响。
// 骨架：main > .home-stage > 6 个 .scene（各含 .scene-wrap / .scene-content / 折子幕眉） + .stage-rail 章节。
// 换幕时新幕自 Z 轴深处（顺读）或近处（回读）飞来落定，幕内标题/正文/卡片错落跟进（见 style.css f76 段）。
(() => {
  const body = document.body;
  if (!body.classList.contains("home-page")) return;
  const main = document.getElementById("main-content");
  if (!main) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const finePointer = window.matchMedia("(pointer: fine)").matches;
  const desktopLayout = window.matchMedia("(min-width: 761px)").matches;

  /* ---------- 一、整屏舞台与幕 ---------- */
  const stage = main.querySelector(".home-stage");
  if (!stage) return;
  const scenes = Array.from(stage.querySelectorAll(".scene"));
  if (scenes.length < 3) return;
  const railButtons = Array.from(main.querySelectorAll(".stage-rail button"));
  const stageCam = stage.querySelector(".stage-cam");
  const stageCut = stage.querySelector(".stage-cut");
  const stageWash = stage.querySelector(".stage-wash");
  document.body.classList.add("stage-mode");
  // 入场（翻书/抵达序章）期间不接管任何叙事互动：书已翻开且抵达序章落幕才算就绪
  const narrativeReady = () => body.classList.contains("book-opened") && !body.classList.contains("arrival-lock");

  /* ---------- 二、氛围基调（每幕一种水色墨意） ---------- */
  // cam = 每一幕的摄影机机位（DCC 里的一台推轨）：x 横移、y 升降、z 推拉、roll 滚转、fov 焦段
  const FOLD_MOOD = (a, cam) => ({ a, b: 0xf4efe3, speed: 0.45, dirY: 0.05, opacity: 0.55, size: 0.85, name: "折白", cam });
  const MOODS = [
    { a: 0xaebfb2, b: 0xe3e9de, speed: 0.8, dirY: 0.10, opacity: 0.75, size: 1.0, name: "月白", cam: { x: 0, y: 0, z: 0, roll: 0, fov: 46 } },       // 0 序幕 · 月下故园
    FOLD_MOOD(0xd9cfb4, { x: 0, y: 0, z: 60, roll: 0, fov: 44 }),                                                                                     // 1 第一折 识其人
    { a: 0xc2ac8a, b: 0xe9dfc8, speed: 0.6, dirY: 0.06, opacity: 0.65, size: 0.9, name: "纸暖", cam: { x: -150, y: 58, z: -110, roll: -0.8, fov: 45 } },  // 2 识人 · 纸暖
    FOLD_MOOD(0xd3c6a8, { x: 40, y: -24, z: 120, roll: 0.3, fov: 43 }),                                                                                // 3 第二折 读其词
    { a: 0x7e9385, b: 0xd3dcd0, speed: 0.9, dirY: 0.12, opacity: 0.8, size: 1.0, name: "墨绿", cam: { x: 165, y: -44, z: -215, roll: 0.9, fov: 47 } },   // 4 读词 · 墨绿
    FOLD_MOOD(0xc9d2c8, { x: -36, y: 20, z: 90, roll: -0.28, fov: 44 }),                                                                               // 5 第三折 拾其句
    { a: 0x8aa69e, b: 0xd2e1d9, speed: 1.2, dirY: -0.16, opacity: 0.85, size: 0.95, name: "水青", cam: { x: -78, y: 70, z: -300, roll: -0.6, fov: 45.5 } }, // 6 拾句 · 水流
    FOLD_MOOD(0xd8c3a0, { x: 28, y: -18, z: 150, roll: 0.25, fov: 43.5 }),                                                                             // 7 第四折 听回响
    { a: 0xc9a26f, b: 0xead9b6, speed: 0.7, dirY: 0.34, opacity: 0.8, size: 0.8, name: "灯金", cam: { x: 132, y: -62, z: -380, roll: 0.85, fov: 47.5 } }, // 8 回响 · 灯上浮
    FOLD_MOOD(0xc6ccd2, { x: 0, y: 0, z: 110, roll: 0, fov: 44 }),                                                                                     // 9 第五折 留一笔
    { a: 0x93a5ad, b: 0xd9e0e1, speed: 1.05, dirY: -0.4, opacity: 0.85, size: 0.9, name: "江灰", cam: { x: 6, y: 18, z: -450, roll: 0.15, fov: 46 } }    // 10 留笔 · 江下行
  ];
  let moodTarget = MOODS[0];
  /* ---------- 二之一、换幕导演：一幕一景，新幕自纵深飞来 ---------- */
  const STAGGER_SEL = [
    ".hero-copy > .eyebrow", ".hero-copy > h1", ".hero-copy > .hero-intro",
    ".hero-copy > .hero-actions", ".hero-copy > .hero-verse",
    ".intro-poet", ".intro-heading", ".intro-card",
    ".feature-head", ".poem-card",
    ".verse-game-head", ".verse-stage", ".verse-scroll",
    ".afterlife-copy",
    ".closing > div:not(.closing-pine)", ".mood-form",
    ".nt-kicker", ".nt-line", ".nt-glyph",
    ".fold-kicker", ".fold-line", ".fold-rule", ".fold-seal"
  ].join(",");
  let current = 0;
  let busy = false;
  let settleTimer = 0;
  let staggerTimer = 0;
  let cutTimer = 0;
  let washTimer = 0;
  let camKick = 0;
  let rollKick = 0;

  // 章节栏只标六个分部：0 为序幕，其后每两幕（折子幕 + 内容幕）算一章
  const railIndexFor = (idx) => (idx === 0 ? 0 : Math.ceil(idx / 2));
  const updateRail = (idx) => {
    const active = railIndexFor(idx);
    railButtons.forEach((btn, i) => {
      const on = i === active;
      btn.classList.toggle("is-on", on);
      if (on) btn.setAttribute("aria-current", "step");
      else btn.removeAttribute("aria-current");
    });
  };
  // 清 stagger：默认全清；传 scene 则保留该幕（落定后仍要留着 is-settled 让字句停在可见态）
  const clearStagger = (keepScene) => {
    stage.querySelectorAll(".stg").forEach((node) => {
      if (keepScene && keepScene.contains(node)) return;
      node.classList.remove("stg");
      node.style.removeProperty("--i");
      node.style.removeProperty("--sx");
      node.style.transform = "";
    });
    scenes.forEach((scene) => {
      if (scene === keepScene) return;
      scene.classList.remove("stg-run");
    });
  };
  const prepStagger = (scene) => {
    Array.from(scene.querySelectorAll(STAGGER_SEL)).forEach((node, i) => {
      node.style.transform = ""; // 清掉词卡的悬停倾斜，交还给 stagger
      node.classList.add("stg");
      node.style.setProperty("--i", String(i));
      if (node.classList.contains("poem-card")) node.style.setProperty("--sx", i % 2 ? "90px" : "-90px");
    });
  };

  /* 换幕语法：一幕一种镜头运动，别让每一幕都"飞来" */
  // 0→1 改用叠化（原先的"穿框纸窗"会在首幕留下一个突兀的纸色矩形，已移除）
  // 十个幕隙各给一种镜头语法：叠化之后依次是横移、升幕、纵深、翻页，折子幕与内容幕交替用不同调度
  const SEQ = ["dissolve", "slide", "rise", "turn", "depth", "dissolve", "slide", "rise", "turn", "depth"];
  const MOVES = {
    dissolve: {
      enter: { z: "-90px", s: "1.05", b: "15px", dur: 1.34, ease: "cubic-bezier(.32,.68,.2,1)" },
      exit: { z: "170px", s: "1.07", b: "18px", dur: 1.02 }
    },
    slide: {
      enter: { x: "17vw", yr: "-9deg", z: "-140px", s: ".97", b: "13px", dur: 1.14, ease: "cubic-bezier(.18,.9,.2,1)" },
      exit: { x: "-30vw", yr: "8deg", z: "90px", s: "1.04", b: "20px", dur: ".96" }
    },
    rise: {
      enter: { y: "18vh", z: "-60px", s: "1.01", b: "12px", dur: 1.16, ease: "cubic-bezier(.2,.86,.2,1)" },
      exit: { y: "-22vh", z: "120px", s: "1.05", b: "18px", dur: ".96" }
    },
    turn: {
      enter: { x: "10vw", yr: "-15deg", z: "60px", s: ".98", b: "14px", ox: "0%", dur: 1.12, ease: "cubic-bezier(.22,.92,.2,1)" },
      exit: { x: "-10vw", yr: "12deg", z: "70px", s: "1.02", b: "16px", ox: "100%", dur: ".96" }
    },
    depth: {
      enter: { y: "6vh", z: "-760px", s: ".88", b: "20px", dur: 1.2, ease: "cubic-bezier(.16,.86,.24,1)" },
      exit: { y: "-12vh", z: "400px", s: "1.17", b: "22px", dur: ".96" }
    }
  };
  const FX_VARS = ["--ex", "--ey", "--ez", "--exr", "--eyr", "--ezr", "--es", "--eb", "--ox", "--oy", "--et", "--ec", "--ed",
    "--dx", "--dy", "--dz", "--dyr", "--dzr", "--ds", "--db", "--xt"];
  const clearFx = (el) => {
    FX_VARS.forEach((name) => el.style.removeProperty(name));
    el.classList.remove("is-enter", "is-settled", "is-exit");
  };
  const neg = (value) => {
    if (!value) return "0";
    const m = /^(-?[\d.]+)(.*)$/.exec(value);
    return m ? (parseFloat(m[1]) * -1) + m[2] : value;
  };
  const mirror = (frame) => Object.assign({}, frame, {
    x: neg(frame.x), y: neg(frame.y), yr: neg(frame.yr), zr: neg(frame.zr),
    ox: frame.ox === "0%" ? "100%" : frame.ox === "100%" ? "0%" : frame.ox
  });
  const setEnter = (el, frame) => {
    el.style.setProperty("--ex", frame.x || "0");
    el.style.setProperty("--ey", frame.y || "0");
    el.style.setProperty("--ez", frame.z || "0");
    el.style.setProperty("--eyr", frame.yr || "0deg");
    el.style.setProperty("--ezr", frame.zr || "0deg");
    el.style.setProperty("--es", frame.s || "1");
    el.style.setProperty("--eb", frame.b || "12px");
    el.style.setProperty("--ox", frame.ox || "50%");
    el.style.setProperty("--oy", frame.oy || "50%");
    el.style.setProperty("--et", (frame.dur || 1.1) + "s");
    el.style.setProperty("--ec", frame.ease || "cubic-bezier(.2,.9,.24,1)");
    el.style.setProperty("--ed", frame.delay || "0s");
    el.classList.add("is-enter");
  };
  const setExit = (el, frame) => {
    el.style.setProperty("--dx", frame.x || "0");
    el.style.setProperty("--dy", frame.y || "0");
    el.style.setProperty("--dz", frame.z || "0");
    el.style.setProperty("--dyr", frame.yr || "0deg");
    el.style.setProperty("--dzr", frame.zr || "0deg");
    el.style.setProperty("--ds", frame.s || "1");
    el.style.setProperty("--db", frame.b || "20px");
    el.style.setProperty("--ox", frame.ox || "50%");
    el.style.setProperty("--oy", frame.oy || "50%");
    el.style.setProperty("--xt", (frame.dur || ".95") + "s");
    el.classList.add("is-exit");
  };
  const go = (next) => {
    if (busy || next === current || next < 0 || next >= scenes.length) return;
    if (!narrativeReady()) return;
    busy = true;
    const dir = next > current ? 1 : -1;
    const from = scenes[current];
    const to = scenes[next];
    const kind = SEQ[Math.min(current, next)] || "dissolve";
    const move = MOVES[kind] || MOVES.dissolve;
    window.clearTimeout(settleTimer);
    window.clearTimeout(staggerTimer);
    clearStagger();
    // 镜头调度：换幕瞬间给摄影机一记推轨冲动
    camKick += dir > 0 ? -170 : 150;
    rollKick += dir > 0 ? 160 : -140;
    // 顺读＝洗白过曝（新幕从白里显影）；回读＝快门暗角收回
    if (dir > 0 && stageWash) {
      window.clearTimeout(washTimer);
      stageWash.classList.remove("is-on");
      void stageWash.offsetWidth;
      stageWash.classList.add("is-on");
      washTimer = window.setTimeout(() => stageWash.classList.remove("is-on"), 1000);
    } else if (stageCut) {
      window.clearTimeout(cutTimer);
      stageCut.classList.add("is-on");
      cutTimer = window.setTimeout(() => stageCut.classList.remove("is-on"), 230);
    }
    scenes.forEach((scene, i) => { scene.style.zIndex = i === next ? "3" : i === current ? "2" : ""; });

    clearFx(to);
    to.classList.add("is-live");
    setEnter(to, dir > 0 ? move.enter : mirror(move.enter));
    prepStagger(to);

    from.classList.add("is-exit");
    setExit(from, dir > 0 ? move.exit : mirror(move.exit));

    void to.offsetWidth; // 先落定起始态，再开启动画
    to.classList.add("is-settled", "stg-run");
    // 氛围层同步一振：云雾向后退去再归于平静
    pulse = Math.min(1, pulse + 0.5);
    wind.y += dir > 0 ? -0.26 : 0.22;
    wind.x += (Math.random() - 0.5) * 0.08;
    current = next;
    moodTarget = MOODS[next] || MOODS[0];
    body.dataset.act = String(next);
    updateRail(next);
    hideHint(); // 切幕瞬间先收起旧提示
    scheduleHint(next); // 落定后在新一幕重新招手（最后一幕不再提示）
    settleTimer = window.setTimeout(() => {
      from.classList.remove("is-live");
      from.style.zIndex = "";
      clearFx(from);
      to.style.zIndex = "";
      clearFx(to);
      const box = to.querySelector(".scene-content");
      if (box) box.scrollTop = 0;
      busy = false;
    }, 1260);
    staggerTimer = window.setTimeout(() => { if (current === next) clearStagger(to); }, 1900);
  };

  const canScrollContent = (scene, dir) => {
    const box = scene.querySelector(".scene-content");
    if (!box || box.scrollHeight <= box.clientHeight + 2) return false;
    return dir > 0
      ? box.scrollTop + box.clientHeight < box.scrollHeight - 2
      : box.scrollTop > 2;
  };
  const step = (dir) => {
    if (!narrativeReady() || busy) return false;
    if (canScrollContent(scenes[current], dir)) return false; // 幕内还有内容：交还原生滚动
    const next = current + dir;
    if (next < 0 || next >= scenes.length) return false;
    go(next);
    return true;
  };

  updateRail(0);
  body.dataset.act = "0";
  moodTarget = MOODS[0];

  // 滚动提示：除最后一幕（留言幕）外，每一幕静置时都招手，提醒用滚轮继续向下
  const stageHint = main.querySelector(".stage-hint");
  let hintTimer = 0;
  const hideHint = () => { window.clearTimeout(hintTimer); stageHint?.classList.remove("is-on"); };
  // 为某一幕预约提示：落定 delay 毫秒后，若仍停在该幕且不在切幕动画中，就显示
  const scheduleHint = (idx, delay = 1800) => {
    window.clearTimeout(hintTimer);
    if (!stageHint) return;
    if (idx >= scenes.length - 1) { stageHint.classList.remove("is-on"); return; } // 最后一幕不再提示向下
    hintTimer = window.setTimeout(() => {
      if (narrativeReady() && current === idx && !busy) stageHint.classList.add("is-on");
    }, delay);
  };
  // 等入场真正结束后，为首幕排一次提示；未就绪则每 0.9s 重试
  const hintTick = () => {
    if (narrativeReady()) { scheduleHint(current, 900); return; }
    window.setTimeout(hintTick, 900);
  };
  window.setTimeout(hintTick, 1200);

  /* 输入：滚轮 / 键盘 / 触控 / 右侧章节 */
  let lastWheelAt = 0;
  if (desktopLayout && finePointer) {
    // 抽屉/AI 面板/弹窗打开时，滚轮与键盘只归它们，首页不切幕
    const overlayOpen = () => !!document.querySelector(".shop-drawer.is-open, .shop-mask.is-open, .ai-guide-panel.is-on, dialog[open]");
    const inGuide = (target) => !!(target && target.closest && target.closest(".ai-guide-root"));
    window.addEventListener("wheel", (event) => {
      if (!narrativeReady() || event.ctrlKey || !event.deltaY) return;
      if (overlayOpen() || inGuide(event.target)) return; // 面板内的滚轮交给面板自己，不切幕
      const dir = event.deltaY > 0 ? 1 : -1;
      if (canScrollContent(scenes[current], dir)) return;
      event.preventDefault();
      if (busy || performance.now() - lastWheelAt < 720) return;
      if (step(dir)) lastWheelAt = performance.now();
    }, { passive: false });
    window.addEventListener("keydown", (event) => {
      if (!narrativeReady() || busy) return;
      if (overlayOpen() || inGuide(event.target)) return; // 面板内键盘翻页不接管
      if (event.target.closest("input, textarea, select, [contenteditable]")) return;
      const dir = event.key === "PageDown" || event.key === "ArrowDown" || event.key === " " ? 1
        : event.key === "PageUp" || event.key === "ArrowUp" ? -1 : 0;
      if (!dir) return;
      if (canScrollContent(scenes[current], dir)) return;
      if (step(dir)) event.preventDefault();
    });
  }
  let touchY = 0;
  let touchAt = 0;
  window.addEventListener("touchstart", (event) => {
    if (event.touches.length !== 1) return;
    touchY = event.touches[0].clientY;
    touchAt = performance.now();
  }, { passive: true });
  window.addEventListener("touchend", (event) => {
    if (!narrativeReady() || busy) return;
    if (event.target && event.target.closest && event.target.closest(".ai-guide-root, .shop-drawer")) return; // 面板/抽屉内滑动不切幕
    const end = event.changedTouches && event.changedTouches[0];
    if (!end) return;
    const dy = end.clientY - touchY;
    if (performance.now() - touchAt > 760 || Math.abs(dy) < 56) return;
    const dir = dy < 0 ? 1 : -1;
    if (canScrollContent(scenes[current], dir)) return;
    step(dir);
  }, { passive: true });
  railButtons.forEach((btn) => {
    btn.addEventListener("click", () => go(Number(btn.dataset.go)));
  });
  /* 微互动：词卡随光标轻倾（桌面端）——位移交给 CSS translate，倾斜写在这层 transform 上 */
  if (finePointer) {
    stage.querySelectorAll(".poem-card").forEach((card) => {
      card.addEventListener("pointermove", (event) => {
        const rect = card.getBoundingClientRect();
        const dx = (event.clientX - rect.left) / rect.width - 0.5;
        const dy = (event.clientY - rect.top) / rect.height - 0.5;
        card.style.transform = "perspective(760px) rotateX(" + (-dy * 6).toFixed(2) + "deg) rotateY(" + (dx * 8).toFixed(2) + "deg) scale(1.025)";
      });
      card.addEventListener("pointerleave", () => { card.style.transform = ""; });
    });
  }

  /* ---------- 四、three.js 立体雾场：一台摄影机在雾里推轨，六幕各有机位 ---------- */
  const wind = { x: 0, y: 0 };
  const pointerTarget = { x: 0, y: 0 };
  const pointerLerp = { x: 0, y: 0 };
  let pulse = 0;
  let atmosphere = null;
  const camNow = { x: 0, y: 0, z: 0, roll: 0, fov: 46 };
  let lastTick = 0;
  function initAtmosphere() {
    if (typeof THREE === "undefined") return;
    try {
      const canvas = document.createElement("canvas");
      canvas.className = "scene-atmosphere";
      canvas.setAttribute("aria-hidden", "true");
      body.appendChild(canvas);
      const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: "low-power" });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      renderer.setClearColor(0x000000, 0);
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 20, 40000);
      camera.position.set(0, 0, 0);

      /* 雾团：径向渐变软斑按深度散开；摄影机一横一推，近雾走得快、远雾走得慢，视差便出来了 */
      const blobCanvas = document.createElement("canvas");
      blobCanvas.width = blobCanvas.height = 256;
      const blobCtx = blobCanvas.getContext("2d");
      const blobGrad = blobCtx.createRadialGradient(128, 128, 0, 128, 128, 128);
      blobGrad.addColorStop(0, "rgba(255,255,255,.62)");
      blobGrad.addColorStop(.42, "rgba(255,255,255,.24)");
      blobGrad.addColorStop(1, "rgba(255,255,255,0)");
      blobCtx.fillStyle = blobGrad;
      blobCtx.fillRect(0, 0, 256, 256);
      const blobTex = new THREE.CanvasTexture(blobCanvas);
      blobTex.minFilter = THREE.LinearFilter;
      const fogLayers = [];
      for (let i = 0; i < 16; i++) {
        const mesh = new THREE.Mesh(
          new THREE.PlaneGeometry(1, 1),
          new THREE.MeshBasicMaterial({ map: blobTex, color: 0xeef0e8, transparent: true, opacity: 0.05 + Math.random() * 0.05, depthWrite: false, depthTest: false })
        );
        const z = -900 - Math.random() * 4200;
        const dist = Math.abs(z);
        mesh.position.set((Math.random() - .5) * dist * 0.85, (Math.random() - .5) * dist * 0.42, z);
        const s = 900 + Math.random() * 1900;
        mesh.scale.set(s, s * .62, 1);
        mesh.userData.bob = Math.random() * 6.283;
        mesh.userData.y = mesh.position.y;
        scene.add(mesh);
        fogLayers.push(mesh);
      }
      const count = desktopLayout ? 240 : 110;
      const positions = new Float32Array(count * 3);
      const seeds = new Float32Array(count);
      const scales = new Float32Array(count);
      for (let i = 0; i < count; i++) {
        const z = -520 - Math.random() * 3900;          // 深度分层：近处成虚化光斑，远处成细尘
        const dist = Math.abs(z);
        positions[i * 3] = (Math.random() - .5) * dist * 1.45;
        positions[i * 3 + 1] = (Math.random() - .5) * dist * 0.95;
        positions[i * 3 + 2] = z;
        seeds[i] = Math.random();
        scales[i] = i % 5 < 2 ? 0.55 + Math.random() * 0.45 : 0.05 + Math.random() * 0.34; // 四成雾斑、六成细尘
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
      geometry.setAttribute("aScale", new THREE.BufferAttribute(scales, 1));
      const uniforms = {
        uTime: { value: 0 },
        uWind: { value: new THREE.Vector2(0, 0) },
        uPointer: { value: new THREE.Vector2(0, 0) },
        uPulse: { value: 0 },
        uColorA: { value: new THREE.Color(MOODS[0].a) },
        uColorB: { value: new THREE.Color(MOODS[0].b) },
        uOpacity: { value: MOODS[0].opacity },
        uSpeed: { value: MOODS[0].speed },
        uDirY: { value: MOODS[0].dirY },
        uSizeMul: { value: MOODS[0].size },
        uPix: { value: Math.min(window.devicePixelRatio || 1, 1.75) }
      };
      const material = new THREE.ShaderMaterial({
        uniforms,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        vertexShader: `
          attribute float aSeed;
          attribute float aScale;
          uniform float uTime, uPulse, uSpeed, uDirY, uSizeMul, uPix;
          uniform vec2 uWind, uPointer;
          varying float vSeed, vScale, vTw;
          void main() {
            vSeed = aSeed; vScale = aScale;
            vec3 p = position;
            float t = uTime * uSpeed;
            p.x += sin(t * 0.11 + aSeed * 19.0) * 62.0;
            p.y += cos(t * 0.08 + aSeed * 31.0) * 46.0;
            p.y = mod(p.y + t * uDirY * 26.0 + 2600.0, 5200.0) - 2600.0;
            p.x += uWind.x * (70.0 + aScale * 280.0);
            p.y += uWind.y * (50.0 + aScale * 210.0);
            p.xy += uPointer * (24.0 + aScale * 86.0);
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            vTw = 0.72 + 0.28 * sin(t * 0.6 + aSeed * 43.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = mix(70.0, 340.0, aScale) * uSizeMul * uPix * (1.0 + uPulse * 0.45) * (900.0 / max(460.0, -mv.z));
          }`,
        fragmentShader: `
          precision highp float;
          uniform vec3 uColorA, uColorB;
          uniform float uOpacity, uPulse;
          varying float vSeed, vScale, vTw;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            float a = smoothstep(1.0, 0.1, d);
            a *= a;
            float alpha = a * mix(0.05, 0.15, vScale) * vTw * uOpacity * (1.0 + uPulse * 0.5);
            gl_FragColor = vec4(mix(uColorA, uColorB, vSeed), alpha);
          }`
      });
      scene.add(new THREE.Points(geometry, material));

      atmosphere = { renderer, scene, camera, uniforms, fogLayers, fogColor: new THREE.Color(MOODS[0].a) };
      const onResize = () => {
        renderer.setSize(window.innerWidth, window.innerHeight, false);
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        uniforms.uPix.value = Math.min(window.devicePixelRatio || 1, 1.75);
      };
      window.addEventListener("resize", onResize);
      onResize();
    } catch (error) {
      atmosphere = null; // WebGL 不可用时静默退回静态页面
    }
  }

  // 跨页揭卷时先画书封/正文，等入场结束后再创建 WebGL 上下文。
  let pendingAtmosphere = Boolean(document.documentElement.dataset.passage);
  if (!pendingAtmosphere) initAtmosphere();

  /* ---------- 五、拖动墨痕（鼠标/触控笔按住拖动，留下渐淡的墨） ---------- */
  const brush = document.createElement("canvas");
  brush.className = "brush-trail";
  brush.setAttribute("aria-hidden", "true");
  body.appendChild(brush);
  const brushCtx = brush.getContext("2d");
  let drawing = false;
  let lastX = 0;
  let lastY = 0;
  let brushUntil = 0;
  const sizeBrush = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    brush.width = Math.round(window.innerWidth * dpr);
    brush.height = Math.round(window.innerHeight * dpr);
    brushCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  window.addEventListener("resize", sizeBrush);
  sizeBrush();
  const brushStamp = (x, y, px, py) => {
    const dx = x - px;
    const dy = y - py;
    const dist = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.floor(dist / 5));
    for (let i = 1; i <= steps; i++) {
      const sx = px + (dx * i) / steps;
      const sy = py + (dy * i) / steps;
      const r = Math.max(2.2, 8 - dist * 0.05) * (0.8 + Math.random() * 0.5);
      brushCtx.fillStyle = "rgba(38,56,47,0.10)";
      brushCtx.beginPath();
      brushCtx.arc(sx, sy, r, 0, 6.2832);
      brushCtx.fill();
      if (Math.random() < 0.3) {
        brushCtx.fillStyle = "rgba(30,45,38,0.13)";
        brushCtx.beginPath();
        brushCtx.arc(sx + (Math.random() - 0.5) * 7, sy + (Math.random() - 0.5) * 7, r * 0.4, 0, 6.2832);
        brushCtx.fill();
      }
    }
    brushUntil = performance.now() + 1800;
  };
  if (finePointer) {
    window.addEventListener("pointerdown", (event) => {
      if (!narrativeReady()) return;
      if (event.target.closest("input, textarea, select, [contenteditable], a, button, img")) return;
      drawing = true;
      lastX = event.clientX;
      lastY = event.clientY;
    }, { passive: true });
    window.addEventListener("pointerup", () => { drawing = false; }, { passive: true });
    window.addEventListener("pointercancel", () => { drawing = false; }, { passive: true });
  }
  window.addEventListener("pointermove", (event) => {
    pointerTarget.x = (event.clientX / window.innerWidth) * 2 - 1;
    pointerTarget.y = -((event.clientY / window.innerHeight) * 2 - 1);
    if (!drawing) return;
    wind.x += (event.movementX || 0) * 0.0004;
    wind.y += -(event.movementY || 0) * 0.0004;
    brushStamp(event.clientX, event.clientY, lastX, lastY);
    lastX = event.clientX;
    lastY = event.clientY;
  }, { passive: true });
  // 点击时墨色一振：雾粒鼓起，近处的花瓣与诗笺被一圈气浪推开再浮回来
  window.addEventListener("click", () => {
    if (!narrativeReady()) return;
    pulse = Math.min(1, pulse + 0.55);
    wind.x += (Math.random() - 0.5) * 0.05;
  }, { passive: true });

  /* ---------- 六、主循环：风、脉冲、幕间色调全部缓动 ---------- */
  const lerp = (from, to, k) => from + (to - from) * k;
  const tick = (now) => {
    window.requestAnimationFrame(tick);
    if (pendingAtmosphere && !document.hidden && !document.documentElement.dataset.passage) {
      pendingAtmosphere = false;
      initAtmosphere();
    }
    if (document.hidden || !narrativeReady()) return;
    const dt = Math.min(0.05, lastTick ? (now - lastTick) / 1000 : 0.016);
    lastTick = now;
    wind.x *= 0.93;
    wind.y *= 0.93;
    pulse *= 0.94;
    camKick *= 0.9;
    rollKick *= 0.9;
    pointerLerp.x = lerp(pointerLerp.x, pointerTarget.x, 0.06);
    pointerLerp.y = lerp(pointerLerp.y, pointerTarget.y, 0.06);
    // 指针推动镜头：整组幕轻微横移/滚转，与 three.js 摄影机同向，才像同一台机器
    stage.style.setProperty("--px", (-pointerLerp.x).toFixed(3));
    stage.style.setProperty("--py", pointerLerp.y.toFixed(3));
    if (stageCam) {
      stageCam.style.transform = "translate3d(" + (-pointerLerp.x * 20).toFixed(2) + "px," + (pointerLerp.y * 14).toFixed(2) + "px,0) rotateZ(" + (-rollKick * 0.0055).toFixed(3) + "deg) scale(1.02)";
    }
    if (atmosphere) {
      const u = atmosphere.uniforms;
      const cam = moodTarget.cam;
      camNow.x = lerp(camNow.x, cam.x + pointerLerp.x * 46, 0.055);
      camNow.y = lerp(camNow.y, cam.y - pointerLerp.y * 34, 0.055);
      camNow.z = lerp(camNow.z, cam.z + camKick, 0.055);
      camNow.roll = lerp(camNow.roll, cam.roll - pointerLerp.x * 0.5, 0.055);
      camNow.fov = lerp(camNow.fov, cam.fov, 0.055);
      const cam3 = atmosphere.camera;
      cam3.position.set(camNow.x, camNow.y, camNow.z);
      cam3.rotation.z = camNow.roll * Math.PI / 180;
      if (Math.abs(cam3.fov - camNow.fov) > 0.03) {
        cam3.fov = camNow.fov;
        cam3.updateProjectionMatrix();
      }
      const sizeBase = Math.min(1, 0.55 + window.innerWidth / 2400);
      u.uTime.value = now * 0.001;
      u.uWind.value.set(wind.x, wind.y);
      u.uPointer.value.set(pointerLerp.x, pointerLerp.y);
      u.uPulse.value = pulse;
      u.uSpeed.value = lerp(u.uSpeed.value, moodTarget.speed, 0.045);
      u.uDirY.value = lerp(u.uDirY.value, moodTarget.dirY, 0.045);
      u.uOpacity.value = lerp(u.uOpacity.value, moodTarget.opacity, 0.045);
      u.uSizeMul.value = lerp(u.uSizeMul.value, moodTarget.size * sizeBase, 0.045);
      u.uColorA.value.lerp(new THREE.Color(moodTarget.a), 0.045);
      u.uColorB.value.lerp(new THREE.Color(moodTarget.b), 0.045);
      atmosphere.fogColor.lerp(new THREE.Color(moodTarget.a), 0.03);
      atmosphere.fogLayers.forEach((mesh) => {
        mesh.material.color.copy(atmosphere.fogColor);
        mesh.position.y = mesh.userData.y + Math.sin(now * 0.00016 + mesh.userData.bob) * 120;
      });
      atmosphere.renderer.render(atmosphere.scene, atmosphere.camera);
    }
    if (now < brushUntil) {
      brushCtx.globalCompositeOperation = "destination-out";
      brushCtx.fillStyle = "rgba(0,0,0,0.05)";
      brushCtx.fillRect(0, 0, window.innerWidth, window.innerHeight);
      brushCtx.globalCompositeOperation = "source-over";
    }
  };
  window.requestAnimationFrame(tick);
})();

// 子页开屏滚动提醒：静置片刻后浮现，向下滚过首屏即收起。
// 首页的同类提示由舞台导演单独调度，这里只接管 pages/ 下各页的 .scroll-hint。
(() => {
  const hints = document.querySelectorAll(".scroll-hint");
  if (!hints.length) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const setOn = (on) => hints.forEach((hint) => hint.classList.toggle("is-on", on));
  const threshold = () => Math.min(200, window.innerHeight * 0.24);
  // 首屏静置 1.6s 再露头，避免和页面入场动画撞在一起
  window.setTimeout(() => { if (window.scrollY < 40) setOn(true); }, 1600);
  window.addEventListener("scroll", () => setOn(window.scrollY < threshold()), { passive: true });
})();

// wenwu 文创页首屏鼠标视差：背景图随光标轻微偏移，营造景深
(() => {
  const hero = document.querySelector(".wenwu-hero");
  if (!hero) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  let raf = null;
  let tx = 0, ty = 0, cx = 0, cy = 0;
  hero.addEventListener("pointermove", (e) => {
    const r = hero.getBoundingClientRect();
    tx = (e.clientX - r.left) / r.width - 0.5;
    ty = (e.clientY - r.top) / r.height - 0.5;
    if (!raf) {
      raf = requestAnimationFrame(function loop() {
        cx += (tx - cx) * 0.08;
        cy += (ty - cy) * 0.08;
        hero.style.setProperty("--mx", cx.toFixed(3));
        hero.style.setProperty("--my", cy.toFixed(3));
        if (Math.abs(tx - cx) > 0.001 || Math.abs(ty - cy) > 0.001) {
          raf = requestAnimationFrame(loop);
        } else {
          raf = null;
        }
      });
    }
  });
  hero.addEventListener("pointerleave", () => { tx = 0; ty = 0; });
})();
