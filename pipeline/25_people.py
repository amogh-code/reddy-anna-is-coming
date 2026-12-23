"""Turns Microsoft Rocketbox avatars (MIT) into Bengaluru people: 17-bone rigs, recoloured skin and clothes, panche, saree, shades, moustache.
Needs bpy. Usage: python 25_people.py <Rocketbox>/Assets/Avatars <out dir>"""
import bpy, sys, json, os, glob, numpy as np, math
from mathutils.bvhtree import BVHTree
from mathutils import Vector
from PIL import Image, ImageDraw, ImageFilter
RB, OUT = sys.argv[1], sys.argv[2]
BN = ['pelvis', 'spine', 'head', 'jaw', 'lua', 'lfa', 'lha', 'rua', 'rfa', 'rha', 'lth', 'lca', 'lfo', 'rth', 'rca', 'rfo', 'lid']
PAR = [-1, 0, 1, 2, 1, 4, 5, 1, 7, 8, 0, 10, 11, 0, 13, 14, 2]
KEY = {'Bip01 Pelvis': 0, 'Bip01 Spine': 1, 'Bip01 Neck': 2, 'Bip01 MJaw': 3, 'Bip01 L UpperArm': 4, 'Bip01 L Forearm': 5, 'Bip01 L Hand': 6, 'Bip01 R UpperArm': 7, 'Bip01 R Forearm': 8, 'Bip01 R Hand': 9, 'Bip01 L Thigh': 10, 'Bip01 L Calf': 11, 'Bip01 L Foot': 12, 'Bip01 R Thigh': 13, 'Bip01 R Calf': 14, 'Bip01 R Foot': 15, 'Bip01 REyeBlinkTop': 16, 'Bip01 LEyeBlinkTop': 16, 'Bip01 L Clavicle': 1, 'Bip01 R Clavicle': 1}
S1, S2, S3, S4 = (138, 88, 56), (118, 73, 46), (157, 105, 70), (100, 61, 40)
#      out name, avatar, skin, options
HERO = [('anna', 'Business_Male_06', S2, dict(shades=1, tash='big', chain=1, panche=(246, 243, 232), legs=(238, 234, 220), hem=(196, 146, 24), belly=.12, wide=1.13, pad=.035)), ('chintu', 'Male_Child_01', S1, {}), ('rocky', 'Male_Adult_06', S1, dict(shades=1)), ('techie', 'Male_Adult_08', S3, {}), ('manja', 'Male_Adult_14', S2, dict(tash='small', shirt=(172, 132, 78), legs=(160, 122, 74), noskin=1)), ('cop', 'Police_Male_05', S2, dict(tash='small', legs=(168, 138, 92), belly=.05))]
FOLK = [('m0', 'Male_Adult_17', S1, {}), ('m1', 'Male_Adult_02', S3, dict(tash='small')), ('m2', 'Male_Adult_07', S2, {}), ('m3', 'Male_Adult_10', S1, {}), ('m4', 'Wood_Male_01', S4, dict(tash='small')), ('m5', 'Male_Adult_15', S1, {}), ('m6', 'Male_Adult_09', S3, {}), ('m7', 'Business_Male_06', S4, dict(tash='small', panche=(240, 236, 222), legs=(236, 232, 218), hem=(30, 110, 60))), ('f0', 'Female_Adult_03', S1, {}), ('f1', 'Female_Adult_05', S3, {}), ('f2', 'Female_Adult_07', S1, {}), ('f3', 'Female_Adult_08', S2, dict(saree=1, hem=(224, 174, 44), shirt=(214, 160, 48), legs=(120, 60, 60))), ('f4', 'Female_Adult_03', S1, dict(saree=1, hem=(230, 196, 90), shirt=(120, 26, 40), legs=(120, 60, 60)))]
lin = lambda a: np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
srgb = lambda a: np.where(a <= .0031308, a * 12.92, 1.055 * np.maximum(a, 1e-9) ** (1 / 2.4) - .055)
def skin(im, ref=None):  # where the skin is; the body is matched to the colour found on the face
    a = np.asarray(im.convert('RGB'), np.float32) / 255; h = np.asarray(im.convert('HSV'), np.float32) / 255; hue = (h[..., 0] + .5) % 1
    if ref is None: m = (hue > .455) & (hue < .615) & (h[..., 1] > .16) & (h[..., 1] < .78) & (h[..., 2] > .30); c = (slice(int(a.shape[0] * .22), int(a.shape[0] * .5)), slice(int(a.shape[1] * .38), int(a.shape[1] * .62))); q = m[c]; ref = [float(np.median(x[c][q])) for x in (hue, h[..., 1], h[..., 2])]
    else: m = (abs(hue - ref[0]) < .035) & (abs(h[..., 1] - ref[1]) < .17) & (h[..., 2] > ref[2] * .55)
    m = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(2)), np.float32)[..., None] / 255; return a, m, ref
def paint(a, m, tone):
    L = lin(a); w = m[..., 0] > .7
    if w.sum() < 200: return a, m
    mean = np.median(L[w], 0); t = lin(np.array(tone) / 255.); k = t / mean; return srgb(np.clip(L * (1 - m) + L * k * m, 0, 1)), m
def recolour(a, mask, col):  # keep folds, change the dye
    L = lin(a).mean(-1, keepdims=True); w = mask[..., 0] > .5; md = np.median(L[w]) if w.sum() else .2; t = lin(np.array(col) / 255.); return srgb(np.clip(lin(a) * (1 - mask) + mask * t * (L / md) ** .7, 0, 1))
class Out:
    def __init__(s): s.P = []; s.N = []; s.U = []; s.B = []; s.W = []; s.C = []; s.F = []; s.I = []; s.n = 0
    def add(s, P, N, U, B, W, C, F, I): s.P.append(P); s.N.append(N); s.U.append(U); s.B.append(B); s.W.append(W); s.C.append(C); s.F.append(F); s.I.append(np.asarray(I) + s.n); s.n += len(P)
def grid(o, G, wt, col, flag, close=True):  # G rows of ring points
    G = np.array(G, float); R, C = G.shape[:2]; P = G.reshape(-1, 3); I = []
    for r in range(R - 1):
        for c in range(C if close else C - 1): a, b, d, e = r * C + c, r * C + (c + 1) % C, (r + 1) * C + c, (r + 1) * C + (c + 1) % C; I += [a, b, e, a, e, d]
    I = np.array(I); N = np.zeros_like(P); t = I.reshape(-1, 3); n = np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]])
    for k in range(3): np.add.at(N, t[:, k], n)
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9; B = np.zeros((len(P), 4), np.uint8); W = np.zeros((len(P), 4))
    for i, p in enumerate(P):
        for j, (b, w) in enumerate(sorted(wt(p).items(), key=lambda q: -q[1])[:4]): B[i, j] = b; W[i, j] = w
    C_ = np.array([col(p) if callable(col) else col for p in P], float); o.add(P, N, np.zeros((len(P), 2)), B, W, C_, np.full(len(P), flag), I)
def tube(o, path, rad, wt, col, seg=7, flag=1):
    path = np.array(path, float); G = []; T = np.gradient(path, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); up = np.array([0, 0, 1.]) if abs(T[0][2]) < .8 else np.array([1., 0, 0])
    for p, t, r in zip(path, T, np.broadcast_to(rad, len(path))): a = np.cross(up, t); a /= np.linalg.norm(a); b = np.cross(t, a); G.append([p + (a * math.cos(q) + b * math.sin(q)) * r for q in np.linspace(0, 2 * math.pi, seg, endpoint=False)])
    grid(o, G, wt, col, flag)
def ss(a, b, x): t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t)
def build(name, av, tone, op, hero):
    bpy.ops.wm.read_factory_settings(use_empty=True); d = glob.glob(f'{RB}/*/{av}')[0]; bpy.ops.import_scene.fbx(filepath=f'{d}/Export/{av}.fbx')
    arm = [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]; me = [o for o in bpy.data.objects if o.type == 'MESH'][0]; J = np.zeros((17, 3)); mp = {}
    for b in arm.data.bones:
        q = b
        while q and q.name not in KEY: q = q.parent
        mp[b.name] = KEY[q.name] if q else 0
        if b.name in KEY and 'Clavicle' not in b.name: J[KEY[b.name]] = arm.matrix_world @ b.head_local
    J[16][0] = 0; H = J[2][2]
    for m in list(me.modifiers): me.modifiers.remove(m)
    W4 = np.array(me.matrix_world); lods = []; tex = [m.name for m in me.data.materials]; kind = ['head' if 'head' in t else 'opac' if 'opac' in t else 'body' for t in tex]
    full = len(me.data.polygons); src = me.data.copy()
    for target in ((7000, 1500) if hero else (2600, 620)):
        me.data = src.copy(); r = target / full
        if r < .98:
            m = me.modifiers.new('d', 'DECIMATE'); m.ratio = r; m.use_collapse_triangulate = True; bpy.context.view_layer.objects.active = me; bpy.ops.object.modifier_apply(modifier='d')
        md = me.data; md.calc_loop_triangles(); nv = len(md.vertices); co = np.zeros(nv * 3); md.vertices.foreach_get('co', co); co = (np.c_[co.reshape(-1, 3), np.ones(nv)] @ W4.T)[:, :3]
        no = np.zeros(len(md.loops) * 3); md.corner_normals.foreach_get('vector', no); no = no.reshape(-1, 3) @ np.linalg.inv(W4[:3, :3]); no /= np.linalg.norm(no, axis=1, keepdims=True) + 1e-9; uv = np.zeros(len(md.loops) * 2); md.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
        gi = {g.index: mp.get(g.name, 0) for g in me.vertex_groups}; vb = np.zeros((nv, 4), np.uint8); vw = np.zeros((nv, 4))
        for v in md.vertices:
            a = {}
            for g in v.groups: a[gi[g.group]] = a.get(gi[g.group], 0) + g.weight
            for j, (b, w) in enumerate(sorted(a.items(), key=lambda q: -q[1])[:4]): vb[v.index, j] = b; vw[v.index, j] = w
        vw /= vw.sum(1, keepdims=True) + 1e-9
        if op.get('wide'): c = np.isin(vb[:, 0], [0, 1, 4, 5, 7, 8]); co[c, 0] *= op['wide']; co[c, 1] *= 1.04
        if op.get('belly'): g = np.exp(-((co[:, 2] - .66 * H) / .13) ** 2) * np.clip(-co[:, 1] * 9 + .3, 0, 1) * np.exp(-(co[:, 0] / .16) ** 2) * np.isin(vb[:, 0], [0, 1]); co[:, 1] -= g * op['belly']
        lt = md.loop_triangles; L = np.array([t.loops[:] for t in lt]); VI = np.array([t.vertices[:] for t in lt]); K = [kind[t.material_index] for t in lt]
        o = Out(); u = uv % 1.0; U2 = np.zeros((len(lt), 3, 2)); R = {'head': (0, 0, .5, .70), 'opac': (0, .70, .5, .30), 'body': (.5, 0, .5, 1)}
        for i, k in enumerate(K): x, y, w, h = R[k]; q = u[L[i]]; U2[i, :, 0] = x + w * np.clip(q[:, 0], .002, .998); U2[i, :, 1] = y + h * np.clip(1 - q[:, 1], .002, .998)
        key = np.c_[VI.reshape(-1), np.round(U2.reshape(-1, 2) * 4096).astype(int), np.round(no[L.reshape(-1)] * 12).astype(int)]; _, f, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); vi = VI.reshape(-1)[f]
        o.add(co[vi], no[L.reshape(-1)[f]], U2.reshape(-1, 2)[f], vb[vi], vw[vi], np.full((len(f), 3), 255.), np.zeros(len(f)), inv.reshape(-1))
        if len(lods) == 0: first = (K, u, L, VI, vb, vw)
        bv = BVHTree.FromPolygons([Vector(c) for c in co], [tuple(t) for t in VI]); hd = lambda p: {2: 1}; big = target > 1000
        def leg(p, top): z = p[2] / H; s = ss(-.09, .09, p[0]); t = ss(.60, .44, z); k = ss(.36, .24, z); return {0: 1 - t, 10: t * (1 - k) * s, 13: t * (1 - k) * (1 - s), 11: t * k * s, 14: t * k * (1 - s)}
        def skirt(col, hem, flag, z0, zb):
            G = []; n = 28 if big else 14; rows = 12 if big else 6
            for r in range(rows + 1):
                t = r / rows; t = 1 - (1 - t) * 1.0; z = z0 + (zb - z0) * t; rx = (op.get('wide', 1) * .182 + .045 * ss(0, .2, t) + .02 * t) * H / 1.52; ry = (.128 + .035 * ss(0, .25, t) + .03 * t) * H / 1.52; ring = []
                for c in range(n): a = c / n * 2 * math.pi; f = 1 + .05 * t * math.sin(a * 7) + .04 * t * math.exp(-((a - 1.5 * math.pi) / .35) ** 2) * math.sin(a * 24); ring.append((math.cos(a) * rx * f, math.sin(a) * ry * f + .005 - op.get('pad', .006) * (1 - t) * max(0, -math.sin(a)) - (op.get('belly', 0) * .95 * (1 - t) ** 1.5 * max(0, -math.sin(a)) ** .7), z))
                G.append(ring)
            G.append([(x * .97, y * .97, z) for x, y, z in G[-1]]); G.insert(0, [(x * .72, y * .72, z + .012) for x, y, z in G[0]]); G = G[::-1]; grid(o, G, lambda p: leg(p, z0), lambda p: hem if p[2] < zb + .09 else col, flag)
        if op.get('panche'): skirt(op['panche'], op['hem'], 1, .725 * H, .06)
        if op.get('saree'):
            skirt((255, 255, 255), (255, 255, 255), 2, .70 * H, .05); n = 26 if big else 13; G = []; mid = np.linspace(0, 1, n)
            for t in mid:  # the pallu: right hip, across the chest, over the left shoulder, down the back
                fr = t < .62; q = t / .62 if fr else (t - .62) / .38; cx = (-.13 + .23 * q ** .9) if fr else .10 + .02 * q; cz = (.665 + .30 * q) * H if fr else (.965 - .36 * q) * H; row = []; dx, dz = (.075, -.055) if fr else (.095, 0); dx, dz = (.02 + .075 * q, -.075 + .05 * q) if fr else (.085, 0)
                for s in np.linspace(-1, 1, 5):
                    x, z = cx + dx * s, cz + dz * s; y0 = -.6 if fr else .6; h = bv.ray_cast(Vector((x, y0, z)), Vector((0, 1 if fr else -1, 0))); y = (h[0].y if h[0] else 0) + (-.014 if fr else .016); row.append((x, y, z))
                G.append(row)
            G = np.array(G)
            for _ in range(2): G[1:-1] = .5 * G[1:-1] + .25 * (G[:-2] + G[2:])
            grid(o, G, lambda p: {1: ss(.60, .72, p[2] / H), 0: 1 - ss(.60, .72, p[2] / H)}, (255, 255, 255), 2, close=False); E = G.copy(); E[:, :, 1] += np.where(mid[:, None] < .62, -.002, .002); grid(o, np.stack([E[:, 0], E[:, 0] * .8 + E[:, 1] * .2], 1), lambda p: {1: 1.}, op['hem'], 1, close=False)
        ey = J[16]; lip = J[3] + (0, -.108, .001)
        if op.get('shades'):
            for s in (-1, 1):
                q = np.array([(-.027, .013), (-.012, .017), (.014, .017), (.028, .012), (.026, -.006), (.016, -.018), (-.006, -.020), (-.022, -.010)]); c = np.array([s * .034, ey[1] - .020, ey[2] - .004]); f = lambda k, y: [c + (s * a * k, y + abs(a + .005) * .22, b * k) for a, b in q]
                grid(o, [f(1.06, .004), f(1.1, -.002), f(.98, -.0045), f(.01, -.006)][::(1 if s < 0 else -1)], hd, (9, 9, 13), 3); tube(o, [c + (s * .028, .008, .008), c + (s * .040, .035, .008), c + (s * .043, .105, .004)], .0024, hd, (190, 150, 40), 5)
            tube(o, [(-.010, ey[1] - .026, ey[2]), (0, ey[1] - .029, ey[2] + .003), (.010, ey[1] - .026, ey[2])], .0022, hd, (190, 150, 40), 5)
        if op.get('tash'):
            b = op['tash'] == 'big'; X = np.linspace(-1, 1, 15); wd = .050 if b else .034; pts = []
            for x in X:
                px = x * wd; pz = J[3][2] + .0135 + (.024 * abs(x) ** 3.2 if b else -.007 * abs(x) ** 2); h = bv.ray_cast(Vector((px, -.6, min(pz, J[3][2] + .02))), Vector((0, 1, 0))); pts.append((px, (h[0].y if h[0] else lip[1]) - .002 - (.008 * abs(x) ** 3 if b else 0), pz))
            tube(o, pts, [(.0085 if b else .0062) * (1 - .82 * abs(x) ** 2.2) + .0008 for x in X], hd, (16, 12, 10), 7)
        if op.get('chain'):
            pts = []
            for a in np.linspace(0, 2 * math.pi, 27): dx, dy = math.sin(a), math.cos(a); z = H * (.985 - .115 * (1 - math.cos(a)) / 2 * 1.35); h = bv.ray_cast(Vector((dx * .085, dy * .5, z)), Vector((0, -dy if abs(dy) > .2 else -.2, 0))); y = h[0].y if h[0] else dy * .07; y = np.clip(y, -.17, .10); pts.append((dx * .078, y + (.008 if dy > 0 else -.009), z))
            pts = np.array(pts); 
            for _ in range(2): pts[1:-1] = .5 * pts[1:-1] + .25 * (pts[:-2] + pts[2:])
            tube(o, pts, .0052, lambda p: {1: 1.}, (232, 178, 30), 6, 4)
        lods.append(o)
    S = 1024 if hero else 512; T = {}; tdir = f'{d}/Textures'; at = np.zeros((S, S * 2, 4), np.float32); at[..., 3] = 1
    ref = None
    for k in sorted(set(kind), key=['head', 'body', 'opac'].index):
        f = [x for x in glob.glob(tdir + '/*_color.tga') if ('_' + k + '_' if k != 'opac' else 'opacity') in x]
        if not f: print('no texture', av, k); continue
        im = Image.open(f[0]); wh = {'head': (S, round(S * .7)), 'opac': (S, S - round(S * .7)), 'body': (S, S)}[k]; al = np.asarray(im.convert('RGBA').resize(wh, Image.LANCZOS), np.float32)[..., 3] / 255 if k == 'opac' else None; im = im.convert('RGB').resize(wh, Image.LANCZOS); a, m, r_ = skin(im, None if k == 'head' else ref); ref = ref or r_
        if k == 'opac': a = a * np.array([.30, .25, .22]); m = m * 0; a = np.dstack([a, al])
        else:
            
            if k == 'body':  # trousers are never skin
                Ks, uu, L, VI, vb, vw = first; I = Image.new('L', wh, 0); D = ImageDraw.Draw(I)
                for i, q in enumerate(Ks):
                    if q == 'body' and all(int(vb[v, 0]) in (0, 1, 10, 11, 13, 14) for v in VI[i]): D.polygon([(uu[l][0] * S, (1 - uu[l][1]) * S) for l in L[i]], fill=255, outline=255)
                m = m * (1 - np.asarray(I, np.float32)[..., None] / 255) if op.get('noskin') or av not in ('Female_Adult_03',) else m
            a, m = paint(a, m, tone)
            if k == 'body':
                for part, bones in (('legs', {10, 11, 13, 14, 0}), ('shirt', {0, 1, 2, 4, 5, 7, 8})):
                    if op.get(part):
                        I = Image.new('L', wh, 0); D = ImageDraw.Draw(I)
                        for i, q in enumerate(Ks):
                            if q == 'body' and sum(int(vb[v, 0]) in bones for v in VI[i]) >= 1: D.polygon([(uu[l][0] * S, (1 - uu[l][1]) * S) for l in L[i]], fill=255, outline=255)
                        M = np.asarray(I.filter(ImageFilter.MaxFilter(7)), np.float32)[..., None] / 255 * (1 - m); a = recolour(a, M, op[part])
            a = np.dstack([a, 1 - .5 * m[..., 0]])
        y0, x0 = {'head': (0, 0), 'opac': (round(S * .7), 0), 'body': (0, S)}[k]; at[y0:y0 + a.shape[0], x0:x0 + a.shape[1]] = a
    return J, lods, Image.fromarray((np.clip(at, 0, 1) * 255).astype(np.uint8), 'RGBA')
head = []; blob = b''; fix = lambda a: np.stack([-a[..., 0], a[..., 2], a[..., 1]], -1); os.makedirs(OUT, exist_ok=True)
for group, L in (('hero', HERO), ('folk', FOLK)):
    sheets = []
    for i, (n, av, tone, op) in enumerate(L):
        J, lods, im = build(n, av, tone, op, group == 'hero'); sheets.append(im); e = dict(n=n, g=group, l=i, J=np.round(fix(J), 4).tolist(), lod=[])
        for o in lods:
            P = fix(np.concatenate(o.P)); N = fix(np.concatenate(o.N)); U = np.concatenate(o.U); B = np.concatenate(o.B); W = np.concatenate(o.W); W = W / (W.sum(1, keepdims=True) + 1e-9); C = np.concatenate(o.C); F = np.concatenate(o.F); I = np.concatenate(o.I).astype(np.uint16); assert len(P) < 65536
            v = np.zeros(len(P), dtype=[('p', '<i2', 4), ('n', 'i1', 4), ('u', '<u2', 2), ('b', 'u1', 4), ('w', 'u1', 4), ('c', 'u1', 4)]); v['p'][:, :3] = np.round(P * 8192).clip(-32767, 32767); v['n'][:, :3] = np.round(N * 127); v['n'][:, 3] = F; v['u'] = np.round(U.clip(0, 1) * 65535); v['b'] = B; w = np.round(W * 255).astype(int); w[:, 0] += 255 - w.sum(1); v['w'] = w.clip(0, 255); v['c'][:, :3] = C; e['lod'].append([len(blob), len(v), len(v) * v.dtype.itemsize, len(I)]); blob += v.tobytes() + I.tobytes(); blob += b'\0' * (-len(blob) % 4)
        head.append(e); print(n, av, [(q[1], q[3] // 3) for q in e['lod']], flush=True)
    w, h = sheets[0].size; c = 2; A = Image.new('RGBA', (w * c, h * ((len(sheets) + c - 1) // c)))
    for i, s in enumerate(sheets): A.paste(s, (i % c * w, i // c * h))
    A.save(f'{OUT}/{group}.webp', quality=84, alpha_quality=80, method=5, exact=True)
import gzip
j = json.dumps(head).encode(); j += b' ' * (-len(j) % 4); open(f'{OUT}/people.bin', 'wb').write(gzip.compress(np.uint32(len(j)).tobytes() + j + blob, 9, mtime=0)); print({f: os.path.getsize(f'{OUT}/{f}') // 1024 for f in os.listdir(OUT)})
