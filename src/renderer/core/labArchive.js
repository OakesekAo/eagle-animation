import { validateSoundtrack } from '@common/audio';
import JSZip from 'jszip';

const filenames = (value, result = new Set()) => {
  if (!value || typeof value !== 'object') return result;
  if (typeof value.filename === 'string') result.add(value.filename);
  for (const item of Object.values(value)) filenames(item, result);
  return result;
};

const frameLinks = (value, result = new Map()) => {
  if (!value || typeof value !== 'object') return result;
  if (typeof value.filename === 'string' && value.link) result.set(value.filename, value.link);
  for (const item of Object.values(value)) frameLinks(item, result);
  return result;
};

export const makeArchive = async (id) => {
  const data = await window.EA('GET_PROJECT', { project_id: id });
  for (const scene of data.project.scenes) validateSoundtrack(scene.soundtrack);
  const zip = new JSZip();
  zip.file('project.json', JSON.stringify({ format: 'eagle-household-1', project: data.project }));
  const links = frameLinks(data.project);
  for (const filename of filenames(data.project)) {
    if (!links.has(filename)) throw new Error(`Missing project image link: ${filename}`);
    const response = await fetch(links.get(filename));
    if (!response.ok) throw new Error(`Missing project image: ${filename}`);
    zip.file(`images/${filename}`, await response.blob());
  }
  return zip.generateAsync({ type: 'blob', compression: 'STORE' });
};

export const restoreArchive = async (file) => {
  // JSZip verifies CRC before importing. Limit input and expanded image sizes.
  if (file.size > 256 * 1024 * 1024) throw new Error('Trial project limit is 256 MB.');
  const zip = await JSZip.loadAsync(file, { checkCRC32: true });
  const metadata = zip.file('project.json');
  if (!metadata) throw new Error('Missing project.json');
  const data = JSON.parse(await metadata.async('string'));
  if (data.format !== 'eagle-household-1' || !Array.isArray(data.project?.scenes)) throw new Error('Unsupported project archive');
  for (const scene of data.project.scenes) validateSoundtrack(scene.soundtrack);
  let bytes = 0;
  const buffers = new Map();
  for (const filename of filenames(data.project)) {
    const entry = zip.file(`images/${filename}`);
    if (!entry) throw new Error(`Missing image: ${filename}`);
    const buffer = await entry.async('uint8array');
    bytes += buffer.byteLength;
    if (bytes > 256 * 1024 * 1024) throw new Error('Expanded project exceeds 256 MB');
    const extension = filename.split('.').pop();
    if (!['png', 'jpg', 'jpeg', 'webp', 'avif', 'gif'].includes(extension)) throw new Error('Unsupported image format');
    buffers.set(filename, { buffer, extension });
  }
  const rewrite = (value, remapped) => {
    if (!value || typeof value !== 'object') return;
    if (value.filename) {
      const replacement = remapped.get(value.filename);
      Object.assign(value, { filename: replacement.filename, link: replacement.link, metaLink: replacement.metaLink });
    }
    for (const child of Object.values(value)) rewrite(child, remapped);
  };
  const created = await window.EA('NEW_PROJECT', { title: `${data.project.title || 'Project'} (restored)` });
  for (let track = 0; track < data.project.scenes.length; track++) {
    const scene = data.project.scenes[track];
    const remapped = new Map();
    for (const filename of filenames(scene)) {
      remapped.set(filename, await window.EA('SAVE_PICTURE', { project_id: created.id, track_id: track, ...buffers.get(filename) }));
    }
    rewrite(scene, remapped);
  }
  data.project.title = `${data.project.title || 'Project'} (restored)`;
  await window.EA('SAVE_PROJECT', { project_id: created.id, data: { project: data.project } });
  return created.id;
};
