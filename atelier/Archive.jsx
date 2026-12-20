import React, { useLayoutEffect, useRef, useState } from 'react'
import { products } from './products.js'
import './archive.css'

const categories = ['全部', ...new Set(products.map(item => item.cat))]
// 横卷作扉页；编号跟随整册，分类、视图和案头共用，不随筛选重排。
const catalogue = [...products].sort((a, b) => Number(b.id === 'juan') - Number(a.id === 'juan'))
const folio = item => String(catalogue.indexOf(item) + 1).padStart(2, '0')

function Save({ item, saved, onToggle, compact = false }) {
  const active = saved.includes(item.id)
  const label = active ? '移出案头' : '收入案头'
  return (
    <button type="button" className={`at-save ${compact ? 'at-compact' : ''}`}
      aria-label={`${label}：${item.name}`} title={label} aria-pressed={active}
      onClick={() => onToggle(item.id)}>
      <svg aria-hidden="true" width="18" height="22" viewBox="0 0 18 22">
        <path d="M2.5 2h13v17.5L9 15.3l-6.5 4.2Z" stroke="currentColor" strokeWidth="1.2"
          fill={active ? 'currentColor' : 'none'} />
      </svg>
      {!compact && label}
    </button>
  )
}

function ViewSwitch({ list, onChange }) {
  return (
    <div className="at-layout" role="group" aria-label="图录版式">
      <button type="button" aria-label="画册视图" title="画册视图" aria-pressed={!list} onClick={() => onChange(false)}>
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/></svg>
      </button>
      <button type="button" aria-label="目录视图" title="目录视图" aria-pressed={list} onClick={() => onChange(true)}>
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 5h3m3 0h12M3 12h3m3 0h12M3 19h3m3 0h12"/></svg>
      </button>
    </div>
  )
}

function CatalogueEntry({ item, saved, onOpen, onToggle }) {
  const scroll = item.id === 'juan'
  const priority = scroll || item.id === 'jian' || item.id === 'qian'
  return (
    <article className={`at-entry${scroll ? ' at-frontispiece' : ''}`}>
      <button type="button" className="at-inspect" onClick={() => onOpen(item.id)}
        aria-label={`细看${item.name}`} aria-haspopup="dialog">
        <span className="at-photo">
          <img src={item.img} alt={item.alt} loading={priority ? 'eager' : 'lazy'}
            fetchPriority={scroll ? 'high' : priority ? 'auto' : 'low'} decoding="async" />
        </span>
        <span className="at-caption">
          <span className="at-index">{folio(item)}</span>
          <strong>{item.name}</strong>
          <small>{item.meta}</small>
        </span>
        <span className="at-verse">{item.verse}</span>
        <span className="at-description">{item.desc}</span>
        <span className="at-view" aria-hidden="true">
          <span>{scroll ? '展卷细看' : '细看器物'}</span>
          <svg viewBox="0 0 38 14" fill="none"><path d="M1 7h35l-8-5m8 5-8 5" stroke="currentColor" strokeWidth="1.2"/></svg>
        </span>
      </button>
      <Save compact item={item} saved={saved} onToggle={onToggle} />
    </article>
  )
}

export function Archive({ saved, onOpen, onToggle }) {
  const [category, setCategory] = useState('全部')
  const [list, setList] = useState(false)
  const items = catalogue.filter(item => category === '全部' || item.cat === category)
  return (
    <section className="at-archive" id="cong-ci-dao-wu" aria-labelledby="at-title">
      <div className="at-archive-head">
        <div className="at-heading">
          <p className="at-label" lang="en">Object Archive</p>
          <h2 id="at-title">器物图录<span className="seal" aria-hidden="true">雅集</span></h2>
        </div>
        <div className="at-filters" role="group" aria-label="按类别查看">
          {categories.map(cat => (
            <button type="button" key={cat} aria-pressed={category === cat}
              onClick={() => setCategory(cat)} aria-controls="at-items">{cat}</button>
          ))}
        </div>
        <ViewSwitch list={list} onChange={setList} />
      </div>
      <div id="at-items" className={list ? 'at-list' : 'at-grid'} key={`${category}-${list}`}>
        {items.map(item => <CatalogueEntry key={item.id} item={item} saved={saved} onOpen={onOpen} onToggle={onToggle} />)}
      </div>
      <div className="at-colophon">
        <span aria-live="polite">{category} · 共 {items.length} 件</span>
        <span>概念陈列 · 非卖品</span>
      </div>
    </section>
  )
}

function Desk({ saved, onToggle, onOpen, onBrowse }) {
  const items = saved.map(id => products.find(item => item.id === id)).filter(Boolean)
  return (
    <div className="at-desk-body">
      <p className="at-label">COLLECTION</p>
      <h2 id="at-modal-title">案头收藏</h2>
      {!items.length ? (
        <div className="at-empty">
          <p>案头尚空，挑一件喜欢的器物收在这里。</p>
          <button className="at-action" type="button" onClick={onBrowse}>浏览器物图录　↗</button>
        </div>
      ) : (
        <ul>
          {items.map(item => (
            <li key={item.id}>
              <button className="at-desk-item" type="button" onClick={() => onOpen(item.id)}>
                <img src={item.img} alt="" />
                <span>
                  <strong>{item.name}</strong>
                  <small>{item.meta}</small>
                </span>
              </button>
              <button type="button" className="at-remove" aria-label={`移出案头：${item.name}`}
                onClick={() => onToggle(item.id)}>移出</button>
            </li>
          ))}
        </ul>
      )}
      <p className="at-note">收藏仅保存在当前浏览器中。</p>
    </div>
  )
}

function Detail({ item, saved, onToggle, onAsk, onBack }) {
  return (
    <div className="at-detail">
      <img src={item.img} alt={item.alt} className={`at-detail-image ${item.id === 'juan' ? 'at-long-scroll' : ''}`} />
      <div className="at-info">
        {onBack && <button type="button" className="at-back" onClick={onBack}>← 返回案头</button>}
        <p className="at-label">{folio(item)}　/　{item.meta}</p>
        <h2 id="at-modal-title">{item.name}</h2>
        <blockquote>{item.verse}</blockquote>
        <p className="at-story">{item.story}</p>
        <dl>
          {item.specs.map(([key, value]) => (
            <div key={key}><dt>{key}</dt><dd>{value}</dd></div>
          ))}
        </dl>
        <div className="at-actions">
          <Save item={item} saved={saved} onToggle={onToggle} />
          <button className="at-action" type="button" onClick={onAsk}>问梦客　↗</button>
        </div>
        <p className="at-note">概念陈列 · 非卖品</p>
      </div>
    </div>
  )
}

export function ShowcaseDialog({ view, onClose, onOpen, saved, onToggle }) {
  const dialog = useRef(null)
  const closeButton = useRef(null)
  const fromDesk = useRef(false)
  const item = products.find(product => product.id === view)
  const open = !!item || view === 'desk'

  // 在同一层弹窗内往返图录详情和案头；只在整层退出时还原焦点与滚动。
  useLayoutEffect(() => {
    if (!open) return
    const modal = dialog.current
    const previous = document.activeElement
    const root = document.documentElement
    const overflow = root.style.overflow
    root.style.overflow = 'hidden'
    modal.showModal()
    return () => {
      modal.close()
      root.style.overflow = overflow
      previous?.focus({ preventScroll: true })
      fromDesk.current = false
    }
  }, [open])

  useLayoutEffect(() => {
    if (open) closeButton.current.focus({ preventScroll: true })
  }, [open, view])

  if (!open) return null
  const openFromDesk = id => {
    fromDesk.current = true
    onOpen(id)
  }
  const browse = () => {
    onClose()
    requestAnimationFrame(() => document.getElementById('cong-ci-dao-wu')?.scrollIntoView())
  }
  const ask = () => {
    onClose()
    requestAnimationFrame(() => document.dispatchEvent(
      new CustomEvent('ai-guide-ask', { detail: { question: item.question } }),
    ))
  }
  return (
    <dialog className={`at-modal ${item ? 'at-object' : 'at-desk'}`} ref={dialog}
      aria-labelledby="at-modal-title" onCancel={event => { event.preventDefault(); onClose() }}
      onClick={event => { if (event.target === event.currentTarget) onClose() }}>
      <button type="button" className="at-close" ref={closeButton} onClick={onClose}
        aria-label={item ? '关闭详情' : '关闭案头'}>
        <svg width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden="true">
          <path d="M4 4l14 14M4 18 18 4" stroke="currentColor" strokeWidth="1.2" />
        </svg>
      </button>
      <div className="at-modal-scroll" key={view}>
        {item
          ? <Detail item={item} saved={saved} onToggle={onToggle} onAsk={ask}
              onBack={fromDesk.current ? () => onOpen('desk') : null} />
          : <Desk saved={saved} onToggle={onToggle} onOpen={openFromDesk} onBrowse={browse} />}
      </div>
    </dialog>
  )
}
