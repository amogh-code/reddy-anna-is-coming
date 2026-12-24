# Speaks every line in story.js with svara-tts-v1 (Apache-2.0). Synthetic voices, no real person is imitated.
# Run from the folder that holds models/: python 30_voices.py lines.json out_dir
import sys, re, json, os, subprocess, numpy as np, soundfile as sf
sys.path.insert(0, os.getcwd())
from svara import TTS
CAST = {  # voice, semitones, tempo
  'anna': ('Kannada (Male)', -3.2, .94), 'chintu': ('English (Male)', 3.6, 1.06), 'rocky': ('Hindi (Male)', 1.2, 1.05), 'aunty': ('Kannada (Female)', -.6, 1.05), 'cop': ('Telugu (Male)', -1.6, .98), 'techie': ('English (Male)', .4, 1.02),
  'nagesh': ('Tamil (Male)', 1.0, 1.08), 'manja': ('Kannada (Male)', 1.4, 1.05), 'p1': ('English (Female)', 0, 1.02), 'p2': ('Hindi (Male)', -.4, 1.0), 'p3': ('Malayalam (Male)', .8, 1.0), 'rj': ('English (Female)', 1.2, 1.1), 'me': ('English (Male)', -1.5, 1.06)}
L = json.load(open(sys.argv[1])); out = sys.argv[2]; T = None; os.makedirs('wav', exist_ok=True)
for i, l in enumerate(L):
    mp3 = f'{out}/{l["id"]}.mp3'
    if os.path.exists(mp3): continue
    T = T or TTS(3); v, st, tempo = CAST[l['w']]; txt = l.get('s') or l['t']; words = len(txt.split()); best = None
    parts, cur = [], ''
    for q in re.findall(r'[^.!?]+[.!?]*', txt):  # one breath at a time: short sentences are joined, long lines are split
        q = q.strip()
        if cur and len((cur + ' ' + q).split()) > 13: parts.append(cur); cur = q
        else: cur = (cur + ' ' + q).strip()
    parts.append(cur); W = []; R = []
    for j, q in enumerate(parts):
        n = len(q.split()); bp = None
        for seed in map(int, os.environ.get('SEEDS', '11,29').split(',')):
            r = T.gen(v, q + (f' <{l["e"]}>' if l['e'] else ''), temp=.62, top_p=.88, rep=1.12, seed=seed + i, maxs=n * .55 + 1.6)
            if r is None: continue
            w = r[0]; on = np.where(np.convolve(np.abs(w), np.ones(480) / 480, 'same') > .012)[0]
            if len(on) < 4000: continue
            w = w[max(0, on[0] - 500):on[-1] + 1400]; rate = n / (len(w) / 24000); bad = abs(np.log(rate / 2.7))
            if bp is None or bad < bp[0]: bp = (bad, w, rate)
            if (1.2 if n < 6 else 1.7) < rate < (5 if n < 6 else 4.1): break
        if bp: W += [bp[1], np.zeros(3800, np.float32)]; R.append(bp[2])
    best = (0, np.concatenate(W[:-1]), float(np.mean(R))) if W else None
    if best is None: print(l['id'], 'FAILED', flush=True); continue
    sf.write(f'wav/{l["id"]}.wav', best[1], 24000); k = 2 ** (st / 12)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'wav/{l["id"]}.wav', '-af', f'asetrate={24000*k:.0f},aresample=24000,atempo={tempo/k:.4f},highpass=f=70,loudnorm=I=-16:TP=-1.5:LRA=7', '-ar', '24000', '-ac', '1', '-b:a', '56k', mp3], check=True)
    print(l['id'], v, f'{best[2]:.2f} words/s', f'{len(best[1])/24000:.1f}s', flush=True)
