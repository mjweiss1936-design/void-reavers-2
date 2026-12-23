// Void Reavers 2: puts the window, the cockpit, the glass and the menus together.
import * as THREE from 'three';
import { Sky } from './sky.js';
import { Hyper } from './fx.js';
import { Cockpit } from './cockpit.js';
import { Hud } from './hud.js';
import { createComms } from './comms.js';
import { createInput } from './input.js';
import { createGame } from './game.js';
import { MISSIONS, begin } from './missions.js';
import { createDeck } from './deck.js';
import VRAudio from './vr-audio.js';
import { V, clamp, damp, lerp } from './util.js';

const $ = s => document.querySelector(s), UA = navigator.userAgent, TOUCH = matchMedia('(pointer:coarse)').matches || (navigator.maxTouchPoints > 1 && /Android|iPhone|iPad|Macintosh/.test(UA)), A = VRAudio.sfx;
document.body.classList.toggle('touch', TOUCH);
const save = (() => { try { return JSON.parse(localStorage.getItem('vr2-save')) || {}; } catch { return {}; } })(); save.done ||= {}; const store = () => { try { localStorage.setItem('vr2-save', JSON.stringify(save)); } catch {} };

/* ---- the picture ---- */
const canvas = $('#gl'), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); renderer.autoClear = false; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, 1, 1, 45000), sky = new Sky(scene, renderer, TOUCH ? 512 : 1024), mfd = document.createElement('canvas'), hud = new Hud($('#hud'), mfd), pit = new Cockpit(mfd), hyper = new Hyper(), comms = createComms($('#comms'));
let L = {}, dpr = Math.min(devicePixelRatio || 1, 2), topDpr = dpr, boostK = 0, hyperK = 0, fadeT = 0, whiteT = 0, white = 0, fade = 0, paused = false, screen = 'title', sel = 0, guard = null, retries = 0, snap = null, odd = 0, wasCine = false, deckOn = false;

const ui = {
  touch: TOUCH, tip(h) { const e = $('#tip'); if (h) e.innerHTML = h; e.classList.toggle('show', !!h); },
  banner(t, s, kind = '') { const e = $('#banner'); e.className = ''; void e.offsetWidth; e.innerHTML = ''; const b = document.createElement('b'), i = document.createElement('span'); b.textContent = t; i.textContent = s || ''; e.append(b, i); e.className = 'show ' + kind; },
  guard(s) { guard = s; $('#guard').hidden = !s; if (s) $('#guard b').textContent = s.name; }, arm() { $('[data-k=msl]').hidden = !G.player.arms && !deckOn; $('[data-k=trp]').hidden = !G.player.torps || deckOn; $('[data-k=brake]').hidden = deckOn; $('[data-k=msl]').textContent = deckOn ? 'Nade' : 'Missile'; $('[data-k=boost]').textContent = deckOn ? 'Dash' : 'Boost'; document.body.classList.toggle('arms', !!G.player.arms); document.body.classList.toggle('torps', !!G.player.torps); },
  // on foot, or back in the cockpit
  deck(on) { if (on === deckOn) return; deckOn = on; if (on) { G.player.spd = 0; layout(); deck.begin(); G.mode = 'deck'; } else deck.end(); document.body.classList.toggle('deck', on); ui.arm(); layout(); }, downed(t, s) { if (screen === 'play' && deckOn) fail(t, s); }, pod(on) { document.body.classList.toggle('pod', on); },
  fade(k) { fadeT = k; }, white(k) { whiteT = k; if (k) white = Math.max(white, k); },
  saved(i, s) { save.ck = { i, s }; store(); snap = { score: G.score, kills: G.kills }; if (s) ui.check(); }, check() { const e = $('#check'); e.classList.remove('show'); void e.offsetWidth; e.classList.add('show'); },
  dead() { ui.tip(''); setTimeout(() => { if (G.mode === 'dead') fail('Ship lost', 'Your pod is on its way back to the last checkpoint.'); }, 2300); }, lost(f) { fail(f.name + ' lost', 'Without her there is no mission.'); },
  win() { const i = G.mi, r = rank(), old = save.done[i]; save.done[i] = { rank: !old || 'SABC'.indexOf(r) < 'SABC'.indexOf(old.rank) ? r : old.rank, score: Math.max(old?.score || 0, G.score) }; save.ck = null; store(); G.mode = 'cine'; G.look = null; ui.guard(null); const last = i === MISSIONS.length - 1; if (!last) VRAudio.jingle('win', 'menu'); results(r, last); }
};
const G = createGame({ scene, cam, sky, hud, comms, ui, touch: TOUCH, low: TOUCH }), P = G.player;
const deck = createDeck({ G, hud, ui, comms, sky, touch: TOUCH }); G.deck = deck; G.usedTouch = () => input.used;
const input = createInput({ pad: $('#pad'), btns: [...document.querySelectorAll('#pad button')], stickEl: $('#stick'), knobEl: $('#stick i'), G, touch: TOUCH, opts: save, busy: () => screen !== 'play' || paused, onPause: () => { if (screen === 'play') pause(!paused); } });
const rank = () => { const h = G.hits + retries * 8; return h <= 4 ? 'S' : h <= 10 ? 'A' : h <= 22 ? 'B' : 'C'; };

/* ---- layout ---- */
function layout() {
  const W = innerWidth, H = innerHeight, cs = getComputedStyle($('#safe')), st = parseFloat(cs.paddingTop) || 0, sb = parseFloat(cs.paddingBottom) || 0, portrait = H > W * 1.05, small = !portrait && H < 520, desk = !TOUCH && !portrait && !small, bottom = Math.min(sb, 24), top = st + (small ? 30 : desk ? 46 : 38); let dash, m;
  if (portrait) { dash = Math.round(clamp(H * 0.4, 258, 350)) + bottom; const w = Math.min(W - 16, 560), h = clamp((dash - bottom) * 0.315, 80, 112); m = { w, h, x: (W - w) / 2, y: H - dash + 23, a: 0.27, b: 0.715 }; }
  else { dash = Math.round(small ? clamp(H * 0.34, 88, 150) : clamp(H * 0.25, 150, 230)) + bottom; const w = small ? Math.min(W * 0.44, 400) : Math.min(W * 0.52, desk ? 740 : 640); m = { w, h: dash - bottom - (small ? 30 : 42), x: (W - w) / 2, y: H - dash + (small ? 21 : 26), a: 0.27, b: 0.715 }; }
  const k = portrait ? clamp((dash - bottom - 23 - m.h - 8) / 146, 0.9, 1.22) : clamp(H / 330, 0.88, 1.2), b = (x, y, r) => ({ x: W - x * k, y: H - y * k - bottom, r: r * k }), wh = H - dash - top; L = { W, H, desk, ui: desk ? clamp(H / 600, 1.2, 1.9) : 1, dui: desk ? 1.3 : 1, portrait, dash, top, bottom, m, cy: top + wh * 0.5, aim: Math.min(W, wh) * 0.46, btn: { fire: b(55, 52, 41), msl: b(134, 37, 29.5), boost: b(43, 121, 26.5), brake: b(103, 122, 24.5), trp: b(157, 96, 26.5) }, stick: { x: portrait ? Math.max(78, W * 0.215) : Math.max(92, W * 0.12), y: H - bottom - (portrait ? 70 * k : 84) } };
  if (deckOn) { L.dash = 0; L.cy = H / 2; const q = portrait ? k : k * 0.95, d = (x, y, r) => ({ x: W - x * q, y: H - y * q - bottom, r: r * q }); Object.assign(L.btn, { fire: d(62, 88, 43), msl: d(144, 48, 28), boost: d(146, 122, 29) }); L.stick.y = H - bottom - 108; deck.layout(L); }
  const mn = Math.min(W, wh) / 2, mx = Math.max(W, wh) / 2; L.focal0 = Math.max(mn / Math.tan(Math.PI / 6), mx / Math.tan(0.8)); L.focal = L.focal0;
  renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); hyper.u.uA.value.set(W / H, 1); hyper.u.uC.value.set(0, 1 - 2 * L.cy / H); G.st.u.uPx.value = 1.5 / L.focal; if (G.dust.u.uPx) G.dust.u.uPx.value = 1 / L.focal; hud.layout(L, devicePixelRatio || 1); if (!deckOn) { pit.mfd.dispose(); pit.layout(L); } input.layout(L); lens(); const s = document.documentElement.style; s.setProperty('--top', top + 'px'); s.setProperty('--st', st + 'px'); s.setProperty('--dash', dash + 'px'); s.setProperty('--win', (deckOn ? H - (portrait ? 200 : small ? 40 : 70) : H - dash) + 'px'); document.body.classList.toggle('land', !portrait); document.body.classList.toggle('desk', desk); document.body.classList.toggle('wide', desk && W > 1080); document.body.classList.toggle('small', small); }
function lens() { if (G.mode === 'title') { const k = L.portrait ? 0 : L.H < 520 ? -0.24 : 0.2; cam.fov = L.portrait ? 62 : 48; cam.aspect = L.W / L.H; cam.setViewOffset(L.W, L.H, -L.W * k, L.portrait ? L.H * 0.21 : 0, L.W, L.H); return; } L.focal = L.focal0 * lerp(1, 0.84, boostK); cam.fov = 2 * Math.atan(L.H / 2 / L.focal) * 180 / Math.PI; cam.aspect = L.W / L.H; cam.setViewOffset(L.W, L.H, 0, L.H / 2 - L.cy, L.W, L.H); }

/* ---- menus ---- */
const show = n => { screen = n; for (const e of document.querySelectorAll('.screen')) e.hidden = e.id !== n; document.body.classList.toggle('play', n === 'play'); input.drop(); document.activeElement?.blur?.(); if (n !== 'play') input.free(); };
const open = () => true; // every mission can be flown in any order
function title() { G.clear(); comms.clear(); ui.tip(''); ui.guard(null); fadeT = 0; whiteT = 0; paused = false; VRAudio.setPaused(false); G.hyper = 0; G.mode = 'title'; G.sky.set('maw'); G.drift = null; G.titleT = 0; G.solid({ shape: 'flagship', pos: V(0, 0, 0), q: new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), 0.5), scale: 3.2, foe: true, mat: 'flag', win: 0.3, pan: 0.05, boxes: [] }); let n = MISSIONS.findIndex((_, i) => !save.done[i]); if (n < 0) n = 0; sel = save.ck && open(save.ck.i) ? save.ck.i : n; show('title'); list(); VRAudio.play('menu'); }
function list() { const e = $('#missions'); e.innerHTML = ''; MISSIONS.forEach((m, i) => { const b = document.createElement('button'), d = save.done[i], o = open(i); b.className = 'mission' + (i === sel ? ' sel' : ''); b.disabled = !o; b.innerHTML = '<i></i><span><b></b><small></small></span><em></em>'; b.querySelector('i').textContent = i + 1; b.querySelector('b').textContent = m.name; b.querySelector('small').textContent = o ? m.tag : ''; b.querySelector('em').textContent = d ? d.rank : ''; b.onclick = () => { sel = i; A.ui('move'); list(); }; e.append(b); }); $('#brief').textContent = MISSIONS[sel].brief; const c = save.ck?.i === sel && save.ck.s > 0; $('#go').textContent = c ? 'Continue' : 'Launch'; $('#over').hidden = !c; }
function start(i, s = 0, again) { VRAudio.unlock(); awake(); if (!again) { Object.assign(G, { score: 0, time: 0, kills: 0, hits: 0, fired: 0, landed: 0 }); retries = 0; } else { retries++; if (snap) { G.score = snap.score; G.kills = snap.kills; } } comms.clear(); ui.tip(''); document.body.classList.remove('held'); fade = 1; fadeT = 0; white = whiteT = 0; hyperK = 0; paused = false; VRAudio.setPaused(false); sel = i; begin(G, i, s); show('play'); input.grab(); $('#banner').className = ''; if (!again) setTimeout(() => ui.banner(MISSIONS[i].name, 'Mission ' + (i + 1)), 300); }
function pause(on) { if (screen !== 'play' || paused === on) return; paused = on; input.drop(); $('#pause').hidden = !on; document.activeElement?.blur?.(); if (on) input.free(); else input.grab(); document.body.classList.toggle('held', on); VRAudio.setPaused(on); if (on) { toggles(); $('#skip').hidden = G.mi === MISSIONS.length - 1; } }
function fail(t, s) { show('fail'); $('#fskip').hidden = G.mi === MISSIONS.length - 1; $('#fail h2').textContent = t; $('#fail p').textContent = s; }
function results(r, last) { show('win'); $('#win h2').textContent = last ? 'The war is over. Again.' : MISSIONS[G.mi].name + ' complete'; $('#win .rank').textContent = r; $('#win .rank').className = 'rank r' + r; const acc = G.fired ? Math.min(100, Math.round(G.landed / G.fired * 100)) : 0; const dl = $('#win dl'); dl.innerHTML = ''; for (const [k, v] of [['Score', G.score.toLocaleString('en-US')], ['Reavers down', G.kills], ['Accuracy', acc + '%'], ['Hits taken', G.hits], ['Time', G.clock()]]) { const a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = k; b.textContent = v; dl.append(a, b); } $('#next').hidden = last; A.medal(); }
function toggles() { const set = (id, on) => { const b = $(id); b.setAttribute('aria-pressed', on); }; for (const w of ['', '2']) { set('#music' + w, VRAudio.musicOn); set('#sfx' + w, VRAudio.sfxOn); } set('#invert', !!save.invert); for (const s of ['#full', '#full2']) set(s, !!document.fullscreenElement); }
for (const w of ['', '2']) { $('#music' + w).onclick = () => { VRAudio.unlock(); VRAudio.setMusic(!VRAudio.musicOn); toggles(); }; $('#sfx' + w).onclick = () => { VRAudio.unlock(); VRAudio.setSfx(!VRAudio.sfxOn); toggles(); }; }
const full = () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => {}); }; for (const s of ['#full', '#full2']) { $(s).onclick = full; $(s).hidden = TOUCH || !document.fullscreenEnabled; } document.addEventListener('fullscreenchange', toggles);
// menus from the keyboard: Enter for the big button, arrows to pick a mission, F for full screen
addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return; if (e.code === 'KeyF') { full(); return; } if (screen === 'play' && !paused) return; if (screen === 'title' && /^Arrow(Up|Down)$/.test(e.code)) { sel = clamp(sel + (e.code === 'ArrowUp' ? -1 : 1), 0, MISSIONS.length - 1); A.ui('move'); list(); e.preventDefault(); return; } if (e.code !== 'Enter' || document.activeElement?.matches('button')) return; e.preventDefault(); const b = paused ? $('#resume') : screen === 'title' ? $('#go') : screen === 'fail' ? $('#retry') : screen === 'win' ? $($('#next').hidden ? '#wquit' : '#next') : null; b?.click(); });
$('#invert').onclick = () => { save.invert = !save.invert; store(); toggles(); };
$('#go').onclick = () => { A.ui('ok'); start(sel, save.ck?.i === sel ? save.ck.s : 0); }; $('#over').onclick = () => start(sel, 0); $('#pbtn').onclick = () => pause(true); $('#resume').onclick = () => pause(false); $('#restart').onclick = () => { $('#pause').hidden = true; start(G.mi, G.stage, true); }; $('#quit').onclick = () => { $('#pause').hidden = true; title(); };
$('#skip').onclick = () => { $('#pause').hidden = true; start(G.mi + 1); }; $('#fskip').onclick = () => start(G.mi + 1); $('#retry').onclick = () => start(G.mi, G.stage, true); $('#fquit').onclick = title; $('#next').onclick = () => start(G.mi + 1); $('#again').onclick = () => start(G.mi); $('#wquit').onclick = title; $('#comms').onclick = () => comms.skip();

let lock = null; async function awake() { try { lock = await navigator.wakeLock?.request('screen'); } catch {} }
for (const n of ['pointerdown', 'touchend', 'keydown']) addEventListener(n, () => VRAudio.unlock(), { passive: true }); for (const n of ['gesturestart', 'gesturechange', 'contextmenu', 'dblclick']) document.addEventListener(n, e => e.preventDefault()); document.addEventListener('touchmove', e => { if (!e.target.closest?.('.scroll')) e.preventDefault(); }, { passive: false });
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (screen === 'play') pause(true); else VRAudio.setPaused(true); } else { if (!paused) VRAudio.setPaused(false); if (lock) awake(); } }); addEventListener('blur', () => { if (screen === 'play' && !window.vr2.noPause) pause(true); });
addEventListener('resize', layout); addEventListener('orientationchange', () => setTimeout(layout, 250)); visualViewport?.addEventListener('resize', () => { if (visualViewport.scale === 1) layout(); });

/* ---- one frame ---- */
const v0 = V(), inv = new THREE.Quaternion(), sun = V(), F = {};
function advance(dt) {
  if (!paused) { input.tick(dt);
    if (G.mode === 'title') { const t = G.titleT += dt, h = sky.u.uHole.value, d = L.portrait ? 1650 : 1300; P.pos.set(-h.x * d + Math.sin(t * 0.05) * 160, -h.y * d - 60 + Math.sin(t * 0.07) * 40, -h.z * d); P.vel.set(0, 0, 0); G.face(V(0, -20, 0)); P.roll = Math.sin(t * 0.06) * 0.06; }
    v0.copy(P.vel); G.update(dt); if (deckOn) deck.tick(G.dt); G.acc = G.mode === 'fly' || G.mode === 'room' || G.mode === 'run' || G.mode === 'launch' ? damp(G.acc || 0, clamp(v0.negate().add(P.vel).dot(P.fwd) / dt, -600, 600), 22, dt) : 0; comms.tick(dt); G.hyperT = G.hyper ? (G.hyperT || 0) + dt : 0; }
  boostK = damp(boostK, P.boosting && G.mode !== 'title' ? 1 : G.mode === 'launch' ? clamp(P.spd / 330) : 0, 5, dt); lens(); hyperK = damp(hyperK, G.hyper || 0, G.hyper ? 5 : 14, dt); if (hyperK < 0.01) hyperK = 0; hyper.u.uK.value = Math.min(1, hyperK * 1.05); hyper.u.uT.value = G.t;
  if (G.white) { white = Math.max(white, G.white); G.white = 0; } white = whiteT > white ? damp(white, whiteT, 9, dt) : damp(white, whiteT, 2.6, dt); fade += clamp(fadeT - fade, -dt * 2.6, dt * 4.5);
  const s = $flash.style, w = white > 0.004 ? white : 0; s.opacity = Math.max(w, fade); s.background = fade > w ? '#000' : '#eef8ff'; s.display = w || fade ? 'block' : 'none';
  const on = G.mode !== 'title', seat = on && !deckOn && G.mode !== 'pod'; if (seat) { inv.copy(cam.quaternion).invert(); sun.copy(sky.dir).applyQuaternion(inv); pit.flash = Math.max(pit.flash, G.cockFlash || 0); G.cockFlash = 0; G.cockCyan = Math.max(0, (G.cockCyan || 0) - dt * 5); pit.glow.intensity = 0.11 + G.cockCyan * 0.42; pit.tick(dt, G.t, Object.assign(F, { yaw: P.yr, pitch: P.pr, acc: G.acc || 0, boost: P.boosting || G.mode === 'launch', brake: !!G.btn.brake, shake: G.shake, sun, light: sky.light, sunK: 1, hemi: sky.hemi, env: sky.env.texture, inv, alarm: P.alive && P.cells === 0 && G.mode !== 'cine', hull: P.hull })); if (!(odd++ & 1) || window.vr2.sync) { hud.dash(G, G.t); pit.mfd.needsUpdate = true; } }
  if (deckOn) deck.hud(paused ? 0 : dt); else hud.draw(G, cam, dt, G.t); const cine = G.mode === 'cine'; if (cine !== wasCine) document.body.classList.toggle('cine', wasCine = cine);
  if (on) { const o = G.objective ? G.objective() : ''; if (o !== $obj.textContent) $obj.textContent = o; if (guard) { const k = clamp(guard.hp / guard.max); $bar.style.transform = `scaleX(${k})`; $bar.className = k < 0.3 ? 'crit' : k < 0.6 ? 'warn' : ''; } }
  renderer.clear(); if (deckOn) { renderer.render(deck.scene, deck.cam); if (deck.down <= 0) { renderer.clearDepth(); renderer.render(deck.gunScene, deck.gunCam); } return; }
  if (hyperK < 0.995) renderer.render(scene, cam); if (hyperK) renderer.render(hyper.scene, hyper.cam); if (seat) { renderer.clearDepth(); renderer.render(pit.scene, pit.cam); }
}
const $flash = $('#flash'), $obj = $('#obj'), $bar = $('#guard i');
let last = 0, acc = 0, nf = 0, calm = 0; function loop(t) { requestAnimationFrame(loop); const ms = t - last; last = t; if (ms <= 0 || ms > 400) { acc = nf = 0; if (ms > 400) return; } if (document.hidden) return; advance(Math.min(0.05, ms / 1000)); if (paused || screen !== 'play') return;
  acc += ms; if (++nf >= 50) { const a = acc / nf; acc = nf = 0; let d = dpr; const lo = TOUCH ? 1 : 0.75; if (a > 22 && dpr > lo) d = Math.max(lo, dpr - 0.25); else if (a < 17.6 && dpr < topDpr && ++calm > 14) { d = Math.min(topDpr, dpr + 0.25); calm = 0; } if (d !== dpr) { if (d < dpr) topDpr = Math.max(d + 0.25, lo); dpr = d; renderer.setPixelRatio(dpr); renderer.setSize(L.W, L.H, false); } } }
window.vr2 = { deck, G, P, advance, start, title, save, ui, comms, renderer, pit, hud, sky, input, scene, cam, MISSIONS, THREE, get L() { return L; }, get paused() { return paused; }, get screen() { return screen; } };
layout(); title(); toggles(); document.body.classList.add('ready'); requestAnimationFrame(loop);
