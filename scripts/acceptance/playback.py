"""BDD regression: hidden frames consume no playback or soundtrack time."""
import math
import os
from pathlib import Path
import struct
import tempfile
import wave

from PIL import Image
from playwright.sync_api import expect, sync_playwright


with tempfile.TemporaryDirectory(prefix="eagle-playback-") as temporary, sync_playwright() as p:
    root = Path(temporary)
    for name, color in (("01-hidden.png", "red"), ("02-visible.png", "lime"), ("03-hidden.png", "blue")):
        Image.new("RGB", (320, 240), color).save(root / name)
    with wave.open(str(root / "tone.wav"), "wb") as audio:
        audio.setparams((1, 2, 24000, 0, "NONE", "not compressed"))
        audio.writeframes(b"".join(struct.pack("<h", round(6000 * math.sin(2 * math.pi * 440 * i / 24000))) for i in range(48000)))
    browser = p.chromium.launch(channel="msedge", headless=True,
        args=["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"])
    page = browser.new_page(viewport={"width": 1440, "height": 1000})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.add_init_script("""(() => {
      const connect = AudioNode.prototype.connect;
      window.playbackMeters = [];
      AudioNode.prototype.connect = function(to, ...args) {
        const result = connect.call(this, to, ...args);
        if (to instanceof AudioDestinationNode && this.context instanceof AudioContext) {
          const meter = this.context.createAnalyser();
          connect.call(this, meter);
          window.playbackMeters.push(meter);
        }
        return result;
      };
      window.playbackLevel = () => Math.max(0, ...window.playbackMeters.map(meter => {
        const samples = new Float32Array(meter.fftSize);
        meter.getFloatTimeDomainData(samples);
        return Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length);
      }));
    })()""")
    page.goto(os.environ.get("EAGLE_PLAYBACK_URL", "http://127.0.0.1:8880/"))
    page.get_by_text("Skip", exact=True).click()
    page.get_by_role("button", name="New project", exact=True).click()
    page.get_by_text("Skip", exact=True).click()
    page.get_by_label("Import images", exact=True).set_input_files([str(root / name) for name in ("01-hidden.png", "02-visible.png", "03-hidden.png")])
    frames = page.locator('[id^="timeline-frame-"][role="button"]:has(img)')
    expect(frames).to_have_count(3)
    page.locator("input[name=fps]:visible").first.fill("1")
    page.locator("input[name=fps]:visible").first.press("Tab")
    for index in (0, 2):
        frames.nth(index).click()
        page.keyboard.press("h")
        expect(frames.nth(index).locator('svg[data-icon="eye-slash"]')).to_have_count(1)
    page.locator("#timeline-frame-live").click()
    page.get_by_role("button", name="Soundtrack", exact=True).click()
    page.get_by_label("Import audio", exact=True).set_input_files(str(root / "tone.wav"))
    expect(page.get_by_text("tone.wav", exact=True)).to_be_visible()
    page.get_by_role("button", name="Back to animation", exact=True).click()
    page.locator('[role="button"]:has(svg[data-icon="play"]):visible').first.click()
    page.wait_for_timeout(200)
    pixel = page.locator("canvas").last.evaluate("(c) => Array.from(c.getContext('2d').getImageData(c.width/2,c.height/2,1,1).data)")
    assert pixel[1] > 200 and pixel[0] < 10 and pixel[2] < 10, f"Hidden opening frame delayed visible green frame: {pixel}"
    print("PASS: Given hidden opening/closing frames, When playback starts, Then first visible frame appears immediately with soundtrack", flush=True)
    page.wait_for_timeout(1200)
    play = page.locator('[role="button"]:has(svg[data-icon="play"]):visible').first
    expect(play).to_be_visible(timeout=200)
    frames.first.click()
    play.click()
    page.wait_for_timeout(200)
    pixel = page.locator("canvas").last.evaluate("(c) => Array.from(c.getContext('2d').getImageData(c.width/2,c.height/2,1,1).data)")
    assert pixel[1] > 200 and pixel[0] < 10, f"Resuming selected hidden frame delayed visible green frame: {pixel}"
    assert page.evaluate("playbackLevel()") > 0.03, "Resuming a selected hidden frame must start audible soundtrack"
    page.wait_for_timeout(1200)
    expect(play).to_be_visible(timeout=200)
    frames.nth(2).click()
    play.click()
    expect(play).to_be_visible(timeout=500)
    frames.nth(1).click()
    page.keyboard.press("h")
    page.locator("#timeline-frame-live").click()
    play.click()
    expect(play).to_be_visible(timeout=500)
    assert not errors, errors
    print("PASS: selected hidden frames skip immediately, all-hidden scenes stay stopped, closing hidden frames add no playback time", flush=True)
    browser.close()

