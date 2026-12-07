import{$ as e,C as t,D as n,F as r,Ft as i,It as a,K as o,L as s,Mt as c,Nt as l,Pt as u,Q as d,R as f,St as p,Z as m,_t as h,at as g,b as _,d as v,et as y,ft as b,ht as x,ot as S,q as C,u as w,ut as ee,v as te,vt as ne,x as re,yt as T}from"./three-qtn7xYAV.js";import{a as ie,c as ae,i as oe,l as se,s as ce}from"./spaceSky-FfvTuGE6.js";import{t as le}from"./motion-l9PFq9VL.js";import{_ as ue,a as E,i as D,l as de,n as fe,p as pe,r as me,u as he,y as ge}from"./boot-C03XAoKu.js";import{a as _e,i as ve,n as ye,o as be,r as xe,s as Se,t as Ce}from"./skyFx-l6ZV3nrz.js";var we=[{id:`kethra`,name:`Kethra`,tagline:`A Kindling grove asleep beneath a bioluminescent canopy.`,color:5214058,radius:5.2,orbitRadius:60,orbitAngle:.6,hasRing:!1,mapX:30,mapY:55},{id:`vessek`,name:`Vessek Anchorage`,tagline:`A shattered ring-station civilization clinging to the void.`,color:9075632,radius:4.2,orbitRadius:95,orbitAngle:2.1,hasRing:!0,mapX:55,mapY:30},{id:`orrun`,name:`Orrun's Reach`,tagline:`A storm-wracked desert world of buried machinery.`,color:11563071,radius:6,orbitRadius:130,orbitAngle:4,hasRing:!1,mapX:72,mapY:60},{id:`isilthe`,name:`Isilthe`,tagline:`An ocean moon where an ancient signal still sings.`,color:4161456,radius:4.8,orbitRadius:165,orbitAngle:5.3,hasRing:!0,mapX:48,mapY:78}],Te=`
  varying vec3 vNormalW;
  varying vec3 vPosW;
  varying vec2 vUv;
  void main() {
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vec4 world = modelMatrix * vec4(position, 1.0);
    vPosW = world.xyz;
    vUv = uv;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`,Ee=`
  precision highp float;
  uniform sampler2D uDay;
  uniform sampler2D uNight;
  uniform sampler2D uClouds;
  uniform sampler2D uDetail;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uCloudShift;
  uniform float uBumpScale;
  uniform float uNightGlow;
  uniform float uCloudHeight;
  uniform float uFade;
  varying vec3 vNormalW;
  varying vec3 vPosW;
  varying vec2 vUv;

  // Explicit gradients, wrapped in longitude: at the map's seam u jumps from 1 to 0 inside one pixel
  // quad, and the implicit derivative would pick the smallest mip there (a visible line).
  vec4 sampleWrapped(sampler2D map, vec2 uv, vec2 gx, vec2 gy) {
    return textureGrad(map, uv, gx, gy);
  }

  void main() {
    vec3 nGeo = normalize(vNormalW);
    vec3 V = normalize(cameraPosition - vPosW);
    vec2 uv = vUv;
    vec2 gx = dFdx(uv);
    vec2 gy = dFdy(uv);
    gx.x -= floor(gx.x + 0.5);
    gy.x -= floor(gy.x + 0.5);

    // Three scales of detail; 2:1 so a detail texel is square on the equirect.
    vec2 s1 = vec2(26.0, 13.0);
    vec2 s2 = s1 * 3.7;
    vec2 s3 = s1 * 12.3;
    vec4 d1 = sampleWrapped(uDetail, uv * s1, gx * s1, gy * s1);
    vec4 d2 = sampleWrapped(uDetail, uv * s2 + vec2(0.31, 0.17), gx * s2, gy * s2);
    vec4 d3 = sampleWrapped(uDetail, uv * s3 + vec2(0.63, 0.29), gx * s3, gy * s3);
    // The map is read through a slight warp from the detail, so its texel grid never shows as edges.
    vec3 base = sampleWrapped(uDay, uv + (d1.gb - 0.5) * 0.0028, gx, gy).rgb;

    // Elevation: the map's own brightness (its uplands are bright; sqrt-luminance has its median near
    // 0.3), read two mips softer through a stronger warp so its texel grid never shapes a coast, with
    // the detail sheet's relief at three scales on top: the coastlines and ridges are the noise's,
    // fractal and sharp from this close.
    vec3 broad = sampleWrapped(uDay, uv + (d1.gb - 0.5) * 0.009, gx * 4.0, gy * 4.0).rgb;
    float lum = sqrt(dot(broad, vec3(0.299, 0.587, 0.114)));
    float elev = (lum - 0.3) * 9.0 + (d1.r - 0.5) * 2.6 + (d2.r - 0.5) * 1.2 + (d3.r - 0.5) * 0.5;
    // Seas in the lowest fifth or so; the coast is anti-aliased by its own slope on screen.
    const float SEA = -0.95;
    float aa = max(fwidth(elev), 0.02);
    float water = 1.0 - smoothstep(SEA - aa, SEA + aa, elev);
    float shallow = smoothstep(SEA - 1.1, SEA, elev);
    float above = max(elev - SEA, 0.0);

    // Kethra's greens: dark canopy along the coasts, brighter forest inland, yellow-green plains where
    // it is dry, olive uplands and pale terraces along the ridges.
    float dry = smoothstep(0.42, 0.62, d1.b * 0.6 + d2.g * 0.4);
    vec3 land = mix(vec3(0.014, 0.05, 0.02), vec3(0.03, 0.1, 0.03), smoothstep(0.0, 0.9, above));
    land = mix(land, vec3(0.1, 0.14, 0.035), smoothstep(0.8, 1.8, above) * dry);
    land = mix(land, vec3(0.1, 0.105, 0.055), smoothstep(1.8, 3.0, above));
    land = mix(land, vec3(0.17, 0.18, 0.12), smoothstep(0.62, 0.9, d1.g) * smoothstep(1.0, 2.4, above) * 0.55);
    vec3 albedo = mix(base * 0.9, land, 0.65) * (0.6 + 0.8 * d1.r) * (0.75 + 0.45 * d2.r + 0.25 * d3.a);
    vec3 sea = mix(vec3(0.004, 0.016, 0.036), vec3(0.014, 0.07, 0.085), shallow * shallow);
    albedo = mix(albedo, sea, water);

    // Bump from the detail height, in world space (derivative-based, no tangents needed).
    // Not cut at the coast: a step in the bump field would outline every shore in dark quads.
    float bump = d1.r + 0.5 * d2.r + 0.4 * d1.g + 0.25 * d3.r;
    vec3 dpx = dFdx(vPosW);
    vec3 dpy = dFdy(vPosW);
    vec3 r1 = cross(dpy, nGeo);
    vec3 r2 = cross(nGeo, dpx);
    float det = dot(dpx, r1);
    vec3 grad = sign(det) * (dFdx(bump) * r1 + dFdy(bump) * r2);
    vec3 n = normalize(abs(det) * nGeo - grad * uBumpScale);

    float ndlGeo = dot(nGeo, uSunDir);
    float ndl = dot(n, uSunDir);
    float day = smoothstep(-0.1, 0.2, ndlGeo);
    vec3 twilight = mix(vec3(1.0, 0.5, 0.24), vec3(1.0), smoothstep(-0.02, 0.32, ndlGeo));

    vec2 cuv = vec2(uv.x + uCloudShift, uv.y);
    vec2 cs = vec2(18.0, 9.0);
    vec2 cs2 = cs * 3.1;
    vec4 cd = sampleWrapped(uDetail, cuv * cs + vec2(0.53, 0.21), gx * cs, gy * cs);
    vec4 cd2 = sampleWrapped(uDetail, cuv * cs2 + vec2(0.71, 0.4), gx * cs2, gy * cs2);
    // The cloud sheet is 512 wide: from this close it gives where weather is, and the detail (and a
    // warp of the lookup) gives its edges.
    float cBase = sampleWrapped(uClouds, cuv + (cd.rg - 0.5) * 0.007, gx, gy).r;
    float cover = cBase * 0.75 + (cd.b - 0.5) * 1.0 + (cd2.b - 0.5) * 0.5 + 0.11;
    // Toward the limb a cloud is seen edge-on through more air: its edges soften instead of drawing a
    // hard white bar.
    float edgeOn = 0.22 * (1.0 - smoothstep(0.04, 0.32, dot(nGeo, V)));
    float cloud = smoothstep(0.5 - edgeOn, 0.7 + edgeOn, cover) * (1.0 - edgeOn * 1.5);

    float lambert = max(ndl, 0.0);
    vec3 ground = albedo * uSunColor * lambert * day * twilight * (1.0 - cloud * 0.4);
    // Cloud shadows: the deck sampled where the ray toward the sun crosses it, so shadows fall beside
    // their clouds and stretch toward the terminator. The world-space offset becomes a uv offset through
    // the screen-space derivatives (a least-squares solve; no tangent frame needed).
    vec3 toward = (uSunDir - nGeo * ndlGeo) * (uCloudHeight / max(ndlGeo, 0.12));
    float a11 = dot(dpx, dpx);
    float a12 = dot(dpx, dpy);
    float a22 = dot(dpy, dpy);
    float b1 = dot(dpx, toward);
    float b2 = dot(dpy, toward);
    vec2 sd = vec2(a22 * b1 - a12 * b2, a11 * b2 - a12 * b1) / max(a11 * a22 - a12 * a12, 1e-12);
    vec2 shift = gx * sd.x + gy * sd.y;
    float shadowBase = sampleWrapped(uClouds, cuv + shift + (cd.rg - 0.5) * 0.007, gx, gy).r;
    float shade = smoothstep(0.5, 0.7, shadowBase * 0.75 + (cd.b - 0.5) * 1.0 + (cd2.b - 0.5) * 0.5 + 0.11);
    ground *= 1.0 - shade * (1.0 - cloud) * 0.6;
    // Sun glint on open water.
    vec3 H = normalize(uSunDir + V);
    float fres = 0.02 + 0.98 * pow(1.0 - clamp(dot(nGeo, V), 0.0, 1.0), 5.0);
    float nh = max(dot(nGeo, H), 0.0);
    float glint = (pow(nh, 900.0) * 2.2 + pow(nh, 90.0) * 0.12) * (0.6 + 2.0 * fres);
    ground += uSunColor * twilight * glint * water * day * (1.0 - cloud);

    float cloudLight = max(ndlGeo + 0.08, 0.0);
    vec3 cloudColour = vec3(0.9, 0.94, 1.0) * uSunColor * (0.05 + cloudLight) * day * twilight * (0.8 + 0.25 * cd.b + 0.15 * cd2.b);
    vec3 col = mix(ground, cloudColour, cloud * 0.93);

    // Night side: the canopy's glow, broken by cloud.
    vec3 glowMap = sampleWrapped(uNight, uv, gx, gy).rgb;
    float sparkle = smoothstep(0.6, 0.95, d2.a);
    vec3 glow = glowMap * (0.55 + 0.9 * d1.r + sparkle * 0.8) * uNightGlow;
    col += glow * (1.0 - day) * (1.0 - cloud * 0.8);
    col += albedo * 0.0035 * (1.0 - day);

    gl_FragColor = vec4(col * uFade, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`,De=`
  varying vec3 vPosW;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vPosW = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`,Oe=`
  precision highp float;
  uniform vec3 uCenter;
  uniform float uR;
  uniform float uH;
  uniform vec3 uSunDir;
  uniform vec3 uGlareDir;
  uniform vec3 uSunColor;
  uniform vec3 uBeta;
  uniform float uMie;
  uniform float uDiscHaze;
  uniform float uFade;
  varying vec3 vPosW;
  void main() {
    vec3 ro = cameraPosition;
    vec3 rd = normalize(vPosW - ro);
    vec3 oc = ro - uCenter;
    float tca = -dot(oc, rd);
    float d2 = dot(oc, oc) - tca * tca;
    float b = sqrt(max(d2, 0.0));
    bool hit = b < uR && tca > 0.0;
    vec3 p;
    float column;
    float limbColumn = sqrt(6.2832 * uR / uH);
    if (hit) {
      p = ro + rd * (tca - sqrt(uR * uR - d2));
      float mu = max(dot(normalize(p - uCenter), -rd), 0.0);
      column = min(1.0 / max(mu, 0.02), limbColumn * 0.5);
    } else {
      p = ro + rd * max(tca, 0.0);
      column = exp(-(b - uR) / uH) * limbColumn;
    }
    vec3 np = normalize(p - uCenter);
    float sunAlt = dot(np, uSunDir);
    float lit = smoothstep(-0.24, 0.16, sunAlt);
    vec3 sunTint = mix(vec3(1.0, 0.38, 0.12), vec3(1.0), smoothstep(-0.06, 0.32, sunAlt));
    float cosT = dot(rd, uSunDir);
    float rayleigh = 0.75 * (1.0 + cosT * cosT);
    // The forward lobe follows where the sun is seen (the glare), which the composition places on the
    // limb; the diffuse light follows uSunDir, which is turned toward the camera so the disc is lit.
    float cosG = dot(rd, uGlareDir);
    float g = 0.82;
    float mie = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * cosG, 1.5) * 0.06;
    float glareLit = smoothstep(-0.2, 0.05, dot(np, uGlareDir));
    vec3 scatter = (1.0 - exp(-column * uBeta)) * rayleigh * lit * sunTint;
    scatter += (1.0 - exp(-column * 0.03)) * mie * uMie * glareLit * vec3(1.0, 0.82, 0.6);
    scatter *= uSunColor;
    // Over the disc the haze is kept light, so the canopy reads green; off the limb it is full.
    if (hit) scatter *= uDiscHaze;
    float alpha = hit ? 1.0 - exp(-column * 0.045) : 0.0;
    gl_FragColor = vec4(scatter * uFade, alpha * uFade);
  }
`,ke=-.0085,Ae=28e-5,je=2.25;function Me(e){let t=new s;t.name=`title-hero-planet`,t.position.copy(e.center);let r=new n(1,.97,.92).multiplyScalar(2.3),i={uDay:{value:e.day},uNight:{value:e.night},uClouds:{value:e.clouds},uDetail:{value:e.detail},uSunDir:{value:e.sunDir},uSunColor:{value:r},uCloudShift:{value:0},uBumpScale:{value:e.radius*.0014},uNightGlow:{value:e.nightGlow??1.25},uCloudHeight:{value:e.radius*.004},uFade:{value:0}},a=new y(new p(e.radius,e.segments,e.segments/2),new T({vertexShader:Te,fragmentShader:Ee,uniforms:i}));a.name=`title-hero-surface`,a.rotation.y=je;let o=new s;o.rotation.set(.32,0,-.42),o.add(a),t.add(o);let c=e.radius*.0075,l={uCenter:{value:e.center},uR:{value:e.radius},uH:{value:c},uSunDir:{value:e.sunDir},uGlareDir:{value:e.glareDir},uSunColor:{value:new n(1,1,1).multiplyScalar(1.15)},uBeta:{value:new u(.014,.042,.078)},uMie:{value:1},uDiscHaze:{value:.4},uFade:{value:0}},d=new y(new p(e.radius+c*8,e.segments,e.segments/2),new T({vertexShader:De,fragmentShader:Oe,uniforms:l,transparent:!0,depthWrite:!1,blending:5,blendEquation:100,blendSrc:201,blendDst:205,blendSrcAlpha:200,blendDstAlpha:201}));return d.name=`title-hero-atmosphere`,t.add(d),{group:t,surface:a,radius:e.radius,update(e){a.rotation.y=je+e*ke,i.uCloudShift.value=e*Ae},setReveal(e,t){i.uFade.value=e,l.uFade.value=t},dispose(){a.geometry.dispose(),a.material.dispose(),d.geometry.dispose(),d.material.dispose()}}}var Ne=`
  varying vec3 vNormalW;
  varying vec3 vLocalN;
  void main() {
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vLocalN = normal;
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
  }
`,Pe=`
  precision highp float;
  uniform sampler2D uDetail;
  uniform vec3 uLight;
  uniform float uFade;
  varying vec3 vNormalW;
  varying vec3 vLocalN;
  void main() {
    vec3 n = normalize(vNormalW);
    vec3 p = normalize(vLocalN);
    // The detail sheet three ways over the sphere: dark maria from the broad height, bright ejecta from
    // the ridges, grain from the fine channel.
    vec3 w = pow(abs(p), vec3(3.0));
    w /= w.x + w.y + w.z;
    vec4 d = texture2D(uDetail, p.yz * 0.7 + 0.31) * w.x + texture2D(uDetail, p.xz * 0.7 + 0.57) * w.y + texture2D(uDetail, p.xy * 0.7 + 0.13) * w.z;
    float albedo = 0.13 + 0.2 * smoothstep(0.3, 0.8, d.r) + 0.08 * d.g + 0.05 * d.a;
    float ndl = dot(n, uLight);
    float lit = smoothstep(-0.03, 0.2, ndl) * (0.3 + 0.7 * max(ndl, 0.0));
    vec3 col = vec3(albedo) * vec3(1.0, 0.97, 0.93) * lit * 1.7;
    // Kethra's light on the night side, very faint.
    col += vec3(0.004, 0.009, 0.011) * (1.0 - lit);
    gl_FragColor = vec4(col * uFade, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;function Fe(e){let t={value:0},n=new y(new p(e.radius,40,20),new T({vertexShader:Ne,fragmentShader:Pe,uniforms:{uDetail:{value:e.detail},uLight:{value:e.light},uFade:t}}));return n.name=`title-moon`,n.position.copy(e.position),n.rotation.set(.4,1.2,.2),{mesh:n,setFade(e){t.value=e},dispose(){n.geometry.dispose(),n.material.dispose()}}}var O=0,k=1,Ie=2,A=3,Le=4,j=5,Re=6,ze=7,Be=-5.45,Ve=64,He=.3,Ue=.4,M=(e,t,n)=>new u(e,t,n),We=M(0,1,0),N=M(-1,0,0);function P(e){let t=new u;for(let n of e)t.add(n);return t.divideScalar(e.length)}function F(e,t){if(t<=e[0][0])return e[0].slice(1);for(let n=0;n<e.length-1;n++){let r=e[n],i=e[n+1];if(t<=i[0]){let e=(t-r[0])/(i[0]-r[0]);return r.slice(1).map((t,n)=>t+(i[n+1]-t)*e)}}return e[e.length-1].slice(1)}var Ge=new u,Ke=new u,qe=new u,Je=new u,Ye=new u,Xe=class{pos=[];mat=[];uv;kind=O;tint=1;seed=0;xf=null;flip=!1;uvs=null;rand;constructor(e,t=!1){this.rand=e,this.uv=t?[]:null}get triangles(){return this.pos.length/9}use(e,t=1){return this.kind=e,this.tint=t,this.seed=this.rand(),this}place(e){return this.xf=e,this.flip=!!e&&e.determinant()<0,this}triN(e,t,n,r,i=this.tint){if(Ge.subVectors(t,e),Ke.subVectors(n,e),qe.crossVectors(Ge,Ke),qe.lengthSq()<1e-14)return;let a=qe.dot(r)>=0;this.flip&&(a=!a);let o=this.uvs;this.push(e,i,o?.[0]),a?(this.push(t,i,o?.[1]),this.push(n,i,o?.[2])):(this.push(n,i,o?.[2]),this.push(t,i,o?.[1]))}push(e,t,n){let r=this.xf?Je.copy(e).applyMatrix4(this.xf):e;this.pos.push(r.x,r.y,r.z),this.mat.push(this.kind,t,this.seed),this.uv&&this.uv.push(n?n[0]:0,n?n[1]:0)}tri(e,t,n,r,i=!1,a=this.tint){let o=Ye.copy(e).add(t).add(n).divideScalar(3).sub(r);i&&o.negate(),this.triN(e,t,n,o,a)}quadN(e,t,n,r,i,a=this.tint){this.triN(e,t,n,i,a),this.triN(e,n,r,i,a)}quad(e,t,n,r,i,a=!1){this.tri(e,t,n,i,a),this.tri(e,n,r,i,a)}quadUv(e,t,n,r,i,a,o=this.tint){this.uvs=[a[0],a[1],a[2]],this.triN(e,t,n,i,o),this.uvs=[a[0],a[2],a[3]],this.triN(e,n,r,i,o),this.uvs=null}loft(e,t=[!0,!0],n=!1){let r=e[0].length,i=e.map(P);for(let t=0;t<e.length-1;t++){let a=e[t],o=e[t+1],s=i[t].clone().add(i[t+1]).multiplyScalar(.5);for(let e=0;e<r;e++){let t=(e+1)%r;this.quad(a[e],a[t],o[t],o[e],s,n)}}let a=i.reduce((e,t)=>e.add(t),new u).divideScalar(i.length),o=t=>{let n=e[t],o=i[t].clone().sub(a);for(let e=0;e<r;e++)this.triN(i[t],n[e],n[(e+1)%r],o)};t[0]&&o(0),t[1]&&o(e.length-1)}},I=(e,t)=>t.map(([t,n])=>M(e,t,n));function Ze(e,t,n,r,i){let a=Math.max(1e-4,Math.min(i,n*.45,r*.45));return[[e+n,t+r-a],[e+n,t-r+a],[e+n-a,t-r],[e-n+a,t-r],[e-n,t-r+a],[e-n,t+r-a],[e-n+a,t+r],[e+n-a,t+r]]}function Qe(e,t,n=.03,r=[!0,!0]){let i=t.map(([e,t,r,i,a=0])=>I(e,Ze((t+r)/2,a,(r-t)/2,i,n)));return e.loft(i,r),i}function L(e,t,n,r,i,a,o,s=0,c=.03){let l=Math.min(c,(n-t)*.3,(i-r)*.3),u=(e,t)=>Ze((r+i)/2,s,(i-r)/2-t,a+(o-a)*e-t,c),d=n-t;e.loft([I(t,u(0,l)),I(t+l,u(l/d,0)),I(n-l,u(1-l/d,0)),I(n,u(1,l))])}function R(e,t,n,r){let i=r/Math.cos(Math.PI/8),a=[];for(let r=0;r<8;r++){let o=(r+.5)*Math.PI/4;a.push(M(e,t+Math.sin(o)*i,n+Math.cos(o)*i))}return a}function z(e,t,n,r,i=6){let a=n.clone().sub(t).normalize(),o=Math.abs(a.y)<.9?new u().crossVectors(a,We).normalize():new u().crossVectors(a,N).normalize(),s=new u().crossVectors(a,o),c=e=>{let t=[];for(let n=0;n<i;n++){let a=(n+.5)/i*Math.PI*2;t.push(e.clone().addScaledVector(o,Math.cos(a)*r).addScaledVector(s,Math.sin(a)*r))}return t};e.loft([c(t),c(n)])}function $e(e,t){let n=e.length,r=[];for(let i=0;i<n;i++){let a=e[i],o=e[(i+n-1)%n],s=e[(i+1)%n],c=a[0]-o[0],l=a[1]-o[1],u=Math.hypot(c,l)||1;c/=u,l/=u;let d=s[0]-a[0],f=s[1]-a[1],p=Math.hypot(d,f)||1;d/=p,f/=p;let m=t/Math.max(.3,1+(-l*-f+c*d));r.push([a[0]+(-l-f)*m,a[1]+(c+d)*m])}return r}var et=e=>e.reduce((t,n,r)=>t+n[0]*e[(r+1)%e.length][1]-e[(r+1)%e.length][0]*n[1],0);function B(e,t,n,r,i,a=.02,o=.03){let s=et(t)<0?[...t].reverse():t,c=Math.min(a,i*.5),l=c>0?$e(s,c):s,u=s.map(([e,t])=>n(e,t).addScaledVector(r,-o)),d=s.map(([e,t])=>n(e,t).addScaledVector(r,i-c)),f=l.map(([e,t])=>n(e,t).addScaledVector(r,i)),p=P(d),m=P(f),h=s.length;for(let t=0;t<h;t++){let n=(t+1)%h,i=d[t].clone().add(d[n]).multiplyScalar(.5).sub(p);e.quadN(u[t],u[n],d[n],d[t],i),c>0&&e.quadN(d[t],d[n],f[n],f[t],i.normalize().add(r)),e.triN(m,f[t],f[n],r)}return f}var V=(e,t,n)=>(r,i)=>e.clone().addScaledVector(t,r).addScaledVector(n,i);function H(e,t,n,r,i=.006){let a=n.clone().normalize(),o=t.map(e=>e.clone().addScaledVector(a,i));e.use(j,r),e.quadN(o[0],o[1],o[2],o[3],a)}var tt=1024,nt=512,U={number:[0,0,256,160],code:[256,0,384,88],emblem:[656,0,176,176],warn:[848,0,128,112],hazard:[0,176,512,48],nostep:[512,176,256,56],maint:[0,240,448,44],serial:[0,296,640,40],vent:[512,240,256,44],arrows:[768,176,224,56]};function W(e,t,n,r,i){let[a,o,s,c]=U[i.cell],l=P(t),d=t[1].clone().sub(t[0]),f=t[3].clone().sub(t[0]),p=i.right??(Math.abs(n.y)<.7?new u().crossVectors(We,n).normalize():M(0,0,1)),m=Math.abs(d.dot(p))/d.length()>=Math.abs(f.dot(p))/f.length(),h=(m?d:f).clone(),g=h.length();h.normalize(),h.dot(p)<0&&h.negate();let _=(m?f:d).length(),v=new u().crossVectors(n,h).normalize(),y=i.fill??.8,b=s/c*(i.stretch??1),x=g*y/2,S=x/b;S*2>_*y&&(S=_*y/2,x=S*b);let C=l.clone().addScaledVector(v,(i.offset??0)*_).addScaledVector(n,.004),w=(e,t)=>C.clone().addScaledVector(h,e*x).addScaledVector(v,t*S),ee=a/tt,te=(a+s)/tt,ne=1-(o+c)/nt,re=1-o/nt;e.use(r,i.paint),e.quadUv(w(-1,-1),w(1,-1),w(1,1),w(-1,1),n,[[ee,ne],[te,ne],[te,re],[ee,re]])}async function rt(){await ge();let e=document.createElement(`canvas`);e.width=tt,e.height=nt;let n=e.getContext(`2d`);n.fillStyle=`#fff`,n.strokeStyle=`#fff`,n.textAlign=`center`,n.textBaseline=`middle`;let r=(e,t,r,i=0)=>{let[a,o,s,c]=U[e];n.font=r,n.letterSpacing=`${i}px`,n.fillText(t,a+s/2+i/2,o+c/2+2,s-8)};r(`number`,`07`,`700 168px Rajdhani, "Segoe UI", sans-serif`,4),r(`code`,`AR-07`,`700 80px Rajdhani, "Segoe UI", sans-serif`,10),r(`serial`,`ARK LTD  ·  HULL 2291-07  ·  KESSIC SURVEY`,`600 30px Rajdhani, "Segoe UI", sans-serif`,4),r(`maint`,`MAINT ACCESS 14`,`700 36px Rajdhani, "Segoe UI", sans-serif`,6),r(`vent`,`COOLANT VENT`,`700 34px Rajdhani, "Segoe UI", sans-serif`,5);{let[e,t,i,a]=U.nostep;n.lineWidth=4,n.strokeRect(e+4,t+4,i-8,a-8),r(`nostep`,`NO STEP`,`700 34px Rajdhani, "Segoe UI", sans-serif`,6)}{let[e,t,r]=U.emblem,i=e+r/2,a=t+r/2,o=r/176;n.beginPath(),n.moveTo(i,a-34*o),n.lineTo(i+20*o,a-6*o),n.lineTo(i,a+22*o),n.lineTo(i-20*o,a-6*o),n.closePath(),n.fill();for(let e of[-1,1])n.beginPath(),n.moveTo(i+e*26*o,a-10*o),n.lineTo(i+e*84*o,a-40*o),n.lineTo(i+e*70*o,a-18*o),n.lineTo(i+e*30*o,a+6*o),n.closePath(),n.fill(),n.beginPath(),n.moveTo(i+e*30*o,a+12*o),n.lineTo(i+e*66*o,a-6*o),n.lineTo(i+e*56*o,a+10*o),n.lineTo(i+e*30*o,a+24*o),n.closePath(),n.fill();n.lineWidth=9*o,n.beginPath(),n.moveTo(i-40*o,a+44*o),n.lineTo(i,a+66*o),n.lineTo(i+40*o,a+44*o),n.stroke()}{let[e,t,r,i]=U.warn;n.lineWidth=8,n.beginPath(),n.moveTo(e+r/2,t+8),n.lineTo(e+r-8,t+i-8),n.lineTo(e+8,t+i-8),n.closePath(),n.stroke(),n.fillRect(e+r/2-5,t+40,10,34),n.fillRect(e+r/2-5,t+82,10,10)}{let[e,t,r,i]=U.hazard;n.save(),n.beginPath(),n.rect(e,t,r,i),n.clip(),n.fillStyle=`#1b1c1e`,n.fillRect(e,t,r,i),n.fillStyle=`#b09662`;for(let a=e-i;a<e+r+i;a+=48)n.beginPath(),n.moveTo(a,t+i),n.lineTo(a+24,t+i),n.lineTo(a+24+i,t),n.lineTo(a+i,t),n.closePath(),n.fill();n.restore()}{let[e,t,,r]=U.arrows;n.lineWidth=7;for(let i=0;i<4;i++){let a=e+24+i*50;n.beginPath(),n.moveTo(a,t+10),n.lineTo(a+22,t+r/2),n.lineTo(a,t+r-10),n.stroke()}}let i=new t(e);return i.colorSpace=h,i.anisotropy=8,i.minFilter=C,i.name=`title-ship-markings`,i}var it=.026;function at(e,t){return e.map((n,r)=>{let i=e[(r+1)%4],a=e[(r+3)%4];return n.clone().addScaledVector(i.clone().sub(n).normalize(),t[(r+3)%4]).addScaledVector(a.clone().sub(n).normalize(),t[r])})}function ot(e,t,n,r){let i=Math.min(.016,r*.4),a=t.map(e=>e.clone().addScaledVector(n,-.012)),o=t.map(e=>e.clone().addScaledVector(n,r-i)),s=at(t,[i,i,i,i]).map(e=>e.addScaledVector(n,r)),c=P(o);for(let t=0;t<4;t++){let r=(t+1)%4,i=o[t].clone().add(o[r]).multiplyScalar(.5).sub(c);e.quadN(a[t],a[r],o[r],o[t],i),e.quadN(o[t],o[r],s[r],s[t],i.normalize().add(n))}return e.quadN(s[0],s[1],s[2],s[3],n),s}function st(e,t,n,r){let{hull:i,rand:a}=e,o=t[1].clone().sub(t[0]),s=o.length();o.divideScalar(s);let c=t[3].clone().sub(t[0]),l=c.length();c.divideScalar(l);let u=V(t[0],o,c),d=2+Math.floor(a()*3);for(let e=0;e<d;e++){let e=a()*.55*s,t=Math.min(s*.96,e+(.25+a()*.5)*s),o=a()*.6*l,c=Math.min(l*.95,o+(.2+a()*.4)*l),d=r*(.35+a()*.55);if(a()<.35){let r=Math.min(.028,(c-o)*.4),s=(o+c)/2;i.use(A,.7+a()*.4),z(i,u(e,s).addScaledVector(n,r),u(t,s).addScaledVector(n,r),r,6)}else i.use(a()<.5?A:Le,.6+a()*.5),B(i,[[e,o],[t,o],[t,c],[e,c]],u,n,d,d*.3,.01)}if(a()<.2){let e=(.2+a()*.6)*s,t=(.2+a()*.6)*l;i.use(j,.5),B(i,[[e,t],[e+.035,t],[e+.035,t+.035],[e,t+.035]],u,n,r*.5,0,.01)}}function ct(e,t,n,r){let i=e.hull,a=t[1].clone().sub(t[0]),o=t[3].clone().sub(t[0]),s=a.length()>=o.length(),c=s?a:o,l=s?o:a,u=c.length(),d=l.length(),f=c.clone().normalize(),p=l.clone().normalize(),m=V(t[0],f,p),h=Math.min(14,Math.floor(u/.05)),g=u/h;i.use(A,.55);for(let e=0;e<h;e++){let t=(e+.3)*g;B(i,[[t,d*.06],[t+g*.45,d*.06],[t+g*.45,d*.94],[t,d*.94]],m,n,r*.7,0,.01)}}function lt(e,t,n,r){if(r.style===`skip`)return;let i=e.hull,a=[0,1,2,3].map(()=>e.rand()<.18?it*2.6:it);r.lamp!==void 0&&(a[r.lamp]=it*2.2);let o=at(t,a);if(r.lamp!==void 0){let e=r.lamp,a=(e+1)%4;H(i,[t[e].clone().lerp(t[a],.06).lerp(o[e].clone().lerp(o[a],.06),.25),t[e].clone().lerp(t[a],.94).lerp(o[e].clone().lerp(o[a],.94),.25),t[e].clone().lerp(t[a],.94).lerp(o[e].clone().lerp(o[a],.94),.75),t[e].clone().lerp(t[a],.06).lerp(o[e].clone().lerp(o[a],.06),.75)],n,r.lampTint??.6,.004)}if(r.style===`bay`){st(e,o,n,r.h);return}if(r.style===`vent`){ct(e,o,n,r.h);return}i.use(r.kind,r.tint);let s=ot(i,o,n,r.h);if(r.style===`double`){let t=s[1].distanceTo(s[0]),a=s[3].distanceTo(s[0]),o=t*(.12+e.rand()*.1),c=a*(.14+e.rand()*.1),l=at(s,[c,o,c,o]);i.use(r.kind,r.tint*(r.kind===k?.94:1.12)),s=ot(i,l,n,r.h*.6)}r.decal&&W(e.decals,s,n,r.kind,r.decal)}function G(e,t,n){let{hull:r,rand:i}=e;r.use(n.base??Ie,1),r.loft(t,n.caps??[!1,!1]);let a=t[0].length,o=t.length-1,s=t.map(P);for(let r=0;r<o;r++){let c=t[r],l=t[r+1],d=s[r].clone().add(s[r+1]).multiplyScalar(.5);for(let t=0;t<a;t++){let s=(t+1)%a,f=(c[t].distanceTo(l[t])+c[s].distanceTo(l[s]))/2,p=(c[t].distanceTo(c[s])+l[t].distanceTo(l[s]))/2;if(f<.05||p<.05)continue;let m=Math.max(1,Math.round(f/n.along)),h=Math.max(1,Math.ceil(p/n.across-.2)),g=e=>{let t=[0];for(let n=1;n<e;n++)t.push((n+(i()-.5)*.45)/e);return t.push(1),t},_=g(m),v=g(h),y=(e,n)=>c[t].clone().lerp(c[s],n).lerp(l[t].clone().lerp(l[s],n),e);for(let i=0;i<m;i++)for(let a=0;a<h;a++){let s=[y(_[i],v[a]),y(_[i+1],v[a]),y(_[i+1],v[a+1]),y(_[i],v[a+1])],c=P(s),l=new u().crossVectors(s[2].clone().sub(s[0]),s[3].clone().sub(s[1])).normalize();l.dot(c.clone().sub(d))<0&&l.negate(),lt(e,s,l,n.paint({c,n:l,t:(r+(_[i]+_[i+1])/2)/o,u:(v[a]+v[a+1])/2,span:r,edge:t,len:f*(_[i+1]-_[i]),wid:p*(v[a+1]-v[a])}))}}}}function K(e,t,n={}){let r=e(),i=n.lamps??.07,a=t.len>.28&&e()<i?e()<.5?0:2:void 0,o=t.n.y;if(o>.45){let t=e()<(n.light??.78);return{style:r<.15?`double`:r<.15+(n.bays??.05)?`bay`:`plate`,kind:t?k:O,tint:t?e()<.12?.62:.8+e()*.22:.9+e()*.3,h:.045+e()*.02,lamp:a}}if(o>-.45){let t=e()<(n.light??.2);return{style:r<.16?`double`:r<.16+(n.bays??.09)?`bay`:r<.3?`vent`:`plate`,kind:t?k:O,tint:t?.72+e()*.16:.85+e()*.35,h:.04+e()*.025,lamp:a}}return{style:r<.1?`double`:r<.1+(n.bays??.14)?`bay`:r<.32?`vent`:`plate`,kind:O,tint:.8+e()*.35,h:.04+e()*.02,lamp:a!==void 0&&e()<.2?a:void 0}}var ut=(e,t,n,r,i)=>e.x>t&&e.x<n&&Math.abs(e.z)>r&&Math.abs(e.z)<i;function dt(e,t,n,r,i,a){let o=i*1.7;e.use(Le,.95),e.loft([R(a,n,r,i*1.28),R(t+.06,n,r,i*1.28),R(t,n,r,i*1.2)],[!1,!1]);let s=R(t,n,r,i*1.2),c=R(t,n,r,i*1.04);e.use(A,.85);for(let t=0;t<8;t++)e.quadN(s[t],s[(t+1)%8],c[(t+1)%8],c[t],N);let l=[[0,1.04,.05],[.3,.98,.22],[.62,.9,.5],[1,.84,.95]];e.use(Re);for(let a=0;a<l.length-1;a++){let[s,c,u]=l[a],[d,f,p]=l[a+1],m=R(t+o*s,n,r,i*c),h=R(t+o*d,n,r,i*f),g=M(t+o*(s+d)*.5,n,r);for(let t=0;t<8;t++){let n=(t+1)%8;e.tri(m[t],m[n],h[n],g,!0,u),e.tri(m[t],h[n],h[t],g,!0,(u+p)/2)}}e.use(A,.45);for(let[a,s]of[[.3,.98],[.62,.9]]){let c=t+o*a,l=R(c,n,r,i*s),u=R(c,n,r,i*(s-.13));for(let t=0;t<8;t++)e.quadN(l[t],l[(t+1)%8],u[(t+1)%8],u[t],N)}let u=t+o,d=R(u,n,r,i*.84),f=R(u,n,r,i*.42);e.use(Re);for(let t=0;t<8;t++)e.quadN(d[t],d[(t+1)%8],f[(t+1)%8],f[t],N,1);e.use(ze);let p=M(u,n,r);for(let t=0;t<8;t++)e.triN(p,f[t],f[(t+1)%8],N);return{at:M(t,n,r),r:i}}function ft(e,t,n,r=.07){let i=n.clone().normalize(),a=Math.abs(i.y)<.9?new u().crossVectors(i,We).normalize():M(1,0,0),o=new u().crossVectors(i,a);e.use(Le,.9);let s=P(B(e,[[-r,-r*.6],[r,-r*.6],[r,r*.6],[-r,r*.6]],V(t,a,o),i,r*.6,r*.15,.04));for(let t of[-1,1]){let n=s.clone().addScaledVector(a,t*r*.45),c=(e,t)=>n.clone().addScaledVector(a,e*r*.26).addScaledVector(o,t*r*.3);H(e,[c(-1,-1),c(1,-1),c(1,1),c(-1,1)],i,.25,.003)}}function pt(e,t,n){e.use(A,.7),B(e,(e=>R(0,0,0,e).map(e=>[e.y,e.z]))(n),V(t,M(1,0,0),M(0,0,1)),We,n*.3,n*.1,.03),e.use(O,1.25);let r=t.y+n*.25;Qe(e,[[t.x-n*.9,r,r+n*.75,n*.7,t.z],[t.x+n*.45,r,r+n*.75,n*.7,t.z],[t.x+n*.95,r,r+n*.4,n*.5,t.z]],n*.12),e.use(A,1);for(let i of[-.28,.28]){let a=r+n*.42;z(e,M(t.x+n*.8,a,t.z+i*n),M(t.x+n*3.2,a,t.z+i*n),n*.09,6)}e.use(j,.5),L(e,t.x+n*.46,t.x+n*.62,r+n*.52,r+n*.62,n*.5,n*.4,t.z,.004)}var mt=[[-5.45,.84,-.88,.98,.52,.56,.3,.26],[-5.05,.88,-.92,1,.52,.58,.31,.26],[-3.2,1,-1,1.06,.54,.62,.34,.28],[-.6,1.04,-1.02,1.08,.54,.62,.34,.28],[1.6,1.06,-1.02,1.08,.52,.62,.36,.28],[2.7,1.08,-1.04,1.08,.46,.62,.4,.3],[3.8,1.04,-1.04,1.06,.34,.6,.46,.32],[4.9,.88,-1,1,.26,.54,.46,.34],[5.6,.68,-.92,.9,.2,.46,.4,.34],[6.1,.46,-.8,.78,.16,.38,.3,.3]],q=e=>F(mt,e),ht=e=>q(e)[0];function gt(e){let[t,n,r,i,a,o,s]=q(e);return I(e,[[t,i],[t,-i],[t-o,-r],[n+s,-r],[n,-a],[n,a],[n+s,r],[t-o,r]])}var _t=[[-3.9,.8,1.5,.76,.48],[-3.5,.8,1.86,.82,.54],[-.3,.8,1.96,.86,.58],[.8,.8,1.88,.82,.52],[1.5,.8,1.36,.68,.4]],J=e=>F(_t,e);function vt(e){let[t,n,r,i]=J(e);return I(e,[[n,i],[n,-i],[n-.2,-r],[t,-r],[t,r],[n-.2,r]])}var yt=[[-5.35,.6,2.86,.92,-.92],[-4.95,.6,2.94,.98,-.98],[-4.4,.6,3,1,-1.02],[-2.4,.6,3.06,1.02,-1.04],[-.4,.6,3.04,1.02,-1.04],[1.2,.6,2.86,.98,-1],[2.1,.6,2.3,.88,-.9],[2.75,.6,1.24,.66,-.66]],bt=e=>F(yt,e);function xt(e,t,n){let[r,i,a,o]=bt(e),s=n??r,c=Math.min(.44,(i-r)*.3),l=Math.min(.38,(i-r)*.26),u=1-Math.SQRT1_2;return I(e,[[a,t*s],[a,t*(i-c)],[a-c*u,t*(i-c*u)],[a-c,t*i],[o+l,t*i],[o+l*u,t*(i-l*u)],[o,t*(i-l)],[o,t*s]])}function St(e,t,n,r,i,a){let o=[M(0,1,0),M(0,.924,.383*t),M(0,.707,.707*t),M(0,.383,.924*t),M(0,0,t)],s=[0,.15,.4,.62,1],c=(e,n)=>{let r=xt(e,t);return n===0?r[0].clone().lerp(r[1],.9):n===4?r[3].clone().lerp(r[4],.5):r[n].clone()},l=(e,t,i)=>c(n+(r-n)*e-a*s[t],t).addScaledVector(o[t],i),u=Math.max(1,Math.ceil((r-n)/.5)),d=.035/(r-n),f=Array.from({length:u+1},(e,t)=>t/u),p=f.map((e,t)=>t===0?d:t===u?1-d:e);for(let n=0;n<u;n++){for(let t=0;t<4;t++)e.quadN(l(p[n],t,i),l(p[n+1],t,i),l(p[n+1],t+1,i),l(p[n],t+1,i),o[t].clone().add(o[t+1]));e.quadN(l(f[n],0,-.01),l(f[n+1],0,-.01),l(p[n+1],0,i),l(p[n],0,i),M(0,.3,-t)),e.quadN(l(f[n],4,-.01),l(f[n+1],4,-.01),l(p[n+1],4,i),l(p[n],4,i),M(0,-1,.3*t))}for(let[t,n,r]of[[1,1-d,M(1,0,0)],[0,d,M(-1,0,0)]])for(let a=0;a<4;a++)e.quadN(l(t,a,-.01),l(t,a+1,-.01),l(n,a+1,i),l(n,a,i),r);let m=(e,t)=>l(e,3,i+.004).lerp(l(e,4,i+.004),t);H(e,[m(.06,.86),m(.94,.86),m(.94,.95),m(.06,.95)],o[3].clone().add(o[4]),.8,0)}var Ct=[[-4.3,.95,2.5,1.2],[-1.1,.95,2.64,1.24],[.6,.95,2.4,1.18],[1.5,.95,1.7,1.06]],wt=e=>F(Ct,e);function Tt(e,t){let[n,r,i]=wt(e);return I(e,[[i,t*(n+.1)],[i,t*(r-.14)],[i-.12,t*r],[.92,t*(r+.04)],[.92,t*n],[i-.1,t*n]])}var Et=[[2.85,-1,-4.65,-.02,.62],[3.85,-2.2,-5.1,.02,.54],[4.6,-3.2,-5.55,.06,.46]];function Dt(e,t,n=1){let[r,i,a,o]=F(Et,e),s=o*n,c=r-i;return[M(r,a+s*.15,t*e),M(r-.08*c,a+s/2,t*e),M(i+.05*c,a+s/2,t*e),M(i,a+s*.2,t*e),M(i+.04*c,a-s/2,t*e),M(r-.1*c,a-s/2,t*e)]}var Ot=[[-5.2,-.78,-1.2,.4],[-3.8,-.84,-1.32,.54],[1.4,-.86,-1.36,.56],[3.4,-.86,-1.3,.52],[4.8,-.82,-1.22,.46],[5.75,-.68,-1.06,.38]];function kt(e){let[t,n,r]=F(Ot,e);return I(e,[[t,r],[t,-r],[n+.08,-r],[n,-r+.1],[n,r-.1],[n+.08,r]])}var Y={style:`skip`,kind:0,tint:0,h:0};function At(e,t){let n=new te().setFromPoints(e),r=n.getCenter(new u),i=n.getSize(new u).multiplyScalar(.5),a=(i.y-t)/i.y,o=(i.z-t)/i.z;return e.map(e=>M(e.x,r.y+(e.y-r.y)*a,r.z+(e.z-r.z)*o))}function jt(e,t,n,r,i){let a=e.hull;G(e,[t,n],{along:.5,across:.6,paint:i});let o=At(t,r).map(e=>e.setX(e.x+.02)),s=At(n,r);a.use(Ie,.22),a.loft([o,s],[!1,!1],!0),a.use(A,.8);let c=n.length;for(let e=0;e<c;e++)a.quadN(n[e],n[(e+1)%c],s[(e+1)%c],s[e],N);return[n,s]}function Mt(e,t,n,r,i,a,o=.85){let{hull:s,rand:c}=e,l=(e,t)=>M(e,a(e),t);for(let e of[1,-1]){let u=t;for(;u<n-.2;){let t=Math.min(n,u+.45+c()*.4),d=c()<o;s.use(d?k:O,d?c()<.12?.64:.8+c()*.2:1.1);let f=Math.min(i(u),i(t))-.03,p=(u+t)/2,m=M(-(a(p+.05)-a(p-.05))/.1,1,0).normalize(),h=B(s,[[u,e*r],[t,e*r],[t,e*f],[u,e*f]],l,m,.05,.016);c()<.25&&(s.use(d?k:O,d?.84:1.2),ot(s,at(h,[.05,.08,.05,.08]),m,.03)),u=t+.045}}}function Nt(e,t,n,r,i,a){let o=n.clone().sub(t),s=o.length();o.divideScalar(s);let c=new u().crossVectors(r,o).normalize();B(e,[[-i*.3,-i/2],[s+i*.3,-i/2],[s+i*.3,i/2],[-i*.3,i/2]],V(t,o,c),r,a,Math.min(.012,a*.3),.01)}function Pt(e,t,n,r,i,a,o){let s=e=>R(0,0,0,a*e).map(e=>[e.y,e.z]);for(let a of t){let t=V(a,n,r);e.use(A,.95),B(e,s(1),t,i,.022,.008,.01),e.use(Ie,1),B(e,s(.78),t,i,.025,0,.004),e.use(Re,o),B(e,s(.45),t,i,.027,0,.002)}}async function Ft(e,t){let n=new Xe(e),i=new Xe(e,!0),a={hull:n,decals:i,rand:e},o=[],s=[1,-1];G(a,[-4.9,-3.2,-.6,1.6,2.7].map(gt),{along:.8,across:.6,caps:[!0,!1],paint:t=>{let n=t.edge;return t.c.x<1.6||n===0||n===2||n===4||n===6?Y:n===3||n===5?{...K(e,t),style:`plate`}:K(e,t,{lamps:.08,light:.8})}});let[c,l]=jt(a,gt(-4.9),gt(-5.45),.08,t=>t.edge===0||t.edge===2||t.edge===6?Y:K(e,t,{lamps:.1,light:.8}));W(i,[c[0],c[1],l[1],l[0]],N,A,{cell:`hazard`,paint:1,right:M(0,0,1),fill:.86,stretch:1.3}),G(a,[2.7,3.8,4.9,5.6,6.1].map(gt),{along:.75,across:.5,caps:[!1,!0],paint:t=>{let n=t.edge;return n===0||n===1||n===7||n===2||n===6?Y:{...K(e,t,{bays:.06}),style:e()<.2?`vent`:`plate`}}}),await t(),n.use(A,.8),n.loft([2.6,3.2,3.8,4.35,4.9,5.25,5.6,6.02].map(e=>I(e,Ze(ht(e)+.05,0,.09,Math.min(.07,q(e)[3]*.45),.016))));for(let e of s){let t=t=>M(t,q(t)[0],e*q(t)[3]),r=t=>M(t,q(t)[0]-q(t)[5],e*q(t)[2]),a=(e,n)=>t(e).lerp(r(e),n),o=e=>{let n=r(e).sub(t(e)),i=new u().crossVectors(n,M(1,0,0)).normalize();return i.y<0?i.negate():i},s=.34;[[2.76,3.68,.11,1],[3.74,4.56,.095,.92],[4.62,5.36,.08,.98],[5.42,6.12,.065,.9]].forEach(([e,t,r,i],c)=>{n.use(c===2?O:k,c===2?1.25:i);let l=B(n,[[e,.05],[t,.05],[t-s,1.07],[e-s,1.07]],a,o((e+t)/2-s/2),r,.03,.05);(c===0||c===1)&&(n.use(k,.82),ot(n,at(l,[.08,.12,.12,.12]),o((e+t)/2),.04)),H(n,[a(e+.03,.012),a(t-.03,.012),a(t-.03,.036),a(e+.03,.036)],o((e+t)/2),.9,.012)});for(let e of[3.71,5.39]){let t=o(e-s/2);H(n,[a(e-.014,.12),a(e+.014,.12),a(e+.014-s*.76,.88),a(e-.014-s*.76,.88)],t,.75,.012)}let c=e=>q(e)[2],l=e=>q(e)[1]+q(e)[6]+.035,d=e=>q(e)[0]-q(e)[5]-.035,f=(t,n)=>M(t,n,e*c(t)),p=t=>M(-(c(t+.05)-c(t-.05))/.1,0,e).normalize();[[2.78,3.6],[3.7,4.45],[4.55,5.2],[5.3,6.02]].forEach(([t,r],a)=>{let o=p((t+r)/2),s=a===1||a===3;n.use(s?O:k,s?1.25:.88+a*.03);let c=a===1?[[t,l(t)],[r,l(r)],[r,d(r)],[t,d(t)]]:[[t,l(t)],[r,l(r)],[r,d(r)-.16],[r-.16,d(r)],[t,d(t)]],u=B(n,c,f,o,a===1?.075:.09,.024);a===1&&(W(i,u,o,O,{cell:`number`,paint:.8,right:M(e,0,0),fill:.62,offset:.08}),W(i,u,o,O,{cell:`code`,paint:.7,right:M(e,0,0),fill:.5,offset:-.3}))});for(let e of[3.65,4.5,5.25]){let t=p(e);H(n,[f(e-.016,l(e)+.07),f(e+.016,l(e)+.07),f(e+.016,d(e)-.07),f(e-.016,d(e)-.07)],t,.8,.01)}let m=(e,t)=>M(6.1+(.75-Math.abs(e))*.12,t,e);n.use(O,1.3);let h=B(n,[[e*.16,-.54],[e*.72,-.54],[e*.72,.1],[e*.16,.2]],m,M(1,0,e*.12).normalize(),.06,.02,.1);n.use(O,1.1),ot(n,at(h,[.07,.07,.07,.07]),M(1,0,e*.12).normalize(),.03),H(n,[M(6.1,-.5,e*.1),M(6.1,-.5,e*.135),M(6.1,.3,e*.135),M(6.1,.3,e*.1)],M(1,0,0),.95,.012),H(n,[M(6.06,-.87,e*.16),M(6.06,-.87,e*.36),M(6.06,-.84,e*.36),M(6.06,-.84,e*.16)],M(1,0,0),.7,.006),ft(n,M(5.2,-1.12,e*.47),M(0,-.4,e),.05)}n.use(k,.95),B(n,[[-.08,-.66],[.08,-.66],[.08,.38],[0,.44],[-.08,.38]],(e,t)=>M(6.1,t,e),M(1,0,0),.2,.03,.05),n.use(O,1.15),L(n,5.5,6.06,-.98,-.72,.5,.44,0,.04),await t(),G(a,[-3.9,-3.5,-.3,.8,1.5].map(vt),{along:.75,across:.5,caps:[!0,!0],paint:t=>{let n=t.edge;if(n===0||n===3)return Y;if(n===1||n===5)return{style:e()<.2?`double`:`plate`,kind:k,tint:.86+e()*.12,h:.045,lamp:e()<.12?0:void 0};if(t.c.x>-3.45&&t.c.x<.62)return Y;let r=K(e,t,{light:.3,bays:.12});return r.style===`plate`&&e()<.2&&(r.lamp=e()<.5?1:3,r.lampTint=.7),r}});for(let e of s){let t=e=>J(e)[2],r=(n,r)=>M(n,r,e*t(n)),a=n=>M(-(t(n+.05)-t(n-.05))/.1,0,e).normalize(),o=e=>J(e)[1]-.23;[[-3.4,-2.2],[-2.1,-.62],[-.52,.58]].forEach(([t,s],c)=>{let l=a((t+s)/2);n.use(k,c===1?.88:.8);let u=B(n,[[t,1.04],[s,1.04],[s,o(s)],[t,o(t)]],r,l,.06,.02);c===1&&W(i,u,l,k,{cell:`number`,paint:.85,right:M(e,0,0),fill:.6,offset:.12}),c===0&&W(i,u,l,k,{cell:`emblem`,paint:.8,right:M(e,0,0),fill:.5,offset:.12})});for(let e of[-2.15,-.57]){let t=a(e);H(n,[r(e-.016,1.12),r(e+.016,1.12),r(e+.016,o(e)-.06),r(e-.016,o(e)-.06)],t,.8,.008)}}await t(),Mt(a,-3.86,-.5,.1,e=>J(e)[3],e=>J(e)[1]);for(let e=-3.4;e<-.7;e+=.55){let t=J(e)[1],r=J(e+.32)[1];H(n,[M(e,t,-.02),M(e+.32,r,-.02),M(e+.32,r,.02),M(e,t,.02)],We,.65,.004)}n.use(O,1.25);let d=Qe(n,[[-.45,1.88,2.14,.46],[.85,1.82,2.18,.44],[1.45,1.38,1.86,.28]],.04);{let e=d[1],t=d[2],r=(e,t,r,i,a,o,s,c)=>{let l=(r+1)%e.length,d=(n,i)=>e[r].clone().lerp(e[l],i).lerp(t[r].clone().lerp(t[l],i),n),f=[d(i,o),d(a,o),d(a,s),d(i,s)],p=new u().crossVectors(f[2].clone().sub(f[0]),f[3].clone().sub(f[1])).normalize();p.dot(P(f).sub(P(e).add(P(t)).multiplyScalar(.5)))<0&&p.negate(),H(n,f,p,c,.004)};r(e,t,0,.42,.68,.06,.94,.3),r(e,t,2,.05,.75,.55,.72,.26),r(e,t,6,.05,.75,.28,.45,.26),r(d[0],e,2,.5,.95,.55,.72,.26),r(d[0],e,6,.5,.95,.28,.45,.26)}n.use(k,.95),L(n,-.4,.66,2.12,2.23,.32,.27,0,.03),n.use(A,.9),L(n,-.15,.4,2.21,2.33,.15,.13,0,.03),n.use(A,1.1),z(n,M(.15,2.31,0),M(.15,2.72,0),.02,6),z(n,M(-.05,2.31,.09),M(-.05,2.54,.09),.012,5),z(n,M(-.05,2.31,-.09),M(-.05,2.48,-.09),.012,5),n.use(j,1.6),L(n,.12,.18,2.72,2.76,.03,.03,0,.008),n.use(A,.85),B(n,R(0,0,0,.1).map(e=>[e.y,e.z]),V(M(.5,2.27,-.2),M(.3,.95,0).normalize(),M(0,0,1)),M(.95,-.3,0).normalize(),.03,.01,.02);for(let e of s){let t=(t,n)=>M(t,n,e*.5);n.use(k,.9),B(n,[[-.05,1.86],[-.84,1.86],[-1.04,2.6],[-.58,2.66]],t,M(0,0,1),.05,.02,.05),n.use(O,1.3),B(n,[[-.28,2],[-.74,2],[-.88,2.44],[-.62,2.47]],t,M(0,0,1),.068,.01,.068);for(let t of[1,-1]){let r=(n,r)=>M(-.05+(-.58+.05)*n-r,1.86+.8*n,e*.5+t*.051);H(n,[r(.2,.05),r(.9,.05),r(.9,.085),r(.2,.085)],M(0,0,t),.75,.002)}n.use(j,1.05),L(n,-.76,-.62,2.62,2.68,.035,.035,e*.5,.008)}Mt(a,1.54,2.7,.05,e=>q(e)[3],ht);{let e=2.05,t=ht(e)+.05;n.use(A,.75),B(n,R(0,0,0,.24).map(e=>[e.y,e.z]),V(M(e,t,0),M(1,0,0),M(0,0,1)),We,.06,.02,.02),n.use(O,1.2),Qe(n,[[1.8299999999999998,t+.05,t+.2,.18],[2.19,t+.05,t+.2,.18],[2.3499999999999996,t+.05,t+.12,.12]],.03),n.use(A,1);for(let e of[-.07,.07])z(n,M(2.25,t+.14,e),M(2.9099999999999997,t+.14,e),.024,6),z(n,M(2.83,t+.14,e),M(2.9299999999999997,t+.14,e),.032,6)}G(a,[[-5.52,.8,1.34,.56],[-5.38,.8,1.42,.6],[-4.2,.8,1.42,.6],[-3.92,.8,1.3,.52]].map(([e,t,n,r])=>I(e,Ze((t+n)/2,0,(n-t)/2,r,.08))),{along:.6,across:.45,caps:[!0,!0],paint:t=>{let n=t.edge;return n===4?Y:n===0?{style:e()<.25?`double`:`plate`,kind:k,tint:.9+e()*.2,h:.045,lamp:e()<.15?0:void 0}:K(e,t,{light:.25,lamps:.12})}});{let e=(e,t)=>M(-5.52,t,e);n.use(k,1.6),W(i,B(n,[[-.48,.86],[.48,.86],[.48,1.26],[-.48,1.26]],e,N,.05,.016,.03),N,k,{cell:`number`,paint:.12,right:M(0,0,1),fill:.62}),H(n,[e(-.44,1.29),e(.44,1.29),e(.44,1.315),e(-.44,1.315)],N,.9,.006)}{let e=[[-3.62,1.72],[-4.08,1.36],[-5.3,1.36],[-5.52,2.95],[-4.76,3.02]],t=(e,t)=>M(e,t,0);n.use(O,1.1),B(n,e,t,M(0,0,1),.085,.03,.085),n.use(k,1.1),B(n,[[-4.25,1.6],[-5.2,1.52],[-5.36,2.6],[-4.72,2.64]],t,M(0,0,1),.11,.02,.11);for(let e of s){let t=(t,n)=>M(-3.62+(-4.76+3.62)*t-n,1.72+1.3*t,e*.086);H(n,[t(.08,.06),t(.92,.06),t(.92,.1),t(.08,.1)],M(0,0,e),.9,.003)}n.use(j,1.6),L(n,-5.22,-5,2.96,3.02,.04,.04,0,.01)}await t();for(let r of s){let o=t=>{let n=t.edge,r=t.c;if(n===7||n===0&&r.x<1.5||n===3&&r.x>-2.85&&r.x<-.8||(n===1||n===2)&&r.x>-4.4&&r.x<.9||n===3&&r.y>-.05&&r.x>-4.7&&r.x<.6)return Y;let i=K(e,t,{lamps:.08,light:n<=2||n===3&&r.y>.25?.85:.06,bays:.08});return t.n.x>.35&&r.y<.3&&i.kind===k&&(i.kind=O,i.tint=1+e()*.25),n===3&&i.style===`plate`&&t.len>.35&&e()<.08&&(i.decal={cell:e()<.5?`maint`:`vent`,paint:.75,fill:.7}),n===3&&i.style===`plate`&&e()<.15&&(i.lamp=e()<.5?1:3,i.lampTint=.7),i};G(a,[-4.8,-4.4,-2.4,-.4,1.2,2.1,2.75].map(e=>xt(e,r)),{along:.8,across:.6,caps:[!0,!0],paint:o});let[s,c]=jt(a,xt(-4.8,r,.985),xt(-5.35,r,.985),.07,e=>e.edge===7?Y:e.edge===0?{style:`plate`,kind:k,tint:.88,h:.05}:o(e));W(i,[s[0],s[1],c[1],c[0]],N,A,{cell:`hazard`,paint:1,right:M(0,0,1),fill:.86,stretch:1.3}),await t();{let e=e=>bt(e)[1],t=(t,n)=>M(t,n,r*e(t)),a=M(-(e(-1.75)-e(-1.85))/.1,0,r).normalize();n.use(k,.82);let o=B(n,[[-2.8,-.6],[-.85,-.6],[-.85,-.1],[-2.8,-.1]],t,a,.055,.018);W(i,o,a,k,{cell:`code`,paint:.85,right:M(r,0,0),fill:.5,offset:.1}),W(i,o,a,k,{cell:`serial`,paint:.7,right:M(r,0,0),fill:.86,offset:-.32})}{[[-4.3,-2.7,.92],[-2.6,-.95,.8],[-.85,.85,.9]].forEach(([e,t,i])=>{n.use(k,i),St(n,r,e,t,.075,.35)});let e=(e,t)=>xt(-.9-.35*[0,.15,.4,.62,1][e]+t,r)[e].clone().addScaledVector([M(0,1,0),M(0,.924,.383*r),M(0,.707,.707*r),M(0,.383,.924*r)][e],.012);for(let t of[1,2])H(n,[e(t,-.016),e(t,.016),e(t+1,.016),e(t+1,-.016)],M(0,.6,.6*r),.85,0)}{let e=M(.8,.05,r*.6).normalize(),t=new u().crossVectors(We,e).normalize(),i=new u().crossVectors(e,t).normalize(),a=M(2.4,0,r*1.86);n.use(O,1.3),B(n,[[-.56,-.5],[.56,-.5],[.56,.4],[-.56,.4]],V(a,t,i),e,.14,.04,.26);let o=V(a.clone().addScaledVector(e,.14),t,i),s=[];for(let e of[-.36,-.12,.12,.36])for(let t of[.2,-.07])s.push(o(e,t));Pt(n,s,t,i,e,.098,1),H(n,[o(-.46,-.4),o(.46,-.4),o(.46,-.35),o(-.46,-.35)],e,.9,.006)}G(a,[-4.3,-1.1,.6,1.5].map(e=>Tt(e,r)),{along:.8,across:.55,caps:[!0,!0],paint:t=>{let n=t.edge,r=t.c;return n===3||n===0&&(ut(r,-3.15,-1.8,1.15,2.1)||ut(r,-1.35,-.4,1.1,2.15))?Y:n===0?{style:e()<.22?`double`:`plate`,kind:k,tint:.86+e()*.14,h:.05,lamp:e()<.1?0:void 0}:K(e,t,{light:n===4?.1:.5,lamps:.1})}});{let e=e=>wt(e)[2],t=(t,n)=>M(t,e(t),r*n),a=M(-(e(-2.3)-e(-2.5))/.2,1,0).normalize();n.use(k,.95),W(i,B(n,[[-3.1,1.2],[-1.85,1.2],[-1.85,2.05],[-3.1,2.05]],t,a,.05,.016),a,k,{cell:`emblem`,paint:.8,right:M(0,0,1),fill:.82}),n.use(A,.65),B(n,[[-1.3,1.15],[-.45,1.15],[-.45,2.1],[-1.3,2.1]],t,a,.04,.015);let o=[];for(let e of[-1.08,-.67])for(let n of[1.31,1.52,1.73,1.94])o.push(t(e,n).addScaledVector(a,.04));Pt(n,o,M(1,0,0),M(0,0,r),a,.085,.85)}n.use(A,.8);for(let e=0;e<9;e++){let t=-4.78+e*.062;L(n,t,t+.026,.94,1.16,.72,.72,r*1.7,.006)}n.use(O,1.1);for(let e of[.98,2.42])L(n,-4.8,-4.24,.94,1.19,.035,.035,r*e,.012);G(a,[[-4.3,-1.08,.36],[-3.9,-1.2,.5],[-.5,-1.2,.5],[-.1,-1.08,.36]].map(([e,t,n])=>I(e,Ze((t-.98)/2,r*1.85,(-.98-t)/2,n,.05))),{along:.75,across:.45,caps:[!0,!0],paint:t=>t.edge===0?Y:K(e,t,{lamps:.05})});for(let[e,t]of[[-3.45,-2.55],[-1.75,-.85]]){let i=(e,t)=>M(e,-1.2,r*t),a=M(0,-1,0);n.use(Ie,1),B(n,[[e,1.55],[t,1.55],[t,2.15],[e,2.15]],i,a,.012,.004,.01),n.use(Re,.5),n.quadN(i(e+.05,1.6).setY(-1.215),i(t-.05,1.6).setY(-1.215),i(t-.05,2.1).setY(-1.215),i(e+.05,2.1).setY(-1.215),a),n.use(A,.7);for(let i=e+.08;i<t-.05;i+=.11)L(n,i,i+.03,-1.25,-1.2,.25,.25,r*1.85,.004)}ft(n,M(.4,bt(.4)[3]-.01,r*1.6),M(0,-1,0),.06),ft(n,M(-4.55,bt(-4.55)[3]-.01,r*2.45),M(0,-1,0),.06),await t()}for(let t of s){let r=t>0?0:1;G(a,[2.85,3.85,4.6].map(e=>Dt(e,t)),{along:.65,across:.6,caps:[!1,!1],paint:t=>{let n=t.edge;if(n===1){let n=e(),i={style:n<.28?`double`:n<.34?`bay`:`plate`,kind:e()<.82?k:O,tint:e()<.15?.64:.8+e()*.2,h:.05};return t.span===0&&t.u>.5&&t.u<.85&&!It[r]&&(It[r]=!0,i.style=`plate`,i.kind=k,i.decal={cell:`nostep`,paint:.75,right:M(0,0,1),fill:.5}),i}return n===2?{style:`plate`,kind:O,tint:1.05,h:.035,lamp:t.span===1||e()<.5?0:void 0,lampTint:.6}:K(e,t,{lamps:.04})}});let i=[1.25,1.45,1.45,1.25];G(a,[4.5,4.58,5.1,5.18].map((e,n)=>{let r=Dt(4.6,t,i[n]).map(n=>n.setZ(t*e));return r[0].x+=.25,r[1].x+=.16,r[3].x-=.2,r}),{along:.6,across:.4,caps:[!0,!0],base:O,paint:t=>t.span===1?{...K(e,t,{lamps:0,bays:0}),style:`plate`}:Y});{let e=.26,r=M(0,Math.cos(e),t*Math.sin(e)),i=new u().crossVectors(M(1,0,0),r),a=V(M(0,.36,t*4.84),M(1,0,0),r);n.use(O,1.15),B(n,[[-4.15,0],[-5.45,0],[-5.74,.82],[-5.22,.86]],a,i,.035,.012,.035),n.use(k,.88),B(n,[[-4.6,.1],[-5.36,.1],[-5.52,.62],[-5.18,.64]],a,i,.05,.01,.05);for(let e of[1,-1]){let t=(t,n)=>a(-4.15+(-5.22+4.15)*t-n,.86*t).addScaledVector(i,e*.036);H(n,[t(.15,.04),t(.9,.04),t(.9,.07),t(.15,.07)],i.clone().multiplyScalar(e),.75,.002)}n.use(j,1),B(n,[[-5.48,.84],[-5.34,.85],[-5.34,.9],[-5.48,.89]],a,i,.02,0,.02)}H(n,[M(-5.3,-.04,t*5.185),M(-4,-.04,t*5.185),M(-4,-.01,t*5.185),M(-5.3,-.01,t*5.185)],M(0,0,t),.6,.004),ft(n,M(-2.96,0,t*4.84),M(1,0,0),.05);for(let e of[4.72,4.96])o.push(dt(n,-5.8,.05,t*e,.05,-5.5))}await t(),G(a,[-5.2,-3.8,-1.2,1.4,3.4,4.8,5.75].map(kt),{along:.8,across:.55,caps:[!0,!0],paint:t=>{let n=t.edge;if(n===0||n===3&&t.c.x>-3.15&&t.c.x<.75)return Y;let r=K(e,t,{lamps:.03});return(n===1||n===5)&&r.style===`plate`&&t.len>.4&&e()<.12&&(r.decal={cell:e()<.5?`warn`:`arrows`,paint:.75,fill:.5}),r}}),G(a,[[-3.5,-1.42,.28],[-3.1,-1.52,.4],[.7,-1.52,.4],[1.1,-1.42,.28]].map(([e,t,n])=>I(e,Ze((t-1.3)/2,0,(-1.3-t)/2,n,.05))),{along:.75,across:.45,caps:[!0,!0],paint:t=>t.edge===0||t.edge===4&&t.c.x>-2.75&&t.c.x<-.35?Y:K(e,t,{lamps:.04})});{let e=(e,t)=>M(e,-1.52,t),t=M(0,-1,0);n.use(O,1.25);let r=B(n,[[-2.7,-.32],[-.4,-.32],[-.4,.32],[-2.7,.32]],e,t,.03,.012);for(let e of[-.26,.26])W(i,[M(-2.62,0,e-.03),M(-.48,0,e-.03),M(-.48,0,e+.03),M(-2.62,0,e+.03)].map(e=>e.setY(r[0].y)),t,O,{cell:`hazard`,paint:1,right:M(1,0,0),fill:1,stretch:2.2});for(let[e,t]of[[-2.6,-.22],[-2.6,.22],[-.5,-.22],[-.5,.22]])n.use(j,.6),L(n,e-.02,e+.02,r[0].y-.012,r[0].y+.003,.02,.02,t,.004);let a=e=>F(Ot,e)[1];for(let e of s)for(let t=-4.6;t<4.4;t+=1.8){if(t>-3.4&&t<1)continue;let r=a(t)+.04,i=e*(F(Ot,t)[2]+.002);H(n,[M(t,r-.012,i),M(t+.5,r-.012,i),M(t+.5,r+.012,i),M(t,r+.012,i)],M(0,0,e),.45,.002)}}await t();{let e=At(gt(-5.45),.13).map(e=>[e.z,e.y]);n.use(O,.95),B(n,e,(e,t)=>M(-5.28,t,e),N,.05,.025,.25);let t=(e,t)=>M(-5.33,t,e);n.use(O,1.25);for(let e of[.5,-.48])B(n,[[-.62,e],[.62,e],[.62,e+.05],[-.62,e+.05]],t,N,.025,.008,.01);W(i,[t(-.4,-.32),t(.4,-.32),t(.4,.4),t(-.4,.4)],N,O,{cell:`emblem`,paint:.85,right:M(0,0,1),fill:.92}),W(i,[t(-.42,-.68),t(.42,-.68),t(.42,-.6),t(-.42,-.6)],N,O,{cell:`hazard`,paint:1,right:M(0,0,1),fill:1,stretch:1.6}),n.use(A,.9);for(let e of[-.56,.56])B(n,[[e-.06,-.64],[e+.06,-.64],[e+.06,-.52],[e-.06,-.52]],t,N,.07,.015,.01);for(let e of s)H(n,[M(-5.31,-.5,e*.862),M(-5.31,-.5,e*.888),M(-5.31,.42,e*.888),M(-5.31,.42,e*.862)],N,.95,0),n.use(j,1.2),B(n,[[e*.28,.6],[e*.34,.6],[e*.34,.64],[e*.28,.64]],t,N,.01,0,.005);H(n,[M(-5.31,.722,-.4),M(-5.31,.722,.4),M(-5.31,.746,.4),M(-5.31,.746,-.4)],N,.95,0)}for(let e of s){let t=At(xt(-5.35,e,.985),.072).map(e=>[e.z,e.y]);n.use(O,.9),B(n,t,(e,t)=>M(-4.95,t,e),N,.03,.01,.1);let r=(e,t)=>M(-4.98,t,e),a=[[1.38,.24],[1.52,.1],[2.32,.1],[2.46,.24],[2.46,.52],[2.32,.66],[1.52,.66],[1.38,.52]];n.use(A,.9),a.forEach(([t,i],o)=>{let[s,c]=a[(o+1)%a.length];Nt(n,r(e*t,i),r(e*s,c),N,.05,.22)}),n.use(Ie,1),B(n,a.map(([t,n])=>[e*t,n]),r,N,.004,0,.004);for(let t of[.25,.51])for(let r of[1.56,1.8,2.04,2.28])o.push(dt(n,-5.17,t,e*r,.07,-4.96));n.use(O,1.3),W(i,B(n,[[e*1.36,-.62],[e*2.48,-.62],[e*2.48,-.04],[e*1.36,-.04]],r,N,.06,.016,.01),N,O,{cell:`emblem`,paint:.8,right:M(0,0,1),fill:.78});for(let t of[1.3,2.54])H(n,[r(e*(t-.013),-.55),r(e*(t+.013),-.55),r(e*(t+.013),-.12),r(e*(t-.013),-.12)],N,.9,.004)}for(let e of[-.15,.15])dt(n,-5.34,-1,e,.07,-5.15);for(let e of s){let t=e=>wt(e)[2];for(let[r,i]of[[-3.62,1.62],[-.05,1.5]])pt(n,M(r,t(r)+.05,e*i),.17);n.use(A,.85);let r=t=>e*(F(Ot,t)[2]+.035);z(n,M(-3.7,-1.1,r(-3.7)),M(1.3,-1.1,r(1.3)),.03,6),z(n,M(-3.5,-1.2,r(-3.5)),M(.9,-1.2,r(.9)),.022,6);let i=t=>e*(J(t)[2]+.035);z(n,M(-3.3,1.05,i(-3.3)),M(.6,1.05,i(.6)),.026,6),n.use(Le,1.1);for(let t=-3.4;t<1.2;t+=.62)L(n,t,t+.06,-1.24,-1.04,.035,.035,r(t)+e*.005,.01);for(let e=-3.1;e<.5;e+=.7)L(n,e,e+.06,1,1.09,.035,.035,i(e),.01);n.use(O,1.2),Qe(n,[[-4.5,-.42,.36,.1,e*3.1],[-1.4,-.36,.3,.1,e*3.07],[-1.05,-.18,.12,.06,e*3.05]],.03),n.use(k,.85);for(let t of[-4.1,-3.15,-2.2])L(n,t,t+.55,-.3,.26,.05,.05,e*3.18,.012);n.use(A,1);for(let t of[.66,.94])z(n,M(-3,.08,e*(4.18+t)),M(-2.4,.08,e*(4.18+t)),.011,5)}{let e=F(Ot,4.9)[1];n.use(A,.9),B(n,R(0,0,0,.15).map(e=>[e.y,e.z]),V(M(4.95,e,0),M(1,0,0),M(0,0,1)),M(0,-1,0),.05,.02,.02),n.use(Ie,1),B(n,R(0,0,0,.1).map(e=>[e.y,e.z]),V(M(4.95,e-.05,0),M(1,0,0),M(0,0,1)),M(0,-1,0),.04,.02,.01),n.use(j,.5),B(n,R(0,0,0,.035).map(e=>[e.y,e.z]),V(M(4.95,e-.09,0),M(1,0,0),M(0,0,1)),M(0,-1,0),.006,0,.004)}let f=e=>{let t=new re;return t.setAttribute(`position`,new r(e.pos,3)),t.setAttribute(`aMat`,new r(e.mat,3)),e.uv&&t.setAttribute(`aUv`,new r(e.uv,2)),t.computeBoundingSphere(),t};return{hull:f(n),decals:f(i),engines:o}}var It=[!1,!1],Lt=`
  precision highp float;
  varying vec2 vUv;
  // Loop bound from a uniform (5) so Direct3D keeps a loop rather than unrolling it (see bake.ts).
  uniform int uLoop;
  float h21(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  void main() {
    // 4 x 4 cells a tile, each split at random into small panels (a k-d split, so it tiles).
    vec2 p = vUv * 4.0;
    vec2 cell = floor(p);
    vec2 lo = cell;
    vec2 hi = cell + 1.0;
    float id = h21(mod(cell, 4.0) + 0.37);
    for (int i = 0; i < uLoop; i++) {
      vec2 size = hi - lo;
      float fi = float(i);
      float r = h21(vec2(id * 61.7 + 0.3, fi * 1.37 + 0.7));
      if (i > 1 && r < 0.2) break;
      bool cutX = size.x > size.y * 1.6 ? true : (size.y > size.x * 1.6 ? false : r > 0.5);
      float t = 0.28 + 0.44 * h21(vec2(id * 13.1 + 2.1, fi * 3.3 + 1.1));
      if (cutX) {
        float m = mix(lo.x, hi.x, t);
        if (p.x < m) { hi.x = m; id = h21(vec2(id * 7.3, 1.0 + fi)); } else { lo.x = m; id = h21(vec2(id * 7.3, 5.0 + fi)); }
      } else {
        float m = mix(lo.y, hi.y, t);
        if (p.y < m) { hi.y = m; id = h21(vec2(id * 7.3, 9.0 + fi)); } else { lo.y = m; id = h21(vec2(id * 7.3, 13.0 + fi)); }
      }
    }
    vec2 size = hi - lo;
    vec2 q = (p - lo) / size;
    vec2 dEdge = min(p - lo, hi - p);
    float edge = min(dEdge.x, dEdge.y);
    // Fine seams: about a texel and a half.
    float seam = smoothstep(0.004, 0.013, edge);
    float type = h21(vec2(id * 3.1, 7.7));
    float plateH = 0.56 + 0.1 * h21(vec2(id * 5.7, 2.2));
    float height = plateH;
    float albedo = 0.9 + 0.1 * h21(vec2(id * 9.1, 4.4));
    float rough = 0.32 + 0.36 * h21(vec2(id * 2.9, 8.8));
    float lamp = 0.0;
    bool longX = size.x > size.y;
    float acrossQ = longX ? q.y : q.x;
    float alongQ = longX ? q.x : q.y;
    float alongLen = longX ? size.x : size.y;
    float acrossLen = longX ? size.y : size.x;
    float rim = min(edge / 0.05, 1.0);
    if (type < 0.1) {
      // A small vent: slats inside a recessed frame.
      float inset = step(0.045, edge);
      float slat = smoothstep(0.35, 0.5, abs(fract(alongQ * alongLen * 22.0) - 0.5) * 2.0);
      height = mix(plateH, 0.3 + 0.25 * slat, inset);
      albedo *= mix(1.0, 0.55, inset);
      rough = mix(rough, 0.6, inset);
    } else if (type < 0.2) {
      // A raised block.
      float inner = smoothstep(0.03, 0.045, edge);
      height = plateH + 0.16 * inner;
    } else if (type < 0.26 && acrossLen < 0.34) {
      // A strip of ports along a narrow panel, some lit.
      float slot = floor(alongQ * alongLen * 10.0);
      float ports = step(0.3, fract(alongQ * alongLen * 10.0)) * step(abs(acrossQ - 0.5) * acrossLen, 0.028);
      lamp = ports * step(0.5, h21(vec2(id * 4.4, slot)));
      height = plateH - 0.12 * ports;
      albedo *= 0.75;
    } else if (type < 0.4) {
      // An access hatch: an inset outline, two flush handles.
      float ring = step(0.05, edge) * (1.0 - step(0.064, edge));
      vec2 hq = abs(q - 0.5) * size;
      float handle = step(hq.x, 0.02) * step(abs(hq.y - 0.04), 0.008);
      height = plateH - 0.2 * ring - 0.08 * handle;
      albedo *= 1.0 - 0.3 * ring;
    } else {
      // A plain panel with a bolt row inside each long edge.
      float edgeDist = min(acrossQ, 1.0 - acrossQ) * acrossLen;
      float bolts = step(abs(edgeDist - 0.026), 0.007) * step(0.55, fract(alongQ * alongLen * 28.0));
      height += 0.1 * bolts;
      albedo *= 1.0 - 0.12 * bolts;
    }
    height += 0.04 * (1.0 - rim) * seam;
    // A little variation along the hull, kept faint: the ship is new.
    float lane = floor(vUv.x * 128.0);
    float wear = h21(vec2(lane, 3.3)) * smoothstep(0.5, 1.0, h21(vec2(lane, floor(vUv.y * 8.0))));
    albedo *= 1.0 - 0.07 * wear;
    height = mix(0.28, height, seam);
    albedo *= mix(0.5, 1.0, seam);
    rough = mix(0.8, rough, seam);
    gl_FragColor = vec4(height, albedo, rough, lamp);
  }
`;async function Rt(e,t){let n=new a(512,512,{type:c,wrapS:x,wrapT:x,minFilter:C,magFilter:o,generateMipmaps:!0,depthBuffer:!1,anisotropy:4});return n.texture.name=`title-ship-panels`,await ve(e,n,Lt,{uLoop:{value:5}},{strips:2,pace:t}),n}var zt=`
  attribute vec3 aMat;
  #ifdef DECAL
  attribute vec2 aUv;
  varying vec2 vUv;
  #endif
  varying vec3 vPosW;
  varying vec3 vLocal;
  varying vec3 vMat;
  void main() {
    vLocal = position;
    vMat = aMat;
    #ifdef DECAL
    vUv = aUv;
    #endif
    vec4 world = modelMatrix * vec4(position, 1.0);
    vPosW = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`,Bt=`
  precision highp float;
  uniform sampler2D uPanel;
  #ifdef DECAL
  uniform sampler2D uMarks;
  varying vec2 vUv;
  #endif
  uniform vec3 uKeyDir;
  uniform vec3 uKeyColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uBounceDir;
  uniform vec3 uBounceColor;
  uniform vec3 uPlanetCenter;
  uniform float uPlanetRadius;
  uniform vec3 uPlanetLight;
  uniform vec3 uEngineA;
  uniform vec3 uEngineB;
  uniform vec3 uEngineC;
  uniform vec3 uEngineColor;
  uniform vec3 uLampColor;
  uniform vec3 uFillDir;
  uniform vec3 uFillColor;
  uniform float uPower;
  uniform float uBump;
  uniform float uFade;
  uniform float uDetailScale;
  varying vec3 vPosW;
  varying vec3 vLocal;
  varying vec3 vMat;

  const float PI = 3.14159265;

  // What the metal reflects: space, Kethra below with its lit side and limb haze, the sun.
  vec3 environment(vec3 p, vec3 r, float rough) {
    vec3 oc = p - uPlanetCenter;
    float b = dot(oc, r);
    float c = dot(oc, oc) - uPlanetRadius * uPlanetRadius;
    float disc = b * b - c;
    vec3 col = vec3(0.003, 0.005, 0.011);
    if (disc > 0.0 && b < 0.0) {
      vec3 hn = normalize(oc + r * (-b - sqrt(disc)));
      float lit = smoothstep(-0.2, 0.45, dot(hn, uPlanetLight));
      col = mix(vec3(0.004, 0.012, 0.018), vec3(0.07, 0.16, 0.14), lit);
      float graze = 1.0 - clamp(dot(hn, -r), 0.0, 1.0);
      col += vec3(0.07, 0.15, 0.3) * pow(graze, 5.0) * (0.25 + lit);
    } else {
      // Off the limb: the atmosphere's glow, by how close the ray passes.
      float closest = b < 0.0 ? sqrt(max(dot(oc, oc) - b * b, 0.0)) : length(oc);
      float h = (closest - uPlanetRadius) / (uPlanetRadius * 0.035);
      col += vec3(0.08, 0.2, 0.42) * exp(-max(h, 0.0)) * 0.9;
    }
    float s = max(dot(r, uSunDir), 0.0);
    float sharp = mix(320.0, 10.0, rough);
    col += uSunColor * pow(s, sharp) * (sharp * 0.004 + 0.05);
    return col;
  }

  float engineGlow(vec3 e, vec3 ln) {
    vec3 d = e - vLocal;
    float dd = dot(d, d);
    return max(dot(ln, d * inversesqrt(dd)), 0.0) / (1.0 + dd * 0.8);
  }

  void main() {
    float kind = vMat.x;
    float tint = vMat.y;
    float seed = vMat.z;

    if (kind > 4.5) {
      // Light strips, the chambers, the cores: light, not lit.
      vec3 e;
      if (kind < 5.5) e = mix(uLampColor, vec3(0.86, 0.93, 1.0), clamp(tint - 1.0, 0.0, 1.0)) * (0.7 + 2.6 * min(tint, 1.0) + 2.0 * max(tint - 1.0, 0.0));
      else if (kind < 6.5) e = uEngineColor * tint * tint * 2.3 * uPower;
      else e = mix(uEngineColor, vec3(1.0), 0.6) * 2.6 * uPower;
      gl_FragColor = vec4(e * uFade, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      return;
    }

    // Flat normals from the triangle itself, turned toward us (back faces are culled).
    vec3 V = normalize(cameraPosition - vPosW);
    vec3 dpx = dFdx(vPosW);
    vec3 dpy = dFdy(vPosW);
    vec3 nG = normalize(cross(dpx, dpy));
    float facing = dot(nG, V) < 0.0 ? -1.0 : 1.0;
    nG *= facing;
    vec3 ln = normalize(cross(dFdx(vLocal), dFdy(vLocal))) * facing;

    // The panel sheet, box-projected in ship space by the face's own axis, at two scales.
    vec3 an = abs(ln);
    vec2 uv = an.x > max(an.y, an.z) ? vLocal.zy : (an.y > an.z ? vLocal.xz : vLocal.xy);
    uv = uv * uDetailScale + vec2(seed * 7.31, seed * 3.17);
    vec4 s = texture2D(uPanel, uv);
    vec4 s2 = texture2D(uPanel, uv * 0.43 + vec2(0.37, 0.61));
    // The bump reads a mip down, so the seams stay crisp without sparkling where the sheet is minified.
    float height = texture2D(uPanel, uv, 1.0).r * 0.75 + s2.r * 0.25;

    // Bump from the sheet's height, through screen derivatives (no tangents).
    vec3 r1 = cross(dpy, nG);
    vec3 r2 = cross(nG, dpx);
    float det = dot(dpx, r1);
    vec3 grad = sign(det) * (dFdx(height) * r1 + dFdy(height) * r2);
    vec3 n = normalize(abs(det) * nG - grad * uBump * (kind > 0.5 && kind < 1.5 ? 0.5 : 1.0));

    float isPlate = 1.0 - step(0.5, kind);
    float isLight = step(0.5, kind) * (1.0 - step(1.5, kind));
    float isFrame = step(1.5, kind) * (1.0 - step(2.5, kind));
    float isMetal = step(2.5, kind) * (1.0 - step(3.5, kind));
    float isHeat = step(3.5, kind);
    vec3 base = vec3(0.038, 0.04, 0.046) * isPlate + vec3(0.105, 0.11, 0.12) * isLight + vec3(0.01, 0.011, 0.013) * isFrame
      + vec3(0.1, 0.104, 0.112) * isMetal + vec3(0.048, 0.048, 0.054) * isHeat;
    float metal = 0.55 * isPlate + 0.22 * isLight + 0.7 * isFrame + 0.88 * isMetal + 0.75 * isHeat;
    float rough = 0.44 * isPlate + 0.6 * isLight + 0.36 * isFrame + 0.42 * isMetal + 0.55 * isHeat;
    // Panels differ a little: the ship is built from parts, all of them new.
    float plateShade = 0.82 + 0.22 * s.g * (0.8 + 0.2 * s2.g);
    float alpha = 1.0;
    #ifdef DECAL
    vec4 mark = texture2D(uMarks, vUv);
    base = mark.rgb * tint * 0.6;
    metal = 0.05;
    rough = 0.55;
    plateShade = 1.0;
    alpha = mark.a;
    #else
    base *= tint;
    #endif
    base *= plateShade;
    rough = clamp(rough + 0.3 * (s.b - 0.5), 0.18, 0.9);
    // Seams and undersides are in shade.
    float ao = mix(0.45, 1.0, smoothstep(0.2, 0.5, height)) * mix(0.55, 1.0, smoothstep(-0.95, 0.15, ln.y));

    float NdV = clamp(dot(n, V), 1e-3, 1.0);
    vec3 F0 = mix(vec3(0.04), base * 2.4 + 0.05, metal);
    vec3 diffuse = base * (1.0 - metal);

    // Key light: high on the left.
    float NdL = max(dot(n, uKeyDir), 0.0);
    vec3 H = normalize(uKeyDir + V);
    float NdH = max(dot(n, H), 0.0);
    float a = rough * rough;
    float a2 = a * a;
    float dd = NdH * NdH * (a2 - 1.0) + 1.0;
    float D = a2 / (PI * dd * dd);
    float k = (rough + 1.0) * (rough + 1.0) * 0.125;
    float G = (NdL / (NdL * (1.0 - k) + k)) * (NdV / (NdV * (1.0 - k) + k));
    vec3 F = F0 + (1.0 - F0) * pow(1.0 - clamp(dot(H, V), 0.0, 1.0), 5.0);
    vec3 spec = D * G * F / max(4.0 * NdL * NdV, 1e-3);
    vec3 col = (diffuse + spec) * uKeyColor * NdL * mix(0.6, 1.0, ao);

    // Reflections of the sky, Kethra and the sun.
    vec3 R = reflect(-V, n);
    vec3 Fe = F0 + (max(vec3(1.0 - rough), F0) - F0) * pow(1.0 - NdV, 5.0);
    col += environment(vPosW, R, rough) * Fe * ao;

    // Kethra's bounce from below.
    float bounce = max(dot(n, uBounceDir) * 0.8 + 0.2, 0.0);
    col += (diffuse + F0 * 0.25) * uBounceColor * bounce * ao;
    // A cool fill from our side, so the flank toward us reads, and a soft sheen on its metal.
    float NdF = max(dot(n, uFillDir), 0.0);
    vec3 Hf = normalize(uFillDir + V);
    col += (diffuse + F0 * pow(max(dot(n, Hf), 0.0), 24.0) * 1.4) * uFillColor * NdF * ao;
    // The sun's rim from behind, catching edges and chamfers.
    float rim = pow(1.0 - NdV, 3.0) * max(dot(n, uSunDir) + 0.25, 0.0);
    col += uSunColor * rim * (0.05 + 0.3 * metal + 0.15 * isLight) * ao;

    // The engines light the stern blue.
    float glow = engineGlow(uEngineA, ln) + engineGlow(uEngineB, ln) + engineGlow(uEngineC, ln) * 0.4;
    col += uEngineColor * glow * uPower * 0.6 * (diffuse * 2.0 + F0 * 0.5);

    // Lit ports from the panel sheet, on some of the dark plates.
    col += uLampColor * s.a * isPlate * step(0.6, fract(seed * 13.7)) * 1.4;

    // The black recess material with a tint below 1 is inside something: that much of the light reaches it.
    col *= mix(1.0, min(tint, 1.0), isFrame);

    gl_FragColor = vec4(col * uFade, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`,Vt=`
  attribute vec3 aNozzle;
  attribute vec4 aShape;
  uniform float uLength;
  varying vec2 vShape;
  varying float vKind;
  varying float vSeed;
  void main() {
    vec3 p0 = (modelMatrix * vec4(aNozzle, 1.0)).xyz;
    vec3 axisL = mat3(modelMatrix) * vec3(-1.0, 0.0, 0.0);
    float scale = length(axisL);
    vec3 axis = axisL / scale;
    vShape = aShape.xy;
    vKind = aShape.w;
    vSeed = aNozzle.z * 3.7 + aNozzle.y * 1.3;
    float r = aShape.z * scale;
    if (aShape.w < 0.5) {
      // The plume: a ribbon along the engine's axis, turned about it to face the camera.
      float along = aShape.x;
      vec3 toCam = normalize(cameraPosition - p0);
      vec3 side = normalize(cross(axis, toCam));
      float width = r * mix(1.0, 1.8, along);
      vec3 world = p0 + axis * along * uLength * r + side * aShape.y * width;
      gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
    } else {
      // The glow in the cell's mouth: a quad facing the camera.
      vec4 mv = viewMatrix * vec4(p0 + axis * r * 0.1, 1.0);
      mv.xy += aShape.xy * r * 2.2;
      gl_Position = projectionMatrix * mv;
    }
  }
`,Ht=`
  precision highp float;
  uniform float uPower;
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uFade;
  varying vec2 vShape;
  varying float vKind;
  varying float vSeed;
  float h11(float p) {
    p = fract(p * 0.1031);
    p *= p + 33.33;
    p *= p + p;
    return fract(p);
  }
  float n11(float x) {
    float i = floor(x);
    float f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(h11(i), h11(i + 1.0), f);
  }
  void main() {
    vec3 col;
    if (vKind < 0.5) {
      // Clamped here, not trusted from the vertices: MSAA samples the varying past its ends, and pow() of
      // a negative is NaN, which High's bloom spread over the whole title.
      float along = clamp(vShape.x, 0.0, 1.0);
      float across = vShape.y;
      float core = exp(-across * across * 26.0);
      float sheath = exp(-across * across * 5.0) * smoothstep(1.0, 0.7, abs(across));
      float fall = pow(1.0 - along, 2.2) * smoothstep(0.0, 0.02, along);
      // Streaks flowing out of the nozzle.
      float flow = along * 16.0 - uTime * 7.0 + vSeed;
      float streak = 0.72 + 0.28 * n11(flow + across * 2.5) + 0.14 * n11(along * 41.0 - uTime * 17.0 + across * 6.0 + vSeed);
      float hot = exp(-along * 14.0) * smoothstep(0.0, 0.03, along);
      col = uColor * (sheath * 0.3 + core * 0.8) * fall * streak + vec3(0.4, 0.74, 1.0) * core * hot * 0.45;
    } else {
      float r = length(vShape);
      float k = exp(-r * r * 26.0) * 0.5 + exp(-r * 5.0) * 0.18;
      k *= smoothstep(1.0, 0.6, r);
      col = mix(uColor, vec3(0.7, 0.9, 1.0), exp(-r * r * 200.0)) * k;
    }
    gl_FragColor = vec4(col * uPower * uFade, 1.0);
  }
`;function Ut(e){let t=[],n=[],i=[],a=0;for(let r of e){for(let e=0;e<=10;e++){let i=e/10;for(let e of[-1,1])t.push(r.at.x,r.at.y,r.at.z),n.push(i,e,r.r,0)}for(let e=0;e<10;e++){let t=a+e*2;i.push(t,t+1,t+3,t,t+3,t+2)}a+=22;for(let[e,i]of[[-1,-1],[1,-1],[1,1],[-1,1]])t.push(r.at.x,r.at.y,r.at.z),n.push(e,i,r.r,1);i.push(a,a+1,a+2,a,a+2,a+3),a+=4}let o=new re;return o.setAttribute(`position`,new r(Array(t.length).fill(0),3)),o.setAttribute(`aNozzle`,new r(t,3)),o.setAttribute(`aShape`,new r(n,4)),o.setIndex(i),o}async function Wt(e,t){let r=()=>t.pace?.()??Promise.resolve(),[i,a]=await Promise.all([Rt(e,t.pace),rt()]);e.initTexture(a),It[0]=It[1]=!1;let o=await Ft(oe(373239),r),{engines:c}=o,l=new n(.1,.38,1),u={value:1},d={value:1},f={value:Ve},p={value:0},m={uPanel:{value:i.texture},uMarks:{value:a},uKeyDir:{value:t.keyDir},uKeyColor:{value:new n(1,.9,.78).multiplyScalar(2.8)},uFillDir:{value:t.fillDir},uFillColor:{value:new n(.36,.5,.7)},uSunDir:{value:t.sunDir},uSunColor:{value:new n(1,.86,.7).multiplyScalar(2.2)},uBounceDir:{value:t.bounceDir},uBounceColor:{value:new n(.24,.46,.5)},uPlanetCenter:{value:t.planetCenter},uPlanetRadius:{value:t.planetRadius},uPlanetLight:{value:t.planetLight},uEngineA:{value:M(-5.5,.38,-1.92)},uEngineB:{value:M(-5.5,.38,1.92)},uEngineC:{value:M(-5.6,-.95,0)},uEngineColor:{value:l},uLampColor:{value:new n(.3,.72,1)},uPower:u,uBump:{value:.013},uDetailScale:{value:.42},uFade:p},h=new T({vertexShader:zt,fragmentShader:Bt,uniforms:m}),g=new y(o.hull,h);g.name=`title-ship-hull`,g.frustumCulled=!1;let _=new T({vertexShader:zt,fragmentShader:Bt,uniforms:m,defines:{DECAL:1},transparent:!0,depthWrite:!1,polygonOffset:!0,polygonOffsetFactor:-2,polygonOffsetUnits:-2}),v=new y(o.decals,_);v.name=`title-ship-markings`,v.frustumCulled=!1,v.renderOrder=1;let b={value:0},x=new y(Ut(c),new T({vertexShader:Vt,fragmentShader:Ht,uniforms:{uLength:f,uPower:d,uTime:b,uColor:{value:l},uFade:p},transparent:!0,depthWrite:!1,blending:2}));x.name=`title-ship-plumes`,x.frustumCulled=!1,x.renderOrder=5;let S=new s;S.add(g,v,x);let C=new s;return C.name=`title-ship`,C.add(S),{group:C,update(e,t){let n=e,r=1-t;S.position.set(Math.sin(n*.21)*.1*r,(Math.sin(n*.29+1.1)*.07+Math.sin(n*.11)*.05)*r,Math.sin(n*.17+2)*.12*r),S.rotation.set(Math.sin(n*.19+.4)*.022*r,Math.sin(n*.13+1.3)*.012*r,Math.sin(n*.23+2.2)*.01*r),b.value=e;let i=1+.035*Math.sin(n*11.3)+.025*Math.sin(n*17.9+1);u.value=(Ue+.6*t)*i,d.value=t*i,f.value=Ve*(He+.7*t)},setFade(e){p.value=e},dispose(){i.dispose(),a.dispose(),o.hull.dispose(),o.decals.dispose(),h.dispose(),_.dispose(),x.geometry.dispose(),x.material.dispose()}}}var Gt=`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`,Kt=`
  precision highp float;
  uniform sampler2D tDiffuse;
  uniform vec2 uTan;
  uniform vec3 uBH;
  uniform float uRs;
  uniform float uFar;
  uniform float uReach;
  uniform vec3 uDiskX;
  uniform vec3 uDiskN;
  uniform vec3 uDiskZ;
  uniform float uDiskIn;
  uniform float uDiskOut;
  uniform float uDiskGain;
  uniform float uDiskHeat;
  uniform float uTime;
  uniform int uSteps;
  uniform vec2 uBhUv;
  uniform vec3 uShock;
  uniform vec3 uImplode;
  uniform float uFlash;
  uniform float uSwirl;
  uniform float uCA;
  uniform float uRing;
  uniform float uShift;
  uniform float uEat;
  uniform float uHaze;
  varying vec2 vUv;

  // Sine-free hash and value noise (a sine hash bands on some GPUs).
  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash12(i);
    float b = hash12(i + vec2(1.0, 0.0));
    float c = hash12(i + vec2(0.0, 1.0));
    float d = hash12(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  // The scene as the sky at infinity: mirrored past its edges, so a bent ray that leaves the frame
  // still finds sky, continuous with what is beside it.
  vec3 sky(vec2 uv) {
    uv = 1.0 - abs(1.0 - mod(uv, 2.0));
    return texture2D(tDiffuse, uv).rgb;
  }

  // Ember red through gold and white to blue-white: the disk's colour by (shifted) temperature.
  vec3 heat(float t) {
    vec3 c = mix(vec3(0.5, 0.05, 0.01), vec3(1.0, 0.32, 0.05), smoothstep(0.0, 0.35, t));
    c = mix(c, vec3(1.0, 0.7, 0.3), smoothstep(0.3, 0.7, t));
    c = mix(c, vec3(1.0, 0.94, 0.84), smoothstep(0.65, 1.05, t));
    c = mix(c, vec3(0.7, 0.83, 1.0), smoothstep(1.05, 1.7, t));
    return c;
  }

  // The disk's light where a ray crosses its plane at hit (r from the centre, Rs units), the ray
  // travelling along vel (away from the camera; the light comes the other way).
  vec4 disk(vec3 hit, float r, vec3 vel) {
    float x = dot(hit, uDiskX);
    float z = dot(hit, uDiskZ);
    float ang = atan(z, x);
    // Keplerian shear: inner rings lap the outer ones, so streaks wind into spirals.
    float rot = ang + uTime * 5.0 * pow(r, -1.5);
    float lr = log(r);
    float streak = 0.5 + 0.5 * sin(rot * 3.0 + lr * 9.0);
    streak *= 0.62 + 0.38 * sin(rot * 7.0 - lr * 16.0 + 1.7);
    vec2 q = vec2(cos(rot), sin(rot)) * r;
    float n = vnoise(q * 1.6) * 0.6 + vnoise(q * 4.3 + 7.3) * 0.4;
    float dens = mix(0.15, 1.0, streak) * mix(0.35, 1.5, n);
    float edge = smoothstep(uDiskIn, uDiskIn * 1.3, r) * (1.0 - smoothstep(uDiskOut * 0.5, uDiskOut, r));
    // Thin-disk temperature, normalised: 1 just outside the inner edge, falling as r^-3/4.
    float xr = uDiskIn / r;
    float temp = pow(xr, 0.75) * pow(max(1.0 - sqrt(xr * 0.97), 0.0), 0.25) * 2.0;
    // Orbital speed (fraction of c) and the Doppler factor toward the camera, with the climb out of the well.
    float beta = clamp(sqrt(0.5 / max(r - 1.0, 0.25)), 0.0, 0.7);
    vec3 orbit = normalize(cross(uDiskN, hit));
    float cosT = dot(orbit, -normalize(vel));
    float dop = sqrt(1.0 - beta * beta) / (1.0 - beta * cosT);
    float g = dop * sqrt(max(1.0 - 1.0 / r, 0.0));
    // Beaming as g^3, eased so the receding side still glows.
    float boost = mix(1.0, g * g * g, 0.72);
    vec3 col = heat(temp * mix(1.0, g, 0.85) * uDiskHeat) * (0.25 + 2.2 * temp * temp) * boost;
    float a = clamp(dens * edge * 1.4, 0.0, 1.0);
    return vec4(col * dens * uDiskGain * 2.0, a);
  }

  // The far-field bending, faded beyond uReach.
  float farBend(float b) {
    return (2.0 / b + 2.945 / (b * b)) / (1.0 + b * b / (uReach * uReach));
  }

  void main() {
    float aspect = uTan.x / uTan.y;
    vec2 toAspect = vec2(aspect, 1.0);
    vec2 dS = (vUv - uBhUv) * toAspect;
    float rS = length(dS);
    vec2 nS = rS > 1e-5 ? dS / rS : vec2(0.0);

    // Screen-space bends first: they change which way the pixel looks.
    vec2 uv = vUv;
    // The shockwave after the birth: a refracting ring running outward.
    float sw = (rS - uShock.x) / uShock.z;
    uv -= nS / toAspect * uShock.y * sw * exp(-sw * sw);
    // The light-ring that converges on the point before it opens.
    float iw = (rS - uImplode.x) / uImplode.z;
    float implodeRing = exp(-iw * iw);
    uv += nS / toAspect * uImplode.y * 0.015 * iw * implodeRing;
    // Frame dragging, stylised: the picture turns about the hole, faster near it.
    vec2 rel = (uv - uBhUv) * toAspect;
    float sa = uSwirl / (1.0 + dot(rel, rel) * 14.0);
    float cs = cos(sa);
    float sn = sin(sa);
    rel = vec2(rel.x * cs - rel.y * sn, rel.x * sn + rel.y * cs);
    // Heat shimmer around the point before the birth.
    rel += uHaze * 0.004 * vec2(vnoise(vUv * 38.0 + uTime * 3.1) - 0.5, vnoise(vUv * 38.0 - uTime * 2.7 + 9.1) - 0.5) / (0.05 + rS * 6.0);
    uv = uBhUv + rel / toAspect;

    vec2 ndc = uv * 2.0 - 1.0;
    vec3 dir = normalize(vec3(ndc.x * uTan.x, ndc.y * uTan.y, -1.0));
    vec3 outDir = dir;
    vec4 glow = vec4(0.0);
    bool lost = false;
    float b = 1e6;

    if (uRs > 1e-6) {
      vec3 pos = -uBH / uRs;
      float along = dot(-pos, dir);
      vec3 closest = pos + dir * along;
      b = length(closest);
      vec3 toward = b > 1e-6 ? -closest / b : vec3(0.0);
      if (along > 0.0 && b < uFar) {
        float R = uFar + 1.0;
        float S = sqrt(max(R * R - b * b, 0.0));
        vec3 p = pos + dir * max(along - S, 0.0);
        vec3 v = dir;
        float h2 = b * b;
        float r = length(p);
        vec3 acc = -1.5 * h2 * p / pow(r, 5.0);
        for (int i = 0; i < uSteps; i++) {
          r = length(p);
          if (r < 1.0) {
            lost = true;
            break;
          }
          if (r > R && dot(p, v) > 0.0) break;
          float dt = clamp((r - 0.92) * 0.24, 0.015, 1.2);
          vec3 prev = p;
          v += 0.5 * acc * dt;
          p += v * dt;
          float r2 = dot(p, p);
          acc = -1.5 * h2 * p / (r2 * r2 * sqrt(r2));
          v += 0.5 * acc * dt;
          float y0 = dot(prev, uDiskN);
          float y1 = dot(p, uDiskN);
          if (y0 * y1 < 0.0 && glow.a < 0.985) {
            vec3 hit = mix(prev, p, y0 / (y0 - y1));
            float rh = length(hit);
            if (rh > uDiskIn && rh < uDiskOut) {
              vec4 c = disk(hit, rh, v);
              glow.rgb += (1.0 - glow.a) * c.rgb * c.a;
              glow.a += (1.0 - glow.a) * c.a;
            }
          }
        }
        // Out of steps close in: it was circling the photon sphere, as good as lost.
        if (!lost && r < 2.0) lost = true;
        // The bending the march leaves out, beyond its sphere at both ends: for this force the part
        // inside a chord of half-length S is S (2 S^2 + 3 b^2) / (2 R^3) of the whole.
        float inside = S * (2.0 * S * S + 3.0 * b * b) / (2.0 * R * R * R);
        outDir = normalize(normalize(v) + toward * farBend(max(b, 1e-3)) * (1.0 - inside));
        outDir = normalize(mix(outDir, normalize(dir + toward * farBend(max(b, 1e-3))), smoothstep(uFar - 1.5, uFar, b)));
      } else if (along > 0.0) {
        outDir = normalize(dir + toward * farBend(b));
      }
    }

    vec3 col = vec3(0.0);
    if (!lost) {
      vec3 d = outDir;
      // Bent past 90 degrees: look the mirrored way, dimmer.
      float back = smoothstep(-0.2, 0.3, d.z);
      d.z = min(-abs(d.z), -0.06);
      vec2 suv = vec2(d.x / (-d.z) / uTan.x, d.y / (-d.z) / uTan.y) * 0.5 + 0.5;
      // The colour split follows the bending, capped at a few pixels: uncapped, the Einstein ring's huge
      // bends split into rainbow bands.
      vec2 split = (suv - uv) * uCA;
      split *= min(1.0, 0.005 / max(length(split), 1e-6));
      col.r = sky(suv + split).r;
      col.g = sky(suv).g;
      col.b = sky(suv - split).b;
      col *= 1.0 - 0.55 * back;
    }
    // Rays grazing the photon sphere circle it a different number of times from one pixel to the next,
    // which reads as glitter: just outside the shadow they fade into the photon ring's glow.
    float graze = smoothstep(2.62, 3.15, b);
    col *= graze;
    col = col * (1.0 - glow.a) + glow.rgb * mix(0.55, 1.0, graze);
    float ring = (b - 2.68) * 3.2;
    col += vec3(1.0, 0.86, 0.66) * exp(-ring * ring) * uRing;
    col += vec3(0.6, 0.78, 1.0) * implodeRing * uImplode.y * 1.1;
    col += vec3(1.0, 0.93, 0.85) * uFlash * (exp(-rS * rS * 160.0) * 4.0 + exp(-rS * rS * 7.0) * 0.12);
    col *= mix(vec3(1.0), vec3(0.62, 0.86, 1.55), uShift);
    col *= 1.0 - uEat;
    gl_FragColor = vec4(col, 1.0);
  }
`,qt=class extends v{uniforms={tDiffuse:{value:null},uTan:{value:new l(1,1)},uBH:{value:new u(0,0,-50)},uRs:{value:0},uFar:{value:12},uReach:{value:40},uDiskX:{value:new u(1,0,0)},uDiskN:{value:new u(0,1,0)},uDiskZ:{value:new u(0,0,1)},uDiskIn:{value:3},uDiskOut:{value:10},uDiskGain:{value:0},uDiskHeat:{value:1},uTime:{value:0},uSteps:{value:72},uBhUv:{value:new l(.5,.5)},uShock:{value:new u(-1,0,.05)},uImplode:{value:new u(-1,0,.03)},uFlash:{value:0},uSwirl:{value:0},uCA:{value:0},uRing:{value:0},uShift:{value:0},uEat:{value:0},uHaze:{value:0}};material=new T({vertexShader:Gt,fragmentShader:Kt,uniforms:this.uniforms,depthTest:!1,depthWrite:!1});quad=new w(this.material);constructor(){super(),this.needsSwap=!0}render(e,t,n){this.uniforms.tDiffuse.value=n.texture,e.setRenderTarget(this.renderToScreen?null:t),this.quad.render(e)}compile(e){let t=this.quad._mesh,n=new g(-1,1,1,-1,0,1),r=e.getRenderTarget(),i=new a(4,4,{type:f});e.setRenderTarget(i);let o;try{o=e.compileAsync(t,n)}finally{e.setRenderTarget(r)}return o.finally(()=>i.dispose())}dispose(){this.material.dispose(),this.quad.dispose()}},Jt=`
  uniform vec3 uWellPos;
  uniform vec3 uWellAxis;
  uniform vec3 uWellPosV;
  uniform vec3 uWellAxisV;
  uniform vec4 uWell;
  // 1 once the vertex is inside the swallowed ball (bhFall puts it on the centre).
  float bhGone = 0.0;
  vec3 bhFall(vec3 p, vec3 c, vec3 ax) {
    vec3 d = p - c;
    float r = length(d);
    bhGone = r * sqrt(r) <= uWell.x ? 1.0 : 0.0;
    float rn = pow(max(r * sqrt(r) - uWell.x, 0.0), 2.0 / 3.0);
    float k = r > 1e-4 ? rn / r : 0.0;
    float h = dot(d, ax);
    vec3 pl = (d - ax * h) * k;
    float a = uWell.y * pow(uWell.w / (rn + uWell.w), 1.5);
    pl = pl * cos(a) + cross(ax, pl) * sin(a);
    return c + pl + ax * (h * k * mix(1.0, k, uWell.z));
  }
  vec4 bhWell(vec4 w) {
    if (uWell.x <= 0.0 && uWell.y == 0.0) return w;
    return vec4(bhFall(w.xyz / w.w, uWellPos, uWellAxis), 1.0);
  }
  vec4 bhWellView(vec4 mv) {
    if (uWell.x <= 0.0 && uWell.y == 0.0) return mv;
    return vec4(bhFall(mv.xyz / mv.w, uWellPosV, uWellAxisV), 1.0);
  }
`,Yt=/gl_Position\s*=\s*projectionMatrix\s*\*\s*viewMatrix\s*\*\s*([^;]+);/g,Xt=/gl_Position\s*=\s*projectionMatrix\s*\*\s*(mv)\s*;/g,Zt=` if (bhGone > 0.5) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);`;function Qt(){let e={uWellPos:{value:new u},uWellAxis:{value:new u(0,1,0)},uWellPosV:{value:new u},uWellAxisV:{value:new u(0,1,0)},uWell:{value:new i(0,0,0,4)}},t=new d,n=new u,r=new u,a=new u,o=new u;return{uniforms:e,patch(t){let n=0,r=new Set;return t.traverse(t=>{let i=t,a=Array.isArray(i.material)?i.material:i.material?[i.material]:[];for(let i of a){if(r.has(i)||!i.isShaderMaterial)continue;r.add(i);let a=i;if(a.vertexShader.includes(`bhWell`))continue;let o=t.isPoints?Zt:``,s=a.vertexShader.replace(Yt,`gl_Position = projectionMatrix * viewMatrix * bhWell($1);${o}`).replace(Xt,`gl_Position = projectionMatrix * bhWellView($1);${o}`);if(s===a.vertexShader)continue;let c=s.indexOf(`void main`);a.vertexShader=s.slice(0,c)+Jt+s.slice(c),Object.assign(a.uniforms,e),a.needsUpdate=!0,n++}a.some(e=>r.has(e))&&(t.frustumCulled=!1)}),n},sync(n){n.updateMatrixWorld(),e.uWellPosV.value.copy(e.uWellPos.value).applyMatrix4(n.matrixWorldInverse),t.setFromMatrix4(n.matrixWorldInverse),e.uWellAxisV.value.copy(e.uWellAxis.value).applyMatrix3(t).normalize()},displace(t,i){let s=e.uWell.value;if(s.x<=0&&s.y===0)return i.copy(t);let c=e.uWellPos.value;r.copy(e.uWellAxis.value),n.subVectors(t,c);let l=n.length(),u=Math.max(l*Math.sqrt(l)-s.x,0)**(2/3),d=l>1e-4?u/l:0,f=n.dot(r);a.copy(n).addScaledVector(r,-f).multiplyScalar(d);let p=s.y*(s.w/(u+s.w))**1.5;return o.crossVectors(r,a),a.multiplyScalar(Math.cos(p)).addScaledVector(o,Math.sin(p)),i.copy(c).add(a).addScaledVector(r,f*d*(1+(d-1)*s.z))}}}var $t=`
  attribute float aSeed;
  uniform float uPixelRatio;
  uniform float uTime;
  uniform vec3 uCentre;
  varying float vHeat;
  varying float vSeed;
  void main() {
    vec3 world = position;
    float r = length(position - uCentre);
    vHeat = clamp(1.0 - r / 60.0, 0.0, 1.0);
    vSeed = aSeed;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
    // Size by distance; a little twinkle so streams shimmer rather than slide.
    float tw = 0.75 + 0.25 * sin(uTime * (6.0 + aSeed * 9.0) + aSeed * 40.0);
    gl_PointSize = clamp((26.0 + 30.0 * aSeed) / max(gl_Position.w, 0.5), 1.0, 9.0) * uPixelRatio * tw;
  }
`,en=`
  uniform float uGlow;
  varying float vHeat;
  varying float vSeed;
  void main() {
    vec2 c = gl_PointCoord * 2.0 - 1.0;
    float d = dot(c, c);
    if (d > 1.0) discard;
    float core = exp(-d * 5.0);
    vec3 cool = vec3(1.0, 0.36, 0.08);
    vec3 hot = vec3(1.0, 0.86, 0.62);
    vec3 col = mix(cool, hot, vHeat) * (0.6 + 1.6 * vHeat) * (0.5 + vSeed);
    gl_FragColor = vec4(col * core * uGlow, 1.0);
  }
`;function tn(e,t,n){let r=oe(727748),i=new Float32Array(n*3),a=new Float32Array(n),o=new u().crossVectors(t,new u(0,0,1)).normalize();o.lengthSq()<.5&&o.set(1,0,0);let s=new u().crossVectors(t,o).normalize(),c=new u;for(let l=0;l<n;l++){let n=5*14**r(),u=(r()<.5?0:Math.PI)+Math.log(n)*2.2+(r()-.5)*1.6,d=(r()-.5)*n*.32;c.copy(e).addScaledVector(o,Math.cos(u)*n).addScaledVector(s,Math.sin(u)*n).addScaledVector(t,d),i.set([c.x,c.y,c.z],l*3),a[l]=r()}let l=new re;l.setAttribute(`position`,new _(i,3)),l.setAttribute(`aSeed`,new _(a,1));let d={value:0},f={value:0},p=new T({vertexShader:$t,fragmentShader:en,uniforms:{uGlow:d,uTime:f,uCentre:{value:e.clone()},uPixelRatio:{value:Math.min(window.devicePixelRatio,2)}},transparent:!0,depthWrite:!1,blending:2}),m=new ee(l,p);return m.name=`singularity-embers`,m.frustumCulled=!1,m.renderOrder=6,m.visible=!1,{points:m,set(e,t){d.value=e,f.value=t,m.visible=e>.001},dispose(){l.dispose(),p.dispose()}}}var nn=e=>{let t=me(e)-1;return 1+2.9*t*t*t+1.9*t*t},rn=new u(1,0,0),an=.3,on=3,sn=.35,cn=1.8,ln=class{lens=new qt;well=Qt();shipWell=Qt();embers;active=!1;t=0;speed=1;gentle=!1;hooks=null;resolveDone=null;cuesFired=new Set;centre;axis;diskX=new u;diskZ=new u;lowTier;grade={...ie.title,cool:[...ie.title.cool],warm:[...ie.title.warm]};gradeHot={exposure:.86,knee:.66,shoulder:.85,gamma:1.06,toe:0,cool:[.86,.93,1.12],warm:[1.22,.96,.78],vignette:.52};diskTime=0;swirlPhase=0;shipSwirl=0;rs=0;shake=new l;shakeAmp=0;lookBlend=0;fall=0;fovExtra=0;roll=0;eat=0;shockR=-1;shockA=0;pull=0;shipStart=null;tumbleAxis=new u(.3,.8,-.5).normalize();v3=new u;v3b=new u;q=new b;q2=new b;m3=new d;holeView=new u;frameOut={t:0,x:0,y:0,horizon:0,shockRadius:0,shockAmp:0,shakeX:0,shakeY:0,pull:0,eat:0};constructor(e){this.centre=e.centre.clone(),this.axis=e.axis.clone().normalize(),this.lowTier=e.lowTier,this.diskX.crossVectors(this.axis,new u(0,0,1)).normalize(),this.diskX.lengthSq()<.5&&this.diskX.set(1,0,0),this.diskZ.crossVectors(this.diskX,this.axis).normalize();for(let e of[this.well,this.shipWell])e.uniforms.uWellPos.value.copy(this.centre),e.uniforms.uWellAxis.value.copy(this.axis),e.uniforms.uWell.value.set(0,0,0,6);this.embers=tn(this.centre,this.axis,e.lowTier?900:1600),this.lens.uniforms.uSteps.value=e.lowTier?64:90}prepare(e,t){for(let t of e)this.well.patch(t);this.well.patch(this.embers.points),this.shipWell.patch(t)}lensReady=!1;linking=null;prelink(e){if(this.linking)return;let t=()=>new Promise(e=>window.setTimeout(e,sn*1e3));this.linking=this.lens.compile(e).then(t,t)}held=0;start(e,t,n){return this.hooks=e,this.gentle=n,this.speed=n?cn:1,this.active=!0,this.t=0,this.lens.enabled=!1,e.setScreenEffect(this.lens),this.prelink(t),this.linking.then(()=>this.lensReady=!0),new Promise(e=>this.resolveDone=e)}hurry(){this.active&&this.t>fe.birth+.3&&(this.speed=Math.max(this.speed,3))}advance(e){if(!this.active)return;!this.lensReady&&this.t>=an&&this.held<on&&(this.held+=e,e=0),this.lens.enabled=this.lensReady||this.held>=on;let t=e*this.speed;this.t+=t;let n=this.t,r=fe,i=this.gentle;for(let e of Object.keys(r))n>=r[e]&&!this.cuesFired.has(e)&&(this.cuesFired.add(e),this.hooks?.onCue?.(e));let a=D(n,r.haze,r.birth),o=n-r.birth,s=o>=0,c=D(n,r.birth,r.plunge),l=D(n,r.plunge,r.horizon),u=this.lens.uniforms;this.rs=s?(.035+.5*nn(o/.34)+.8*E(c))*(1+4.2*l**2.1):.002+.035*a*a,u.uRs.value=this.rs,u.uDiskGain.value=s?E(o/(r.peak-r.birth))*(1-.35*l):0,u.uDiskOut.value=4+9*E(o/2.6),u.uDiskHeat.value=.75+.2*c+.25*l,this.diskTime+=t*(.5+1.6*c+7*l),u.uTime.value=this.diskTime,u.uFar.value=Math.max(u.uDiskOut.value+2,9),u.uReach.value=Math.max(3*u.uFar.value,18+60*c*c+400*l);let d=this.lowTier?64:90;u.uSteps.value=Math.round(d*(1-.35*l)),u.uRing.value=s?.85+2.2*Math.exp(-o*5):0;let f=D(n,r.implode,r.birth);u.uHaze.value=i?0:s?.35*Math.exp(-o*.8):a,u.uImplode.value.set(1.25*(1-f)**1.7,f>0&&!s?E(f*1.4):0,.004+.018*(1-f)),u.uFlash.value=s?Math.exp(-o*12):0,this.shockR=s&&!i&&o<2.2?o*1.55:-1,this.shockA=this.shockR>=0?.05*Math.exp(-o*1.5):0,u.uShock.value.set(this.shockR,this.shockA,.045+.07*Math.max(o,0)),u.uSwirl.value=i||!s?0:(.55*E(c)+2.4*l**1.5)*E(o/.5),u.uCA.value=s?.006+.012*c+.05*l+.04*u.uFlash.value:0,u.uShift.value=.6*l**1.5,this.eat=n>=r.horizon?1:D(n,r.horizon-.34,r.horizon)**1.4,u.uEat.value=this.eat;let p=s?1+38*E((o-.15)/(r.plunge-r.birth))**1.5+90*l*l:0;this.swirlPhase+=t*(s?.6+3.5*c+10*l:0),this.well.uniforms.uWell.value.set(p**1.5,this.swirlPhase,s?.85*E(o/3):0,6);let m=D(n,r.shipLost,r.shipLost+1.5),h=34*m**1.6+90*l*l;this.shipSwirl+=t*(m>0?1+4*m:0),this.shipWell.uniforms.uWell.value.set(h**1.5,this.shipSwirl,.6*m,6),this.embers.set(s?E(o/.9)*(1+.8*l)*(1-this.eat):0,this.diskTime),this.pull=E(D(n,r.birth+.4,r.plunge));let g=s?Math.exp(-o*3.2)*.32:0;this.shakeAmp=i?0:g+(s?.015+.07*c+.16*l:a*.006)*(1-this.eat);let _=n;this.shake.set((Math.sin(_*23.1)*.5+Math.sin(_*37.7+1.3)*.3+Math.sin(_*6.3+.4)*.6)*this.shakeAmp,(Math.sin(_*19.7+2.1)*.5+Math.sin(_*41.3+.7)*.3+Math.sin(_*5.1+2.7)*.6)*this.shakeAmp),this.lookBlend=i?0:E(D(n,r.capture,r.capture+1.5)),this.fall=i?0:l**2.2*.6,this.fovExtra=i?0:38*E(l),this.roll=i?0:.12*this.lookBlend+.7*l**1.6+Math.sin(n*7.3)*this.shakeAmp*.08,ce(ie.title,this.gradeHot,E(D(n,r.birth,r.capture)),this.grade),this.grade.exposure+=.4*u.uFlash.value,this.hooks?.setGrade(this.grade),n>=r.end&&this.finish()}driveShip(t,n){if(!this.active||this.gentle)return n;let r=this.t,i=fe;if(r<i.fight)return n;if(!this.shipStart){let n=t.position.clone().sub(this.centre).normalize(),r=new u(0,1,0).addScaledVector(n,-n.y).normalize(),i=new u().crossVectors(n,r),a=new b().setFromRotationMatrix(new e().makeBasis(n,r,i));this.shipStart={p:t.position.clone(),q:t.quaternion.clone(),away:a,awayDir:n}}let a=this.shipStart,o=E(D(r,i.fight,i.fight+1.15));this.q.copy(a.q).slerp(a.away,o),this.q2.setFromAxisAngle(rn,Math.sin(o*Math.PI)*.55),this.q.multiply(this.q2);let s=2.4*E(D(r,i.fight,i.fight+1.7)),c=Math.max(r-i.peak,0),l=3.5*c*c;t.position.copy(a.p).addScaledVector(a.awayDir,s-l);let d=D(r,i.fight,i.shipLost)*.06;t.position.x+=Math.sin(r*47)*d,t.position.y+=Math.sin(r*53+1)*d;let f=Math.max(r-i.shipLost,0);if(f>0&&(this.q2.setFromAxisAngle(this.tumbleAxis,2.25*f*f),this.q.premultiply(this.q2)),t.quaternion.copy(this.q),r<i.shipLost)return Math.min(1,D(r,i.fight,i.fight+.18))*(.92+.08*Math.sin(r*61));let p=D(r,i.shipLost,i.shipLost+.6),m=Math.sin(r*38)*Math.sin(r*23+1.7)>.05?1:.15;return(1-p)*m}applyCamera(e,t,n){this.active&&(this.fall>0&&(this.v3.copy(this.centre).sub(e.position),e.position.addScaledVector(this.v3,this.fall)),this.v3b.copy(t).lerp(this.centre,this.lookBlend),e.up.set(0,1,0),e.lookAt(this.v3b),e.translateX(this.shake.x*.25),e.translateY(this.shake.y*.25),e.rotateZ(this.roll),e.rotateX(this.shake.y*.012),e.rotateY(this.shake.x*.012),e.fov=n+this.fovExtra,e.updateProjectionMatrix(),e.updateMatrixWorld())}sync(e){if(!this.active)return;let t=this.lens.uniforms;this.well.sync(e),this.shipWell.sync(e);let n=e.matrixWorldInverse;this.holeView.copy(this.centre).applyMatrix4(n),t.uBH.value.copy(this.holeView),this.m3.setFromMatrix4(n),t.uDiskN.value.copy(this.axis).applyMatrix3(this.m3).normalize(),t.uDiskX.value.copy(this.diskX).applyMatrix3(this.m3).normalize(),t.uDiskZ.value.copy(this.diskZ).applyMatrix3(this.m3).normalize();let r=Math.tan(m.degToRad(e.fov/2)),i=r*e.aspect;t.uTan.value.set(i,r);let a=Math.min(this.holeView.z,-.001),o=this.holeView.x/-a/i,s=this.holeView.y/-a/r;t.uBhUv.value.set(o*.5+.5,s*.5+.5);let c=window.innerWidth,l=window.innerHeight,u=this.holeView.length(),d=Math.atan(Math.min(2.598*this.rs/Math.max(u,.001),50)),f=this.frameOut;f.t=this.t,f.x=(o*.5+.5)*c,f.y=(.5-s*.5)*l,f.horizon=Math.tan(Math.min(d,1.5))/r*l*.5,f.shockRadius=this.shockR>=0?this.shockR*l:0,f.shockAmp=this.shockA*l,f.shakeX=this.shake.x*26,f.shakeY=this.shake.y*26,f.pull=this.pull,f.eat=this.eat,this.hooks?.onFrame?.(f)}finish(){if(!this.resolveDone)return;let e=this.resolveDone;this.resolveDone=null,e()}dispose(){this.active&&this.hooks?.setScreenEffect(null),this.active=!1,this.finish(),this.lens.dispose(),this.embers.dispose()}},un=40,dn=Math.tan(m.degToRad(un/2)),fn=16/9*dn,X=Math.PI/180,pn=new u(1,0,0);function Z(e,t,n=new u){return n.set((2*e-1)*fn,(1-2*t)*dn,-1).normalize()}function mn(e,t){return new l((2*e-1)*fn,(1-2*t)*dn)}var Q={planetRadius:6e3,limb:[[.32,.74],[.62,.37],[1,.14]],sunAt:[.635,.355],sunLift:.9,lightTowardCamera:.42,isilthe:{at:[.89,.15],distance:17e3,angularRadius:6.2},moon:{at:[.425,.43],distance:9e3,angularRadius:1.45},band:{from:[.42,-.08],to:[1.02,.6],knot:[.7,.2]},dustDrift:[.25,-.12,1]},hn={nose:[.585,.53],noseDistance:30,stern:[.8,.66],sternDistance:20,roll:-8},$={delay:2,distance:34,speed:60,tau:.15,drift:.2,driftTau:120,composedAt:3,turn:16,turnDistance:26,bank:10,plumeHold:.35,plumeFade:.6,clearance:8},gn={at:[.555,.3],distance:55,tilt:9,roll:-13},_n=!1,vn={pool:[[2.3,`chunky`,5],[1.8,`angular`,5],[1.5,`elongated`,4],[1.2,`chunky`,4],[1,`angular`,4],[.85,`elongated`,4],[.7,`chunky`,3],[.6,`angular`,3],[.5,`elongated`,3],[.42,`chunky`,3],[.35,`angular`,2],[.3,`chunky`,2]],distance:[11,70],bandTop:.8,bandDepth:.12,crossing:[26,60],sink:[-.02,.1],approach:[0,.12],spin:[.04,.1],seed:42366},yn={area:[-.7,.78,-.05,.9],heading:[Math.PI+.08,Math.PI+.22],first:5,every:[8,10.5],seconds:1.1,travel:.85,length:[.55,.75],width:.022,brightness:9},bn={count:11,countLow:9,distance:[7,70],size:[.0072,.0155],drift:[.008,.016],driftAt:25,parallax:.35,spin:[.15,.7],seed:912146},xn=[[`kethra_day.jpg`,!0],[`kethra_night.jpg`,!0],[`clouds.jpg`,!1],[`isilthe_day.jpg`,!0],[`isilthe_night.jpg`,!0],[`isilthe_ring.png`,!0]];function Sn(){for(let[e,t]of xn)be(e,t);pe()}var Cn=.6,wn=e=>e<0?0:e>1?1:e,Tn=e=>e*e*(3-2*e),En=class{kind=`TitleScene`;usesAO=!1;grade=ie.title;needsEnvironment=!1;governed=!1;scene=new ne;camera=new S(un,window.innerWidth/window.innerHeight,.5,4e4);onFirstFrame=null;detail=null;sky;hero;worlds=[];moon;rocks;debris;ship;fx;singularity=null;baseFov=un;sunSeen=new u;light=new u;elapsed=0;firstFrame=!0;disposed=!1;yaw=0;leaveT=-1;onLeft=null;lowTier=!1;shipScale=1;pose={position:new u,quaternion:new b,forward:new u,up:new u,side:new u};flightClock=-$.delay;thrust=1;turnQ=new b;bankQ=new b;offset=new u;scratchW=new u;lookTarget=new u;async init(e){let t=ue();if(!t)throw Error(`TitleScene needs the engine`);let r=t.renderer;this.lowTier=t.getQualityTier()===`low`,this.scene.background=new n(330002);let[i,a,o]=Q.limb.map(([e,t])=>Z(e,t)),s=new u().crossVectors(a.clone().sub(i),o.clone().sub(i)).normalize();s.dot(Z(1,1))<0&&s.negate();let c=Math.acos(m.clamp(i.dot(s),-1,1)),l=Q.planetRadius,d=s.clone().multiplyScalar(l/Math.sin(c)),f=Z(...Q.sunAt),p=f.clone().sub(s.clone().multiplyScalar(f.dot(s))).normalize(),h=c+Q.sunLift*X;this.sunSeen.copy(s).multiplyScalar(Math.cos(h)).addScaledVector(p,Math.sin(h)).normalize(),this.light.copy(this.sunSeen).lerp(s.clone().negate(),Q.lightTowardCamera).normalize();let g=Z(.85,.95),_=Z(...gn.at).multiplyScalar(gn.distance),v=_.clone().normalize(),y=new u(0,1,0).addScaledVector(v,-v.y).normalize().multiplyScalar(Math.cos(gn.tilt*X)).addScaledVector(v,-Math.sin(gn.tilt*X)).applyAxisAngle(v,gn.roll*X).normalize();this.singularity=new ln({centre:_,axis:y,lowTier:this.lowTier});let b=()=>e?.breathe()??Promise.resolve(),x=performance.now(),S=e=>{se(`title:${e}`,x),x=performance.now()},C=Q.band,w=xe(r,b),ee=ye(r,w.then(e=>e.texture),{from:mn(...C.from),to:mn(...C.to),core:mn(...C.knot)},{stars:this.lowTier?4200:8e3,pace:b}),te=this.sunSeen.clone().add(new u(0,.6,0)).normalize(),ne=new u(-.45,.35,.82).normalize(),re=Wt(r,{keyDir:te,sunDir:this.sunSeen,bounceDir:g,fillDir:ne,planetCenter:d,planetRadius:l,planetLight:this.light,pace:b}),[T,ie]=await Promise.all([w,ee]);this.detail=T,this.sky=ie,this.scene.add(this.sky.group),S(`bakes`),await e?.tick(),this.hero=Me({radius:l,center:d,sunDir:this.light,glareDir:this.sunSeen,day:be(`kethra_day.jpg`,!0),night:be(`kethra_night.jpg`,!0),clouds:be(`clouds.jpg`,!1),detail:T.texture,segments:this.lowTier?160:224}),this.scene.add(this.hero.group);let ae=this.light.clone().multiplyScalar(1e7),oe=Q.isilthe,ce=we.find(e=>e.id===`isilthe`),E=Z(...oe.at).multiplyScalar(oe.distance),D=_e({...ce,radius:oe.distance*Math.sin(oe.angularRadius*X)},E,ae,this.camera);D.group.rotation.set(0,0,Math.PI+.06),this.scene.add(D.group),this.worlds.push(D);let fe=Q.moon;this.moon=Fe({position:Z(...fe.at).multiplyScalar(fe.distance),radius:fe.distance*Math.sin(fe.angularRadius*X),light:this.light,detail:T.texture}),this.scene.add(this.moon.mesh),S(`planets`),await e?.tick(),(_n||le.reduced)&&(this.flightClock=$.composedAt),this.solveShip();let pe={tanH:fn,tanV:dn},me={sunDir:this.light,rimDir:this.sunSeen,bounceDir:g},ge=vn;this.rocks=await de({...ge,...me,pool:ge.pool.map(([e,t,n])=>[e,t,this.lowTier?Math.min(n,4):n]),avoid:{points:this.flightPath(2),clearance:$.clearance},view:pe,pace:()=>e?.tick()??Promise.resolve()}),this.scene.add(this.rocks.mesh),this.debris=he({...bn,...me,count:this.lowTier?bn.countLow:bn.count,view:pe}),this.scene.add(this.debris.group),S(`rocks`),await e?.tick(),this.ship=await re,this.flyShip(this.flightClock),this.scene.add(this.ship.group),S(`ship`);let ve=new u(...Q.dustDrift).normalize().multiplyScalar(1.1);this.fx=Ce({sunDir:this.sunSeen,coreDistance:3e4,dust:{count:this.lowTier?110:240,boxMin:new u(-16,-11,-42),boxSize:new u(40,22,38),stream:ve},meteors:yn}),this.fx.setMeteors(!le.reduced),this.scene.add(this.fx.group),this.scene.add(this.singularity.embers.points),this.singularity.prepare([this.rocks.mesh,this.debris.group,this.fx.group],this.ship.group),S(`singularity`),this.sky.setReveal(1,1),this.hero.setReveal(1,1);for(let e of this.worlds)e.setFade(1);this.moon.setFade(1),this.rocks.setFade(1),this.debris.setFade(1),this.ship.setFade(1),this.fx.setGlare(1),this.fx.setDust(.9),this.frame(window.innerWidth/window.innerHeight),this.placeCamera(0),S(`fx`),await Se(),S(`maps`)}solveShip(){let t=Z(...hn.nose).multiplyScalar(hn.noseDistance),n=Z(...hn.stern).multiplyScalar(hn.sternDistance),r=t.sub(n);this.shipScale=r.length()/(6-Be),r.normalize();let i=new u(0,1,0).addScaledVector(r,-r.y).normalize().applyAxisAngle(r,hn.roll*X),a=new u().crossVectors(r,i),o=this.pose;o.quaternion.setFromRotationMatrix(new e().makeBasis(r,i,a)),o.position.copy(n).addScaledVector(r,-Be*this.shipScale),o.forward.copy(r),o.up.copy(i),o.side.crossVectors(i,r)}travelled(e){if(e<=0)return 0;let t=$,n=t.distance/t.speed-t.tau,r=e<=n?t.speed*e:t.speed*n+t.speed*t.tau*(1-Math.exp(-(e-n)/t.tau));return t.drift*t.driftTau*(1-Math.exp(-e/t.driftTau))+r}pathOffset(e,t){let{forward:n,side:r}=this.pose;if(e<=0)return t.copy(n).multiplyScalar(-e),0;let i=$.turn*X,a=$.turnDistance,o=i/a,s=Math.min(e,a);return t.copy(n).multiplyScalar(-Math.sin(o*s)/o).addScaledVector(r,-(1-Math.cos(o*s))/o),e>a&&t.addScaledVector(n,-Math.cos(i)*(e-a)).addScaledVector(r,-Math.sin(i)*(e-a)),s/a*i}flightPath(e){let t=[],n=this.travelled($.composedAt)-this.travelled(Math.max(this.flightClock,0));for(let r=n;r>-e;r-=e)this.pathOffset(Math.max(r,0),this.offset),t.push(this.pose.position.clone().add(this.offset));return t}flyShip(e){let t=Math.max(e,0),n=this.pathOffset(this.travelled($.composedAt)-this.travelled(t),this.offset),r=this.ship.group;r.position.copy(this.pose.position).add(this.offset),this.turnQ.setFromAxisAngle(this.pose.up,n),this.bankQ.setFromAxisAngle(pn,$.bank*X*(n/($.turn*X))),r.quaternion.copy(this.turnQ).multiply(this.pose.quaternion).multiply(this.bankQ),r.scale.setScalar(this.shipScale);let i=$.distance/$.speed-$.tau;this.thrust=1-Tn(wn((t-i-$.plumeHold)/$.plumeFade))}onEnter(){ae(`title:backdrop`),_n=!0}leave(){return new Promise(e=>{if(this.disposed){e();return}let t=this.onLeft;this.onLeft=()=>{t?.(),e()},this.leaveT<0&&(this.leaveT=0)})}collapse(e){let t=ue();return!this.singularity||this.disposed||!t?Promise.resolve():(this.fx.setMeteors(!1),this.singularity.start({setScreenEffect:e=>t.setScreenEffect(e),setGrade:e=>t.setGrade(e),onFrame:e.onFrame,onCue:e.onCue},t.renderer,le.reduced))}prelink(){let e=ue();e&&!this.disposed&&this.singularity?.prelink(e.renderer)}hurry(){this.singularity?.hurry()}update(e){this.elapsed+=e;let t=this.elapsed;for(let n of this.worlds)n.update(t,e);this.hero.update(t),this.rocks.update(e),this.debris.update(t);let n=this.singularity?.active?this.singularity:null;n?.advance(e),this.flyShip(t+this.flightClock),this.ship.update(t,n?n.driveShip(this.ship.group,this.thrust):this.thrust),n&&this.fx.setDust(.9+.8*wn((n.t-1.2)/2.5));let r=0;if(this.leaveT>=0){this.leaveT+=e;let t=wn(this.leaveT/(le.reduced?.35:Cn));if(this.fx.setVeil(Tn(t)),r=le.reduced?0:t*t*2.4,t>=1&&this.onLeft){let e=this.onLeft;this.onLeft=null,e()}}this.placeCamera(r),n?.applyCamera(this.camera,this.lookTarget,this.baseFov),this.fx.update(this.camera,e,t),this.sky.update(this.camera),n?.sync(this.camera),this.firstFrame&&(this.firstFrame=!1,this.onFirstFrame?.())}placeCamera(e){let t=+!le.reduced,n=this.elapsed;this.camera.position.set(Math.sin(n*.11)*.22*t,Math.sin(n*.083+1.3)*.12*t,Math.sin(n*.061+.6)*.3*t),this.lookTarget.set(Math.sin(this.yaw)*120,0,-Math.cos(this.yaw)*120),e>0&&(this.scratchW.copy(this.lookTarget).sub(this.camera.position).normalize(),this.camera.position.addScaledVector(this.scratchW,e)),this.camera.lookAt(this.lookTarget)}frame(e){let t=Math.max(dn,.36/e);this.camera.fov=2*Math.atan(t)/X,this.baseFov=this.camera.fov,this.camera.aspect=e,this.camera.updateProjectionMatrix(),this.yaw=Math.max(0,Math.atan(fn)-Math.atan(t*e)),this.rocks?.setView(t*e,t),this.debris?.setView(t*e,t)}onResize(e,t){this.frame(e/t)}dispose(){this.disposed=!0;let e=this.onLeft;this.onLeft=null,e?.(),this.singularity?.dispose(),this.detail?.dispose(),this.sky?.dispose(),this.hero?.dispose(),this.moon?.dispose(),this.rocks?.dispose(),this.debris?.dispose(),this.ship?.dispose(),this.fx?.dispose();for(let e of this.worlds)Dn(e.group)}};function Dn(e){e.traverse(e=>{let t=e;t.geometry?.dispose();let n=Array.isArray(t.material)?t.material:t.material?[t.material]:[];for(let e of n)e.dispose()})}export{En as KethraTitleScene,Sn as preloadKethraTitle};