# SenseCraft plates

Plates are pictures of one kind of thing (a pine, a rock) rendered once in Blender and tinted
live by the page. They carry form and light only, never colour: `envNow()` in
`public/prototypes/sensecraft.html` still chooses every colour, so tints and fades keep working.

Blender is an authoring tool only. Nothing here runs in the build or in CI; the rendered
sheets are committed under `public/prototypes/sensecraft-plates/`.

## Rebuild the pine

```bash
pip install bpy pillow numpy          # Blender as a Python module
python3 scripts/sensecraft-plates/pine.py /tmp/pine-passes
python3 scripts/sensecraft-plates/pack.py /tmp/pine-passes public/prototypes/sensecraft-plates/pine.webp
```

## Sheet format

Three panels side by side, each 432 x 648, each grey light with its own cover:
boughs, trunk, snow. The light comes from the right; the page mirrors the plate when the
moon lights the land. The foot of the tree sits 3.7% above the bottom edge.

The page turns plates on with `?plates=1`, and by default under `?style=gouache`
(`?plates=0` turns them off). A plate that fails to load falls back to the drawn pine.
