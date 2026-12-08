import{$ as e,D as t,F as n,Ft as r,It as i,J as a,L as o,Pt as s,Rt as c,S as l,Y as u,_t as d,b as f,bt as p,ft as m,nt as h,ut as g,wt as _,x as v,xt as y}from"./three-DCzpEZDV.js";import{i as b,t as x}from"./spaceSky-QmZu-j7m.js";var S=`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;async function C(e,t,n,r={},i={}){let a=new y({vertexShader:S,fragmentShader:n,uniforms:r,depthTest:!1,depthWrite:!1}),o=new h(new g(2,2),a);o.frustumCulled=!1;let s=new p;s.add(o);let c=new l,u=i.strips??1,d=t.texture.generateMipmaps;try{let n=e.getRenderTarget();e.setRenderTarget(t);let r=e.compileAsync(s,c);e.setRenderTarget(n),await r;let a=t.height;for(let n=0;n<u;n++){n>0&&await i.pace?.();let r=Math.floor(n*a/u),o=Math.floor((n+1)*a/u);t.scissor.set(0,r,t.width,o-r),t.scissorTest=u>1,t.texture.generateMipmaps=d&&n===u-1;let l=e.getRenderTarget(),f=e.autoClear;e.autoClear=!1,e.setRenderTarget(t),e.render(s,c),e.setRenderTarget(l),e.autoClear=f}}finally{t.scissorTest=!1,t.texture.generateMipmaps=d,o.geometry.dispose(),a.dispose()}}var w=`
  precision highp float;
  varying vec2 vUv;
  
  // Loop bounds come from a uniform (always 8) so the shader compiler keeps real loops: unrolled, the
  // shader was large enough that Direct3D spent seconds compiling it.
  uniform int uLoop;
  // Sine-free (Hoskins): see titleSky.ts for why sin() hashes are avoided here.
  vec2 phash(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return -1.0 + 2.0 * fract((p3.xx + p3.yz) * p3.zy);
  }
  float pnoise(vec2 p, float period) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    float a = dot(phash(mod(i, period)), f);
    float b = dot(phash(mod(i + vec2(1.0, 0.0), period)), f - vec2(1.0, 0.0));
    float c = dot(phash(mod(i + vec2(0.0, 1.0), period)), f - vec2(0.0, 1.0));
    float d = dot(phash(mod(i + vec2(1.0, 1.0), period)), f - vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }
  float pfbm(vec2 uv, float period, int octaves, float gain) {
    float sum = 0.0;
    float amp = 0.5;
    float norm = 0.0;
    float per = period;
    for (int i = 0; i < uLoop; i++) {
      if (i >= octaves) break;
      sum += amp * pnoise(uv * per, per);
      norm += amp;
      amp *= gain;
      per *= 2.0;
    }
    return sum / norm;
  }

  void main() {
    vec2 uv = vUv;
    // R: broad terrain height. G: ridges (sharp crests, the canopy's terrace lines from orbit).
    // B: domain-warped cloud structure. A: fine grain.
    float r = 0.5 + 0.75 * pfbm(uv, 4.0, 7, 0.52);
    float ridge = 1.0 - abs(pfbm(uv + 0.37, 6.0, 6, 0.55) * 1.6);
    float g = ridge * ridge;
    vec2 warp = vec2(pfbm(uv, 3.0, 4, 0.5), pfbm(uv + vec2(0.41, 0.73), 3.0, 4, 0.5));
    float b = 0.5 + 0.8 * pfbm(fract(uv + warp * 0.18), 5.0, 6, 0.56);
    float a = 0.5 + 0.9 * pfbm(uv + 0.11, 32.0, 3, 0.5);
    gl_FragColor = clamp(vec4(r, g, b, a), 0.0, 1.0);
  }
`;async function T(e,t,n=512){let r=new c(n,n,{type:s,wrapS:d,wrapT:d,minFilter:u,magFilter:a,generateMipmaps:!0,depthBuffer:!1,anisotropy:4});return r.texture.name=`title-detail-noise`,await C(e,r,w,{uLoop:{value:8}},{strips:2,pace:t}),r}var E=new r(1.35,.95),D=`
  precision highp float;
  varying vec2 vUv;
  uniform vec2 uHalf;
  uniform vec2 uFrom;
  uniform vec2 uTo;
  uniform vec2 uCore;
  
  // Sine-free hash (Hoskins): sin() of large arguments loses precision on some GPU compilers (Direct3D
  // through ANGLE here), and a sin hash then turns into visible blocks.
  float vhash(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(vhash(i), vhash(i + vec2(1.0, 0.0)), f.x), mix(vhash(i + vec2(0.0, 1.0)), vhash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  // The loop bound is a uniform (6) so the compiler keeps a loop (see bake.ts, PERIODIC_NOISE).
  uniform int uLoop;
  float vfbm(vec2 p) {
    float s = 0.0;
    float a = 0.5;
    for (int i = 0; i < uLoop; i++) {
      s += a * vnoise(p);
      p = p * 2.03 + vec2(17.1, 9.3);
      a *= 0.5;
    }
    return s / 0.984;
  }

  void main() {
    vec2 p = (vUv * 2.0 - 1.0) * uHalf;
    vec2 ab = uTo - uFrom;
    float len = length(ab);
    vec2 dir = ab / len;
    vec2 nrm = vec2(-dir.y, dir.x);
    float along = dot(p - uFrom, dir) / len;
    float across = dot(p - uFrom, nrm);
    across += (vfbm(p * 2.2 + 3.1) - 0.5) * 0.24 + (vfbm(p * 5.0 - 1.7) - 0.5) * 0.07;
    float width = 0.15 + 0.11 * vfbm(p * 1.3 + 7.0);
    float band = exp(-across * across / (width * width));
    band *= smoothstep(-0.3, 0.2, along) * (1.0 - smoothstep(0.9, 1.4, along));

    vec2 q = vec2(vfbm(p * 1.8), vfbm(p * 1.8 + vec2(5.2, 1.3)));
    float neb = vfbm(p * 2.6 + q * 1.6);
    float neb2 = vfbm(p * 7.0 + q * 3.0);
    float lanes = smoothstep(0.5, 0.74, vfbm(p * 3.6 + q * 2.4 + 11.0));
    float knot = exp(-dot(p - uCore, p - uCore) / 0.06);

    float density = band * (0.35 + 0.85 * neb) * (0.65 + 0.55 * neb2);
    vec3 col = vec3(0.0015, 0.0027, 0.0060);
    col += vec3(0.0022, 0.0055, 0.0130) * smoothstep(0.0, 1.0, band * 0.8 + neb * 0.3);
    col += vec3(0.007, 0.018, 0.044) * density;
    col += vec3(0.040, 0.068, 0.100) * pow(density, 2.4) * 1.3;
    col += vec3(0.055, 0.042, 0.030) * knot * band * neb * 1.2;
    float dust = lanes * smoothstep(0.05, 0.5, band);
    col *= 1.0 - dust * 0.82;
    // The title sits over the upper left: keep that part of the sky quieter.
    col *= mix(0.5, 1.0, smoothstep(-1.0, -0.15, p.x - p.y * 0.4));

    float mask = clamp(density * (1.0 - dust * 0.85) * 1.3, 0.0, 1.0);
    float dither = (vhash(gl_FragCoord.xy) - 0.5) / 255.0;
    gl_FragColor = vec4(sqrt(col / 0.25) + dither, mask);
  }
`,O=`
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`,k=`
  precision highp float;
  uniform sampler2D uCard;
  uniform sampler2D uDetail;
  uniform vec2 uHalf;
  uniform float uBright;
  varying vec3 vDir;
  float dhash(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  void main() {
    vec3 d = normalize(vDir);
    vec3 col = vec3(0.0015, 0.0027, 0.0060);
    if (d.z < -0.05) {
      vec2 t = d.xy / -d.z;
      vec2 uv = t / uHalf * 0.5 + 0.5;
      vec4 s = texture2D(uCard, uv);
      float edge = smoothstep(0.0, 0.05, uv.x) * smoothstep(0.0, 0.05, uv.y) * smoothstep(1.0, 0.95, uv.x) * smoothstep(1.0, 0.95, uv.y);
      col = mix(col, s.rgb * s.rgb * 0.25, edge);
      float sp = texture2D(uDetail, t * 7.0).a * texture2D(uDetail, t * 19.0 + 0.3).a;
      float speck = pow(max(sp * 1.9 - 0.62, 0.0) * 3.0, 4.0);
      col += vec3(0.6, 0.7, 0.85) * speck * s.a * edge * 0.05;
    }
    col *= uBright;
    col += (dhash(gl_FragCoord.xy) - 0.5) * 0.0004;
    gl_FragColor = vec4(max(col, 0.0), 1.0);
  }
`,A=`
  attribute float aSize;
  attribute vec3 aColor;
  uniform float uPixelRatio;
  uniform float uBright;
  varying vec3 vColor;
  varying float vSize;
  void main() {
    vColor = aColor * uBright;
    vSize = aSize * uPixelRatio;
    gl_PointSize = vSize + 2.0;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`,j=`
  precision highp float;
  varying vec3 vColor;
  varying float vSize;
  void main() {
    float r = length(gl_PointCoord - 0.5) * (vSize + 2.0);
    float core = exp(-r * r / max(0.35, vSize * 0.18));
    float halo = exp(-r / max(0.8, vSize * 0.55)) * 0.12;
    gl_FragColor = vec4(vColor * (core + halo), 1.0);
  }
`,M=`
  precision highp float;
  varying vec3 vColor;
  varying float vSize;
  void main() {
    vec2 p = (gl_PointCoord - 0.5) * (vSize + 2.0);
    float r = length(p);
    float core = exp(-r * r / 1.6);
    float halo = exp(-r / (vSize * 0.09)) * 0.22;
    float fade = smoothstep(vSize * 0.5, vSize * 0.1, r);
    float spikes = (exp(-abs(p.y) * 1.6) * exp(-abs(p.x) / (vSize * 0.16)) + exp(-abs(p.x) * 1.6) * exp(-abs(p.y) / (vSize * 0.16))) * 0.55;
    gl_FragColor = vec4(vColor * (core + halo + spikes * fade), 1.0);
  }
`;function N(e,t){return t.set(e.x/-e.z,e.y/-e.z)}async function P(n,l,u,d){let p=new o;p.name=`title-sky`;let g=new c(1280,900,{type:s,depthBuffer:!1,generateMipmaps:!1,minFilter:a,magFilter:a});g.texture.name=`title-sky-card`,await C(n,g,D,{uHalf:{value:E},uFrom:{value:u.from},uTo:{value:u.to},uCore:{value:u.core},uLoop:{value:6}},{strips:6,pace:d.pace});let S={value:0},w=new h(new _(10,48,24),new y({uniforms:{uCard:{value:g.texture},uDetail:{value:await l},uHalf:{value:E},uBright:S},vertexShader:O,fragmentShader:k,side:1,depthWrite:!1,depthTest:!1}));w.renderOrder=-1e3,w.frustumCulled=!1,p.add(w);let T=b(d.seed??464670),P=Math.cos(e.degToRad(72)),F=u.to.clone().sub(u.from),I=F.length(),L=F.clone().divideScalar(I),R=new r,z=e=>(N(e,R).sub(u.from),Math.abs(R.x*-L.y+R.y*L.x)),B=e=>{let t=-(P+T()*(1-P)),n=T()*Math.PI*2,r=Math.sqrt(1-t*t);return e.set(Math.cos(n)*r,Math.sin(n)*r,t)},V={value:1},H={value:0},U=(e,n,r)=>{let a=new Float32Array(e*3),o=new Float32Array(e*3),s=new Float32Array(e),c=new i,l=new t;for(let t=0;t<e;t++)s[t]=n(t,c,l),a[t*3]=c.x*9,a[t*3+1]=c.y*9,a[t*3+2]=c.z*9,o[t*3]=l.r,o[t*3+1]=l.g,o[t*3+2]=l.b;let u=new v;u.setAttribute(`position`,new f(a,3)),u.setAttribute(`aColor`,new f(o,3)),u.setAttribute(`aSize`,new f(s,1));let d=new m(u,new y({uniforms:{uPixelRatio:V,uBright:H},vertexShader:A,fragmentShader:r,blending:2,depthWrite:!1,depthTest:!1}));return d.renderOrder=-999,d.frustumCulled=!1,d.onBeforeRender=e=>{V.value=e.getPixelRatio()},d},W=()=>{let e=T();return e<.12?3300+T()*1200:e>.86?9e3+T()*6e3:5400+T()*2600};p.add(U(d.stars,(e,t,n)=>{for(let e=0;e<10;e++){B(t);let e=z(t);if(T()<.22+.78*Math.exp(-(e*e)/.05))break}let r=T()**3;return x(W(),n).multiplyScalar(.05+r*.5),.7+r*.9},j));let G=Math.round(d.stars*.07);return p.add(U(G,(e,t,n)=>{B(t);let r=T()**4;return x(W(),n).multiplyScalar(.5+r*1.8),1.5+r*1.9},j)),p.add(U(18,(e,t,n)=>{for(let e=0;e<30&&(B(t),N(t,R),!(R.x>-.15||R.y<-.05));e++);return x(T()<.6?9e3+T()*7e3:5600+T()*1500,n).multiplyScalar(1.1+T()*1.2),16+T()*12},M)),{group:p,update(e){e.getWorldPosition(p.position)},setReveal(e,t){H.value=e,S.value=t},dispose(){g.dispose(),p.traverse(e=>{let t=e;t.geometry&&t.geometry.dispose(),t.material&&t.material.dispose()})}}}var F=()=>new g(2,2),I=`
  uniform vec2 uCenter;
  uniform float uAspect;
  uniform float uSize;
  uniform float uDepth;
  varying vec2 vP;
  void main() {
    vP = position.xy;
    gl_Position = vec4(uCenter + position.xy * vec2(uSize / uAspect, uSize), uDepth, 1.0);
  }
`,L=`
  precision highp float;
  uniform float uIntensity;
  varying vec2 vP;
  void main() {
    float r = length(vP);
    float k = exp(-r * r * 2200.0) * 7.0 + exp(-r * 70.0) * 1.3 + exp(-r * 14.0) * 0.28;
    k *= smoothstep(1.0, 0.6, r);
    gl_FragColor = vec4(vec3(1.0, 0.93, 0.82) * k * uIntensity, 1.0);
  }
`,R=`
  precision highp float;
  uniform float uIntensity;
  uniform float uTime;
  varying vec2 vP;
  void main() {
    float r = length(vP);
    float a = atan(vP.y, vP.x);
    float breathe = 0.92 + 0.08 * sin(uTime * 0.7);
    float rays = pow(abs(cos(a * 3.0 + 0.35)), 110.0) * exp(-r * 7.0) * 0.3;
    rays += pow(abs(cos(a * 5.0 + 1.2)), 160.0) * exp(-r * 10.0) * 0.16;
    float streak = exp(-abs(vP.y) * 130.0) * exp(-abs(vP.x) * 2.6) * 0.32;
    float haze = exp(-r * 3.6) * 0.09;
    vec3 col = vec3(1.0, 0.8, 0.56) * (rays * breathe + haze) + vec3(0.62, 0.82, 1.0) * streak;
    col *= smoothstep(1.0, 0.55, r);
    gl_FragColor = vec4(col * uIntensity, 1.0);
  }
`,z=`
  attribute vec2 aCorner;
  attribute float aAlong;
  attribute float aSize;
  attribute vec3 aTint;
  uniform vec2 uSun;
  uniform float uAspect;
  varying vec2 vCorner;
  varying vec3 vTint;
  void main() {
    vCorner = aCorner;
    vTint = aTint;
    vec2 c = uSun + (-uSun) * aAlong * 2.0;
    gl_Position = vec4(c + aCorner * vec2(aSize / uAspect, aSize), 0.0, 1.0);
  }
`,B=`
  precision highp float;
  uniform float uIntensity;
  varying vec2 vCorner;
  varying vec3 vTint;
  void main() {
    // A soft hexagon, like an aperture's ghost.
    vec2 p = abs(vCorner);
    float hex = max(p.x * 0.866 + p.y * 0.5, p.y);
    float k = smoothstep(1.0, 0.82, hex) * (0.35 + 0.65 * smoothstep(0.2, 0.95, hex));
    gl_FragColor = vec4(vTint * k * uIntensity, 1.0);
  }
`,V=`
  uniform vec2 uHead;
  uniform vec2 uDir;
  uniform float uLength;
  uniform float uWidth;
  uniform float uAspect;
  varying vec2 vP;
  void main() {
    vP = position.xy;
    vec2 side = vec2(-uDir.y, uDir.x);
    // x: 1 at the head, -1 at the tail; y across.
    vec2 p = uHead - uDir * (1.0 - position.x) * 0.5 * uLength + side * position.y * uWidth;
    p.x /= uAspect;
    gl_Position = vec4(p, 0.99999, 1.0);
  }
`,H=`
  precision highp float;
  uniform float uIntensity;
  varying vec2 vP;
  void main() {
    // along: 0 at the tail, 1 at the head; vP.y across, -1..1. Clamped: MSAA samples the varying past
    // the quad's ends, and pow() of a negative is NaN, which High's bloom spread over the whole title.
    float along = clamp(vP.x * 0.5 + 0.5, 0.0, 1.0);
    float y2 = vP.y * vP.y;
    // The quad is about twice as wide as the streak, so its glow has room to spread past the core.
    // The trail: a crisp white core (pushed well past 1 so the title's grade, its highlight shoulder,
    // holds it at full white) in a soft blue glow kept below white, fading toward the tail.
    float tail = pow(along, 1.8);
    vec3 col = (vec3(1.0) * exp(-y2 * 60.0) * 0.7 + vec3(0.7, 0.85, 1.0) * exp(-y2 * 14.0) * 0.08) * tail;
    // The head: a short white point no wider than the core, in a glow drawn out along the streak rather
    // than round (a round, wide halo bloomed into a ball), so the tip glows.
    float h = 1.0 - along;
    col += vec3(1.0) * exp(-h * h * 3000.0 - y2 * 80.0) * 1.0;
    col += vec3(0.85, 0.93, 1.0) * exp(-h * h * 250.0 - y2 * 10.0) * 0.35;
    gl_FragColor = vec4(col * uIntensity, 1.0);
  }
`,U=`
  attribute float aSeed;
  uniform float uTime;
  uniform vec3 uStream;
  uniform vec3 uBoxMin;
  uniform vec3 uBoxSize;
  uniform float uPixelRatio;
  varying float vAlpha;
  void main() {
    vec3 p = mod(position + uStream * uTime - uBoxMin, uBoxSize) + uBoxMin;
    vec3 e = min(p - uBoxMin, uBoxMin + uBoxSize - p) / uBoxSize;
    float edge = smoothstep(0.0, 0.12, min(min(e.x, e.y), e.z));
    vec4 mv = viewMatrix * vec4(p, 1.0);
    float dist = -mv.z;
    vAlpha = edge * (0.35 + 0.65 * aSeed) * smoothstep(1.5, 4.0, dist);
    gl_PointSize = clamp((14.0 + 22.0 * aSeed) / dist, 1.0, 6.0) * uPixelRatio;
    gl_Position = projectionMatrix * mv;
  }
`,W=`
  precision highp float;
  uniform float uIntensity;
  varying float vAlpha;
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0;
    float k = exp(-r * r * 4.0) * smoothstep(1.0, 0.7, r);
    gl_FragColor = vec4(vec3(0.62, 0.78, 0.92) * k * vAlpha * uIntensity, 1.0);
  }
`,G=`
  precision highp float;
  uniform float uOpacity;
  void main() {
    gl_FragColor = vec4(0.0, 0.0, 0.0, uOpacity);
  }
`;function K(e){let t=new o;t.name=`title-sky-fx`;let a={value:16/9},s=new r,c={value:s},l={value:0},u={value:0},d={value:.9999},p=new y({vertexShader:I,fragmentShader:L,uniforms:{uCenter:c,uAspect:a,uSize:{value:.5},uDepth:d,uIntensity:l},transparent:!0,depthWrite:!1,blending:2}),g=new h(F(),p);g.frustumCulled=!1,g.renderOrder=20,t.add(g);let _=new y({vertexShader:I,fragmentShader:R,uniforms:{uCenter:c,uAspect:a,uSize:{value:.95},uDepth:{value:0},uIntensity:l,uTime:u},transparent:!0,depthWrite:!1,depthTest:!1,blending:2}),x=new h(F(),_);x.frustumCulled=!1,x.renderOrder=900,t.add(x);let S=[[.22,.035,[.25,.55,.6]],[.42,.06,[.5,.42,.25]],[.62,.022,[.3,.6,.9]]],C=[],w=[],T=[],E=[],D=[],O=[];S.forEach(([e,t,n],r)=>{for(let[r,i]of[[-1,-1],[1,-1],[1,1],[-1,1]])C.push(0,0,0),w.push(r,i),T.push(e),E.push(t),D.push(...n);O.push(r*4,r*4+1,r*4+2,r*4,r*4+2,r*4+3)});let k=new v;k.setAttribute(`position`,new n(C,3)),k.setAttribute(`aCorner`,new n(w,2)),k.setAttribute(`aAlong`,new n(T,1)),k.setAttribute(`aSize`,new n(E,1)),k.setAttribute(`aTint`,new n(D,3)),k.setIndex(O);let A={value:0},j=new h(k,new y({vertexShader:z,fragmentShader:B,uniforms:{uSun:c,uAspect:a,uIntensity:A},transparent:!0,depthWrite:!1,depthTest:!1,blending:2}));j.frustumCulled=!1,j.renderOrder=901,t.add(j);let M={uHead:{value:new r},uDir:{value:new r(-.8,-.6)},uLength:{value:.22},uWidth:{value:e.meteors.width},uAspect:a,uIntensity:{value:0}},N=new h(F(),new y({vertexShader:V,fragmentShader:H,uniforms:M,depthWrite:!1,blending:2}));N.frustumCulled=!1,N.renderOrder=-998,N.visible=!1,t.add(N);let P=b(255968),K=!0,q=e.meteors,ee=q.first,J=-1,te=new r,Y=new Float32Array(e.dust.count*3),ne=new Float32Array(e.dust.count);for(let t=0;t<e.dust.count;t++)Y[t*3]=e.dust.boxMin.x+P()*e.dust.boxSize.x,Y[t*3+1]=e.dust.boxMin.y+P()*e.dust.boxSize.y,Y[t*3+2]=e.dust.boxMin.z+P()*e.dust.boxSize.z,ne[t]=P();let X=new v;X.setAttribute(`position`,new f(Y,3)),X.setAttribute(`aSeed`,new f(ne,1));let re={value:0},ie={value:1},Z=new m(X,new y({vertexShader:U,fragmentShader:W,uniforms:{uTime:u,uStream:{value:e.dust.stream},uBoxMin:{value:e.dust.boxMin},uBoxSize:{value:e.dust.boxSize},uPixelRatio:ie,uIntensity:re},transparent:!0,depthWrite:!1,blending:2}));Z.frustumCulled=!1,Z.renderOrder=10,Z.onBeforeRender=e=>{ie.value=e.getPixelRatio()},t.add(Z);let ae={value:0},Q=new h(F(),new y({vertexShader:`void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`,fragmentShader:G,uniforms:{uOpacity:ae},transparent:!0,depthWrite:!1,depthTest:!1}));Q.frustumCulled=!1,Q.renderOrder=1e4,Q.visible=!1,t.add(Q);let oe=new i,$=new i;return{group:t,update(t,n,r){if(u.value=r,a.value=t.aspect,oe.copy(e.sunDir).multiplyScalar(e.coreDistance).add(t.position),$.copy(oe).project(t),s.set($.x,$.y),d.value=Math.min($.z,.99999),J>=0){J+=n;let e=J/q.seconds;e>=1?(J=-1,N.visible=!1,ee=q.every[0]+P()*(q.every[1]-q.every[0])):(M.uHead.value.copy(M.uDir.value).multiplyScalar(e*q.travel).add(te),M.uIntensity.value=Math.sin(Math.PI*e)*q.brightness)}else if(K&&(ee-=n)<=0){let[e,t,n,r]=q.area;te.set((e+P()*(n-e))*a.value,t+P()*(r-t));let i=q.heading[0]+P()*(q.heading[1]-q.heading[0]);M.uDir.value.set(Math.cos(i),Math.sin(i)),M.uLength.value=q.length[0]+P()*(q.length[1]-q.length[0]),J=0,N.visible=!0}},setGlare(e){l.value=e,A.value=e*.05,g.visible=x.visible=j.visible=e>0},setDust(e){re.value=e},setVeil(e){ae.value=e,Q.visible=e>0},setMeteors(e){K=e},dispose(){t.traverse(e=>{let t=e;t.geometry&&t.geometry.dispose(),t.material&&t.material.dispose()})}}}export{C as i,P as n,T as r,K as t};