# The darkroom

The darkroom is a photo editor in a web page. Use it at <https://onenoted.github.io/blood-optic/>, or save <https://onenoted.github.io/blood-optic/darkroom/> as one HTML file and open that without a network. Either way the picture stays in your browser.

![The darkroom with a photo half before and half after a change](darkroom.webp)

## Open and save

Open any picture your browser can read with **Open a photo**, by dropping it on the page or by pasting it. Rotation that a phone stored in the file is applied.

You edit a preview of up to 1,200,000 pixels. **Export PNG** develops the original with the same settings, up to 16,777,216 pixels and 16,384 per side. A bigger picture is reduced when you open it, and the page says so. The comparison line and the mask color are never in the saved file.

Closing or reloading the page throws your changes away. The browser asks first if you have not exported them.

## Sliders

| Slider | What it does |
|---|---|
| Exposure | Doubles the light per step up and halves it per step down |
| Contrast | Pulls tones away from 18% gray above 1, and towards it below 1 |
| Vignette | Darkens the corners above 0, brightens them below 0 |
| Saturation | 0 is black and white, 1 is unchanged, 2 is twice as colorful |
| Hue | Turns all colors around the color wheel, at the same lightness |
| Detail | Sharpens above 0, softens below 0 |
| Grain | Adds the same random step to all three channels of a pixel |

Click a number, or double-click its slider, to set it back. **Reset all** sets back every slider and keeps the selection. **Auto exposure** brings the median pixel to 18% gray, by at most three stops.

The pictures under the photo are looks: ready-made settings, shown on your own photo. They take half of the exposure that Auto exposure would choose, so they also suit dark and bright photos.

**Compare** shows the original on the left of the line. Drag the line, or move it with the arrow keys.

**Undo** and **Redo** go through the last 24 states, selections included. Ctrl Z and Ctrl Shift Z do the same.

## Change only a part

The sliders change what is selected, and at first that is everything.

- **Shadows**, **Midtones** and **Highlights** select by brightness, with soft edges.
- **Pick color** selects what looks close to the pixel you click. **Tolerance** says how close, and applies to the next click.
- **Brush** adds to the selection and **Erase** takes away from it. Start from **None** to paint a selection from nothing.
- **Show mask** colors the selection red.

To change one color, such as a sky:

1. Choose **Pick color** and click the sky. If the red misses some of it, raise **Tolerance** and click again.
2. Choose **Erase** and paint over what should stay as it is.
3. Turn **Show mask** off and move **Hue** or **Saturation**.

## The same numbers in a scene

Exposure, contrast, saturation and hue are the four numbers of the `grade` command, so a script can give many photos the same treatment. [evening.optic](../examples/evening.optic) is the look Evening sun without its vignette:

```sh
build/optic render examples/evening.optic evening.jpg --image photo=site/corbiere.webp
```

Grain is there too, as `grain SEED STRENGTH`. Vignette, detail and selections by hand exist only in the darkroom.

## Limits

- No crop, layers or text. Layers are part of the [scene language](scenes.md).
- The browser converts the picture to sRGB with 8 bits per channel. Export writes 8-bit PNG without the camera's metadata.
- Detail and Grain work on single pixels. A large photo has more pixels than its preview, so both look finer in the saved file.

## Build it yourself

```sh
blood pkg update
mise run site
```

This writes the whole site to `build/site`. `build/site/darkroom/index.html` is the page in one file and opens from disk. `mise run site-test` checks the WebAssembly module in Node.js and the page in Chromium.
