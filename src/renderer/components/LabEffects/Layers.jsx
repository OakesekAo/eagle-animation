import { loadImage } from '@core/labEffects';
import { imageLayers } from '@core/labLayers';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

import NumericValue from './NumericValue';
import ObjectControls from './ObjectControls';

import * as style from './style.module.css';

export default function Layers({
  composition,
  source,
  change,
  busy,
  run,
  readFile,
  frames,
  frameId,
  scopedLayers,
  children,
  sidebarHost,
  inspectorHost,
  stageHost,
  toolsHost,
  activeTab,
  onToolChange,
}) {
  const [selected, select] = useState(null);
  const [arrange, setArrange] = useState(false);
  const [snap, setSnap] = useState(true);
  useEffect(() => {
    if (activeTab === 'mask') setArrange(false);
    else if (activeTab === 'layers') setArrange(true);
  }, [activeTab]);
  const [history, setHistory] = useState({ past: [], future: [] });
  const layers = imageLayers(composition);
  const layer = layers.find((item) => item.id === selected);
  const save = (next, removedScoped = composition?.removedScoped || []) => {
    setHistory((old) => ({ past: [...old.past, composition], future: [] }));
    change('composition', { ...composition, version: 2, layers: next, removedScoped });
  };
  const undo = () => {
    change('composition', history.past.at(-1));
    setHistory({ past: history.past.slice(0, -1), future: [composition, ...history.future] });
  };
  const redo = () => {
    change('composition', history.future[0]);
    setHistory({ past: [...history.past, composition], future: history.future.slice(1) });
  };
  const edit = (name, value) => save(layers.map((item) => (item.id === selected ? { ...item, resetOverride: false, [name]: value } : item)));
  const stack = [...layers.filter((item) => item.position === 'underlay'), { id: 'subject' }, ...layers.filter((item) => item.position === 'overlay')];
  const index = stack.findIndex((item) => item.id === selected);
  const move = (offset) => {
    const next = [...stack];
    [next[index], next[index + offset]] = [next[index + offset], next[index]];
    const subject = next.findIndex((item) => item.id === 'subject');
    save(next.flatMap((item, i) => (item.id === 'subject' ? [] : [{ ...item, resetOverride: item.id === selected ? false : item.resetOverride, position: i < subject ? 'underlay' : 'overlay' }])));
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
    setArrange(true);
    onToolChange?.('layers');
  };
  const into = (content, host) => (host ? createPortal(content, host) : null);
  return (
    <>
      {into(
        <section aria-label="Image layers">
          <h3>Layers</h3>
          <details>
            <summary>About layers</summary>
            <p>
              Layers are listed from front to back around the captured subject. Select a layer to edit its own placement and opacity. Apply saves frame-local layers and overrides. Scene layers
              continue onto new captures and imports. Changing a scoped layer to Frame makes a local copy here and hides its scoped instance on this frame; other frames retain the object. With Edit
              scoped default selected, changing scope or deleting changes the shared object instead. Frame overrides replace the whole object until Reset frame override is applied. Undo layer edit
              restores edits here; use timeline undo after applying.
            </p>
          </details>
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
          {(scopedLayers || [])
            .filter((item) => (item.scope === 'scene' || item.frameIds.includes(frameId)) && !layers.some((layer) => layer.id === item.id && layer.scope === item.scope))
            .map((item) => (
              <button key={item.id} disabled={busy} onClick={() => save([...layers.filter((layer) => layer.id !== item.id), { ...item, resetOverride: true }])}>
                Restore {item.name} on this frame
              </button>
            ))}
          <ol aria-label="Layer stack">
            {['overlay', 'subject', 'underlay'].map((position) =>
              position === 'subject' ? (
                <li key="subject">
                  <button
                    aria-pressed={!layer}
                    onClick={() => {
                      select(null);
                      onToolChange?.('layers');
                    }}
                  >
                    Captured subject
                  </button>
                </li>
              ) : (
                layers
                  .filter((item) => item.position === position)
                  .reverse()
                  .map((item) => (
                    <li key={item.id}>
                      <button
                        aria-label={`Select ${item.name}`}
                        aria-pressed={selected === item.id}
                        onClick={() => {
                          select(item.id);
                          setArrange(true);
                          onToolChange?.('layers');
                        }}
                      >
                        {item.name} · {position} · {item.visible === false ? 'hidden' : 'visible'} · {item.locked ? 'locked' : 'unlocked'}
                      </button>
                    </li>
                  ))
              )
            )}
          </ol>
        </section>,
        sidebarHost
      )}
      {into(
        <section aria-label="Selected layer properties">
          <h3>{layer ? layer.name : 'Captured subject'}</h3>
          <p>
            {layer
              ? `${layer.visible === false ? 'Hidden' : 'Visible'} · ${layer.locked ? 'Locked' : 'Unlocked'}`
              : 'Choose an image layer on the left, or edit the subject with Green screen and Mask.'}
          </p>
          {layer && (
            <div className={style.controls}>
              <label>
                Layer scope
                <select
                  aria-label="Layer scope"
                  value={layer.scope || 'frame'}
                  disabled={busy || layer.locked}
                  onChange={(event) => save(layers.map((item) => (item.id === selected ? { ...item, scope: event.target.value, rangeStart: frameId, rangeEnd: frameId } : item)))}
                >
                  <option value="frame">Frame</option>
                  <option value="range" disabled={scopedLayers?.some((item) => item.id === layer.id && item.scope !== 'range') && !layer.editDefault}>
                    Frame range
                  </option>
                  <option value="scene" disabled={scopedLayers?.some((item) => item.id === layer.id && item.scope !== 'scene') && !layer.editDefault}>
                    Scene
                  </option>
                </select>
              </label>
              {layer.scope === 'range' && (
                <>
                  {['Start', 'End'].map((label) => (
                    <label key={label}>
                      Range {label.toLowerCase()}
                      <select
                        aria-label={`Range ${label.toLowerCase()}`}
                        value={layer[`range${label}`] || frameId}
                        disabled={busy || layer.locked || (scopedLayers?.some((item) => item.id === layer.id) && !layer.editDefault)}
                        onChange={(event) => edit(`range${label}`, event.target.value)}
                      >
                        {layer[`range${label}`] && !frames.some((picture) => picture.id === layer[`range${label}`]) && (
                          <option value={layer[`range${label}`]}>Deleted boundary frame (membership retained)</option>
                        )}
                        {frames.map((picture, i) => (
                          <option key={picture.id} value={picture.id}>
                            Frame {i + 1}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                  <p>
                    Inclusive endpoints select fixed frame identities when the scope is applied. Inserted frames do not join; reordered members keep the object, deleted members disappear, and holds
                    keep the same composition. To redefine membership, select Edit scoped default and apply new endpoints.
                  </p>
                </>
              )}
              {layer.scope && layer.scope !== 'frame' && (
                <label>
                  <input
                    aria-label="Edit scoped default"
                    type="checkbox"
                    checked={!!layer.editDefault}
                    disabled={busy || layer.locked}
                    onChange={(event) => edit('editDefault', event.target.checked)}
                  />
                  Edit scoped default (otherwise changes override the entire object on this frame only)
                </label>
              )}
              {scopedLayers?.some((item) => item.id === layer.id) && (
                <button
                  disabled={busy || layer.locked}
                  onClick={() => save(layers.map((item) => (item.id === selected ? { ...scopedLayers.find((definition) => definition.id === selected), resetOverride: true } : item)))}
                >
                  Reset frame override
                </button>
              )}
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
              <button
                disabled={busy || layer.locked}
                onClick={() =>
                  save(
                    layers.filter((item) => item.id !== selected),
                    layer.editDefault ? [...(composition?.removedScoped || []), selected] : composition?.removedScoped
                  )
                }
              >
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
                  {label}: {Number(layer[key]).toFixed(key === 'rotation' ? 0 : 3)}
                  <input
                    aria-label={`Layer ${label.toLowerCase()}`}
                    type="range"
                    min={Math.min(min, layer[key])}
                    max={Math.max(max, layer[key])}
                    step={step}
                    value={layer[key]}
                    disabled={busy || layer.locked}
                    onChange={(event) => edit(key, Number(event.target.value))}
                  />
                  <NumericValue
                    key={`${selected}-${key}`}
                    label={`Layer ${label.toLowerCase()} value`}
                    min={key === 'x' || key === 'y' ? undefined : min}
                    max={key === 'x' || key === 'y' ? undefined : max}
                    step={step}
                    value={layer[key]}
                    disabled={busy || layer.locked}
                    onCommit={(value) => edit(key, value)}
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
        </section>,
        inspectorHost
      )}
      {into(
        <div className={style.tools} aria-label="Canvas tools">
          <div className={style.controls}>
            <button aria-label="Undo layer edit" disabled={busy || !history.past.length} onClick={undo}>
              Undo
            </button>
            <button aria-label="Redo layer edit" disabled={busy || !history.future.length} onClick={redo}>
              Redo
            </button>
          </div>
          <strong>
            {activeTab === 'key'
              ? 'Green screen · Captured subject'
              : activeTab === 'background'
                ? 'Background / legacy overlay'
                : activeTab === 'files'
                  ? 'Project files'
                  : `${arrange ? 'Arrange' : 'Mask'} · ${arrange ? layer?.name || 'Captured subject' : 'Captured subject'}`}
          </strong>
          <button
            aria-label="Arrange objects"
            aria-pressed={arrange && activeTab === 'layers'}
            onClick={() => {
              setArrange(true);
              onToolChange?.('layers');
            }}
          >
            Arrange
          </button>
          <button
            aria-label="Paint manual mask"
            aria-pressed={!arrange && activeTab === 'mask'}
            onClick={() => {
              setArrange(false);
              onToolChange?.('mask');
            }}
          >
            Mask
          </button>
          <label>
            <input aria-label="Snap to guides" type="checkbox" checked={snap} onChange={(event) => setSnap(event.target.checked)} />
            Snap
          </label>
          <details>
            <summary aria-label="Canvas help">Help</summary>
            <p>
              Arrange: drag an object, drag a corner to resize, or use the round rotation handle. Snapping aligns centres and edges within 6 screen pixels; rotation snaps near 15° steps. Escape
              cancels a gesture. Paint mode edits only the frame mask. Numeric fields give precise alternatives.
            </p>
          </details>
        </div>,
        toolsHost
      )}
      {into(
        <div className={style.previewContainer}>
          {children}
          {arrange && activeTab === 'layers' && (
            <ObjectControls
              source={source}
              composition={composition}
              selected={selected}
              select={select}
              change={change}
              busy={busy}
              snap={snap}
              commit={(previous) => setHistory((old) => ({ past: [...old.past, previous], future: [] }))}
            />
          )}
        </div>,
        stageHost
      )}
    </>
  );
}
