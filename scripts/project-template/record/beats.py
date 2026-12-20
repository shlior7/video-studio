# Tempo and beat phase of a music file: onset envelope (spectral flux) → autocorrelation → best grid offset.
# usage: python3 -I beats.py <ffmpeg> <audio> [cut times...]  → JSON {bpm, period, phase, offsets}
import sys, json, subprocess, numpy as np
ff, path, cuts = sys.argv[1], sys.argv[2], [float(x) for x in sys.argv[3:]]
sr = 22050
x = np.frombuffer(subprocess.run([ff, '-v', 'error', '-i', path, '-ac', '1', '-ar', str(sr), '-f', 's16le', '-'], capture_output=True).stdout, np.int16).astype(float)
hop, win = 512, 2048
frames = np.lib.stride_tricks.sliding_window_view(x, win)[::hop] * np.hanning(win)
mag = np.abs(np.fft.rfft(frames, axis=1))
flux = np.maximum(np.diff(np.log1p(mag), axis=0), 0).sum(axis=1)
flux = (flux - flux.mean()) / (flux.std() + 1e-9)
fps = sr / hop
ac = np.correlate(flux, flux, 'full')[len(flux)-1:]
lags = np.arange(len(ac)) / fps
ok = (lags > 60/150) & (lags < 60/85)
lag = np.argmax(np.where(ok, ac, -np.inf))
# refine around the peak with a parabola
y0, y1, y2 = ac[lag-1], ac[lag], ac[lag+1]
lagf = lag + 0.5 * (y0 - y2) / (y0 - 2*y1 + y2)
period = lagf / fps
t = np.arange(len(flux)) / fps
phases = np.linspace(0, period, 200, endpoint=False)
score = [flux[np.clip(np.round((np.arange(p, t[-1], period)) * fps).astype(int), 0, len(flux)-1)].sum() for p in phases]
phase = float(phases[int(np.argmax(score))])
off = [round(((c - phase + period/2) % period) - period/2, 3) for c in cuts]
print(json.dumps({'bpm': round(60/period, 2), 'period': round(period, 4), 'phase': round(phase, 3), 'offsets': off}))
