"use strict"

const $ = id => document.getElementById(id)
const moduleBytes = Uint8Array.from(atob($("module").textContent), c => c.charCodeAt(0))
const wasm = new WebAssembly.Module(moduleBytes)
const canvas = $("canvas")
const ctx = canvas.getContext("2d")
const histogram = $("histogram").getContext("2d")
const edits = [
    ["ev","Exposure","light",-3,3,0],
    ["contrast","Contrast","light",0.15,2,1],
    ["vignette","Vignette","light",-3,3,0],
    ["saturation","Saturation","color",0,2,1],
    ["hue","Hue","color",-180,180,0,1],
    ["detail","Detail","texture",-1,3,0],
    ["grain","Grain","texture",0,.25,0,.005]
]
const defaults = Object.fromEntries(edits.map(([id,,,,,value]) => [id, value]))
let settings = {...defaults}
let engine, pending, last, sourceName
let tool = "view"
let log = [], current = -1, loading = 0

function button(id, fn) {
    $(id).onclick = fn
}

function pressed(id, value) {
    $(id).setAttribute("aria-pressed", String(value))
}

function active(id) {
    return $(id).getAttribute("aria-pressed") === "true"
}

function status(message) {
    $("status").textContent = message
}

function redraw() {
    if (!engine || pending) return
    pending = requestAnimationFrame(() => {
        pending = null
        const split = active("compare") ? +$("split").value : 0
        $("cut").hidden = !active("compare")
        $("cut").style.left = split*100 + "%"
        const output = engine.render(settings, split, active("overlay"))
        ctx.putImageData(new ImageData(output.slice(), engine.width, engine.height),0,0)
        drawHistogram(engine.histogram())
    })
}

function drawHistogram(bins) {
    histogram.clearRect(0,0,512,112)
    histogram.globalCompositeOperation = "lighter"
    const peak = Math.sqrt(Math.max(1,...bins.subarray(0,768)))
    for (const [channel, color] of ["#e64549a8","#32bc68a8","#566bf5bf"].entries()) {
        histogram.fillStyle = color
        histogram.beginPath()
        histogram.moveTo(0,112)
        for (let i=0;i<256;i++) {
            const h = Math.sqrt(bins[256*channel+i])/peak
            histogram.lineTo(i*2,112-106*h)
        }
        histogram.lineTo(512,112)
        histogram.fill()
    }
}

function sync() {
    for (const [id,,,,,,step] of edits) {
        $(id).value = settings[id]
        $(id+"Value").value = id === "hue" ? settings[id]+"°" : settings[id].toFixed(step === .005 ? 3 : 2)
    }
    $("undo").disabled = current <= 0
    $("redo").disabled = current >= log.length-1
    redraw()
}

function commit(maskChanged = false) {
    if (!engine) return
    const mask = maskChanged ? engine.view(engine.mask).slice() : log[current].mask
    log.splice(current+1)
    log.push({settings:{...settings}, mask})
    if (log.length > 24) log.shift()
    current = log.length-1
    sync()
}

function restore(delta) {
    const next = log[current+delta]
    if (!next || last) return
    settings = {...next.settings}
    engine.view(engine.mask).set(next.mask)
    current += delta
    sync()
}

for (const [id,name,section,min,max,value,step=.01] of edits) {
    const label = document.createElement("label")
    label.className = "adjust"
    label.textContent = name
    const output = document.createElement("output")
    output.id = id+"Value"
    const input = document.createElement("input")
    Object.assign(input,{id, type:"range", min, max, step, value})
    input.oninput = () => { settings[id] = +input.value; sync() }
    input.onchange = () => commit()
    input.ondblclick = () => { settings[id]=value; commit() }
    label.append(output,input)
    $(section).append(label)
}

function fitFrame() {
    if (!engine) return
    const stage = $("stage")
    const scale = Math.min((stage.clientWidth-48)/engine.width, (stage.clientHeight-12)/engine.height)
    $("frame").style.width = Math.max(1,engine.width*scale)+"px"
    $("frame").style.height = Math.max(1,engine.height*scale)+"px"
}

new ResizeObserver(fitFrame).observe($("stage"))

async function openImage(input, name, sample) {
    const revision = ++loading
    try {
        const image = new Image()
        image.src = input
        await image.decode()
        if (revision !== loading) return
        const width = image.naturalWidth, height = image.naturalHeight
        if (!width || !height || width * height > 2097152 || width > 16384 || height > 16384)
            throw Error("Image exceeds 2,097,152 pixels or 16,384 per side")
        const temp = document.createElement("canvas")
        temp.width = width
        temp.height = height
        const tempCtx = temp.getContext("2d")
        tempCtx.drawImage(image,0,0)
        engine = new Engine(wasm,width,height,tempCtx.getImageData(0,0,width,height).data)
        canvas.width = width
        canvas.height = height
        $("name").textContent = sourceName = name
        $("size").textContent = width + " × " + height
        for (const id of ["relay","point"]) $(id).classList.toggle("selected",id === sample)
        log = []
        current = -1
        last = null
        settings = {...defaults}
        $("radius").value = Math.max(1,Math.round(width/16))
        $("split").value = .5
        pressed("overlay",false)
        pressed("compare",false)
        setTool("view")
        fitFrame()
        commit(true)
        status("Drop a photo here or try a sample.")
    } catch (error) {
        status(error.message)
    } finally {
        if (input.startsWith("blob:")) URL.revokeObjectURL(input)
    }
}

function openFile(file) {
    if (!file) return
    if (!["image/png","image/jpeg","image/webp"].includes(file.type)) return status("Choose PNG, JPEG or WebP")
    openImage(URL.createObjectURL(file),file.name)
}

function download() {
    if (!engine) return
    const output = engine.render(settings)
    const temp = document.createElement("canvas")
    temp.width = engine.width
    temp.height = engine.height
    const data = new ImageData(output.slice(),engine.width,engine.height)
    temp.getContext("2d").putImageData(data,0,0)
    temp.toBlob(blob => {
        if (!blob) return status("Could not encode the image")
        const link = document.createElement("a")
        link.download = sourceName.replace(/\.[^.]*$/, "")+"-optic.png"
        link.href = URL.createObjectURL(blob)
        link.click()
        setTimeout(() => URL.revokeObjectURL(link.href),30000)
        status("Exported without mask or comparison overlays.")
    })
}

function setTool(value) {
    tool = value
    for (const child of $("tools").children) child.setAttribute("aria-pressed",String(child.dataset.tool === tool))
    $("splitControl").hidden = !active("compare")
    $("radiusControl").hidden = !["add","erase"].includes(tool)
    $("toleranceControl").hidden = tool !== "pick"
    $("cursor").hidden = true
    canvas.style.cursor = tool === "view" ? "default" : "crosshair"
}

function locationOnCanvas(event) {
    const rect = canvas.getBoundingClientRect()
    return [(event.clientX-rect.left)*engine.width/rect.width,(event.clientY-rect.top)*engine.height/rect.height]
}

function drag(event) {
    if (!engine || !["add","erase"].includes(tool)) return
    const next = locationOnCanvas(event)
    const radius = +$("radius").value
    const cursor = $("cursor")
    cursor.hidden = false
    const scale = canvas.getBoundingClientRect().width/engine.width
    cursor.style.left = next[0]*scale+"px"
    cursor.style.top = next[1]*scale+"px"
    cursor.style.width = cursor.style.height = 2*radius*scale+"px"
    if (last && last.pointer === event.pointerId) {
        engine.paint(last.pos,next,radius,.65,tool === "erase")
        last.pos = next
        redraw()
    }
}

canvas.onpointerdown = event => {
    if (!engine || event.button || last || tool === "view") return
    const pos = locationOnCanvas(event)
    if (tool === "pick") {
        if (!engine.pick(...pos,+$("tolerance").value)) return status("Pick a visible pixel")
        pressed("overlay",true)
        commit(true)
        return
    }
    canvas.setPointerCapture(event.pointerId)
    last = {pointer:event.pointerId,pos}
    drag(event)
}

canvas.onpointermove = drag
canvas.onpointerleave = () => { $("cursor").hidden = true }
canvas.onlostpointercapture = event => {
    if (!last || last.pointer !== event.pointerId) return
    last = null
    commit(true)
}

for (const child of $("tools").children) child.onclick = () => setTool(child.dataset.tool)
for (const id of ["relay","point"]) {
    button(id, () => {
        const image = $(id).firstElementChild
        openImage(image.src,image.alt,id)
    })
}
for (const id of ["compare","overlay"]) {
    button(id, () => {
        pressed(id,!active(id))
        setTool(tool)
        redraw()
    })
}
for (const id of ["all","none","invert","shadows","midtones","highlights"]) {
    button(id, () => {
        if (!engine) return
        const mask = engine.view(engine.mask)
        if (id === "all" || id === "none") mask.fill(id === "all" ? 255 : 0)
        if (id === "invert") for (let i=0;i<mask.length;i++) mask[i] = 255-mask[i]
        if (id === "shadows") engine.range(0,.27)
        if (id === "midtones") engine.range(.35,.65)
        if (id === "highlights") engine.range(.73,1)
        pressed("overlay",id !== "all")
        if (id === "none") setTool("add")
        commit(true)
    })
}
button("auto", () => { if (engine) { settings.ev = Math.round(engine.meter()*100)/100; commit() } })
button("reset", () => { settings = {...defaults}; commit() })
button("undo", () => restore(-1))
button("redo", () => restore(1))
button("save", download)
button("open", () => $("file").click())
$("split").oninput = redraw
$("file").onchange = event => {
    openFile(event.target.files[0])
    event.target.value = ""
}
document.ondragover = event => event.preventDefault()
document.ondrop = event => {
    event.preventDefault()
    openFile(event.dataTransfer.files[0])
}
document.onkeydown = event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault()
        restore(event.shiftKey ? 1 : -1)
    }
}
$("relay").click()
