import{Bt as e,C as t,Ct as n,D as r,I as i,It as a,Rt as o,X as s,Z as c,it as l,v as u,x as d,xt as f,yt as p,z as m}from"./three-BNW45Bof.js";import{i as h}from"./spaceSky-uf3nWUWY.js";import{C as g}from"./boot-JshIVKV6.js";import{n as _}from"./bake-f_T7q6kl.js";var v=[{id:`kethra`,name:`Kethra`,tagline:`A Kindling grove asleep beneath a bioluminescent canopy.`,color:5214058,radius:5.2,orbitRadius:60,orbitAngle:.6,hasRing:!1,mapX:30,mapY:55},{id:`vessek`,name:`Vessek Anchorage`,tagline:`A shattered ring-station civilization clinging to the void.`,color:9075632,radius:4.2,orbitRadius:95,orbitAngle:2.1,hasRing:!0,mapX:55,mapY:30},{id:`orrun`,name:`Orrun's Reach`,tagline:`A storm-wracked desert world of buried machinery.`,color:11563071,radius:6,orbitRadius:130,orbitAngle:4,hasRing:!1,mapX:72,mapY:60},{id:`isilthe`,name:`Isilthe`,tagline:`An ocean moon where an ancient signal still sings.`,color:4161456,radius:4.8,orbitRadius:165,orbitAngle:5.3,hasRing:!0,mapX:48,mapY:78}],y=0,b=1,x=2,S=3,C=4,w=5,T=6,ee=7,te=-5.45,E=64,ne=.3,re=.4,D=(e,t,n)=>new o(e,t,n),O=D(0,1,0),k=D(-1,0,0);function A(e){let t=new o;for(let n of e)t.add(n);return t.divideScalar(e.length)}function j(e,t){if(t<=e[0][0])return e[0].slice(1);for(let n=0;n<e.length-1;n++){let r=e[n],i=e[n+1];if(t<=i[0]){let e=(t-r[0])/(i[0]-r[0]);return r.slice(1).map((t,n)=>t+(i[n+1]-t)*e)}}return e[e.length-1].slice(1)}var ie=new o,ae=new o,oe=new o,se=new o,ce=new o,le=class{pos=[];mat=[];uv;kind=y;tint=1;seed=0;xf=null;flip=!1;uvs=null;rand;constructor(e,t=!1){this.rand=e,this.uv=t?[]:null}get triangles(){return this.pos.length/9}use(e,t=1){return this.kind=e,this.tint=t,this.seed=this.rand(),this}place(e){return this.xf=e,this.flip=!!e&&e.determinant()<0,this}triN(e,t,n,r,i=this.tint){if(ie.subVectors(t,e),ae.subVectors(n,e),oe.crossVectors(ie,ae),oe.lengthSq()<1e-14)return;let a=oe.dot(r)>=0;this.flip&&(a=!a);let o=this.uvs;this.push(e,i,o?.[0]),a?(this.push(t,i,o?.[1]),this.push(n,i,o?.[2])):(this.push(n,i,o?.[2]),this.push(t,i,o?.[1]))}push(e,t,n){let r=this.xf?se.copy(e).applyMatrix4(this.xf):e;this.pos.push(r.x,r.y,r.z),this.mat.push(this.kind,t,this.seed),this.uv&&this.uv.push(n?n[0]:0,n?n[1]:0)}tri(e,t,n,r,i=!1,a=this.tint){let o=ce.copy(e).add(t).add(n).divideScalar(3).sub(r);i&&o.negate(),this.triN(e,t,n,o,a)}quadN(e,t,n,r,i,a=this.tint){this.triN(e,t,n,i,a),this.triN(e,n,r,i,a)}quad(e,t,n,r,i,a=!1){this.tri(e,t,n,i,a),this.tri(e,n,r,i,a)}quadUv(e,t,n,r,i,a,o=this.tint){this.uvs=[a[0],a[1],a[2]],this.triN(e,t,n,i,o),this.uvs=[a[0],a[2],a[3]],this.triN(e,n,r,i,o),this.uvs=null}loft(e,t=[!0,!0],n=!1){let r=e[0].length,i=e.map(A);for(let t=0;t<e.length-1;t++){let a=e[t],o=e[t+1],s=i[t].clone().add(i[t+1]).multiplyScalar(.5);for(let e=0;e<r;e++){let t=(e+1)%r;this.quad(a[e],a[t],o[t],o[e],s,n)}}let a=i.reduce((e,t)=>e.add(t),new o).divideScalar(i.length),s=t=>{let n=e[t],o=i[t].clone().sub(a);for(let e=0;e<r;e++)this.triN(i[t],n[e],n[(e+1)%r],o)};t[0]&&s(0),t[1]&&s(e.length-1)}},M=(e,t)=>t.map(([t,n])=>D(e,t,n));function N(e,t,n,r,i){let a=Math.max(1e-4,Math.min(i,n*.45,r*.45));return[[e+n,t+r-a],[e+n,t-r+a],[e+n-a,t-r],[e-n+a,t-r],[e-n,t-r+a],[e-n,t+r-a],[e-n+a,t+r],[e+n-a,t+r]]}function P(e,t,n=.03,r=[!0,!0]){let i=t.map(([e,t,r,i,a=0])=>M(e,N((t+r)/2,a,(r-t)/2,i,n)));return e.loft(i,r),i}function F(e,t,n,r,i,a,o,s=0,c=.03){let l=Math.min(c,(n-t)*.3,(i-r)*.3),u=(e,t)=>N((r+i)/2,s,(i-r)/2-t,a+(o-a)*e-t,c),d=n-t;e.loft([M(t,u(0,l)),M(t+l,u(l/d,0)),M(n-l,u(1-l/d,0)),M(n,u(1,l))])}function I(e,t,n,r){let i=r/Math.cos(Math.PI/8),a=[];for(let r=0;r<8;r++){let o=(r+.5)*Math.PI/4;a.push(D(e,t+Math.sin(o)*i,n+Math.cos(o)*i))}return a}function L(e,t,n,r,i=6){let a=n.clone().sub(t).normalize(),s=Math.abs(a.y)<.9?new o().crossVectors(a,O).normalize():new o().crossVectors(a,k).normalize(),c=new o().crossVectors(a,s),l=e=>{let t=[];for(let n=0;n<i;n++){let a=(n+.5)/i*Math.PI*2;t.push(e.clone().addScaledVector(s,Math.cos(a)*r).addScaledVector(c,Math.sin(a)*r))}return t};e.loft([l(t),l(n)])}function ue(e,t){let n=e.length,r=[];for(let i=0;i<n;i++){let a=e[i],o=e[(i+n-1)%n],s=e[(i+1)%n],c=a[0]-o[0],l=a[1]-o[1],u=Math.hypot(c,l)||1;c/=u,l/=u;let d=s[0]-a[0],f=s[1]-a[1],p=Math.hypot(d,f)||1;d/=p,f/=p;let m=t/Math.max(.3,1+(-l*-f+c*d));r.push([a[0]+(-l-f)*m,a[1]+(c+d)*m])}return r}var de=e=>e.reduce((t,n,r)=>t+n[0]*e[(r+1)%e.length][1]-e[(r+1)%e.length][0]*n[1],0);function R(e,t,n,r,i,a=.02,o=.03){let s=de(t)<0?[...t].reverse():t,c=Math.min(a,i*.5),l=c>0?ue(s,c):s,u=s.map(([e,t])=>n(e,t).addScaledVector(r,-o)),d=s.map(([e,t])=>n(e,t).addScaledVector(r,i-c)),f=l.map(([e,t])=>n(e,t).addScaledVector(r,i)),p=A(d),m=A(f),h=s.length;for(let t=0;t<h;t++){let n=(t+1)%h,i=d[t].clone().add(d[n]).multiplyScalar(.5).sub(p);e.quadN(u[t],u[n],d[n],d[t],i),c>0&&e.quadN(d[t],d[n],f[n],f[t],i.normalize().add(r)),e.triN(m,f[t],f[n],r)}return f}var z=(e,t,n)=>(r,i)=>e.clone().addScaledVector(t,r).addScaledVector(n,i);function B(e,t,n,r,i=.006){let a=n.clone().normalize(),o=t.map(e=>e.clone().addScaledVector(a,i));e.use(w,r),e.quadN(o[0],o[1],o[2],o[3],a)}var fe=1024,pe=512,V={number:[0,0,256,160],code:[256,0,384,88],emblem:[656,0,176,176],warn:[848,0,128,112],hazard:[0,176,512,48],nostep:[512,176,256,56],maint:[0,240,448,44],serial:[0,296,640,40],vent:[512,240,256,44],arrows:[768,176,224,56]};function H(e,t,n,r,i){let[a,s,c,l]=V[i.cell],u=A(t),d=t[1].clone().sub(t[0]),f=t[3].clone().sub(t[0]),p=i.right??(Math.abs(n.y)<.7?new o().crossVectors(O,n).normalize():D(0,0,1)),m=Math.abs(d.dot(p))/d.length()>=Math.abs(f.dot(p))/f.length(),h=(m?d:f).clone(),g=h.length();h.normalize(),h.dot(p)<0&&h.negate();let _=(m?f:d).length(),v=new o().crossVectors(n,h).normalize(),y=i.fill??.8,b=c/l*(i.stretch??1),x=g*y/2,S=x/b;S*2>_*y&&(S=_*y/2,x=S*b);let C=u.clone().addScaledVector(v,(i.offset??0)*_).addScaledVector(n,.004),w=(e,t)=>C.clone().addScaledVector(h,e*x).addScaledVector(v,t*S),T=a/fe,ee=(a+c)/fe,te=1-(s+l)/pe,E=1-s/pe;e.use(r,i.paint),e.quadUv(w(-1,-1),w(1,-1),w(1,1),w(-1,1),n,[[T,te],[ee,te],[ee,E],[T,E]])}async function me(){await g();let e=document.createElement(`canvas`);e.width=fe,e.height=pe;let n=e.getContext(`2d`);n.fillStyle=`#fff`,n.strokeStyle=`#fff`,n.textAlign=`center`,n.textBaseline=`middle`;let r=(e,t,r,i=0)=>{let[a,o,s,c]=V[e];n.font=r,n.letterSpacing=`${i}px`,n.fillText(t,a+s/2+i/2,o+c/2+2,s-8)};r(`number`,`07`,`700 168px Rajdhani, "Segoe UI", sans-serif`,4),r(`code`,`AR-07`,`700 80px Rajdhani, "Segoe UI", sans-serif`,10),r(`serial`,`ARK LTD  ·  HULL 2291-07  ·  KESSIC SURVEY`,`600 30px Rajdhani, "Segoe UI", sans-serif`,4),r(`maint`,`MAINT ACCESS 14`,`700 36px Rajdhani, "Segoe UI", sans-serif`,6),r(`vent`,`COOLANT VENT`,`700 34px Rajdhani, "Segoe UI", sans-serif`,5);{let[e,t,i,a]=V.nostep;n.lineWidth=4,n.strokeRect(e+4,t+4,i-8,a-8),r(`nostep`,`NO STEP`,`700 34px Rajdhani, "Segoe UI", sans-serif`,6)}{let[e,t,r]=V.emblem,i=e+r/2,a=t+r/2,o=r/176;n.beginPath(),n.moveTo(i,a-34*o),n.lineTo(i+20*o,a-6*o),n.lineTo(i,a+22*o),n.lineTo(i-20*o,a-6*o),n.closePath(),n.fill();for(let e of[-1,1])n.beginPath(),n.moveTo(i+e*26*o,a-10*o),n.lineTo(i+e*84*o,a-40*o),n.lineTo(i+e*70*o,a-18*o),n.lineTo(i+e*30*o,a+6*o),n.closePath(),n.fill(),n.beginPath(),n.moveTo(i+e*30*o,a+12*o),n.lineTo(i+e*66*o,a-6*o),n.lineTo(i+e*56*o,a+10*o),n.lineTo(i+e*30*o,a+24*o),n.closePath(),n.fill();n.lineWidth=9*o,n.beginPath(),n.moveTo(i-40*o,a+44*o),n.lineTo(i,a+66*o),n.lineTo(i+40*o,a+44*o),n.stroke()}{let[e,t,r,i]=V.warn;n.lineWidth=8,n.beginPath(),n.moveTo(e+r/2,t+8),n.lineTo(e+r-8,t+i-8),n.lineTo(e+8,t+i-8),n.closePath(),n.stroke(),n.fillRect(e+r/2-5,t+40,10,34),n.fillRect(e+r/2-5,t+82,10,10)}{let[e,t,r,i]=V.hazard;n.save(),n.beginPath(),n.rect(e,t,r,i),n.clip(),n.fillStyle=`#1b1c1e`,n.fillRect(e,t,r,i),n.fillStyle=`#b09662`;for(let a=e-i;a<e+r+i;a+=48)n.beginPath(),n.moveTo(a,t+i),n.lineTo(a+24,t+i),n.lineTo(a+24+i,t),n.lineTo(a+i,t),n.closePath(),n.fill();n.restore()}{let[e,t,,r]=V.arrows;n.lineWidth=7;for(let i=0;i<4;i++){let a=e+24+i*50;n.beginPath(),n.moveTo(a,t+10),n.lineTo(a+22,t+r/2),n.lineTo(a,t+r-10),n.stroke()}}let i=new t(e);return i.colorSpace=f,i.anisotropy=8,i.minFilter=c,i.name=`title-ship-markings`,i}var he=.026;function U(e,t){return e.map((n,r)=>{let i=e[(r+1)%4],a=e[(r+3)%4];return n.clone().addScaledVector(i.clone().sub(n).normalize(),t[(r+3)%4]).addScaledVector(a.clone().sub(n).normalize(),t[r])})}function W(e,t,n,r){let i=Math.min(.016,r*.4),a=t.map(e=>e.clone().addScaledVector(n,-.012)),o=t.map(e=>e.clone().addScaledVector(n,r-i)),s=U(t,[i,i,i,i]).map(e=>e.addScaledVector(n,r)),c=A(o);for(let t=0;t<4;t++){let r=(t+1)%4,i=o[t].clone().add(o[r]).multiplyScalar(.5).sub(c);e.quadN(a[t],a[r],o[r],o[t],i),e.quadN(o[t],o[r],s[r],s[t],i.normalize().add(n))}return e.quadN(s[0],s[1],s[2],s[3],n),s}function ge(e,t,n,r){let{hull:i,rand:a}=e,o=t[1].clone().sub(t[0]),s=o.length();o.divideScalar(s);let c=t[3].clone().sub(t[0]),l=c.length();c.divideScalar(l);let u=z(t[0],o,c),d=2+Math.floor(a()*3);for(let e=0;e<d;e++){let e=a()*.55*s,t=Math.min(s*.96,e+(.25+a()*.5)*s),o=a()*.6*l,c=Math.min(l*.95,o+(.2+a()*.4)*l),d=r*(.35+a()*.55);if(a()<.35){let r=Math.min(.028,(c-o)*.4),s=(o+c)/2;i.use(S,.7+a()*.4),L(i,u(e,s).addScaledVector(n,r),u(t,s).addScaledVector(n,r),r,6)}else i.use(a()<.5?S:C,.6+a()*.5),R(i,[[e,o],[t,o],[t,c],[e,c]],u,n,d,d*.3,.01)}if(a()<.2){let e=(.2+a()*.6)*s,t=(.2+a()*.6)*l;i.use(w,.5),R(i,[[e,t],[e+.035,t],[e+.035,t+.035],[e,t+.035]],u,n,r*.5,0,.01)}}function _e(e,t,n,r){let i=e.hull,a=t[1].clone().sub(t[0]),o=t[3].clone().sub(t[0]),s=a.length()>=o.length(),c=s?a:o,l=s?o:a,u=c.length(),d=l.length(),f=c.clone().normalize(),p=l.clone().normalize(),m=z(t[0],f,p),h=Math.min(14,Math.floor(u/.05)),g=u/h;i.use(S,.55);for(let e=0;e<h;e++){let t=(e+.3)*g;R(i,[[t,d*.06],[t+g*.45,d*.06],[t+g*.45,d*.94],[t,d*.94]],m,n,r*.7,0,.01)}}function ve(e,t,n,r){if(r.style===`skip`)return;let i=e.hull,a=[0,1,2,3].map(()=>e.rand()<.18?he*2.6:he);r.lamp!==void 0&&(a[r.lamp]=he*2.2);let o=U(t,a);if(r.lamp!==void 0){let e=r.lamp,a=(e+1)%4;B(i,[t[e].clone().lerp(t[a],.06).lerp(o[e].clone().lerp(o[a],.06),.25),t[e].clone().lerp(t[a],.94).lerp(o[e].clone().lerp(o[a],.94),.25),t[e].clone().lerp(t[a],.94).lerp(o[e].clone().lerp(o[a],.94),.75),t[e].clone().lerp(t[a],.06).lerp(o[e].clone().lerp(o[a],.06),.75)],n,r.lampTint??.6,.004)}if(r.style===`bay`){ge(e,o,n,r.h);return}if(r.style===`vent`){_e(e,o,n,r.h);return}i.use(r.kind,r.tint);let s=W(i,o,n,r.h);if(r.style===`double`){let t=s[1].distanceTo(s[0]),a=s[3].distanceTo(s[0]),o=t*(.12+e.rand()*.1),c=a*(.14+e.rand()*.1),l=U(s,[c,o,c,o]);i.use(r.kind,r.tint*(r.kind===b?.94:1.12)),s=W(i,l,n,r.h*.6)}r.decal&&H(e.decals,s,n,r.kind,r.decal)}function G(e,t,n){let{hull:r,rand:i}=e;r.use(n.base??x,1),r.loft(t,n.caps??[!1,!1]);let a=t[0].length,s=t.length-1,c=t.map(A);for(let r=0;r<s;r++){let l=t[r],u=t[r+1],d=c[r].clone().add(c[r+1]).multiplyScalar(.5);for(let t=0;t<a;t++){let c=(t+1)%a,f=(l[t].distanceTo(u[t])+l[c].distanceTo(u[c]))/2,p=(l[t].distanceTo(l[c])+u[t].distanceTo(u[c]))/2;if(f<.05||p<.05)continue;let m=Math.max(1,Math.round(f/n.along)),h=Math.max(1,Math.ceil(p/n.across-.2)),g=e=>{let t=[0];for(let n=1;n<e;n++)t.push((n+(i()-.5)*.45)/e);return t.push(1),t},_=g(m),v=g(h),y=(e,n)=>l[t].clone().lerp(l[c],n).lerp(u[t].clone().lerp(u[c],n),e);for(let i=0;i<m;i++)for(let a=0;a<h;a++){let c=[y(_[i],v[a]),y(_[i+1],v[a]),y(_[i+1],v[a+1]),y(_[i],v[a+1])],l=A(c),u=new o().crossVectors(c[2].clone().sub(c[0]),c[3].clone().sub(c[1])).normalize();u.dot(l.clone().sub(d))<0&&u.negate(),ve(e,c,u,n.paint({c:l,n:u,t:(r+(_[i]+_[i+1])/2)/s,u:(v[a]+v[a+1])/2,span:r,edge:t,len:f*(_[i+1]-_[i]),wid:p*(v[a+1]-v[a])}))}}}}function K(e,t,n={}){let r=e(),i=n.lamps??.07,a=t.len>.28&&e()<i?e()<.5?0:2:void 0,o=t.n.y;if(o>.45){let t=e()<(n.light??.78);return{style:r<.15?`double`:r<.15+(n.bays??.05)?`bay`:`plate`,kind:t?b:y,tint:t?e()<.12?.62:.8+e()*.22:.9+e()*.3,h:.045+e()*.02,lamp:a}}if(o>-.45){let t=e()<(n.light??.2);return{style:r<.16?`double`:r<.16+(n.bays??.09)?`bay`:r<.3?`vent`:`plate`,kind:t?b:y,tint:t?.72+e()*.16:.85+e()*.35,h:.04+e()*.025,lamp:a}}return{style:r<.1?`double`:r<.1+(n.bays??.14)?`bay`:r<.32?`vent`:`plate`,kind:y,tint:.8+e()*.35,h:.04+e()*.02,lamp:a!==void 0&&e()<.2?a:void 0}}var ye=(e,t,n,r,i)=>e.x>t&&e.x<n&&Math.abs(e.z)>r&&Math.abs(e.z)<i;function be(e,t,n,r,i,a){let o=i*1.7;e.use(C,.95),e.loft([I(a,n,r,i*1.28),I(t+.06,n,r,i*1.28),I(t,n,r,i*1.2)],[!1,!1]);let s=I(t,n,r,i*1.2),c=I(t,n,r,i*1.04);e.use(S,.85);for(let t=0;t<8;t++)e.quadN(s[t],s[(t+1)%8],c[(t+1)%8],c[t],k);let l=[[0,1.04,.05],[.3,.98,.22],[.62,.9,.5],[1,.84,.95]];e.use(T);for(let a=0;a<l.length-1;a++){let[s,c,u]=l[a],[d,f,p]=l[a+1],m=I(t+o*s,n,r,i*c),h=I(t+o*d,n,r,i*f),g=D(t+o*(s+d)*.5,n,r);for(let t=0;t<8;t++){let n=(t+1)%8;e.tri(m[t],m[n],h[n],g,!0,u),e.tri(m[t],h[n],h[t],g,!0,(u+p)/2)}}e.use(S,.45);for(let[a,s]of[[.3,.98],[.62,.9]]){let c=t+o*a,l=I(c,n,r,i*s),u=I(c,n,r,i*(s-.13));for(let t=0;t<8;t++)e.quadN(l[t],l[(t+1)%8],u[(t+1)%8],u[t],k)}let u=t+o,d=I(u,n,r,i*.84),f=I(u,n,r,i*.42);e.use(T);for(let t=0;t<8;t++)e.quadN(d[t],d[(t+1)%8],f[(t+1)%8],f[t],k,1);e.use(ee);let p=D(u,n,r);for(let t=0;t<8;t++)e.triN(p,f[t],f[(t+1)%8],k);return{at:D(t,n,r),r:i}}function q(e,t,n,r=.07){let i=n.clone().normalize(),a=Math.abs(i.y)<.9?new o().crossVectors(i,O).normalize():D(1,0,0),s=new o().crossVectors(i,a);e.use(C,.9);let c=A(R(e,[[-r,-r*.6],[r,-r*.6],[r,r*.6],[-r,r*.6]],z(t,a,s),i,r*.6,r*.15,.04));for(let t of[-1,1]){let n=c.clone().addScaledVector(a,t*r*.45),o=(e,t)=>n.clone().addScaledVector(a,e*r*.26).addScaledVector(s,t*r*.3);B(e,[o(-1,-1),o(1,-1),o(1,1),o(-1,1)],i,.25,.003)}}function xe(e,t,n){e.use(S,.7),R(e,(e=>I(0,0,0,e).map(e=>[e.y,e.z]))(n),z(t,D(1,0,0),D(0,0,1)),O,n*.3,n*.1,.03),e.use(y,1.25);let r=t.y+n*.25;P(e,[[t.x-n*.9,r,r+n*.75,n*.7,t.z],[t.x+n*.45,r,r+n*.75,n*.7,t.z],[t.x+n*.95,r,r+n*.4,n*.5,t.z]],n*.12),e.use(S,1);for(let i of[-.28,.28]){let a=r+n*.42;L(e,D(t.x+n*.8,a,t.z+i*n),D(t.x+n*3.2,a,t.z+i*n),n*.09,6)}e.use(w,.5),F(e,t.x+n*.46,t.x+n*.62,r+n*.52,r+n*.62,n*.5,n*.4,t.z,.004)}var Se=[[-5.45,.84,-.88,.98,.52,.56,.3,.26],[-5.05,.88,-.92,1,.52,.58,.31,.26],[-3.2,1,-1,1.06,.54,.62,.34,.28],[-.6,1.04,-1.02,1.08,.54,.62,.34,.28],[1.6,1.06,-1.02,1.08,.52,.62,.36,.28],[2.7,1.08,-1.04,1.08,.46,.62,.4,.3],[3.8,1.04,-1.04,1.06,.34,.6,.46,.32],[4.9,.88,-1,1,.26,.54,.46,.34],[5.6,.68,-.92,.9,.2,.46,.4,.34],[6.1,.46,-.8,.78,.16,.38,.3,.3]],J=e=>j(Se,e),Ce=e=>J(e)[0];function Y(e){let[t,n,r,i,a,o,s]=J(e);return M(e,[[t,i],[t,-i],[t-o,-r],[n+s,-r],[n,-a],[n,a],[n+s,r],[t-o,r]])}var we=[[-3.9,.8,1.5,.76,.48],[-3.5,.8,1.86,.82,.54],[-.3,.8,1.96,.86,.58],[.8,.8,1.88,.82,.52],[1.5,.8,1.36,.68,.4]],X=e=>j(we,e);function Te(e){let[t,n,r,i]=X(e);return M(e,[[n,i],[n,-i],[n-.2,-r],[t,-r],[t,r],[n-.2,r]])}var Ee=[[-5.35,.6,2.86,.92,-.92],[-4.95,.6,2.94,.98,-.98],[-4.4,.6,3,1,-1.02],[-2.4,.6,3.06,1.02,-1.04],[-.4,.6,3.04,1.02,-1.04],[1.2,.6,2.86,.98,-1],[2.1,.6,2.3,.88,-.9],[2.75,.6,1.24,.66,-.66]],De=e=>j(Ee,e);function Z(e,t,n){let[r,i,a,o]=De(e),s=n??r,c=Math.min(.44,(i-r)*.3),l=Math.min(.38,(i-r)*.26),u=1-Math.SQRT1_2;return M(e,[[a,t*s],[a,t*(i-c)],[a-c*u,t*(i-c*u)],[a-c,t*i],[o+l,t*i],[o+l*u,t*(i-l*u)],[o,t*(i-l)],[o,t*s]])}function Oe(e,t,n,r,i,a){let o=[D(0,1,0),D(0,.924,.383*t),D(0,.707,.707*t),D(0,.383,.924*t),D(0,0,t)],s=[0,.15,.4,.62,1],c=(e,n)=>{let r=Z(e,t);return n===0?r[0].clone().lerp(r[1],.9):n===4?r[3].clone().lerp(r[4],.5):r[n].clone()},l=(e,t,i)=>c(n+(r-n)*e-a*s[t],t).addScaledVector(o[t],i),u=Math.max(1,Math.ceil((r-n)/.5)),d=.035/(r-n),f=Array.from({length:u+1},(e,t)=>t/u),p=f.map((e,t)=>t===0?d:t===u?1-d:e);for(let n=0;n<u;n++){for(let t=0;t<4;t++)e.quadN(l(p[n],t,i),l(p[n+1],t,i),l(p[n+1],t+1,i),l(p[n],t+1,i),o[t].clone().add(o[t+1]));e.quadN(l(f[n],0,-.01),l(f[n+1],0,-.01),l(p[n+1],0,i),l(p[n],0,i),D(0,.3,-t)),e.quadN(l(f[n],4,-.01),l(f[n+1],4,-.01),l(p[n+1],4,i),l(p[n],4,i),D(0,-1,.3*t))}for(let[t,n,r]of[[1,1-d,D(1,0,0)],[0,d,D(-1,0,0)]])for(let a=0;a<4;a++)e.quadN(l(t,a,-.01),l(t,a+1,-.01),l(n,a+1,i),l(n,a,i),r);let m=(e,t)=>l(e,3,i+.004).lerp(l(e,4,i+.004),t);B(e,[m(.06,.86),m(.94,.86),m(.94,.95),m(.06,.95)],o[3].clone().add(o[4]),.8,0)}var ke=[[-4.3,.95,2.5,1.2],[-1.1,.95,2.64,1.24],[.6,.95,2.4,1.18],[1.5,.95,1.7,1.06]],Ae=e=>j(ke,e);function je(e,t){let[n,r,i]=Ae(e);return M(e,[[i,t*(n+.1)],[i,t*(r-.14)],[i-.12,t*r],[.92,t*(r+.04)],[.92,t*n],[i-.1,t*n]])}var Me=[[2.85,-1,-4.65,-.02,.62],[3.85,-2.2,-5.1,.02,.54],[4.6,-3.2,-5.55,.06,.46]];function Ne(e,t,n=1){let[r,i,a,o]=j(Me,e),s=o*n,c=r-i;return[D(r,a+s*.15,t*e),D(r-.08*c,a+s/2,t*e),D(i+.05*c,a+s/2,t*e),D(i,a+s*.2,t*e),D(i+.04*c,a-s/2,t*e),D(r-.1*c,a-s/2,t*e)]}var Q=[[-5.2,-.78,-1.2,.4],[-3.8,-.84,-1.32,.54],[1.4,-.86,-1.36,.56],[3.4,-.86,-1.3,.52],[4.8,-.82,-1.22,.46],[5.75,-.68,-1.06,.38]];function Pe(e){let[t,n,r]=j(Q,e);return M(e,[[t,r],[t,-r],[n+.08,-r],[n,-r+.1],[n,r-.1],[n+.08,r]])}var $={style:`skip`,kind:0,tint:0,h:0};function Fe(e,t){let n=new u().setFromPoints(e),r=n.getCenter(new o),i=n.getSize(new o).multiplyScalar(.5),a=(i.y-t)/i.y,s=(i.z-t)/i.z;return e.map(e=>D(e.x,r.y+(e.y-r.y)*a,r.z+(e.z-r.z)*s))}function Ie(e,t,n,r,i){let a=e.hull;G(e,[t,n],{along:.5,across:.6,paint:i});let o=Fe(t,r).map(e=>e.setX(e.x+.02)),s=Fe(n,r);a.use(x,.22),a.loft([o,s],[!1,!1],!0),a.use(S,.8);let c=n.length;for(let e=0;e<c;e++)a.quadN(n[e],n[(e+1)%c],s[(e+1)%c],s[e],k);return[n,s]}function Le(e,t,n,r,i,a,o=.85){let{hull:s,rand:c}=e,l=(e,t)=>D(e,a(e),t);for(let e of[1,-1]){let u=t;for(;u<n-.2;){let t=Math.min(n,u+.45+c()*.4),d=c()<o;s.use(d?b:y,d?c()<.12?.64:.8+c()*.2:1.1);let f=Math.min(i(u),i(t))-.03,p=(u+t)/2,m=D(-(a(p+.05)-a(p-.05))/.1,1,0).normalize(),h=R(s,[[u,e*r],[t,e*r],[t,e*f],[u,e*f]],l,m,.05,.016);c()<.25&&(s.use(d?b:y,d?.84:1.2),W(s,U(h,[.05,.08,.05,.08]),m,.03)),u=t+.045}}}function Re(e,t,n,r,i,a){let s=n.clone().sub(t),c=s.length();s.divideScalar(c);let l=new o().crossVectors(r,s).normalize();R(e,[[-i*.3,-i/2],[c+i*.3,-i/2],[c+i*.3,i/2],[-i*.3,i/2]],z(t,s,l),r,a,Math.min(.012,a*.3),.01)}function ze(e,t,n,r,i,a,o){let s=e=>I(0,0,0,a*e).map(e=>[e.y,e.z]);for(let a of t){let t=z(a,n,r);e.use(S,.95),R(e,s(1),t,i,.022,.008,.01),e.use(x,1),R(e,s(.78),t,i,.025,0,.004),e.use(T,o),R(e,s(.45),t,i,.027,0,.002)}}async function Be(e,t){let n=new le(e),r=new le(e,!0),a={hull:n,decals:r,rand:e},s=[],c=[1,-1];G(a,[-4.9,-3.2,-.6,1.6,2.7].map(Y),{along:.8,across:.6,caps:[!0,!1],paint:t=>{let n=t.edge;return t.c.x<1.6||n===0||n===2||n===4||n===6?$:n===3||n===5?{...K(e,t),style:`plate`}:K(e,t,{lamps:.08,light:.8})}});let[l,u]=Ie(a,Y(-4.9),Y(-5.45),.08,t=>t.edge===0||t.edge===2||t.edge===6?$:K(e,t,{lamps:.1,light:.8}));H(r,[l[0],l[1],u[1],u[0]],k,S,{cell:`hazard`,paint:1,right:D(0,0,1),fill:.86,stretch:1.3}),G(a,[2.7,3.8,4.9,5.6,6.1].map(Y),{along:.75,across:.5,caps:[!1,!0],paint:t=>{let n=t.edge;return n===0||n===1||n===7||n===2||n===6?$:{...K(e,t,{bays:.06}),style:e()<.2?`vent`:`plate`}}}),await t(),n.use(S,.8),n.loft([2.6,3.2,3.8,4.35,4.9,5.25,5.6,6.02].map(e=>M(e,N(Ce(e)+.05,0,.09,Math.min(.07,J(e)[3]*.45),.016))));for(let e of c){let t=t=>D(t,J(t)[0],e*J(t)[3]),i=t=>D(t,J(t)[0]-J(t)[5],e*J(t)[2]),a=(e,n)=>t(e).lerp(i(e),n),s=e=>{let n=i(e).sub(t(e)),r=new o().crossVectors(n,D(1,0,0)).normalize();return r.y<0?r.negate():r},c=.34;[[2.76,3.68,.11,1],[3.74,4.56,.095,.92],[4.62,5.36,.08,.98],[5.42,6.12,.065,.9]].forEach(([e,t,r,i],o)=>{n.use(o===2?y:b,o===2?1.25:i);let l=R(n,[[e,.05],[t,.05],[t-c,1.07],[e-c,1.07]],a,s((e+t)/2-c/2),r,.03,.05);(o===0||o===1)&&(n.use(b,.82),W(n,U(l,[.08,.12,.12,.12]),s((e+t)/2),.04)),B(n,[a(e+.03,.012),a(t-.03,.012),a(t-.03,.036),a(e+.03,.036)],s((e+t)/2),.9,.012)});for(let e of[3.71,5.39]){let t=s(e-c/2);B(n,[a(e-.014,.12),a(e+.014,.12),a(e+.014-c*.76,.88),a(e-.014-c*.76,.88)],t,.75,.012)}let l=e=>J(e)[2],u=e=>J(e)[1]+J(e)[6]+.035,d=e=>J(e)[0]-J(e)[5]-.035,f=(t,n)=>D(t,n,e*l(t)),p=t=>D(-(l(t+.05)-l(t-.05))/.1,0,e).normalize();[[2.78,3.6],[3.7,4.45],[4.55,5.2],[5.3,6.02]].forEach(([t,i],a)=>{let o=p((t+i)/2),s=a===1||a===3;n.use(s?y:b,s?1.25:.88+a*.03);let c=a===1?[[t,u(t)],[i,u(i)],[i,d(i)],[t,d(t)]]:[[t,u(t)],[i,u(i)],[i,d(i)-.16],[i-.16,d(i)],[t,d(t)]],l=R(n,c,f,o,a===1?.075:.09,.024);a===1&&(H(r,l,o,y,{cell:`number`,paint:.8,right:D(e,0,0),fill:.62,offset:.08}),H(r,l,o,y,{cell:`code`,paint:.7,right:D(e,0,0),fill:.5,offset:-.3}))});for(let e of[3.65,4.5,5.25]){let t=p(e);B(n,[f(e-.016,u(e)+.07),f(e+.016,u(e)+.07),f(e+.016,d(e)-.07),f(e-.016,d(e)-.07)],t,.8,.01)}let m=(e,t)=>D(6.1+(.75-Math.abs(e))*.12,t,e);n.use(y,1.3);let h=R(n,[[e*.16,-.54],[e*.72,-.54],[e*.72,.1],[e*.16,.2]],m,D(1,0,e*.12).normalize(),.06,.02,.1);n.use(y,1.1),W(n,U(h,[.07,.07,.07,.07]),D(1,0,e*.12).normalize(),.03),B(n,[D(6.1,-.5,e*.1),D(6.1,-.5,e*.135),D(6.1,.3,e*.135),D(6.1,.3,e*.1)],D(1,0,0),.95,.012),B(n,[D(6.06,-.87,e*.16),D(6.06,-.87,e*.36),D(6.06,-.84,e*.36),D(6.06,-.84,e*.16)],D(1,0,0),.7,.006),q(n,D(5.2,-1.12,e*.47),D(0,-.4,e),.05)}n.use(b,.95),R(n,[[-.08,-.66],[.08,-.66],[.08,.38],[0,.44],[-.08,.38]],(e,t)=>D(6.1,t,e),D(1,0,0),.2,.03,.05),n.use(y,1.15),F(n,5.5,6.06,-.98,-.72,.5,.44,0,.04),await t(),G(a,[-3.9,-3.5,-.3,.8,1.5].map(Te),{along:.75,across:.5,caps:[!0,!0],paint:t=>{let n=t.edge;if(n===0||n===3)return $;if(n===1||n===5)return{style:e()<.2?`double`:`plate`,kind:b,tint:.86+e()*.12,h:.045,lamp:e()<.12?0:void 0};if(t.c.x>-3.45&&t.c.x<.62)return $;let r=K(e,t,{light:.3,bays:.12});return r.style===`plate`&&e()<.2&&(r.lamp=e()<.5?1:3,r.lampTint=.7),r}});for(let e of c){let t=e=>X(e)[2],i=(n,r)=>D(n,r,e*t(n)),a=n=>D(-(t(n+.05)-t(n-.05))/.1,0,e).normalize(),o=e=>X(e)[1]-.23;[[-3.4,-2.2],[-2.1,-.62],[-.52,.58]].forEach(([t,s],c)=>{let l=a((t+s)/2);n.use(b,c===1?.88:.8);let u=R(n,[[t,1.04],[s,1.04],[s,o(s)],[t,o(t)]],i,l,.06,.02);c===1&&H(r,u,l,b,{cell:`number`,paint:.85,right:D(e,0,0),fill:.6,offset:.12}),c===0&&H(r,u,l,b,{cell:`emblem`,paint:.8,right:D(e,0,0),fill:.5,offset:.12})});for(let e of[-2.15,-.57]){let t=a(e);B(n,[i(e-.016,1.12),i(e+.016,1.12),i(e+.016,o(e)-.06),i(e-.016,o(e)-.06)],t,.8,.008)}}await t(),Le(a,-3.86,-.5,.1,e=>X(e)[3],e=>X(e)[1]);for(let e=-3.4;e<-.7;e+=.55){let t=X(e)[1],r=X(e+.32)[1];B(n,[D(e,t,-.02),D(e+.32,r,-.02),D(e+.32,r,.02),D(e,t,.02)],O,.65,.004)}n.use(y,1.25);let f=P(n,[[-.45,1.88,2.14,.46],[.85,1.82,2.18,.44],[1.45,1.38,1.86,.28]],.04);{let e=f[1],t=f[2],r=(e,t,r,i,a,s,c,l)=>{let u=(r+1)%e.length,d=(n,i)=>e[r].clone().lerp(e[u],i).lerp(t[r].clone().lerp(t[u],i),n),f=[d(i,s),d(a,s),d(a,c),d(i,c)],p=new o().crossVectors(f[2].clone().sub(f[0]),f[3].clone().sub(f[1])).normalize();p.dot(A(f).sub(A(e).add(A(t)).multiplyScalar(.5)))<0&&p.negate(),B(n,f,p,l,.004)};r(e,t,0,.42,.68,.06,.94,.3),r(e,t,2,.05,.75,.55,.72,.26),r(e,t,6,.05,.75,.28,.45,.26),r(f[0],e,2,.5,.95,.55,.72,.26),r(f[0],e,6,.5,.95,.28,.45,.26)}n.use(b,.95),F(n,-.4,.66,2.12,2.23,.32,.27,0,.03),n.use(S,.9),F(n,-.15,.4,2.21,2.33,.15,.13,0,.03),n.use(S,1.1),L(n,D(.15,2.31,0),D(.15,2.72,0),.02,6),L(n,D(-.05,2.31,.09),D(-.05,2.54,.09),.012,5),L(n,D(-.05,2.31,-.09),D(-.05,2.48,-.09),.012,5),n.use(w,1.6),F(n,.12,.18,2.72,2.76,.03,.03,0,.008),n.use(S,.85),R(n,I(0,0,0,.1).map(e=>[e.y,e.z]),z(D(.5,2.27,-.2),D(.3,.95,0).normalize(),D(0,0,1)),D(.95,-.3,0).normalize(),.03,.01,.02);for(let e of c){let t=(t,n)=>D(t,n,e*.5);n.use(b,.9),R(n,[[-.05,1.86],[-.84,1.86],[-1.04,2.6],[-.58,2.66]],t,D(0,0,1),.05,.02,.05),n.use(y,1.3),R(n,[[-.28,2],[-.74,2],[-.88,2.44],[-.62,2.47]],t,D(0,0,1),.068,.01,.068);for(let t of[1,-1]){let r=(n,r)=>D(-.05+(-.58+.05)*n-r,1.86+.8*n,e*.5+t*.051);B(n,[r(.2,.05),r(.9,.05),r(.9,.085),r(.2,.085)],D(0,0,t),.75,.002)}n.use(w,1.05),F(n,-.76,-.62,2.62,2.68,.035,.035,e*.5,.008)}Le(a,1.54,2.7,.05,e=>J(e)[3],Ce);{let e=2.05,t=Ce(e)+.05;n.use(S,.75),R(n,I(0,0,0,.24).map(e=>[e.y,e.z]),z(D(e,t,0),D(1,0,0),D(0,0,1)),O,.06,.02,.02),n.use(y,1.2),P(n,[[1.8299999999999998,t+.05,t+.2,.18],[2.19,t+.05,t+.2,.18],[2.3499999999999996,t+.05,t+.12,.12]],.03),n.use(S,1);for(let e of[-.07,.07])L(n,D(2.25,t+.14,e),D(2.9099999999999997,t+.14,e),.024,6),L(n,D(2.83,t+.14,e),D(2.9299999999999997,t+.14,e),.032,6)}G(a,[[-5.52,.8,1.34,.56],[-5.38,.8,1.42,.6],[-4.2,.8,1.42,.6],[-3.92,.8,1.3,.52]].map(([e,t,n,r])=>M(e,N((t+n)/2,0,(n-t)/2,r,.08))),{along:.6,across:.45,caps:[!0,!0],paint:t=>{let n=t.edge;return n===4?$:n===0?{style:e()<.25?`double`:`plate`,kind:b,tint:.9+e()*.2,h:.045,lamp:e()<.15?0:void 0}:K(e,t,{light:.25,lamps:.12})}});{let e=(e,t)=>D(-5.52,t,e);n.use(b,1.6),H(r,R(n,[[-.48,.86],[.48,.86],[.48,1.26],[-.48,1.26]],e,k,.05,.016,.03),k,b,{cell:`number`,paint:.12,right:D(0,0,1),fill:.62}),B(n,[e(-.44,1.29),e(.44,1.29),e(.44,1.315),e(-.44,1.315)],k,.9,.006)}{let e=[[-3.62,1.72],[-4.08,1.36],[-5.3,1.36],[-5.52,2.95],[-4.76,3.02]],t=(e,t)=>D(e,t,0);n.use(y,1.1),R(n,e,t,D(0,0,1),.085,.03,.085),n.use(b,1.1),R(n,[[-4.25,1.6],[-5.2,1.52],[-5.36,2.6],[-4.72,2.64]],t,D(0,0,1),.11,.02,.11);for(let e of c){let t=(t,n)=>D(-3.62+(-4.76+3.62)*t-n,1.72+1.3*t,e*.086);B(n,[t(.08,.06),t(.92,.06),t(.92,.1),t(.08,.1)],D(0,0,e),.9,.003)}n.use(w,1.6),F(n,-5.22,-5,2.96,3.02,.04,.04,0,.01)}await t();for(let i of c){let s=t=>{let n=t.edge,r=t.c;if(n===7||n===0&&r.x<1.5||n===3&&r.x>-2.85&&r.x<-.8||(n===1||n===2)&&r.x>-4.4&&r.x<.9||n===3&&r.y>-.05&&r.x>-4.7&&r.x<.6)return $;let i=K(e,t,{lamps:.08,light:n<=2||n===3&&r.y>.25?.85:.06,bays:.08});return t.n.x>.35&&r.y<.3&&i.kind===b&&(i.kind=y,i.tint=1+e()*.25),n===3&&i.style===`plate`&&t.len>.35&&e()<.08&&(i.decal={cell:e()<.5?`maint`:`vent`,paint:.75,fill:.7}),n===3&&i.style===`plate`&&e()<.15&&(i.lamp=e()<.5?1:3,i.lampTint=.7),i};G(a,[-4.8,-4.4,-2.4,-.4,1.2,2.1,2.75].map(e=>Z(e,i)),{along:.8,across:.6,caps:[!0,!0],paint:s});let[c,l]=Ie(a,Z(-4.8,i,.985),Z(-5.35,i,.985),.07,e=>e.edge===7?$:e.edge===0?{style:`plate`,kind:b,tint:.88,h:.05}:s(e));H(r,[c[0],c[1],l[1],l[0]],k,S,{cell:`hazard`,paint:1,right:D(0,0,1),fill:.86,stretch:1.3}),await t();{let e=e=>De(e)[1],t=(t,n)=>D(t,n,i*e(t)),a=D(-(e(-1.75)-e(-1.85))/.1,0,i).normalize();n.use(b,.82);let o=R(n,[[-2.8,-.6],[-.85,-.6],[-.85,-.1],[-2.8,-.1]],t,a,.055,.018);H(r,o,a,b,{cell:`code`,paint:.85,right:D(i,0,0),fill:.5,offset:.1}),H(r,o,a,b,{cell:`serial`,paint:.7,right:D(i,0,0),fill:.86,offset:-.32})}{[[-4.3,-2.7,.92],[-2.6,-.95,.8],[-.85,.85,.9]].forEach(([e,t,r])=>{n.use(b,r),Oe(n,i,e,t,.075,.35)});let e=(e,t)=>Z(-.9-.35*[0,.15,.4,.62,1][e]+t,i)[e].clone().addScaledVector([D(0,1,0),D(0,.924,.383*i),D(0,.707,.707*i),D(0,.383,.924*i)][e],.012);for(let t of[1,2])B(n,[e(t,-.016),e(t,.016),e(t+1,.016),e(t+1,-.016)],D(0,.6,.6*i),.85,0)}{let e=D(.8,.05,i*.6).normalize(),t=new o().crossVectors(O,e).normalize(),r=new o().crossVectors(e,t).normalize(),a=D(2.4,0,i*1.86);n.use(y,1.3),R(n,[[-.56,-.5],[.56,-.5],[.56,.4],[-.56,.4]],z(a,t,r),e,.14,.04,.26);let s=z(a.clone().addScaledVector(e,.14),t,r),c=[];for(let e of[-.36,-.12,.12,.36])for(let t of[.2,-.07])c.push(s(e,t));ze(n,c,t,r,e,.098,1),B(n,[s(-.46,-.4),s(.46,-.4),s(.46,-.35),s(-.46,-.35)],e,.9,.006)}G(a,[-4.3,-1.1,.6,1.5].map(e=>je(e,i)),{along:.8,across:.55,caps:[!0,!0],paint:t=>{let n=t.edge,r=t.c;return n===3||n===0&&(ye(r,-3.15,-1.8,1.15,2.1)||ye(r,-1.35,-.4,1.1,2.15))?$:n===0?{style:e()<.22?`double`:`plate`,kind:b,tint:.86+e()*.14,h:.05,lamp:e()<.1?0:void 0}:K(e,t,{light:n===4?.1:.5,lamps:.1})}});{let e=e=>Ae(e)[2],t=(t,n)=>D(t,e(t),i*n),a=D(-(e(-2.3)-e(-2.5))/.2,1,0).normalize();n.use(b,.95),H(r,R(n,[[-3.1,1.2],[-1.85,1.2],[-1.85,2.05],[-3.1,2.05]],t,a,.05,.016),a,b,{cell:`emblem`,paint:.8,right:D(0,0,1),fill:.82}),n.use(S,.65),R(n,[[-1.3,1.15],[-.45,1.15],[-.45,2.1],[-1.3,2.1]],t,a,.04,.015);let o=[];for(let e of[-1.08,-.67])for(let n of[1.31,1.52,1.73,1.94])o.push(t(e,n).addScaledVector(a,.04));ze(n,o,D(1,0,0),D(0,0,i),a,.085,.85)}n.use(S,.8);for(let e=0;e<9;e++){let t=-4.78+e*.062;F(n,t,t+.026,.94,1.16,.72,.72,i*1.7,.006)}n.use(y,1.1);for(let e of[.98,2.42])F(n,-4.8,-4.24,.94,1.19,.035,.035,i*e,.012);G(a,[[-4.3,-1.08,.36],[-3.9,-1.2,.5],[-.5,-1.2,.5],[-.1,-1.08,.36]].map(([e,t,n])=>M(e,N((t-.98)/2,i*1.85,(-.98-t)/2,n,.05))),{along:.75,across:.45,caps:[!0,!0],paint:t=>t.edge===0?$:K(e,t,{lamps:.05})});for(let[e,t]of[[-3.45,-2.55],[-1.75,-.85]]){let r=(e,t)=>D(e,-1.2,i*t),a=D(0,-1,0);n.use(x,1),R(n,[[e,1.55],[t,1.55],[t,2.15],[e,2.15]],r,a,.012,.004,.01),n.use(T,.5),n.quadN(r(e+.05,1.6).setY(-1.215),r(t-.05,1.6).setY(-1.215),r(t-.05,2.1).setY(-1.215),r(e+.05,2.1).setY(-1.215),a),n.use(S,.7);for(let r=e+.08;r<t-.05;r+=.11)F(n,r,r+.03,-1.25,-1.2,.25,.25,i*1.85,.004)}q(n,D(.4,De(.4)[3]-.01,i*1.6),D(0,-1,0),.06),q(n,D(-4.55,De(-4.55)[3]-.01,i*2.45),D(0,-1,0),.06),await t()}for(let t of c){let r=t>0?0:1;G(a,[2.85,3.85,4.6].map(e=>Ne(e,t)),{along:.65,across:.6,caps:[!1,!1],paint:t=>{let n=t.edge;if(n===1){let n=e(),i={style:n<.28?`double`:n<.34?`bay`:`plate`,kind:e()<.82?b:y,tint:e()<.15?.64:.8+e()*.2,h:.05};return t.span===0&&t.u>.5&&t.u<.85&&!Ve[r]&&(Ve[r]=!0,i.style=`plate`,i.kind=b,i.decal={cell:`nostep`,paint:.75,right:D(0,0,1),fill:.5}),i}return n===2?{style:`plate`,kind:y,tint:1.05,h:.035,lamp:t.span===1||e()<.5?0:void 0,lampTint:.6}:K(e,t,{lamps:.04})}});let i=[1.25,1.45,1.45,1.25];G(a,[4.5,4.58,5.1,5.18].map((e,n)=>{let r=Ne(4.6,t,i[n]).map(n=>n.setZ(t*e));return r[0].x+=.25,r[1].x+=.16,r[3].x-=.2,r}),{along:.6,across:.4,caps:[!0,!0],base:y,paint:t=>t.span===1?{...K(e,t,{lamps:0,bays:0}),style:`plate`}:$});{let e=.26,r=D(0,Math.cos(e),t*Math.sin(e)),i=new o().crossVectors(D(1,0,0),r),a=z(D(0,.36,t*4.84),D(1,0,0),r);n.use(y,1.15),R(n,[[-4.15,0],[-5.45,0],[-5.74,.82],[-5.22,.86]],a,i,.035,.012,.035),n.use(b,.88),R(n,[[-4.6,.1],[-5.36,.1],[-5.52,.62],[-5.18,.64]],a,i,.05,.01,.05);for(let e of[1,-1]){let t=(t,n)=>a(-4.15+(-5.22+4.15)*t-n,.86*t).addScaledVector(i,e*.036);B(n,[t(.15,.04),t(.9,.04),t(.9,.07),t(.15,.07)],i.clone().multiplyScalar(e),.75,.002)}n.use(w,1),R(n,[[-5.48,.84],[-5.34,.85],[-5.34,.9],[-5.48,.89]],a,i,.02,0,.02)}B(n,[D(-5.3,-.04,t*5.185),D(-4,-.04,t*5.185),D(-4,-.01,t*5.185),D(-5.3,-.01,t*5.185)],D(0,0,t),.6,.004),q(n,D(-2.96,0,t*4.84),D(1,0,0),.05);for(let e of[4.72,4.96])s.push(be(n,-5.8,.05,t*e,.05,-5.5))}await t(),G(a,[-5.2,-3.8,-1.2,1.4,3.4,4.8,5.75].map(Pe),{along:.8,across:.55,caps:[!0,!0],paint:t=>{let n=t.edge;if(n===0||n===3&&t.c.x>-3.15&&t.c.x<.75)return $;let r=K(e,t,{lamps:.03});return(n===1||n===5)&&r.style===`plate`&&t.len>.4&&e()<.12&&(r.decal={cell:e()<.5?`warn`:`arrows`,paint:.75,fill:.5}),r}}),G(a,[[-3.5,-1.42,.28],[-3.1,-1.52,.4],[.7,-1.52,.4],[1.1,-1.42,.28]].map(([e,t,n])=>M(e,N((t-1.3)/2,0,(-1.3-t)/2,n,.05))),{along:.75,across:.45,caps:[!0,!0],paint:t=>t.edge===0||t.edge===4&&t.c.x>-2.75&&t.c.x<-.35?$:K(e,t,{lamps:.04})});{let e=(e,t)=>D(e,-1.52,t),t=D(0,-1,0);n.use(y,1.25);let i=R(n,[[-2.7,-.32],[-.4,-.32],[-.4,.32],[-2.7,.32]],e,t,.03,.012);for(let e of[-.26,.26])H(r,[D(-2.62,0,e-.03),D(-.48,0,e-.03),D(-.48,0,e+.03),D(-2.62,0,e+.03)].map(e=>e.setY(i[0].y)),t,y,{cell:`hazard`,paint:1,right:D(1,0,0),fill:1,stretch:2.2});for(let[e,t]of[[-2.6,-.22],[-2.6,.22],[-.5,-.22],[-.5,.22]])n.use(w,.6),F(n,e-.02,e+.02,i[0].y-.012,i[0].y+.003,.02,.02,t,.004);let a=e=>j(Q,e)[1];for(let e of c)for(let t=-4.6;t<4.4;t+=1.8){if(t>-3.4&&t<1)continue;let r=a(t)+.04,i=e*(j(Q,t)[2]+.002);B(n,[D(t,r-.012,i),D(t+.5,r-.012,i),D(t+.5,r+.012,i),D(t,r+.012,i)],D(0,0,e),.45,.002)}}await t();{let e=Fe(Y(-5.45),.13).map(e=>[e.z,e.y]);n.use(y,.95),R(n,e,(e,t)=>D(-5.28,t,e),k,.05,.025,.25);let t=(e,t)=>D(-5.33,t,e);n.use(y,1.25);for(let e of[.5,-.48])R(n,[[-.62,e],[.62,e],[.62,e+.05],[-.62,e+.05]],t,k,.025,.008,.01);H(r,[t(-.4,-.32),t(.4,-.32),t(.4,.4),t(-.4,.4)],k,y,{cell:`emblem`,paint:.85,right:D(0,0,1),fill:.92}),H(r,[t(-.42,-.68),t(.42,-.68),t(.42,-.6),t(-.42,-.6)],k,y,{cell:`hazard`,paint:1,right:D(0,0,1),fill:1,stretch:1.6}),n.use(S,.9);for(let e of[-.56,.56])R(n,[[e-.06,-.64],[e+.06,-.64],[e+.06,-.52],[e-.06,-.52]],t,k,.07,.015,.01);for(let e of c)B(n,[D(-5.31,-.5,e*.862),D(-5.31,-.5,e*.888),D(-5.31,.42,e*.888),D(-5.31,.42,e*.862)],k,.95,0),n.use(w,1.2),R(n,[[e*.28,.6],[e*.34,.6],[e*.34,.64],[e*.28,.64]],t,k,.01,0,.005);B(n,[D(-5.31,.722,-.4),D(-5.31,.722,.4),D(-5.31,.746,.4),D(-5.31,.746,-.4)],k,.95,0)}for(let e of c){let t=Fe(Z(-5.35,e,.985),.072).map(e=>[e.z,e.y]);n.use(y,.9),R(n,t,(e,t)=>D(-4.95,t,e),k,.03,.01,.1);let i=(e,t)=>D(-4.98,t,e),a=[[1.38,.24],[1.52,.1],[2.32,.1],[2.46,.24],[2.46,.52],[2.32,.66],[1.52,.66],[1.38,.52]];n.use(S,.9),a.forEach(([t,r],o)=>{let[s,c]=a[(o+1)%a.length];Re(n,i(e*t,r),i(e*s,c),k,.05,.22)}),n.use(x,1),R(n,a.map(([t,n])=>[e*t,n]),i,k,.004,0,.004);for(let t of[.25,.51])for(let r of[1.56,1.8,2.04,2.28])s.push(be(n,-5.17,t,e*r,.07,-4.96));n.use(y,1.3),H(r,R(n,[[e*1.36,-.62],[e*2.48,-.62],[e*2.48,-.04],[e*1.36,-.04]],i,k,.06,.016,.01),k,y,{cell:`emblem`,paint:.8,right:D(0,0,1),fill:.78});for(let t of[1.3,2.54])B(n,[i(e*(t-.013),-.55),i(e*(t+.013),-.55),i(e*(t+.013),-.12),i(e*(t-.013),-.12)],k,.9,.004)}for(let e of[-.15,.15])be(n,-5.34,-1,e,.07,-5.15);for(let e of c){let t=e=>Ae(e)[2];for(let[r,i]of[[-3.62,1.62],[-.05,1.5]])xe(n,D(r,t(r)+.05,e*i),.17);n.use(S,.85);let r=t=>e*(j(Q,t)[2]+.035);L(n,D(-3.7,-1.1,r(-3.7)),D(1.3,-1.1,r(1.3)),.03,6),L(n,D(-3.5,-1.2,r(-3.5)),D(.9,-1.2,r(.9)),.022,6);let i=t=>e*(X(t)[2]+.035);L(n,D(-3.3,1.05,i(-3.3)),D(.6,1.05,i(.6)),.026,6),n.use(C,1.1);for(let t=-3.4;t<1.2;t+=.62)F(n,t,t+.06,-1.24,-1.04,.035,.035,r(t)+e*.005,.01);for(let e=-3.1;e<.5;e+=.7)F(n,e,e+.06,1,1.09,.035,.035,i(e),.01);n.use(y,1.2),P(n,[[-4.5,-.42,.36,.1,e*3.1],[-1.4,-.36,.3,.1,e*3.07],[-1.05,-.18,.12,.06,e*3.05]],.03),n.use(b,.85);for(let t of[-4.1,-3.15,-2.2])F(n,t,t+.55,-.3,.26,.05,.05,e*3.18,.012);n.use(S,1);for(let t of[.66,.94])L(n,D(-3,.08,e*(4.18+t)),D(-2.4,.08,e*(4.18+t)),.011,5)}{let e=j(Q,4.9)[1];n.use(S,.9),R(n,I(0,0,0,.15).map(e=>[e.y,e.z]),z(D(4.95,e,0),D(1,0,0),D(0,0,1)),D(0,-1,0),.05,.02,.02),n.use(x,1),R(n,I(0,0,0,.1).map(e=>[e.y,e.z]),z(D(4.95,e-.05,0),D(1,0,0),D(0,0,1)),D(0,-1,0),.04,.02,.01),n.use(w,.5),R(n,I(0,0,0,.035).map(e=>[e.y,e.z]),z(D(4.95,e-.09,0),D(1,0,0),D(0,0,1)),D(0,-1,0),.006,0,.004)}let p=e=>{let t=new d;return t.setAttribute(`position`,new i(e.pos,3)),t.setAttribute(`aMat`,new i(e.mat,3)),e.uv&&t.setAttribute(`aUv`,new i(e.uv,2)),t.computeBoundingSphere(),t};return{hull:p(n),decals:p(r),engines:s}}var Ve=[!1,!1],He=`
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
`;async function Ue(t,n){let r=new e(512,512,{type:a,wrapS:p,wrapT:p,minFilter:c,magFilter:s,generateMipmaps:!0,depthBuffer:!1,anisotropy:4});return r.texture.name=`title-ship-panels`,await _(t,r,He,{uLoop:{value:5}},{strips:2,pace:n}),r}var We=`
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
`,Ge=`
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
      // The white marker lamps follow the lamp colour's level (1 on the title), so a ship with its
      // lamps turned down (the outro's stranded ending) has no lamp left at full white.
      if (kind < 5.5) e = mix(uLampColor, vec3(0.86, 0.93, 1.0) * max(uLampColor.r, max(uLampColor.g, uLampColor.b)), clamp(tint - 1.0, 0.0, 1.0)) * (0.7 + 2.6 * min(tint, 1.0) + 2.0 * max(tint - 1.0, 0.0));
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
`,Ke=`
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
`,qe=`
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
`;function Je(e){let t=[],n=[],r=[],a=0;for(let i of e){for(let e=0;e<=10;e++){let r=e/10;for(let e of[-1,1])t.push(i.at.x,i.at.y,i.at.z),n.push(r,e,i.r,0)}for(let e=0;e<10;e++){let t=a+e*2;r.push(t,t+1,t+3,t,t+3,t+2)}a+=22;for(let[e,r]of[[-1,-1],[1,-1],[1,1],[-1,1]])t.push(i.at.x,i.at.y,i.at.z),n.push(e,r,i.r,1);r.push(a,a+1,a+2,a,a+2,a+3),a+=4}let o=new d;return o.setAttribute(`position`,new i(Array(t.length).fill(0),3)),o.setAttribute(`aNozzle`,new i(t,3)),o.setAttribute(`aShape`,new i(n,4)),o.setIndex(r),o}async function Ye(e,t){let i=()=>t.pace?.()??Promise.resolve(),[a,o]=await Promise.all([Ue(e,t.pace),me()]);e.initTexture(o),Ve[0]=Ve[1]=!1;let s=await Be(h(373239),i),{engines:c}=s,u=new r(.1,.38,1),d={value:1},f={value:1},p={value:E},g={value:0},_={uPanel:{value:a.texture},uMarks:{value:o},uKeyDir:{value:t.keyDir},uKeyColor:{value:new r(1,.9,.78).multiplyScalar(2.8)},uFillDir:{value:t.fillDir},uFillColor:{value:new r(.36,.5,.7)},uSunDir:{value:t.sunDir},uSunColor:{value:new r(1,.86,.7).multiplyScalar(2.2)},uBounceDir:{value:t.bounceDir},uBounceColor:{value:new r(.24,.46,.5)},uPlanetCenter:{value:t.planetCenter},uPlanetRadius:{value:t.planetRadius},uPlanetLight:{value:t.planetLight},uEngineA:{value:D(-5.5,.38,-1.92)},uEngineB:{value:D(-5.5,.38,1.92)},uEngineC:{value:D(-5.6,-.95,0)},uEngineColor:{value:u},uLampColor:{value:new r(.3,.72,1)},uPower:d,uBump:{value:.013},uDetailScale:{value:.42},uFade:g},v=new n({vertexShader:We,fragmentShader:Ge,uniforms:_}),y=new l(s.hull,v);y.name=`title-ship-hull`,y.frustumCulled=!1;let b=new n({vertexShader:We,fragmentShader:Ge,uniforms:_,defines:{DECAL:1},transparent:!0,depthWrite:!1,polygonOffset:!0,polygonOffsetFactor:-2,polygonOffsetUnits:-2}),x=new l(s.decals,b);x.name=`title-ship-markings`,x.frustumCulled=!1,x.renderOrder=1;let S={value:0},C=new l(Je(c),new n({vertexShader:Ke,fragmentShader:qe,uniforms:{uLength:p,uPower:f,uTime:S,uColor:{value:u},uFade:g},transparent:!0,depthWrite:!1,blending:2}));C.name=`title-ship-plumes`,C.frustumCulled=!1,C.renderOrder=5;let w=new m;w.add(y,x,C);let T=new m;return T.name=`title-ship`,T.add(w),{group:T,update(e,t){let n=e,r=1-t;w.position.set(Math.sin(n*.21)*.1*r,(Math.sin(n*.29+1.1)*.07+Math.sin(n*.11)*.05)*r,Math.sin(n*.17+2)*.12*r),w.rotation.set(Math.sin(n*.19+.4)*.022*r,Math.sin(n*.13+1.3)*.012*r,Math.sin(n*.23+2.2)*.01*r),S.value=e;let i=1+.035*Math.sin(n*11.3)+.025*Math.sin(n*17.9+1);d.value=(re+.6*t)*i,f.value=t*i,p.value=E*(ne+.7*t)},setFade(e){g.value=e},dispose(){a.dispose(),o.dispose(),s.hull.dispose(),s.decals.dispose(),v.dispose(),b.dispose(),C.geometry.dispose(),C.material.dispose()}}}export{Ye as n,v as r,te as t};