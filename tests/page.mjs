import {spawn} from "node:child_process"
import {once} from "node:events"
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs"
import {createServer} from "node:http"
import {tmpdir} from "node:os"
import {join} from "node:path"
import {pathToFileURL} from "node:url"

async function probe() {
    const $ = id => document.getElementById(id)
    const ensure = (ok, message) => { if (!ok) throw Error(message) }
    const until = async (ready, message) => {
        for (let i = 0; i < 400; i++) {
            if (ready()) return
            await new Promise(resolve => setTimeout(resolve, 25))
        }
        throw Error(message)
    }
    const set = (id, value) => {
        $(id).value = value
        $(id).dispatchEvent(new Event("input"))
        $(id).dispatchEvent(new Event("change"))
    }
    const look = name => document.querySelector(`[data-look="${name}"]`)
    const select = name => document.querySelector(`[data-select="${name}"]`).click()
    const colors = () => $("canvas").getContext("2d").getImageData(0, 0, $("canvas").width, $("canvas").height).data
    const settled = () => until(() => $("stage").getAttribute("aria-busy") === "false", "the picture is not redrawn")

    await until(() => look("Evening sun")?.getAttribute("aria-pressed") === "true" && !$("canvas").hidden, "the photo is not open")
    look("Original").click()
    await settled()
    const before = colors()
    set("ev", 1)
    await settled()
    ensure($("evValue").textContent === "1.00", "slider")
    $("undo").click()
    ensure($("evValue").textContent === "0.00", "undo")
    $("redo").click()
    ensure($("evValue").textContent === "1.00", "redo")
    await settled()
    if ($("compare").getAttribute("aria-pressed") === "true") $("compare").click()
    select("none")
    $("overlay").click()
    await settled()
    ensure(colors().every((value, i) => value === before[i]), "an empty selection keeps the photo")
    select("shadows")
    $("overlay").click()
    await settled()
    const expected = colors()
    ensure(expected.some((value, i) => value !== before[i]), "the shadows get lighter")

    let saved
    HTMLAnchorElement.prototype.click = function () { saved = this }
    $("save").click()
    document.querySelector('[data-name="Relay"]').click()
    await until(() => saved, "nothing was saved")
    await until(() => $("name").textContent === "Relay", "the drawing is not open")
    ensure(saved.download === "Corbière at dusk-optic.png", `saved as ${saved.download}`)
    const picture = new Image()
    picture.src = saved.href
    await picture.decode()
    const sheet = new OffscreenCanvas(picture.width, picture.height).getContext("2d")
    sheet.drawImage(picture, 0, 0)
    const exported = sheet.getImageData(0, 0, picture.width, picture.height).data
    ensure(exported.length === expected.length && exported.every((value, i) => value === expected[i]), "exported pixels")
    return "page works"
}

const folder = mkdtempSync(join(tmpdir(), "optic-"))
const listener = createServer().listen(0, "127.0.0.1")
await once(listener, "listening")
const report = `http://127.0.0.1:${listener.address().port}/`
const page = join(folder, "page.html")
writeFileSync(page, readFileSync("build/site/darkroom/index.html", "utf8")
    .replace("script-src data:", "script-src data: 'unsafe-inline'")
    .replace("connect-src data:", `connect-src data: ${report}`)
    .replace("</body>", () => `<script>addEventListener("load", () => (${probe})().catch(error => error.message)
        .then(body => fetch("${report}", {method: "POST", mode: "no-cors", body})))</script></body>`))
const browser = spawn("chromium", [
    "--headless=new", "--disable-gpu", "--no-first-run", `--user-data-dir=${join(folder, "profile")}`, pathToFileURL(page).href,
], {stdio: "ignore"})
const closed = once(browser, "exit")
try {
    const [request] = await Promise.race([
        once(listener, "request", {signal: AbortSignal.timeout(60_000)}),
        closed.then(([code]) => { throw Error(`Chromium ended with ${code} before it opened the page. A shorter TMPDIR may help.`) }),
    ])
    const result = (await request.toArray()).join("")
    if (result !== "page works") throw Error(result)
    console.log("ok sliders, history, looks, selection, comparison and export work in Chromium")
} finally {
    browser.kill()
    await closed
    listener.close()
    listener.closeAllConnections()
    rmSync(folder, {recursive: true, force: true, maxRetries: 5})
}
