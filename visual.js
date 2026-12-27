// INFINITE RAVE • All visuals are computed locally from the live transport and spectrum.
// Audio envelopes are normalized into the same uniforms across all nine scenes.
(() => {
const common = `
precision highp float;
uniform float time, aspect, kick, high, scale;
uniform vec3 tint;
uniform float bass, hat, lead, pad, build, drop, travel, pixel;
const float PI = 3.14159265;
const float TAU = 6.28318531;
mat2 rotate2(float a) { float c=cos(a),s=sin(a); return mat2(c,s,-s,c); }
float sq(float a){return a*a;}
float sat(float a){return clamp(a,0.,1.);}
float hash(vec2 p) {
  vec3 p3 = fract(p.xyx * vec3(.1031,.1030,.0973));
  p3 += dot(p3, p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
  vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1.,0.)), f.x),
             mix(hash(i+vec2(0.,1.)), hash(i+1.), f.x), f.y);
}
`;
const sky = `
varying vec2 screen;
float stars(vec2 p, float seed) {
  vec2 id=floor(p);
  float r=hash(id+seed);
  float d=length(fract(p)-vec2(hash(id+1.37),hash(id+2.69)));
  return (1.-smoothstep(.004,.068,d))*step(.87,r)*(.35+.28*sin(time*1.1+r*195.))+step(.997,r)*.22*exp(-12.*d);
}
void main(){
  vec2 p=(screen-vec2(.5,.405))*vec2(aspect,1.);
  float d=length(p), rad=.242+kick*.009+.009*bass+.018*drop;
  float a = max(0.,d-rad);
  vec2 c=p*vec2(2.,4.)+vec2(travel*.014,0.);
  float fog=.5*noise(c)+.27*noise(c*2.5)+.13*noise(c*5.)+.08*noise(c*10.);
  float glow=.14*exp(-a*2.) + .25*exp(-a*9.) + .35*exp(-a*39.);
  glow+=.23*exp(-abs(p.y-.23)*5.6)*exp(-abs(p.x)*.67);
  vec3 col=vec3(.016,.019,.022)+tint*glow*(fog+.38+.1*pad+.13*build);
  col+=tint*(stars(p*19.,8.)+stars(p*38.,41.)*.54)*(1.+high*.5+hat*.65);
  float scan=mod(p.y*67.,1.);
  float rings=abs(d-rad-.035-.014*lead);
  col+=tint*.11*(1.-smoothstep(0.,.0019,rings));
  vec3 disk=mix(tint,vec3(1.),clamp(.3-p.y*1.75,.0,.85));
  disk*=mix(1.,.5,smoothstep(.02,.25,p.y));
  disk*=1.-smoothstep(-.04,.22,p.y)*.84*(1.-smoothstep(.0,.045,scan-max(.0,p.y*.94)));
  col=mix(col,disk,1.-smoothstep(rad-.001,rad+.001,d));
  col+=.06*(hash(gl_FragCoord.xy)-.5);
  gl_FragColor=vec4(col,1.);
}
`;
const terrain = `
attribute vec2 uv;
varying vec3 v;
float hill(float x, float w){return exp(-x*x*w);}
void main(){
  float x=uv.x, z=uv.y;
  float spread=clamp(aspect/3.65,.54,1.4);
  float X=(x-.5)*aspect/spread;
  vec2 p=vec2(X*1.8,z*4.-travel*.11);
  float n=noise(p)*.43+noise(p*2.45)*.32+noise(p*5.1)*.16+noise(p*12.)*.065+noise(p*34.)*.025;
  float ridge=hill(z-.37,10.)*(hill(X+1.25,3.5)*.27+hill(X-.99,5.8)*.33);
  ridge+=hill(z-.19,65.)*(hill(X+.65,14.)*.18+hill(X-1.86,7.)*.26);
  ridge+=hill(z-.7,36.)*(hill(X+1.92,5.)*.37+hill(X-1.68,3.)*.27);
  float edge=smoothstep(.0,1.1,abs(X));
  float h=(n-.36)*(.17+.29*edge)+ridge*(.54+.84*n);
  h*=1.+.065*kick+.07*high+.04*bass;
  float y=.633+z*z*.72-h;
  v=vec3(X*(108.-z*54.),z*130.,h);
  gl_Position=vec4(x*2.-1.,1.-y*2.,0.,1.);
}
`;
const mesh = `
varying vec3 v;
void main(){
  vec2 g=abs(fract(v.xy-.5)-.5);
  float aa=max(fwidth(v.y),.001);
  float line=1.-smoothstep(.0,.81*aa*scale,g.y);
  float dotmask=1.-smoothstep(.01,.23,g.x);
  float light=clamp(.26+v.z*1.95-v.y*.001,0.,1.);
  float shade=(.7+.3*noise(v.xy*.24))*light;
  float b=(line*.86+dotmask*(.08+line*.48)+.017)*shade;
  b+=.17*exp(-v.y*.085);
  vec3 col=mix(vec3(.011,.014,.017)+tint*b,vec3(1.),max(.0,b-.8)*.58);
  gl_FragColor=vec4(col+.037*(hash(gl_FragCoord.xy)-.5),1.);
}
`;
// Full-screen scenes share world-space coordinates and color management.
// A one-unit square is letterboxed around the central subject on tall screens.
const plane = `
attribute vec2 uv;
varying vec2 screen;
void main(){
  screen=uv;
  gl_Position=vec4(uv.x*2.-1.,1.-uv.y*2.,0.,1.);
}
`;
const world = `
varying vec2 screen;
vec2 pos(){return (screen-.5)*vec2(aspect,-1.)/min(1.,aspect*1.3);}
vec3 accent(){return mix(tint.yzx,tint.zxy,.24);}
float fog(vec2 p){
  mat2 m=mat2(1.68,1.22,-1.22,1.68);
  float a=noise(p)*.5;
  p=m*p+13.; a+=noise(p)*.25;
  p=m*p+13.; a+=noise(p)*.135;
  p=m*p+13.; return a+noise(p)*.08;
}
float dust(vec2 p,float seed){
  vec2 cell=floor(p);
  float r=hash(cell+seed);
  vec2 delta=fract(p)-(.1+.8*vec2(hash(cell+.3),hash(cell+2.81)));
  float d=dot(delta,delta);
  float spot=1./(1.+d*1100.);
  return step(.80,r)*spot*spot*(.7+.3*sin(time+r*320.)+.5*hat)+step(.998,r)*spot*.9;
}
vec3 finish(vec3 c){
  vec2 s=screen*2.-1.;
  float edge=1.-.16*dot(s,s);
  c=max(c,0.);
  c=c/(1.+.32*c);
  return c*edge+vec3(.014,.016,.019)+.032*(hash(gl_FragCoord.xy)-.5);
}
`;

// The bright front of the disc crosses the shadow, while its far half is
// bent into an upper and lower arc. Tangential noise follows the orbital flow.
const blackhole = `
float rings(vec2 v,float spin){
  float r=length(v);
  float u=atan(v.y,v.x)/TAU;
  float f=spin/(.12+r*r);
  vec2 q=vec2(r*31.+.42*sin(6.*v.y-3.*v.x+spin),u*19.-f);
  float streak=.44*noise(q*vec2(2.5,.4))+.3*noise(q)+.26*noise(q*vec2(8.,.7));
  float flame=.4+.9*noise(vec2(2.*r+spin*.2,u*18.-f*.63));
  return (.1+pow(streak,2.1)*2.5)*flame;
}
void main(){
  vec2 p=rotate2(.175+.055*sin(time*.24)+.03*lead)*pos();
  p*=1.-.028*kick-.06*drop;
  float r=length(p), R=.205+.012*bass;
  float d=r-R, ph=travel*.145;
  vec2 warped=p+p*(.048/(.004+r*r));
  vec3 bg=mix(accent(),tint,.56);
  vec3 col=bg*(dust(warped*15.,7.)+dust(warped*32.,56.)*.5);
  col+=bg*sq(fog(warped*2.5+ph*.11))*(.28+.25*pad);
  float side=sat(.48-p.x*.74);
  vec3 hot=mix(tint,mix(vec3(1.),vec3(1.,.42,.12),.3),side*.7);
  float lens=abs(length(p*vec2(1.,p.y>0.?1.:1.56))-R*1.04);
  float streak=rings(p,ph);
  float band=exp(-lens*18.)*(.32+streak);
  col+=hot*band*(.78+side+.33*bass);
  col*=smoothstep(-.002,.002,d);
  col+=hot*.23*exp(-abs(d)*36.);
  col+=mix(hot,vec3(1.),.46)*(1.5+.38*lead)*exp(-abs(d)*325.);
  float y=p.y+.049*exp(-p.x*p.x*5.4);
  float thick=.012+.056*abs(p.x)+.013*build;
  float line=abs(y)/thick;
  vec2 disk=vec2(p.x,y*6.+.25);
  float orbit=rings(disk+vec2(0.,.02),ph);
  float extent=1./(.78+sq(p.x)*1.58);
  float flux=extent*(.74+side*.64)*(1.+.16*high);
  col+=hot*flux*(.15*exp(-.26*line)+.24*exp(-1.4*line));
  col+=hot*flux*orbit*1.35*exp(-line*line);
  col+=mix(hot,vec3(1.),.5)*flux*exp(-line*7.)*(.52+.45*orbit);
  gl_FragColor=vec4(finish(col),1.);
}
`;

// A train of extruded polygonal rings, evaluated in perspective by tracing
// the ray to the nearest face of an infinite octagonal tube.
const tunnel = `
void main(){
  vec2 p=pos();
  float t=travel*.49;
  vec2 center=vec2(sin(t*.57)*.087,sin(t*.71)*.071);
  vec2 ray=p-center;
  float r=max(.0001,length(ray)), a=atan(ray.y,ray.x);
  float turn=.22*sin(time*.24)+.16*t+(.11+.08*lead)/(.4+r);
  float theta=a+turn;
  float sector=TAU/8.;
  float face=floor(theta/sector+.5);
  float angle=theta-sector*face;
  float radius=r*cos(angle);
  float u=tan(angle)*1.2071;
  float z=(.56+.045*kick+.055*drop)/radius;
  float v=z-t*4.2;
  float aa=max(.003,min(.24,fwidth(v)));
  float bar=abs(fract(v+.5)-.5);
  float rail=abs(abs(u)-.462);
  float edge=abs(.5-abs(u));
  vec3 cyan=vec3(.08,.71,1.);
  vec3 mag=vec3(1.,.13,.52);
  vec3 faceTint=mix(tint,mix(cyan,mag,.5+.5*sin(theta*2.)),.61);
  float rings=exp(-bar*13.)*.32+(1.-smoothstep(.01,.01+aa,bar))*.85;
  float bloom=exp(-rail*27.)*.64+exp(-edge*20.)*.25;
  float beam=exp(-rail*152.)*(1.85+lead*.64);
  vec3 col=(vec3(.024,.019,.052)+faceTint*.029)*(1.+.4*cos(u*34.));
  col+=faceTint*(bloom+beam)*(1.+.16*bass);
  col+=mix(faceTint,vec3(1.),.21)*rings*(.88+.38*build);
  float panels=step(.84,hash(vec2(floor(v*5.),face+floor(19.*u))));
  float marks=step(.29,abs(u))*step(abs(u),.41)*panels;
  col+=faceTint*marks*(.29+.43*hat);
  float v2=abs(fract(v*.33+.01+t*.72)-.5);
  float flare=exp(-v2*42.)*exp(-abs(abs(u)-.27)*24.);
  col+=vec3(1.)*flare*(1.2+.4*high);
  col*=smoothstep(.022,.25,r)*(.6+.53*smoothstep(.1,.6,r));
  col+=mix(cyan,tint,.35)*(.46+.28*kick)*exp(-r*6.);
  col+=vec3(.9,1.,1.)*exp(-r*42.)*(1.9+drop);
  gl_FragColor=vec4(finish(col),1.);
}
`;

// Kaleidoscopic 3D distance estimator. Repeated coordinate folds turn an
// octahedral cell into a carved crystal. Edge gleam is built up along the ray.
const fractal = `
vec2 crystal(vec3 p,mat2 spin){
  float fold=1.;
  float trap=20.;
  for(int i=0;i<4;i++){
    p=abs(p);
    if(p.x<p.y)p.xy=p.yx;
    if(p.y<p.z)p.yz=p.zy;
    if(p.x<p.y)p.xy=p.yx;
    p.xy=spin*p.xy;
    p=p*2.12-vec3(.88,.66,.17);
    trap=min(trap,abs(p.z)+abs(p.y)*.16);
    fold*=2.12;
  }
  return vec2((length(p)-.78)/fold,trap);
}
void main(){
  vec2 uv=pos();
  float t=travel*.16;
  float radius=length(uv);
  float sector=PI/4.;
  float phi=abs(mod(atan(uv.y,uv.x)+.34*t,sector)-.5*sector);
  vec2 mirror=radius*vec2(cos(phi),sin(phi));
  vec2 view=vec2(abs(mod(mirror.x+.47,.94)-.47),mirror.y);
  vec3 ro=vec3(0.,0.,-2.4+.12*kick+.19*build);
  vec3 rd=normalize(vec3(view-vec2(.18,.21),.78));
  mat2 roll=rotate2(t*.44+.15), yaw=rotate2(t*.71+.4);
  mat2 spin=rotate2(-.52+.16*sin(t*.6)+.04*lead);
  rd.xy=roll*rd.xy;
  rd.xz=yaw*rd.xz; ro.xz=yaw*ro.xz;
  float dist=1., glow=0., trap=1., nearD=1.;
  float maxD=3.75;
  float epsilon=.003+pixel*.3;
  int hit=0;
  for(int i=0;i<28;i++){
    vec3 p=ro+dist*rd;
    vec2 cell=crystal(p,spin);
    float d=cell.x;
    glow+=.018/(.015+abs(d));
    if(d<nearD){nearD=d;trap=cell.y;}
    if(d<epsilon){hit=1;break;}
    if(dist>maxD)break;
    dist+=d;
  }
  float hue=.5+.5*sin(9.*trap+time*.16+dist*3.+radius*14.);
  vec3 jewel=mix(vec3(.32,.12,.96),mix(vec3(1.,.16,.52),tint,.56),hue);
  jewel=mix(jewel,vec3(.12,.86,1.),.22+.22*cos(view.y*18.+t));
  vec3 col=jewel*glow*(.091+.028*high);
  if(hit==1){
    float rim=exp(-trap*45.);
    col+=mix(jewel,vec3(1.),.23)*(rim*1.35+.23+.16*bass)*exp(-abs(dist-1.7));
  }
  col+=jewel*exp(-length(uv)*3.)*(.16+.12*pad+.14*drop);
  col+=accent()*dust(uv*18.,6.)*.34;
  col*=1.-.62*smoothstep(.26,1.3,radius);
  gl_FragColor=vec4(finish(col),1.);
}
`;

// Each point has its own 3D displacement and perspective projection. Near
// points become larger and more diffuse, resembling a macro lens over water.
const oceanSky = `
void main(){
  vec2 p=pos();
  float f=exp(-abs(p.y-.17)*7.);
  vec3 col=mix(tint,vec3(.05,.34,.91),.74)*f*(.078+.104*pad);
  col+=mix(accent(),vec3(.28,.74,1.),.65)*dust(p*13.,32.)*.38;
  gl_FragColor=vec4(finish(col),1.);
}
`;
const oceanPoints = `
attribute vec2 uv;
varying vec3 light;
void main(){
  vec2 j=vec2(hash(uv*946.),hash(uv*753.))-.5;
  float z=1.02+7.4*sq(uv.y+.002*j.y);
  float x=(uv.x-.5+.00035*j.x)*z*aspect*1.11;
  float t=travel*.52;
  float h=sin(x*1.8+z*2.+t)*.15+cos(z*4.4-x*1.4-t)*.08;
  h+=.19*sin(z*2.6-.65*x-t*.63)+.065*sin(6.*x+z*3.+t*1.2);
  h+=.035*noise(vec2(x,z)*5.+t);
  float y=h*(1.12+.34*bass+.13*kick)-.75;
  float depth=1./z;
  vec2 xy=vec2(x*depth/aspect,y*depth+.20);
  gl_Position=vec4(2.*xy,0.,1.);
  float sparkle=step(.982,j.x+.5)*(.4+hat);
  float crest=smoothstep(-.29,.38,h);
  gl_PointSize=max(1.,scale*(.77+depth*3.25+sparkle*2.7+.32*lead));
  vec3 water=mix(vec3(.07,.18,.78),vec3(.16,.97,.99),crest);
  vec3 hue=mix(water,tint,.38+.22*sin(x*.74+t*.4));
  float luminance=(.18+crest*crest*1.35+sparkle*1.45)*(.45+.5*depth+.18*drop);
  light=mix(hue,vec3(1.),sparkle*.4)*luminance*smoothstep(0.,.16,1.-uv.y)*smoothstep(.0,.17,uv.y);
}
`;
const pointFragment = `
varying vec3 light;
void main(){
  vec2 p=gl_PointCoord*2.-1.;
  gl_FragColor=vec4(light*sq(max(0.,1.-dot(p,p))),1.);
}
`;
// Ribbed turbine. Independent races rotate against one another around
// the hot core. The bevel and specular response follow each race.
const industrial = `
void main(){
  vec2 p=pos()*1.1;
  float t=travel*.3;
  p*=1.-.037*kick;
  float r=length(p);
  float a=atan(p.y,p.x);
  float raw=(r-.148)*8.;
  float row=floor(raw);
  float v=fract(raw);
  float side=mod(row,2.)*2.-1.;
  float blades=max(8.,(row+2.)*5.)*2.;
  float phase=t*side/(row+3.);
  float turn=(a+phase)/TAU*blades+side*.45*v;
  float blade=floor(turn);
  float u=fract(turn);
  float bx=abs(u-.5), by=abs(v-.5);
  float panel=max(bx-.44,by-.39);
  float bevel=max(0.,1.-abs(panel+.04)*26.);
  float spec=pow(abs(cos(a*2.+v*.71-.2*side+t*.34)),4.);
  float rib=(.5+.5*sin(TAU*v*17.))*step(.34,by);
  float brushed=hash(vec2(floor(r*700.),floor(a*4.)));
  vec3 metal=vec3(.48,.53,.58)*(.21+.67*spec+.09*brushed+.05*rib);
  vec3 col=metal*(.11+.73*step(panel,0.)+bevel*.93);
  col*=.46+.63*smoothstep(.0,.3,u);
  vec3 ember=mix(vec3(1.,.21,.018),tint,.32);
  float slots=step(.18,v)*step(v,.77)*step(.24,bx)*step(bx,.33);
  float lit=step(.63,hash(vec2(blade,row)));
  float slit=exp(-abs(v-.03)*56.);
  col+=ember*(slots*lit*(.5+high)+slit*(1.1+.35*hat));
  col+=vec3(.44,.59,.76)*exp(-abs(by-.355)*135.)*.56;
  col*=.97/(.91+.86*r*r);
  float core=r/(.142+.01*bass);
  vec3 plasma=ember*(.1+.8*pow(core,4.)+.31*abs(cos(a*12.+t*8.)));
  plasma+=vec3(1.,.83,.64)*exp(-core*3.)*(2.+bass);
  col=mix(plasma,col,smoothstep(.98,1.,core));
  col+=ember*(.24+.21*build)*exp(-max(0.,r-.14)*7.);
  col+=mix(ember,vec3(1.),.46)*exp(-abs(core-1.)*43.)*(1.16+lead);
  col+=ember*exp(-abs(p.y)*170.-abs(p.x)*1.2)*(.29+.53*drop);
  gl_FragColor=vec4(finish(col),1.);
}
`;

// Deform a closed sphere in object space. Analytical normals remain smooth
// even at the level of individual vertices. A virtual strip-light studio
// provides a high-contrast environment for the reflected ray.
const chromeSky = `
void main(){
  vec2 p=pos();
  float halo=exp(-length(p*vec2(.82,1.2))*3.);
  float glint=exp(-abs(p.y+.355)*24.-abs(p.x)*2.1);
  vec3 col=mix(tint,accent(),.45)*halo*(.61+.15*pad);
  col+=tint*.43*glint;
  col*=1.-.88*exp(-length((p+vec2(0.,.367))*vec2(1.,6.))*4.);
  gl_FragColor=vec4(finish(col),1.);
}
`;
const chromeBody = `
attribute vec2 uv;
varying vec3 P,N;
void main(){
  float t=travel*.56;
  vec2 a=uv*vec2(TAU,PI);
  vec3 q=vec3(sin(a.x)*sin(a.y),cos(a.y),cos(a.x)*sin(a.y));
  vec3 l=vec3(3.4,1.3,1.4), m=vec3(.97,4.3,1.8), n=vec3(1.1,1.8,5.7);
  float x=dot(l,q)-t;
  float y=dot(m,q)+.88*t+.24*lead;
  float z=dot(n,q)+.59*t;
  float r=.93+.23*sin(x)+.13*cos(y)+.093*sin(z)+.065*bass+.047*kick;
  vec3 g=.23*cos(x)*l-.13*sin(y)*m+.093*cos(z)*n;
  vec3 norm=normalize(q*r-g+q*dot(q,g));
  vec3 squash=vec3(1.25+.14*sin(t*.41),.82,.91);
  P=q*r*squash;
  N=norm/squash;
  mat2 rotation=rotate2(.28*sin(t*.47)+.3);
  P.xy=rotation*P.xy;
  N.xy=rotation*N.xy;
  P.z-=3.8;
  float f=1.39*min(1.,aspect*.72);
  gl_Position=vec4(P.xy*f*vec2(2./aspect,2.),-P.z-3.8,-P.z);
}
`;
const chromeMetal = `
varying vec3 P,N;
void main(){
  vec3 norm=normalize(N), incident=normalize(P);
  vec3 refl=reflect(incident,norm);
  float rim=pow(1.-sat(-dot(norm,incident)),2.);
  float y=dot(refl,vec3(.23,.925,-.301));
  float x=dot(refl,vec3(.95,-.25,.17));
  float band1=smoothstep(-.32,-.308,y)-smoothstep(.015,.025,y);
  float band2=smoothstep(.61,.625,y)-smoothstep(.68,.73,y);
  float pane=smoothstep(.94,.96,abs(x));
  vec3 tint2=mix(tint,vec3(.15,.49,.91),.67+.21*refl.y);
  vec3 col=vec3(.03,.034,.041)+tint2*(.24+.21*refl.y);
  col+=vec3(.94,1.,1.)*band1*sat(.93-.86*refl.z);
  col+=vec3(.86,.95,1.)*band2*1.47;
  col+=mix(tint,vec3(1.),.6)*pane*1.58;
  col+=vec3(.94,1.,1.)*.7*exp(-abs(y+.34)*15.);
  col+=tint*(.68+.4*high)*exp(-abs(y-.19)*28.);
  col+=tint*(.48+drop*.64)*rim;
  col+=vec3(1.)*pow(sat(dot(refl,normalize(vec3(.41,.64,.53)))),34.)*3.;
  gl_FragColor=vec4(col/(1.+.29*col),1.);
}
`;

const glitch = `
float display(vec2 p,float clock){
  float x=p.x, y=p.y;
  float row=hash(vec2(floor(y*110.),clock));
  float rate=.62+.36*sin(x*6.+1.7*clock)+.32*cos(x*33.+3.*clock);
  float cell=hash(vec2(floor(x*54.),clock));
  float peak=sat(rate*.5+cell*.28)*(.39+.13*bass)/(1.+x*x*.66);
  float strip=step(abs(y),peak)*step(.43,cell);
  strip*=.51+.45*step(.34,fract(x*54.));
  strip*=.6+.4*step(.22,fract(y*118.));
  float trace=sin(x*15.+travel*4.)*.12+sin(x*52.+6.*travel)*.044;
  trace*=.7+.54*lead;
  float beam=exp(-abs(y-trace)*204.);
  float rowShift=hash(vec2(floor(y*46.),clock));
  float blocks=step(.86,rowShift)*step(.68,hash(vec2(floor(x*9.),rowShift)));
  float noiseBars=step(.91,row)*hash(vec2(floor(x*70.),row));
  return .49*strip+beam*1.61+blocks*(.41+hat)+noiseBars*.69;
}
void main(){
  vec2 p=pos();
  float clock=floor(travel*4.);
  float band=noise(vec2(floor(p.y*16.),travel*3.));
  p.x+=step(.67,band)*(.2+.41*kick)*(band-.77);
  float offset=.004+.008*hat+.018*build;
  vec3 rgb=vec3(display(p+vec2(offset,0.),clock),display(p,clock),display(p-vec2(offset,0.),clock));
  vec3 col=mix(tint*rgb.g,rgb,.66);
  col+=vec3(.06,.44,.59)*(.14+.06*high)*exp(-abs(p.y)*4.);
  vec2 grid=abs(fract(p*vec2(10.,10.))-.5);
  col+=tint*step(.475,max(grid.x,grid.y))*.059;
  col+=tint*step(.46,min(grid.x,grid.y))*.35;
  col*=.89+.11*sin(gl_FragCoord.y*2.3);
  col+=vec3(.1,.66,.93)*exp(-abs(p.y)*320.)*(.8+.36*drop);
  gl_FragColor=vec4(finish(col),1.);
}
`;

const cosmos = `
void main(){
  vec2 p=pos(), skyPos=rotate2(-.2)*p;
  vec2 q=skyPos*3.+vec2(.037*travel,.11*sin(time*.26));
  float cloud=fog(q+fog(q*.7));
  float density=(.31+.14*pad)*exp(-abs(skyPos.y-.1)*2.8);
  vec3 gas=mix(vec3(.12,.13,.62),vec3(1.,.29,.19),sat(cloud*2.5-.74));
  gas=mix(gas,tint,.22);
  vec3 col=gas*density*(.17+sq(cloud)*2.6);
  vec2 stars=(p+vec2(time*.006,0.));
  col+=vec3(.81,.88,1.)*(dust(stars*32.,.85)+dust(stars*16.,3.4));
  vec2 d=rotate2(-.32)*(p-vec2(.0,.021));
  float r=length(d), R=.284+.008*kick+.014*bass;
  float atmosphere=exp(-abs(r-R)*34.);
  vec3 sun=normalize(vec3(-.82,.35,-.52));
  float glow=sat(dot(d/max(.001,r),sun.xy)+.21);
  vec3 blue=mix(vec3(.21,.53,1.),tint,.5);
  col+=blue*atmosphere*(.26+glow*.84+.19*lead);
  vec2 rp=d*vec2(1.,5.7);
  float rd=length(rp);
  float ring=(smoothstep(.354,.395,rd)-smoothstep(.61,.68,rd));
  ring*=.61+.18*sin(rd*270.)+.15*sin(rd*125.)+.16*noise(vec2(rd*690.,1.));
  ring*=1.-.88*(smoothstep(.47,.475,rd)-smoothstep(.495,.498,rd));
  vec3 belt=mix(tint,vec3(1.,.71,.47),.49)*ring*(.84+.27*high);
  if(d.y>=0.)col+=belt;
  if(r<R){
    vec3 n=vec3(d/R,sqrt(max(0.,1.-sq(r/R))));
    float sunlit=sat(dot(n,sun));
    float rim=pow(1.-n.z,2.);
    float beltNoise=fog(vec2(n.y*18.+noise(n.xy*3.),n.x*2.+time*.061+n.z));
    col=blue*vec3(.22,.29,.44)*(.12+.24*beltNoise);
    col+=mix(blue,vec3(.81,.43,.23),beltNoise)*sunlit*(.4+beltNoise*1.6);
    col+=mix(blue,vec3(1.),.53)*rim*(.17+1.76*glow);
  }
  if(d.y<0.)col+=belt;
  vec2 lamp=vec2(-.31,.119)+vec2(.021*sin(time*.2),0.);
  float l=length(d-lamp);
  col+=vec3(.81,.92,1.)*exp(-l*41.)*(2.+.7*drop);
  col+=blue*exp(-abs(d.y-lamp.y)*600.-abs(d.x-lamp.x)*3.)*.89;
  gl_FragColor=vec4(finish(col),1.);
}
`;
const scenes = [
  ['horizon','Horizon','日落山脊'],
  ['blackhole','Event Horizon','引力黑洞'],
  ['tunnel','Neon Tunnel','霓虹隧道'],
  ['fractal','Fractal Mind','迷幻分形'],
  ['ocean','Particle Ocean','粒子海洋'],
  ['industrial','Industrial Core','工业核心'],
  ['chrome','Liquid Chrome','液态金属'],
  ['glitch','Digital Chaos','数字故障'],
  ['cosmos','Cosmic Drift','星际漂流']
].map(([id,name,cn])=>({id,name,cn}));

function grid(nx,ny,points=false){
  const data=new Float32Array(points?2*nx*ny:(4*(nx+1)+4)*ny-2);
  let k=0;
  for(let j=0;j<ny;j++){
    if(!points && j){data[k++]=0;data[k++]=j/ny}
    for(let i=0;i<(points?nx:nx+1);i++){
      data[k++]=i/nx;data[k++]=j/ny;
      if(!points){data[k++]=i/nx;data[k++]=(j+1)/ny}
    }
    if(!points){data[k++]=1;data[k++]=(j+1)/ny}
  }
  return data;
}
function renderer(gl){
  const cache = new Map(), assets=[];
  const planeData=[0,0,1,0,0,1,1,1];
  function program(vert,frag,data,mode=gl.TRIANGLE_STRIP){
    const prog=gl.createProgram();
    for(const [kind,code] of [[gl.VERTEX_SHADER,vert],[gl.FRAGMENT_SHADER,frag]]){
      const shader=gl.createShader(kind);
      const header=kind===gl.FRAGMENT_SHADER?'#extension GL_OES_standard_derivatives : enable\n':'';
      gl.shaderSource(shader,header+common+code);gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(prog,shader);gl.deleteShader(shader);
    }
    gl.bindAttribLocation(prog,0,'uv');gl.linkProgram(prog);
    if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
    const names=['time','aspect','kick','high','scale','bass','hat','lead','pad','build','drop','travel','pixel'];
    const uniforms=names.map(n=>[n,gl.getUniformLocation(prog,n)]).filter(([,loc])=>loc!==null);
    const tintLocation=gl.getUniformLocation(prog,'tint');
    const buffer=gl.createBuffer(), count=data.length/2;
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,data instanceof Float32Array? data : new Float32Array(data),gl.STATIC_DRAW);
    assets.push({prog,buffer});
    return u=>{
      gl.useProgram(prog);
      for(const [n,loc] of uniforms)gl.uniform1f(loc,u[n]);
      if(tintLocation)gl.uniform3fv(tintLocation,u.tint);
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
      gl.drawArrays(mode,0,count);
    };
  }
  const full=frag=>program(plane,world+frag,planeData);
  function create(id){
    if(id==='horizon'){
      const skyDraw=program(plane,sky,planeData), land=program(terrain,mesh,grid(400,112));
      return u=>{skyDraw(u);land(u)};
    }
    if(id==='ocean'){
      const ocean=full(oceanSky);
      const dots=program(oceanPoints,pointFragment,grid(704,302,true),gl.POINTS);
      return u=>{
        ocean(u);
        gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
        dots(u);
        gl.disable(gl.BLEND);
      };
    }
    if(id==='chrome'){
      const env=full(chromeSky), body=program(chromeBody,chromeMetal,grid(136,90));
      return u=>{
        env(u);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.DEPTH_TEST);
        body(u);
        gl.disable(gl.DEPTH_TEST);
      };
    }
    return full(({blackhole,tunnel,fractal,industrial,glitch,cosmos})[id]);
  }
  cache.set('horizon',create('horizon'));
  return {
    draw(id,u){
      if(gl.isContextLost())return;
      if(!cache.has(id)){
        try{cache.set(id,create(id))}
        catch(err){
          console.warn('Scene unavailable: '+id,err);
          cache.set(id,cache.get('horizon'));
        }
      }
      gl.viewport(0,0,gl.canvas.width,gl.canvas.height);
      cache.get(id)(u);
    },
    dispose(){
      for(const {prog,buffer} of assets){gl.deleteBuffer(buffer);gl.deleteProgram(prog)}
      cache.clear();
    }
  };
}
// A lighter CPU alternative for devices without a WebGL driver.
function landscape(canvas){
  const ctx=canvas.getContext('2d');
  return (t,k,h,col,s)=>{
    const w=canvas.width,H=canvas.height,c='rgb('+col.map(x=>Math.round(x*255)).join(',')+')';
    ctx.fillStyle='#08090a';ctx.fillRect(0,0,w,H);ctx.fillStyle=c;
    for(let i=0;i<320;i++){ctx.globalAlpha=.25+.2*Math.sin(i+t);ctx.fillRect(w*(.5+.5*Math.sin(3*i*i)),H*(.4+.4*Math.sin(i*21)),s,s)}
    ctx.globalAlpha=1;ctx.shadowBlur=H*.25;ctx.shadowColor=c;
    ctx.beginPath();ctx.arc(w/2,H*.4,H*(.24+k*.008),0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;
    ctx.fillStyle='#090b09';ctx.strokeStyle=c;ctx.lineWidth=.65*s;
    for(let j=0;j<76;j++){
      const z=j/75;
      ctx.beginPath();ctx.moveTo(0,H);
      for(let i=0;i<=380;i++){
        const x=i/380-.5, phase=z*7.-t*.32;
        const peak=.69+.22*Math.sin(24*x+phase)+.12*Math.sin(58*x+phase)+.052*Math.sin(150*x-phase)+.03*Math.sin(280*x+phase);
        ctx.lineTo(i*w/380,H*(.62+.895*z*z-peak*(.055+Math.abs(Math.sin(x*4.))*.4)*(1+k*.065)));
      }
      ctx.lineTo(w,H);ctx.fill();ctx.globalAlpha=.78-.5*z;ctx.stroke();ctx.globalAlpha=1;
    }
  }
}
// The 2D path intentionally uses simpler silhouettes and fewer particles.
// It keeps each selection distinct when WebGL is disabled or unavailable.
function fallback(canvas){
  const ctx=canvas.getContext('2d');
  const horizon=landscape(canvas);
  const tau=Math.PI*2;
  const {sin,cos,abs}=Math;
  const ellipse=(x,y,rx,ry=rx,fill=false)=>{
    ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,tau);
    if(fill)ctx.fill();else ctx.stroke();
  };
  return {draw(id,u){
    const {travel:t,kick:k,bass,hat,lead,pad,high,build,drop,scale,tint}=u;
    if(id==='horizon'){
      horizon(t,k+bass*.4,high,tint,scale);
      return;
    }
    const W=canvas.width,H=canvas.height;
    const unit=Math.min(H,W*1.3), span=W/unit;
    const color='rgb('+tint.map(x=>Math.round(x*255)).join(',')+')';
    ctx.save();
    ctx.fillStyle='#06070b';ctx.fillRect(0,0,W,H);
    ctx.translate(W/2,H/2);ctx.scale(unit,unit);
    ctx.lineWidth=1.3/unit;
    const halo=(x,y,r,strength,c=color)=>{
      const g=ctx.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,c);g.addColorStop(1,'transparent');
      ctx.fillStyle=g;ctx.globalAlpha=strength;
      ctx.fillRect(x-r,y-r,2*r,2*r);
      ctx.globalAlpha=1;
    };
    halo(0,0,.84,.21+pad*.09);
    ctx.fillStyle=color;
    for(let i=1;i<410;i++){
      ctx.globalAlpha=.4+.21*sin(i+t)+.21*hat;
      ctx.fillRect(span*.5*sin(3*i*i),H/(2*unit)*sin(i*21),1/unit,1/unit);
    }
    ctx.globalAlpha=1;ctx.strokeStyle=color;
    if(id==='cosmos'||id==='blackhole'){
      const hole=id==='blackhole';
      const r=(hole ? .2:.27)+k*.009+.012*bass;
      ctx.rotate(hole ? .19+sin(t*.11)*.05:-.27);
      halo(0,0,.42,.57);
      const finish=ctx.createRadialGradient(-.59*r,-.8*r,.005,0,0,r);
      finish.addColorStop(0,'#fff');finish.addColorStop(.24,color);
      finish.addColorStop(.49,'#131732');finish.addColorStop(1,'#050814');
      ctx.fillStyle=hole?'#010102':finish;
      ctx.shadowBlur=unit*.04;ctx.shadowColor=color;
      ellipse(0,0,r,r,true);ellipse(0,0,r);
      ctx.shadowBlur=0;
      for(let i=0;i<52;i++){
        const radius=hole ? .21+i*.025:.36+i*.0057;
        ctx.globalAlpha=.13+.11*sin(i*3.7+t*.27)+high*.09;
        ctx.beginPath();
        ctx.ellipse(0,0,radius,radius*(hole ? .064:.195),0,0,Math.PI);
        ctx.stroke();
        if(radius>r){
          const gap=Math.asin(r/radius);
          ctx.beginPath();
          ctx.ellipse(0,0,radius,radius*(hole ? .064:.195),0,Math.PI,Math.PI*1.5-gap);
          ctx.stroke();
          ctx.beginPath();
          ctx.ellipse(0,0,radius,radius*(hole ? .064:.195),0,Math.PI*1.5+gap,tau);
          ctx.stroke();
        }
      }
      if(!hole)halo(-.224,-.158,.086,.92,'#fbfaff');
    }else if(id==='tunnel'){
      ctx.rotate(t*.07);ctx.lineWidth=.0036;
      halo(0,0,.17,.86,'#b1faff');
      for(let i=0;i<16;i++){
        const z=((i+t*2)%16)/16;
        const radius=(.031+z*z*z*span)*(.87+.15*k);
        ctx.globalAlpha=.06+.85*z;
        ctx.beginPath();
        for(let j=0;j<8;j++){
          const a=j*tau/8;
          ctx.lineTo(cos(a)*radius,sin(a)*radius);
        }
        ctx.closePath();ctx.strokeStyle=i%2?color:'#fb95db';ctx.stroke();
      }
      for(let j=0;j<8;j++){
        ctx.rotate(tau/8);ctx.globalAlpha=.45+.31*lead;
        ctx.fillStyle=j%2?'#82e8ff':color;
        ctx.fillRect(.04,0,span,.0044);
      }
    }else if(id==='fractal'){
      for(let i=0;i<8;i++){
        ctx.rotate(tau/8);ctx.save();ctx.rotate(t*.09);
        for(let j=0;j<46;j++){
          let x=.26+sin(t*.27+j*.15)*.15;
          ctx.strokeStyle=j%2?'#b4a1ff':color;
          ctx.globalAlpha=.23+.15*cos(j*.41+t)+.12*high;
          const a=.15*sin(t*.41+j*.26);
          ctx.beginPath();
          for(let b=0;b<5;b++){
            const angle=a+b*tau/5;
            ctx.lineTo(x+cos(angle)*(.18+.02*k),sin(angle)*.2);
          }
          ctx.closePath();ctx.stroke();
        }
        ctx.restore();
      }
    }else if(id==='ocean'){
      for(let j=0;j<44;j++){
        const z=j/44;
        ctx.globalAlpha=.42+z*.53;
        ctx.fillStyle=j%3?color:'#77e7ff';
        const size=(.0019+.0026*z)*(1.+hat*.4);
        for(let i=0;i<290;i++){
          const x=(i/290-.5)*span;
          const wave=sin(x*4.+z*9.+t*.7)*.12+sin(z*17.-x*6.-t*.4)*.08;
          ctx.fillRect(x,.59*z*z-.16+wave*(.57+z+.07*k),size,size);
        }
      }
    }else if(id==='industrial'){
      for(let j=0;j<12;j++){
        const r=.13+j*.089,n=12+j*5;
        ctx.strokeStyle=j%2?'#859199':color;
        ctx.globalAlpha=.5+.12*lead;
        ctx.lineWidth=.003;ellipse(0,0,r);
        ctx.lineWidth=.026;
        for(let i=0;i<n;i++){
          const a=i*tau/n+(j%2 ? .26:-.21)*t;
          ctx.beginPath();ctx.arc(0,0,r+.043,a,a+4.8/n);ctx.stroke();
        }
      }
      halo(0,0,.23+.038*drop,.96,'#ff9e39');
      halo(0,0,.12+.012*k,.98,'#fff9eb');
    }else if(id==='chrome'){
      ctx.rotate(.33*sin(t*.16));
      const metal=ctx.createLinearGradient(-.1,-.29,.1,.27);
      ['#e3f1ff','#102233','#677b89','#effaff','#071325',color,'#0c1523','#f9fdfd'].forEach((c,i)=>metal.addColorStop(i/7,c));
      ctx.beginPath();
      for(let i=0;i<240;i++){
        const a=i*tau/240;
        const r=.29+.083*sin(a*3.+t*.61)+.032*sin(a*5.-t*.71)+.023*bass;
        ctx.lineTo(r*cos(a)*1.48,r*sin(a));
      }
      ctx.closePath();ctx.fillStyle=metal;ctx.fill();
      ctx.strokeStyle='#d0effa';ctx.stroke();
    }else{
      const count=Math.ceil(span*97);
      for(let i=0;i<count;i++){
        const x=(i-count/2)*.0103;
        const y=.047*sin(x*66+t*3.)+.12*sin(x*14+t*4);
        const h=abs(sin(x*22+t)*cos(x*37-t*2))*(.26+.12*k+.05*build);
        ctx.globalAlpha=.39;ctx.fillStyle=color;
        ctx.fillRect(x,-h,.008,h*2);
        ctx.globalAlpha=.87;
        ctx.fillStyle='#63ebff';ctx.fillRect(x+.011,y,.01,.015);
        ctx.fillStyle='#ff66ce';ctx.fillRect(x-.011,y,.01,.015);
        ctx.fillStyle='#fff';ctx.fillRect(x,y,.01,.021);
      }
    }
    ctx.restore();
  }};
}
window.RaveView=class RaveView{
  static scenes=scenes;
  constructor(canvas){
    this.scene='horizon';
    this.last=0;this.kick=0;this.boost=0;
    this.lastElapsed=0;this.dirty=true;
    this.reduced=matchMedia('(prefers-reduced-motion: reduce)');
    try{
      const gl=canvas.getContext('webgl',{antialias:false,alpha:false,depth:true});
      if(!gl||!gl.getExtension('OES_standard_derivatives'))throw Error('WebGL unavailable');
      this.renderer=renderer(gl);
      this.lost=e=>e.preventDefault();
      this.restore=()=>{
        gl.getExtension('OES_standard_derivatives');
        this.renderer=renderer(gl);this.dirty=true;
      };
      canvas.addEventListener('webglcontextlost',this.lost);
      canvas.addEventListener('webglcontextrestored',this.restore);
    }catch(err){
      console.warn('Using 2D visualizer',err);
      if(!canvas.getContext('2d')){
        const copy=canvas.cloneNode();canvas.replaceWith(copy);canvas=copy;
      }
      this.renderer=fallback(canvas);this.slow=true;
    }
    this.canvas=canvas;
    this.observer=new ResizeObserver(()=>this.dirty=true);
    this.observer.observe(canvas);
  }
  setScene(id){
    this.scene=scenes.some(s=>s.id===id)?id:'horizon';
    this.dirty=true;
  }
  // Video encoders expect a constant frame size. Lock to even dimensions,
  // including when recording begins before the first visual has been drawn.
  lockSize(){
    const c=this.canvas;
    const w=c.clientWidth||c.width,h=c.clientHeight||c.height;
    const d=Math.min(devicePixelRatio,2,1920/w,1080/h);
    this.locked={width:2*Math.max(1,Math.round(w*d/2)),height:2*Math.max(1,Math.round(h*d/2))};
    c.width=this.locked.width;c.height=this.locked.height;
    this.dirty=true;
  }
  unlockSize(){
    this.locked=null;this.dirty=true;
  }
  dispose(){
    this.observer.disconnect();
    if(this.lost)this.canvas.removeEventListener('webglcontextlost',this.lost);
    if(this.restore)this.canvas.removeEventListener('webglcontextrestored',this.restore);
    this.renderer.dispose?.();
  }
  draw(now,playing,elapsed,treble,color,signals={}){
    if(!this.dirty && (!playing||this.reduced.matches||now-this.last<(this.slow?55:30)))return;
    const c=this.canvas;
    const width=c.clientWidth,height=c.clientHeight;
    if(!width||!height)return;
    const area=this.scene==='fractal'?560000:this.slow?940000:1900000;
    const d=this.locked ? this.locked.width/width :
      Math.min(devicePixelRatio,2,2400/width,Math.sqrt(area/(width*height)));
    const w=this.locked?.width??Math.max(1,Math.round(width*d));
    const h=this.locked?.height??Math.max(1,Math.round(height*d));
    if(c.width!==w||c.height!==h){c.width=w;c.height=h}
    const dt=Math.min(.1,Math.max(0,elapsed-this.lastElapsed));
    if(elapsed<this.lastElapsed)this.boost=0;
    this.lastElapsed=elapsed;
    const {bass=0,hat=0,lead=0,pad=0,build=0,drop=0}=signals;
    this.boost+=dt*(build*1.6+drop*.84);
    this.renderer.draw(this.scene,{
      time:elapsed,aspect:w/h,kick:this.kick,high:treble,scale:d,tint:color,
      bass,hat,lead,pad,build,drop,travel:elapsed+this.boost,pixel:1/h
    });
    this.kick*=Math.exp(-Math.max(.033,dt)*9.8);
    this.last=now;this.dirty=false;
    return true;
  }
};
})();
