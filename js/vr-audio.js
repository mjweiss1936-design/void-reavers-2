// Void Reavers' own sound engine, carried over from the first game: every note, effect and radio voice is synthesized live.
const VRAudio = (() => {
"use strict";
const AC = window.AudioContext || window.webkitAudioContext;
const MUSIC_VOL = .5;
let ac=null, master, musicBus, sfxBus, musicWet, sfxWet, verbIn, dly, noise, engine=null;
let musicOn=true, sfxOn=true, paused=false, ducked=false, lx=0, ly=0;
try{ const s=JSON.parse(localStorage.getItem('vr2-audio')||'{}'); musicOn=s.music!==false; sfxOn=s.sfx!==false; }catch(e){}
const save=()=>{ try{ localStorage.setItem('vr2-audio',JSON.stringify({music:musicOn,sfx:sfxOn})); }catch(e){} };
const mtof=m=>440*Math.pow(2,(m-69)/12);
const R=(a,b)=>a+Math.random()*(b-a);

// ---- node helpers (every voice is built fresh and scheduled at an absolute time t) ----
function gain(v,dest){ const g=ac.createGain(); g.gain.value=v; if(dest) g.connect(dest); return g; }
function filt(type,f,q,dest){ const b=ac.createBiquadFilter(); b.type=type; b.frequency.value=f; if(q!=null) b.Q.value=q; if(dest) b.connect(dest); return b; }
function vca(t,peak,a,d,dest){ const g=ac.createGain(); g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(peak,t+a);
  g.gain.exponentialRampToValueAtTime(.0001,t+a+d); g.connect(dest); return g; }
function osc(type,f,t,dur,dest){ const o=ac.createOscillator(); o.type=type; o.frequency.setValueAtTime(f,t); o.connect(dest); o.start(t); o.stop(t+dur+.05); return o; }
function nz(t,dur,dest){ const s=ac.createBufferSource(); s.buffer=noise; s.loop=true; s.connect(dest); s.start(t,Math.random()*1.9); s.stop(t+dur+.05); return s; }
function sweep(p,a,b,t,d){ p.setValueAtTime(a,t); p.exponentialRampToValueAtTime(b,t+d); }
function glide(p,v,tc){ const now=ac.currentTime, cur=p.value; p.cancelScheduledValues(now); p.setValueAtTime(cur,now); p.setTargetAtTime(v,now,tc); }
function impulse(sec,decay){ // generated reverb tail: one big dark hangar of empty space
  const n=Math.floor(ac.sampleRate*sec), b=ac.createBuffer(2,n,ac.sampleRate);
  for(let c=0;c<2;c++){ const d=b.getChannelData(c); for(let i=0;i<n;i++) d[i]=(Math.random()*2-1)*Math.pow(1-i/n,decay); }
  return b;
}

function unlock(){ // browsers only allow sound after a click, tap or key press
  if(!AC) return;
  if(!ac){
    try{ ac=new AC(); }catch(e){ return; }
    const comp=ac.createDynamicsCompressor();
    comp.threshold.value=-18; comp.knee.value=12; comp.ratio.value=5; comp.attack.value=.003; comp.release.value=.25;
    master=gain(.9,comp); comp.connect(ac.destination);
    musicBus=gain(musicOn?MUSIC_VOL:0,master); sfxBus=gain(sfxOn?1:0,master);
    noise=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate);
    const nd=noise.getChannelData(0); for(let i=0;i<nd.length;i++) nd[i]=Math.random()*2-1;
    const verb=ac.createConvolver(); verb.buffer=impulse(2.8,2.4); verb.connect(gain(.5,master));
    verbIn=gain(1,verb);
    dly=ac.createDelay(2); const fb=gain(.36,dly), tn=filt('lowpass',2400,null,fb); dly.connect(tn); tn.connect(musicBus);
    musicWet=gain(musicOn?1:0,dly); musicWet.connect(gain(.4,verbIn));   // music echo + reverb sends
    sfxWet=gain(sfxOn?1:0,verbIn);
    engineInit();
  }
  if(ac.state==='suspended') ac.resume();
  if(want && !song) play(want);
}

// ---- instruments ----
function kick(t,v,o){ sweep(osc('sine',150,t,.34,vca(t,v,.002,.32,o)).frequency,150,42,t,.11); }
function snare(t,v,o){ nz(t,.18,filt('highpass',1300,.7,vca(t,.55*v,.001,.16,o)));
  sweep(osc('triangle',220,t,.1,vca(t,.45*v,.001,.08,o)).frequency,220,150,t,.08); }
function hat(t,v,open,o){ nz(t,open?.24:.05,filt('highpass',7800,.8,vca(t,.26*v,.001,open?.2:.032,o))); }
function crash(t,v,o){ nz(t,1.6,filt('highpass',5200,.4,vca(t,.2*v,.002,1.5,o))); }
function bass(t,m,dur,v,o){ const d=dur+.04, f=filt('lowpass',300,7,vca(t,.28*v,.004,d,o));
  sweep(f.frequency,380+1500*v,170,t,d); osc('sawtooth',mtof(m),t,d,f); osc('triangle',mtof(m-12),t,d,vca(t,.2*v,.004,d,o)); }
function pluck(t,m,v,o,fx){ const g=vca(t,.1*v,.003,.22,o); if(fx) g.connect(fx);
  const f=filt('lowpass',3600,2,g); sweep(f.frequency,3600,650,t,.2); osc('square',mtof(m),t,.24,f); }
function bell(t,m,v,o,fx){ for(const [mul,a,d] of [[1,.06,1.7],[2.76,.02,.45],[5.4,.01,.18]]){
  const g=vca(t,a*v,.002,d,o); if(fx) g.connect(fx); osc('sine',mtof(m)*mul,t,d,g); } }
function pad(t,ms,dur,v,o,fx){ const g=ac.createGain(), pk=.035*v;
  g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(pk,t+Math.min(.8,dur*.3));
  g.gain.setValueAtTime(pk,t+dur*.75); g.gain.linearRampToValueAtTime(0,t+dur+.5);
  g.connect(o); if(fx) g.connect(fx); const f=filt('lowpass',1200,.7,g);
  for(const m of ms) for(const dt of [-9,9]) osc('sawtooth',mtof(m),t,dur+.5,f).detune.setValueAtTime(dt,t); }
function lead(t,m,dur,v,o,fx){ const g=ac.createGain(), pk=.075*v;
  g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(pk,t+.012); g.gain.setTargetAtTime(pk*.7,t+.02,.12); g.gain.setTargetAtTime(0,t+dur,.05);
  g.connect(o); if(fx) g.connect(fx);
  const f=filt('lowpass',2800,2,g), lfo=ac.createOscillator(), dep=ac.createGain();   // delayed vibrato
  lfo.frequency.value=5.5; dep.gain.setValueAtTime(0,t); dep.gain.linearRampToValueAtTime(12,t+Math.min(.3,dur));
  lfo.connect(dep); lfo.start(t); lfo.stop(t+dur+.4);
  for(const [ty,dt] of [['sawtooth',-7],['square',7]]){ const s=osc(ty,mtof(m),t,dur+.35,f); s.detune.setValueAtTime(dt,t); dep.connect(s.detune); } }
function stab(t,ms,v,o,fx){ const g=vca(t,.06*v,.008,.34,o); if(fx) g.connect(fx);
  const f=filt('lowpass',3200,3,g); sweep(f.frequency,3200,450,t,.3);
  for(const m of ms) for(const dt of [-11,11]) osc('sawtooth',mtof(m),t,.36,f).detune.setValueAtTime(dt,t); }
function sub(t,m,dur,v,o){ const g=ac.createGain(); g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(.14*v,t+dur*.4); g.gain.linearRampToValueAtTime(0,t+dur);
  g.connect(o); osc('sine',mtof(m),t,dur,g); }
function alien(t,m,dur,v,o,fx){ const g=ac.createGain(), pk=.06*v, f=mtof(m);   // an alien voice: an FM tone with an inharmonic edge, bending up into each note and wobbling wider as it holds
  g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(pk,t+.015); g.gain.setTargetAtTime(pk*.75,t+.03,.15); g.gain.setTargetAtTime(0,t+dur,.06);
  g.connect(o); if(fx) g.connect(fx);
  const car=ac.createOscillator(), mod=ac.createOscillator(), md=ac.createGain(), lfo=ac.createOscillator(), ld=ac.createGain();
  car.type='triangle'; car.frequency.setValueAtTime(f*.94,t); car.frequency.exponentialRampToValueAtTime(f,t+.06);
  mod.frequency.setValueAtTime(f*1.414,t); md.gain.setValueAtTime(f*1.2,t); md.gain.setTargetAtTime(f*.35,t+.02,.18);
  lfo.frequency.value=6.5; ld.gain.setValueAtTime(0,t); ld.gain.linearRampToValueAtTime(f*.025,t+Math.min(.25,dur));
  mod.connect(md); md.connect(car.frequency); lfo.connect(ld); ld.connect(car.frequency); car.connect(filt('lowpass',3400,1.5,g));
  for(const x of [car,mod,lfo]){ x.start(t); x.stop(t+dur+.4); } }
function blip(t,m,v,o,fx){ const g=vca(t,.04*v,.001,.05,o); if(fx) g.connect(fx);   // alien chatter: a quick square chirp that skids off its pitch
  const s=osc('square',mtof(m),t,.07,filt('bandpass',mtof(m)*1.5,3,g)); s.frequency.exponentialRampToValueAtTime(mtof(m+R(-7,7)),t+.05); }
function riser(t,dur,v,o){ const f=filt('bandpass',500,3), g=ac.createGain(); f.connect(g); g.connect(o);   // a wash of noise sweeping up into the next phrase
  g.gain.setValueAtTime(.0001,t); g.gain.exponentialRampToValueAtTime(.09*v,t+dur*.95); g.gain.linearRampToValueAtTime(0,t+dur);
  sweep(f.frequency,500,7000,t,dur); nz(t,dur,f); }
function brass(t,m,dur,v,o,fx){ const g=ac.createGain(), pk=.056*v;   // brass: a stack of saws swelling in through a filter that opens as the note speaks, a slow vibrato coming in
  g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(pk,t+.07); g.gain.setTargetAtTime(pk*.85,t+.1,.3); g.gain.setTargetAtTime(0,t+dur,.12);
  g.connect(o); if(fx) g.connect(fx);
  const f=filt('lowpass',700,1.2,g); f.frequency.setValueAtTime(700,t); f.frequency.linearRampToValueAtTime(2400+v*800,t+.12); f.frequency.setTargetAtTime(1700,t+.16,.4);
  const lfo=ac.createOscillator(), dep=ac.createGain(); lfo.frequency.value=4.8; dep.gain.setValueAtTime(0,t); dep.gain.linearRampToValueAtTime(8,t+Math.min(.6,dur)); lfo.connect(dep); lfo.start(t); lfo.stop(t+dur+.7);
  for(const dt of [-8,0,8]){ const s=osc('sawtooth',mtof(m),t,dur+.6,f); s.detune.setValueAtTime(dt,t); dep.connect(s.detune); } }
function timp(t,m,v,o){ const g=vca(t,.32*v,.004,1.3,o), f=mtof(m);   // a timpani: a low drum with a pitch, settling as it rings
  const s=osc('sine',f*1.04,t,1.4,g); s.frequency.exponentialRampToValueAtTime(f,t+.12);
  osc('triangle',f*1.5,t,.6,vca(t,.06*v,.004,.5,o));
  nz(t,.09,filt('lowpass',380,1,vca(t,.25*v,.002,.08,o))); }
function choir(t,ms,dur,v,o,fx){ const g=ac.createGain(), pk=.085*v;   // voices on an open "aah": saws through the vowel's two formants, breathing in slowly
  g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(pk,t+Math.min(1,dur*.35)); g.gain.setValueAtTime(pk,t+dur*.8); g.gain.linearRampToValueAtTime(0,t+dur+.6);
  g.connect(o); if(fx) g.connect(fx);
  const mix=gain(1,filt('bandpass',760,3.5,g)); mix.connect(filt('bandpass',1180,4.5,g));
  const lfo=ac.createOscillator(), dep=ac.createGain(); lfo.frequency.value=5.2; dep.gain.value=9; lfo.connect(dep); lfo.start(t); lfo.stop(t+dur+.7);
  for(const m of ms) for(const dt of [-12,5,14]){ const s=osc('sawtooth',mtof(m),t,dur+.7,mix); s.detune.setValueAtTime(dt,t); dep.connect(s.detune); } }
function anvil(t,f,v,o,fx){ const g=vca(t,.07*v,.001,.45,o); if(fx) g.connect(fx);   // metal struck hard: a few clashing partials ringing off, and the crack of the hit
  for(const [mul,a] of [[1,1],[2.76,.6],[5.4,.35],[8.93,.2]]) osc('sine',f*mul,t,.5,gain(a,g));
  nz(t,.03,filt('bandpass',3800,1.2,vca(t,.5*v,.001,.025,o))); }
function pipe(t,f,v,o){ const g=vca(t,.12*v,.002,.9,o);   // a deep boom of metal, like a girder struck
  for(const [mul,a] of [[1,1],[1.48,.5],[2.31,.35],[3.9,.18]]) osc('triangle',f*mul,t,1,gain(a,g));
  nz(t,.06,filt('lowpass',900,1,vca(t,.35*v,.002,.05,o))); }

// ---- music: a step sequencer, 16th notes scheduled ~120ms ahead on the audio clock ----
// every song has a "base" layer that always plays and a "hot" layer that swells in while reavers are close
const CH={m:[0,3,7],M:[0,4,7]};
const notes=a=>{ const o={}; for(const [p,m,l] of a) o[p]=[m,l]; return o; };   // [[step,midi,len]] -> lookup by step
const PLAY_PROG=[[45,'m'],[41,'M'],[48,'M'],[43,'M'],[45,'m'],[41,'M'],[43,'M'],[40,'M']];   // Am F C G · Am F G E
const PLAY_MEL=[
  [[0,76,4],[4,81,2],[6,79,2],[8,76,4],[12,74,2],[14,72,2]], [[0,72,4],[4,69,4],[8,72,2],[10,74,2],[12,76,4]],
  [[0,79,6],[6,76,2],[8,72,4],[12,76,2],[14,79,2]],          [[0,74,4],[4,71,4],[8,74,2],[10,79,6]],
  [[0,76,4],[4,81,2],[6,83,2],[8,84,4],[12,83,2],[14,81,2]], [[0,81,6],[6,79,2],[8,77,4],[12,76,2],[14,77,2]],
  [[0,79,4],[4,74,4],[8,79,2],[10,81,2],[12,83,4]],          [[0,80,8],[8,76,4],[12,71,4]]].map(notes);
const BOSS_PROG=[[38,'m'],[46,'M'],[43,'m'],[45,'M'],[38,'m'],[39,'M'],[36,'M'],[45,'M']];   // Dm Bb Gm A · Dm Eb C A
const BOSS_MEL=[
  [[0,81,8],[8,77,8]], [[0,77,6],[6,74,2],[8,74,8]], [[0,79,8],[8,82,8]], [[0,81,12],[12,85,4]],
  [[0,86,8],[8,84,4],[12,81,4]], [[0,82,8],[8,79,8]], [[0,79,6],[6,76,2],[8,72,8]], [[0,73,8],[8,76,4],[12,81,4]]].map(notes);
const MENU_PROG=[[45,[0,3,7,10,14]],[41,[0,4,7,11,14]],[38,[0,3,7,10,14]],[40,[0,3,7,10,12]]];   // Am9 Fmaj9 Dm9 Em7
const ARP=[0,1,2,3,2,1,4,3,0,1,2,3,5,4,3,1], RIFF=[0,2,1,2,0,2,1,2,0,2,1,2,3,2,1,2];
const ROLL=[0,0,12,0,0,0,12,0,0,0,12,0,0,12,7,12], BROLL=[0,0,12,0,0,0,12,0,0,0,12,0,0,12,0,12];
// Grid: the second dogfight track, and the grim one: a last stand. 150 bpm in E minor, every chord minor but the last, Em Em Cm Cm
// Am Fm Em B: the Cm and the Fm are the dark turns, and the B drags it back home. A bass bouncing octaves on every sixteenth, a
// pedal-tone arp racing over it, kicks on every beat and stabs between them. Second time round: low horns on the melody, a low choir
// and timpani. In a fight: claps, open hats, alien chatter, and an FM voice on the melody, low and grinding
const GRID_PROG=[[40,'m'],[40,'m'],[36,'m'],[36,'m'],[45,'m'],[41,'m'],[40,'m'],[35,'M']];   // Em Em Cm Cm Am Fm Em B
const GRID_ARP=[0,3,0,4,0,5,0,6,0,5,0,4,0,3,1,2];   // (the root between each climbing note)
const GRID_MEL=[
  [[0,64,4],[4,67,2],[6,66,2],[8,64,4],[12,59,4]],  [[0,67,4],[4,69,2],[6,71,2],[8,72,4],[12,71,4]],
  [[0,72,4],[4,75,4],[8,74,2],[10,72,2],[12,67,4]], [[0,68,6],[6,67,2],[8,63,8]],
  [[0,69,4],[4,72,4],[8,76,4],[12,74,2],[14,72,2]], [[0,72,4],[4,68,4],[8,65,8]],
  [[0,64,4],[4,67,4],[8,71,4],[12,76,4]],           [[0,75,6],[6,74,2],[8,75,4],[12,71,4]]].map(notes);   // (the D grinding on the D sharp over the B: the last twist before it comes home)
// Homecoming: the anthem for the end of the war. A hymn in D major at a slow march, solemn first time through (bells over pads,
// a deep note under every chord, a soft timpani) and then lifted up (brass with a harmony under it, voices, timpani and snare rolls).
// The Gm in each phrase is the bittersweet part: not everyone came home
const ANTHEM_PROG=[[50,'M',38],[47,'m',35],[43,'M',31],[45,'M',33],[50,'M',42],[43,'M',31],[43,'m',31],[45,'M',33]];   // D Bm G A · D/F# G Gm A (chord root, quality, bass note)
const ANTHEM_MEL=[
  [[0,74,8],[8,69,4],[12,66,4]], [[0,71,6],[6,73,2],[8,74,8]], [[0,76,4],[4,74,4],[8,71,4],[12,67,4]], [[0,69,12],[12,73,4]],
  [[0,69,4],[4,74,4],[8,78,8]],  [[0,76,6],[6,74,2],[8,71,8]], [[0,70,8],[8,69,4],[12,67,4]],             [[0,69,8],[8,73,8]]].map(notes);
const chordBelow=(m,cr,c)=>{ for(let d=3;d<=9;d++){ const x=m-d; if(c.some(k=>((x-cr-k)%12+12)%12===0)) return x; } return m-12; };   // (the harmony: the chord's next note down, a third to a sixth below)
// Raid: the fights on foot. A covert operation that goes loud: D minor at 100 bpm, Dm Dm Bb Gm Dm Dm Eb A (the Eb is the menace,
// the A the tension). It builds every four bars: a low pulse, a dark pad, ticking and a sonar ping; then hammered metal in threes;
// then kick, snare and the pulse in sixteenths; then grim horns, a low choir and girders booming. With boarders close it goes
// frantic on top of that: sixteenth hats, snare rolls, extra anvils, timpani
const RAID_PROG=[[38,'m'],[38,'m'],[46,'M'],[43,'m'],[38,'m'],[38,'m'],[39,'M'],[45,'M']];   // Dm Dm Bb Gm Dm Dm Eb A
const RAID_OST=[0,0,12,0,0,0,7,0,0,0,12,0,0,7,12,7];   // (the bass ostinato, on the chord's root)
const RAID_ANV={0:62,3:64,6:60,8:62,11:64,14:60};   // the metal, three-three-two twice a bar, and its pitch
const RAID_MEL=[
  [[0,62,8],[8,65,4],[12,64,4]], [[0,62,12],[12,57,4]], [[0,58,8],[8,62,4],[12,65,4]], [[0,67,8],[8,65,4],[12,62,4]],
  [[0,69,8],[8,67,4],[12,65,4]], [[0,65,8],[8,64,8]],   [[0,63,8],[8,67,4],[12,70,4]], [[0,69,8],[8,73,4],[12,69,4]]].map(notes);
const SONGS={
  menu:{bpm:72, fade:1.5, step(s,i,t,sp){   // slow ambient drift: pads, sub swells, stray bells
    const pos=i%16, [r,tn]=MENU_PROG[(i>>4)%4];
    if(pos===0){ pad(t,tn.map(x=>r+12+x),sp*16,1,s.base,s.bfx); sub(t,r,sp*16,1,s.base); }
    if((pos%3===0||pos===10) && Math.random()<.6) bell(t,r+24+tn[(Math.random()*tn.length)|0],R(.5,.9),s.base,s.bfx);
  }},
  play:{bpm:120, step(s,i,t,sp){   // the hunt: arp + pulse; drums and lead join in a fight
    const pos=i%16, bar=(i>>4)%16, [r,q]=PLAY_PROG[bar%8], c=CH[q], T=[c[0],c[1],c[2],12,c[1]+12,c[2]+12];
    if(pos===0) pad(t,c.map(x=>r+24+x),sp*16,.8,s.base,s.bfx);
    if(pos%2===0) bass(t,r+ROLL[pos],sp*1.6,pos%4===0?1:.75,s.base); else bass(t,r+ROLL[pos],sp*.8,.6,s.hot);
    if(pos===0||pos===8) kick(t,.8,s.base);
    if(pos===4||pos===12){ kick(t,.6,s.hot); snare(t,.8,s.hot); }
    if(pos%2===1) hat(t,pos%4===3?.9:.55,false,s.hot);
    if(bar%4===3 && pos>=13) snare(t,.3+(pos-13)*.2,s.hot);
    pluck(t,r+24+T[ARP[pos]],(pos%4===0?.9:.6)*(bar<8?.75:1),s.base,s.bfx);
    const n=bar>=8 && PLAY_MEL[bar%8][pos];
    if(n){ bell(t,n[0],.45,s.base,s.bfx); lead(t,n[0],n[1]*sp,1,s.hot,s.hfx); }
  }},
  boss:{bpm:138, hot:1, step(s,i,t,sp){   // the flagship: everything, all the time
    const pos=i%16, bar=(i>>4)%16, [r,q]=BOSS_PROG[bar%8], c=CH[q];
    if(pos===0){ pad(t,[r+12+c[1],r+12+c[2],r+24],sp*16,.7,s.base,s.bfx); if(bar%8===0) crash(t,.9,s.base); }
    bass(t,r+BROLL[pos],sp*.85,pos%4===0?1:.72,s.base);
    if(pos%4===0||pos===14) kick(t,.95,s.base);
    if(pos===4||pos===12) snare(t,1,s.base);
    if(bar%4===3 && pos>=12) snare(t,.35+(pos-12)*.16,s.base);
    hat(t,pos%2?.45:.8,pos%4===2,s.base);
    if(pos===0||(pos===10&&bar%2===1)) stab(t,c.map(x=>r+24+x),1,s.base,s.bfx);
    pluck(t,r+24+[0,c[1],c[2],12][RIFF[pos]],pos%4===0?1:.7,s.base,s.bfx);
    const n=bar>=8 && BOSS_MEL[bar%8][pos]; if(n) lead(t,n[0],n[1]*sp,1,s.base,s.bfx);
  }},
  grid:{bpm:150, step(s,i,t,sp){   // the frantic one: see GRID_PROG
    const pos=i%16, bar=(i>>4)%16, [r,q]=GRID_PROG[bar%8], c=CH[q], T=[0,c[1],c[2],12,c[1]+12,c[2]+12,24];
    bass(t,r+(pos%2?12:0),sp*.7,pos%4===0?.85:.5,s.base);
    if(pos%4===0) kick(t,pos===0?.72:.55,s.base);
    if(pos%4===2) stab(t,c.map(x=>r+24+x),.4,s.base,s.bfx);
    pluck(t,r+24+T[GRID_ARP[pos]],(pos%2?.55:.85)*(bar%8<2&&bar<8?.7:1),s.base,s.bfx);
    if(pos===0 && bar%8===0) crash(t,.7,s.base);
    if(pos===0 && bar%8===7) riser(t,sp*16,1,s.base);
    if(bar>=8){ if(pos===0) choir(t,c.map(x=>r+12+x),sp*16,.6,s.base,s.bfx);   // the second time round: a low choir, and timpani on the changes
      if(pos===0||(pos===8&&bar%2)) timp(t,r<38?r+12:r,pos?.45:.6,s.base); }
    if(pos===4||pos===12) snare(t,.85,s.hot);
    hat(t,pos%4===2?.8:.38,pos%4===2,s.hot);
    if(Math.random()<.16) blip(t,[84,87,90,93,96,99][(Math.random()*6)|0],.8,s.hot,s.hfx);
    const n=bar>=8 && GRID_MEL[bar%8][pos];
    if(n){ brass(t,n[0]-12,n[1]*sp,.4,s.base,s.bfx); alien(t,n[0],n[1]*sp,1,s.hot,s.hfx); }   // (horns an octave down, always; the alien voice on top in a fight)
  }},
  anthem:{bpm:84, hot:1, fade:1.2, step(s,i,t,sp){   // Homecoming: see ANTHEM_PROG
    const pos=i%16, bar=(i>>4)%16, [cr,q,bs]=ANTHEM_PROG[bar%8], c=CH[q], B=bar>=8, tp=bs<36?bs+12:bs, n=ANTHEM_MEL[bar%8][pos];
    if(pos===0){ pad(t,c.map(x=>cr+12+x),sp*16,.8,s.base,s.bfx); sub(t,bs,sp*16,B?.95:.9,s.base);
      if(B) choir(t,c.map(x=>cr+12+x),sp*16,1,s.base,s.bfx);
      if((bar===8) || (bar===0 && i>=256)) crash(t,.75,s.base); }
    if(pos===0) timp(t,tp,B?.7:.5,s.base); else if(B && pos===8) timp(t,tp,.5,s.base);
    if(B && (pos===0||pos===8)) brass(t,bs+12,sp*7.5,.45,s.base,s.bfx);   // (a low line of brass under it all)
    if((bar===7||bar===15) && pos>=8) snare(t,.12+(pos-8)*.07,s.base);   // a roll into the next phrase
    if(B && bar!==15 && pos===12) snare(t,.22,s.base);
    if(bar===15 && pos>=8 && pos%2===0) timp(t,tp,.35+(pos-8)*.06,s.base);
    if(n){ if(B){ brass(t,n[0],n[1]*sp,1,s.base,s.bfx); brass(t,chordBelow(n[0],cr,c),n[1]*sp,.42,s.base,s.bfx); }
      else bell(t,n[0],.55,s.base,s.bfx); }
    if(B && (pos===4||pos===12)) bell(t,cr+24+c[(pos>>2)%3],.28,s.base,s.bfx);   // a glint of bells between
  }},
  raid:{bpm:100, fade:1, step(s,i,t,sp){   // Raid: see RAID_PROG
    const pos=i%16, bar=(i>>4)%16, [r,q]=RAID_PROG[bar%8], c=CH[q], L=Math.min(3,i>>6);   // (L: how far it's built, a step every four bars)
    if(L>=2 || pos%2===0) bass(t,r+RAID_OST[pos],sp*.7,(pos%4===0?.7:.45)*(L?1:.7),s.base);
    if(pos===0) pad(t,c.map(x=>r+12+x),sp*16,.7,s.base,s.bfx);
    if(pos%4===2) hat(t,.22,false,s.base);
    if(L<2 && pos===0 && bar%2===0) bell(t,86,.22,s.base,s.bfx);   // (a sonar ping, while it's still quiet)
    if(L>=1 && RAID_ANV[pos]) anvil(t,mtof(RAID_ANV[pos]),pos%8===0?.9:.6,s.base,s.bfx);
    if(L>=2){ if(pos===0||pos===8||(pos===14&&bar%2)) kick(t,.75,s.base); if(pos===4||pos===12) snare(t,.55,s.base); }
    if(L>=3){ const n=RAID_MEL[bar%8][pos]; if(n) brass(t,n[0],n[1]*sp,.75,s.base,s.bfx);
      if(pos===0) choir(t,c.map(x=>r+12+x),sp*16,.45,s.base,s.bfx);
      if(pos===0 && bar%2===0) pipe(t,mtof(r),.8,s.base);
      if(pos%2) hat(t,.18,false,s.base); }
    hat(t,pos%2?.3:.5,pos%8===6,s.hot);   // with them close: frantic
    if(pos%4===2 || pos===15) snare(t,.32,s.hot);
    if(pos===10||pos===13) anvil(t,mtof(69),.55,s.hot,s.hfx);
    if(pos===0||pos===8) timp(t,r<38?r+12:r,.5,s.hot);
  }},
  sting:{bpm:120, hot:1, fade:.01}   // one-shot jingles schedule their own notes
};
// the dogfight playlist: asking for 'fight' keeps whichever of these is on, or starts the next; each plays its sixteen bars
// twice and then hands over to the other, so a long fight changes tracks
const FIGHT=['play','grid'], FIGHT_STEPS=512; let fightI=0;

let song=null, timer=null, token=0, want=null, heat=0;
function newSong(name,delay){
  const def=SONGS[name], t0=ac.currentTime+.05+(delay||0), h=def.hot||heat, s={name,def,i:0,t:t0};
  s.out=gain(0,musicBus); s.fx=gain(0,musicWet);
  s.base=gain(1,s.out); s.hot=gain(h,s.out); s.bfx=gain(.5,s.fx); s.hfx=gain(h*.5,s.fx);
  for(const p of [s.out.gain,s.fx.gain]){ p.setValueAtTime(0,t0); p.setTargetAtTime(1,t0,def.fade||.06); }
  dly.delayTime.setTargetAtTime(60/def.bpm*.75,t0,.05);   // dotted-eighth echo locked to tempo
  return s;
}
function fadeOut(s,secs){ const now=ac.currentTime;
  for(const p of [s.out.gain,s.fx.gain]){ const v=p.value; p.cancelScheduledValues(now); p.setValueAtTime(v,now); p.setTargetAtTime(0,now,secs/4); }
  setTimeout(()=>{ s.out.disconnect(); s.fx.disconnect(); },secs*1000+4000); }
function play(name,delay=0,fade=.5){   // switch songs (null = silence); before the first click it just remembers
  want=name; token++;
  if(!ac) return;
  const fight=name==='fight'; if(fight){ if(song && song.fight) return; name=FIGHT[fightI++%FIGHT.length]; }   // (the dogfight playlist)
  if(song && song.name===name && !fight){ song.fight=false; return; }   // (asked for by name: it stays put)
  if(song){ fadeOut(song,fade); song=null; }
  if(name){ song=newSong(name,delay); song.fight=fight; }
  if(!timer) timer=setInterval(safeTick,25);
}
function tick(){
  if(!song || !song.def.step) return;
  const sp=60/song.def.bpm/4, now=ac.currentTime;
  if(song.t<now-.05){ const miss=Math.ceil((now-song.t)/sp); song.i+=miss; song.t+=miss*sp; }   // tab was asleep: skip ahead, never burst
  if(song.fight && song.i>=FIGHT_STEPS){ const at=Math.max(0,song.t-now); fadeOut(song,1.2); song=newSong(FIGHT[fightI++%FIGHT.length],at); song.fight=true; return; }   // (twice through: over to the other dogfight track)
  while(song.t<now+.12){ song.def.step(song,song.i,song.t,sp); song.i++; song.t+=sp; }
}
function setIntensity(on){ const v=on?1:0; if(v===heat) return; heat=v;
  if(!ac || !song || song.def.hot) return; glide(song.hot.gain,v,v?.25:1.2); glide(song.hfx.gain,v*.5,v?.25:1.2); }
function jingle(name,then){   // victory fanfare / loss lament, then optionally hand off to another song
  if(!ac) return; const my=++token; want=then||null;
  if(song) fadeOut(song,.4);
  const s=song=newSong('sting'), b=s.base, fx=s.bfx; let dur;
  if(name==='win'){ const sp=.125, at=k=>s.t+k*sp;
    [[0,69,2],[2,73,2],[4,76,2],[6,81,6],[12,78,2],[14,76,2],[16,78,4],[20,80,4],[24,81,16]].forEach(([k,m,l])=>lead(at(k),m,l*sp,1.1,b,fx));
    [[0,[57,61,64]],[16,[62,66,69]],[20,[64,68,71]],[24,[69,73,76]]].forEach(([k,ms])=>stab(at(k),ms,1,b,fx));
    pad(at(24),[57,64,69,73,76],sp*18,1.2,b,fx);
    [[0,45,12],[16,38,4],[20,40,4],[24,33,16]].forEach(([k,m,l])=>bass(at(k),m,l*sp,1,b));
    [0,8,16,20,24].forEach(k=>kick(at(k),.9,b)); [12,14,15,22,23].forEach(k=>snare(at(k),.8,b)); crash(at(24),1,b);
    for(let k=0;k<12;k++) bell(at(26+k),[81,85,88,93][k%4]+(k>=8?12:0),.8-k*.04,b,fx);
    dur=40*sp;
  }else{ const sp=.2, at=k=>s.t+k*sp;   // a slow fall back down to A minor
    [[0,76,3],[3,74,3],[6,72,6],[12,71,6],[18,69,14]].forEach(([k,m,l])=>lead(at(k),m,l*sp,.8,b,fx));
    [[0,[57,60,64],6],[6,[53,57,60],6],[12,[52,56,59],6],[18,[57,60,64],14]].forEach(([k,ms,l])=>pad(at(k),ms,l*sp,1.1,b,fx));
    [[0,45,6],[6,41,6],[12,40,6],[18,33,14]].forEach(([k,m,l])=>sub(at(k),m,l*sp,1.3,b));
    dur=32*sp;
  }
  if(!timer) timer=setInterval(safeTick,25);
  setTimeout(()=>{ if(token===my && then) play(then); },dur*1000+300);
}

// ---- sound effects: positional ones fade with distance from the camera and pan left/right ----
const lastT={}, ME={v:1,p:0}; let booms=0;
const live=()=>ac && sfxOn && ac.state==='running';
function gate(k,ms){ const n=performance.now(); if(n-(lastT[k]||-1e9)<ms) return false; lastT[k]=n; return true; }
function place(x,y,range=900){
  const dx=x-lx, d=Math.hypot(dx,y-ly), v=d<220?1:Math.max(0,1-(d-220)/(range-220));
  return {v:v*v, p:Math.max(-1,Math.min(1,dx/460))*.7};
}
function out(P,vol,wet){ const g=gain(vol*P.v); let o=g;   // per-voice level, pan and reverb send
  if(ac.createStereoPanner && P.p){ o=ac.createStereoPanner(); o.pan.value=P.p; g.connect(o); }
  o.connect(sfxBus); if(wet) o.connect(gain(wet,sfxWet)); return g; }

const BOOMS={small:[.5,.45,2600,.35,.25], big:[1.15,.8,3400,.8,.4], ship:[1.9,1,4200,1,.55], huge:[3.2,1,3000,1.1,.7]}; // secs, level, brightness, thump, reverb
// sc = how big the hull going up is (1 = a raider): a bigger ship roars longer and darker, and pops deeper
function explode(x,y,kind,sc=1){
  if(!live()) return; const [d0,vol,lp,thump,wet]=BOOMS[kind]||BOOMS.small;
  if(booms>7 || !gate('boom'+kind,kind==='small'?45:70)) return;
  const P=place(x,y,1200); if(P.v<.02) return;
  const d=d0*(.8+.2*sc), q=Math.sqrt(sc), t=ac.currentTime, o=out(P,vol,wet), l=lp*R(.8,1.15)/q, f0=R(95,125)/q;
  booms++; setTimeout(()=>booms--,d*1000);
  const f=filt('lowpass',l,.8,vca(t,1,.004,d,o)); sweep(f.frequency,l,Math.max(60,110/sc),t,d); nz(t,d,f);  // roar
  sweep(osc('sine',f0,t,d*.6,vca(t,thump,.002,d*.55,o)).frequency,f0,26,t,d*.5);                           // body thump
  if(kind!=='small') nz(t+.04,d,filt('bandpass',R(2000,3200),2.5,vca(t+.04,.3,.01,d*.8,o)));            // crackle
  // the bass pop: a kick-drum punch that drops away fast, with an octave on top so small speakers hear the pop too
  const pd=.18+.12*sc, p0=170/q, p1=Math.max(26,50/sc), pv=(kind==='small'?.5:.8)*Math.min(1.4,sc);
  const k1=osc('sine',p0,t,pd,vca(t,pv,.003,pd,o)).frequency; k1.exponentialRampToValueAtTime(p1*1.5,t+.05+.03*sc); k1.exponentialRampToValueAtTime(p1,t+pd);
  sweep(osc('sine',p0*2,t,.16,vca(t,pv*.4,.002,.1+.03*sc,o)).frequency,p0*2,p1*2,t,.08+.03*sc);
}
// the blaster: a sharp snap, a zap that dives through a closing resonant filter, and a thump of recoil under it
// (each shot is pitched and panned a hair differently, so a long burst doesn't drill one note into your ears)
function laser(){ if(!live()||!gate('laser',40)) return;
  const t=ac.currentTime, o=out({v:1,p:R(-.1,.1)},.18,.1), f0=R(1750,2000);
  const lp=filt('lowpass',7200,6,vca(t,1,.0015,.12,o)); sweep(lp.frequency,7200,650,t,.11);
  for(const d of [1,1.013]) sweep(osc('sawtooth',f0*d,t,.13,lp).frequency,f0*d,f0*d*.13,t,.12);   // two detuned saws: fat, not thin
  nz(t,.022,filt('bandpass',5200,1.1,vca(t,.5,.0008,.018,o)));                                  // the snap at the front
  sweep(osc('sine',230,t,.08,vca(t,.65,.002,.065,o)).frequency,230,62,t,.065);                   // recoil thump
  sweep(osc('square',460,t,.04,filt('lowpass',1800,null,vca(t,.12,.001,.035,o))).frequency,460,150,t,.035); }   // (so small speakers feel it too)
function missile(){ if(!live()) return; const t=ac.currentTime, o=out(ME,.4,.3);
  const f=filt('bandpass',400,1.4,vca(t,1,.02,.55,o)); sweep(f.frequency,350,2600,t,.4); nz(t,.6,f);
  sweep(osc('sawtooth',80,t,.3,filt('lowpass',600,null,vca(t,.5,.005,.25,o))).frequency,80,260,t,.25); }
function ready(){ if(!live()) return; const t=ac.currentTime, o=out(ME,.1,.1);
  osc('triangle',990,t,.06,vca(t,1,.002,.05,o)); osc('triangle',1480,t+.06,.12,vca(t+.06,1,.002,.12,o)); }
function swap(w){ if(!live()) return; const t=ac.currentTime, o=out(ME,.1,0);
  (w==='laser'?[660,990]:[520,390]).forEach((f,k)=>osc('square',f,t+k*.05,.05,filt('lowpass',3000,null,vca(t+k*.05,1,.002,.05,o))));
  nz(t,.03,filt('bandpass',3000,3,vca(t,.5,.001,.03,o))); }
function deflect(x,y){ if(!live()||!gate('defl',55)) return; const P=place(x,y); if(P.v<.02) return; const t=ac.currentTime, o=out(P,.18,.25);
  for(const [f,a,d] of [[1870,1,.28],[2960,.6,.18],[4410,.3,.1]]) osc('sine',f*R(.97,1.03),t,d,vca(t,a,.001,d,o)); }
function shieldHit(){ if(!live()||!gate('shd',60)) return; const t=ac.currentTime, o=out(ME,.3,.3);   // the bubble rings as it soaks a hit
  sweep(osc('sine',620,t,.36,vca(t,1,.002,.33,o)).frequency,620,980,t,.12);
  osc('triangle',1240,t,.22,vca(t,.35,.002,.2,o));
  nz(t,.12,filt('bandpass',2400,2,vca(t,.6,.001,.1,o))); }
function shieldUp(){ if(!live()) return; const t=ac.currentTime, o=out(ME,.08,.15);   // a cell charged back up: a soft whoop
  sweep(osc('sine',700,t,.2,vca(t,1,.01,.18,o)).frequency,700,1400,t,.16); }
function medal(){ if(!live()) return; const t=ac.currentTime, o=out(ME,.16,.5);   // the star goes on: a rising peal of bells
  [1318.5,1661.2,1975.5,2637].forEach((f,k)=>{ const s=t+k*.11;
    osc('sine',f,s,1.4,vca(s,.9-k*.12,.003,1.3,o)); osc('sine',f*2.76,s,.45,vca(s,.16,.002,.4,o)); }); }
function hit(x,y){ if(!live()||!gate('hit',35)) return; const P=place(x,y); if(P.v<.02) return; const t=ac.currentTime, o=out(P,.26,.1);
  nz(t,.07,filt('bandpass',1600,1.5,vca(t,1,.001,.07,o)));
  sweep(osc('square',260,t,.08,vca(t,.4,.001,.07,o)).frequency,260,90,t,.07); }
function eshot(x,y,heavy){ if(!live()||!gate(heavy?'eshotH':'eshot',45)) return; const P=place(x,y,800); if(P.v<.02) return;
  const t=ac.currentTime, o=out(P,heavy?.24:.16,.12), f0=heavy?380:R(560,640), d=heavy?.22:.14;
  sweep(osc('sawtooth',f0,t,d+.05,filt('lowpass',heavy?1800:2600,4,vca(t,1,.002,d,o))).frequency,f0,f0*.3,t,d);
  if(heavy) nz(t,.12,filt('lowpass',1200,null,vca(t,.5,.002,.12,o))); }
function zap(x,y,big){ if(!live()||!gate('zap',40)) return; const P=place(x,y); if(P.v<.02) return; const t=ac.currentTime, o=out(P,.18,.15);
  const s=osc('sawtooth',big?2200:3000,t,.13,filt('highpass',600,null,vca(t,1,.001,.12,o))); sweep(s.frequency,big?2200:3000,400,t,.12);
  const m=ac.createOscillator(); m.frequency.value=70; m.connect(gain(900,s.frequency)); m.start(t); m.stop(t+.14);   // electric buzz
  nz(t,.05,filt('highpass',5000,null,vca(t,.4,.001,.05,o))); }
function implode(x,y){ if(!live()) return; const P=place(x,y); if(P.v<.02) return; const t=ac.currentTime, o=out(P,.35,.3), d=.24;
  const g=ac.createGain(); g.gain.setValueAtTime(.001,t); g.gain.exponentialRampToValueAtTime(1,t+d); g.gain.linearRampToValueAtTime(0,t+d+.03); g.connect(o);
  const f=filt('bandpass',300,3,g); sweep(f.frequency,250,3500,t,d); nz(t,d+.05,f); }   // reverse whoosh, sucked inward
function split(x,y){ if(!live()) return; const P=place(x,y); if(P.v<.02) return; const t=ac.currentTime, o=out(P,.16,.1);
  for(let k=0;k<2;k++){ const tt=t+.1+k*.07, f0=380+k*120;
    sweep(osc('square',f0,tt,.1,filt('lowpass',3000,null,vca(tt,1,.002,.09,o))).frequency,f0,900+k*200,tt,.09); } }
function alarm(){ if(!live()) return; const t=ac.currentTime, o=out(ME,.12,.15);
  for(let k=0;k<4;k++){ const tt=t+k*.16; osc('square',k%2?622:880,tt,.14,filt('lowpass',2400,null,vca(tt,1,.005,.14,o))); } }
function eject(){ if(!live()) return; const t=ac.currentTime+.05, o=out(ME,.22,.2);
  nz(t,.08,filt('highpass',1500,null,vca(t,1,.001,.08,o)));
  sweep(osc('sine',300,t,.2,vca(t,.6,.005,.18,o)).frequency,300,1100,t,.16); }
function beacon(x,y){ if(!live()) return; const P=place(x,y); if(P.v<.02) return; const t=ac.currentTime;
  osc('sine',1760,t,.07,vca(t,1,.002,.06,out(P,.06,.2))); }
function klaxon(){ if(!live()) return; const t=ac.currentTime, o=out(ME,.13,.3);
  for(let k=0;k<3;k++){ const tt=t+k*.55, g=ac.createGain();
    g.gain.setValueAtTime(0,tt); g.gain.linearRampToValueAtTime(1,tt+.05); g.gain.setValueAtTime(1,tt+.32); g.gain.linearRampToValueAtTime(0,tt+.42); g.connect(o);
    const f=filt('lowpass',1400,2,g); for(const fr of [220,277]) osc('sawtooth',fr,tt,.45,f); } }
function warpIn(x,y){ if(!live()) return; const P=place(x,y,1500), t=ac.currentTime, o=out(P,.5,.5), d=1.15;
  const g=ac.createGain(); g.gain.setValueAtTime(.001,t); g.gain.exponentialRampToValueAtTime(1,t+d); g.gain.exponentialRampToValueAtTime(.001,t+d+.5); g.connect(o);
  const f=filt('bandpass',200,2,g); sweep(f.frequency,150,3000,t,d); nz(t,d+.55,f);                                 // space tearing open
  const g2=ac.createGain(); g2.gain.setValueAtTime(0,t); g2.gain.linearRampToValueAtTime(.6,t+d); g2.gain.exponentialRampToValueAtTime(.001,t+d+1.4); g2.connect(o);
  osc('sawtooth',36,t,d+1.5,filt('lowpass',400,4,g2)).frequency.linearRampToValueAtTime(55,t+d);                    // hull drone
  sweep(osc('sine',90,t+d,1.3,vca(t+d,1,.003,1.2,o)).frequency,90,30,t+d,1); }                                      // arrival
function bossMissile(x,y){ if(!live()) return; const P=place(x,y,1000); if(P.v<.02) return; const t=ac.currentTime, o=out(P,.32,.3);
  const f=filt('bandpass',200,1.2,vca(t,1,.03,.7,o)); sweep(f.frequency,180,1400,t,.6); nz(t,.75,f); }
function bossHit(x,y,frac){ if(!live()||!gate('bhit',45)) return; const t=ac.currentTime, o=out(place(x,y),.2,.15);
  osc('square',110+(1-frac)*90,t,.09,filt('lowpass',900,6,vca(t,1,.002,.09,o)));   // the hull rings higher as it breaks up
  nz(t,.05,filt('bandpass',2600,2,vca(t,.5,.001,.05,o))); }
function lock(){ if(!live()) return; const t=ac.currentTime;
  osc('square',1320,t,.06,filt('lowpass',3000,null,vca(t,1,.002,.05,out(ME,.08,0)))); }
function hyper(){ if(!live()) return; const t=ac.currentTime, o=out(ME,.38,.5), d=2.6;
  const g=ac.createGain(); g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(.8,t+d*.8); g.gain.linearRampToValueAtTime(0,t+d+.4); g.connect(o);
  const f=filt('lowpass',3000,3,g); for(const f0 of [90,91.5]) sweep(osc('sawtooth',f0,t,d+.5,f).frequency,f0,f0*20,t,d);
  const g2=ac.createGain(); g2.gain.setValueAtTime(0,t); g2.gain.linearRampToValueAtTime(.9,t+d); g2.gain.linearRampToValueAtTime(0,t+d+.6); g2.connect(o);
  const f2=filt('bandpass',300,1,g2); sweep(f2.frequency,300,6000,t,d); nz(t,d+.7,f2); }
function launch(){ if(!live()) return; const t=ac.currentTime, o=out(ME,.22,.4);
  [69,76,81,88].forEach((m,k)=>osc('triangle',mtof(m),t+k*.06,.4,vca(t+k*.06,.5,.004,.35,o)));
  const f=filt('lowpass',300,2,vca(t,.8,.08,.7,o)); sweep(f.frequency,300,2200,t,.4); nz(t,.8,f); }
function ui(kind){ if(!live()) return; const t=ac.currentTime, o=out(ME,.09,0);
  ({open:[700,1050],close:[1050,700],pause:[880,440],resume:[440,880]}[kind]||[900])
    .forEach((f,k)=>osc('square',f,t+k*.045,.04,filt('lowpass',3500,null,vca(t+k*.045,1,.002,.04,o)))); }
function bump(){ if(!live()||!gate('bump',200)) return; const t=ac.currentTime, o=out(ME,.32,.1);
  sweep(osc('sine',140,t,.18,vca(t,1,.002,.16,o)).frequency,140,50,t,.15);
  nz(t,.08,filt('lowpass',700,null,vca(t,.5,.002,.08,o))); }
function chip(x,y){ if(!live()||!gate('chip',40)) return; const P=place(x,y); if(P.v<.02) return; const t=ac.currentTime, o=out(P,.22,.06);   // laser on rock
  nz(t,.045,filt('bandpass',R(1800,2600),2.2,vca(t,1,.001,.045,o)));
  sweep(osc('triangle',R(330,420),t,.06,vca(t,.5,.001,.05,o)).frequency,380,140,t,.05); }
function crumble(x,y,size){ if(!live()||!gate('crumble'+size,50)) return; const P=place(x,y,1000); if(P.v<.02) return;   // an asteroid breaking up
  const t=ac.currentTime, d=[0,.28,.45,.7][size], o=out(P,[0,.26,.4,.55][size],.25), lp=[0,2600,1700,1150][size], f0=[0,150,100,72][size];
  const f=filt('lowpass',lp,.7,vca(t,1,.004,d,o)); sweep(f.frequency,lp,170,t,d); nz(t,d,f);              // grinding rubble
  sweep(osc('sine',f0,t,d,vca(t,.8,.003,d*.8,o)).frequency,f0,36,t,d*.7);                                // body thud
  for(let k=0;k<2+size*2;k++){ const tt=t+R(.02,d*.7); nz(tt,.03,filt('bandpass',R(900,3200),3,vca(tt,.4,.001,.03,o))); } }   // pebbles
function arrive(x,y){ if(!live()||!gate('arrive',250)) return; const P=place(x,y,1700); if(P.v<.02) return;   // a reaver pack dropping out of warp
  const t=ac.currentTime, o=out(P,.34,.45), d=.45;
  const g=ac.createGain(); g.gain.setValueAtTime(.001,t); g.gain.exponentialRampToValueAtTime(1,t+d); g.gain.exponentialRampToValueAtTime(.001,t+d+.3); g.connect(o);
  const f=filt('bandpass',260,2,g); sweep(f.frequency,240,2800,t,d); nz(t,d+.35,f);
  sweep(osc('sine',84,t+d,.5,vca(t+d,.7,.003,.45,o)).frequency,84,32,t+d,.4); }
function splat(x,y,up){ if(!live()||!gate('splat',35)) return; const P=place(x,y); if(P.v<.02) return; const t=ac.currentTime, o=out(P,.32,.12), k=1+(up||0)*.09;   // a boarder popping: a wet bloop and a splash
  sweep(osc('sine',R(250,330)*k,t,.17,vca(t,1,.002,.15,o)).frequency,300*k,70*k,t,.13);   // (up: your kill streak, and each one in it pops a note higher)
  nz(t,.1,filt('bandpass',R(800,1300)*k,1.3,vca(t,.8,.001,.09,o))); }
function dash(land){ if(!live()||!gate(land?'dashL':'dash',80)) return; const t=ac.currentTime, o=out(ME,land?.34:.32,.1);   // your jump-and-roll aboard: a rush of air as you go up, and a thump as you land
  if(land){ sweep(osc('sine',130,t,.12,vca(t,.8,.002,.1,o)).frequency,130,52,t,.09); nz(t,.07,filt('lowpass',700,null,vca(t,.5,.002,.06,o))); return; }
  const f=filt('bandpass',500,1.6,vca(t,1,.008,.16,o)); sweep(f.frequency,450,2600,t,.14); nz(t,.18,f);
  sweep(osc('sine',190,t,.12,vca(t,.35,.004,.1,o)).frequency,190,420,t,.1); }
function torpedo(){ if(!live()||!gate('torp',120)) return; const t=ac.currentTime, o=out(ME,.24,.3);   // a proton torpedo leaving the tube: a charged thrum under a bright rising chirp
  sweep(osc('sawtooth',90,t,.35,filt('lowpass',900,4,vca(t,.8,.01,.3,o))).frequency,90,180,t,.3);
  sweep(osc('sine',600,t,.25,vca(t,.45,.005,.22,o)).frequency,600,2400,t,.2);
  nz(t,.25,filt('bandpass',1800,2,vca(t,.3,.02,.22,o))); }
function proton(x,y){ if(!live()||!gate('proton',90)) return; const P=place(x,y,1600); if(P.v<.02) return; const t=ac.currentTime, o=out(P,.55,.5);   // and its blast: a deep thump, an electric crack, a ringing shimmer
  sweep(osc('sine',140,t,.6,vca(t,1,.003,.55,o)).frequency,140,32,t,.45);
  nz(t,.35,filt('bandpass',3200,1.2,vca(t,.7,.002,.3,o)));
  for(const f of [880,1320,1760]) sweep(osc('triangle',f,t+.02,.7,vca(t+.02,.12,.01,.65,o)).frequency,f,f*.6,t+.02,.6); }
// the ark's end: its death throes, a groan that swells for five seconds as it tears itself apart, and then the blast itself,
// a thunderclap with a long falling roar under it that you hear wherever you are
function rumble(x,y){ if(!live()||!gate('rumble',2000)) return; const P=place(x,y,2600); if(P.v<.02) return; const t=ac.currentTime, o=out(P,.22,.5), d=5;
  const v=ac.createGain(); v.gain.setValueAtTime(.001,t); v.gain.exponentialRampToValueAtTime(1,t+d*.94); v.gain.linearRampToValueAtTime(0,t+d+.08); v.connect(o);
  sweep(osc('sawtooth',48,t,d+.1,filt('lowpass',240,5,v)).frequency,48,29,t,d);
  sweep(osc('sawtooth',49.6,t,d+.1,filt('lowpass',300,3,v)).frequency,49.6,31,t,d);
  const n=filt('lowpass',300,1.2,v); sweep(n.frequency,300,1400,t,d); nz(t,d,n); }
function nova(){ if(!live()||!gate('nova',1500)) return; const t=ac.currentTime, o=out(ME,.75,.85);
  sweep(osc('sine',130,t,2.6,vca(t,1,.004,2.5,o)).frequency,130,22,t,2.2);
  const r=filt('lowpass',1600,.9,vca(t,.95,.01,3.6,o)); sweep(r.frequency,1600,90,t,3.4); nz(t,3.7,r);
  nz(t,.7,filt('bandpass',2800,.9,vca(t,.55,.002,.6,o)));
  for(const f of [55,82.5,110]) sweep(osc('triangle',f,t+.06,3.2,vca(t+.06,.28,.06,3,o)).frequency,f,f*.45,t+.06,3); }
// the celebration: a firework bursting over the city (a soft thump, then a crackle as it falls), and the crowd, a roar of
// voices (noise through a few vowel-ish formants, swelling and falling) with whoops cutting through it now and then
function fwork(){ if(!live()||!gate('fwork',110)) return; const t=ac.currentTime, o=out({v:R(.45,.85),p:R(-.6,.6)},.8,.6);
  sweep(osc('sine',R(115,150),t,.36,vca(t,.9,.003,.32,o)).frequency,130,38,t,.3);
  nz(t,.14,filt('bandpass',1100,1,vca(t,.5,.002,.12,o)));
  for(let i=0;i<7;i++){ const d=.14+i*R(.06,.11); nz(t+d,.03,filt('highpass',4200,1,vca(t+d,R(.12,.3),.001,.025,o))); } }
function crowd(d,vol){ if(!live()||!gate('crowd',900)) return; const t=ac.currentTime, o=out(ME,vol||.2,.55);
  const v=ac.createGain(); v.gain.setValueAtTime(.001,t); v.gain.exponentialRampToValueAtTime(1,t+Math.min(1.2,d*.3)); v.gain.setValueAtTime(1,t+d*.7); v.gain.exponentialRampToValueAtTime(.001,t+d); v.connect(o);
  for(const [f,q,a] of [[520,1.3,.9],[1150,1.5,.65],[2500,2,.3]]){ const m=gain(a,v); const b=filt('bandpass',f,q,m); nz(t,d,b); }
  for(let i=0;i<Math.floor(d*1.2);i++){ const s=t+R(.2,Math.max(.3,d-.8)), f0=R(480,880); sweep(osc('triangle',f0,s,.45,filt('bandpass',f0*1.4,3,vca(s,.07,.06,.36,o))).frequency,f0,f0*R(1.3,1.8),s,.3); } }
function thud(x,y){ if(!live()||!gate('thud',70)) return; const P=place(x,y,900); if(P.v<.02) return; const t=ac.currentTime, o=out(P,.34,.15);   // someone hitting the deck: a dull, soft thump
  sweep(osc('sine',96,t,.2,vca(t,1,.002,.17,o)).frequency,96,44,t,.16);
  nz(t,.08,filt('lowpass',520,1,vca(t,.45,.002,.07,o))); }
function charge(x,y,k){ if(!live()||!gate('chargeT',60)) return; const P=place(x,y,1000); if(P.v<.02) return; const t=ac.currentTime, o=out(P,.075,.08), f0=900+k*900;   // a boarder's charge ticking down: a hard double blip that climbs as the fuse burns
  for(const d of [0,.07]) osc('square',f0*(d?1.26:1),t+d,.04,filt('lowpass',3200,null,vca(t+d,1,.001,.035,o))); }
// the capital ships' war: a gun firing out across the gap (a deep thud and a crack), a lance spooling up (a rising whine),
// and a lance firing (a roar of light that falls away)
function cannon(x,y,brood){ if(!live()||!gate('cannon',160)) return; const P=place(x,y,1500); if(P.v<.02) return; const t=ac.currentTime, o=out(P,.15,.3), f0=brood?R(80,95):R(110,130);
  sweep(osc('sine',f0,t,.3,vca(t,1,.003,.27,o)).frequency,f0,38,t,.24);
  nz(t,.1,filt('lowpass',brood?650:1100,null,vca(t,.55,.002,.1,o))); }
function lanceCharge(x,y){ if(!live()||!gate('lanceC',350)) return; const P=place(x,y,1500); if(P.v<.02) return; const t=ac.currentTime, o=out(P,.09,.25), d=1.35;
  const v=ac.createGain(); v.gain.setValueAtTime(.001,t); v.gain.exponentialRampToValueAtTime(1,t+d); v.gain.linearRampToValueAtTime(0,t+d+.05); v.connect(o);
  sweep(osc('sawtooth',170,t,d+.06,filt('bandpass',900,5,v)).frequency,170,1300,t,d); }
function lanceFire(x,y){ if(!live()||!gate('lanceF',220)) return; const P=place(x,y,1800); if(P.v<.02) return; const t=ac.currentTime, o=out(P,.26,.35), d=.6;
  const f=filt('bandpass',600,1.1,vca(t,1,.01,d,o)); sweep(f.frequency,1900,280,t,d); nz(t,d,f);
  sweep(osc('sawtooth',72,t,d,filt('lowpass',520,4,vca(t,.8,.005,d,o))).frequency,72,44,t,d); }
function clank(x,y){ if(!live()||!gate('clank',80)) return; const P=place(x,y); if(P.v<.02) return; const t=ac.currentTime, o=out(P,.2,.2);   // station hull struck
  for(const [f,a,d] of [[300,1,.26],[761,.5,.16],[1230,.3,.1]]) osc('triangle',f*R(.97,1.03),t,d,vca(t,a,.002,d,o));
  nz(t,.04,filt('bandpass',1800,2,vca(t,.5,.001,.04,o))); }

// ---- radio voices: a buzzy source through two vowel formants, squeezed into a narrow, gritty radio band ----
// a voice is {f: pitch Hz, w: waveform, fs: formant shift, ring: ring-mod Hz (alien grit), br: breath/hiss, vib: wobble cents, lp: band top Hz}
const VOWELS={a:[730,1100],e:[500,1800],i:[310,2250],o:[520,860],u:[340,900],y:[320,2000]};
let vIn=null, vLP=null, hiss=null;
function voiceBus(){
  vIn=gain(1); const hp=filt('highpass',300,.8), sh=ac.createWaveShaper(), post=gain(.55,sfxBus);
  vLP=filt('lowpass',2200,1.1);
  const c=new Float32Array(1024); for(let i=0;i<c.length;i++){ const x=i/511.5-1; c[i]=Math.tanh(x*2.4)/Math.tanh(2.4); }
  sh.curve=c; vIn.connect(hp); hp.connect(sh); sh.connect(vLP); vLP.connect(post); post.connect(gain(.18,sfxWet));
}
function radio(on,v,cut){   // key up / key down: squelch crackle, a hiss bed while talking, the music ducks under the voice
  if(!ac) return;                // (cut = the transmitter died mid-word: static instead of the roger chirp)
  ducked=on; musicLevel();
  const t=ac.currentTime;
  if(!on && hiss){ const h=hiss; hiss=null; h.g.gain.setTargetAtTime(0,t,.04); setTimeout(()=>{ try{ h.s.stop(); }catch(e){} },500); }
  if(!live()) return;
  if(!vIn) voiceBus();
  if(on && v) vLP.frequency.setValueAtTime(v.lp||2200,t);
  const o=out(ME,.16,0);
  nz(t,.07,filt('bandpass',on?2900:2300,1.2,vca(t,1,.002,.07,o)));
  if(!on && !cut) osc('sine',1320,t+.05,.06,vca(t+.05,.4,.002,.05,o));         // roger chirp
  if(cut){ nz(t,.34,filt('bandpass',2600,.8,vca(t,.55,.004,.32,out(ME,.4,0))));   // carrier lost...
    const gv=vIn.gain; gv.cancelScheduledValues(t); gv.setValueAtTime(gv.value,t); gv.linearRampToValueAtTime(0,t+.03);   // ...and the voice dies with it
    gv.setValueAtTime(0,t+.9); gv.linearRampToValueAtTime(1,t+.96); }
  if(on && !hiss){ const s=ac.createBufferSource(); s.buffer=noise; s.loop=true; const g=gain(0,sfxBus);
    s.connect(filt('bandpass',3200,.7,g)); s.start(t,Math.random()); g.gain.setTargetAtTime(.018,t,.03); hiss={s,g}; }
}
function ringMod(v,t,d,env){ if(!v.ring) return env;
  const rm=ac.createGain(); rm.gain.value=0; const m=ac.createOscillator(); m.frequency.value=v.ring;
  m.connect(rm.gain); m.start(t); m.stop(t+d+.05); rm.connect(env); return rm; }
function syl(v,ch,len,pm){   // one syllable of radio speech, shaped like the vowel the text is on
  if(!live()) return; if(!vIn) voiceBus();
  const t=ac.currentTime+.004, d=Math.max(.06,Math.min(.24,len)), f0=v.f*pm*R(.95,1.05), F=VOWELS[ch]||VOWELS.a, fs=v.fs||1;
  const env=ac.createGain(); env.gain.setValueAtTime(0,t); env.gain.linearRampToValueAtTime(.5,t+.012);
  env.gain.setValueAtTime(.5,t+d*.6); env.gain.linearRampToValueAtTime(0,t+d); env.connect(vIn);
  const into=ringMod(v,t,d,env), o=ac.createOscillator(); o.type=v.w||'sawtooth';
  o.frequency.setValueAtTime(f0,t); o.frequency.linearRampToValueAtTime(f0*.9,t+d);
  if(v.vib){ const l=ac.createOscillator(); l.frequency.value=6.5; l.connect(gain(v.vib,o.detune)); l.start(t); l.stop(t+d+.05); }
  o.connect(filt('bandpass',F[0]*fs,5,into)); o.connect(filt('bandpass',F[1]*fs,8,gain(.6,into)));
  o.start(t); o.stop(t+d+.05);
  if(v.br) nz(t,d,filt('bandpass',F[1]*fs,2.5,vca(t,v.br*.5,.01,d,into)));   // breathy / hissing voices
}
function cry(v){   // a death scream that dies in static as the transmitter goes
  if(!live()) return; if(!vIn) voiceBus();
  const t=ac.currentTime+.01, d=.85, f0=v.f*1.25, fs=v.fs||1;
  const env=ac.createGain(); env.gain.setValueAtTime(0,t); env.gain.linearRampToValueAtTime(.62,t+.04);
  env.gain.setValueAtTime(.62,t+d*.6); env.gain.linearRampToValueAtTime(0,t+d); env.connect(vIn);
  const into=ringMod(v,t,d,env), o=ac.createOscillator(); o.type=v.w==='sine'?'triangle':(v.w||'sawtooth');
  o.frequency.setValueAtTime(f0,t); o.frequency.linearRampToValueAtTime(f0*1.5,t+.16); o.frequency.exponentialRampToValueAtTime(f0*.42,t+d);
  const l=ac.createOscillator(); l.frequency.value=11; l.connect(gain(70,o.detune)); l.start(t); l.stop(t+d+.05);
  const f1=filt('bandpass',VOWELS.a[0]*fs,4,into), f2=filt('bandpass',VOWELS.a[1]*fs,6,gain(.6,into));
  sweep(f1.frequency,VOWELS.a[0]*fs,VOWELS.o[0]*fs,t+.2,d-.2); sweep(f2.frequency,VOWELS.a[1]*fs,VOWELS.o[1]*fs,t+.2,d-.2);
  o.connect(f1); o.connect(f2); o.start(t); o.stop(t+d+.05);   // (the static comes when the ship actually goes: radio cut)
}

// engine: a looping noise roar (thrust) + hiss (retro jets) that open and close with the keys
function engineInit(){
  const src=ac.createBufferSource(); src.buffer=noise; src.loop=true;
  const lp=filt('lowpass',420,2.2), gT=gain(0,sfxBus); src.connect(lp); lp.connect(gT);
  const bp=filt('bandpass',2600,1.3), gR=gain(0,sfxBus); src.connect(bp); bp.connect(gR);
  const hum=ac.createOscillator(), gH=gain(0,sfxBus); hum.type='sawtooth'; hum.frequency.value=46; hum.connect(filt('lowpass',190,null,gH));
  src.start(); hum.start();
  engine={lp,gT,gR,gH,hum,thr:false,rev:false,f:0};
}
function setEngine(thr,rev,speed){
  if(!ac||!engine) return; const e=engine;
  if(thr!==e.thr){ e.thr=thr; glide(e.gT.gain,thr?.2:0,thr?.025:.07); glide(e.gH.gain,thr?.09:0,thr?.04:.1); }
  if(rev!==e.rev){ e.rev=rev; glide(e.gR.gain,rev?.05:0,rev?.025:.05); }
  speed=Math.min(speed,14);   // (a blast can fling you past the top speed; the sound stops climbing somewhere sensible)
  const f=360+speed*95;   // the roar brightens as you pick up speed
  if(Math.abs(f-e.f)>12){ e.f=f; const now=ac.currentTime; e.lp.frequency.setTargetAtTime(f,now,.12); e.hum.frequency.setTargetAtTime(42+speed*4,now,.12); }
}

function musicLevel(){ if(!ac) return; const k=(paused?.35:1)*(ducked?.6:1);   // ducked under the pause screen and under radio voices
  glide(musicBus.gain,musicOn?MUSIC_VOL*k:0,.12); glide(musicWet.gain,musicOn?k:0,.12); }
function setMusic(on){ musicOn=on; save(); musicLevel(); }
function setSfx(on){ sfxOn=on; save(); if(!ac) return; glide(sfxBus.gain,on?1:0,.06); glide(sfxWet.gain,on?1:0,.06); }

// the game calls in here from its update loop — an audio hiccup must never throw and freeze the game
const safe=f=>(...a)=>{ try{ return f(...a); }catch(e){ console.warn('[audio]',e); } };
const sfx={explode,laser,missile,ready,swap,deflect,hit,eshot,zap,implode,split,alarm,eject,beacon,
           klaxon,warpIn,bossMissile,bossHit,lock,hyper,launch,ui,bump,chip,crumble,arrive,clank,shieldHit,shieldUp,medal,splat,dash,
           cannon,lanceCharge,lanceFire,charge,torpedo,proton,rumble,nova,fwork,crowd,thud};
for(const k in sfx) sfx[k]=safe(sfx[k]);
const safeTick=safe(tick);
return {unlock:safe(unlock), play:safe(play), jingle:safe(jingle), setIntensity:safe(setIntensity),
  setEngine:safe(setEngine), setMusic:safe(setMusic), setSfx:safe(setSfx),
  radio:safe(radio), syl:safe(syl), cry:safe(cry),
  setPaused:safe(p=>{ paused=p; musicLevel();   // duck the music while paused, and hush any open radio channel
    if(hiss) hiss.g.gain.setTargetAtTime(p?0:.018,ac.currentTime,.05); }),
  listen(x,y){ lx=x; ly=y; },
  get musicOn(){ return musicOn; }, get sfxOn(){ return sfxOn; }, sfx};
})();
export default VRAudio;
