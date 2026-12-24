import { useEffect, useRef } from 'react'
import { paper } from '../../look'

// A canvas that fills its parent and is painted again only when that changes size.
// paint(ctx, w, h, grain): give one function and keep it.
export default function Baked({ paint }) {
  const ref = useRef(null)
  useEffect(() => {
    const canvas = ref.current, host = canvas.parentElement
    const draw = () => {
      const w = host.clientWidth, h = host.clientHeight
      if (w && h) paper.bake(w, h, (ctx, { dpr }) => paint(ctx, w, h, paper.grainTile({ dpr })), { canvas })
    }
    const watch = new ResizeObserver(draw)
    watch.observe(host)
    return () => watch.disconnect()
  }, [paint])
  return <canvas ref={ref} className="sc-baked" />
}
