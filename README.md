# Optic

[![CI](https://github.com/OneNoted/blood-optic/actions/workflows/ci.yml/badge.svg)](https://github.com/OneNoted/blood-optic/actions/workflows/ci.yml)

Optic is a photo editor that runs in your browser without uploading anything, and an image processing program for the command line that draws, composites, resizes and converts pictures.

[**Open the darkroom**](https://onenoted.github.io/blood-optic/) · [Guides](docs) · [Downloads](https://github.com/OneNoted/blood-optic/releases/latest)

[![The Optic darkroom: a photo of a lighthouse at dusk, half before and half after, with sliders for light, color and texture](docs/darkroom.webp)](https://onenoted.github.io/blood-optic/)

## What you can do with it

- **Grade a photo in the browser.** Exposure, contrast, color, detail and grain, on all of the picture or only on what you select by brightness, by color or with a brush. [Try it](https://onenoted.github.io/blood-optic/) or read the [guide](docs/darkroom.md).
- **Keep the editor.** [One HTML file](https://onenoted.github.io/blood-optic/darkroom/) of 330 KB holds all of it. Save it and it works without a network.
- **Draw from a text file.** Shapes, gradients, layers, masks, blur, shadows, noise and grading, one command per line: `optic render scene.optic picture.png`. See the [scene language](docs/scenes.md).
- **Animate.** Let any number follow keyframes and write an animated PNG: `optic animate scene.optic loop.png`. See [Animation](docs/animation.md).
- **Work on image files.** `optic resize photo.jpg 400x400 square.webp --fit cover`, and `convert`, `rotate`, `warp`, `over`, `mask`, `extract` and `gradient`, for PNG, JPEG, WebP, GIF, BMP, QOI, PPM, TGA and TIFF. See [Images](docs/images.md).

Everything mixes colors as light and not as the numbers in the file, so blends, blurs and small thumbnails keep their brightness.

## Install

**In the browser:** open <https://onenoted.github.io/blood-optic/>.

**As a program:** download it from the [latest release](https://github.com/OneNoted/blood-optic/releases/latest) for Linux (`optic-linux-x86_64.tar.gz`, `optic-linux-arm64.tar.gz`) or macOS (`optic-macos-arm64.tar.gz`), and unpack it. It is a single file.

**From source:** install [Blood](https://blood-lang.org), which needs Clang 16 or newer.

```sh
curl -fsSLO https://github.com/anomalyco/blood/raw/HEAD/tools/install/install.sh && sh install.sh
export PATH="$HOME/.blood/bin:$PATH"
git clone https://github.com/OneNoted/blood-optic
cd blood-optic
blood pkg update
blood build -o build/optic
```

`blood pkg update` fetches Blood's `image` package, and `verify` for the tests, in the versions that belong to your compiler.

## A first session

Draw the lighthouse from [80 lines of text](examples/point.optic):

```
$ build/optic render examples/point.optic point.png
$ build/optic info point.png
format       image/png
size         360x240
channels     3
transparent  0 pixels
partial      0 pixels
visible      360x240 at 0,0
```

Make a test strip, one photo at five exposures:

```
$ build/optic render examples/strip.optic strip.jpg --image photo=site/corbiere.webp
```

![Rocks and sea in five vertical strips, from too dark to too bright](docs/strip.webp)

A mistake in a scene names its line and the right form:

```
$ printf 'canvas 4 4 000000\ncircle 1 1\n' | build/optic render - dot.png
optic: standard input: line 2: usage: circle X Y RADIUS
```

## How it works

| Folder | What is in it |
|---|---|
| [optic](optic) | The engine: pixels, shapes, filters, scenes and three PNG writers. In Blood a function that touches a file or the clock has to say so in its signature. Here none does, and the compiler checks that |
| [app](app) | The command line. Its options are types, so `cli` writes the parser and the help |
| [studio](studio) | The darkroom: a 35 KB WebAssembly module of eight functions, the page around it, and the Blood program that packs both into one file |

If you came to read [Blood](https://blood-lang.org), start with [command.blood](optic/scene/command.blood), where a line of a scene becomes one of 26 typed commands before anything is drawn. The tables for sRGB in [space.blood](optic/raster/space.blood) are computed while compiling. Resize, blur and shadow share the convolution in [light.blood](optic/raster/light.blood), and the tests compare it with a direct sum on random pictures.

In the browser the photo is cut into bands, and each core develops one in its own copy of the module.

Tasks run with [mise](https://mise.jdx.dev): `mise run test`, `mise run lint`, `mise run site`.

## Limits

- Colors have 8 bits per channel between steps. Many strong changes in a row can show bands.
- Color profiles are ignored on the command line, and nothing but pixels is kept from a file.
- At most 16,777,216 pixels per picture. A strong blur or a full grade of a picture that big takes seconds.
- The darkroom has no crop, layers or text. The scene language has no text either.
- Blood is pre-alpha, and Optic is as young.

## More

- [Changelog](CHANGELOG.md)
- [Groove](https://github.com/OneNoted/blood-groove) edits, mixes and masters sound, also in the browser.
- [Galley](https://github.com/OneNoted/blood-galley) turns a manuscript into a typeset PDF, for the text around your pictures.
- [All projects of this collection](https://github.com/OneNoted/blood-transfusions-boogaloo)

The photo is [Corbière Lighthouse, Jersey](https://commons.wikimedia.org/wiki/File:Corbi%C3%A8re_Lighthouse,_Jersey_(Unsplash).jpg) by Luke Porter, released under CC0.
