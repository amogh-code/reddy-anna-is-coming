// Thin WebGL2 layer: programs, textures, targets, vertex arrays.
export let gl = null;
export const caps = { rz: false, multi: null, aniso: null, timer: null, maxAniso: 1 };

export function initGL(canvas) {
  gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  if (!gl) throw new Error('no-webgl2');
  if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('no-float-targets');
  gl.getExtension('OES_texture_float_linear');
  gl.getExtension('EXT_float_blend');
  const cc = gl.getExtension('EXT_clip_control');
  if (cc) { cc.clipControlEXT(cc.LOWER_LEFT_EXT, cc.ZERO_TO_ONE_EXT); caps.rz = true; }
  caps.multi = gl.getExtension('WEBGL_multi_draw');
  caps.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  if (caps.aniso) caps.maxAniso = gl.getParameter(caps.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT);
  caps.timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  caps.par = gl.getExtension('KHR_parallel_shader_compile');
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  caps.name = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '';
  caps.soft = /swiftshader|llvmpipe|software/i.test(caps.name);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.enable(gl.CULL_FACE);
  gl.disable(gl.DITHER);
  return gl;
}

// ---------- programs
const chunks = {};
export function chunk(name, src) { chunks[name] = src; }
const expand = s => s.replace(/#include <(\w+)>/g, (_, n) => { if (!(n in chunks)) throw new Error('chunk ' + n); return expand(chunks[n]); });
const pending = [];
function shader(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
class Program {
  constructor(name, vs, fs, defs = {}) {
    this.name = name;
    const head = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;precision highp sampler3D;precision highp sampler2DArray;precision highp sampler2DShadow;precision highp sampler2DArrayShadow;precision highp usampler2D;precision highp isampler2D;\n' +
      (caps.rz ? '#define RZ 1\n' : '') + Object.entries(defs).filter(e => e[1] !== false).map(([k, v]) => `#define ${k} ${v === true ? 1 : v}\n`).join('');
    this.vsrc = head + expand(vs); this.fsrc = head + expand(fs);
    this.sv = shader(gl.VERTEX_SHADER, this.vsrc); this.sf = shader(gl.FRAGMENT_SHADER, this.fsrc);
    this.p = gl.createProgram(); gl.attachShader(this.p, this.sv); gl.attachShader(this.p, this.sf); gl.linkProgram(this.p);
    this.ready = false; this.loc = new Map(); this.units = new Map(); pending.push(this);
  }
  poll() { return !caps.par || gl.getProgramParameter(this.p, caps.par.COMPLETION_STATUS_KHR); }
  finish() {
    if (this.ready) return this;
    if (!gl.getProgramParameter(this.p, gl.LINK_STATUS)) {
      const L = [gl.getShaderInfoLog(this.sv), gl.getShaderInfoLog(this.sf), gl.getProgramInfoLog(this.p)].filter(Boolean).join('\n');
      const m = /ERROR: \d+:(\d+)/.exec(L), src = gl.getShaderInfoLog(this.sv) ? this.vsrc : this.fsrc;
      const ln = m ? +m[1] : 0, ctx = src.split('\n').slice(Math.max(0, ln - 3), ln + 2).map((l, i) => (Math.max(0, ln - 3) + i + 1) + ': ' + l).join('\n');
      throw new Error(`shader ${this.name}\n${L}\n${ctx}`);
    }
    const n = gl.getProgramParameter(this.p, gl.ACTIVE_UNIFORMS); let unit = 0; gl.useProgram(this.p); cur = this;
    for (let i = 0; i < n; i++) {
      const a = gl.getActiveUniform(this.p, i); if (!a) continue; const l = gl.getUniformLocation(this.p, a.name); if (!l) continue;
      const nm = a.name.replace(/\[0\]$/, ''); this.loc.set(nm, l);
      if (SAMPLERS.has(a.type)) { this.units.set(nm, unit); gl.uniform1i(l, unit++); }
    }
    const b = gl.getUniformBlockIndex(this.p, 'Frame'); if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(this.p, b, 0);
    this.ready = true; this.vsrc = this.fsrc = null; gl.deleteShader(this.sv); gl.deleteShader(this.sf); return this;
  }
  use() { if (!this.ready) this.finish(); if (cur !== this) { gl.useProgram(this.p); cur = this; } return this; }
  tex(n, t) { const u = this.units.get(n); if (u === undefined) return this; bindTex(u, t); return this; }
  i(n, v) { const l = this.loc.get(n); if (l) gl.uniform1i(l, v); return this; }
  f(n, a, b, c, d) {
    const l = this.loc.get(n); if (!l) return this;
    if (b === undefined) gl.uniform1f(l, a); else if (c === undefined) gl.uniform2f(l, a, b); else if (d === undefined) gl.uniform3f(l, a, b, c); else gl.uniform4f(l, a, b, c, d); return this;
  }
  v4(n, arr) { const l = this.loc.get(n); if (l) gl.uniform4fv(l, arr); return this; }
  v3(n, arr) { const l = this.loc.get(n); if (l) gl.uniform3fv(l, arr); return this; }
  m4(n, m) { const l = this.loc.get(n); if (l) gl.uniformMatrix4fv(l, false, m); return this; }
}
let cur = null, SAMPLERS = new Set();
export function program(name, vs, fs, defs) {
  if (!SAMPLERS.size) for (const k of ['SAMPLER_2D', 'SAMPLER_3D', 'SAMPLER_CUBE', 'SAMPLER_2D_SHADOW', 'SAMPLER_2D_ARRAY', 'SAMPLER_2D_ARRAY_SHADOW', 'INT_SAMPLER_2D', 'UNSIGNED_INT_SAMPLER_2D', 'UNSIGNED_INT_SAMPLER_2D_ARRAY']) SAMPLERS.add(gl[k]);
  return new Program(name, vs, fs, defs);
}
export async function finishPrograms(onStep) {
  const all = pending.splice(0), n = all.length; let done = 0;
  while (all.length) {
    for (let i = all.length - 1; i >= 0; i--) if (all[i].poll()) { all[i].finish(); all.splice(i, 1); done++; }
    onStep && onStep(done / n); if (all.length) await new Promise(r => setTimeout(r, 16));
  }
}
const FSV = `out vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,.5,1.);}`;
export const fsProgram = (name, fs, defs) => program(name, FSV, fs, defs);
let emptyVAO = null;
export function drawFS() { if (!emptyVAO) emptyVAO = gl.createVertexArray(); gl.bindVertexArray(emptyVAO); gl.drawArrays(gl.TRIANGLES, 0, 3); }

// ---------- textures
const bound = [];
let active = -1;
export function bindTex(u, t) { if (bound[u] === t) return; if (active !== u) { gl.activeTexture(gl.TEXTURE0 + u); active = u; } gl.bindTexture(t.target, t.t); bound[u] = t; }
const F = {
  rgba8: ['RGBA8', 'RGBA', 'UNSIGNED_BYTE', 4], srgb8: ['SRGB8_ALPHA8', 'RGBA', 'UNSIGNED_BYTE', 4], rgb10: ['RGB10_A2', 'RGBA', 'UNSIGNED_INT_2_10_10_10_REV', 4], r8: ['R8', 'RED', 'UNSIGNED_BYTE', 1], rg8: ['RG8', 'RG', 'UNSIGNED_BYTE', 2],
  rgba16f: ['RGBA16F', 'RGBA', 'HALF_FLOAT', 8], rg16f: ['RG16F', 'RG', 'HALF_FLOAT', 4], r16f: ['R16F', 'RED', 'HALF_FLOAT', 2], r11: ['R11F_G11F_B10F', 'RGB', 'HALF_FLOAT', 4], rgba32f: ['RGBA32F', 'RGBA', 'FLOAT', 16], r32f: ['R32F', 'RED', 'FLOAT', 4], rg32f: ['RG32F', 'RG', 'FLOAT', 8],
  d32: ['DEPTH_COMPONENT32F', 'DEPTH_COMPONENT', 'FLOAT', 4], d24: ['DEPTH_COMPONENT24', 'DEPTH_COMPONENT', 'UNSIGNED_INT', 4], d16: ['DEPTH_COMPONENT16', 'DEPTH_COMPONENT', 'UNSIGNED_SHORT', 2], rgba16ui: ['RGBA16UI', 'RGBA_INTEGER', 'UNSIGNED_SHORT', 8], rgba8ui: ['RGBA8UI', 'RGBA_INTEGER', 'UNSIGNED_BYTE', 4],
};
export function texture({ w, h = w, d = 0, fmt = 'rgba8', data = null, filter = 'linear', wrap = 'clamp', wrapS = null, mips = false, aniso = 0, compare = false, vol = false, levels = 0 }) {
  const target = d ? (vol ? gl.TEXTURE_3D : gl.TEXTURE_2D_ARRAY) : gl.TEXTURE_2D, t = gl.createTexture(), f = F[fmt], T = { t, target, w, h, d, fmt, mips };
  bindTex(0, T); T.levels = mips ? levels || Math.floor(Math.log2(Math.max(w, h))) + 1 : 1;
  if (d) gl.texStorage3D(target, T.levels, gl[f[0]], w, h, d); else gl.texStorage2D(target, T.levels, gl[f[0]], w, h);
  if (data) { if (d) gl.texSubImage3D(target, 0, 0, 0, 0, w, h, d, gl[f[1]], gl[f[2]], data); else gl.texSubImage2D(target, 0, 0, 0, w, h, gl[f[1]], gl[f[2]], data); }
  const lin = filter === 'linear', W = { clamp: gl.CLAMP_TO_EDGE, repeat: gl.REPEAT, mirror: gl.MIRRORED_REPEAT }[wrap];
  gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, lin ? gl.LINEAR : gl.NEAREST);
  gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, mips ? (lin ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST_MIPMAP_NEAREST) : lin ? gl.LINEAR : gl.NEAREST);
  gl.texParameteri(target, gl.TEXTURE_WRAP_S, wrapS === 'repeat' ? gl.REPEAT : W); gl.texParameteri(target, gl.TEXTURE_WRAP_T, W); if (d && vol) gl.texParameteri(target, gl.TEXTURE_WRAP_R, W);
  if (compare) { gl.texParameteri(target, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(target, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); }
  if (aniso && caps.aniso) gl.texParameterf(target, caps.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(aniso, caps.maxAniso));
  if (data && mips) gl.generateMipmap(target);
  return T;
}
export function upload(T, data, x = 0, y = 0, w = T.w, h = T.h, layer = 0) {
  bindTex(0, T); const f = F[T.fmt];
  if (T.d) { if (data.width) gl.texSubImage3D(T.target, 0, x, y, layer, w, h, 1, gl[f[1]], gl[f[2]], data); else gl.texSubImage3D(T.target, 0, x, y, layer, w, h, 1, gl[f[1]], gl[f[2]], data); }
  else gl.texSubImage2D(T.target, 0, x, y, w, h, gl[f[1]], gl[f[2]], data);
}
export function genMips(T) { bindTex(0, T); gl.generateMipmap(T.target); }
export function freeTex(T) { if (!T) return; for (let i = 0; i < bound.length; i++) if (bound[i] === T) bound[i] = null; gl.deleteTexture(T.t); }

// ---------- render targets
export function target(colors, depth = null, layer = -1, level = 0) {
  const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  const att = (a, T) => T.d ? gl.framebufferTextureLayer(gl.FRAMEBUFFER, a, T.t, level, Math.max(0, layer)) : gl.framebufferTexture2D(gl.FRAMEBUFFER, a, gl.TEXTURE_2D, T.t, level);
  colors.forEach((c, i) => att(gl.COLOR_ATTACHMENT0 + i, c)); if (depth) att(gl.DEPTH_ATTACHMENT, depth);
  if (colors.length) gl.drawBuffers(colors.map((_, i) => gl.COLOR_ATTACHMENT0 + i)); else { gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); }
  const s = gl.checkFramebufferStatus(gl.FRAMEBUFFER); if (s !== gl.FRAMEBUFFER_COMPLETE) throw new Error('framebuffer ' + s.toString(16) + ' ' + colors.map(c => c.fmt));
  const b = colors[0] || depth; return { f, w: Math.max(1, b.w >> level), h: Math.max(1, b.h >> level), colors, depth };
}
export function bindTarget(R, w, h) { gl.bindFramebuffer(gl.FRAMEBUFFER, R ? R.f : null); gl.viewport(0, 0, R ? R.w : w, R ? R.h : h); }
export function freeTarget(R, tex = true) { if (!R) return; gl.deleteFramebuffer(R.f); if (tex) { R.colors.forEach(freeTex); if (R.depth) freeTex(R.depth); } }

// ---------- vertex arrays. attrs: [loc, size, type, normalized, stride, offset, divisor, integer]
export function buffer(data, usage) { const b = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, usage || gl.STATIC_DRAW); return b; }
export function vao(sets, index) {
  const v = gl.createVertexArray(); gl.bindVertexArray(v);
  for (const [buf, attrs] of sets) { gl.bindBuffer(gl.ARRAY_BUFFER, buf); attribs(attrs); }
  if (index) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index); gl.bindVertexArray(null); return v;
}
export function attribs(attrs) {
  for (const [loc, size, type, norm, stride, off, div, int] of attrs) {
    gl.enableVertexAttribArray(loc); if (int) gl.vertexAttribIPointer(loc, size, gl[type], stride, off); else gl.vertexAttribPointer(loc, size, gl[type], norm, stride, off); if (div) gl.vertexAttribDivisor(loc, div);
  }
}
export function indexBuffer(data) { const b = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data, gl.STATIC_DRAW); return b; }

export function depthState(test, write) { if (test) { gl.enable(gl.DEPTH_TEST); gl.depthFunc(test === 'eq' ? gl.EQUAL : caps.rz ? gl.GEQUAL : gl.LEQUAL); } else gl.disable(gl.DEPTH_TEST); gl.depthMask(!!write); }
export const farZ = () => caps.rz ? 0 : 1;
