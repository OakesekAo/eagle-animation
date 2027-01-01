// Scoped objects use stable frame identities; ranges freeze membership at Apply.
import { imageLayers } from './labLayers';

export const resolvedSettings = (scene, picture) => {
  const settings = structuredClone(picture.labEffects || scene.labEffects || {});
  const local = imageLayers(settings.composition).filter((layer) => !layer.scope || layer.scope === 'frame');
  const scoped = (scene.scopedLayers || []).flatMap((layer) => {
    if (layer.scope === 'range' && !layer.frameIds.includes(picture.id)) return [];
    const override = picture.labLayerOverrides?.[layer.id];
    return override === null ? [] : [{ ...layer, ...override, scope: layer.scope, rangeStart: layer.rangeStart, rangeEnd: layer.rangeEnd, frameIds: layer.frameIds }];
  });
  if (scene.scopedLayers?.length) settings.composition = { version: 2, layers: [...local, ...scoped].sort((a, b) => (a.stackOrder ?? 0) - (b.stackOrder ?? 0)) };
  return settings;
};

export const applyScopedSettings = (scene, frame, settings, all) => {
  const next = structuredClone(scene);
  const current = next.pictures.find((picture) => picture.id === frame.id);
  if (!next.scopedLayers?.length && !imageLayers(settings.composition).some((layer) => layer.scope && layer.scope !== 'frame')) {
    for (const picture of next.pictures) {
      if (picture.id === frame.id || all) picture.labEffects = structuredClone(settings);
    }
    return next;
  }
  const previous = imageLayers(resolvedSettings(scene, frame).composition);
  const layers = imageLayers(settings.composition).map((layer, stackOrder) => ({ ...layer, stackOrder }));
  const definitions = new Map((next.scopedLayers || []).map((layer) => [layer.id, layer]));
  current.labLayerOverrides ||= {};
  for (const id of settings.composition?.removedScoped || []) definitions.delete(id);
  for (const old of previous.filter((layer) => layer.scope && layer.scope !== 'frame')) {
    if (!layers.some((layer) => layer.id === old.id)) current.labLayerOverrides[old.id] = null;
  }
  for (const layer of layers) {
    const saved = structuredClone(layer);
    delete saved.editDefault;
    delete saved.resetOverride;
    const old = definitions.get(layer.id);
    if (!saved.scope || saved.scope === 'frame') {
      if (old && layer.editDefault) definitions.delete(layer.id);
      else if (old) {
        current.labLayerOverrides[layer.id] = null;
        layer.id = crypto.randomUUID();
      }
      continue;
    }
    if (old && old.scope !== layer.scope && !layer.editDefault) throw new Error('Select Edit scoped default to change a shared scope.');
    if (!old || layer.editDefault) {
      if (saved.scope === 'range') {
        if (old?.scope === 'range' && saved.rangeStart === old.rangeStart && saved.rangeEnd === old.rangeEnd) {
          saved.frameIds = structuredClone(old.frameIds);
        } else {
          const frames = next.pictures.filter((picture) => !picture.deleted);
          const start = frames.findIndex((picture) => picture.id === saved.rangeStart);
          const end = frames.findIndex((picture) => picture.id === saved.rangeEnd);
          if (start < 0 || end < start) throw new Error('Choose a range start at or before its end.');
          saved.frameIds = frames.slice(start, end + 1).map((picture) => picture.id);
        }
      }
      definitions.set(layer.id, saved);
      delete current.labLayerOverrides[layer.id];
    } else if (layer.resetOverride) {
      delete current.labLayerOverrides[layer.id];
    } else {
      const before = previous.find((item) => item.id === layer.id);
      if (
        Object.keys(saved).some((key) => key !== 'stackOrder' && JSON.stringify(saved[key]) !== JSON.stringify(before?.[key])) ||
        saved.stackOrder !== (before?.stackOrder ?? previous.indexOf(before))
      ) {
        const override = { ...saved };
        for (const key of ['scope', 'rangeStart', 'rangeEnd', 'frameIds']) delete override[key];
        current.labLayerOverrides[layer.id] = override;
      }
    }
  }
  next.scopedLayers = [...definitions.values()];
  const localSettings = {
    ...settings,
    composition: {
      version: 2,
      layers: layers
        .filter((layer) => !layer.scope || layer.scope === 'frame')
        .map((layer) => {
          const saved = { ...layer };
          delete saved.editDefault;
          delete saved.resetOverride;
          return saved;
        }),
    },
  };
  for (const picture of next.pictures) {
    if (picture.id === frame.id || all) picture.labEffects = structuredClone(localSettings);
  }
  return next;
};
