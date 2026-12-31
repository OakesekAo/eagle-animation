const extensions = new Set(['jpg', 'jpeg', 'png', 'webp', 'avif', 'gif']);

export const orderedImages = (files) =>
  Array.from(files)
    .filter((file) => extensions.has(file.name.split('.').pop().toLowerCase()))
    .sort((a, b) => (a.webkitRelativePath || a.name).localeCompare(b.webkitRelativePath || b.name, undefined, { numeric: true }));

export const createImageProject = async (files, progress = () => {}) => {
  const images = orderedImages(files);
  if (!images.length) throw new Error('No supported images found in this selection.');
  if (images.reduce((total, image) => total + image.size, 0) > 256 * 1024 * 1024) throw new Error('Choose a batch smaller than 256 MB for this trial.');
  const title = images[0].webkitRelativePath?.split('/')[0] || 'Imported images';
  const created = await window.EA('NEW_PROJECT', { title });
  try {
    for (let index = 0; index < images.length; index++) {
      const image = images[index];
      const saved = await window.EA('SAVE_PICTURE', {
        buffer: new Uint8Array(await image.arrayBuffer()),
        extension: image.name.split('.').pop().toLowerCase(),
      });
      created.project.scenes[0].pictures.push({ ...saved, id: crypto.randomUUID() });
      progress(index + 1, images.length);
    }
    await window.EA('SAVE_PROJECT', { project_id: created.id, data: created });
    return created.id;
  } catch (error) {
    // Preserve any successfully imported frames as a recoverable project.
    await window.EA('SAVE_PROJECT', { project_id: created.id, data: created });
    throw error;
  }
};
