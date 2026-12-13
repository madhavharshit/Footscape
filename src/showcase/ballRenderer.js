import { faces } from './football';

// A full-screen triangle covers the canvas. Ray-cast the visible hemisphere
// and use the same panel planes as the worker and the static cover image.
const vertex = `#version 300 es
out vec2 point;
void main() {
  point = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  gl_Position = vec4(point, 0., 1.);
}`;

const fragment = `#version 300 es
precision highp float;
in vec2 point;
uniform float angle;
uniform vec3 planes[32];
uniform vec3 tangent[32];
uniform vec3 bitangent[32];
out vec4 color;

float power(float x, float n) { return pow(max(x, 0.), n); }
void main() {
  float r2 = dot(point, point);
  if (r2 > 1.) discard;
  vec3 pos = vec3(point, sqrt(1. - r2));
  float c = cos(angle - .13), s = sin(angle - .13);
  float ct = cos(-.25), st = sin(-.25);
  mat3 rotation = mat3(ct,st,0., -st,ct,0., 0.,0.,1.) * mat3(c,0.,-s, 0.,1.,0., s,0.,c);
  vec3 p = rotation * pos;
  float first = -2., second = -2.;
  int i = 0, j = 0;
  for (int k = 0; k < 32; k++) {
    float d = dot(p, planes[k]);
    if (d > first) {
      second = first; j = i;
      first = d; i = k;
    } else if (d > second) {
      second = d; j = k;
    }
  }
  float edge = (first - second) * 1.58;
  vec2 uv = vec2(dot(p,tangent[i]), dot(p,bitangent[i])) * vec2(115.,132.);
  uv.x += mod(floor(uv.y), 2.) * .5;
  vec2 grain = fract(uv) - .5;
  float pore = max(0., 1. - 4. * dot(grain,grain));
  float bevel = .92 * exp(-95.*edge) + .14 * exp(-20.*edge);
  vec3 bump = (planes[j]-planes[i])*bevel + (p-planes[i])*.31
    + .56*pore*(grain.x*tangent[i]+grain.y*bitangent[i]);
  vec3 n = normalize(pos + transpose(rotation)*bump);
  float key = max(0., dot(n, vec3(-.49,.76,.43)));
  float spec = dot(n, vec3(-.47,.66,.586));
  float rim = dot(n, vec3(.79,.56,.15));
  float bounce = dot(n, vec3(.58,-.81,.08));
  float shine = 123.*power(spec,12.) + 52.*power(rim,16.) + 32.*power(bounce,16.) - 7.*pore;
  float neon = 228.*power(rim,9.) + 155.*power(bounce,12.) + 100.*power(1.-pos.z,5.);
  float u = p.x - p.y*.47;
  bool logo = u > -.139 && ((u < .163 && p.y > .056 && p.y < .125) ||
    (u < .09 && p.y > -.034 && p.y < .031) || (u < -.057 && p.y > -.128 && p.y <= .031));
  bool lime = (i == 0 && logo) || (i >= 20 && (edge > .054 || (edge > .022 && edge < .032)));
  vec3 base = lime ? vec3(162.,254.,26.) * (i == 0 ? 1. : .33+.72*key+.14*pos.z)
    : vec3(1.,1.1,1.07) * (4.+key*33.+pos.z*4.);
  float seam = clamp((edge-.003)*125.,0.,1.) * (.74+.26*min(1.,edge*30.));
  color = vec4(seam*(base+shine+neon*vec3(.53,1.,.16))/255.,1.);
}`;

function gpuRenderer(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    throw new Error('Football shader unavailable');
  }
  gl.useProgram(program);
  const angle = gl.getUniformLocation(program, 'angle');
  gl.uniform3fv(gl.getUniformLocation(program, 'planes[0]'), faces.flatMap(f => [f.x, f.y, f.z]));
  gl.uniform3fv(gl.getUniformLocation(program, 'tangent[0]'), faces.flatMap(f => f.u));
  gl.uniform3fv(gl.getUniformLocation(program, 'bitangent[0]'), faces.flatMap(f => f.v));
  return {
    draw(radians) {
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.uniform1f(angle, radians);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose() {
      gl.useProgram(null);
      gl.deleteProgram(program);
    },
  };
}

export function createRenderer(canvas, onError) {
  const gl = canvas.getContext('webgl2', { antialias: false, powerPreference: 'low-power' });
  if (gl) return gpuRenderer(gl);

  // Keep CPU rendering off the main thread. Drop stale requests on slow devices.
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  const worker = new Worker(new URL('./football.worker.js', import.meta.url), { type: 'module' });
  let busy = false;
  let pending;
  function draw(angle, moving) {
    if (busy) {
      pending = [angle, moving];
      return;
    }
    busy = true;
    worker.postMessage({ angle, size: moving ? 320 : 800 });
  }
  worker.onmessage = ({ data: { pixels, size } }) => {
    if (canvas.width !== size) canvas.width = canvas.height = size;
    ctx.putImageData(new ImageData(pixels, size, size), 0, 0);
    busy = false;
    if (pending) {
      const latest = pending;
      pending = null;
      draw(...latest);
    }
  };
  worker.onerror = onError;
  return { draw, dispose: () => worker.terminate(), software: true };
}
