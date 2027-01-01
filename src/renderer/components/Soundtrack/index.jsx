import { validateSoundtrack } from '@common/audio';
import { importSoundtrack } from '@core/soundtrack';
import { useState } from 'react';

export default function Soundtrack({ track, onChange, onClose }) {
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  let problem = '';
  try {
    validateSoundtrack(track);
  } catch (error) {
    problem = error.message;
  }
  return (
    <section style={{ padding: 24, maxWidth: 650, margin: 'auto' }}>
      <h2>Scene soundtrack</h2>
      <p>Import your audio (up to 10 MB / 120 seconds, mono or stereo). WAV, MP3 and AAC support depends on your browser. Stored as stereo 24 kHz PCM.</p>
      <p>
        Movie length follows the visible scene frames and holds. Sound is trimmed at the end; silence fills any gap. Offset stays in seconds when FPS or frames change. Gain is limited to 100% to
        prevent amplification clipping.
      </p>
      <label>
        Import audio{' '}
        <input
          aria-label="Import audio"
          type="file"
          accept="audio/*"
          disabled={busy}
          onChange={async (event) => {
            const file = event.target.files[0];
            event.target.value = '';
            if (!file) return;
            setBusy(true);
            setStatus('');
            try {
              onChange(await importSoundtrack(file));
            } catch (error) {
              setStatus(error.message);
            } finally {
              setBusy(false);
            }
          }}
        />
      </label>
      {track && (
        <>
          <p>{track.name || 'Imported audio'}</p>
          {!problem && (
            <>
              <label>
                Start offset (seconds){' '}
                <input
                  aria-label="Start offset (seconds)"
                  type="number"
                  min="0"
                  max="3600"
                  step="0.1"
                  value={track.offset}
                  onChange={(e) => onChange({ ...track, offset: Math.max(0, Math.min(3600, Number(e.target.value) || 0)) })}
                />
              </label>
              <label>
                Gain (%){' '}
                <input
                  aria-label="Gain (%)"
                  type="number"
                  min="0"
                  max="100"
                  value={Math.round(track.gain * 100)}
                  onChange={(e) => onChange({ ...track, gain: Math.max(0, Math.min(1, (Number(e.target.value) || 0) / 100)) })}
                />
              </label>
            </>
          )}
          <p>
            <button type="button" onClick={() => onChange(null)}>
              Remove soundtrack
            </button>
          </p>
        </>
      )}
      <p role="status">{status || problem || (busy ? 'Importing audio...' : '')}</p>
      <button type="button" disabled={busy} onClick={onClose}>
        Back to animation
      </button>
    </section>
  );
}
