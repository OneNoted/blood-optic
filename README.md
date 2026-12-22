# Optic

A raster engine and image compositor written in Blood.

![Sunset at the point, rendered by Optic](docs/point.png)

Render the [lighthouse scene](examples/point.optic) with `mise run run -- render examples/point.optic point.png`. See the [scene language](docs/releases/v0.3.0.md) for path syntax, brushes and coverage tests.

## Build

Install [mise](https://mise.jdx.dev/). It builds the pinned [Transfusion](https://github.com/AfkaraLP/transfusion) interpreter once and shares it between projects.

```sh
mise install
mise run test
mise run run -- --help
```

## Offline editor

Run `mise run studio` and open the printed file URL. The [Darkroom guide](docs/releases/v0.7.0.md) covers local color grading, soft selection brushes, before and after comparisons and export. The self-contained HTML includes a Blood WebAssembly module and both example illustrations.

## PNG tools

```sh
mise run run -- solid 320 180 215970c0 swatch.png
mise run run -- info swatch.png
mise run run -- convert swatch.png copy.png
mise run oracle
```

Colors use hexadecimal RGB or RGBA. Alpha is straight, from 00 for transparent to ff for opaque. A leading # is optional. The info command decodes the image and reports the visible rectangle in x, y, width, height order. A fully transparent image reports empty.

The importer handles both noninterlaced and Adam7 grayscale, RGB, indexed, gray-alpha and RGBA PNGs. It checks chunk CRCs and the zlib checksum. Images are limited to 16,384 pixels per side and 16,777,216 pixels overall. Memory use includes input, intermediate buffers and output.

Convert writes straight RGBA8 and drops ancillary metadata, including color profiles and animation chunks. Samples are treated as sRGB. Sixteen-bit values round to the nearest byte. The default encoder uses stored DEFLATE blocks, so files are large. See the [PNG export guide](docs/releases/v0.9.0.md) for compact, interlaced and indexed writing. Output paths are replaced on success.

The Python oracle constructs its own packed PNGs and compares decoded bytes across all fifteen legal sample formats, both scan orders, every PNG row filter, split IDAT and multiblock streams.

## Blend and mask

The [light study](docs/releases/v0.2.0.md) uses multistop gradients, screen blending and channel masks. Choose linear-light or encoded sRGB compositing. Run `mise run colors` to check all nine modes.

## Framing and resampling

Try `mise run run -- fit docs/point.png 128 128 contain area linear icon.png`. The [resampling guide](docs/releases/v0.4.0.md) covers the filters, centered crops, rotations and affine transforms. Verify with `mise run resize`.

## Layers and effects

Render the [framed print](examples/print.optic) with `mise run run -- render examples/print.optic print.png view=docs/point.png`. Read the [layer guide](docs/releases/v0.5.0.md) for PNG inputs, groups, snapshots, masks, borders, Gaussian blur and shadows. Run `mise run layers` for reference checks.

## Color and texture

![Relay](docs/relay.png)

Try `mise run run -- render examples/relay.optic relay.png`. The [texture guide](docs/releases/v0.6.0.md) covers tileable noise, grain, two-ink screens, tone curves and perceptual grading. Run `mise run grade` for randomized checks.

## Animation

Render [Orbit](examples/orbit.optic) with `mise run run -- animate examples/orbit.optic orbit.png`. The [timeline guide](docs/releases/v0.8.0.md) covers keyframes, palette changes and sprite sheets. Run `mise run animation` to validate animated PNG replay.
