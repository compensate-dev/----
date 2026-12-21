// 油纸伞采用正交投影。伞骨和纸瓣绕伞轴自转，伞轴本身另有俯仰与侧倾。
(() => {
  const TAU = Math.PI * 2;
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };

  // 一对缠枝卷叶。先在小画布上完成分染和勾金，转轮时只需沿切线复用。
  function makeScroll() {
    const tile = document.createElement("canvas");
    tile.width = 720;
    tile.height = 300;
    const c = tile.getContext("2d");
    c.scale(3, 3);
    c.lineJoin = "round";
    c.lineCap = "round";
    const paint = (path, fill, stroke = "#c9ad73", pen = 1) => {
      const shape = new Path2D(path);
      if (fill) { c.fillStyle = fill; c.fill(shape); }
      c.lineWidth = pen;
      c.strokeStyle = stroke;
      c.stroke(shape);
    };
    const leaf = c.createLinearGradient(0, 14, 0, 84);
    leaf.addColorStop(0, "#b6b98b");
    leaf.addColorStop(.42, "#6b987d");
    leaf.addColorStop(1, "#264c44");
    const gold = c.createLinearGradient(0, 12, 0, 86);
    gold.addColorStop(0, "#ebd29b");
    gold.addColorStop(1, "#a88046");
    for (let side = 0; side < 2; side++) {
      c.save();
      if (side) { c.translate(240, 0); c.scale(-1, 1); }
      paint("M-3 58 C15 65 24 55 28 43 C39 9 84 9 95 43 C109 87 47 95 43 62 C39 36 71 31 76 48 C80 63 61 68 59 56 Q65 60 66 53 C62 45 51 53 55 62 C66 82 94 59 79 40 C64 19 36 38 35 56 Q31 89 -3 75", leaf, "#e0bf80", 1.4);
      paint("M-1 66 Q21 74 32 46 C45 12 88 21 88 54 C87 83 46 82 49 57 C50 39 74 41 71 54", null, "#253f35", 1.6);
      paint("M5 71 Q27 69 31 52 M34 45 C53 7 94 31 91 55 M47 58 Q52 88 82 73", null, "#d7c88d", 1.1);
      paint("M11 63 Q26 55 25 36 Q23 19 47 13 Q38 13 33 11 Q42 5 66 12 Q39 14 32 36 Q25 61 11 63", "#87a480");
      paint("M4 52 C17 51 4 29 23 21 Q17 32 23 37 Q26 49 4 52", leaf);
      paint("M11 50 Q19 47 17 35 M28 40 Q30 23 46 16", null, "#dbcb96");
      paint("M8 78 Q30 79 36 54 C46 72 34 76 35 81 Q31 83 29 77 Q28 87 14 88 Q21 84 19 81 Q12 84 8 78", "#93a77a");
      paint("M85 23 Q102 12 110 27 Q117 33 119 32 C115 19 113 9 99 13 Q101 15 100 18 Q89 12 85 23", gold);
      paint("M118 86 Q99 83 94 73 Q90 83 77 82 C98 73 100 57 96 42 C102 42 104 48 104 53 Q115 44 119 57 Q107 55 105 65 Q105 76 118 78", leaf);
      paint("M115 82 Q98 73 102 59 M98 71 Q102 58 94 37", null, "#c1bf92");
      paint("M118 49 Q101 46 103 34 Q115 31 118 49", "#a95b40");
      paint("M3 49 Q8 39 4 28 Q-1 19 -5 29 L-5 49", gold);
      c.restore();
    }
    for (const x of [0, 120, 240]) {
      c.save();
      c.translate(x, x === 120 ? 52 : 57);
      for (let j = 0; j < 6; j++) {
        c.rotate(TAU / 6);
        paint("M0 0 C-3 -1 -9 -10 -4 -14 Q0 -19 4 -14 Q10 -9 0 0", j % 2 ? "#b06a43" : "#d8ac75", "#39291b", .7);
      }
      c.beginPath();
      c.arc(0, 0, 4.5, 0, TAU);
      c.fillStyle = "#f3d899";
      c.fill();
      c.restore();
    }
    return tile;
  }

  window.createPaintedUmbrella = canvas => {
    const ctx = canvas.getContext("2d");
    const tile = makeScroll();
    const plum = new Image();
    plum.src = "../assets/image/portal-blossoms.webp";
    const silk = new Image();
    silk.src = "../assets/image/portal-paper.webp";
    const print = document.createElement("canvas");
    print.width = print.height = 768;
    let printed = false;
    function preparePrint() {
      const g = print.getContext("2d");
      if (!silk.complete || !plum.complete) return;
      if (silk.naturalWidth) {
        g.globalAlpha = .32;
        g.drawImage(silk, 0, 0, 768, 768);
      }
      if (plum.naturalWidth) {
        g.globalAlpha = .62;
        g.drawImage(plum, 336, 1, 430, 395);
        g.translate(384, 384);
        g.rotate(2.92);
        g.globalAlpha = .36;
        g.drawImage(plum, 26, -349, 360, 315);
      }
      printed = true;
    }
    const count = 48;
    let width, height, dpr, wheelRadius, border, repeats;
    function resize(w, h) {
      width = w;
      height = h;
      dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(4000000 / (w * h)));
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      wheelRadius = Math.max(1.04 * w, .86 * h);
      border = .105 * h / wheelRadius;
      repeats = 2 * Math.round(Math.PI / (2.44 * border));
      return wheelRadius;
    }

    function line(x1, y1, x2, y2, color, pen) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.lineWidth = pen;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
    function ring(radius, pen, color) {
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, TAU);
      ctx.lineWidth = pen;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
    function rim(r, tilt, angle, landed) {
      ctx.save();
      ctx.scale(1, tilt);
      const band = border * r;
      ring(r - band / 2, band, "#201d17");
      const step = TAU / repeats;
      const start = angle % step;
      for (let i = 0; i < repeats; i++) {
        const a = i * step + start;
        if (landed && Math.cos(a) < .72) continue;
        ctx.save();
        ctx.rotate(a);
        const span = (r - band * .5) * 2 * Math.tan(step * .5);
        ctx.drawImage(tile, -span * .5, -r + .012 * band, span, band);
        ctx.restore();
      }
      for (const offset of [0, 1]) {
        const edge = r - (offset ? .944 : .056) * band;
        ring(edge, band * .112, "#401f18");
        ring(edge, band * .066, "#a34428");
        ring(edge + band * .027, band * .012, "#ebab68");
        ring(edge - band * .028, band * .008, "#eec480");
      }
      ctx.restore();
    }

    // 把平面画稿仿射映射到每块伞瓣，枝条随骨架弯折，翻面时不会滑离纸面。
    function drawPrint(i, x, y, x2, y2, top) {
      const a = TAU * i / count;
      const b = TAU * (i + 1) / count;
      const u = Math.cos(a), v = Math.sin(a);
      const u2 = Math.cos(b), v2 = Math.sin(b);
      const det = 384 * (u * v2 - v * u2);
      ctx.save();
      ctx.clip();
      ctx.translate(0, top);
      ctx.transform((x * v2 - x2 * v) / det, ((y - top) * v2 - (y2 - top) * v) / det,
        (x2 * u - x * u2) / det, ((y2 - top) * u - (y - top) * u2) / det, 0, 0);
      ctx.drawImage(print, -384, -384);
      ctx.restore();
    }

    // 纸面从伞顶向伞沿逐片展开。朝向镜头的一半遮住背面，仰视时露出撑骨。
    function paper(r, tilt, lift, spin, top, landed) {
      const panels = [];
      if (!printed) preparePrint();
      const pitch = TAU / count;
      for (let i = 0; i < count; i++) {
        const a = spin + i * pitch;
        const b = a + pitch;
        const depth = Math.sin(a + pitch / 2);
        const x = r * Math.cos(a), y = r * tilt * Math.sin(a);
        const x2 = r * Math.cos(b), y2 = r * tilt * Math.sin(b);
        if (landed && depth > -.72) continue;
        panels.push({ i, x, y, x2, y2, depth });
      }
      panels.sort((a, b) => a.depth - b.depth);
      for (const { i, x, y, x2, y2, depth } of panels) {
        const back = tilt + depth * .234 * lift < 0;
        const shade = Math.round(6 * Math.sin(i * 17) - 10 * x / r + 8 * depth);
        const color = (s) => back
          ? `rgb(${73 + s},${56 + s},${37 + s})`
          : `rgb(${178 + s},${145 + s},${104 + s})`;
        const fold = ctx.createLinearGradient(x, y, x2, y2);
        fold.addColorStop(0, color(shade - 12));
        fold.addColorStop(.16, color(shade - 2));
        fold.addColorStop(.56, color(shade + 7));
        fold.addColorStop(1, color(shade - 7));
        ctx.beginPath();
        ctx.moveTo(0, top);
        ctx.lineTo(x, y);
        ctx.lineTo(x2, y2);
        ctx.closePath();
        ctx.fillStyle = fold;
        ctx.fill();
        ctx.lineWidth = .9;
        ctx.strokeStyle = color(shade - 8);
        ctx.stroke();
        if (printed && !back && !landed) drawPrint(i, x, y, x2, y2, top);
        line(0, top, x, y, back ? "#261910c9" : "#54372152", r * (back ? .009 : .0025));
        line(x, y, x2, y2, "#2f1f16", Math.max(1, r * .009));
        if (back) {
          line(0, .014 * r, x * .54, mix(top, y, .54), "#b0895c88", r * .006);
        } else {
          const along = t => mix(top, y, t);
          for (const t of [.51, .53, .86]) {
            line(x * t, along(t), x2 * t, mix(top, y2, t), t === .53 ? "#e4cb9588" : "#54351c88", r * .0028);
          }
          if (!landed && i % 4 === 0) {
            line(x * .84, along(.84), x * .88, along(.88), "#f2dfa7c0", r * .006);
          }
        }
      }
      if (tilt > .02) rim(r, tilt, spin + Math.PI / 2, landed);
    }

    function wood(r, from, to, radius, color) {
      const stick = ctx.createLinearGradient(-r * radius, 0, r * radius, 0);
      stick.addColorStop(0, "#241609");
      stick.addColorStop(.35, color);
      stick.addColorStop(.74, "#382014");
      stick.addColorStop(1, "#180e08");
      line(0, from, 0, to, stick, 2 * r * radius);
    }

    function draw(seconds, angle) {
      const t = seconds;
      const landed = t >= 2.85;
      const approach = smooth(1.45, 2.26, t);
      const flip = smooth(2.03, 2.64, t);
      const zoom = smooth(2.12, 2.78, t);
      const settle = smooth(2.43, 2.85, t);
      const base = Math.min(.415 * width, .49 * height, Math.max(.255 * width, .34 * height));
      const r = mix(base * (.91 + .21 * smooth(.35, 1.75, t) + .85 * approach), wheelRadius, zoom);
      const roll = (.186 * Math.sin(t * 2.48 - .81) + .014) * (1 - smooth(1.96, 2.52, t));
      const tilt = mix(.012 - .109 * smooth(.4, 1.42, t) + .045 * approach, 1, flip);
      const lift = Math.sqrt(1 - tilt * tilt);
      const top = -.234 * r * lift;
      const spin = 4.35 * (1 - (1 - t / 2.85) ** 1.58) + angle;
      const y = height * (.105 + .37 * smooth(.05, 1.37, t) + .25 * smooth(1.82, 2.33, t));
      const rimY = height * (.58 + .28 * settle) + r * tilt;
      const axis = mix(y, rimY, smooth(2.03, 2.4, t));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.save();
      ctx.globalAlpha = smooth(0, .48, t);
      ctx.translate(width / 2, axis);
      ctx.rotate(roll);
      if (!landed) {
        wood(r, top, 1.08 * r * lift, .009, "#dfad70");
        wood(r, .82 * r * lift, 1.09 * r * lift, .016, "#61361e");
      }
      paper(r, tilt, lift, spin, top, landed);
      if (!landed) {
        if (tilt < 0) {
          wood(r, .03 * r, .152 * r, .024, "#982b1b");
          wood(r, .015 * r, .066 * r, .039, "#782619");
        }
        wood(r, top - .071 * r * lift, top, .018, "#714824");
        wood(r, top - .035 * r * lift, top, .024, "#35271e");
        ctx.fillStyle = "#392518";
        ctx.beginPath();
        ctx.ellipse(0, top, r * .039, r * (.008 + .029 * Math.abs(tilt)), 0, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
    return {
      resize, draw,
      destroy() { canvas.width = canvas.height = tile.width = tile.height = print.width = print.height = 0; }
    };
  };
})();
