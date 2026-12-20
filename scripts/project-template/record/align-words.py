# Aligns each line's script words to the heard words (difflib on normalised tokens) and writes script words with timings.
# A script word heard as several (prediction-market → prediction, market) spans them; several script words heard as one split it.
import json, re, sys, glob, difflib
import os
_clean = lambda t: re.sub(r"[^a-z0-9]", "", t.lower())
# respellings used for TTS (shots.json "pronounce") are heard as written: map them back to the real word
_shots = os.path.join(os.path.dirname(os.path.abspath(sys.argv[1])), 'shots.json')
_back = {_clean(r): _clean(w) for w, r in json.load(open(_shots)).get('pronounce', {}).items()} if os.path.exists(_shots) else {}
def norm(t):
    n = _clean(t)
    return _back.get(n, n)
for path in sorted(glob.glob(sys.argv[1] + '/*.words.json')):
    d = json.load(open(path)); script = d['text'].split()
    heard = d['words']
    if len(heard) == len(script) and all(h['w'] == s for h, s in zip(heard, script)): continue
    # expand heard into sub-tokens (split hyphens) with proportional times
    hs = []
    for h in heard:
        parts = [p for p in re.split(r"[-\s]", h['w']) if p] or [h['w']]
        step = (h['end'] - h['start']) / len(parts)
        hs += [{'n': norm(p), 'start': h['start'] + k * step, 'end': h['start'] + (k + 1) * step} for k, p in enumerate(parts)]
    ss = []  # script sub-tokens → owning script word
    for i, w in enumerate(script):
        for p in [p for p in re.split(r"-", w) if p] or [w]: ss.append((norm(p), i))
    sm = difflib.SequenceMatcher(a=[s[0] for s in ss], b=[h['n'] for h in hs], autojunk=False)
    owner = {}
    for tag, a0, a1, b0, b1 in sm.get_opcodes():
        if b1 > b0 and a1 > a0:
            for k in range(a0, a1):  # map a-range onto b-range proportionally
                j0 = b0 + (k - a0) * (b1 - b0) // (a1 - a0); j1 = max(j0 + 1, b0 + (k - a0 + 1) * (b1 - b0) // (a1 - a0))
                i = ss[k][1]; st, en = hs[j0]['start'], hs[j1 - 1]['end']
                o = owner.setdefault(i, [st, en]); o[0] = min(o[0], st); o[1] = max(o[1], en)
    out = []
    for i, w in enumerate(script):
        if i in owner: st, en = owner[i]
        else:  # unmatched: between neighbours
            prev = out[-1]['end'] if out else heard[0]['start']
            nxt = next((owner[j][0] for j in range(i + 1, len(script)) if j in owner), prev + 0.2)
            st, en = prev, max(prev + 0.05, nxt)
        out.append({'w': w, 'start': round(st, 3), 'end': round(en, 3)})
    d['words'] = out; json.dump(d, open(path, 'w'), indent=1)
    print('aligned', path.split('/')[-1], ' '.join(f"{o['w']}@{o['start']}" for o in out[:6]), '...')
