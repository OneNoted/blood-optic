import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import {runInNewContext} from "node:vm"

const Engine = runInNewContext(readFileSync("studio/engine.js", "utf8") + "\nEngine", {WebAssembly})
const module = new WebAssembly.Module(readFileSync("build/site/optic.wasm"))
const neutral = {ev: 0, contrast: 1, saturation: 1, hue: 0, grain: 0, vignette: 0, detail: 0}

function whole(width, height) {
    return {width, height, top: 0, rows: height, first: 0, last: height}
}

function noise(count) {
    let state = 4234
    return Uint8Array.from({length: count}, () => {
        state = Math.imul(1664525, state) + 1013904223
        return state >>> 24
    })
}

function test(name, body) {
    body()
    console.log("ok", name)
}

test("the module asks nothing of its host", () => {
    assert.deepEqual(WebAssembly.Module.imports(module), [])
})

test("selection, histogram, exposure and overlay work through the page's engine", () => {
    const pixels = new Uint8Array(60).fill(128)
    const engine = new Engine(module, whole(5, 3), pixels)
    const mask = engine.view(engine.mask)
    const bright = {...neutral, ev: 1}
    assert.deepEqual([...engine.render(neutral)], [...pixels])
    assert.equal(engine.histogram()[128], 15 * 128)
    assert.equal(engine.histogram()[896], 15 * 128)
    assert.ok(Math.abs(engine.suggestedExposure(engine.histogram(engine.source)) + .262) < .01)
    assert.equal(engine.selectTones(0, .1), 1)
    assert.ok(mask.every(v => v === 0))
    assert.equal(engine.stroke([.5, 1.5], [3.5, 1.5], .5, 1, false), 1)
    assert.deepEqual([...mask], [0, 0, 0, 0, 0, 255, 255, 255, 255, 0, 0, 0, 0, 0, 0])
    assert.equal(engine.render(bright)[20], 176)
    assert.equal(engine.render(bright, .5)[20], 128)
    assert.equal(engine.render(bright, 0, true)[20], 217)
    assert.equal(engine.selectColor([128, 128, 128], .1), 1)
    assert.ok(mask.every(v => v === 255))
    assert.equal(engine.render({...neutral, detail: 1})[0], 128)
    assert.deepEqual([...engine.view(engine.source)], [...pixels])
})

test("settings out of range are refused, not trapped", () => {
    const engine = new Engine(module, whole(5, 3), new Uint8Array(60).fill(128))
    for (const wrong of [{hue: 900}, {contrast: 0}, {grain: 2}, {vignette: NaN}, {detail: 9}])
        assert.throws(() => engine.render({...neutral, ...wrong}))
    assert.throws(() => new Engine(module, whole(5, 3), new Uint8Array(59)))
})

test("random pixels survive every adjustment with their alpha", () => {
    const sample = noise(64 * 64 * 4)
    const engine = new Engine(module, whole(64, 64), sample)
    const developed = engine.render({...neutral, detail: .3, grain: .05, hue: 90, saturation: 1.2, vignette: 1}).slice()
    assert.notDeepEqual([...developed], [...sample])
    for (let i = 3; i < sample.length; i += 4) assert.equal(developed[i], sample[i])
    assert.deepEqual([...engine.render(neutral)], [...sample])
})

test("bands from several engines join without a seam", () => {
    const [width, height] = [48, 40]
    const sample = noise(width * height * 4)
    const settings = {ev: .4, contrast: 1.2, saturation: 1.3, hue: 20, grain: .06, vignette: 1, detail: 1.5}
    const alone = new Engine(module, whole(width, height), sample)
    alone.stroke([4, 3], [44, 37], 6, .65, true)
    const joined = [[0, 13], [13, 26], [26, 40]].flatMap(([start, end]) => {
        const top = Math.max(0, start - 1)
        const bottom = Math.min(height, end + 1)
        const band = {width, height, top, rows: bottom - top, first: start - top, last: end - top}
        const engine = new Engine(module, band, sample.slice(top * width * 4, bottom * width * 4))
        engine.stroke([4, 3], [44, 37], 6, .65, true)
        engine.render(settings, .2)
        return [...engine.kept(engine.output)]
    })
    assert.deepEqual(joined, [...alone.render(settings, .2)])
})
