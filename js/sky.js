// A sky for each sector: nebulae painted once into a cube, stars, a sun, a planet that hangs there while you fight.
import * as THREE from 'three';
import { V, rng, TAU } from './util.js';
const N3 = `float h3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n3(p);p=p*2.03+vec3(7.1,3.3,5.7);a*=.5;}return s;}`;

export const SKIES = {
  drift: { a: '#1f8aa8', b: '#6a2f9a', c: '#2a5fb8', base: '#03060f', sun: [0.55, 0.32, -0.75], light: '#fff0dc', li: 3.2, amb: '#3f6f94', gnd: '#241a3a', seed: 3, dens: 1, planet: { kind: 0, dir: [-0.62, 0.06, -0.78], r: 0.3, c1: '#2f7f8f', c2: '#bfe3d4', c3: '#17465e', ring: '#9fd0d8', tilt: 0.42 } },
  lane: { a: '#2a6fd0', b: '#3f2a86', c: '#1f9a8a', base: '#03050e', sun: [-0.75, 0.42, -0.35], light: '#eaf2ff', li: 3.2, amb: '#46639c', gnd: '#1c1a3a', seed: 11, dens: 0.9, planet: { kind: 2, dir: [0.7, -0.22, -0.55], r: 0.44, c1: '#2f5f9a', c2: '#e6eef6', c3: '#1a3560', tilt: 0.2 } },
  ember: { a: '#c2481c', b: '#8a1f46', c: '#d8842a', base: '#0b0305', sun: [-0.35, 0.22, -0.9], light: '#ffcf9a', li: 3.4, amb: '#8a4a3a', gnd: '#3a1420', seed: 23, dens: 1.15, planet: { kind: 1, dir: [0.6, 0.1, -0.72], r: 0.36, c1: '#3a1a16', c2: '#ff6a1f', c3: '#160a0a', tilt: 0.1 } },
  line: { a: '#3a4fc0', b: '#a02f5a', c: '#2f8ab0', base: '#03040d', sun: [0.8, 0.25, -0.2], light: '#fff6ea', li: 3.4, amb: '#4a5f94', gnd: '#2a1a34', seed: 31, dens: 0.9, planet: { kind: 2, dir: [-0.3, -0.72, -0.62], r: 0.62, c1: '#26508a', c2: '#dfe9f2', c3: '#3f6a4a', tilt: 0.4 } },
  maw: { a: '#8a1f5a', b: '#3a1a6a', c: '#b0503a', base: '#050208', sun: [0.3, 0.16, -0.94], light: '#ffb98a', li: 3.2, amb: '#7a3f6a', gnd: '#2a1030', seed: 47, dens: 0.95, hole: [0.3, 0.16, -0.94] }
};

export class Sky {
  constructor(scene, renderer, size) {
    this.renderer = renderer; this.scene = scene; this.size = size; this.group = new THREE.Group(); scene.add(this.group); this.pm = new THREE.PMREMGenerator(renderer);
    this.u = { uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uC: { value: new THREE.Color() }, uBase: { value: new THREE.Color() }, uSun: { value: V() }, uSL: { value: new THREE.Color() }, uSeed: { value: 0 }, uDens: { value: 1 }, uHole: { value: V() }, uHx: { value: V() }, uHy: { value: V() }, uH: { value: 0 } };
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: this.u, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 d;uniform vec3 uA,uB,uC,uBase,uSun,uSL,uHole,uHx,uHy;uniform float uSeed,uDens,uH;${N3}
void main(){vec3 v=normalize(d),s=vec3(uSeed);vec3 w=vec3(fb(v*1.7+s),fb(v*1.7+s+9.),fb(v*1.7+s+21.));vec3 p=v*2.1+(w-.5)*2.4+s;float n=fb(p),m=fb(p*1.8+13.),k=fb(v*5.+w*2.+s);
float gas=pow(smoothstep(.36,.86,n),1.5),hot=pow(smoothstep(.5,.85,m),2.),lane=smoothstep(.42,.62,k);vec3 c=uBase*(.6+n);c+=mix(uB,uA,smoothstep(.35,.7,m))*gas*uDens*(.35+.65*lane);c+=uC*hot*gas*1.5*uDens;c*=mix(.45,1.,smoothstep(.3,.6,fb(v*3.3-w+s)));
float sd=max(dot(v,uSun),0.);if(uH<.5)c+=uSL*(pow(sd,6.)*.05+pow(sd,60.)*.12)*(.6+gas);
float g=h3(floor(v*620.));c+=vec3(.8,.9,1.)*step(.9985,g)*.35;
if(uH>.5){vec2 q=vec2(dot(v,uHx),dot(v,uHy))/.155;float f=dot(v,uHole);if(f>0.){float r=length(q);float bend=exp(-max(r-1.,0.)*1.6);c=mix(c,c*.25,bend);
vec2 e=vec2(q.x,q.y*6.2);float R=length(e),a=atan(e.y,e.x);float st=fb(vec3(R*7.,a*1.2+2.,3.))*.7+fb(vec3(R*21.,a*2.,8.))*.4;float disc=smoothstep(1.25,1.7,R)*smoothstep(4.6,1.8,R)*(.35+st);vec3 dc=mix(vec3(1.,.34,.10),vec3(1.,.86,.62),smoothstep(3.6,1.5,R))*(1.35-.65*q.x/max(r,1.));
float halo=smoothstep(1.02,1.12,r)*exp(-(r-1.1)*3.6)*(.5+.8*fb(vec3(atan(q.y,q.x)*2.,r*9.,4.)));c+=vec3(1.,.55,.26)*halo*1.7;c+=vec3(1.,.9,.75)*exp(-abs(r-1.05)*42.)*1.6;c*=smoothstep(.97,1.03,r);if(q.y<.0||r>1.)c=mix(c,dc*2.2,clamp(disc*1.25,0.,1.));else c+=dc*disc*.0;c+=vec3(1.,.5,.25)*exp(-r*.55)*.05;}}
c+=(h3(v*913.)-.5)*.006;gl_FragColor=vec4(max(c,0.),1.);}` });
    this.bakeScene = new THREE.Scene(); this.bakeScene.add(new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), m)); this.rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: false }); this.cc = new THREE.CubeCamera(0.1, 10, this.rt);
    // stars
    const R = rng(77), n = 2200, P = [], K = [], S = []; for (let i = 0; i < n; i++) { const z = R() * 2 - 1, a = R() * TAU, r = Math.sqrt(1 - z * z); P.push(Math.cos(a) * r * 18000, z * 18000, Math.sin(a) * r * 18000); const t = R(), b = 0.35 + 0.65 * R() ** 3; K.push(...(t < 0.6 ? [b * 0.85, b * 0.93, b] : t < 0.85 ? [b, b * 0.88, b * 0.7] : [b * 0.7, b * 0.82, b])); S.push(1 + 2.6 * R() ** 7); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); sg.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); sg.setAttribute('s', new THREE.Float32BufferAttribute(S, 1)); this.su = { uD: { value: 2 } };
    const sm = new THREE.ShaderMaterial({ uniforms: this.su, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec3 color;attribute float s;uniform float uD;varying vec3 c;void main(){c=color;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=s*uD*1.25;}', fragmentShader: 'varying vec3 c;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c*smoothstep(1.,.1,r),1.);}' });
    this.stars = new THREE.Points(sg, sm); this.stars.frustumCulled = false; this.stars.renderOrder = -5; this.group.add(this.stars);
    // sun
    this.sunU = { uC: { value: new THREE.Color() } }; this.sun = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: this.sunU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform vec3 uC;void main(){float r=length(u),g=max(0.,1.-r);float ray=pow(max(0.,1.-abs(u.y)*26.),2.)*pow(max(0.,1.-abs(u.x)),3.)*.5;gl_FragColor=vec4(uC*(pow(g,5.)*.8+ray)+vec3(1.)*smoothstep(.062,.045,r)+uC*exp(-r*26.),1.);}' }));
    this.sun.renderOrder = -4; this.sun.frustumCulled = false; this.group.add(this.sun);
    // planet
    this.pu = { uK: { value: 0 }, c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() }, c3: { value: new THREE.Color() }, uSun: this.u.uSun, uT: { value: 0 } };
    const VS = 'varying vec3 o,n,e;void main(){o=position;n=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);e=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}', TM = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
    this.planet = new THREE.Mesh(new THREE.SphereGeometry(1, 72, 48), new THREE.ShaderMaterial({ uniforms: this.pu, vertexShader: VS, fragmentShader: `varying vec3 o,n,e;uniform vec3 c1,c2,c3,uSun;uniform float uK,uT;${N3}
void main(){vec3 p=normalize(o),N=normalize(n);float l=dot(N,uSun),day=smoothstep(-.12,.35,l);vec3 c,g=vec3(0.);
if(uK<.5){float w=fb(p*3.+vec3(0.,uT*.002,0.));float b=p.y*7.+(w-.5)*2.2+sin(p.y*23.)*.35;float s=.5+.5*sin(b*2.1),t=fb(vec3(p.xz*3.,p.y*16.));c=mix(c1,c2,s*.8);c=mix(c,c3,smoothstep(.5,.75,t));}
else if(uK<1.5){float w=fb(p*4.),r=abs(fb(p*6.+w*2.)-.5)*2.;c=mix(c1,c3,w);float cr=smoothstep(.13,.0,r)*smoothstep(.35,.6,w);g=c2*cr*2.4+c2*.12*smoothstep(.55,.75,w);}
else{float w=fb(p*2.6+3.),h=fb(p*7.+w);c=mix(c1,c3,smoothstep(.5,.56,w+h*.12-.05));c=mix(c,c2,smoothstep(.72,.86,abs(p.y)+h*.2));vec3 q=p*4.2+vec3(uT*.004,w*2.,0.);float cl=smoothstep(.5,.66,fb(q)*.72+fb(p*21.+q)*.28);c=mix(c*.8,vec3(.8,.84,.88),cl*.8);}
float f=pow(1.-max(dot(N,e),0.),3.);vec3 a=mix(c2,vec3(.5,.75,1.),.5);if(uK>.5&&uK<1.5)a=vec3(1.,.4,.15);gl_FragColor=vec4(c*(day*1.5+.015)+g+a*f*(day*1.1+.03),1.);${TM}}` }));
    this.atmo = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 40), new THREE.ShaderMaterial({ uniforms: this.pu, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: VS, fragmentShader: `varying vec3 o,n,e;uniform vec3 c2,uSun;uniform float uK;void main(){float f=max(-dot(normalize(n),e),0.);vec3 a=mix(c2,vec3(.4,.7,1.),.6);if(uK>.5&&uK<1.5)a=vec3(1.,.35,.12);gl_FragColor=vec4(a*pow(f*2.6,2.6)*smoothstep(-.3,.4,dot(normalize(n),uSun))*.7,1.);}` }));
    this.ru = { uC: { value: new THREE.Color() }, uSun: this.u.uSun, uP: { value: V() }, uR: { value: 1 } };
    this.ring = new THREE.Mesh(new THREE.RingGeometry(1.35, 2.35, 120, 1), new THREE.ShaderMaterial({ uniforms: this.ru, side: THREE.DoubleSide, transparent: true, depthWrite: false, vertexShader: 'varying vec3 o,w;void main(){o=position;w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}', fragmentShader: `varying vec3 o,w;uniform vec3 uC,uSun,uP;uniform float uR;${N3}void main(){float r=length(o.xy),b=n3(vec3(r*42.,0.,1.))*.6+n3(vec3(r*130.,3.,1.))*.4;float a=smoothstep(1.35,1.42,r)*smoothstep(2.35,2.2,r)*(.25+.75*b)*(1.-.8*smoothstep(.02,.0,abs(r-1.95)));vec3 q=w-uP;float t=dot(q,uSun);float sh=t<0.&&length(q-uSun*t)<uR?.08:1.;gl_FragColor=vec4(uC*(.5+.6*b)*sh,a*.8);${TM}}` }));
    this.pg = new THREE.Group(); this.pg.add(this.planet, this.atmo, this.ring); this.group.add(this.pg); this.atmo.scale.setScalar(1.09);
    this.light = new THREE.DirectionalLight('#fff', 3); this.hemi = new THREE.HemisphereLight('#456', '#213', 1); scene.add(this.light, this.light.target, this.hemi);
  }
  set(name) {
    const s = this.s = SKIES[name], u = this.u; u.uA.value.set(s.a); u.uB.value.set(s.b); u.uC.value.set(s.c); u.uBase.value.set(s.base); u.uSun.value.set(...s.sun).normalize(); u.uSL.value.set(s.light); u.uSeed.value = s.seed; u.uDens.value = s.dens * 0.5; u.uH.value = s.hole ? 1 : 0; const D = 20000;
    if (s.hole) { const h = u.uHole.value.set(...s.hole).normalize(); u.uHx.value.crossVectors(V(0.18, 1, 0).normalize(), h).normalize(); u.uHy.value.crossVectors(h, u.uHx.value); }
    this.cc.update(this.renderer, this.bakeScene); this.scene.background = this.rt.texture; const old = this.env; this.env = this.pm.fromCubemap(this.rt.texture); this.scene.environment = this.env.texture; this.scene.environmentIntensity = 1.5; old?.dispose();
    this.sun.visible = !s.hole; this.sunU.uC.value.set(s.light); this.sun.position.copy(u.uSun.value).multiplyScalar(D * 0.9); this.sun.scale.setScalar(D * 0.9);
    const p = s.planet; this.pg.visible = !!p; if (p) { this.pu.uK.value = p.kind; this.pu.c1.value.set(p.c1); this.pu.c2.value.set(p.c2); this.pu.c3.value.set(p.c3); this.pg.position.set(...p.dir).normalize().multiplyScalar(D); this.pg.scale.setScalar(D * p.r); this.planet.rotation.set(0.2, 0, p.tilt); this.ring.visible = !!p.ring; if (p.ring) { this.ru.uC.value.set(p.ring); this.ring.rotation.set(Math.PI / 2 - 0.24, p.tilt, 0); } this.ru.uR.value = D * p.r; }
    this.light.color.set(s.light); this.light.intensity = s.li; this.hemi.color.set(s.amb); this.hemi.groundColor.set(s.gnd); this.hemi.intensity = 1.5; this.dir = u.uSun.value;
  }
  tick(cam, t) { this.group.position.copy(cam.position); this.sun.quaternion.copy(cam.quaternion); this.pu.uT.value = t; this.light.position.copy(cam.position).addScaledVector(this.dir, 500); this.light.target.position.copy(cam.position); if (this.pg.visible) this.ru.uP.value.copy(this.pg.position).add(cam.position); }
}
