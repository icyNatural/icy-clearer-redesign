// Hesi — a clip held as a block of time. Every pixel may look at a different moment.
// `lag` is a small field (in seconds) that says how far behind each part of the picture is; touch raises it, time lets it go.
import { program, quad, params, calm } from './gl';

const VIEW = `
in vec2 uv; out vec4 o; uniform sampler2DArray vol; uniform sampler2D lagMap; uniform float head, count, span, mode, fresh; uniform vec2 axis; uniform float gain, gain2;
vec3 at(vec2 p, float t){ float f = mod(t / span, 1.) * count; float a = floor(f), b = mod(a + 1., count); if (a > fresh) a = fresh; if (b > fresh) b = fresh; if (b < a) b = a; return mix(texture(vol, vec3(p, a)).rgb, texture(vol, vec3(p, b)).rgb, fract(f)); }
void main(){
  vec2 p = vec2(uv.x, 1. - uv.y); vec3 c;
  if (mode < .5) { float l = texture(lagMap, uv).r; c = at(p, head - l + span * 8.); float e = fwidth(l) * 1.2; c = mix(c, vec3(1., .42, .15), clamp(e, 0., .28)); }
  else if (mode < 1.5) { float l = dot(uv - .5, axis) * gain; c = at(p, head - l + span * 8.); }
  else { float l = length((uv - axis) * vec2(gain2, 1.)) * gain; c = at(p, head - l + span * 8.); }
  o = vec4(c, 1.);
}`;
export type Clip = { src: string; start?: number; length?: number; crop?: [number, number, number, number]; name: string };
const GW = 72, GH = 48;
export class Hesi {
  private gl: WebGL2RenderingContext; private p; private vol: WebGLTexture | null = null; private lagT: WebGLTexture; private lag = new Float32Array(GW * GH);
  private video = document.createElement('video'); private scratch = document.createElement('canvas'); private count = 84; private fresh = -1; private span = 4; private raf = 0; private last = 0; private head = 0; private token = 0; private w = 0; private h = 0; private visible = true;
  private hands = new Map<number, { x: number; y: number }>(); mode = 0; axis: [number, number] = [1, 0]; gain = 1.6; speed = 1; paused = false; aspect = 16 / 9; onState?: (s: { loaded: number; aspect: number; still: boolean }) => void; onTouch?: () => void;
  constructor(public canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true }); if (!gl) throw new Error('no webgl2'); gl.getExtension('OES_texture_float_linear'); this.gl = gl; quad(gl); this.p = program(gl, VIEW);
    this.lagT = gl.createTexture()!; gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.lagT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, GW, GH, 0, gl.RED, gl.FLOAT, this.lag); params(gl, gl.TEXTURE_2D, gl.LINEAR);
    Object.assign(this.video, { muted: true, playsInline: true, preload: 'auto', crossOrigin: 'anonymous' }); this.video.setAttribute('playsinline', '');
    const pos = (e: PointerEvent) => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: 1 - (e.clientY - r.top) / r.height }; };
    canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); this.hands.set(e.pointerId, pos(e)); if (this.mode === 2) { const q = pos(e); this.axis = [q.x, q.y]; } this.onTouch?.(); this.go(); });
    canvas.addEventListener('pointermove', e => { if (!this.hands.has(e.pointerId)) return; const q = pos(e); this.hands.set(e.pointerId, q); if (this.mode === 1) { const x = q.x - .5, y = q.y - .5, l = Math.hypot(x, y) || 1; this.axis = [x / l, y / l]; this.gain = Math.min(1, l * 2) * Math.min(3.2, this.span * .8); } if (this.mode === 2) this.axis = [q.x, q.y]; });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) canvas.addEventListener(n, e => this.hands.delete((e as PointerEvent).pointerId));
    new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; if (this.visible) this.go(); }).observe(canvas);
    new ResizeObserver(() => this.fit()).observe(canvas);
  }
  private fit() { const r = this.canvas.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); this.canvas.width = Math.min(1600, Math.max(2, Math.round(r.width * d))); this.canvas.height = Math.round(this.canvas.width * r.height / Math.max(1, r.width)); this.draw(); }
  /** Fill the block of time while the clip simply plays: there is no loading screen, the first pass is the clip itself. */
  async load(clip: Clip) {
    const token = ++this.token, v = this.video, gl = this.gl; cancelAnimationFrame(this.raf); this.raf = 0; this.fresh = -1; this.lag.fill(0);
    v.pause(); v.src = clip.src; await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('This clip could not be opened.')); v.load(); }); if (token !== this.token) return;
    const [cx, cy, cw, ch] = clip.crop ?? [0, 0, 1, 1], sw = v.videoWidth * cw, sh = v.videoHeight * ch; this.aspect = sw / sh; const start = clip.start ?? 0, dur = Number.isFinite(v.duration) ? v.duration : 6; this.span = Math.min(clip.length ?? 7, dur - start - .05);
    const area = matchMedia('(max-width: 700px)').matches ? 92000 : 150000; this.w = Math.round(Math.min(sw, Math.sqrt(area * this.aspect))); this.h = Math.round(this.w / this.aspect); this.scratch.width = this.w; this.scratch.height = this.h; this.count = Math.round(Math.min(84, Math.max(24, this.span * 16)));
    if (this.vol) gl.deleteTexture(this.vol); this.vol = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.vol); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, this.w, this.h, this.count); params(gl, gl.TEXTURE_2D_ARRAY, gl.LINEAR); this.onState?.({ loaded: 0, aspect: this.aspect, still: calm() });
    const ctx = this.scratch.getContext('2d', { willReadFrequently: false })!;
    const grab = () => { const k = Math.min(this.count - 1, Math.floor((v.currentTime - start) / this.span * this.count)); if (k <= this.fresh && this.fresh >= 0) return; ctx.drawImage(v, cx * v.videoWidth, cy * v.videoHeight, sw, sh, 0, 0, this.w, this.h); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.vol); for (let i = this.fresh + 1; i <= k; i++) gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, this.w, this.h, 1, gl.RGBA, gl.UNSIGNED_BYTE, this.scratch); this.fresh = k; this.onState?.({ loaded: (k + 1) / this.count, aspect: this.aspect, still: calm() }); };
    const seek = (t: number) => new Promise<void>(ok => { const done = () => { clearTimeout(late); v.removeEventListener('seeked', done); ok(); }, late = setTimeout(done, 900); v.addEventListener('seeked', done); v.currentTime = t; });
    await seek(start + .001); if (token !== this.token) return; grab(); this.head = 0; this.fit();
    let playing = false; if (!calm()) try { await v.play(); playing = true; } catch {}
    if (playing) { let stuck = performance.now(), was = -1; await new Promise<void>(ok => { const step = () => { if (token !== this.token) return ok(); grab(); this.head = this.fresh / this.count * this.span; this.draw(); if (v.currentTime !== was) { was = v.currentTime; stuck = performance.now(); } if (this.fresh >= this.count - 1 || v.ended || performance.now() - stuck > 2500) ok(); else if (v.requestVideoFrameCallback) { let once = false; const n = () => { if (!once) { once = true; step(); } }; v.requestVideoFrameCallback(n); setTimeout(n, 400); } else requestAnimationFrame(step); }; step(); }); v.pause(); }
    for (let i = this.fresh + 1; i < this.count && token === this.token; i++) { await seek(start + (i + .5) / this.count * this.span); if (token !== this.token) return; grab(); if (this.fresh < i) this.fresh = i; }
    if (token !== this.token) return; this.fresh = this.count - 1; this.onState?.({ loaded: 1, aspect: this.aspect, still: calm() }); this.paused = calm(); this.go();
  }
  go() { if (!this.raf && this.fresh >= this.count - 1) { this.last = performance.now(); this.raf = requestAnimationFrame(t => this.frame(t)); } }
  private frame(t: number) { this.raf = 0; const dt = Math.min(.1, (t - this.last) / 1000); this.last = t; if (!this.visible) return;
    const running = !this.paused || this.hands.size > 0; if (running) this.head += dt * this.speed; this.relax(dt * (running ? 1 : 0)); this.draw(); if (running || this.lag.some(v => v > .01)) this.raf = requestAnimationFrame(q => this.frame(q)); }
  private relax(dt: number) {
    const L = this.lag, asp = this.aspect; let any = this.hands.size > 0; if (!any) for (let i = 0; i < L.length; i += 7) if (L[i] > .002) { any = true; break; } if (!any) { L.fill(0); return; }
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { const i = y * GW + x; let near = 0; for (const h of this.hands.values()) { const dx = (x / (GW - 1) - h.x) * asp, dy = y / (GH - 1) - h.y; near = Math.max(near, Math.exp(-(dx * dx + dy * dy) / .034)); } const held = this.mode === 0 ? near : 0; L[i] = Math.min(this.span * .85, L[i] + dt * this.speed * held); L[i] -= L[i] * (1 - held) * Math.min(1, dt * 1.15); }
    const c = new Float32Array(L); for (let y = 1; y < GH - 1; y++) for (let x = 1; x < GW - 1; x++) { const i = y * GW + x; L[i] = c[i] * .6 + (c[i - 1] + c[i + 1] + c[i - GW] + c[i + GW]) * .1; }
  }
  draw() { if (!this.vol || this.fresh < 0) return; const gl = this.gl, { pr, u } = this.p; gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.useProgram(pr); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.vol); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.lagT); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, GW, GH, gl.RED, gl.FLOAT, this.lag); gl.uniform1i(u('vol'), 0); gl.uniform1i(u('lagMap'), 1); gl.uniform1f(u('head'), this.head); gl.uniform1f(u('count'), this.count); gl.uniform1f(u('span'), this.span); gl.uniform1f(u('mode'), this.mode); gl.uniform1f(u('fresh'), this.fresh); gl.uniform2f(u('axis'), ...this.axis); gl.uniform1f(u('gain'), this.gain); gl.uniform1f(u('gain2'), this.aspect); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  scrub(p: number) { this.head = p * this.span; this.paused = true; this.draw(); }
  get place() { return (this.head % this.span) / this.span; }
  still() { this.draw(); return new Promise<Blob>(ok => this.canvas.toBlob(b => ok(b!), 'image/png')); }
}
