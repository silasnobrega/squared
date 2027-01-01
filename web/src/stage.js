/* stage.js: the whole picture. One continuous shot in daylight: grains of ink gather into the visitor's own lot, a blue line crosses and the house is there. The sky is the same one style.css paints before this file arrives, so nothing snaps when it does.
   The house is one draw call with its soft light worked out beforehand (bake.js), so it looks the same moving as it does still. */
import { WebGLRenderer, Scene, PerspectiveCamera, OrthographicCamera, BufferGeometry, InstancedBufferGeometry, Float32BufferAttribute, InstancedBufferAttribute, BufferAttribute, Mesh, Points, PlaneGeometry, ShaderMaterial, DataTexture, WebGLRenderTarget, Vector2, Vector3, Color, ShapeUtils, HalfFloatType, CanvasTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, ClampToEdgeWrapping, DoubleSide, AdditiveBlending, CustomBlending, ConstantAlphaFactor, OneMinusSrcAlphaFactor, OneFactor, NoBlending, GLSL3, RGBAFormat } from 'three';

const RAD = Math.PI / 180, calm = matchMedia('(prefers-reduced-motion: reduce)').matches, UP = new Vector3(0, 1, 0);
const LAMPS = [{ d: [-.8, .74, .34], size: .2 }, { d: [.62, .5, -.72], size: .26 }], dirs = LAMPS.map(l => new Vector3(...l.d).normalize());
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), smooth = k => k * k * (3 - 2 * k);

/* ---------- helpers on their own thread ---------- */
let worker = null, jobs = new Map(), jid = 0;
const ask = (job, arg) => new Promise((ok, no) => { worker ||= Object.assign(new Worker('bake.js'), { onmessage: e => { jobs.get(e.data.id).ok(e.data.o); jobs.delete(e.data.id); }, onerror: e => { jobs.forEach(j => j.no(e)); jobs.clear(); } }); jobs.set(++jid, { ok, no }); worker.postMessage({ id: jid, job, arg }); });

/* ---------- surfaces ---------- */
const V_HOUSE = `
uniform float uLift,uStep; in float aY; in vec2 aL; in vec4 aX; in vec2 aK; out vec3 vP,vN; out vec2 vU,vL; out vec4 vX; flat out vec2 vK;
void main(){vP=position;vN=normal;vU=uv;vL=aL;vX=aX;vK=aK;gl_Position=projectionMatrix*viewMatrix*vec4(position+vec3(0.,uLift*uStep*aY,0.),1.);if(uLift<.002&&aK.x>7.5)gl_Position=vec4(2.,2.,2.,1.);}`;
const SWEEP = `uniform vec2 uDir;uniform float uSweep,uSwatch;`;
const F_HOUSE = `
precision highp float; in vec3 vP,vN; in vec2 vU,vL; in vec4 vX; flat in vec2 vK; out vec4 o;
uniform sampler2D tData,tNor,tLight; uniform vec3 uA[3],uB[3],uKey,uRim,uBlue; uniform float uFocus,uPlan,uFacet,uGlow,uDay,uLift; ${SWEEP}
float ggx(vec3 n,vec3 v,vec3 l,float r){vec3 h=normalize(v+l);float a=r*r,d=max(dot(n,h),0.),k=d*d*(a*a-1.)+1.;return a*a/(3.14*k*k+1e-4)*pow(1.-max(dot(v,h),0.),5.)*.9+a*a/(3.14*k*k+1e-4)*.04;}
vec3 tones(vec3 p[3],float t){return t<.5?mix(p[0],p[1],t*2.):mix(p[1],p[2],t*2.-1.);}
vec3 room(vec2 q,vec3 d,float r){ // a lit room behind the glass, so the windows have depth as the camera moves
  vec3 lo=vec3(-5.5,-5.,0.),hi=vec3(5.5,3.6,12.);d.z=max(d.z,.02);vec3 t=(mix(lo,hi,step(0.,d))-vec3(q,0.))/(d+sign(d)*1e-4);float m=min(t.x,min(t.y,t.z));vec3 h=vec3(q,0.)+d*m;
  vec3 L=vec3((r-.5)*5.,2.6,5.5);float f=1./(1.+dot(h-L,h-L)*.045);float wall=m==t.y?(d.y>0.?1.15:.3):(m==t.z?.85:.65);return vec3(1.,.80,.57)*f*wall;}
void main(){
  float s=dot(vP.xz,uDir)-uSweep;if(s>0.)discard;
  float kind=vK.x;vec3 N=normalize(vN),V=normalize(cameraPosition-vP);if(!gl_FrontFacing&&kind<.5)N=N;
  vec3 U=abs(N.y)>.999?vec3(1,0,0):normalize(cross(vec3(0,1,0),N)),W=cross(N,U);vec3 vis=vX.w>=0.?vec3(vX.w):texture(tLight,vL).rgb;
  vec3 alb=vec3(.6);float rough=.8,ao=1.;vec3 em=vec3(0);
  if(kind<1.5){ // shingles
    vec2 q=vU/20.;vec4 t=texture(tData,q);vec3 n=texture(tNor,q).xyz*2.-1.;if(kind>.5)n=vec3(0,0,1);float big=texture(tData,q*.113+.31).b*.0+texture(tData,q*.06).r;
    float tone=clamp(t.r*.60+(t.b-.5)*.34+(big-.5)*.12+.19,0.,1.);bool old=dot(vP.xz,uDir)>uSwatch;alb=old?tones(uB,tone):tones(uA,tone);ao=t.g;rough=.86;N=normalize(U*n.x+W*n.y+N*max(n.z,.2));
    float sel=uFacet>=0.?(abs(vK.y-uFacet)<.5?1.:0.):uFacet<-1.5?1.:0.;alb=mix(alb,alb*.35+uBlue*.34,sel*uFocus);em+=uBlue*.16*sel*uFocus;
  } else if(kind<2.5){ // lap siding
    float y=vP.y/.62,f=fract(y),w=fwidth(y),l=smoothstep(.0,.16+w,f)*(1.-smoothstep(1.-w*.5,1.,f)*.0);alb=vec3(.58,.585,.59);ao=mix(.52,1.,mix(l,.9,clamp(w*1.6,0.,1.)));N=normalize(N+vec3(0,-.12*(1.-f),0));rough=.62;
  } else if(kind<3.5){alb=vec3(.66);rough=.45;} // trim
  else if(kind<4.5){ // glass
    vec3 d=vec3(dot(-V,U),-V.y,dot(-V,-N));vec2 q=vU;float lit=vX.z>.34?1.:vX.z>.14?mix(1.,.035,smoothstep(vX.z*.8,vX.z*.8+.3,uDay)):.035;em=room(q,d,vX.z)*mix(vec3(1.15,.95,.72),vec3(1.),uDay)*lit*2.7*uGlow*mix(1.9,.5,uDay);float fr=.04+.96*pow(1.-max(dot(N,V),0.),5.);vec3 R=reflect(-V,N);float sky=smoothstep(.0,.5,R.y)*.25+smoothstep(.93,.99,dot(R,uKey))*3.;sky+=uDay*(.22+.5*smoothstep(-.1,.5,R.y));fr=mix(fr,.1+.9*fr,uDay);em=em*(1.-fr)+sky*fr;alb=vec3(.01);rough=.08;
  } else if(kind<5.5){alb=vec3(.016);rough=.38;} // black metal
  else if(kind<6.5){ // garage door
    float y=vU.y/1.85,f=fract(y),w=fwidth(y);ao=.25+.75*smoothstep(0.,.05+w,min(f,1.-f));alb=vec3(.05);rough=.42;
  } else if(kind>8.5){ // ice and water shield: black sheet in overlapping rolls
    float f=fract(vU.y/3.1),w=fwidth(vU.y/3.1);alb=mix(vec3(.05,.053,.06),vec3(.3),smoothstep(w*1.5,0.,abs(f-.9)-.006)*.7);ao=.6+.4*smoothstep(0.,.03+w,f);rough=.5;
  } else if(kind>7.5){ // the wood deck, four by eight sheets
    float row=floor(vU.y/4.),x=(vU.x+mod(row,2.)*4.)/8.,y=vU.y/4.;vec2 g=min(vec2(fract(x),fract(y)),1.-vec2(fract(x),fract(y)))*vec2(8.,4.);float gr=texture(tData,vec2(vU.x*.012,vU.y*.3)).b,id=fract(sin(floor(x)*12.9+row*78.2)*437.5);alb=mix(vec3(.33,.20,.10),vec3(.47,.31,.17),id*.6+gr*.4);ao=mix(.35,1.,smoothstep(0.,.1+fwidth(vU.y),min(g.x,g.y)));
  } else {alb=vec3(.17);rough=.95;ao=.8+.2*smoothstep(-.02,.02,fract(vP.y*1.5)-.06);} // concrete
  if(kind>1.5&&(kind<3.5||kind>4.5))alb*=mix(vec3(.34,.38,.47),vec3(1.),uDay); // moonlight on the walls, so the windows and the roof stand out
  float k=max(dot(N,uKey),0.)*vis.g,r=max(dot(N,uRim),0.)*vis.b,sky=.5+.5*N.y;
  vec3 cK=vec3(1.,.97,.93)*1.25,cR=mix(vec3(.88,.93,1.)*.92,vec3(.9,.95,1.)*.3,uDay);cK=mix(cK,vec3(1.,.955,.89)*1.62,uDay);
  vec3 c=alb*(k*cK+r*cR+vis.r*ao*mix(mix(vec3(.02),vec3(.158,.166,.18),sky),mix(vec3(.40,.395,.385),vec3(.50,.55,.62),sky),uDay)+mix(.004,.012,uDay))*mix(1.,ao,.75);
  c+=(ggx(N,V,uKey,rough)*k*cK+ggx(N,V,uRim,rough)*max(r,.0)*cR)*ao+em;
  float fr=pow(1.-max(dot(normalize(vN),V),0.),4.);c+=fr*vis.b*.05*vec3(.8,.9,1.);
  float e=max(smoothstep(.8,0.,-s),0.),e2=smoothstep(.5,0.,abs(dot(vP.xz,uDir)-uSwatch))*step(kind,1.5);c=mix(c,vec3(.03,.14,1.),clamp(e+e2,0.,1.)*.9);
  o=vec4(c,1.);}`;
const V_GROUND = `out vec3 vP,vN;out vec2 vU;void main(){vP=position;vN=normal;vU=uv;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`;
const F_GROUND = `
precision highp float;in vec3 vP,vN;in vec2 vU;out vec4 o;uniform sampler2D tGround,tTree;uniform vec3 uKey,uRim;uniform float uR,uPlan,uDay;${SWEEP}
void main(){float s=dot(vP.xz,uDir)-uSweep;if(s>0.)discard;vec3 N=normalize(vN),vis=texture(tGround,vU).rgb,V=normalize(cameraPosition-vP);float d=length(vP.xz)/uR,fade=1.-smoothstep(.3,1.,d),q=smoothstep(1.,.2,d);q*=q;
  float k=max(dot(N,uKey),0.)*vis.g;vec3 c=vec3(.030,.031,.034)*(k*.62+max(dot(N,uRim),0.)*vis.b*.4+vis.r*.14);
  float y=vP.y,w=fwidth(y),l=1.-smoothstep(w*.55,w*1.6,abs(fract(y-.5)-.5)),five=1.-smoothstep(w*.55,w*1.7,abs(fract(y/5.-.5)-.5)*5.);l*=1.-smoothstep(.12,.45,w);five*=1.-smoothstep(.5,1.4,w); // one line for every foot the land climbs
  c+=vec3(.75,.85,1.)*(l*.016+five*.036)*(.35+.65*vis.r);c*=q;
  if(uDay>.001){vec2 tr=mix(texture(tTree,vU).rg,vec2(1.),uPlan);vec3 D=vec3(.80,.805,.81)*(max(dot(N,uKey),0.)*vis.g*tr.r*vec3(1.,.965,.91)*1.02+vis.r*mix(.45,1.,tr.g)*vec3(.50,.535,.585));D*=1.-(l*.10+five*.24);c=mix(c,D*q,uDay);}
  c=mix(c,vec3(.03,.14,1.)*q,smoothstep(.9,0.,-s)*.8);o=vec4(c,q*.5);}`;
/* trees: the scan's own leaf returns as fine grains of ink, stippled: more of them where a tree is in shade, fewer where the sun lands */
const V_TREE = `
in vec3 aS;out float vA;uniform float uPx,uGrow,uSize,uBall,uPlan,uLift,uT,uDay;uniform vec2 uHalf;
float rnd(float n){return fract(sin(n*12.9898)*43758.5453);}
void main(){float id=float(gl_VertexID),h=rnd(id),h2=rnd(id+.37);vec3 p=position;vec2 f=normalize(cameraPosition.xz+vec2(1e-3)),r=vec2(f.y,-f.x);float front=dot(p.xz,f),side=abs(dot(p.xz,r)),w=length(uHalf)*.9;
  float gone=smoothstep(-uHalf.y*.3,uHalf.y*.5+4.,front)*(1.-smoothstep(w,w+16.,side))*(1.-uPlan);gone=max(gone,uLift*smoothstep(-4.,8.,dot(p.xz,r)));
  float far=1.-smoothstep(.72,1.,length(p.xz)/uSize),g=clamp(uGrow*1.6-length(p.xz)/uSize*.6,0.,1.);g=g*g*(3.-2.*g)*(1.-uPlan);
  float loose=step(.94,h2);p+=vec3(sin(uT*.5+h*40.),sin(uT*.4+h*70.)*.7,cos(uT*.45+h*55.))*(.22+loose*1.9+(1.-g)*5.); // the air moves them a little, and a few drift off
  float back=smoothstep(0.,1.1,-front/uSize),sun=clamp(aS.x*.72+aS.y*.34,0.,1.),ink=mix(mix(.12,.85,smoothstep(.1,.9,sun)),mix(.97,.20,smoothstep(.12,.95,sun)),uDay)*(1.-back*.45)*far*(1.-gone)*g;
  vec4 m=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;vA=mix(.74,.42,back)*smoothstep(0.,.25,ink-h);gl_PointSize=max(1.25,uPx*uBall*(.7+.6*h2*h2)/-m.z);if(vA<.01)gl_Position=vec4(2.,2.,2.,1.);}`;
const F_TREE = `precision highp float;in float vA;out vec4 o;uniform float uDay;void main(){float d=1.-smoothstep(.3,.5,length(gl_PointCoord-.5)),a=vA*d;if(a<.01)discard;o=vec4(mix(vec3(.30,.34,.42),vec3(.045,.049,.058),uDay)*a,a);}`;
const V_POINTS = `
in vec3 aTo;in vec2 aC;out float vA;out vec3 vCol;uniform float uM,uPx,uT,uHouse,uSize,uOut,uGrow,uRaw,uDay;${SWEEP}
void main(){float h=aC.y,t=clamp(uM*1.7-h*.7,0.,1.);t=t*t*t*(t*(6.*t-15.)+10.);vec3 p=mix(position,aTo,t);float mid=sin(t*3.14159);p+=vec3(sin(h*57.+p.z*.05),sin(h*91.)*.6,cos(h*73.+p.x*.05))*mid*uSize*.13;
  p+=vec3(sin(uT*.5+h*40.),sin(uT*.4+h*70.),cos(uT*.45+h*55.))*uOut*(1.-uM)*1.4;
  float own=step(aC.x,.5),grd=step(1.5,aC.x);vec4 m=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;float s=dot(p.xz,uDir)-uSweep,done=step(s,0.);
  float b=mix(.5,.3,grd);b=mix(b,.85,own);float gone=done*max(own,grd);b*=1.-gone;b*=1.-uGrow*(1.-own)*(1.-grd);
  float front=smoothstep(uSize*.16,uSize*.5,dot(p.xz,normalize(cameraPosition.xz+vec2(1e-3))));b*=mix(1.,.03,front*done*uHouse);
  b*=1.-smoothstep(.62,1.,length(p.xz)/(uSize*1.05))*.9;float edge=exp(-abs(s)*.9);b=min(1.,b+edge*step(.5,uM)*(1.-gone));vA=b;if(b<.004){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;}vCol=mix(mix(vec3(.55,.61,.72),vec3(.045,.049,.058),uDay),mix(vec3(.10,.26,1.4),vec3(.03,.14,1.),uDay),edge);
  gl_PointSize=max(1.15,uPx*mix(.15,.13,grd)/-m.z)*(1.+uRaw*own*1.2);}`;
const F_POINTS = `precision highp float;in float vA;in vec3 vCol;out vec4 o;void main(){if(vA<.004)discard;vec2 q=gl_PointCoord-.5;float d=1.-smoothstep(.28,.5,length(q));o=vec4(vCol*vA*d,vA*d);}`;
const V_LINES = `
in vec3 aA,aB;in float aT;out float vF,vS;out vec3 vP;uniform vec2 uRes;uniform float uW,uPick,uPx;
void main(){vec4 a=projectionMatrix*viewMatrix*vec4(aA,1.),b=projectionMatrix*viewMatrix*vec4(aB,1.);vec2 d=(b.xy/b.w-a.xy/a.w)*uRes;d=normalize(d+1e-5);vF=abs(aT-uPick)<.5?1.:0.;vec4 p=position.x<.5?a:b;float w=uW*mix(1.,2.6,vF)+1.;vec2 n=vec2(-d.y,d.x)*position.y*w+d*(position.x*2.-1.)*w*.5;p.xy+=n/uRes*p.w;p.z-=.0004*p.w;vS=position.y*w;vP=mix(aA,aB,position.x);gl_Position=p;}`;
const F_LINES = `precision highp float;in float vF,vS;in vec3 vP;out vec4 o;uniform float uW,uLine,uFocus;uniform vec3 uBlue;${SWEEP}void main(){if(dot(vP.xz,uDir)>uSweep)discard;float w=uW*mix(1.,2.6,vF),e=1.-smoothstep(w-.5,w+.8,abs(vS));float a=max(uLine*mix(.5,.3,uFocus),vF*uFocus)*e;if(a<.004)discard;o=vec4(mix(vec3(.9),uBlue*3.2+.12,vF*uFocus)*a,a);}`;
const V_QUAD = `out vec2 vU;void main(){vU=uv;gl_Position=vec4(position.xy,0.,1.);}`;
const F_DOWN = `precision highp float;in vec2 vU;out vec4 o;uniform sampler2D t;uniform vec2 p;uniform float first;vec3 g(float x,float y){vec3 c=min(texture(t,vU+vec2(x,y)*p).rgb,vec3(12.));if(first>.5){float l=max(c.r,max(c.g,c.b));c*=smoothstep(.75,1.8,l);}return c;}void main(){o=vec4(g(0.,0.)*.25+(g(-1.,-1.)+g(1.,-1.)+g(-1.,1.)+g(1.,1.))*.125+(g(-2.,0.)+g(2.,0.)+g(0.,2.)+g(0.,-2.))*.0625,1.);}`;
const F_UP = `precision highp float;in vec2 vU;out vec4 o;uniform sampler2D t,b;uniform vec2 p;uniform float k;void main(){vec3 c=texture(t,vU).rgb*4.;for(int i=0;i<4;i++){float a=float(i)*1.5708;c+=texture(t,vU+vec2(cos(a),sin(a))*p).rgb*2.+texture(t,vU+vec2(cos(a+.785),sin(a+.785))*p*1.2).rgb;}o=vec4(texture(b,vU).rgb+c/16.*k,1.);}`;
const F_OUT = `precision highp float;in vec2 vU;out vec4 o;uniform sampler2D t,b,tBig;uniform float uAsp,uDay,uShow,uBig,uBy,uBh,uBz,uPx1;
vec3 film(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}float h(vec2 p){return fract(52.98*fract(dot(p,vec2(.0671,.00584))));}
vec3 enc(vec3 c){return mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));}
void main(){vec4 m=texture(t,vU);vec3 bl=texture(b,vU).rgb,c=m.rgb+bl*mix(.16,.012,uDay);float y=vU.y,cov=min(m.a*2.,1.),own=max(m.a*2.-1.,0.),cv=max(cov,.02);c=enc(film(c/cv*.92))*cv;
  
  vec3 sky=mix(vec3(.935,.938,.942),vec3(.735,.765,.80),smoothstep(.42,1.05,y));sky=mix(vec3(.90,.903,.907),sky,smoothstep(0.,.42,y));float dusk=sin(3.14159*uDay);vec2 su=(vU-vec2(.16,mix(.30,.98,uDay)))*vec2(uAsp,1.);sky=mix(sky,mix(vec3(1.,.86,.72),vec3(1.,.985,.95),uDay),.5*exp(-dot(su,su)*2.6)); // the sun goes down as the day ends
  vec3 dark=mix(vec3(.125,.145,.185),vec3(.024,.030,.046),smoothstep(.36,1.,y));dark=mix(vec3(.040,.046,.060),dark,smoothstep(0.,.42,y)); // both skies keep in step with style.css
  sky=mix(dark,sky,uDay);sky+=vec3(.20,.10,.03)*dusk*exp(-pow((y-.42)*4.,2.))*.5;
  vec2 sp=gl_FragCoord.xy/max(1.,floor(uPx1)),sc=floor(sp/7.);float sh=h(sc),sv=fract(sh*57.3);vec2 so=sp-(sc+.5)*7.-vec2(fract(sh*13.)-.5,fract(sh*29.)-.5)*4.;sky+=vec3(.8,.87,1.)*step(.985,sh)*smoothstep(1.1,.3,length(so))*(.15+.6*sv*sv)*smoothstep(.45,.95,y)*pow(1.-uDay,3.);
  float T=texture(tBig,clamp(vec2((vU.x-.5)/uBz+.5,(vU.y-1.+uBy)*uBh/uBz+.24),0.,1.)).a*uBig;
  vec3 k=c*uShow+sky*(1.-cov*uShow);k+=bl*.05*(1.-uDay)*(1.-cov)*uShow;k=mix(k,mix(vec3(.97),vec3(.035,.038,.045),smoothstep(.3,.7,uDay)),T*(1.-own*uShow));o=vec4(k+(h(gl_FragCoord.xy)-.5)/170.,1.);}`;

window.Stage = function (host) {
  let R; try { R = new WebGLRenderer({ antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' }); } catch { return null; }
  const cv = R.domElement; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'The house in 3D'); host.append(cv); const tags = document.createElement('div'); tags.className = 'tags'; host.append(tags);
  R.autoClear = false; R.setClearColor(0, 0); const small = Math.min(screen.width, screen.height) < 700, scene = new Scene(), cam = new PerspectiveCamera(24, 1, 2, 2000);
  const tex = (d, w, h, rep) => { const t = new DataTexture(d, w, h, RGBAFormat); t.magFilter = LinearFilter; t.minFilter = rep ? LinearMipmapLinearFilter : LinearFilter; t.generateMipmaps = !!rep; t.wrapS = t.wrapT = rep ? RepeatWrapping : ClampToEdgeWrapping; t.anisotropy = rep ? R.capabilities.getMaxAnisotropy() : 1; t.needsUpdate = true; return t; };
  const grey = () => tex(new Uint8Array([128, 255, 128, 255]), 1, 1), pal = () => [new Color('#333'), new Color('#444'), new Color('#555')];
  const U = { uDir: { value: new Vector2(1, 0) }, uSweep: { value: -1e4 }, uSwatch: { value: 1e5 }, uA: { value: pal() }, uB: { value: pal() }, uKey: { value: dirs[0] }, uRim: { value: dirs[1] }, uBlue: { value: new Color('#2f6bff') }, uFocus: { value: 0 }, uFacet: { value: -1 }, uPick: { value: -1 }, uPlan: { value: 0 }, uGlow: { value: 1 }, tData: { value: grey() }, tNor: { value: tex(new Uint8Array([128, 128, 255, 255]), 1, 1) }, tLight: { value: grey() }, tGround: { value: grey() }, uR: { value: 90 }, uM: { value: 1 }, uPx: { value: 1000 }, uT: { value: 0 }, uHouse: { value: 0 }, uSize: { value: 90 }, uOut: { value: 0 }, uRaw: { value: 0 }, uRes: { value: new Vector2(1, 1) }, uDay: { value: 1 }, uLift: { value: 0 }, uStep: { value: 8 }, tTree: { value: null }, uGrow: { value: 0 }, uBall: { value: 1 }, uHalf: { value: new Vector2(20, 20) }, uW: { value: 1 }, uLine: { value: 0 } };
  const mat = (v, f, o = {}) => new ShaderMaterial({ glslVersion: GLSL3, vertexShader: v, fragmentShader: f, uniforms: U, side: DoubleSide, ...o });
  const mHouse = mat(V_HOUSE, F_HOUSE), mGround = mat(V_GROUND, F_GROUND), mPts = mat(V_POINTS, F_POINTS, { transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ConstantAlphaFactor, blendDstAlpha: OneMinusSrcAlphaFactor, blendAlpha: .5, depthWrite: false }), mTree = mat(V_TREE, F_TREE, { transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ConstantAlphaFactor, blendDstAlpha: OneMinusSrcAlphaFactor, blendAlpha: .5, depthWrite: false }), mLines = mat(V_LINES, F_LINES, { transparent: true, blending: AdditiveBlending, depthWrite: false });
  const skin = ask('shingles', small ? 1024 : 2048).then(o => { U.tData.value = tex(o.data, o.S, o.S, 1); U.tNor.value = tex(o.nor, o.S, o.S, 1); }).catch(() => { });

  /* ---------- building the house: every part into one list ---------- */
  function make(spec) {
    const q = spec.real, C = q.view.slice(0, 2), size = q.view[2], g = q.ground, w3 = (x, y, z) => new Vector3(x - C[0], z, C[1] - y), nv = n => new Vector3(n[0], n[2], -n[1]).normalize();
    const lift = (x, y) => { const u = clamp((x - g.x0) / g.step, 0, g.nx - 1.001), v = clamp((y - g.y0) / g.step, 0, g.ny - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, z = (m, n) => g.z[n * g.nx + m]; return (z(i, j) * (1 - a) + z(i + 1, j) * a) * (1 - b) + (z(i, j + 1) * (1 - a) + z(i + 1, j + 1) * a) * b; };
    const polys = [], add = (pts, n, kind, id) => { const u = Math.abs(n.y) > .999 ? new Vector3(1, 0, 0) : new Vector3().crossVectors(UP, n).normalize(), v = new Vector3().crossVectors(n, u), o = n.clone().multiplyScalar(pts[0].dot(n)), p2 = pts.map(p => [p.dot(u), p.dot(v)]), min = [Math.min(...p2.map(p => p[0])), Math.min(...p2.map(p => p[1]))], max = [Math.max(...p2.map(p => p[0])), Math.max(...p2.map(p => p[1]))]; const r = { pts, n, u, v, o, p2, min, max, kind, id }; polys.push(r); return r; };
    const roofs = q.facets.map((f, i) => { const pts = f.pts.map(p => w3(p[0], p[1], p[2] + q.wall)), v = new Vector3(); pts.forEach((p, i) => v.add(new Vector3().crossVectors(p, pts[(i + 1) % pts.length]))); v.normalize(); if (v.y < 0) v.negate(); return add(pts, v, 0, i); });
    const walls = q.walls.map(w => add(w.pts.map(p => w3(...p)), nv(w.n), w.k === 'found' ? 7 : 2, -1));
    /* separate garages on the lot: drawn, but never part of the roof that is measured, priced or taken apart */
    const sheds = (q.sheds || []).map(s => ({ walls: s.walls.map(w => add(w.pts.map(p => w3(...p)), nv(w.n), w.k === 'found' ? 7 : 2, -1)), roofs: s.roof.map(r => { const pts = r.map(p => w3(...p)), v = new Vector3(); pts.forEach((p, i) => v.add(new Vector3().crossVectors(p, pts[(i + 1) % pts.length]))); v.normalize(); if (v.y < 0) v.negate(); return add(pts, v, 0, -9); }), open: s.open }));
    /* a sheet for the soft light, about half a foot to a dot */
    const area = polys.reduce((a, p) => a + (p.max[0] - p.min[0] + 1.5) * (p.max[1] - p.min[1] + 1.5), 0), s = Math.max(.6, Math.sqrt(area / 30000)), W = 512; let x = 0, y = 0, rh = 0;
    polys.map(p => p).sort((a, b) => (b.max[1] - b.min[1]) - (a.max[1] - a.min[1])).forEach(p => { const bw = Math.min(W, Math.ceil((p.max[0] - p.min[0]) / s) + 3), bh = Math.ceil((p.max[1] - p.min[1]) / s) + 3; if (x + bw > W) { x = 0; y += rh; rh = 0; } p.box = [x, y, bw, bh]; x += bw; rh = Math.max(rh, bh); }); const H = y + rh;
    const at = (p, c) => [(p.box[0] + 1.5 + (c.dot(p.u) - p.min[0]) / s) / W, (p.box[1] + 1.5 + (c.dot(p.v) - p.min[1]) / s) / H];
    const pos = [], nor = [], uv = [], aL = [], aX = [], aK = [], aY = []; let lay = 0; const put = (p, n, u, l, X, k, id) => { aY.push(lay); pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push(u[0], u[1]); aL.push(l[0], l[1]); aX.push(...X); aK.push(k, id); };
    const quad = (c, n, k, l, X = [0, 0, 0, -1], us, id = -1) => [0, 1, 2, 0, 2, 3].forEach(i => put(c[i], n, us ? us[i] : [0, 0], l, X, k, id));
    const fill = (p, off = 0, kind = p.kind, vis = -1, flip) => { const ccw = ShapeUtils.area(p.p2.map(q => ({ x: q[0], y: q[1] }))) > 0, L = ccw ? p.pts.map((_, i) => i) : p.pts.map((_, i) => p.pts.length - 1 - i); ShapeUtils.triangulateShape(L.map(i => new Vector2(...p.p2[i])), []).forEach(t => t.forEach(i => { const c = p.pts[L[i]], n = flip ? p.n.clone().negate() : p.n; put(off ? c.clone().addScaledVector(UP, off) : c, n, p.p2[L[i]], at(p, c), [0, 0, 0, vis], kind, p.id); })); };
    const T = .46; [...roofs, ...sheds.flatMap(s => s.roofs)].forEach(p => { lay = 0; if (p.id === -9) fill(p); else { lay = 2; fill(p); lay = 1; fill(p, -.12, 9); lay = 0; fill(p, -.2, 8); } fill(p, -T, 3, .1, true); p.pts.forEach((a, i) => { const b = p.pts[(i + 1) % p.pts.length], d = b.clone().sub(a), n = new Vector3(-d.z, 0, d.x); if (n.length() < .05) return; n.normalize(); const m = p.pts.reduce((s, q) => s.add(q), new Vector3()).divideScalar(p.pts.length); if (n.dot(a.clone().sub(m)) < 0) n.negate(); const dn = c => c.clone().addScaledVector(UP, -T), l = at(p, a.clone().add(b).multiplyScalar(.5)); quad([a, b, dn(b), dn(a)], n, 3, l); }); });
    const sides = [...walls, ...sheds.flatMap(s => s.walls)]; sides.forEach(p => fill(p));
    /* gutters, and a folded row of shingles over every ridge and hip */
    const box = (c, a, b, n, hw, hh, d, k, l, X) => { const P = (i, j, e) => c.clone().addScaledVector(a, i * hw).addScaledVector(b, j * hh).addScaledVector(n, e * d), A = a.clone().negate(), B = b.clone().negate(), us = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]]; quad([P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)], n, k, l, X, us); quad([P(-1, 1, 0), P(1, 1, 0), P(1, 1, 1), P(-1, 1, 1)], b, k, l, X); quad([P(-1, -1, 0), P(1, -1, 0), P(1, -1, 1), P(-1, -1, 1)], B, k, l, X); quad([P(-1, -1, 0), P(-1, 1, 0), P(-1, 1, 1), P(-1, -1, 1)], A, k, l, X); quad([P(1, -1, 0), P(1, 1, 0), P(1, 1, 1), P(1, -1, 1)], a, k, l, X); };
    const byId = Object.fromEntries(q.facets.map((f, i) => [f.id, roofs[i]])), e3 = p => w3(p[0], p[1], p[2] + q.wall);
    q.edges.forEach(e => { const a = e3(e.a), b = e3(e.b), d = b.clone().sub(a), len = d.length(); if (len < .5) return; d.divideScalar(len); const mid = a.clone().add(b).multiplyScalar(.5);
      if (e.type === 'ridge' || e.type === 'hip') { lay = 3; e.facets.map(f => byId[f]).forEach(p => { const k = new Vector3().crossVectors(d, p.n).normalize(); const c = p.pts.reduce((s, q) => s.add(q), new Vector3()).divideScalar(p.pts.length); if (k.dot(c.sub(mid)) < 0) k.negate(); const up = p.n.clone().multiplyScalar(.09), o = c => c.clone().add(up), dn = c => c.clone().addScaledVector(k, .5).add(up); quad([o(a), o(b), dn(b), dn(a)], p.n, 1, at(p, mid.clone().addScaledVector(k, .3)), [0, 0, 0, -1], [[0, 0], [0, len], [.5, len], [.5, 0]], p.id); }); lay = 0; }
      if (e.type === 'eave') { const p = byId[e.facets[0]], n = p.n.clone().setY(0); if (n.length() < .03) return; n.normalize(); const a2 = new Vector3().crossVectors(UP, n).normalize(); box(mid.clone().addScaledVector(UP, -.27), a2, UP, n, len / 2, .2, .36, 5, at(p, mid)); } });
    /* windows and doors: black frames set into the wall */
    let r = 5; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 5; i++) rnd();
    [...q.open, ...sheds.flatMap(s => s.open)].forEach(o => { const n = nv([o.n[0], o.n[1], 0]), a = new Vector3().crossVectors(UP, n).normalize(), c = w3(o.at[0], o.at[1], (o.z0 + o.z1) / 2), hw = o.w / 2, hh = (o.z1 - o.z0) / 2, par = sides.filter(p => p.kind === 2 && p.n.dot(n) > .99).sort((p, q) => Math.abs(p.o.dot(n) - c.dot(n)) - Math.abs(q.o.dot(n) - c.dot(n)))[0], l = par ? at(par, c) : [0, 0], f = o.kind === 'garage' ? .22 : .17, glass = (c, hw, hh, v) => { const P = (i, j) => c.clone().addScaledVector(a, i * hw).addScaledVector(UP, j * hh).addScaledVector(n, .05), off = [c.clone().sub(w3(o.at[0], o.at[1], (o.z0 + o.z1) / 2)).dot(a), c.y - (o.z0 + o.z1) / 2]; quad([P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)], n, 4, l, [0, 0, v, -1], [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(u => [u[0] + off[0], u[1] + off[1]])); };
      const bar = (i, j, w, h, d = .26) => box(c.clone().addScaledVector(a, i).addScaledVector(UP, j), a, UP, n, w, h, d, 5, l); bar(0, hh - f, hw, f); bar(0, f - hh, hw, f); bar(hw - f, 0, f, hh); bar(f - hw, 0, f, hh);
      if (o.kind === 'door') { box(c.clone().addScaledVector(a, -hw * .22), a, UP, n, hw * .74 - f, hh - f, .12, 5, l); glass(c.clone().addScaledVector(a, hw * .7), hw * .3 - f * .6, hh - f, .8); box(c.clone().addScaledVector(a, hw * .24), a, UP, n, .05, hh * .42, .3, 3, l); }
      else if (o.kind === 'garage') { const P = (i, j) => c.clone().addScaledVector(a, i * (hw - f)).addScaledVector(UP, j * (hh - f)).addScaledVector(n, .08), h2 = (hh - f) * 2; quad([P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)], n, 6, l, [0, 0, 0, -1], [[-hw, 0], [hw, 0], [hw, h2], [-hw, h2]]); }
      else { glass(c, hw - f, hh - f, rnd()); bar(0, 0, .07, hh, .16); } });
    const G = new BufferGeometry(); [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['aL', aL, 2], ['aX', aX, 4], ['aK', aK, 2], ['aY', aY, 1]].forEach(([k, a, n]) => G.setAttribute(k, new Float32BufferAttribute(a, n)));
    /* the land, from the same scan */
    const Rg = size * 1.05, M = 96, gp = new PlaneGeometry(Rg * 2, Rg * 2, M, M); gp.rotateX(-Math.PI / 2); const ga = gp.attributes.position; for (let i = 0; i < ga.count; i++) ga.setY(i, lift(ga.getX(i) + C[0], C[1] - ga.getZ(i))); gp.computeVertexNormals(); const gu = gp.attributes.uv; for (let i = 0; i < gu.count; i++) gu.setXY(i, ga.getX(i) / (Rg * 2) + .5, ga.getZ(i) / (Rg * 2) + .5);
    const n = small ? 128 : 176, gy = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) gy[j * n + i] = lift(((i + .5) / n * 2 - 1) * Rg + C[0], C[1] - ((j + .5) / n * 2 - 1) * Rg);
    /* every edge as a line */
    const KEYS = ['eave', 'rake', 'ridge', 'hip', 'valley', 'step'], LG = new InstancedBufferGeometry(); LG.setAttribute('position', new Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, -1, 0, 1, 1, 0, 0, 1, 0], 3)); const A = [], B = [], K = []; q.edges.forEach(e => { const a = e3(e.a), b = e3(e.b); A.push(a.x, a.y + .2, a.z); B.push(b.x, b.y + .2, b.z); K.push(KEYS.indexOf(e.type)); }); LG.setAttribute('aA', new InstancedBufferAttribute(new Float32Array(A), 3)); LG.setAttribute('aB', new InstancedBufferAttribute(new Float32Array(B), 3)); LG.setAttribute('aT', new InstancedBufferAttribute(new Float32Array(K), 1)); LG.instanceCount = K.length;
    const arr = v => [v.x, v.y, v.z], eh = Math.max(...roofs.flatMap(p => p.pts.map(c => c.x))), lamp = ask('light', { polys: polys.map(p => ({ p: p.pts.map(arr), n: arr(p.n), u: arr(p.u), v: arr(p.v), o: arr(p.o), p2: p.p2, min: p.min, box: p.box })), W, H, s, lamps: LAMPS, ground: { n, w: Rg * 2, y: gy } });
    const top = Math.max(...roofs.flatMap(p => p.pts.map(c => c.y))), xs = roofs.flatMap(p => p.pts.map(c => c.x)), zs = roofs.flatMap(p => p.pts.map(c => c.z));
    return { G, gp, LG, C, size, top, all: [...roofs, ...sheds.flatMap(s => s.roofs)], foot: Math.min(...walls.flatMap(p => p.pts.map(c => c.y)), top - 8), lift, rise: q.rise, half: [Math.max(...xs.map(Math.abs)), Math.max(...zs.map(Math.abs))], Rg, lamp: lamp.then(o => ({ light: tex(o.out, W, H), ground: tex(o.g, n, n) })), roofs, edges: q.edges.map(e => ({ type: e.type, a: e3(e.a), b: e3(e.b) })), facets: q.facets, w3 };
  }

  /* ---------- laser points ---------- */
  const NP = 24000, pFrom = new Float32Array(NP * 3), pTo = new Float32Array(NP * 3), pC = new Float32Array(NP * 2), PG = new BufferGeometry(), aF = new BufferAttribute(pFrom, 3), aTo = new BufferAttribute(pTo, 3), aC = new BufferAttribute(pC, 2);
  PG.setAttribute('position', aF); PG.setAttribute('aTo', aTo); PG.setAttribute('aC', aC); for (let i = 0; i < NP; i++) pC[i * 2 + 1] = Math.random();
  const pts = new Points(PG, mPts); pts.frustumCulled = false; scene.add(pts);
  function unpack(p, h) { // the scan as x,y,z and what each point hit
    const out = { P: new Float32Array(NP * 3), c: new Float32Array(NP) }; let D = null, n = [0, 0, 0]; if (p?.xyz) { const s = atob(p.xyz), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); D = new Int16Array(b.buffer); n = p.n; } const N = D ? D.length / 3 : 0;
    for (let i = 0; i < NP; i++) { if (i < N) { const v = h.w3(D[i * 3] / 10, D[i * 3 + 1] / 10, D[i * 3 + 2] / 10); out.P.set([v.x, v.y, v.z], i * 3); out.c[i] = i < n[0] ? 0 : i < n[0] + n[1] ? 1 : 2; } else { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * h.size; out.P.set([Math.cos(a) * r, -400, Math.sin(a) * r], i * 3); out.c[i] = 2; } } return out;
  }
  let trees = null; const noTree = tex(new Uint8Array([255, 255, 255, 255]), 1, 1); U.tTree.value = noTree;
  function plant(u, h) { // shade each ball by what stands between it and the sun, and throw the same shade on the ground
    if (trees) { scene.remove(trees); trees.geometry.dispose(); trees = null; } if (U.tTree.value !== noTree) { U.tTree.value.dispose(); U.tTree.value = noTree; } const P = u.P, I = []; for (let i = 0; i < NP; i++) if (u.c[i] === 1 && P[i * 3 + 1] > -300) I.push(i); if (I.length < 30) return;
    const q = 3, key = (x, y, z) => ((x / q + 200 | 0)) * 1e6 + ((y / q + 200 | 0)) * 1e3 + (z / q + 200 | 0), V = new Map(), col = new Set(); I.forEach(i => { const k = key(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); V.set(k, (V.get(k) || 0) + 1); col.add(key(P[i * 3], 0, P[i * 3 + 2])); });
    const gr = (x, z) => h.lift(x + h.C[0], h.C[1] - z), crowd = (x, y, z) => { let s = 0; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) s += V.get(key(x + a * q, y + b * q, z + c * q)) || 0; return s; }; const keep = I.filter(i => P[i * 3 + 1] - gr(P[i * 3], P[i * 3 + 2]) > 4 && crowd(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]) > 4); if (keep.length < 30) return;
    /* a thin scan gets its leaves filled in around the real ones, so every tree looks as full as it is */
    const per0 = I.length / (col.size * q * q), times = Math.max(1, Math.min(40, Math.round((small ? 45000 : 130000) / keep.length))), apart = Math.min(4, 1.05 / Math.sqrt(per0)), L = []; keep.forEach(i => { for (let t = 0; t < times; t++) { const a = Math.random() * 6.283, b = Math.acos(2 * Math.random() - 1), d = t ? apart * (.25 + Math.random()) : 0; L.push([P[i * 3] + Math.sin(b) * Math.cos(a) * d, P[i * 3 + 1] + Math.cos(b) * d * .8, P[i * 3 + 2] + Math.sin(b) * Math.sin(a) * d]); } });
    const per = per0, ball = .115, full = Math.max(1, per * q * 1.4), pos = new Float32Array(L.length * 3), S = new Float32Array(L.length * 3), K = dirs[0], march = (x, y, z, d, n) => { let s = 0; for (let i = 1; i <= n; i++) { const c = V.get(key(x + d.x * q * i, y + d.y * q * i, z + d.z * q * i)); if (c) s += Math.min(1, c / full); } return s; };
    const n = 256, A = new Float32Array(n * n), B = new Float32Array(n * n), w = h.Rg * 2, splat = (M, x, z, r, v) => { const cx = (x / w + .5) * n, cz = (z / w + .5) * n, R = r / w * n; for (let j = Math.max(0, cz - R | 0); j <= Math.min(n - 1, cz + R); j++) for (let i = Math.max(0, cx - R | 0); i <= Math.min(n - 1, cx + R); i++) { const d = Math.hypot(i - cx, j - cz) / R; if (d < 1) M[j * n + i] += v * (1 - d); } };
    L.forEach(([x, y, z], j) => { const up = y - gr(x, z); pos.set([x, y, z], j * 3); S.set([Math.exp(-march(x, y, z, K, 7) * .62), Math.exp(-march(x, y, z, UP, 5) * .42) * clamp(.45 + up / 40, .45, 1), up], j * 3); if (up > 1) { splat(A, x - K.x / K.y * up, z - K.z / K.y * up, 2.2, .5 / times / Math.max(.3, per)); splat(B, x, z, 5, .05 / times / Math.max(.3, per)); } });
    const D = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { D[i * 4] = 255 * Math.exp(-Math.min(1.7, A[i] * .8)); D[i * 4 + 1] = 255 * Math.exp(-Math.min(1.2, B[i])); D[i * 4 + 3] = 255; } U.tTree.value = tex(D, n, n); U.uBall.value = ball;
    const G = new BufferGeometry(); G.setAttribute('position', new BufferAttribute(pos, 3)); G.setAttribute('aS', new BufferAttribute(S, 3)); trees = new Points(G, mTree); trees.frustumCulled = false; scene.add(trees);
  }
  const freeze = () => { const m = U.uM.value; for (let i = 0; i < NP; i++) { const t0 = clamp(m * 1.7 - pC[i * 2 + 1] * .7), t = t0 * t0 * t0 * (t0 * (6 * t0 - 15) + 10); for (let k = 0; k < 3; k++) pFrom[i * 3 + k] += (pTo[i * 3 + k] - pFrom[i * 3 + k]) * t; } };
  const morph = (P, c) => { freeze(); pTo.set(P); if (c) for (let i = 0; i < NP; i++) pC[i * 2] = c[i]; aF.needsUpdate = aTo.needsUpdate = aC.needsUpdate = true; U.uM.value = 0; };

  /* ---------- camera: everything glides to where it should be ---------- */
  const S = {}; const glide = (k, v, w = 3.2) => { const s = S[k] ||= { x: v, v: 0 }; s.to = v; s.w = w; }; [['yaw', -32], ['pitch', 9], ['dist', 300], ['ty', 10], ['ox', 0], ['oy', 0], ['focus', 0], ['plan', 0], ['line', 0], ['lift', 0], ['big', 0], ['by', 200], ['bz', 1]].forEach(([k, v]) => { S[k] = { x: v, v: 0, to: v, w: 3.2 }; });
  let W = 1, Hh = 1, dpr = 1, house = null, mesh = null, land = null, lines = null, room = { x: 0, y: 0, w: 1, h: 1 }, mode = 'hero', busy = 0, spin = 0, run = 0, dragging = false, T0 = performance.now(), seq = 0, pick = null, lab = [], lay = [];
  /* where the house lands on screen from distance D, for every angle it may be turned to */
  function bounds(D, ty, pitch, yaws, up) {
    const f = Hh / (2 * Math.tan(cam.fov * RAD / 2)), cp = Math.cos(pitch), sp = Math.sin(pitch), b = [1e9, 1e9, -1e9, -1e9];
    for (const a of yaws) { const c = Math.cos(a * RAD), s = Math.sin(a * RAD); for (const r of house.all) for (const p of r.pts) for (const y of [p.y + (r.id < 0 ? 0 : up), house.foot]) { const h = y - ty, t = s * p.x + c * p.z, z = D - (t * cp + h * sp), X = f * (c * p.x - s * p.z) / z, Y = -f * (h * cp - t * sp) / z; b[0] = Math.min(b[0], X); b[1] = Math.min(b[1], Y); b[2] = Math.max(b[2], X); b[3] = Math.max(b[3], Y); } }
    return b;
  }
  const ROUND = Array.from({ length: 12 }, (_, i) => i * 30);
  function frame() { // how far back the camera must be for the house to stay inside its part of the screen, whichever way it is turned
    if (!house) return; const plan = mode === 'plan', up = mode === 'layers' ? U.uStep.value * 3 : 0, p = plan ? 89 * RAD : S.pitch.to * RAD, ty = plan ? house.top * .6 : (house.top + up) * .46, y = S.yaw.to, wide = mode === 'wait' ? ROUND : plan ? [y] : [y - 11, y, y + 11], tall = plan ? wide : ROUND, k = mode === 'wait' ? .86 : .92;
    let d = house.size * 4, a, b; for (let i = 0; i < 7; i++) { a = bounds(d, ty, p, wide, up); b = bounds(d, ty, p, tall, up); if (i < 6) d = Math.max(house.size * .8, d * Math.max((a[2] - a[0]) / (room.w * k), (b[3] - b[1]) / room.h)); }
    glide('dist', d, 2.6); glide('ty', ty, 2.6); glide('ox', room.x + room.w / 2 - W / 2 - (a[0] + a[2]) / 2, 3.4); glide('oy', room.y + room.h / 2 - Hh / 2 - (b[1] + b[3]) / 2, 3.4);
  }
  const snap = () => { for (const k in S) { S[k].x = S[k].to; S[k].v = 0; } };

  /* ---------- finishing: glow, tone, a little dither so black stays smooth ---------- */
  const qs = new Scene(), qc = new OrthographicCamera(-1, 1, 1, -1, 0, 1), qm = new Mesh(new PlaneGeometry(2, 2)); qs.add(qm); qm.frustumCulled = false; const Q = (f, u) => new ShaderMaterial({ glslVersion: GLSL3, vertexShader: V_QUAD, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false, blending: NoBlending });
  const mD = Q(F_DOWN, { t: { value: null }, p: { value: new Vector2() }, first: { value: 0 } }), mU = Q(F_UP, { t: { value: null }, b: { value: null }, p: { value: new Vector2() }, k: { value: 1 } }), mO = Q(F_OUT, { t: { value: null }, b: { value: null }, uAsp: { value: 1 }, uShow: { value: 0 }, uDay: U.uDay, uPx1: { value: 1 }, tBig: { value: null }, uBig: { value: 0 }, uBy: { value: 0 }, uBh: { value: 1 }, uBz: { value: 1 } });
  const rt = (o = {}) => new WebGLRenderTarget(4, 4, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false, ...o }), main = rt({ depthBuffer: true, samples: 4 }), down = Array.from({ length: 5 }, () => rt()), up = Array.from({ length: 4 }, () => rt());
  const pass = (m, to) => { qm.material = m; R.setRenderTarget(to); R.render(qs, qc); };
  let sized = 0; function size() { sized = 1; W = host.clientWidth || 1; Hh = host.clientHeight || 1; R.setPixelRatio(dpr); R.setSize(W, Hh, false); const w = cv.width, h = cv.height; main.setSize(w, h); down.forEach((t, i) => t.setSize(Math.max(2, w >> i + 1), Math.max(2, h >> i + 1))); up.forEach((t, i) => t.setSize(Math.max(2, w >> i + 1), Math.max(2, h >> i + 1))); U.uRes.value.set(w / 2, h / 2); U.uW.value = .55 * dpr; mO.uniforms.uPx1.value = dpr; if (big) write(); frame(); if (host.dataset.ready) draw(performance.now()); } // a resized canvas is blank, so it is painted again before anyone sees it

  /* the big words, in a space of their own above the house */
  const bc = document.createElement('canvas'), bx = bc.getContext('2d'), bt = new CanvasTexture(bc); bt.generateMipmaps = false; bt.minFilter = LinearFilter; mO.uniforms.tBig.value = bt; let big = null, said = '', next = null, fresh = true, want = 'hero'; const set = (t, box) => { fresh ||= t !== said && S.big.x < .05; big = { ...big, ...box }; said = t; write(); glide('big', said ? 1 : 0, 6); };
  const font = n => { bx.font = `600 ${n}px Geist, sans-serif`; bx.letterSpacing = `${-.055 * n}px`; bx.wordSpacing = `${.05 * n}px`; }, LEAD = .93, high = L => .72 + LEAD * (L.length - 1);
  const fit = (t, b) => { const L = t.split('\n'); font(100); return Math.min(b.w / Math.max(...L.map(l => bx.measureText(l).width / 100)), b.h / high(L)); }; // the letter size that fills a box
  function write() { if (!big) return; const L = said.split('\n'), w = cv.width, h = Math.ceil(Math.min(cv.height, big.h * dpr * 1.9 + 8)), n = Math.min(fit(said, big) * dpr, h * .74 / high(L)); mO.uniforms.uBh.value = cv.height / h; if (bc.width !== w || bc.height !== h) { bc.width = w; bc.height = h; bt.dispose(); } bx.clearRect(0, 0, w, h); bx.fillStyle = '#fff'; bx.textAlign = 'left'; bx.textBaseline = 'alphabetic'; font(n);
    { const was = big.n; big.n = n / dpr; if (was && S.big.x > .05) S.bz.x *= was / big.n; else S.bz.x = 1; glide('bz', 1, 5); } /* a new size grows out of the old one */
    big.cap = n * high(L) / dpr; big.drop = n * (/[gpqy]/.test(L.at(-1)) ? .24 : /,/.test(said) ? .14 : .03) / dpr; L.forEach((l, i) => bx.fillText(l, (big.x + big.w / 2) * dpr - (bx.measureText(l).width + .055 * n) / 2, h * .76 - (L.length - 1 - i) * LEAD * n));
    bt.needsUpdate = true; }

  const v = new Vector3();
  function stand() { if (!big || !said) return; const y = big.y + big.cap; if (Math.abs(y - S.by.to) > .5) glide('by', y, 2.6); if (calm || fresh || S.big.x < .02) { S.by.x = S.by.to = y; S.by.v = 0; fresh = false; } } // words that were not there a moment ago start in their place
  /* whatever is moving, the house stays below the words: this is how far it has to step down right now */
  function below() { if (!big || !said || !house || S.big.x < .01) return 0; let top = 1e9; const up = S.lift.x * U.uStep.value * 3; for (const r of house.all) for (const p of r.pts) { v.copy(p); if (r.id >= 0) v.y += up; v.project(cam); top = Math.min(top, (1 - v.y) / 2 * Hh); } return Math.max(0, S.by.x + big.drop * S.bz.x + 8 - top) * clamp(S.big.x * 8); }
  function draw(now) {
    const yaw = (S.yaw.x + (mode === 'plan' ? 0 : spin) * (1 - S.plan.x)) * RAD, p = S.pitch.x * RAD, D = S.dist.x; cam.position.set(Math.sin(yaw) * Math.cos(p) * D, Math.max(S.ty.x + Math.sin(p) * D, 2.5), Math.cos(yaw) * Math.cos(p) * D); cam.up.set(0, 1, 0); cam.lookAt(0, S.ty.x, 0); cam.aspect = W / Hh; cam.near = Math.max(1, D - 260); cam.far = D + 700; cam.setViewOffset(W, Hh, -S.ox.x, -S.oy.x, W, Hh); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); stand(); { const d = below(); if (d > 0) { cam.setViewOffset(W, Hh, -S.ox.x, -S.oy.x - d, W, Hh); cam.updateProjectionMatrix(); } }
    U.uT.value = now / 1000; U.uPx.value = cv.height / Math.tan(cam.fov * RAD / 2) / 2 * 1.5; U.uFocus.value = S.focus.x; U.uPlan.value = S.plan.x; U.uLine.value = S.line.x; U.uLift.value = Math.max(0, S.lift.x); if (lines) lines.visible = S.line.x > .01 || S.focus.x > .01 && U.uPick.value >= 0;
    R.setRenderTarget(main); R.clear(); R.render(scene, cam);
    down.forEach((t, i) => { const s = i ? down[i - 1] : main; mD.uniforms.t.value = s.texture; mD.uniforms.p.value.set(1 / s.width, 1 / s.height); mD.uniforms.first.value = i ? 0 : 1; pass(mD, t); });
    for (let i = 3; i >= 0; i--) { const s = i === 3 ? down[4] : up[i + 1]; mU.uniforms.t.value = s.texture; mU.uniforms.b.value = down[i].texture; mU.uniforms.p.value.set(1 / s.width, 1 / s.height); pass(mU, up[i]); }
    mO.uniforms.t.value = main.texture; mO.uniforms.b.value = up[0].texture; mO.uniforms.uAsp.value = W / Hh; mO.uniforms.uBig.value = clamp(S.big.x); mO.uniforms.uBy.value = S.by.x / Hh; mO.uniforms.uBz.value = S.bz.x; pass(mO, null); place();
  }
  /* numbers that ride on the roof */
  const px = c => { v.copy(c).project(cam); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * Hh]; };
  function place() { if (mode === 'layers' && lay.length) { const lift = S.lift.x * U.uStep.value, caps = house.edges.filter(e => e.type === 'ridge' || e.type === 'hip').flatMap(e => [e.a, e.b]), all = house.roofs.flatMap(p => p.pts), far = [], ys = [];
      lay.forEach(l => { let best = null, at = null; (l.k === 3 && caps.length ? caps : all).forEach(c => { const q = px(c); if (!best || q[0] > best[0]) { best = q; at = c; } }); best = px(new Vector3(at.x, at.y + lift * l.k, at.z)); far.push(best); ys.push(ys.length ? Math.max(best[1], ys.at(-1) + l.h) : best[1]); });
      const mid = far.reduce((a, b, i) => a + b[1] - ys[i], 0) / lay.length, off = Math.max(room.y + 7 - ys[0], Math.min(mid, room.y + room.h + 8 - lay.at(-1).h - ys.at(-1))), X = room.x + room.w + 14; // labels that had to spread stay centered on the house, inside its space
      lay.forEach((l, i) => { const y = ys[i] + off, dx = X - far[i][0] - 18, dy = y - far[i][1]; l.el.style.transform = `translate(${X}px,${y.toFixed(1)}px)`; l.el.style.opacity = clamp(S.lift.x * 3 - 2); l.ln.style.width = (dx < 8 ? 0 : Math.hypot(dx, dy)) + 'px'; l.ln.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`; }); return; }
    const used = []; for (const l of lab) { const [x, y] = px(l.at), on = (l.show ? l.show() : true) && Math.abs(S.plan.x - (mode === 'plan' ? 1 : 0)) < .08 && !used.some(u => Math.abs(u[0] - x) < (u[2] + l.w) / 2 + 6 && Math.abs(u[1] - y) < 22); if (on) used.push([x, y, l.w]); l.el.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) translate(-50%,-50%)`; l.el.style.opacity = on ? 1 : 0; } }
  function label(same) { if (tags.children.length && !same && !calm) { const g = tags.cloneNode(true); g.classList.add('bye'); g.addEventListener('animationend', () => g.remove()); host.append(g); } tags.innerHTML = ''; lab = []; if (mode === 'layers') { lay.forEach(l => tags.append(l.el)); return; } if (!house || house.raw) return; const put = (at, t, blue) => { const el = document.createElement('span'); el.textContent = t; if (blue) el.className = 'on'; tags.append(el); lab.push({ at, el, w: el.offsetWidth }); }, mid = p => { const s = new Vector3(); let A = 0; for (let i = 1; i + 1 < p.length; i++) { const a = p[0], b = p[i], c = p[i + 1], n = (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x); s.addScaledVector(a.clone().add(b).add(c).divideScalar(3), n); A += n; } return s.divideScalar(A || 1); };
    if (pick?.edge) house.edges.filter(e => e.type === pick.edge).map(e => ({ e, l: e.a.distanceTo(e.b) })).filter(o => o.l >= 3).sort((a, b) => b.l - a.l).slice(0, mode === 'plan' ? 14 : 4).forEach(o => put(o.e.a.clone().add(o.e.b).multiplyScalar(.5), Math.round(o.l) + ' ft', 1));
    else if (mode === 'plan') house.roofs.map((r, i) => ({ r, a: house.facets[i].area, i })).filter(o => o.a > 70 && (pick?.facet == null || pick.facet === o.i)).sort((a, b) => b.a - a.a).slice(0, 16).forEach(o => put(mid(o.r.pts), Math.round(o.a).toLocaleString('en-US') + ' sq ft', pick?.facet === o.i)); }

  /* ---------- time ---------- */
  const anims = new Map(), tween = (k, ms, f) => new Promise(ok => { if (calm) { f(1); ok(); wake(); return; } anims.set(k, { t: 0, ms, f, ok }); wake(); });
  let last = 0, took = [], settled = 0;
  function tick(now) {
    run = 0; const raw = now - last; let dt = last ? Math.min(.05, raw / 1000) : 1 / 120; last = now;
    for (const [k, a] of anims) { a.t = Math.min(1, a.t + dt * 1000 / a.ms); a.f(a.t); if (a.t >= 1) { anims.delete(k); a.ok(); } }
    for (const k in S) { const s = S[k]; const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n; for (let i = 0; i < n; i++) { s.v += ((s.to - s.x) * s.w * s.w - 2 * s.w * s.v) * h; s.x += s.v * h; } }
    if (!calm && !dragging && mode !== 'plan' && mode !== 'layers') { const t = (now - T0) / 1000; spin += ((mode === 'wait' ? t * 7 : Math.sin(t * .16) * 11) - spin) * Math.min(1, dt * 1.2); }
    if (next && S.big.x < .03) { const n = next; next = null; S.big.x = S.big.v = 0; set(n.text, n.box); } // the old words are gone, so the new ones can come
    draw(now); host.dataset.ready = 1;
    if (raw > 4 && raw < 400 && settled < 90) { took.push(raw); settled++; if (took.length === 30) { const m = took.sort((a, b) => a - b)[15]; took = []; if (m > 21 && dpr > 1) { dpr = Math.max(1, dpr - .5); settled = 0; size(); } else settled += 30; } } // a slow machine gets fewer dots once, early, and keeps them: moving and still always match
    if (!document.hidden && !calm) run = requestAnimationFrame(tick); else last = 0;
  }
  function wake() { if (calm) snap(); if (!run) { last = 0; run = requestAnimationFrame(tick); } }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });

  /* ---------- hands ---------- */
  let sx = 0, sy = 0, vx = 0; cv.addEventListener('pointerdown', e => { if ((mode !== 'hero' && mode !== 'layers') || e.button) return; dragging = true; sx = e.clientX; sy = e.clientY; vx = 0; S.yaw.to += 0; cv.setPointerCapture(e.pointerId); cv.classList.add('drag'); host.dispatchEvent(new Event('touched')); });
  cv.addEventListener('pointermove', e => { if (!dragging) return; const dx = e.clientX - sx, dy = e.clientY - sy; sx = e.clientX; sy = e.clientY; vx = vx * .6 + dx * .4; glide('yaw', S.yaw.to - dx * .34, 14); if (e.pointerType === 'mouse') glide('pitch', clamp(S.pitch.to + dy * .2, 3, 62), 12); frame(); wake(); });
  ['pointerup', 'pointercancel'].forEach(k => cv.addEventListener(k, () => { if (!dragging) return; dragging = false; glide('yaw', S.yaw.to - vx * 5, 4); cv.classList.remove('drag'); T0 = performance.now() - Math.asin(clamp(spin / 11, -1, 1)) / .16 * 1000; wake(); }));
  new ResizeObserver(() => { size(); wake(); }).observe(host); dpr = Math.min(2, devicePixelRatio || 1); size();

  const clear = () => { if (trees) { scene.remove(trees); trees.geometry.dispose(); trees = null; } [mesh, land, lines].forEach(m => { if (m) { scene.remove(m); m.geometry.dispose(); } }); mesh = land = lines = null; };
  const line = (from, to, ms) => { const a = S.yaw.x * RAD; U.uDir.value.set(Math.cos(a), -Math.sin(a)); return tween('sweep', ms, k => { U.uSweep.value = from + (to - from) * smooth(k); }); };
  /* everything but the words fades into the sky and back: how one house gives way to another */
  const fade = (to, ms) => { const u = mO.uniforms.uShow, from = u.value; return tween('show', ms * Math.abs(to - from) + 1, k => { u.value = from + (to - from) * smooth(k); }); };
  const grow = (to, ms, late = 0) => { const from = U.uGrow.value; return tween('grow', ms, k => { U.uGrow.value = from + (to - from) * clamp((k - late) / (1 - late)); }); };
  let freed = Promise.resolve(), asked = 0;
  /* whatever was still playing for the last house stops here */
  const halt = () => { dragging = false; cv.classList.remove('drag'); for (const k of ['in', 'out', 'sweep', 'swatch', 'grow', 'show', 'met']) { const a = anims.get(k); if (a) { anims.delete(k); a.ok(); } } U.uSwatch.value = 1e5; };
  const api = {
    /* the giant words: text, the box they may fill, and the longest thing they will say so the size stays put */
    big(text, box) { // new words wait for the old ones to fade
      if (next) { if (text != null) next.text = text; Object.assign(next.box, box); } else if (text != null && text !== said && said && !calm && S.big.x > .05) { next = { text, box: { ...box } }; glide('big', 0, 13); } else set(text ?? said, box); frame(); wake(); },
    layers(list) { lay = list.map(o => { const el = document.createElement('div'); el.className = 'lay'; el.innerHTML = o.html; const ln = document.createElement('i'); el.prepend(ln); return { k: o.k, el, ln, h: o.h || 58 }; }); if (mode === 'layers') label(true); wake(); },
    cap(text, box) { const t = text.split('\n'); return fit(text, box) * high(t); }, // how tall these words would stand in that box
    /* day or night: one slow move of the light */
    day(on, now) { const from = U.uDay.value, to = on ? 1 : 0; if (now) { U.uDay.value = to; wake(); return Promise.resolve(); } return tween('day', 2600, k => { U.uDay.value = from + (to - from) * smooth(k); }); },
    /* the room the page leaves for the house, in pixels */
    room(r) { room = r; frame(); wake(); },
    color(list, now) { if (!now) { U.uB.value.forEach((c, i) => c.copy(U.uA.value[i])); } list.forEach((h, i) => U.uA.value[i].set(h)); if (now || !mesh) { wake(); return; } const r = house.size * .62, a = (S.yaw.x + spin) * RAD; U.uDir.value.set(Math.cos(a), -Math.sin(a)); tween('swatch', 1100, k => { U.uSwatch.value = k >= 1 ? 1e5 : -r + 2 * r * smooth(k); }); },
    /* let go of the house: it comes apart into the points it is made of */
    wait() { return freed = (async () => { const me = ++seq; halt(); mode = 'wait'; want = 'hero'; pick = next = null; U.uPick.value = -1; U.uFacet.value = -1; label(); glide('focus', 0); glide('plan', 0); glide('line', 0); glide('lift', 0, 4); glide('big', 0, 9); glide('pitch', 24, 1.8); T0 = performance.now(); frame(); const s = U.uSize.value, bare = mO.uniforms.uShow.value < .02; U.uHouse.value = 0; fade(1, 900);
      if (bare) clear(); else if (mesh) { grow(0, 700); await line(s * 1.2, -s * 1.2, 900); } if (me !== seq) return; clear(); U.uSweep.value = -1e4; U.uGrow.value = 0; const P = new Float32Array(NP * 3); for (let i = 0; i < NP; i++) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * s * .8; P.set([Math.cos(a) * r, 8 + Math.sin(r * .13 + a * 2) * 5 + (Math.random() - .5) * 5, Math.sin(a) * r], i * 3); } morph(P); if (bare) { U.uM.value = .999; U.uOut.value = 1; } else tween('out', 1500, k => { U.uM.value = k * .999; U.uOut.value = k; }); })(); },
    /* a measured house arrives. met() is called once it is there to see */
    async show(spec, points, quick, raw, met = () => { }, tones) { // raw: only the scan itself, for a roof that could not be confirmed
      const my = ++asked, h = make(spec), u = unpack(points, h), ready = Promise.all([h.lamp.catch(() => null), skin]), face = () => { T0 = performance.now(); const y = S.yaw.x + spin; S.yaw.x = ((y + 180) % 360 + 360) % 360 - 180; spin = 0; };
      const build = b => { if (b) { U.tLight.value = b.light; U.tGround.value = b.ground; } clear(); plant(u, h); mesh = new Mesh(h.G, mHouse); land = new Mesh(h.gp, mGround); lines = new Mesh(h.LG, mLines); [mesh, land, lines].forEach(m => { m.frustumCulled = false; scene.add(m); }); lines.renderOrder = 3; pts.renderOrder = 2; U.uHouse.value = 1; };
      const take = () => { house = h; U.uRaw.value = raw ? 1 : 0; U.uSize.value = h.size; U.uStep.value = clamp(Math.max(h.size * .085, h.rise * 1.02), 5.5, 17); U.uHalf.value.set(...h.half); U.uR.value = h.Rg; };
      if (quick) { // the first screen: whatever was here fades into the sky, and the sample house fades in where it stands. It never inherits the last house's view
        const me = ++seq; halt(); lay = []; label(); const [[b]] = await Promise.all([ready, fade(0, 420)]); if (me !== seq) return false; halt(); take(); tones?.forEach((h, i) => U.uA.value[i].set(h)); mode = want = 'hero'; pick = null; lay = []; spin = 0; T0 = performance.now(); U.uPick.value = U.uFacet.value = -1; glide('focus', 0); glide('plan', 0); glide('line', 0); glide('lift', 0); glide('yaw', -32, 1.5); glide('pitch', 9, 1.5); label(); morph(u.P, u.c); U.uM.value = 1; U.uOut.value = 0; build(b); U.uGrow.value = 1; U.uSweep.value = 1e4;
        frame(); for (const k in S) if (k !== 'big' && k !== 'by' && k !== 'bz') { S[k].x = S[k].to; S[k].v = 0; } S.dist.x *= 1.07; S.yaw.x -= 7; await fade(1, 1100); return me === seq; }
      const then = seq; await freed; if (seq !== then || my !== asked) return false; const me = ++seq; { const a = anims.get('show'); halt(); if (a) fade(1, 600); } clear(); take(); mode = 'wait'; U.uSweep.value = -1e4; morph(u.P, u.c); frame(); const o = U.uOut.value; await tween('in', 2100, k => { U.uM.value = k; U.uOut.value = o * (1 - k); }); if (me !== seq) return false;
      if (raw) { house.raw = true; mode = 'hero'; face(); glide('yaw', -32, 1.5); glide('pitch', 16, 1.5); glide('plan', 0); glide('line', 0); frame(); label(); wake(); met(); return true; }
      const [b] = await ready; if (me !== seq) return false; build(b); mode = 'hero'; face(); glide('yaw', -32, 1.5); glide('pitch', 9, 1.5); glide('plan', 0); glide('line', 0); frame(); U.uGrow.value = 0; if (want !== 'hero') api.view(want);
      tween('met', 1350, k => { if (k >= 1) met(); }); grow(1, 2600, .3); await line(-h.size * 1.15, h.size * 1.15, 1900); if (me !== seq) return false; U.uSweep.value = 1e4; return true; },
    view(m) { want = m; if (!house || mode === 'wait') return; mode = m; pick = null; U.uPick.value = U.uFacet.value = -1; if (m === 'plan') { const y = S.yaw.x + spin; S.yaw.x = y; spin = 0; glide('yaw', Math.round(y / 360) * 360, 2.8); glide('pitch', 89.5, 2.8); glide('plan', 1, 2.8); glide('line', 1, 2.8); } else { T0 = performance.now(); glide('pitch', m === 'layers' ? 17 : 9, 2.6); S.yaw.x += spin; spin = 0; glide('yaw', -32, 2.6); glide('plan', 0, 2.8); glide('line', 0, 5); } glide('lift', m === 'layers' ? 1 : 0, 2.6); glide('focus', 0, 6); frame(); label(); wake(); },
    /* light up one kind of edge, one slope, or the whole roof */
    pick(o) { pick = o; const K = ['eave', 'rake', 'ridge', 'hip', 'valley', 'step']; if (o) { U.uPick.value = o.edge ? K.indexOf(o.edge) : -1; U.uFacet.value = o.facet != null ? o.facet : o.all ? -2 : -1; } glide('focus', o ? 1 : 0, 9); label(); wake(); },
    get seen() { return NP; },
    /* for tests */
    get state() { return { mode, raw: !!house?.raw, lift: S.lift.to, plan: S.plan.to, line: S.line.to, focus: S.focus.to, yaw: S.yaw.to, pitch: S.pitch.to, sweep: U.uSweep.value, formed: U.uM.value, loose: U.uOut.value, edge: U.uPick.value, tags: tags.children.length, mesh: !!mesh, big: (next ? next.text : said).replace('\n', ' '), show: mO.uniforms.uShow.value, day: U.uDay.value, gap: !house || !said || S.big.x < .1 ? 99 : Math.min(...house.roofs.flatMap(r => r.pts.map(p => px(new Vector3(p.x, p.y + Math.max(0, S.lift.x) * U.uStep.value * 3, p.z))[1]))) - S.by.x - big.drop, playing: [...anims.keys()] }; },
  };
  { const s = new Scene(), g = () => { const g = new BufferGeometry(); for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2]]) g.setAttribute(k, new Float32BufferAttribute(new Float32Array(9 * n), n)); return g; }; [mHouse, mGround, mLines].forEach(m => s.add(new Mesh(g(), m))); s.add(new Points(g(), mTree)); R.setRenderTarget(main); R.compile(s, cam); } // so the first house doesn't hitch as it appears
  wake(); return api;
};
