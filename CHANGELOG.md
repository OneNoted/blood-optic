# Changelog

## 0.10.0

Optic builds with Blood itself, and the darkroom has a page: <https://onenoted.github.io/blood-optic/>.

New:

- The darkroom opens a photo at once, shows before and after with a line you can drag, and offers looks that adapt to your photo.
- It works on up to eight cores, edits a preview and exports the original at up to 16.7 million pixels. The limit was 2 million.
- The program reads and writes JPEG, WebP, GIF, BMP, QOI and PPM as well as PNG. A photo that a phone stored sideways is turned upright.
- Every command has `--help`, and options have names. `optic syntax` lists the scene language.
- PNG files are compressed, and animated PNG stores only what changed between frames.

Changed:

- `frame` is `render --frame N`, `fit` is `resize --fit`, and `radial` is `gradient --center X,Y --radius R`.
- `pack` is `convert`, `interlace` and `indexed` are `convert --layout`.
- Pictures are lent to a scene with `--image NAME=PATH`.
- `resize` shows the whole picture by default. Use `--fit stretch` for the old behavior.
- `info` no longer prints the bit depth of a PNG, and 16-bit samples lose their low byte instead of being rounded.
- Opaque pictures are saved without an alpha channel.
- A mistake in a scene or an image ends the program with status 1. Status 2 means wrong arguments.

## Earlier versions

- 0.9.0: compressed, interlaced and indexed PNG files, and interlaced PNG input
- 0.8.0: keyframes, animated PNG and sprite sheets
- 0.7.0: the darkroom, in one offline HTML file
- 0.6.0: noise, grain, halftone, tone curves and color grading
- 0.5.0: layers, masks, blur and shadows, and pictures inside scenes
- 0.4.0: resizing with five filters, rotation and affine maps
- 0.3.0: the scene language with shapes, paths and gradients
- 0.2.0: gradients, blend modes and masks
- 0.1.0: PNG reading and writing
