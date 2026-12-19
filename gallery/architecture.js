import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const span = 4.6;
const end = -span / 2;
const chestnut = 0x814434, walnut = 0x552e24, vermilion = 0xa1432e;
const bronze = 0xd2a064, celadon = 0x427670, brass = 0xffda96;

// 可平铺的纹理只在创建开间模板时计算一次，颜色、凹凸和粗糙度共用采样源。
function surface(size, shade) {
  const pixels = new Uint8Array(size * size * 4);
  let seed = 243;
  const rand = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296 - 0.5);
  const noise = Float32Array.from({length:256 * 256}, rand);
  function sample(u, v, w, h) {
    const x = u * w, y = v * h, i = Math.floor(x), j = Math.floor(y);
    const a = x - i, b = y - j;
    const row = (j & (h - 1)) * 256, next = ((j + 1) & (h - 1)) * 256;
    const left = i & (w - 1), right = (i + 1) & (w - 1);
    return (noise[row + left] * (1 - a) + noise[row + right] * a) * (1 - b)
      + (noise[next + left] * (1 - a) + noise[next + right] * a) * b;
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const offset = (y * size + x) * 4;
      const value = shade(x / size, y / size, sample, rand());
      if (typeof value === 'number') {
        pixels[offset] = pixels[offset + 1] = pixels[offset + 2] = THREE.MathUtils.clamp(value, 0, 255);
      } else pixels.set(value, offset);
      pixels[offset + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.anisotropy = 4;
  texture.generateMipmaps = texture.needsUpdate = true;
  return texture;
}

function grainMap() {
  return surface(512, (u, v, noise, speck) => {
    const flow = u + 0.042 * noise(u, v, 4, 4) + 0.009 * noise(u, v, 16, 8);
    const ring = 25 * flow + 1.8 * noise(flow, v, 8, 2);
    const pore = Math.pow(0.5 + 0.5 * Math.cos(ring * Math.PI * 2), 6);
    return 222 + 46 * noise(flow, v, 16, 4) + 42 * noise(flow, v, 128, 8)
      + 26 * noise(flow, v, 256, 32) + 12 * speck - 45 * pore;
  });
}

function silkMap() {
  return surface(128, (u, v, noise, speck) => {
    const edge = Math.pow(Math.abs(2 * u - 1), 5);
    const glow = Math.exp(-((v - 0.48) ** 2 * 10 + (u - 0.5) ** 2 * 1.5));
    const fibre = 8 * speck + 11 * noise(u, v, 32, 16) + 3 * Math.cos(v * 120 * Math.PI);
    return [Math.min(255, 246 + 30 * glow - 48 * edge + fibre),
      109 + 139 * glow - 27 * edge + fibre, 36 + 137 * glow - 9 * edge + fibre];
  });
}

// 一间一组，端柱只做一排；相邻间共用同一处梁架。整组可直接 clone()。
export function buildBay() {
  const group = new THREE.Group();
  group.name = '画廊 · 梁架';
  const timber = [], paint = [], metal = [], silk = [];
  const color = new THREE.Color();
  function add(batch, geometry, tint, x, y, z) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    const {position, uv} = g.attributes;
    const rgb = new Float32Array(position.count * 3);
    color.set(tint);
    const offset = x * 0.37 + y * 0.81 + z * 0.25;
    for (let i = 0; i < position.count; i++) {
      const px = Math.abs(position.getX(i) + x), py = position.getY(i) + y;
      const dz = Math.abs(Math.abs(position.getZ(i) + z) + end);
      if (batch === silk) {
        uv.setXY(i, uv.getX(i) * 8, 0.5 + (py - 2.69) / 0.33);
        color.toArray(rgb, i * 3);
        continue;
      }
      uv.setXY(i, uv.getX(i) + offset, uv.getY(i) + offset * 0.33);
      // 柱根、梁下、斗栱深处的遮蔽，以及宫灯向相邻木作反射的微暖色。
      const contact = 0.48 * Math.exp(-py * 6) + 0.27 * Math.exp(-Math.abs(py - 3.78) * 10)
        + 0.24 * Math.exp(-Math.abs(px - 2.32) * 5 - dz * 3);
      const warmth = 0.7 * Math.exp(-((px - 1.56) ** 2 + (py - 2.69) ** 2 + dz ** 2) * 2);
      rgb[3 * i] = color.r * (1 - contact + warmth);
      rgb[3 * i + 1] = color.g * (1 - contact + warmth * 0.52);
      rgb[3 * i + 2] = color.b * (1 - contact + warmth * 0.2);
    }
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    g.translate(x, y, z);
    batch.push(g);
  }

  function block(batch, tint, x, y, z, w, h, d, angle = 0) {
    const large = Math.max(w, h, d) > 0.45 && Math.min(w, h, d) > 0.07;
    const g = large ? new RoundedBoxGeometry(w, h, d, 1, 0.009)
      : new THREE.BoxGeometry(w, h, d, w > 4 ? 12 : 1, 1, d > 4 ? 12 : 1);
    if (batch === timber) {
      const {uv, position, normal} = g.attributes;
      // 按实际长度展开纹理，细枋与宽梁具有相同的木纹密度。
      for (let i = 0; i < uv.count; i++) {
        const px = position.getX(i), py = position.getY(i), pz = position.getZ(i);
        const top = Math.abs(normal.getY(i)) > 0.7;
        const along = w > d ? px : pz;
        const across = w > d ? pz : px;
        if (top) uv.setXY(i, across * 1.6, along * 0.42);
        else if (h > Math.max(w, d)) uv.setXY(i, (px + pz) * 1.6, py * 0.42);
        else uv.setXY(i, py * 1.6, (along + across) * 0.42);
      }
    }
    if (angle) g.rotateZ(angle);
    add(batch, g, tint, x, y, z);
  }

  function round(batch, tint, x, y, z, top, bottom, h, sides = 16) {
    const g = new THREE.CylinderGeometry(top, bottom, h, sides, h > 2 ? 10 : 1);
    if (batch === timber) {
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * h * 0.42);
    }
    add(batch, g, tint, x, y, z);
  }

  // 雀替下缘沿云头回卷，沿同一轮廓镶一条窄铜边。
  function corbel(side) {
    const x = side * 2.32;
    const profile = new THREE.Shape();
    profile.moveTo(0, 0);
    profile.lineTo(1.18, 0);
    profile.lineTo(1.18, -0.048);
    profile.bezierCurveTo(1.1, -0.2, 0.99, -0.03, 0.87, -0.18);
    profile.bezierCurveTo(0.77, -0.32, 0.68, -0.15, 0.54, -0.29);
    profile.bezierCurveTo(0.44, -0.4, 0.51, -0.48, 0.34, -0.51);
    profile.lineTo(0.24, -0.5);
    profile.quadraticCurveTo(0.24, -0.66, 0, -0.69);
    profile.closePath();
    for (const [depth, scale, tint, batch] of [
      [0.15, 1, walnut, timber], [0.158, 0.93, bronze, metal], [0.166, 0.87, chestnut, timber]
    ]) {
      const g = new THREE.ExtrudeGeometry(profile, {depth, bevelEnabled:false, curveSegments:6});
      g.scale(scale, scale, 1);
      if (side > 0) g.rotateY(Math.PI);
      add(batch, g, tint, x, 3.265, end + side * depth / 2);
    }
    const rosette = x - side * 0.3;
    for (const face of [-1, 1]) {
      block(metal, bronze, rosette, 3.075, end + face * 0.085, 0.17, 0.17, 0.012, Math.PI / 4);
      block(paint, celadon, rosette, 3.075, end + face * 0.093, 0.125, 0.125, 0.01, Math.PI / 4);
      block(metal, brass, rosette, 3.075, end + face * 0.101, 0.058, 0.058, 0.01, Math.PI / 4);
    }
  }

  function column(side) {
    const x = side * 2.32;
    // 方趺、覆盆、勒脚和微有收分的柱身。
    block(paint, 0x736e60, x, 0.045, end, 0.49, 0.09, 0.49);
    round(paint, 0xb4aa94, x, 0.111, end, 0.224, 0.24, 0.044, 24);
    round(paint, 0x938c7e, x, 0.166, end, 0.17, 0.222, 0.07, 24);
    round(paint, 0xc5b699, x, 0.215, end, 0.184, 0.17, 0.032, 24);
    round(timber, vermilion, x, 1.715, end, 0.144, 0.166, 2.98, 36);
    for (const [y, radius] of [[0.295, 0.17], [2.862, 0.151], [3.07, 0.153]]) {
      round(timber, walnut, x, y, end, radius, radius, 0.09, 24);
      for (const dy of [-0.042, 0.042]) {
        round(metal, bronze, x, y + dy, end, radius + 0.003, radius + 0.003, 0.012, 24);
      }
    }
    corbel(side);
    // 坐斗、栱臂、散斗逐级出跳，承接横梁和纵枋。
    for (let i = 0; i < 3; i++) {
      const y = 3.16 + i * 0.152, reach = 0.24 + i * 0.14;
      const cx = x - side * 0.08 * i;
      block(timber, walnut, cx, y, end, 0.33 + i * 0.14, 0.075, 0.33 + i * 0.14);
      block(timber, chestnut, cx, y + 0.073, end, reach * 2, 0.095, 0.22);
      block(timber, chestnut, cx, y + 0.073, end, 0.22, 0.095, reach * 2);
      for (const [dx, dz] of [[0, reach], [0, -reach], [-side * reach, 0]]) {
        block(paint, celadon, cx + dx, y + 0.11, end + dz, 0.155, 0.079, 0.155);
        block(metal, bronze, cx + dx, y + 0.15, end + dz, 0.171, 0.016, 0.171);
      }
    }
    const rail = side * 2.33;
    block(timber, walnut, rail, 3.48, 0, 0.31, 0.36, span);
    block(timber, chestnut, rail, 3.13, 0, 0.15, 0.094, span);
    block(metal, bronze, rail, 3.16, 0, 0.16, 0.015, span);
    for (let i = -5; i <= 5; i++) {
      const z = i * 0.36;
      const lattice = new THREE.BoxGeometry(0.054, 0.165, 0.165).rotateX(Math.PI / 4);
      add(timber, lattice, chestnut, rail, 3.223, z);
      const jewel = new THREE.BoxGeometry(0.058, 0.093, 0.093).rotateX(Math.PI / 4);
      add(paint, jewel, celadon, rail, 3.223, z);
      block(timber, walnut, rail, 3.232, z + 0.18, 0.08, 0.21, 0.032);
    }
  }

  function lantern(side) {
    const x = side * 1.56, z = end, y = 2.69;
    const ring = (batch, tint, offset, a, b, h) => round(batch, tint, x, y + offset, z, a, b, h, 8);
    ring(metal, bronze, 0.391, 0.009, 0.009, 0.306);
    ring(timber, walnut, 0.242, 0.046, 0.172, 0.071);
    ring(metal, brass, 0.205, 0.189, 0.189, 0.015);
    ring(timber, walnut, 0.18, 0.176, 0.151, 0.038);
    ring(silk, 0xffffff, 0.139, 0.149, 0.179, 0.047);
    ring(silk, 0xffffff, 0, 0.179, 0.179, 0.233);
    ring(silk, 0xffffff, -0.139, 0.179, 0.149, 0.047);
    for (const sign of [-1, 1]) {
      ring(metal, bronze, 0.116 * sign, 0.184, 0.184, 0.01);
      ring(metal, bronze, 0.086 * sign, 0.181, 0.181, 0.005);
      ring(timber, walnut, 0.16 * sign, 0.161, 0.161, 0.018);
    }
    for (let j = 0; j < 8; j++) {
      const angle = j * Math.PI / 4;
      const dx = Math.sin(angle), dz = Math.cos(angle);
      block(timber, walnut, x + dx * 0.178, y, z + dz * 0.178, 0.014, 0.245, 0.014);
      for (const dy of [-0.107, 0.107]) {
        round(metal, brass, x + dx * 0.18, y + dy, z + dz * 0.18, 0.012, 0.012, 0.024, 6);
      }
      if (j % 2 === 0) {
        round(metal, bronze, x + dx * 0.149, y - 0.208, z + dz * 0.149, 0.004, 0.004, 0.099, 6);
        round(paint, vermilion, x + dx * 0.149, y - 0.285, z + dz * 0.149, 0.007, 0.015, 0.1, 6);
      }
    }
    ring(timber, walnut, -0.19, 0.166, 0.086, 0.05);
    ring(metal, brass, -0.219, 0.094, 0.094, 0.014);
    ring(paint, celadon, -0.256, 0.031, 0.026, 0.064);
    ring(metal, bronze, -0.29, 0.023, 0.023, 0.034);
    ring(paint, vermilion, -0.387, 0.016, 0.038, 0.172);
  }

  // 井格式平棊与横梁；细饰略出木面，使斜看时仍有层次。
  block(timber, walnut, 0, 3.817, 0, 5, 0.066, span);
  for (let i = -4; i <= 4; i++) {
    const x = i * 0.53;
    block(timber, chestnut, x, 3.743, 0, 0.069, 0.098, span);
    block(metal, bronze, x, 3.69, 0, 0.012, 0.009, span);
  }
  for (let i = -3; i <= 3; i++) {
    block(timber, chestnut, 0, 3.746, i * span / 8, 4.58, 0.086, 0.074);
  }
  block(timber, walnut, 0, 3.494, end, 4.84, 0.414, 0.34);
  block(timber, chestnut, 0, 3.257, end, 4.61, 0.084, 0.371);
  for (const face of [-1, 1]) {
    block(paint, 0x265854, 0, 3.48, end + face * 0.171, 3.92, 0.175, 0.018);
    for (const dy of [-0.101, 0.101]) {
      block(metal, bronze, 0, 3.48 + dy, end + face * 0.177, 3.94, 0.015, 0.016);
    }
    for (let i = -6; i <= 6; i++) {
      const x = i * 0.285;
      for (const sign of [-1, 1]) {
        block(metal, bronze, x + sign * 0.066, 3.48, end + face * 0.182, 0.092, 0.092, 0.01, Math.PI / 4);
      }
      block(paint, vermilion, x, 3.48, end + face * 0.191, 0.055, 0.055, 0.01, Math.PI / 4);
    }
  }
  for (const side of [-1, 1]) {
    column(side);
    lantern(side);
  }

  function merge(name, parts, material) {
    const mesh = new THREE.Mesh(mergeGeometries(parts, false), material);
    mesh.name = name;
    group.add(mesh);
  }
  const grain = grainMap();
  const patina = surface(256, (u, v, noise, speck) =>
    223 + 32 * noise(u, v, 8, 8) + 28 * noise(u, v, 32, 32) + 24 * speck);
  const silkTexture = silkMap();
  silkTexture.colorSpace = THREE.SRGBColorSpace;
  merge('栗色木构', timber, new THREE.MeshStandardMaterial({
    vertexColors:true, map:grain, roughnessMap:grain, roughness:0.52,
    bumpMap:grain, bumpScale:0.0018
  }));
  merge('石础与彩画', paint, new THREE.MeshStandardMaterial({
    vertexColors:true, map:patina, bumpMap:patina, bumpScale:0.002, roughness:0.8
  }));
  merge('鎏金镶边', metal, new THREE.MeshStandardMaterial({
    vertexColors:true, map:patina, metalness:0.54, roughness:0.35, roughnessMap:patina
  }));
  merge('八角灯纱', silk, new THREE.MeshBasicMaterial({map:silkTexture, toneMapped:false}));
  return group;
}
