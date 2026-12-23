# Optic

A raster engine and image compositor written in Blood.

![Sunset at the point, rendered by Optic](docs/point.png)

Render the [lighthouse scene](examples/point.optic) with `build/optic render examples/point.optic point.png`. See the [scene language](docs/releases/v0.3.0.md) for path syntax, brushes and coverage tests.

## Build

Install [Blood](https://github.com/anomalyco/blood) and, for the short task names, [mise](https://mise.jdx.dev/).

```sh
mise run build
mise run test
build/optic --help
```

## Offline editor

Run `mise run studio` and open `build/studio.html`. The [Darkroom guide](docs/releases/v0.7.0.md) covers local color grading, soft selection brushes, before and after comparisons and export. The self-contained HTML includes a Blood WebAssembly module and both example illustrations.

## PNG tools

```sh
build/optic solid 320x180 215970c0 swatch.png
build/optic info swatch.png
build/optic convert swatch.png copy.png
mise run oracle
```

Colors use hexadecimal RGB or RGBA. Alpha is straight, from 00 for transparent to ff for opaque. A leading # is optional. The info command decodes the image and reports the visible rectangle in x, y, width, height order. A fully transparent image reports empty.

The importer handles both noninterlaced and Adam7 grayscale, RGB, indexed, gray-alpha and RGBA PNGs. It checks chunk CRCs and the zlib checksum. Images are limited to 16,384 pixels per side and 16,777,216 pixels overall. Memory use includes input, intermediate buffers and output.

Convert writes straight RGBA8 and drops ancillary metadata, including color profiles and animation chunks. Samples are treated as sRGB. Sixteen-bit values round to the nearest byte. The default encoder uses stored DEFLATE blocks, so files are large. See the [PNG export guide](docs/releases/v0.9.0.md) for compact, interlaced and indexed writing. Output paths are replaced on success.

The oracle compares animated, interlaced and indexed exports with what ffmpeg and ImageMagick read.

## Blend and mask

The [light study](docs/releases/v0.2.0.md) uses multistop gradients, screen blending and channel masks. Choose linear-light or encoded sRGB compositing. Run `mise run test` to check all nine modes.

## Framing and resampling

Try `build/optic resize docs/point.png 128x128 icon.png --filter area`. The [resampling guide](docs/releases/v0.4.0.md) covers the filters, centered crops, rotations and affine transforms. Verify with `mise run test`.

## Layers and effects

Render the [framed print](examples/print.optic) with `build/optic render examples/print.optic print.png --image view=docs/point.png`. Read the [layer guide](docs/releases/v0.5.0.md) for PNG inputs, groups, snapshots, masks, borders, Gaussian blur and shadows. Run `mise run test` for reference checks.

## Color and texture

![Relay](docs/relay.png)

Try `build/optic render examples/relay.optic relay.png`. The [texture guide](docs/releases/v0.6.0.md) covers tileable noise, grain, two-ink screens, tone curves and perceptual grading. Run `mise run test` for randomized checks.

## Animation

Render [Orbit](examples/orbit.optic) with `build/optic animate examples/orbit.optic orbit.png`. The [timeline guide](docs/releases/v0.8.0.md) covers keyframes, palette changes and sprite sheets. Run `mise run test` to validate animated PNG replay.
