// The radio: a face, a line typed out, and the first game's synthesized voices.
import VRAudio from './vr-audio.js';
import { VR_CAST, VR_FACES, LINES } from './cast.js';
import { pick } from './util.js';
const VOW = 'aeiouy', RATE = 34;

export function createComms(el) {
  const face = el.querySelector('img'), name = el.querySelector('b'), text = el.querySelector('span'); let q = [], cur = null, i = 0, hold = 0, gap = 0;
  function speak(m, i) { // one voice syllable per vowel group, pitched along the sentence
    const s = m.text, ch = s[i].toLowerCase(); if (VOW.indexOf(ch) < 0 || (i > 0 && VOW.indexOf(s[i - 1].toLowerCase()) >= 0)) return; let j = i + 1; while (j < s.length && VOW.indexOf(s[j].toLowerCase()) < 0 && /[a-z']/i.test(s[j])) j++; const e = s.slice(i).search(/[.!?]/), mark = e < 0 ? '.' : s[i + e]; let pm = 1.07 - i / s.length * 0.14; if (mark === '!') pm *= 1.08; if (mark === '?' && e < 8) pm *= 1.14; if (m.cry) pm *= 1.25; VRAudio.syl(m.v, ch, (j - i + 1) / RATE, pm); }
  function open(m) { const c = VR_CAST[m.who] || VR_CAST.cmd; cur = m; i = 0; hold = 0; m.v = c.v; face.src = VR_FACES[c.face] || VR_FACES.cmd; name.textContent = m.as || (m.who === 'you' ? 'You' : c.name); text.textContent = ''; el.className = 'show ' + (['ally', 'you', 'post'].includes(c.side) ? 'ally' : 'foe'); VRAudio.radio(true, c.v); }
  function close(cut) { if (cur) VRAudio.radio(false, null, cut); cur = null; gap = 0.22; el.classList.remove('show'); }
  return {
    // idle: dropped if the channel's busy. alert: goes ahead of everything waiting.
    say(who, txt, o = {}) { if (o.idle && (cur || q.length)) return; const m = { who, text: txt, ...o }; if (o.alert) { q = q.filter(x => !x.idle); q.unshift(m); if (cur?.idle) close(true); } else q.push(m); },
    death(k) { if (cur?.who === k) close(true); q = q.filter(m => m.who !== k); VRAudio.cry(VR_CAST[k].v); if (!cur && !q.length) q.push({ who: k, text: pick(VR_CAST[k].death || LINES.death), idle: true, cry: true }); },
    skip() { if (!cur) return; if (i < cur.text.length) { i = cur.text.length; text.textContent = cur.text; } else hold = 0; },
    quiet: () => !cur && !q.length, clear() { q = []; if (cur) close(true); },
    tick(dt) { if (!cur) { gap -= dt; if (gap <= 0 && q.length) open(q.shift()); return; } const L = cur.text.length; if (i < L) { const w = Math.floor(i); i = Math.min(L, i + dt * RATE); for (let k = w; k < Math.floor(i); k++) speak(cur, k); text.textContent = cur.text.slice(0, Math.floor(i)); if (i >= L) hold = 0.75 + L * 0.011; } else { hold -= dt * (q.length > 2 ? 1.6 : 1); if (hold <= 0) close(false); } } };
}
