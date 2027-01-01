// Household trial extension. Composite pixels once, then use Eagle's normal
// timeline and exporters so preview and exported frames share the same result.
import { imageLayers } from './labLayers';

export const loadImage = async (src) => {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
};

export const canvasBlob = (canvas) =>
  new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not encode image'))), 'image/png');
  });

export const renderEffects = async (source, settings, mask = null, onMissing = null) => {
  const image = await loadImage(source);
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const drawLayers = async (position) => {
    for (const layer of imageLayers(settings.composition).filter((item) => item.position === position && item.visible !== false)) {
      let asset;
      try {
        if (!layer.asset) throw new Error('Missing asset');
        asset = await loadImage(layer.asset);
      } catch {
        const message = `Missing image: ${layer.name}. Replace, hide or delete this layer.`;
        if (!onMissing) throw new Error(message);
        onMissing(message);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = layer.opacity;
      ctx.translate(canvas.width * layer.x, canvas.height * layer.y);
      ctx.rotate((layer.rotation * Math.PI) / 180);
      ctx.scale(layer.flipX ? -1 : 1, layer.flipY ? -1 : 1);
      const width = canvas.width * layer.width;
      const height = canvas.height * layer.height;
      ctx.drawImage(asset, -width / 2, -height / 2, width, height);
      ctx.restore();
    }
  };
  ctx.drawImage(image, 0, 0);
  if (settings.keyEnabled) {
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const hex = settings.keyColor || '#00ff00';
    const key = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    // Chroma distance ignores luminance, retaining dark/bright variations of
    // the backdrop. Softness creates a gradual edge rather than a hard cut.
    const chroma = (r, g, b) => [b - (r * 0.299 + g * 0.587 + b * 0.114), r - (r * 0.299 + g * 0.587 + b * 0.114)];
    const target = chroma(...key);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const c = chroma(pixels.data[i], pixels.data[i + 1], pixels.data[i + 2]);
      const distance = Math.hypot(c[0] - target[0], c[1] - target[1]);
      const alpha = Math.min(1, Math.max(0, (distance - Number(settings.tolerance)) / Math.max(1, Number(settings.softness))));
      pixels.data[i + 3] = Math.round(pixels.data[i + 3] * alpha);
    }
    ctx.putImageData(pixels, 0, 0);
  }
  if (mask) {
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(await loadImage(mask), 0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'source-over';
  }
  // Capture the keyed/masked subject before drawing underneath it.
  const subject = await createImageBitmap(canvas);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = settings.backgroundColor || '#202030';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (settings.background) {
    const background = await loadImage(settings.background);
    let width = canvas.width;
    let height = canvas.height;
    if (settings.backgroundSizing === 'fit' || settings.backgroundSizing === 'fill') {
      const scale = (settings.backgroundSizing === 'fit' ? Math.min : Math.max)(canvas.width / background.naturalWidth, canvas.height / background.naturalHeight);
      width = background.naturalWidth * scale;
      height = background.naturalHeight * scale;
    }
    const zoom = Math.min(4, Math.max(0.1, Number(settings.backgroundZoom) || 1));
    width *= zoom;
    height *= zoom;
    const x = Math.min(1, Math.max(0, Number(settings.backgroundX ?? 0.5)));
    const y = Math.min(1, Math.max(0, Number(settings.backgroundY ?? 0.5)));
    ctx.drawImage(background, (canvas.width - width) * x, (canvas.height - height) * y, width, height);
  }
  try {
    await drawLayers('underlay');
    ctx.drawImage(subject, 0, 0);
  } finally {
    subject.close();
  }
  if (settings.overlay) {
    ctx.globalAlpha = Number(settings.overlayOpacity ?? 1);
    ctx.drawImage(await loadImage(settings.overlay), 0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = 1;
  }
  await drawLayers('overlay');
  return canvas;
};
