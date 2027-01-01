"""Issue #4: multiple image layers through editor, pixels and portable projects."""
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


URL = os.environ.get("EAGLE_LAYERS_URL", "http://127.0.0.1:8884/")
ARTIFACTS = Path(os.environ.get("EAGLE_LAYERS_ARTIFACTS", tempfile.mkdtemp(prefix="eagle-layers-evidence-")))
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
    page.get_by_label(name, exact=True).fill(str(value))
    page.get_by_label(name, exact=True).dispatch_event("input")


def apply(page):
    page.get_by_role("button", name="Apply to this frame", exact=True).click()
    expect(page.locator("p[role=status]")).to_contain_text("Applied.")


def back(page):
    page.get_by_role("button", name="Back to animation", exact=True).click()


with tempfile.TemporaryDirectory(prefix="eagle-layers-fixtures-") as temporary, sync_playwright() as pw:
    fixtures = Path(temporary)
    Image.new("RGB", (640, 480), tuple(GRAY[:3])).save(fixtures / "frame.png")
    browser = pw.chromium.launch(channel="msedge", headless=True,
        args=["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"])
    context = browser.new_context(viewport={"width": 1440, "height": 1000}, permissions=["camera"])
    page = context.new_page()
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
    expect(page.get_by_label("Foreground image", exact=True)).to_be_visible(timeout=3000)
    expect(page.get_by_label("Underlay image", exact=True)).to_be_visible(timeout=3000)
    for position, name, color in [("Underlay", "red", "red"), ("Underlay", "blue", "blue"), ("Overlay", "yellow", "yellow"), ("Overlay", "cyan", "cyan")]:
        Image.new("RGB", (100, 100), color).save(fixtures / f"{name}.png")
        page.get_by_label(f"{position} image", exact=True).set_input_files(str(fixtures / f"{name}.png"))
        expect(page.get_by_role("button", name=f"Select {name}.png", exact=True)).to_be_visible()
    expect(page.get_by_role("list", name="Layer stack").get_by_role("listitem")).to_have_count(5)
    slider(page, "Layer horizontal position", .75)
    slider(page, "Layer opacity", .5)
    pixels(page, [[480, 240]], [[16, 144, 152, 255]])
    page.get_by_role("button", name="Select yellow.png", exact=True).click()
    expect(page.get_by_label("Layer horizontal position", exact=True)).to_have_value("0.5")
    expect(page.get_by_label("Layer opacity", exact=True)).to_have_value("1")
    pixels(page, [[240, 240]], [YELLOW])
    print("PASS slice 1: four independent layers with preview pixels", flush=True)
    page.get_by_label("Layer locked", exact=True).check()
    expect(page.get_by_label("Layer horizontal position", exact=True)).to_be_disabled()
    expect(page.get_by_role("button", name="Delete layer", exact=True)).to_be_disabled()
    page.get_by_label("Layer locked", exact=True).uncheck()
    page.get_by_label("Layer visible", exact=True).uncheck()
    pixels(page, [[240, 240]], [GRAY])
    page.get_by_label("Layer visible", exact=True).check()
    page.get_by_role("button", name="Move layer forward", exact=True).click()
    pixels(page, [[400, 240]], [YELLOW])
    page.get_by_role("button", name="Delete layer", exact=True).click()
    pixels(page, [[400, 240]], [[16, 144, 152, 255]])
    page.get_by_role("button", name="Undo layer edit", exact=True).click()
    pixels(page, [[400, 240]], [YELLOW])
    page.get_by_role("button", name="Undo layer edit", exact=True).click()
    pixels(page, [[400, 240]], [[127, 255, 128, 255]])
    page.get_by_role("button", name="Redo layer edit", exact=True).click()
    pixels(page, [[400, 240]], [YELLOW])
    print("PASS slice 2: select/hide/lock/reorder/delete and undo/redo", flush=True)

    # Given keyed source pixels, independent underlays remain visible beneath overlays.
    page.get_by_role("button", name="Select yellow.png", exact=True).click()
    page.get_by_label("Layer visible", exact=True).uncheck()
    page.get_by_role("button", name="Select cyan.png", exact=True).click()
    page.get_by_label("Layer visible", exact=True).uncheck()
    page.get_by_label("Green screen", exact=True).check()
    page.get_by_label("Key colour", exact=True).fill("#202030")
    page.get_by_role("button", name="Select blue.png", exact=True).click()
    slider(page, "Layer horizontal position", .25)
    slider(page, "Layer opacity", .5)
    page.get_by_role("button", name="Select red.png", exact=True).click()
    slider(page, "Layer horizontal position", .75)
    slider(page, "Layer opacity", .75)
    pixels(page, [[160, 240], [480, 240]], [[16, 16, 152, 255], [199, 8, 12, 255]])
    page.get_by_label("Layer locked", exact=True).check()
    page.get_by_role("button", name="Select yellow.png", exact=True).click()
    page.get_by_label("Layer visible", exact=True).check()
    apply(page)
    expected_preview = base64.b64decode(page.get_by_label("Effects preview and manual mask").evaluate("c => c.toDataURL().split(',')[1]"))
    back(page)
    frames.first.click()
    page.keyboard.press("PageUp")
    expect(frames.first).to_contain_text("x2")
    page.keyboard.press("c")
    expect(frames).to_have_count(2)
    frames.nth(1).click()
    effects(page)
    page.get_by_role("button", name="Select yellow.png", exact=True).click()
    slider(page, "Layer rotation", 90)
    page.get_by_role("button", name="Delete layer", exact=True).click()
    apply(page)
    back(page)
    page.keyboard.press("Control+z")
    effects(page)
    expect(page.get_by_role("button", name="Select yellow.png", exact=True)).to_be_visible()
    back(page)
    page.keyboard.press("Control+y")
    frames.first.click()
    effects(page)
    pixels(page, [[240, 240], [480, 240]], [YELLOW, [199, 8, 12, 255]])
    with page.expect_download() as download:
        page.get_by_role("button", name="Download project ZIP", exact=True).click()
    archive = ARTIFACTS / "layers-project.zip"
    download.value.save_as(archive)
    with zipfile.ZipFile(archive) as zipped:
        entries = {name: zipped.read(name) for name in zipped.namelist()}
        saved = json.loads(entries["project.json"])["project"]["scenes"][0]["pictures"]
        assert [len(f["labEffects"]["composition"]["layers"]) for f in saved] == [4, 3]
        assert saved[0]["length"] == 2
        layer_data = saved[0]["labEffects"]["composition"]["layers"]
        assert [l["name"] for l in layer_data] == ["red.png", "blue.png", "cyan.png", "yellow.png"]
        assert layer_data[0]["locked"] and not layer_data[2]["visible"]
    page.get_by_role("button", name="Save shared snapshot", exact=True).click()
    expect(page.locator("p[role=status]")).to_contain_text("Shared project snapshot saved.")
    page.reload()
    page.locator('[role="button"]:has(svg[data-icon="images"])').click()
    effects(page)
    pixels(page, [[240, 240], [480, 240]], [YELLOW, [199, 8, 12, 255]])
    mobile = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, permissions=["camera"])
    mp = mobile.new_page()
    mp.goto(URL)
    mp.get_by_text("Skip", exact=True).click()
    mp.get_by_role("button", name="New project").click()
    mp.get_by_text("Skip", exact=True).click()
    effects(mp)
    mp.get_by_role("button", name="Browse shared projects", exact=True).click()
    mp.locator('[class*="shared"] button').first.click()
    effects(mp)
    pixels(mp, [[240, 240], [480, 240]], [YELLOW, [199, 8, 12, 255]])
    mp.get_by_label("Restore project ZIP", exact=True).set_input_files(str(archive))
    effects(mp)
    pixels(mp, [[240, 240], [480, 240]], [YELLOW, [199, 8, 12, 255]])
    mp.get_by_role("button", name="Select red.png", exact=True).click()
    expect(mp.get_by_label("Layer locked", exact=True)).to_be_checked()
    expect(mp.get_by_label("Layer opacity", exact=True)).to_have_value("0.75")
    assert mp.evaluate("document.documentElement.scrollWidth <= innerWidth")
    mp.screenshot(path=str(ARTIFACTS / "layers-mobile.png"), full_page=True)
    print("PASS persistence: independent duplicate/hold/timeline undo/reload/ZIP/shared separate browser", flush=True)
    metadata = json.loads(entries["project.json"])
    metadata["project"]["scenes"][0]["pictures"][0]["labEffects"]["composition"]["layers"][1]["asset"] = "data:image/png;base64,YmFk"
    damaged = ARTIFACTS / "missing-layer.zip"
    with zipfile.ZipFile(damaged, "w") as zipped:
        for name, data in entries.items():
            zipped.writestr(name, json.dumps(metadata) if name == "project.json" else data)
    mp.get_by_label("Restore project ZIP", exact=True).set_input_files(str(damaged))
    effects(mp)
    expect(mp.get_by_text("Missing image: blue.png. Replace, hide or delete this layer.", exact=True)).to_be_visible(timeout=3000)
    mp.get_by_role("button", name="Apply to this frame", exact=True).click()
    expect(mp.locator("p[role=status]")).to_contain_text("Missing image: blue.png")
    mp.get_by_role("button", name="Select blue.png", exact=True).click()
    mp.get_by_label("Replace layer image", exact=True).set_input_files(str(fixtures / "blue.png"))
    pixels(mp, [[160, 240]], [[16, 16, 152, 255]])
    apply(mp)
    print("PASS missing asset recovery through replacement UI", flush=True)
    # Crossing the subject changes a layer from underlay to overlay, undo restores it.
    mp.get_by_role("button", name="Move layer forward", exact=True).click()
    mp.get_by_label("Green screen", exact=True).uncheck()
    pixels(mp, [[160, 240]], [[16, 16, 152, 255]])
    mp.get_by_role("button", name="Undo layer edit", exact=True).click()
    pixels(mp, [[160, 240]], [GRAY])
    mp.get_by_label("Green screen", exact=True).check()
    legacy = json.loads(entries["project.json"])
    legacy["project"]["scenes"][0]["pictures"][0]["labEffects"]["composition"] = {
        "version": 1, "foreground": {**layer_data[2], "visible": True}}
    legacy_archive = ARTIFACTS / "legacy-foreground.zip"
    with zipfile.ZipFile(legacy_archive, "w") as zipped:
        for name, data in entries.items():
            zipped.writestr(name, json.dumps(legacy) if name == "project.json" else data)
    mp.get_by_label("Restore project ZIP", exact=True).set_input_files(str(legacy_archive))
    effects(mp)
    pixels(mp, [[480, 240]], [[16, 144, 152, 255]])
    mp.get_by_label("Underlay image", exact=True).set_input_files(str(fixtures / "red.png"))
    pixels(mp, [[480, 240]], [[16, 144, 152, 255]])
    mp.get_by_role("button", name="Select Foreground", exact=True).click()
    expect(mp.get_by_label("Layer horizontal position", exact=True)).to_have_value("0.75")
    expect(mp.get_by_label("Layer opacity", exact=True)).to_have_value("0.5")
    print("PASS crossing subject and preserving version 1 foreground on upgrade", flush=True)
    art = Image.new("RGBA", (100, 50))
    drawing = ImageDraw.Draw(art)
    drawing.rectangle((0, 10, 49, 39), fill=tuple(YELLOW))
    drawing.rectangle((50, 10, 99, 39), fill=tuple(CYAN))
    art.save(fixtures / "asymmetric.png")
    mp.get_by_label("Overlay image", exact=True).set_input_files(str(fixtures / "asymmetric.png"))
    slider(mp, "Layer width", .5)
    slider(mp, "Layer height", .25)
    slider(mp, "Layer rotation", 90)
    pixels(mp, [[320, 120], [320, 360]], [YELLOW, CYAN])
    mp.get_by_label("Flip layer horizontally", exact=True).check()
    pixels(mp, [[320, 120], [320, 360]], [CYAN, YELLOW])
    print("PASS version 2 non-square rotation and flip pixels", flush=True)
    back(page)
    page.locator('[role="button"]:has(svg[data-icon="box-arrow-down"]):visible').first.click()
    page.get_by_text("Export animation frames", exact=True).click()
    page.locator('input[name="compressAsZip"]').locator("..").click()
    with page.expect_download(timeout=60000) as download:
        page.get_by_text("Export", exact=True).last.click()
    frames_zip = ARTIFACTS / "layers-frames.zip"
    download.value.save_as(frames_zip)
    expect(page.get_by_text("The export is finished, you can close this page")).to_be_visible(timeout=60000)
    with zipfile.ZipFile(frames_zip) as zipped:
        exported = [Image.open(io.BytesIO(zipped.read(name))).convert("RGB")
                    for name in sorted(zipped.namelist()) if name.endswith(".png")]
        image = exported[0]
        original = Image.open(io.BytesIO(expected_preview)).convert("RGB")
        assert image.size == original.size and image.tobytes() == original.tobytes()
        assert len(exported) >= 2
        assert exported[-1].getpixel((240, 240)) != tuple(YELLOW[:3])
    page.locator('[class*="_quit_"]').click()
    page.get_by_text("Export as video", exact=True).click()
    with page.expect_download(timeout=90000) as download:
        page.get_by_text("Export", exact=True).last.click()
    video = ARTIFACTS / ("layers" + Path(download.value.suggested_filename).suffix)
    download.value.save_as(video)
    ffmpeg = os.environ.get("EAGLE_FFMPEG") or shutil.which("ffmpeg")
    if not ffmpeg:
        ffmpeg = str(Path("node_modules/ffmpeg-static/ffmpeg.exe").resolve())
    decoded = ARTIFACTS / "decoded.png"
    subprocess.run([ffmpeg, "-v", "error", "-y", "-i", str(video), "-frames:v", "1", str(decoded)], check=True)
    image = Image.open(decoded).convert("RGB")
    for point, color in [((240, 240), YELLOW), ((480, 240), [199, 8, 12, 255]), ((160, 240), [16, 16, 152, 255])]:
        assert all(abs(a-b) <= 8 for a, b in zip(image.getpixel(point), color[:3]))
    assert not errors, errors
    print("PASS exact preview/PNG equality and decoded movie pixels", flush=True)
    print(f"Evidence: {ARTIFACTS}", flush=True)
    browser.close()
