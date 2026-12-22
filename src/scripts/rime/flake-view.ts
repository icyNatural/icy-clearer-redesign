// Draws a crystal as ice: the wedge is uploaded as numbers and the shader unfolds the other eleven twelfths.
import { Crystal, RADIUS, wedge, STAGES } from './crystal';
import { program, quad, params } from './gl';

const ICE = `
in vec2 uv; out vec4 o; uniform sampler2D s; uniform float R, zoom, turn, ring, arm, heat; uniform vec2 light, size;
vec2 raw(ivec2 q){ for (int k = 0; k < 6; k++) { if (q.x >= 0 && q.y >= 0) break; q = ivec2(-q.y, q.x + q.y); } if (q.y > q.x) q = q.yx; if (q.x + q.y >= int(R)) return vec2(0); return texelFetch(s, ivec2(q.y, q.x), 0).rg; }
vec2 ice(vec2 P){ float y = P.y / .8660254, x = P.x - y * .5; vec2 f = floor(vec2(x, y)), t = vec2(x, y) - f; ivec2 i = ivec2(f);
  vec2 a = raw(i + ivec2(1,0)), b = raw(i + ivec2(0,1)); return t.x + t.y < 1. ? raw(i) * (1. - t.x - t.y) + a * t.x + b * t.y : raw(i + 1) * (t.x + t.y - 1.) + a * (1. - t.y) + b * (1. - t.x); }
vec3 sky(vec3 d){ float h = d.y * .5 + .5; vec3 c = mix(vec3(.05, .16, .24), vec3(.62, .82, .90), smoothstep(.1, .8, h)); c += vec3(1., .97, .92) * pow(max(dot(d, normalize(vec3(light, .55))), 0.), 24.) * 1.6; c += vec3(1., .36, .12) * pow(max(dot(d, normalize(vec3(-light.x, -light.y - .3, .35))), 0.), 9.) * .45; return c; }
void main(){
  vec2 P = (uv * 2. - 1.) * R * zoom; float cs = cos(turn), sn = sin(turn); P = mat2(cs, -sn, sn, cs) * P;
  float e = .75; vec2 c = ice(P); float hx = ice(P + vec2(e, 0)).r - ice(P - vec2(e, 0)).r, hy = ice(P + vec2(0, e)).r - ice(P - vec2(0, e)).r;
  float body = smoothstep(.12, .42, c.r), glow = 0.;
  vec3 n = normalize(vec3(-vec2(hx, hy) * 1.15, 1.)); mat2 back = mat2(cs, sn, -sn, cs); n.xy = back * n.xy;
  vec3 r = reflect(vec3(0, 0, -1), n), q = refract(vec3(0, 0, -1), n, .763);
  float fres = .06 + .94 * pow(1. - n.z, 2.2), thick = clamp(c.r * .42, 0., 1.);
  vec3 through = mix(vec3(.10, .27, .36), vec3(.55, .78, .87), smoothstep(-.35, .5, dot(q.xy, light) + thick * .42));
  vec3 film = .5 + .5 * cos(6.283 * (thick * 1.6 + vec3(0., .33, .67)));
  vec3 col = mix(through, through * (.75 + .5 * film), .22) * (.72 + thick * .5) + sky(r) * fres + pow(max(dot(r, normalize(vec3(light, .7))), 0.), 40.) * .9;
  float d = length(P); if (ring >= 0.) { float k = exp(-pow((d - ring) / 5.5, 2.)); col += vec3(1., .40, .14) * k * 1.3; glow = k * .10 * step(d, R); }
  { float t = atan(P.y, P.x), k = heat * smoothstep(.55, .42, abs(atan(sin(t - arm), cos(t - arm)))) * smoothstep(R * .05, R * .3, d); col = mix(col, vec3(1., .42, .16) * (.55 + dot(col, vec3(.45))), k * .85); }
  float a = body * (.74 + .26 * clamp(thick + fres, 0., 1.));
  o = vec4(col * a + vec3(1., .4, .14) * glow, max(a, glow));
}`;

export class FlakeView {
  private gl: WebGL2RenderingContext; private p; private data = new Float32Array(wedge.size * wedge.size * 2); private tex; light: [number, number] = [-.5, .6]; turn = 0; ring = -1; arm = 0; heat = 0; zoom = .985;
  crystal?: Crystal;
  constructor(public canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true }); if (!gl) throw new Error('no webgl2'); this.gl = gl;
    quad(gl); this.p = program(gl, ICE); this.tex = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, this.tex); params(gl, gl.TEXTURE_2D, gl.NEAREST);
    this.fit(); new ResizeObserver(() => { if (this.fit() && this.crystal) this.draw(); }).observe(canvas);
  }
  private fit() { const r = this.canvas.getBoundingClientRect(), s = Math.round(Math.min(1400, Math.max(64, r.width) * Math.min(2, devicePixelRatio || 1))); if (this.canvas.width === s) return false; this.canvas.width = this.canvas.height = s; return true; }
  set(crystal: Crystal) { this.crystal = crystal; const { a, c, born } = crystal, d = this.data; for (let i = 0; i < a.length; i++) { d[i * 2] = a[i] ? .35 + Math.min(3, c[i]) : 0; d[i * 2 + 1] = born[i] / STAGES; }
    const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, wedge.size, wedge.size, 0, gl.RG, gl.FLOAT, d); this.draw(); }
  draw() { const gl = this.gl, { pr, u } = this.p, s = this.canvas.width; gl.viewport(0, 0, s, s); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.useProgram(pr); gl.uniform1i(u('s'), 0); gl.uniform1f(u('R'), RADIUS); gl.uniform1f(u('zoom'), this.zoom); gl.uniform1f(u('turn'), this.turn); gl.uniform1f(u('ring'), this.ring); gl.uniform1f(u('arm'), this.arm); gl.uniform1f(u('heat'), this.heat); gl.uniform2f(u('light'), ...this.light); gl.drawArrays(gl.TRIANGLES, 0, 3); }
}

/** Grow a crystal along a path on a canvas, about `seconds` long. Resolves when it is finished. */
export function grow(view: FlakeView, path: (stage: number) => { t: number; h: number }, opts: { seconds?: number; still?: boolean; onTip?: (p: number) => void; signal?: AbortSignal } = {}) {
  const crystal = new Crystal(path(0)); const weather = () => path(crystal.stage);
  return new Promise<Crystal>(done => {
    if (opts.still) { while (!crystal.done) crystal.step(weather()); view.set(crystal); opts.onTip?.(1); done(crystal); return; }
    const t0 = performance.now(), total = (opts.seconds ?? 6) * 1000;
    const tick = (t: number) => { if (opts.signal?.aborted) return; const until = Math.max(crystal.tip, 156 * Math.min(1, (t - t0 + 16) / total)); crystal.run(11, weather, until); view.set(crystal); opts.onTip?.(crystal.progress); if (crystal.done) done(crystal); else requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
}
