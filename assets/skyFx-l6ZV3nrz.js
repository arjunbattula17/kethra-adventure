import{D as e,Dt as t,E as n,F as r,It as i,K as a,L as o,Mt as s,Nt as c,Pt as l,S as u,St as d,Z as f,_t as p,b as m,ct as h,et as g,gt as _,ht as v,q as y,tt as b,ut as x,vt as S,x as C,yt as w}from"./three-qtn7xYAV.js";import{i as T,t as E}from"./spaceSky-FfvTuGE6.js";var D=`
varying vec3 vNormalW;
varying vec3 vPosW;
varying vec2 vUv;

void main() {
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vPosW = worldPos.xyz;
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`,O=`
precision highp float;

varying vec3 vNormalW;
varying vec3 vPosW;
varying vec2 vUv;

uniform sampler2D uDayMap;
uniform sampler2D uNightMap;
uniform sampler2D uCloudMap;
uniform vec3 uSunDir;
uniform vec3 uCameraPos;
uniform vec3 uAtmoColor;
uniform float uCloudAmount;
uniform float uCloudOffset;
uniform float uAtmoStrength;
uniform float uFade;

void main() {
  vec3 n = normalize(vNormalW);
  float ndl = dot(n, uSunDir);

  // Terminator. A planet's day/night boundary is soft over a band a few degrees wide, so this
  // smoothsteps across ndl rather than clamping it -- a hard cut reads as a rendering error, and a
  // fully linear ramp washes the whole sphere out.
  float day = smoothstep(-0.12, 0.28, ndl);

  vec3 dayColor = texture2D(uDayMap, vUv).rgb;
  vec3 nightColor = texture2D(uNightMap, vUv).rgb;

  // Clouds drift on their own longitude offset so they don't sit locked to the terrain below.
  float cloud = texture2D(uCloudMap, vec2(vUv.x + uCloudOffset, vUv.y)).r * uCloudAmount;
  dayColor = mix(dayColor, vec3(1.0), cloud * 0.85);

  // Lambert falloff across the lit side on top of the day/night mix, so the sub-solar point is
  // brighter than the limb and the sphere reads as a sphere instead of a flat disc.
  float lambert = 0.25 + 0.75 * max(ndl, 0.0);
  vec3 color = dayColor * lambert * day;

  // Night side keeps the world's own glow (Kethra's canopy, Orrun's buried machinery, Isilthe's
  // signal) plus a trace of skylight, and clouds occlude it the way overcast hides city light.
  color += nightColor * (1.0 - day) * (1.0 - cloud * 0.7);
  color += dayColor * 0.02 * (1.0 - day);

  // Atmosphere limb: a fresnel rim on the planet's own surface. Brighter where the rim faces the
  // sun, which is what produces the crescent of light along the day-side edge.
  vec3 viewDir = normalize(uCameraPos - vPosW);
  float rim = 1.0 - clamp(dot(n, viewDir), 0.0, 1.0);
  float limb = pow(rim, 4.0) * uAtmoStrength;
  color += uAtmoColor * limb * (0.25 + 0.75 * day);

  gl_FragColor = vec4(color * uFade, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`,k=new t,A=new Map,j=[];function M(){return Promise.all(j).then(()=>void 0)}function N(e,t){let r=`/kethra-adventure/textures/planets/${e}`,i=A.get(r);if(!i){let e;j.push(new Promise(t=>e=t)),i=k.load(r,()=>e(),void 0,()=>e()),i.colorSpace=t?p:``,i.wrapS=v,i.wrapT=n,i.anisotropy=8,A.set(r,i)}return i}function P(e,t,n){let r=new _(e,t,n,1),i=r.attributes.position,a=r.attributes.uv,o=new l;for(let n=0;n<i.count;n++)o.fromBufferAttribute(i,n),a.setXY(n,(o.length()-e)/(t-e),.5);return a.needsUpdate=!0,r}var F={kethra:.55,isilthe:.35};function I(t,n,r,i){let a=new o;a.position.copy(n);let s=r.clone().sub(n).normalize(),c=new e(t.color).lerp(new e(12573183),.5),l=F[t.id]??0,u={uDayMap:{value:N(`${t.id}_day.jpg`,!0)},uNightMap:{value:N(`${t.id}_night.jpg`,!0)},uCloudMap:{value:N(`clouds.jpg`,!1)},uSunDir:{value:s},uCameraPos:{value:i.position.clone()},uAtmoColor:{value:c},uCloudAmount:{value:l},uCloudOffset:{value:0},uAtmoStrength:{value:l>0?1.5:.9},uFade:{value:1}},f=new g(new d(t.radius,48,32),new w({vertexShader:D,fragmentShader:O,uniforms:u}));a.add(f);let p=null;return t.hasRing&&(p=new g(P(t.radius*1.4,t.radius*2.3,96),new b({map:N(`${t.id}_ring.png`,!0),transparent:!0,side:2,depthWrite:!1})),p.rotation.x=Math.PI/2-.34,p.rotation.y=.2,a.add(p)),{group:a,update(e){u.uCameraPos.value.copy(i.position),s.copy(r).sub(a.position).normalize(),u.uCloudOffset.value=e*.004},setFade(e){u.uFade.value=e,p&&(p.material.opacity=e)}}}var L=`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;async function R(e,t,n,r={},i={}){let a=new w({vertexShader:L,fragmentShader:n,uniforms:r,depthTest:!1,depthWrite:!1}),o=new g(new h(2,2),a);o.frustumCulled=!1;let s=new S;s.add(o);let c=new u,l=i.strips??1,d=t.texture.generateMipmaps;try{let n=e.getRenderTarget();e.setRenderTarget(t);let r=e.compileAsync(s,c);e.setRenderTarget(n),await r;let a=t.height;for(let n=0;n<l;n++){n>0&&await i.pace?.();let r=Math.floor(n*a/l),o=Math.floor((n+1)*a/l);t.scissor.set(0,r,t.width,o-r),t.scissorTest=l>1,t.texture.generateMipmaps=d&&n===l-1;let u=e.getRenderTarget(),f=e.autoClear;e.autoClear=!1,e.setRenderTarget(t),e.render(s,c),e.setRenderTarget(u),e.autoClear=f}}finally{t.scissorTest=!1,t.texture.generateMipmaps=d,o.geometry.dispose(),a.dispose()}}var z=`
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
`;async function B(e,t,n=512){let r=new i(n,n,{type:s,wrapS:v,wrapT:v,minFilter:y,magFilter:a,generateMipmaps:!0,depthBuffer:!1,anisotropy:4});return r.texture.name=`title-detail-noise`,await R(e,r,z,{uLoop:{value:8}},{strips:2,pace:t}),r}var V=new c(1.35,.95),H=`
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
`,U=`
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`,W=`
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
`,G=`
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
`,K=`
  precision highp float;
  varying vec3 vColor;
  varying float vSize;
  void main() {
    float r = length(gl_PointCoord - 0.5) * (vSize + 2.0);
    float core = exp(-r * r / max(0.35, vSize * 0.18));
    float halo = exp(-r / max(0.8, vSize * 0.55)) * 0.12;
    gl_FragColor = vec4(vColor * (core + halo), 1.0);
  }
`,q=`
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
`;function J(e,t){return t.set(e.x/-e.z,e.y/-e.z)}async function Y(t,n,r,u){let p=new o;p.name=`title-sky`;let h=new i(1280,900,{type:s,depthBuffer:!1,generateMipmaps:!1,minFilter:a,magFilter:a});h.texture.name=`title-sky-card`,await R(t,h,H,{uHalf:{value:V},uFrom:{value:r.from},uTo:{value:r.to},uCore:{value:r.core},uLoop:{value:6}},{strips:6,pace:u.pace});let _={value:0},v=new g(new d(10,48,24),new w({uniforms:{uCard:{value:h.texture},uDetail:{value:await n},uHalf:{value:V},uBright:_},vertexShader:U,fragmentShader:W,side:1,depthWrite:!1,depthTest:!1}));v.renderOrder=-1e3,v.frustumCulled=!1,p.add(v);let y=T(u.seed??464670),b=Math.cos(f.degToRad(72)),S=r.to.clone().sub(r.from),D=S.length(),O=S.clone().divideScalar(D),k=new c,A=e=>(J(e,k).sub(r.from),Math.abs(k.x*-O.y+k.y*O.x)),j=e=>{let t=-(b+y()*(1-b)),n=y()*Math.PI*2,r=Math.sqrt(1-t*t);return e.set(Math.cos(n)*r,Math.sin(n)*r,t)},M={value:1},N={value:0},P=(t,n,r)=>{let i=new Float32Array(t*3),a=new Float32Array(t*3),o=new Float32Array(t),s=new l,c=new e;for(let e=0;e<t;e++)o[e]=n(e,s,c),i[e*3]=s.x*9,i[e*3+1]=s.y*9,i[e*3+2]=s.z*9,a[e*3]=c.r,a[e*3+1]=c.g,a[e*3+2]=c.b;let u=new C;u.setAttribute(`position`,new m(i,3)),u.setAttribute(`aColor`,new m(a,3)),u.setAttribute(`aSize`,new m(o,1));let d=new x(u,new w({uniforms:{uPixelRatio:M,uBright:N},vertexShader:G,fragmentShader:r,blending:2,depthWrite:!1,depthTest:!1}));return d.renderOrder=-999,d.frustumCulled=!1,d.onBeforeRender=e=>{M.value=e.getPixelRatio()},d},F=()=>{let e=y();return e<.12?3300+y()*1200:e>.86?9e3+y()*6e3:5400+y()*2600};p.add(P(u.stars,(e,t,n)=>{for(let e=0;e<10;e++){j(t);let e=A(t);if(y()<.22+.78*Math.exp(-(e*e)/.05))break}let r=y()**3;return E(F(),n).multiplyScalar(.05+r*.5),.7+r*.9},K));let I=Math.round(u.stars*.07);return p.add(P(I,(e,t,n)=>{j(t);let r=y()**4;return E(F(),n).multiplyScalar(.5+r*1.8),1.5+r*1.9},K)),p.add(P(18,(e,t,n)=>{for(let e=0;e<30&&(j(t),J(t,k),!(k.x>-.15||k.y<-.05));e++);return E(y()<.6?9e3+y()*7e3:5600+y()*1500,n).multiplyScalar(1.1+y()*1.2),16+y()*12},q)),{group:p,update(e){e.getWorldPosition(p.position)},setReveal(e,t){N.value=e,_.value=t},dispose(){h.dispose(),p.traverse(e=>{let t=e;t.geometry&&t.geometry.dispose(),t.material&&t.material.dispose()})}}}var X=()=>new h(2,2),Z=`
  uniform vec2 uCenter;
  uniform float uAspect;
  uniform float uSize;
  uniform float uDepth;
  varying vec2 vP;
  void main() {
    vP = position.xy;
    gl_Position = vec4(uCenter + position.xy * vec2(uSize / uAspect, uSize), uDepth, 1.0);
  }
`,Q=`
  precision highp float;
  uniform float uIntensity;
  varying vec2 vP;
  void main() {
    float r = length(vP);
    float k = exp(-r * r * 2200.0) * 7.0 + exp(-r * 70.0) * 1.3 + exp(-r * 14.0) * 0.28;
    k *= smoothstep(1.0, 0.6, r);
    gl_FragColor = vec4(vec3(1.0, 0.93, 0.82) * k * uIntensity, 1.0);
  }
`,$=`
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
`,ee=`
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
`,te=`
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
`,ne=`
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
`,re=`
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
`,ie=`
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
`,ae=`
  precision highp float;
  uniform float uIntensity;
  varying float vAlpha;
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0;
    float k = exp(-r * r * 4.0) * smoothstep(1.0, 0.7, r);
    gl_FragColor = vec4(vec3(0.62, 0.78, 0.92) * k * vAlpha * uIntensity, 1.0);
  }
`,oe=`
  precision highp float;
  uniform float uOpacity;
  void main() {
    gl_FragColor = vec4(0.0, 0.0, 0.0, uOpacity);
  }
`;function se(e){let t=new o;t.name=`title-sky-fx`;let n={value:16/9},i=new c,a={value:i},s={value:0},u={value:0},d={value:.9999},f=new w({vertexShader:Z,fragmentShader:Q,uniforms:{uCenter:a,uAspect:n,uSize:{value:.5},uDepth:d,uIntensity:s},transparent:!0,depthWrite:!1,blending:2}),p=new g(X(),f);p.frustumCulled=!1,p.renderOrder=20,t.add(p);let h=new w({vertexShader:Z,fragmentShader:$,uniforms:{uCenter:a,uAspect:n,uSize:{value:.95},uDepth:{value:0},uIntensity:s,uTime:u},transparent:!0,depthWrite:!1,depthTest:!1,blending:2}),_=new g(X(),h);_.frustumCulled=!1,_.renderOrder=900,t.add(_);let v=[[.22,.035,[.25,.55,.6]],[.42,.06,[.5,.42,.25]],[.62,.022,[.3,.6,.9]]],y=[],b=[],S=[],E=[],D=[],O=[];v.forEach(([e,t,n],r)=>{for(let[r,i]of[[-1,-1],[1,-1],[1,1],[-1,1]])y.push(0,0,0),b.push(r,i),S.push(e),E.push(t),D.push(...n);O.push(r*4,r*4+1,r*4+2,r*4,r*4+2,r*4+3)});let k=new C;k.setAttribute(`position`,new r(y,3)),k.setAttribute(`aCorner`,new r(b,2)),k.setAttribute(`aAlong`,new r(S,1)),k.setAttribute(`aSize`,new r(E,1)),k.setAttribute(`aTint`,new r(D,3)),k.setIndex(O);let A={value:0},j=new g(k,new w({vertexShader:ee,fragmentShader:te,uniforms:{uSun:a,uAspect:n,uIntensity:A},transparent:!0,depthWrite:!1,depthTest:!1,blending:2}));j.frustumCulled=!1,j.renderOrder=901,t.add(j);let M={uHead:{value:new c},uDir:{value:new c(-.8,-.6)},uLength:{value:.22},uWidth:{value:e.meteors.width},uAspect:n,uIntensity:{value:0}},N=new g(X(),new w({vertexShader:ne,fragmentShader:re,uniforms:M,depthWrite:!1,blending:2}));N.frustumCulled=!1,N.renderOrder=-998,N.visible=!1,t.add(N);let P=T(255968),F=!0,I=e.meteors,L=I.first,R=-1,z=new c,B=new Float32Array(e.dust.count*3),V=new Float32Array(e.dust.count);for(let t=0;t<e.dust.count;t++)B[t*3]=e.dust.boxMin.x+P()*e.dust.boxSize.x,B[t*3+1]=e.dust.boxMin.y+P()*e.dust.boxSize.y,B[t*3+2]=e.dust.boxMin.z+P()*e.dust.boxSize.z,V[t]=P();let H=new C;H.setAttribute(`position`,new m(B,3)),H.setAttribute(`aSeed`,new m(V,1));let U={value:0},W={value:1},G=new x(H,new w({vertexShader:ie,fragmentShader:ae,uniforms:{uTime:u,uStream:{value:e.dust.stream},uBoxMin:{value:e.dust.boxMin},uBoxSize:{value:e.dust.boxSize},uPixelRatio:W,uIntensity:U},transparent:!0,depthWrite:!1,blending:2}));G.frustumCulled=!1,G.renderOrder=10,G.onBeforeRender=e=>{W.value=e.getPixelRatio()},t.add(G);let K={value:0},q=new g(X(),new w({vertexShader:`void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`,fragmentShader:oe,uniforms:{uOpacity:K},transparent:!0,depthWrite:!1,depthTest:!1}));q.frustumCulled=!1,q.renderOrder=1e4,q.visible=!1,t.add(q);let J=new l,Y=new l;return{group:t,update(t,r,a){if(u.value=a,n.value=t.aspect,J.copy(e.sunDir).multiplyScalar(e.coreDistance).add(t.position),Y.copy(J).project(t),i.set(Y.x,Y.y),d.value=Math.min(Y.z,.99999),R>=0){R+=r;let e=R/I.seconds;e>=1?(R=-1,N.visible=!1,L=I.every[0]+P()*(I.every[1]-I.every[0])):(M.uHead.value.copy(M.uDir.value).multiplyScalar(e*I.travel).add(z),M.uIntensity.value=Math.sin(Math.PI*e)*I.brightness)}else if(F&&(L-=r)<=0){let[e,t,r,i]=I.area;z.set((e+P()*(r-e))*n.value,t+P()*(i-t));let a=I.heading[0]+P()*(I.heading[1]-I.heading[0]);M.uDir.value.set(Math.cos(a),Math.sin(a)),M.uLength.value=I.length[0]+P()*(I.length[1]-I.length[0]),R=0,N.visible=!0}},setGlare(e){s.value=e,A.value=e*.05,p.visible=_.visible=j.visible=e>0},setDust(e){U.value=e},setVeil(e){K.value=e,q.visible=e>0},setMeteors(e){F=e},dispose(){t.traverse(e=>{let t=e;t.geometry&&t.geometry.dispose(),t.material&&t.material.dispose()})}}}export{I as a,R as i,Y as n,N as o,B as r,M as s,se as t};