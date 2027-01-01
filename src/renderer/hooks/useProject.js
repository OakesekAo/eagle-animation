import { DEFAULT_FPS, MAX_FRAME_DUPLICATION } from '@config-web';
import { mimeTypeToExtension } from '@core/frameTypes';
import { canvasBlob, renderEffects } from '@core/labEffects';
import { imageLayers } from '@core/labLayers';
import { resolvedSettings } from '@core/labScopes';
import { useCallback, useEffect, useState } from 'react';
import { v4 } from 'uuid';

import { useHistory } from './useHistory';

function cleanProjectData(data) {
  const d = structuredClone(data);
  delete d._path;
  delete d._file;
  for (const scene of d.project.scenes) {
    for (const picture of scene.pictures) {
      delete picture.link;
      delete picture.metaLink;
      if (picture.labOriginal) {
        delete picture.labOriginal.link;
        delete picture.labOriginal.metaLink;
      }
      for (const layer of ['background', 'foreground', 'transparent']) {
        if (picture.masking?.[layer]) {
          delete picture.masking[layer].link;
          delete picture.masking[layer].metaLink;
        }
      }
    }
  }
  return d;
}

function getFingerprint(data) {
  if (!data?.project) return null;
  const d = cleanProjectData(data);
  return JSON.stringify({ title: d.project.title, scenes: d.project.scenes });
}

function useProject(options) {
  const projectId = options?.id || null;
  const [projectData, setProjectData] = useState(null);

  const { push: pushHistory, undo: historyUndo, redo: historyRedo, canUndo, canRedo } = useHistory({ key: projectId, serialize: getFingerprint });

  // Initial load
  useEffect(() => {
    window.EA('GET_PROJECT', { project_id: projectId }).then((data) => {
      setProjectData(data);
    });
  }, [projectId]);

  // Push to history on every real projectData change
  useEffect(() => {
    if (!projectData) return;
    pushHistory(projectData);
  }, [projectData, pushHistory]);

  // Auto save
  useEffect(() => {
    if (!projectData) return;
    window.EA('SAVE_PROJECT', { project_id: projectId, data: cleanProjectData(projectData) });
  }, [projectData, projectId]);

  const actionSetSoundtrack = useCallback((trackId, soundtrack) => {
    setProjectData((old) => {
      const next = structuredClone(old);
      next.project.scenes[Number(trackId)].soundtrack = soundtrack;
      return next;
    });
  }, []);

  // Action change FPS
  const actionChangeFPS = useCallback(async (trackId, fps = 1) => {
    if (Number(fps) > 0) {
      const sceneId = Number(trackId);
      setProjectData((oldData) => {
        let d = structuredClone(oldData);
        if (d.project.scenes[sceneId]) {
          d.project.scenes[sceneId].framerate = Number(fps);
        }
        return d;
      });
    }
  }, []);

  // Action change ratio
  const actionChangeRatio = useCallback(async (trackId, ratio = null) => {
    const sceneId = Number(trackId);
    setProjectData((oldData) => {
      let d = structuredClone(oldData);
      if (d.project.scenes[sceneId]) {
        d.project.scenes[sceneId].ratio = ratio || null;
      }
      return d;
    });
  }, []);

  // Action unhide frame
  const actionApplyHiddenFrameStatus = useCallback(async (trackId, frameId, isHidden = false) => {
    const sceneId = Number(trackId);
    setProjectData((oldData) => {
      let d = structuredClone(oldData);
      if (d.project.scenes[sceneId]) {
        d.project.scenes[sceneId].pictures = d.project.scenes[sceneId].pictures.map((p) => (`${p.id}` !== `${frameId}` ? p : { ...p, hidden: isHidden }));
      }
      return d;
    });
  }, []);

  // Action apply duplicate frame offset
  const actionApplyDuplicateFrameOffset = useCallback(async (trackId, frameId, offset = 0) => {
    const sceneId = Number(trackId);
    setProjectData((oldData) => {
      let d = structuredClone(oldData);
      if (d.project.scenes[sceneId]) {
        d.project.scenes[sceneId].pictures = d.project.scenes[sceneId].pictures.map((p) => {
          if (`${p.id}` !== `${frameId}`) {
            return p;
          } else {
            const length = (p.length || 1) + offset || 1;
            return { ...p, length: Math.min(MAX_FRAME_DUPLICATION, Math.max(1, length)) };
          }
        });
      }
      return d;
    });
  }, []);

  // Action clone frame
  const actionCloneFrame = useCallback(async (trackId, frameId) => {
    const sceneId = Number(trackId);
    setProjectData((oldData) => {
      let d = structuredClone(oldData);
      if (d.project.scenes[sceneId]) {
        const newId = v4();
        d.project.scenes[sceneId].pictures = d.project.scenes[sceneId].pictures.reduce((acc, p) => {
          if (`${p.id}` !== `${frameId}`) {
            return [...acc, p];
          } else {
            const duplicate = { ...structuredClone(p), id: newId };
            const resolved = resolvedSettings(d.project.scenes[sceneId], p);
            if (d.project.scenes[sceneId].scopedLayers?.length) {
              duplicate.labEffects = { ...resolved, composition: { version: 2, layers: imageLayers(resolved.composition).map((layer) => ({ ...layer, id: v4(), scope: 'frame' })) } };
              duplicate.labLayerOverrides = Object.fromEntries(d.project.scenes[sceneId].scopedLayers.map((layer) => [layer.id, null]));
            }
            return [...acc, p, duplicate];
          }
        }, []);
      }
      return d;
    });
  }, []);

  // Action delete frame
  const actionDeleteFrame = useCallback(async (trackId, frameId) => {
    const sceneId = Number(trackId);
    setProjectData((oldData) => {
      let d = structuredClone(oldData);
      if (d.project.scenes[sceneId]) {
        d.project.scenes[sceneId].pictures = d.project.scenes[sceneId].pictures.map((p) => (`${p.id}` !== `${frameId}` ? p : { ...p, deleted: true }));
      }
      return d;
    });
  }, []);

  // Action rename
  const actionRename = useCallback(async (title) => {
    setProjectData((oldData) => {
      let d = structuredClone(oldData);
      d.project.title = title || '';
      return d;
    });
  }, []);

  // Action add scene (appended at the end, new index = previous scenes.length)
  const actionAddScene = useCallback(async (title, framerate = DEFAULT_FPS, ratio = null) => {
    setProjectData((oldData) => {
      let d = structuredClone(oldData);
      d.project.scenes.push({
        id: v4(),
        title: title || '',
        framerate: Number(framerate) || DEFAULT_FPS,
        ratio: ratio || null,
        pictures: [],
        deleted: false,
      });
      return d;
    });
  }, []);

  // Action rename scene
  const actionRenameScene = useCallback(async (trackId, title) => {
    const sceneId = Number(trackId);
    setProjectData((oldData) => {
      let d = structuredClone(oldData);
      if (d.project.scenes[sceneId]) {
        d.project.scenes[sceneId].title = title || '';
      }
      return d;
    });
  }, []);

  // Action delete scene (soft delete — keeps disk files & stable indices)
  const actionDeleteScene = useCallback(async (trackId) => {
    const sceneId = Number(trackId);
    setProjectData((oldData) => {
      let d = structuredClone(oldData);
      if (!d.project.scenes[sceneId]) {
        return d;
      }
      const aliveOthers = d.project.scenes.filter((s, i) => i !== sceneId && !s.deleted);
      if (aliveOthers.length === 0) {
        return d;
      }
      d.project.scenes[sceneId].deleted = true;
      return d;
    });
  }, []);

  // Action delete frame
  const actionMoveFrame = useCallback(async (trackId, frameId, beforeFrameId = false) => {
    const sceneId = Number(trackId);
    setProjectData((oldData) => {
      let d = structuredClone(oldData);
      if (d.project.scenes[sceneId]) {
        const index = beforeFrameId === false ? -1 : d.project.scenes[sceneId].pictures.findIndex((f) => `${f.id}` === `${beforeFrameId}`);
        const frame = d.project.scenes[sceneId].pictures.find((f) => `${f.id}` === `${frameId}`);
        if (frame) {
          if (index != -1) {
            d.project.scenes[sceneId].pictures = [
              ...d.project.scenes[sceneId].pictures.slice(0, index).filter((f) => `${f.id}` !== `${frameId}`),
              frame,
              ...d.project.scenes[sceneId].pictures.slice(index).filter((f) => `${f.id}` !== `${frameId}`),
            ];
          } else {
            d.project.scenes[sceneId].pictures = [...d.project.scenes[sceneId].pictures.filter((f) => `${f.id}` !== `${frameId}`), frame];
          }
        }
      }
      return d;
    });
  }, []);

  // Action update frame
  const actionUpdateFrame = useCallback(
    async (trackId, frameId, frameBuffer = null, backgroundBuffer = null, foregroundBuffer = null, transparentBuffer = null) => {
      const sceneId = Number(trackId);

      const [frameObject, backgroundObject, foregroundObject, transparentObject] = await Promise.all([
        frameBuffer
          ? window.EA('SAVE_PICTURE', {
              project_id: projectId,
              track_id: sceneId,
              buffer: Buffer.from(await frameBuffer.arrayBuffer()),
              extension: mimeTypeToExtension(frameBuffer.type),
            })
          : null,
        backgroundBuffer
          ? window.EA('SAVE_PICTURE', {
              project_id: projectId,
              track_id: sceneId,
              buffer: Buffer.from(await backgroundBuffer.arrayBuffer()),
              extension: mimeTypeToExtension(backgroundBuffer.type),
            })
          : null,
        foregroundBuffer
          ? window.EA('SAVE_PICTURE', {
              project_id: projectId,
              track_id: sceneId,
              buffer: Buffer.from(await foregroundBuffer.arrayBuffer()),
              extension: mimeTypeToExtension(foregroundBuffer.type),
            })
          : null,
        transparentBuffer
          ? window.EA('SAVE_PICTURE', {
              project_id: projectId,
              track_id: sceneId,
              buffer: Buffer.from(await transparentBuffer.arrayBuffer()),
              extension: mimeTypeToExtension(transparentBuffer.type),
            })
          : null,
      ]);

      const newIds = [v4(), v4(), v4(), v4()];

      setProjectData((oldData) => {
        let d = structuredClone(oldData);
        if (d.project.scenes[sceneId]) {
          for (let i = 0; i < d.project.scenes[sceneId].pictures.length; i++) {
            // Update main frame
            if (`${d.project.scenes[sceneId].pictures[i].id}` === `${frameId}`) {
              if (frameObject) {
                d.project.scenes[sceneId].pictures[i] = {
                  ...d.project.scenes[sceneId].pictures[i],
                  ...frameObject,
                };
              }

              // Update background frame
              if (d?.project?.scenes?.[sceneId]?.pictures?.[i]?.masking && backgroundObject) {
                d.project.scenes[sceneId].pictures[i].masking.background = { ...backgroundObject, id: newIds[1] };
              }

              // Update foreground frame
              if (d?.project?.scenes?.[sceneId]?.pictures?.[i]?.masking && foregroundObject) {
                d.project.scenes[sceneId].pictures[i].masking.foreground = { ...foregroundObject, id: newIds[2] };
              }

              // Update transparent frame
              if (d?.project?.scenes?.[sceneId]?.pictures?.[i]?.masking && transparentObject) {
                d.project.scenes[sceneId].pictures[i].masking.transparent = { ...transparentObject, id: newIds[3] };
              }
            }
          }
        }
        return d;
      });
    },
    [projectId]
  );

  // Action save picture
  const actionSavePicture = useCallback(
    async (trackId, blob) => {
      const sceneId = Number(trackId);
      const extension = mimeTypeToExtension(blob.type);

      // Save from direct-save URLs (Android)
      if (blob._directSaveUrls) {
        return window.EA('SAVE_PICTURE_FROM_URLS', {
          project_id: projectId,
          track_id: sceneId,
          urls: blob._directSaveUrls,
          authorization: blob._directSaveAuthorization,
          reverseX: blob._reverseX || false,
          reverseY: blob._reverseY || false,
          extension,
        });
      }

      // Save from blob (Electron / Web)
      return window.EA('SAVE_PICTURE', {
        project_id: projectId,
        track_id: sceneId,
        buffer: Buffer.from(blob.buffer),
        extension,
      });
    },
    [projectId]
  );

  // Action add frame
  const actionAddFrame = useCallback(
    async (trackId, frameBlob, beforeFrameId = false, backgroundBlob = null) => {
      const sceneId = Number(trackId);
      let addedPicture = await actionSavePicture(trackId, frameBlob);
      const activeScene = projectData.project.scenes[sceneId];
      let inherited = null;
      if (activeScene.scopedLayers?.some((layer) => layer.scope === 'scene')) {
        const original = structuredClone(addedPicture);
        inherited = resolvedSettings(activeScene, { id: '', labEffects: {} });
        const canvas = await renderEffects(original.link, inherited);
        const blob = await canvasBlob(canvas);
        addedPicture = { ...await actionSavePicture(trackId, { buffer: await blob.arrayBuffer(), type: blob.type }), labOriginal: original, labEffects: { composition: { version: 2, layers: [] } } };
      }
      let backgroundPicture = null;
      if (backgroundBlob) {
        backgroundPicture = backgroundBlob;
      }

      setProjectData((oldData) => {
        let d = structuredClone(oldData);
        if (d.project.scenes[sceneId]) {
          const newIds = [v4(), v4(), v4()];
          const index = beforeFrameId === false ? -1 : d.project.scenes[sceneId].pictures.findIndex((f) => `${f.id}` === `${beforeFrameId}`);
          const frameToAdd = {
            ...addedPicture,
            ...(backgroundPicture && {
              masking: {
                background: { ...backgroundPicture, id: newIds[1] },
                foreground: { ...addedPicture, id: newIds[2] },
                transparent: null,
              },
            }),
          };

          if (index >= 0) {
            d.project.scenes[sceneId].pictures = [...d.project.scenes[sceneId].pictures.slice(0, index), { ...frameToAdd, id: newIds[0] }, ...d.project.scenes[sceneId].pictures.slice(index)];
          } else {
            d.project.scenes[sceneId].pictures = [...d.project.scenes[sceneId].pictures, { ...frameToAdd, id: newIds[0] }];
          }
        }
        return d;
      });
    },
    [projectId, actionSavePicture, projectData]
  );

  // Action Undo
  const actionApplyLabFrames = useCallback((trackId, replacements, settings, scopedLayers) => {
    setProjectData((oldData) => {
      const next = structuredClone(oldData);
      const scene = next.project.scenes[Number(trackId)];
      scene.scopedLayers = structuredClone(scopedLayers || []);
      scene.pictures = scene.pictures.map((picture) => {
        const item = replacements.find((replacement) => replacement.id === picture.id);
        return item
          ? {
              ...picture,
              filename: item.saved.filename,
              link: item.saved.link,
              metaLink: item.saved.metaLink,
              labOriginal: structuredClone(item.original),
              labMask: item.mask,
              labEffects: structuredClone(item.settings || {}),
              labLayerOverrides: structuredClone(item.overrides || {}),
            }
          : picture;
      });
      return next;
    });
  }, []);

  const actionUndo = useCallback(() => {
    const prev = historyUndo();
    if (prev) setProjectData(structuredClone(prev));
  }, [historyUndo]);

  // Action Redo
  const actionRedo = useCallback(() => {
    const next = historyRedo();
    if (next) setProjectData(structuredClone(next));
  }, [historyRedo]);

  return {
    project: projectData?.project || null,
    canUndo,
    canRedo,
    actions: {
      applyLabFrames: actionApplyLabFrames,
      setSoundtrack: actionSetSoundtrack,
      changeFPS: actionChangeFPS,
      changeRatio: actionChangeRatio,
      applyHiddenFrameStatus: actionApplyHiddenFrameStatus,
      applyDuplicateFrameOffset: actionApplyDuplicateFrameOffset,
      cloneFrame: actionCloneFrame,
      deleteFrame: actionDeleteFrame,
      rename: actionRename,
      moveFrame: actionMoveFrame,
      addFrame: actionAddFrame,
      savePicture: actionSavePicture,
      updateFrame: actionUpdateFrame,
      addScene: actionAddScene,
      renameScene: actionRenameScene,
      deleteScene: actionDeleteScene,
      undo: actionUndo,
      redo: actionRedo,
    },
  };
}

export default useProject;
