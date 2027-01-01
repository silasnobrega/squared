/* fly.js: a small 3D engine for flying through path-traced pictures.
   Every keyframe is a photo with its depth. The depth is turned back into real 3D geometry, placed in the world where that photo was taken,
   and drawn again from the live camera. Between two keyframes both are drawn and blended, so the camera can be anywhere on the path.
   Fly(canvas, { small }) returns { key, has, drop, feed, draw, keep, behind, size, slow, rest, project, H }. World units are feet: x along the street, y away from it, z up. */
self.Fly = function (canvas, set) {
  const g = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' }); if (!g) throw Error('no WebGL 2');
  const CAM = n => `uniform vec3 ${n}p,${n}r,${n}u,${n}f; uniform vec4 ${n}k;`; // k: half-frame size x and y, shift x and y
  const VS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; uniform ivec2 grid; uniform sampler2D dep; uniform float inv,soft,rise; uniform vec4 crop; ${CAM('K')} ${CAM('C')} out vec2 q; out float iz;
vec3 at(ivec2 i){ return texelFetch(dep,clamp(i,ivec2(0),grid-1),0).rgb*255.; } float near(vec3 c){ return (c.r*16.+floor(c.g/16.+.5))/4095.; } // depth is 12 bits: red, then the top half of green
void main(){ ivec2 i=ivec2(gl_VertexID%grid.x, gl_VertexID/grid.x); q=vec2(i)/vec2(grid-1); float d=near(at(ivec2(i.x,grid.y-1-i.y)));
  if(soft>0.){ float m=0.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) m+=near(at(ivec2(i.x+x*6,grid.y-1-i.y+y*6))); d=mix(d,m/9.,soft); } // at rest the camera barely moves, so gentler depth keeps leaves crisp
  iz=max(d*inv,5e-5);
  vec2 e0=vec2(i.x==0?-.6:i.x==grid.x-1?.6:0., i.y==0?-.6:i.y==grid.y-1?.6:0.); // the rim is pulled outwards, so nothing black ever shows
  vec2 a=(q+e0-.5-Kk.zw)*Kk.xy; vec3 e=Kp+(Kr*a.x+Ku*a.y+Kf)/iz-Cp; if(rise!=0.) e.z+=at(ivec2(i.x,grid.y-1-i.y)).b/5.*rise; // blue: how far this part of the roof lifts
  float z=dot(e,Cf); vec2 s=vec2(dot(e,Cr),dot(e,Cu))/Ck.xy; // s/z is the place in the picture, from its centre
  vec2 n=(s+(vec2(.5)+Ck.zw-crop.zw)*z)*2./crop.xy; gl_Position=vec4(n,z*1.00002-1.,z); }`;
  const FS = `#version 300 es
precision highp float; precision highp int; in vec2 q; in float iz; out vec4 o; uniform sampler2D t0,t1,t2,t3,tm; uniform vec4 cut; uniform float time,sway,gap; uniform ivec2 grid;
float h1(vec2 q){ return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453); }
float n2(vec2 q){ vec2 i=floor(q),f=fract(q); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+1.),f.x),f.y); }
void main(){ vec2 r=vec2(q.x,1.-q.y); vec3 c=textureLod(t0,r,0.).rgb; float leaf=smoothstep(.015,.07,c.g-max(c.r,c.b))*sway; if(leaf>0.){ r+=leaf*.0011*(vec2(n2(r*26.+time*.9),n2(r*26.-time*.8+9.))-.5); c=textureLod(t0,r,0.).rgb; } float k=cut==vec4(0)?0.:textureLod(tm,r,0.).r; // only leaves pay for the breeze
  if(k>.006){ if(cut.w<0.){ if(k>cut.x) c=texture(t1,r).rgb; if(k<cut.y) c=texture(t2,r).rgb; if(k<cut.z) c=texture(t3,r).rgb; }
    else if(cut.w>0.){ float e=cut.x-k; c=mix(c,texture(t1,r).rgb,smoothstep(0.,.012,e)*cut.w); c+=vec3(1.,.36,.2)*exp(-abs(e)*70.)*cut.y; } }
  // where a triangle spans a jump in depth it is only guessing, so the other keyframe should win there
  vec2 dq=vec2(length(vec2(dFdx(q.x),dFdy(q.x)))*float(grid.x),length(vec2(dFdx(q.y),dFdy(q.y)))*float(grid.y)); float jump=length(vec2(dFdx(iz),dFdy(iz)))/max(1e-6,max(dq.x,dq.y)); 
  float ok=1.-smoothstep(.004,.012,jump*gap); vec2 m=min(q,1.-q); ok*=gap>0.?smoothstep(0.,.07,min(m.x,m.y)):1.; o=vec4(c,max(ok,.1)); }`;
  const PV = `#version 300 es
out vec2 v; void main(){ v=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(v*2.-1.,0.,1.); }`, PF = `#version 300 es
precision highp float; precision highp int; in vec2 v; out vec4 o; uniform sampler2D A,B,S; uniform float w,time,hail,melt; uniform vec2 px;
float h1(vec2 q){ return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453); }
float drops(vec2 q,float s,float sp,float th){ q.x+=q.y*.13; q*=vec2(s,s*.16); float col=floor(q.x); q.y+=time*sp*(1.+.35*h1(vec2(col,s)))+h1(vec2(col,3.))*40.; vec2 i=vec2(col,floor(q.y)),f=fract(q); float r=h1(i+s); if(r<.80) return 0.; float x=.2+.6*h1(i+7.), l=.22+.3*h1(i+5.); return smoothstep(th,0.,abs(f.x-x))*smoothstep(0.,.1,f.y)*smoothstep(l,l*.55,f.y); }
void main(){ vec4 a=texture(A,v),b=texture(B,v); vec3 c=a.rgb; if(w>0.){ float p=pow(1.-w,3.)*a.a,q=w*w*w*b.a; c=sqrt((a.rgb*a.rgb*p+b.rgb*b.rgb*q)/max(1e-5,p+q)); }
  if(hail>.01){ vec2 q=vec2(v.x*px.x/px.y,v.y); float s=drops(q,26.,4.6,.05)*.55+drops(q+.37,46.,4.,.07)*.34+drops(q+.71,84.,3.3,.1)*.2; c+=vec3(.78,.86,.95)*s*hail; }
  if(melt>0.) c=mix(c,texture(S,v).rgb,melt);
  c+=(h1(gl_FragCoord.xy+fract(time*7.3)*91.)-.5)*.026; o=vec4(c,1.); }`;
  const prog = (a, b) => { const P = g.createProgram(); [[g.VERTEX_SHADER, a], [g.FRAGMENT_SHADER, b]].forEach(([t, s]) => { const o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o); if (!g.getShaderParameter(o, g.COMPILE_STATUS)) throw Error(g.getShaderInfoLog(o)); g.attachShader(P, o); }); g.linkProgram(P); if (!g.getProgramParameter(P, g.LINK_STATUS)) throw Error(g.getProgramInfoLog(P)); const U = {}; for (let i = 0; i < g.getProgramParameter(P, g.ACTIVE_UNIFORMS); i++) { const n = g.getActiveUniform(P, i).name; U[n] = g.getUniformLocation(P, n); } return { P, U }; };
  const M = prog(VS, FS), Q = prog(PV, PF); g.bindVertexArray(g.createVertexArray()); g.useProgram(M.P); ['t0', 't1', 't2', 't3', 'tm', 'dep'].forEach((k, i) => g.uniform1i(M.U[k], i)); g.useProgram(Q.P); g.uniform1i(Q.U.A, 0); g.uniform1i(Q.U.B, 1); g.uniform1i(Q.U.S, 2); g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE); g.pixelStorei(g.UNPACK_ALIGNMENT, 1);
  const grids = {}, keys = {}, meshOf = (w, h) => grids[w + 'x' + h] || (grids[w + 'x' + h] = (() => { const a = new Uint32Array((w - 1) * (h - 1) * 6); let n = 0; for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) { const i = y * w + x; a.set([i, i + 1, i + w, i + 1, i + w + 1, i + w], n); n += 6; } const b = g.createBuffer(); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, b); g.bufferData(g.ELEMENT_ARRAY_BUFFER, a, g.STATIC_DRAW); return { b, n }; })());
  const make = (src, flat) => { const t = g.createTexture(); g.activeTexture(g.TEXTURE7); g.bindTexture(g.TEXTURE_2D, t); src ? g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, src) : g.texImage2D(g.TEXTURE_2D, 0, g.RGB8, 1, 1, 0, g.RGB, g.UNSIGNED_BYTE, new Uint8Array(3)); const f = flat ? g.NEAREST : g.LINEAR; [[g.TEXTURE_MIN_FILTER, f], [g.TEXTURE_MAG_FILTER, f], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]].forEach(([k, v]) => g.texParameteri(g.TEXTURE_2D, k, v)); return t; };
  // a picture arrives in strips, a little per frame, so no single frame has to swallow a whole one
  const queue = [], room = (w, h, flat) => { const t = g.createTexture(); g.activeTexture(g.TEXTURE7); g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA8, w, h); const f = flat ? g.NEAREST : g.LINEAR; [[g.TEXTURE_MIN_FILTER, f], [g.TEXTURE_MAG_FILTER, f], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]].forEach(([k, v]) => g.texParameteri(g.TEXTURE_2D, k, v)); return t; };
  const none = make(), fb = [1, 1, 0, 0].map(d => ({ f: g.createFramebuffer(), t: g.createTexture(), d: d && g.createRenderbuffer() })), fences = []; let W = 1, H = 1, cap = set.small ? 2.5 : 2, was = '', tired = false, args = [1, 1, 1], kept = false, final = null;
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = a => { const l = Math.hypot(...a); return a.map(x => x / l); };
  function frame(c, asp) { // camera settings to position, axes and frame size
    const a = c.az * Math.PI / 180, e = c.el * Math.PI / 180, d = [Math.sin(a) * Math.cos(e), -Math.cos(a) * Math.cos(e), Math.sin(e)], p = [c.x + d[0] * c.dist, c.y + d[1] * c.dist, Math.max(4, c.z + d[2] * c.dist)], f = norm([c.x - p[0], c.y - p[1], c.z - p[2]]), r = norm(cross(f, [0, 0, 1])), k = 2 * Math.tan(c.fov * Math.PI / 360); return { p, r, u: cross(r, f), f, k: [k * asp, k, c.sx, -c.sy], open: c.open || 0 };
  }
  const put = (n, c) => { ['p', 'r', 'u', 'f'].forEach(k => g.uniform3fv(M.U[n + k], c[k])); g.uniform4fv(M.U[n + 'k'], c.k); };
  const crop = c => { const v = W / H, r = c.asp / v, x = (r > 1 ? 1 / r : 1) / 1.035, y = (r > 1 ? 1 : r) / 1.035; return [x, y, Math.max(x / 2, Math.min(1 - x / 2, c.cx)), Math.max(y / 2, Math.min(1 - y / 2, .5 + (1 - y) * .4))]; };
  function finish(to) { const [w, time, hail, melt] = final; g.bindFramebuffer(g.FRAMEBUFFER, to); g.viewport(0, 0, canvas.width, canvas.height); g.disable(g.DEPTH_TEST); g.useProgram(Q.P); [0, 1, 2].forEach(i => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, i === 2 && !melt ? none : fb[i].t); }); g.uniform1f(Q.U.w, w); g.uniform1f(Q.U.time, time); g.uniform1f(Q.U.hail, hail); g.uniform1f(Q.U.melt, melt); g.uniform2f(Q.U.px, W, H); g.drawArrays(g.TRIANGLES, 0, 3); }
  return {
    // pics: { 0: photo, 1..3: other roofs, m: mask, d: depth }, inv: what full depth stands for, cam: where it was taken
    // pics are strips from decode.js, idx is the mesh or null for every point; done() runs once it is all on the graphics card
    key(id, { pics, idx }, inv, cam, asp, done) { const t = {}, k = { t, inv, cam: frame(cam, asp), w: pics.d.w, h: pics.d.h };
      for (const n in pics) { const p = pics[n]; t[n] = room(p.w, p.h, n === 'd'); p.s.forEach(([y, b]) => queue.push(() => { g.activeTexture(g.TEXTURE7); g.bindTexture(g.TEXTURE_2D, t[n]); g.texSubImage2D(g.TEXTURE_2D, 0, 0, y, b.width, b.height, g.RGBA, g.UNSIGNED_BYTE, b); b.close(); })); }
      queue.push(() => { if (idx) { k.m = { b: g.createBuffer(), n: idx.length }; g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, k.m.b); g.bufferData(g.ELEMENT_ARRAY_BUFFER, idx, g.STATIC_DRAW); } if (keys[id]) this.drop(id); keys[id] = k; done && done(); }); },
    // hand over waiting strips for about ms milliseconds, always at least one
    feed(ms, most) { const t = performance.now(); let n = 0; while (queue.length) { queue.shift()(); if (++n >= most || performance.now() - t > ms) break; } return queue.length; },
    has: id => !!keys[id], drop(id) { const k = keys[id]; if (k) { Object.values(k.t).forEach(t => g.deleteTexture(t)); if (k.m) g.deleteBuffer(k.m.b); delete keys[id]; } },
    // the same size again costs nothing: phones ask each time the address bar moves
    get H() { return H; },
    size(...a) { if (a.length) args = a; W = args[0]; H = args[1]; const r = Math.min(args[2], cap, 2560 / Math.max(W, 1), W < 700 && H > W ? Math.max(2, 1990 / H) : 9), w = Math.max(1, Math.round(W * r)), h = Math.max(1, Math.round(H * r)); tired = false; if (was === w + 'x' + h) return; was = w + 'x' + h; canvas.width = w; canvas.height = h; kept = false; final = null; fb.forEach(b => { g.activeTexture(g.TEXTURE7); g.bindTexture(g.TEXTURE_2D, b.t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, null); [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]].forEach(([k, v]) => g.texParameteri(g.TEXTURE_2D, k, v)); g.bindFramebuffer(g.FRAMEBUFFER, b.f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, b.t, 0); if (b.d) { g.bindRenderbuffer(g.RENDERBUFFER, b.d); g.renderbufferStorage(g.RENDERBUFFER, g.DEPTH_COMPONENT24, w, h); g.framebufferRenderbuffer(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.RENDERBUFFER, b.d); } }); },
    // a slow device gets a few pixels less, never softer than its pictures, and only once it stands still
    slow() { tired = true; }, rest() { if (tired) { cap = Math.max(Math.min(2, args[2]) , cap * .85); this.size(); } },
    // cam: the live camera, with asp and cx; a and b: { id, cut }; w: 0 shows only a
    draw(cam, a, b, w, time, hail, sway, soft, melt = 0) {
      const C = frame(cam, cam.asp), cr = crop(cam); g.enable(g.DEPTH_TEST); g.disable(g.BLEND); g.viewport(0, 0, canvas.width, canvas.height); g.useProgram(M.P); put('C', C); g.uniform4fv(M.U.crop, cr); g.uniform1f(M.U.time, time % 600); g.uniform1f(M.U.sway, sway); g.uniform1f(M.U.soft, soft);
      [a, b].forEach((q, j) => { if (j && !w) return; const e = keys[q.id], far = Math.hypot(...e.cam.p.map((x, i) => x - C.p[i])); g.bindFramebuffer(g.FRAMEBUFFER, fb[j].f); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT); put('K', e.cam); g.uniform1f(M.U.inv, e.inv); g.uniform1f(M.U.rise, C.open - e.cam.open); g.uniform1f(M.U.gap, w ? far / C.k[1] : 0); g.uniform2i(M.U.grid, e.w, e.h); g.uniform4fv(M.U.cut, q.cut || [0, 0, 0, 0]);
        ['0', '1', '2', '3', 'm', 'd'].forEach((k, i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, e.t[k] || none); }); const m = e.m || meshOf(e.w, e.h); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, m.b); g.drawElements(g.TRIANGLES, m.n, g.UNSIGNED_INT, 0); g.invalidateFramebuffer(g.FRAMEBUFFER, [g.DEPTH_ATTACHMENT]); });
      final = [w, time % 600, hail, kept ? melt : 0]; finish(null); fences.push([g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0), performance.now()]); g.flush();
    },
    // hold on to the picture that is on screen now, so the next one can melt in over it
    keep() { if (!final) return; finish(fb[3].f); [fb[2], fb[3]] = [fb[3], fb[2]]; kept = true; },
    // true while the graphics card is still working on the last two pictures
    behind() { while (fences.length) { const [f, t] = fences[0]; if (g.getSyncParameter(f, g.SYNC_STATUS) !== g.SIGNALED && performance.now() - t < 250) break; g.deleteSync(f); fences.shift(); } return fences.length > 1; },
    project(cam, p) { const C = frame(cam, cam.asp), [x, y, cx, cy] = crop(cam), e = p.map((v, i) => v - C.p[i]), dot = b => e[0] * b[0] + e[1] * b[1] + e[2] * b[2], z = dot(C.f); return [((dot(C.r) / z / C.k[0] + .5 + C.k[2] - cx) / x + .5) * W, (.5 - (dot(C.u) / z / C.k[1] + .5 + C.k[3] - cy) / y) * H]; },
  };
};

/* scene.js: what is special about this page's seven scenes. */
{ const clamp = t => Math.max(0, Math.min(1, t)), mix = (a, b, t) => a + (b - a) * t;
self.SCENE = {
  K: ['hero', 'jobs', 'text', 'claim', 'build', 'money', 'end'], dir: 'f',
  // other roofs per scene; cx is which part to keep when the window is narrower than the picture
  MORE: { claim: { 1: 'red', m: 'mask' }, build: { 1: 'deck', 2: 'felt', 3: 'new', m: 'mask' } }, CX: [.6, .5, .62, .66, .6, .62, .5],
  labels: [[0, 0, 31], [-112, 0, 31], [112, 0, 31], [-56, -176, 31], [56, -176, 31], [0, 134, 31], [112, 134, 31]], amount: 9220,
  // the same formula the pictures were rendered with (path.py)
  cam(M, i, u) { const P = M.shots, a = P[i], b = P[i + 1] || a, CX = this.CX, q = { asp: M.asp, cx: mix(CX[i], CX[i + 1] ?? CX[i], u) }; for (const k in a) q[k] = mix(a[k], b[k], u); q.dist = a.dist * (b.dist / a.dist) ** u; q.el = mix(a.el, b.el, b.el > a.el ? u ** (i === 5 ? .38 : .6) : 1 - (1 - u) ** .6); return q; },
  // which roof shows where, for the two scenes that have more than one
  roof(k, h, u, okT, calm) {
    if (k === 'claim') { const s = calm ? 1 : clamp(h / .55), on = (1 - okT) * (1 - clamp(u * 9)); return [s * 1.1, s > 0 && s < 1 ? on : 0, 0, on]; }
    if (k === 'build') { const off = clamp(h / .3), felt = clamp((h - .3) / .5), lay = clamp((h - .4) / .56); return [1.02 - off * 1.05, felt ? felt * 1.12 : -1, lay ? lay * 1.05 : -1, -1]; }
    return [0, 0, 0, 0];
  },
  arrive: k => k === 'claim' ? [0, 0, 0, 0] : [2, -1, -1, k === 'build' ? -1 : 0],
  hail: (i, u) => i === 2 ? 1 - clamp(u * 2.2) : i === 1 ? clamp(u * 2.4 - 1.4) : 0,
  names: (i, u) => i === 1 ? 1 - clamp(u * 14) : i === 0 ? clamp((u - .93) * 14) : 0,
  count: (i, h, calm) => calm || i > 3 ? 1 : i < 3 ? 0 : clamp(h / .55),
}; }

/* engine.js: flies the camera. It runs in a worker of its own, so nothing the page does can hold up a frame, and it keeps time with the screen:
   up to 120 pictures a second where the screen can show them. The page only tells it where the scroll is. Where a worker can't draw, the page runs this same file itself.
   Engine(canvas, set, send) returns the function that takes messages. */
self.Engine = function (canvas, set, send) {
  const { K, MORE, CX, dir } = SCENE, { calm, moves, timer } = set, clamp = t => Math.max(0, Math.min(1, t)), ease = t => t * t * (3 - 2 * t), glide = t => t * t * t * (t * (t * 6 - 15) + 10), clock = () => performance.timeOrigin + performance.now();
  const fly = Fly(canvas, set), jobs = {}, busy = {}, used = {}; let A = 'w', M = moves.w, tall = false, stops = [], plain = [0, 0], y = 0, pos = -1, vel = 0, ok = 0, okT = 0, mx = 0, my = 0, px = 0, py = 0, run = 0, live = false, hidden = false, dead = false, turn = 0;
  const cam = (i, u) => SCENE.cam(M, i, u), pic = (k, l) => `img/${k}-${A}${l ? '-' + l : ''}.webp`, sid = i => A + '-' + i, fid = (i, j) => `${A}${i}-${j}`, file = (i, j) => `${dir}/${A}${i}-${String(j).padStart(2, '0')}`;
  const opened = (srcs, name) => new Promise((yes, no) => { jobs[++turn] = [yes, no]; send({ want: turn, srcs, name, A }); });

  /* loading: the scene on screen, then the other scenes, then the flight, coarse steps first. Only some flight pictures sit on the graphics card at once. */
  async function scene(i, r) { const k = K[i], id = sid(i); if (fly.has(id)) return; const f = { 0: pic(k), d: pic(k, 'd') }; for (const n in MORE[k] || {}) f[n] = pic(k, MORE[k][n]); try { const p = await opened(f, k + '-' + A); if (r === run && !fly.has(id)) await new Promise(yes => { fly.key(id, p, M.inv[k], cam(i, 0), M.asp, yes); wake(); }); } catch { send({ miss: k }); } }
  function upload(i, j) { const id = fid(i, j), inv = M.frames[`${i}-${j}`], r = run; if (used[id] || fly.has(id)) used[id] = clock(); if (!inv || fly.has(id) || busy[id] || Object.keys(busy).length > 1) return; busy[id] = 1; used[id] = clock();
    const n = file(i, j), over = () => { delete busy[id]; wake(); }; opened({ 0: n + '.webp', d: n + '-d.webp' }, n.slice(dir.length + 1)).then(p => { if (r !== run) return over(); fly.key(id, p, inv, cam(i, j / M.steps[i]), M.asp, () => { over(); const all = Object.keys(used).filter(q => fly.has(q)).sort((a, b) => used[a] - used[b]); while (all.length > (tall ? 14 : 12)) { const q = all.shift(); fly.drop(q); delete used[q]; } }); }).catch(() => { delete used[id]; setTimeout(over, 4000); }); }
  async function load() {
    const r = ++run, left = new Set(K.keys()), near = () => { const w = at(y), c = w.i + (w.u > .5); return [...left].sort((a, b) => Math.abs(a - c - .1) - Math.abs(b - c - .1))[0]; }, order = []; // always the scene closest to the reader next
    while (left.size) { const k = near(); left.delete(k); order.push(k); await scene(k, r); if (r !== run) return; if (!live && fly.has(sid(at(pos < 0 ? y : pos).i))) { live = true; draw(clock(), 0); send({ live: 1 }); } wake(); }
    if (calm) return; const warm = []; for (const step of [4, 2, 1]) for (const k of order) if (k < 6) warm.push(along(k).slice(1, -1).filter(j => step === 1 || j % step === 0 || j < 1).flatMap(j => [file(k, j) + '.webp', file(k, j) + '-d.webp'])); send({ warm });
  }
  // i: the scene we are in, h: how far through its stay, u: how far along the flight to the next one
  function at(y) { let i = 0; while (i < stops.length - 1 && y >= stops[i + 1].a) i++; const s = stops[i], n = stops[i + 1]; return { i, h: s ? clamp((y - s.a) / Math.max(1, s.b - s.a)) : 0, u: n ? glide(clamp((y - s.c) / Math.max(1, n.a - s.c))) : 0 }; }
  const marks = {}, along = i => marks[A + i] || (marks[A + i] = [0, ...Object.keys(M.frames).filter(q => q.startsWith(i + '-')).map(q => +q.slice(2)), M.steps[i] || 1].sort((a, b) => a - b)); // where the pictures of a flight sit
  function pick(i, u) { // the nearest picture on each side that is ready
    const P = along(i), e = P.length - 1, n = P[e], x = u * n; let hi = Math.max(1, P.findIndex(p => p >= x)), lo = hi - 1;
    for (const q of [hi, lo, ...(vel < 0 ? [lo - 1, lo - 2, lo - 3, hi + 1] : [hi + 1, hi + 2, hi + 3, lo - 1])]) if (q > 0 && q < e) upload(i, P[q]);
    if (tall && !calm && u < .02) for (let s = Math.max(2, Math.ceil(e / 7)), q = s; q < e; q += s) upload(i, P[q]); // standing still: get a coarse set for the whole next flight ready
    while (lo > 0 && !fly.has(fid(i, P[lo]))) lo--; while (hi < e && !fly.has(fid(i, P[hi]))) hi++; return { lo: P[lo], hi: P[hi], n, t: clamp((x - P[lo]) / (P[hi] - P[lo])) };
  }

  /* one picture on screen */
  let drawn = 0, pair = '', shown = [0, 0, 0], melt = 0, names = 0, sum = -1;
  function draw(now, dt) { drawn++;
    // the camera hangs on a soft spring, worked out exactly, so it glides the same at any frame rate and never jerks when a finger lands or lets go
    if (pos < 0 || calm) { pos = y; vel = 0; } else { const w = 11, d = pos - y, e = Math.exp(-w * dt), q = (vel + w * d) * dt; pos = y + (d + q) * e; vel = (vel - w * q) * e; if (Math.abs(pos - y) < .05 && Math.abs(vel) < 1) { pos = y; vel = 0; } }
    px += (mx - px) * (1 - Math.exp(-dt * 3)); py += (my - py) * (1 - Math.exp(-dt * 3)); okT = calm ? ok : okT + (ok - okT) * (1 - Math.exp(-dt * 4)); if (Math.abs(ok - okT) < .002) okT = ok;
    const w = at(pos), i = w.i, s = calm ? 0 : now / 1000 % 6000, u = calm ? Math.round(w.u) : w.u, C = cam(i, u), covered = plain[0] <= y && plain[1] >= y + fly.H;
    if (!calm) { const rest = 1 - Math.min(1, u * 8, (1 - u) * 8) * (u > 0 ? 1 : 0); C.az += (px * .7 + Math.sin(s * .21) * .35) * (.4 + .6 * rest); C.el += (py * .35 + Math.cos(s * .17) * .18) * (.4 + .6 * rest); C.dist *= 1 - .02 * w.h * (1 - Math.min(1, u * 3)); }
    const k = pick(i, u), key = j => j === 0 ? { id: sid(i), cut: SCENE.roof(K[i], w.h, u, okT, calm) } : j === k.n ? { id: sid(i + 1), cut: SCENE.arrive(K[i + 1]) } : { id: fid(i, j) }, a = key(k.lo), b = key(k.hi), t = ease(clamp((k.t - .2) / .6)), hail = calm ? 0 : SCENE.hail(i, u);
    if (!covered) { const ra = fly.has(a.id), rb = k.hi !== k.lo && fly.has(b.id); if (ra || rb) {
      const p = ra ? a : b, q = rb ? b : a, m = ra && rb ? t : 0, name = p.id + ' ' + q.id;
      // when better pictures arrive in the middle of a blend, the old view melts into the new one instead of popping
      if (name !== pair) { const solo = shown[2] < .03 ? shown[0] : shown[2] > .97 ? shown[1] : 0, next = m < .03 ? p.id : m > .97 ? q.id : 0; if (pair && !calm && !(solo && solo === next)) { fly.keep(); melt = 1; } pair = name; }
      shown = [p.id, q.id, m]; melt = Math.max(0, melt - dt / .2); fly.draw(C, p, q, m, s, hail, calm ? 0 : 1, 1 - clamp(Math.min(u, 1 - u) * M.steps[Math.min(i, 5)] * 4), ease(melt)); } }
    const show = SCENE.names(i, u, C); if (show || names) { names = show; send({ show, at: show ? SCENE.labels.map(p => fly.project(C, p)) : null }); }
    const c = Math.round(SCENE.amount * SCENE.count(i, w.h, calm)); if (c !== sum) send({ sum: sum = c });
    return { still: pos === y && okT === ok && !melt, covered, hail };
  }

  /* keeping time. Safari holds a page to 60 pictures a second, but a worker may set its own pace, so there a timer locked to the screen's beat is used. */
  let hz = set.hz, next = 0, phase = 0, on = false, last = 0, late = 0, count = 0, tick = 0, fed = 0, asked = 0;
  const wake = () => { if (!on && !hidden && !dead) { on = true; last = 0; line(); } };
  function line() { if (!timer) return requestAnimationFrame(t => beat(performance.timeOrigin + t)); const P = 1000 / hz, now = clock(); next = Math.max(next + P, phase + Math.ceil((now + .3 - phase) / P) * P); if (next > now + 3 * P) next = now + P; setTimeout(go, Math.max(0, Math.floor(next - now - .6))); }
  function go() { while (clock() < next) ; beat(next); } // at most about a millisecond, to land exactly on the beat
  function beat(t) {
    if (hidden || dead) { on = false; return; } tick++; if (clock() - asked < 400) send({ ask: 1 }); // where is the scroll now?
    const since = Math.min(6, Math.max(1, (t - fed) / 17)), left = fly.feed(live ? 1.5 * since : 60, live ? Math.round((hz > 60 ? 2 : 3) * since) : 99); fed = t; const idle = live && pos === y && okT === ok && !melt;
    if (idle && tick % Math.max(1, Math.round((timer ? hz : 60) / (tall ? 30 : 60)))) return line(); // standing still needs fewer pictures, and keeps a phone cool
    if (fly.behind()) { if (++late, ++count > 90) pace(); return line(); } // the graphics card is still busy: never queue pictures up
    const gap = last ? t - last : 1000 / hz, r = live ? draw(t, Math.min(.05, Math.max(0, gap) / 1000)) : { still: true, covered: true }; last = t; if (!idle && ++count > 90) pace();
    if (r.still) fly.rest(); if (calm ? r.still && !left : r.covered && r.still && !left) { on = false; return; } line();
  }
  function pace() { const share = late / count; late = count = 0; if (share > .22) hz > 60 && timer ? hz = 60 : fly.slow(); } // an even 60 looks better than an uneven 120

  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); dead = true; send({ lost: 1 }); });
  return m => {
    if (m.size) fly.size(...m.size);
    if (m.lay) { stops = m.lay.stops; plain = m.lay.plain; y = m.lay.y; if (m.lay.A !== A || !run) { A = m.lay.A; tall = A === 't'; M = moves[A]; pair = ''; load(); } }
    if (m.y !== undefined) { if (m.y !== y) asked = clock(); y = m.y; } if (m.ok !== undefined) ok = m.ok; if (m.mx !== undefined) { mx = m.mx; my = m.my; }
    if (m.beat) { const P = 1000 / hz, e = ((m.beat - phase) % P + P * 1.5) % P - P / 2; phase = phase ? phase + e * .15 : m.beat; }
    if (m.hidden !== undefined) hidden = m.hidden;
    if (m.got) { const j = jobs[m.got]; delete jobs[m.got]; j && (m.r ? j[0](m.r) : j[1]()); }
    if (m.test) return send({ test: { drawn, hz, late, pos, y, vel, W: canvas.width, H: canvas.height } });
    if (!m.beat && !m.got) wake();
  };
};
if (typeof document === 'undefined') { let post = null; onmessage = ({ data: m }) => { try { if (m.start) { post = Engine(m.start.canvas, m.start, q => postMessage(q)); } else post(m); } catch (e) { postMessage({ fail: String(e && e.message || e) }); } }; }
