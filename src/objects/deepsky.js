// Three worlds on the way home that the outward journey never saw: Hoag's Object, the Sombrero Galaxy and Omega Centauri.
// Each is drawn in its own frame (z along its axis), in units of its radius R from descent.js. The body may stand a little nearer than its nominal place (`shift`),
// so that the camera passes through it while it is still slow.
import { gl, Program, quad, blend, vao, fourfold, squares, target, mip, free, bindTarget } from '../gl.js';
import { COMMON, RECT_VS, FULL_VS, RAY, NOISE } from '../glsl.js';
import { bakeNoise } from '../noise.js';
import { stop, descend } from '../descent.js';
import { V, clamp, smooth, lerp, mvec, mT, DEG } from '../math.js';

const dir = (az, el) => [Math.sin(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG), Math.cos(az * DEG) * Math.cos(el * DEG)];
const rnd = k => () => (k = (k * 16807) % 2147483647) / 2147483647;
// where a body stands: its axis leans `inc` degrees from the line of sight at departure, toward `phi` (0 right, 90 up in the frame)
function stand(id, shift, inc, phi, x0 = [0, 1, 0]) {
  const s = stop(id), w = dir(s.az[1], s.el[1]), f = V.mul(w, -1), r = V.norm(V.cross(f, [0, 1, 0])), u = V.cross(r, f), q = V.add(V.mul(r, Math.cos(phi * DEG)), V.mul(u, Math.sin(phi * DEG)));
  const Z = V.add(V.mul(w, Math.cos(inc * DEG)), V.mul(q, Math.sin(inc * DEG))), X = V.norm(V.mad(q, Z, -V.dot(q, Z))), Y = V.cross(Z, X); return { off: V.mul(w, shift), X, Y, Z };
}
// camera and view in the body's own frame, turned by `a` about its axis
function local(f, o, st, a) {
  const c = Math.cos(a), s = Math.sin(a), rot = mT([...V.add(V.mul(st.X, c), V.mul(st.Y, s)), ...V.add(V.mul(st.Y, c), V.mul(st.X, -s)), ...st.Z]), cam = V.sub(o.cam, st.off), R = v => mvec(rot, v);
  return { rel: V.mul(cam, -1), dist: V.len(cam), cam: R(cam), R, u: { uRight: R(f.rayU.uRight), uUp: R(f.rayU.uUp), uFwd: R(f.fwd), uShift: f.rayU.uShift, uPix: f.pix, uCam: R(cam), uNoise: f.noise, uPx: f.px, uRes: [f.rw, f.rh] } };
}
// Light of a round or flattened swarm of stars along part of a ray, exactly: density (1 + r2/a2)^-3/2 for four core radii at once. g(t) runs from -1 far behind the closest point to 1 far beyond it.
const GLOW = `struct Swarm{vec4 A,k;float ql,b;};
Swarm swarm(vec3 ro,vec3 rd,float q,vec4 a,vec4 w){ro.z/=q;rd.z/=q;float l=length(rd);rd/=l;float b=dot(ro,rd);vec4 a2=a*a,A=a2+max(dot(ro,ro)-b*b,0.);return Swarm(A,w*a2/A*.5,l,b);}
vec4 glow(Swarm s,float t){float x=t*s.ql+s.b;return s.k*x/sqrt(s.A+x*x);}
vec4 glowEnd(Swarm s){return s.k;}
`;
const GRAIN = `vec3 grain(){vec2 p=gl_FragCoord.xy;return 1.+(vec3(ign(p),ign(p+vec2(47.,17.)),ign(p+vec2(13.,71.)))-.5)*vec3(.018,.018,.034);}      // the target holds six bits of a colour: spread the last one, or wide soft light shows steps
`;
const POLAR = `uniform sampler2D uMap;uniform vec2 uR;
vec4 mp(vec2 p,float w){float r=length(p),l=log2(max(w*float(textureSize(uMap,0).y)/(uR.y-uR.x),1.));return textureLod(uMap,vec2(atan(p.y,p.x)/6.2831853,(r-uR.x)/(uR.y-uR.x)),l);}
`;
// a map in polar coordinates, computed once: u runs round the axis, v outward
const bakeMap = (p, w, h, R, noise) => { const t = target(w, h, 'rgba8', { mips: true, wrap: 'repeat', wrapT: 'clamp' }); bindTarget(t); blend.off(); p.use({ uNoise: noise, uR: R }); quad(); mip(t); return t; };
function readMap(p, w, h, R, noise) { const t = target(w, h, 'rgba8'), px = new Uint8Array(w * h * 4); bindTarget(t); blend.off(); p.use({ uNoise: noise, uR: R }); quad(); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); free(t); return px; }

// ---------------------------------------------------------------- stars as light: a point far away, a soft cloud of its true size close by
const DOT_VS = COMMON + `layout(location=0) in vec4 aP;layout(location=1) in vec4 aC;uniform vec3 uRight,uUp,uFwd,uCam;uniform vec2 uShift;uniform float uPx,uPix,uK,uSize,uPow,uFlash,uTau;uniform vec2 uLane;out vec3 vC;
void main(){vec3 d=aP.xyz-uCam;float z=dot(d,uFwd);vec2 n=vec2(dot(d,uRight)/dot(uRight,uRight),dot(d,uUp)/dot(uUp,uUp))/z+uShift;gl_Position=z>1e-3?vec4(n,0,1):vec4(9,9,9,1);
 float r=aC.a*aC.a*uSize/length(d)/uPix,s=max(r,1.4*uPx);float I=aP.w*uK*pow(sat(r*r/(s*s)),uPow);
 float id=float(gl_VertexID),ph=uFlash*.42+hash11(id*.137+.7)*17.,ep=floor(ph),sn=step(.9996,hash12(vec2(id*.0731+3.,ep*1.31)))*exp(-fract(ph)*6.)*smoothstep(0.,.03,fract(ph))*step(.5,uFlash);     // a star that ends as a supernova, time running fast
 if(uTau>0.&&aP.z*uCam.z<0.){vec2 q=aP.xy+(uCam.xy-aP.xy)*(aP.z/(aP.z-uCam.z));float l=length(q);I*=exp(-uTau*smoothstep(uLane.x-.05,uLane.x+.02,l)*smoothstep(uLane.y+.01,uLane.y-.02,l));}                 // seen through the dust
 s=min(s+min(sqrt(max(I-1.,0.)),3.)*uPx,60.);s=max(s,sn*5.*uPx);gl_PointSize=s*2.;vC=aC.rgb*aC.rgb*min(I,7.)+vec3(.8,.9,1.)*sn*9.;}`;
const DOT_FS = `in vec3 vC;out vec4 o;void main(){vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);o=vec4(vC*max(exp(-r*4.5)-.011,0.),1.);}`;
class Dots {
  constructor(max) { this.a = new Float32Array(max * 4); this.c = new Uint8Array(max * 4); this.n = 0; }
  // position, surface light, colour (0..1), radius as a share of uSize
  put(x, y, z, L, col, r) { const i = this.n++ * 4; this.a[i] = x; this.a[i + 1] = y; this.a[i + 2] = z; this.a[i + 3] = L; for (let k = 0; k < 3; k++) this.c[i + k] = 255 * Math.sqrt(clamp(col[k])); this.c[i + 3] = Math.max(1, 255 * Math.sqrt(clamp(r))); }
  seal() { this.vao = vao([{ data: this.a.subarray(0, this.n * 4), attrs: [[0, 4, gl.FLOAT, false, 16, 0]] }, { data: this.c.subarray(0, this.n * 4), attrs: [[1, 4, gl.UNSIGNED_BYTE, true, 4, 0]] }]); this.a = this.c = null; return this; }
  draw(p, u, k = 1) { if (u.uK <= 0) return; blend.add(); p.use(u); gl.bindVertexArray(this.vao); gl.drawArrays(gl.POINTS, 0, Math.floor(this.n * k)); }
}

// ---------------------------------------------------------------- Hoag's Object
const HR = [.46, 1.26];
// r and g: two layers of star clouds drawn out along tightly wound spirals. b: the even light between them. a: threads of dust
const HOAG_MAP = COMMON + NOISE + `in vec2 vUv;out vec4 o;uniform vec2 uR;
vec4 sp(float th,float lr,float w,float A,float B,float sd){float ph=th+w*lr;return nzl(vec3(cos(ph)*A+lr*1.7+sd,sin(ph)*A+lr*.9+sd*.7,lr*B+sd*1.3),0.);}
void main(){float th=vUv.x*6.2831853,r=mix(uR.x,uR.y,vUv.y),lr=log(r);
 vec4 lo=sp(th,lr,3.,.16,.5,.21),md=sp(th,lr,5.,.42,1.5,.63),wp=sp(th,lr,2.,1.1,2.6,.17);float rr=r+(lo.r-.5)*.10+(md.r-.5)*.045+(wp.a-.5)*.022,l2=lr+(md.a-.5)*.09+(wp.r-.5)*.055;th+=(wp.g-.6)*.05;
 float in1=smoothstep(.570,.675,rr),out1=exp(-pow(max(rr-.665,0.)/.215,1.35));
 // bright arcs: one starts at the inner edge and winds outward, others branch off it
 float R1=exp(-sq((rr-.672-.022*sin(th+.6))/.026))*(.35+1.1*lo.a),R2=exp(-sq((rr-.755-.050*sin(th-2.1))/.030))*smoothstep(.42,.66,md.r),R3=exp(-sq((rr-.865-.060*sin(th+1.9))/.034))*smoothstep(.40,.62,lo.r)*.8,R4=exp(-sq((rr-.985-.05*sin(th-.4))/.030))*smoothstep(.46,.66,md.a)*.55;
 float P=in1*out1*(.42+R1*1.25)+(R2*.62+R3*.46+R4*.34)*in1;
 vec4 f1=sp(th,l2,6.,.95,2.4,.11),f2=sp(th,l2,5.,2.9,4.7,.47),f3=sp(th,l2,3.,9.7,11.3,.83),g1=sp(th,l2,6.4,1.1,2.7,.37),g2=sp(th,l2,5.,3.3,5.3,.91),g3=sp(th,l2,3.4,11.3,12.7,.29);
 // clouds within clouds: every scale multiplies the one above it, which leaves a few places very bright and most of the ring faint
 float a=exp((f1.r-.52)*6.0+(f2.a-.52)*5.6+(f3.g-.62)*5.4+(f3.r-.5)*2.4),b=exp((g1.a-.52)*6.0+(g2.r-.52)*5.6+(g3.g-.62)*5.4+(g3.a-.5)*2.4);
 float edge=smoothstep(uR.y,uR.y-.07,r)*smoothstep(uR.x,uR.x+.03,r);a=P*a*.30;b=P*b*.30;a/=1.+a*.55;b/=1.+b*.55;
 float d=smoothstep(.48,.80,sp(th,l2,6.2,.9,5.1,.55).b*.55+f3.b*.20+g2.b*.25)*in1*smoothstep(1.10,.72,rr)*smoothstep(.38,.60,md.r+(lo.a-.5)*.5);
 o=vec4(sqrt(vec2(a,b)*.8),sqrt(P*(.35+1.1*md.r*md.r*2.)*.5),d)*vec4(vec3(sqrt(edge)),edge);}`;
const HOAG = COMMON + RAY + NOISE + POLAR + GLOW + GRAIN + `out vec4 o;uniform float uK,uGrain,uRush;uniform int uN;uniform vec3 uMark,uMarkX;                             // uRush: as we tear through the ring its clouds smear, as they would on film; sharp ones would flicker
void main(){vec3 rd=ray(),ro=uCam,T=vec3(1.),c=vec3(0.);float s=rd.z>0.?1.:-1.,az=max(abs(rd.z),.045);
 const vec3 BLUE=vec3(.50,.70,1.),PALE=vec3(.94,.95,1.);
 // the even light of the ring, through its thickness
 {float t0=(-s*.075-ro.z)/(s*az),t1=(s*.075-ro.z)/(s*az);float A=dot(rd.xy,rd.xy),B=dot(ro.xy,rd.xy),C=dot(ro.xy,ro.xy)-uR.y*uR.y,q=B*B-A*C;if(q>0.){q=sqrt(q);t0=max(max(t0,(-B-q)/A),0.);t1=min(t1,(-B+q)/A);
  if(t1>t0){float dt=(t1-t0)/float(uN),t=t0+dt*(.42+.16*ign(gl_FragCoord.xy));for(int i=0;i<uN;i++,t+=dt){vec3 p=ro+rd*t;float r=length(p.xy);if(r<uR.x)continue;vec4 m=mp(p.xy,.010+uPix*t);gW=max(uPix*t,.004);vec4 n=nzl(p*3.1,3.1);
   float d=m.b*m.b*2.*exp(-sq((p.z-(n.r-.5)*.07)/.024))*(.25+1.5*n.a*n.a*2.);c+=mix(vec3(.66,.77,1.),vec3(.32,.54,1.),smoothstep(.62,.84,r))*d*dt*6.5;}}}}
 // the clouds themselves, sharp, each layer at its own uneven height
 float gz=smoothstep(.03,.16,abs(rd.z));
 for(int i=0;i<3;i++){float z0=s*float(i-1)*.020,t=(z0-ro.z)/(s*az);if(t<=0.)continue;vec2 p=ro.xy+rd.xy*t;float r=length(p);if(r<uR.x-.06||r>uR.y+.06)continue;
  gW=uPix*t;t+=(.055*(nzl(vec3(p*.8,.13+z0*9.),.8).r-.5)+.020*(nzl(vec3(p*2.7,.53+z0*9.),2.7).a-.5)*smoothstep(.25,.8,az))*smoothstep(.04,.62,az)/(s*az);if(t<=0.)continue;p=ro.xy+rd.xy*t;r=length(p);float w=uPix*t*pow(az,-.85)+.012*uRush;gW=w;
  vec4 m=mp(p,w),n=nzl(vec3(mat2(.8,.6,-.6,.8)*p*6.3,.3+z0*11.),6.3),n2=nzl(vec3(mat2(.39,.92,-.92,.39)*p*19.+n.ra*.55,.7+z0*17.+n.b*.3),19.);float fine=smoothstep(.0045,.0012,w),path=min(1./az,2.6)*gz;
  if(i==1){T*=exp(-m.a*(.25+1.5*n2.b*n2.b*1.7)*path*vec3(.42,.72,1.12)*.95);continue;}
  float e=z0>0.?m.r:m.g;e*=e*1.25;e*=mix(1.,exp((n2.g-.62)*3.4+(n2.r-.5)*3.6+(n.r-.5)*1.8),(.35+.55*fine)*(1.-.8*uRush))*mix(.85,1.,smoothstep(.0004,.0030,w));       // close by, more of the light belongs to single stars
  float hot=smoothstep(.12,.75,e);vec3 col=mix(mix(vec3(.60,.74,1.),vec3(.28,.50,1.),smoothstep(.63,.86,r)),PALE,hot*.6);
  c+=T*col*e*path*1.55;}
 // the core: old stars, a ball of them
 Swarm S=swarm(ro,rd,.94,vec4(.0075,.026,.062,.16),vec4(2.8,1.35,.42,.034));vec4 g=glowEnd(S)-glow(S,0.);c+=vec3(1.,.90,.72)*g.x+vec3(1.,.77,.48)*g.y+vec3(1.,.70,.38)*g.z+vec3(1.,.66,.40)*g.w;
 {vec3 pc=ro-rd*dot(ro,rd);c*=smoothstep(1.34,1.10,length(pc))*.999+.001*0.;}
 // far behind, seen through the gap: another ring galaxy, reddened by distance
 {float z=dot(rd,uMark);if(z>.9){vec3 y=cross(uMark,uMarkX);vec2 q=vec2(dot(rd,uMarkX),dot(rd,y)*1.35)/z/.0120;float l=length(q);c+=(vec3(1.,.50,.26)*exp(-sq((l-.74)/.20))*.34*(.7+.5*nzl(vec3(q*.35,.2),0.).r)+vec3(1.,.62,.34)*exp(-l*l*9.)*.75)*smoothstep(1.6,1.2,l)*uGrain;}}
 float lum=dot(c,vec3(.3,.5,.2));c/=1.+.16*lum;
 o=vec4(c*grain()*uK,mix(1.,dot(T,vec3(.333))*(1.-.75*sat(lum*1.3)),uK));}`;

// ---------------------------------------------------------------- the Sombrero Galaxy
const SR = [.10, 1.0], SH = .034;
// r: dust, seen from above. g: how much of the light from the centre reaches it past the dust further in. b: stars of the disc. a: how high the dust stands here
const SOM_MAP = COMMON + NOISE + `in vec2 vUv;out vec4 o;uniform vec2 uR;
vec4 sp(float th,float lr,float w,float A,float B,float sd){float ph=th+w*lr;return nzl(vec3(cos(ph)*A+lr*1.7+sd,sin(ph)*A+lr*.9+sd*.7,lr*B+sd*1.3),0.);}
float dust(float th,float r,out vec4 md){float lr=log(r);vec4 lo=sp(th,lr,1.,.20,.5,.41);md=sp(th,lr,2.,.80,2.4,.23);float rr=r+(lo.r-.5)*.030+(md.r-.5)*.020,l2=lr+(md.a-.5)*.045;
 vec4 a=sp(th,l2,3.,1.7,5.3,.11),b=sp(th,l2,3.,4.9,12.1,.57),c=sp(th,l2,2.,12.7,29.,.31);
 float ring=smoothstep(.50,.60,rr)*smoothstep(.772,.752,rr),L=ring*.55+exp(-sq((rr-.728)/.020))*2.2+exp(-sq((rr-.668)/.021))*1.15+exp(-sq((rr-.606)/.016))*.62+exp(-sq((rr-.545)/.010))*.34*smoothstep(.40,.6,lo.a);
 L*=smoothstep(.768,.750,rr);L+=(exp(-sq((rr-.462)/.0050))*.20+exp(-sq((rr-.395)/.0042))*.15+exp(-sq((rr-.318)/.0038))*.10+exp(-sq((rr-.24)/.0036))*.06)*smoothstep(.40,.62,md.g*.5+lo.r*.5);
 return L*exp((a.r-.52)*3.6+(b.a-.52)*4.6+(b.b-.47)*2.0+(c.g-.62)*4.4);}
void main(){float th=vUv.x*6.2831853,r=mix(uR.x,uR.y,vUv.y);vec4 md,m2;float d=dust(th,r,md),sh=0.;for(int i=1;i<9;i++)sh+=dust(th,r-.0034*float(i)*(1.+.12*float(i)),m2)*exp(-float(i)*.16);
 float lr=log(r);vec4 h=sp(th,lr,2.,2.2,3.7,.77),h2=sp(th,lr,2.,7.1,13.,.19);
 float st=exp(-r*6.6)*1.30+.035*smoothstep(.62,.2,r)+.050*exp(-sq((r-.72)/.09))+.022*smoothstep(1.,.75,r);st*=.80+.4*md.a;st*=smoothstep(uR.y,.84,r);
 o=vec4(d/(1.+d),exp(-sh*.42),st,sat(.5+(h.r-.5)*1.1+(h2.a-.5)*.9));}`;
const SOM = COMMON + RAY + NOISE + POLAR + GLOW + GRAIN + `out vec4 o;uniform float uK;uniform int uN;
float mid(vec4 m,vec2 p){return (m.a-.5)*.013+.008*sin(atan(p.y,p.x)*2.+.8)*smoothstep(.50,.78,length(p));}                    // the ring is a little warped
float thick(float z){const float h=.0060;return sign(z)*h*(1.-exp(-abs(z)/h));}                                             // light of the thin disc up to height z
void main(){vec3 rd=ray(),ro=uCam,T=vec3(1.),c=vec3(0.);float H=${SH};
 Swarm S=swarm(ro,rd,.74,vec4(.0050,.026,.085,.27),vec4(7.,3.0,.95,.062)*mix(vec4(1.,.8,.55,.42),vec4(1.),smoothstep(.25,1.3,length(uCam))));mat4x3 G=mat4x3(1.,.92,.76,1.,.84,.60,1.,.76,.47,1.,.72,.46);vec4 g0=glow(S,0.),g1;
 float rz=abs(rd.z)<2e-4?(rd.z<0.?-2e-4:2e-4):rd.z,za=(-H-ro.z)/rz,zb=(H-ro.z)/rz,A=dot(rd.xy,rd.xy),B=dot(ro.xy,rd.xy),q=B*B-A*(dot(ro.xy,ro.xy)-uR.y*uR.y);
 if(q>0.){q=sqrt(q);float t0=max(max(min(za,zb),(-B-q)/A),0.),t1=min(max(za,zb),(-B+q)/A);
  if(t1>t0){float tc=clamp(-ro.z/rz,t0,t1);vec4 m=vec4(0.);for(int k=0;k<2;k++){vec2 p=ro.xy+rd.xy*tc;m=mp(p,max(uPix*tc,.006));tc=clamp((mid(m,p)-ro.z)/rz,t0,t1);}
   float rng=.0135/abs(rz),ta=max(tc-rng,t0),tb=min(tc+rng,t1),n=float(uN),dt=(tb-ta)/n,j=.2+.6*ign(gl_FragCoord.xy),tp=t0;
   for(int i=-1;i<=uN;i++){                                                             // one step up to the dust, many through it, one beyond
    bool out1=i<0||i==uN;float te=i<0?ta:i==uN?t1:ta+dt*float(i+1),t=out1?mix(tp,te,i<0?.75:.25):ta+dt*(float(i)+j);if(te<=tp)continue;
    vec3 p=ro+rd*t;float r=length(p.xy),w=uPix*t;g1=glow(S,te);c+=T*(G*(g1-g0));g0=g1;float z1=ro.z+rz*tp,z2=ro.z+rz*te;tp=te;if(r<uR.x*.9)continue;
    m=mp(p.xy,out1?.01:max(w*1.2,dt*.65));gW=max(w,dt*.32);
    c+=T*mix(vec3(1.,.83,.61),vec3(.74,.85,1.),smoothstep(.70,.84,r))*m.b*abs(thick(z2)-thick(z1))/abs(rz)*(.55+.45*smoothstep(.0,.25,abs(rz)))*7.5;
    if(out1)continue;float d=m.r/(1.004-m.r);if(d<.004)continue;
    float puff=.0026+.0046*m.a*m.a*1.6,z=p.z-mid(m,p.xy);if(abs(z)>puff*2.6)continue;vec4 n1=nzl(vec3(p.xy*13.,p.z*30.)+.21,20.);float k=(n1.r-.5)*3.2+(n1.g-.62)*2.4;
    if(gW<.003){vec4 n2=nzl(vec3(p.xy*57.,p.z*110.)+n1.rab*.5,75.);k+=((n2.r-.5)*3.+(n2.g-.62)*3.6)*smoothstep(.003,.0010,gW);}
    float tau=d*exp(k)*exp(-sq(z/puff))/puff*dt*2.5;vec3 e=exp(-tau*vec3(.60,.86,1.16));
    float up=smoothstep(.1,1.5,z*sign(ro.z)/puff),face=smoothstep(-.55,.65,dot(rd.xy,p.xy)/r),lit=max(m.g*m.g*(.30+.70*face),up*(.04+.20*face)*(.25+.75*m.g)),J=.165/(.20+r*r);c+=T*(1.-e)*mix(vec3(.60,.27,.11),vec3(1.,.69,.39),sqrt(lit)*.85)*J*(.022+1.05*lit);T*=e;                                          // dark where we look toward the light, bright where it falls on the side we see
    if(T.x<.004)break;}}}
 c+=T*(G*(glowEnd(S)-g0));
 c*=smoothstep(2.1,.8,length(ro+rd*max(-dot(ro,rd),0.)));
 float lum=dot(c,vec3(.3,.5,.2));c/=1.+.20*lum;
 o=vec4(c*grain()*uK,mix(1.,dot(T,vec3(.333))*(1.-.7*sat(lum*1.6)),uK));}`;

// ---------------------------------------------------------------- Omega Centauri, drawn star by star
// A share of the ten million: positions from the King profile, light and colour from the real mix. Every one moves on its own orbit about the centre.
const RC = .137, RT = 2.8;
const ORB = `uniform float uSpin;
vec3 orbit(vec3 p,float id){float r=length(p);vec3 ax=cross(p,hash33(vec3(id*.0137,id*.0071,3.7))-.5);float l=length(ax);if(l<1e-6)return p;ax/=l;float a=uSpin*(.6+.8*hash11(id*.317))/(r+.10);return p*cos(a)+cross(ax,p)*sin(a);}
float pulse(float id){float h=hash11(id*.731+.3),x=fract(uSpin*34.*(.7+.6*h)+h*7.);return .45+2.4*exp(-x*3.6)*smoothstep(0.,.10,x);}      // RR Lyrae stars: up in an hour, down in ten
`;
const FLUX = `uniform float uK,uPow,uCap;float bright(float L,float q){return pow(L/(q+2e-6),uPow)*uK;}`;
const STAR_VS = COMMON + ORB + FLUX + `layout(location=0) in vec4 aP;layout(location=1) in vec4 aC;uniform vec3 uRight,uUp,uFwd,uCam;uniform vec2 uShift;uniform float uPx,uBase;out vec3 vC;
void main(){float id=float(gl_VertexID);vec3 d=orbit(aP.xyz,id)-uCam;float z=dot(d,uFwd);vec2 n=vec2(dot(d,uRight)/dot(uRight,uRight),dot(d,uUp)/dot(uUp,uUp))/z+uShift;gl_Position=z>1e-4?vec4(n,0,1):vec4(9,9,9,1);
 float I=bright(aP.w,dot(d,d));if(aC.a>.5)I*=pulse(id);float s=1.35+min(sqrt(I)*.62,6.);gl_PointSize=s*2.*uPx;vC=aC.rgb*aC.rgb*min(I,uCap);if(I<.004)gl_Position=vec4(9,9,9,1);}`;
// the faint ones, a hundred times as many, show only close by: a box of them is carried along with the camera, each fixed in space, as dense as the cluster is here
const NEAR_VS = COMMON + FLUX + `layout(location=0) in vec4 aP;layout(location=1) in vec4 aC;uniform vec3 uRight,uUp,uFwd,uCam;uniform vec2 uShift;uniform float uPx,uBox;out vec3 vC;
void main(){vec3 d=(fract(aP.xyz-uCam/uBox+.5)-.5)*uBox;float r=length(uCam+d),l=length(d),z=dot(d,uFwd);vec2 n=vec2(dot(d,uRight)/dot(uRight,uRight),dot(d,uUp)/dot(uUp,uUp))/z+uShift;
 float w=smoothstep(.5,.30,l/uBox)*smoothstep(aC.a-.04,aC.a+.02,pow(1.+r*r/${(RC * RC).toFixed(6)},-1.5));float I=bright(aP.w,l*l)*w;gl_Position=z>1e-4&&I>.004?vec4(n,0,1):vec4(9,9,9,1);float s=1.35+min(sqrt(I)*.62,5.);gl_PointSize=s*2.*uPx;vC=aC.rgb*aC.rgb*min(I,uCap);}`;
// the bright ones: with the glare of a lens, drawn as quads so that they leave the frame without vanishing at its edge
const SUN_VS = COMMON + ORB + FLUX + `layout(location=0) in vec4 aP;layout(location=1) in vec4 aC;uniform vec3 uRight,uUp,uFwd,uCam;uniform vec2 uShift,uRes;uniform float uPx;out vec3 vC;out vec2 vP;out float vS;
void main(){float id=float(gl_VertexID>>2);vec3 d=orbit(aP.xyz,id)-uCam;float z=dot(d,uFwd);vec2 n=vec2(dot(d,uRight)/dot(uRight,uRight),dot(d,uUp)/dot(uUp,uUp))/z+uShift;vP=vec2(gl_VertexID&1,(gl_VertexID>>1)&1)*2.-1.;
 float I=bright(aP.w,dot(d,d));if(aC.a>.5)I*=pulse(id);float s=(4.+min(sqrt(I)*7.,120.))*uPx;vec2 e=s*2./uRes;bool cull=z<1e-4||abs(n.x)>1.+e.x||abs(n.y)>1.+e.y;gl_Position=cull?vec4(9,9,9,1):vec4(n+vP*e,0,1);vS=s/uPx;vC=aC.rgb*aC.rgb*min(I,uCap*2.2);}`;
const SUN_FS = `in vec3 vC;in vec2 vP;in float vS;out vec4 o;void main(){float r=length(vP);if(r>1.)discard;float e=(1.-r)*(1.-r),x=r*vS;
 float c=exp(-x*x*.52)*1.2+e*.30/(1.+x*x*.55)+e*e*.020;vec2 a=abs(vP)*vS;float sp=(exp(-a.x*1.5)*exp(-a.y*4.5/vS)+exp(-a.y*1.5)*exp(-a.x*4.5/vS))*e*.09*smoothstep(14.,50.,vS);
 o=vec4(mix(vC,vec3(dot(vC,vec3(.3,.5,.2))),exp(-x*x*.22)*.68)*(c+sp),1.);}`;
const BALL = COMMON + RAY + NOISE + GLOW + GRAIN + `out vec4 o;uniform float uK;
void main(){vec3 rd=ray();Swarm S=swarm(uCam,rd,.92,vec4(.05,.137,.30,.62),vec4(.30,.62,.22,.050));vec4 g=glowEnd(S)-glow(S,0.);float q=length(uCam-rd*dot(uCam,rd));
 vec3 c=vec3(1.,.84,.54)*(g.x+g.y)+vec3(1.,.77,.46)*g.z+vec3(1.,.74,.48)*g.w;o=vec4(c*grain()*uK*smoothstep(1.9,.7,q),1.);}`;

export class DeepSky {
  constructor(star) {
    this.star = star;
    this.hoagMap = new Program('hoag-map', FULL_VS, HOAG_MAP); this.hoagP = new Program('hoag', RECT_VS, HOAG); this.dot = new Program('deep-dots', DOT_VS, DOT_FS);
    this.somMap = new Program('sombrero-map', FULL_VS, SOM_MAP); this.somP = new Program('sombrero', RECT_VS, SOM); this.ball = new Program('omega-ball', RECT_VS, BALL); this.sp = new Program('omega-stars', STAR_VS, DOT_FS); this.np = new Program('omega-near', NEAR_VS, DOT_FS); this.bp = new Program('omega-suns', SUN_VS, SUN_FS);
    this.st = { hoag: stand('hoag', .46, 44, 198), omega: stand('omega', .42, 14, 60), sombrero: stand('sombrero', 1.6, 84, 98) };
    this.hoag = { draw: (f, o, s) => this.drawHoag(f, o, s) }; this.sombrero = { draw: (f, o, s) => this.drawSombrero(f, o, s) }; this.omega = { draw: (f, o, s) => this.drawOmega(f, o, s) };
  }
  async init(pace) {
    const noise = bakeNoise(128); await pace();
    this.ring = bakeMap(this.hoagMap, 4096, 768, HR, noise); await pace(); const px = readMap(this.hoagMap, 1024, 192, HR, noise); await pace(); this.initHoag(px); await pace(); this.lane = bakeMap(this.somMap, 4096, 1024, SR, noise); await pace(); this.initSombrero(); await pace(); await this.initOmega(pace); free(noise); Program.cur = null;
  }
  initHoag(px) {
    const R = rnd(77), g = () => Math.sqrt(-2 * Math.log(R() + 1e-9)) * Math.cos(6.2832 * R()), N = 120000, M = 26000, D = this.hoagDots = new Dots(N + M + 2400);
    const ring = (N, big) => { for (let i = 0, k = 0; i < N && k < N * 60; k++) {
      const u = R(), v = R(), r = lerp(HR[0], HR[1], v), o = ((v * 192 | 0) * 1024 + (u * 1024 | 0)) * 4, up = R() < .5, e = (px[o + (up ? 0 : 1)] / 255) ** 2 * (big ? .7 : 1) + (px[o + 2] / 255) ** 2 * .12; if (R() > (big ? e * e * 2 : e) * r * 1.6) continue;
      const h = R(), z = (up ? .014 : -.014) + g() * (big ? .010 : .017), a = u * 6.283185; i++;
      const col = h < .12 && !big ? [1, .74, .46] : h > .965 ? [1, .36, .48] : [lerp(.34, .74, R()), lerp(.58, .86, R()), 1];
      D.put(r * Math.cos(a), r * Math.sin(a), z, big ? .45 + 2.2 * R() ** 4 : .30 + 2.6 * R() ** 9, col, big ? .08 + .34 * R() ** 3 : .022 + .16 * R() ** 7);
    } };
    ring(2400, true);
    for (let i = 0; i < M; i++) { // old stars and globular clusters round the core, thinning out into the gap
      const x = R() ** 1.7 * 34, r = .016 * (Math.sqrt(1 + x) - 1) * 4.2 + .004, u = 2 * R() - 1, h = 6.2832 * R(), s = Math.sqrt(1 - u * u); D.put(r * s * Math.cos(h), r * s * Math.sin(h), r * u * .94, .35 + 1.6 * R() ** 5, R() < .2 ? [1, .60, .32] : [1, .82, .58], .010 + .035 * R() ** 4);
    }
    ring(N, false);
    D.seal(); this.hoagMark = V.norm(V.add(V.mul(dir(stop('hoag').az[1], stop('hoag').el[1]), -1), [0, 0, 0]));
  }
  drawHoag(f, o, s) {
    const L = local(f, o, this.st.hoag, .030 * (s.d - 17)), px = 1 / L.dist / f.pix, K = smooth(2, 9, px);
    if (px < 9) this.star.glare(f, L.rel, { col: [.86, .90, 1], k: .9 * (1 - K) * Math.min(1, px / 3), size: .055, core: 900, halo: .25 }); if (K <= 0) return;
    const r = f.rect(L.rel, 1.36); if (r) { const m = L.R(V.norm(V.add(this.hoagMark, V.add(V.mul(this.st.hoag.X, .030), V.mul(this.st.hoag.Y, -.022))))), x = V.norm(V.cross(m, [.3, .8, .2]));
      blend.trans(); this.hoagP.use({ ...L.u, uRect: r, uMap: this.ring, uR: HR, uK: K, uN: f.q.neb >> 1, uGrain: smooth(60, 260, px) * (1 - smooth(18.2, 19.2, s.d)), uMark: m, uMarkX: x, uRush: smooth(15.9, 17.1, s.d) }); quad(); }
    this.hoagDots.draw(this.dot, { ...L.u, uK: K * smooth(20, 200, px), uSize: .0125, uPow: .62, uFlash: s.d * 1.0, uTau: 0, uLane: [0, 0] }, f.q.gpts);
  }
  initSombrero() {
    const R = rnd(909), N = 70000, D = this.somDots = new Dots(N + 3200), shell = (r, q) => { const u = 2 * R() - 1, h = 6.2832 * R(), s = Math.sqrt(1 - u * u); return [r * s * Math.cos(h), r * s * Math.sin(h), r * u * q]; };
    for (let i = 0; i < 3200; i++) { const r = .085 * Math.pow(R() + .004, -.60); if (r > 1.9 || r < .13) continue; D.put(...shell(r, .88), .9 + 5 * R() ** 5, R() < .36 ? [.80, .88, 1] : [1, .78, .50], .040 + .05 * R() ** 2); }       // globular clusters, one after another out into the dark
    for (let i = 0; i < N; i++) {
      if (i % 3) { const r = .17 + .24 * -Math.log(1 - R() * .985), h = 6.2832 * R(); if (r > .95) continue; const blue = r > .70 && R() < .6; D.put(r * Math.cos(h), r * Math.sin(h), (R() - .5) * (R() - .5) * .05, .16 + 1.3 * R() ** 9, blue ? [.62, .80, 1] : [1, .78, .52], .014 + .05 * R() ** 6); }        // of the disc
      else { const r = .16 + .32 * Math.sinh(R() * 2.2); if (r > 1.5) continue; D.put(...shell(r, .76), .20 + 1.5 * R() ** 8, R() < .2 ? [1, .55, .28] : [1, .80, .55], .014 + .05 * R() ** 6); } }                                                                    // of the bulge and the halo
    D.seal();
  }
  drawSombrero(f, o, s) {
    const L = local(f, o, this.st.sombrero, .035 * (s.d - 24)), px = 1 / L.dist / f.pix, K = smooth(2, 9, px);
    if (px < 9) this.star.glare(f, L.rel, { col: [1, .84, .62], k: 1.1 * (1 - K) * Math.min(1, px / 3), size: .055, core: 900, halo: .3 }); if (K <= 0) return;
    const r = f.rect(L.rel, 2.1); if (r) { blend.trans(); this.somP.use({ ...L.u, uRect: r, uMap: this.lane, uR: SR, uK: K, uN: Math.min(f.q.neb + 2, 18) }); quad(); }
    this.somDots.draw(this.dot, { ...L.u, uK: K * smooth(20, 200, px), uSize: .0125, uPow: .62, uFlash: 0, uTau: 3.2, uLane: [.50, .76] }, f.q.gpts);
  }
  async initOmega(pace) {
    const R = rnd(4111), X = 1.32 / RC, M = x => Math.asinh(x) - x / Math.sqrt(1 + x * x), T = new Float32Array(2049), N = this.oN = 300000, B = this.oB = 5200;
    for (let i = 0, x = 0; i <= 2048; i++) { const m = M(X) * i / 2048; while (M(x) < m) x += .002; T[i] = x; }
    const L = new Float32Array(N), c = new Uint8Array(N * 4), a = new Float32Array(N * 4), idx = new Uint32Array(N), P = new Float32Array(N * 4), C = new Uint8Array(N * 4), bb = t => { const q = t / 1000, r = q < 6.6 ? 1 : 1.2929 * Math.max(q * 10 - 60, 1e-3) ** -.1332, g = q < 6.6 ? .39008 * Math.log(q * 10) - .63184 : 1.12989 * Math.max(q * 10 - 60, 1e-3) ** -.07551, b = q >= 6.6 ? 1 : .54321 * Math.log(q * 10 - 10) - 1.19625; return [r, g, b].map(v => clamp(v) ** 2.2); };
    for (let i = 0; i < N; i++) {
      let r, k; do { k = R() * 2048; r = lerp(T[k | 0], T[(k | 0) + 1], k % 1) * RC; } while (R() < smooth(.55, 1.32, r)); const u = 2 * R() - 1, h = 6.2832 * R(), s = Math.sqrt(1 - u * u);
      const q = R(); let l, t, sat = 1.1, f = 0;                                       // the real mix, as counted by Hubble: stars like the Sun, red giants by the thousand, hot blue ones on the horizontal branch
      if (q < .80) { l = .35 + 3.2 * R() ** 2.4; t = 5000 + 900 * R(); sat = 1.25; } else if (q < .972) { const v = Math.min(1, -Math.log(1 - R()) / 6.6); l = 3.4 * Math.pow(10, 2.75 * v); t = 5350 - 1700 * v ** .8; sat = .95 + .95 * v; } else if (q < .990) { l = 30 + 26 * R(); t = 7400 + 9000 * R(); sat = 1.05; } else { l = 6 + 8 * R(); t = 7600 + 2500 * R(); sat = 1.1; }
      if (q > .965 && R() < .045) { f = 255; t = 7000; }
      const w = bb(t), m = Math.max(...w), j = i * 4; a[j] = r * s * Math.cos(h); a[j + 1] = r * s * Math.sin(h); a[j + 2] = r * u * .92; a[j + 3] = l; for (let e = 0; e < 3; e++) c[j + e] = 255 * Math.sqrt(Math.min(1, (w[e] / m) ** sat * (e === 1 && t < 6000 ? 1.09 : 1))); c[j + 3] = f; L[i] = -l; idx[i] = i; if (i % 40000 === 0) await pace();
    }
    // the brightest come first; the rest stay in random order, so that a lighter setting can stop early
    const cut = L.slice().sort()[B]; let p = 0, q = B; for (let i = 0; i < N; i++) { const j = (L[i] < cut && p < B ? p++ : q < N ? q++ : p++) * 4; for (let e = 0; e < 4; e++) { P[j + e] = a[i * 4 + e]; C[j + e] = c[i * 4 + e]; } } await pace();
    this.oStars = vao([{ data: P.subarray(B * 4), attrs: [[0, 4, gl.FLOAT, false, 16, 0]] }, { data: C.subarray(B * 4), attrs: [[1, 4, gl.UNSIGNED_BYTE, true, 4, 0]] }]);
    const near = this.oM = 60000, nP = new Float32Array(near * 4), nC = new Uint8Array(near * 4); for (let i = 0; i < near; i++) { const w = bb(3500 + 2500 * R() ** .7), m = Math.max(...w); for (let e = 0; e < 3; e++) { nP[i * 4 + e] = R(); nC[i * 4 + e] = 255 * Math.sqrt(w[e] / m); } nP[i * 4 + 3] = .03 + .5 * R() ** 4; nC[i * 4 + 3] = 255 * R(); }
    this.oNear = vao([{ data: nP, attrs: [[0, 4, gl.FLOAT, false, 16, 0]] }, { data: nC, attrs: [[1, 4, gl.UNSIGNED_BYTE, true, 4, 0]] }]);
    // a few suns stand right beside the way
    const st = this.st.omega, id = 'omega', S = stop(id), at = d => { const c = descend(d); return V.sub(V.mul(c.at === id ? c.off : V.sub(c.pos, S.pos), 1 / S.R), st.off); };
    this.oWay = []; for (let i = 0; i < 18; i++) { const d = 33.9 + i * .165 + .06 * R(), p = at(d), q = V.norm(V.sub(at(d + .02), p)), a = i * 2.4 + R(), e = V.norm(V.cross(q, [0, 1, 0])), g = V.cross(e, q), h = R(), col = h < .40 ? [1, .56, .26] : h < .58 ? [.70, .82, 1] : [1, .86, .62]; this.oWay.push({ p: V.add(p, V.mul(V.add(V.mul(e, Math.cos(a)), V.mul(g, Math.sin(a))), .0045 + .010 * R())), col, L: h < .40 ? 2.2 : 1 }); }
    this.oSuns = vao([{ data: fourfold(P.subarray(0, B * 4), 4), attrs: [[0, 4, gl.FLOAT, false, 16, 0]] }, { data: fourfold(C.subarray(0, B * 4), 1), attrs: [[1, 4, gl.UNSIGNED_BYTE, true, 4, 0]] }]);
  }
  drawOmega(f, o, s) {
    const L = local(f, o, this.st.omega, 0), px = 1 / L.dist / f.pix, near = smooth(6, 40, px);
    if (px < 40) this.star.glare(f, L.rel, { col: [1, .88, .66], k: 1.1 * (1 - near) * Math.min(1, px / 4), size: .05, core: 700, halo: .3 }); if (near <= 0) return;
    const r = f.rect(L.rel, 1.9); if (r) { blend.add(); this.ball.use({ ...L.u, uRect: r, uK: near * lerp(.46, .070, smooth(1.5, .25, L.dist)) }); quad(); }
    const u = { ...L.u, uK: near * .030 * Math.max(L.dist, .40) ** .85, uPow: .76, uCap: 5, uSpin: .055 * (s.d - 34) };
    blend.add(); this.sp.use(u); gl.bindVertexArray(this.oStars); gl.drawArrays(gl.POINTS, 0, Math.floor((this.oN - this.oB) * f.q.gpts));
    if (L.dist < 1) { this.np.use({ ...u, uBox: .17 }); gl.bindVertexArray(this.oNear); gl.drawArrays(gl.POINTS, 0, Math.floor(this.oM * f.q.gpts)); }
    this.bp.use(u); squares(this.oSuns, this.oB);
    const cam = V.sub(o.cam, this.st.omega.off); for (const w of this.oWay) { const d = V.sub(w.p, cam), l = V.len(d); if (l > .30) continue; const b = smooth(.30, .12, l) * w.L; this.star.glare(f, d, { col: w.col, k: b * Math.min(9, .00042 / (l * l) + .25), size: Math.min(.29, .02 + .0022 / l), core: 900, halo: .7, spike: .35 }); }
  }
}
