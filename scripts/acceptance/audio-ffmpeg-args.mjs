import { readFile } from 'node:fs/promises';
import { build } from 'vite';

// Exercise the shared argument builder consumed by Electron and the WASM fallback.
const result = await build({
  configFile: false,
  logLevel: 'silent',
  build: {
    ssr: true,
    write: false,
    lib: { entry: 'src/common/ffmpeg.js', formats: ['es'] },
  },
});
const module = await import(`data:text/javascript;base64,${Buffer.from((Array.isArray(result) ? result[0] : result).output[0].code).toString('base64')}`);
const track = JSON.parse(await readFile(process.argv[2], 'utf8'));
console.log(JSON.stringify(module.getFFmpegArgs('h264', 'native.mp4', 4, { soundtrack: track, duration: 3 })));
