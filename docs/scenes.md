# The scene language

A scene is a text file with one command per line. `render` draws it into an image, whose format follows from the file name.

```sh
build/optic render examples/point.optic point.png
build/optic render - dot.png < dot.optic
build/optic syntax
```

`-` reads the scene from standard input, and `syntax` lists every command with its arguments. The first mistake stops the drawing and names its line:

```
optic: standard input: line 2: usage: circle X Y RADIUS
```

## A first picture

```
canvas 160 96 162444
space srgb
linear 0 0 0 96 0:fff3ce,1:d56a57
circle 80 48 36
fill 255467
path M 0 64 Q 40 36 80 64 C 108 81 125 61 160 69 L 160 96 L 0 96 Z
```

A scene begins with `canvas WIDTH HEIGHT COLOR`. The origin is the upper left corner and y goes down. The first pixel has its center at 0.5, 0.5.

Colors are `RRGGBB` or `RRGGBBAA`, where `AA` runs from `00`, transparent, to `ff`. Gradient stops are pairs of a position from 0 to 1 and a color, such as `0:102040,0.5:ff8040,1:ffffff`.

## Paint

Every shape is drawn with the current paint.

| Command | Sets |
|---|---|
| `fill COLOR` | One color |
| `linear X0 Y0 X1 Y1 STOPS` | A gradient along a line |
| `radial X Y RADIUS STOPS` | A gradient around a point |
| `opacity 0..1` | How much of the paint arrives |
| `mode NAME` | `normal`, `multiply`, `screen`, `overlay`, `hard-light`, `difference`, `lighten`, `darken` or `exclusion` |
| `space linear` or `space srgb` | Where colors are mixed |

`linear` is the default and mixes light: half white over black gives 188. `srgb` mixes the numbers in the file and gives 128, which is what most drawing programs do. A gradient keeps the space it was made in.

## Shapes

- `rect X Y WIDTH HEIGHT` covers fractions of a pixel exactly.
- `roundrect X Y WIDTH HEIGHT RADIUS`
- `circle X Y RADIUS` and `ring X Y RADIUS WIDTH`, where the radius is the outer one.
- `line X0 Y0 X1 Y1 WIDTH` has round ends.
- `polygon X0 Y0 X1 Y1 X2 Y2 ...` fills what an odd number of edges encloses.
- `path M X Y` goes on with `L X Y`, `Q CX CY X Y` or `C CX CY DX DY X Y`, and closes itself.

Round shapes are sampled at 16 points per pixel, polygons and paths along eight lines per pixel. Details finer than that can disappear. A path has one contour and at most 8,192 points after its curves are divided.

## Photos and other pictures

A scene cannot open files by itself. You lend it pictures by name, once per `--image`:

```sh
build/optic render examples/print.optic print.png --image view=docs/point.png
```

- `place NAME FIT FILTER` scales a picture to the canvas. `FIT` is `contain`, `cover` or `stretch`, `FILTER` is explained in [Images](images.md#resize).
- `stamp NAME X Y` puts it at a pixel position in its own size.
- `warp NAME A,B,C,D,TX,TY SAMPLING` maps it through a matrix.
- `sprite NAME CELL_WIDTH CELL_HEIGHT INDEX X Y` takes one cell from a sheet.

## Layers and masks

`begin MODE OPACITY` opens an empty layer. What follows is drawn there, until `end` lays it over what was below. The paint from before `begin` comes back.

`snapshot NAME` keeps a copy of the current layer, `clear COLOR` replaces the layer, and `matte NAME alpha` cuts it to the shape of a snapshot. `luma`, `inverse-alpha` and `inverse-luma` use brightness, or the opposite. `forget NAME` frees the name.

![One photo in five strips, from too dark to too bright](strip.webp)

[strip.optic](../examples/strip.optic) makes this test strip with exactly these commands. Each strip is a layer: draw a white rectangle, keep it, draw the photo, expose it, cut it.

```
begin normal 1
fill ffffff
rect 480 0 240 480
snapshot strip
clear 00000000
stamp negative 0 0
grade 1 1 1 0
matte strip alpha
forget strip
end
```

```sh
build/optic render examples/strip.optic strip.jpg --image photo=site/corbiere.webp
```

All layers, snapshots and lent pictures together may hold 33,554,432 pixels.

## Change what is there

These work on the current layer.

| Command | Does |
|---|---|
| `blur SIGMA clear` | Blurs, with nothing around the picture. `clamp` repeats the edge instead. Sigma is 0.1 to 32 |
| `shadow DX DY SIGMA COLOR` | Puts a blurred copy of the shape behind it. Sigma may be 0 |
| `grow RADIUS`, `shrink RADIUS` | Widens or narrows the opaque part |
| `tint COLOR` | Keeps the shape and replaces its colors |
| `grade EXPOSURE CONTRAST SATURATION HUE` | The [darkroom](darkroom.md) sliders. `0 1 1 0` changes nothing |
| `curve rgb IN:OUT,...` | A tone curve through these points, from 0 to 1. Also `red`, `green`, `blue` and `alpha` |
| `halftone PITCH DEGREES INK PAPER` | Prints in dots of two colors |
| `grain SEED STRENGTH` | Random brightness per pixel |

## Texture

![A ringed planet with clouds and grain](relay.png)

`noise SEED COLUMNS ROWS OCTAVES STOPS` lays a soft random field over the layer and colors it with a gradient. `turbulence` has sharper folds. Both repeat at the edges, so the result tiles. More octaves, up to 10, add finer detail. The same seed always gives the same picture.

Sky and planet of [relay.optic](../examples/relay.optic) are one `noise` and one `turbulence`. For paper with blue fibers:

```
canvas 256 128 F7EED0
space srgb
turbulence 713 3 28 3 0:253D80C0,0.6:4F82CE20,1:EFBC5800
grain 812 0.04
```

A scene can also move: see [Animation](animation.md).
