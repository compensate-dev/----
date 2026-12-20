import React from 'react'

// 只留一弯钩月与三笔水纹，呼应书签的轮廓。
export function Mark() {
  return <svg viewBox="0 0 48 48" width="46" height="46" fill="none" aria-hidden="true">
    <g stroke="currentColor" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="24" cy="24" r="21.6"/>
      <path d="M6 30q6-2.8 16-.7T42 28M12 34q6-2.1 13-.6t12-.2M18 37.5q6-1.2 12 0"/>
    </g>
    <path fill="currentColor" d="M27 7a10 10 0 1 0 6 16A9.2 9.2 0 0 1 27 7Zm6 3 .78 2.46L36 13.2l-2.22.76L33 16.5l-.77-2.54L30 13.2l2.23-.74Z"/>
  </svg>
}

// 片头留一道很淡的地面反光。入镜后退至全黑，光轨和秋叶只用原片。
export function Studio() {
  return <div className="studio absolute inset-0 pointer-events-none" aria-hidden="true">
    <div className="pool-light"/>
  </div>
}
