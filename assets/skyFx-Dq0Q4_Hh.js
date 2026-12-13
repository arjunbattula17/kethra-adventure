import{Bt as e,Ct as t,D as n,Et as r,I as i,It as a,Lt as o,Rt as s,X as c,b as l,ft as u,it as d,mt as f,tt as p,x as m,z as h}from"./three-BNW45Bof.js";import{i as g,t as _}from"./spaceSky-uf3nWUWY.js";import{n as v}from"./bake-f_T7q6kl.js";var y=new o(1.35,.95),ee=`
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
`,b=`
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`,x=`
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
`,S=`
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
`,C=`
  precision highp float;
  varying vec3 vColor;
  varying float vSize;
  void main() {
    float r = length(gl_PointCoord - 0.5) * (vSize + 2.0);
    float core = exp(-r * r / max(0.35, vSize * 0.18));
    float halo = exp(-r / max(0.8, vSize * 0.55)) * 0.12;
    gl_FragColor = vec4(vColor * (core + halo), 1.0);
  }
`,w=`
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
`;function T(e,t){return t.set(e.x/-e.z,e.y/-e.z)}async function E(i,u,E,D){let O=new h;O.name=`title-sky`;let k=new e(1280,900,{type:a,depthBuffer:!1,generateMipmaps:!1,minFilter:c,magFilter:c});k.texture.name=`title-sky-card`,await v(i,k,ee,{uHalf:{value:y},uFrom:{value:E.from},uTo:{value:E.to},uCore:{value:E.core},uLoop:{value:6}},{strips:6,pace:D.pace});let A={value:0},j=new d(new r(10,48,24),new t({uniforms:{uCard:{value:k.texture},uDetail:{value:await u},uHalf:{value:y},uBright:A},vertexShader:b,fragmentShader:x,side:1,depthWrite:!1,depthTest:!1}));j.renderOrder=-1e3,j.frustumCulled=!1,O.add(j);let M=g(D.seed??464670),N=Math.cos(p.degToRad(72)),P=E.to.clone().sub(E.from),te=P.length(),F=P.clone().divideScalar(te),I=new o,L=e=>(T(e,I).sub(E.from),Math.abs(I.x*-F.y+I.y*F.x)),R=e=>{let t=-(N+M()*(1-N)),n=M()*Math.PI*2,r=Math.sqrt(1-t*t);return e.set(Math.cos(n)*r,Math.sin(n)*r,t)},z={value:1},B={value:0},V=(e,r,i)=>{let a=new Float32Array(e*3),o=new Float32Array(e*3),c=new Float32Array(e),u=new s,d=new n;for(let t=0;t<e;t++)c[t]=r(t,u,d),a[t*3]=u.x*9,a[t*3+1]=u.y*9,a[t*3+2]=u.z*9,o[t*3]=d.r,o[t*3+1]=d.g,o[t*3+2]=d.b;let p=new m;p.setAttribute(`position`,new l(a,3)),p.setAttribute(`aColor`,new l(o,3)),p.setAttribute(`aSize`,new l(c,1));let h=new f(p,new t({uniforms:{uPixelRatio:z,uBright:B},vertexShader:S,fragmentShader:i,blending:2,depthWrite:!1,depthTest:!1}));return h.renderOrder=-999,h.frustumCulled=!1,h.onBeforeRender=e=>{z.value=e.getPixelRatio()},h},H=()=>{let e=M();return e<.12?3300+M()*1200:e>.86?9e3+M()*6e3:5400+M()*2600};O.add(V(D.stars,(e,t,n)=>{for(let e=0;e<10;e++){R(t);let e=L(t);if(M()<.22+.78*Math.exp(-(e*e)/.05))break}let r=M()**3;return _(H(),n).multiplyScalar(.05+r*.5),.7+r*.9},C));let U=Math.round(D.stars*.07);return O.add(V(U,(e,t,n)=>{R(t);let r=M()**4;return _(H(),n).multiplyScalar(.5+r*1.8),1.5+r*1.9},C)),O.add(V(18,(e,t,n)=>{for(let e=0;e<30&&(R(t),T(t,I),!(I.x>-.15||I.y<-.05));e++);return _(M()<.6?9e3+M()*7e3:5600+M()*1500,n).multiplyScalar(1.1+M()*1.2),16+M()*12},w)),{group:O,update(e){e.getWorldPosition(O.position)},setReveal(e,t){B.value=e,A.value=t},dispose(){k.dispose(),O.traverse(e=>{let t=e;t.geometry&&t.geometry.dispose(),t.material&&t.material.dispose()})}}}var D=()=>new u(2,2),O=`
  uniform vec2 uCenter;
  uniform float uAspect;
  uniform float uSize;
  uniform float uDepth;
  varying vec2 vP;
  void main() {
    vP = position.xy;
    gl_Position = vec4(uCenter + position.xy * vec2(uSize / uAspect, uSize), uDepth, 1.0);
  }
`,k=`
  precision highp float;
  uniform float uIntensity;
  varying vec2 vP;
  void main() {
    float r = length(vP);
    float k = exp(-r * r * 2200.0) * 7.0 + exp(-r * 70.0) * 1.3 + exp(-r * 14.0) * 0.28;
    k *= smoothstep(1.0, 0.6, r);
    gl_FragColor = vec4(vec3(1.0, 0.93, 0.82) * k * uIntensity, 1.0);
  }
`,A=`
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
`,j=`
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
`,M=`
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
`,N=`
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
`,P=`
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
`,te=`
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
`,F=`
  precision highp float;
  uniform float uIntensity;
  varying float vAlpha;
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0;
    float k = exp(-r * r * 4.0) * smoothstep(1.0, 0.7, r);
    gl_FragColor = vec4(vec3(0.62, 0.78, 0.92) * k * vAlpha * uIntensity, 1.0);
  }
`,I=`
  precision highp float;
  uniform float uOpacity;
  void main() {
    gl_FragColor = vec4(0.0, 0.0, 0.0, uOpacity);
  }
`;function L(e){let n=new h;n.name=`title-sky-fx`;let r={value:16/9},a=new o,c={value:a},u={value:0},p={value:0},_={value:.9999},v=new t({vertexShader:O,fragmentShader:k,uniforms:{uCenter:c,uAspect:r,uSize:{value:.5},uDepth:_,uIntensity:u},transparent:!0,depthWrite:!1,blending:2}),y=new d(D(),v);y.frustumCulled=!1,y.renderOrder=20,n.add(y);let ee=new t({vertexShader:O,fragmentShader:A,uniforms:{uCenter:c,uAspect:r,uSize:{value:.95},uDepth:{value:0},uIntensity:u,uTime:p},transparent:!0,depthWrite:!1,depthTest:!1,blending:2}),b=new d(D(),ee);b.frustumCulled=!1,b.renderOrder=900,n.add(b);let x=[[.22,.035,[.25,.55,.6]],[.42,.06,[.5,.42,.25]],[.62,.022,[.3,.6,.9]]],S=[],C=[],w=[],T=[],E=[],L=[];x.forEach(([e,t,n],r)=>{for(let[r,i]of[[-1,-1],[1,-1],[1,1],[-1,1]])S.push(0,0,0),C.push(r,i),w.push(e),T.push(t),E.push(...n);L.push(r*4,r*4+1,r*4+2,r*4,r*4+2,r*4+3)});let R=new m;R.setAttribute(`position`,new i(S,3)),R.setAttribute(`aCorner`,new i(C,2)),R.setAttribute(`aAlong`,new i(w,1)),R.setAttribute(`aSize`,new i(T,1)),R.setAttribute(`aTint`,new i(E,3)),R.setIndex(L);let z={value:0},B=new d(R,new t({vertexShader:j,fragmentShader:M,uniforms:{uSun:c,uAspect:r,uIntensity:z},transparent:!0,depthWrite:!1,depthTest:!1,blending:2}));B.frustumCulled=!1,B.renderOrder=901,n.add(B);let V={uHead:{value:new o},uDir:{value:new o(-.8,-.6)},uLength:{value:.22},uWidth:{value:e.meteors.width},uAspect:r,uIntensity:{value:0}},H=new d(D(),new t({vertexShader:N,fragmentShader:P,uniforms:V,depthWrite:!1,blending:2}));H.frustumCulled=!1,H.renderOrder=-998,H.visible=!1,n.add(H);let U=g(255968),W=!0,G=e.meteors,K=G.first,q=-1,J=new o,Y=new Float32Array(e.dust.count*3),ne=new Float32Array(e.dust.count);for(let t=0;t<e.dust.count;t++)Y[t*3]=e.dust.boxMin.x+U()*e.dust.boxSize.x,Y[t*3+1]=e.dust.boxMin.y+U()*e.dust.boxSize.y,Y[t*3+2]=e.dust.boxMin.z+U()*e.dust.boxSize.z,ne[t]=U();let X=new m;X.setAttribute(`position`,new l(Y,3)),X.setAttribute(`aSeed`,new l(ne,1));let re={value:0},ie={value:1},Z=new f(X,new t({vertexShader:te,fragmentShader:F,uniforms:{uTime:p,uStream:{value:e.dust.stream},uBoxMin:{value:e.dust.boxMin},uBoxSize:{value:e.dust.boxSize},uPixelRatio:ie,uIntensity:re},transparent:!0,depthWrite:!1,blending:2}));Z.frustumCulled=!1,Z.renderOrder=10,Z.onBeforeRender=e=>{ie.value=e.getPixelRatio()},n.add(Z);let ae={value:0},Q=new d(D(),new t({vertexShader:`void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`,fragmentShader:I,uniforms:{uOpacity:ae},transparent:!0,depthWrite:!1,depthTest:!1}));Q.frustumCulled=!1,Q.renderOrder=1e4,Q.visible=!1,n.add(Q);let oe=new s,$=new s;return{group:n,update(t,n,i){if(p.value=i,r.value=t.aspect,oe.copy(e.sunDir).multiplyScalar(e.coreDistance).add(t.position),$.copy(oe).project(t),a.set($.x,$.y),_.value=Math.min($.z,.99999),q>=0){q+=n;let e=q/G.seconds;e>=1?(q=-1,H.visible=!1,K=G.every[0]+U()*(G.every[1]-G.every[0])):(V.uHead.value.copy(V.uDir.value).multiplyScalar(e*G.travel).add(J),V.uIntensity.value=Math.sin(Math.PI*e)*G.brightness)}else if(W&&(K-=n)<=0){let[e,t,n,i]=G.area;J.set((e+U()*(n-e))*r.value,t+U()*(i-t));let a=G.heading[0]+U()*(G.heading[1]-G.heading[0]);V.uDir.value.set(Math.cos(a),Math.sin(a)),V.uLength.value=G.length[0]+U()*(G.length[1]-G.length[0]),q=0,H.visible=!0}},setGlare(e){u.value=e,z.value=e*.05,y.visible=b.visible=B.visible=e>0},setDust(e){re.value=e},setVeil(e){ae.value=e,Q.visible=e>0},setMeteors(e){W=e},dispose(){n.traverse(e=>{let t=e;t.geometry&&t.geometry.dispose(),t.material&&t.material.dispose()})}}}export{E as n,L as t};