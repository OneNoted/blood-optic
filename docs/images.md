# Images

These commands work on one or two image files, without a scene. They read PNG, JPEG, WebP, GIF, BMP, QOI and PPM, and write the format that the output name ends in. `build/optic COMMAND --help` lists all options.

An image may have up to 16,384 pixels per side and 16,777,216 in all.

## Look and convert

```
$ build/optic info docs/point.png
format       image/png
size         360x240
channels     3
transparent  0 pixels
partial      0 pixels
visible      360x240 at 0,0
```

`visible` is the smallest rectangle around everything that is not fully transparent.

```sh
build/optic convert docs/point.png point.webp
build/optic convert docs/point.png layered.png --layout interlaced
build/optic solid 64x64 4883b97f tile.png
build/optic convert tile.png small.png --layout indexed
```

`interlaced` lets a browser show a rough picture early. `indexed` stores up to 256 colors in a palette, without loss, and refuses a picture with more. WebP is written without loss as well, so a photo is smaller as JPEG. GIF has the same limit of 256 colors as `indexed`. JPEG and PPM have no transparency and get a white background.

## Resize

```sh
build/optic resize docs/point.png 160x160 square.png --fit cover
```

`--fit contain`, the default, shows the whole picture with transparent bars. `cover` fills the frame and crops, and `stretch` distorts.

| Filter | Good for |
|---|---|
| `lanczos3` | Photos. The default. Can leave faint halos at hard edges |
| `mitchell` | Photos, a little softer |
| `area` | Shrinking charts, icons and drawings |
| `bilinear` | Small enlargements |
| `nearest` | Pixel art and masks. Mixes nothing |

## Rotate and warp

```sh
build/optic rotate square.png 12 tilt.png
build/optic warp square.png 200x160 1,0,-0.25,1,40,0 lean.png
```

`rotate` turns clockwise and grows the canvas to fit. `warp` sends the point x, y to Ax + Cy + TX, Bx + Dy + TY. The space around the picture is transparent. To shrink a lot, use `resize` first.

## Combine

```sh
build/optic gradient 240x160 0:132236,0.6:245565,1:ef8775 sky.png --angle 60
build/optic gradient 160x160 0:ffefa5,0.25:ff9944aa,1:ff7a2200 flare.png --center 80,80 --radius 78
build/optic over sky.png flare.png study.png --x 56 --y -12 --opacity 0.9 --mode screen
build/optic extract flare.png alpha coverage.png
build/optic mask flare.png coverage.png halo.png --by inverse-luma
```

`over` lays the second picture on the first at a pixel offset, with the modes of the [scene language](scenes.md#paint). `extract` shows a channel as gray, and `mask` multiplies the opacity of a picture by the alpha or brightness of another one of the same size.

## Light or file numbers

`resize`, `rotate`, `warp`, `over` and `gradient` mix light by default. `--space srgb` mixes the numbers in the file instead, to match a program that does so.

```sh
build/optic solid 64x64 000000 black.png
build/optic solid 64x64 ffffff white.png
build/optic over black.png white.png light.png --opacity 0.5
build/optic over black.png white.png numbers.png --opacity 0.5 --space srgb
```

`light.png` has the value 188 and `numbers.png` 128. Of the two, 188 looks like a fine pattern of half black and half white.

## What is not kept

Reading an image keeps 8 bits per channel and drops everything but the pixels: color profiles, camera data and all frames of an animation after the first. Rotation that a phone wrote into a JPEG is ignored here, though the darkroom applies it.
