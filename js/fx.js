// Light and fire: glowing streaks (bolts, trails, engine flames), GPU particles, debris, space dust, the jump tunnel.
import * as THREE from 'three';
import { TAU, V, rnd, clamp, randDir, rng } from './util.js';

function quads(y0) { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, y0, 0, 1, y0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0; return g; }
const attr = (g, name, n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
const ADD = { side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

const CAPSULE = `
void capsule(vec3 A,vec3 B,float wa,float wb,out vec3 P,out float w){float t=position.y;P=mix(A,B,t);w=max(mix(wa,wb,t),-P.z*uPx);
vec3 d=B-A;float L=length(d);d=L>1e-4?d/L:vec3(0.,1.,0.);vec3 E=normalize(P),s=cross(d,E);float sl=length(s);s=sl>.004?s/sl:normalize(cross(vec3(.01,1.,0.),E));vec3 e=normalize(cross(s,E));if(dot(e,d)<0.)e=-e;
float lp=L*sl;P+=s*position.x*w+e*w*(t*2.-1.);q=vec4(position.x,mix(-w,lp+w,t),lp,w);}`;
const CAPFRAG = `float capR(){float y=q.y<0.?q.y:max(q.y-q.z,0.);return length(vec2(q.x,y/q.w));}`;

// Everything drawn fresh each frame as a glowing capsule: call begin, add…, end.
export class Streaks {
  constructor(scene, max) {
    this.max = max; const g = this.g = quads(0); this.a = attr(g, 'aA', max, 4); this.b = attr(g, 'aB', max, 4); this.c = attr(g, 'aC', max, 3); this.d = attr(g, 'aD', max, 3); this.n = 0; this.u = { uPx: { value: 0.001 } };
    const m = new THREE.ShaderMaterial({ ...ADD, uniforms: this.u, vertexShader: `attribute vec4 aA,aB;attribute vec3 aC,aD;varying vec4 q;varying vec3 vC;uniform float uPx;${CAPSULE}
void main(){vec3 A=(viewMatrix*vec4(aA.xyz,1.)).xyz,B=(viewMatrix*vec4(aB.xyz,1.)).xyz;const float N=-1.2;if(A.z>N&&B.z>N){gl_Position=vec4(2.,2.,2.,1.);return;}
if(A.z>N)A=mix(A,B,(N-A.z)/(B.z-A.z));else if(B.z>N)B=mix(B,A,(N-B.z)/(A.z-B.z));vec3 P;float w;capsule(A,B,aA.w,aB.w,P,w);vC=mix(aC,aD,position.y);gl_Position=projectionMatrix*vec4(P,1.);}`,
      fragmentShader: `varying vec4 q;varying vec3 vC;${CAPFRAG}void main(){float r=capR(),g=max(0.,1.-r);vec3 c=vC*(g*g*.75+smoothstep(.5,.1,r)*.8);c+=max(vC.r,max(vC.g,vC.b))*smoothstep(.3,.02,r)*.6;gl_FragColor=vec4(c,smoothstep(.05,.75,g)*min(1.,max(vC.r,max(vC.g,vC.b)))*.8);}` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; scene.add(this.mesh);
  }
  begin() { this.n = 0; }
  add(a, b, wa, wb, r, g, bl, ia = 1, ib = ia) { this.raw(a.x, a.y, a.z, b.x, b.y, b.z, wa, wb, r, g, bl, ia, ib); }
  raw(x, y, z, X, Y, Z, wa, wb, r, g, bl, ia, ib) { const i = this.n; if (i >= this.max) return; this.n++; const A = this.a.array, B = this.b.array, C = this.c.array, D = this.d.array, j = i * 4, k = i * 3; A[j] = x; A[j + 1] = y; A[j + 2] = z; A[j + 3] = wa; B[j] = X; B[j + 1] = Y; B[j + 2] = Z; B[j + 3] = wb; C[k] = r * ia; C[k + 1] = g * ia; C[k + 2] = bl * ia; D[k] = r * ib; D[k + 1] = g * ib; D[k + 2] = bl * ib; }
  glow(p, w, r, g, b, i = 1) { this.raw(p.x, p.y, p.z, p.x, p.y + 0.001, p.z, w, w, r, g, b, i, i); }
  end() { this.g.instanceCount = this.n; for (const a of [this.a, this.b, this.c, this.d]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = this.n > 0; } }
}

function noiseTex() { const N = 128, d = new Uint8Array(N * N * 4), R = rng(5), G = [4, 8, 16, 32].map(n => [n, Float32Array.from({ length: n * n }, () => R())]), s = x => x * x * (3 - 2 * x);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let v = 0, a = 0.52; for (const [n, g] of G) { const u = x / N * n, w = y / N * n, i = u | 0, j = w | 0, f = s(u - i), h = s(w - j), k = (p, q) => g[(q % n) * n + p % n]; v += a * ((k(i, j) * (1 - f) + k(i + 1, j) * f) * (1 - h) + (k(i, j + 1) * (1 - f) + k(i + 1, j + 1) * f) * h); a *= 0.5; } const o = (y * N + x) * 4; d[o] = d[o + 1] = d[o + 2] = clamp(v * 1.05) * 255; d[o + 3] = 255; }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; }

const GLOW = 0, FIRE = 1, SMOKE = 2, SPARK = 3, RING = 4;
export class Particles {
  constructor(scene, max) {
    this.max = max; const g = this.g = quads(-1); g.instanceCount = max; this.p = attr(g, 'iP', max, 4); this.v = attr(g, 'iV', max, 4); this.s = attr(g, 'iS', max, 4); this.c = attr(g, 'iC', max, 4); this.i = 0; this.lo = max; this.hi = -1; for (let i = 0; i < max; i++) { this.p.array[i * 4 + 3] = -99; this.v.array[i * 4 + 3] = 1; }
    this.u = { uT: { value: 0 }, tN: { value: noiseTex() } };
    const m = new THREE.ShaderMaterial({ ...ADD, uniforms: this.u, vertexShader: `attribute vec4 iP,iV,iS,iC;varying vec2 q;varying vec4 vC;varying vec3 vK;uniform float uT;
void main(){float a=uT-iP.w,k=a/iV.w;if(k<0.||k>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}float dr=iS.w,T=iS.z;vec3 p=iP.xyz+iV.xyz*(dr>0.?(1.-exp(-dr*a))/dr:a);float s=mix(iS.x,iS.y,1.-(1.-k)*(1.-k));vec4 m=viewMatrix*vec4(p,1.);
if(T>2.5&&T<3.5){vec3 v=mat3(viewMatrix)*iV.xyz*exp(-dr*a);vec3 e=normalize(cross(v,m.xyz)+vec3(1e-5));m.xyz+=e*position.x*s+v*.05*position.y;}else{float r=iC.w*6.28+k*(iC.w-.5)*1.4,c=cos(r),n=sin(r);m.xy+=mat2(c,n,-n,c)*position.xy*s;}
q=position.xy;vC=iC;vK=vec3(k,T,smoothstep(1.,1.+s*.8,-m.z));gl_Position=projectionMatrix*m;}`,
      fragmentShader: `varying vec2 q;varying vec4 vC;varying vec3 vK;uniform sampler2D tN;
void main(){float r=length(q),k=vK.x,T=vK.y,f=vK.z;vec4 o=vec4(0.);
if(T<.5){float g=max(0.,1.-r);o.rgb=(vC.rgb*g*g+vec3(.9)*pow(g,7.))*(1.-k)*(1.-k);}
else if(T<2.5){if(r>1.)discard;vec2 u=q*.42+vC.w*vec2(7.3,3.1);float n=texture2D(tN,u+k*.07).r*.62+texture2D(tN,u*2.3-k*.12).r*.38;float d=n*1.25-r*r*.75-k*.55+.08;
if(T<1.5){float h=clamp(d*2.6,0.,1.);if(h<=0.)discard;float ht=clamp(h*1.5-k*1.25+.35,0.,1.);vec3 c=mix(vC.rgb*.16,vC.rgb,smoothstep(0.,.45,ht));c=mix(c,vec3(1.,.86,.55),smoothstep(.45,.8,ht));c=mix(c,vec3(1.),smoothstep(.85,1.,ht));o=vec4(c*h*(1.-k*k),h*(1.-k)*.75);}
else{float h=smoothstep(.0,.5,d)*(1.-k)*.55;o=vec4(vC.rgb*h*(.5+n*.6),h);}}
else if(T<3.5){float g=(1.-abs(q.x))*(1.-abs(q.y));o.rgb=(vC.rgb*g*1.6+g*g*.8)*(1.-k);}
else{float w=mix(.22,.05,k),g=smoothstep(w,0.,abs(r-(1.-w)))+.12*smoothstep(1.,.6,r)*smoothstep(.0,.9,r);o.rgb=vC.rgb*g*(1.-k)*(1.-k)*1.3;}
gl_FragColor=o*f;}` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; scene.add(this.mesh);
  }
  emit(x, y, z, vx, vy, vz, life, s0, s1, type, drag, r, g, b, delay = 0) { const i = this.i, j = i * 4; this.i = (i + 1) % this.max; const P = this.p.array, W = this.v.array, S = this.s.array, C = this.c.array; P[j] = x; P[j + 1] = y; P[j + 2] = z; P[j + 3] = this.u.uT.value + delay; W[j] = vx; W[j + 1] = vy; W[j + 2] = vz; W[j + 3] = life; S[j] = s0; S[j + 1] = s1; S[j + 2] = type; S[j + 3] = drag; C[j] = r; C[j + 1] = g; C[j + 2] = b; C[j + 3] = Math.random(); this.lo = Math.min(this.lo, i); this.hi = Math.max(this.hi, i); }
  tick(t) { this.u.uT.value = t; if (this.hi < 0) return; for (const a of [this.p, this.v, this.s, this.c]) { a.clearUpdateRanges(); a.addUpdateRange(this.lo * 4, (this.hi - this.lo + 1) * 4); a.needsUpdate = true; } this.lo = this.max; this.hi = -1; }
  clear() { this.p.array.fill(-99); this.lo = 0; this.hi = this.max - 1; }
  // a blast: flash, shock ring, fireballs, sparks and smoke, sized to the hull
  blast(p, s, c = [1, 0.45, 0.16], v = null, rich = 1) {
    const vx = v ? v.x * 0.4 : 0, vy = v ? v.y * 0.4 : 0, vz = v ? v.z * 0.4 : 0, d = V(); this.emit(p.x, p.y, p.z, vx, vy, vz, 0.35 + s * 0.006, s * 2.2, s * 5, GLOW, 0, c[0], c[1], c[2]); if (rich > 0.4) this.emit(p.x, p.y, p.z, vx, vy, vz, 0.55 + s * 0.008, s * 0.6, s * 5.2, RING, 0, 1, 0.75, 0.5);
    const n = Math.round(8 * rich); for (let i = 0; i < n; i++) { randDir(d); const q = s * rnd(0.6, 2.4); this.emit(p.x + d.x * s * 0.35, p.y + d.y * s * 0.35, p.z + d.z * s * 0.35, vx + d.x * q, vy + d.y * q, vz + d.z * q, rnd(0.55, 1.15) * (0.8 + s * 0.012), s * 0.45, s * rnd(1, 1.7), FIRE, 2.2, c[0], c[1], c[2], rnd(0, 0.09)); }
    for (let i = 0; i < n * 0.5; i++) { randDir(d); const q = s * rnd(0.4, 1.2); this.emit(p.x, p.y, p.z, vx + d.x * q, vy + d.y * q, vz + d.z * q, rnd(1.4, 2.4), s * 0.6, s * rnd(1.8, 2.8), SMOKE, 1.2, 0.2, 0.16, 0.17, rnd(0.12, 0.3)); }
    for (let i = 0; i < 14 * rich; i++) { randDir(d); const q = rnd(30, 90) + s * rnd(3, 8); this.emit(p.x, p.y, p.z, vx + d.x * q, vy + d.y * q, vz + d.z * q, rnd(0.4, 1.1), 0.25 + s * 0.02, 0.05, SPARK, 1.3, 1, 0.72, 0.35); }
  }
  spark(p, n, c = [1, 0.7, 0.35], k = 1, nrm = null) { const d = V(); this.emit(p.x, p.y, p.z, 0, 0, 0, 0.16, 2.5 * k, 5 * k, GLOW, 0, c[0], c[1], c[2]); for (let i = 0; i < n; i++) { randDir(d); if (nrm) d.addScaledVector(nrm, 1).normalize(); const q = rnd(15, 60) * k; this.emit(p.x, p.y, p.z, d.x * q, d.y * q, d.z * q, rnd(0.2, 0.5), 0.22 * k, 0.05, SPARK, 2, c[0], c[1], c[2]); } }
  puff(p, s, c, life = 0.6) { this.emit(p.x, p.y, p.z, rnd(-3, 3), rnd(-3, 3), rnd(-3, 3), life, s * 0.4, s, SMOKE, 0, c[0], c[1], c[2]); }
  ring(p, s0, s1, life, c) { this.emit(p.x, p.y, p.z, 0, 0, 0, life, s0, s1, RING, 0, c[0], c[1], c[2]); }
  flash(p, s, life, c) { this.emit(p.x, p.y, p.z, 0, 0, 0, life, s * 0.5, s, GLOW, 0, c[0], c[1], c[2]); }
}

// Tumbling lumps of hull
export class Debris {
  constructor(scene, max) { this.max = max; const g = new THREE.TetrahedronGeometry(1, 1); g.scale(1, 0.35, 0.7); this.m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.4, flatShading: true }), max); this.m.frustumCulled = false; this.l = Array.from({ length: max }, () => ({ p: V(), v: V(), a: V(), r: 0, w: 0, s: 0, t: 0 })); this.i = 0; this.c = new THREE.Color(); this.M = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.sv = V(); for (let i = 0; i < max; i++) { this.m.setMatrixAt(i, this.M.makeScale(0, 0, 0)); this.m.setColorAt(i, this.c.set('#888')); } scene.add(this.m); }
  throw(p, n, size, hex, v) { for (let k = 0; k < n; k++) { const i = this.i, o = this.l[i]; this.i = (i + 1) % this.max; o.p.copy(p); randDir(o.v).multiplyScalar(rnd(12, 48) + size * 4); if (v) o.v.addScaledVector(v, 0.5); randDir(o.a); o.r = 0; o.w = rnd(2, 9); o.s = size * rnd(0.3, 1); o.t = rnd(1.4, 3); this.m.setColorAt(i, this.c.set(k % 3 ? hex : '#5a606c')); } if (this.m.instanceColor) this.m.instanceColor.needsUpdate = true; }
  tick(dt) { let any = false; for (let i = 0; i < this.max; i++) { const o = this.l[i]; if (o.t <= 0) continue; any = true; o.t -= dt; o.p.addScaledVector(o.v, dt); o.r += o.w * dt; const s = o.t <= 0 ? 0 : o.s * Math.min(1, o.t * 1.6); this.m.setMatrixAt(i, this.M.compose(o.p, this.q.setFromAxisAngle(o.a, o.r), this.sv.set(s, s, s))); } if (any) this.m.instanceMatrix.needsUpdate = true; }
}

// Specks drifting past the canopy: the only way to feel speed out here
export class Dust {
  constructor(scene, n) { const g = quads(0), a = attr(g, 'iR', n, 4); for (let i = 0; i < n * 4; i++) a.array[i] = Math.random(); g.instanceCount = n; this.u = { uO: { value: V() }, uV: { value: V() }, uC: { value: new THREE.Color('#9fc4e8') }, uPx: { value: 0.001 }, uK: { value: 1 } };
    const m = new THREE.ShaderMaterial({ ...ADD, uniforms: this.u, vertexShader: `attribute vec4 iR;varying vec4 q;varying float vA;uniform vec3 uO,uV;uniform float uPx;${CAPSULE}
void main(){const float S=420.;vec3 p=(fract(iR.xyz-uO)-.5)*S;vec3 A=mat3(viewMatrix)*p,B=mat3(viewMatrix)*(p+uV*.13);if(A.z>-3.||B.z>-3.){gl_Position=vec4(2.,2.,2.,1.);return;}vec3 P;float w;float k=.16+.42*iR.w*iR.w;capsule(A,B,k,k,P,w);float l=length(p);vA=smoothstep(S*.5,S*.28,l)*smoothstep(3.,16.,-A.z)*(.8+1.3*iR.w);gl_Position=projectionMatrix*vec4(P,1.);}`,
      fragmentShader: `varying vec4 q;varying float vA;uniform vec3 uC;uniform float uK;${CAPFRAG}void main(){float g=max(0.,1.-capR());gl_FragColor=vec4(uC*g*vA*uK,g*g*min(1.,vA*uK)*.35);}` });
    this.S = 420; this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; scene.add(this.mesh); }
  tick(cam, vel) { const S = this.S, o = this.u.uO.value, f = x => ((x / S) % 1 + 1) % 1; o.set(f(cam.x), f(cam.y), f(cam.z)); this.u.uV.value.copy(vel); }
}

// Wreckage from the last war, tumbling past on every side. It wraps round you, so there's always some coming.
export class Junk {
  constructor(scene, n) { const box = (x, y, z) => new THREE.BoxGeometry(x, y, z), geos = [box(1, 0.12, 1.5), new THREE.CylinderGeometry(0.22, 0.22, 2.4, 7), box(1, 0.8, 0.9), new THREE.IcosahedronGeometry(0.8, 0)], mat = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.15, flatShading: true, emissive: '#2a3040' }), c = new THREE.Color(), tint = ['#9aa6b8', '#7e8796', '#b0603a', '#8d3040', '#c9b48a']; this.S = 620; this.M = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.s = V(); this.p = V();
    this.sets = geos.map(g => { const m = new THREE.InstancedMesh(g, mat, n), l = []; for (let i = 0; i < n; i++) { l.push({ p: V(Math.random(), Math.random(), Math.random()).multiplyScalar(this.S), a: randDir(V()), r: rnd(0, TAU), w: rnd(0.3, 2.2), s: 1.2 + 7.5 * Math.random() ** 2.2 }); m.setColorAt(i, c.set(tint[i % 5]).multiplyScalar(rnd(0.6, 1.2))); } m.frustumCulled = false; scene.add(m); return { m, l }; }); }
  tick(cam, dt, on) { const S = this.S, H = S / 2, f = x => ((x + H) % S + S) % S - H, p = this.p; for (const { m, l } of this.sets) { m.visible = on; if (!on) continue; for (let i = 0; i < l.length; i++) { const o = l[i]; o.r += o.w * dt; p.set(f(o.p.x - cam.x), f(o.p.y - cam.y), f(o.p.z - cam.z)); const d = p.length(), near = 13 + o.s * 1.5; if (d < near) p.multiplyScalar(near / Math.max(d, 0.1)); const k = o.s * clamp((H - d) / 90); m.setMatrixAt(i, this.M.compose(p.add(cam), this.q.setFromAxisAngle(o.a, o.r), this.s.setScalar(k))); } m.instanceMatrix.needsUpdate = true; } }
}

// Wisps of nebula you fly through
export class Clouds {
  constructor(scene, n) { const g = quads(-1), a = attr(g, 'iR', n, 4), b = attr(g, 'iS', n, 4); for (let i = 0; i < n * 4; i++) { a.array[i] = Math.random(); b.array[i] = Math.random(); } g.instanceCount = n; this.u = { uO: { value: V() }, uT: { value: 0 }, tN: { value: noiseTex() }, c0: { value: new THREE.Color() }, c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() } };
    const m = new THREE.ShaderMaterial({ ...ADD, uniforms: this.u, vertexShader: `attribute vec4 iR,iS;varying vec2 q;varying vec4 vC;varying vec2 vO;uniform vec3 uO,c0,c1,c2;const float S=1150.;
void main(){vec3 p=(fract(iR.xyz-uO)-.5)*S;float l=length(p),s=60.+150.*iS.x*iS.x;vec4 m=vec4(mat3(viewMatrix)*p,1.);float r=iS.y*6.28,c=cos(r),n=sin(r);m.xy+=mat2(c,n,-n,c)*position.xy*vec2(s*1.5,s);q=position.xy;vO=iS.zw*9.;vec3 k=iR.w<.4?c0:iR.w<.72?c1:c2;vC=vec4(k,smoothstep(S*.5,S*.3,l)*smoothstep(15.,130.,-m.z));if(vC.a<.004){gl_Position=vec4(2.,2.,2.,1.);return;}gl_Position=projectionMatrix*m;}`,
      fragmentShader: `varying vec2 q;varying vec4 vC;varying vec2 vO;uniform sampler2D tN;uniform float uT;void main(){float r=dot(q,q);if(r>1.)discard;float n=texture2D(tN,q*.3+vO+uT*.004).r*.6+texture2D(tN,q*.8+vO.yx).r*.4;float d=smoothstep(.22,.7,n)*(1.-r)*(1.-r)*vC.a;gl_FragColor=vec4(vC.rgb*d*(.5+n*.7),d*.4);}` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; scene.add(this.mesh); }
  tick(cam, t, on, sky) { this.mesh.visible = on; if (!on) return; const S = 1150, f = x => ((x / S) % 1 + 1) % 1; this.u.uO.value.set(f(cam.x), f(cam.y), f(cam.z)); this.u.uT.value = t; if (this.sky !== sky) { this.sky = sky; [sky.a, sky.b, sky.c].forEach((c, i) => this.u['c' + i].value.set(c).convertLinearToSRGB().multiplyScalar(1)); for (let i = 0; i < 3; i++) { const c = this.u['c' + i].value, m = Math.max(c.r, c.g, c.b, 0.01); c.multiplyScalar(0.6 / m); } } }
}

// The jump: a tunnel of torn light drawn over the window
export class Hyper {
  constructor() { this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.u = { uK: { value: 0 }, uT: { value: 0 }, uC: { value: new THREE.Vector2() }, uA: { value: new THREE.Vector2(1, 1) } };
    const m = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: this.u, vertexShader: 'varying vec2 p;void main(){p=position.xy;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `varying vec2 p;uniform float uK,uT;uniform vec2 uC,uA;float h(float n){return fract(sin(n)*43758.5453);}
void main(){vec2 q=(p-uC)*uA;float r=length(q),a=atan(q.y,q.x);vec3 c=vec3(0.);for(int i=0;i<3;i++){float n=48.+float(i)*37.,id=floor(a/6.2832*n+float(i)*11.),f=abs(fract(a/6.2832*n+float(i)*11.)-.5);float z=fract(.35/(r+.05)*.22+uT*(1.1+h(id+float(i))*1.4)+h(id*1.7));float s=smoothstep(.5,.05,f)*smoothstep(0.,.35,z)*smoothstep(1.,.55,z);c+=mix(vec3(.25,.7,1.),vec3(.8,.75,1.),h(id*3.1))*s*smoothstep(.02,.5,r)*.8;}
c+=vec3(.5,.85,1.)*exp(-r*5.)*1.4+vec3(.05,.1,.28);gl_FragColor=vec4(c,uK);}` });
    this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); this.q.frustumCulled = false; this.scene.add(this.q); }
}
