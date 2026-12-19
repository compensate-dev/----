import {BufferGeometry, DataTexture, DoubleSide, Float32BufferAttribute, LinearFilter,
  Matrix4, Ray, RedFormat, Vector3} from 'three';
import {MeshBVH} from 'three-mesh-bvh';

const reach = 1.08;
const samples = 12;

// 只为一间廊子建加速结构。远离地面和挂帖墙的细部不可能遮挡短射线。
function* shadowTree(panel) {
  const vertices = [], indices = [];
  panel.updateWorldMatrix(true, true);
  const inverse = new Matrix4().copy(panel.matrixWorld).invert();
  const meshes = [];
  panel.traverseVisible(mesh => {
    if (mesh.isMesh && mesh.castShadow) meshes.push(mesh);
  });
  for (const mesh of meshes) {
    const {index, attributes: {position}} = mesh.geometry;
    const transform = new Matrix4().multiplyMatrices(inverse, mesh.matrixWorld);
    const point = new Vector3(), base = vertices.length / 3;
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(transform);
      vertices.push(point.x, point.y, point.z);
    }
    const at = i => base + (index ? index.getX(i) : i);
    for (let i = 0, count = index?.count ?? position.count; i < count; i += 3) {
      const a = at(i), b = at(i + 1), c = at(i + 2);
      if (Math.min(vertices[3*a], vertices[3*b], vertices[3*c]) > -2.5 + reach &&
          Math.min(vertices[3*a+1], vertices[3*b+1], vertices[3*c+1]) > reach) continue;
      indices.push(a, b, c);
    }
    yield;
  }
  if (!indices.length) return null;
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  return new MeshBVH(geometry);
}

// 重复铺设的方向跨边界滤波，避免在相邻开间的接缝处截断柱影。
function smooth(source, width, height, wall) {
  const tmp = new Uint8Array(source.length);
  for (let i = 0; i < source.length; i++) {
    const x = i % width;
    const prev = x ? i - 1 : wall ? i + width - 1 : i;
    const next = x < width - 1 ? i + 1 : wall ? i - width + 1 : i;
    tmp[i] = Math.round((source[prev] + source[i]*2 + source[next]) / 4);
  }
  for (let i = 0; i < source.length; i++) {
    const prev = i >= width ? i - width : wall ? i : i + source.length - width;
    const next = i < source.length - width ? i + width : wall ? i : i + width - source.length;
    source[i] = Math.round((tmp[prev] + tmp[i]*2 + tmp[next]) / 4);
  }
}

function* trace(tree, radius, map, wall) {
  const {width, height} = map.image;
  const result = new Uint8Array(width * height);
  const ray = new Ray(), adjacent = new Ray();
  const step = 2 * Math.atan(2.3 / radius);
  const cos = Math.cos(step), sin = Math.sin(step);
  for (let i = 0; i < result.length; i++) {
    const u = (i % width + .5) / width;
    const v = (Math.floor(i / width) + .5) / height;
    const x = wall ? -2.5 : 5*u - 2.5;
    const half = 2.3 * (1 - x/radius);
    const z = (1 - 2*(wall ? u : v)) * half;
    ray.origin.set(wall ? x + .003 : x, wall ? v*3.85 : .003, z);
    // 将边缘的射线转入相邻间的局部坐标，不再为左右各建一棵 BVH。
    const across = (half - Math.abs(z)) * Math.cos(step/2) < reach;
    const s = z > 0 ? -sin : sin;
    const dx = ray.origin.x - radius;
    adjacent.origin.set(radius + cos*dx + s*z, ray.origin.y, cos*z - s*dx);
    let occlusion = 0;
    const phase = i * 2.399963;
    for (let k = 0; k < samples; k++) {
      // 余弦加权的半球采样，每个像素旋转采样序列以打散条纹。
      const r2 = (k + .5)/samples, r = Math.sqrt(r2), angle = phase + k*2.399963;
      const normal = Math.sqrt(1 - r2), tangent = r*Math.cos(angle);
      const d = ray.direction.set(wall ? normal : tangent, wall ? tangent : normal, r*Math.sin(angle));
      let distance = tree.raycastFirst(ray, DoubleSide, .001, reach)?.distance ?? reach;
      if (across) {
        adjacent.direction.set(cos*d.x + s*d.z, d.y, cos*d.z - s*d.x);
        distance = tree.raycastFirst(adjacent, DoubleSide, .001, distance)?.distance ?? distance;
      }
      occlusion += (1 - distance/reach) ** 2;
    }
    result[i] = Math.round(255 * (1 - .78 * occlusion / samples));
    if (i % 16 === 15) yield;
  }
  smooth(result, width, height, wall);
  map.image.data.set(result);
  map.needsUpdate = true;
}

// 先用白图编译材质；空闲时切片计算，完成后同一材质的所有开间共用结果。
export function bakeOcclusion(panel, radius, floorMat, wallMat, invalidate) {
  function attach(material, width, height) {
    const map = new DataTexture(new Uint8Array(width*height).fill(255), width, height, RedFormat);
    map.minFilter = map.magFilter = LinearFilter;
    map.needsUpdate = true;
    material.aoMap = map;
    material.needsUpdate = true;
    return map;
  }
  const floor = attach(floorMat, 80, 80), wall = attach(wallMat, 96, 64);
  function* bake() {
    const tree = yield* shadowTree(panel);
    if (!tree) return;
    yield;
    yield* trace(tree, radius, floor, false);
    yield* trace(tree, radius, wall, true);
    invalidate();
  }
  const job = bake();
  const idle = typeof requestIdleCallback === 'function';
  let handle;
  function schedule() {
    handle = idle ? requestIdleCallback(tick, {timeout:100}) : setTimeout(tick, 8);
  }
  function tick(deadline) {
    const until = performance.now() + Math.min(4, deadline?.timeRemaining() ?? 3);
    do {
      if (job.next().done) return;
    } while (performance.now() < until);
    schedule();
  }
  schedule();
  return () => {
    if (idle) cancelIdleCallback(handle);
    else clearTimeout(handle);
    job.return();
    if (floorMat.aoMap === floor) floorMat.aoMap = null;
    if (wallMat.aoMap === wall) wallMat.aoMap = null;
    floor.dispose();
    wall.dispose();
  };
}
