# Animation

A scene that begins with `timeline` has frames. Any argument in it can be the name of a track with an `@`, and takes the track's value at each frame.

```
timeline 24 48 0
track x smooth 0:12,24:116,48:12
palette paint linear srgb 0:FF9045,24:FFAADB,48:FF9045
canvas 128 32 102048
fill @paint
circle @x 16 10
```

`timeline FPS FRAMES PLAYS` takes 1 to 120 frames per second and up to 1,000 frames. 0 plays repeats forever. Frames count from 0, so the last one here is 47. A key at 48 makes the end meet the beginning without showing a frame twice.

| Command | Value |
|---|---|
| `track NAME EASING FRAME:NUMBER,...` | A number |
| `index NAME EASING FRAME:NUMBER,...` | A number rounded to a whole one, for positions and sprites |
| `palette NAME EASING SPACE FRAME:COLOR,...` | A color |

`linear` moves evenly between keys, `smooth` starts and ends each stretch at rest, and `hold` jumps at the next key. Before the first key and after the last, the value stays.

The canvas cannot change its size while it plays.

## Export

[orbit.optic](../examples/orbit.optic) sends a moon around a planet in two seconds.

```sh
build/optic render examples/orbit.optic frame.png --frame 12
build/optic animate examples/orbit.optic orbit.png
build/optic sheet examples/orbit.optic sheet.png --columns 8
```

- `animate` writes an animated PNG. Each frame stores only the rectangle that changed, so the 48 frames of Orbit take 25 KB. Programs that know only still PNG show the first frame.
- `sheet` puts all frames into one picture, left to right. Another scene can use it with `sprite sheet 128 80 12 0 0`, after `--image sheet=sheet.png`.
- `render --frame` draws a single frame.

All three take `--image NAME=PATH` like any scene.
