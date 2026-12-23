class Engine {
    constructor(module, width, height, input) {
        const n = width * height
        if (input.length !== n * 4 || width < 1 || height < 1 || n > 2097152 || width > 16384 || height > 16384)
            throw Error("Choose an image up to 2,097,152 pixels and 16,384 per side")
        this.wasm = new WebAssembly.Instance(module).exports
        this.width = width
        this.height = height
        this.source = this.alloc(n, 4)
        this.mask = this.alloc(n, 1)
        this.output = this.alloc(n, 4)
        this.work = this.alloc(n, 4)
        this.bins = this.alloc(1024, 4)
        this.view(this.source).set(input)
        this.view(this.mask).fill(255)
    }

    alloc(count, size) {
        const address = this.wasm.blood_alloc(count * size, 16) >>> 0
        if (!address) throw Error("Image memory unavailable")
        return [address, count]
    }

    view(buffer) {
        const [address, count] = buffer
        return new Uint8ClampedArray(this.wasm.memory.buffer, address, buffer === this.mask ? count : count * 4)
    }

    paint(a, b, radius, hardness, erase) {
        return this.wasm.optic_stroke(...this.mask, this.width, ...a, ...b, radius, hardness, 1, erase)
    }

    range(low, high) {
        return this.wasm.optic_select_tones(...this.source, ...this.mask, low, high, 0.18)
    }

    pick(x, y, radius) {
        const i = Math.floor(y) * this.width + Math.floor(x)
        return this.wasm.optic_select_color(...this.source, ...this.mask, i, radius, 0.075)
    }

    histogram(image = this.output) {
        if (!this.wasm.optic_histogram(...image, ...this.bins)) throw Error("Histogram failed")
        return new Uint32Array(this.wasm.memory.buffer, ...this.bins)
    }

    meter() {
        this.histogram(this.source)
        return this.wasm.optic_suggested_exposure(...this.bins)
    }

    render(settings, split = 0, overlay = false) {
        const { ev, contrast, saturation, hue, grain, vignette, detail } = settings
        let image = this.source
        if (detail) {
            if (!this.wasm.optic_sharpen(...image, ...this.mask, ...this.work, this.width, detail, 0.004, split))
                throw Error("Detail settings out of bounds")
            image = this.work
        }
        if (!this.wasm.optic_develop(...image, ...this.mask, ...this.output, this.width,
                               ev, contrast, saturation, hue, vignette, grain, 7112, split))
            throw Error("Invalid adjustments")
        if (overlay) this.wasm.optic_show_mask(...this.mask, ...this.output, 0.52)
        return this.view(this.output)
    }
}
