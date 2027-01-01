import { makeArchive, restoreArchive } from '@core/labArchive';
import { canvasBlob, renderEffects } from '@core/labEffects';
import { useEffect, useRef, useState } from 'react';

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

export default function LabEffects({ id, track, project, currentFrame, actions, onRestored, onClose }) {
  const scene = project.scenes[track];
  const frame = currentFrame || scene.pictures.find((p) => !p.deleted);
  const [settings, setSettings] = useState(() => structuredClone({ ...defaults, ...(frame?.labEffects || scene.labEffects) }));
  const [mask, setMask] = useState(frame?.labMask || null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [brush, setBrush] = useState(35);
  const [restore, setRestore] = useState(false);
  const [shared, setShared] = useState([]);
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

  useEffect(
    () => () => {
      paintGeneration.current++;
      drawing.current = false;
    },
    []
  );

  useEffect(() => {
    let cancelled = false;
    if (source)
      renderEffects(source, settings, mask)
        .then((canvas) => {
          if (cancelled || !preview.current) return;
          const target = preview.current;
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
    if (!event.isPrimary || busy) return;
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
    const frames = all ? scene.pictures.filter((p) => !p.deleted) : [frame];
    const replacements = [];
    for (let i = 0; i < frames.length; i++) {
      const picture = frames[i];
      const pictureMask = picture.id === frame.id ? mask : picture.labMask;
      const canvas = await renderEffects(picture.labOriginal?.link || picture.link, settings, pictureMask);
      const blob = await canvasBlob(canvas);
      const saved = await window.EA('SAVE_PICTURE', { project_id: id, track_id: Number(track), buffer: new Uint8Array(await blob.arrayBuffer()), extension: 'png' });
      replacements.push({ id: picture.id, saved, original: picture.labOriginal || { filename: picture.filename, link: picture.link, metaLink: picture.metaLink }, mask: pictureMask });
      setStatus(`Rendering ${i + 1}/${frames.length}`);
    }
    actions.applyLabFrames(track, replacements, settings);
    setStatus('Applied. These pixels are included in normal image and movie exports. Undo is available in the timeline.');
  };
  const listShared = async () => {
    const response = await fetch('/lab/projects');
    if (!response.ok) throw new Error('Shared storage is unavailable on this host.');
    setShared(await response.json());
  };
  return (
    <div className={style.panel}>
      <h2>Effects & project files · trial</h2>
      <p>
        Green screen removes the chosen colour. Add a background and a transparent PNG graphic; both appear in the exported movie. Paint on the preview to hide parts of this frame. Background images
        can fit, fill or stretch; PNG overlays stretch to the frame size. Placement runs from left/top (0) to right/bottom (1).
      </p>
      <div className={style.controls}>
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
          <input aria-label="Background horizontal position" type="range" min="0" max="1" step=".01" value={settings.backgroundX} onChange={(e) => change('backgroundX', Number(e.target.value))} />
        </label>
        <label>
          Background vertical position
          <input aria-label="Background vertical position" type="range" min="0" max="1" step=".01" value={settings.backgroundY} onChange={(e) => change('backgroundY', Number(e.target.value))} />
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
      </div>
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
        <button disabled={busy || !frame} onClick={() => run(() => apply(false))}>
          Apply to this frame
        </button>
        <button disabled={busy || !frame} onClick={() => run(() => apply(true))}>
          Apply to all scene frames
        </button>
      </div>
      <p>
        Projects autosave in this browser. Download a project ZIP to preserve frames, timing, scenes, original images, effects and masks. Restore creates a separate copy. Shared snapshots are visible
        to everyone with access to this trial server; concurrent edits stay separate.
      </p>
      <div className={style.controls}>
        <button disabled={busy} onClick={() => run(async () => download(await makeArchive(id), 'stop-motion-project.zip'))}>
          Download project ZIP
        </button>
        <label>
          Restore project ZIP
          <input aria-label="Restore project ZIP" type="file" accept=".zip" disabled={busy} onChange={(e) => run(async () => onRestored(await restoreArchive(e.target.files[0])))} />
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
                onRestored(await restoreArchive(await response.blob()));
              })
            }
          >
            {item.title} · {item.created}
          </button>
        ))}
      </div>
      <p className={style.status} role="status">
        {status}
      </p>
      <button disabled={busy} onClick={onClose}>
        Back to animation
      </button>
    </div>
  );
}
