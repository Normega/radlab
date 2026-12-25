# SenseCraft plates

Plates are pictures of one kind of thing (a pine, a rock) rendered once in Blender and tinted
live by the page. They carry form and light only, never colour: `envNow()` in
`public/prototypes/sensecraft.html` still chooses every colour, so tints and fades keep working.

Blender is an authoring tool only. Nothing here runs in the build or in CI; the rendered
sheets are committed under `public/prototypes/sensecraft-plates/`.

## Rebuild

```bash
pip install bpy pillow numpy          # Blender as a Python module
cd scripts/sensecraft-plates && P=../../public/prototypes/sensecraft-plates && T=/tmp/plates
for n in pine broadleaf bare rocks; do mkdir -p $T/$n && python3 $n.py $T/$n; done
for n in birch palm acacia cactus bush; do mkdir -p $T/$n && python3 more.py $n $T/$n; done
python3 pack.py $T/pine      $P/pine.webp      432 648 down
python3 pack.py $T/broadleaf $P/broadleaf.webp 576 648 round
python3 pack.py $T/bare      $P/bare.webp      576 648 thin
python3 pack.py $T/rocks     $P/rocks.webp     432 432 flat
python3 pack.py $T/birch     $P/birch.webp     432 648 round rawtop
python3 pack.py $T/palm      $P/palm.webp      576 648 down
python3 pack.py $T/acacia    $P/acacia.webp    576 648 round
python3 pack.py $T/cactus    $P/cactus.webp    432 648 flat
python3 pack.py $T/bush      $P/bush.webp      432 432 round
rm $P/*_check.png                     # pack.py writes a PNG beside each sheet for looking at; do not ship it
```

## Sheets

| Sheet | Rows (variants) | Panels per row | Used for |
|---|---|---|---|
| `pine.webp` | full, tall and narrow, old and open | boughs, trunk, snow | pine |
| `broadleaf.webp` | round, tall oval, wide (leaf pads layered on a dome, like the pine's boughs) | canopy, trunk | tree, oak, maple, apple, blossom, jungle tree |
| `bare.webp` | three | limbs, snow | the same trees in the cold |
| `rocks.webp` | two crags, two tors, two boulders | rock, top (snow or moss) | crag, tor, boulder |
| `birch.webp` | two in leaf, one bare | leaves, bark, dark bands | birch |
| `palm.webp` | three leans | fronds, trunk | palm, fruit palm |
| `acacia.webp` | two | crown, trunk | acacia |
| `cactus.webp` | three | body | cactus |
| `bush.webp` | two bushes, one sage | leaves, snow | bush, scrub |

Every panel is grey light with its own cover. The light comes from the right; the page mirrors
a plate when the moon lights the land. A frame is 10.8 units tall and the foot of the thing
sits at 3.7% above the bottom edge. Each thing keeps one variant for the whole walk, chosen
from its seed.

`common.py` sets the camera, sun and passes. Each model script renders `_lightN.png` and, where
it applies, `_trunkN.png` and `_snowN.png`. `pack.py` finishes them as paint (flat dabs, brush
strokes, a brushed outline) and writes the sheet. `pine.py` predates `common.py` and carries its
own copy of the same stage.

The page turns plates on with `?plates=1`, and by default under `?style=gouache`
(`?plates=0` turns them off). A plate that fails to load falls back to the drawn pine.
