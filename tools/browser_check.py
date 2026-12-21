import subprocess
import tempfile
from pathlib import Path


probe = """
<script>
const ensure = (ok, msg) => { if (!ok) throw Error(msg) }
function verify() {
    try {
        ensure(engine && engine.width === 288, "initial image")
        $("ev").value = 1
        $("ev").dispatchEvent(new Event("input"))
        $("ev").dispatchEvent(new Event("change"))
        ensure(settings.ev === 1, "slider")
        $("undo").click()
        ensure(settings.ev === 0, "undo")
        $("redo").click()
        ensure(settings.ev === 1, "redo")
        $("none").click()
        ensure(engine.view(engine.mask).every(x=>x===0), "clear selection")
        $("midtones").click()
        ensure(engine.view(engine.mask).some(x=>x>0), "midtones")
        $("compare").click()
        ensure(active("compare") && active("overlay"), "inspection")
        const expected = engine.render(settings).slice()
        const encode = HTMLCanvasElement.prototype.toBlob
        HTMLCanvasElement.prototype.toBlob = function(callback) {
            const actual = this.getContext("2d").getImageData(0,0,this.width,this.height).data
            ensure(actual.length === expected.length && actual.every((v,i)=>v===expected[i]), "export content")
            encode.call(this, callback)
        }
        const url = URL.createObjectURL
        let png
        URL.createObjectURL = blob => { png = blob; return url(blob) }
        HTMLAnchorElement.prototype.click = function () {
            try {
                ensure(this.download === "Relay-optic.png", "filename")
                ensure(png.type === "image/png", "PNG export")
                document.body.textContent = "Studio integration passed"
            } catch (e) { document.body.textContent = e.message }
        }
        $("save").click()
    } catch (e) { document.body.textContent = e.message }
}
window.addEventListener("load",()=>setTimeout(verify,300))
</script>
"""
with tempfile.TemporaryDirectory() as d:
    page = Path(d)/"probe.html"
    source = Path("build/studio.html").read_text()
    page.write_text(source.replace("</body>",probe+"</body>"))
    result = subprocess.run(["chromium","--headless","--disable-background-networking",
                             "--disable-sync","--disable-extensions","--no-first-run",
                             "--disable-gpu",f"--user-data-dir={d}/session",
                             "--virtual-time-budget=5000","--dump-dom",page.as_uri()],
                            capture_output=True,text=True,timeout=20,check=True)
    if "<body>Studio integration passed</body>" not in result.stdout:
        raise AssertionError((result.stdout.split("<title>")[1][:20],result.stdout[-200:]))
    print("Studio controls, adjustment history and PNG export canvas passed")
