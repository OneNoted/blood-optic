import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import {runInNewContext} from "node:vm"

const Engine = runInNewContext(readFileSync("studio/engine.js", "utf8") + "\nEngine")
const module = new WebAssembly.Module(readFileSync("build/optic.wasm"))
assert.deepEqual(WebAssembly.Module.imports(module), [])
const pixels = new Uint8Array(60).fill(128)
const engine = new Engine(module, 5, 3, pixels)
const base = {ev: 0, contrast: 1, saturation: 1, hue: 0, grain: 0, vignette: 0, detail: 0}
assert.deepEqual([...engine.render(base)], [...pixels])
assert.equal(engine.histogram()[128], 15 * 128)
assert.equal(engine.histogram()[896], 15 * 128)
assert.ok(Math.abs(engine.meter() + .262) < .01)
assert.equal(engine.range(0,.1), 1)
const mask = engine.view(engine.mask)
assert.ok(mask.every(v => !v))
assert.equal(engine.paint([.5,1.5], [3.5,1.5], .5, 1, false), 1)
assert.deepEqual([...mask], [0,0,0,0,0,255,255,255,255,0,0,0,0,0,0])
const warm = {...base, ev: 1}
assert.equal(engine.render(warm)[20], 176)
assert.equal(engine.render(warm,.5)[20], 128)
assert.equal(engine.render(warm,0,true)[20], 217)
assert.equal(engine.pick(1,1,.1), 1)
assert.ok(mask.every(v => v === 255))
assert.equal(engine.render({...base, detail: 1})[0],128)
assert.deepEqual([...engine.view(engine.source)], [...pixels])
console.log("WebAssembly selections, histogram, detail, grade and overlay passed")

const sample = new Uint8Array(64*64*4)
let state = 4234
for (let i=0;i<sample.length;i++) {
    state = Math.imul(1664525,state) + 1013904223
    sample[i] = state >>> 24
}
const image = new Engine(module,64,64,sample)
const expected = new Uint8Array(sample.length)
for (let i=0;i<sample.length;i+=4) {
    const channel = sample[i] / 255
    const light = channel <= .04045 ? channel/12.92 : ((channel+.055)/1.055)**2.4
    const shifted = Math.min(1, light * Math.SQRT2)
    const result = shifted <= .0031308 ? shifted*12.92 : 1.055*shifted**(1/2.4)-.055
    expected[i] = sample[i+3] ? Math.round(result*255) : sample[i]
}
const actual = image.render({...base,ev:.5})
for (let i=0;i<sample.length;i+=4) {
    assert.ok(Math.abs(expected[i]-actual[i]) <= 1)
    assert.equal(actual[i+3],sample[i+3])
}
const developed = image.render({...base,detail:.3,grain:.05,hue:90,saturation:1.2,vignette:1}).slice()
assert.deepEqual([...image.render(base)],[...sample])
assert.equal(image.render(base, 1, false).length,sample.length)
for (let i=0;i<sample.length;i+=4) assert.equal(developed[i+3],sample[i+3])
assert.notDeepEqual([...developed],[...sample])
console.log("4,096 random samples matched exposure and retained alpha")
