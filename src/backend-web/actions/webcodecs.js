import { AudioBufferSource, BufferTarget, canEncodeAudio, canEncodeVideo, Mp4OutputFormat, Output, VideoSample, VideoSampleSource, WebMOutputFormat } from 'mediabunny';

const WEBCODECS_PROFILES = {
  h264: { codec: 'avc', format: Mp4OutputFormat, extension: 'mp4', mimeType: 'video/mp4' },
  hevc: { codec: 'hevc', format: Mp4OutputFormat, extension: 'mp4', mimeType: 'video/mp4' },
  vp8: { codec: 'vp8', format: WebMOutputFormat, extension: 'webm', mimeType: 'video/webm' },
  vp9: { codec: 'vp9', format: WebMOutputFormat, extension: 'webm', mimeType: 'video/webm' },
};

export const isFormatSupportedByWebCodecs = (format) => format in WEBCODECS_PROFILES;

export const isWebCodecsAvailable = async (format, withAudio = false) => {
  if (!isFormatSupportedByWebCodecs(format)) return false;
  if (typeof VideoEncoder === 'undefined') return false;
  if (!(await canEncodeVideo(WEBCODECS_PROFILES[format].codec))) return false;
  return (
    !withAudio ||
    (typeof AudioEncoder !== 'undefined' &&
      (await canEncodeAudio(WEBCODECS_PROFILES[format].extension === 'mp4' ? 'aac' : 'opus', {
        sampleRate: 24000,
        numberOfChannels: 2,
        bitrate: 128000,
        ...(WEBCODECS_PROFILES[format].extension === 'mp4' ? { fullCodecString: 'mp4a.40.2' } : {}),
      })))
  );
};

export const exportWithWebCodecs = async (frames, format, fps, outputFps, onProgress, audio = null) => {
  const profile = WEBCODECS_PROFILES[format];

  const target = new BufferTarget();
  const output = new Output({
    format: new profile.format(),
    target,
  });

  const source = new VideoSampleSource({
    codec: profile.codec,
    bitrate: 8000000,
    keyFrameInterval: 2,
  });
  output.addVideoTrack(source);
  const audioSource = audio
    ? new AudioBufferSource({ codec: profile.extension === 'mp4' ? 'aac' : 'opus', bitrate: 128000, ...(profile.extension === 'mp4' ? { fullCodecString: 'mp4a.40.2' } : {}) })
    : null;
  if (audioSource) output.addAudioTrack(audioSource);
  await output.start();
  // Feed both tracks together: the muxer waits for the first sample of each track.
  const audioReady = audioSource ? audioSource.add(audio) : Promise.resolve();

  const frameDuration = 1 / outputFps;

  // The encoder keeps the timestamps it is given, it never resamples. A source frame
  // lasts 1/fps, so at a higher output rate it spans several samples and has to be
  // repeated — otherwise the animation would simply play faster.
  const sampleAt = (frameIndex) => Math.round((frameIndex * outputFps) / fps);

  const videoReady = async () => {
    for (let i = 0; i < frames.length; i++) {
      const blob = new Blob([frames[i].buffer], { type: 'image/jpeg' });
      const bitmap = await createImageBitmap(blob);

      for (let index = sampleAt(i); index < sampleAt(i + 1); index++) {
        const sample = new VideoSample(bitmap, {
          timestamp: index * frameDuration,
          duration: frameDuration,
        });

        await source.add(sample);
        sample.close();
      }

      // Closed only once every sample drawn from it has been encoded
      bitmap.close();

      onProgress((i + 1) / frames.length);
    }
  };
  await Promise.all([audioReady, videoReady()]);
  await output.finalize();

  return {
    buffer: target.buffer,
    filename: `video.${profile.extension}`,
    mimeType: profile.mimeType,
  };
};
