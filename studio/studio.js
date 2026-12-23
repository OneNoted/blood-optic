const PREVIEW_PIXELS = 1_200_000
const MOST_PIXELS = 16_777_216
const MOST_SIDE = 16_384
const STEPS_BACK = 24
const THUMB = 40

const $ = id => document.getElementById(id)
const canvas = $("canvas")
const paper = canvas.getContext("2d")
const chart = $("histogram").getContext("2d")
const cores = Math.min(navigator.hardwareConcurrency || 2, 8)

const edits = [
    {id: "ev", name: "Exposure", section: "light", min: -3, max: 3, start: 0, step: .01},
    {id: "contrast", name: "Contrast", section: "light", min: .15, max: 2, start: 1, step: .01},
    {id: "vignette", name: "Vignette", section: "light", min: -3, max: 3, start: 0, step: .01},
    {id: "saturation", name: "Saturation", section: "color", min: 0, max: 2, start: 1, step: .01},
    {id: "hue", name: "Hue", section: "color", min: -180, max: 180, start: 0, step: 1},
    {id: "detail", name: "Detail", section: "texture", min: -1, max: 3, start: 0, step: .01},
    {id: "grain", name: "Grain", section: "texture", min: 0, max: .25, start: 0, step: .005},
]
const neutral = Object.fromEntries(edits.map(({id, start}) => [id, start]))

const tones = {shadows: [0, .27], midtones: [.35, .65], highlights: [.73, 1]}

const looks = [
    {name: "Original", change: {}},
    {name: "Evening sun", change: {ev: 0, contrast: .75, saturation: 1.6, vignette: .2}},
    {name: "Open shadows", change: {ev: .8, contrast: .95}, select: "shadows"},
    {name: "Violet hour", change: {ev: 0, contrast: .85, saturation: 1.4, hue: 38}},
    {name: "Silver", change: {ev: -.4, contrast: 1.3, saturation: 0, grain: .04}},
    {name: "Faded", change: {ev: 0, contrast: .66, saturation: .65}},
]

class Crew {
    constructor(module, picture, mask, size) {
        const {width, height, data} = picture
        const count = Math.min(size, Math.ceil(height / 24))
        this.width = width
        this.height = height
        this.starts = Array.from({length: count + 1}, (_, i) => Math.floor(height * i / count))
        this.hands = this.starts.slice(1).map((end, i) => {
            const start = this.starts[i]
            const top = Math.max(0, start - 1)
            const bottom = Math.min(height, end + 1)
            const band = {width, height, top, rows: bottom - top, first: start - top, last: end - top}
            const hand = {worker: new Worker($("darkroom").dataset.engine), waiting: []}
            hand.worker.onmessage = ({data: {answer, problem}}) => {
                const {resolve, reject} = hand.waiting.shift()
                if (problem) reject(Error(problem))
                else resolve(answer)
            }
            hand.worker.onerror = () => dismiss(hand, "The engine stopped. Reload the page.")
            this.tell(hand, "open", {
                module, band,
                pixels: data.slice(top * width * 4, bottom * width * 4),
                mask: mask?.slice(top * width, bottom * width),
            })
            return hand
        })
    }

    tell(hand, duty, order = {}) {
        const answer = new Promise((resolve, reject) => {
            hand.waiting.push({resolve, reject})
            hand.worker.postMessage({duty, order})
        })
        answer.catch(() => {})
        return answer
    }

    ask(duty, order) {
        return Promise.all(this.hands.map(hand => this.tell(hand, duty, order)))
    }

    async render(settings, split, overlay) {
        const bands = await this.ask("render", {settings, split, overlay})
        return {
            draw: context => bands.forEach(({pixels}, i) => context.putImageData(new ImageData(pixels, this.width), 0, this.starts[i])),
            bins: summed(bands.map(({bins}) => bins)),
        }
    }

    async mask() {
        const whole = new Uint8ClampedArray(this.width * this.height)
        const bands = await this.ask("mask")
        bands.forEach((band, i) => whole.set(band, this.starts[i] * this.width))
        return whole
    }

    async exposure() {
        return this.tell(this.hands[0], "exposure", {bins: summed(await this.ask("meter"))})
    }

    close() {
        for (const hand of this.hands) {
            hand.worker.terminate()
            dismiss(hand, "Another picture was opened")
        }
    }
}

function dismiss(hand, reason) {
    for (const {reject} of hand.waiting.splice(0)) reject(Error(reason))
}

function summed(lists) {
    const total = new Uint32Array(lists[0].length)
    for (const list of lists) for (let i = 0; i < total.length; i++) total[i] += list[i]
    return total
}

let engineModule, crew, sampler, original, title, exported
let metered = 0
let settings = {...neutral}
let tool = "view"
let stroke = null
let history = []
let now = -1
let masks = 0
let opening = 0
let drawing = false
let stale = false

function say(message) {
    $("status").textContent = message
}

function press(element, on) {
    element.setAttribute("aria-pressed", String(on))
}

function pressed(id) {
    return $(id).getAttribute("aria-pressed") === "true"
}

async function redraw() {
    stale = true
    if (drawing) return
    drawing = true
    $("stage").setAttribute("aria-busy", "true")
    while (stale && crew) {
        stale = false
        const picture = crew
        try {
            const started = performance.now()
            const {draw, bins} = await picture.render(settings, pressed("compare") ? cutAt() : 0, pressed("overlay"))
            if (picture !== crew) continue
            draw(paper)
            canvas.hidden = false
            $("photo").hidden = true
            drawHistogram(bins)
            const spent = Math.max(1, Math.round(performance.now() - started))
            $("speed").textContent = `Redrawn in ${spent} ms on ${count(crew.hands.length, "core")}`
        } catch (error) {
            if (picture === crew) say(error.message)
        }
        await new Promise(requestAnimationFrame)
    }
    drawing = false
    $("stage").setAttribute("aria-busy", "false")
}

function count(n, what) {
    return n === 1 ? `1 ${what}` : `${n} ${what}s`
}

function drawHistogram(bins) {
    chart.clearRect(0, 0, 512, 112)
    chart.globalCompositeOperation = "lighter"
    const peak = Math.sqrt(Math.max(1, ...bins.subarray(0, 768)))
    for (const [channel, color] of ["#e64549a8", "#32bc68a8", "#566bf5bf"].entries()) {
        chart.fillStyle = color
        chart.beginPath()
        chart.moveTo(0, 112)
        for (let i = 0; i < 256; i++) chart.lineTo(i * 2, 112 - 106 * Math.sqrt(bins[256 * channel + i]) / peak)
        chart.lineTo(512, 112)
        chart.fill()
    }
}

function shown({id, step}, value) {
    if (id === "hue") return `${value}°`
    return value.toFixed(step === .005 ? 3 : 2)
}

function sync() {
    for (const edit of edits) {
        $(edit.id).value = settings[edit.id]
        $(edit.id).setAttribute("aria-valuetext", shown(edit, settings[edit.id]))
        $(`${edit.id}Value`).textContent = shown(edit, settings[edit.id])
    }
    $("undo").disabled = now <= 0
    $("redo").disabled = now >= history.length - 1
    redraw()
}

function commit({mask = false, look = null} = {}) {
    if (!crew) return
    if (mask) crew.ask("keep", {name: ++masks})
    const dropped = history.splice(now + 1)
    history.push({settings: {...settings}, mask: mask ? masks : history[now].mask, look})
    if (history.length > STEPS_BACK) dropped.push(history.shift())
    const names = dropped.map(({mask}) => mask).filter(name => history.every(({mask}) => mask !== name))
    if (names.length) crew.ask("forget", {names})
    now = history.length - 1
    markLook()
    sync()
}

function step(by) {
    const next = history[now + by]
    if (!next || stroke) return
    settings = {...next.settings}
    if (next.mask !== history[now].mask) crew.ask("restore", {name: next.mask})
    now += by
    markLook()
    sync()
}

function markLook() {
    for (const button of $("looks").children) press(button, button.dataset.look === history[now]?.look)
}

function select(what) {
    if (what === "all" || what === "none") return crew.ask("fill", {value: what === "all" ? 255 : 0})
    if (what === "invert") return crew.ask("invert")
    const [low, high] = tones[what]
    return crew.ask("tones", {low, high})
}

function suited(change) {
    if (change.ev === undefined) return {...neutral, ...change}
    return {...neutral, ...change, ev: Math.round((change.ev + metered / 2) * 100) / 100}
}

function wear({name, change, select: part = "all"}) {
    if (!crew) return
    settings = suited(change)
    select(part)
    press($("overlay"), false)
    commit({mask: true, look: name})
}

function cutAt() {
    const width = $("frame").clientWidth || 1
    return (THUMB / 2 + (width - THUMB) * $("split").value) / width
}

function compare(on) {
    press($("compare"), on)
    $("cut").hidden = $("split").hidden = !on
    redraw()
}

function choose(value) {
    tool = value
    for (const button of $("tools").children) press(button, button.dataset.tool === tool)
    $("radiusControl").hidden = tool !== "add" && tool !== "erase"
    $("toleranceControl").hidden = tool !== "pick"
    $("hint").hidden = tool !== "view"
    $("cursor").hidden = true
    $("frame").dataset.tool = tool
    say({
        view: "Drop a photo here, paste one, or open one.",
        add: "Paint over what the sliders should change.",
        erase: "Paint over what should stay as it is.",
        pick: "Click a color in the picture to select it.",
    }[tool])
}

function fitted(width, height, most) {
    const scale = Math.min(1, Math.sqrt(most / (width * height)), MOST_SIDE / width, MOST_SIDE / height)
    return [Math.max(1, Math.floor(width * scale)), Math.max(1, Math.floor(height * scale))]
}

function pixels(image, width, height) {
    const sheet = new OffscreenCanvas(width, height)
    const context = sheet.getContext("2d", {willReadFrequently: true})
    context.imageSmoothingQuality = "high"
    context.drawImage(image, 0, 0, width, height)
    return context.getImageData(0, 0, width, height)
}

async function drawLooks() {
    const [width, height] = fitted(canvas.width, canvas.height, 12_000)
    const own = new Crew(engineModule, pixels(original.image, width, height), null, 1)
    sampler?.close()
    sampler = own
    for (const button of $("looks").children) {
        const {change, select: part} = looks.find(({name}) => name === button.dataset.look)
        const sheet = button.firstElementChild
        if (part) {
            const [low, high] = tones[part]
            own.ask("tones", {low, high})
        } else {
            own.ask("fill", {value: 255})
        }
        const {draw} = await own.render({...suited(change), grain: 0}, 0, false)
        if (own !== sampler) return
        sheet.width = width
        sheet.height = height
        draw(sheet.getContext("2d"))
    }
    own.close()
}

async function show(image, name) {
    engineModule ??= await WebAssembly.compileStreaming(fetch($("darkroom").dataset.module))
    const [fullWidth, fullHeight] = [image.naturalWidth ?? image.width, image.naturalHeight ?? image.height]
    if (!fullWidth || !fullHeight) throw Error("This picture has no size of its own. Try a PNG or JPEG.")
    const [width, height] = fitted(fullWidth, fullHeight, MOST_PIXELS)
    const [previewWidth, previewHeight] = fitted(width, height, PREVIEW_PIXELS)
    const preview = pixels(image, previewWidth, previewHeight)
    const next = new Crew(engineModule, preview, null, cores)
    const exposure = await next.exposure()
    crew?.close()
    crew = next
    metered = exposure
    original = {image, width, height, preview}
    title = name
    canvas.width = previewWidth
    canvas.height = previewHeight
    $("name").textContent = name
    $("size").textContent = `${width} × ${height}`
    $("radius").max = Math.round(previewWidth / 5)
    $("radius").value = Math.max(1, Math.round(previewWidth / 20))
    settings = {...neutral}
    history = []
    now = -1
    stroke = null
    press($("overlay"), false)
    choose("view")
    $("stage").style.setProperty("--ratio", previewWidth / previewHeight)
    $("stage").style.setProperty("--most", `${previewWidth * 2.5}px`)
    commit({mask: true, look: "Original"})
    drawLooks()
    if (width < fullWidth) say(`Reduced from ${fullWidth} × ${fullHeight}, which is more than the darkroom can hold.`)
}

async function open(source, name) {
    const turn = ++opening
    try {
        const image = await source()
        if (turn !== opening) return
        await show(image, name)
        compare(false)
        for (const button of $("samples").children) press(button, button.dataset.name === name)
    } catch (error) {
        say(error.name === "InvalidStateError" || error.name === "EncodingError" ? `${name} is not a picture this browser can read.` : error.message)
    }
}

function openFile(file) {
    if (file) open(() => createImageBitmap(file), file.name)
}

async function save() {
    if (!crew) return
    const {image, width, height} = original
    const [source, wanted, state] = [crew, {...settings}, history[now]]
    const name = `${title.replace(/\.[^.]*$/, "")}-optic.png`
    $("save").disabled = true
    say(`Developing ${width} × ${height} pixels`)
    let printer
    try {
        const mask = await source.mask()
        const partial = mask.some(value => value < 255)
        printer = new Crew(engineModule, pixels(image, width, height), partial ? enlarged(mask, source, width, height) : null, cores)
        const {draw} = await printer.render(wanted, 0, false)
        const sheet = new OffscreenCanvas(width, height)
        draw(sheet.getContext("2d"))
        const link = document.createElement("a")
        link.download = name
        link.href = URL.createObjectURL(await sheet.convertToBlob({type: "image/png"}))
        link.click()
        setTimeout(() => URL.revokeObjectURL(link.href), 30_000)
        exported = state
        say(`Saved ${name} at ${width} × ${height}.`)
    } catch (error) {
        say(error.message)
    } finally {
        printer?.close()
        $("save").disabled = false
    }
}

function enlarged(mask, source, width, height) {
    if (width === source.width && height === source.height) return mask
    const small = new ImageData(source.width, source.height)
    for (let i = 0; i < mask.length; i++) small.data.set([mask[i], mask[i], mask[i], 255], i * 4)
    const sheet = new OffscreenCanvas(source.width, source.height)
    sheet.getContext("2d").putImageData(small, 0, 0)
    const {data} = pixels(sheet, width, height)
    const large = new Uint8ClampedArray(width * height)
    for (let i = 0; i < large.length; i++) large[i] = data[i * 4]
    return large
}

function spot(event) {
    const box = canvas.getBoundingClientRect()
    return [(event.clientX - box.left) * canvas.width / box.width, (event.clientY - box.top) * canvas.height / box.height]
}

function drag(event) {
    if (!crew || tool !== "add" && tool !== "erase") return
    const at = spot(event)
    const radius = +$("radius").value
    const scale = canvas.clientWidth / canvas.width
    const cursor = $("cursor")
    cursor.hidden = false
    cursor.style.left = `${at[0] * scale}px`
    cursor.style.top = `${at[1] * scale}px`
    cursor.style.width = cursor.style.height = `${2 * radius * scale}px`
    if (stroke?.pointer !== event.pointerId) return
    crew.ask("stroke", {from: stroke.at, to: at, radius, erase: tool === "erase"})
    stroke.at = at
    redraw()
}

function pick([x, y]) {
    const {data} = original.preview
    const at = (Math.min(canvas.height - 1, Math.floor(y)) * canvas.width + Math.min(canvas.width - 1, Math.floor(x))) * 4
    if (data[at + 3] === 0) return say("That pixel is transparent. Pick a visible one.")
    crew.ask("color", {color: [...data.slice(at, at + 3)], tolerance: +$("tolerance").value})
    press($("overlay"), true)
    commit({mask: true})
}

canvas.onpointerdown = event => {
    if (!crew || event.button || stroke || tool === "view") return
    if (tool === "pick") return pick(spot(event))
    canvas.setPointerCapture(event.pointerId)
    stroke = {pointer: event.pointerId, at: spot(event)}
    drag(event)
}
canvas.onpointermove = drag
canvas.onpointerleave = () => { $("cursor").hidden = true }
canvas.onlostpointercapture = event => {
    if (stroke?.pointer !== event.pointerId) return
    stroke = null
    commit({mask: true})
}

for (const edit of edits) {
    const {id, name, section, min, max, step: by, start} = edit
    const row = document.createElement("div")
    row.className = "adjust"
    const label = document.createElement("label")
    label.htmlFor = id
    label.textContent = name
    const value = document.createElement("button")
    value.id = `${id}Value`
    value.title = `Set ${name.toLowerCase()} back to ${shown(edit, start)}`
    const slider = document.createElement("input")
    Object.assign(slider, {id, type: "range", min, max, step: by, value: start})
    slider.oninput = () => { settings[id] = +slider.value; sync() }
    slider.onchange = () => commit()
    slider.ondblclick = value.onclick = () => { settings[id] = start; commit() }
    row.append(label, value, slider)
    $(section).append(row)
}

for (const look of looks) {
    const button = document.createElement("button")
    button.dataset.look = look.name
    press(button, false)
    button.append(document.createElement("canvas"), look.name)
    button.onclick = () => wear(look)
    $("looks").append(button)
}

for (const button of $("tools").children) button.onclick = () => choose(button.dataset.tool)

for (const button of $("samples").children) {
    button.onclick = () => open(async () => {
        const image = new Image()
        image.src = $(button.dataset.source).src
        await image.decode()
        return image
    }, button.dataset.name)
}

for (const button of $("selection").children) {
    button.onclick = () => {
        if (!crew) return
        const what = button.dataset.select
        select(what)
        press($("overlay"), what !== "all")
        if (what === "none") choose("add")
        commit({mask: true})
    }
}

function isSample() {
    return [...$("samples").children].some(button => button.getAttribute("aria-pressed") === "true")
}

const recipes = {
    shadows() {
        wear({change: {ev: .8}, select: "shadows"})
    },
    color() {
        wear({change: {}})
        if (!isSample()) return choose("pick")
        $("tolerance").value = .12
        pick([canvas.width * .62, canvas.height * .1])
        press($("overlay"), false)
        settings.hue = -70
        settings.saturation = 1.5
        commit()
    },
    silver() {
        wear(looks.find(({name}) => name === "Silver"))
    },
}

for (const button of document.querySelectorAll("[data-recipe]")) {
    button.onclick = () => {
        if (!crew) return
        choose("view")
        compare(true)
        recipes[button.dataset.recipe]()
        const calm = matchMedia("(prefers-reduced-motion: reduce)").matches
        $("darkroom").scrollIntoView({behavior: calm ? "auto" : "smooth"})
    }
}

$("compare").onclick = () => compare(!pressed("compare"))
$("overlay").onclick = () => { press($("overlay"), !pressed("overlay")); redraw() }
$("split").oninput = () => {
    $("frame").style.setProperty("--split", $("split").value)
    redraw()
}
$("auto").onclick = async () => {
    if (!crew) return
    settings.ev = Math.round(await crew.exposure() * 100) / 100
    commit()
}
$("reset").onclick = () => { settings = {...neutral}; commit() }
$("undo").onclick = () => step(-1)
$("redo").onclick = () => step(1)
$("save").onclick = save
$("open").onclick = () => $("file").click()
$("file").onchange = event => {
    openFile(event.target.files[0])
    event.target.value = ""
}

document.ondragover = event => {
    event.preventDefault()
    $("darkroom").dataset.drop = ""
}
document.ondragleave = event => { if (!event.relatedTarget) delete $("darkroom").dataset.drop }
document.ondrop = event => {
    event.preventDefault()
    delete $("darkroom").dataset.drop
    openFile(event.dataTransfer.files[0])
}
document.onpaste = event => openFile(event.clipboardData.files[0])
document.onkeydown = event => {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "z") return
    event.preventDefault()
    step(event.shiftKey ? 1 : -1)
}

window.onbeforeunload = event => {
    if (now > 0 && !isSample() && history[now] !== exported) event.preventDefault()
}

new ResizeObserver(() => { if (pressed("compare")) redraw() }).observe($("frame"))

try {
    await $("photo").decode()
    await show($("photo"), $("name").textContent)
    compare(true)
    wear(looks[1])
} catch (error) {
    say(error.message)
}
