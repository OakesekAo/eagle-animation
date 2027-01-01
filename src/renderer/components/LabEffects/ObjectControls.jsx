import { loadImage } from '@core/labEffects';
import { imageLayers } from '@core/labLayers';
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import * as style from './style.module.css';

const rounded = (value) => Math.round(value * 10000) / 10000;
const rotate = (x, y, angle) => [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle)];
const corners = [
  ['top left', -1, -1],
  ['top right', 1, -1],
  ['bottom left', -1, 1],
  ['bottom right', 1, 1],
];

export default function ObjectControls({ source, composition, selected, select, change, commit, busy, snap }) {
  const [size, setSize] = useState([640, 480]);
  const [displayWidth, setDisplayWidth] = useState(640);
  const overlay = useRef(null);
  const gesture = useRef(null);
  const latest = useRef(composition);
  latest.current = composition;
  const [guides, setGuides] = useState([]);
  const layers = imageLayers(composition);
  const layer = layers.find((item) => item.id === selected && item.visible !== false);
  const [width, height] = size;
  const handleSize = (28 * width) / displayWidth;
  const cancel = () => {
    if (!gesture.current) return;
    change('composition', gesture.current.composition);
    gesture.current = null;
    setGuides([]);
  };
  useEffect(() => {
    let active = true;
    loadImage(source)
      .then((image) => {
        if (active) setSize([image.naturalWidth, image.naturalHeight]);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [source]);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setDisplayWidth(entry.contentRect.width || 640));
    observer.observe(overlay.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const escape = (event) => {
      if (event.key === 'Escape' && gesture.current) {
        event.preventDefault();
        cancel();
      }
    };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  });
  useEffect(
    () => () => {
      if (gesture.current) change('composition', gesture.current.composition);
    },
    []
  );
  const point = (event) => {
    const rect = overlay.current.getBoundingClientRect();
    return [((event.clientX - rect.left) * width) / rect.width, ((event.clientY - rect.top) * height) / rect.height];
  };
  const position = (item, sx, sy, extra = 0) => {
    const [dx, dy] = rotate((sx * item.width * width) / 2, sy * ((item.height * height) / 2 + extra), (item.rotation * Math.PI) / 180);
    return [item.x * width + dx, item.y * height + dy];
  };
  const handles = layer ? [...corners.map(([, sx, sy]) => position(layer, sx, sy)), position(layer, 0, -1, handleSize * 1.5)] : [];
  const inset = handleSize / 2 + (2 * width) / displayWidth;
  const handleBounds = [0, 1].map((axis) => [Math.min(...handles.map((p) => p[axis])), Math.max(...handles.map((p) => p[axis]))]);
  const handleScale = Math.min(1, (width - inset * 2) / (handleBounds[0][1] - handleBounds[0][0]), (height - inset * 2) / (handleBounds[1][1] - handleBounds[1][0]));
  let targets = handles.map((point) =>
    point.map((value, axis) => {
      const [min, max] = handleBounds[axis];
      const dimension = axis === 0 ? width : height;
      const origin = Math.max(inset, Math.min(min, dimension - inset - (max - min) * handleScale));
      return origin + (value - min) * handleScale;
    })
  );
  const crowded = targets.some((target, index) =>
    targets.slice(index + 1).some((other) => Math.abs(target[0] - other[0]) < handleSize + (2 * width) / displayWidth && Math.abs(target[1] - other[1]) < handleSize + (2 * width) / displayWidth)
  );
  if (layer && crowded) {
    // Fan out small or narrow selections; leader lines retain the true corners.
    const cx = Math.max(inset + handleSize, Math.min(layer.x * width, width - inset - handleSize));
    const cy = Math.max(inset + handleSize * 2.5, Math.min(layer.y * height, height - inset - handleSize));
    targets = [...corners.map(([, sx, sy]) => [cx + sx * handleSize, cy + sy * handleSize]), [cx, cy - handleSize * 2.5]];
  }
  if (layer && height < handleSize * 4.5 + (4 * width) / displayWidth) {
    const gap = Math.min(handleSize * 1.5, (width - inset * 2) / 4);
    const cx = Math.max(inset + gap * 2, Math.min(layer.x * width, width - inset - gap * 2));
    targets = handles.map((_, index) => [cx + (index - 2) * gap, height / 2]);
  }
  const start = (event) => {
    if (!event.isPrimary || event.button !== 0 || busy || gesture.current) return;
    // Commit a focused numeric draft before taking the gesture snapshot.
    flushSync(() => document.activeElement?.blur());
    const initial = latest.current;
    const initialLayers = imageLayers(initial);
    const p = point(event);
    const action = event.target.dataset.action || 'move';
    const order = ['overlay', 'underlay'].flatMap((position) => initialLayers.filter((item) => item.position === position).reverse());
    const hit =
      action === 'move'
        ? order.find((item) => {
            if (item.visible === false || item.opacity <= 0) return false;
            const [x, y] = rotate(p[0] - item.x * width, p[1] - item.y * height, (-item.rotation * Math.PI) / 180);
            return Math.abs(x) <= (item.width * width) / 2 && Math.abs(y) <= (item.height * height) / 2;
          })
        : initialLayers.find((item) => item.id === selected);
    select(hit?.id || null);
    if (!hit || hit.locked) return;
    event.preventDefault();
    overlay.current.setPointerCapture(event.pointerId);
    gesture.current = { composition: initial, layer: hit, point: p, action, sx: Number(event.target.dataset.sx), sy: Number(event.target.dataset.sy), pointerId: event.pointerId, changed: false };
  };
  const drag = (event) => {
    const current = gesture.current;
    if (!current || event.pointerId !== current.pointerId) return;
    const p = point(event);
    const item = current.layer;
    const angle = (item.rotation * Math.PI) / 180;
    const dx = p[0] - current.point[0];
    const dy = p[1] - current.point[1];
    let transform;
    if (current.action === 'rotate') {
      const startAngle = Math.atan2(current.point[1] - item.y * height, current.point[0] - item.x * width);
      const nextAngle = Math.atan2(p[1] - item.y * height, p[0] - item.x * width);
      let rotation = ((item.rotation + ((nextAngle - startAngle) * 180) / Math.PI + 540) % 360) - 180;
      if (snap && Math.abs(rotation - Math.round(rotation / 15) * 15) <= 3) rotation = Math.round(rotation / 15) * 15;
      transform = { rotation: rounded(rotation) };
    } else if (current.action === 'resize') {
      const [localX, localY] = rotate(dx, dy, -angle);
      const nextWidth = Math.max(0.01, Math.min(2, item.width + (localX * current.sx) / width));
      const nextHeight = Math.max(0.01, Math.min(2, item.height + (localY * current.sy) / height));
      const [shiftX, shiftY] = rotate(((nextWidth - item.width) * width * current.sx) / 2, ((nextHeight - item.height) * height * current.sy) / 2, angle);
      transform = { width: rounded(nextWidth), height: rounded(nextHeight), x: rounded(item.x + shiftX / width), y: rounded(item.y + shiftY / height) };
    } else {
      transform = { x: rounded(item.x + dx / width), y: rounded(item.y + dy / height) };
      const nextGuides = [];
      if (snap) {
        const bounds = (object) => {
          const radians = (object.rotation * Math.PI) / 180;
          return [
            Math.abs((Math.cos(radians) * object.width * width) / 2) + Math.abs((Math.sin(radians) * object.height * height) / 2),
            Math.abs((Math.sin(radians) * object.width * width) / 2) + Math.abs((Math.cos(radians) * object.height * height) / 2),
          ];
        };
        const extent = bounds(item);
        ['x', 'y'].forEach((key, axis) => {
          const dimension = axis === 0 ? width : height;
          const targets = [0, dimension / 2, dimension];
          layers
            .filter((other) => other.id !== item.id && other.visible !== false)
            .forEach((other) => {
              const edge = bounds(other)[axis];
              targets.push(other[key] * dimension - edge, other[key] * dimension, other[key] * dimension + edge);
            });
          let nearest = (6 * width) / displayWidth;
          let correction = 0;
          let guide;
          for (const anchor of [-extent[axis], 0, extent[axis]])
            for (const target of targets) {
              const distance = target - (transform[key] * dimension + anchor);
              if (Math.abs(distance) < nearest) {
                nearest = Math.abs(distance);
                correction = distance;
                guide = target;
              }
            }
          if (guide !== undefined) {
            transform[key] = rounded(transform[key] + correction / dimension);
            nextGuides[axis] = guide;
          }
        });
      }
      setGuides(nextGuides);
    }
    current.changed = Object.entries(transform).some(([key, value]) => value !== item[key]);
    change('composition', {
      ...current.composition,
      version: 2,
      layers: imageLayers(current.composition).map((candidate) =>
        candidate.id === item.id ? { ...candidate, ...transform, resetOverride: current.changed ? false : candidate.resetOverride } : candidate
      ),
    });
  };
  const finish = (event) => {
    const current = gesture.current;
    if (!current || event.pointerId !== current.pointerId) return;
    gesture.current = null;
    setGuides([]);
    if (current.changed) commit(current.composition);
    if (overlay.current.hasPointerCapture(event.pointerId)) overlay.current.releasePointerCapture(event.pointerId);
  };
  return (
    <svg
      ref={overlay}
      aria-label="Object controls"
      className={style.objectControls}
      viewBox={`0 0 ${width} ${height}`}
      onPointerDown={start}
      onPointerMove={drag}
      onPointerUp={finish}
      onPointerCancel={cancel}
      onLostPointerCapture={cancel}
    >
      {guides[0] !== undefined && <rect aria-label="Vertical alignment guide" className={style.guide} x={guides[0]} y="0" width={(width / displayWidth) * 2} height={height} />}
      {guides[1] !== undefined && <rect aria-label="Horizontal alignment guide" className={style.guide} x="0" y={guides[1]} width={width} height={(width / displayWidth) * 2} />}
      {layer && (
        <g>
          <polygon
            className={style.selection}
            points={corners
              .filter((_, index) => index !== 2)
              .concat([corners[2]])
              .map(([, sx, sy]) => position(layer, sx, sy).join(','))
              .join(' ')}
          />
          {!layer.locked && (
            <>
              {corners.map(([name, sx, sy], index) => {
                const [x, y] = targets[index];
                const [cornerX, cornerY] = position(layer, sx, sy);
                return (
                  <g key={name}>
                    <line className={style.selection} x1={cornerX} y1={cornerY} x2={x} y2={y} />
                    <rect
                      role="button"
                      aria-label={`Resize ${name}`}
                      data-action="resize"
                      data-sx={sx}
                      data-sy={sy}
                      className={style.handle}
                      x={x - handleSize / 2}
                      y={y - handleSize / 2}
                      width={handleSize}
                      height={handleSize}
                    />
                  </g>
                );
              })}
              <line className={style.selection} x1={position(layer, 0, -1)[0]} y1={position(layer, 0, -1)[1]} x2={targets[4][0]} y2={targets[4][1]} />
              <circle role="button" aria-label="Rotate object" data-action="rotate" className={style.handle} cx={targets[4][0]} cy={targets[4][1]} r={handleSize / 2} />
            </>
          )}
        </g>
      )}
    </svg>
  );
}
