import { useCallback, useLayoutEffect, useRef, useState } from 'react'

const scrollKeys = new Set(['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', ' '])
const blockKeys = new Set([...scrollKeys, 'Home', 'End'])
const interactive = 'a,button,input,textarea,select,[role="button"],[contenteditable="true"]'

// 滚动或滑动只负责触发一次完整展映；播放期间由时间轴推动原生滚动位置，
// 到卷首或卷尾才交还滚动，不在中间某帧停住。
export default function usePlayback(trackRef, stageRef, blocked, duration = 4000) {
  const [playing, setPlaying] = useState(false)
  const cancel = useRef(null)
  const blockedRef = useRef(blocked)
  blockedRef.current = blocked

  const stop = useCallback(() => {
    if (!cancel.current) return
    cancel.current()
    cancel.current = null
    setPlaying(false)
  }, [])

  useLayoutEffect(() => { if (blocked) stop() }, [blocked, stop])
  useLayoutEffect(() => { stop() }, [duration, stop])
  useLayoutEffect(() => () => cancel.current?.(), [])

  function measure() {
    const track = trackRef.current, stage = stageRef.current
    if (!track || !stage || blockedRef.current || document.hidden) return null
    const range = track.offsetHeight - stage.offsetHeight
    if (range <= 0) return null
    const top = track.getBoundingClientRect().top + window.scrollY
    const offset = window.scrollY - top
    return {
      range, top, offset,
      progress: Math.min(1, Math.max(0, offset / range)),
      active: offset >= -4 && offset <= range + 4,
    }
  }

  const play = useCallback(direction => {
    if (cancel.current || blockedRef.current || document.hidden) return false
    const shot = measure()
    if (!shot || !shot.active) return false
    const forward = direction >= 0
    const from = shot.progress
    if (forward ? from >= .9995 : from <= .0005) return false

    const { top, range } = shot
    const start = performance.now()
    let frame
    function advance(now) {
      const track = trackRef.current, stage = stageRef.current
      if (!track || !stage || blockedRef.current || document.hidden) return stop()
      const liveRange = track.offsetHeight - stage.offsetHeight
      const liveTop = track.getBoundingClientRect().top + window.scrollY
      // 旋转屏幕或改变布局时停在当前进度，下一次滚动可从该处继续。
      if (Math.abs(liveRange - range) > 2 || Math.abs(liveTop - top) > 2) return stop()
      const elapsed = Math.max(0, now - start) / duration
      const progress = forward ? Math.min(1, from + elapsed) : Math.max(0, from - elapsed)
      window.scrollTo({ top: top + progress * range, behavior: 'instant' })
      if (forward ? progress >= 1 : progress <= 0) return stop()
      frame = requestAnimationFrame(advance)
    }

    cancel.current = () => cancelAnimationFrame(frame)
    setPlaying(true)
    frame = requestAnimationFrame(advance)
    return true
  }, [duration, stageRef, stop, trackRef])

  useLayoutEffect(() => {
    const events = new AbortController()
    const { signal } = events
    let touch = null

    const active = () => {
      if (blockedRef.current || document.hidden) return null
      const shot = measure()
      return shot?.active ? shot : null
    }
    function consume(direction) {
      if (cancel.current) return true
      const shot = active()
      if (!shot) return false
      if (direction > 0 ? shot.progress >= .9995 : shot.progress <= .0005) return false
      return play(direction)
    }

    function onWheel(event) {
      if (cancel.current) {
        if (event.cancelable) event.preventDefault()
        return
      }
      if (event.ctrlKey || Math.abs(event.deltaY) < 1) return
      if (consume(event.deltaY > 0 ? 1 : -1) && event.cancelable) event.preventDefault()
    }

    function onTouchStart(event) {
      const point = event.touches[0]
      touch = point && !blockedRef.current
        ? { x: point.clientX, y: point.clientY, axis: null, handled: false }
        : null
    }
    function onTouchMove(event) {
      if (cancel.current) {
        if (event.cancelable) event.preventDefault()
        return
      }
      if (!touch || touch.handled || !event.touches[0]) return
      const point = event.touches[0]
      const dx = point.clientX - touch.x, dy = point.clientY - touch.y
      if (!touch.axis) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 10) return
        touch.axis = Math.abs(dy) >= Math.abs(dx) ? 'y' : 'x'
      }
      if (touch.axis !== 'y') return
      // 手指上划对应页面向下滚动；下划则完整倒放回卷首。
      if (consume(dy < 0 ? 1 : -1)) {
        touch.handled = true
        if (event.cancelable) event.preventDefault()
      }
    }
    const onTouchEnd = () => { touch = null }

    function onKeyDown(event) {
      if (cancel.current) {
        if (event.key === 'Escape') {
          event.preventDefault()
          stop()
          return
        }
        if (!event.altKey && !event.ctrlKey && !event.metaKey &&
          blockKeys.has(event.key) && !event.target?.closest?.(interactive)) {
          event.preventDefault()
        }
        return
      }
      if (blockedRef.current || event.altKey || event.ctrlKey || event.metaKey) return
      if (!scrollKeys.has(event.key) || event.target?.closest?.(interactive)) return
      const back = event.key === 'ArrowUp' || event.key === 'PageUp' ||
        (event.key === ' ' && event.shiftKey)
      if (consume(back ? -1 : 1)) event.preventDefault()
    }

    const onHidden = () => { if (document.hidden) stop() }
    const onAnchor = event => {
      if (cancel.current && event.target?.closest?.('a[href]')) stop()
    }

    window.addEventListener('wheel', onWheel, { passive: false, signal })
    window.addEventListener('touchstart', onTouchStart, { passive: true, signal })
    window.addEventListener('touchmove', onTouchMove, { passive: false, signal })
    window.addEventListener('touchend', onTouchEnd, { passive: true, signal })
    window.addEventListener('touchcancel', onTouchEnd, { passive: true, signal })
    window.addEventListener('keydown', onKeyDown, { signal })
    window.addEventListener('pagehide', stop, { signal })
    window.addEventListener('click', onAnchor, { capture: true, signal })
    document.addEventListener('visibilitychange', onHidden, { signal })
    return () => events.abort()
  }, [play, stop])

  return { playing, stop }
}
