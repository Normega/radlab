// The things on the hill in their own units: standing at 0,0, up is negative. Boxes are [x, y, w, h].
// The painter draws from these and the layout reads them, so a button always sits on its drawing.

export const SHED = { w: 150, h: 152, door: [18, -86, 42, 86], plans: [-68, -112, 70, 54], tie: [70, -153] }
export const HUT = { w: 178, h: 236, board: [-81, -96, 56, 54], door: [-18, -100, 34, 74], chart: [24, -100, 58, 62], hub: [46, -222], tie: [0, -188] }
export const RELAY = { w: 172, h: 118, window: [16, -78, 48, 40], door: [-52, -76, 34, 76], tie: [-34, -110] }
export const MAST = { h: 420, foot: 30, lamp: [0, -438] }
export const FRAME = { w: 216, h: 138, bells: [[-72, 17], [-24, 14.5], [22, 12.2], [64, 10]], beam: -122, hang: 8 }
export const GATE = { w: 118, h: 76, ties: [[-60, -76], [60, -76]] }

// A box, or a point, of a thing standing at { x, y, s }, in the picture.
export const boxAt = (t, [x, y, w, h]) => ({ x: t.x + x * t.s, y: t.y + y * t.s, w: w * t.s, h: h * t.s })
export const pointAt = (t, [x, y]) => ({ x: t.x + x * t.s, y: t.y + y * t.s })
