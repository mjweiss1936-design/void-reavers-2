// Thumbs, mouse, keys. On a phone: drag anywhere that isn't a button to steer; the right thumb has the weapons.
// One tap of FIRE is one blast.
import { clamp, damp, buzz } from './util.js';

export function createInput({ pad, btns, stickEl, knobEl, G, touch, opts, busy, onPause }) {
  const ptr = new Map(), keys = new Set(), R = 52; let L = null, mouse = null, mbtn = 0, kx = 0, ky = 0, used = touch; const el = {}; for (const b of btns) el[b.dataset.k] = b;
  const hit = (x, y) => { let best = null, bd = 1e9; for (const k in L.btn) { if (el[k].hidden) continue; const b = L.btn[k], d = Math.hypot(x - b.x, y - b.y) - b.r; if (d < 12 && d < bd) { bd = d; best = k; } } return best; };
  const showStick = p => { const o = p || L.stick; stickEl.style.transform = `translate(${o.ox ?? o.x}px,${o.oy ?? o.y}px)`; stickEl.classList.toggle('on', !!p); knobEl.style.transform = p ? `translate(${(p.x - p.ox)}px,${(p.y - p.oy)}px)` : ''; };
  pad.addEventListener('pointerdown', e => { if (busy()) return; e.preventDefault(); if (e.pointerType === 'mouse') { mouse = { x: e.clientX, y: e.clientY }; if (e.button === 0) G.trig++; mbtn |= e.button === 2 ? 2 : e.button === 0 ? 1 : 0; return; } used = true; document.body.classList.add('touch'); try { pad.setPointerCapture(e.pointerId); } catch {} const k = hit(e.clientX, e.clientY); if (k) { if (k === 'fire') G.trig++; ptr.set(e.pointerId, { k }); buzz(8); } else if (![...ptr.values()].some(p => p.steer)) { const p = { steer: true, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY }; ptr.set(e.pointerId, p); showStick(p); } });
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { mouse = { x: e.clientX, y: e.clientY }; return; } const p = ptr.get(e.pointerId); if (!p) return; if (p.steer) { p.x = e.clientX; p.y = e.clientY; const dx = p.x - p.ox, dy = p.y - p.oy, d = Math.hypot(dx, dy); if (d > R) { p.ox += dx * (1 - R / d); p.oy += dy * (1 - R / d); } showStick(p); } else p.k = hit(e.clientX, e.clientY); });
  const up = e => { if (e.pointerType === 'mouse') { mbtn &= e.button === 2 ? ~2 : ~1; return; } const p = ptr.get(e.pointerId); if (!p) return; ptr.delete(e.pointerId); if (p.steer) showStick(null); };
  addEventListener('pointerup', up); addEventListener('pointercancel', up); document.addEventListener('mouseleave', () => mouse = null);
  addEventListener('keydown', e => { if (e.ctrlKey && e.key !== 'Control' || e.metaKey || e.altKey) return; if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) { onPause(); return; } if (busy()) return; if (e.code === 'Space' && !e.repeat) G.trig++; keys.add(e.code); if (/^(Arrow|Space|Tab)/.test(e.code)) e.preventDefault(); });
  addEventListener('keyup', e => keys.delete(e.code)); const drop = () => { ptr.clear(); keys.clear(); G.trig = 0; mbtn = 0; if (L) showStick(null); }; addEventListener('blur', drop);
  const down = (...c) => c.some(k => keys.has(k));
  return {
    drop, get used() { return used; }, layout(l) { L = l; for (const k in l.btn) { const b = l.btn[k], s = el[k].style; s.width = s.height = b.r * 2 + 'px'; s.transform = `translate(${b.x - b.r}px,${b.y - b.r}px)`; } showStick(null); },
    tick(dt) {
      const S = G.stick, B = {}; let x = 0, y = 0; for (const p of ptr.values()) { if (p.steer) { x = (p.x - p.ox) / R; y = -(p.y - p.oy) / R; const m = Math.hypot(x, y), d = 0.07; if (m < d) x = y = 0; else { const k = (Math.min(1, m) - d) / (1 - d) / m; x *= k; y *= k; } } else { if (p.k) B[p.k] = true; } }
      const tx = (down('ArrowRight', 'KeyD') ? 1 : 0) - (down('ArrowLeft', 'KeyA') ? 1 : 0), ty = (down('ArrowUp', 'KeyW') ? 1 : 0) - (down('ArrowDown', 'KeyS') ? 1 : 0); kx = damp(kx, tx, 9, dt); ky = damp(ky, ty, 9, dt); if (Math.abs(kx) < 0.01) kx = 0; if (Math.abs(ky) < 0.01) ky = 0;
      if (tx || ty || kx || ky) { x = kx; y = ky; if (tx || ty) mouse = null; } else if (mouse && !used) { const r = L.aim, mx = (mouse.x - L.W / 2) / r, my = -(mouse.y - L.cy) / r, m = Math.hypot(mx, my); if (m > 0.05) { const k = Math.min(1, (m - 0.05) / 0.95) / m; x = mx * k; y = my * k; } }
      S.x = clamp(x, -1, 1); S.y = clamp(opts.invert ? -y : y, -1, 1); S.m = Math.hypot(x, y);
      if (down('Space') || mbtn & 1) B.fire = true; if (down('KeyE', 'KeyM') || mbtn & 2) B.msl = true; if (down('KeyQ', 'KeyT')) B.trp = true; if (down('ShiftLeft', 'ShiftRight')) B.boost = true; if (down('KeyX', 'ControlLeft')) B.brake = true; G.btn = B; for (const k in el) el[k].classList.toggle('on', !!B[k]);
    } };
}
