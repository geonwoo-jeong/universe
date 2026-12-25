// The collision of the Milky Way and Andromeda. Each disc is a sheet of 88 x 256 simulated tracers (tools/merger.py) that carries the real map of its galaxy:
// where the sheet holds together it is drawn as such, stretched and folded by the tides with all its detail; where the orbits have mixed, its light goes over
// to soft clouds, dust and single stars that ride on the same tracers. Everything follows from the journey's clock, so it runs backwards as well as forwards.
import { gl, Program, caps, quad, blend, vao, squares, grab, tex2D, mip } from '../gl.js';
import { COMMON, RECT_VS, FULL_VS as FULL, RAY, NOISE } from '../glsl.js';
import { V, clamp, smooth, lerp, mT, mvec } from '../math.js';
import { om as OM, nuclei, core, turned, wind, place, KPC, FALL, PASS, MERGE } from '../encounter.js';
const FLOW = 1.5, ZERO6 = [0, 0, 0, 0, 0, 0];
const TAKE = [393.2, 394.8];                                                     // here the sheets take over from the undisturbed discs of galaxy.js
// ---- where every tracer is now. Tracks are stored in cylinder coordinates around the parent nucleus, so that few keys are enough even for tight orbits
const AFS = `precision highp isampler2DArray;uniform isampler2DArray uKeys;uniform sampler2D uRing;uniform float uX,uQ,uStep,uShear,uRate;uniform int uK,uNR;uniform vec2 uRigid;uniform vec3 uNuc[2],uNucV[2];uniform mat3 uAx[2];
layout(location=0) out vec4 oP;layout(location=1) out vec4 oV;
ivec3 key(ivec2 c,int k){return texelFetch(uKeys,ivec3(c,clamp(k,0,uK-1)),0).xyz;}
float wrap(int d){return float(((d+32768)&65535)-32768);}
void main(){ivec2 c=ivec2(gl_FragCoord.xy);int g=c.y>=uNR?1:0;float x=max(uX,0.);int i=min(int(x),uK-2);float f=x-float(i);
 ivec3 a=key(c,i-1),b=key(c,i),d=key(c,i+1),e=key(c,i+2);float A=3.14159265/32768.;vec3 s=vec3(uQ,A,uQ);float y=wrap(d.y-b.y);
 vec3 p0=vec3(a.x,-wrap(b.y-a.y),a.z)*s,p1=vec3(b.x,0,b.z)*s,p2=vec3(d.x,y,d.z)*s,p3=vec3(e.x,y+wrap(e.y-d.y),e.z)*s;
 vec3 k1=p2-p0,k2=2.*p0-5.*p1+4.*p2-p3,k3=3.*(p1-p2)+p3-p0,P=p1+.5*f*(k1+f*(k2+f*k3)),W=.5*(k1+f*(2.*k2+f*3.*k3))/uStep;P.y+=float(b.y)*A;P.x=max(P.x,0.);
 float om=texelFetch(uRing,ivec2(c.y,0),0).g;if(uX<0.){P=vec3(p1.x,P.y+(g==0?uRigid.x:uRigid.y)+om*uShear,p1.z);W=vec3(0.,-om*uRate,0.);}
 float C=cos(P.y),S=sin(P.y);mat3 M=g==0?uAx[0]:uAx[1];oP=vec4(M*vec3(P.x*C,P.x*S,P.z)+(g==0?uNuc[0]:uNuc[1]),P.x);oV=vec4(M*vec3(W.x*C-P.x*W.y*S,W.x*S+P.x*W.y*C,W.z)+(g==0?uNucV[0]:uNucV[1]),0.);}`;
// ---- how the sheet lies there: its normal, how much denser than at the start, how strongly sheared, and whether neighbours still belong together
const BFS = `uniform sampler2D uP,uRing;uniform int uNR,uNA;layout(location=0) out vec4 o;layout(location=1) out vec4 oQ;
vec3 at(int i,int j){return texelFetch(uP,ivec2((j+uNA)%uNA,i),0).xyz;}
void main(){ivec2 c=ivec2(gl_FragCoord.xy);int g=c.y/uNR,lo=g*uNR,hi=lo+uNR-1,i0=max(c.y-1,lo),i1=min(c.y+1,hi);vec3 p=at(c.y,c.x),a=at(i0,c.x),b=at(i1,c.x),d=at(c.y,c.x-1),e=at(c.y,c.x+1);
 float r=texelFetch(uRing,ivec2(c.y,0),0).r,dr=texelFetch(uRing,ivec2(i1,0),0).r-texelFetch(uRing,ivec2(i0,0),0).r,da=2.*r*6.2831853/float(uNA);vec3 R=b-a,A=e-d;float lR=length(R),lA=length(A);
 float cR=i1-i0<2?0.:length(a+b-2.*p)/(lR+.05),cA=length(d+e-2.*p)/(lA+.05);vec3 n=cross(R,A);float ar=length(n);
 float E=dot(R,R)/(dr*dr),G=dot(A,A)/(da*da),F=dot(R,A)/(dr*da),h=.5*(E+G),w=sqrt(max(.25*(E-G)*(E-G)+F*F,0.)),s1=sqrt(h+w),s2=sqrt(max(h-w,1e-4));                       // the two principal stretches
 o=vec4(n/max(ar,1e-6),(1.-smoothstep(.30,.75,cR))*(1.-smoothstep(.30,.75,cA))*(1.-smoothstep(9.,20.,max(lR,lA))));{float t=.5*atan(2.*F,E-G+1e-5);vec3 e=normalize(R/dr*cos(t)+A/da*sin(t)+1e-6);e/=abs(e.x)+abs(e.y)+abs(e.z);oQ=vec4(min(dr*da/max(ar,1e-6),5.),log2(min(s1/s2,64.)),e.z<0.?(1.-abs(e.yx))*vec2(e.x<0.?-1.:1.,e.y<0.?-1.:1.):e.xy);}}`;       // zw: along which line the patch is drawn out
const CFS0 = `uniform sampler2D uN,uQ2;uniform int uNR,uNA;layout(location=0) out vec4 o;layout(location=1) out vec4 oQ;
void main(){ivec2 c=ivec2(gl_FragCoord.xy);int lo=c.y/uNR*uNR,hi=lo+uNR-1;vec4 m=vec4(0.),q=vec4(0.),n0=texelFetch(uN,c,0);float W=0.,whole=1.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++)whole=min(whole,texelFetch(uN,ivec2((c.x+x+uNA)%uNA,clamp(c.y+y,lo,hi)),0).w);
 for(int y=-2;y<3;y++)for(int x=-3;x<4;x++){ivec2 k=ivec2((c.x+x+uNA)%uNA,clamp(c.y+y,lo,hi));float w=exp(-float(y*y)*.30-float(x*x)*.16);vec4 n=texelFetch(uN,k,0);float f=.15+.85*n.w;q+=texelFetch(uQ2,k,0)*w*f;m+=vec4(n.xyz*(dot(n.xyz,n0.xyz)<0.?-1.:1.),n.w)*w;W+=w;q.w+=w*f;}
 o=vec4(normalize(m.xyz+n0.xyz*1e-3),m.w/W);oQ=vec4(q.xy/q.w,n0.w<.01?0.:max(.02,length(m.xyz)/W),min(whole*3.,1.));}`;
// a finer net through the tracers: cubic B-spline, twice as many points each way, so folds are round
const DFS = `uniform sampler2D uP;uniform int uNR,uNA,uHf;uniform float uSoft;uniform vec3 uNuc[2];out vec4 o;       // uSoft: stars swing in and out, each ring in its own time. How far the distances of neighbouring rings are evened out
vec4 w(int odd){return odd==0?vec4(1.,4.,1.,0.)/6.:vec4(1.,23.,23.,1.)/48.;}
void main(){ivec2 c=ivec2(gl_FragCoord.xy);c.x<<=uHf;int M=2*uNR-1,g=c.y/M,i=c.y-g*M,lo=g*uNR;vec4 a=w(c.x&1),b=w(i&1);vec3 p=vec3(0.);for(int y=0;y<4;y++)for(int x=0;x<4;x++){float k=a[x]*b[y];if(k>0.)p+=k*texelFetch(uP,ivec2(((c.x>>1)+x-1+uNA)%uNA,lo+clamp((i>>1)+y-1,0,uNR-1)),0).xyz;}
 if(uSoft>0.){float q=0.,W=0.,u=float(i&1)*.5;vec3 n=uNuc[g],v=p-n;for(int y=-5;y<7;y++){float d=float(y)-u,e=exp(-d*d*.09);int l=lo+clamp((i>>1)+y,0,uNR-1);q+=e*mix(distance(texelFetch(uP,ivec2(c.x>>1,l),0).xyz,n),distance(texelFetch(uP,ivec2(((c.x+1)>>1)%uNA,l),0).xyz,n),.5);W+=e;}p=n+v*mix(1.,q/W/max(length(v),1e-3),uSoft*smoothstep(0.,6.,min(float(i),float(M-1-i))*.5));}
 o=vec4(p,1.);}`;
const PROJ = `uniform vec3 uRight,uUp,uFwd,uCam;uniform vec2 uShift;uniform float uPix;vec4 prj(vec3 d){float z=dot(d,uFwd);return vec4(dot(d,uRight)/dot(uRight,uRight)+uShift.x*z,dot(d,uUp)/dot(uUp,uUp)+uShift.y*z,0.,z);}
`;
// birth of stars. x: how hard this patch was hit when the discs met, y: seconds since, z: how much it is squeezed now
const FIRE = `uniform vec3 uNuc[2],uZ[2];uniform float uClash;uniform vec4 uLit;                    // clock, light of the first wave, of the second, how old the stars have grown
float strike(vec3 p,int g){vec3 d=p-(g==0?uNuc[1]:uNuc[0]);float h=dot(d,g==0?uZ[1]:uZ[0]);return uClash*exp(-abs(h)*1.3)*smoothstep(1.,.6,length(d)/(g==0?21.:15.));}         // both discs are full of gas: along the line where they cut through each other it is crushed, and shines
float blaze(vec2 ig,float sq1){float a=uLit.x-ig.y;return ig.x*smoothstep(-.12,.10,a)*(exp(-max(a,0.)*1.1)*1.5+.55*exp(-max(a,0.)*.22))*uLit.y+smoothstep(1.3,4.5,sq1)*(.55*uLit.y+uLit.z);}
`;
// how much of its light a patch still carries as a smooth sheet. Where the tide stretches it, bends it, folds it or turns it edge-on, that light goes over to clouds and single stars, so no fold is ever a line
const HOLD = `uniform vec3 uTone;                                    // x: how far the two galaxies have taken on their own colours, y: how far the sheets may let go, z: how far they have gone for good
float hold(vec4 N,vec4 Q,float w,vec3 p,int g){vec3 d=p-uCam;float D=length(d),rn=min(length(p-uNuc[0]),length(p-uNuc[1])),co=abs(dot(N.xyz,d))/max(D,1e-3),bent=smoothstep(.004,.06,1.-abs(dot(N.xyz,uZ[g])));
 float a=(1.-smoothstep(1.1,2.3,Q.y)*max(smoothstep(8.,15.,rn),bent)*smoothstep(9.,26.,D))*smoothstep(.84,.985,Q.z)*mix(1.,smoothstep(.10,.55,co),bent*smoothstep(6.,20.,D))*smoothstep(.10,1.,1./Q.x),a0=smoothstep(.30,.75,Q.z);
 return min(w,Q.w)*mix(a0,min(a0,mix(1.,a,smoothstep(3.,9.,rn))*(1.-.70*smoothstep(.6,1.5,Q.y)*smoothstep(1.,3.,rn)*smoothstep(9.5,6.5,rn))),uTone.y)*mix(1.,smoothstep(-.05,.33,dot(N.xyz,uZ[g])),uTone.y)*(1.-uTone.z);}
vec3 tone(vec3 c,int g,float k,float ro){float l=dot(c,vec3(.3,.5,.2));return max(mix(c,mix(c,l*(g==0?mix(vec3(1.10,1.,.82),vec3(.74,.99,1.44),smoothstep(.08,.45,ro)):mix(vec3(1.21,.98,.74),vec3(.76,.98,1.42),smoothstep(.15,.52,ro))),g==0?.55:.85),k*uTone.x),0.);}    // old and golden within, younger and bluer outside, the Milky Way more so than Andromeda
`;
const SVS = COMMON + PROJ + FIRE + HOLD + `uniform sampler2D uP,uN,uQ,uRing;uniform sampler2D uIgn;uniform int uNR,uNA,uG,uLay,uHf;uniform float uH,uMapA,uAll,uMap;out vec2 vP;out vec4 v;out float vF,vD,vA;out vec3 vE;out vec3 vR0,vR1;uniform sampler2D uR0,uR1;
void main(){int id=gl_VertexID,j=id%(2*uNA),i=id/(2*uNA);vec2 c=vec2((float(j)*.5+.5)/float(uNA),(float(i)*.5+.5+float(uG*uNR))/float(2*uNR));vec3 p=texelFetch(uP,ivec2(j>>uHf,i+uG*(2*uNR-1)),0).xyz,d=p-uCam;vec4 N=texelFetch(uN,ivec2(j>>1,(i>>1)+uG*uNR),0),N1=texelFetch(uN,ivec2(((j+1)>>1)%uNA,((i+1)>>1)+uG*uNR),0),Q=textureLod(uQ,c,0.);N=vec4(normalize(N.xyz+N1.xyz*(dot(N.xyz,N1.xyz)<0.?-1.:1.)),.5*(N.w+N1.w));float D=length(d);vec3 n=N.xyz;float co=dot(n,d)/D;vA=Q.y;
 int k0=uG*uNR+i/2;vec2 ro=mix(texelFetch(uRing,ivec2(k0,0),0).rg,texelFetch(uRing,ivec2(min(k0+1,uG*uNR+uNR-1),0),0).rg,float(i&1)*.5);float th=float(j)*.5/float(uNA)*6.2831853+uMapA+ro.y*uAll;vP=ro.x*vec2(cos(th),sin(th))/uMap;
 d+=n*(uLay==0?clamp(co*7.,-1.,1.):0.)*uH;
 float fla=smoothstep(.90,.985,Q.z)*smoothstep(.02,.26,abs(co))*smoothstep(.6,.1,uTone.y);v=vec4(Q.x,abs(co),hold(N,Q,N.w,p,uG)*smoothstep(.4,3.,D)*(uLay==0?fla:1.),uLay==0?0.:1.+.5*fla);vE=vec3(1.,0.,1.);if(uTone.y>0.){int L=uG*(2*uNR-1),W=2*uNA,i0=max(i-5,0),i1=min(i+5,2*uNR-2),g0=uG*uNR,e=g0+uNR-1;vec3 a=texelFetch(uP,ivec2(((j+2)%W)>>uHf,i+L),0).xyz-texelFetch(uP,ivec2(((j+W-2)%W)>>uHf,i+L),0).xyz,b=texelFetch(uP,ivec2(j>>uHf,i1+L),0).xyz-texelFetch(uP,ivec2(j>>uHf,i0+L),0).xyz,x=cross(b,a);
  float A0=.5*(texelFetch(uRing,ivec2(g0+i1/2,0),0).r+texelFetch(uRing,ivec2(min(g0+(i1+1)/2,e),0),0).r-texelFetch(uRing,ivec2(g0+i0/2,0),0).r-texelFetch(uRing,ivec2(g0+(i0+1)/2,0),0).r)*ro.x*12.566371/float(uNA),l=length(x);vec3 f=x/max(l,1e-9);float up=dot(f,uZ[uG]);
  vE=vec3(dot(f,p-uCam)/D,uTone.y*max(smoothstep(.0008,.014,1.-abs(up)),smoothstep(70.,35.,D)),l/max(A0,1e-6)*clamp(up*3.,-1.,1.));}
 vF=blaze(textureLod(uIgn,c,0.).rg*vec2(1.,5.)+vec2(0.,398.5),v.x)+15.*strike(p,uG);vD=D;vR0=textureLod(uR0,c,0.).xyz;vR1=textureLod(uR1,c,0.).xyz;gl_Position=Q.z<.01?vec4(uintBitsToFloat(0x7fc00000u)):prj(d);}`;      // not a number: the whole triangle is dropped
const SFS = COMMON + NOISE + `in vec2 vP;in vec4 v;in float vF,vD,vA;in vec3 vE;in vec3 vR0,vR1;out vec4 o;uniform float uPh;uniform sampler2D uDisc,uDust;uniform float uI,uCore,uWarm,uDustK,uSpur,uWind,uFade,uPix,uMap,uOld;uniform vec2 uCoreR;uniform int uL,uG;uniform vec3 uTone;
// clumps and filaments that drift with the stars: noise tied to where each piece was a moment ago, in two phases that take turns, so shear never draws it out for long
vec4 cloud(vec3 p){vec4 a=nzl(p*.105,.105),b=nzl(p*.40+a.rga*.30,.40);return vec4(a.r*.62+b.a*.38,a.b*.50+b.b*.50,b.g,a.a)-vec4(.5,.5,0.,.5);}
// single stars, as in Hubble's picture of Andromeda: one per cell of a grid that always keeps a few pixels per cell
float grain(vec2 uv,mat2 J,float cs){vec2 a=uv/cs,i=floor(a);vec3 h=hash33(vec3(i,log2(cs)));vec2 d=J*((a-i-.1-.8*h.xy)*cs);float z=h.z*h.z*h.z;return exp(-dot(d,d)*1.5)*(.08+13.*z*z*z);}
vec3 light(vec2 uv,vec2 gx,vec2 gy,float r){vec3 e=textureGrad(uDisc,uv,gx,gy).rgb;e*=e*1.6;{float l=dot(e,vec3(.3,.5,.2));e=max(mix(vec3(l),e,1.+.35*uWarm),0.)*mix(vec3(1.),vec3(1.04,.97,.88),uWarm*smoothstep(.45,.10,r));}e*=mix(vec3(1.10,.98,.80),vec3(.92,.97,1.04),smoothstep(.08,.62,r));e*=.55+.9*sat(dot(e,vec3(.6)));return e*mix(uCore,1.,smoothstep(uCoreR.x,uCoreR.y,r));}
void main(){float r=length(vP);if(r>=1.||v.z<.03)discard;float k=(v.z-.03)*1.031*uFade*mix(1.,smoothstep(.05,.62,abs(vE.x)),vE.y)*mix(1.,smoothstep(.08,1.02,vE.z),uTone.y)*smoothstep(1.,.9-.25*uWarm-.2*uTone.y,r);if(k<.012*uTone.y)discard;vec2 uv=.5+vec2(vP.x,-vP.y)*.5,gx=dFdx(uv),gy=dFdy(uv);mat2 J=inverse(mat2(gx,gy)+mat2(1e-9,0.,0.,1e-9));float g0=max(length(gx),length(gy));bool mid=uL<2||v.w>.5;float torn=smoothstep(1.,2.6,vA),calm=1.-smoothstep(.7,1.7,vA)*uTone.y,px=uPix*vD;
 float blur=max(1.,(.42*torn+(mid?0.:.34))/px);gx*=blur;gy*=blur;                               // nothing finer than a real tidal stream is thick, however thin the shear has drawn the map
 {float a=length(gx),b=length(gy),m=max(a,b);gx*=max(1.,.28*m/max(a,1e-9));gy*=max(1.,.28*m/max(b,1e-9));if(m>.06){gx*=.06/m;gy*=.06/m;m=.06;}float s=.022*torn*uTone.y;gx*=max(1.,s/max(length(gx),1e-9));gy*=max(1.,s/max(length(gy),1e-9));}      // at most a few samples along the slant
 float path=min(1./max(v.y,.02),mix(3.4,1.7,torn)),sq1=v.x<1.?pow(v.x,.66):1.+.55*log(v.x);vec3 e=light(uv,gx,gy,r);float lm=dot(e,vec3(.3,.5,.2));{vec3 c=mix(e,lm*(uG==0?vec3(.74,.99,1.44):mix(vec3(1.21,.98,.74),vec3(.76,.98,1.42),smoothstep(.13,.50,r))),uG==0?.55*smoothstep(.12,.40,r):.85);e=mix(e,c,uTone.x)*(1.+(uG==0?.12:.42)*uTone.x);}
 vec4 fl0=vec4(0.);float thr=0.;if(torn>.01){gW=px*1.3;fl0=mid?(cloud(vR0)*uPh+cloud(vR1)*(1.-uPh))/sqrt(uPh*uPh+(1.-uPh)*(1.-uPh)):(nzl((uPh>.5?vR0:vR1)*.16,.16)-vec4(.5,.5,0.,.5))*abs(uPh*2.-1.)*1.2;
  if(mid)thr=(pow(sat(1.-abs(fl0.x)*13.),2.)+pow(sat(1.-abs(fl0.w-fl0.x*.8)*9.),2.)*.8)*smoothstep(.16,.05,px)*smoothstep(.20,.36,r)*smoothstep(3.6,1.6,vA);              // dust gathers in threads
  float cl=sat(fl0.x*1.55+.5);e=mix(e,e*.45+lm*.55*vec3(1.05,.97,.86),torn*.8);e+=torn*(1.-uOld)*vec3(.030,.034,.044)*smoothstep(.30,.65,r)*min(v.x*1.5,1.);
  e*=mix(vec3(1.),mix(vec3(.30,.27,.24),mix(vec3(1.75,2.15,3.0),uG==0?vec3(1.7,2.15,3.0):mix(vec3(2.35,2.05,1.75),vec3(1.7,2.1,3.0),smoothstep(.15,.5,r)),uTone.x)*mix(1.,.6,uOld),pow(cl,2.6)),torn);}                                 // where the gas is dense, young stars turn the pulled-out arms blue
 if(!mid){e=mix(e,dot(e,vec3(.3,.5,.2))*vec3(1.22,.95,.68)*.62,uOld);vec3 c=e*.60*path*uI*sq1;c/=1.+.42*dot(c,vec3(.3,.5,.2));o=vec4(c*k,1.);return;}
 float gM=max(length(gx),length(gy)),gm=mix(max(gM*.38,sqrt(gM*min(length(gx),length(gy)))),gM,torn);gW=gm;float near=smoothstep(.0014,.0003,gm),near2=smoothstep(.00060,.00012,gm)*(1.-torn),fine=0.,spur=0.;vec4 n=vec4(.5);vec3 tr=vec3(1.);
 if(torn<.98){n=nzl(vec3(uv*9.,.37),9.);fine=(n.r-.5)*.8+(nzl(vec3(uv*31.,.11),31.).a-.5)*.9*near;fine*=calm;
  if(near2>.02){vec4 m1=nzl(vec3(uv*46.,.23)+n.rar*.55,46.),m2=nzl(vec3(uv*150.,.61)+m1.ara*.7,150.);float cl=m1.r*.70+m2.a*.30;e*=mix(1.,.34+3.4*pow(sat(cl*1.12),3.4),near2*.85);}
  float ln=log(max(r,.02)),ph=atan(vP.y,vP.x)+uWind*ln;vec3 fq=vec3(cos(ph),sin(ph),ln*.30);vec4 fw=nzl(fq*.7,1.);gW=gm/max(r,.05);float fe=nzl(fq*vec3(.80,.80,1.)+fw.rga*.16,3.).b,fe2=nzl(fq*vec3(1.9,1.9,2.2)+fw.agr*.30+fe*.10,7.).b;
  spur=.72*(1.-torn)*smoothstep(.40,.92,fe*.74+fe2*.26)*smoothstep(.24,.44,r)*smoothstep(.40,.62,fw.r)*smoothstep(.06,.18,r)*smoothstep(.92,.55,r);}
 float fl=max(vF,0.);if(fl>.01){float kn=torn>.3?pow(sat(fl0.x*1.5+.52),4.):pow(sat(n.r*1.1),4.);e+=fl*mix(vec3(.16,.34,.85),vec3(.50,.40,.42),uG==0?0.:uTone.x*.8)*kn*1.6*(.04+sqrt(dot(e,vec3(.3,.5,.2))))*smoothstep(.98,.7,r);}
 float g=dot(e,vec3(.3,.5,.2));e=mix(e,g*vec3(1.22,.97,.70)*mix(.9,2.2,smoothstep(.30,.60,r)),uOld);
 float d=textureGrad(uDust,uv,gx,gy).r;d=d*d*(1.+fine*1.9)*(.62+1.4*spur)+spur*uSpur;d=max(d+(n.b-.5)*.10*calm*smoothstep(.02,.15,d),0.);d*=clamp(sq1,.45,2.4);d+=torn*(.55*smoothstep(.10,.42,fl0.y+fl0.x*.35)+.85*thr*smoothstep(-.12,.18,fl0.y))*smoothstep(.02,.12,g*sq1);tr=exp(-d*uDustK*(uG==0?1.:1.+1.2*uTone.x)*sqrt(path)*vec3(.62,.86,1.18));
 if(g0<.0022){float lv=log2(g0*3.5),f=floor(lv),u=lv-f,cs=exp2(f),st=grain(uv,J,cs)*(1.-u)+grain(uv,J,cs*2.)*u;e*=mix(1.,.72+st*4.5,smoothstep(.0022,.0006,g0)*(1.-.6*uOld)*calm);}
 vec3 c=e*max(1.+fine*1.05,0.)*(uL<2?1.27:mix(1.27,.70,(v.w-1.)*2.))*path*uI*sq1*mix(vec3(1.),tr,.6);c/=1.+.42*dot(c,vec3(.3,.5,.2));
 o=vec4(c*k,mix(1.,dot(tr,vec3(.333)),k));}`;
// ---- unresolved starlight and dust where the sheet has torn: soft clouds, sized to their surroundings
const GVS = COMMON + PROJ + FIRE + HOLD + `layout(location=0) in vec4 aA;layout(location=1) in vec4 aC;uniform sampler2D uP,uN,uV,uQ,uIgn,uRing;uniform float uK,uBase,uSplit,uMax,uPx;uniform int uKind,uNA,uNR;uniform vec3 uNucV[2],uE;uniform float uWave;out vec2 q;out vec4 v;out vec3 vS;
vec3 pull(ivec2 c,int lo){int i0=max(c.y-1,lo),i1=min(c.y+1,lo+uNR-1);vec3 R=texelFetch(uP,ivec2(c.x,i1),0).xyz-texelFetch(uP,ivec2(c.x,i0),0).xyz,T=texelFetch(uP,ivec2((c.x+1)%uNA,c.y),0).xyz-texelFetch(uP,ivec2((c.x+uNA-1)%uNA,c.y),0).xyz;
 R/=texelFetch(uRing,ivec2(i1,0),0).r-texelFetch(uRing,ivec2(i0,0),0).r;T/=2.*texelFetch(uRing,ivec2(c.y,0),0).r*6.2831853/float(uNA);float f=.5*atan(2.*dot(R,T),dot(R,R)-dot(T,T)+1e-5);if(f<0.)f+=3.14159265;return normalize(R*cos(f)+T*sin(f)+1e-6);}
void main(){float coh=1.;int id=int(aA.x);ivec2 c=ivec2(id%uNA,id/uNA);int g=c.y/uNR;vec4 N=texelFetch(uN,c,0),Q=texelFetch(uQ,c,0);vec3 h=hash33(vec3(float(id)*.713,float(gl_VertexID>>2)*.137,3.7));vec3 p=texelFetch(uP,c,0).xyz,ve=texelFetch(uV,c,0).xyz-(g==0?uNucV[0]:uNucV[1]);float rn=min(length(p-uNuc[0]),length(p-uNuc[1]));
 float A=hold(N,Q,N.w,p,g),torn=max(1.09-1.09*A-.09,0.),far=length(p-uCam),sh=smoothstep(1.,2.6,Q.y),fl=blaze(texelFetch(uIgn,c,0).rg*vec2(1.,5.)+vec2(0.,398.5),1.)+2.5*strike(p,g),w=1.,s,el=1.,ro=texelFetch(uRing,ivec2(c.y,0),0).r/(g==0?19.9:22.9);vec4 col=vec4(aC.rgb,1.);
 if(uKind==0){s=(.36+.040*rn)*(.66+.95*h.x*h.x)*(1.+.5*uLit.w);w=(.55+.75*h.x)*max(torn*mix(1.,aA.z,torn)*mix(mix(.72,1.,smoothstep(5.,12.,rn)),1.+.35*smoothstep(4.,12.,rn),uTone.z),(id/2&1)==0?uBase*2.*smoothstep(18.,50.,far):0.)*clamp(sqrt(Q.x),.7,1.7);col.rgb=tone(col.rgb,g,g==0?.80:1.10,ro);w*=mix(1.,.45*smoothstep(1.,.62,ro),smoothstep(5.,14.,rn)*(1.-uLit.w)*uTone.y);el=mix(1.5,3.2,smoothstep(4.,22.,rn));}
 else if(uKind==1){s=(.40+.042*rn)*(.6+.9*h.x);w=max(torn,.3*sh*smoothstep(25.,60.,far))*(g==1?1.+.6*uTone.x:1.)*mix(1.,uTone.z,aA.z);el=4.;}
 else{el=1.7;float ph=aA.w*7.3+uLit.x*(.55+.5*h.x),e=fract(ph),n=floor(ph);vec3 k=hash33(vec3(aA.x*.37,n*1.7,aA.w*9.));                    // a nebula lights up pink around newborn stars, blows itself away and leaves a blue cluster
  w=smoothstep(0.,.10,e)*exp(-e*3.4)*smoothstep(0.,.12,.20+1.*sat(fl*2.)-k.x)*(.10+fl*1.9+.4*sh*uLit.y)*(1.-uLit.w);s=(.026+.10*k.y*k.y*k.y*k.y*k.y+.016*aC.r)*(.7+1.1*e);col.rgb=mix(vec3(1.20,.34,.48),vec3(.36,.60,1.25),smoothstep(.10,.42,e+(k.z-.5)*.5+(aC.g-.5)*.3));p+=normalize(aC.rgb-.5)*aA.z*aC.b;}
 if(uKind==3){vec3 k=hash33(vec3(aA.x*.71,aA.w*31.,aC.b*9.));vec3 x=p-uE;float R=length(x),a=uLit.x-uWave-R/11.-.30*k.x;el=1.7;            // as the cores meet, the shock runs outward through what gas is left, and lights new stars behind it: pink first, then blue
  w=a<0.?0.:smoothstep(0.,.07,a)*(exp(-a*1.5)*1.9+.16*exp(-a*.45))*smoothstep(14.,2.5,R)*(.10+2.2*pow(hash11(aA.x*.0137+.2),4.))*(.3+k.y);s=(.018+.11*k.z*k.z*k.z*k.z*k.z*k.z+.014*aC.r)*(.7+.5*min(a,2.));col.rgb=mix(vec3(1.20,.36,.50),vec3(.40,.66,1.25),smoothstep(.15,.75,a+(k.z-.5)*.6));p+=normalize(aC.rgb-.5)*aA.z*(.08+.42*aC.b*aC.b)*(.5+.07*R);}
 else{p+=(h-.5)*s*.9+ve*(h.y-.5)*.06;if(uKind<2){vec3 h2=hash33(h*91.7+2.1)-.5;p+=h2*(.4+.085*rn)*torn;}}if(uKind<2&&N.w>.5){vec3 e0=pull(c,g*uNR);if(w>1e-3){float a=abs(dot(e0,pull(ivec2((c.x+5)%uNA,c.y),g*uNR))),b=abs(dot(e0,pull(ivec2((c.x+uNA-5)%uNA,c.y),g*uNR)));coh=smoothstep(.72,.98,min(a,b));}ve=e0*130.*coh;}           // a cloud lies along the stream: the way its patch was stretched most. Where neighbours disagree (the tip of a tail) it stays round, else they fan out like a star
 if(uKind<2){w*=smoothstep(.0,.2,abs(N.w-.5));p+=normalize(ve+1e-4)*(h.z-.5)*(.6+.16*rn)*torn*coh;}           // spread along the stream, so that no stream ends bluntly
 vec3 d=p-uCam;float z=dot(d,uFwd),D=length(d);vec2 k=vec2(gl_VertexID&1,(gl_VertexID>>1)&1)*2.-1.;bool side=uSplit==0.||(D>abs(uSplit))==(uSplit>0.);
 if(uKind<2){float big=smoothstep(.017,.042,s/max(z,1e-3));w*=hash11(float(id)*.377+1.7)<.3334?1.+2.*big:1.-big;}                        // large on the screen they overlap many times over: there every third one carries the light of three
 w*=uKind>1?1.:smoothstep(uMax*1.6,uMax*.5,s/max(z,1e-3));float mn=uKind>1?uPix*z*1.5*uPx:0.,s0=s;s=clamp(s,mn,max(uMax*z,1e-3));vec3 X=normalize(uRight),Y=normalize(uUp);vec2 a=vec2(dot(ve,X),dot(ve,Y));float al=length(a);a=al>1e-3?a/al:vec2(1.,0.);el=mix(1.,el,smoothstep(0.,60.,al));
 vec2 o=a*k.x*s*1.66*el+vec2(-a.y,a.x)*k.y*s*1.66/sqrt(el);gl_Position=!side||w*uK<.02||z<s0*.25?vec4(9.,9.,9.,1.):prj(d+X*o.x+Y*o.y);
 {float an=h.z*6.28+uLit.x*(h.x-.5)*.10,cr=cos(an),sr=sin(an);q=mat2(cr,sr,-sr,cr)*k*1.6;if(uKind!=2)q=k*vec2(h.x>.5?1.6:-1.6,h.y>.5?1.6:-1.6);}v=vec4(col.rgb,w*aA.y*uK/(s*s)*smoothstep(.2,1.3,z/s0-.3));vS=fract(h*7.31);
 if(uKind==1)v.w=min(v.w,.85);if(uKind==0){v.rgb=mix(v.rgb,mix(vec3(.93,.79,.68),vec3(1.10,.80,.53),smoothstep(14.,2.,rn))*dot(v.rgb,vec3(.33)),uLit.w);v.rgb+=fl*vec3(.05,.13,.34)*(1.-uLit.w);}}`;
const GFS = `in vec2 q;in vec4 v;in vec3 vS;out vec4 o;uniform sampler2D uPuff;uniform int uKind;
void main(){vec4 m=texture(uPuff,(floor(vS.xy*4.)+.5+q*.3125*.97)*.25);o=uKind>=2?vec4((v.rgb*(m.b*.34+.50*max(exp(-dot(q,q)*3.4)-.002,0.))+mix(v.rgb,vec3(1.),.7)*(m.a*.8+.9*exp(-dot(q,q)*46.)))*v.w,1.):uKind==0?vec4(v.rgb*v.w*m.r*4.,1.):vec4(0.,0.,0.,exp(-v.w*m.g*1.6));}`;
// sixteen shapes of cloud, painted once from the noise: starlight, dust, glowing gas, and the stars that light it
const ATL = COMMON + NOISE + `in vec2 vUv;out vec4 o;
void main(){vec2 g=vUv*4.,id=floor(g),q=(fract(g)-.5)*3.2;vec3 h=hash33(vec3(id*3.1+.7,2.3))*5.;float r=dot(q,q),e=sat((exp(-r*1.25)-.03)*1.03)*smoothstep(2.5,1.5,r);
 vec4 a=textureLod(uNoise,vec3(q*.085+h.xy,h.z),0.);vec2 w=(a.ra-.5);vec4 b=textureLod(uNoise,vec3(q*.21+w*.30+h.yz,h.x),0.),c=textureLod(uNoise,vec3(q*.55+w*.5+(b.ra-.5)*.35+h.zx,h.y),0.);
 float s=sat(a.r*.52+b.a*.34+c.r*.20),d=sat(b.b*.55+c.b*.45),rr=sqrt(r)+(a.a-.5)*1.5+(b.r-.5)*.8;
 vec2 qd=q*vec2(1.,2.1)+(a.ra-.5)*1.5;vec4 t1=textureLod(uNoise,vec3(qd*.16+h.zy,h.x+.3),0.),t2=textureLod(uNoise,vec3(qd*.37+t1.ra*.4+h.yx,h.z+.6),0.);float th=pow(sat(1.-abs(t1.r-.5)*7.),2.)*.9+pow(sat(1.-abs(t2.r-.5)*6.),2.)*.6;     // threads of dust along the ridges
 o.r=e*(.05+7.*s*s*s*s*s*s*(.55+.9*smoothstep(.35,.7,t2.a)))*.45;o.g=e*(.22*smoothstep(.36,.78,d*.75+a.r*.28)+.95*th*smoothstep(.25,.6,b.a));
 vec2 qe=q+(b.ra-.5)*2.6+(a.ra-.5)*2.;float re=dot(qe,qe),is=(d*.70+b.r*.30+c.r*.30)*exp(-re*.50);o.b=smoothstep(2.5,1.,r)*(pow(smoothstep(.22,.95,is),1.5)*1.5+.10*smoothstep(.10,.5,is));
 float st=0.;for(int i=0;i<7;i++){vec3 k=hash33(vec3(id*7.3+float(i)*1.9,float(i)*.37));vec2 x=qe-(k.xy-.5)*vec2(1.3);st+=(.3+k.z)*exp(-dot(x,x)*(260.+500.*k.z));}o.a=min(st+.22*exp(-r*9.),1.);}`;
// ---- single stars and clusters
const PVS = COMMON + PROJ + FIRE + HOLD + `layout(location=0) in vec4 aA;layout(location=1) in vec4 aC;uniform sampler2D uP,uN,uV,uQ,uIgn,uQ0,uRing;uniform float uK,uPx,uRef,uTime,uMore;uniform int uNA,uNR,uG;out vec3 vC;
void main(){float id=float(gl_VertexID);int i=int(aA.x),j=int(aA.y);vec2 f=fract(aA.xy);int lo=uG*uNR,j1=(j+1)%uNA,i1=min(i+1,uNR-1);ivec2 a=ivec2(j,lo+i),b=ivec2(j1,lo+i),c=ivec2(j,lo+i1),e=ivec2(j1,lo+i1),nn=ivec2(f.y>.5?j1:j,lo+(f.x>.5?i1:i));
 vec3 h=hash33(vec3(id*.713+.2,id*.137+1.9,id*.031+7.)),pn=texelFetch(uP,nn,0).xyz,pv=texelFetch(uV,nn,0).xyz;vec4 N=texelFetch(uN,nn,0);float ok=N.w*texelFetch(uN,a,0).w*texelFetch(uN,e,0).w;
 vec3 pb=mix(mix(texelFetch(uP,a,0).xyz,texelFetch(uP,b,0).xyz,f.y),mix(texelFetch(uP,c,0).xyz,texelFetch(uP,e,0).xyz,f.y),f.x);
 float rn=min(length(pn-uNuc[0]),length(pn-uNuc[1]));vec3 g=normalize(h-.5+1e-4)*sqrt(-log(max(hash11(id*.173+.31),.004)));vec2 oc=texelFetch(uQ0,nn,0).zw;vec3 sd=vec3(oc,1.-abs(oc.x)-abs(oc.y));if(sd.z<0.)sd.xy=(1.-abs(sd.yx))*vec2(sd.x<0.?-1.:1.,sd.y<0.?-1.:1.);sd=normalize(sd);if(dot(sd,pn-uNuc[uG])<0.)sd=-sd;pn+=pv*(h.x-.5)*.20+g*(.10+.055*rn);
 vec4 Q=texelFetch(uQ,nn,0);float A=hold(N,Q,N.w,pn,uG),lost=1.-A,tail=lost*smoothstep(9.,18.,rn);vec3 n=N.xyz,p=mix(pn,pb+n*aA.z+g*(.05+.030*rn)*lost,smoothstep(.15,.6,ok)),d;{float e=fract(h.x*17.3),st=-log(max(e,.02))*(h.y<.35?-1.:1.);p+=sd*st*(.12+.085*rn)*tail;}d=p-uCam;gl_Position=prj(d);float z=gl_Position.w,D=length(d);       // strewn along the stream, most a little, few far: it thins out into single stars
 float age=uLit.w;vec2 ig=texelFetch(uIgn,nn,0).rg*vec2(1.,5.)+vec2(0.,398.5);float fl=blaze(ig,1.)+2.*strike(p,uG);
 float L=aA.w*uK*uMore*sq(uRef/D)*min(.17*pow(h.z+.0008,-.62),6.);
 {float co=dot(n,d)/D,s=aA.z*(co>0.?-1.:1.);L*=mix(1.,exp(-.055/max(abs(co),.022)*(s<0.?1.:.3)),ok);}
 vec3 col=mix(tone(aC.rgb,uG,1.,texelFetch(uRing,ivec2(nn.y,0),0).r/(uG==0?19.9:22.9)),vec3(1.,.81,.57)*max(aC.g,.5),max(age*(h.x<.94?1.:.3),0.));
 float kind=aC.a,clu=step(.90,kind);col=mix(col,vec3(.42,.66,1.),clu*sat(fl*1.6)*(1.-age));L*=(1.+clu*fl*(1.-age)*26.*(.25+h.y))*(1.+(lost*(1.6+2.2*smoothstep(30.,110.,D))+tail*4.*smoothstep(25.,70.,D))*(1.-.6*age));
 L=min(L,mix(1.1,4.,clu*sat(fl)))*mix(.35,1.,smoothstep(8.,45.,D));float s=(1.30+min(sqrt(L)*.60,5.5))*uPx;if(z<.05||L<.010)gl_Position=vec4(9.,9.,9.,1.);gl_PointSize=s*2.;vC=col*L*smoothstep(.15,1.2,D);}`;
const PFS = `in vec3 vC;out vec4 o;void main(){vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);o=vec4(vC*max(exp(-r*4.5)-.011,0.),1.);}`;
// ---- bulges, and the smooth body of the galaxy that is left. uPart 0: behind the disc, 1: in front, 2: all of it
const CFS = COMMON + RAY + NOISE + `out vec4 o;uniform float uDust,uShell;uniform vec2 uFlash;uniform mat3 uRot;uniform vec3 uBulR,uBulC;uniform vec2 uBar;uniform float uBul,uNuc,uBox,uK,uEll,uGlow;uniform int uPart;
void main(){vec3 rd=uRot*ray(),ro=uRot*uCam;float s=rd.z>0.?1.:-1.;vec3 q0=vec3(dot(ro.xy,uBar),dot(ro.xy,vec2(-uBar.y,uBar.x)),ro.z)/uBulR,qd=vec3(dot(rd.xy,uBar),dot(rd.xy,vec2(-uBar.y,uBar.x)),rd.z)/uBulR;float ql=length(qd);qd/=ql;float qb=-dot(q0,qd);vec3 qc=q0+qd*qb,q2=qc*qc;float qr=mix(length(qc),pow(dot(q2,q2),.25),uBox);
 float fr=smoothstep(-1.1,1.1,-qc.z*s*2.2),sh=uPart==2?1.:uPart==1?fr:1.-fr,flat1=smoothstep(.045,.135,abs(rd.z)),in1=qb<0.?exp(qb*3.):1.;vec3 c;
 if(uEll>1.5){float R=length(cross(ro,rd));c=mix(vec3(.62,.80,1.35),vec3(1.05,.98,.92),exp(-R*7.))*uFlash.x*(exp(-R*14.)*2.4+exp(-R*3.6)*.26+.030/(1.+R*R*9.))*exp(-R*.6)*smoothstep(4.,2.,R)*step(0.,-dot(ro,rd));}
 else if(uEll>0.){float I=exp(-5.2*(pow(qr+.0006,.30)-1.));vec3 dir=qc/max(qr,1e-3);float sh=0.;
  gW=uPix*3.;vec4 rg=nzl(dir*.55+.31,.55);
  for(int i=0;i<12;i++){float fi=float(i),a=uGlow-.10-fi*.30;if(a<0.)continue;float y=fract(fi*.618),R=(.75+.42*fi)*pow(a*.55,.55)*(1.+(rg.r-.5)*.035),x=1.-qr/R,cap=dir.x*(i%2==0?1.:-1.)*.93+(dir.y*cos(fi*2.4)+dir.z*sin(fi*2.4))*.42;if(x<0.)continue;
   sh+=smoothstep(0.,.02+.05*y,x)*exp(-x*13.)*smoothstep(.45,1.,cap)*(.62+.66*(rg.r*.6+rg.g*.4))*smoothstep(0.,.4,a)*(.35+.65*exp(-a*.22))*(.5+y)*smoothstep(.9,1.9,R)/(.6+R*R*.30);}          // stars of the old discs, all turning back at the same distance: shells, one after the other
  float pw=I*uBul,tr=1.;{vec3 pn=normalize(vec3(.42,.30,.86));float den=dot(qd,pn),h=-dot(q0,pn)/(abs(den)<.05?.05*(den<0.?-1.:1.):den);vec3 x=q0+qd*h;float rr=length(x);if(h>0.&&rr<1.6){gW=uPix*4.;vec4 n1=nzl(x*.42+.13,.42),n2=nzl(x*1.35+n1.rga*.5,1.35),n3=nzl(x*4.1+n2.rga*.6,4.1);float d=smoothstep(.28,.92,n2.b*.46+n1.r*.40+n3.b*.17+n2.r*.10)*smoothstep(1.35,.30,rr+(n1.a-.5)*.6+(n2.a-.5)*.3)*smoothstep(.02,.16,rr)*1.25;tr=exp(-d*uDust*min(1./max(abs(den),.25),3.));}}
  c=mix(vec3(1.06,.73,.47),vec3(1.03,.79,.54),smoothstep(1.8,.05,qr))*(pw*mix(vec3(1.),pow(vec3(tr),vec3(.55,.85,1.3)),.80)+sh*uShell)*in1;c/=1.+.10*dot(c,vec3(.3,.5,.2));}
 else{c=uBulC*uBul*mix(exp(-pow(qr*2.2,.80)*1.35),1.35*exp(-pow(qr*1.55,1.35)*1.5),uBox*(1.-flat1))*(1.+.9*(1.-flat1))*in1;c/=1.+.42*dot(c,vec3(.3,.5,.2));c*=sh;c+=uBulC*vec3(1.,1.12,1.35)*(exp(-qr*5.5)*.75+exp(-qr*17.)*1.6)*step(0.,qb)*uNuc*(uPart==0?.35:.65*fr);}
 o=vec4(c*uK,1.);}`;
const M = 2;
export class Merger {
  constructor() { this.a = new Program('merger-tracks', FULL, AFS); this.b = new Program('merger-sheet-shape', FULL, BFS); this.d = new Program('merger-sheet-smooth', FULL, CFS0); this.e = new Program('merger-sheet-net', FULL, DFS); this.s = new Program('merger-sheet', SVS, SFS); this.g = new Program('merger-clouds', GVS, GFS); this.k = new Program('merger-puffs', FULL, ATL); this.p = new Program('merger-stars', PVS, PFS); this.c = new Program('merger-bulge', RECT_VS, CFS); }
  // gals: [{ rows, R (kpc), look (an entry of GALAXIES), url }]
  // pace: gives a frame back to the film; pace.slice: how many milliseconds of work may pass in between
  async init(buf, gals, pace) {
    let t0 = performance.now(); const due = () => pace && performance.now() - t0 > (pace.slice?.() ?? 12), rest = async () => { await pace(); t0 = performance.now(); };
    const H = new Int32Array(buf, 0, 16), [, NR, NA, K] = H, n = NR * NA, F = new Float32Array(buf, 64, 3 + NR * 4 + K * 8); let o = 64 + F.byteLength; const sh = new Uint8Array(buf, o, 2 * NR); o += 2 * NR; const ig = new Uint8Array(buf, o, 4 * n); o += 4 * n;
    Object.assign(this, { NR, NA, K, n, gals, t0: F[0], step: F[1], qr: F[2], R0: F.subarray(3, 3 + 2 * NR), om: F.subarray(3 + 2 * NR, 3 + 4 * NR), S: F.subarray(3 + 4 * NR + 6 * K, 3 + 4 * NR + 7 * K) });
    const keys = new Int16Array(2 * n * K * 4), row = new Int32Array(NA * K);
    for (let q = 0; q < 6; q++) { // Rice codes: undo the neighbour's part, then the extrapolation in time
      const g = q / 3 | 0, c = q % 3, s = H[4 + q], B = new Uint8Array(buf, o, H[10 + q]); o += H[10 + q]; let p = 0; const bits = () => { const i = p >> 3; return (B[i] | B[i + 1] << 8 | B[i + 2] << 16 | B[i + 3] << 24) >>> (p & 7); };
      for (let i = 0; i < NR; i++) {
        for (let j = 0; j < NA; j++) {
          const k = bits() & 15; p += 4; const m = (1 << k) - 1, w = j * K;
          for (let x = 0; x < K; x++) { let z = 0, v; while ((v = bits() & 0xffffff) === 0) { z += 24; p += 24; } const t = 31 - Math.clz32(v & -v); z += t; p += t + 1; if (k) { z = z << k | bits() & m; p += k; } row[w + x] = (z >> 1 ^ -(z & 1)) + (j ? row[w - K + x] * s >> 3 : 0); }
        }
        const L = c === 1 ? sh[g * NR + i] : 0; for (let j = 0; j < NA; j++) { let a = 0, b = 0; const w = j * K, y = ((g * NR + i) * NA + j) * 4 + c; for (let x = 0; x < K; x++) { const r = row[w + x], v = x < 2 ? (x ? a + r : r) : 2 * a - b + r; b = a; a = v; keys[y + x * n * 8] = v << L; } }
        if (due()) await rest();
      }
    }
    const T = gl.TEXTURE_2D_ARRAY, near = k => { for (const e of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(k, e, gl.NEAREST); for (const e of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(k, e, gl.CLAMP_TO_EDGE); };
    this.keys = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(T, this.keys); gl.texStorage3D(T, 1, gl.RGBA16I, NA, 2 * NR, K); near(T);
    for (let k = 0; k < K; k++) { if (!(k & 7) && pace) await pace(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(T, this.keys); gl.texSubImage3D(T, 0, 0, 0, k, NA, 2 * NR, 1, gl.RGBA_INTEGER, gl.SHORT, keys, k * n * 8); }
    const fl = (w, h, f = null) => { const t = { tex: gl.createTexture(), w, h }; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.texStorage2D(gl.TEXTURE_2D, 1, f || caps.cbf ? gl.RGBA32F : gl.RGBA16F, w, h); if (f) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.FLOAT, f); near(gl.TEXTURE_2D); return t; };
    const ring = new Float32Array(8 * NR); for (let i = 0; i < 2 * NR; i++) ring.set([this.R0[i], this.om[i]], i * 4); this.ring = fl(2 * NR, 1, ring);
    const ign = new Uint8Array(8 * n); for (let i = 0; i < 2 * n; i++) { ign[i * 4] = ig[i]; ign[i * 4 + 1] = ig[2 * n + i]; } this.ign = tex2D(NA, 2 * NR, 'rgba8', ign, {}); const soft = () => tex2D(NA, 2 * NR, 'rgba16f', null, {}); const NF = 2 * NR - 1, AF = 2 * NA;
    this.P = fl(NA, 2 * NR); this.Vv = fl(NA, 2 * NR); this.F = fl(AF, 2 * NF); this.R = [soft(), soft()]; this.N0 = fl(NA, 2 * NR); this.Q0 = fl(NA, 2 * NR); this.N = soft(); this.Q = soft(); const fbo = (...t) => { const b = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, b); t.forEach((x, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, x.tex, 0)); gl.drawBuffers(t.map((_, i) => gl.COLOR_ATTACHMENT0 + i)); return b; };
    this.fa = fbo(this.P, this.Vv); this.fr = this.R.map(x => fbo(x)); this.ff = fbo(this.F); this.fb = fbo(this.N0, this.Q0); this.fc = fbo(this.N, this.Q); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const net = async d => { const n = (NF - 1) / d, m = AF / d, ix = new Uint32Array(n * m * 6); let q = 0; for (let i = 0; i < n; i++) { if (due()) await rest(); for (let j = 0; j < m; j++) { const a = i * d * AF + j * d, b = i * d * AF + (j + 1) % m * d, e = a + d * AF, f = b + d * AF; ix.set([a, b, e, b, f, e], q); q += 6; } }
      const v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); gl.bindVertexArray(null); return { v, n: ix.length }; };
    this.net = [await net(1), await net(2)];
    this.stars = []; const cloud = [[], []], dust = [[], []], knot = [[], []]; for (let g = 0; g < 2; g++) { if (pace) await rest(); await this.seed(g, cloud, dust, knot, due, rest); }
    const put = async v => { const a = v[0], c = v[1], m = a.length / 4, idx = [...Array(m).keys()], A = new Float32Array(16 * m), C = new Uint8Array(16 * m); let k = 77; for (let i = m - 1; i > 0; i--) { if (!(i & 1023) && due()) await rest(); k = (k * 16807) % 2147483647; const j = k % (i + 1);[idx[i], idx[j]] = [idx[j], idx[i]]; } for (let i = 0; i < m; i++) { if (!(i & 1023) && due()) await rest(); const s = idx[i]; for (let e = 0; e < 16; e++) { A[i * 16 + e] = a[s * 4 + (e & 3)]; C[i * 16 + e] = c[s * 4 + (e & 3)]; } } return { n: m, vao: vao([{ data: A, attrs: [[0, 4, gl.FLOAT, false, 16, 0]] }, { data: C, attrs: [[1, 4, gl.UNSIGNED_BYTE, true, 4, 0]] }]) }; };
    this.puff = tex2D(1024, 1024, 'rgba8', null, { mips: true }); this.fk = fbo(this.puff); this.cloud = await put(cloud); this.dust = await put(dust); this.knot = await put(knot); this.ready = true;
  }
  async seed(g, cloud, dust, knot, due, rest) { const lump = (i, a, p) => Math.exp(.42 * (Math.sin(3 * a + i * .21 + p + g) + Math.sin(7 * a - i * .37 + 2 * p) + Math.sin(16 * a + i * .55 + 3 * p) + Math.sin(29 * a - i * .8 + p))) / 1.19;     // streams are uneven: thick and thin, dusty and clear by turns
    // stars drawn at random from the light of the map, clouds and dust from every patch of the sheet
    const { NR, NA } = this, G = this.gals[g], px = async (url, s) => { const b = await createImageBitmap(await grab(url, 'blob'), { resizeWidth: s, resizeHeight: s, resizeQuality: 'medium' }), c = new OffscreenCanvas(s, s).getContext('2d', { willReadFrequently: true }); c.drawImage(b, 0, 0); return c.getImageData(0, 0, s, s).data; };
    const I = await px(G.url, 512), J = await px(G.url, 96), D = await px(G.dust, 128), W = wind(0), map = G.look.map * G.R, R = this.R0.subarray(g * NR, (g + 1) * NR), om = this.om.subarray(g * NR, (g + 1) * NR);
    let k = 11 + g; const rnd = () => (k = (k * 16807) % 2147483647) / 2147483647, N0 = g ? 95000 : 105000, N = N0 + 65000, a = new Float32Array(N * 4), c = new Uint8Array(N * 4);
    for (let i = 0, t = 0; i < N && t < N * 160; t++) {
      if (!(t & 511) && due()) await rest();
      const x = rnd() * 512, y = rnd() * 512, o = ((y | 0) * 512 + (x | 0)) * 4, r = I[o] / 255, gg = I[o + 1] / 255, b = I[o + 2] / 255, l = r * .3 + gg * .5 + b * .2; if (rnd() > (i >= N0 ? l * .22 + .012 : l * l * 2.4 + l * .10)) continue;
      const X = (x / 256 - 1) * map, Y = -(y / 256 - 1) * map, q = Math.hypot(X, Y); if (q <= R[0] || q >= R[NR - 1] || (i >= N0 && rnd() > smooth(.22, .5, q / R[NR - 1]))) continue; let e = 0, h = NR - 1; while (h - e > 1) { const m = (e + h) >> 1; if (R[m] > q) h = m; else e = m; } const f = (q - R[e]) / (R[h] - R[e]), w = lerp(om[e], om[h], f);
      const th = Math.atan2(Y, X) - W.map[g] - w * W.all, s = ((th / (2 * Math.PI)) % 1 + 1) % 1 * NA, z = -Math.log(1 - rnd() * .98) * .17 * (rnd() < .5 ? -1 : 1), m = Math.max(r, gg, b, .01); a.set([e + Math.min(f, .999), Math.min(s, NA - .001), z, .10 * Math.pow(rnd() + .004, -.62)], i * 4); c.set([(r / m) ** 2.4 * 255, (gg / m) ** 2.4 * 255, (b / m) ** 2.4 * 255, rnd() * 255], i * 4); i++;
    }
    this.stars.push({ n: N0, m: N - N0, vao: vao([{ data: a, attrs: [[0, 4, gl.FLOAT, false, 16, 0]] }, { data: c, attrs: [[1, 4, gl.UNSIGNED_BYTE, true, 4, 0]] }]) });
    for (let i = 1; i < NR - 1; i++) for (let j = 0; j < NA; j++) {
      if (!(j & 63) && due()) await rest();
      const th0 = j / NA * 2 * Math.PI, th = th0 + W.map[g] + om[i] * W.all, x = R[i] * Math.cos(th) / map, y = R[i] * Math.sin(th) / map, at = (P, s) => { const u = clamp(Math.floor((.5 + x * .5) * s), 0, s - 1), v = clamp(Math.floor((.5 - y * .5) * s), 0, s - 1); return (v * s + u) * 4; }, area = R[i] * 2 * Math.PI / NA * (R[i + 1] - R[i - 1]) * .5, id = (g * NR + i) * NA + j;
      if ((i + j * 3) % M === 0) { const o = at(J, 96), e = [J[o] / 255, J[o + 1] / 255, J[o + 2] / 255], l = (e[0] * .3 + e[1] * .5 + e[2] * .2), m = Math.max(...e, .02); const c = r => Math.min(1, r) * 255, w = smooth(.10, .55, R[i] / map); cloud[0].push(id, (l * l * 1.6 + l * .09) * area * M, lump(i, th0, 0), 0); cloud[1].push(c((e[0] / m) ** 2 * lerp(1.15, .62, w)), c((e[1] / m) ** 2 * lerp(.86, .80, w)), c((e[2] / m) ** 2 * lerp(.62, 1.1, w)), 0); }
      { const o = at(I, 512), l = I[o] * .3 + I[o + 1] * .5 + I[o + 2] * .2; if (R[i] > .14 * map && rnd() * 255 * 16 < l * l / 255 * 2.2 + l * .30) { const born = rnd(); for (let m = 0, M = 2 + (rnd() * 7 | 0); m < M; m++) { knot[0].push(id, .012 + .05 * rnd() ** 3, .25 + .9 * rnd(), born + .16 * rnd() / 7.3); knot[1].push(rnd() * 255, rnd() * 255, rnd() * 255, 255); } } }
      if ((i * 5 + j * 2) % 7 === 0) { const o = at(D, 128), d0 = (D[o] / 255) ** 2, d1 = .30 * smooth(.35, .6, R[i] / map) * Math.max(0, lump(i, th0, 4) - 1), d = (d0 > .0144 ? d0 : 0) + d1; if (d > .015) { dust[0].push(id, d * area * 7, d1 / d, 0); dust[1].push(0, 0, 0, 0); } }
    }
  }
  // journey seconds -> Myr since the simulation's first key
  myr(t) { const x = clamp((t - this.t0) / this.step, 0, this.K - 1), i = Math.min(this.K - 2, x | 0); return lerp(this.S[i], this.S[i + 1], x - i) - this.S[0]; }
  // how far the undisturbed galaxy i has turned (for galaxy.js), and how much of it is still drawn there
  spin(t, i) { return turned(t, i) + (this.ready && t > this.t0 ? this.myr(t) * OM[i] : 0); }
  share(t) { return this.ready ? smooth(TAKE[0], TAKE[1], t) : 0; }
  draw(f, pipe) {
    const t = f.t, k = this.share(t); if (k <= 0) return; const { NR, NA, gals } = this, X = nuclei(t), X1 = nuclei(t + .02), cam = V.mul(V.sub(f.pos, place.centre), 1 / KPC), E = core(t), D = V.len(V.sub(cam, E)), W = wind(t), q = f.q, wide = 1 - smooth(700, 2200, D), ph = t / FLOW;
    const NV = X.map((p, i) => V.mul(V.sub(X1[i], p), 50)).flat(), ax = [...gals[0].rows, ...gals[1].rows], U = { ...f.rayU, uCam: cam, uFwd: f.fwd, uNoise: f.noise, uP: this.P, uN: this.N, uQ: this.Q, uV: this.Vv, uQ0: this.Q0, uIgn: this.ign, uRing: this.ring, uNR: NR, uNA: NA, uNuc: X.flat(), uNucV: NV, uTime: f.time, uClash: 0, uTone: [smooth(394.6, 397.4, t) * (1 - .6 * smooth(MERGE, MERGE + 4, t)), smooth(398.2, 400.6, t), smooth(PASS - .3, PASS + 1.7, t)], uZ: [...gals[0].rows.slice(6), ...gals[1].rows.slice(6)] };
    // first wave of stars as the discs meet, the second as the cores do; by the end the young ones have burnt out
    const old = smooth(MERGE + .3, MERGE + 5.5, t), lit = [t, smooth(PASS - 1.6, PASS - .2, t) * (1 - .55 * smooth(404, 409, t)) * (1 - smooth(MERGE + 1, MERGE + 4, t)), 1.6 * smooth(MERGE - 3.4, MERGE - .4, t) * (1 - smooth(MERGE + .5, MERGE + 4, t)), old * .92];
    const hf = q.sheets > 5 ? 0 : 1, few = q.gpts < .5 ? .7 : 1, nk = .2 + .8 * q.gpts, lk = (.4 + .6 * q.gpts) / nk;             // hf: the coarse net uses every second column only ; few, nk: fewer points and clouds on a weak chip, each brighter (lk), so the light stays the same
    if (wide > 0) {
      blend.off(); if (!this.inked) { gl.bindFramebuffer(gl.FRAMEBUFFER, this.fk); gl.viewport(0, 0, 1024, 1024); this.k.use({ uNoise: f.noise }); quad(); mip(this.puff); this.inked = true; }
       gl.viewport(0, 0, NA, 2 * NR); const tracks = (fbo, t, nuc) => { const W = wind(t); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        this.a.use({ uRing: this.ring, uX: t < this.t0 ? -1 : Math.min((t - this.t0) / this.step, this.K - 1), uQ: this.qr, uStep: this.step, uShear: W.shear, uRate: W.rate, uK: this.K, uNR: NR, uRigid: W.rigid, uNuc: nuc, uNucV: NV, uAx: ax });
        gl.uniform1i(this.keyLoc ??= gl.getUniformLocation(this.a.p, 'uKeys'), 7); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.keys); quad(); };
      tracks(this.fa, t, X.flat()); tracks(this.fr[0], Math.floor(ph) * FLOW, ZERO6); tracks(this.fr[1], (Math.floor(ph + .5) - .5) * FLOW, ZERO6);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); this.b.use({ uP: this.P, uRing: this.ring, uNR: NR, uNA: NA }); quad();
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fc); this.d.use({ uN: this.N0, uQ2: this.Q0, uNR: NR, uNA: NA }); quad();
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.ff); gl.viewport(0, 0, this.F.w >> hf, this.F.h); this.e.use({ uHf: hf, uP: this.P, uNR: NR, uNA: NA, uSoft: U.uTone[1], uNuc: X.flat() }); quad(); pipe.bindScene();
    }
    const order = V.len(V.sub(cam, X[0])) > V.len(V.sub(cam, X[1])) ? [0, 1] : [1, 0], ell = smooth(MERGE - .3, MERGE + 3.2, t), wave = 1 - smooth(MERGE + 3.5, MERGE + 6.5, t), burst = smooth(MERGE - .16, MERGE + .02, t) * Math.exp(-Math.max(0, t - MERGE) * .9), pop = Math.exp(-(((t - MERGE) / .55) ** 2)), clash = smooth(PASS - 2.6, PASS - .1, t) * (1 - smooth(PASS + .3, PASS + 2.2, t)), hit = Math.exp(-(((t - PASS) / .5) ** 2));
    U.uClash = clash; const warm = smooth(395, 400, t);
    const bulge = (i, part) => {
      const G = gals[i], L = G.look, R = G.R, rel = V.mul(V.sub(X[i], cam), 1 / R), r = f.rect(rel, 1.3); if (!r) return; const a = -this.spin(t, i), c = Math.cos(a), s = Math.sin(a), m = G.rows, rot = [...[0, 1, 2].map(j => m[j] * c + m[3 + j] * s), ...[0, 1, 2].map(j => m[3 + j] * c - m[j] * s), ...m.slice(6)];
      blend.add(); this.c.use({ ...f.rayU, uFwd: f.fwd, uRect: r, uCam: V.mul(rel, -1), uRot: mT(rot), uBulR: L.bulR, uBulC: L.bulC.map((v, i) => v * lerp(1, [1.0, .97, .90][i], warm)), uBar: L.bar, uBul: L.bul, uNuc: L.nuc * (1 + 2.2 * hit), uBox: L.box, uK: k * (1 - .85 * ell), uEll: 0, uPart: part }); quad();
    };
    const body = flash => { // the merged galaxy: a deep, smooth profile, flattened by what is left of the orbit
      if ((flash ? burst : ell) <= .002) return; const R = 8.5, rel = V.mul(V.sub(E, cam), 1 / R), r = f.rect(rel, 14); if (!r) return; blend.add(); this.c.use({ ...f.rayU, uFwd: f.fwd, uRect: r, uCam: V.mul(rel, -1), uRot: mT(BODY), uBulR: [1.12, .94, .74], uBulC: [1, .74, .44], uBar: [1, 0], uBul: .24 * ell * (1 + 2.2 * pop), uNuc: 0, uBox: 0, uK: k, uEll: flash ? 2 : 1, uPart: 2, uGlow: t - MERGE, uFlash: [(2.6 * Math.exp(-(((t - MERGE) / .22) ** 2)) + 1.1) * burst, 0], uNoise: f.noise, uShell: .85 * smooth(MERGE + .2, MERGE + 1.5, t), uDust: 3 * smooth(MERGE + .2, MERGE + 1.6, t) * (1 - .75 * smooth(MERGE + 4, MERGE + 10, t)) }); quad();
    };
    const sheet = i => {
      const G = gals[i], L = G.look, nl = q.sheets > 5 && U.uTone[1] < .6 ? 2 : 1;      // the upper layer gives an intact disc its depth. Later the clouds do
      blend.trans();
      this.s.use({ ...U, uHf: hf, uP: this.F, uG: i, uL: nl, uH: .28, uMapA: W.map[i], uAll: W.all, uMap: L.map * G.R, uDisc: L.disc, uDust: L.dust, uI: L.I * lerp(.82, 1, warm), uWarm: warm, uCore: L.core, uCoreR: L.coreR, uDustK: L.dustK, uSpur: L.spur, uWind: L.wind, uFade: k * wide, uLit: lit, uOld: old * .85, uR0: this.R[0], uR1: this.R[1], uPh: 1 - Math.abs(2 * (ph - Math.floor(ph)) - 1) }); for (let l = 2 - nl; l < 2; l++) { const m = this.net[l && q.sheets > 5 ? 0 : 1]; gl.uniform1i(this.s.u.uLay.loc, l); gl.bindVertexArray(m.v); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0); }
    };
    const clouds = (S, kind, split, K, n) => { this.g.use({ ...U, uPuff: this.puff, uKind: kind, uSplit: split, uK: K, uBase: .10, uMax: kind > 1 ? .0085 : .12, uE: E, uWave: MERGE - .08, uLit: lit, uPx: f.px }); squares(S.vao, Math.floor(S.n * n)); };
    bulge(order[0], 0); if (wide > 0) sheet(order[0]); bulge(order[0], 1); body();
    if (wide > 0) {
      pipe.beginLayer(Math.min(.36, q.layer)); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.SRC_ALPHA, gl.ZERO, gl.SRC_ALPHA); const n = nk, T = f.cam.T, K = k * wide * (1 - .9 * (1 - q.gpts) * smooth(434.0, 435.3, T) * (1 - smooth(436.2, 437.8, T)));             // the few dense clouds of a weak chip would flicker while they rush past the lens
      clouds(this.cloud, 0, 0, .24 * lerp(lerp(1, 1.6, U.uTone[1]), 1.85, U.uTone[2]) * (1 - .42 * smooth(MERGE, MERGE + 2.5, t)) * K / n, n); clouds(this.dust, 1, 0, 2.6 * (1 - smooth(MERGE - .8, MERGE + 1.2, t)) * K / n, n); pipe.endLayer();
    }
    bulge(order[1], 0); if (wide > 0) sheet(order[1]); bulge(order[1], 1); body(1);
    if (wide > 0) { blend.add(); clouds(this.knot, 2, 0, .8 * lk * k * wide, nk); if (t > MERGE - .1 && wave > 0) clouds(this.knot, 3, 0, 1.3 * lk * wave * k * wide, nk); this.p.use({ ...U, uPx: f.px, uRef: 27, uK: .5 / few * lerp(1, 1.25, U.uTone[2]) * k * wide, uLit: lit, uMore: 1 }); for (const i of [0, 1]) { const s = this.stars[i]; gl.uniform1i(this.p.u.uG.loc, i); gl.bindVertexArray(s.vao); gl.uniform1f(this.p.u.uMore.loc, 1); gl.drawArrays(gl.POINTS, 0, Math.floor(s.n * q.gpts * few)); const more = U.uTone[1]; if (more > .02) { gl.uniform1f(this.p.u.uMore.loc, 1.35 * more); gl.drawArrays(gl.POINTS, s.n, Math.floor(s.m * q.gpts * few)); } } }
  }
}
const BODY = [.80, .10, -.59, -.35, .87, -.33, .48, .47, .74].map((v, i, a) => v); { const x = V.norm(BODY.slice(0, 3)), z = V.norm(V.cross(x, BODY.slice(3, 6))), y = V.cross(z, x);[...x, ...y, ...z].forEach((v, i) => { BODY[i] = v; }); }
