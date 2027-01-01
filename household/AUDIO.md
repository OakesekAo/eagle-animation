# Scene soundtrack: first increment

Open **Soundtrack** in the animator, select an audio file, then set its start
offset in seconds and gain. Use the normal scene Play button to hear the
soundtrack. Movie export includes the same offset and gain.

This increment supports one imported clip per scene. Imports are limited to
10 MB, 120 seconds and mono/stereo. Browser
decoding determines supported source formats; WAV, MP3 and AAC are suggested.
The browser resamples decoded input; the project retains normalized stereo
24 kHz PCM audio regardless of the supported input sample rate.

The visible scene frames, holds and FPS determine the movie duration. Audio
is trimmed at the end and silence fills any gap. Changing FPS or frame order
does not move the offset in seconds. Gain ranges from zero to 100 percent.
Remove soundtrack clears it without changing frames. Undo/redo uses the
existing project history.

Autosave, portable project ZIPs and shared snapshots preserve the source clip,
offset and gain. Invalid imports leave the previous clip intact. Damaged
soundtracks produce a recovery message rather than a successful silent export.
The project and companion-server archive size limits still apply.

Multitrack clips, recording, waveforms, splitting, fades and ducking remain
separate roadmap increments.

## Checks

Serve the production build with the companion server:

```powershell
npm run build:web
python household/serve-trial.py --port 8877 --store C:/path/to/disposable-test-store
```

In a separate terminal:

```powershell
python scripts/acceptance/audio.py
$env:EAGLE_AUDIO_WASM = '1'
python scripts/acceptance/audio.py
```

The acceptance requires Python Playwright, Pillow, Edge, Node dependencies and
system FFmpeg (or `EAGLE_FFMPEG`). It uses an original nonmusical test tone.
Optional `EAGLE_AUDIO_URL` selects a different companion-server URL;
`EAGLE_AUDIO_RESULTS` selects a retained output directory.

The browser acceptance verifies audible scene preview and its offset, reload,
invalid/oversized imports, ZIP and real shared restore, rejected damaged/missing
audio, actual exported audio samples and a known visual transition. The WASM run
removes AudioEncoder to exercise audio-capability fallback. A second native
FFmpeg export exercises the exact common argument builder used by Electron and
the WASM path. This is not a full packaged Electron UI test.

Real phones, physical microphones/speakers and all browser/codec combinations
remain unverified.
