import { useCallback, useLayoutEffect, useRef, useState } from 'react'

const duration = 5440
const scrollKeys = new Set(['Escape', 'ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '])

// 播放只推动原生滚动条，不另建动画时间轴；手动接管后可从停下的位置续播。
export default function usePlayback(trackRef, stageRef, blocked) {
  const [playing, setPlaying] = useState(false)
  const cancel = useRef(null)
  const stop = useCallback(() => {
    if (!cancel.current) return
    cancel.current()
    cancel.current = null
    setPlaying(false)
  }, [])

  useLayoutEffect(() => { if (blocked) stop() }, [blocked, stop])
  useLayoutEffect(() => () => cancel.current?.(), [])

  function toggle() {
    if (cancel.current) return stop()
    const track = trackRef.current, stage = stageRef.current
    if (blocked || !track || !stage || document.hidden) return
    const range = track.offsetHeight - stage.offsetHeight
    if (range <= 0) return
    const top = track.getBoundingClientRect().top + window.scrollY
    let position = window.scrollY
    const offset = position - top
    const from = offset >= range - 1 ? 0 : Math.max(0, offset / range)
    const start = performance.now()
    let frame
    function advance(now) {
      // 拖动滚动条、跟随锚点或切换布局时，不把用户拉回展台。
      if (Math.abs(window.scrollY - position) > 2 || track.offsetHeight - stage.offsetHeight !== range) return stop()
      const progress = Math.min(1, from + Math.max(0, now - start) / duration)
      position = top + progress * range
      window.scrollTo({ top: position, behavior: 'instant' })
      if (progress === 1) stop()
      else frame = requestAnimationFrame(advance)
    }

    const events = new AbortController()
    const options = { passive: true, signal: events.signal }
    for (const type of ['wheel', 'touchmove', 'pagehide']) window.addEventListener(type, stop, options)
    document.addEventListener('visibilitychange', stop, options)
    window.addEventListener('keydown', event => {
      // 空格激活播放按钮时由 click 切换，避免按下暂停、松开又重播。
      if (event.key === ' ' && event.target.closest?.('button')) return
      if (scrollKeys.has(event.key)) stop()
    }, options)
    cancel.current = () => {
      cancelAnimationFrame(frame)
      events.abort()
    }
    setPlaying(true)
    frame = requestAnimationFrame(advance)
  }

  return { playing, toggle, stop }
}
