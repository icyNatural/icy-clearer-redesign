// The few WebGL2 helpers the ice shares.
export const QUAD = `#version 300 es
in vec2 p; out vec2 uv; void main(){ uv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;
export function program(gl: WebGL2RenderingContext, fragment: string) {
  const pr = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, QUAD], [gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float; precision highp sampler2D; precision highp sampler2DArray;\n' + fragment]] as const) {
    const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
    gl.attachShader(pr, s);
  }
  gl.bindAttribLocation(pr, 0, 'p'); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr) ?? 'link');
  const at = new Map<string, WebGLUniformLocation | null>();
  return { pr, u: (n: string) => { if (!at.has(n)) at.set(n, gl.getUniformLocation(pr, n)); return at.get(n)!; } };
}
export function quad(gl: WebGL2RenderingContext) {
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
}
export function params(gl: WebGL2RenderingContext, target: number, filter: number, wrap: number = gl.CLAMP_TO_EDGE) {
  gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, filter === gl.LINEAR_MIPMAP_LINEAR ? gl.LINEAR : filter);
  gl.texParameteri(target, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(target, gl.TEXTURE_WRAP_T, wrap);
}
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const loadImage = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.decoding = 'async'; i.onload = () => ok(i); i.onerror = no; i.src = src; });
