// Every ship and station, built in code. The reavers are the first game's pixel hulls carved in 3D: same colours, same shapes.
// Models point their nose along +Z.
import * as THREE from 'three';
import { TAU, V, rng, lerp } from './util.js';

const C = new THREE.Color(), lin = {};
const col = h => lin[h] || (C.set(h), lin[h] = [C.r, C.g, C.b]);

// Builds faceted geometry out of convex pieces. Every face is turned outward from its piece's centre, so winding never matters.
export class Hull {
  constructor() { this.p = []; this.n = []; this.c = []; this.g = []; this.s = 1; this.eng = []; }
  tri(a, b, c, o, k, glow) {
    const s = this.s, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < 1e-9) return; nx /= l; ny /= l; nz /= l;
    const m = [(a[0] + b[0] + c[0]) / 3 - o[0], (a[1] + b[1] + c[1]) / 3 - o[1], (a[2] + b[2] + c[2]) / 3 - o[2]]; let flip = nx * m[0] + ny * m[1] + nz * m[2] < 0; if (this.inside) flip = !flip;
    if (flip) { nx = -nx; ny = -ny; nz = -nz; } const T = (flip !== (s < 0)) ? [a, c, b] : [a, b, c], K = col(k);
    for (const v of T) { this.p.push(v[0] * s, v[1], v[2]); this.n.push(nx * s, ny, nz); this.c.push(...K); this.g.push(glow || 0); }
  }
  // rings: arrays of points with equal counts; consecutive rings are skinned and the ends capped
  skin(rings, k, glow, open) {
    const n = rings[0].length;
    for (let r = 0; r < rings.length - 1; r++) { const A = rings[r], B = rings[r + 1], o = [0, 0, 0]; for (const q of [...A, ...B]) for (let i = 0; i < 3; i++) o[i] += q[i] / (2 * n);
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.tri(A[i], A[j], B[j], o, k, glow); this.tri(A[i], B[j], B[i], o, k, glow); }
      if (!open) { if (r === 0) for (let i = 1; i < n - 1; i++) this.tri(A[0], A[i], A[i + 1], o, k, glow); if (r === rings.length - 2) for (let i = 1; i < n - 1; i++) this.tri(B[0], B[i], B[i + 1], o, k, glow); } }
    return this;
  }
  // a chamfered cross-section, full width w and height h
  sec(z, w, h, x = 0, y = 0, ch = 0.32) { const a = w / 2, b = h / 2, c = Math.min(a, b) * ch * 2, q = [[a, b - c], [a - c, b], [c - a, b], [-a, b - c], [-a, c - b], [c - a, -b], [a - c, -b], [a, c - b]]; return q.map(([u, v]) => [x + u, y + v, z]); }
  loft(list, k, glow) { return this.skin(list.map(a => this.sec(...a)), k, glow); }
  box(x, y, z, w, h, d, k, glow) { const a = w / 2, b = h / 2, f = q => [[x - a, y - b, q], [x + a, y - b, q], [x + a, y + b, q], [x - a, y + b, q]]; return this.skin([f(z - d / 2), f(z + d / 2)], k, glow); }
  frame(a, b) { const d = V(...b).sub(V(...a)).normalize(), u = Math.abs(d.y) > 0.95 ? V(1, 0, 0) : V(0, 1, 0), s = V().crossVectors(u, d).normalize(), t = V().crossVectors(d, s); return [s, t]; }
  beam(a, b, w, h, k, glow) { const [s, t] = this.frame(a, b), f = q => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [q[0] + s.x * i * w / 2 + t.x * j * h / 2, q[1] + s.y * i * w / 2 + t.y * j * h / 2, q[2] + s.z * i * w / 2 + t.z * j * h / 2]); return this.skin([f(a), f(b)], k, glow); }
  cyl(a, b, r0, r1, n, k, glow, open) { const [s, t] = this.frame(a, b), f = (q, r) => Array.from({ length: n }, (_, i) => { const e = i / n * TAU, c = Math.cos(e) * r, d = Math.sin(e) * r; return [q[0] + s.x * c + t.x * d, q[1] + s.y * c + t.y * d, q[2] + s.z * c + t.z * d]; }); return this.skin([f(a, r0), f(b, r1)], k, glow, open); }
  ball(x, y, z, r, k, glow, sy = 1, n = 8) { const R = []; for (let i = 0; i <= n / 2 + 1; i++) { const e = i / (n / 2 + 1) * Math.PI, q = Math.max(0.001, Math.sin(e)) * r; R.push(Array.from({ length: n }, (_, j) => [x + Math.cos(j / n * TAU) * q, y - Math.cos(e) * r * sy, z + Math.sin(j / n * TAU) * q])); } return this.skin(R, k, glow); }
  // a ring lying flat (axis Y) or upright (axis Z)
  ring(x, y, z, R, w, h, n, k, glow, axis = 'y') { const at = i => { const e = i / n * TAU, c = Math.cos(e) * R, s = Math.sin(e) * R; return axis === 'y' ? [x + c, y, z + s] : [x + c, y + s, z]; }; for (let i = 0; i < n; i++) this.beam(at(i), at(i + 1), w, h, k, glow); return this; }
  // a wing: root and tip chords, diamond section
  wing(x0, y0, zf0, zb0, t0, x1, y1, zf1, zb1, t1, k, glow) { const f = (x, y, a, b, t) => [[x, y, a], [x, y + t / 2, lerp(a, b, 0.45)], [x, y, b], [x, y - t / 2, lerp(a, b, 0.45)]]; return this.skin([f(x0, y0, zf0, zb0, t0), f(x1, y1, zf1, zb1, t1)], k, glow); }
  jet(x, y, z, r, k = '#20232b', hot = '#ff8a4a') { this.cyl([x, y, z + r * 1.2], [x, y, z], r * 0.8, r, 8, k); this.cyl([x, y, z - 0.01], [x, y, z - r * 0.12], r * 0.78, r * 0.7, 8, hot, 2.2); this.eng.push([x * this.s, y, z, r]); return this; }
  sym(fn) { fn(this); this.s = -1; fn(this); this.s = 1; return this; }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('glow', new THREE.Float32BufferAttribute(this.g, 1)); g.computeBoundingSphere(); g.userData.eng = this.eng; return g; }
}

// One lit material for all metal: vertex colours, glowing parts, panel lines drawn from object space, lit windows on the big
// ships, and a thin rim of friend-green or foe-red light so you can tell sides apart (the first game's outlines, in 3D).
export function metal({ pan = 0.3, win = 0, rim = '#000', side = THREE.FrontSide, rough = 0.52, met = 0.55, env = 1 } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: met, roughness: rough, side, envMapIntensity: env });
  const u = m.userData.u = { uPan: { value: pan }, uWin: { value: win }, uRim: { value: new THREE.Color(rim) }, uFlash: { value: 0 }, uGlowK: { value: 1 } };
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow;varying float vGl;varying vec3 vO,vON;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGl=glow;vO=position;vON=normal;\n#ifdef USE_INSTANCING\nvO.z+=instanceMatrix[3][2];\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying float vGl;varying vec3 vO,vON;uniform float uPan,uWin,uFlash,uGlowK;uniform vec3 uRim;float hp(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float pnl(vec2 u,out float h){float r=floor(u.y);u.x+=hp(vec2(r,7.))*3.;u.x*=.45+.5*hp(vec2(r,3.));vec2 c=floor(u);h=hp(c);vec2 f=abs(fract(u)-.5),w=fwidth(u);float e=max(smoothstep(.5-w.x*1.4-.02,.5,f.x),smoothstep(.5-w.y*1.4-.02,.5,f.y));return e*(1.-smoothstep(.25,.9,max(w.x,w.y)));}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
vec3 an=abs(vON);vec2 pu=an.x>an.y&&an.x>an.z?vO.zy:an.y>an.z?vO.zx:vO.xy;float ph,ph2,lit=0.;float pe=pnl(pu*uPan,ph);float pe2=pnl(pu*uPan*2.7+9.,ph2);
if(vGl<.01){diffuseColor.rgb*=(.78+.4*ph)*(.88+.2*ph2)*(1.-.62*pe)*(1.-.3*pe2);
if(uWin>0.&&an.y<.8){vec2 wu=pu*vec2(uWin,uWin*1.6),wc=floor(wu),wf=abs(fract(wu)-.5);float fw=max(fwidth(wu.x),fwidth(wu.y));lit=step(.62,hp(wc.yy+3.))*step(.5,hp(wc))*step(wf.x,.3)*step(wf.y,.22)*(1.-smoothstep(.4,1.4,fw))+step(.62,hp(wc.yy+3.))*.12*smoothstep(.4,1.4,fw);}}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor*(.72+.6*ph),.12,1.);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance+=vColor.rgb*vGl*uGlowK*1.6+vec3(1.,.78,.45)*lit*1.5+vec3(1.,.8,.7)*uFlash;
{float fr=pow(1.-clamp(dot(normalize(vNormal),normalize(vViewPosition)),0.,1.),2.4);totalEmissiveRadiance+=uRim*fr;}`); };
  return m;
}

/* ---- the reavers ---- */
export const PAL = {
  raider: { hull: '#9c2638', lite: '#d8505f', dark: '#4c0f1a', deep: '#1c0509', trim: '#ff8a4a', fl: '#ff6a2a' },
  interceptor: { hull: '#b85c14', lite: '#f0963a', dark: '#5a2606', deep: '#231003', trim: '#ffd27a', fl: '#ff9a2a' },
  splitter: { hull: '#357d3d', lite: '#6fc474', dark: '#163a1c', deep: '#08180b', trim: '#b8ff7a', fl: '#8fe05a' },
  gunship: { hull: '#5f3680', lite: '#9a68ba', dark: '#2a1438', deep: '#100618', trim: '#d08aff', fl: '#b25af0' },
  warden: { hull: '#1f7190', lite: '#52bfe0', dark: '#0c3344', deep: '#05161e', trim: '#9ff6ff', fl: '#2fd3ff' },
  jolly: { hull: '#357d3d', lite: '#6fc474', dark: '#163a1c', deep: '#08180b', trim: '#ffb02a', fl: '#b8ff7a' },
  brood: { hull: '#7e1e2c', lite: '#bf3d50', dark: '#420c16', deep: '#1e050a', trim: '#ff9a3d', fl: '#ff7a2a' }
};
const M = { base: '#7d8494', lite: '#c3c9d6', dark: '#444a57', deep: '#20232b' };
const build = {
  raider(h) { const P = PAL.raider;
    h.loft([[-7, 3.6, 2.4], [-5, 5, 3], [2.5, 4.6, 2.8], [4.5, 3.4, 2.2]], P.hull); h.loft([[-6, 1.4, 1.1, 0, 1.7], [1, 1.2, 1, 0, 1.6], [3.4, 0.6, 0.3, 0, 1.2]], P.lite);
    h.loft([[4.4, 3, 2], [6.4, 2.2, 1.5], [8.6, 0.9, 0.7]], M.base); h.box(0, 0.75, 5.4, 1.7, 0.22, 1.1, '#ff2a3a', 2.4); h.jet(0, 0, -7.2, 1.7, M.dark, P.fl);
    h.sym(h => { h.wing(2, 0, 2.6, -5, 1, 7, -0.4, -0.6, -4.4, 0.4, P.hull); h.wing(6.6, -0.4, -0.2, -0.9, 0.5, 7.2, -0.45, -0.7, -1.2, 0.5, P.trim, 0.9);
      h.loft([[-6.2, 1.5, 1.5, 7, -0.4], [-1.5, 1.7, 1.7, 7, -0.4], [0.6, 0.7, 0.7, 7, -0.4]], P.dark); h.cyl([7, -0.4, 0.5], [7, -0.4, 4.2], 0.22, 0.16, 6, M.lite); h.jet(7, -0.4, -6.4, 0.7, M.dark, P.fl); h.wing(1, 1.2, -3, -6.4, 0.4, 2.2, 4, -5.6, -7.4, 0.2, P.dark); }); },
  interceptor(h) { const P = PAL.interceptor;
    h.loft([[-6, 2, 1.6], [0, 2.4, 1.8], [4, 1.6, 1.2], [9.5, 0.3, 0.3]], P.hull); h.loft([[-1, 1, 0.8, 0, 1], [1.8, 1.1, 0.8, 0, 1], [4, 0.4, 0.2, 0, 0.7]], '#ffb02a', 0.8); h.loft([[3.8, 1.8, 1.3], [6, 1.1, 0.9]], M.base);
    h.sym(h => { h.wing(1, 0, 1, -4.5, 0.8, 7.2, 0.9, 5.2, 2.6, 0.25, P.hull); h.wing(6.9, 0.85, 5.6, 2.4, 0.5, 7.7, 1, 6.4, 2.8, 0.4, P.trim, 0.8); h.wing(1, -0.2, -2, -5, 0.5, 4, -2.4, -4, -6, 0.2, P.dark); h.cyl([7.4, 0.95, 4], [7.4, 0.95, 8.4], 0.2, 0.12, 6, M.lite); h.loft([[-6.4, 1.5, 1.4, 2, 0], [-1, 1.4, 1.3, 2, 0], [0.4, 0.7, 0.7, 2, 0]], M.dark); h.jet(2, 0, -6.6, 0.75, M.dark, P.fl); }); },
  splitter(h) { const P = PAL.splitter;
    h.sym(h => { h.loft([[-8, 2.6, 2.4, 4.4], [-5, 4, 3.2, 4.4], [4, 3.8, 3, 4.4], [6, 2.6, 2.2, 4.4]], P.hull); h.loft([[-6, 1.2, 0.8, 4.4, 1.8], [3, 1.1, 0.8, 4.4, 1.7]], P.lite); h.loft([[5.8, 2.6, 2.1, 4.4], [9, 1, 0.8, 4.4]], M.base); h.box(4.4, 0.8, 6.4, 1.5, 0.22, 1.2, '#ff2a3a', 2.2);
      h.wing(6.2, 0, 2, -5, 0.9, 9.4, 1.2, -2.4, -6, 0.3, P.hull); h.wing(6.2, 0, 1, -5, 0.7, 8.6, -2, -3, -6, 0.3, P.dark); h.jet(4.4, 0, -8.2, 1.3, M.dark, P.fl); });
    h.box(0, 0, -3, 5.6, 1, 1.4, M.dark); h.box(0, 0, 2.4, 5.6, 1, 1.4, M.dark); h.loft([[-4, 2, 1.8], [2, 2.4, 2], [4, 1.2, 1]], P.dark); h.box(0, 0, 0, 5.4, 0.35, 5.2, P.trim, 1.2); },
  gunship(h) { const P = PAL.gunship;
    h.loft([[-12, 9, 5], [-9, 11, 7], [6, 11, 7], [9, 8.4, 5.6]], P.hull); h.loft([[-9, 4.4, 2, 0, 4], [4, 4, 1.8, 0, 4], [6.5, 2, 0.6, 0, 3.4]], P.lite); h.loft([[8.6, 8, 5], [12, 6, 3.8], [15.5, 2.8, 2]], M.base); h.box(0, 1.9, 9.4, 4.6, 0.4, 1.4, '#ff2a3a', 2.2);
    h.box(0, -3.9, -2, 5, 1.6, 12, P.dark); h.cyl([0, 4.8, -3], [0, 6.2, -3], 2, 1.5, 8, M.dark); h.sym(h => { h.cyl([0.7, 5.7, -2], [0.7, 5.8, 3.4], 0.26, 0.2, 6, M.lite); h.wing(5, 0, 3, -7, 2, 10, -0.6, 1, -6, 1.6, P.dark);
      h.loft([[-9, 3.4, 3.6, 11, -0.6], [-6, 4.2, 4.4, 11, -0.6], [5, 4, 4, 11, -0.6], [7, 2.4, 2.4, 11, -0.6]], P.hull); h.box(11, 1.75, -1, 2, 0.3, 9, P.trim, 1); h.cyl([11, -0.6, 7], [11, -0.6, 12], 0.5, 0.36, 8, M.lite); h.jet(3, 0.4, -12.4, 1.6, M.dark, P.fl); h.jet(11, -0.6, -9.4, 1.3, M.dark, P.fl); }); },
  warden(h) { const P = PAL.warden;
    h.loft([[-7, 3, 2.8], [-4.5, 4.4, 3.4], [4, 4, 3.2], [7.6, 1.8, 1.6]], P.hull); h.loft([[4, 3, 2.4], [8.4, 1.1, 1]], M.base); h.cyl([0, 1.6, -0.5], [0, 2.6, -0.5], 1.7, 1.3, 8, M.dark); h.ball(0, 3.3, -0.5, 1.25, '#9ff6ff', 1.9); h.jet(0, 0, -7.4, 1.6, M.dark, P.fl); h.ring(0, 0, -1, 7.6, 0.8, 1.6, 16, P.hull, 0, 'z');
    h.sym(h => { h.beam([1.8, 0, -1], [7.2, 0, -1], 1.2, 0.7, M.dark); h.loft([[-3.4, 1.6, 1.6, 7.6], [1.6, 1.7, 1.7, 7.6], [3.4, 0.6, 0.6, 7.6]], P.lite); h.box(7.6, 0.9, 0, 0.5, 0.25, 3.4, P.trim, 1.6); }); h.beam([0, 1.6, -1], [0, 7.4, -1], 0.7, 0.9, M.dark); h.beam([0, -1.6, -1], [0, -7.4, -1], 0.7, 0.9, M.dark); },
  jolly(h) { const P = PAL.jolly; h.loft([[-2.6, 1.5, 1.4], [-1.4, 2.6, 2.2], [1.2, 2.4, 2], [3, 0.9, 0.9]], P.hull); h.loft([[-0.4, 1.4, 0.9, 0, 0.9], [1.6, 1.1, 0.7, 0, 0.8]], '#7fd8ff', 0.8); h.box(0, 1.6, -1.2, 0.4, 0.4, 0.4, P.trim, 3); h.sym(h => h.wing(1, 0, 0, -2, 0.4, 2.4, -0.7, -1.4, -2.6, 0.2, P.dark)); h.jet(0, 0, -2.9, 0.8, M.dark, P.fl); },
  seeker(h) { h.cyl([0, 0, -3], [0, 0, 2], 0.6, 0.6, 7, '#5a1020'); h.cyl([0, 0, 2], [0, 0, 4], 0.6, 0.08, 7, '#ff3a4a', 1.6); for (const a of [0.8, 2.36, 3.9, 5.5]) h.beam([0, 0, -2.4], [Math.cos(a) * 1.7, Math.sin(a) * 1.7, -3], 0.15, 0.9, '#8a2a38'); h.jet(0, 0, -3.2, 0.5, M.dark, '#ffb36a'); },
  // Our side's escort fighter, the Kite
  kite(h) { h.loft([[-6, 2.2, 1.8], [-3, 3, 2.2], [3, 2.2, 1.7], [9, 0.4, 0.4]], '#8fa3bf'); h.loft([[0, 1.2, 0.9, 0, 1.1], [2.6, 1.2, 0.9, 0, 1], [4.6, 0.4, 0.2, 0, 0.6]], '#43f0ff', 0.5); h.sym(h => { h.wing(1.2, 0, 2.5, -5, 0.8, 7.6, -0.9, -2.6, -5.6, 0.25, '#6d7f99'); h.wing(7.2, -0.85, -2.2, -5.8, 0.5, 7.9, -0.95, -3, -6, 0.4, '#4dffa6', 1); h.wing(1, 0.8, -3, -6, 0.4, 2.8, 3.4, -5.4, -7, 0.2, '#6d7f99'); h.jet(1.3, 0, -6.4, 0.85, M.dark, '#5fe6ff'); }); }
};

// newer hulls: the reavers' drones and fuel ships, our heavy fighter, your own cutter from outside, an escape pod
Object.assign(build, {
  drone(h) { h.ball(0, 0, 0, 2, '#3a3f4b', 0, 0.8, 8); h.ball(0, 0, 1.4, 1, '#ff3a4a', 2.4, 1, 8); h.ring(0, 0, 0, 3.4, 0.5, 0.9, 10, '#9c2638', 0, 'z'); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + Math.PI / 2; h.beam([Math.cos(a) * 1.6, Math.sin(a) * 1.6, 0], [Math.cos(a) * 5, Math.sin(a) * 5, 2.6], 0.5, 0.8, '#d8505f'); } h.jet(0, 0, -2, 0.9, M.dark, '#ff5a3a'); },
  tanker(h) { h.box(0, 0, -1, 3, 3, 26, M.dark); h.loft([[11, 7, 5], [16, 6, 4], [19, 2.6, 2]], PAL.brood.hull); h.box(0, 1.6, 15.4, 3.4, 0.5, 1.4, '#ff2a3a', 2.2); h.sym(h => { for (const z of [-8, 0, 8]) h.ball(5, 0, z, 4.3, '#ffb02a', 0.75, 1, 10); h.beam([5, 4.4, -12], [5, 4.4, 12], 0.8, 0.8, PAL.brood.dark); h.beam([5, -4.4, -12], [5, -4.4, 12], 0.8, 0.8, PAL.brood.dark); h.jet(3.4, 0, -14, 1.8, M.dark, '#ffb02a'); }); h.ball(0, 5, 4, 3.4, '#ffb02a', 0.75, 1, 10); h.ball(0, 5, -5, 3.4, '#ffb02a', 0.75, 1, 10); },
  hawk(h) { const A = '#5d6f88', B = '#a9bbd4', K = '#2b3646'; h.loft([[-10, 4.4, 3], [-6, 6, 4], [4, 5, 3.4], [12, 1.4, 1.2]], A); h.loft([[-6, 2.4, 1.4, 0, 2.2], [2, 2.2, 1.4, 0, 2], [6, 0.8, 0.5, 0, 1.4]], '#43f0ff', 0.6); h.box(0, 2.6, -7, 1, 2.4, 5, B); h.sym(h => { h.wing(2.4, 0, 1, -8, 1.4, 11, -1.4, -5, -10, 0.5, B); h.wing(10.6, -1.35, -4.8, -10.2, 0.7, 11.4, -1.45, -5.6, -10.4, 0.6, '#4dffa6', 1.2); h.loft([[-11, 2.6, 2.6, 5, -0.6], [2, 2.4, 2.4, 5, -0.6], [5, 1, 1, 5, -0.6]], K); h.cyl([8, -1.4, -5], [8, -1.4, 4], 0.4, 0.3, 6, M.lite); h.jet(5, -0.6, -11.4, 1.5, M.dark, '#5fe6ff'); }); },
  cutter(h) { const K = '#2a2724', C2 = '#c87838'; h.loft([[-8, 4, 2.6], [-4, 5.4, 3.4], [4, 4.4, 3], [11, 1.2, 1]], K); h.loft([[-2, 2.4, 1.4, 0, 1.8], [2.6, 2.4, 1.4, 0, 1.7], [6, 0.8, 0.5, 0, 1.2]], '#3a9cff', 0.7); h.sym(h => { h.wing(2.2, 0, 2.6, -6.4, 1, 9.6, -1, -4, -8.4, 0.4, '#4a3c30'); h.wing(9.2, -0.95, -3.6, -8.6, 0.6, 10, -1.05, -4.6, -8.8, 0.6, C2, 0.6); h.loft([[-9, 2.2, 2.2, 3.6, 0.2], [0, 2, 2, 3.6, 0.2], [2, 0.8, 0.8, 3.6, 0.2]], '#121110'); h.cyl([5, -0.7, -1], [5, -0.7, 5.6], 0.3, 0.24, 6, M.lite); h.jet(3.6, 0.2, -9.2, 1.3, M.dark, '#ff9a4a'); }); },
  pod(h) { h.cyl([0, 0, -1.6], [0, 0, 1.2], 1.5, 1.7, 10, '#c3c9d6'); h.cyl([0, 0, 1.2], [0, 0, 2.2], 1.7, 0.9, 10, '#ffb347', 0.6); h.ring(0, 0, 0, 1.75, 0.3, 0.5, 12, '#ff4d6d', 2, 'z'); h.jet(0, 0, -1.8, 0.8, M.dark, '#ffd27a'); }
});

/* ---- the big things ---- */
function turretShape(h, P) { h.cyl([0, 0, 0], [0, 2.4, 0], 5, 4.4, 10, M.dark); h.loft([[-4, 5, 3, 0, 4], [2, 6, 3.4, 0, 4], [4.6, 3.6, 2, 0, 4]], P.hull); h.box(0, 5.8, 0, 3, 0.3, 3, P.trim, 1.2); h.sym(h => h.cyl([1.3, 4, 4], [1.3, 4, 12], 0.6, 0.45, 8, M.lite)); }
build.turret = h => turretShape(h, PAL.brood);
build.vent = h => { h.ring(0, 0, 0, 7, 2.4, 3, 10, M.dark); h.cyl([0, -1, 0], [0, 0.6, 0], 6, 6, 10, '#ff6a2a', 2.2); for (let i = 0; i < 4; i++) h.box(-4.5 + i * 3, 1, 0, 0.7, 0.8, 11, M.deep); };
build.pylon = h => { h.cyl([0, 0, 0], [0, 10, 0], 7, 4, 8, PAL.brood.dark); h.cyl([0, 10, 0], [0, 30, 0], 2.4, 1.8, 8, M.dark); h.ball(0, 36, 0, 7, '#d08aff', 1.7, 1, 10); for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.4, x = Math.cos(a), z = Math.sin(a); h.beam([x * 4, 9, z * 4], [x * 9.5, 30, z * 9.5], 1.2, 1.8, PAL.brood.hull); h.beam([x * 9.5, 30, z * 9.5], [x * 5, 45, z * 5], 1, 1.4, PAL.brood.lite); } };
build.beacon = h => { h.ball(0, 0, 0, 9, '#ff3a4a', 1.8, 1, 10); h.ring(0, 0, 0, 20, 2.6, 4, 14, '#5a1622'); h.ring(0, 0, 0, 20, 0.8, 4.6, 14, '#ff4d5d', 1.3); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; h.beam([Math.cos(a) * 9, 0, Math.sin(a) * 9], [Math.cos(a) * 20, 0, Math.sin(a) * 20], 1.6, 2, '#3a0d16'); } for (const s of [-1, 1]) { h.cyl([0, s * 8, 0], [0, s * 30, 0], 3, 0.4, 7, '#7e1e2c'); h.ball(0, s * 31, 0, 1.6, '#ff5a6a', 3); } };
// A brood dreadnought: long crimson hull, pylon pods, wing slabs, stepped grey prow. Length about 300; scaled up for the flagship.
const dread = (h, jaws) => { const P = PAL.brood;
  h.loft([[-140, 40, 34], [-120, 56, 44], [70, 56, 42], [100, 44, 34]], P.hull); h.loft([[-120, 30, 14, 0, 26], [40, 28, 12, 0, 25], [84, 14, 5, 0, 20]], P.lite); h.box(0, -24, -20, 30, 10, 170, P.dark);
  if (!jaws) { h.loft([[98, 42, 30], [124, 34, 24], [126, 26, 18], [150, 20, 14], [152, 12, 9], [172, 5, 4]], M.base); h.box(0, 6, 101, 22, 3, 8, '#ff2a3a', 2); }
  else { h.ring(0, 0, 102, 19, 6, 12, 12, M.dark, 0, 'z'); h.ring(0, 0, 106, 15.6, 1.2, 5, 12, '#ff5a3a', 1.8, 'z'); h.cyl([0, 0, 100.5], [0, 0, 100.8], 16, 16, 12, '#ff7a3a', 1.3); for (let i = 0; i < 4; i++) { const a = (i + 0.5) / 4 * TAU, c = Math.cos(a), q = Math.sin(a), at = (r, z) => [c * r, q * r, z]; h.beam(at(25, 92), at(35, 124), 11, 9, P.hull); h.beam(at(35, 122), at(28, 156), 8, 7, M.base); h.beam(at(28, 154), at(12, 184), 4.5, 4.5, M.lite); h.beam(at(29.5, 100), at(30, 122), 1.2, 2, P.trim, 1.6); } } h.loft([[-70, 20, 20, 0, 40], [-44, 18, 18, 0, 41], [-30, 10, 8, 0, 38]], P.dark); h.box(0, 44, -43, 17, 2, 14, '#ffd27a', 1.6); h.beam([0, 48, -60], [0, 78, -66], 2, 2.4, M.dark); h.box(0, 78, -66, 14, 1.4, 2, M.base);
  h.sym(h => { h.wing(26, 0, 50, -110, 16, 84, -4, -10, -104, 8, P.hull); h.box(55, 6.2, -52, 40, 1, 3, P.trim, 1.2); h.box(28.4, 8, -20, 1, 2, 150, P.trim, 1); h.loft([[-124, 20, 20, 92, -4], [-108, 26, 26, 92, -4], [0, 24, 24, 92, -4], [16, 14, 14, 92, -4]], P.hull); h.loft([[15, 14, 13, 92, -4], [34, 4, 4, 92, -4]], M.base); h.box(92, 9.2, -50, 6, 1, 90, P.trim, 1);
    h.wing(20, 16, -80, -134, 8, 46, 62, -120, -152, 3, P.dark); h.wing(20, -16, -60, -124, 8, 40, -56, -100, -142, 3, P.dark); h.jet(92, -4, -126, 11, M.dark, P.fl); h.jet(14, 9, -142, 10, M.dark, P.fl); h.jet(14, -11, -142, 8, M.dark, P.fl); for (const z of [-90, -50, -10, 30]) h.box(29, -8, z, 4, 10, 16, P.dark); }); };
build.dread = h => dread(h, false); build.flagship = h => dread(h, true);
// The Resolute: Earth's carrier
build.resolute = h => { const A = '#5d6f88', B = '#8fa3bf', D = '#2b3646', T = '#43f0ff';
  h.loft([[-180, 60, 40], [-160, 78, 52], [60, 70, 46], [130, 46, 30], [190, 14, 10]], A); h.loft([[-150, 46, 14, 0, 30], [40, 40, 12, 0, 28], [110, 20, 6, 0, 19]], B); h.box(0, -30, -30, 44, 14, 200, D);
  h.loft([[-90, 30, 26, 0, 48], [-50, 28, 24, 0, 48], [-36, 16, 10, 0, 44]], B); h.box(0, 52, -49, 26, 2.4, 20, T, 1.2); h.box(0, 66, -72, 5, 14, 12, D); h.beam([0, 70, -72], [0, 100, -76], 2, 2, B); h.box(0, 92, -76, 22, 1.4, 1.6, B);
  h.sym(h => { h.loft([[-150, 26, 30, 58, -4], [-130, 34, 36, 58, -4], [50, 32, 34, 58, -4], [70, 18, 20, 58, -4]], A); h.box(58, -4, 62, 20, 16, 24, '#9fe8ff', 0.9); h.box(75.4, 4, -40, 0.8, 1.6, 170, T, 1.4); h.box(58, 14.6, -40, 3, 0.8, 170, '#4dffa6', 1); h.jet(18, 6, -182, 13, D, '#5fe6ff'); h.jet(58, -4, -152, 11, D, '#5fe6ff'); for (const z of [-120, -80, -40, 0, 40]) { h.box(41, 2, z, 8, 12, 18, D); } for (const z of [-100, 0]) { h.cyl([26, 34, z], [26, 39, z], 8, 7, 10, D); h.box(26, 42, z, 9, 6, 12, B); h.cyl([24, 42, z + 5], [24, 42, z + 22], 1.2, 1, 8, D); h.cyl([28, 42, z + 5], [28, 42, z + 22], 1.2, 1, 8, D); } }); };
build.destroyer = h => { const A = '#5d6f88', B = '#8fa3bf', D = '#2b3646'; h.loft([[-70, 22, 20], [-56, 30, 26], [30, 24, 20], [80, 6, 5]], A); h.loft([[-40, 14, 14, 0, 16], [-14, 12, 12, 0, 16], [0, 6, 4, 0, 12]], B); h.box(0, 18, -14, 10, 1.6, 8, '#43f0ff', 1.2); h.sym(h => { h.wing(12, 0, -10, -62, 6, 34, -5, -44, -66, 2, B); h.box(15.4, 2, -20, 0.6, 1.2, 60, '#4dffa6', 1.2); h.jet(8, 0, -72, 6.5, D, '#5fe6ff'); }); };
build.hauler = h => { const Y = '#c98a2a', D = '#3a3f4b'; h.loft([[62, 26, 24], [80, 24, 22], [92, 12, 11]], '#8a93a5'); h.box(0, 5, 85, 17, 3, 8, '#ffe0a0', 1.4); h.box(0, 0, 0, 7, 7, 130, D); const ks = [Y, '#7a5a3a', '#4a6a7a', Y]; for (let i = 0; i < 4; i++) { const z = 42 - i * 30; h.sym(h => { h.loft([[z - 13, 20, 26, 14], [z + 13, 20, 26, 14]], ks[i]); h.box(14, 0, z, 21, 3, 27, D); }); h.ball(0, 12, z, 11, '#6a5a50', 0, 0.6); } h.loft([[-100, 26, 26], [-84, 34, 32], [-68, 28, 26]], '#8a93a5'); h.sym(h => { h.jet(9, 0, -101, 9, D, '#7fd8ff'); h.box(14.6, 14, 74, 1, 1, 1, '#4dffa6', 3); h.box(17.2, 0, -84, 0.6, 2, 14, '#ffb347', 1.4); }); };
build.gate = h => { h.ring(0, 0, 0, 120, 14, 22, 24, '#4a586e', 0, 'z'); h.ring(0, 0, 0, 110, 2, 12, 24, '#43f0ff', 1.8, 'z'); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, c = Math.cos(a), s = Math.sin(a); h.beam([c * 122, s * 122, 0], [c * 146, s * 146, 0], 14, 26, '#8fa3bf'); h.ball(c * 150, s * 150, 0, 4, '#4dffa6', 2.4); } };
// Kestrel Station: a hub, a turning habitat ring, ore arms
build.stationHub = h => { const A = '#7b8698', D = '#38404e'; h.cyl([0, -70, 0], [0, 70, 0], 26, 26, 12, A); h.cyl([0, 70, 0], [0, 96, 0], 26, 12, 12, D); h.cyl([0, -70, 0], [0, -100, 0], 26, 10, 12, D); h.ring(0, 40, 0, 27, 3, 3, 16, '#ffb347', 1.4); h.ring(0, -40, 0, 27, 3, 3, 16, '#ffb347', 1.4); h.beam([0, 96, 0], [0, 150, 0], 2.4, 2.4, A); h.ball(0, 152, 0, 3, '#ff4d6d', 3); h.cyl([0, 104, 0], [0, 110, 0], 6, 20, 12, D);
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.5, c = Math.cos(a), s = Math.sin(a); h.beam([c * 20, -84, s * 20], [c * 120, -96, s * 120], 9, 9, D); h.loft([[-20, 30, 26, 0, 0], [20, 30, 26, 0, 0]].map(q => [q[0] + s * 130, q[1], q[2], c * 130, -98]), '#8a5a2a'); h.box(c * 130, -84, s * 130, 14, 1, 14, '#ffd27a', 1.6); }
  h.box(0, 0, -34, 40, 26, 22, D); h.box(0, 0, -45.5, 28, 15, 1, '#9fe8ff', 1.5); };
build.stationRing = h => { h.ring(0, 0, 0, 150, 26, 34, 32, '#8a95a8'); h.ring(0, 0, 0, 164, 2, 8, 32, '#ffd27a', 0.9); h.ring(0, 18, 0, 150, 12, 2, 32, '#4dffa6', 0.5); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, c = Math.cos(a), s = Math.sin(a); h.beam([c * 24, 0, s * 24], [c * 142, 0, s * 142], 9, 9, '#4d5666'); h.box(c * 150, 24, s * 150, 20, 16, 20, '#6b7688'); } };
// Talon Relay: a tall mast of dishes
build.relay = h => { const A = '#7b8698', D = '#38404e'; h.cyl([0, -140, 0], [0, 160, 0], 9, 6, 8, A); for (const y of [-90, -30, 30, 90]) h.ring(0, y, 0, 15, 3, 5, 10, y === 30 ? '#ffb347' : D, y === 30 ? 1.4 : 0); h.cyl([0, -30, 0], [0, 10, 0], 32, 32, 10, D); h.ring(0, -10, 0, 33, 2, 3, 14, '#4dffa6', 1.4); [[0.3, 120, 44], [2.4, 70, 34], [4.4, 100, 38], [1.4, -100, 40]].forEach(([a, y, r]) => { const c = Math.cos(a), s = Math.sin(a), b = [c * 16, y, s * 16], e = [c * 34, y + 8, s * 34]; h.beam([0, y, 0], b, 4, 4, D); h.cyl(b, e, 5, r, 14, '#aab4c4', 0); h.beam(b, [c * 56, y + 17, s * 56], 1, 1, D); h.ball(c * 56, y + 17, s * 56, 2.6, '#43f0ff', 2.6); }); h.ball(0, 163, 0, 3.4, '#ff4d6d', 3); };

/* ---- inside: the launch tube and the flagship's throat ---- */
export const TUBE = 48;   // radius of the tunnel's walls
function tubeSection(h, P, L) { const n = 8, R = TUBE, at = (i, r) => { const a = (i + 0.5) / n * TAU; return [Math.cos(a) * r, Math.sin(a) * r]; }; h.inside = false;
  for (let i = 0; i < n; i++) { const [a, b] = at(i, R), [c, d] = at(i + 1, R), mx = (a + c) / 2, my = (b + d) / 2, l = Math.hypot(mx, my), nx = mx / l, ny = my / l;
    h.beam([mx + nx * 3, my + ny * 3, 0], [mx + nx * 3, my + ny * 3, L], 1, 1, P.a);   // (backing, never seen)
    const q = [[a, b, 0], [c, d, 0], [c, d, L], [a, b, L]], far = [mx * 3, my * 3, L / 2]; h.tri(q[0], q[1], q[2], far, i % 2 ? P.a : P.b); h.tri(q[0], q[2], q[3], far, i % 2 ? P.a : P.b);
    const [ra, rb] = at(i, R - 1), [rc, rd] = at(i + 1, R - 1); h.beam([ra, rb, 4], [rc, rd, 4], 5, 6, P.rib); h.beam([ra * 0.97, rb * 0.97, 4], [rc * 0.97, rd * 0.97, 4], 1, 1.4, P.glow, i % 2 ? 1.6 : 0.35);
    if (i % 2) h.box(mx * 0.965, my * 0.965, L / 2, Math.abs(ny) * 5 + 1, Math.abs(nx) * 5 + 1, L * 0.55, P.glow, 0.9); else { h.box(mx * 0.95, my * 0.95, L * 0.5, 7, 7, L * 0.34, P.rib); } }
  h.cyl([R * 0.62, -R * 0.7, 0], [R * 0.62, -R * 0.7, L], 2.4, 2.4, 6, P.pipe, 0, true); h.cyl([-R * 0.66, R * 0.66, 0], [-R * 0.66, R * 0.66, L], 3, 3, 6, P.pipe, 0, true); }
export const TUBE_L = 100;
build.tubeOurs = h => tubeSection(h, { a: '#46546a', b: '#5d6f88', rib: '#2b3646', glow: '#8ff2ff', pipe: '#8fa3bf' }, TUBE_L);
build.tubeBrood = h => tubeSection(h, { a: '#4a1420', b: '#5e1a28', rib: '#2a0a12', glow: '#ff5a3a', pipe: '#7d8494' }, TUBE_L);

const cache = {};
export function shape(name) { if (cache[name]) return cache[name]; const h = new Hull(); build[name](h); return cache[name] = h.geo(); }

// Asteroids: a few lumpy boulders
export function rockShape(seed) {
  const g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position, R = rng(seed), k = Array.from({ length: 9 }, () => [V(R() - 0.5, R() - 0.5, R() - 0.5).normalize(), R()]), v = V(), cs = [], c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); let r = 1; for (const [d, a] of k) { const e = v.dot(d); r += a > 0.45 ? 0.16 * Math.max(0, e) ** 3 * a : -0.3 * Math.max(0, (e - 0.72) / 0.28) ** 1.3 * (0.5 + a); } r += Math.sin(v.x * 9 + seed) * Math.sin(v.y * 8) * Math.sin(v.z * 10) * 0.05; v.multiplyScalar(r); v.y *= 0.82; p.setXYZ(i, v.x, v.y, v.z); c.setScalar(0.32 + (r - 0.7) * 0.75); cs.push(c.r, c.g, c.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(cs, 3)); g.computeVertexNormals(); return g;
}

// The spare jar: a brain the size of a house, folded like a walnut, with a cold light in it
export function brainShape() {
  const g = new THREE.SphereGeometry(1, 96, 72), p = g.attributes.position, v = V(), cs = [], f = (x, y, z) => Math.sin(x * 7 + Math.sin(y * 5 + z * 3) * 1.8) * 0.5 + Math.sin(y * 9 + Math.sin(z * 6 - x * 4) * 1.9) * 0.5;
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const w = Math.abs(f(v.x, v.y, v.z)), fold = Math.min(1, w * 2.6), cleft = Math.exp(-v.x * v.x * 60) * Math.max(0, v.y + 0.3); const r = 0.88 + fold * 0.13 - cleft * 0.14; v.multiplyScalar(r); if (v.y < -0.35) v.y = -0.35 + (v.y + 0.35) * 0.55; v.z *= 1.18; p.setXYZ(i, v.x, v.y, v.z); const k = 0.25 + fold * 0.75; cs.push(0.75 * k, 0.2 * k * k, 0.3 * k); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(cs, 3)); g.computeVertexNormals(); return g;
}
