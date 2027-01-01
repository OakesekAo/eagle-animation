"""Workspace A: fixed frame, contextual tools and guarded frame navigation."""
import os
import tempfile
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright, expect

URL = os.environ.get('EAGLE_WORKSPACE_URL', 'http://127.0.0.1:8890/')
ARTIFACTS = Path(os.environ.get('EAGLE_WORKSPACE_ARTIFACTS', tempfile.mkdtemp(prefix='eagle-workspace-')))
ARTIFACTS.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory() as folder, sync_playwright() as pw:
    fixture = Path(folder)
    Image.new('RGB', (640, 480), '#238238').save(fixture / 'frame.png')
    Image.new('RGB', (160, 80), 'yellow').save(fixture / 'art.png')
    browser = pw.chromium.launch(channel='msedge', headless=True, args=['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'])
    page = browser.new_page(viewport={'width': 1440, 'height': 1000}, permissions=['camera'])
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(URL)
    page.get_by_text('Skip', exact=True).click()
    page.get_by_role('button', name='New project', exact=True).click()
    page.get_by_text('Skip', exact=True).click()
    page.get_by_label('Import images', exact=True).set_input_files([str(fixture / 'frame.png')] * 2)
    frames = page.locator('[id^="timeline-frame-"]:not(#timeline-frame-live)')
    expect(frames).to_have_count(2)
    frames.first.click()
    page.get_by_role('button', name='Effects & project files', exact=True).click()
    expect(page.get_by_role('region', name='Frame editor', exact=True)).to_be_visible()
    print('PASS slice 1: real frame editor opens in Animator', flush=True)
    page.get_by_label('Overlay image', exact=True).set_input_files(str(fixture / 'art.png'))
    expect(page.get_by_role('button', name='Select art.png', exact=True)).to_have_attribute('aria-pressed', 'true')
    canvas = page.get_by_label('Effects preview and manual mask', exact=True)
    expect(canvas).to_be_visible()
    inspector = page.get_by_role('complementary', name='Properties panel', exact=True)
    before = canvas.bounding_box()
    inspector.evaluate('(node) => { node.scrollTop = node.scrollHeight; }')
    after = canvas.bounding_box()
    assert before == after, (before, after)
    page.get_by_role('button', name='Select art.png', exact=True).click()
    assert inspector.evaluate('(node) => node.scrollTop') == 0
    for width, height in [(1440, 1000), (1024, 600), (390, 844), (844, 390)]:
        page.set_viewport_size({'width': width, 'height': height})
        page.wait_for_timeout(150)
        box = canvas.bounding_box()
        timeline = frames.first.bounding_box()
        assert box['width'] >= 120 and box['height'] >= 60, box
        page.screenshot(path=str(ARTIFACTS / f'workspace-{width}x{height}.png'))
        assert box['x'] >= 0 and box['y'] >= 0, box
        assert box['x'] + box['width'] <= width + 1, box
        assert box['y'] + box['height'] <= timeline['y'] + 1, (box, timeline)
        assert abs(box['width'] / box['height'] - 4/3) < .02, box
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (width, height)
        assert page.evaluate('document.documentElement.scrollHeight <= innerHeight + 1'), (width, height)
    print('PASS slice 2: fixed canvas, scroll isolation and desktop/mobile/short-wide geometry', flush=True)
    page.set_viewport_size({'width': 1440, 'height': 1000})
    page.get_by_role('button', name='Green screen', exact=True).click()
    preview_box = canvas.bounding_box()
    page.mouse.click(preview_box['x'] + preview_box['width']*.1, preview_box['y'] + preview_box['height']*.1)
    page.wait_for_timeout(150)
    assert canvas.evaluate('(c) => Array.from(c.getContext("2d").getImageData(64,48,1,1).data)') == [35,130,56,255]
    print('PASS non-mask inspector cannot accidentally paint the subject', flush=True)
    page.get_by_role('button', name='Layers', exact=True).click()
    field = page.get_by_label('Layer horizontal position value', exact=True)
    field.fill('0.7')
    field.press('Tab')
    frames.first.click()
    expect(field).to_have_value('0.7')
    order = frames.evaluate_all('(nodes) => nodes.map(node => node.id)')
    messages = []
    def deny_reorder(dialog):
        messages.append(dialog.message)
        dialog.dismiss()
    page.once('dialog', deny_reorder)
    start = frames.first.get_by_text('#1', exact=True).bounding_box()
    end = frames.nth(1).bounding_box()
    page.mouse.move(start['x'] + start['width']/2, start['y'] + start['height']/2)
    page.mouse.down()
    page.mouse.move(end['x'] + end['width']*.8, end['y'] + end['height']/2, steps=12)
    page.mouse.up()
    assert messages and 'Apply' in messages[0], messages
    assert frames.evaluate_all('(nodes) => nodes.map(node => node.id)') == order
    expect(field).to_have_value('0.7')
    page.once('dialog', lambda dialog: dialog.dismiss())
    frames.nth(1).click()
    expect(page.get_by_text('Edit frame 1', exact=True)).to_be_visible()
    expect(field).to_have_value('0.7')
    page.get_by_role('button', name='Apply to this frame', exact=True).click()
    expect(page.locator('p[role=status]')).to_contain_text('Applied.')
    page.set_viewport_size({'width': 390, 'height': 844})
    page.get_by_role('button', name='Back to animation', exact=True).click()
    player = page.locator('canvas:visible').first
    expect(player).to_be_visible()
    main = player.bounding_box()
    assert main['width'] > 100 and main['height'] > 60, main
    page.wait_for_function("""() => {
        const c = [...document.querySelectorAll('canvas')].find(c => c.getBoundingClientRect().width > 0 && getComputedStyle(c).opacity !== '0');
        if (!c) return false;
        const p = c.getContext('2d').getImageData(c.width*.7,c.height*.5,1,1).data;
        return p[0] > 230 && p[1] > 230 && p[2] < 40;
    }""")
    print('PASS applied pixels and nonzero capture stage after resize and Back', flush=True)
    page.get_by_role('button', name='Effects & project files', exact=True).click()
    page.set_viewport_size({'width': 1024, 'height': 600})
    page.wait_for_timeout(150)
    page.locator('#timeline-frame-live').click()
    expect(page.get_by_role('region', name='Frame editor', exact=True)).to_have_count(0)
    main = page.locator('canvas:visible').first.bounding_box()
    assert main['width'] > 100 and main['height'] > 60, main
    print('PASS timeline Live restores capture-stage size after resize in Edit', flush=True)
    page.get_by_role('button', name='Effects & project files', exact=True).click()
    page.locator('#timeline-frame-live').click()
    expect(page.get_by_role('region', name='Frame editor', exact=True)).to_have_count(0)
    print('PASS editor opened from Live can return directly to Capture', flush=True)
    frames.first.click()
    page.get_by_role('button', name='Effects & project files', exact=True).click()
    page.get_by_role('button', name='Project files', exact=True).click()
    with page.expect_download() as saved:
        page.get_by_role('button', name='Download project ZIP', exact=True).click()
    archive = fixture / 'project.zip'
    saved.value.save_as(str(archive))
    page.get_by_label('Restore project ZIP', exact=True).set_input_files(str(archive))
    expect(page.get_by_role('region', name='Frame editor', exact=True)).to_have_count(0)
    print('PASS dirty same-frame/reorder guard retains editable state', flush=True)
    print('PASS slice 3: dirty navigation preserves draft; Apply and archive restore navigate successfully', flush=True)
    assert not errors, errors
    browser.close()
