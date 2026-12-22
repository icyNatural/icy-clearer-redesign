// Frost on a pane of glass, solved live. The ice is Kobayashi's phase-field model of dendritic solidification
// (Physica D 63, 1993) with six-fold anisotropy; each patch of frost keeps the orientation of the grain it grew from.
// Warmth from a pointer melts it. When the warmth fades the surviving edges freeze inwards again.
import { program, quad, params, calm, loadImage } from './gl';

const STEP = `
in vec2 uv; out vec4 o; uniform sampler2D s; uniform vec2 n; uniform float time, first, fade; uniform vec3 born; uniform vec4 finger[4]; uniform vec4 press[4];
const float DX = .03, DT = .0002, TAU = .0003, EPS = .0088, DELTA = .05, K = 1.9, ALPHA = .9, GAMMA = 10.;
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec4 at(ivec2 i){ return texelFetch(s, clamp(i, ivec2(0), ivec2(n) - 1), 0); }
vec2 flux(vec2 g, float a){ // returns ε²∇p + rotated anisotropy term, as a vector
  float th = atan(g.y, g.x) - a, e = EPS * (1. + DELTA * cos(6. * th)), d = -EPS * DELTA * 6. * sin(6. * th);
  return e * e * g + e * d * vec2(-g.y, g.x);
}
void main(){
  ivec2 i = ivec2(gl_FragCoord.xy); vec4 c = at(i), E = at(i + ivec2(1,0)), W = at(i - ivec2(1,0)), N = at(i + ivec2(0,1)), S = at(i - ivec2(0,1));
  vec4 NE = at(i + 1), SW = at(i - 1), NW = at(i + ivec2(-1,1)), SE = at(i + ivec2(1,-1));
  float a = c.a;
  if (c.r < .04) { vec4 b = c; if (E.r > b.r) b = E; if (W.r > b.r) b = W; if (N.r > b.r) b = N; if (S.r > b.r) b = S; if (NE.r > b.r) b = NE; if (SW.r > b.r) b = SW; if (NW.r > b.r) b = NW; if (SE.r > b.r) b = SE; if (b.r > .04) a = b.a; }
  vec2 fe = flux(vec2(E.r - c.r, (N.r + NE.r - S.r - SE.r) * .25) / DX, a), fw = flux(vec2(c.r - W.r, (N.r + NW.r - S.r - SW.r) * .25) / DX, a);
  vec2 fn = flux(vec2((E.r + NE.r - W.r - NW.r) * .25, N.r - c.r) / DX, a), fs = flux(vec2((E.r + SE.r - W.r - SW.r) * .25, c.r - S.r) / DX, a);
  float div = (fe.x - fw.x + fn.y - fs.y) / DX;
  float m = ALPHA / 3.14159 * atan(GAMMA * (1. - c.g)), p = c.r;
  float dp = (1. - smoothstep(.09, .13, c.b)) * DT / TAU * (div + p * (1. - p) * (p - .5 + m + .16 * (hash(gl_FragCoord.xy + time) - .5)));
  float warm = c.b;
  warm += (.25 * (E.b + W.b + N.b + S.b) - warm) * .06;
  if (first > .5) {
    warm *= fade;
    vec2 q = gl_FragCoord.xy;
    for (int k = 0; k < 4; k++) { if (press[k].x <= 0.) continue; vec2 A = finger[k].xy, B = finger[k].zw - A; float l = clamp(dot(q - A, B) / max(dot(B, B), 1e-4), 0., 1.), d = length(q - A - B * l);
      warm = max(warm, press[k].x * smoothstep(press[k].y, press[k].y * .35, d)); }
  }
  float hot = smoothstep(.11, .17, warm);
  // deposited frost does not thin out by itself: only warmth takes it away
  p = mix(clamp(p + (p > .5 ? max(dp, 0.) : dp), 0., 1.), 0., hot * .22);
  // no heat crosses the edge of a melt until it has gone cold again (otherwise the frost around it thickens into a slab)
  float side = step(.1, c.b);
  #define G(q) mix(c.g, q.g, 1. - abs(step(.1, q.b) - side))
  float lap = (G(E) + G(W) + G(N) + G(S)) * .6667 + (G(NE) + G(NW) + G(SE) + G(SW)) * .16667 - 3.3333 * c.g;
  float T = c.g + DT / (DX * DX) * lap + K * max(p - c.r, 0.);
  T = mix(T, 0., smoothstep(.15, .19, warm) * .12);
  // water that has just gone cold again starts new crystals of its own
  if (first > .5 && warm < .1 && warm > .025 && c.g < .3 && p < .1 && distance(gl_FragCoord.xy, born.xy) < 2.1) { p = 1.; a = born.z; }
  o = vec4(p, T, warm, a);
}`;

const VIEW = `
in vec2 uv; out vec4 o; uniform sampler2D s, photo; uniform vec2 n, size; uniform vec4 rect; uniform float lod, fog, wall, tint, shade, exposure, ready;
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+1.), f.x), f.y); }
vec4 soft(vec2 u){ vec2 p = u * n - .5, i = floor(p), f = p - i; f = f*f*(3.-2.*f); return texture(s, (i + f + .5) / n); }
vec3 pic(vec2 u, float l){ vec2 q = (u - rect.xy) / rect.zw; q.y = 1. - q.y; q = abs(q); q = mix(q, 2. - q, step(1., q)); return textureLod(photo, q, l).rgb; }
vec3 haze(vec2 u){ vec3 c = vec3(0); vec2 r = vec2(.035, .035 * size.x / size.y); for (int k = 0; k < 7; k++) { float a = float(k) * .8976 + .4; c += pic(u + r * vec2(cos(a), sin(a)) * (k == 0 ? 0. : 1.), lod); } return c / 7.; }
void main(){
  vec2 e = 1. / n; vec4 c = soft(uv);
  float px = soft(uv + vec2(e.x, 0)).r - soft(uv - vec2(e.x, 0)).r, py = soft(uv + vec2(0, e.y)).r - soft(uv - vec2(0, e.y)).r;
  vec2 g = vec2(px, py);
  // fine crystal grain that runs along each grain's own axis
  float ca = cos(c.a), sa = sin(c.a); vec2 q = mat2(ca, -sa, sa, ca) * (uv * n);
  float grain = noise(q * vec2(.9, 3.2)) * .6 + noise(q * vec2(2.2, 7.)) * .4;
  float ice = smoothstep(.25, .8, c.r), clear = smoothstep(.05, .24, c.b), mist = fog * (1. - clear);
  // left of the photograph the glass meets a wall of ice
  float inside = smoothstep(rect.x - wall, rect.x + wall * shade, uv.x);
  float below = smoothstep(rect.y - wall, rect.y + wall * .8, uv.y); inside *= below;
  float R = rect.x + rect.z, T = rect.y + rect.w; if (R < .995) inside *= smoothstep(R + wall, R - wall * .6, uv.x); if (T < .995) inside *= smoothstep(T + wall, T - wall * .6, uv.y);
  vec2 bend = -g * (.018 + .014 * grain) * vec2(1., size.x / size.y);
  vec3 sharp = pic(uv + bend * .6, 0.) * exposure, blur = haze(uv + bend * 1.6) * exposure;
  vec3 pale = vec3(.80, .875, .905), deep = vec3(.56, .69, .76);
  float hoar = noise(q * vec2(.35, 1.6) + 40.) * noise(uv * n * 1.7);
  vec3 behind = mix(sharp, mix(blur, vec3(.90, .945, .965), .42 + hoar * .5), mist);
  vec3 L = normalize(vec3(-.55, .65, .6)), nrm = normalize(vec3(-g * 2.1 + (grain - .5) * .5, 1.));
  float lit = dot(nrm, L), spec = pow(max(dot(reflect(-L, nrm), vec3(0, 0, 1)), 0.), 14.);
  float lum = dot(blur, vec3(.3, .59, .11));
  vec3 frost = mix(deep, vec3(.985, .995, 1.), smoothstep(.15, .80, lit)) * (.93 + .09 * lum) + spec * .30;
  frost = mix(frost, blur, .10);
  vec3 col = mix(behind, frost, ice * (.80 + .14 * grain));
  // the bead of water at the edge of a melt
  float rim = clear * (1. - clear) * 4.; vec2 w = vec2(dFdx(c.b), dFdy(c.b)); col += rim * .10 * (dot(normalize(w + 1e-5), vec2(-.6, .8)) * .8 + .2);
  vec3 slab = mix(mix(pale, mix(haze(uv), vec3(.9, .945, .965), .35), tint), frost, .25 + ice * .5) + (noise(uv * size * .012) - .5) * .02;
  col = mix(slab, col, inside);
  col += (hash(gl_FragCoord.xy) - .5) * .008;
  o = vec4(col, ready);
}`;

export type PaneOptions = {
  /** where the photograph sits, in CSS pixels, for a pane of this size. Default: cover. */
  place?: (w: number, h: number, aspect: number) => { x: number; y: number; w: number; h: number };
  onClear?: (share: number) => void; seeds?: number; refreeze?: number; delay?: number; wall?: number; tint?: number; /** how far ice reaches over the photograph's left side, for text */ shade?: number;
};
type Finger = { x: number; y: number; px: number; py: number; heat: number; r: number; down: boolean; used: boolean; since: number };

export class Pane {
  private gl: WebGL2RenderingContext; private stepP; private viewP; private tex: WebGLTexture[] = []; private fb: WebGLFramebuffer[] = []; private photo: WebGLTexture;
  private n = [0, 0]; private k = 0; private raf = 0; private last = 0; private awake = 0; private aspect = 1; private ready = 0; private t0 = 0; private bright = 1;
  private fingers = new Map<number, Finger>(); private seen = new Float32Array(32 * 20); private warmth = new Float32Array(32 * 20); private visible = true; private budget = 10; private slow = 0;
  share = 0; frames = 0;
  // long enough for the last warmth to fade and the fronds to close again; then the solver sleeps
  private get linger() { return (this.opt.refreeze ?? 5.5) * 3.5 + 8; }
  constructor(private canvas: HTMLCanvasElement, private opt: PaneOptions = {}) {
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: false, antialias: false, powerPreference: 'high-performance' });
    if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) throw new Error('This browser cannot grow frost.');
    gl.getExtension('OES_texture_float_linear');
    this.gl = gl; quad(gl); this.stepP = program(gl, STEP); this.viewP = program(gl, VIEW); this.photo = gl.createTexture()!;
    new ResizeObserver(() => this.fit()).observe(canvas);
    new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; if (this.visible) this.wake(1); }).observe(canvas);
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); cancelAnimationFrame(this.raf); canvas.dataset.lost = ''; });
    this.fit(); this.listen();
  }

  async show(src: string, brightness = 1) {
    const image = await loadImage(src), gl = this.gl; this.bright = brightness;
    this.aspect = image.naturalWidth / image.naturalHeight;
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.photo); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D); params(gl, gl.TEXTURE_2D, gl.LINEAR_MIPMAP_LINEAR); this.ready = 1;
    this.freeze();
  }

  /** Lay down fresh seeds and let the frost cross the glass. */
  freeze() {
    const [w, h] = this.n, gl = this.gl, data = new Float32Array(w * h * 4);
    const seed = (x: number, y: number, r = 2.2) => { const a = Math.random() * 1.047; for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const X = Math.round(x) + i, Y = Math.round(y) + j; if (X < 0 || Y < 0 || X >= w || Y >= h || i * i + j * j > r * r) continue; const o = (Y * w + X) * 4; data[o] = 1; data[o + 3] = a; } };
    for (let i = 0; i < w * h; i++) { data[i * 4 + 3] = .3; }
    const count = this.opt.seeds ?? Math.round((w + h) / 34);
    for (let i = 0; i < count; i++) { const e = Math.random() * (2 * w + 2 * h); if (e < w) seed(e, 0); else if (e < 2 * w) seed(e - w, h - 1); else if (e < 2 * w + h) seed(0, e - 2 * w); else seed(w - 1, e - 2 * w - h); }
    for (let i = 0; i < count / 3; i++) seed(Math.random() * w, Math.random() * h, 1.8);
    gl.activeTexture(gl.TEXTURE0); for (const t of this.tex) { gl.bindTexture(gl.TEXTURE_2D, t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.FLOAT, data); }
    this.seen.fill(0); this.warmth.fill(0); this.share = 0; this.t0 = performance.now();
    if (calm()) { for (let i = 0; i < 1500; i++) this.advance(1); this.t0 = -1e6; }
    this.wake(14);
  }
  /** Warm the whole pane at once. */
  clearAll() { const [w, h] = this.n; this.fingers.set(-1, { x: w / 2, y: h / 2, px: w / 2, py: h / 2, heat: 1.6, r: 4, down: true, used: false, since: performance.now() }); setTimeout(() => this.fingers.delete(-1), 1700); this.wake(this.linger + 3); }
  /** Move warmth programmatically (0…1 coordinates, origin top left). */
  touch(id: number, x: number, y: number, r = .06, heat = 1) { const f = this.fingers.get(id), X = x * this.n[0], Y = (1 - y) * this.n[1]; if (f) { f.x = X; f.y = Y; f.heat = heat; f.r = r * this.n[1]; f.used = false; } else this.fingers.set(id, { x: X, y: Y, px: X, py: Y, heat, r: r * this.n[1], down: false, used: false, since: performance.now() }); this.wake(this.linger); }

  private fit() {
    const r = this.canvas.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return; const dpr = Math.min(devicePixelRatio || 1, r.width * r.height > 1.2e6 ? 1.25 : 1.75);
    this.canvas.width = Math.round(r.width * dpr); this.canvas.height = Math.round(r.height * dpr);
    const s = Math.sqrt(230000 / (r.width * r.height)), w = Math.round(r.width * s), h = Math.round(r.height * s), gl = this.gl;
    if (this.n[0] && Math.abs(w / h - this.n[0] / this.n[1]) < .12) { this.wake(1); return; }
    this.n = [w, h]; this.tex.forEach(t => gl.deleteTexture(t)); this.fb.forEach(f => gl.deleteFramebuffer(f)); this.tex = []; this.fb = [];
    gl.activeTexture(gl.TEXTURE0);
    for (let i = 0; i < 2; i++) { const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null); params(gl, gl.TEXTURE_2D, gl.LINEAR); const f = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); this.tex.push(t); this.fb.push(f); }
    if (this.ready) this.freeze();
  }
  private listen() {
    const c = this.canvas, pos = (x: number, y: number) => { const r = c.getBoundingClientRect(); return [(x - r.left) / r.width * this.n[0], (1 - (y - r.top) / r.height) * this.n[1]]; };
    const put = (id: number, cx: number, cy: number, down: boolean, touch: boolean) => {
      const [x, y] = pos(cx, cy); let f = this.fingers.get(id);
      if (!f) { f = { x, y, px: x, py: y, heat: 1, r: 0, down, used: false, since: performance.now() }; this.fingers.set(id, f); }
      if (down && !f.down) f.since = performance.now();
      f.x = x; f.y = y; f.down = down; f.heat = 1; f.r = Math.min(this.n[1], this.n[0]) * (touch ? .085 : .06); f.used = false; this.wake(this.linger);
    };
    c.addEventListener('pointermove', e => { if (e.pointerType !== 'touch') put(e.pointerId, e.clientX, e.clientY, e.buttons > 0, false); });
    c.addEventListener('pointerdown', e => put(e.pointerId, e.clientX, e.clientY, true, e.pointerType === 'touch'));
    for (const n of ['pointerup', 'pointerleave'] as const) c.addEventListener(n, e => { const f = this.fingers.get(e.pointerId); if (f) { f.down = false; if (n === 'pointerleave' || e.pointerType === 'touch') this.fingers.delete(e.pointerId); } });
    // Passive touch listeners keep warming the glass even while the page scrolls under the finger.
    const touches = (e: TouchEvent) => { for (const t of e.changedTouches) put(1000 + t.identifier, t.clientX, t.clientY, true, true); };
    c.addEventListener('touchstart', touches, { passive: true }); c.addEventListener('touchmove', touches, { passive: true });
    for (const n of ['touchend', 'touchcancel'] as const) c.addEventListener(n, e => { for (const t of e.changedTouches) this.fingers.delete(1000 + t.identifier); }, { passive: true });
  }
  wake(seconds: number) { this.awake = Math.max(this.awake, performance.now() + seconds * 1000); if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(t => this.frame(t)); } }

  private advance(steps: number, dt = 0) {
    const gl = this.gl, { pr, u } = this.stepP, [w, h] = this.n; gl.useProgram(pr); gl.viewport(0, 0, w, h); gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE0); gl.uniform1i(u('s'), 0); gl.uniform2f(u('n'), w, h); gl.uniform1f(u('fade'), Math.exp(-dt / (this.opt.refreeze ?? 5.5)));
    const F = new Float32Array(16), P = new Float32Array(16); let i = 0; const now = performance.now();
    if (dt) for (const f of this.fingers.values()) {
      if (i > 3) break; if (f.used && !f.down) continue;
      const held = f.down ? Math.min(1, (now - f.since) / 2600) : 0, r = f.r * (1 + held * 2.2) + (f.heat > 1.5 ? (now - f.since) / 1500 * Math.hypot(w, h) * .75 : 0);
      F.set([f.px, f.py, f.x, f.y], i * 4); P.set([f.heat, r], i * 4); i++; this.trace(f, r); f.px = f.x; f.py = f.y; f.used = true;
    }
    gl.uniform3f(u('born'), Math.random() * w, Math.random() * h, Math.random() * 1.047); gl.uniform4fv(u('finger'), F); gl.uniform4fv(u('press'), P);
    for (let q = 0; q < steps; q++) {
      gl.uniform1f(u('first'), dt && q === 0 ? 1 : 0); gl.uniform1f(u('time'), Math.random() * 1000);
      gl.bindTexture(gl.TEXTURE_2D, this.tex[this.k]); this.k ^= 1; gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb[this.k]); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  }
  // A coarse shadow of the warmth, so the page can know how much has been seen without reading the GPU back.
  private trace(f: Finger, r: number) {
    const [w, h] = this.n; for (let y = 0; y < 20; y++) for (let x = 0; x < 32; x++) { const X = (x + .5) / 32 * w, Y = (y + .5) / 20 * h, bx = f.x - f.px, by = f.y - f.py, l = Math.max(0, Math.min(1, ((X - f.px) * bx + (Y - f.py) * by) / Math.max(1e-4, bx * bx + by * by))); if (Math.hypot(X - f.px - bx * l, Y - f.py - by * l) < r * .8) this.seen[y * 32 + x] = this.warmth[y * 32 + x] = 1; }
    const share = this.seen.reduce((a, b) => a + b, 0) / 640; if (share !== this.share) { this.share = share; this.opt.onClear?.(share); }
  }
  private frame(t: number) {
    this.raf = 0; const dt = Math.min(.1, (t - this.last) / 1000); this.last = t; this.frames++;
    // keep the solver inside its time budget on slower machines
    if (dt > .028) this.slow++; else this.slow = Math.max(0, this.slow - .25); if (this.slow > 12 && this.budget > 4) { this.budget -= 2; this.slow = 0; }
    if (this.ready && this.visible) { const begun = t - this.t0 > (this.opt.delay ?? 0); this.advance(begun ? this.budget : 1, dt || .016); this.draw(begun ? Math.min(1, (t - this.t0 - (this.opt.delay ?? 0)) / 2600) : 0); }
    if (t < this.awake && this.visible) this.raf = requestAnimationFrame(q => this.frame(q));
  }
  draw(fog = 1) {
    const gl = this.gl, { pr, u } = this.viewP, { width: W, height: H } = this.canvas, r = this.canvas.getBoundingClientRect();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.useProgram(pr);
    const cover = (w: number, h: number, a: number) => { const s = Math.max(w / a, h); return { x: (w - s * a) / 2, y: (h - s) / 2, w: s * a, h: s }; };
    const p = (this.opt.place ?? cover)(r.width, r.height, this.aspect);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.photo); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex[this.k]);
    gl.uniform1i(u('s'), 0); gl.uniform1i(u('photo'), 1); gl.uniform2f(u('n'), this.n[0], this.n[1]); gl.uniform2f(u('size'), r.width, r.height);
    gl.uniform4f(u('rect'), p.x / r.width, 1 - (p.y + p.h) / r.height, p.w / r.width, p.h / r.height); gl.uniform1f(u('lod'), 5.2); gl.uniform1f(u('fog'), fog); gl.uniform1f(u('wall'), this.opt.wall ?? 0.0001); gl.uniform1f(u('shade'), this.opt.shade ?? .6); gl.uniform1f(u('tint'), this.opt.tint ?? 0); gl.uniform1f(u('exposure'), this.bright); gl.uniform1f(u('ready'), 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
