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
      paint("M28 42 Q34 28 47 22 M55 18 Q67 16 78 25", null, "#f3dda7a8", .65);
      paint("M39 62 Q47 71 58 73 M101 61 Q109 52 111 43", null, "#d7c58ca6", .65);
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
    // 在纹样内部叠一层很轻的分染与廓形高光，纸伞近景转动时不会显得平涂。
    c.save();
    c.globalCompositeOperation = "source-atop";
    const dye = c.createLinearGradient(0, 6, 0, 94);
    dye.addColorStop(0, "#fff1c54a");
    dye.addColorStop(.42, "#ffffff12");
    dye.addColorStop(.72, "#19372e16");
    dye.addColorStop(1, "#0d1d1b52");
    c.fillStyle = dye;
    c.fillRect(0, 0, 240, 100);
    const gleam = c.createLinearGradient(0, 0, 240, 0);
    gleam.addColorStop(0, "#fff4c426");
    gleam.addColorStop(.38, "#fff4c400");
    gleam.addColorStop(.68, "#f8e5ad2b");
    gleam.addColorStop(1, "#fff4c41c");
    c.fillStyle = gleam;
    c.fillRect(0, 0, 240, 100);
    for (let i = 0; i < 38; i++) {
      const x = (i * 53 + 19) % 240;
      const y = 8 + (i * 29) % 84;
      const len = 1.6 + (i % 4) * .8;
      c.strokeStyle = i % 3 ? "#f7e2a638" : "#112e2c36";
      c.lineWidth = .45;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + len * .5, y - .8, x + len, y + .25);
      c.stroke();
    }
    c.restore();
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
      const wash = g.createRadialGradient(384, 384, 28, 384, 384, 548);
      wash.addColorStop(0, "#b77e4824");
      wash.addColorStop(.48, "#d5aa7018");
      wash.addColorStop(.82, "#8b623e1c");
      wash.addColorStop(1, "#3e291d22");
      g.fillStyle = wash;
      g.fillRect(0, 0, 768, 768);
      let seed = 937;
      const random = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };
      // 固定种子的楮皮纤维与洒金点，只在初始化时生成一次。
      for (let i = 0; i < 240; i++) {
        const x = random() * 768, y = random() * 768;
        const length = 5 + random() * 22;
        const bend = (random() - .5) * 7;
        g.strokeStyle = i % 4 ? "#fff1c938" : "#4e3a2830";
        g.lineWidth = .45 + random() * .65;
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + length * .5, y + bend, x + length, y + bend * .35);
        g.stroke();
      }
      for (let i = 0; i < 130; i++) {
        const radius = .45 + random() * 1.05;
        g.fillStyle = i % 3 ? "#ffe8a14a" : "#4b33243b";
        g.beginPath();
        g.arc(random() * 768, random() * 768, radius, 0, TAU);
        g.fill();
      }
      if (silk.naturalWidth) {
        g.globalAlpha = .32;
        g.drawImage(silk, 0, 0, 768, 768);
      }
      g.save();
      if (plum.naturalWidth) {
        g.globalAlpha = .62;
        g.drawImage(plum, 336, 1, 430, 395);
        g.translate(384, 384);
        g.rotate(2.92);
        g.globalAlpha = .36;
        g.drawImage(plum, 26, -349, 360, 315);
      }
      g.restore();
      // 伞心周围压一圈极淡的描金回纹，靠近伞帽处能看出绣印层次。
      g.save();
      g.translate(384, 384);
      for (const [radius, width, color] of [[34, 2.2, "#5b3526a6"], [43, 1.1, "#f5d4898c"], [51, .7, "#4b2a1e72"]]) {
        g.beginPath();
        g.arc(0, 0, radius, 0, TAU);
        g.lineWidth = width;
        g.strokeStyle = color;
        g.stroke();
      }
      for (let i = 0; i < 24; i++) {
        const a = TAU * i / 24;
        g.beginPath();
        g.moveTo(Math.cos(a) * 37, Math.sin(a) * 37);
        g.lineTo(Math.cos(a) * 40.5, Math.sin(a) * 40.5);
        g.lineWidth = 1;
        g.strokeStyle = "#f1cf8580";
        g.stroke();
      }
      g.restore();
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
      ring(r - band / 2, band * 1.04, "#171512");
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
      // 珠点落在每段卷草纹的接榫处，外沿与内沿各一道。
      const bead = Math.max(.65, band * .027);
      for (let i = 0; i < repeats; i++) {
        const a = (i - .5) * step + start;
        const cosine = Math.cos(a);
        if (landed && cosine < .86) continue;
        for (const radius of [r - band * .061, r - band * .939]) {
          const x = Math.cos(a) * radius;
          const y = Math.sin(a) * radius;
          ctx.beginPath();
          ctx.arc(x, y, bead, 0, TAU);
          ctx.fillStyle = "#d9b978";
          ctx.fill();
          ctx.beginPath();
          ctx.arc(x - bead * .24, y - bead * .24, bead * .36, 0, TAU);
          ctx.fillStyle = "#fff0c5bf";
          ctx.fill();
        }
      }
      // 环形明暗染出漆边的厚度，纹样本身不变。
      const bevelRadius = r - band * .5;
      const bevel = ctx.createRadialGradient(
        0, 0, bevelRadius - band * .52,
        0, 0, bevelRadius + band * .52
      );
      bevel.addColorStop(0, "#120c0a52");
      bevel.addColorStop(.13, "#1a0e0b08");
      bevel.addColorStop(.42, "#ffe4a32b");
      bevel.addColorStop(.7, "#ffffff0a");
      bevel.addColorStop(1, "#120a0938");
      ring(bevelRadius, band * 1.04, bevel);
      for (const offset of [0, 1]) {
        const edge = r - (offset ? .944 : .056) * band;
        ring(edge, band * .118, "#321713");
        ring(edge, band * .078, "#8f3424");
        ring(edge + band * .004, band * .052, "#bb5430");
        ring(edge + band * .029, band * .012, "#f3bf73d9");
        ring(edge - band * .03, band * .008, "#ffdf9fc7");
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
          const ribX = x * .54;
          const ribY = mix(top, y, .54);
          const ribLength = Math.hypot(ribX, ribY - .014 * r) || 1;
          const offsetX = -(ribY - .014 * r) / ribLength * r * .0024;
          const offsetY = ribX / ribLength * r * .0024;
          line(0, .014 * r, ribX, ribY, "#2e1a12c7", r * .0095);
          line(offsetX, .014 * r + offsetY, ribX + offsetX, ribY + offsetY, "#d3a86a91", r * .003);
          const jointX = x * .51;
          const jointY = mix(top, y, .51);
          const frameLength = Math.hypot(x, y - top) || 1;
          const normalX = -(y - top) / frameLength * r * .011;
          const normalY = x / frameLength * r * .011;
          line(jointX - normalX, jointY - normalY, jointX + normalX, jointY + normalY, "#22130ecc", r * .0065);
          line(jointX - normalX * .72, jointY - normalY * .72, jointX + normalX * .72, jointY + normalY * .72, "#c59a6299", r * .0022);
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
      if (!landed && Math.abs(tilt) > .02) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(0, top);
        for (let i = 0; i < count; i++) {
          const a = spin + i * pitch;
          ctx.lineTo(r * Math.cos(a), r * tilt * Math.sin(a));
        }
        ctx.closePath();
        ctx.clip();
        const sheen = ctx.createRadialGradient(-r * .24, top * .5, r * .02, 0, top * .38, r * 1.28);
        sheen.addColorStop(0, "#fff0c024");
        sheen.addColorStop(.34, "#ffe4a30f");
        sheen.addColorStop(.64, "#5c351a00");
        sheen.addColorStop(1, "#1e120c28");
        ctx.fillStyle = sheen;
        ctx.fillRect(-r * 1.05, Math.min(top, -r * 1.05), r * 2.1, r * 2.15);
        ctx.restore();
      }
      if (tilt > .02) rim(r, tilt, spin + Math.PI / 2, landed);
    }

    function wood(r, from, to, radius, color, nodes = []) {
      const weight = r * radius;
      const stick = ctx.createLinearGradient(-weight, 0, weight, 0);
      stick.addColorStop(0, "#1a0e08");
      stick.addColorStop(.22, "#4c2b19");
      stick.addColorStop(.46, color);
      stick.addColorStop(.7, "#6b3d22");
      stick.addColorStop(1, "#160c08");
      line(0, from, 0, to, "#12090673", 2.18 * weight);
      line(0, from, 0, to, stick, 2 * weight);
      line(-weight * .32, from, -weight * .32, to, "#fff0c55c", Math.max(.55, weight * .26));
      line(weight * .45, from, weight * .45, to, "#180b0770", Math.max(.55, weight * .3));
      for (const at of nodes) {
        const y = mix(from, to, at);
        line(-weight * 1.16, y, weight * 1.16, y, "#21120dcc", Math.max(.75, weight * .7));
        line(-weight * .95, y - weight * .24, weight * .95, y - weight * .24, "#edc38285", Math.max(.45, weight * .22));
      }
    }

    function binding(r, y, width, color = "#e1b875") {
      const half = r * width;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(0, y, half, half * .25, 0, 0, TAU);
      ctx.lineWidth = Math.max(.7, r * .0038);
      ctx.strokeStyle = color;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, y - half * .06, half * .84, half * .16, 0, 0, TAU);
      ctx.lineWidth = Math.max(.45, r * .0014);
      ctx.strokeStyle = "#fff0c4b8";
      ctx.stroke();
      ctx.restore();
    }

    function finial(r, top, tilt, lift) {
      const reach = Math.max(.35, lift);
      wood(r, top - .078 * r * reach, top + .008 * r * reach, .018, "#724425", [.82]);
      const crownY = top + .003 * r * reach;
      const crownX = r * .047;
      const crownYRadius = r * (.013 + .026 * Math.abs(tilt));
      const crown = ctx.createLinearGradient(-crownX, 0, crownX, 0);
      crown.addColorStop(0, "#1f120c");
      crown.addColorStop(.34, "#5f3822");
      crown.addColorStop(.58, "#b07844");
      crown.addColorStop(1, "#20120c");
      ctx.beginPath();
      ctx.ellipse(0, crownY, crownX, crownYRadius, 0, 0, TAU);
      ctx.fillStyle = crown;
      ctx.fill();
      ctx.lineWidth = Math.max(.8, r * .0024);
      ctx.strokeStyle = "#e4b96f8c";
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, crownY + crownYRadius * .18, crownX * .82, crownYRadius * .36, 0, 0, TAU);
      ctx.lineWidth = Math.max(.55, r * .0015);
      ctx.strokeStyle = "#f8d99a91";
      ctx.stroke();
      const beadY = top - .083 * r * reach;
      const beadRadius = r * (.013 + .005 * reach);
      const pearl = ctx.createRadialGradient(-beadRadius * .3, beadY - beadRadius * .35, 0, 0, beadY, beadRadius);
      pearl.addColorStop(0, "#fff0c7");
      pearl.addColorStop(.38, "#bd7545");
      pearl.addColorStop(1, "#3a1b12");
      ctx.beginPath();
      ctx.arc(0, beadY, beadRadius, 0, TAU);
      ctx.fillStyle = pearl;
      ctx.fill();
      ctx.lineWidth = Math.max(.55, r * .0014);
      ctx.strokeStyle = "#f2cc82a3";
      ctx.stroke();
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
        wood(r, top, 1.08 * r * lift, .009, "#d9a164", [.18, .43, .67, .84]);
        wood(r, .82 * r * lift, 1.09 * r * lift, .016, "#61361e", [.22, .72]);
      }
      paper(r, tilt, lift, spin, top, landed);
      if (!landed) {
        if (tilt < 0) {
          wood(r, .03 * r, .152 * r, .024, "#9d2d1b", [.16, .41, .67, .88]);
          for (const at of [.12, .28, .45, .62, .79, .93]) {
            binding(r, mix(.03 * r, .152 * r, at), .029, at === .45 ? "#f1ce8c" : "#d6aa68");
          }
          wood(r, .015 * r, .066 * r, .039, "#782619", [.34, .74]);
          const pommelY = .158 * r;
          ctx.beginPath();
          ctx.ellipse(0, pommelY, r * .028, r * .008, 0, 0, TAU);
          ctx.fillStyle = "#3a1912";
          ctx.fill();
          ctx.lineWidth = Math.max(.6, r * .0018);
          ctx.strokeStyle = "#dcb16d94";
          ctx.stroke();
        }
        finial(r, top, tilt, lift);
      }
      ctx.restore();
    }
    return {
      resize, draw,
      destroy() { canvas.width = canvas.height = tile.width = tile.height = print.width = print.height = 0; }
    };
  };
})();
