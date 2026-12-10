/**
 * WebGL post-processing pass. The 2D scene is uploaded as a texture and
 * pushed through one shader: RGB split, barrel warp, wobble, kaleidoscope,
 * pixelation, slicing, double vision, hue/contrast grading, scanlines,
 * noise, strobe and vignette. All driven by the drinks.
 */

const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uRes;
uniform vec2 uShake;
uniform vec3 uTint;
uniform float uTime;
uniform float uRgb;
uniform float uWarp;
uniform float uZoom;
uniform float uKaleido;
uniform float uPixel;
uniform float uGhost;
uniform float uInvert;
uniform float uHue;
uniform float uSat;
uniform float uBright;
uniform float uContrast;
uniform float uStrobe;
uniform float uNoise;
uniform float uScan;
uniform float uVignette;
uniform float uSlice;
uniform float uWobble;
uniform float uGrain;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

vec3 hueRotate(vec3 c, float a) {
  const vec3 k = vec3(0.57735);
  float ca = cos(a);
  return c * ca + cross(k, c) * sin(a) + k * dot(k, c) * (1.0 - ca);
}

void main() {
  vec2 uv = vUv;
  uv += uShake;

  vec2 p = uv - 0.5;
  float r2 = dot(p, p);
  uv = 0.5 + p * (1.0 + uWarp * r2 * 1.8);

  uv.x += sin(uv.y * 21.0 + uTime * 2.6) * uWobble * 0.012;
  uv.y += cos(uv.x * 17.0 + uTime * 2.1) * uWobble * 0.009;

  if (uKaleido > 0.001) {
    vec2 kp = uv - 0.5;
    float r = length(kp);
    float a = atan(kp.y, kp.x);
    float seg = 6.2831853 / 10.0;
    a = mod(a + uTime * 0.08, seg);
    a = abs(a - seg * 0.5) + 0.12;
    vec2 kuv = vec2(cos(a), sin(a)) * r + 0.5;
    uv = mix(uv, kuv, uKaleido);
  }

  uv = (uv - 0.5) / max(0.2, uZoom) + 0.5;

  if (uPixel > 0.001) {
    vec2 cells = mix(uRes, vec2(96.0, 54.0), uPixel);
    uv = (floor(uv * cells) + 0.5) / cells;
  }

  if (uSlice > 0.001) {
    float rows = 28.0;
    float row = floor(uv.y * rows);
    float t = floor(uTime * 11.0);
    float sh = (hash(vec2(row, t)) - 0.5) * uSlice * 0.11;
    if (hash(vec2(row + 3.0, t)) > 0.68) uv.x += sh;
  }

  vec2 dir = normalize(vec2(0.85, 0.4)) * uRgb * 0.012;
  vec3 col;
  col.r = texture2D(uTex, uv + dir).r;
  col.g = texture2D(uTex, uv).g;
  col.b = texture2D(uTex, uv - dir).b;

  if (uGhost > 0.001) {
    vec3 g1 = texture2D(uTex, uv + vec2(0.018, 0.004) * uGhost).rgb;
    vec3 g2 = texture2D(uTex, uv - vec2(0.014, 0.007) * uGhost).rgb;
    col = mix(col, max(max(col, g1), g2 * 0.8), 0.65);
  }

  // slow drifting interference bands
  col += uGrain * 0.08 * sin(uv.y * 90.0 - uTime * 1.7);

  col = hueRotate(col, uHue);
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(l), col, uSat);
  col = (col - 0.5) * uContrast + 0.5;
  col *= uBright;
  col *= uTint;
  col = mix(col, 1.0 - col, uInvert);

  float scan = 0.5 + 0.5 * sin(uv.y * uRes.y * 1.15);
  col *= 1.0 - uScan * 0.18 * scan;

  float n = hash(uv * uRes + fract(uTime) * 91.7);
  col += (n - 0.5) * uNoise;

  col *= 1.0 - uStrobe;

  vec2 vc = vUv - 0.5;
  float vig = smoothstep(0.92, 0.22, length(vc));
  col *= mix(1.0, vig, uVignette);

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

const UNIFORMS = [
  'uRgb', 'uWarp', 'uZoom', 'uKaleido', 'uPixel', 'uGhost', 'uInvert',
  'uHue', 'uSat', 'uBright', 'uContrast', 'uStrobe', 'uNoise', 'uScan',
  'uVignette', 'uSlice', 'uWobble', 'uGrain',
];

export class PostFX {
  constructor(canvas) {
    this.ok = false;
    this.canvas = canvas;
    const gl = canvas.getContext('webgl', {
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    if (!gl) return;
    this.gl = gl;

    const compile = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        console.error('shader', gl.getShaderInfoLog(s));
        return null;
      }
      return s;
    };
    const vs = compile(gl.VERTEX_SHADER, VERT);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return;
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error('link', gl.getProgramInfoLog(prog));
      return;
    }
    this.prog = prog;
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    this.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);

    this.u = {};
    for (const name of UNIFORMS) this.u[name] = gl.getUniformLocation(prog, name);
    this.u.uTime = gl.getUniformLocation(prog, 'uTime');
    this.u.uRes = gl.getUniformLocation(prog, 'uRes');
    this.u.uShake = gl.getUniformLocation(prog, 'uShake');
    this.u.uTint = gl.getUniformLocation(prog, 'uTint');
    this.u.uTex = gl.getUniformLocation(prog, 'uTex');
    gl.uniform1i(this.u.uTex, 0);
    this.ok = true;
    this.w = 0;
    this.h = 0;
  }

  resize(w, h) {
    if (!this.ok) return;
    this.canvas.width = w;
    this.canvas.height = h;
    this.gl.viewport(0, 0, w, h);
    this.w = w;
    this.h = h;
  }

  render(source, p) {
    if (!this.ok) return;
    const gl = this.gl;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.uniform2f(this.u.uRes, this.w, this.h);
    gl.uniform2f(this.u.uShake, p.shakeX || 0, p.shakeY || 0);
    gl.uniform3f(this.u.uTint, p.tint[0], p.tint[1], p.tint[2]);
    gl.uniform1f(this.u.uTime, p.time);
    for (const name of UNIFORMS) {
      const key = name[1].toLowerCase() + name.slice(2);
      gl.uniform1f(this.u[name], p[key] ?? (name === 'uVignette' ? 0.7 : 0));
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
