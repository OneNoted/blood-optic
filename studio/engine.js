class Engine {
    constructor(module, band, pixels, mask) {
        const count = band.width * band.rows
        if (pixels.length !== count * 4 || mask && mask.length !== count) throw Error("The picture does not fit its size")
        this.wasm = new WebAssembly.Instance(module).exports
        this.band = band
        this.source = this.alloc(count, 4)
        this.mask = this.alloc(count, 1)
        this.output = this.alloc(count, 4)
        this.work = this.alloc(count, 4)
        this.bins = this.alloc(1024, 4)
        this.view(this.source).set(pixels)
        if (mask) this.view(this.mask).set(mask)
        else this.view(this.mask).fill(255)
    }

    alloc(count, size) {
        const address = this.wasm.blood_alloc(count * size, 16) >>> 0
        if (!address) throw Error("There is not enough memory for this picture")
        return [address, count]
    }

    view(buffer) {
        const [address, count] = buffer
        return new Uint8ClampedArray(this.wasm.memory.buffer, address, buffer === this.mask ? count : count * 4)
    }

    kept(buffer) {
        const {width, first, last} = this.band
        const size = buffer === this.mask ? 1 : 4
        return this.view(buffer).slice(first * width * size, last * width * size)
    }

    stroke(from, to, radius, hardness, erase) {
        const {width, top} = this.band
        return this.wasm.optic_stroke(...this.mask, width, from[0], from[1] - top, to[0], to[1] - top, radius, hardness, 1, erase)
    }

    selectTones(low, high) {
        return this.wasm.optic_select_tones(...this.source, ...this.mask, low, high, .18)
    }

    selectColor(color, tolerance) {
        return this.wasm.optic_select_color(...this.source, ...this.mask, ...color, tolerance, .075)
    }

    histogram(buffer = this.output) {
        const {width, first, last} = this.band
        if (!this.wasm.optic_histogram(buffer[0] + first * width * 4, (last - first) * width, ...this.bins)) throw Error("Histogram failed")
        return new Uint32Array(this.wasm.memory.buffer, ...this.bins).slice()
    }

    suggestedExposure(bins) {
        new Uint32Array(this.wasm.memory.buffer, ...this.bins).set(bins)
        return this.wasm.optic_suggested_exposure(...this.bins)
    }

    render(settings, split = 0, overlay = false) {
        const {ev, contrast, saturation, hue, grain, vignette, detail} = settings
        const {width, height, top} = this.band
        let image = this.source
        if (detail) {
            if (!this.wasm.optic_sharpen(...image, ...this.mask, ...this.work, width, detail, .004, split))
                throw Error("Detail is out of range")
            image = this.work
        }
        if (!this.wasm.optic_develop(...image, ...this.mask, ...this.output, width, height, top,
                                     ev, contrast, saturation, hue, vignette, grain, 7112, split))
            throw Error("An adjustment is out of range")
        if (overlay) this.wasm.optic_show_mask(...this.mask, ...this.output, .52)
        return this.view(this.output)
    }
}

let engine
const masks = new Map()

const duties = {
    open({module, band, pixels, mask}) {
        engine = new Engine(module, band, pixels, mask)
    },
    render({settings, split, overlay}) {
        engine.render(settings, split, overlay)
        return {pixels: engine.kept(engine.output), bins: engine.histogram()}
    },
    meter: () => engine.histogram(engine.source),
    exposure: ({bins}) => engine.suggestedExposure(bins),
    stroke: ({from, to, radius, erase}) => engine.stroke(from, to, radius, .65, erase),
    tones: ({low, high}) => engine.selectTones(low, high),
    color: ({color, tolerance}) => engine.selectColor(color, tolerance),
    fill({value}) { engine.view(engine.mask).fill(value) },
    invert() {
        const mask = engine.view(engine.mask)
        for (let i = 0; i < mask.length; i++) mask[i] = 255 - mask[i]
    },
    mask: () => engine.kept(engine.mask),
    keep({name}) { masks.set(name, engine.view(engine.mask).slice()) },
    restore({name}) { engine.view(engine.mask).set(masks.get(name)) },
    forget({names}) { for (const name of names) masks.delete(name) },
}

globalThis.onmessage = ({data: {duty, order}}) => {
    try {
        const answer = duties[duty](order)
        postMessage({answer}, answer?.pixels ? [answer.pixels.buffer] : [])
    } catch (error) {
        postMessage({problem: error.message})
    }
}
