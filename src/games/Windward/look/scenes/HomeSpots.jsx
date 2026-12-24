// The pressable parts of home. Each is one real button: the drawn thing and its paper label together.

const ORDER = ['door', 'calm', 'lively', 'list', 'board', 'wall', 'line', 'mast']

// What the drawing shows for the state of each part.
export function pictureOf(spots, { board, chart } = {}) {
  return {
    open: spots?.door?.state !== 'closed',
    board: board ?? { locked: 'cloth', done: 'done' }[spots?.board?.state] ?? 'chalked',
    chart: chart ?? (spots?.wall?.state === 'locked' ? 0 : 9),
  }
}

export function HomeSpots({ layout, spots, mast }) {
  return ORDER.filter((id) => spots[id] && (id !== 'mast' || mast)).map((id) => {
    const { label, onPress, state = 'open', note } = spots[id]
    const { box, tag } = layout.spots[id]
    return (
      <button key={id} type="button" className="ww-spot" data-spot={id} data-state={state} onClick={onPress}
        style={{ left: box.x, top: box.y, width: box.w, height: box.h }}>
        <span className={`ww-spot-tag ww-spot-tag--${tag.align}${tag.above ? ' is-above' : ''}`} style={{ left: tag.x - box.x, top: tag.y - box.y, '--room': tag.max ? `${Math.floor(tag.max)}px` : undefined }}>{label}</span>
        {note && <span className="ww-sr">, {note}</span>}
      </button>
    )
  })
}
