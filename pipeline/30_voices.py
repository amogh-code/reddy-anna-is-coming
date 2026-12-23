# Speaks every line in story.js with svara-tts-v1 (Apache-2.0). Synthetic voices, no real person is imitated.
# Run from the folder that holds models/: python 30_voices.py lines.json out_dir
import sys, json, os, subprocess, numpy as np, soundfile as sf
sys.path.insert(0, os.getcwd())
from svara import TTS
CAST = {  # voice, semitones, tempo
  'anna': ('Kannada (Male)', -3.2, .94), 'chintu': ('English (Male)', 3.6, 1.06), 'rocky': ('Hindi (Male)', 1.2, 1.05), 'aunty': ('Kannada (Female)', -.6, 1.05), 'cop': ('Telugu (Male)', -1.6, .98), 'techie': ('English (Male)', .4, 1.02),
  'nagesh': ('Tamil (Male)', 1.0, 1.08), 'manja': ('Kannada (Male)', 1.4, 1.05), 'p1': ('English (Female)', 0, 1.02), 'p2': ('Hindi (Male)', -.4, 1.0), 'p3': ('Malayalam (Male)', .8, 1.0), 'rj': ('English (Female)', 1.2, 1.1)}
L = json.load(open(sys.argv[1])); out = sys.argv[2]; T = None; os.makedirs('wav', exist_ok=True)
for i, l in enumerate(L):
    mp3 = f'{out}/{l["id"]}.mp3'
    if os.path.exists(mp3): continue
    T = T or TTS(3); v, st, tempo = CAST[l['w']]; txt = l.get('s') or l['t']; words = len(txt.split()); best = None
    for seed in (11, 29):
        r = T.gen(v, txt + (f' <{l["e"]}>' if l['e'] else ''), temp=.62, top_p=.88, rep=1.12, seed=seed + i, maxs=words * .62 + 2.5)
        if r is None: continue
        w = r[0]; a = np.abs(w); on = np.where(np.convolve(a, np.ones(480) / 480, 'same') > .012)[0]
        if len(on) < 4000: continue
        w = w[max(0, on[0] - 700):on[-1] + 1800]; rate = words / (len(w) / 24000); bad = abs(np.log(rate / 2.7))
        if best is None or bad < best[0]: best = (bad, w, rate)
        if (1.2 if words < 6 else 1.7) < rate < (5 if words < 6 else 4.1): break
    if best is None: print(l['id'], 'FAILED', flush=True); continue
    sf.write(f'wav/{l["id"]}.wav', best[1], 24000); k = 2 ** (st / 12)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'wav/{l["id"]}.wav', '-af', f'asetrate={24000*k:.0f},aresample=24000,atempo={tempo/k:.4f},highpass=f=70,loudnorm=I=-16:TP=-1.5:LRA=7', '-ar', '24000', '-ac', '1', '-b:a', '56k', mp3], check=True)
    print(l['id'], v, f'{best[2]:.2f} words/s', f'{len(best[1])/24000:.1f}s', flush=True)
