import {execFileSync} from "node:child_process"
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs"
import {tmpdir} from "node:os"
import {join} from "node:path"
import {pathToFileURL} from "node:url"

function probe() {
    const ensure = (ok, message) => { if (!ok) throw Error(message) }
    const set = (id, value) => {
        $(id).value = value
        $(id).dispatchEvent(new Event("input"))
        $(id).dispatchEvent(new Event("change"))
    }
    ensure(engine && engine.width === 288, "the sample is not open")
    set("ev", 1)
    ensure(settings.ev === 1, "slider")
    $("undo").click()
    ensure(settings.ev === 0, "undo")
    $("redo").click()
    ensure(settings.ev === 1, "redo")
    $("none").click()
    ensure(engine.view(engine.mask).every(v => v === 0), "clear the selection")
    $("midtones").click()
    ensure(engine.view(engine.mask).some(v => v > 0), "select midtones")
    $("compare").click()
    ensure(active("compare") && active("overlay"), "comparison")
    const expected = engine.render(settings).slice()
    const encode = HTMLCanvasElement.prototype.toBlob
    HTMLCanvasElement.prototype.toBlob = function (callback) {
        const actual = this.getContext("2d").getImageData(0, 0, this.width, this.height).data
        ensure(actual.length === expected.length && actual.every((v, i) => v === expected[i]), "exported pixels")
        encode.call(this, callback)
    }
    HTMLAnchorElement.prototype.click = function () {
        document.title = this.download === "Relay-optic.png" ? "page works" : "wrong file name"
    }
    $("save").click()
}

const folder = mkdtempSync(join(tmpdir(), "optic-"))
try {
    const page = join(folder, "page.html")
    const guarded = `<script>addEventListener("load", () => setTimeout(() => {
        try { (${probe})() } catch (error) { document.title = error.message }
    }, 300))</script>`
    writeFileSync(page, readFileSync("build/studio.html", "utf8").replace("</body>", () => guarded + "</body>"))
    const dom = execFileSync("chromium", [
        "--headless=new", "--disable-gpu", "--no-first-run", `--user-data-dir=${join(folder, "profile")}`,
        "--virtual-time-budget=5000", "--dump-dom", pathToFileURL(page).href,
    ], {encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 60000})
    const title = dom.match(/<title>(.*?)<\/title>/)[1]
    if (title !== "page works") throw Error(title)
    console.log("ok sliders, history, selection, comparison and export work in Chromium")
} finally {
    rmSync(folder, {recursive: true, force: true})
}
