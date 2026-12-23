// Small maths helpers shared by everything.
import * as THREE from 'three';
export const buzz = ms => { if (navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(ms); };
export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const rnd = (a, b) => a + Math.random() * (b - a);
export const ri = (a, b) => Math.floor(rnd(a, b + 1));
export const pick = a => a[Math.random() * a.length | 0];
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const randDir = (o = V()) => { const z = rnd(-1, 1), a = rnd(0, TAU), r = Math.sqrt(1 - z * z); return o.set(Math.cos(a) * r, z, Math.sin(a) * r); };

const X = V(), Y = V(), M = new THREE.Matrix4(), UP = V(0, 1, 0);
// Point a model's nose (+Z) along dir.
export function orient(q, dir, up = UP) {
  X.crossVectors(up, dir); if (X.lengthSq() < 1e-6) X.set(1, 0, 0); X.normalize(); Y.crossVectors(dir, X);
  return q.setFromRotationMatrix(M.makeBasis(X, Y, dir));
}
// Turn a unit direction toward another by at most `max` radians.
const AX = V(), QQ = new THREE.Quaternion();
export function turnTo(dir, want, max) {
  const d = clamp(dir.dot(want), -1, 1), a = Math.acos(d); if (a < 1e-4) return 0;
  AX.crossVectors(dir, want); if (AX.lengthSq() < 1e-8) AX.set(dir.y, -dir.x, 0.01); AX.normalize();
  dir.applyQuaternion(QQ.setFromAxisAngle(AX, Math.min(a, max))).normalize(); return a;
}
// Where to aim so a shot of speed s from p meets a target at q moving at v.
export function lead(out, p, q, v, s) {
  const x = q.x - p.x, y = q.y - p.y, z = q.z - p.z, a = v.lengthSq() - s * s, b = 2 * (x * v.x + y * v.y + z * v.z), c = x * x + y * y + z * z;
  let t = 0; const D = b * b - 4 * a * c; if (D > 0 && Math.abs(a) > 1e-3) { const r = Math.sqrt(D), t1 = (-b - r) / (2 * a), t2 = (-b + r) / (2 * a); t = t1 > 0 && (t1 < t2 || t2 < 0) ? t1 : Math.max(0, t2); }
  return out.copy(q).addScaledVector(v, Math.min(t, 3));
}
// Closest approach of a point to the segment a→b (squared distance).
export function segDist2(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = dx * dx + dy * dy + dz * dz;
  const t = l > 0 ? clamp(((p.x - a.x) * dx + (p.y - a.y) * dy + (p.z - a.z) * dz) / l) : 0;
  const x = p.x - a.x - dx * t, y = p.y - a.y - dy * t, z = p.z - a.z - dz * t; return x * x + y * y + z * z;
}
