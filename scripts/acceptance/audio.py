from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import shutil, os, tempfile, wave, math, struct, subprocess, zipfile, json, array
from PIL import Image
out=Path(os.environ.get('EAGLE_AUDIO_RESULTS',tempfile.mkdtemp(prefix='eagle-audio-'))); out.mkdir(exist_ok=True)
for i in range(12): Image.new('RGB',(320,240),'orange' if i < 4 else 'teal').save(out/f'frame-{i:02}.png')
with wave.open(str(out/'tone.wav'),'wb') as w:
 w.setparams((1,2,24000,0,'NONE','not compressed')); w.writeframes(b''.join(struct.pack('<h',round(12000*math.sin(2*math.pi*440*i/24000))) for i in range(48000)))
(out/'invalid.wav').write_bytes(b'not an audio file')
with (out/'oversize.wav').open('wb') as f: f.truncate(10*1024*1024+1)
with sync_playwright() as p:
 browser=p.chromium.launch(channel='msedge',headless=True,args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
 page=browser.new_page(viewport={'width':1440,'height':1000})
 requests=[]
 page.on('request',lambda request: requests.append(request.url))
 if os.environ.get('EAGLE_AUDIO_WASM'):
  page.add_init_script('window.AudioEncoder = undefined')
 page.on('pageerror',lambda error: print('BROWSER ERROR',error,flush=True))
 page.on('console',lambda message: print('BROWSER',message.type,message.text,flush=True) if message.type=='error' else None)
 page.add_init_script("""(() => { const original = AudioNode.prototype.connect; window.audioMeters=[]; AudioNode.prototype.connect = function(to,...args) { const result=original.call(this,to,...args); if(to instanceof AudioDestinationNode && this.context instanceof AudioContext) { const meter=this.context.createAnalyser(); meter.fftSize=2048; original.call(this,meter); window.audioMeters.push(meter); } return result; }; window.audioLevel=()=>Math.max(0,...window.audioMeters.map(m=>{const v=new Float32Array(m.fftSize);m.getFloatTimeDomainData(v);return Math.sqrt(v.reduce((s,x)=>s+x*x,0)/v.length)})); })()""")
 page.goto(os.environ.get('EAGLE_AUDIO_URL','http://localhost:8877'))
 page.get_by_text('Skip',exact=True).click(); page.get_by_role('button',name='New project').click(); page.get_by_text('Skip',exact=True).click()
 page.get_by_label('Import images',exact=True).set_input_files([str(out/f'frame-{i:02}.png') for i in range(12)])
 page.locator('input[name=fps]:visible').first.fill('4'); page.locator('input[name=fps]:visible').first.press('Tab')
 page.get_by_role('button',name='Soundtrack',exact=True).click(timeout=4000)
 page.get_by_label('Import audio',exact=True).set_input_files(str(out/'tone.wav'))
 expect(page.get_by_text('tone.wav',exact=True)).to_be_visible()
 print('PASS imported soundtrack through editor UI',out,flush=True)
 page.get_by_label('Start offset (seconds)').fill('0.5'); page.get_by_label('Gain (%)').fill('50')
 for name, message in [('invalid.wav','Unsupported or damaged audio.'), ('oversize.wav','Choose audio smaller than 10 MB.')]:
  page.get_by_label('Import audio',exact=True).set_input_files(str(out/name))
  expect(page.locator('p[role=status]')).to_contain_text(message)
  expect(page.get_by_text('tone.wav',exact=True)).to_be_visible()
  expect(page.get_by_label('Gain (%)')).to_have_value('50')
 (out/'oversize.wav').unlink()
 page.get_by_role('button',name='Back to animation',exact=True).click()
 page.reload()
 page.locator('[role=button]:has(input[placeholder="Untitled"])').press('Enter')
 page.get_by_role('button',name='Soundtrack',exact=True).click()
 expect(page.get_by_text('tone.wav',exact=True)).to_be_visible()
 expect(page.get_by_label('Start offset (seconds)')).to_have_value('0.5')
 expect(page.get_by_label('Gain (%)')).to_have_value('50')
 print('PASS reload retains audio; invalid and oversized imports recover without losing it',flush=True)
 page.get_by_role('button',name='Back to animation',exact=True).click()
 page.locator('[role="button"]:has(svg[data-icon="play"]):visible').first.click()
 levels=page.evaluate("""async () => { const values=[]; const start=performance.now(); while(performance.now()-start<1100) { values.push([performance.now()-start,audioLevel()]); await new Promise(r=>setTimeout(r,15)); } return values; }""")
 assert max(v for t,v in levels if 100<t<300)<0.01, levels
 assert max(v for t,v in levels if 650<t<1000)>0.05, levels
 page.locator('[role="button"]:has(svg[data-icon="stop"]):visible').first.click()
 print('PASS scene preview emits audio',flush=True)
 page.get_by_role('button',name='Effects & project files',exact=True).click()
 page.get_by_role('navigation',name='Editing tools',exact=True).get_by_role('button',name='Project files',exact=True).click()
 with page.expect_download() as dl: page.get_by_role('button',name='Download project ZIP',exact=True).click()
 dl.value.save_as(out/'project.zip')
 with zipfile.ZipFile(out/'project.zip') as z:
  track=json.loads(z.read('project.json'))['project']['scenes'][0]['soundtrack']
  assert track['offset']==0.5 and track['gain']==0.5 and track['version']==1
  entries={name:z.read(name) for name in z.namelist()}
 for name, bad in [('missing','data:audio/wav;base64,'), ('damaged','data:audio/wav;base64,YmFk')]:
  metadata=json.loads(entries['project.json']); metadata['project']['scenes'][0]['soundtrack']['data']=bad
  with zipfile.ZipFile(out/f'{name}.zip','w') as z:
   for path,data in entries.items(): z.writestr(path,json.dumps(metadata) if path=='project.json' else data)
  page.get_by_label('Restore project ZIP').set_input_files(str(out/f'{name}.zip'))
  expect(page.locator('p[role=status]')).to_contain_text('Soundtrack audio is missing or damaged.')
 page.get_by_role('button',name='Save shared snapshot',exact=True).click()
 expect(page.locator('p[role=status]')).to_contain_text('Shared project snapshot saved.')
 page.get_by_label('Restore project ZIP').set_input_files(str(out/'project.zip'))
 page.get_by_role('button',name='Soundtrack',exact=True).click()
 expect(page.get_by_label('Start offset (seconds)')).to_have_value('0.5'); expect(page.get_by_label('Gain (%)')).to_have_value('50')
 page.get_by_role('button',name='Back to animation',exact=True).click()
 page.get_by_role('button',name='Effects & project files',exact=True).click()
 page.get_by_role('navigation',name='Editing tools',exact=True).get_by_role('button',name='Project files',exact=True).click()
 page.get_by_role('button',name='Browse shared projects',exact=True).click()
 page.locator('[class*=shared] button').first.click()
 page.get_by_role('button',name='Soundtrack',exact=True).click()
 expect(page.get_by_label('Start offset (seconds)')).to_have_value('0.5')
 page.get_by_role('button',name='Back to animation',exact=True).click()
 print('PASS ZIP and real companion shared snapshot restoration retain audio settings',flush=True)
 page.locator('[role="button"]:has(svg[data-icon="box-arrow-down"]):visible').first.click()
 page.get_by_text('Export as video',exact=True).click()
 with page.expect_download(timeout=90000) as dl: page.get_by_text('Export',exact=True).last.click()
 dl.value.save_as(out/'movie.mp4')
 if os.environ.get('EAGLE_AUDIO_WASM'): assert any('ffmpeg-core.wasm' in url for url in requests), 'Audio capability rejection must invoke WASM fallback'
 expect(page.get_by_text('The export is finished, you can close this page')).to_be_visible(timeout=90000)
 ffmpeg=os.environ.get('EAGLE_FFMPEG') or shutil.which('ffmpeg')
 assert ffmpeg, 'Install ffmpeg or set EAGLE_FFMPEG'
 subprocess.run([str(ffmpeg),'-y','-i',str(out/'movie.mp4'),'-vn','-acodec','pcm_s16le','-ar','24000',str(out/'decoded.wav')],check=True,capture_output=True)
 with wave.open(str(out/'decoded.wav')) as w:
  rate=w.getframerate(); channels=w.getnchannels(); duration=w.getnframes()/rate; samples=array.array('h',w.readframes(w.getnframes()))
 def rms(start,end):
  v=samples[round(start*rate)*channels:round(end*rate)*channels]; return math.sqrt(sum(x*x for x in v)/len(v))
 assert abs(duration-3)<0.1,duration
 assert rms(0.1,0.35)<30 and rms(0.7,2.2)>3500 and rms(2.7,2.9)<30, [rms(0.1,0.35),rms(0.7,2.2),rms(2.7,2.9)]
 assert 3500 < rms(0.7,2.2) < 4800, 'Gain should halve original 12000-peak tone without clipping'
 assert max(abs(v) for v in samples)<7000, 'Decoded samples must retain headroom without clipping'
 video=subprocess.run([str(ffmpeg),'-i',str(out/'movie.mp4'),'-vf','fps=4,scale=1:1','-pix_fmt','rgb24','-f','rawvideo','-'],check=True,capture_output=True).stdout
 assert len(video)==12*3,len(video)
 assert video[:3][0]>150 and video[:3][2]<50, list(video[:3])
 assert video[9:12][0]>150 and video[12:15][0]<50 and video[12:15][1]>60, list(video)
 print('PASS actual video changes at 1s while audio begins at 0.5s; decoded samples retain headroom',flush=True)
 (out/'track.json').write_text(json.dumps(track))
 import base64
 (out/'soundtrack.wav').write_bytes(base64.b64decode(track['data'].split(',')[1]))
 for i in range(12): Image.open(out/f'frame-{i:02}.png').save(out/f'frame-{i+1:06}.jpg')
 helper=Path(__file__).with_name('audio-ffmpeg-args.mjs')
 args=json.loads(subprocess.run(['node',str(helper),str(out/'track.json')],check=True,capture_output=True,text=True).stdout)
 subprocess.run([str(ffmpeg),*args],cwd=out,check=True,capture_output=True)
 subprocess.run([str(ffmpeg),'-y','-i',str(out/'native.mp4'),'-vn','-acodec','pcm_s16le','-ar','24000',str(out/'native.wav')],check=True,capture_output=True)
 with wave.open(str(out/'native.wav')) as w:
  rate=w.getframerate(); channels=w.getnchannels(); duration=w.getnframes()/rate; samples=array.array('h',w.readframes(w.getnframes()))
 assert abs(duration-3)<0.1 and rms(0.1,0.35)<30 and 3500<rms(0.7,2.2)<4800 and rms(2.7,2.9)<30
 print('PASS native FFmpeg shared args produce the same offset/gain/duration/padding',flush=True)
 print('PASS decoded MP4: 3s timeline, 0.5s silent offset, audible 50% gain, silent padded tail',flush=True)
 browser.close()

