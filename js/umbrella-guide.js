// 伞下流年。人物的脚下和伞沿共用一个圆心，拖动时二者一起转动。
(() => {
  const scenes = [
    ["youth", "金陵少年", "九三七 · 金陵", "车如流水马如龙", "花月正春风"],
    ["ehuang", "与卿相和", "九五四 · 金陵", "凤箫吹断水云间", "重按霓裳歌遍彻"],
    ["moon", "南唐后主", "九六一 · 金陵", "四十年来家国", "三千里地山河"],
    ["departure", "辞庙北去", "九七五 · 金陵", "最是仓皇辞庙日", "教坊犹奏别离歌"],
    ["exile", "汴京夜雨", "九七八 · 汴京", "梦里不知身是客", "一晌贪欢"]
  ];
  const clamp = n => Math.min(1, Math.max(0, n));
  const ease = n => n * n * (3 - 2 * n);
  // 沿用原开场时间轴，整体调整为 5 秒，不增删动画。
  const INTRO_END = 4.15;
  const INTRO_DURATION = 5;
  const INTRO_SCALE = INTRO_DURATION / INTRO_END;
  const lastScene = scenes.length - 1;
  const limitScene = i => Math.min(lastScene, Math.max(0, i));

  window.playUmbrellaGuide = (root, reduced) => new Promise((resolve, reject) => {
    const get = selector => root.querySelector(selector);
    const canopy = window.createPaintedUmbrella(get("canvas"));
    const controls = get("nav");
    const enter = get(".umbrella-enter");
    const prev = get(".umbrella-prev");
    const next = get(".umbrella-next");
    const verse = get(".umbrella-verse");
    const scenery = get(".umbrella-scenery");
    const players = get(".umbrella-players");
    const controller = new AbortController();
    const { signal } = controller;
    const layers = scenes.map(([name]) => {
      const backdrop = document.createElement("div");
      backdrop.className = `paint-${name}`;
      scenery.append(backdrop);
      const figure = new Image();
      figure.alt = "";
      figure.draggable = false;
      figure.src = `../assets/image/prologue/${name}.webp`;
      figure.className = `player-figure player-${name}`;
      const shadow = new Image();
      shadow.alt = "";
      shadow.draggable = false;
      shadow.src = figure.src;
      shadow.className = `player-shadow player-${name}`;
      players.append(shadow);
      players.append(figure);
      return { backdrop, figure, shadow };
    });
    let width, height, radius, spacing, frame, drag, turn;
    let position = 0;
    let index = -1;
    let ready = false;
    let time = reduced ? INTRO_DURATION : 0;
    const start = performance.now();

    function close(error) {
      if (signal.aborted) return;
      controller.abort();
      cancelAnimationFrame(frame);
      root.classList.add("is-leaving");
      setTimeout(() => {
        canopy.destroy();
        if (error) reject(error);
        else resolve();
      }, reduced ? 0 : 480);
    }

    function caption(i) {
      index = i;
      const [, title, date, first, second] = scenes[i];
      get(".umbrella-caption h2").textContent = title;
      get(".umbrella-caption small").textContent = date;
      get(".umbrella-verse p span:first-child").textContent = first;
      get(".umbrella-verse p span:last-child").textContent = second;
      prev.hidden = prev.disabled = i === 0;
      next.hidden = next.disabled = i === lastScene;
    }

    function draw() {
      // 空中旋转、落地、灯亮、人物转入。以时间而非帧数驱动，避免慢设备拖长开场。
      const intro = time / INTRO_SCALE;
      const dark = ease(clamp((intro - 2.02) / .85));
      const light = ease(clamp((intro - 2.88) / .65));
      const entrance = 1 - Math.pow(1 - clamp((intro - 3.28) / .87), 3);
      const cursor = position + entrance;
      const nearest = limitScene(Math.round(position));
      if (index !== nearest) caption(nearest);
      if (!ready) {
        get(".umbrella-clouds").style.opacity = 1 - dark;
        get(".umbrella-light").style.opacity = dark;
        root.style.setProperty("--lit", light);
      }
      const castX = Math.min(34, Math.max(14, width * .022));
      const castY = Math.min(18, Math.max(6, height * .012));
      layers.forEach(({ backdrop, figure, shadow }, i) => {
        const delta = i - position;
        const visible = Math.abs(delta) < 1 && (i === 0 || intro >= INTRO_END);
        const angle = (delta + 1 - entrance) * spacing;
        backdrop.style.opacity = visible ? light * ease(1 - Math.abs(delta)) : 0;
        shadow.hidden = figure.hidden = !visible || entrance === 0;
        if (figure.hidden) return;
        const x = radius * Math.sin(angle);
        const y = radius * (1 - Math.cos(angle));
        const placement = `translate3d(calc(-50% + ${x}px),${y}px,0)`;
        figure.style.transform = `${placement} rotate(${angle}rad)`;
        shadow.style.transform = `translate3d(${castX}px,${castY}px,0) ${placement} scale(1.06,.95) skewX(-3deg) rotate(${angle}rad)`;
      });
      verse.style.opacity = ease(clamp((intro - 3.68) / .47)) * ease(clamp(1 - Math.abs(position - nearest) * 2.6));
      canopy.draw(Math.min(2.85, intro), -cursor * spacing);
      if (intro >= INTRO_END && !ready) {
        ready = true;
        root.classList.add("is-ready");
        controls.inert = false;
        enter.querySelector("span").textContent = "进入词境";
      }
    }

    function resize() {
      width = root.clientWidth;
      height = root.clientHeight;
      radius = canopy.resize(width, height);
      spacing = Math.asin(.78 * width / radius);
      draw();
    }

    function animate(now) {
      try {
        if (!ready) time = Math.min(INTRO_DURATION, (now - start) / 1000);
        if (turn) {
          const t = clamp((now - turn.start) / turn.duration);
          position = turn.from + (turn.to - turn.from) * ease(t);
          if (t === 1) turn = null;
        }
        draw();
        if (!ready || turn) frame = requestAnimationFrame(animate);
      } catch (error) {
        close(error);
      }
    }

    function settle(to) {
      const target = limitScene(to);
      if (reduced || position === target) {
        position = target;
        draw();
        return;
      }
      turn = { from: position, to: target, start: performance.now(), duration: 280 + 560 * Math.abs(position - target) };
      frame = requestAnimationFrame(animate);
    }
    function step(direction, advance = false) {
      if (!ready || turn || drag) return;
      if (advance && direction > 0 && index === lastScene) close();
      else settle(index + direction);
    }

    enter.addEventListener("click", () => close(), { signal });
    next.addEventListener("click", () => step(1), { signal });
    prev.addEventListener("click", () => step(-1), { signal });
    root.addEventListener("keydown", event => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const { key } = event;
      if (key === "Escape") close();
      else if (key === "ArrowRight") step(1);
      else if (key === "ArrowLeft") step(-1);
      else if (key === "ArrowDown" || key === "PageDown") step(1, true);
      else if (key === "ArrowUp" || key === "PageUp") step(-1);
      else if (key === "Enter" && event.target === root) close();
      else if (key === "Tab") {
        const first = enter;
        const last = ready ? (next.hidden ? prev : next) : enter;
        if (event.shiftKey && (event.target === root || event.target === first)) last.focus();
        else if (!event.shiftKey && event.target === last) first.focus();
        else return;
      } else return;
      event.preventDefault();
      event.stopPropagation();
    }, { signal });

    let scroll = 0;
    let lastWheel = 0;
    root.addEventListener("wheel", event => {
      if (event.ctrlKey) return;
      event.preventDefault();
      event.stopPropagation();
      const vertical = Math.abs(event.deltaY) >= Math.abs(event.deltaX);
      const delta = vertical ? event.deltaY : event.deltaX;
      const now = performance.now();
      if (now - lastWheel > 180 || scroll * delta < 0) scroll = 0;
      lastWheel = now;
      if (!ready || turn || drag) return;
      scroll += delta * (event.deltaMode === 0 ? 1 : 36);
      if (Math.abs(scroll) < 38) return;
      step(Math.sign(scroll), vertical);
      scroll = 0;
    }, { passive: false, signal });

    root.addEventListener("pointerdown", event => {
      if (!ready || turn || drag || event.button !== 0 || event.target.closest("button")) return;
      root.setPointerCapture(event.pointerId);
      root.classList.add("is-dragging");
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, from: index, distance: 0 };
    }, { signal });
    root.addEventListener("pointermove", event => {
      if (drag?.id !== event.pointerId) return;
      const dx = drag.x - event.clientX;
      const dy = drag.y - event.clientY;
      drag.vertical = Math.abs(dy) > Math.abs(dx);
      drag.distance = drag.vertical ? dy : dx;
      if (reduced) return;
      position = limitScene(drag.from + Math.max(-1, Math.min(1, drag.distance / (width * .62))));
      draw();
    }, { signal });
    function release(event) {
      if (drag?.id !== event.pointerId) return;
      const { distance, from, vertical } = drag;
      drag = null;
      root.classList.remove("is-dragging");
      const direction = event.type === "pointerup" && Math.abs(distance) > Math.min(55, width * .09) ? Math.sign(distance) : 0;
      if (direction > 0 && vertical && from === lastScene) close();
      else settle(from + direction);
    }
    root.addEventListener("pointerup", release, { signal });
    root.addEventListener("lostpointercapture", release, { signal });
    window.addEventListener("resize", resize, { signal });
    root.focus({ preventScroll: true });
    resize();
    if (!ready) frame = requestAnimationFrame(animate);
  });
})();
