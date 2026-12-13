// A truncated icosahedron projected onto a sphere. The two closest panel
// planes at each surface point give both the seam distance and its normal.
const dot = (a, b) => a.reduce((sum, n, i) => sum + n * b[i], 0);
const unit = v => v.map(n => n / Math.sqrt(dot(v, v)));
const cross = ([a, b, c], [x, y, z]) => [b*z-c*y, c*x-a*z, a*y-b*x];

function panels() {
  const phi = (1 + Math.sqrt(5)) / 2;
  const vertices = [];
  for (const i of [-1, 1]) for (const j of [-phi, phi]) {
    vertices.push([0,i,j], [j,0,i], [i,j,0]);
  }
  const triangles = [];
  for (const [i, a] of vertices.entries()) {
    for (const [j, b] of vertices.entries()) {
      if (j <= i || dot(a, b) < 1) continue;
      for (const c of vertices.slice(j+1)) {
        if (dot(b,c) > 1 && dot(c,a) > 1) triangles.push(unit(a.map((n,k) => n+b[k]+c[k])));
      }
    }
  }
  // Face the first hexagon towards the camera and put one of its
  // neighbours at twelve o'clock. Pentagons sit slightly further out.
  const front = triangles[0];
  const right = unit(cross(vertices[0], front));
  const up = cross(front, right);
  const corner = vertices[0].map((n,i) => (2*n + vertices[1][i])/3);
  const scale = dot(front, corner) / dot(unit(vertices[0]), corner);
  return [...triangles, ...vertices.map(unit)].map((v, i) => {
    const [x,y,z] = [right, up, front].map(axis => dot(v,axis) * (i < 20 ? 1 : scale));
    const a = unit(cross(Math.abs(y) > .9 ? [1,0,0] : [0,1,0], v));
    const b = cross(v,a);
    return { x,y,z, u:[dot(a,right), dot(a,up), dot(a,front)], v:[dot(b,right), dot(b,up), dot(b,front)] };
  });
}
export const faces = panels();
const clamp = n => Math.min(1, Math.max(0, n));

// Slanted F printed on the front panel.
function monogram(x, y) {
  const u = x - y*.47;
  return (u > -.139 && u < .163 && y > .056 && y < .125) ||
    (u > -.139 && u < .09 && y > -.034 && y < .031) ||
    (u > -.139 && u < -.057 && y > -.128 && y <= .031);
}

export function paintBall(pixels, size, angle = 0) {
  const tilt = -.25;
  const cos = Math.cos(tilt), sin = Math.sin(tilt);
  const ca = Math.cos(angle - .13), sa = Math.sin(angle - .13);
  const light = n => Math.max(0,n);
  const radius = size/2 - 1;
  for (let row = 0; row < size; row++) {
    const y = (size/2-row-.5)/radius;
    for (let col = 0; col < size; col++) {
      const x = (col+.5-size/2)/radius;
      const r2 = x*x+y*y;
      if (r2 > 1) continue;
      const z = Math.sqrt(1-r2);
      const dx = ca*x + sa*z, dz = ca*z - sa*x;
      const X = dx*cos-y*sin, Y = dx*sin+y*cos;
      let best = -2, second = -2, panel = 0, other = 0;
      for (let i = 0; i < faces.length; i++) {
        const f = faces[i];
        const d = X*f.x + Y*f.y + dz*f.z;
        if (d > best) {
          second = best; other = panel;
          best = d; panel = i;
        } else if (d > second) {
          second = d; other = i;
        }
      }
      const f = faces[panel], g = faces[other];
      const edge = (best-second)*1.58;
      const u = X*f.u[0]+Y*f.u[1]+dz*f.u[2];
      const v = X*f.v[0]+Y*f.v[1]+dz*f.v[2];
      // Leather grain and rounded, pressed panel edges.
      const ux = u*115, vy = v*132;
      const gx = ux + (Math.floor(vy)&1)*.5;
      const a = gx-Math.floor(gx)-.5, b = vy-Math.floor(vy)-.5;
      const pore = clamp(1-4*(a*a+b*b));
      const texture = .66*pore;
      const bevel = .92*Math.exp(-edge*95) + .14*Math.exp(-edge*20);
      const mx = (g.x-f.x)*bevel + (X-f.x)*.31 + texture*(a*f.u[0]+b*f.v[0]);
      const my = (g.y-f.y)*bevel + (Y-f.y)*.31 + texture*(a*f.u[1]+b*f.v[1]);
      const mz = (g.z-f.z)*bevel + (dz-f.z)*.31 + texture*(a*f.u[2]+b*f.v[2]);
      const nx = x + ca*(mx*cos+my*sin) - sa*mz;
      const ny = y + my*cos-mx*sin;
      const nz = z + sa*(mx*cos+my*sin) + ca*mz;
      const inv = 1/Math.sqrt(nx*nx+ny*ny+nz*nz);
      const key = light((-.49*nx+.76*ny+.43*nz)*inv);
      const spec = light((-.47*nx+.66*ny+.586*nz)*inv);
      const rim = light((.79*nx+.56*ny+.15*nz)*inv);
      const bounce = light((.58*nx-.81*ny+.08*nz)*inv);
      const seam = clamp((edge-.003)*125)*(.74+.26*clamp(edge*30));
      const seed = Math.imul(col + size*row, 1597334677);
      const grain = (Math.imul(seed ^ (seed >>> 16), 2246822519) >>> 24)/255 - .5;
      const gloss = (123*spec**12 + 52*rim**16 + 32*bounce**16) * (1 + grain*.25);
      const neon = 228*rim**9 + 155*bounce**12 + 100*(1-z)**5;
      const ink = panel === 0 ? monogram(X,Y) : panel >= 20 &&
        (edge > .054 || (edge > .022 && edge < .032));
      const value = ink ? (panel === 0 ? 1 : .33+.72*key+.14*z) : 4+key*33+z*4;
      const shine = gloss + grain*(ink ? 23 : 12) - 7*pore;
      const p = (row*size+col)*4;
      pixels[p] = seam*((ink ? 162 : 1)*value+shine+.53*neon);
      pixels[p+1] = seam*((ink ? 254 : 1.1)*value+shine*1.045+neon);
      pixels[p+2] = seam*((ink ? 26 : 1.07)*value+shine*1.08+.16*neon);
      pixels[p+3] = clamp((1-r2)*radius*.5)*255;
    }
  }
}
