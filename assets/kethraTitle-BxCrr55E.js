import{B as e,Bt as t,Ct as n,D as r,Et as i,Lt as a,Rt as o,St as s,b as c,d as l,gt as u,it as d,lt as f,mt as p,nt as m,rt as h,tt as g,u as _,ut as v,x as y,z as b,zt as x}from"./three-BNW45Bof.js";import{n as ee,t as S}from"./perfMarks-B6nwIo-H.js";import{a as C,i as w,l as T,s as E}from"./spaceSky-uf3nWUWY.js";import{t as D}from"./motion-zn8ofZj3.js";import{a as O,d as te,i as k,m as ne,n as A,r as re,u as ie}from"./boot-JshIVKV6.js";import{a as ae,i as j,r as oe,t as se}from"./bake-f_T7q6kl.js";import{n as ce,t as le}from"./skyFx-Dq0Q4_Hh.js";import{n as ue,r as de,t as M}from"./titleShip-1RZzxdOA.js";var N=`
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
`,P=`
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
`,F=`
  varying vec3 vPosW;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vPosW = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`,I=`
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
`,L=-.0085,R=28e-5,z=2.25;function fe(e){let t=new b;t.name=`title-hero-planet`,t.position.copy(e.center);let a=new r(1,.97,.92).multiplyScalar(2.3),s={uDay:{value:e.day},uNight:{value:e.night},uClouds:{value:e.clouds},uDetail:{value:e.detail},uSunDir:{value:e.sunDir},uSunColor:{value:a},uCloudShift:{value:0},uBumpScale:{value:e.radius*.0014},uNightGlow:{value:e.nightGlow??1.25},uCloudHeight:{value:e.radius*.004},uFade:{value:0}},c=new d(new i(e.radius,e.segments,e.segments/2),new n({vertexShader:N,fragmentShader:P,uniforms:s}));c.name=`title-hero-surface`,c.rotation.y=z;let l=new b;l.rotation.set(.32,0,-.42),l.add(c),t.add(l);let u=e.radius*.0075,f={uCenter:{value:e.center},uR:{value:e.radius},uH:{value:u},uSunDir:{value:e.sunDir},uGlareDir:{value:e.glareDir},uSunColor:{value:new r(1,1,1).multiplyScalar(1.15)},uBeta:{value:new o(.014,.042,.078)},uMie:{value:1},uDiscHaze:{value:.4},uFade:{value:0}},p=new d(new i(e.radius+u*8,e.segments,e.segments/2),new n({vertexShader:F,fragmentShader:I,uniforms:f,transparent:!0,depthWrite:!1,blending:5,blendEquation:100,blendSrc:201,blendDst:205,blendSrcAlpha:200,blendDstAlpha:201}));return p.name=`title-hero-atmosphere`,t.add(p),{group:t,surface:c,radius:e.radius,update(e){c.rotation.y=z+e*L,s.uCloudShift.value=e*R},setReveal(e,t){s.uFade.value=e,f.uFade.value=t},dispose(){c.geometry.dispose(),c.material.dispose(),p.geometry.dispose(),p.material.dispose()}}}var B=`
  varying vec3 vNormalW;
  varying vec3 vLocalN;
  void main() {
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vLocalN = normal;
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
  }
`,pe=`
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
`;function me(e){let t={value:0},r=new d(new i(e.radius,40,20),new n({vertexShader:B,fragmentShader:pe,uniforms:{uDetail:{value:e.detail},uLight:{value:e.light},uFade:t}}));return r.name=`title-moon`,r.position.copy(e.position),r.rotation.set(.4,1.2,.2),{mesh:r,setFade(e){t.value=e},dispose(){r.geometry.dispose(),r.material.dispose()}}}var he=`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`,ge=`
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
`,_e=class extends l{uniforms={tDiffuse:{value:null},uTan:{value:new a(1,1)},uBH:{value:new o(0,0,-50)},uRs:{value:0},uFar:{value:12},uReach:{value:40},uDiskX:{value:new o(1,0,0)},uDiskN:{value:new o(0,1,0)},uDiskZ:{value:new o(0,0,1)},uDiskIn:{value:3},uDiskOut:{value:10},uDiskGain:{value:0},uDiskHeat:{value:1},uTime:{value:0},uSteps:{value:72},uBhUv:{value:new a(.5,.5)},uShock:{value:new o(-1,0,.05)},uImplode:{value:new o(-1,0,.03)},uFlash:{value:0},uSwirl:{value:0},uCA:{value:0},uRing:{value:0},uShift:{value:0},uEat:{value:0},uHaze:{value:0}};material=new n({vertexShader:he,fragmentShader:ge,uniforms:this.uniforms,depthTest:!1,depthWrite:!1});quad=new _(this.material);constructor(){super(),this.needsSwap=!0}render(e,t,n){this.uniforms.tDiffuse.value=n.texture,e.setRenderTarget(this.renderToScreen?null:t),this.quad.render(e)}compile(n){let r=this.quad._mesh,i=new f(-1,1,1,-1,0,1),a=n.getRenderTarget(),o=new t(4,4,{type:e});n.setRenderTarget(o);let s;try{s=n.compileAsync(r,i)}finally{n.setRenderTarget(a)}return s.finally(()=>o.dispose())}dispose(){this.material.dispose(),this.quad.dispose()}},ve=`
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
`,ye=/gl_Position\s*=\s*projectionMatrix\s*\*\s*viewMatrix\s*\*\s*([^;]+);/g,be=/gl_Position\s*=\s*projectionMatrix\s*\*\s*(mv)\s*;/g,xe=` if (bhGone > 0.5) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);`;function Se(){let e={uWellPos:{value:new o},uWellAxis:{value:new o(0,1,0)},uWellPosV:{value:new o},uWellAxisV:{value:new o(0,1,0)},uWell:{value:new x(0,0,0,4)}},t=new m,n=new o,r=new o,i=new o,a=new o;return{uniforms:e,patch(t){let n=0,r=new Set;return t.traverse(t=>{let i=t,a=Array.isArray(i.material)?i.material:i.material?[i.material]:[];for(let i of a){if(r.has(i)||!i.isShaderMaterial)continue;r.add(i);let a=i;if(a.vertexShader.includes(`bhWell`))continue;let o=t.isPoints?xe:``,s=a.vertexShader.replace(ye,`gl_Position = projectionMatrix * viewMatrix * bhWell($1);${o}`).replace(be,`gl_Position = projectionMatrix * bhWellView($1);${o}`);if(s===a.vertexShader)continue;let c=s.indexOf(`void main`);a.vertexShader=s.slice(0,c)+ve+s.slice(c),Object.assign(a.uniforms,e),a.needsUpdate=!0,n++}a.some(e=>r.has(e))&&(t.frustumCulled=!1)}),n},sync(n){n.updateMatrixWorld(),e.uWellPosV.value.copy(e.uWellPos.value).applyMatrix4(n.matrixWorldInverse),t.setFromMatrix4(n.matrixWorldInverse),e.uWellAxisV.value.copy(e.uWellAxis.value).applyMatrix3(t).normalize()},displace(t,o){let s=e.uWell.value;if(s.x<=0&&s.y===0)return o.copy(t);let c=e.uWellPos.value;r.copy(e.uWellAxis.value),n.subVectors(t,c);let l=n.length(),u=Math.max(l*Math.sqrt(l)-s.x,0)**(2/3),d=l>1e-4?u/l:0,f=n.dot(r);i.copy(n).addScaledVector(r,-f).multiplyScalar(d);let p=s.y*(s.w/(u+s.w))**1.5;return a.crossVectors(r,i),i.multiplyScalar(Math.cos(p)).addScaledVector(a,Math.sin(p)),o.copy(c).add(i).addScaledVector(r,f*d*(1+(d-1)*s.z))}}}var Ce=`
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
`,we=`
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
`;function Te(e,t,r){let i=w(727748),a=new Float32Array(r*3),s=new Float32Array(r),l=new o().crossVectors(t,new o(0,0,1)).normalize();l.lengthSq()<.5&&l.set(1,0,0);let u=new o().crossVectors(t,l).normalize(),d=new o;for(let n=0;n<r;n++){let r=5*14**i(),o=(i()<.5?0:Math.PI)+Math.log(r)*2.2+(i()-.5)*1.6,c=(i()-.5)*r*.32;d.copy(e).addScaledVector(l,Math.cos(o)*r).addScaledVector(u,Math.sin(o)*r).addScaledVector(t,c),a.set([d.x,d.y,d.z],n*3),s[n]=i()}let f=new y;f.setAttribute(`position`,new c(a,3)),f.setAttribute(`aSeed`,new c(s,1));let m={value:0},h={value:0},g=new n({vertexShader:Ce,fragmentShader:we,uniforms:{uGlow:m,uTime:h,uCentre:{value:e.clone()},uPixelRatio:{value:Math.min(window.devicePixelRatio,2)}},transparent:!0,depthWrite:!1,blending:2}),_=new p(f,g);return _.name=`singularity-embers`,_.frustumCulled=!1,_.renderOrder=6,_.visible=!1,{points:_,set(e,t){m.value=e,h.value=t,_.visible=e>.001},dispose(){f.dispose(),g.dispose()}}}var Ee=e=>{let t=re(e)-1;return 1+2.9*t*t*t+1.9*t*t},De=new o(1,0,0),Oe=.3,ke=3,Ae=.35,je=1.8,Me=class{lens=new _e;well=Se();shipWell=Se();embers;active=!1;t=0;speed=1;gentle=!1;hooks=null;resolveDone=null;cuesFired=new Set;centre;axis;diskX=new o;diskZ=new o;lowTier;grade={...E.title,cool:[...E.title.cool],warm:[...E.title.warm]};gradeHot={exposure:.86,knee:.66,shoulder:.85,gamma:1.06,toe:0,cool:[.86,.93,1.12],warm:[1.22,.96,.78],vignette:.52};diskTime=0;swirlPhase=0;shipSwirl=0;rs=0;shake=new a;shakeAmp=0;lookBlend=0;fall=0;fovExtra=0;roll=0;eat=0;shockR=-1;shockA=0;pull=0;shipStart=null;spin=new u;spinVel=new o;spinTarget=new o;shipT=-1;v3=new o;v3b=new o;q=new u;q2=new u;m3=new m;holeView=new o;frameOut={t:0,x:0,y:0,horizon:0,shockRadius:0,shockAmp:0,shakeX:0,shakeY:0,pull:0,eat:0};constructor(e){this.centre=e.centre.clone(),this.axis=e.axis.clone().normalize(),this.lowTier=e.lowTier,this.diskX.crossVectors(this.axis,new o(0,0,1)).normalize(),this.diskX.lengthSq()<.5&&this.diskX.set(1,0,0),this.diskZ.crossVectors(this.diskX,this.axis).normalize();for(let e of[this.well,this.shipWell])e.uniforms.uWellPos.value.copy(this.centre),e.uniforms.uWellAxis.value.copy(this.axis),e.uniforms.uWell.value.set(0,0,0,6);this.embers=Te(this.centre,this.axis,e.lowTier?900:1600),this.lens.uniforms.uSteps.value=e.lowTier?64:90}prepare(e,t){for(let t of e)this.well.patch(t);this.well.patch(this.embers.points),this.shipWell.patch(t)}lensReady=!1;linking=null;prelink(e){if(this.linking)return;let t=()=>new Promise(e=>window.setTimeout(e,Ae*1e3));this.linking=this.lens.compile(e).then(t,t)}held=0;start(e,t,n){return this.hooks=e,this.gentle=n,this.speed=n?je:1,this.active=!0,this.t=0,this.shipT=-1,this.spin.identity(),this.spinVel.set(0,0,0),this.lens.enabled=!1,e.setScreenEffect(this.lens),this.prelink(t),this.linking.then(()=>this.lensReady=!0),new Promise(e=>this.resolveDone=e)}hurry(){this.active&&this.t>A.birth+.3&&(this.speed=Math.max(this.speed,3))}advance(e){if(!this.active)return;!this.lensReady&&this.t>=Oe&&this.held<ke&&(this.held+=e,e=0),this.lens.enabled=this.lensReady||this.held>=ke;let t=e*this.speed;this.t+=t;let n=this.t,r=A,i=this.gentle;for(let e of Object.keys(r))n>=r[e]&&!this.cuesFired.has(e)&&(this.cuesFired.add(e),this.hooks?.onCue?.(e));let a=k(n,r.haze,r.birth),o=n-r.birth,s=o>=0,c=k(n,r.birth,r.plunge),l=k(n,r.plunge,r.horizon),u=this.lens.uniforms;this.rs=s?(.035+.5*Ee(o/.34)+.8*O(c))*(1+4.2*l**2.1):.002+.035*a*a,u.uRs.value=this.rs,u.uDiskGain.value=s?O(o/(r.peak-r.birth))*(1-.35*l):0,u.uDiskOut.value=4+9*O(o/2.6),u.uDiskHeat.value=.75+.2*c+.25*l,this.diskTime+=t*(.5+1.6*c+7*l),u.uTime.value=this.diskTime,u.uFar.value=Math.max(u.uDiskOut.value+2,9),u.uReach.value=Math.max(3*u.uFar.value,18+60*c*c+400*l);let d=this.lowTier?64:90;u.uSteps.value=Math.round(d*(1-.35*l)),u.uRing.value=s?.85+2.2*Math.exp(-o*5):0;let f=k(n,r.implode,r.birth);u.uHaze.value=i?0:s?.35*Math.exp(-o*.8):a,u.uImplode.value.set(1.25*(1-f)**1.7,f>0&&!s?O(f*1.4):0,.004+.018*(1-f)),u.uFlash.value=s?Math.exp(-o*12):0,this.shockR=s&&!i&&o<2.2?o*1.55:-1,this.shockA=this.shockR>=0?.05*Math.exp(-o*1.5):0,u.uShock.value.set(this.shockR,this.shockA,.045+.07*Math.max(o,0)),u.uSwirl.value=i||!s?0:(.55*O(c)+2.4*l**1.5)*O(o/.5),u.uCA.value=s?.006+.012*c+.05*l+.04*u.uFlash.value:0,u.uShift.value=.6*l**1.5,this.eat=n>=r.horizon?1:k(n,r.horizon-.34,r.horizon)**1.4,u.uEat.value=this.eat;let p=s?1+38*O((o-.15)/(r.plunge-r.birth))**1.5+90*l*l:0;this.swirlPhase+=t*(s?.6+3.5*c+10*l:0),this.well.uniforms.uWell.value.set(p**1.5,this.swirlPhase,s?.85*O(o/3):0,6);let m=O(k(n,r.shipLost+.3,r.shipLost+2.6)),h=30*m**1.8+90*l*l;this.shipSwirl+=t*(m>0?.4+1.6*m:0),this.shipWell.uniforms.uWell.value.set(h**1.5,this.shipSwirl,.6*m,6),this.embers.set(s?O(o/.9)*(1+.8*l)*(1-this.eat):0,this.diskTime),this.pull=O(k(n,r.birth+.4,r.plunge));let g=s?Math.exp(-o*3.2)*.32:0;this.shakeAmp=i?0:g+(s?.015+.07*c+.16*l:a*.006)*(1-this.eat);let _=n;this.shake.set((Math.sin(_*23.1)*.5+Math.sin(_*37.7+1.3)*.3+Math.sin(_*6.3+.4)*.6)*this.shakeAmp,(Math.sin(_*19.7+2.1)*.5+Math.sin(_*41.3+.7)*.3+Math.sin(_*5.1+2.7)*.6)*this.shakeAmp),this.lookBlend=i?0:O(k(n,r.capture,r.capture+1.5)),this.fall=i?0:l**2.2*.6,this.fovExtra=i?0:38*O(l),this.roll=i?0:.12*this.lookBlend+.7*l**1.6+Math.sin(n*7.3)*this.shakeAmp*.08,T(E.title,this.gradeHot,O(k(n,r.birth,r.capture)),this.grade),this.grade.exposure+=.4*u.uFlash.value,this.hooks?.setGrade(this.grade),n>=r.end&&this.finish()}driveShip(e,t){if(!this.active||this.gentle)return t;let n=this.t,r=A;if(n<r.fight)return t;if(!this.shipStart){let t=e.position.clone().sub(this.centre).normalize(),n=new o(0,1,0).addScaledVector(t,-t.y).normalize(),r=new o().crossVectors(t,n),i=new u().setFromRotationMatrix(new h().makeBasis(t,n,r));this.shipStart={p:e.position.clone(),q:e.quaternion.clone(),away:i,awayDir:t}}let i=this.shipStart,a=O(k(n,r.fight,r.fight+1.15));this.q.copy(i.q).slerp(i.away,a),this.q2.setFromAxisAngle(De,Math.sin(a*Math.PI)*.55),this.q.multiply(this.q2);let s=2.4*O(k(n,r.fight,r.fight+1.7)),c=Math.max(n-r.peak,0),l=c+.11*Math.sin(c*2.7)*O(c/.8)+.05*Math.sin(c*5.3+1.2)*O(c/1.2),d=3.5*Math.max(l,0)**2;e.position.copy(i.p).addScaledVector(i.awayDir,s-d);let f=k(n,r.fight,r.shipLost)*.06;e.position.x+=Math.sin(n*47)*f,e.position.y+=Math.sin(n*53+1)*f;let p=O(k(n,r.shipLost-.2,r.shipLost+1.6));e.position.y+=p*(.22*Math.sin(n*1.3+.5)+.08*Math.sin(n*3.1+2)),e.position.x+=p*.16*Math.sin(n*.9+1.7);let m;if(n<r.shipLost)m=Math.min(1,k(n,r.fight,r.fight+.18))*(.92+.08*Math.sin(n*61));else{let e=k(n,r.shipLost,r.shipLost+.6),t=Math.sin(n*38)*Math.sin(n*23+1.7)>.05?1:.15;m=(1-e)*t}let g=this.shipT<0?0:Math.min(Math.max(n-this.shipT,0),.1);if(this.shipT=n,g>0){let e=k(n,r.peak,r.shipLost)*(1-p),t=O(k(n,r.shipLost-.3,r.shipLost+1.6)),i=k(n,r.plunge,r.horizon),a=t*(1+.25*Math.sin(n*.8+.6))*(1+.8*i);this.spinTarget.set(1.5*a+.4*e*Math.sin(n*3.7),(.45+.45*Math.sin(n*.55+1.1))*a+.6*e*Math.sin(n*2.3+.4),(.7+.4*Math.sin(n*.7+2.3))*a+.45*e*Math.sin(n*2.9+1.9)),n>r.shipLost&&(this.spinTarget.y+=.9*m),this.spinVel.lerp(this.spinTarget,1-Math.exp(-g*2.2));let o=this.spinVel.length()*g;o>0&&(this.q2.setFromAxisAngle(this.v3.copy(this.spinVel).normalize(),o),this.spin.multiply(this.q2))}return e.quaternion.copy(this.q).multiply(this.spin),m}applyCamera(e,t,n){this.active&&(this.fall>0&&(this.v3.copy(this.centre).sub(e.position),e.position.addScaledVector(this.v3,this.fall)),this.v3b.copy(t).lerp(this.centre,this.lookBlend),e.up.set(0,1,0),e.lookAt(this.v3b),e.translateX(this.shake.x*.25),e.translateY(this.shake.y*.25),e.rotateZ(this.roll),e.rotateX(this.shake.y*.012),e.rotateY(this.shake.x*.012),e.fov=n+this.fovExtra,e.updateProjectionMatrix(),e.updateMatrixWorld())}sync(e){if(!this.active)return;let t=this.lens.uniforms;this.well.sync(e),this.shipWell.sync(e);let n=e.matrixWorldInverse;this.holeView.copy(this.centre).applyMatrix4(n),t.uBH.value.copy(this.holeView),this.m3.setFromMatrix4(n),t.uDiskN.value.copy(this.axis).applyMatrix3(this.m3).normalize(),t.uDiskX.value.copy(this.diskX).applyMatrix3(this.m3).normalize(),t.uDiskZ.value.copy(this.diskZ).applyMatrix3(this.m3).normalize();let r=Math.tan(g.degToRad(e.fov/2)),i=r*e.aspect;t.uTan.value.set(i,r);let a=Math.min(this.holeView.z,-.001),o=this.holeView.x/-a/i,s=this.holeView.y/-a/r;t.uBhUv.value.set(o*.5+.5,s*.5+.5);let c=window.innerWidth,l=window.innerHeight,u=this.holeView.length(),d=Math.atan(Math.min(2.598*this.rs/Math.max(u,.001),50)),f=this.frameOut;f.t=this.t,f.x=(o*.5+.5)*c,f.y=(.5-s*.5)*l,f.horizon=Math.tan(Math.min(d,1.5))/r*l*.5,f.shockRadius=this.shockR>=0?this.shockR*l:0,f.shockAmp=this.shockA*l,f.shakeX=this.shake.x*26,f.shakeY=this.shake.y*26,f.pull=this.pull,f.eat=this.eat,this.hooks?.onFrame?.(f)}finish(){if(!this.resolveDone)return;let e=this.resolveDone;this.resolveDone=null,e()}dispose(){this.active&&this.hooks?.setScreenEffect(null),this.active=!1,this.finish(),this.lens.dispose(),this.embers.dispose()}},V=40,H=Math.tan(g.degToRad(V/2)),U=16/9*H,W=Math.PI/180,Ne=new o(1,0,0);function G(e,t,n=new o){return n.set((2*e-1)*U,(1-2*t)*H,-1).normalize()}function K(e,t){return new a((2*e-1)*U,(1-2*t)*H)}var q={planetRadius:6e3,limb:[[.32,.74],[.62,.37],[1,.14]],sunAt:[.635,.355],sunLift:.9,lightTowardCamera:.42,isilthe:{at:[.89,.15],distance:17e3,angularRadius:6.2},moon:{at:[.425,.43],distance:9e3,angularRadius:1.45},band:{from:[.42,-.08],to:[1.02,.6],knot:[.7,.2]},dustDrift:[.25,-.12,1]},J={nose:[.585,.53],noseDistance:30,stern:[.8,.66],sternDistance:20,roll:-8},Y={delay:2,distance:34,speed:60,tau:.15,drift:.2,driftTau:120,composedAt:3,reducedPace:.3,turn:16,turnDistance:26,bank:10,plumeHold:.35,plumeFade:.6,clearance:8},X={at:[.555,.3],distance:55,tilt:9,roll:-13},Pe=!1,Fe={pool:[[2.3,`chunky`,5],[1.8,`angular`,5],[1.5,`elongated`,4],[1.2,`chunky`,4],[1,`angular`,4],[.85,`elongated`,4],[.7,`chunky`,3],[.6,`angular`,3],[.5,`elongated`,3],[.42,`chunky`,3],[.35,`angular`,2],[.3,`chunky`,2]],distance:[11,70],bandTop:.8,bandDepth:.12,crossing:[26,60],sink:[-.02,.1],approach:[0,.12],spin:[.04,.1],seed:42366},Ie={area:[-.7,.78,-.05,.9],heading:[Math.PI+.08,Math.PI+.22],first:5,every:[8,10.5],seconds:1.1,travel:.85,length:[.55,.75],width:.022,brightness:9},Z={count:11,countLow:9,distance:[7,70],size:[.0072,.0155],drift:[.008,.016],driftAt:25,parallax:.35,spin:[.15,.7],seed:912146},Le=[[`kethra_day.jpg`,!0],[`kethra_night.jpg`,!0],[`clouds.jpg`,!1],[`isilthe_day.jpg`,!0],[`isilthe_night.jpg`,!0],[`isilthe_ring.png`,!0]];function Re(){for(let[e,t]of Le)j(e,t);ne()}var ze=.6,Q=e=>e<0?0:e>1?1:e,$=e=>e*e*(3-2*e),Be=class{kind=`TitleScene`;usesAO=!1;grade=E.title;needsEnvironment=!1;governed=!1;scene=new s;camera=new v(V,window.innerWidth/window.innerHeight,.5,4e4);onFirstFrame=null;detail=null;sky;hero;worlds=[];moon;rocks;debris;ship;fx;singularity=null;baseFov=V;sunSeen=new o;light=new o;elapsed=0;firstFrame=!0;disposed=!1;yaw=0;leaveT=-1;onLeft=null;lowTier=!1;shipScale=1;pose={position:new o,quaternion:new u,forward:new o,up:new o,side:new o};flightClock=-Y.delay;thrust=1;turnQ=new u;bankQ=new u;offset=new o;scratchW=new o;lookTarget=new o;async init(e){let t=C();if(!t)throw Error(`TitleScene needs the engine`);let n=t.renderer;this.lowTier=t.getQualityTier()===`low`,this.scene.background=new r(330002);let[i,a,s]=q.limb.map(([e,t])=>G(e,t)),c=new o().crossVectors(a.clone().sub(i),s.clone().sub(i)).normalize();c.dot(G(1,1))<0&&c.negate();let l=Math.acos(g.clamp(i.dot(c),-1,1)),u=q.planetRadius,d=c.clone().multiplyScalar(u/Math.sin(l)),f=G(...q.sunAt),p=f.clone().sub(c.clone().multiplyScalar(f.dot(c))).normalize(),m=l+q.sunLift*W;this.sunSeen.copy(c).multiplyScalar(Math.cos(m)).addScaledVector(p,Math.sin(m)).normalize(),this.light.copy(this.sunSeen).lerp(c.clone().negate(),q.lightTowardCamera).normalize();let h=G(.85,.95),_=G(...X.at).multiplyScalar(X.distance),v=_.clone().normalize(),y=new o(0,1,0).addScaledVector(v,-v.y).normalize().multiplyScalar(Math.cos(X.tilt*W)).addScaledVector(v,-Math.sin(X.tilt*W)).applyAxisAngle(v,X.roll*W).normalize();this.singularity=new Me({centre:_,axis:y,lowTier:this.lowTier});let b=()=>e?.breathe()??Promise.resolve(),x=performance.now(),S=e=>{ee(`title:${e}`,x),x=performance.now()},w=q.band,T=se(n,b),E=ce(n,T.then(e=>e.texture),{from:K(...w.from),to:K(...w.to),core:K(...w.knot)},{stars:this.lowTier?4200:8e3,pace:b}),O=this.sunSeen.clone().add(new o(0,.6,0)).normalize(),k=new o(-.45,.35,.82).normalize(),ne=ue(n,{keyDir:O,sunDir:this.sunSeen,bounceDir:h,fillDir:k,planetCenter:d,planetRadius:u,planetLight:this.light,pace:b}),[A,re]=await Promise.all([T,E]);this.detail=A,this.sky=re,this.scene.add(this.sky.group),S(`bakes`),await e?.tick(),this.hero=fe({radius:u,center:d,sunDir:this.light,glareDir:this.sunSeen,day:j(`kethra_day.jpg`,!0),night:j(`kethra_night.jpg`,!0),clouds:j(`clouds.jpg`,!1),detail:A.texture,segments:this.lowTier?160:224}),this.scene.add(this.hero.group);let M=this.light.clone().multiplyScalar(1e7),N=q.isilthe,P=de.find(e=>e.id===`isilthe`),F=G(...N.at).multiplyScalar(N.distance),I=oe({...P,radius:N.distance*Math.sin(N.angularRadius*W)},F,M,this.camera);I.group.rotation.set(0,0,Math.PI+.06),this.scene.add(I.group),this.worlds.push(I);let L=q.moon;this.moon=me({position:G(...L.at).multiplyScalar(L.distance),radius:L.distance*Math.sin(L.angularRadius*W),light:this.light,detail:A.texture}),this.scene.add(this.moon.mesh),S(`planets`),await e?.tick(),Pe&&(this.flightClock=Y.composedAt),this.solveShip();let R={tanH:U,tanV:H},z={sunDir:this.light,rimDir:this.sunSeen,bounceDir:h},B=Fe;this.rocks=await ie({...B,...z,pool:B.pool.map(([e,t,n])=>[e,t,this.lowTier?Math.min(n,4):n]),avoid:{points:this.flightPath(2),clearance:Y.clearance},view:R,pace:()=>e?.tick()??Promise.resolve()}),this.scene.add(this.rocks.mesh),this.debris=te({...Z,...z,count:this.lowTier?Z.countLow:Z.count,view:R}),this.scene.add(this.debris.group),S(`rocks`),await e?.tick(),this.ship=await ne,this.flyShip(this.flightClock),this.scene.add(this.ship.group),S(`ship`);let pe=new o(...q.dustDrift).normalize().multiplyScalar(1.1);this.fx=le({sunDir:this.sunSeen,coreDistance:3e4,dust:{count:this.lowTier?110:240,boxMin:new o(-16,-11,-42),boxSize:new o(40,22,38),stream:pe},meteors:Ie}),this.fx.setMeteors(!D.reduced),this.scene.add(this.fx.group),this.scene.add(this.singularity.embers.points),this.singularity.prepare([this.rocks.mesh,this.debris.group,this.fx.group],this.ship.group),S(`singularity`),this.sky.setReveal(1,1),this.hero.setReveal(1,1);for(let e of this.worlds)e.setFade(1);this.moon.setFade(1),this.rocks.setFade(1),this.debris.setFade(1),this.ship.setFade(1),this.fx.setGlare(1),this.fx.setDust(.9),this.frame(window.innerWidth/window.innerHeight),this.placeCamera(0),S(`fx`),await ae(),S(`maps`)}solveShip(){let e=G(...J.nose).multiplyScalar(J.noseDistance),t=G(...J.stern).multiplyScalar(J.sternDistance),n=e.sub(t);this.shipScale=n.length()/(6-M),n.normalize();let r=new o(0,1,0).addScaledVector(n,-n.y).normalize().applyAxisAngle(n,J.roll*W),i=new o().crossVectors(n,r),a=this.pose;a.quaternion.setFromRotationMatrix(new h().makeBasis(n,r,i)),a.position.copy(t).addScaledVector(n,-M*this.shipScale),a.forward.copy(n),a.up.copy(r),a.side.crossVectors(r,n)}travelled(e){if(e<=0)return 0;let t=Y,n=t.distance/t.speed-t.tau,r=e<=n?t.speed*e:t.speed*n+t.speed*t.tau*(1-Math.exp(-(e-n)/t.tau));return t.drift*t.driftTau*(1-Math.exp(-e/t.driftTau))+r}pathOffset(e,t){let{forward:n,side:r}=this.pose;if(e<=0)return t.copy(n).multiplyScalar(-e),0;let i=Y.turn*W,a=Y.turnDistance,o=i/a,s=Math.min(e,a);return t.copy(n).multiplyScalar(-Math.sin(o*s)/o).addScaledVector(r,-(1-Math.cos(o*s))/o),e>a&&t.addScaledVector(n,-Math.cos(i)*(e-a)).addScaledVector(r,-Math.sin(i)*(e-a)),s/a*i}flightPath(e){let t=[],n=this.travelled(Y.composedAt)-this.travelled(Math.max(this.flightClock,0));for(let r=n;r>-e;r-=e)this.pathOffset(Math.max(r,0),this.offset),t.push(this.pose.position.clone().add(this.offset));return t}flightTime(e){if(!D.reduced||e<=0)return e;let t=e*Y.reducedPace;return t<Y.composedAt?t:Y.composedAt+e-Y.composedAt/Y.reducedPace}flyShip(e){let t=Math.max(e,0),n=this.pathOffset(this.travelled(Y.composedAt)-this.travelled(t),this.offset),r=this.ship.group;r.position.copy(this.pose.position).add(this.offset),this.turnQ.setFromAxisAngle(this.pose.up,n),this.bankQ.setFromAxisAngle(Ne,Y.bank*W*(n/(Y.turn*W))),r.quaternion.copy(this.turnQ).multiply(this.pose.quaternion).multiply(this.bankQ),r.scale.setScalar(this.shipScale);let i=Y.distance/Y.speed-Y.tau;this.thrust=1-$(Q((t-i-Y.plumeHold)/Y.plumeFade))}onEnter(){S(`title:backdrop`),Pe=!0}leave(){return new Promise(e=>{if(this.disposed){e();return}let t=this.onLeft;this.onLeft=()=>{t?.(),e()},this.leaveT<0&&(this.leaveT=0)})}collapse(e){let t=C();return!this.singularity||this.disposed||!t?Promise.resolve():(this.fx.setMeteors(!1),this.singularity.start({setScreenEffect:e=>t.setScreenEffect(e),setGrade:e=>t.setGrade(e),onFrame:e.onFrame,onCue:e.onCue},t.renderer,D.reduced))}prelink(){let e=C();e&&!this.disposed&&this.singularity?.prelink(e.renderer)}hurry(){this.singularity?.hurry()}update(e){this.elapsed+=e;let t=this.elapsed;for(let n of this.worlds)n.update(t,e);this.hero.update(t),this.rocks.update(e),this.debris.update(t);let n=this.singularity?.active?this.singularity:null;n?.advance(e),this.flyShip(this.flightTime(t+this.flightClock)),this.ship.update(t,n?n.driveShip(this.ship.group,this.thrust):this.thrust),n&&this.fx.setDust(.9+.8*Q((n.t-1.2)/2.5));let r=0;if(this.leaveT>=0){this.leaveT+=e;let t=Q(this.leaveT/(D.reduced?.35:ze));if(this.fx.setVeil($(t)),r=D.reduced?0:t*t*2.4,t>=1&&this.onLeft){let e=this.onLeft;this.onLeft=null,e()}}this.placeCamera(r),n?.applyCamera(this.camera,this.lookTarget,this.baseFov),this.fx.update(this.camera,e,t),this.sky.update(this.camera),n?.sync(this.camera),this.firstFrame&&(this.firstFrame=!1,this.onFirstFrame?.())}placeCamera(e){let t=+!D.reduced,n=this.elapsed;this.camera.position.set(Math.sin(n*.11)*.22*t,Math.sin(n*.083+1.3)*.12*t,Math.sin(n*.061+.6)*.3*t),this.lookTarget.set(Math.sin(this.yaw)*120,0,-Math.cos(this.yaw)*120),e>0&&(this.scratchW.copy(this.lookTarget).sub(this.camera.position).normalize(),this.camera.position.addScaledVector(this.scratchW,e)),this.camera.lookAt(this.lookTarget)}frame(e){let t=Math.max(H,.36/e);this.camera.fov=2*Math.atan(t)/W,this.baseFov=this.camera.fov,this.camera.aspect=e,this.camera.updateProjectionMatrix(),this.yaw=Math.max(0,Math.atan(U)-Math.atan(t*e)),this.rocks?.setView(t*e,t),this.debris?.setView(t*e,t)}onResize(e,t){this.frame(e/t)}dispose(){this.disposed=!0;let e=this.onLeft;this.onLeft=null,e?.(),this.singularity?.dispose(),this.detail?.dispose(),this.sky?.dispose(),this.hero?.dispose(),this.moon?.dispose(),this.rocks?.dispose(),this.debris?.dispose(),this.ship?.dispose(),this.fx?.dispose();for(let e of this.worlds)Ve(e.group)}};function Ve(e){e.traverse(e=>{let t=e;t.geometry?.dispose();let n=Array.isArray(t.material)?t.material:t.material?[t.material]:[];for(let e of n)e.dispose()})}export{Be as KethraTitleScene,Re as preloadKethraTitle};