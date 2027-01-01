export const AUDIO_RATE = 24000;
export const AUDIO_SECONDS = 120;
export const AUDIO_BYTES = AUDIO_RATE * AUDIO_SECONDS * 4 + 44;

export function validateSoundtrack(track) {
  if (!track) return;
  if (
    track.version !== 1 ||
    track.encoding !== 'pcm-s16le-stereo-24000' ||
    typeof track.data !== 'string' ||
    !track.data.startsWith('data:audio/wav;base64,') ||
    track.data.length > Math.ceil(AUDIO_BYTES / 3) * 4 + 30 ||
    !Number.isFinite(track.duration) ||
    track.duration <= 0 ||
    track.duration > AUDIO_SECONDS ||
    !Number.isFinite(track.offset) ||
    track.offset < 0 ||
    track.offset > 3600 ||
    !Number.isFinite(track.gain) ||
    track.gain < 0 ||
    track.gain > 1
  ) {
    throw new Error('Soundtrack is missing or unsupported. Remove it and import the audio again.');
  }
  const bytes = Buffer.from(track.data.split(',')[1], 'base64');
  if (
    bytes.length < 44 ||
    bytes.length > AUDIO_BYTES ||
    bytes.toString('ascii', 0, 4) !== 'RIFF' ||
    bytes.toString('ascii', 8, 12) !== 'WAVE' ||
    bytes.toString('ascii', 12, 16) !== 'fmt ' ||
    bytes.toString('ascii', 36, 40) !== 'data'
  )
    throw new Error('Soundtrack audio is missing or damaged. Remove it and import again.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (
    view.getUint16(20, true) !== 1 ||
    view.getUint32(4, true) !== bytes.length - 8 ||
    view.getUint32(16, true) !== 16 ||
    view.getUint16(22, true) !== 2 ||
    view.getUint32(24, true) !== AUDIO_RATE ||
    view.getUint16(34, true) !== 16 ||
    view.getUint32(40, true) + 44 !== bytes.length ||
    Math.abs((bytes.length - 44) / (4 * AUDIO_RATE) - track.duration) > 1 / AUDIO_RATE
  )
    throw new Error('Soundtrack audio is damaged or unsupported. Remove it and import again.');
}
