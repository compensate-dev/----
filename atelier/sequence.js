import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

export function frameUrl(variant, frame, detail = false) {
  const dir = detail ? variant.detailDir : variant.dir
  return `${dir}/frame_${String(frame).padStart(3, '0')}.webp`
}

const mix = (a, b, t) => a + (b - a) * t
function ease(from, to, position) {
  const t = Math.min(1, Math.max(0, (position - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

// 镜头只横移，纵坐标与尺寸仅由视口决定，正放和倒放共用同一条轨迹。
// 竖屏缩短横移行程，给月钩、叶尖和流苏留出边距。
function bookmarkCamera(p, width, height, portrait) {
  const travel = ease(.025, .91, p)
  const h = portrait ? Math.min(height * .52, width * 1.04) : Math.min(height * .95, width * .71)
  const cx = width * (portrait ? mix(.595, .365, travel) : mix(.68, .285, travel))
  const cy = height * (portrait ? .294 : .47)
  return { h, cx, cy }
}

// 印面先朝向观者。到第 6 帧才开始迸散，预留一段时间让展签先退下；
// 碎片聚拢时镜头略退，最后让完整的印身停在左侧，空出落款的位置。
function sealCamera(p, width, height, portrait) {
  const open = ease(.02, .33, p)
  const gather = ease(.36, .61, p)
  const settle = ease(.52, .88, p)
  const size = mix(1.08, .94, open) - gather * .18 + settle * .075
  // 横屏给散开的印钮和上方导航留出距离，竖屏留足两侧碎片的出画空间。
  const headroom = portrait ? 0 : .1 * ease(.12, .27, p) * (1 - gather)
  const h = (portrait ? Math.min(height * .55, width * 1.06) : Math.min(height, width * .77)) * (size - headroom)
  const cx = width * (portrait ? .54 - .04 * open - .06 * settle : .69 - .19 * open - .186 * settle)
  const cy = height * (portrait ? .298 + .15 * open - .15 * settle : .48 + .012 * open - .01 * settle)
  return { h, cx, cy }
}

// 将原片末段较长的静止镜头压缩，给印面转身和层叠合印更多滚动行程。
function sealFrame(p) {
  if (p < .16) return 5 * p / .16
  if (p < .37) return mix(5, 30, (p - .16) / .21)
  if (p < .81) return mix(30, 72, (p - .37) / .44)
  return mix(72, 96, (p - .81) / .19)
}

// 原片已有微距推进，交卷时略退，让纸带的弧线越过画心；
// 收尾跟着卷芯向左停住，把右侧的薄雾留给落款。
function tapeCamera(p, width, height, portrait) {
  const unfold = ease(.055, .37, p)
  const macro = ease(.37, .53, p) * (1 - ease(.58, .73, p))
  const rest = ease(.61, .88, p)
  const middle = unfold - rest
  const bookend = portrait ? Math.min(height * .43, width * .72) : Math.min(height * .86, width * .51)
  const full = portrait ? Math.min(height * .59, width * .9) : Math.min(height * 1.04, width * .62)
  const h = mix(bookend, full, middle) * (1 - .09 * macro)
  const cx = width * (portrait ? .54 - .055 * unfold - .055 * macro + .01 * rest
    : .63 - .14 * unfold - .04 * macro - .215 * rest)
  const cy = height * (portrait ? .298 + .16 * middle : .5 + .026 * middle)
  return { h, cx, cy }
}

// 纸带在第 93 帧横贯画面；给这一弧和第 150 帧开始的生花各留一拍。
function tapeFrame(p) {
  if (p < .18) return mix(0, 33, p / .18)
  if (p < .42) return mix(33, 93, (p - .18) / .24)
  if (p < .62) return mix(93, 150, (p - .42) / .2)
  if (p < .86) return mix(150, 205, (p - .62) / .24)
  return mix(205, 241, (p - .86) / .14)
}

const shots = {
  autumn: { camera: bookmarkCamera, frame: (p, last) => p * last },
  seal: { camera: sealCamera, frame: sealFrame },
  tape: { camera: tapeCamera, frame: tapeFrame },
}

// 与浏览器原生滚动共用一条时间轴。展映期间只更新画布和 CSS 变量，
// React 只在切换章节时更新；播放前后的滚动由 usePlayback 交还浏览器。
export function attachSequence({ track, stage, canvas, variant, reduced, playingRef, onChapter, onEnd, onImmersion }) {
  const ctx = canvas.getContext('2d', { alpha: false })
  const last = variant.count - 1
  const { camera, frame } = shots[variant.id]
  const frameAt = p => Math.round(frame(p, last))
  const frames = new Map()
  const failed = new Set()
  let pending = new Set(), preview
  const anchors = variant.chapters.map(cue => frameAt(cue.shot))
  let queue = [], raf = 0, disposed = false, target = 0, shown = -1, chapter = -1
  let width = 0, height = 0, scale = 1, portrait = false, progress = 0
  let detail = false, direction = 1
  let immersed, atEnd
  // 素材边缘收黑，横移时不露出矩形画框。
  const fade = ctx?.createLinearGradient(0, 0, 0, 1)
  fade?.addColorStop(0, '#000')
  const topFade = variant.id === 'tape' ? .13 : .07
  const bottomFade = variant.id === 'tape' ? .78 : .88
  fade?.addColorStop(topFade, 'transparent')
  fade?.addColorStop(bottomFade, 'transparent')
  fade?.addColorStop(1, '#000')
  const sides = ctx?.createLinearGradient(0, 0, 1, 0)
  sides?.addColorStop(0, '#000')
  sides?.addColorStop(.055, 'transparent')
  sides?.addColorStop(.945, 'transparent')
  sides?.addColorStop(1, '#000')

  function render() {
    raf = 0
    if (!ctx || !width || !height) return
    // 切档期间即使连续改变窗口大小，也优先重绘上一档的同一帧。
    if (preview && shown === target && !frames.has(target)) {
      draw(preview)
      return
    }
    if (!frames.size || (shown === -1 && target === 0 && pending.has(0))) return
    // 尚未解码或缺帧时临时采用最近帧，目标帧到达即重绘。
    let nearest = target
    for (let d = 1; !frames.has(nearest) && d <= last; d++) {
      nearest = frames.has(target - d) ? target - d : target + d
    }
    const image = frames.get(nearest)
    if (!image) return
    preview = undefined
    draw(image)
    if (shown !== nearest) {
      shown = nearest
      canvas.dataset.frame = String(shown)
    }
  }
  function draw(image) {
    const { h, cx, cy } = camera(progress, width, height, portrait)
    const w = image.naturalWidth / image.naturalHeight * h
    ctx.resetTransform()
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.setTransform(w * scale, 0, 0, h * scale, (cx - w / 2) * scale, (cy - h / 2) * scale)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(image, 0, 0, 1, 1)
    ctx.fillStyle = fade
    ctx.fillRect(0, 0, 1, topFade)
    ctx.fillRect(0, bottomFade, 1, 1 - bottomFade)
    ctx.fillStyle = sides
    ctx.fillRect(0, 0, .055, 1)
    ctx.fillRect(.945, 0, .055, 1)
  }
  function requestDraw() {
    if (!raf && !disposed) raf = requestAnimationFrame(render)
  }
  function measure() {
    width = canvas.clientWidth
    height = canvas.clientHeight
    portrait = getComputedStyle(stage).getPropertyValue('--stack').trim() === '1'
    // 以书签在屏幕上的实际像素高度选帧，画布最多覆盖一张 4K 屏。
    scale = Math.min(window.devicePixelRatio || 1, Math.sqrt(3840 * 2160 / Math.max(1, width * height)))
    const w = Math.round(width * scale), h = Math.round(height * scale)
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    const next = !!variant.detailDir && !navigator.connection?.saveData &&
      camera(progress, width, height, portrait).h * scale > variant.frameHeight
    if (next !== detail) {
      detail = next
      // 切换屏幕时保留正在显示的帧，直到新清晰度解码完毕。
      preview = frames.get(shown) || preview
      frames.clear()
      failed.clear()
      pending = new Set()
      if (queue.length) prioritize()
    }
    requestDraw()
  }

  // 双倍帧解码后每张约 12.5 MiB：浏览时保留窄预读窗，完整展映时略增并行与前瞻，过后立即回收。
  function prioritize() {
    const moving = !!playingRef?.current
    const ahead = detail ? (moving ? 6 : 4) : (moving ? 16 : 10)
    const behind = detail ? (moving ? 2 : 1) : (moving ? 6 : 5)
    queue = [target]
    if (!reduced) {
      for (let d = 1; d <= ahead; d++) {
        queue.push(target + d * direction)
        if (d <= behind) queue.push(target - d * direction)
      }
      queue.push(...anchors)
    }
    for (const i of frames.keys()) {
      if (i !== shown && !queue.includes(i)) frames.delete(i)
    }
    load()
  }
  async function decode(i, high) {
    const image = new Image()
    image.decoding = 'async'
    image.fetchPriority = i === target ? 'high' : 'low'
    image.src = frameUrl(variant, i, high)
    await image.decode()
    return image
  }
  function load() {
    if (disposed || !ctx) return
    const limit = detail ? (playingRef?.current ? 5 : 3) : (playingRef?.current ? 7 : 4)
    for (const i of queue) {
      if (pending.size >= limit) break
      if (i < 0 || i > last || pending.has(i) || frames.has(i) || failed.has(i)) continue
      const batch = pending
      batch.add(i)
      const high = detail
      decode(i, high).catch(error => {
        if (!high || disposed || pending !== batch || !queue.includes(i)) throw error
        return decode(i, false)
      }).then(image => {
        if (disposed || pending !== batch || !queue.includes(i)) return
        frames.set(i, image)
        if (shown === -1 || i === target || Math.abs(i - target) < Math.abs(shown - target)) requestDraw()
      }).catch(() => {
        if (batch === pending && queue.includes(i)) {
          failed.add(i)
          if (i === target) requestDraw()
        }
      }).finally(() => {
        if (batch !== pending) return
        batch.delete(i)
        load()
      })
    }
  }
  function update(position) {
    const next = reduced ? 0 : position
    if (next !== progress) {
      progress = next
      const previous = target
      target = frameAt(progress)
      if (target !== previous) {
        direction = Math.sign(target - previous)
        prioritize()
      }
      requestDraw()
    }
    const index = variant.chapters.reduce((at, cue, i) => position >= cue.progress ? i : at, 0)
    if (index !== chapter) {
      chapter = index
      onChapter(index)
    }
    // 物件经过画心时不叠文字；先收住右侧的高光，再从右侧引入下一句词。
    const exit = ease(.01, variant.id === 'seal' ? .165 : .225, progress)
    const shade = ease(.705, .812, progress)
    const enter = ease(.76, .945, progress)
    const hideCopy = exit >= .98 && enter <= .02
    if (immersed !== hideCopy) {
      immersed = hideCopy
      onImmersion(immersed)
    }
    if (atEnd !== (position >= .9995)) {
      atEnd = position >= .9995
      onEnd(atEnd)
    }
    stage.style.setProperty('--progress', position.toFixed(5))
    stage.style.setProperty('--exit', exit.toFixed(5))
    stage.style.setProperty('--shade', shade.toFixed(5))
    stage.style.setProperty('--enter', enter.toFixed(5))
    if (variant.interlude) stage.style.setProperty('--interlude', (ease(.24, .34, progress) * (1 - ease(.6, .7, progress))).toFixed(5))
  }
  measure()
  const observer = new ResizeObserver(measure)
  observer.observe(canvas)
  window.addEventListener('resize', measure)
  const trigger = ScrollTrigger.create({
    trigger: track,
    start: 'top top',
    end: () => `+=${Math.max(1, track.offsetHeight - stage.offsetHeight)}`,
    onUpdate: self => update(self.progress),
    onRefresh: self => update(self.progress),
  })
  update(trigger.progress)
  prioritize()
  return () => {
    disposed = true
    trigger.kill()
    cancelAnimationFrame(raf)
    observer.disconnect()
    window.removeEventListener('resize', measure)
    frames.clear()
  }
}
