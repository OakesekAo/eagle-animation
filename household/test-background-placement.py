"""Browser acceptance: editor controls, rendered pixels and portable projects.

Run after npm run build:web and serve-trial.py --port 8876.
Requires Python Pillow and Playwright with Microsoft Edge installed.
"""
import os
import tempfile
import io
import subprocess
import shutil
import zipfile
from pathlib import Path

from PIL import Image, ImageDraw
from playwright.sync_api import expect, sync_playwright
from editor_ui import editor_tab, editor_layers, accept_editor_discard


BASE_URL = os.environ.get("EAGLE_PLACEMENT_URL", "http://127.0.0.1:8876/")


def pixels(canvas, points):
    return canvas.evaluate(
        "(c, ps) => ps.map(([x,y]) => Array.from(c.getContext('2d').getImageData(x,y,1,1).data))",
        points,
    )


def wait_pixels(canvas, points, expected):
    expect(canvas).to_be_visible()
    canvas.page.wait_for_function(
        "({points, expected}) => {const c=document.querySelector('canvas[aria-label=\"Effects preview and manual mask\"]');"
        "return c && JSON.stringify(points.map(([x,y])=>Array.from(c.getContext('2d').getImageData(x,y,1,1).data)))===JSON.stringify(expected)}",
        arg={"points": points, "expected": expected},
    )


def open_effects(page):
    page.get_by_role("button", name="Effects & project files", exact=True).click()
    return page.get_by_label("Effects preview and manual mask")


def start_project(page, files):
    page.goto(BASE_URL)
    page.get_by_text("Skip", exact=True).click()
    page.get_by_role("button", name="New project").click()
    page.get_by_text("Skip", exact=True).click()
    page.get_by_label("Import images").set_input_files(files)
    expect(page.locator('[id^="timeline-frame-"]:not(#timeline-frame-live)')).to_have_count(len(files))


def slider(page, label, value):
    editor_tab(page, "Background")
    control = page.get_by_label(label, exact=True)
    control.fill(str(value))
    control.dispatch_event("input")
    control.dispatch_event("change")


with tempfile.TemporaryDirectory(prefix="eagle-placement-") as temporary, sync_playwright() as p:
    root = Path(temporary)
    artifacts = Path(os.environ.get("EAGLE_PLACEMENT_ARTIFACTS", temporary))
    artifacts.mkdir(parents=True, exist_ok=True)
    for name in ("frame-1.png", "frame-2.png"):
        subject = Image.new("RGB", (640, 480), "#00ff00")
        ImageDraw.Draw(subject).rectangle((80, 200, 140, 260), fill="#ffaa00")
        subject.save(root / name)
    background = Image.new("RGB", (400, 200), "#ff0000")
    ImageDraw.Draw(background).rectangle((200, 0, 399, 199), fill="#0000ff")
    background.save(root / "background.png")
    browser = p.chromium.launch(channel="msedge", headless=True, args=["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"])
    context = browser.new_context(viewport={"width": 1440, "height": 1000}, permissions=["camera"])
    page = context.new_page()
    accept_editor_discard(page)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    start_project(page, [str(root / f"frame-{n}.png") for n in (1, 2)])
    canvas = open_effects(page)
    editor_tab(page, "Green screen")
    page.get_by_label("Green screen", exact=True).check()
    editor_tab(page, "Background")
    page.get_by_label("Background image", exact=True).set_input_files(str(root / "background.png"))
    wait_pixels(canvas, [[20, 20], [620, 460]], [[255, 0, 0, 255], [0, 0, 255, 255]])
    editor_tab(page, "Background")
    page.get_by_label("Background sizing", exact=True).select_option("fit")
    wait_pixels(canvas, [[20, 20], [20, 100], [620, 380], [620, 460]],
                [[32, 32, 48, 255], [255, 0, 0, 255], [0, 0, 255, 255], [32, 32, 48, 255]])
    editor_tab(page, "Background")
    page.get_by_label("Background sizing", exact=True).select_option("fill")
    wait_pixels(canvas, [[20, 20], [620, 460]], [[255, 0, 0, 255], [0, 0, 255, 255]])
    print("PASS: legacy stretch, Fit letterbox and Fill crop through editor preview", flush=True)
    slider(page, "Background horizontal position", 0)
    wait_pixels(canvas, [[400, 100]], [[255, 0, 0, 255]])
    slider(page, "Background horizontal position", 1)
    wait_pixels(canvas, [[400, 100]], [[0, 0, 255, 255]])
    editor_tab(page, "Background")
    page.get_by_label("Background sizing", exact=True).select_option("fit")
    slider(page, "Background vertical position", 0)
    wait_pixels(canvas, [[100, 50], [100, 400]], [[255, 0, 0, 255], [32, 32, 48, 255]])
    slider(page, "Background zoom", 2)
    wait_pixels(canvas, [[100, 400]], [[0, 0, 255, 255]])
    editor_tab(page, "Background")
    page.get_by_role("button", name="Reset background placement", exact=True).click()
    editor_tab(page, "Background")
    expect(page.get_by_label("Background zoom", exact=True)).to_have_value("1")
    editor_tab(page, "Background")
    expect(page.get_by_label("Background vertical position", exact=True)).to_have_value("0.5")
    wait_pixels(canvas, [[20, 20], [620, 460]], [[32, 32, 48, 255], [32, 32, 48, 255]])
    print("PASS: normalized placement, zoom and reset change known preview pixels", flush=True)
    page.get_by_role("button", name="Apply to this frame", exact=True).click()
    expect(page.locator("p[role=status]")).to_contain_text("Applied.")
    page.get_by_role("button", name="Back to animation", exact=True).click()
    frames = page.locator('[id^="timeline-frame-"]:not(#timeline-frame-live)')
    frames.last.click()
    canvas = open_effects(page)
    editor_tab(page, "Green screen")
    expect(page.get_by_label("Green screen", exact=True)).not_to_be_checked()
    editor_tab(page, "Green screen")
    page.get_by_label("Green screen", exact=True).check()
    editor_tab(page, "Background")
    page.get_by_label("Background image", exact=True).set_input_files(str(root / "background.png"))
    editor_tab(page, "Background")
    page.get_by_label("Background sizing", exact=True).select_option("fill")
    slider(page, "Background horizontal position", 1)
    page.get_by_role("button", name="Apply to this frame", exact=True).click()
    expect(page.locator("p[role=status]")).to_contain_text("Applied.")
    page.get_by_role("button", name="Back to animation", exact=True).click()
    frames.first.click()
    canvas = open_effects(page)
    editor_tab(page, "Background")
    expect(page.get_by_label("Background sizing", exact=True)).to_have_value("fit")
    wait_pixels(canvas, [[20, 20]], [[32, 32, 48, 255]])
    print("PASS: applying frame overrides preserves untouched defaults and prior frame settings", flush=True)
    wait_pixels(canvas, [[100, 240]], [[255, 170, 0, 255]])
    canvas.scroll_into_view_if_needed()
    box = canvas.bounding_box()
    editor_tab(page, "Mask")
    page.mouse.click(box["x"] + 100 / 640 * box["width"], box["y"] + 240 / 480 * box["height"])
    wait_pixels(canvas, [[100, 240]], [[255, 0, 0, 255]])
    page.get_by_role("button", name="Apply to this frame", exact=True).click()
    expect(page.locator("p[role=status]")).to_contain_text("Applied.")
    page.get_by_role("button", name="Back to animation", exact=True).click()
    frames.first.click()
    page.keyboard.press("PageUp")
    expect(frames.first).to_contain_text("x2")
    page.keyboard.press("c")
    expect(frames).to_have_count(3)
    frames.nth(1).click()
    canvas = open_effects(page)
    editor_tab(page, "Background")
    expect(page.get_by_label("Background sizing", exact=True)).to_have_value("fit")
    wait_pixels(canvas, [[100, 240]], [[255, 0, 0, 255]])
    editor_tab(page, "Background")
    page.get_by_label("Background sizing", exact=True).select_option("fill")
    slider(page, "Background horizontal position", 1)
    page.get_by_role("button", name="Apply to this frame", exact=True).click()
    expect(page.locator("p[role=status]")).to_contain_text("Applied.")
    page.get_by_role("button", name="Back to animation", exact=True).click()
    page.keyboard.press("Control+z")
    canvas = open_effects(page)
    editor_tab(page, "Background")
    expect(page.get_by_label("Background sizing", exact=True)).to_have_value("fit")
    page.get_by_role("button", name="Back to animation", exact=True).click()
    page.keyboard.press("Control+y")
    frames.first.click()
    canvas = open_effects(page)
    editor_tab(page, "Background")
    expect(page.get_by_label("Background sizing", exact=True)).to_have_value("fit")
    wait_pixels(canvas, [[20, 20], [100, 240]], [[32, 32, 48, 255], [255, 0, 0, 255]])
    print("PASS: duplicate edits are independent, hold/mask/original survive and undo/redo restore composition", flush=True)
    page.screenshot(path=str(artifacts / "placement-desktop.png"), full_page=True)
    with page.expect_download() as downloaded:
        editor_tab(page, "Project files")
        page.get_by_role("button", name="Download project ZIP", exact=True).click()
    archive = artifacts / "placement-project.zip"
    downloaded.value.save_as(archive)
    editor_tab(page, "Project files")
    page.get_by_role("button", name="Save shared snapshot", exact=True).click()
    expect(page.locator("p[role=status]")).to_contain_text("Shared project snapshot saved.")
    page.reload()
    page.locator('[role="button"]:has(svg[data-icon="images"])').click()
    frames = page.locator('[id^="timeline-frame-"]:not(#timeline-frame-live)')
    frames.first.click()
    canvas = open_effects(page)
    editor_tab(page, "Background")
    expect(page.get_by_label("Background sizing", exact=True)).to_have_value("fit")
    wait_pixels(canvas, [[20, 20], [100, 240]], [[32, 32, 48, 255], [255, 0, 0, 255]])
    print("PASS: browser reload retains applied placement, source and mask", flush=True)
    mobile = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, permissions=["camera"])
    mp = mobile.new_page()
    accept_editor_discard(mp)
    mp.on("pageerror", lambda error: errors.append("mobile: " + str(error)))
    start_project(mp, [])
    open_effects(mp)
    editor_tab(mp, "Project files")
    mp.get_by_role("button", name="Browse shared projects", exact=True).click()
    mp.locator("button").filter(has_text=" · ").first.click()
    expect(mp.get_by_role("button", name="Effects & project files", exact=True)).to_be_visible()
    mobile_canvas = open_effects(mp)
    editor_tab(mp, "Background")
    expect(mp.get_by_label("Background sizing", exact=True)).to_have_value("fit")
    wait_pixels(mobile_canvas, [[20, 20], [100, 240]], [[32, 32, 48, 255], [255, 0, 0, 255]])
    assert mp.evaluate("document.documentElement.scrollWidth <= innerWidth")
    mp.screenshot(path=str(artifacts / "placement-mobile.png"), full_page=True)
    editor_tab(mp, "Project files")
    mp.get_by_label("Restore project ZIP", exact=True).set_input_files(str(archive))
    expect(mp.get_by_role("button", name="Effects & project files", exact=True)).to_be_visible()
    mobile_canvas = open_effects(mp)
    wait_pixels(mobile_canvas, [[20, 20], [100, 240]], [[32, 32, 48, 255], [255, 0, 0, 255]])
    mp.get_by_role("button", name="Back to animation", exact=True).click()
    restored_frames = mp.locator('[id^="timeline-frame-"]:not(#timeline-frame-live)')
    expect(restored_frames).to_have_count(3)
    expect(restored_frames.first).to_contain_text("x2")
    restored_frames.nth(1).click()
    mobile_canvas = open_effects(mp)
    editor_tab(mp, "Background")
    expect(mp.get_by_label("Background sizing", exact=True)).to_have_value("fill")
    editor_tab(mp, "Background")
    expect(mp.get_by_label("Background horizontal position", exact=True)).to_have_value("1")
    wait_pixels(mobile_canvas, [[400, 100]], [[0, 0, 255, 255]])
    print("PASS: independent mobile context restores shared and ZIP projects with frame settings/mask/holds", flush=True)
    editor_tab(mp, "Background")
    mp.get_by_label("Background sizing", exact=True).select_option("fill")
    slider(mp, "Background horizontal position", 0)
    editor_tab(mp, "Project files")
    mp.get_by_role("button", name="Apply to all scene frames", exact=True).click()
    expect(mp.locator("p[role=status]")).to_contain_text("Applied.")
    mp.get_by_role("button", name="Back to animation", exact=True).click()
    restored_frames.first.click()
    mobile_canvas = open_effects(mp)
    wait_pixels(mobile_canvas, [[100, 240]], [[255, 0, 0, 255]])
    mp.get_by_role("button", name="Back to animation", exact=True).click()
    restored_frames.last.click()
    mobile_canvas = open_effects(mp)
    editor_tab(mp, "Background")
    expect(mp.get_by_label("Background sizing", exact=True)).to_have_value("fill")
    editor_tab(mp, "Background")
    expect(mp.get_by_label("Background horizontal position", exact=True)).to_have_value("0")
    wait_pixels(mobile_canvas, [[100, 240]], [[255, 170, 0, 255]])
    print("PASS: apply-all updates placement while preserving each frame's own mask", flush=True)
    page.get_by_role("button", name="Back to animation", exact=True).click()
    page.locator('[role="button"]:has(svg[data-icon="box-arrow-down"]):visible').first.click()
    page.get_by_text("Export animation frames", exact=True).click()
    page.locator('input[name="compressAsZip"]').locator("..").click()
    with page.expect_download(timeout=60000) as downloaded:
        page.get_by_text("Export", exact=True).last.click()
    frames_zip = artifacts / "placement-frames.zip"
    downloaded.value.save_as(frames_zip)
    expect(page.get_by_text("The export is finished, you can close this page")).to_be_visible(timeout=60000)
    with zipfile.ZipFile(frames_zip) as z:
        exported = [Image.open(io.BytesIO(z.read(n))).convert("RGB") for n in sorted(z.namelist()) if n.endswith(".png")]
        assert len(exported) >= 3, z.namelist()
        assert exported[0].getpixel((20, 20)) == (32, 32, 48)
        assert exported[0].getpixel((100, 240)) == (255, 0, 0)
        assert any(im.getpixel((400, 100)) == (0, 0, 255) for im in exported[1:])
    page.locator('[class*="_quit_"]').click()
    page.get_by_text("Export as video", exact=True).click()
    with page.expect_download(timeout=90000) as downloaded:
        page.get_by_text("Export", exact=True).last.click()
    video = artifacts / ("placement-video" + Path(downloaded.value.suggested_filename).suffix)
    downloaded.value.save_as(video)
    expect(page.get_by_text("The export is finished, you can close this page")).to_be_visible(timeout=90000)
    ffmpeg = os.environ.get("EAGLE_FFMPEG") or shutil.which("ffmpeg")
    if not ffmpeg:
        raise RuntimeError("Install ffmpeg or set EAGLE_FFMPEG for decoded movie acceptance")
    decoded = artifacts / "decoded-first.png"
    subprocess.run([ffmpeg, "-v", "error", "-y", "-i", str(video), "-frames:v", "1", str(decoded)], check=True)
    first = Image.open(decoded).convert("RGB")
    for point, color in [((20, 20), (32, 32, 48)), ((100, 240), (255, 0, 0))]:
        assert all(abs(a - b) <= 8 for a, b in zip(first.getpixel(point), color)), (point, first.getpixel(point))
    print("PASS: normal PNG frame ZIP and decoded movie contain preview placement and manual mask", flush=True)
    assert not errors, errors
    browser.close()
