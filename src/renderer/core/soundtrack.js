import { AUDIO_RATE, AUDIO_SECONDS, validateSoundtrack } from '@common/audio';

export async function importSoundtrack(file) {
  if (!file || !file.size || file.size > 10 * 1024 * 1024) throw new Error('Choose audio smaller than 10 MB.');
  const context = new AudioContext();
  try {
    const decoded = await context.decodeAudioData(await file.arrayBuffer()).catch(() => {
      throw new Error('Unsupported or damaged audio. Try WAV, MP3, or AAC.');
    });
    if (decoded.duration > AUDIO_SECONDS || decoded.numberOfChannels > 2 || decoded.sampleRate > 96000) throw new Error('Audio must be at most 120 seconds, mono/stereo, and 96 kHz.');
    const render = new OfflineAudioContext(2, Math.ceil(decoded.duration * AUDIO_RATE), AUDIO_RATE);
    const source = render.createBufferSource();
    source.buffer = decoded;
    source.connect(render.destination);
    source.start();
    const pcm = await render.startRendering();
    const bytes = new Uint8Array(44 + pcm.length * 4);
    const view = new DataView(bytes.buffer);
    const text = (offset, value) => [...value].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
    text(0, 'RIFF');
    view.setUint32(4, bytes.length - 8, true);
    text(8, 'WAVE');
    text(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 2, true);
    view.setUint32(24, AUDIO_RATE, true);
    view.setUint32(28, AUDIO_RATE * 4, true);
    view.setUint16(32, 4, true);
    view.setUint16(34, 16, true);
    text(36, 'data');
    view.setUint32(40, bytes.length - 44, true);
    for (let i = 0; i < pcm.length; i++)
      for (let channel = 0; channel < 2; channel++) view.setInt16(44 + i * 4 + channel * 2, Math.round(Math.max(-1, Math.min(1, pcm.getChannelData(channel)[i])) * 32767), true);
    return {
      version: 1,
      encoding: 'pcm-s16le-stereo-24000',
      name: file.name,
      duration: pcm.length / AUDIO_RATE,
      offset: 0,
      gain: 1,
      data: `data:audio/wav;base64,${Buffer.from(bytes).toString('base64')}`,
    };
  } finally {
    await context.close();
  }
}

export async function renderSoundtrack(track, duration) {
  validateSoundtrack(track);
  const context = new OfflineAudioContext(2, Math.max(1, Math.round(duration * AUDIO_RATE)), AUDIO_RATE);
  const buffer = await context.decodeAudioData(Uint8Array.from(Buffer.from(track.data.split(',')[1], 'base64')).buffer);
  const source = context.createBufferSource();
  source.buffer = buffer;
  const gain = context.createGain();
  gain.gain.value = track.gain;
  source.connect(gain);
  gain.connect(context.destination);
  if (track.offset < duration) source.start(track.offset);
  return context.startRendering();
}
