/* Direction 1, Signal. The house is only ever light: grains drawn from the laser scan. One unbroken flight, driven by the scroll, and at the end the house becomes its price. */
import { WebGLRenderer, Scene, PerspectiveCamera, BufferGeometry, BufferAttribute, Points, Mesh, ShaderMaterial, MeshBasicMaterial, AdditiveBlending, Vector3, Vector2, GLSL3, DoubleSide, PlaneGeometry } from 'three';
import { $, clamp, ease, mix, num, usd, calm, small, start, mesh, scatter, loop } from './kit.js';

const V = `
in vec3 aN;in vec4 aK;in vec2 aG;out vec3 vC;out float vA;uniform float uT,uForm,uNum,uPx,uTop,uSize,uNear,uScan,uPlan;uniform vec3 uSun,uEye;uniform vec2 uRes;
void main(){float h=aK.x,h2=aK.y,kind=aK.z,base=aK.w;vec3 p=position;
  float f=clamp(uForm*2.1-h*.6-(1.-clamp(p.y/uTop,0.,1.))*.5,0.,1.);f=1.-pow(1.-f,4.);p.y+=(1.-f)*(60.+h2*220.);p.xz*=mix(1.+h*.5,1.,f); // it rains down into place
  float air=kind>1.5&&kind<2.5?1.:.12;p+=vec3(sin(uT*.5+h*40.),sin(uT*.4+h2*70.)*.7,cos(uT*.45+h*55.))*.3*air;
  vec3 n=aN,e=normalize(uEye-p);float lit=max(dot(n,uSun),0.),rim=pow(1.-abs(dot(n,e)),3.),b;
  if(kind<.5)b=mix(.05+lit*lit*.95+rim*.35,.10+lit*.75,uPlan);else if(kind<1.5)b=(.035+lit*.30+rim*.12)*mix(.25,1.,clamp(p.y/uTop*1.5,0.,1.));else if(kind<2.5)b=base*.95;else if(kind<3.5)b=base*.5;else if(kind<4.5)b=1.4;else b=.55; // roof, walls, trees, ground, edges
  b*=1.-smoothstep(.45,1.,length(p.xz)/uSize)*.97;
  float s=abs(p.x*.8+p.z*.6-uScan),line=exp(-s*1.5)*step(.5,uForm);float on=step(h2,clamp(b*1.25,0.,1.));
  vec4 c=projectionMatrix*viewMatrix*vec4(p,1.);float w=c.w;
  float t=aG.x>-5.?clamp(uNum*1.9-h*.9,0.,1.):0.;t=t*t*(3.-2.*t);vec3 q=c.xyz/w;float mid=sin(t*3.14159);q.xy=mix(q.xy,aG,t)+vec2(sin(h*71.)*.12,cos(h2*67.)*.2)*mid;q.z=mix(q.z,-.5,step(.02,t));
  float fade=aG.x>-5.?1.:1.-smoothstep(0.,.5,uNum)*.93;
  vA=max(on*min(1.,.30+b*.9),step(.02,t)*mix(.5,.95,t))*fade*mix(smoothstep(0.,.25,f),1.,step(.999,uForm));vA=max(vA,line*.8*fade*step(h2,.5)*(1.-t));vC=mix(vec3(1.),vec3(.16,.40,1.)*1.6,clamp(line*1.5,0.,1.)*(1.-t));
  gl_Position=vec4(q*1.,1.);if(w<uNear||vA<.01)gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=mix(clamp(uPx*(kind>3.5?.085:.07)/w,uRes.x*1.05,uRes.x*3.),uRes.x*uRes.y,t);}`;
const F = `precision highp float;in vec3 vC;in float vA;out vec4 o;void main(){float d=1.-smoothstep(.3,.5,length(gl_PointCoord-.5));o=vec4(vC*vA*d,1.);}`;

start(async d => {
  const H = d.house, R = new WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }), cv = R.domElement; $('#pic').append(cv); cv.setAttribute('aria-label', 'Your house, drawn from its laser scan'); const cam = new PerspectiveCamera(32, 1, .5, 3000), sc = new Scene();
  /* grains */
  const k = small ? .34 : 1, L = [], put = (p, n, kind, base = 1) => L.push([p, n, kind, base]), sun = new Vector3(-.62, .58, .53).normalize(), up = new Vector3(0, 1, 0), r = H.size;
  scatter(H.roofs, 150000 * k).forEach(g => put(g.p, g.n, 0)); scatter(H.walls, 80000 * k).forEach(g => put(g.p, g.n, 1));
  H.edges.forEach(e => { const n = Math.ceil(e.a.distanceTo(e.b) * 26 * k), m = e.type === 'valley' || e.type === 'step' ? .5 : 1; for (let i = 0; i < n * m; i++) put(e.a.clone().lerp(e.b, Math.random()).add(new Vector3((Math.random() - .5) * .16, .12, (Math.random() - .5) * .16)), up, 4); });
  H.walls.forEach(w => w.pts.forEach((a, i) => { const b = w.pts[(i + 1) % w.pts.length]; if (Math.hypot(a.x - b.x, a.z - b.z) > .3 && Math.max(a.y, b.y) > 3) return; const n = Math.ceil(a.distanceTo(b) * 22 * k); for (let j = 0; j < n; j++) put(a.clone().lerp(b, Math.random()).addScaledVector(w.n, .1), w.n, 5); }));
  const T = d.cloud.filter(c => c.k === 1 && c.p.y - H.lift(c.p.x, c.p.z) > 3), times = T.length ? Math.min(40, Math.ceil(110000 * k / T.length)) : 0, near = T.length ? Math.min(3, 2.2 * Math.sqrt(4000 / T.length)) : 0; T.forEach(c => { for (let i = 0; i < times; i++) { const v = new Vector3().randomDirection().multiplyScalar(i ? near * Math.cbrt(Math.random()) : 0), p = c.p.clone().add(v), g = p.y - H.lift(p.x, p.z); if (g > 1) put(p, v.lengthSq() ? v.normalize() : up, 2, clamp(.25 + g / 60 + Math.max(0, v.dot(sun)) * .7)); } });
  for (let i = 0; i < 120000 * k; i++) { const a = Math.random() * 6.283, q = Math.sqrt(Math.random()) * r, x = Math.cos(a) * q, z = Math.sin(a) * q, y = H.lift(x, z), c = Math.abs((y * 1 + 1000) % 1 - .5); put(new Vector3(x, y, z), up, 3, c < .06 ? 1 : .13); }
  const N = L.length, P = new Float32Array(N * 3), Q = new Float32Array(N * 3), K = new Float32Array(N * 4), G = new Float32Array(N * 2).fill(-9); L.forEach(([p, n, kind, b], i) => { P.set([p.x, p.y, p.z], i * 3); Q.set([n.x, n.y, n.z], i * 3); K.set([Math.random(), Math.random(), kind, b], i * 4); });
  const geo = new BufferGeometry(), gA = new BufferAttribute(G, 2); geo.setAttribute('position', new BufferAttribute(P, 3)); geo.setAttribute('aN', new BufferAttribute(Q, 3)); geo.setAttribute('aK', new BufferAttribute(K, 4)); geo.setAttribute('aG', gA);
  const U = Object.fromEntries(Object.entries({ uT: 0, uForm: calm ? 1 : 0, uNum: 0, uPx: 1, uTop: H.top, uSize: r, uNear: 3, uScan: 0, uPlan: 0, uSun: sun, uEye: cam.position, uRes: new Vector2(1, 1) }).map(([k, v]) => [k, { value: v }])), pts = new Points(geo, new ShaderMaterial({ glslVersion: GLSL3, vertexShader: V, fragmentShader: F, uniforms: U, transparent: true, blending: AdditiveBlending, depthWrite: false })); pts.frustumCulled = false; pts.renderOrder = 2;
  const solid = new MeshBasicMaterial({ colorWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 4 }), body = [new Mesh(mesh(H.roofs), solid), new Mesh(mesh(H.walls), solid)], gp = new PlaneGeometry(r * 2, r * 2, 60, 60).rotateX(-Math.PI / 2), ga = gp.attributes.position; for (let i = 0; i < ga.count; i++) ga.setY(i, H.lift(ga.getX(i), ga.getZ(i)) - .4); body.push(new Mesh(gp, solid)); sc.add(...body, pts);

  /* the price, as places for grains to land */
  let W = 1, h = 1, dpr = 1; const text = usd(d.p.total);
  function number() { const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }), w = 1400, tall = Math.round(w * h / W), phone = W < 700; c.width = w; c.height = tall; let f = 100; x.font = `600 ${f}px Geist`; x.letterSpacing = '-5px'; f = Math.min(100 * w * (phone ? .9 : .9) / x.measureText(text).width, tall * .62); x.font = `600 ${f}px Geist`; x.letterSpacing = `${-.05 * f}px`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.fillText(text, w / 2, tall * (phone ? .36 : .40)); const a = x.getImageData(0, 0, w, tall).data, on = []; for (let i = 3; i < a.length; i += 4) if (a[i] > 128) on.push((i - 3) / 4); for (let i = 0; i < N; i++) { const kind = K[i * 4 + 2]; if ((kind > 1.5 && kind < 3.5) || (kind > .5 && kind < 1.5)) continue; const q = on[Math.random() * on.length | 0]; G[i * 2] = ((q % w) + Math.random()) / w * 2 - 1; G[i * 2 + 1] = 1 - ((q / w | 0) + Math.random()) / tall * 2; } gA.needsUpdate = true; }
  function size() { W = innerWidth; h = innerHeight; dpr = Math.min(devicePixelRatio || 1, 2); R.setPixelRatio(dpr); R.setSize(W, h); cam.aspect = W / h; U.uPx.value = h * dpr / (2 * Math.tan(16 * Math.PI / 180)); U.uRes.value.set(dpr * (dpr > 1.5 ? 1.3 : 1), W < 700 ? 1.15 : 1.5); number(); }
  addEventListener('resize', size); size();

  /* the flight. yaw, pitch, how close, what height to look at, and where on the screen the house sits */
  const rad = Math.hypot(...H.half), roofY = (H.top + H.eave) / 2, shots = () => { const p = W < 700; return [
    { y: -34, p: 12, d: p ? 1.75 : 1.68, t: H.top * .5, x: p ? 0 : .13, v: p ? -.08 : -.03 },
    { y: -66, p: 30, d: p ? 1.0 : .86, t: H.top * .84, x: p ? 0 : .2, v: p ? -.14 : -.12 },
    { y: -180, p: 89, d: p ? 1.9 : 1.75, t: roofY, x: p ? 0 : .17, v: p ? -.17 : 0, plan: 1 },
    { y: -230, p: 22, d: p ? 3.6 : 3.2, t: H.top * .5, x: 0, v: 0, num: 1 }]; };
  const cap = [...document.querySelectorAll('.cap')]; let s = 0, was = -1; const t0 = performance.now(), eye = new Vector3();
  loop((t, dt) => { const max = document.documentElement.scrollHeight - h, goal = clamp(scrollY / max) * 3; s += (goal - s) * (calm ? 1 : 1 - Math.exp(-dt * 5)); const S = shots(), i = Math.min(2, Math.floor(s)), e = ease(clamp((s - i - .12) / .76)), a = S[i], b = S[i + 1], g = (k, z = 0) => mix(a[k] ?? z, b[k] ?? z, e);
    const yaw = (g('y') + (calm ? 0 : Math.sin(t * .12) * 5)) * Math.PI / 180, pit = g('p') * Math.PI / 180, dist = g('d') * rad / Math.tan(16 * Math.PI / 180) / Math.min(1, cam.aspect * 1.15); eye.set(Math.sin(yaw) * Math.cos(pit), Math.sin(pit), Math.cos(yaw) * Math.cos(pit)).multiplyScalar(dist); const ty = g('t'); cam.position.set(eye.x, Math.max(eye.y + ty, H.lift(0, 0) + 3), eye.z); cam.up.set(0, 1, 0); cam.lookAt(0, ty, 0); cam.setViewOffset(W, h, -g('x') * W, -g('v') * h, W, h);
    U.uT.value = t; U.uForm.value = calm ? 1 : Math.min(1, (performance.now() - t0) / 4200); U.uNum.value = ease(clamp((s - 2.25) / .7)); U.uPlan.value = g('plan'); U.uScan.value = ((t * 16) % (r * 2.6)) - r * 1.3; 
    const now = Math.round(s); if (now !== was && Math.abs(s - now) < .42) { cap.forEach((c, j) => c.classList.toggle('on', j === now)); was = now; } else if (Math.abs(s - now) >= .42 && was >= 0) { cap.forEach(c => c.classList.remove('on')); was = -1; }
    R.render(sc, cam); });
  const q = d.h.test, W2 = (k, n) => d.m[k] >= 3 ? `<li><b>${num(d.m[k])} ft</b>${n}</li>` : '';
  $('#n0').textContent = d.line; $('#s0').textContent = `Drawn from a ${d.year || ''} laser scan of your roof.`; $('#n1').textContent = num(d.m.area) + ' sq ft'; $('#s1').textContent = `Of roof. ${Math.round(q.hit * 100)}% of our test points landed within 10 inches.`; $('#n2').textContent = d.m.pitch + '/12 slope'; $('#m2').innerHTML = W2('ridge', 'Ridges') + W2('hip', 'Hips') + W2('valley', 'Valleys') + W2('eave', 'Eaves') + W2('rake', 'Rakes'); $('#n3').textContent = text; $('#s3').textContent = `Your new roof, installed. Most likely ${usd(d.p.low)} to ${usd(d.p.high)}.`;
});
