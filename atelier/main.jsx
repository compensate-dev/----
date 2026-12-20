import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { MotionConfig, motion, useReducedMotion } from 'framer-motion'
import './style.css'
import { Mark, Studio } from './Ornament.jsx'
import { Archive, ShowcaseDialog } from './Archive.jsx'
import { products, variants } from './products.js'
import { attachSequence, frameUrl } from './sequence.js'
import usePlayback from './usePlayback.js'

const deskKey = 'liyu-wenwu-desk-v1'
const format = n => String(n).padStart(2, '0')
const ease = [.22, .68, .22, 1]

function readDesk() {
  try {
    const list = JSON.parse(localStorage.getItem(deskKey))
    return Array.isArray(list) ? [...new Set(list.filter(id => products.some(p => p.id === id)))] : []
  } catch { return [] }
}

function Arrow({ angle = 0 }) {
  return <svg width="28" height="16" viewBox="0 0 28 16" fill="none" aria-hidden="true" style={{transform:`rotate(${angle}deg)`}}>
    <path d="M1 8h25m-7-6 7 6-7 6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round"/>
  </svg>
}

function Sound() {
  const music = useRef(null)
  const [playing, setPlaying] = useState(false)
  const [error, setError] = useState(false)
  async function toggle() {
    if (!music.current.paused) return music.current.pause()
    music.current.volume = .32
    setError(false)
    try { await music.current.play() } catch { setError(true) }
  }
  return <>
    <audio ref={music} preload="none" loop src="../assets/audio/background-music.mp3"
      onPlaying={() => setPlaying(true)} onPause={() => setPlaying(false)}/>
    <button type="button" className="sound-control inline-flex items-center justify-center"
      aria-label={playing ? '暂停背景音乐' : '播放背景音乐'} aria-pressed={playing} onClick={toggle}>
      {[5, 12, 19, 10, 15].map((height, i) => <i key={i} style={{height, animationDelay:`-${i * .31}s`}}/>)}
    </button>
    {error && <span role="status" className="music-error">音乐暂时无法播放</span>}
  </>
}

function Header({ count, onDesk }) {
  const [menu, setMenu] = useState(false)
  const [past, setPast] = useState(false)
  const trigger = useRef(null)
  useEffect(() => {
    const check = () => setPast(window.scrollY > 54)
    const close = e => {
      if (menu && e.key === 'Escape') { setMenu(false); trigger.current.focus() }
    }
    check()
    window.addEventListener('scroll', check, { passive: true })
    window.addEventListener('keydown', close)
    return () => {
      window.removeEventListener('scroll', check)
      window.removeEventListener('keydown', close)
    }
  }, [menu])
  return <header className={`mast fixed top-0 inset-x-0 z-30 ${past ? 'is-past' : ''} ${menu ? 'is-expanded' : ''}`}
    onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setMenu(false) }}>
    <div className="mast-inner flex items-center justify-between">
      <a href="../index.html" className="site-mark inline-flex items-center" aria-label="一梦江愁，返回首页"><Mark/>一梦江愁</a>
      <nav id="site-links" className="site-links flex items-center" aria-label="主导航" onClick={() => setMenu(false)}>
        <a href="story.html">生平叙事</a>
        <a aria-current="page" href="#bookmark">文创雅集</a>
        <a href="learn.html">词学书斋</a>
        <a href="#cong-ci-dao-wu" className="mobile-link">器物图录</a>
      </nav>
      <div className="site-tools flex items-center">
        <a href="../index.html" className="home-back">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 11 12 3l9 8M5 10v10h5v-6h4v6h5V10"/>
          </svg>
          <span className="home-back-long">回到首页</span>
          <span className="home-back-short" aria-hidden="true">首页</span>
        </a>
        <button className="desk-toggle flex items-center" onClick={() => { setMenu(false); onDesk() }} aria-haspopup="dialog">
          <svg width="18" height="21" viewBox="0 0 18 21" fill="none" aria-hidden="true"><path d="M2.5 2h13v17L9 14.3 2.5 19Z" fill={count ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.15"/></svg>
          <span>案头</span>{count > 0 && <small>{count}</small>}
        </button>
        <span className="tool-rule"/><Sound/>
        <button ref={trigger} className="menu-toggle" aria-expanded={menu} aria-controls="site-links"
          aria-label={menu ? '收起导航' : '展开导航'} onClick={() => setMenu(!menu)}><i/><i/></button>
      </div>
    </div>
  </header>
}

function TransportIcon({ playing, end }) {
  return <svg width="17" height="17" viewBox="0 0 20 20" aria-hidden="true" fill="currentColor">
    {playing ? <path d="M4 3h4v14H4zm8 0h4v14h-4z"/>
      : end ? <path d="M4 6a7 7 0 1 1-.7 6M4 2v4h4" stroke="currentColor" fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6"/>
      : <path d="M5 3.6a1 1 0 0 1 1.52-.85l10.28 6.4a1 1 0 0 1 0 1.7l-10.28 6.4A1 1 0 0 1 5 16.4Z"/>}
  </svg>
}

function ObjectGlyph({ id }) {
  if (id === 'tape') return <>
    <ellipse cx="16" cy="11" rx="9" ry="7"/>
    <ellipse cx="16" cy="11" rx="4.4" ry="3.2"/>
    <path d="M25 11v6c0 4-4 7-9 7H3l2-3-2-3h13M7 11v7"/>
    <path d="M9 21q1.5-1.4 3 0t3 0" strokeWidth="1"/>
  </>
  if (id === 'seal') return <path d="M5 18h18l1 4H4l1-4ZM6 25h16M8 18v-2c0-2 4-2 3-5L9.8 7.4C8 1.8 20 1.8 18.2 7.4L17 11c-1 3 3 3 3 5v2M11 11h6"/>
  return <>
    <path d="M7 3h14v22l-7-5-7 5V3Z"/>
    <path d="M15.3 6.7a4.2 4.2 0 1 0 2.5 6.8 4 4 0 0 1-2.5-6.8Z" strokeWidth="1"/>
  </>
}

// 切换器独立于文案，空镜和播放途中也能换展品。
function ObjectPicker({ variant, onSelect }) {
  return <div className="object-picker" role="group" aria-label="切换展品">
    {variants.map(v => <button type="button" key={v.id} aria-pressed={v === variant}
      onClick={() => onSelect(v)} title={v.chapters[0].title}>
      <svg viewBox="0 0 28 28" width="25" height="25" fill="none" stroke="currentColor"
        strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <ObjectGlyph id={v.id}/>
      </svg>
      <span>{v.kind}</span>
    </button>)}
  </div>
}

function Hero({ variant, onSelect, onOpen, blocked }) {
  const track = useRef(null), stage = useRef(null), canvas = useRef(null)
  const reduced = useReducedMotion()
  const [index, setIndex] = useState(0)
  const [end, setEnd] = useState(false)
  const [immersed, setImmersed] = useState(false)
  const { playing, toggle, stop } = usePlayback(track, stage, blocked || reduced, variant.duration)
  const { chapters } = variant
  const last = index === chapters.length - 1
  // 在文字完全退场的空镜中换排版；滚动方向改变时不依赖定时器。
  const closing = !reduced && last
  const cue = chapters[reduced || closing ? index : 0] || chapters[0]
  const transportLabel = playing ? '暂停短片' : end ? '重播短片' : immersed || closing ? '继续播放' : '播放短片'
  const item = products.find(p => p.id === variant.productId)
  useEffect(() => {
    document.title = `${item.name} · 文创雅集｜一梦江愁`
  }, [item])
  useLayoutEffect(() => attachSequence({
    track:track.current, stage:stage.current, canvas:canvas.current,
    variant, reduced, onChapter:setIndex, onEnd:setEnd, onImmersion:setImmersed,
  }), [variant, reduced])

  function jump(i) {
    stop()
    const behavior = reduced ? 'instant' : 'smooth'
    const range = track.current.offsetHeight - stage.current.offsetHeight
    const top = track.current.getBoundingClientRect().top + window.scrollY
    const point = reduced ? chapters[i].progress : chapters[i].shot
    window.scrollTo({ top:top + Math.ceil(range * point), behavior })
  }
  function changeObject(next) {
    if (next === variant) return
    stop()
    onSelect(next)
  }
  return <section id="bookmark" className="sequence-track" ref={track} aria-label={item.name}>
    <div className={`stage sticky top-0 isolate overflow-hidden${immersed ? ' is-immersed' : ''}`} ref={stage}
      data-object={variant.id}>
      <Studio/>
      <motion.div className="film absolute inset-0 pointer-events-none" key={variant.id}
        initial={{ opacity: .2 }} animate={{ opacity: 1 }} transition={{ duration: reduced ? 0 : .55, ease }}>
        <canvas className="block w-full h-full" ref={canvas} role="img" aria-label={variant.alt || item.alt}/>
        <img className="film-still" src={frameUrl(variant, 0)} alt="" onError={event => {
          event.currentTarget.onerror = null
          if (!event.currentTarget.src.endsWith(item.img.split('/').pop())) event.currentTarget.src = item.img
        }}/>
      </motion.div>
      <div className="engraving absolute inset-0 pointer-events-none"/>
      {variant.interlude && !reduced &&
        <div className="object-interlude" aria-hidden="true">{chapters[1].title}</div>}
      <ObjectPicker variant={variant} onSelect={changeObject}/>
      <div className={`exhibit-copy absolute${closing ? ' is-closing' : ''}`} inert={immersed}>
        <div className="edition flex items-center">
          <i aria-hidden="true"/><span>词意{variant.kind}</span><b/> <span lang="en">{variant.english} &nbsp;{format(variants.indexOf(variant) + 1)}</span>
        </div>
        <div className="chapter-stack grid" aria-live="polite" aria-atomic="true">
          <motion.div key={variant.id} className="chapter col-start-1 row-start-1"
            initial={{opacity:0, y:reduced ? 0 : 16}} animate={{opacity:1, y:0}}
            transition={{duration:reduced ? 0 : .38, ease}}>
            <div className="nameplate flex items-center">
              <h1>{cue.title}</h1>
              <span className="seal">{variant.stamp}</span>
            </div>
            <p className="verse">{cue.subtitle}</p>
            <p className="intro">{cue.lines.map(line => <span className="block" key={line}>{line}</span>)}</p>
          </motion.div>
        </div>
        <div className="exhibit-actions flex items-center">
          {!reduced && <button type="button" className="play-cta inline-flex items-center justify-center"
            onClick={toggle}><TransportIcon playing={playing} end={end}/>{transportLabel}</button>}
          <button type="button" className="details-cta inline-flex items-center justify-center"
            onClick={() => onOpen(item.id)} aria-haspopup="dialog">细看{variant.kind}<Arrow angle={-45}/></button>
        </div>
      </div>
      <div className="stage-bottom absolute flex items-center justify-between">
        <button className="scroll-cue inline-flex items-center"
          aria-label={immersed ? transportLabel : last ? '回到卷首' : '滚动探索，前往下一幕'}
          onClick={immersed ? toggle : () => jump(last ? 0 : index+1)}>
          <span className="down flex items-center justify-center">
            {immersed ? <TransportIcon playing={playing} end={end}/> : <Arrow angle={last ? -90 : 90}/>}
          </span>
          <span>{immersed ? transportLabel : last ? '回到卷首' : '滚动探索'}</span>
          {!immersed && <small lang="en">{last ? 'RESTART' : 'SCROLL'}</small>}
        </button>
        <a href="#cong-ci-dao-wu" onClick={stop} className="archive-link inline-flex items-center">
          <svg width="17" height="17" viewBox="0 0 17 17" fill="none" stroke="currentColor" aria-hidden="true">
            <path d="M1 1h5.5v5.5H1ZM10.5 1H16v5.5h-5.5ZM1 10.5h5.5V16H1ZM10.5 10.5H16V16h-5.5Z"/>
          </svg>器物图录<small lang="en">ARCHIVE</small>
        </a>
      </div>
    </div>
  </section>
}

function App() {
  const [saved, setSaved] = useState(readDesk)
  const [view, setView] = useState(null)
  const [variant, setVariant] = useState(variants[0])
  function toggle(id) {
    const next = saved.includes(id) ? saved.filter(key => key !== id) : [...saved, id]
    setSaved(next)
    try { localStorage.setItem(deskKey, JSON.stringify(next)) } catch { /* 隐私模式下仅保留本页收藏 */ }
  }
  useEffect(() => {
    const sync = event => { if (!event.key || event.key === deskKey) setSaved(readDesk()) }
    window.addEventListener('storage', sync)
    let cancelled = false
    const alignArchive = () => {
      if (cancelled) return
      requestAnimationFrame(() => {
        if (!cancelled) document.getElementById('cong-ci-dao-wu')?.scrollIntoView({behavior:'instant'})
      })
    }
    if (location.hash === '#cong-ci-dao-wu') {
      alignArchive()
      // 首屏书法字体会改变题签宽度，加载完成后再校准一次锚点位置。
      document.fonts?.ready.then(alignArchive)
      if (document.readyState === 'complete') alignArchive()
      else window.addEventListener('load', alignArchive, { once: true })
    }
    return () => {
      cancelled = true
      window.removeEventListener('storage', sync)
      window.removeEventListener('load', alignArchive)
    }
  }, [])
  function select(next) {
    window.scrollTo({top:0, behavior:'instant'})
    setVariant(next)
  }
  return <MotionConfig reducedMotion="user">
    <a href="#cong-ci-dao-wu" className="skip-movie">跳过动画，查看器物图录</a>
    <Header count={saved.length} onDesk={() => setView('desk')}/>
    <main id="main-content">
      <Hero variant={variant} onOpen={setView} onSelect={select} blocked={!!view}/>
      <Archive saved={saved} onOpen={setView} onToggle={toggle}/>
    </main>
    <footer className="atelier-foot flex flex-wrap items-center justify-between">
      <a href="../index.html" className="site-mark inline-flex items-center"><Mark/>一梦江愁</a>
      <button onClick={() => document.querySelector('.ai-guide-seal')?.click()} aria-controls="aiGuidePanel">问梦客</button>
      <a href="#bookmark" className="flex items-center gap-3">回到卷首 <Arrow angle={-90}/></a>
    </footer>
    <ShowcaseDialog view={view} onClose={() => setView(null)} onOpen={setView} saved={saved} onToggle={toggle}/>
  </MotionConfig>
}

createRoot(document.getElementById('atelier')).render(<App/>)
