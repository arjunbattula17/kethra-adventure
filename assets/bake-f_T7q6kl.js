import{Bt as e,Ct as t,D as n,E as r,Et as i,It as a,Rt as o,S as s,St as c,X as l,Z as u,at as d,bt as f,ft as p,it as m,jt as h,xt as g,yt as _,z as v}from"./three-BNW45Bof.js";var y=`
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
`,b=`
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
`,x=new h,S=new Map,C=[];function w(){return Promise.all(C).then(()=>void 0)}function T(e,t){let n=`/kethra-adventure/textures/planets/${e}`,i=S.get(n);if(!i){let e;C.push(new Promise(t=>e=t)),i=x.load(n,()=>e(),void 0,()=>e()),i.colorSpace=t?g:``,i.wrapS=_,i.wrapT=r,i.anisotropy=8,S.set(n,i)}return i}function E(e,t,n){let r=new f(e,t,n,1),i=r.attributes.position,a=r.attributes.uv,s=new o;for(let n=0;n<i.count;n++)s.fromBufferAttribute(i,n),a.setXY(n,(s.length()-e)/(t-e),.5);return a.needsUpdate=!0,r}var D={kethra:.55,isilthe:.35};function O(e,r,a,o,s){let c=new v;c.position.copy(r);let l=a.clone().sub(r).normalize(),u=new n(e.color).lerp(new n(12573183),.5),f=D[e.id]??0,p={uDayMap:{value:s?.day??T(`${e.id}_day.jpg`,!0)},uNightMap:{value:s?.night??T(`${e.id}_night.jpg`,!0)},uCloudMap:{value:T(`clouds.jpg`,!1)},uSunDir:{value:l},uCameraPos:{value:o.position.clone()},uAtmoColor:{value:u},uCloudAmount:{value:f},uCloudOffset:{value:0},uAtmoStrength:{value:f>0?1.5:.9},uFade:{value:1}},h=new m(new i(e.radius,48,32),new t({vertexShader:y,fragmentShader:b,uniforms:p}));c.add(h);let g=null;return e.hasRing&&(g=new m(E(e.radius*1.4,e.radius*2.3,96),new d({map:s?.ring??T(`${e.id}_ring.png`,!0),transparent:!0,side:2,depthWrite:!1})),g.rotation.x=Math.PI/2-.34,g.rotation.y=.2,c.add(g)),{group:c,update(e){p.uCameraPos.value.copy(o.position),l.copy(a).sub(c.position).normalize(),p.uCloudOffset.value=e*.004},setFade(e){p.uFade.value=e,g&&(g.material.opacity=e)}}}var k=`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;async function A(e,n,r,i={},a={}){let o=new t({vertexShader:k,fragmentShader:r,uniforms:i,depthTest:!1,depthWrite:!1}),l=new m(new p(2,2),o);l.frustumCulled=!1;let u=new c;u.add(l);let d=new s,f=a.strips??1,h=n.texture.generateMipmaps;try{let t=e.getRenderTarget();e.setRenderTarget(n);let r=e.compileAsync(u,d);e.setRenderTarget(t),await r;let i=n.height;for(let t=0;t<f;t++){t>0&&await a.pace?.();let r=Math.floor(t*i/f),o=Math.floor((t+1)*i/f);n.scissor.set(0,r,n.width,o-r),n.scissorTest=f>1,n.texture.generateMipmaps=h&&t===f-1;let s=e.getRenderTarget(),c=e.autoClear;e.autoClear=!1,e.setRenderTarget(n),e.render(u,d),e.setRenderTarget(s),e.autoClear=c}}finally{n.scissorTest=!1,n.texture.generateMipmaps=h,l.geometry.dispose(),o.dispose()}}var j=`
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
`;async function M(t,n,r=512){let i=new e(r,r,{type:a,wrapS:_,wrapT:_,minFilter:u,magFilter:l,generateMipmaps:!0,depthBuffer:!1,anisotropy:4});return i.texture.name=`title-detail-noise`,await A(t,i,j,{uLoop:{value:8}},{strips:2,pace:n}),i}export{w as a,T as i,A as n,O as r,M as t};