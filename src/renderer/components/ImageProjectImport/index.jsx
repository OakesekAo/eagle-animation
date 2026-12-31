import { createImageProject } from '@core/labImport';
import { useState } from 'react';

export default function ImageProjectImport({ onCreated }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [folders, setFolders] = useState([]);
  const supportsFolders = 'webkitdirectory' in document.createElement('input');
  const importFiles = async (files) => {
    if (busy || !files.length) return;
    setBusy(true);
    try {
      const id = await createImageProject(files, (done, total) => setMessage(`Importing ${done}/${total} images`));
      onCreated(id);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  };
  const control = { display: 'inline-block', padding: 12, margin: '0 10px 10px 0', background: '#24334f', color: 'white', borderRadius: 6, cursor: busy ? 'wait' : 'pointer' };
  const readJson = async (url) => {
    const response = await fetch(url);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Could not read image folder');
    return data;
  };
  const browse = async () => {
    try {
      setFolders(await readJson('/lab/folders'));
    } catch (error) {
      setMessage(error.message);
    }
  };
  const importSharedFolder = async (path) => {
    try {
      const images = await readJson(`/lab/folder?path=${encodeURIComponent(path)}`);
      await importFiles(
        images.map((image) => ({
          name: image.name,
          size: image.size,
          webkitRelativePath: image.relativePath,
          arrayBuffer: async () => {
            const response = await fetch(image.url);
            if (!response.ok) throw new Error(`Could not read ${image.name}`);
            return response.arrayBuffer();
          },
        }))
      );
    } catch (error) {
      setMessage(error.message);
    }
  };
  return (
    <div style={{ margin: '12px 0', lineHeight: 1.5, color: '#cbd5e1' }}>
      {supportsFolders && (
        <label style={control}>
          New project from image folder
          <input
            aria-label="New project from image folder"
            type="file"
            multiple
            webkitdirectory=""
            disabled={busy}
            style={{ display: 'none' }}
            onChange={(event) => {
              importFiles(Array.from(event.target.files));
              event.target.value = '';
            }}
          />
        </label>
      )}
      <label style={control}>
        New project from selected images
        <input
          aria-label="New project from selected images"
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
          disabled={busy}
          style={{ display: 'none' }}
          onChange={(event) => {
            importFiles(Array.from(event.target.files));
            event.target.value = '';
          }}
        />
      </label>
      <p>Numbered images import in filename order. Folder selection includes subfolders. On phones, use selected images if folder selection is unavailable.</p>
      <button type="button" style={control} disabled={busy} onClick={browse}>
        Browse homelab image folders
      </button>
      {folders.map((folder) => (
        <button type="button" key={folder.path} style={control} disabled={busy} onClick={() => importSharedFolder(folder.path)}>
          Import homelab folder: {folder.name}
        </button>
      ))}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
