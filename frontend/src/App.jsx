import React, { useState, useRef, useEffect } from 'react';
import WaveSurfer from 'wavesurfer.js';
import RegionsPlugin from 'wavesurfer.js/dist/plugins/regions.js';
import axios from 'axios';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import './App.css';

const API_BASE = 'http://127.0.0.1:8000/api';

/* ═══════════════════════════════════════════════════════
   WAV Encoding — browser audio → PCM WAV
   ═══════════════════════════════════════════════════════ */

function writeStr(v, o, s) {
  for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
}

function encodeWav(buf) {
  const sr = buf.sampleRate;
  const ch = buf.getChannelData(0);
  const ab = new ArrayBuffer(44 + ch.length * 2);
  const v = new DataView(ab);
  writeStr(v, 0, 'RIFF');
  v.setUint32(4, 36 + ch.length * 2, true);
  writeStr(v, 8, 'WAVE');
  writeStr(v, 12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, sr, true);
  v.setUint32(28, sr * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  writeStr(v, 36, 'data');
  v.setUint32(40, ch.length * 2, true);
  let off = 44;
  for (let i = 0; i < ch.length; i++) {
    const s = Math.max(-1, Math.min(1, ch[i]));
    v.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    off += 2;
  }
  return ab;
}

async function blobToWav(blob) {
  const ctx = new (window.AudioContext || window.webkitAudioContext)({
    sampleRate: 16000,
  });
  const arr = await blob.arrayBuffer();
  const decoded = await ctx.decodeAudioData(arr);
  ctx.close();
  return new Blob([encodeWav(decoded)], { type: 'audio/wav' });
}

/* ═══════════════════════════════════════════════════════
   Pitch Tooltip
   ═══════════════════════════════════════════════════════ */

function PitchTip({ active, payload }) {
  if (!active || !payload?.length) return null;
  return (
    <div
      style={{
        background: 'rgba(10,10,15,0.92)',
        border: '1px solid rgba(255,255,255,0.1)',
        borderRadius: 10,
        padding: '8px 12px',
        fontSize: 12,
        lineHeight: 1.6,
      }}
    >
      {payload.map((e) => (
        <div key={e.dataKey} style={{ color: e.color }}>
          {e.name}: {e.value != null ? `${e.value.toFixed(1)} Hz` : '—'}
        </div>
      ))}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════ */

function fmtTime(s) {
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/* ═══════════════════════════════════════════════════════
   App
   ═══════════════════════════════════════════════════════ */

function App() {
  /* ── refs ──────────────────────────────────────────── */
  const waveRef = useRef(null);
  const ws = useRef(null);
  const regionsRef = useRef(null);
  const recRef = useRef(null);
  const timerRef = useRef(null);
  const refAudioRef = useRef(null);

  /* ── state ────────────────────────────────────────── */
  const [isRec, setIsRec] = useState(false);
  const [blob, setBlob] = useState(null);
  const [wavBlob, setWavBlob] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [backend, setBackend] = useState('checking');
  const [recTime, setRecTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [refPlaying, setRefPlaying] = useState(false);
  const [error, setError] = useState(null);

  /* ── health check ─────────────────────────────────── */
  useEffect(() => {
    (async () => {
      try {
        await axios.get(`${API_BASE}/health`);
        setBackend('connected');
      } catch {
        setBackend('offline');
      }
    })();
  }, []);

  /* ── wavesurfer + regions plugin ──────────────────── */
  useEffect(() => {
    if (!waveRef.current) return;
    regionsRef.current = RegionsPlugin.create();
    ws.current = WaveSurfer.create({
      container: waveRef.current,
      waveColor: 'rgba(139, 92, 246, 0.35)',
      progressColor: '#8b5cf6',
      cursorColor: 'rgba(139, 92, 246, 0.5)',
      barWidth: 3,
      barRadius: 3,
      barGap: 2,
      height: 100,
      plugins: [regionsRef.current],
    });
    ws.current.on('play', () => setPlaying(true));
    ws.current.on('pause', () => setPlaying(false));
    ws.current.on('finish', () => setPlaying(false));
    return () => ws.current?.destroy();
  }, []);

  /* ── recording timer ──────────────────────────────── */
  useEffect(() => {
    if (isRec) {
      setRecTime(0);
      timerRef.current = setInterval(() => setRecTime((t) => t + 1), 1000);
    } else {
      clearInterval(timerRef.current);
    }
    return () => clearInterval(timerRef.current);
  }, [isRec]);

  /* ── reference audio element ──────────────────────── */
  useEffect(() => {
    const a = refAudioRef.current;
    if (!a) return;
    const end = () => setRefPlaying(false);
    a.addEventListener('ended', end);
    a.addEventListener('pause', end);
    return () => {
      a.removeEventListener('ended', end);
      a.removeEventListener('pause', end);
    };
  }, []);

  /* ── recording ────────────────────────────────────── */
  const startRec = async () => {
    try {
      setError(null);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recRef.current = new MediaRecorder(stream);
      const chunks = [];
      recRef.current.ondataavailable = (e) => chunks.push(e.data);
      recRef.current.onstop = async () => {
        const webm = new Blob(chunks, { type: 'audio/webm' });
        setBlob(webm);
        try {
          setWavBlob(await blobToWav(webm));
        } catch {
          setWavBlob(webm);
        }
        ws.current?.load(URL.createObjectURL(webm));
      };
      recRef.current.start();
      setIsRec(true);
      setResult(null);
      // Clear old regions
      regionsRef.current?.clearRegions();
    } catch {
      setError('Microphone access denied. Please allow microphone access.');
    }
  };

  const stopRec = () => {
    if (recRef.current && isRec) {
      recRef.current.stop();
      setIsRec(false);
      recRef.current.stream.getTracks().forEach((t) => t.stop());
    }
  };

  /* ── playback ─────────────────────────────────────── */
  const playAudio = () => ws.current?.playPause();

  const toggleRef = () => {
    const a = refAudioRef.current;
    if (!a) return;
    if (refPlaying) {
      a.pause();
    } else {
      a.currentTime = 0;
      a.play();
      setRefPlaying(true);
    }
  };

  /* ── analyze ──────────────────────────────────────── */
  const analyze = async () => {
    const b = wavBlob || blob;
    if (!b) return;
    setLoading(true);
    setError(null);

    const fd = new FormData();
    fd.append('file', b, wavBlob ? 'recording.wav' : 'recording.webm');

    try {
      const res = await axios.post(`${API_BASE}/analyze`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setResult(res.data);
      drawRegions(res.data.error_regions);
    } catch (err) {
      setError(
        err.response?.data?.detail || 'Analysis failed. Is the backend running?'
      );
    } finally {
      setLoading(false);
    }
  };

  /* ── reset ────────────────────────────────────────── */
  const reset = () => {
    setBlob(null);
    setWavBlob(null);
    setResult(null);
    setError(null);
    regionsRef.current?.clearRegions();
    ws.current?.empty();
  };

  /* ── draw error / good regions on waveform ────────── */
  const drawRegions = (errorRegions) => {
    if (!regionsRef.current || !ws.current) return;
    regionsRef.current.clearRegions();

    const duration = ws.current.getDuration();
    if (!duration) return;

    // Sort error regions by start time
    const sorted = [...errorRegions].sort(
      (a, b) => a.start_time - b.start_time
    );

    // Draw good (green) regions in the gaps
    let cursor = 0;
    for (const er of sorted) {
      if (er.start_time > cursor) {
        regionsRef.current.addRegion({
          start: cursor,
          end: Math.min(er.start_time, duration),
          color: 'rgba(16, 185, 129, 0.12)',
          drag: false,
          resize: false,
        });
      }
      cursor = er.end_time;
    }
    if (cursor < duration) {
      regionsRef.current.addRegion({
        start: cursor,
        end: duration,
        color: 'rgba(16, 185, 129, 0.12)',
        drag: false,
        resize: false,
      });
    }

    // Draw error (red) regions
    for (const er of sorted) {
      const alpha = 0.15 + er.severity * 0.25;
      regionsRef.current.addRegion({
        start: er.start_time,
        end: Math.min(er.end_time, duration),
        color: `rgba(239, 68, 68, ${alpha.toFixed(2)})`,
        drag: false,
        resize: false,
      });
    }
  };

  /* ── helpers ──────────────────────────────────────── */
  const grade = (s) => {
    if (s >= 90) return { label: 'Excellent', color: '#10b981' };
    if (s >= 75) return { label: 'Great', color: '#3b82f6' };
    if (s >= 50) return { label: 'Good', color: '#8b5cf6' };
    if (s >= 25) return { label: 'Fair', color: '#f59e0b' };
    return { label: 'Needs Work', color: '#ef4444' };
  };

  const g = result ? grade(result.score) : null;
  const R = 64;
  const C = 2 * Math.PI * R;
  const offset = result ? C - (result.score / 100) * C : C;

  /* ── pitch chart data ─────────────────────────────── */
  const pitchData = result
    ? result.pitch_times.map((t, i) => ({
        time: t.toFixed(2),
        'Your Pitch': result.user_pitch[i],
        'Reference': result.ref_pitch[i],
      }))
    : [];

  /* ── pacing helpers ───────────────────────────────── */
  const paceDiffClass = result
    ? Math.abs(result.pacing.pace_diff_percent) <= 10
      ? 'matched'
      : result.pacing.pace_diff_percent < 0
      ? 'slower'
      : 'faster'
    : '';

  /* ════════════════════════════════════════════════════
     JSX
     ════════════════════════════════════════════════════ */
  return (
    <div className="app-wrapper">
      <div className="bg-orb orb-1" />
      <div className="bg-orb orb-2" />
      <div className="bg-orb orb-3" />

      <div className="app-container">
        {/* ─── Header ──────────────────────────────── */}
        <header className="app-header" id="app-header">
          <div className="logo-mark">
            <svg width="44" height="44" viewBox="0 0 44 44" fill="none">
              <circle cx="22" cy="22" r="20" stroke="url(#lg)" strokeWidth="2" fill="none" />
              <path d="M22 13c0 0-7 5-7 11 0 4.5 3 7 7 7s7-2.5 7-7c0-6-7-11-7-11z" fill="url(#lg)" opacity=".75" />
              <defs>
                <linearGradient id="lg" x1="0" y1="0" x2="44" y2="44">
                  <stop offset="0%" stopColor="#8b5cf6" />
                  <stop offset="100%" stopColor="#3b82f6" />
                </linearGradient>
              </defs>
            </svg>
          </div>
          <h1 className="app-title">
            Pronunciation<span className="title-accent">Coach</span>
          </h1>
          <p className="app-subtitle">
            Listen to the reference, record your phrase, and get instant
            AI&#8209;powered pronunciation feedback
          </p>
          <div className={`status-badge status-${backend}`} id="status-badge">
            <span className="status-dot" />
            {backend === 'connected'
              ? 'Engine Online'
              : backend === 'checking'
              ? 'Connecting…'
              : 'Engine Offline'}
          </div>
        </header>

        {/* ─── Reference Audio ─────────────────────── */}
        <div className="glass-card reference-card" id="reference-card">
          <div className="card-icon">🎯</div>
          <div className="reference-info">
            <h3>Reference Audio</h3>
            <p>Listen to the target pronunciation before recording</p>
          </div>
          <audio ref={refAudioRef} src={`${API_BASE}/reference`} preload="auto" />
          <button className="btn-ref-play" onClick={toggleRef} id="btn-ref-play">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              {refPlaying ? (
                <>
                  <rect x="6" y="5" width="4" height="14" rx="1" />
                  <rect x="14" y="5" width="4" height="14" rx="1" />
                </>
              ) : (
                <path d="M8 5v14l11-7z" />
              )}
            </svg>
          </button>
        </div>

        {/* ─── Error Banner ────────────────────────── */}
        {error && (
          <div className="error-banner" id="error-banner">
            <span className="error-icon">⚠️</span>
            <span>{error}</span>
            <button className="error-dismiss" onClick={() => setError(null)}>✕</button>
          </div>
        )}

        {/* ─── Recorder Card ───────────────────────── */}
        <section
          className={`glass-card recorder-card ${isRec ? 'recording-active' : ''}`}
          id="recorder-card"
        >
          <div className="card-header">
            <h2>Audio Capture</h2>
            {isRec && (
              <div className="recording-badge">
                <span className="pulse-dot" />
                <span>{fmtTime(recTime)}</span>
              </div>
            )}
          </div>

          <div className="waveform-container">
            <div ref={waveRef} className="waveform" id="waveform" />
            {!blob && !isRec && (
              <div className="waveform-placeholder">
                <span>🎤</span>
                <p>Record audio to see the waveform</p>
              </div>
            )}
          </div>

          {/* Region Legend (only after analysis) */}
          {result && result.error_regions.length > 0 && (
            <div className="region-legend">
              <div className="legend-item">
                <span className="legend-swatch good" />
                Good match
              </div>
              <div className="legend-item">
                <span className="legend-swatch error" />
                Needs improvement
              </div>
            </div>
          )}

          <div className="controls" id="controls">
            {!isRec ? (
              <button onClick={startRec} className="btn btn-record" id="btn-record"
                disabled={backend !== 'connected'}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z" />
                  <path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z" />
                </svg>
                Record
              </button>
            ) : (
              <button onClick={stopRec} className="btn btn-stop" id="btn-stop">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                  <rect x="6" y="6" width="12" height="12" rx="2" />
                </svg>
                Stop
              </button>
            )}

            <button onClick={playAudio} disabled={!blob} className="btn btn-play" id="btn-play">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                {playing ? (
                  <>
                    <rect x="6" y="5" width="4" height="14" rx="1" />
                    <rect x="14" y="5" width="4" height="14" rx="1" />
                  </>
                ) : (
                  <path d="M8 5v14l11-7z" />
                )}
              </svg>
              {playing ? 'Pause' : 'Play'}
            </button>

            <button onClick={analyze} disabled={!blob || loading || isRec}
              className="btn btn-analyze" id="btn-analyze">
              {loading ? (
                <><span className="spinner" /> Analyzing…</>
              ) : (
                <>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z" />
                  </svg>
                  Analyze
                </>
              )}
            </button>

            {(blob || result) && (
              <button onClick={reset} className="btn btn-reset" id="btn-reset">
                ↺ Reset
              </button>
            )}
          </div>
        </section>

        {/* ═══════════════════════════════════════════
            RESULTS SECTION
            ═══════════════════════════════════════════ */}
        {result && (
          <>
            {/* ─── Score Card ────────────────────────── */}
            <section className="glass-card results-card" id="results-card">
              <div className="card-header">
                <h2>Overall Score</h2>
                <span className="grade-badge" style={{ background: g.color }}>
                  {g.label}
                </span>
              </div>

              <div className="results-body">
                <div className="score-section">
                  <div className="score-ring">
                    <svg width="160" height="160" viewBox="0 0 160 160">
                      <circle cx="80" cy="80" r={R} fill="none"
                        stroke="rgba(255,255,255,0.05)" strokeWidth="7" />
                      <circle cx="80" cy="80" r={R} fill="none"
                        stroke={g.color} strokeWidth="7" strokeLinecap="round"
                        strokeDasharray={C} strokeDashoffset={offset}
                        className="score-circle-progress"
                        transform="rotate(-90 80 80)" />
                    </svg>
                    <div className="score-value">
                      <span className="score-number">{Math.round(result.score)}</span>
                      <span className="score-unit">/ 100</span>
                    </div>
                  </div>
                  <p className="score-label">Match Score</p>
                </div>

                <div className="metrics-grid">
                  <div className="metric-tile">
                    <span className="metric-icon">📏</span>
                    <span className="metric-val">{result.distance.toLocaleString()}</span>
                    <span className="metric-label">DTW Distance</span>
                  </div>
                  <div className="metric-tile">
                    <span className="metric-icon">🔗</span>
                    <span className="metric-val">{result.path_length.toLocaleString()}</span>
                    <span className="metric-label">Path Length</span>
                  </div>
                  <div className="metric-tile">
                    <span className="metric-icon">🎙️</span>
                    <span className="metric-val">{result.user_frames.toLocaleString()}</span>
                    <span className="metric-label">Your Frames</span>
                  </div>
                  <div className="metric-tile">
                    <span className="metric-icon">🎯</span>
                    <span className="metric-val">{result.ref_frames.toLocaleString()}</span>
                    <span className="metric-label">Ref Frames</span>
                  </div>
                </div>
              </div>

              <div className="feedback-section">
                <p className="feedback-text">{result.message}</p>
              </div>
            </section>

            {/* ─── Pacing Card ───────────────────────── */}
            <section className="glass-card pacing-card" id="pacing-card">
              <div className="card-header">
                <h2>Rhythm &amp; Pacing</h2>
                <span className={`pace-diff-badge ${paceDiffClass}`}>
                  {Math.abs(result.pacing.pace_diff_percent) <= 10
                    ? '✓ Matched'
                    : result.pacing.pace_diff_percent < 0
                    ? `↓ ${Math.abs(result.pacing.pace_diff_percent).toFixed(0)}% slower`
                    : `↑ ${result.pacing.pace_diff_percent.toFixed(0)}% faster`}
                </span>
              </div>

              <div className="pacing-bars">
                {/* Speaking Duration */}
                <div className="pacing-metric">
                  <div className="pacing-metric-label">Speaking Duration</div>
                  {(() => {
                    const maxD = Math.max(
                      result.pacing.user_speech_duration,
                      result.pacing.ref_speech_duration,
                      0.01
                    );
                    return (
                      <>
                        <div className="bar-row">
                          <span className="bar-label">You</span>
                          <div className="bar-track">
                            <div
                              className="bar-fill user"
                              style={{ width: `${(result.pacing.user_speech_duration / maxD) * 100}%` }}
                            />
                          </div>
                          <span className="bar-value">{result.pacing.user_speech_duration.toFixed(1)}s</span>
                        </div>
                        <div className="bar-row">
                          <span className="bar-label">Reference</span>
                          <div className="bar-track">
                            <div
                              className="bar-fill ref"
                              style={{ width: `${(result.pacing.ref_speech_duration / maxD) * 100}%` }}
                            />
                          </div>
                          <span className="bar-value">{result.pacing.ref_speech_duration.toFixed(1)}s</span>
                        </div>
                      </>
                    );
                  })()}
                </div>

                {/* Pause Ratio */}
                <div className="pacing-metric">
                  <div className="pacing-metric-label">Pause Ratio</div>
                  <div className="bar-row">
                    <span className="bar-label">You</span>
                    <div className="bar-track">
                      <div
                        className="bar-fill user"
                        style={{ width: `${result.pacing.user_pause_ratio * 100}%` }}
                      />
                    </div>
                    <span className="bar-value">{(result.pacing.user_pause_ratio * 100).toFixed(0)}%</span>
                  </div>
                  <div className="bar-row">
                    <span className="bar-label">Reference</span>
                    <div className="bar-track">
                      <div
                        className="bar-fill ref"
                        style={{ width: `${result.pacing.ref_pause_ratio * 100}%` }}
                      />
                    </div>
                    <span className="bar-value">{(result.pacing.ref_pause_ratio * 100).toFixed(0)}%</span>
                  </div>
                </div>
              </div>

              <div className="pacing-tip">
                <span className="tip-icon">💡</span>
                {result.pacing.tip}
              </div>
            </section>

            {/* ─── Pitch Contour Card ────────────────── */}
            <section className="glass-card pitch-card" id="pitch-card">
              <div className="card-header">
                <h2>Pitch Contour (Melody)</h2>
              </div>

              <div className="pitch-chart-wrapper">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={pitchData} margin={{ top: 5, right: 10, left: -15, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis
                      dataKey="time"
                      tick={{ fill: 'rgba(255,255,255,0.3)', fontSize: 10 }}
                      stroke="rgba(255,255,255,0.08)"
                      label={{
                        value: 'Time (s)',
                        position: 'insideBottomRight',
                        offset: -4,
                        fill: 'rgba(255,255,255,0.25)',
                        fontSize: 10,
                      }}
                      interval="preserveStartEnd"
                    />
                    <YAxis
                      tick={{ fill: 'rgba(255,255,255,0.3)', fontSize: 10 }}
                      stroke="rgba(255,255,255,0.08)"
                      domain={['auto', 'auto']}
                      label={{
                        value: 'Hz',
                        angle: -90,
                        position: 'insideLeft',
                        offset: 20,
                        fill: 'rgba(255,255,255,0.25)',
                        fontSize: 10,
                      }}
                    />
                    <Tooltip content={<PitchTip />} />
                    <Line
                      type="monotone"
                      dataKey="Reference"
                      stroke="#3b82f6"
                      strokeWidth={2}
                      dot={false}
                      connectNulls={false}
                      isAnimationActive={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="Your Pitch"
                      stroke="#8b5cf6"
                      strokeWidth={2}
                      dot={false}
                      connectNulls={false}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              <div className="pitch-legend">
                <div className="pitch-legend-item">
                  <span className="pitch-legend-line" style={{ background: '#8b5cf6' }} />
                  Your Pitch
                </div>
                <div className="pitch-legend-item">
                  <span className="pitch-legend-line" style={{ background: '#3b82f6' }} />
                  Reference
                </div>
              </div>
            </section>
          </>
        )}

        {/* ─── Footer ──────────────────────────────── */}
        <footer className="app-footer">
          <p>Pronunciation Coach &bull; MFCC + DTW + YIN Pitch Analysis</p>
        </footer>
      </div>
    </div>
  );
}

export default App;