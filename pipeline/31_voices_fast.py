# The same voices as 30_voices.py, but many lines at once: one batch step moves every open line forward by one token.
# Needs llama-cpp-python built for this processor (CMAKE_ARGS="-DGGML_NATIVE=ON"). Usage: python 31_voices_fast.py lines.json out_dir [slots]
import sys, os, re, json, time, subprocess, ctypes, numpy as np, onnxruntime as ort, soundfile as sf, llama_cpp as lc
CAST = {'anna': ('Kannada (Male)', -3.2, .94), 'chintu': ('English (Male)', 3.6, 1.06), 'rocky': ('Hindi (Male)', 1.2, 1.05), 'aunty': ('Kannada (Female)', -.6, 1.05), 'cop': ('Telugu (Male)', -1.6, .98), 'techie': ('English (Male)', .4, 1.02),
  'nagesh': ('Tamil (Male)', 1.0, 1.08), 'manja': ('Kannada (Male)', 1.4, 1.05), 'p1': ('English (Female)', 0, 1.02), 'p2': ('Hindi (Male)', -.4, 1.0), 'p3': ('Malayalam (Male)', .8, 1.0), 'rj': ('English (Female)', 1.2, 1.1), 'me': ('English (Male)', -1.5, 1.06)}  # voice, semitones, tempo
L = json.load(open(sys.argv[1])); out = sys.argv[2]; SL = int(sys.argv[3]) if len(sys.argv) > 3 else 8; SEEDS = [int(s) for s in os.environ.get('SEEDS', '11,29').split(',')]
A, STOP, TEMP, TOPP, REP = 128266, 128258, .62, .88, 1.12; os.makedirs('wav', exist_ok=True)
def split(t):
    P, c = [], ''
    for q in re.findall(r'[^.!?]+[.!?]*', t):
        q = q.strip()
        if c and len((c + ' ' + q).split()) > 13: P.append(c); c = q
        else: c = (c + ' ' + q).strip()
    return P + [c]
m = lc.Llama('models/svara.Q6_K.gguf', n_ctx=1536 * SL, n_threads=4, n_batch=512, n_seq_max=SL, verbose=False) if 'n_seq_max' in lc.Llama.__init__.__code__.co_varnames else None
if m is None:
    mp = lc.llama_model_default_params(); lc.llama_backend_init(); md = lc.llama_model_load_from_file(b'models/svara.Q6_K.gguf', mp); cp = lc.llama_context_default_params(); cp.n_ctx = 1536 * SL; cp.n_batch = 512; cp.n_seq_max = SL; cp.n_threads = cp.n_threads_batch = 4; ctx = lc.llama_init_from_model(md, cp); vo = lc.llama_model_get_vocab(md)
    def tok(s): b = s.encode(); a = (lc.llama_token * 512)(); n = lc.llama_tokenize(vo, b, len(b), a, 512, True, True); return list(a[:n])
else: ctx = m._ctx.ctx; md = m._model.model; vo = lc.llama_model_get_vocab(md); tok = lambda s: m.tokenize(s.encode(), add_bos=True, special=True)
NV = lc.llama_vocab_n_tokens(vo); mem = lc.llama_get_memory(ctx); B = lc.llama_batch_init(512, 0, 1)
so = ort.SessionOptions(); so.intra_op_num_threads = 4; dec = ort.InferenceSession('models/snac_dec.onnx', so); inp = [i.name for i in dec.get_inputs()]
def wave(a):
    a = a[:len(a) // 7 * 7]
    if len(a) < 14: return None
    c = np.clip(np.array(a).reshape(-1, 7) - np.arange(7) * 4096, 0, 4095); q = [c[:, :1].reshape(1, -1), c[:, [1, 4]].reshape(1, -1), c[:, [2, 3, 5, 6]].reshape(1, -1)]; w = dec.run(None, {n: x.astype(np.int64) for n, x in zip(inp, q)})[0].reshape(-1)
    on = np.where(np.convolve(np.abs(w), np.ones(480) / 480, 'same') > .012)[0]; return None if len(on) < 4000 else w[max(0, on[0] - 500):on[-1] + 1400]
todo, need = [], {}
for i, l in enumerate(L):
    if os.path.exists(f'{out}/{l["id"]}.mp3'): continue
    P = split(l.get('s') or l['t']); need[l['id']] = dict(l=l, n=len(P), got={}, i=i)
    for j, q in enumerate(P): todo.append((l['id'], j, q, 0))
def finish(k):
    d = need.pop(k); l = d['l']; v, st, tempo = CAST[l['w']]; W = []
    for j in range(d['n']):
        if d['got'].get(j) is not None: W += [d['got'][j][1], np.zeros(3800, np.float32)]
    if not W: print(k, 'FAILED', flush=True); return
    w = np.concatenate(W[:-1]); sf.write(f'wav/{k}.wav', w, 24000); r = 2 ** (st / 12)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'wav/{k}.wav', '-af', f'asetrate={24000*r:.0f},aresample=24000,atempo={tempo/r:.4f},highpass=f=70,loudnorm=I=-16:TP=-1.5:LRA=7', '-ar', '24000', '-ac', '1', '-b:a', '56k', f'{out}/{k}.mp3'], check=True); print(k, v, f'{len(w)/24000:.1f}s', f'at {time.time()-T0:.0f}s', flush=True)
slot = [None] * SL; T0 = time.time(); steps = 0; made = 0
while todo or any(slot):
    B.n_tokens = 0
    def add(t, p, s, lg): n = B.n_tokens; B.token[n] = t; B.pos[n] = p; B.n_seq_id[n] = 1; B.seq_id[n][0] = s; B.logits[n] = lg; B.n_tokens = n + 1; return n
    for s in range(SL):
        if slot[s] is None and todo and B.n_tokens < 350:
            k, j, q, sd = todo.pop(0); l = need[k]['l']; pr = [128259] + tok(f'{CAST[l["w"]][0]}: {q}' + (f' <{l["e"]}>' if l.get('e') else '')) + [128009, 128260, 128261, 128257]; lc.llama_memory_seq_rm(mem, s, -1, -1); nw = len(q.split())
            for p, t in enumerate(pr): x = add(t, p, s, p == len(pr) - 1)
            slot[s] = dict(k=k, j=j, q=q, sd=sd, a=[], pos=len(pr), at=x, rng=np.random.default_rng(SEEDS[sd] + need[k]['i'] * 31 + j), mx=int((nw * .55 + 1.6) * 84), nw=nw)
        elif slot[s]: d = slot[s]; d['at'] = add(d['a'][-1] + A, d['pos'], s, True); d['pos'] += 1
    r = lc.llama_decode(ctx, B); assert r == 0, r; steps += 1
    for s in range(SL):
        d = slot[s]
        if not d: continue
        g = np.ctypeslib.as_array(lc.llama_get_logits_ith(ctx, d['at']), (NV,)); h = len(d['a']) % 7; lo = A + h * 4096; z = np.append(g[lo:lo + 4096], g[STOP] if h == 0 else -1e9).astype(np.float64)
        for t in set(d['a'][-64:]):
            u = t - h * 4096
            if 0 <= u < 4096: z[u] = z[u] / REP if z[u] > 0 else z[u] * REP
        z /= TEMP; z -= z.max(); p = np.exp(z); p /= p.sum(); o = np.argsort(-p); c = np.cumsum(p[o]); n = int(np.searchsorted(c, TOPP)) + 1; o = o[:n]; t = int(d['rng'].choice(o, p=p[o] / p[o].sum()))
        if t < 4096 and len(d['a']) < d['mx']: d['a'].append(t + h * 4096); made += 1; continue
        w = wave(d['a']); slot[s] = None; e = need[d['k']]; b = e['got'].get(d['j']); n = d['nw']; ok = False
        if w is not None:
            rate = n / (len(w) / 24000); bad = abs(np.log(rate / 2.7)); ok = (1.2 if n < 6 else 1.7) < rate < (5 if n < 6 else 4.1)
            if b is None or bad < b[0]: e['got'][d['j']] = (bad, w)
        if not ok and d['sd'] + 1 < len(SEEDS): todo.insert(0, (d['k'], d['j'], d['q'], d['sd'] + 1)); continue
        e.setdefault('done', set()).add(d['j'])
        if len(e['done']) == e['n']: finish(d['k'])
    if steps % 100 == 0: print(f'  {made/(time.time()-T0):.0f} tokens/s', flush=True)
