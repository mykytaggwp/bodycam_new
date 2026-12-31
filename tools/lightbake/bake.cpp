// Запекание света: трассировка путей по геометрии уровня. 10 каналов (солнце или луна, 8 ламп, небо) пишутся отдельно.
#include <cstdio>
#include <cstdlib>
#include <cmath>
#include <cstring>
#include <vector>
#include <algorithm>
#include <thread>
#include <atomic>
using namespace std;
struct V{float x,y,z;V():x(0),y(0),z(0){}V(float a,float b,float c):x(a),y(b),z(c){}V operator+(V o)const{return{x+o.x,y+o.y,z+o.z};}V operator-(V o)const{return{x-o.x,y-o.y,z-o.z};}V operator*(float k)const{return{x*k,y*k,z*k};}float&operator[](int i){return(&x)[i];}float operator[](int i)const{return(&x)[i];}};
static inline float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}static inline V cross(V a,V b){return{a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}static inline V norm(V a){float l=sqrtf(dot(a,a));return l>0?a*(1/l):a;}
const int CH=10;
struct Tri{V a,e1,e2;float alb;};struct Node{V lo,hi;int l,n;};
vector<Tri>T;vector<Node>N;vector<int>ord;
bool oneFloor=false; // один этаж: лампы светят на всю высоту
struct Lamp{int ch;V p;float r;V d;float cone,power,len,skip;};vector<Lamp>L;V moonD;float moonP,sky,floorH=0,glowK=0;
void bounds(int i,V&lo,V&hi){V p[3]={T[i].a,T[i].a+T[i].e1,T[i].a+T[i].e2};for(auto&q:p)for(int k=0;k<3;k++){lo[k]=min(lo[k],q[k]);hi[k]=max(hi[k],q[k]);}}
void build(){int n=T.size();ord.resize(n);vector<V>c(n);vector<V>bl(n),bh(n);for(int i=0;i<n;i++){ord[i]=i;V lo(1e9,1e9,1e9),hi(-1e9,-1e9,-1e9);bounds(i,lo,hi);bl[i]=lo;bh[i]=hi;c[i]=(lo+hi)*.5f;}
 N.reserve(2*n);struct S{int node,a,b;};vector<S>st;N.push_back({});st.push_back({0,0,n});
 while(!st.empty()){S s=st.back();st.pop_back();V lo(1e9,1e9,1e9),hi(-1e9,-1e9,-1e9),cl=lo,ch=hi;for(int i=s.a;i<s.b;i++){int t=ord[i];for(int k=0;k<3;k++){lo[k]=min(lo[k],bl[t][k]);hi[k]=max(hi[k],bh[t][k]);cl[k]=min(cl[k],c[t][k]);ch[k]=max(ch[k],c[t][k]);}}
  N[s.node].lo=lo;N[s.node].hi=hi;int cnt=s.b-s.a;if(cnt<=4){N[s.node].l=s.a;N[s.node].n=cnt;continue;}
  float best=1e30;int bax=-1,bb=0;const int B=16;for(int ax=0;ax<3;ax++){float w=ch[ax]-cl[ax];if(w<1e-6)continue;V bl2[B],bh2[B];int bn[B]={0};for(int i=0;i<B;i++){bl2[i]=V(1e9,1e9,1e9);bh2[i]=V(-1e9,-1e9,-1e9);}for(int i=s.a;i<s.b;i++){int t=ord[i];int q=min(B-1,(int)((c[t][ax]-cl[ax])/w*B));bn[q]++;for(int k=0;k<3;k++){bl2[q][k]=min(bl2[q][k],bl[t][k]);bh2[q][k]=max(bh2[q][k],bh[t][k]);}}
   for(int sp=1;sp<B;sp++){V a0(1e9,1e9,1e9),a1(-1e9,-1e9,-1e9),b0=a0,b1=a1;int na=0,nb=0;for(int i=0;i<B;i++){V&x0=i<sp?a0:b0;V&x1=i<sp?a1:b1;(i<sp?na:nb)+=bn[i];if(bn[i])for(int k=0;k<3;k++){x0[k]=min(x0[k],bl2[i][k]);x1[k]=max(x1[k],bh2[i][k]);}}if(!na||!nb)continue;auto ar=[](V a,V b){V d=b-a;return d.x*d.y+d.y*d.z+d.z*d.x;};float cost=ar(a0,a1)*na+ar(b0,b1)*nb;if(cost<best){best=cost;bax=ax;bb=sp;}}}
  int mid;if(bax<0)mid=(s.a+s.b)/2;else{float w=ch[bax]-cl[bax];mid=partition(ord.begin()+s.a,ord.begin()+s.b,[&](int t){return min(B-1,(int)((c[t][bax]-cl[bax])/w*B))<bb;})-ord.begin();if(mid==s.a||mid==s.b)mid=(s.a+s.b)/2;}
  int l=N.size();N.push_back({});N.push_back({});N[s.node].l=l;N[s.node].n=0;st.push_back({l,s.a,mid});st.push_back({l+1,mid,s.b});}
 vector<Tri>T2(n);for(int i=0;i<n;i++)T2[i]=T[ord[i]];T=T2;}
struct Hit{float t;int i;bool back;};
static inline bool slab(const Node&n,V o,V inv,float tm,float&tn){float a=(n.lo.x-o.x)*inv.x,b=(n.hi.x-o.x)*inv.x;float t0=min(a,b),t1=max(a,b);a=(n.lo.y-o.y)*inv.y;b=(n.hi.y-o.y)*inv.y;t0=max(t0,min(a,b));t1=min(t1,max(a,b));a=(n.lo.z-o.z)*inv.z;b=(n.hi.z-o.z)*inv.z;t0=max(t0,min(a,b));t1=min(t1,max(a,b));tn=t0;return t1>=max(t0,0.f)&&t0<tm;}
bool trace(V o,V d,float tm,Hit&h,bool any){V inv(1/(fabsf(d.x)<1e-9f?1e-9f:d.x),1/(fabsf(d.y)<1e-9f?1e-9f:d.y),1/(fabsf(d.z)<1e-9f?1e-9f:d.z));int st[64],sp=0;st[sp++]=0;h.t=tm;h.i=-1;float tn;if(!slab(N[0],o,inv,tm,tn))return false;
 while(sp){const Node&n=N[st[--sp]];if(n.n){for(int i=n.l;i<n.l+n.n;i++){const Tri&t=T[i];V p=cross(d,t.e2);float det=dot(t.e1,p);if(fabsf(det)<1e-10f)continue;float id=1/det;V s=o-t.a;float u=dot(s,p)*id;if(u<0||u>1)continue;V q=cross(s,t.e1);float v=dot(d,q)*id;if(v<0||u+v>1)continue;float tt=dot(t.e2,q)*id;if(tt>1e-4f&&tt<h.t){h.t=tt;h.i=i;h.back=det<0;if(any)return true;}}}
  else{float a,b;bool A=slab(N[n.l],o,inv,h.t,a),B=slab(N[n.l+1],o,inv,h.t,b);if(A&&B){if(a<b){st[sp++]=n.l+1;st[sp++]=n.l;}else{st[sp++]=n.l;st[sp++]=n.l+1;}}else if(A)st[sp++]=n.l;else if(B)st[sp++]=n.l+1;}}
 return h.i>=0;}
struct Rng{unsigned s;float f(){s^=s<<13;s^=s>>17;s^=s<<5;return(s&0xffffff)/16777216.f;}};
void frame(V n,V&t,V&b){t=fabsf(n.y)<.9f?norm(cross(V(0,1,0),n)):norm(cross(V(1,0,0),n));b=cross(n,t);}
// прямой свет в точке
void direct(V p,V n,Rng&g,int ns,float*E){Hit h;float k=1.f/ns;
 float c=dot(n,moonD);if(c>0)for(int s=0;s<ns;s++){V d=norm(moonD+V(g.f()-.5f,g.f()-.5f,g.f()-.5f)*.03f);if(!trace(p,d,1e4,h,true))E[0]+=moonP*c*k;}
 for(auto&l:L){if(l.cone<-5){ // луч из окна: параллельный свет, проходит только через проём. r и len: половина ширины и высоты; раму и жалюзи накладывает шейдер
   bool zx=l.cone<-9.5f;float cs=-dot(l.d,n);if(cs<=0)continue;for(int s=0;s<ns;s++){V D=norm(l.d*-1.f+V(g.f()-.5f,g.f()-.5f,g.f()-.5f)*.024f);float dn=zx?D.z:D.x;if(fabsf(dn)<1e-4f)continue;float t=(zx?l.p.z-p.z:l.p.x-p.x)/dn;if(t<=0||t>18)continue;V q=p+D*t-l.p;if(fabsf(zx?q.x:q.z)>l.r||fabsf(q.y)>l.len)continue;if(t<.35f||!trace(p,D,t-.35f,h,true))E[l.ch]+=l.power*cs*k;}continue;}
  V dd=l.p-p;float d2=dot(dd,dd);if(d2>18*18)continue;if(!oneFloor&&l.p.y>3.1f!=p.y>3.0f&&l.ch!=8)continue;if(floorH>0&&l.ch!=8&&(int)floorf((l.p.y+.05f)/floorH)!=(int)floorf((p.y+.05f)/floorH))continue;if(dot(dd,n)<-l.r-max(l.len,0.f))continue;for(int s=0;s<ns;s++){V q=l.p+V(g.f()-.5f,g.f()-.5f,g.f()-.5f)*(2*l.r);if(l.len>0)q.x+=(g.f()-.5f)*l.len;V D=q-p;float dist=sqrtf(dot(D,D));if(dist<1e-3f)continue;D=D*(1/dist);float cs=dot(D,n);if(cs<=0)continue;float at=1;if(l.cone>-.99f){float a=-dot(D,l.d);at=(a-l.cone+.2f)/.45f;at=at<0?0:at>1?1:at;at=at*at*(3-2*at);}if(l.len<0){float rr=-l.len,z=(rr-dist)/(rr*.45f);at*=z<0?0:z>1?1:z;}if(at<=0)continue;float e=l.power*cs*at/(dist*dist+l.r*l.r+.01f);if(e<1e-5f)continue;float tm=dist-l.skip;if(tm<=0||!trace(p,D,tm,h,true))E[l.ch]+=e*k;}}}
void sample(V p,V n,Rng&g,int ns,int nd,float*D,float*I,float&bad){memset(D,0,CH*4);memset(I,0,CH*4);V o=p+n*.004f;direct(o,n,g,nd,D);V t,b;frame(n,t,b);int bk=0;
 for(int s=0;s<ns;s++){float u=(s+g.f())/ns,v=g.f()*6.2831853f;float r=sqrtf(u);V d=norm(t*(r*cosf(v))+b*(r*sinf(v))+n*sqrtf(max(0.f,1-u)));V q=o;float w=1;
  for(int k=0;k<3;k++){Hit h;if(!trace(q,d,1e4,h,false)){if(d.y>0)I[9]+=w*sky*(.55f+.45f*d.y);else I[0]+=w*glowK*(.55f+.45f*sqrtf(-d.y));break;}if(h.back){if(k==0&&h.t<.35f)bk++;break;}const Tri&T0=T[h.i];V m=norm(cross(T0.e1,T0.e2));V x=q+d*h.t+m*.004f;w*=T0.alb;float E[CH]={0};direct(x,m,g,1,E);for(int c=0;c<CH;c++)I[c]+=w*E[c];V a,c2;frame(m,a,c2);float U=g.f(),W=g.f()*6.2831853f,R=sqrtf(U);d=norm(a*(R*cosf(W))+c2*(R*sinf(W))+m*sqrtf(max(0.f,1-U)));q=x;}}
 for(int c=0;c<CH;c++)I[c]/=ns;bad=(float)bk/ns;}
template<class F>void par(int n,int gr,F f){atomic<int>i(0);int nt=max(1u,thread::hardware_concurrency());vector<thread>th;for(int k=0;k<nt;k++)th.emplace_back([&,k]{int a;while((a=i.fetch_add(gr))<n)for(int j=a;j<min(n,a+gr);j++)f(j);});for(auto&t:th)t.join();}
int main(int c,char**v){FILE*f=fopen(v[1],"rb");int spp=atoi(v[3]);int H[16];if(fread(H,4,16,f)!=16)return 1;int nT=H[0],nC=H[1],nV=H[2],W=H[3],HH=H[4],nL=H[5],px=H[6],py=H[7],pz=H[8];oneFloor=H[9]!=0;floorH=H[10]/1000.f;glowK=H[11]/1000.f;
 auto rd=[&](int n){vector<float>a(n);if(n&&fread(a.data(),4,n,f)!=(size_t)n)exit(2);return a;};
 auto g=rd(10);moonD=norm(V(g[0],g[1],g[2]));moonP=g[3];sky=g[4];V po(g[5],g[6],g[7]);float pd=g[8],pdy=g[9];
 auto la=rd(nL*12);for(int i=0;i<nL;i++){float*q=&la[i*12];L.push_back({(int)q[0],V(q[1],q[2],q[3]),q[4],norm(V(q[5],q[6],q[7])),q[8],q[9],q[10],q[11]});}
 auto t=rd(nT*10);T.resize(nT);for(int i=0;i<nT;i++){float*q=&t[i*10];V a(q[0],q[1],q[2]),b(q[3],q[4],q[5]),d(q[6],q[7],q[8]);T[i]={a,b-a,d-a,q[9]};}
 auto ch=rd(nC*17);auto vv=rd(nV*6);fclose(f);build();fprintf(stderr,"tri %d nodes %zu charts %d verts %d atlas %dx%d\n",nT,N.size(),nC,nV,W,HH);
 vector<float>LM((size_t)W*HH*CH,0.f);
 atomic<int>dn(0);par(nC,1,[&](int i){float*q=&ch[i*17];V o(q[0],q[1],q[2]),U(q[3],q[4],q[5]),Vv(q[6],q[7],q[8]),n(q[9],q[10],q[11]);int X=q[12],Y=q[13],w=q[14],h=q[15];bool rot=q[16]>0;vector<float>D(w*h*CH),I(w*h*CH),B(w*h);Rng r{(unsigned)(i*7919+13)};
  float mn=min(sqrtf(dot(U,U)),sqrtf(dot(Vv,Vv)));(void)mn;
  for(int y=0;y<h;y++)for(int x=0;x<w;x++){float a=(x-1+.5f)/(w-2),b=(y-1+.5f)/(h-2);a=min(max(a,.0f),1.f);b=min(max(b,.0f),1.f);if(rot)swap(a,b);float lu=sqrtf(dot(U,U)),lv=sqrtf(dot(Vv,Vv));float eu=min(.012f/lu,.4f),ev=min(.012f/lv,.4f);a=min(max(a,eu),1-eu);b=min(max(b,ev),1-ev);sample(o+U*a+Vv*b,n,r,spp,12,&D[(y*w+x)*CH],&I[(y*w+x)*CH],B[y*w+x]);}
  // заполнение невалидных и сглаживание непрямого света
  vector<char>ok(w*h);for(int k=0;k<w*h;k++)ok[k]=B[k]<.35f;for(int it=0;it<6;it++){auto o2=ok;for(int y=0;y<h;y++)for(int x=0;x<w;x++)if(!ok[y*w+x]){int cn=0;float sd[CH]={0},si[CH]={0};for(int dy=-1;dy<=1;dy++)for(int dx=-1;dx<=1;dx++){int a=x+dx,b=y+dy;if(a<0||b<0||a>=w||b>=h||!ok[b*w+a])continue;cn++;for(int c=0;c<CH;c++){sd[c]+=D[(b*w+a)*CH+c];si[c]+=I[(b*w+a)*CH+c];}}if(cn){for(int c=0;c<CH;c++){D[(y*w+x)*CH+c]=sd[c]/cn;I[(y*w+x)*CH+c]=si[c]/cn;}o2[y*w+x]=1;}}ok=o2;}
  for(int pass=0;pass<2;pass++){vector<float>J=I;for(int y=0;y<h;y++)for(int x=0;x<w;x++){float sw=0,s[CH]={0};for(int dy=-2;dy<=2;dy++)for(int dx=-2;dx<=2;dx++){int a=x+dx,b=y+dy;if(a<0||b<0||a>=w||b>=h)continue;float wt=expf(-(dx*dx+dy*dy)*.28f);sw+=wt;for(int c=0;c<CH;c++)s[c]+=wt*I[(b*w+a)*CH+c];}for(int c=0;c<CH;c++)J[(y*w+x)*CH+c]=s[c]/sw;}I=J;}
  for(int y=0;y<h;y++)for(int x=0;x<w;x++)for(int c=0;c<CH;c++)LM[((size_t)(Y+y)*W+X+x)*CH+c]=D[(y*w+x)*CH+c]+I[(y*w+x)*CH+c];int k=++dn;if(k%200==0)fprintf(stderr,"chart %d/%d\n",k,nC);});
 vector<float>VL((size_t)nV*CH);par(nV,256,[&](int i){float*q=&vv[i*6];Rng r{(unsigned)(i*2654435761u+7)};float D[CH],I[CH],b;V n=norm(V(q[3],q[4],q[5]));sample(V(q[0],q[1],q[2]),n,r,spp,6,D,I,b);float k=b>.5f?.4f:1;for(int c=0;c<CH;c++)VL[(size_t)i*CH+c]=(D[c]+I[c])*k;});fprintf(stderr,"verts done\n");
 int nP=px*py*pz;vector<float>PB((size_t)nP*6*CH);vector<float>PV(nP);V dirs[6]={V(1,0,0),V(-1,0,0),V(0,1,0),V(0,-1,0),V(0,0,1),V(0,0,-1)};
 par(nP,16,[&](int i){int x=i%px,y=(i/px)%py,z=i/px/py;V p(po.x+x*pd,po.y+y*pdy,po.z+z*pd);Rng r{(unsigned)(i*40503+3)};float mb=0;for(int d=0;d<6;d++){float D[CH],I[CH],b;sample(p,dirs[d],r,spp,8,D,I,b);mb=max(mb,b);for(int c=0;c<CH;c++)PB[((size_t)i*6+d)*CH+c]=D[c]+I[c];}PV[i]=mb<.3f;});
 f=fopen(v[2],"wb");fwrite(LM.data(),4,LM.size(),f);fwrite(VL.data(),4,VL.size(),f);fwrite(PB.data(),4,PB.size(),f);fwrite(PV.data(),4,PV.size(),f);fclose(f);return 0;}
