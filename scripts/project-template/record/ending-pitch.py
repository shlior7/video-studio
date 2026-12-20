# Pitch change (semitones) of a line's last word: median F0 of the final voiced 0.35s vs the 0.6s before it. Negative = falls.
import sys, subprocess, numpy as np
sr = 16000
x = np.frombuffer(subprocess.run([sys.argv[1], '-v', 'error', '-i', sys.argv[2], '-ac', '1', '-ar', str(sr), '-f', 's16le', '-'], capture_output=True).stdout, np.int16).astype(float)
w, hop = 640, 160
fr = np.lib.stride_tricks.sliding_window_view(x, w)[::hop]
rms = np.sqrt((fr**2).mean(1)); voiced = rms > rms.max() * 0.08
def f0(seg):
    seg = seg - seg.mean(); ac = np.correlate(seg, seg, 'full')[w-1:]
    lo, hi = sr // 300, sr // 70
    k = lo + np.argmax(ac[lo:hi]); return sr / k if ac[k] > 0.3 * ac[0] else np.nan
p = np.array([f0(f) if v else np.nan for f, v in zip(fr, voiced)])
idx = np.nonzero(~np.isnan(p))[0]
end = idx[-1]; n_end, n_pre = int(0.35 * sr / hop), int(0.6 * sr / hop)
a = p[max(0, end - n_end):end + 1]; b = p[max(0, end - n_end - n_pre):max(0, end - n_end)]
print(12 * np.log2(np.nanmedian(a) / np.nanmedian(b)))
