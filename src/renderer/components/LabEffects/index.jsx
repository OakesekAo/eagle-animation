import { makeArchive, restoreArchive } from '@core/labArchive';
import { canvasBlob, loadImage, renderEffects } from '@core/labEffects';
import { applyScopedSettings, resolvedSettings } from '@core/labScopes';
import { isEqual } from 'lodash';
import { useEffect, useRef, useState } from 'react';

import Layers from './Layers';

import * as style from './style.module.css';

const defaults = {
  keyEnabled: false,
  keyColor: '#00ff00',
  tolerance: 65,
  softness: 35,
  backgroundColor: '#202030',
  background: null,
  backgroundSizing: 'stretch',
  backgroundZoom: 1,
  backgroundX: 0.5,
  backgroundY: 0.5,
  overlay: null,
  overlayOpacity: 1,
  composition: null,
};
const readFile = (file) =>
  new Promise((resolve, reject) => {
    if (!file) return resolve(null);
    if (file.size > 20 * 1024 * 1024) return reject(new Error('Choose an image smaller than 20 MB'));
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
const download = (blob, name) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
};

export default function LabEffects({ id, track, project, currentFrame, actions, onRestored, onClose, onDirtyChange, onBusyChange }) {
  const scene = project.scenes[track];
  const frame = currentFrame || scene.pictures.find((p) => !p.deleted);
  const [settings, setSettings] = useState(() => structuredClone({ ...defaults, ...(frame ? resolvedSettings(scene, frame) : scene.labEffects) }));
  const [mask, setMask] = useState(frame?.labMask || null);
  const [status, setStatus] = useState('');
  const [missing, setMissing] = useState([]);
  const [busy, setBusy] = useState(false);
  const [brush, setBrush] = useState(35);
  const [restore, setRestore] = useState(false);
  const [shared, setShared] = useState([]);
  const [tab, setTab] = useState('layers');
  const [mobilePanel, setMobilePanel] = useState('properties');
  const inspectorRef = useRef(null);
  const openTool = (name) => {
    setTab(name);
    setMobilePanel('properties');
    inspectorRef.current?.scrollTo(0, 0);
  };
  const [aspect, setAspect] = useState(4 / 3);
  const [stageWidth, setStageWidth] = useState(0);
  const [sidebarHost, setSidebarHost] = useState(null);
  const [inspectorHost, setInspectorHost] = useState(null);
  const [stageHost, setStageHost] = useState(null);
  const [toolsHost, setToolsHost] = useState(null);
  const [applied, setApplied] = useState(() => ({ settings, mask }));
  const dirty = !isEqual(settings, applied.settings) || mask !== applied.mask;
  useEffect(() => {
    if (!stageHost) return;
    const observer = new ResizeObserver(([entry]) => setStageWidth(Math.min(entry.contentRect.width, entry.contentRect.height * aspect)));
    observer.observe(stageHost);
    return () => observer.disconnect();
  }, [stageHost, aspect]);
  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);
  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);
  useEffect(() => {
    const warn = (event) => {
      if (dirty) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  const preview = useRef(null);
  const maskCanvas = useRef(null);
  const drawing = useRef(false);
  const paintGeneration = useRef(0);
  const lastPoint = useRef(null);
  const source = frame && (frame.labOriginal?.link || frame.link);
  const run = async (fn) => {
    setBusy(true);
    setStatus('');
    try {
      await fn();
    } catch (error) {
      setStatus(error.message || String(error));
    } finally {
      setBusy(false);
    }
  };
  const change = (name, value) => setSettings((old) => ({ ...old, [name]: value }));
  const foreground = settings.composition?.version === 1 && settings.composition.foreground;
  const changeForeground = (name, value) => setSettings((old) => ({ ...old, composition: { version: 1, foreground: { ...old.composition.foreground, [name]: value } } }));
  const resetForeground = async (asset) => {
    const [image, original] = await Promise.all([loadImage(asset), loadImage(source)]);
    const scale = Math.min(original.naturalWidth / image.naturalWidth, original.naturalHeight / image.naturalHeight) * 0.5;
    change('composition', {
      version: 1,
      foreground: {
        asset,
        x: 0.5,
        y: 0.5,
        width: (image.naturalWidth * scale) / original.naturalWidth,
        height: (image.naturalHeight * scale) / original.naturalHeight,
        rotation: 0,
        flipX: false,
        flipY: false,
        opacity: 1,
      },
    });
  };

  useEffect(
    () => () => {
      paintGeneration.current++;
      drawing.current = false;
    },
    []
  );

  useEffect(() => {
    let cancelled = false;
    const warnings = [];
    if (source)
      renderEffects(source, settings, mask, (message) => warnings.push(message))
        .then((canvas) => {
          if (cancelled || !preview.current) return;
          setMissing(warnings);
          const target = preview.current;
          setAspect(canvas.width / canvas.height);
          target.width = canvas.width;
          target.height = canvas.height;
          target.getContext('2d').drawImage(canvas, 0, 0);
        })
        .catch((error) => {
          if (!cancelled) setStatus(error.message);
        });
    return () => {
      cancelled = true;
    };
  }, [source, settings, mask]);

  const paint = (event) => {
    if (!drawing.current || busy) return;
    const canvas = preview.current;
    if (!maskCanvas.current) {
      maskCanvas.current = document.createElement('canvas');
      maskCanvas.current.width = canvas.width;
      maskCanvas.current.height = canvas.height;
      const ctx = maskCanvas.current.getContext('2d');
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      // Existing masks are loaded at pointerdown before painting.
    }
    const rect = canvas.getBoundingClientRect();
    // CSS uses the canvas's natural aspect ratio, avoiding letterbox offsets.
    const point = [((event.clientX - rect.left) * canvas.width) / rect.width, ((event.clientY - rect.top) * canvas.height) / rect.height];
    const ctx = maskCanvas.current.getContext('2d');
    ctx.globalCompositeOperation = restore ? 'source-over' : 'destination-out';
    ctx.strokeStyle = 'white';
    ctx.fillStyle = 'white';
    ctx.lineWidth = brush;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(...(lastPoint.current || point));
    ctx.lineTo(...point);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(...point, brush / 2, 0, Math.PI * 2);
    ctx.fill();
    lastPoint.current = point;
    setMask(maskCanvas.current.toDataURL('image/png'));
  };
  const startPaint = async (event) => {
    if (tab !== 'mask' || !event.isPrimary || busy) return;
    const generation = ++paintGeneration.current;
    event.currentTarget.setPointerCapture(event.pointerId);
    if (mask && !maskCanvas.current) {
      const image = new Image();
      image.src = mask;
      await image.decode();
      if (generation !== paintGeneration.current || !preview.current) return;
      maskCanvas.current = document.createElement('canvas');
      maskCanvas.current.width = preview.current.width;
      maskCanvas.current.height = preview.current.height;
      maskCanvas.current.getContext('2d').drawImage(image, 0, 0);
    }
    drawing.current = true;
    lastPoint.current = null;
    paint(event);
  };
  const finishPaint = () => {
    paintGeneration.current++;
    drawing.current = false;
    lastPoint.current = null;
  };
  const apply = async (all) => {
    const planned = applyScopedSettings(scene, frame, settings, all);
    const frames =
      planned.scopedLayers?.length || scene.scopedLayers?.length
        ? planned.pictures.filter((p) => !p.deleted)
        : all
          ? planned.pictures.filter((p) => !p.deleted)
          : [planned.pictures.find((p) => p.id === frame.id)];
    const replacements = [];
    for (let i = 0; i < frames.length; i++) {
      const picture = frames[i];
      const pictureMask = picture.id === frame.id ? mask : picture.labMask;
      const canvas = await renderEffects(picture.labOriginal?.link || picture.link, { ...defaults, ...resolvedSettings(planned, picture) }, pictureMask);
      const blob = await canvasBlob(canvas);
      const saved = await window.EA('SAVE_PICTURE', { project_id: id, track_id: Number(track), buffer: new Uint8Array(await blob.arrayBuffer()), extension: 'png' });
      replacements.push({
        id: picture.id,
        saved,
        original: picture.labOriginal || { filename: picture.filename, link: picture.link, metaLink: picture.metaLink },
        mask: pictureMask,
        settings: picture.labEffects,
        overrides: picture.labLayerOverrides,
      });
      setStatus(`Rendering ${i + 1}/${frames.length}`);
    }
    actions.applyLabFrames(track, replacements, settings, planned.scopedLayers);
    const nextSettings = {
      ...defaults,
      ...resolvedSettings(
        planned,
        planned.pictures.find((picture) => picture.id === frame.id)
      ),
    };
    setSettings(nextSettings);
    setApplied({ settings: nextSettings, mask });
    setStatus('Applied. These pixels are included in normal image and movie exports. Undo is available in the timeline.');
  };
  const restoreProject = async (file) => {
    if (dirty && !window.confirm('Discard unapplied frame edits and open the restored project?')) return;
    onRestored(await restoreArchive(file));
  };
  const listShared = async () => {
    const response = await fetch('/lab/projects');
    if (!response.ok) throw new Error('Shared storage is unavailable on this host.');
    setShared(await response.json());
  };
  return (
    <section className={style.panel} aria-label="Frame editor">
      <header className={style.workspaceHeader}>
        <div>
          <strong>Edit frame {scene.pictures.filter((p) => !p.deleted).findIndex((p) => p.id === frame?.id) + 1}</strong>
          <span aria-live="polite">{busy ? 'Working…' : dirty ? 'Unapplied changes' : 'No unapplied edits'} · Apply to save edits</span>
        </div>
        <button disabled={busy || !frame} onClick={() => run(() => apply(false))}>
          Apply to this frame
        </button>
        <button disabled={busy} onClick={onClose}>
          Back to animation
        </button>
      </header>
      <div className={style.workspaceBody} data-panel={mobilePanel}>
        <nav className={style.mobilePanels} aria-label="Editor drawer">
          <button aria-pressed={mobilePanel === 'layers'} onClick={() => setMobilePanel('layers')}>
            Show layers
          </button>
          <button aria-pressed={mobilePanel === 'properties'} onClick={() => setMobilePanel('properties')}>
            Show properties
          </button>
        </nav>
        <aside inert={busy} className={style.layerRail} aria-label="Layers panel" ref={setSidebarHost} />
        <main className={style.stage} aria-label="Frame stage">
          <div ref={setToolsHost} />
          {!source && <p>Import or capture a frame to begin editing.</p>}
          <div className={style.stageCanvas} ref={setStageHost} style={{ '--preview-width': `${stageWidth}px` }} />
          <p className={style.status} role="status">
            {status}
          </p>
          {missing.map((message) => (
            <p key={message} role="alert">
              {message}
            </p>
          ))}
        </main>
        <aside ref={inspectorRef} inert={busy} className={style.inspector} aria-label="Properties panel">
          <nav className={style.tabs} aria-label="Editing tools">
            {['layers', 'key', 'background', 'mask', 'files'].map((name) => (
              <button key={name} aria-pressed={tab === name} onClick={() => openTool(name)}>
                {{ layers: 'Layers', key: 'Green screen', background: 'Background', mask: 'Mask', files: 'Project files' }[name]}
              </button>
            ))}
          </nav>
          <div ref={setInspectorHost} hidden={tab !== 'layers'} />
          <section hidden={!['key', 'background'].includes(tab)} className={style[tab]}>
            <h3>{tab === 'key' ? 'Green screen' : 'Background & legacy overlay'}</h3>
            <details>
              <summary>How effects work</summary>
              <p>
                Changes preview here. Apply saves them to frames and exported movies. Image layers offer draggable handles; legacy backgrounds use the placement controls below. Undo layer edit covers
                image layers; other unapplied changes currently have no undo.
              </p>
            </details>
            <div className={style.controls}>
              <fieldset hidden={tab !== 'key'}>
                <legend>Colour removal</legend>
                <label>
                  <input type="checkbox" checked={settings.keyEnabled} onChange={(e) => change('keyEnabled', e.target.checked)} />
                  Green screen
                </label>
                <label>
                  Key colour
                  <input aria-label="Key colour" type="color" value={settings.keyColor} onChange={(e) => change('keyColor', e.target.value)} />
                </label>
                <label>
                  Tolerance
                  <input aria-label="Tolerance" type="range" min="0" max="200" value={settings.tolerance} onChange={(e) => change('tolerance', Number(e.target.value))} />
                </label>
                <label>
                  Softness
                  <input aria-label="Softness" type="range" min="1" max="100" value={settings.softness} onChange={(e) => change('softness', Number(e.target.value))} />
                </label>
              </fieldset>
              <fieldset hidden={tab !== 'background'}>
                <legend>Background</legend>
                <label>
                  Background colour
                  <input aria-label="Background colour" type="color" value={settings.backgroundColor} onChange={(e) => change('backgroundColor', e.target.value)} />
                </label>
                <label>
                  Background image
                  <input aria-label="Background image" type="file" accept="image/*" onChange={(e) => run(async () => change('background', await readFile(e.target.files[0])))} />
                </label>
                <button onClick={() => change('background', null)}>Clear background image</button>
                <label>
                  Background sizing
                  <select aria-label="Background sizing" value={settings.backgroundSizing} onChange={(e) => change('backgroundSizing', e.target.value)}>
                    <option value="stretch">Stretch</option>
                    <option value="fit">Fit (contain)</option>
                    <option value="fill">Fill (cover)</option>
                  </select>
                </label>
                <label>
                  Background zoom
                  <input aria-label="Background zoom" type="range" min=".1" max="4" step=".05" value={settings.backgroundZoom} onChange={(e) => change('backgroundZoom', Number(e.target.value))} />
                </label>
                <label>
                  Background horizontal position
                  <input
                    aria-label="Background horizontal position"
                    type="range"
                    min="0"
                    max="1"
                    step=".01"
                    value={settings.backgroundX}
                    onChange={(e) => change('backgroundX', Number(e.target.value))}
                  />
                </label>
                <label>
                  Background vertical position
                  <input
                    aria-label="Background vertical position"
                    type="range"
                    min="0"
                    max="1"
                    step=".01"
                    value={settings.backgroundY}
                    onChange={(e) => change('backgroundY', Number(e.target.value))}
                  />
                </label>
                <button onClick={() => setSettings((old) => ({ ...old, backgroundZoom: 1, backgroundX: 0.5, backgroundY: 0.5 }))}>Reset background placement</button>
                <label>
                  PNG overlay
                  <input aria-label="PNG overlay" type="file" accept="image/png" onChange={(e) => run(async () => change('overlay', await readFile(e.target.files[0])))} />
                </label>
                <button onClick={() => change('overlay', null)}>Clear overlay</button>
                <label>
                  Overlay opacity
                  <input aria-label="Overlay opacity" type="range" min="0" max="1" step=".05" value={settings.overlayOpacity} onChange={(e) => change('overlayOpacity', Number(e.target.value))} />
                </label>
              </fieldset>
            </div>
          </section>
          <section hidden={tab !== 'layers'}>
            {settings.composition?.version !== 2 && (
              <>
                <h3>Editable foreground object</h3>
                <p>Original image pixels are retained. Reset centres the image at half-frame fit with its original proportions. Apply to one frame for independent edits, or to all scene frames.</p>
                <div className={style.controls}>
                  <label>
                    Foreground image
                    <input
                      aria-label="Foreground image"
                      type="file"
                      accept="image/*"
                      disabled={busy || !source}
                      onChange={(e) =>
                        run(async () => {
                          const asset = await readFile(e.target.files[0]);
                          if (asset) await resetForeground(asset);
                        })
                      }
                    />
                  </label>
                  {foreground && (
                    <>
                      {[
                        ['Horizontal position', 'Foreground horizontal position', 'x', 0, 1, 0.01],
                        ['Vertical position', 'Foreground vertical position', 'y', 0, 1, 0.01],
                        ['Width', 'Foreground width', 'width', 0.01, 2, 0.01],
                        ['Height', 'Foreground height', 'height', 0.01, 2, 0.01],
                        ['Rotation (degrees)', 'Foreground rotation', 'rotation', -180, 180, 1],
                        ['Opacity', 'Foreground opacity', 'opacity', 0, 1, 0.05],
                      ].map(([label, name, key, min, max, step]) => (
                        <label key={key}>
                          {label}: {Number(foreground[key]).toFixed(key === 'rotation' ? 0 : 2)}
                          <input aria-label={name} type="range" min={min} max={max} step={step} value={foreground[key]} onChange={(e) => changeForeground(key, Number(e.target.value))} />
                        </label>
                      ))}
                      <label>
                        <input aria-label="Flip foreground horizontally" type="checkbox" checked={foreground.flipX} onChange={(e) => changeForeground('flipX', e.target.checked)} />
                        Flip horizontally
                      </label>
                      <label>
                        <input aria-label="Flip foreground vertically" type="checkbox" checked={foreground.flipY} onChange={(e) => changeForeground('flipY', e.target.checked)} />
                        Flip vertically
                      </label>
                      <button disabled={busy} onClick={() => run(() => resetForeground(foreground.asset))}>
                        Reset foreground transform
                      </button>
                      <button onClick={() => change('composition', null)}>Remove foreground object</button>
                    </>
                  )}
                </div>
              </>
            )}
          </section>
          <Layers
            activeTab={tab}
            onToolChange={openTool}
            sidebarHost={sidebarHost}
            inspectorHost={inspectorHost}
            stageHost={stageHost}
            toolsHost={toolsHost}
            composition={settings.composition}
            source={source}
            change={change}
            busy={busy}
            run={run}
            readFile={readFile}
            frames={scene.pictures.filter((p) => !p.deleted)}
            frameId={frame?.id}
            scopedLayers={scene.scopedLayers}
          >
            {source && (
              <canvas
                aria-label="Effects preview and manual mask"
                className={style.preview}
                ref={preview}
                onPointerDown={startPaint}
                onPointerMove={paint}
                onPointerUp={finishPaint}
                onPointerCancel={finishPaint}
              />
            )}
          </Layers>
          <section hidden={tab !== 'mask'}>
            <h3>Manual mask</h3>
            <p>Select Paint manual mask above the frame to brush on the subject.</p>
            <div className={style.controls}>
              <label>
                Brush size
                <input aria-label="Brush size" type="range" min="5" max="200" value={brush} onChange={(e) => setBrush(Number(e.target.value))} />
              </label>
              <label>
                <input type="checkbox" checked={restore} onChange={(e) => setRestore(e.target.checked)} />
                Restore brush
              </label>
              <button
                onClick={() => {
                  maskCanvas.current = null;
                  setMask(null);
                }}
              >
                Clear manual mask
              </button>
            </div>
          </section>
          <section hidden={tab !== 'files'}>
            <h3>Project files</h3>
            <div className={style.controls}>
              <button disabled={busy || !frame} onClick={() => run(() => apply(true))}>
                Apply to all scene frames
              </button>
            </div>
            <p>
              Projects autosave in this browser. Download a project ZIP to preserve frames, timing, scenes, original images, effects and masks. Restore creates a separate copy. Shared snapshots are
              visible to everyone with access to this trial server; concurrent edits stay separate.
            </p>
            <div className={style.controls}>
              <button disabled={busy} onClick={() => run(async () => download(await makeArchive(id), 'stop-motion-project.zip'))}>
                Download project ZIP
              </button>
              <label>
                Restore project ZIP
                <input aria-label="Restore project ZIP" type="file" accept=".zip" disabled={busy} onChange={(e) => run(async () => restoreProject(e.target.files[0]))} />
              </label>
              <button
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const response = await fetch('/lab/projects', { method: 'POST', headers: { 'Content-Type': 'application/zip' }, body: await makeArchive(id) });
                    if (!response.ok) throw new Error(`Could not save shared snapshot (${response.status})`);
                    setStatus('Shared project snapshot saved.');
                    await listShared();
                  })
                }
              >
                Save shared snapshot
              </button>
              <button disabled={busy} onClick={() => run(listShared)}>
                Browse shared projects
              </button>
            </div>
            <div className={style.shared}>
              {shared.map((item) => (
                <button
                  key={item.id}
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      const response = await fetch(`/lab/projects/${item.id}`);
                      if (!response.ok) throw new Error('Could not read shared project');
                      await restoreProject(await response.blob());
                    })
                  }
                >
                  {item.title} · {item.created}
                </button>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </section>
  );
}
