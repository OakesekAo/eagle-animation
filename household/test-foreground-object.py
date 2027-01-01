"""Issue #3: foreground editing through UI, pixels, archives and movie export."""
import io
import base64
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import zipfile

from PIL import Image, ImageDraw
from playwright.sync_api import expect, sync_playwright
from editor_ui import editor_tab, editor_layers, accept_editor_discard


URL = os.environ.get("EAGLE_FOREGROUND_URL", "http://127.0.0.1:8878/")
ARTIFACTS = Path(os.environ.get("EAGLE_FOREGROUND_ARTIFACTS", tempfile.mkdtemp(prefix="eagle-foreground-evidence-")))
ARTIFACTS.mkdir(parents=True, exist_ok=True)
GRAY = [32, 32, 48, 255]
YELLOW = [255, 255, 0, 255]
CYAN = [0, 255, 255, 255]


def effects(page):
    page.get_by_role("button", name="Effects & project files", exact=True).click()
    return page.get_by_label("Effects preview and manual mask")


def pixels(page, points, colors):
    page.wait_for_function(
        """({points, colors}) => {
          const c = document.querySelector('canvas[aria-label="Effects preview and manual mask"]');
          return c && JSON.stringify(points.map(([x,y]) =>
            Array.from(c.getContext('2d').getImageData(x,y,1,1).data))) === JSON.stringify(colors);
        }""", arg={"points": points, "colors": colors})


def slider(page, name, value):
    editor_tab(page, "Layers" if name.startswith(("Layer", "Foreground")) else "Background")
    page.get_by_label(name, exact=True).fill(str(value))
    page.get_by_label(name, exact=True).dispatch_event("input")


def apply(page):
    page.get_by_role("button", name="Apply to this frame", exact=True).click()
    expect(page.locator("p[role=status]")).to_contain_text("Applied.")


def back(page):
    page.get_by_role("button", name="Back to animation", exact=True).click()


with tempfile.TemporaryDirectory(prefix="eagle-foreground-fixtures-") as temporary, sync_playwright() as pw:
    fixtures = Path(temporary)
    Image.new("RGB", (640, 480), tuple(GRAY[:3])).save(fixtures / "frame.png")
    art = Image.new("RGBA", (100, 50))
    draw = ImageDraw.Draw(art)
    draw.rectangle((0, 10, 49, 39), fill=tuple(YELLOW))
    draw.rectangle((50, 10, 99, 39), fill=tuple(CYAN))
    draw.rectangle((0, 10, 20, 19), fill=(255, 0, 255, 255))
    art.save(fixtures / "art.png")
    browser = pw.chromium.launch(channel="msedge", headless=True,
        args=["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"])
    context = browser.new_context(viewport={"width": 1440, "height": 1000}, permissions=["camera"])
    page = context.new_page()
    accept_editor_discard(page)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(URL)
    page.get_by_text("Skip", exact=True).click()
    page.get_by_role("button", name="New project").click()
    page.get_by_text("Skip", exact=True).click()
    page.get_by_label("Import images").set_input_files(str(fixtures / "frame.png"))
    frames = page.locator('[id^="timeline-frame-"]:not(#timeline-frame-live)')
    expect(frames).to_have_count(1)
    effects(page)
    # This assertion is the initial red boundary before implementation.
    editor_tab(page, "Layers")
    expect(page.get_by_label("Foreground image", exact=True)).to_be_visible(timeout=3000)
    editor_tab(page, "Background")
    page.get_by_label("PNG overlay", exact=True).set_input_files(str(fixtures / "art.png"))
    pixels(page, [[20, 240], [620, 240], [20, 20]], [YELLOW, CYAN, GRAY])
    apply(page)
    back(page)
    effects(page)
    pixels(page, [[20, 240], [620, 240]], [YELLOW, CYAN])
    editor_tab(page, "Background")
    page.get_by_role("button", name="Clear overlay", exact=True).click()
    editor_tab(page, "Layers")
    page.get_by_label("Foreground image", exact=True).set_input_files(str(fixtures / "art.png"))
    slider(page, "Foreground width", .5)
    slider(page, "Foreground height", .25)
    pixels(page, [[200, 240], [440, 240], [200, 190], [20, 20]], [YELLOW, CYAN, GRAY, GRAY])
    slider(page, "Foreground horizontal position", .25)
    slider(page, "Foreground vertical position", .25)
    pixels(page, [[40, 120], [280, 120], [440, 240]], [YELLOW, CYAN, GRAY])
    slider(page, "Foreground horizontal position", .5)
    slider(page, "Foreground vertical position", .5)
    editor_tab(page, "Layers")
    page.get_by_label("Flip foreground horizontally", exact=True).check()
    pixels(page, [[200, 240], [440, 240]], [CYAN, YELLOW])
    editor_tab(page, "Layers")
    page.get_by_label("Flip foreground horizontally", exact=True).uncheck()
    pixels(page, [[180, 212]], [[255, 0, 255, 255]])
    editor_tab(page, "Layers")
    page.get_by_label("Flip foreground vertically", exact=True).check()
    pixels(page, [[180, 212]], [YELLOW])
    editor_tab(page, "Layers")
    expect(page.get_by_label("Flip foreground vertically", exact=True)).to_be_checked()
    slider(page, "Foreground rotation", 90)
    pixels(page, [[320, 120], [320, 360], [200, 240]], [YELLOW, CYAN, GRAY])
    slider(page, "Foreground opacity", .5)
    pixels(page, [[320, 120]], [[144, 144, 24, 255]])
    editor_tab(page, "Layers")
    page.get_by_role("button", name="Reset foreground transform", exact=True).click()
    editor_tab(page, "Layers")
    expect(page.get_by_label("Foreground rotation", exact=True)).to_have_value("0")
    editor_tab(page, "Layers")
    expect(page.get_by_label("Foreground opacity", exact=True)).to_have_value("1")
    editor_tab(page, "Layers")
    expect(page.get_by_label("Flip foreground vertically", exact=True)).not_to_be_checked()
    slider(page, "Foreground width", .5)
    slider(page, "Foreground height", .25)
    slider(page, "Foreground rotation", 90)
    apply(page)
    back(page)
    frames.first.click()
    page.keyboard.press("PageUp")
    expect(frames.first).to_contain_text("x2")
    page.keyboard.press("c")
    expect(frames).to_have_count(2)
    frames.nth(1).click()
    effects(page)
    editor_tab(page, "Layers")
    expect(page.get_by_label("Foreground rotation", exact=True)).to_have_value("90")
    slider(page, "Foreground rotation", 0)
    apply(page)
    back(page)
    page.keyboard.press("Control+z")
    effects(page)
    editor_tab(page, "Layers")
    expect(page.get_by_label("Foreground rotation", exact=True)).to_have_value("90")
    back(page)
    page.keyboard.press("Control+y")
    frames.first.click()
    effects(page)
    pixels(page, [[320, 120], [320, 360]], [YELLOW, CYAN])
    page.screenshot(path=str(ARTIFACTS / "foreground-desktop.png"), full_page=True)
    with page.expect_download() as download:
        editor_tab(page, "Project files")
        page.get_by_role("button", name="Download project ZIP", exact=True).click()
    archive = ARTIFACTS / "foreground-project.zip"
    download.value.save_as(archive)
    with zipfile.ZipFile(archive) as zipped:
        project = json.loads(zipped.read("project.json"))["project"]
        saved = project["scenes"][0]["pictures"]
        objects = [f["labEffects"]["composition"]["foreground"] for f in saved]
        assert [o["rotation"] for o in objects] == [90, 0]
        assert all(f["labEffects"]["composition"]["version"] == 1 for f in saved)
        assert all(o["asset"].startswith("data:image/png;base64,") for o in objects)
        assert all(base64.b64decode(o["asset"].split(",")[1]) == (fixtures / "art.png").read_bytes() for o in objects)
    editor_tab(page, "Project files")
    page.get_by_role("button", name="Save shared snapshot", exact=True).click()
    expect(page.locator("p[role=status]")).to_contain_text("Shared project snapshot saved.")
    page.reload()
    page.locator('[role="button"]:has(svg[data-icon="images"])').click()
    effects(page)
    pixels(page, [[320, 120], [320, 360]], [YELLOW, CYAN])
    mobile = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, permissions=["camera"])
    mp = mobile.new_page()
    accept_editor_discard(mp)
    mp.on("pageerror", lambda error: errors.append(str(error)))
    mp.goto(URL)
    mp.get_by_text("Skip", exact=True).click()
    mp.get_by_role("button", name="New project").click()
    mp.get_by_text("Skip", exact=True).click()
    effects(mp)
    editor_tab(mp, "Project files")
    mp.get_by_role("button", name="Browse shared projects", exact=True).click()
    mp.locator("button").filter(has_text=" · ").first.click()
    effects(mp)
    pixels(mp, [[320, 120], [320, 360]], [YELLOW, CYAN])
    pixels(mp, [[348, 112]], [[255, 0, 255, 255]])
    editor_tab(mp, "Project files")
    mp.get_by_label("Restore project ZIP", exact=True).set_input_files(str(archive))
    effects(mp)
    pixels(mp, [[320, 120], [320, 360]], [YELLOW, CYAN])
    editor_tab(mp, "Layers")
    expect(mp.get_by_label("Foreground rotation", exact=True)).to_have_value("90")
    assert mp.evaluate("document.documentElement.scrollWidth <= innerWidth")
    mp.screenshot(path=str(ARTIFACTS / "foreground-mobile.png"), full_page=True)
    editor_tab(mp, "Layers")
    mp.get_by_role("button", name="Remove foreground object", exact=True).click()
    pixels(mp, [[320, 120], [320, 360]], [GRAY, GRAY])
    back(page)
    page.locator('[role="button"]:has(svg[data-icon="box-arrow-down"]):visible').first.click()
    page.get_by_text("Export animation frames", exact=True).click()
    page.locator('input[name="compressAsZip"]').locator("..").click()
    with page.expect_download(timeout=60000) as download:
        page.get_by_text("Export", exact=True).last.click()
    frames_zip = ARTIFACTS / "foreground-frames.zip"
    download.value.save_as(frames_zip)
    expect(page.get_by_text("The export is finished, you can close this page")).to_be_visible(timeout=60000)
    with zipfile.ZipFile(frames_zip) as zipped:
        exported = [Image.open(io.BytesIO(zipped.read(name))).convert("RGB")
                    for name in sorted(zipped.namelist()) if name.endswith(".png")]
        image = exported[0]
        assert image.getpixel((320, 120)) == tuple(YELLOW[:3])
        assert image.getpixel((320, 360)) == tuple(CYAN[:3])
        assert image.getpixel((200, 240)) == tuple(GRAY[:3])
        assert any(image.getpixel((200, 240)) == tuple(YELLOW[:3]) for image in exported[1:])
    page.locator('[class*="_quit_"]').click()
    page.get_by_text("Export as video", exact=True).click()
    with page.expect_download(timeout=90000) as download:
        page.get_by_text("Export", exact=True).last.click()
    video = ARTIFACTS / ("foreground" + Path(download.value.suggested_filename).suffix)
    download.value.save_as(video)
    ffmpeg = os.environ.get("EAGLE_FFMPEG") or shutil.which("ffmpeg")
    if not ffmpeg:
        ffmpeg = str(Path("node_modules/ffmpeg-static/ffmpeg.exe").resolve())
    decoded = ARTIFACTS / "decoded.png"
    subprocess.run([ffmpeg, "-v", "error", "-y", "-i", str(video), "-frames:v", "1", str(decoded)], check=True)
    image = Image.open(decoded).convert("RGB")
    for point, color in [((320, 120), YELLOW), ((320, 360), CYAN), ((200, 240), GRAY)]:
        assert all(abs(a-b) <= 8 for a, b in zip(image.getpixel(point), color[:3]))
    assert not errors, errors
    print("PASS: foreground transforms/legacy stretch/duplicate/hold/undo/reload/mobile/archive/shared/PNG/decoded movie", flush=True)
    print(f"Evidence: {ARTIFACTS}", flush=True)
    browser.close()
