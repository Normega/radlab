// A teacher's small mark, for lists: their own tool, in ink. It takes the colour of the text around it.
const GLYPH = {
  // a spool
  kitemaker: <><path d="M5 4.5h14M5 19.5h14" strokeWidth="2.6" /><path d="M8 7.5h8v9H8z" /><path d="M8 10.5l8 1M8 13.5l8 1" strokeWidth="1.1" /></>,
  // a hand bell
  bellkeeper: <><path d="M12 2.5v5" strokeWidth="2.6" /><path d="M10 7.5h4l1.5 6 3.5 4.5H5l3.5-4.5z" /><path d="M12 20.4v.6" strokeWidth="2.6" /></>,
  // wind cups on a stick
  forecaster: <><path d="M12 8v14" strokeWidth="2" /><path d="M4.5 8h15" /><path d="M4.5 4.5a3.5 3.5 0 0 0 0 7zM19.5 4.5a3.5 3.5 0 0 1 0 7z" fill="currentColor" /><circle cx="12" cy="8" r="1.8" fill="currentColor" /></>,
  // headphones
  operator: <><path d="M4.5 15v-3.5a7.5 7.5 0 0 1 15 0V15" /><path d="M3 13.5h4v7H3zM17 13.5h4v7h-4z" fill="currentColor" /></>,
}

export default function TeacherMark({ who = 'kitemaker', size = 24, label, className = '', ...rest }) {
  return (
    <svg className={`ww-teacher-mark ${className}`} viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"
      role={label ? 'img' : undefined} aria-label={label || undefined} aria-hidden={label ? undefined : true} {...rest}>
      {GLYPH[who] ?? GLYPH.kitemaker}
    </svg>
  )
}
