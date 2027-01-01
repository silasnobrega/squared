/* house3d.js: a claim's house as a lit 3D model. Built from the same geometry the numbers are measured from (roof.js).
   const h = House3D(element, {theme:'dark'|'light'}); h.show(claim, rule, spin); h.nudge(degrees). Missing work glows red.
   Draws only when something changes. Returns null when the browser has no WebGL.
   A line sweeps the roof the first time a claim opens and whenever its marks change. h.still(claim, canvas), h.keep(canvas), h.snap(w,h) */
(function () {
  const RAD = Math.PI / 180, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const LABEL = { eave: 'Eaves', rake: 'Rakes', ridge: 'Ridge', hip: 'Hips', valley: 'Valleys', step: 'Wall flashing' }, AREA = ['slopes', 'measure', 'waste', 'steep', 'high', 'layer', 'deck'], isArea = r => AREA.includes(r) || r.startsWith('slope:');
  const THEMES = {
    day: { bg: '#cfe2ec', key: 3.1, rim: .5, sky: .8, env: .5, wall: '#efe9dc', trim: '#ffffff', roof: '#74767c', glow: 0, won: '#111111', expo: 1, grass: '#86a25f', leaf: '#6c8c50', bark: '#77634f', pave: '#d3d0c8', found: '#a8a49b', door: '#8c2f1f' },
    dark: { bg: '#000000', key: 2.7, rim: 1.7, sky: .26, env: .34, wall: '#b4b5b6', trim: '#e4e4e2', roof: '#74767c', glow: 1.25, won: '#ffffff', expo: 1, grass: '#36432c', leaf: '#4d5f3e', bark: '#4b423a', pave: '#4b4c50', found: '#5d5d60', door: '#1a1b1e' },
    light: { bg: '#f4f4f4', key: 2.7, rim: .8, sky: .95, env: .6, wall: '#fbfbfa', trim: '#ffffff', roof: '#5b5d61', glow: 0, won: '#111111', expo: 1, grass: '#f0f1ee', leaf: '#eceee9', bark: '#c4c3bf', pave: '#fafafa', found: '#cfcfcd', door: '#1d1f22' },
  };
  const RED = '#ff5a14';
  function guess(m) { const s = Math.hypot(1, m.pitch / 12), A = Math.max(4, m.sq) * 100 / s, W = Math.sqrt(A / 1.7); return { kind: m.hip ? 'hip' : 'gable', L: W * 1.7, W, p: m.pitch || 6, stories: m.stories || 1, pipes: m.pipes, vents: Math.min(6, m.vents), layers: 1, wing: m.valley ? { cx: W * .85, w: W * .5, d: W * .18 } : null }; }
  function rng(s) { return () => (s = (s * 16807) % 2147483647) / 2147483647; }

  /* ---------- surfaces, drawn once ---------- */
  let tex = null;
  function surfaces(T) {
    if (tex) return tex;
    const S = 1024, r = rng(77), mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
    const [a, x] = mk(S, S), [b, y] = mk(S, S); // laminated shingles: 10 ft by 10 ft, 24 courses
    x.fillStyle = '#8d8d8d'; x.fillRect(0, 0, S, S); y.fillStyle = '#707070'; y.fillRect(0, 0, S, S);
    const n = 24, h = S / n;
    for (let i = 0; i < n; i++) {
      let u = -r() * 60;
      while (u < S) { const w = 22 + r() * 62, t = 112 + r() * 78, up = r() < .5, top = i * h; x.fillStyle = `rgb(${t},${t},${t + 2})`; x.fillRect(u, top, w, h); y.fillStyle = up ? '#a8a8a8' : '#6e6e6e'; y.fillRect(u, top, w, h); if (up) { x.fillStyle = 'rgba(0,0,0,.3)'; x.fillRect(u + w - 2, top, 2, h); } u += w; }
      x.fillStyle = 'rgba(0,0,0,.5)'; x.fillRect(0, i * h + h - 5, S, 5); y.fillStyle = '#101010'; y.fillRect(0, i * h + h - 5, S, 5);
    }
    const d = x.getImageData(0, 0, S, S); for (let i = 0; i < d.data.length; i += 4) { const g = (r() - .5) * 40; d.data[i] += g; d.data[i + 1] += g; d.data[i + 2] += g; } x.putImageData(d, 0, 0);
    const [c, z] = mk(64, 512); z.fillStyle = '#fff'; z.fillRect(0, 0, 64, 512); for (let i = 0; i < 16; i++) { const g = z.createLinearGradient(0, i * 32, 0, i * 32 + 32); g.addColorStop(0, '#fff'); g.addColorStop(.86, '#e9e9e9'); g.addColorStop(.9, '#8d8d8d'); g.addColorStop(1, '#c9c9c9'); z.fillStyle = g; z.fillRect(0, i * 32, 64, 32); }
    const [f, q] = mk(512, 512); const g = q.createRadialGradient(256, 256, 20, 256, 256, 256); g.addColorStop(0, '#fff'); g.addColorStop(.3, '#a8a8a8'); g.addColorStop(.62, '#2e2e2e'); g.addColorStop(1, '#000'); q.fillStyle = g; q.fillRect(0, 0, 512, 512);
    const [gr, gx] = mk(512, 512); gx.fillStyle = '#8a8a8a'; gx.fillRect(0, 0, 512, 512); for (let i = 0; i < 9000; i++) { const v = 80 + r() * 120; gx.strokeStyle = `rgb(${v},${v},${v * .92})`; gx.lineWidth = 1 + r(); const X = r() * 512, Y = r() * 512; gx.beginPath(); gx.moveTo(X, Y); gx.lineTo(X + (r() - .5) * 8, Y - 4 - r() * 9); gx.stroke(); }
    const [lf, lx] = mk(128, 128); for (let i = 0; i < 26; i++) { const v = 130 + r() * 125, A = r() * 6.3, d = r() * 48; lx.save(); lx.translate(64 + Math.cos(A) * d, 64 + Math.sin(A) * d); lx.rotate(r() * 6.3); lx.fillStyle = `rgb(${v},${v},${v * .9})`; lx.beginPath(); lx.ellipse(0, 0, 13, 5.5, 0, 0, 6.3); lx.fill(); lx.restore(); }
    const [wn, wx] = mk(512, 192); [['#ffb768', '#e07f30'], ['#ffc98a', '#c96f2c'], ['#ffa850', '#a9561d'], ['#5a3a20', '#24170d']].forEach((k, i) => { const X = i * 128, G = wx.createLinearGradient(0, 0, 0, 192); G.addColorStop(0, k[0]); G.addColorStop(1, k[1]); wx.fillStyle = G; wx.fillRect(X, 0, 128, 192); if (i < 3) { const L = wx.createRadialGradient(X + 40 + i * 24, 96, 2, X + 40 + i * 24, 96, 74); L.addColorStop(0, '#fff3d8'); L.addColorStop(1, '#ffd9a000'); wx.fillStyle = L; wx.fillRect(X, 0, 128, 192); } wx.fillStyle = i === 1 ? '#7a451fcc' : '#8f5427b0'; for (let q = 0; q < 3; q++) { wx.fillRect(X + q * 8, 0, 6, 192); wx.fillRect(X + 122 - q * 8, 0, 6, 192); } if (i === 2) { wx.fillStyle = '#5c331766'; for (let q = 0; q < 96; q += 8) wx.fillRect(X, q, 128, 4); } });
    const t = (k, srgb) => { const o = new T.CanvasTexture(k); o.wrapS = o.wrapT = T.RepeatWrapping; o.anisotropy = 8; if (srgb) o.colorSpace = T.SRGBColorSpace; return o; };
    return tex = { shingle: t(a, 1), bump: t(b), siding: t(c, 1), fade: t(f), grass: t(gr, 1), leaf: t(lf, 1), win: t(wn, 1) };
  }
  function studio(T, dark) { // soft boxes to reflect, like a car studio
    const s = new T.Scene(), box = (w, h, d, x, y, z, k) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color: new T.Color(k, k, k) })); m.position.set(x, y, z); s.add(m); };
    s.background = new T.Color(dark ? .045 : .72, dark ? .045 : .72, dark ? .05 : .73); box(16, .1, 7, 0, 9, 0, dark ? 7 : 5); box(.1, 7, 12, -12, 4, 2, dark ? 3 : 2.4); box(.1, 5, 9, 12, 3, -3, dark ? 1.6 : 1.8); box(30, .1, 30, 0, -4, 0, dark ? .03 : .8); return s;
  }

  window.House3D = function (host, opt = {}) {
    const T = window.THREE; if (!T) return null;
    const P = THEMES[opt.theme || 'day'], dark = opt.theme === 'dark';
    let R; try { R = new T.WebGLRenderer({ canvas: opt.canvas, antialias: true, alpha: false, powerPreference: 'high-performance', stencil: false }); } catch (e) { return null; }
    const cv = R.domElement; cv.style.cssText = 'display:block;width:100%;height:100%;touch-action:pan-y;cursor:grab'; cv.setAttribute('role', 'img'); host.append(cv);
    const tags = document.createElement('div'); tags.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden'; host.append(tags);
    const full = Math.min(2, devicePixelRatio || 1), small = Math.min(screen.width, screen.height) < 700; let dpr = full, slow = 0; R.setPixelRatio(full); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.shadowMap.autoUpdate = false; R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = P.expo;
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(24, 1, 5, 900), M = surfaces(T);
    scene.background = new T.Color(P.bg); let bodies = new Map();
    const pm = new T.PMREMGenerator(R); scene.environment = pm.fromScene(studio(T, dark), .03).texture; scene.environmentIntensity = P.env; pm.dispose();
    const key = new T.DirectionalLight('#fff6ea', P.key); key.castShadow = true; key.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048); key.shadow.bias = -.0006; key.shadow.normalBias = .25; key.shadow.radius = 5; scene.add(key, key.target);
    const rim = new T.DirectionalLight('#cfdcff', P.rim); scene.add(rim, rim.target); scene.add(new T.HemisphereLight('#ffffff', dark ? '#1a1a1c' : '#cfcfcf', P.sky));
    /* one shared patch: the scan line, the ground fading into the page, and trees that step aside for the camera */
    const rgb = x => { const n = parseInt(x.slice(1), 16); return new T.Vector3(n >> 16 & 255, n >> 8 & 255, n & 255).multiplyScalar(1 / 255); };
    const U = { uScan: { value: 1e4 }, uDir: { value: new T.Vector2(1, 0) }, uLine: { value: 0 }, uWas: { value: new T.Vector3(1, 1, 1) }, uInk: { value: dark ? new T.Vector3(1, 1, 1) : new T.Vector3(-.8, -.8, -.8) }, uBg: { value: rgb(P.bg) }, uR: { value: new T.Vector2(40, 90) } };
    const HEAD = 'varying vec3 vWp;uniform float uScan,uLine,uSide,uVis;uniform vec2 uDir,uR;uniform vec3 uBg,uInk,uWas;\n', LINE = 'float sd=dot(vWp.xz,uDir)-uScan;';
    const END = { body: LINE + 'gl_FragColor.rgb+=uInk*uLine*(smoothstep(.55,0.,abs(sd))*.9+smoothstep(9.,0.,-sd)*step(sd,0.)*.13);', wall: 'gl_FragColor.rgb*=.62+.38*smoothstep(-.5,4.,vWp.y);' + LINE + 'gl_FragColor.rgb+=uInk*uLine*(smoothstep(.45,0.,abs(sd))*.7+smoothstep(9.,0.,-sd)*step(sd,0.)*.1);', mark: LINE + 'if(sd*uSide>0.)discard;', ground: LINE + 'gl_FragColor.rgb+=uInk*uLine*smoothstep(.5,0.,abs(sd))*.28;gl_FragColor.rgb=mix(gl_FragColor.rgb,uBg,smoothstep(uR.x,uR.y,length(vWp.xz)));',
      leaf: 'if(fract(52.98*fract(dot(floor(gl_FragCoord.xy),vec2(.0671,.00584))))>uVis)discard;gl_FragColor.rgb=mix(gl_FragColor.rgb,uBg,smoothstep(uR.x,uR.y*1.1,length(vWp.xz))*.8);' }; END.blade = END.ground;
    const patch = (m, kind, more) => { m.onBeforeCompile = s => { Object.assign(s.uniforms, U, { uSide: { value: 1 }, uVis: { value: 1 } }, more); s.vertexShader = 'varying vec3 vWp;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvWp=(modelMatrix*vec4(transformed,1.)).xyz;'); s.fragmentShader = HEAD + s.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n' + END[kind === 'roof' ? 'body' : kind]); if (kind === 'roof') s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nif(dot(vWp.xz,uDir)>uScan)diffuseColor.rgb*=uWas;'); if (kind === 'leaf' || kind === 'blade') s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection=1.;vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;'); }; m.customProgramCacheKey = () => kind; return m; };
    const std = (o, kind = 'body', more) => patch(new T.MeshStandardMaterial({ shadowSide: T.DoubleSide, ...o }), kind, more), flat = (o, side) => patch(new T.MeshBasicMaterial({ toneMapped: false, ...o }), 'mark', { uSide: { value: side } });
    const mat = { roof: std({ map: M.shingle, bumpMap: M.bump, bumpScale: 5, roughness: .94, color: P.roof }, 'roof'), cap: std({ color: dark ? '#2b2c2f' : '#3e4043', roughness: .95 }), wall: std({ map: M.siding, color: P.wall, roughness: .82 }, 'wall'), trim: std({ color: P.trim, roughness: .5 }), dark: std({ color: '#2a2c30', roughness: .45, metalness: .3 }), door: std({ color: P.door, roughness: .32 }), metal: std({ color: '#c6c9cd', roughness: .35, metalness: .75 }), brick: std({ color: '#6b4539', roughness: .95 }), found: std({ color: P.found, roughness: .95 }),
      glass: std({ color: dark ? '#0a0704' : '#28303a', roughness: .08, emissive: dark ? '#ffffff' : '#000000', emissiveMap: M.win, emissiveIntensity: P.glow }), lamp: std({ color: '#fff', emissive: '#ffd9a0', emissiveIntensity: dark ? 3 : 0 }),
      grass: std({ map: dark ? M.grass : null, color: P.grass, roughness: 1 }, 'ground'), blade: std({ color: P.grass, roughness: 1, side: T.DoubleSide, vertexColors: true, envMapIntensity: .6 }, 'blade'), pave: std({ color: P.pave, roughness: .9 }, 'ground'), pool: patch(new T.MeshBasicMaterial({ color: '#ff9a45', map: M.fade, blending: T.AdditiveBlending, transparent: true, opacity: .2, depthWrite: false }), 'body') };
    const tones = side => ({ red: flat({ color: RED }, side), halo: flat({ color: RED, transparent: true, opacity: dark ? .2 : .13, depthWrite: false }, side), area: std({ map: M.shingle, bumpMap: M.bump, bumpScale: 5, roughness: .8, color: dark ? '#d42a12' : '#e23a20', emissive: '#ff2a08', emissiveIntensity: .05, emissiveMap: M.shingle }, 'mark', { uSide: { value: side } }), won: flat({ color: P.won }, side), wonArea: flat({ color: P.won, transparent: true, opacity: .16, depthWrite: false, side: T.DoubleSide }, side), chalk: flat({ color: dark ? '#ffffff' : '#ffffff' }, side) });
    const TN = tones(1), TO = tones(-1); // what is true now, and what it replaces ahead of the line
    const bark = std({ color: P.bark, roughness: 1 }), porch = dark ? [0, 1].map(() => { const l = new T.PointLight('#ffb066', 0, 26, 1.7); scene.add(l); return l; }) : [];
    let body = null, marks = null, c = null, g = null, focus = null, yaw = 32, E0 = opt.elev || 15, elev = E0, zoom = 1, raf = 0, w = 0, h = 0, C, size0, spots = [], look = [0, 0, 0];

    const v3 = (x, y, z) => new T.Vector3(x - C[0], z + g.wall, -(y - C[1])), of = q => v3(q[0], q[1], q[2]);
    /* a flat polygon in the house's own coordinates; uv in feet */
    function face(pts, n, off = 0, scale = 1) {
      const N = new T.Vector3(n[0], n[2], -n[1]).normalize(), U = Math.abs(N.y) > .999 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0).cross(N).normalize(), V = N.clone().cross(U).normalize();
      const p = pts.map(of).map(q => q.addScaledVector(N, off)), flat = p.map(q => new T.Vector2(q.dot(U), q.dot(V))), ccw = T.ShapeUtils.area(flat) > 0, tri = T.ShapeUtils.triangulateShape(ccw ? flat : flat.slice().reverse(), []), at = i => ccw ? i : p.length - 1 - i;
      const pos = [], uv = [], nor = []; tri.forEach(t => t.forEach(i => { const k = at(i); pos.push(p[k].x, p[k].y, p[k].z); uv.push(flat[k].x / scale, flat[k].y / scale); nor.push(N.x, N.y, N.z); }));
      const G = new T.BufferGeometry(); G.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); G.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); G.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); return G;
    }
    const mesh = (G, m, sh = 3) => { const o = new T.Mesh(G, m); o.castShadow = !!(sh & 1); o.receiveShadow = !!(sh & 2); return o; };
    /* hundreds of small parts become one mesh per material, so a frame is a handful of draws */
    function bake(grp) {
      const by = new Map(), out = new T.Group(); grp.children.forEach(o => { const k = o.material; if (!by.has(k)) by.set(k, []); by.get(k).push(o); });
      by.forEach((L, m) => {
        const N = L.reduce((a, o) => a + (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count), 0), pos = new Float32Array(N * 3), nor = new Float32Array(N * 3), uv = new Float32Array(N * 2); let k = 0; const p = new T.Vector3();
        L.forEach(o => { o.updateMatrix(); const G = o.geometry, ix = G.index, A = G.attributes, n = ix ? ix.count : A.position.count, still = !o.position.lengthSq() && o.quaternion.w === 1; for (let i = 0; i < n; i++, k++) { const j = ix ? ix.getX(i) : i; p.fromBufferAttribute(A.position, j); if (!still) p.applyMatrix4(o.matrix); pos[k * 3] = p.x; pos[k * 3 + 1] = p.y; pos[k * 3 + 2] = p.z; p.fromBufferAttribute(A.normal, j); if (!still) p.applyQuaternion(o.quaternion); nor[k * 3] = p.x; nor[k * 3 + 1] = p.y; nor[k * 3 + 2] = p.z; uv[k * 2] = A.uv.getX(j); uv[k * 2 + 1] = A.uv.getY(j); } G.dispose(); });
        const G = new T.BufferGeometry(); G.setAttribute('position', new T.BufferAttribute(pos, 3)); G.setAttribute('normal', new T.BufferAttribute(nor, 3)); G.setAttribute('uv', new T.BufferAttribute(uv, 2)); const o = mesh(G, m); o.castShadow = L.some(x => x.castShadow); o.receiveShadow = L.some(x => x.receiveShadow); out.add(o);
      }); return out;
    }
    const soup = () => { const p = [], n = [], u = [], c = []; return { p, n, u, c, mesh(m, sh) { const G = new T.BufferGeometry(); G.setAttribute('position', new T.Float32BufferAttribute(p, 3)); G.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); G.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); if (c.length) G.setAttribute('color', new T.Float32BufferAttribute(c, 3)); return mesh(G, m, sh); } }; };
    /* a leafy ball: small cards of leaves, shaded as one round mass */
    function leaves(s, x, y, z, rx, ry, n, size, rnd) {
      for (let i = 0; i < n; i++) {
        const a = rnd() * 6.283, v = rnd() * 2 - 1, q = Math.sqrt(1 - v * v), k = .72 + rnd() * .34, nx = Math.cos(a) * q, nz = Math.sin(a) * q, cx = x + nx * rx * k, cy = y + v * ry * k, cz = z + nz * rx * k;
        const t = rnd() * 6.283, w = rnd() * 6.283, ax = Math.cos(t), ay = Math.sin(t) * Math.cos(w), az = Math.sin(t) * Math.sin(w), l0 = Math.hypot(ay, ax) || 1, bx = -ay / l0, by = ax / l0, h = size * (.7 + rnd() * .6);
        const P0 = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]], m = .8 + rnd() * .2; P0.forEach(e => { s.p.push(cx + (ax * e[0] + bx * e[1]) * h, cy + (ay * e[0] + by * e[1]) * h, cz + az * e[0] * h); const L = Math.hypot(nx, v + .35, nz); s.n.push(nx / L, (v + .35) / L, nz / L); s.u.push((e[0] + 1) / 2, (e[1] + 1) / 2); });
      }
    }
    function rod(a, b, r, m, seg = 8, sh = 3) { const A = a.isVector3 ? a : of(a), B = b.isVector3 ? b : of(b), d = B.clone().sub(A), o = mesh(new T.CylinderGeometry(r, r, d.length(), seg), m, sh); o.position.copy(A).addScaledVector(d, .5); o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); return o; }
    function block(wd, ht, dp, m, at, ry = 0) { const o = mesh(new T.BoxGeometry(wd, ht, dp), m); o.position.copy(at); o.rotation.y = ry; return o; }

    /* what is guessed on a real house gets its own copy of each material, so it can be shaded apart */
    const plain = { wall: [{ map: M.siding, color: P.wall, roughness: .82 }, 'wall'], trim: [{ color: P.trim, roughness: .5 }], found: [{ color: P.found, roughness: .95 }], glass: [{ color: dark ? '#0a0704' : '#28303a', roughness: .08 }], door: [{ color: P.door, roughness: .32 }], pave: [{ color: P.pave, roughness: .9 }], water: [{ color: dark ? '#26323a' : '#c3ced4', roughness: .15 }, 'ground'] }, unsure = {};
    const pick = (k, guess) => !guess ? mat[k] : unsure[k] || (unsure[k] = std(...plain[k]));
    const lift = (x, y) => { const q = g.spec.real && g.spec.real.ground; if (!q) return 0; const u = Math.max(0, Math.min(q.nx - 1.001, (x - q.x0) / q.step)), v = Math.max(0, Math.min(q.ny - 1.001, (y - q.y0) / q.step)), i = u | 0, j = v | 0, a = u - i, b = v - j, z = (m, n) => q.z[n * q.nx + m]; return (z(i, j) * (1 - a) + z(i + 1, j) * a) * (1 - b) + (z(i, j + 1) * (1 - a) + z(i + 1, j + 1) * a) * b; };
    /* walls, openings, boards and decks of a real house. x and y as in roof.js, z in feet above the ground at the front door */
    function shellOf(q) {
      const up = p => [p[0], p[1], p[2] - g.wall], B = (x0, x1, y0, y1, z0, z1, k, u) => { const o = block(Math.abs(x1 - x0), Math.abs(z1 - z0), Math.abs(y1 - y0), pick(k, u), of([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2 - g.wall])); body.add(o); return o; };
      q.walls.forEach(w => body.add(mesh(face(w.pts.map(up), w.n, 0, 8), pick(w.k || 'wall', w.guess)))); q.boards.forEach(b => B(...b));
      q.open.forEach(o => {
        const N = new T.Vector3(o.n[0], 0, -o.n[1]), d = new T.Vector3(N.z, 0, -N.x), ry = Math.atan2(N.x, N.z), c0 = of([o.at[0], o.at[1], 0]), wd = o.w - .6, ht = o.z1 - o.z0 - .6, z = (o.z0 + o.z1) / 2;
        const put = (u, y, a, b, k, out, dp = .2) => { const p = c0.clone().addScaledVector(d, u).addScaledVector(N, out); p.y = y; body.add(block(a, b, dp, k === 'dark' || k === 'metal' || k === 'lamp' ? mat[k] : pick(k, o.guess), p, ry)); };
        put(0, z, wd + .6, ht + .6, 'trim', .04, .26);
        if (o.kind === 'door') { put(0, z, wd, ht, 'door', .12, .14); [[-.25, .24], [.25, .24], [-.25, -.24], [.25, -.24]].forEach(e => put(wd * e[0], z + ht * e[1], wd * .32, ht * .36, 'dark', .2, .06)); put(wd * .4, z - .2, .16, .5, 'metal', .3, .2); return; }
        if (o.kind === 'garage') { for (let i = 0; i < 4; i++) put(0, o.z0 + .3 + ht * (i + .5) / 4, wd, ht / 4 - .1, 'wall', .12, .14); for (let i = 0; i < 4; i++) put(wd * (i - 1.5) / 4, o.z0 + .3 + ht * .875, wd / 4 - .8, .9, 'glass', .2, .1); return; }
        put(0, z, wd, ht, 'glass', .13, .12); put(0, z, .12, ht, 'trim', .16, .08); if (o.kind === 'slider') return; put(0, z - ht / 2 - .3, wd + 1, .3, 'trim', .14, .5); put(0, z, wd, .12, 'trim', .16, .08);
      });
      q.decks.forEach(k => { B(k.x0, k.x1, k.y0, k.y1, k.z - .6, k.z, 'pave', k.sure ? 0 : 1); const pole = (a, b, r) => { const A = of(up(a)), Q = of(up(b)), o = rod(A, Q, r, pick('trim', 1), 6); body.add(o); };
        k.rails.forEach(([ax, ay, bx, by]) => { const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / .6)); pole([ax, ay, k.z + 3], [bx, by, k.z + 3], .12); pole([ax, ay, k.z + .3], [bx, by, k.z + .3], .07); for (let i = 0; i <= n; i++) { const x = ax + (bx - ax) * i / n, y = ay + (by - ay) * i / n; pole([x, y, k.z], [x, y, k.z + 3], i % 8 ? .045 : .15); } });
        [k.x0 + .4, k.x1 - .4].forEach(x => [k.y0 + .4, k.y1 - .4].forEach(y => pole([x, y, lift(x, y) - 1], [x, y, k.z - .3], .24))); });
    }

    let trees = [], lamps = [];
    function build() {
      if (body) scene.remove(body); const old = bodies.get(g); if (old) { bodies.delete(g); bodies.set(g, old); ({ body, trees, lamps } = old); place(); return; }
      body = new T.Group(); trees = []; lamps = []; const s = g.spec, sl = s.p / 12, t = .55, inset = 1.1;
      const gar = s.garage, wing = s.wing, x1 = s.L + (gar ? gar.g : 0), y0 = wing ? -wing.d : 0;
      g.facets.forEach(f => {
        body.add(mesh(face(f.pts, f.n, 0, 10), mat.roof));
        f.pts.forEach((a, i) => { const b = f.pts[(i + 1) % f.pts.length], dn = q => [q[0], q[1], q[2] - t], n = [b[1] - a[1], -(b[0] - a[0]), 0], m = f.pts.reduce((k, q) => [k[0] + q[0] / f.pts.length, k[1] + q[1] / f.pts.length], [0, 0]); if (n[0] * (a[0] - m[0]) + n[1] * (a[1] - m[1]) < 0) { n[0] = -n[0]; n[1] = -n[1]; } if (Math.hypot(n[0], n[1]) > .01) body.add(mesh(face([a, b, dn(b), dn(a)], n), mat.trim)); });
        body.add(mesh(face(f.pts.map(q => [q[0], q[1], q[2] - t]), f.n.map(x => -x)), mat.trim, 2));
      });
      g.edges.forEach(e => { if (e.type === 'ridge' || e.type === 'hip') body.add(rod(e.a, e.b, .3, mat.cap, 6)); if (e.type === 'eave') { const u = f => g.facets.find(x => x.id === f), n = u(e.facets[0]).n, k = Math.hypot(n[0], n[1]) || 1, o = q => [q[0] + n[0] / k * .22, q[1] + n[1] / k * .22, q[2] - .3]; const r = rod(o(e.a), o(e.b), .26, mat.trim, 4); body.add(r); } });
      const box = (ax, ay, bx, by, top, group) => ({ ax, ay, bx, by, top, group });
      /* walls sit in from the eaves, the way a real roof overhangs */
      const up = z => z + inset * sl - t, inS = { main: q => [Math.max(inset, Math.min(s.L - inset, q[0])), Math.max(inset, Math.min(s.W - inset, q[1]))], wing: wing && (q => [Math.max(wing.cx - wing.w / 2 + inset, Math.min(wing.cx + wing.w / 2 - inset, q[0])), Math.max(-wing.d + inset, Math.min(inset + .5, q[1] === 0 ? inset + .5 : q[1]))]), garage: gar && (q => [Math.min(s.L + gar.g - inset, q[0] <= s.L ? s.L - inset : q[0]), Math.max((s.W - gar.w) / 2 + inset, Math.min((s.W + gar.w) / 2 - inset, q[1]))]) };
      const ground = -g.wall, groupTop = { main: 0, wing: 0, garage: -(g.wall - 9) };
      g.walls.forEach(wl => {
        const base = groupTop[wl.group], pts = wl.pts.map(q => { const [x, y] = inS[wl.group](q); return [x, y, q[2] <= ground + .01 ? ground : Math.abs(q[2] - base) < .01 ? up(base) : q[2] - t]; });
        body.add(mesh(face(pts, wl.n, 0, 8), mat.wall)); openings(wl, pts, base);
      });
      if (s.real) shellOf(s.real);
      const at = (q, z = 0) => of([q[0], q[1], q[2] + z]);
      g.pipes.forEach(p => { body.add(rod(at(p.at, -.3), at(p.at, 1.7), .2, mat.dark, 14)); const k = mesh(new T.CylinderGeometry(.24, .62, .4, 16), mat.dark); k.position.copy(at(p.at, .16)); body.add(k); });
      g.vents.forEach(p => { const o = block(1.5, .55, 1.5, mat.dark, at(p.at, .5)); o.rotation.x = p.facet === 'b' ? -Math.atan(sl) : Math.atan(sl); body.add(o); });
      if (g.chimney) { const q = g.chimney.at; body.add(block(3.2, 8, 3.2, mat.brick, at(q, 1.4)), block(3.8, .5, 3.8, mat.trim, at(q, 5.6)), rod(at([q[0], q[1], 0], q[2] + 5.8), at([q[0], q[1], 0], q[2] + 7), .7, mat.found, 12)); }
      if (g.dish) { const o = mesh(new T.SphereGeometry(1.4, 24, 12, 0, Math.PI * 2, 0, .9), mat.metal); o.material.side = T.DoubleSide; o.position.copy(at(g.dish.at, 2.6)); o.rotation.set(-2.2, .5, 0); body.add(rod(at(g.dish.at, -.2), at(g.dish.at, 2), .1, mat.metal), o); }
      const shell = bake(body); yard(shell); body = shell; bodies.set(g, { body, trees, lamps }); if (bodies.size > 12) { const k = bodies.keys().next().value; if (k !== g) { bodies.get(k).body.traverse(o => o.geometry && o.geometry.dispose()); bodies.delete(k); } }
      place();
    }
    function place() {
      scene.add(body); U.uR.value.set(size0 * .5, size0 * (dark ? 1.02 : .95)); porch.forEach((l, i) => { const q = lamps[i]; l.intensity = q ? 38 : 0; if (q) l.position.copy(q); });
      const S = size0 * .86, k = key.shadow.camera; k.left = k.bottom = -S; k.right = k.top = S; k.near = 1; k.far = size0 * 5; k.updateProjectionMatrix();
    }
    /* lawn, paths, planting. World coordinates: +z is the street. */
    function yard(out) {
      const s = g.spec, rnd = rng(Math.round(s.L * 97 + s.W * 13) || 7), X = x => x - C[0], Z = y => C[1] - y, Rg = size0 * 1.15, real = s.real, hy = (x, z) => real ? lift(x + C[0], C[1] - z) : 0, G = real ? land(Rg, hy, X, Z) : new T.CircleGeometry(Rg, 48); if (!real) G.rotateX(-Math.PI / 2); const u = G.attributes.uv; if (!real) for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * Rg / 7, u.getY(i) * Rg / 7);
      out.add(mesh(G, mat.grass, 2)); const keep = [], slab = (x0, y0, x1, y1, h = .12) => { keep.push([Math.min(X(x0), X(x1)) - .3, Math.min(Z(y0), Z(y1)) - .3, Math.max(X(x0), X(x1)) + .3, Math.max(Z(y0), Z(y1)) + .3]); const n = Math.max(1, Math.round(Math.abs(y1 - y0) / 11)); for (let i = 0; i < n; i++) { const d = (y1 - y0) / n; paths.add(block(Math.abs(x1 - x0), h * 2, Math.abs(d) - .16, mat.pave, new T.Vector3((X(x0) + X(x1)) / 2, 0, Z(y0 + d * (i + .5))))); } }, paths = new T.Group();
      if (s.garage) { const w = Math.min(17, s.garage.g - 2), m = s.L + s.garage.g / 2; slab(m - w / 2, (s.W - s.garage.w) / 2 + 1, m + w / 2, -size0); }
      if (body.door) { const d = body.door; slab(d.x - 2.4, .8, d.x + 2.4, -4.4); slab(d.x - 1.9, -4.4, d.x + 1.9, -size0); }
      if (real) real.paved.forEach(p => { keep.push([X(p[0]) - .3, Z(p[3]) - .3, X(p[2]) + .3, Z(p[1]) + .3]); paths.add(block(p[2] - p[0], .5, p[3] - p[1], mat.pave, new T.Vector3((X(p[0]) + X(p[2])) / 2, p[4] - .25, (Z(p[1]) + Z(p[3])) / 2))); });
      const pv = bake(paths); pv.children.forEach(o => { o.castShadow = false; out.add(o); });
      const inHouse = (x, z) => { const x0 = X(0), x1 = X(s.L + (s.garage ? s.garage.g : 0)), z0 = Z(s.W), z1 = Z(0); return (x > x0 && x < x1 && z > z0 && z < z1) || (s.wing && Math.abs(x - X(s.wing.cx)) < s.wing.w / 2 && z >= z1 && z < z1 + s.wing.d) || keep.some(k => x > k[0] && x < k[2] && z > k[1] && z < k[3]); };
      const b = soup(), nB = small ? 11000 : 20000; for (let i = 0; i < nB; i++) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * size0 * .92, x = Math.cos(a) * d, z = Math.sin(a) * d; if (inHouse(x, z)) continue; const h = .35 + rnd() * .55, t = rnd() * 6.283, w = .1, kk = .7 + rnd() * .7, lx = (rnd() - .5) * .5, lz = (rnd() - .5) * .5; let k = kk; const y = hy(x, z); b.p.push(x - Math.cos(t) * w, y, z - Math.sin(t) * w, x + Math.cos(t) * w, y, z + Math.sin(t) * w, x + lx, y + h, z + lz); b.n.push(lx * .6, 1, lz * .6, lx * .6, 1, lz * .6, lx, 1, lz); b.u.push(0, 0, 1, 0, 0, 1); const q = dark ? k * .55 : (k = .82 + k * .1, k * .93); b.c.push(q, q, q, q, q, q, k, k, k); }
      out.add(b.mesh(mat.blade, 2));
      const lm = { map: M.leaf, alphaTest: .45, side: T.DoubleSide, roughness: 1, color: P.leaf, envMapIntensity: .5 };
      const sh = soup(), bush = (x, z, r) => { if (!keep.some(k => x > k[0] - r && x < k[2] + r && z > k[1] - r && z < k[3] + r)) leaves(sh, x, hy(x, z) + r * .72, z, r, r * .8, Math.round(70 * r), .62, rnd); };
      const row = (x0, x1, z) => { for (let x = x0 + 2; x < x1 - 1.5; x += 3 + rnd() * 2.2) bush(X(x), z + .6 + rnd() * .5, 1.25 + rnd() * .8); };
      const y0 = Z(1.1) + 1.3; if (real) real.bushes.forEach(q => bush(X(q[0]), Z(q[1]), q[2])); else if (s.wing) { const a = s.wing.cx - s.wing.w / 2, e = s.wing.cx + s.wing.w / 2; row(0, a - 1.5, y0); row(e + 1.5, s.L, y0); row(a, e, Z(-s.wing.d + 1.1) + 1.3); } else row(0, s.L, y0); if (!real) row(2, s.L, Z(s.W - 1.1) - 2);
      out.add(sh.mesh(std(lm, 'leaf')));
      const hx = g.box[0] / 2, hz = (s.W + (s.wing ? s.wing.d : 0)) / 2; (real ? real.trees.map(q => [X(q[0]), Z(q[1]), q[2]]) : [[-hx - 13, -hz - 9, 30], [hx * .3, -hz - 21, 37], [hx + 15, -hz - 5, 27], [-hx - 19, hz + 13, 17]]).forEach(([x, z, h]) => { const by = hy(x, z);
        const vis = { value: 1 }, grp = new T.Group(), m = std(lm, 'leaf', { uVis: vis }), wood = std({ color: P.bark, roughness: 1 }, 'leaf', { uVis: vis }), at = (a, b, c) => new T.Vector3(x + a, by + b, z + c), L = soup(), tr = new T.Group(); h *= (dark ? .8 : .74) * (s.stories > 1 ? 1 : .76) + rnd() * .1;
        tr.add(taper(at(0, -.2, 0), at(.3, h * .5, .2), h * .026, h * .014, wood)); for (let i = 0; i < 9; i++) { const a = i * 2.4 + rnd(), e = i === 8 ? 0 : h * (.15 + rnd() * .1), y = h * (.5 + (i % 4) * .1 + (i === 8 ? .3 : 0)), q = [Math.cos(a) * e, y, Math.sin(a) * e], r = h * (.13 + rnd() * .05); if (e) tr.add(taper(at(.1, h * (.3 + rnd() * .14), .1), at(...q), h * .009, h * .004, wood)); leaves(L, x + q[0], by + y, z + q[2], r, r * .82, small ? 80 : 120, h * .034, rnd); }
        const t = bake(tr); t.children.forEach(o => grp.add(o)); grp.add(L.mesh(m)); out.add(grp); trees.push({ x, z, vis });
      });
      if (dark && body.panes) { const pl = soup(); body.panes.forEach(q => { if (q.dim) return; const c0 = q.p.clone().addScaledVector(q.N, 4), D = new T.Vector3(-q.N.z, 0, q.N.x), w = 7.5, l = 8; [[-1, -1], [1, 1], [1, -1], [-1, -1], [-1, 1], [1, 1]].forEach(e => { pl.p.push(c0.x + D.x * w * e[0] + q.N.x * l * e[1], .22, c0.z + D.z * w * e[0] + q.N.z * l * e[1]); pl.n.push(0, 1, 0); pl.u.push((e[0] + 1) / 2, (e[1] + 1) / 2); }); }); mat.pool.side = T.DoubleSide; out.add(pl.mesh(mat.pool, 0)); }
    }
    function land(Rg, hy, X, Z) { // the lot's own slope, tucked under the house and its paving
      const n = 64, st = 2 * Rg / n, P = [], N = [], Q = [], ix = [], flat = [[0, 0, g.spec.L, g.spec.W, -1.2], ...g.spec.real.paved.map(p => [p[0], p[1], p[2], p[3], p[4] - .5])], y = (x, z) => { let h = hy(x, z); flat.forEach(f => { if (x > X(f[0]) - st && x < X(f[2]) + st * .2 && z > Z(f[3]) - st * .2 && z < Z(f[1]) + st * .6) h = Math.min(h, f[4]); }); return h; };
      const V0 = (i, j) => { const x = -Rg + i * st, z = -Rg + j * st, v = new T.Vector3(hy(x - 2, z) - hy(x + 2, z), 4, hy(x, z - 2) - hy(x, z + 2)).normalize(); P.push(x, y(x, z), z); N.push(v.x, v.y, v.z); Q.push(x / 7, z / 7); };
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) [[0, 0], [0, 1], [1, 0], [1, 0], [0, 1], [1, 1]].forEach(e => V0(i + e[0], j + e[1]));
      const G = new T.BufferGeometry(); G.setAttribute('position', new T.Float32BufferAttribute(P, 3)); G.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); G.setAttribute('uv', new T.Float32BufferAttribute(Q, 2)); return G;
    }
    function taper(A, B, r0, r1, m) { const d = B.clone().sub(A), o = mesh(new T.CylinderGeometry(r1, r0, d.length(), 9), m); o.position.copy(A).addScaledVector(d, .5); o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); return o; }
    function openings(wl, pts, base) {
      const a = of(pts[0]), b = of(pts.length === 5 ? pts[2] : pts[1]); a.y = b.y = 0; const len = a.distanceTo(b); if (len < 5) return;
      const N = new T.Vector3(wl.n[0], 0, -wl.n[1]).normalize(), d = b.clone().sub(a).normalize(), ry = Math.atan2(N.x, N.z);
      const put = (u, z, wd, ht, m, out, dp = .2) => { const p = a.clone().addScaledVector(d, u).addScaledVector(N, out); p.y = z; const o = block(wd, ht, dp, m, p, ry); body.add(o); return o; };
      body.panes = body.panes || []; const pane = (u, z, wd, ht, out, k) => { const o = put(u, z, wd, ht, mat.glass, out, .12), q = o.geometry.attributes.uv; for (let i = 0; i < q.count; i++) q.setX(i, (k + .02 + q.getX(i) * .96) / 4); return o; };
      put(len / 2, .45, len + .2, .9, mat.found, .06, .3); [0, len].forEach(u => put(u, (pts[0][2] + g.wall) / 2, .55, pts[0][2] + g.wall, mat.trim, .06, .16));
      const win = (u, z, wd = 3.1, ht = 4.5) => { const k = (Math.round(u * 7 + z * 3 + len) % 7), t = k > 4 ? 3 : k % 3; put(u, z, wd + .6, ht + .6, mat.trim, .04, .26); put(u, z - ht / 2 - .3, wd + 1, .3, mat.trim, .14, .5); const o = pane(u, z, wd, ht, .13, t); if (z < 9) body.panes.push({ p: o.position.clone().setY(0), N, dim: t === 3 }); put(u, z, wd, .12, mat.trim, .16, .08); put(u, z, .12, ht, mat.trim, .16, .08); };
      const front = wl.n[1] < -.5;
      if (wl.group === 'garage') { if (front) { const u = len / 2, wd = Math.min(16, len - 4); put(u, 3.7, wd + .7, 7.6, mat.trim, .02, .24); for (let i = 0; i < 4; i++) put(u, .95 + i * 1.82, wd, 1.72, mat.wall, .12, .14); for (let i = 0; i < 4; i++) { const o = pane(u + (i - 1.5) * wd / 4, 6.4, wd / 4 - 1, .9, .2, 1); o.scale.z = .7; }
        [-1, 1].forEach(q => put(u + q * (wd / 2 + 1), 6.6, .4, .9, mat.lamp, .3, .4)); { const p = a.clone().addScaledVector(d, u).addScaledVector(N, 4); p.y = 7.5; lamps.push(p); } } return; }
      const n = Math.max(1, Math.floor(len / 9.5)), st = len / n, fl = g.spec.stories || 1, wing = g.spec.wing;
      for (let s = 0; s < fl; s++) for (let i = 0; i < n; i++) {
        const u = st * (i + .5), z = s * 9 + 4.9, gx = pts[0][0] + (pts[pts.length === 5 ? 2 : 1][0] - pts[0][0]) * u / len;
        if (front && wl.group === 'main' && wing && Math.abs(gx - wing.cx) < wing.w / 2 + 2.6) continue;
        const door = front && wl.group === 'main' && s === 0 && i === (wing && wing.cx > g.spec.L / 2 ? 0 : n - 1);
        if (door) { put(u, 3.9, 4.2, 7.8, mat.trim, .02, .24); put(u, 3.7, 3.4, 7.3, mat.door, .12, .14); [[-.75, 5.6], [.75, 5.6], [-.75, 2.2], [.75, 2.2]].forEach(q => put(u + q[0], q[1], 1.05, 2.5, mat.dark, .2, .06)); put(u + 1.35, 3.6, .16, .5, mat.metal, .3, .2); put(u, .25, 6, .5, mat.pave, .9, 2); put(u - 2.9, 6, .4, .9, mat.lamp, .3, .4); { const p = a.clone().addScaledVector(d, u - 2).addScaledVector(N, 3); p.y = 7; lamps.unshift(p); } body.door = { x: gx }; } else win(u, z);
      }
    }

    /* ---------- what is missing ---------- */
    const drawn = f => f.st === 'drop' ? 0 : f.on, dam = () => Engine.damaged(c);
    function redSet() {
      const out = { edges: {}, areas: new Set(), pts: {} }; if (!c.finds) return out;
      (focus ? c.finds.filter(f => f.rule === focus) : c.finds.filter(drawn)).forEach(f => {
        const tone = f.st === 'ok' ? 'won' : 'red';
        (f.rule === 'vent' && f.m.rvent ? ['ridge'] : Engine.EDGES[f.rule] || []).forEach(t => { if (out.edges[t] !== 'red') out.edges[t] = tone; });
        if (['pipe', 'vent', 'dish', 'chimney'].includes(f.rule)) out.pts[f.rule] = tone;
        if (isArea(f.rule) && (focus || f.rule === 'slopes')) { (f.ids ? f.ids : f.rule === 'slopes' ? f.slopes.map(s => s.id) : g.facets.filter(x => f.rule !== 'high' || x.group !== 'garage').map(x => x.id)).forEach(i => out.areas.add(i)); out.tone = tone; }
      }); return out;
    }
    const mid = p => p.reduce((a, q) => a.map((v, i) => v + q[i] / p.length), [0, 0, 0]);
    const free = x => { if (x) { scene.remove(x); x.traverse(o => o.geometry && o.geometry.dispose()); } };
    let past = null, sigNow = ''; const sigOf = r => JSON.stringify([r.edges, [...r.areas], r.pts, r.tone, focus]);
    function mark(sweep) {
      free(past); past = null; if (marks) { if (sweep) { const m = Object.keys(TN); marks.traverse(o => { const k = m.find(k => TN[k] === o.material); if (k) o.material = TO[k]; }); past = marks; } else free(marks); } marks = new T.Group(); spots = []; const TT = TN;
      const red = redSet(), D = c.spec ? dam() : null, k = size0 / 70, best = {}, all = [];
      g.edges.forEach(e => { const tone = red.edges[e.type]; if (!tone || (D && !e.facets.some(f => D.includes(f)))) return; const up = q => [q[0], q[1], q[2] + .12]; marks.add(rod(up(e.a), up(e.b), .19 * k, tone === 'won' ? TT.won : TT.red, 8, 0)); if (tone === 'red') marks.add(rod(up(e.a), up(e.b), .62 * k, TT.halo, 10, 0)); all.push(mid([e.a, e.b])); if (!best[e.type] || best[e.type].len < e.len) best[e.type] = e; });
      g.facets.forEach(f => { if (red.areas.has(f.id)) { marks.add(mesh(face(f.pts, f.n, .06, 10), red.tone === 'won' ? TT.wonArea : TT.area, red.tone === 'won' ? 0 : 2)); all.push(mid(f.pts)); } });
      const ring = (q, tone) => { const o = mesh(new T.TorusGeometry(1.5 * k, .2 * k, 10, 36), tone === 'won' ? TT.won : TT.red, 0), n = g.facets.find(f => f.id === 'b').n; o.position.copy(of([q[0], q[1], q[2] + .5])); o.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), new T.Vector3(n[0], n[2], -n[1])); marks.add(o); all.push(q); };
      if (red.pts.pipe) g.pipes.forEach(p => ring(p.at, red.pts.pipe)); if (red.pts.vent) g.vents.forEach(p => ring(p.at, red.pts.vent)); if (red.pts.dish && g.dish) ring(g.dish.at, red.pts.dish); if (red.pts.chimney && g.chimney) ring(g.chimney.at, red.pts.chimney);
      if (focus === 'slopes' && c.finds) { const f = c.finds.find(x => x.rule === 'slopes'), hr = rng(41); (f ? f.slopes : []).forEach(sl => { // the inspector's chalk: a 10 by 10 ft square and one ring per hit
        const F = g.facets.find(x => x.id === sl.id), N = new T.Vector3(F.n[0], F.n[2], -F.n[1]).normalize(), Uv = new T.Vector3(0, 1, 0).cross(N).normalize(), V2 = N.clone().cross(Uv).normalize(), pp = F.pts.map(of), q2 = pp.map(q => [q.dot(Uv), q.dot(V2)]), xs = q2.map(q => q[0]), ys = q2.map(q => q[1]), bx = Math.min(...xs), by = Math.min(...ys), ex = Math.max(...xs) - bx, ey = Math.max(...ys) - by; let bd = 0, bp = [bx, by];
        for (let i = 1; i < 24; i++) for (let j = 1; j < 12; j++) { const X = bx + ex * i / 24, Y = by + ey * j / 12; let ins = false, d = 1e9; q2.forEach((a, n) => { const b = q2[(n + 1) % q2.length], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((X - a[0]) * dx + (Y - a[1]) * dy) / (dx * dx + dy * dy || 1))); d = Math.min(d, Math.hypot(X - a[0] - dx * t, Y - a[1] - dy * t)); if ((a[1] > Y) !== (b[1] > Y) && X < dx * (Y - a[1]) / dy + a[0]) ins = !ins; }); if (ins && d > bd + .01) { bd = d; bp = [X, Y]; } }
        const m = N.clone().multiplyScalar(pp[0].dot(N) + .16).addScaledVector(Uv, bp[0]).addScaledVector(V2, bp[1]), R0 = Math.min(5, bd * .72), at2 = (a, b) => m.clone().addScaledVector(Uv, a).addScaledVector(V2, b), q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(e => at2(e[0] * R0, e[1] * R0)); q.forEach((p, i) => marks.add(rod(p, q[(i + 1) % 4], .1 * k, TT.chalk, 5, 0)));
        for (let i = 0; i < sl.hits; i++) { const o = mesh(new T.TorusGeometry(.42, .085 * k, 5, 16), TT.chalk, 0); o.position.copy(at2((hr() - .5) * R0 * 1.7, (hr() - .5) * R0 * 1.7)); o.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), N); marks.add(o); } }); }
      if (marks.children.length) marks = bake(marks);
      scene.add(marks); look = [0, 0, 0]; zoom = 1;
      if (focus && all.length) { const q = of(mid(all)), one = isArea(focus) ? 0 : .25; look = [q.x * one, (q.y - tall() * .42) * one, q.z * one]; zoom = isArea(focus) ? 1 : (red.pts[focus] && !red.edges.ridge ? .62 : .96) + (w < h * 1.1 ? .12 : 0); }
      tags.innerHTML = '';
      if (focus && c.finds) { const f = c.finds.find(x => x.rule === focus), m = f && f.m; if (m) { const tag = (q, t) => { const d = document.createElement('div'); d.textContent = t; d.style.cssText = `position:absolute;left:0;top:0;font-size:13px;font-weight:500;line-height:26px;padding:0 10px;border-radius:13px;white-space:nowrap;background:${dark ? '#fff' : '#111'};color:${dark ? '#000' : '#fff'}`; tags.append(d); spots.push({ q: of(q), d }); };
        for (const t in best) spots.length < 3 && tag(mid([best[t].a, best[t].b]), c.custom ? LABEL[t] : `${LABEL[t]}, ${m[t]} ft`);
        if (!spots.length && isArea(focus)) { const x = g.facets.filter(y => red.areas.has(y.id)).sort((a, b) => b.area - a.area)[0]; if (x) tag(mid(x.pts), f.label ? f.label : focus === 'slopes' ? `${f.slopes.length} slopes, ${f.slopes[0].hits} or more hits` : focus === 'steep' ? `${m.pitch}/12 pitch` : focus === 'high' ? 'Two stories' : focus === 'layer' ? `${m.layers} layers` : focus === 'waste' ? `${c.waste}% waste` : focus === 'deck' ? `${f.need.deck / 32} sheets` : `${Engine.n0(m.sq)} squares`); }
        else if (!spots.length && focus === 'pipe') tag(g.pipes[0].at, `${g.pipes.length} pipes`); else if (!spots.length && focus === 'vent' && g.vents[0]) tag(g.vents[0].at, `${g.vents.length} vents`); } }
      if (focus === 'slopes' && spots[0]) { const f = c.finds.find(x => x.rule === 'slopes'); spots[0].d.textContent = `${f.slopes.length} ${f.slopes.length === 1 ? 'slope' : 'slopes'} unpaid`; }
    }
    function best() { // the turn that shows the most of what matters
      const red = redSet(); let bY = yaw, bS = -1; const see = (n, a) => Math.max(0, n[0] * Math.sin(a) - n[1] * Math.cos(a)) + n[2] * .35;
      for (let y = 0; y < 360; y += 15) { const a = (y + 2) * RAD; let s = 0; const V = {}; g.facets.forEach(f => V[f.id] = see(f.n, a)); g.edges.forEach(e => { if (red.edges[e.type]) s += e.len * Math.max(...e.facets.map(f => V[f])); }); g.facets.forEach(f => { if (red.areas.has(f.id)) s += f.area / 12 * V[f.id]; }); if (Object.keys(red.pts).length) s += (focus ? 60 : 12) * V.b; const front = Math.cos(a); s *= focus ? 1 : 1 + .35 * front; s -= Math.abs(((y + 2) % 90) - 45) > 30 ? s * .15 : 0; if (s > bS) { bS = s; bY = y + 2; } }
      return bS <= 0 ? 32 : bY;
    }

    /* ---------- camera ---------- */
    const tall = () => g.wall + g.box[2];
    let cur = { x: 0, y: 0, z: 0, k: 1 };
    let sun = 0, lit = null, dirty = true; const facing = y => { if (y !== sun) { sun = y; dirty = true; } };
    function paint() {
      if (!g || !w || !h) return; const asp = w / h, tf = Math.tan(cam.fov * RAD / 2), top = opt.top || 0, bot = opt.bottom || 0, room = Math.max(.3, 1 - (top + bot) / h), H = tall(), e = elev * RAD, r = size0 / 2;
      const dist = Math.max(r * 1.02 / (tf * asp), (H * .5 * Math.cos(e) + r * Math.sin(e) * .86) / (tf * room)) + r * .42; const a = yaw * RAD, D = dist * cur.k * (opt.zoom || 1);
      const tx = cur.x, ty = H * .42 + cur.y, tz = cur.z; cam.position.set(tx + Math.sin(a) * Math.cos(e) * D, Math.max(2, ty + Math.sin(e) * D), tz + Math.cos(a) * Math.cos(e) * D); cam.lookAt(tx, ty, tz); cam.aspect = asp; cam.near = Math.max(1, D - size0 * 1.5); cam.far = D + size0 * 5; if (top || bot) cam.setViewOffset(w, h, -shift, (top - bot) / -2, w, h); else if (shift) cam.setViewOffset(w, h, -shift, 0, w, h); else cam.clearViewOffset(); cam.updateProjectionMatrix();
      if (lit !== body) { lit = body; dirty = true; } { const d = ((yaw - sun + 540) % 360) - 180; if (Math.abs(d) > 32) { sun += d - Math.sign(d) * 32; dirty = true; } } const l = (sun - 48) * RAD; if (dirty) { dirty = false; R.shadowMap.needsUpdate = true; } key.position.set(Math.sin(l) * size0, size0 * (dark ? .95 : 1.25), Math.cos(l) * size0); const q = (yaw + 150) * RAD; rim.position.set(Math.sin(q) * size0, size0 * .5, Math.cos(q) * size0);
      const sn = Math.sin(a), cs = Math.cos(a); trees.forEach(t => { const f = t.x * sn + t.z * cs, side = Math.abs(t.x * cs - t.z * sn); t.vis.value = side > size0 * .66 ? 1 : 1 - Math.max(0, Math.min(1, (f + 2) / 12)); });
      R.render(scene, cam);
      const used = []; spots.forEach(s => { const p = s.q.clone().project(cam); let x = (p.x + 1) / 2 * w, y = (1 - p.y) / 2 * h - 24; const tw = s.d.offsetWidth / 2; x = Math.max(tw + 8, Math.min(w - tw - 8, x)); y = Math.max(top + 16, Math.min(h - bot - 18, y)); while (used.some(u => Math.abs(u[0] - x) < u[2] + tw + 4 && Math.abs(u[1] - y) < 30)) y += 31; used.push([x, y, tw]); s.d.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`; });
      opt.ondraw && opt.ondraw();
    }
    let shift = 0, want = 0; const soon = () => { if (!want) want = requestAnimationFrame(() => { want = 0; paint(); }); };
    /* every movement runs through one loop. A slow device drops to a lower resolution while moving, or skips the movement. */
    const ease = k => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2, runs = {}; let last = 0, took = [], tried = 0, fixed = false;
    const sharp = d => { if (d !== dpr) { dpr = d; R.setPixelRatio(d); R.setSize(w, h, false); } };
    function loop(t) {
      raf = 0; if (t < held) { last = 0; raf = requestAnimationFrame(loop); return; } const idle = small && Object.keys(runs).every(n => n === 'drift'); if (idle && t - last < 26) { raf = requestAnimationFrame(loop); return; } if (idle) took = []; else if (last && last > 0) { took.push(t - last); if (took.length === 6) { const m = took.slice().sort((a, b) => a - b)[3]; took = []; if (m > 150) slow = 2; else if (tried && m > tried * .82) { tried = 0; fixed = true; sharp(full); } else if (m > 26 && dpr > 1 && !fixed) { tried = m; sharp(Math.max(small ? 1.5 : 1, dpr - .5)); } else tried = 0; } } last = t;
      for (const n in runs) { const q = runs[n], k = slow > 1 ? 1 : Math.min(1, (t - q.t0) / q.ms); q.f(k); if (k >= 1 && runs[n] === q) { delete runs[n]; q.end && q.end(); } }
      if (Object.keys(runs).length) { paint(); raf = requestAnimationFrame(loop); } else { last = 0; took = []; sharp(full); paint(); }
    }
    const run = (name, ms, f, end) => { if (calm || document.hidden || slow > 1) { delete runs[name]; f(1); end && end(); soon(); return; } runs[name] = { t0: performance.now(), ms, f, end }; if (!raf) { last = 0; raf = requestAnimationFrame(loop); } };
    /* while a page slides or a finger scrolls on a phone, the house waits, so the graphics chip has only that to do */
    let held = 0; const hold = ms => { const n = performance.now(), h = n + ms; if (h <= held) return; const add = h - Math.max(held, n); held = h; for (const k in runs) runs[k].t0 += add; };
    if (small) document.addEventListener('scroll', () => hold(130), { passive: true, capture: true });
    const halt = () => { for (const n in runs) if (n !== 'scan') delete runs[n]; };
    function fly(y, ms = 900) {
      delete runs.drift; const d = ((y - yaw + 540) % 360) - 180, y0 = yaw, c0 = { ...cur }, end = { x: look[0], y: look[1], z: look[2], k: zoom };
      run('fly', ms, k => { const e = ease(k); yaw = y0 + d * e; for (const q in end) cur[q] = c0[q] + (end[q] - c0[q]) * e; }, () => opt.drift && !turned && drift());
    }
    function drift() { const y0 = yaw; if (calm || slow) return; run('drift', 30000, k => { yaw = y0 + Math.sin(k * Math.PI * 2) * 9 * Math.min(1, k * 5) ** 2 * (3 - 2 * Math.min(1, k * 5)); }); }
    /* the line crosses the house: new marks appear behind it, old ones go */
    function scan(ms) {
      const a = yaw * RAD, r = size0 * .56 + 3; U.uDir.value.set(Math.cos(a), -Math.sin(a)); const tell = opt.onscan; tags.style.opacity = 0;
      run('scan', ms, k => { const e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; U.uScan.value = -r + 2 * r * e; U.uLine.value = Math.min(1, Math.sin(k * Math.PI) * 3); tell && tell(e); }, () => { U.uScan.value = 1e4; U.uLine.value = 0; free(past); past = null; tags.style.opacity = 1; });
    }
    function frame(G) { g = G; const s = g.spec, x = s.L + (s.garage ? s.garage.g : 0), y0 = s.wing ? -s.wing.d : 0; C = [x / 2, (s.W + y0) / 2]; size0 = Math.hypot(x, s.W - y0); if (s.real && s.real.view) { C = s.real.view.slice(0, 2); size0 = s.real.view[2]; } }
    const V = { el: cv, opt }; const seen = new Set(), poses = new Map(), sunAt = new Map();
    V.show = (claim, rule, spin) => {
      const G = claim.spec ? Engine.geom(claim) : null, fresh = !c || c.id !== claim.id || !g; const was = focus; c = claim; focus = rule || null;
      if (fresh || (G && g !== G)) { g = G || Roof.build(guess(c.m)); frame(g); size(); build(); } if (!opt.drift) delete runs.drift;
      const sg = c.id + sigOf(redSet()), moved = !fresh && focus === was && sg !== sigNow; sigNow = sg; const first = fresh && spin && !seen.has(c.id) && c.finds; if (fresh) seen.add(c.id);
      if (!fresh && !moved && focus === was) { soon(); return; }
      if (runs.scan) { delete runs.scan; U.uScan.value = 1e4; U.uLine.value = 0; tags.style.opacity = 1; }
      mark(moved);
      if (fresh) { halt(); turned = false; const [y, e0] = poses.get(c.id) ?? [best(), E0]; elev = e0; cur = { x: look[0], y: look[1], z: look[2], k: zoom * (spin && !calm ? 1.1 : 1) }; const at = y; facing(sunAt.get(c.id) ?? y); yaw = spin ? y - (calm ? 0 : 26) : at; if (spin) fly(y, 1500); else paint(); if (first) { scan(1500); } }
      else if (focus !== was) fly(focus ? best() : yaw); else if (moved) scan(typeof spin === 'number' ? spin : 900);
    };
    V.focus = r => { focus = r; if (g) { mark(); fly(r ? best() : yaw); } };
    /* a new shingle color rolls across the roof behind the line */
    V.tint = hue => { const was = mat.roof.color.clone(); mat.roof.color.set(hue); const now = mat.roof.color; if (!g || was.equals(now)) { soon(); return; } U.uWas.value.set(was.r / now.r, was.g / now.g, was.b / now.b); scan(1100); };
    V.nudge = d => fly(yaw + d, 600); V.drift = () => opt.drift && !runs.fly && !turned && drift();
    V.warm = claim => { if (!claim || !claim.spec || slow || !g) return; const G = Engine.geom(claim); if (bodies.has(G)) return; const k = [g, C, size0, body, trees, lamps]; frame(G); build(); scene.remove(body); [g, C, size0, body, trees, lamps] = k; place(); };
    V.native = on => { cv.style.touchAction = on ? 'auto' : 'pan-y'; opt.native = on; };
    /* for a real house: shade what is guessed, show where the laser hit, turn to a side */
    V.guess = on => { for (const k in unsure) { unsure[k].color.set(on ? { wall: '#8f9194', trim: '#7c7e82', found: '#6d6f72', glass: '#3c3f44', door: '#3c3f44', pave: '#8f9194', water: '#8f9194' }[k] : plain[k][0].color); } soon(); };
    let dots = null; V.dots = (L, on) => { if (!dots && on) { const s = soup(), r = .2; L.forEach(p => { const q = v3(p[0], p[1], p[2] - g.wall + .1), k = [[r, 0, 0], [0, 0, r], [-r, 0, 0], [0, 0, -r]]; k.forEach((a, i) => [r, -r].forEach(h => [a, k[(i + 1) % 4], [0, h, 0]].forEach(e => { s.p.push(q.x + e[0], q.y + e[1], q.z + e[2]); s.n.push(0, 1, 0); s.u.push(0, 0); }))); }); dots = s.mesh(new T.MeshBasicMaterial({ color: '#ffffff', side: T.DoubleSide, toneMapped: false }), 0); scene.add(dots); } if (dots) dots.visible = on; soon(); };
    V.face = (y, e = E0) => { const e0 = elev; delete runs.tip; fly(y, 900); run('tip', 900, k => { elev = e0 + (e - e0) * ease(k); }); };
    V.halt = halt; V.hold = ms => { if (small && Object.keys(runs).length) { for (const n in runs) runs[n].f(0); paint(); hold(ms); } }; V.moving = () => Object.keys(runs).some(n => n !== 'drift' && n !== 'turn');
    const copy = k => { if (k.width !== cv.width || k.height !== cv.height) { k.width = cv.width; k.height = cv.height; } k.getContext('2d', { alpha: false }).drawImage(cv, 0, 0); };
    V.keep = k => { if (!g || !w) return; halt(); sharp(full); poses.set(c.id, [yaw, elev]); sunAt.set(c.id, sun); paint(); copy(k); };
    V.still = (claim, k, top, bottom) => {
      if (!g || !w || !claim.spec) return false; const G = Engine.geom(claim), was = [g, C, size0, body, trees, lamps, c, focus, yaw, elev, cur, look, zoom, marks, past, spots], sg = sigNow, sun0 = sun, O = [opt.top, opt.bottom], tx = [...tags.childNodes], q = [U.uScan.value, U.uLine.value]; sharp(full);
      if (marks) scene.remove(marks); if (past) scene.remove(past); marks = past = null; frame(G); build(); c = claim; focus = null; mark(); [yaw, elev] = poses.get(claim.id) ?? [best(), E0]; poses.set(claim.id, [yaw, elev]); facing(sunAt.get(claim.id) ?? yaw); cur = { x: 0, y: 0, z: 0, k: 1 }; opt.top = top ?? O[0]; opt.bottom = bottom ?? O[1]; U.uScan.value = 1e4; U.uLine.value = 0; paint(); copy(k);
      free(marks); scene.remove(body); [g, C, size0, body, trees, lamps, c, focus, yaw, elev, cur, look, zoom, marks, past, spots] = was; sigNow = sg; facing(sun0); [opt.top, opt.bottom] = O; [U.uScan.value, U.uLine.value] = q; tags.replaceChildren(...tx); if (marks) scene.add(marks); if (past) scene.add(past); place(); paint(); return true;
    };
    /* the next four are for the house on its own thread (own.worker.js) */
    let to = 0, tt = 0; V.gl = R.getContext(); V.paint1 = () => { if (!raf) paint(); }; V.wait = hold; V.turn = x => { if (!runs.turn) { tt = performance.now(); to = 0; } to += x * .45; run('turn', 90, () => { const n = performance.now(), d = to * (1 - Math.exp(-(n - tt) / 14)); tt = n; yaw -= d; to -= d; }, () => { yaw -= to; to = 0; }); };
    const shot = opt.shot || (k => k.toDataURL('image/jpeg', .85)); V.busy = () => slow > 1;
    V.snap = (W0, H0) => { if (!g) return ''; const sun0 = sun, k = { w, h, yaw, elev, shift, cur: { ...cur }, t: opt.top, b: opt.bottom, z: opt.zoom, s: U.uScan.value, l: U.uLine.value }; w = W0; h = H0; yaw = best(); facing(yaw); elev = 24; shift = 0; cur = { x: 0, y: 0, z: 0, k: 1 }; opt.top = opt.bottom = 0; opt.zoom = .92; U.uScan.value = 1e4; U.uLine.value = 0; R.setPixelRatio(1); R.setSize(w, h, false); paint(); const u = shot(cv); ({ w, h, yaw, elev, shift, cur } = k); facing(sun0); opt.top = k.t; opt.bottom = k.b; opt.zoom = k.z; U.uScan.value = k.s; U.uLine.value = k.l; R.setPixelRatio(dpr); R.setSize(w, h, false); paint(); return u; }; V.paint = soon;
    function size() { const W = host.clientWidth, H = host.clientHeight; if (!W || !H || (W === w && H === h)) return; w = W; h = H; R.setSize(w, h, false); }
    let turned = false; const hit = e => { // is the pointer on the house, not the lawn around it
      const b = cv.getBoundingClientRect(), X = e.clientX - b.left, Y = e.clientY - b.top, s = g && g.spec; if (!s) return false; const P = []; const R0 = s.L + (s.garage ? s.garage.g : 0), F = s.wing ? -s.wing.d : 0;
      for (const [x, y, z] of [[0, F, -g.wall], [R0, F, -g.wall], [0, s.W, -g.wall], [R0, s.W, -g.wall], [0, F, 0], [R0, F, 0], [0, s.W, 0], [R0, s.W, 0], [0, s.W / 2, g.box[2]], [s.L, s.W / 2, g.box[2]]]) { const q = v3(x, y, z).project(cam); P.push([(q.x + 1) / 2 * w, (1 - q.y) / 2 * h]); }
      for (let a = 0; a < 360; a += 10) { const c = Math.cos(a * RAD), n = Math.sin(a * RAD); if (X * c + Y * n > Math.max(...P.map(q => q[0] * c + q[1] * n)) + 10) return false; } return true; };
    cv.addEventListener('pointermove', e => { if (px == null && e.pointerType === 'mouse') cv.style.cursor = !opt.native || hit(e) ? 'grab' : 'ew-resize'; });
    let px = null, py, sx, sy, st, dx = 0; cv.addEventListener('pointerdown', e => { if (opt.native) { if (e.pointerType !== 'mouse' || e.button || !hit(e)) return; e.stopPropagation(); turned = true; } px = sx = e.clientX; py = e.clientY; st = performance.now(); dx = 0; halt(); cv.setPointerCapture(e.pointerId); cv.style.cursor = 'grabbing'; });
    cv.addEventListener('pointermove', e => { if (px == null) return; yaw -= (e.clientX - px) * .45; if (e.pointerType === 'mouse') elev = Math.max(8, Math.min(60, elev + (e.clientY - py) * .25)); px = e.clientX; py = e.clientY; soon(); });
    ['pointerup', 'pointercancel'].forEach(k => cv.addEventListener(k, () => { px = null; dx = 0; cv.style.cursor = 'grab'; }));
    cv.addEventListener('webglcontextrestored', () => { dirty = true; soon(); });
    const ro = new ResizeObserver(() => { size(); soon(); }); ro.observe(host); V.size = () => { size(); soon(); };
    V.stop = () => { ro.disconnect();  R.dispose(); };
    return V;
  };
})();
