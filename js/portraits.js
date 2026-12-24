// 帘外余音 · 书影。拖动只改投影，松手才切换题签、词句与说明。
(() => {
  const carousel = document.querySelector(".media-carousel");
  if (!carousel) return;
  const deck = carousel.querySelector(".media-deck");
  const slides = Array.from(deck.querySelectorAll(".media-slide"));
  const art = slides.map(slide => slide.querySelector(".media-art"));
  const caps = Array.from(carousel.querySelectorAll(".media-caption"));
  const choices = Array.from(carousel.querySelectorAll(".media-choices button"));
  const titles = caps.map(cap => cap.querySelector("h3").textContent);
  const verse = carousel.querySelector(".media-verse");
  const status = carousel.querySelector(".media-status");
  const auto = carousel.querySelector(".media-auto");
  const storyDialog = document.querySelector(".memory-story-dialog");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const verses = ["往事已成空，还如一梦中。", "寻春须是先春早，看花莫待花枝老。", "帘外雨潺潺，春意阑珊。", "流水落花春去也，天上人间。", "世事漫随流水，算来一梦浮生。"];
  const n = slides.length;
  carousel.classList.add("carousel-ready");
  deck.classList.add("media-deck-3d");
  let cur = 0, position = 0, frame = 0, drag = null;
  let step = slides[0].offsetWidth * .83;
  // 转到背面的两幅在最远处交接，不会从正中横穿而过。
  const wrap = d => d - n * Math.round(d / n);
  const draw = (pos, spread = 1) => {
    position = pos;
    slides.forEach((slide, i) => {
      const d = wrap(i - pos), depth = Math.abs(d);
      slide.style.zIndex = String(30 - Math.round(depth * 10));
      slide.style.opacity = Math.min(1, (n / 2 - depth) * 2);
      slide.style.transform = `translateX(${d * step * spread}px) translateZ(${-depth * 112}px) rotateY(${-d * 27 * spread}deg) scale(${1 - depth * .078})`;
    });
  };
  const settle = (opening = false) => {
    cancelAnimationFrame(frame);
    const from = position, delta = wrap(cur - from);
    if (motion.matches || (!opening && !delta)) return draw(cur);
    const start = performance.now();
    const tick = now => {
      const t = Math.min(1, Math.max(0, now - start) / (opening ? 550 : 360));
      const eased = 1 - (1 - t) ** 3;
      draw(from + delta * eased, opening ? eased : 1);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  };

  // 读者主动开启轮播。离开画廊、打开详情或手动选画时就停下。
  let timer = 0;
  const setAuto = enabled => {
    clearInterval(timer);
    timer = enabled ? setInterval(() => select(cur + 1, true), 8000) : 0;
    auto.setAttribute("aria-pressed", String(enabled));
    auto.textContent = enabled ? "暂停翻阅" : "自动翻阅";
  };
  const select = (index, automatic = false) => {
    if (!automatic && timer) setAuto(false);
    const next = (index % n + n) % n;
    const direction = wrap(next - cur);
    const focusArt = deck.contains(document.activeElement);
    cur = next;
    slides.forEach((slide, i) => {
      const active = i === cur;
      slide.classList.toggle("is-center", active);
      art[i].tabIndex = active ? 0 : -1;
      art[i].setAttribute("aria-haspopup", active ? "dialog" : "false");
      art[i].setAttribute("aria-label", `${active ? "查看全图与介绍" : "切换书影"}：${titles[i]}`);
      choices[i].setAttribute("aria-pressed", String(active));
      choices[i].tabIndex = active ? 0 : -1;
      caps[i].classList.toggle("is-active", active);
    });
    carousel.style.setProperty("--portrait-index", cur);
    carousel.style.setProperty("--portrait-shift", direction > 0 ? "14px" : "-14px");
    verse.textContent = verses[cur];
    if (direction && !motion.matches) {
      verse.animate?.([{ opacity: .15, translate: "0 6px" }, { opacity: 1, translate: "none" }], { duration: 300 });
    }
    if (!automatic && !storyDialog?.open && direction) status.textContent = `第 ${cur + 1} 幅，共 ${n} 幅。${titles[cur]}`;
    if (focusArt) art[cur].focus({ preventScroll: true });
    settle();
  };
  select(0);
  if ("IntersectionObserver" in window) {
    let first = !motion.matches;
    new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) {
        if (timer) setAuto(false);
      } else if (first) {
        first = false;
        if (!drag && !carousel.contains(document.activeElement)) settle(true);
      }
    }, { threshold: .12 }).observe(carousel);
  }
  window.addEventListener("resize", () => {
    step = slides[0].offsetWidth * .83;
    draw(position);
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden && timer) setAuto(false); });
  motion.addEventListener("change", () => {
    if (motion.matches && timer) setAuto(false);
    settle();
  });
  auto.addEventListener("click", () => setAuto(!timer));
  carousel.addEventListener("focusin", event => {
    if (timer && event.target !== auto) setAuto(false);
  });
  carousel.addEventListener("portrait:select", event => select(event.detail));
  choices.forEach((button, i) => button.addEventListener("click", () => select(i)));
  carousel.querySelectorAll(".media-nav").forEach(button => button.addEventListener("click", () => select(cur + Number(button.dataset.dir))));
  carousel.addEventListener("keydown", event => {
    if (event.ctrlKey || event.metaKey || event.altKey || drag) return;
    const next = { ArrowLeft: cur - 1, ArrowRight: cur + 1, Home: 0, End: n - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    select(next);
    if (choices.includes(event.target)) choices[cur].focus({ preventScroll: true });
  });

  // 横向意图明确后再捕获指针。保留浏览器的纵向滚动、双指缩放与普通点按。
  let suppressClick = false;
  deck.addEventListener("dragstart", event => event.preventDefault());
  deck.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0) return;
    if (timer) setAuto(false);
    suppressClick = false;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, last: event.clientX, time: event.timeStamp, speed: 0, active: false };
  });
  deck.addEventListener("pointermove", event => {
    if (event.pointerId !== drag?.id) return;
    const dx = drag.x - event.clientX, dy = drag.y - event.clientY;
    if (!drag.active) {
      if (Math.hypot(dx, dy) < 7) return;
      if (Math.abs(dy) >= Math.abs(dx)) { drag = null; return; }
      deck.setPointerCapture(event.pointerId);
      cancelAnimationFrame(frame);
      deck.classList.add("is-dragging");
      drag.active = true;
      drag.start = position;
    }
    const elapsed = event.timeStamp - drag.time;
    if (elapsed > 0) drag.speed = (drag.last - event.clientX) / elapsed;
    drag.time = event.timeStamp;
    drag.last = event.clientX;
    drag.offset = dx / step;
    if (!motion.matches) draw(drag.start + drag.offset);
  });
  const endDrag = event => {
    if (event.pointerId !== drag?.id) return;
    // 触屏由被按住的画幅向整组移交隐式捕获，并不等于已经松手。
    if (event.type === "lostpointercapture" && event.target !== deck) return;
    const pan = drag;
    drag = null;
    if (!pan.active) return;
    suppressClick = true;
    deck.classList.remove("is-dragging");
    if (event.type !== "pointerup") return settle();
    const flick = event.timeStamp - pan.time < 85 && Math.abs(pan.speed) > .45 && pan.speed * pan.offset > 0;
    const amount = Math.abs(pan.offset);
    const turns = amount < (flick ? .09 : .32) ? 0 : Math.max(1, Math.round(amount));
    select(Math.round(pan.start) + Math.sign(pan.offset) * turns);
  };
  ["pointerup", "pointercancel", "lostpointercapture"].forEach(type => deck.addEventListener(type, endDrag));
  deck.addEventListener("pointerleave", () => { if (!drag?.active) drag = null; });
  deck.addEventListener("click", event => {
    const slide = event.target.closest(".media-slide");
    if (suppressClick && event.detail) {
      event.stopPropagation();
      event.preventDefault();
    } else if (slide && !slide.classList.contains("is-center")) {
      event.stopPropagation();
      select(Number(slide.dataset.index));
    }
    suppressClick = false;
  }, true);
})();
