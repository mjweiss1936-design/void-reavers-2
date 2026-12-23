// The pilot's seat. A canopy frame, a dashboard and live screens, built to fit the exact shape of the screen it's shown on:
// on an upright phone the window takes the top and the dash sits under your thumbs.
import * as THREE from 'three';
import { Hull, metal } from './models.js';
import { V, lerp, clamp, damp, rnd, TAU, rng } from './util.js';

const GREY = new THREE.Color('#5a6070');
function cracks() { const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'), R = rng(9); g.lineCap = 'round';
  const star = (x, y, n, len) => { for (let i = 0; i < n; i++) { let a = i / n * TAU + R() * 0.5, px = x, py = y, w = 2.6; for (let k = 0; k < 9; k++) { const l = len * (0.08 + R() * 0.1), nx = px + Math.cos(a) * l, ny = py + Math.sin(a) * l; g.strokeStyle = `rgba(230,245,255,${0.85 - k * 0.08})`; g.lineWidth = w; g.beginPath(); g.moveTo(px, py); g.lineTo(nx, ny); g.stroke(); if (R() < 0.45) { const b = a + (R() < 0.5 ? -1 : 1) * (0.5 + R() * 0.6), m = l * 1.4; g.lineWidth = w * 0.5; g.beginPath(); g.moveTo(nx, ny); g.lineTo(nx + Math.cos(b) * m, ny + Math.sin(b) * m); g.stroke(); } px = nx; py = ny; a += (R() - 0.5) * 0.7; w *= 0.84; } } for (let r = 0; r < 3; r++) { g.strokeStyle = 'rgba(230,245,255,.35)'; g.lineWidth = 1; g.beginPath(); for (let i = 0; i <= n; i++) { const a = i / n * TAU, q = len * (0.1 + r * 0.12) * (0.8 + R() * 0.4); g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.stroke(); } const f = g.createRadialGradient(x, y, 0, x, y, len * 0.16); f.addColorStop(0, 'rgba(240,250,255,.7)'); f.addColorStop(1, 'rgba(240,250,255,0)'); g.fillStyle = f; g.fillRect(x - len, y - len, len * 2, len * 2); };
  star(118, 330, 9, 230); const t1 = new THREE.CanvasTexture(c), d = document.createElement('canvas'); d.width = d.height = 512; const cc = g.getImageData(0, 0, 512, 512); t1.image = d; d.getContext('2d').putImageData(cc, 0, 0); star(410, 150, 11, 280); star(300, 470, 7, 150); return [t1, new THREE.CanvasTexture(c)]; }

export class Cockpit {
  constructor(mfd) {
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(70, 1, 0.05, 20); this.g = new THREE.Group(); this.scene.add(this.g); this.mat = metal({ pan: 5, rough: 0.5, met: 0.3, env: 1.1 }); this.leather = metal({ pan: 0.01, rough: 0.82, met: 0.05, env: 0.5 });
    this.sun = new THREE.DirectionalLight('#fff', 2); this.hemi = new THREE.HemisphereLight('#456', '#112', 1.1); this.glow = new THREE.PointLight('#43f0ff', 0.5, 3, 1.6); this.red = new THREE.PointLight('#ff2a3a', 0, 5, 1.2); this.boom = new THREE.PointLight('#ffb070', 0, 8, 1); this.glow.position.set(0, -0.45, -0.55); this.red.position.set(0, 0.35, -0.3); this.boom.position.set(0, 0.4, -2.4); this.fill = new THREE.DirectionalLight('#dfe8ff', 1.1); this.fill.position.set(-0.5, 1.6, 1.4); this.scene.add(this.fill, this.sun, this.sun.target, this.hemi, this.glow, this.red, this.boom);
    this.mfd = new THREE.CanvasTexture(mfd); this.mfd.colorSpace = THREE.SRGBColorSpace; this.mfd.generateMipmaps = false; this.mfd.minFilter = THREE.LinearFilter; this.scr = new THREE.MeshBasicMaterial({ map: this.mfd, toneMapped: false }); this.crackT = cracks();
    this.crack = new THREE.MeshBasicMaterial({ map: this.crackT[0], transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }); this.sway = { x: 0, y: 0, r: 0, z: 0 }; this.sw = { a: 0, v: 0, b: 0, w: 0 }; this.flash = 0; this.cs = V();
    const s = new Hull(); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, l = i % 2 ? 0.55 : 1, c = Math.cos(a), n = Math.sin(a); s.skin([[[c * l, n * l, 0]], [[-n * 0.2, c * 0.2, 0.12]], [[n * 0.2, -c * 0.2, 0.12]]].map(q => [q[0], q[0], q[0]]), '#f0c050'); s.tri([c * l, n * l, 0], [-n * 0.22, c * 0.22, 0], [0, 0, 0.2], [0, 0, -1], '#ffd97a'); s.tri([c * l, n * l, 0], [n * 0.22, -c * 0.22, 0], [0, 0, 0.2], [0, 0, -1], '#c98f2c'); } s.box(0, 1.9, 0, 0.5, 2.6, 0.04, '#3a5fd0'); s.box(0, 1.9, 0.01, 0.14, 2.6, 0.04, '#dfe9ff'); s.box(0, 5.6, 0, 0.09, 5, 0.03, '#2d4280'); this.medalG = s.geo(); this.medalM = metal({ pan: 0.01, rough: 0.32, met: 0.35, env: 2 });
  }
  layout(L) {
    const { W, H, dash, top, m } = L, cam = this.cam; cam.fov = L.portrait ? 70 : 52; cam.aspect = W / H; cam.updateProjectionMatrix(); for (const c of [...this.g.children]) { this.g.remove(c); if (c.geometry !== this.medalG) c.geometry?.dispose(); }
    const hh = Math.tan(cam.fov * Math.PI / 360), px = 2 * hh / H, X = (x, z) => (x - W / 2) * px * -z, Y = (y, z) => (H / 2 - y) * px * -z, P = (x, y, z) => [X(x, z), Y(y, z), z], lip = H - dash;
    const A = '#4a5366', B = '#76829a', D = '#3d4759', K = '#141922', CU = '#c8702c', h = new Hull(), l = new Hull();
    // hood: a padded cowl, higher in the middle
    const n = 18, far = i => { const u = i / n * 2 - 1; return P(W / 2 + u * W * 0.56, lip - Math.min(26, dash * 0.1) * (1 - u * u) + 16 * u * u * u * u, -1.75); }, near = i => { const u = i / n * 2 - 1; return P(W / 2 + u * W * 0.56, lip + 9 + 7 * u * u - 5 * (1 - u * u), -0.99); };
    for (let i = 0; i < n; i++) { const o = [0, -9, -1.3], a = far(i), b = far(i + 1), c = near(i + 1), d = near(i); l.tri(a, b, c, o, i % 2 ? '#20262f' : '#1d232c'); l.tri(a, c, d, o, i % 2 ? '#20262f' : '#1d232c'); h.beam(d, c, 0.016, 0.02, '#2a323e'); h.beam([d[0], d[1] - 0.013, d[2] + 0.004], [c[0], c[1] - 0.013, c[2] + 0.004], 0.004, 0.004, CU, 0.25); }
    // panel face, darker under the hood
    const pf = (y0, y1, k) => l.skin([[P(-20, y0, -1), P(W + 20, y0, -1), P(W + 20, y1, -1), P(-20, y1, -1)], [P(-20, y0, -1.05), P(W + 20, y0, -1.05), P(W + 20, y1, -1.05), P(-20, y1, -1.05)]], k); pf(lip + 4, lip + 20, K); pf(lip + 20, H + 40, D);
    // screens, with bezels
    const cut = [[0, m.a], [m.a, m.b], [m.b, 1]]; cut.forEach(([a, b], i) => { const x0 = m.x + a * m.w + 3, x1 = m.x + b * m.w - 3, y0 = m.y, y1 = m.y + m.h, q = (x, y) => P(x, y, -0.985), bz = px * 5.2; for (const [s, e] of [[q(x0, y0), q(x1, y0)], [q(x1, y0), q(x1, y1)], [q(x1, y1), q(x0, y1)], [q(x0, y1), q(x0, y0)]]) h.beam(s, e, bz, L.desk ? 0.008 : 0.03, i === 1 ? B : A);
      for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) { const c = q(x, y); h.cyl([c[0], c[1], c[2]], [c[0], c[1], c[2] + bz * 2], bz * 0.8, bz * 0.65, 6, CU); }
      const g = new THREE.PlaneGeometry(X(x1, -0.985) - X(x0, -0.985), Y(y0, -0.985) - Y(y1, -0.985)), uv = g.attributes.uv, u0 = a + 3 / m.w, u1 = b - 3 / m.w; for (let k = 0; k < 4; k++) uv.setX(k, uv.getX(k) ? u1 : u0); const s = new THREE.Mesh(g, this.scr); s.position.set(X((x0 + x1) / 2, -0.985), Y((y0 + y1) / 2, -0.985), -0.985); this.g.add(s); });
    // the lower panel: seams, screws, a copper line, a few switches
    const yb = m.y + m.h + 9; if (L.portrait) { h.beam(P(8, yb, -0.99), P(W - 8, yb, -0.99), 0.004, 0.012, CU, 0.2); for (let i = 0; i < 7; i++) { const c = P(W * 0.5 - 27 + i * 9, H - 11 - L.bottom, -0.98); h.cyl(c, [c[0], c[1] + (i % 3 ? 0.012 : -0.004), c[2] + 0.03], 0.004, 0.003, 5, i % 3 ? '#b8c2d2' : '#ff5a4a', i % 3 ? 0 : 0.7); } }
    for (const x of [12, W - 12]) for (const y of [yb + 14, H - 14 - L.bottom]) { const c = P(x, y, -0.99); h.cyl(c, [c[0], c[1], c[2] + 0.01], 0.009, 0.007, 6, A); }
    // canopy: two pillars leaning in toward the top, a header, side sills
    const wide = L.portrait ? 1 : 1.25, tx = L.portrait ? W * 0.15 : W * 0.2;
    h.sym(h => { const a = P(W + 7, lip + 10, -1.5), b = P(W + 3, lip * 0.62, -1.2), c = P(W - tx * 0.42, lip * 0.24 + top * 0.3, -0.95), d = P(W - tx, -26, -0.78), w = 0.075 * wide; const pts = [a, b, c, d];
      for (let i = 0; i < 3; i++) { const p = pts[i], q = pts[i + 1]; h.beam(p, q, w, 0.05, B); h.beam([p[0] - w * 0.42, p[1], p[2] + 0.022], [q[0] - w * 0.42, q[1], q[2] + 0.022], 0.009, 0.016, CU, 0.12); h.beam([p[0] + w * 0.1, p[1], p[2] + 0.027], [q[0] + w * 0.1, q[1], q[2] + 0.027], 0.006, 0.006, '#43f0ff', 0.7); for (let k = 0; k < 7; k++) { const t = (k + 0.5) / 7; h.ball(lerp(p[0], q[0], t) - w * 0.17, lerp(p[1], q[1], t), lerp(p[2], q[2], t) + 0.026, 0.0052, '#8792a6', 0, 1, 6); } if (i) h.ball(p[0], p[1], p[2], 0.045 * wide, A, 0, 1, 8); }
      const s0 = P(W + 30, lip - (L.portrait ? 34 : 20), -0.62), s1 = P(W * 0.965, lip + 12, -1.62); h.beam(s0, s1, 0.09, 0.06, A); h.beam([s0[0] - 0.04, s0[1] + 0.03, s0[2]], [s1[0] - 0.04, s1[1] + 0.03, s1[2]], 0.012, 0.012, CU, 0.1); });
    const hy = Math.max(2, top * 0.5 - 2), ht = (top + 12) * px * 0.78 + 0.03; h.beam(P(-30, hy, -0.78), P(W + 30, hy, -0.78), ht, 0.06, A); h.beam(P(W * 0.3, top + 3, -0.75), P(W * 0.7, top + 3, -0.75), 0.005, 0.008, '#ffd27a', 0.6);
    this.g.add(new THREE.Mesh(h.geo(), this.mat), new THREE.Mesh(l.geo(), this.leather));
    // glass, for the cracks
    const gz = -1.15, gm = new THREE.Mesh(new THREE.PlaneGeometry(X(W, gz) - X(0, gz), Y(0, gz) - Y(lip, gz)), this.crack); gm.position.set(0, (Y(0, gz) + Y(lip, gz)) / 2, gz); gm.renderOrder = 3; this.g.add(gm);
    // the Star of Theta-9, on its ribbon
    this.medal = new THREE.Mesh(this.medalG, this.medalM); const z = -0.84, sc = Math.min(12, W * 0.028) * px * -z; this.medal.scale.setScalar(sc); this.medalAt = [X(L.portrait ? W * 0.885 : W * 0.8, z), Y(top + (L.portrait ? 66 : 6), z), z, sc * 7]; this.g.add(this.medal);
  }
  // f: what the ship is doing this frame
  tick(dt, t, f) {
    const s = this.sway, w = this.sw; s.x = damp(s.x, clamp(-f.yaw * 0.024, -0.06, 0.06), 7, dt); s.y = damp(s.y, clamp(-f.pitch * 0.018, -0.04, 0.04), 7, dt); { const g = this.lurch ||= { p: 0, v: 0 }, a = clamp(-f.acc * 0.0045, -1, 1.25), h = Math.min(dt, 0.04); g.v += ((a - g.p) * 95 - g.v * 8.5) * h; g.p += g.v * h; s.z = g.p > 0 ? g.p * 0.12 : g.p * 0.05; } // your weight: thrown forward by the brake, pressed into the seat by the boost
    const lp = this.lurch.p; s.r = damp(s.r, f.yaw * 0.012, 6, dt); const k = f.shake;
    this.g.position.set(s.x + rnd(-k, k) * 0.012, s.y + rnd(-k, k) * 0.012 + Math.sin(t * 1.1) * 0.0012 + lp * 0.03, s.z); this.g.rotation.x = lp * 0.028; this.g.rotation.z = s.r + rnd(-k, k) * 0.006;
    w.v += (-w.a * 26 - w.v * 1.5 + f.yaw * 9 + rnd(-k, k) * 14) * dt; w.a += w.v * dt; w.w += (-w.b * 26 - w.w * 1.5 + f.pitch * 6 + clamp(-f.acc * 0.05, -26, 26)) * dt; w.b += w.w * dt; const [mx, my, mz, ml] = this.medalAt; this.medal.position.set(mx + Math.sin(w.a) * ml, my - Math.cos(w.a) * ml, mz + Math.sin(w.b) * ml * 0.6); this.medal.rotation.set(w.b * 0.7, Math.sin(t * 0.7) * 0.35 + w.a, w.a);
    this.sun.position.copy(f.sun).multiplyScalar(5); this.sun.color.copy(f.light.color); this.sun.intensity = f.light.intensity * 0.72 * f.sunK; this.hemi.color.copy(f.hemi.color).lerp(GREY, 0.6); this.hemi.groundColor.copy(f.hemi.groundColor).lerp(GREY, 0.3); this.scene.environment = f.env; this.scene.environmentIntensity = 0.95; this.scene.environmentRotation.setFromQuaternion(f.inv);
    this.red.intensity = f.alarm ? 1.1 + Math.sin(t * 9) * 0.9 : damp(this.red.intensity, 0, 8, dt); this.flash = Math.max(0, this.flash - dt * 3.4); this.boom.intensity = this.flash * 5; this.crack.map = this.crackT[f.hull <= 1 ? 1 : 0]; this.crack.opacity = damp(this.crack.opacity, f.hull < 3 ? 0.75 : 0, 9, dt);
  }
}
