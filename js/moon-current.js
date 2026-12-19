// 长卷的流金与落英。由卷轴统一传入时间和进度，倒卷时无需重放粒子。
(() => {
  const {sin, cos, PI, min, max} = Math;
  const clamp = x => max(0, min(1, x));

  // 将点光和花瓣预绘成小纹样，逐帧只需旋转、缩放和叠印。
  function stamp(paint) {
    const tile = document.createElement('canvas');
    tile.width = tile.height = 64;
    paint(tile.getContext('2d'));
    return tile;
  }

  window.createMoonCurrent = canvas => {
    const ctx = canvas.getContext('2d');
    let w, h, amplitude, count;
    const light = stamp(c => {
      const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, '#ffffe0');
      g.addColorStop(.09, '#ffe298d9');
      g.addColorStop(.32, '#ffb44352');
      g.addColorStop(1, '#ffa52a00');
      c.fillStyle = g;
      c.fillRect(0, 0, 64, 64);
    });
    const petal = stamp(c => {
      const blush = c.createLinearGradient(12, 16, 48, 49);
      blush.addColorStop(0, '#fff0d9');
      blush.addColorStop(.53, '#ffbaa9');
      blush.addColorStop(1, '#bd5360');
      c.fillStyle = blush;
      c.beginPath();
      c.moveTo(5, 39);
      c.bezierCurveTo(1, 14, 18, 7, 32, 17);
      c.bezierCurveTo(49, 7, 55, 30, 60, 44);
      c.bezierCurveTo(44, 38, 12, 65, 5, 39);
      c.fill();
      c.fillStyle = '#fff2d8a8';
      c.beginPath();
      c.moveTo(8, 39);
      c.quadraticCurveTo(20, 21, 57, 43);
      c.quadraticCurveTo(22, 26, 8, 39);
      c.fill();
    });

    function resize(width, height) {
      w = width;
      h = height;
      const dpr = min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      amplitude = min(h * .071, w * .071);
      count = min(78, max(24, Math.round(w / 19)));
    }

    function glow(x, y, rx, ry, opacity) {
      ctx.globalAlpha = opacity;
      ctx.drawImage(light, x - rx, y - ry, rx * 2, ry * 2);
    }

    // u 从江岸指向月心；主线、缕丝、光点和滴落的起点共用同一条水脉。
    function current(side, t, reach, alpha, centerY) {
      const x = u => w * .5 * (1 + side * (1 - u));
      const phase = side * .54 + .23 * sin(t * .54 + side);
      const y = u => centerY + amplitude * (1 - u * u) *
        (side * sin(u * 7.1 + phase) + .17 * cos(u * 11 - t * .58 + side));
      const endX = x(reach), endY = y(reach);
      const steps = Math.ceil(36 + w * reach / 20);
      const path = new Path2D();
      path.moveTo(x(0), y(0));
      for (let i = 1; i <= steps; i++) {
        const u = reach * i / steps;
        path.lineTo(x(u), y(u));
      }
      // 几层不同宽度的透明金线构成纤细光晕，保留金丝间的暗隙。
      ctx.strokeStyle = '#ffae33';
      for (const [width, opacity] of [[18, .035], [9, .06], [4, .16], [2.3, .29]]) {
        ctx.lineWidth = width;
        ctx.globalAlpha = opacity * alpha;
        ctx.stroke(path);
      }
      ctx.strokeStyle = '#ffda83';
      ctx.lineWidth = .72;
      for (let strand = 1; strand <= 8; strand++) {
        const offset = amplitude * (.034 + .064 * strand);
        const sweep = .45 * sin(t * .67 + strand) + strand * 2.52;
        ctx.beginPath();
        for (let i = 0; i <= steps; i++) {
          const u = reach * i / steps;
          const dy = offset * (1 - (i / steps) ** 3) * sin(u * (8 + strand * .68) + sweep);
          ctx.lineTo(x(u), y(u) + dy);
        }
        ctx.globalAlpha = alpha * (.52 - strand * .05);
        ctx.stroke();
      }
      ctx.strokeStyle = '#fff1b3';
      ctx.lineWidth = 1.25;
      ctx.globalAlpha = alpha;
      ctx.stroke(path);

      for (let i = 0; i < count; i++) {
        const seed = i + (side === 1 ? 7 : 0);
        const u = (i + .5 + .43 * sin(seed * 5)) / count;
        if (u > reach) break;
        const px = x(u), py = y(u);
        const a = alpha * clamp((reach - u) * 28);
        const life = (seed * .618 + t * (.37 + .12 * sin(seed * 9))) % 1;
        const depth = .5 + .5 * sin(seed * 17);
        const drop = life * life * min(h * (.09 + depth * .17), h * (u > .52 ? .635 : .85) - py);
        const fade = a * sin(PI * life);
        const size = .5 + depth * 1.2;
        const dx = px + 4 * life * sin(seed * 3), dy = py + drop;
        glow(dx, dy, size * 4, size * 5, fade * .8);
        ctx.globalAlpha = fade * .9;
        ctx.fillStyle = '#ffe8a2';
        ctx.beginPath();
        ctx.ellipse(dx, dy, size * .74, size, 0, 0, PI * 2);
        ctx.fill();
        ctx.globalAlpha = fade * .38;
        ctx.fillRect(dx - .4, dy, .8, -min(drop, life * size * 10));
        const spark = .5 + .5 * cos(t * 2.1 + seed * 6.7);
        glow(px, py + 9 * sin(seed * 43 + t) * (1 - u), 2 + spark * 5, 2 + spark, a * spark);
      }
      // 光锋随两端的间隙收窄，真正合流后才点亮中心。
      const radius = reach === 1 ? 26 : min(23, w * .25 * (1 - reach));
      glow(endX, endY, radius * 2, radius * .41, alpha);
      glow(endX, endY, radius * .61, radius * .92, alpha);
    }

    function petals(t, alpha) {
      const total = Math.ceil(count * .31);
      for (let i = 0; i < total; i++) {
        const depth = .5 + .5 * sin(i * 13.7);
        const p = (i * .382 + t * (.042 + .052 * depth)) % 1;
        const side = i % 2 ? 1 : -1;
        const lane = .34 + .11 * sin(i * 3.73) + .053 * sin(t * .86 + i * 3);
        const size = (6 + 14 * depth) * min(1, .56 + w / 2000);
        const twist = i * 2.1 + t * (1 + depth);
        ctx.save();
        ctx.translate(w * (.5 + side * lane), h * (.91 - p * .93));
        ctx.rotate(twist * .76 + sin(p * 12));
        ctx.scale(1, .65 + .55 * cos(twist));
        ctx.globalAlpha = alpha * (.4 + .5 * depth) * min(1, p * 11, (1 - p) * 8) *
          clamp((lane - (w < 680 ? .21 : .12)) * 6);
        ctx.drawImage(petal, -size * .5, -size * .5, size, size);
        ctx.restore();
      }
    }

    function draw(timeSeconds, reach, alpha, petalAlpha, centerY) {
      ctx.clearRect(0, 0, w, h);
      if (reach > 0 && alpha > 0) {
        current(-1, timeSeconds, reach, alpha, centerY);
        current(1, timeSeconds, reach, alpha, centerY);
      }
      if (petalAlpha > 0) petals(timeSeconds, petalAlpha);
    }
    return {resize, draw};
  };
})();
