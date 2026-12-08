import{D as e,Ft as t,It as n,L as r,Nt as i,R as a,Rt as o,b as s,d as c,ft as l,k as u,nt as d,u as f,wt as p,x as m,xt as h,yt as g}from"./three-DCzpEZDV.js";function _(e,t,n=performance.now()){try{performance.measure(e,{start:t,end:n})}catch{}}function v(e){try{performance.mark(e)}catch{}}function y(e,t){let n=performance.now();try{return t()}finally{_(e,n)}}async function b(e,t){let n=performance.now();try{return await t()}finally{_(e,n)}}function x(e,t,n,r){let i=(e,t)=>e+(t-e)*n;return r.exposure=i(e.exposure,t.exposure),r.knee=i(e.knee,t.knee),r.shoulder=i(e.shoulder,t.shoulder),r.gamma=i(e.gamma,t.gamma),r.toe=i(e.toe,t.toe),r.cool=[i(e.cool[0],t.cool[0]),i(e.cool[1],t.cool[1]),i(e.cool[2],t.cool[2])],r.warm=[i(e.warm[0],t.warm[0]),i(e.warm[1],t.warm[1]),i(e.warm[2],t.warm[2])],r.vignette=i(e.vignette,t.vignette),r}var S={interior:{exposure:.85,knee:.48,shoulder:1.15,gamma:1.15,toe:.035,cool:[.92,.96,1.05],warm:[1.06,1,.9],vignette:.85},space:{exposure:1,knee:.6,shoulder:.9,gamma:1,toe:0,cool:[.95,.98,1.04],warm:[1.04,1,.94],vignette:.8},title:{exposure:1,knee:.62,shoulder:.9,gamma:1.02,toe:0,cool:[.93,.98,1.07],warm:[1.05,1,.93],vignette:.74},kethra:{exposure:.95,knee:.5,shoulder:1,gamma:1.08,toe:.01,cool:[.9,1,1.02],warm:[1.03,1,.93],vignette:.82},vessek:{exposure:.9,knee:.5,shoulder:1.1,gamma:1.1,toe:.015,cool:[.9,.97,1.06],warm:[1.07,1,.88],vignette:.84}},C=`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`,w={uniforms:{tDiffuse:{value:null},uTexel:{value:new t},uThreshold:{value:1}},vertexShader:C,fragmentShader:`
    uniform sampler2D tDiffuse;
    uniform vec2 uTexel;
    uniform float uThreshold;
    varying vec2 vUv;
    vec3 bright(vec3 c) {
      float l = max(c.r, max(c.g, c.b));
      // Soft knee from 0.7x to 1.3x the threshold, so the glow edge doesn't pop.
      float k = clamp((l - uThreshold * 0.7) / (uThreshold * 0.6), 0.0, 1.0);
      return c * k * k;
    }
    void main() {
      vec3 c = bright(texture2D(tDiffuse, vUv + uTexel * vec2(-1.0, -1.0)).rgb)
             + bright(texture2D(tDiffuse, vUv + uTexel * vec2( 1.0, -1.0)).rgb)
             + bright(texture2D(tDiffuse, vUv + uTexel * vec2(-1.0,  1.0)).rgb)
             + bright(texture2D(tDiffuse, vUv + uTexel * vec2( 1.0,  1.0)).rgb);
      gl_FragColor = vec4(c * 0.25, 1.0);
    }
  `},T={uniforms:{tDiffuse:{value:null},uDir:{value:new t}},vertexShader:C,fragmentShader:`
    uniform sampler2D tDiffuse;
    uniform vec2 uDir;
    varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb * 0.2270270270;
      c += texture2D(tDiffuse, vUv + uDir * 1.3846153846).rgb * 0.3162162162;
      c += texture2D(tDiffuse, vUv - uDir * 1.3846153846).rgb * 0.3162162162;
      c += texture2D(tDiffuse, vUv + uDir * 3.2307692308).rgb * 0.0702702703;
      c += texture2D(tDiffuse, vUv - uDir * 3.2307692308).rgb * 0.0702702703;
      gl_FragColor = vec4(c, 1.0);
    }
  `},E={uniforms:{tDiffuse:{value:null},tGlow:{value:null},uGlow:{value:0},uExposure:{value:1},uKnee:{value:.5},uShoulder:{value:1},uGamma:{value:1},uToe:{value:0},uCool:{value:new n(1,1,1)},uWarm:{value:new n(1,1,1)},uVignette:{value:1}},vertexShader:C,fragmentShader:`
    uniform sampler2D tDiffuse;
    uniform sampler2D tGlow;
    uniform float uGlow;
    uniform float uExposure;
    uniform float uKnee;
    uniform float uShoulder;
    uniform float uGamma;
    uniform float uToe;
    uniform vec3 uCool;
    uniform vec3 uWarm;
    uniform float uVignette;
    varying vec2 vUv;
    void main() {
      vec4 color = texture2D(tDiffuse, vUv);
      vec3 c = color.rgb + texture2D(tGlow, vUv).rgb * uGlow;
      c *= uExposure;
      // Highlight shoulder: a soft knee above uKnee, so hot sources settle below the tone curve's
      // plateau instead of riding it.
      float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
      if (luma > uKnee) {
        float excess = luma - uKnee;
        float compressed = uKnee + excess / (1.0 + excess * uShoulder);
        c *= compressed / max(luma, 1e-4);
      }
      c = pow(max(c, 0.0), vec3(uGamma));
      // Shadow toe: lifts only crushed pixels, and only where the profile asks for it.
      c += uToe * (1.0 - smoothstep(0.0, 0.04, luma));
      float luma2 = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c *= mix(uCool, uWarm, smoothstep(0.15, 0.85, luma2));
      vec2 centered = vUv - 0.5;
      float vig = 1.0 - smoothstep(0.35, 0.85, length(centered) * 1.15);
      c *= mix(uVignette, 1.0, vig);
      gl_FragColor = vec4(max(c, 0.0), color.a);
    }
  `},D=class extends c{glowEnabled=!1;glowStrength=.9;quad=new f;threshold=new h({...w,uniforms:i.clone(w.uniforms),depthTest:!1,depthWrite:!1});blur=new h({...T,uniforms:i.clone(T.uniforms),depthTest:!1,depthWrite:!1});grade=new h({...E,uniforms:i.clone(E.uniforms),depthTest:!1,depthWrite:!1});rtA;rtB;black=new u(new Uint8Array([0,0,0,255]),1,1);constructor(){super();let e={type:a,depthBuffer:!1};this.rtA=new o(1,1,e),this.rtB=new o(1,1,e),this.black.needsUpdate=!0,this.setGrade(S.interior)}setGrade(e){let t=this.grade.uniforms;t.uExposure.value=e.exposure,t.uKnee.value=e.knee,t.uShoulder.value=e.shoulder,t.uGamma.value=e.gamma,t.uToe.value=e.toe,t.uCool.value.set(...e.cool),t.uWarm.value.set(...e.warm),t.uVignette.value=e.vignette}setSize(e,t){let n=Math.max(1,Math.round(e/4)),r=Math.max(1,Math.round(t/4));this.rtA.setSize(n,r),this.rtB.setSize(n,r),this.threshold.uniforms.uTexel.value.set(1/e,1/t)}render(e,t,n){this.glowEnabled&&(this.threshold.uniforms.tDiffuse.value=n.texture,this.quad.material=this.threshold,e.setRenderTarget(this.rtA),this.quad.render(e),this.quad.material=this.blur,this.blur.uniforms.tDiffuse.value=this.rtA.texture,this.blur.uniforms.uDir.value.set(1/this.rtA.width,0),e.setRenderTarget(this.rtB),this.quad.render(e),this.blur.uniforms.tDiffuse.value=this.rtB.texture,this.blur.uniforms.uDir.value.set(0,1/this.rtA.height),e.setRenderTarget(this.rtA),this.quad.render(e)),this.grade.uniforms.tDiffuse.value=n.texture,this.grade.uniforms.tGlow.value=this.glowEnabled?this.rtA.texture:this.black,this.grade.uniforms.uGlow.value=this.glowEnabled?this.glowStrength:0,this.quad.material=this.grade,e.setRenderTarget(this.renderToScreen?null:t),this.quad.render(e)}dispose(){this.rtA.dispose(),this.rtB.dispose(),this.threshold.dispose(),this.blur.dispose(),this.grade.dispose(),this.black.dispose(),this.quad.dispose()}};function O(e){let t=e>>>0;return()=>{t=t+1831565813>>>0;let e=Math.imul(t^t>>>15,1|t);return e=e+Math.imul(e^e>>>7,61|e)^e,((e^e>>>14)>>>0)/4294967296}}function k(e){let t=2166136261;for(let n=0;n<e.length;n++)t=Math.imul(t^e.charCodeAt(n),16777619);return t>>>0}function A(e,t){let n=e/100,r,i,a;return n<=66?(r=255,i=99.4708025861*Math.log(n)-161.1195681661,a=n<=19?0:138.5177312231*Math.log(n-10)-305.0447927307):(r=329.698727446*(n-60)**-.1332047592,i=288.1221695283*(n-60)**-.0755148492,a=255),t.setRGB(Math.min(255,Math.max(0,r))/255,Math.min(255,Math.max(0,i))/255,Math.min(255,Math.max(0,a))/255,g),t}var j=new n(.28,.93,-.24).normalize(),M=`
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`,N=`
  precision highp float;
  uniform vec3 uVoid;
  uniform vec3 uBand;
  uniform vec3 uPole;
  uniform float uBrightness;
  varying vec3 vDir;
  float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
  float noise(vec3 p) {
    vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  void main() {
    vec3 d = normalize(vDir);
    float lat = dot(d, uPole);
    // Two octaves of noise give the band an uneven edge.
    float n = noise(d * 3.1) * 0.6 + noise(d * 7.3) * 0.4;
    float band = exp(-lat * lat / (0.05 + 0.03 * n)) * (0.55 + 0.45 * n);
    vec3 col = uVoid + uBand * band;
    col *= uBrightness;
    // Dither: a dark gradient bands visibly in 8 bits without it.
    col += (hash(vec3(gl_FragCoord.xy, 1.0)) - 0.5) / 255.0 * 0.6;
    gl_FragColor = vec4(col, 1.0);
  }
`,P=`
  attribute float aSize;
  attribute vec3 aColor;
  uniform float uPixelRatio;
  uniform float uBrightness;
  varying vec3 vColor;
  varying float vSize;
  void main() {
    vColor = aColor * uBrightness;
    vSize = aSize * uPixelRatio;
    gl_PointSize = vSize + 2.0;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`,F=`
  precision highp float;
  varying vec3 vColor;
  varying float vSize;
  void main() {
    // A sharp core with a thin halo, sized in real pixels so a star stays a point at any resolution.
    float r = length(gl_PointCoord - 0.5) * (vSize + 2.0);
    float core = exp(-r * r / max(0.35, vSize * 0.18));
    float halo = exp(-r / max(0.8, vSize * 0.55)) * 0.12;
    gl_FragColor = vec4(vColor * (core + halo), 1.0);
  }
`;function I(t={}){let i=O(t.seed??24229),a=t.stars??3e3,o=new r;o.name=`space-sky`;let c={value:1},u=new d(new p(10,32,16),new h({uniforms:{uVoid:{value:new e(460810)},uBand:{value:new e(724244)},uPole:{value:j},uBrightness:c},vertexShader:M,fragmentShader:N,side:1,depthWrite:!1,depthTest:!1}));u.renderOrder=-1e3,u.frustumCulled=!1,o.add(u);let f=new Float32Array(a*3),g=new Float32Array(a*3),_=new Float32Array(a),v=new n,y=new e;for(let e=0;e<a;e++){let t=i()**7;for(let e=0;e<12;e++){v.set(i()*2-1,i()*2-1,i()*2-1);let e=v.length();if(e<.001||e>1)continue;v.divideScalar(e);let n=v.dot(j),r=t>.05?1:.3+.7*Math.exp(-(n*n)/.04);if(i()<r)break}f[e*3]=v.x*9,f[e*3+1]=v.y*9,f[e*3+2]=v.z*9;let n=i();A(n<.12?3200+i()*1200:n>.88?9e3+i()*5e3:5200+i()*2600,y);let r=.1+t*2.4;g[e*3]=y.r*r,g[e*3+1]=y.g*r,g[e*3+2]=y.b*r,_[e]=.9+t*2.6}let b=new m;b.setAttribute(`position`,new s(f,3)),b.setAttribute(`aColor`,new s(g,3)),b.setAttribute(`aSize`,new s(_,1));let x={value:1},S=new l(b,new h({uniforms:{uPixelRatio:x,uBrightness:c},vertexShader:P,fragmentShader:F,blending:2,depthWrite:!1,depthTest:!1}));return S.renderOrder=-999,S.frustumCulled=!1,S.onBeforeRender=e=>{x.value=e.getPixelRatio()},o.add(S),{group:o,update(e){e.getWorldPosition(o.position)},setBrightness(e){c.value=e}}}export{S as a,v as c,b as d,O as i,_ as l,I as n,D as o,k as r,x as s,A as t,y as u};