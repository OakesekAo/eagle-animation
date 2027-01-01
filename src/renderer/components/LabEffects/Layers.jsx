import { loadImage } from '@core/labEffects';
import { imageLayers } from '@core/labLayers';
import { useState } from 'react';

import * as style from './style.module.css';

export default function Layers({ composition, source, change, busy, run, readFile }) {
  const [selected, select] = useState(null);
  const [history, setHistory] = useState({ past: [], future: [] });
  const layers = imageLayers(composition);
  const layer = layers.find((item) => item.id === selected);
  const save = (next) => {
    setHistory((old) => ({ past: [...old.past, composition], future: [] }));
    change('composition', { version: 2, layers: next });
  };
  const undo = () => {
    change('composition', history.past.at(-1));
    setHistory({ past: history.past.slice(0, -1), future: [composition, ...history.future] });
  };
  const redo = () => {
    change('composition', history.future[0]);
    setHistory({ past: [...history.past, composition], future: history.future.slice(1) });
  };
  const edit = (name, value) => save(layers.map((item) => (item.id === selected ? { ...item, [name]: value } : item)));
  const stack = [...layers.filter((item) => item.position === 'underlay'), { id: 'subject' }, ...layers.filter((item) => item.position === 'overlay')];
  const index = stack.findIndex((item) => item.id === selected);
  const move = (offset) => {
    const next = [...stack];
    [next[index], next[index + offset]] = [next[index + offset], next[index]];
    const subject = next.findIndex((item) => item.id === 'subject');
    save(next.flatMap((item, i) => (item.id === 'subject' ? [] : [{ ...item, position: i < subject ? 'underlay' : 'overlay' }])));
  };
  const add = async (file, position) => {
    const asset = await readFile(file);
    if (!asset) return;
    const [image, original] = await Promise.all([loadImage(asset), loadImage(source)]);
    const scale = Math.min(original.naturalWidth / image.naturalWidth, original.naturalHeight / image.naturalHeight) * 0.5;
    const id = crypto.randomUUID();
    save([
      ...layers,
      {
        id,
        name: file.name,
        asset,
        position,
        visible: true,
        locked: false,
        x: 0.5,
        y: 0.5,
        width: (image.naturalWidth * scale) / original.naturalWidth,
        height: (image.naturalHeight * scale) / original.naturalHeight,
        rotation: 0,
        flipX: false,
        flipY: false,
        opacity: 1,
      },
    ]);
    select(id);
  };
  return (
    <section aria-label="Image layers">
      <h3>Image layers</h3>
      <p>
        Layers are listed from front to back around the captured subject. Select a layer to edit its own placement and opacity. Apply saves the stack to the frame. Undo layer edit restores edits here;
        use timeline undo after applying.
      </p>
      <div className={style.controls}>
        {['underlay', 'overlay'].map((position) => (
          <label key={position}>
            {position === 'underlay' ? 'Underlay image' : 'Overlay image'}
            <input
              aria-label={position === 'underlay' ? 'Underlay image' : 'Overlay image'}
              type="file"
              accept="image/*"
              disabled={busy || !source}
              onChange={(event) => run(() => add(event.target.files[0], position))}
            />
          </label>
        ))}
      </div>
      <ol aria-label="Layer stack">
        {['overlay', 'subject', 'underlay'].map((position) =>
          position === 'subject' ? (
            <li key="subject">Captured subject</li>
          ) : (
            layers
              .filter((item) => item.position === position)
              .reverse()
              .map((item) => (
                <li key={item.id}>
                  <button aria-label={`Select ${item.name}`} aria-pressed={selected === item.id} onClick={() => select(item.id)}>
                    {item.name} · {position} · {item.visible === false ? 'hidden' : 'visible'} · {item.locked ? 'locked' : 'unlocked'}
                  </button>
                </li>
              ))
          )
        )}
      </ol>
      <div className={style.controls}>
        <button disabled={busy || !history.past.length} onClick={undo}>
          Undo layer edit
        </button>
        <button disabled={busy || !history.future.length} onClick={redo}>
          Redo layer edit
        </button>
      </div>
      {layer && (
        <div className={style.controls}>
          <label>
            Replace layer image
            <input
              aria-label="Replace layer image"
              type="file"
              accept="image/*"
              disabled={busy || layer.locked}
              onChange={(event) =>
                run(async () => {
                  const asset = await readFile(event.target.files[0]);
                  if (!asset) return;
                  await loadImage(asset);
                  edit('asset', asset);
                })
              }
            />
          </label>
          <label>
            <input aria-label="Layer visible" type="checkbox" checked={layer.visible !== false} disabled={busy} onChange={(event) => edit('visible', event.target.checked)} />
            Visible
          </label>
          <label>
            <input aria-label="Layer locked" type="checkbox" checked={layer.locked} disabled={busy} onChange={(event) => edit('locked', event.target.checked)} />
            Locked
          </label>
          <button disabled={busy || layer.locked || index === stack.length - 1} onClick={() => move(1)}>
            Move layer forward
          </button>
          <button disabled={busy || layer.locked || index === 0} onClick={() => move(-1)}>
            Move layer backward
          </button>
          <button disabled={busy || layer.locked} onClick={() => save(layers.filter((item) => item.id !== selected))}>
            Delete layer
          </button>
          {[
            ['Horizontal position', 'x', 0, 1, 0.01],
            ['Vertical position', 'y', 0, 1, 0.01],
            ['Width', 'width', 0.01, 2, 0.01],
            ['Height', 'height', 0.01, 2, 0.01],
            ['Rotation', 'rotation', -180, 180, 1],
            ['Opacity', 'opacity', 0, 1, 0.05],
          ].map(([label, key, min, max, step]) => (
            <label key={key}>
              {label}: {layer[key]}
              <input
                aria-label={`Layer ${label.toLowerCase()}`}
                type="range"
                min={min}
                max={max}
                step={step}
                value={layer[key]}
                disabled={busy || layer.locked}
                onChange={(event) => edit(key, Number(event.target.value))}
              />
            </label>
          ))}
          <label>
            <input aria-label="Flip layer horizontally" type="checkbox" checked={layer.flipX} disabled={busy || layer.locked} onChange={(event) => edit('flipX', event.target.checked)} />
            Flip horizontally
          </label>
          <label>
            <input aria-label="Flip layer vertically" type="checkbox" checked={layer.flipY} disabled={busy || layer.locked} onChange={(event) => edit('flipY', event.target.checked)} />
            Flip vertically
          </label>
        </div>
      )}
    </section>
  );
}
