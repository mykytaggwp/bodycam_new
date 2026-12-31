// Вспышка выстрела: двумерный расчёт горячего газа (несжимаемая жидкость с источником). 4 кадра вдоль ствола и 4 сбоку, слой за слоем.
// Сборка: gcc -O3 -march=native -ffast-math flash.c -o flash -lm; ./flash out.raw  (float RGB, 4x2 клетки по 256)
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#define N 384
#define ID(x,y) ((y)*N+(x))
static float A[N*N],u[N*N],v[N*N],u0[N*N],v0[N*N],T[N*N],T1[N*N],T2[N*N],p[N*N],dv[N*N],S[N*N],w[N*N];
static unsigned rs; static float rnd(void){ rs = rs*1664525u+1013904223u; return (rs>>8)/16777216.f; }
static float smp(const float*f,float x,float y){ if(x<.5f)x=.5f; if(x>N-1.5f)x=N-1.5f; if(y<.5f)y=.5f; if(y>N-1.5f)y=N-1.5f; int i=x,j=y; float a=x-i,b=y-j; return (f[ID(i,j)]*(1-a)+f[ID(i+1,j)]*a)*(1-b)+(f[ID(i,j+1)]*(1-a)+f[ID(i+1,j+1)]*a)*b; }
static void adv(float*d,const float*s,float dt){ for(int y=0;y<N;y++)for(int x=0;x<N;x++){ float px=x-dt*u0[ID(x,y)],py=y-dt*v0[ID(x,y)]; float hx=(x+px)*.5f,hy=(y+py)*.5f; px=x-dt*smp(u0,hx,hy); py=y-dt*smp(v0,hx,hy); d[ID(x,y)]=smp(s,px,py);} }
static void project(int it){ for(int y=1;y<N-1;y++)for(int x=1;x<N-1;x++) dv[ID(x,y)]=.5f*(u[ID(x+1,y)]-u[ID(x-1,y)]+v[ID(x,y+1)]-v[ID(x,y-1)])-S[ID(x,y)];
  for(int k=0;k<it;k++) for(int c=0;c<2;c++) for(int y=1;y<N-1;y++) for(int x=1+((y+c)&1);x<N-1;x+=2){ float q=(p[ID(x-1,y)]+p[ID(x+1,y)]+p[ID(x,y-1)]+p[ID(x,y+1)]-dv[ID(x,y)])*.25f; p[ID(x,y)]+=1.88f*(q-p[ID(x,y)]); }
  for(int y=1;y<N-1;y++)for(int x=1;x<N-1;x++){ u[ID(x,y)]-=.5f*(p[ID(x+1,y)]-p[ID(x-1,y)]); v[ID(x,y)]-=.5f*(p[ID(x,y+1)]-p[ID(x,y-1)]); } }
static void curl(float e,float dt){ for(int y=1;y<N-1;y++)for(int x=1;x<N-1;x++) w[ID(x,y)]=.5f*(v[ID(x+1,y)]-v[ID(x-1,y)]-u[ID(x,y+1)]+u[ID(x,y-1)]);
  for(int y=2;y<N-2;y++)for(int x=2;x<N-2;x++){ float gx=.5f*(fabsf(w[ID(x+1,y)])-fabsf(w[ID(x-1,y)])),gy=.5f*(fabsf(w[ID(x,y+1)])-fabsf(w[ID(x,y-1)])),l=sqrtf(gx*gx+gy*gy)+1e-4f; u[ID(x,y)]+=dt*e*gy/l*w[ID(x,y)]; v[ID(x,y)]-=dt*e*gx/l*w[ID(x,y)]; } }
// один слой: kind 0 вдоль ствола, 1 сбоку
static void layer(int kind,int var,unsigned seed,float*out){
  rs=seed*7919u+13u; for(int i=0;i<40;i++)rnd(); memset(u,0,sizeof u);memset(v,0,sizeof v);memset(T,0,sizeof T);memset(p,0,sizeof p);memset(A,0,sizeof A);
  float ph[8],am[8]; for(int i=0;i<8;i++){ph[i]=rnd()*6.283f;am[i]=.5f+rnd();}
  int steps=kind?74+var*7:58+var*5; float cx=kind?N*.17f:N*.5f,cy=N*.5f;
  // лёгкая начальная рябь воздуха, из неё вырастают клубы
  for(int k=0;k<220;k++){ float x=rnd()*N,y=rnd()*N,r=5+rnd()*16,a=(rnd()-.5f)*2.6f; for(int j=(int)(y-2*r);j<y+2*r;j++)for(int i=(int)(x-2*r);i<x+2*r;i++){ if(i<1||j<1||i>=N-1||j>=N-1)continue; float dx=i-x,dy=j-y,g=expf(-(dx*dx+dy*dy)/(r*r)); u[ID(i,j)]+=-dy/r*a*g; v[ID(i,j)]+=dx/r*a*g; } }
  for(int s=0;s<steps;s++){ float t=s/(float)steps,on=t<.42f?1.f-t*.9f:0.f; memset(S,0,sizeof S);
    if(on>0){ int R=kind?30:34; for(int y=(int)cy-R;y<=cy+R;y++)for(int x=(int)cx-R;x<=cx+R;x++){ if(x<2||y<2||x>N-3||y>N-3)continue; float dx=x-cx,dy=y-cy,r=sqrtf(dx*dx+dy*dy)+1e-3f,a=atan2f(dy,dx);
        if(kind==0){ float lob=0; for(int i=0;i<5;i++)lob+=am[i]*cosf(a*(i+2+(var&1))+ph[i]+s*.02f*(i-2)); float r0=11.f+3.2f*lob; float g=1.f/(1.f+expf((r-r0)*.9f)); if(g<.01f)continue; T[ID(x,y)]=fmaxf(T[ID(x,y)],g); S[ID(x,y)]=g*.44f*on*(.75f+.5f*rnd()); float vr=on*(3.6f+2.6f*lob); u[ID(x,y)]+=(dx/r*vr-u[ID(x,y)])*g*.35f; v[ID(x,y)]+=(dy/r*vr-v[ID(x,y)])*g*.35f; }
        else { float g=1.f/(1.f+expf((fabsf(dy)-5.5f)*1.2f))*1.f/(1.f+expf((fabsf(dx)-6.f)*1.2f)); if(g>.01f){ T[ID(x,y)]=fmaxf(T[ID(x,y)],g); S[ID(x,y)]=g*.34f*on*(.7f+.6f*rnd()); u[ID(x,y)]+=((13.5f+2.4f*sinf(s*.5f+ph[0]))*on-u[ID(x,y)])*g*.6f; v[ID(x,y)]+=((rnd()-.5f)*2.2f*on-v[ID(x,y)])*g*.5f; }
          // боковые струи дульного тормоза
          for(int q=-1;q<=1;q+=2){ float ex=dx+3.f,ey=dy-q*8.f,h=expf(-(ex*ex*.10f+ey*ey*.12f)); if(h>.02f&&(var&1)){ T[ID(x,y)]=fmaxf(T[ID(x,y)],h*.9f); u[ID(x,y)]+=(1.0f*on-u[ID(x,y)])*h*.4f; v[ID(x,y)]+=(q*8.5f*on-v[ID(x,y)])*h*.5f; S[ID(x,y)]+=h*.08f*on; } } }
    } }
    curl(.34f,1.f); project(46); memcpy(u0,u,sizeof u);memcpy(v0,v,sizeof v); adv(u,u0,1.f);adv(v,v0,1.f);
    // температура: перенос Маккормака с ограничением, остывание
    adv(T1,T,1.f); adv(T2,T1,-1.f); for(int y=1;y<N-1;y++)for(int x=1;x<N-1;x++){ int i=ID(x,y); float q=T1[i]+.5f*(T[i]-T2[i]); float px=x-u0[i],py=y-v0[i]; if(px<.5f)px=.5f; if(px>N-1.5f)px=N-1.5f; if(py<.5f)py=.5f; if(py>N-1.5f)py=N-1.5f; int a=px,b=py; float lo=fminf(fminf(T[ID(a,b)],T[ID(a+1,b)]),fminf(T[ID(a,b+1)],T[ID(a+1,b+1)])),hi=fmaxf(fmaxf(T[ID(a,b)],T[ID(a+1,b)]),fmaxf(T[ID(a,b+1)],T[ID(a+1,b+1)])); T2[i]=q<lo?lo:q>hi?hi:q; }
    for(int i=0;i<N*N;i++){ T[i]=T2[i]*(kind?.984f:.980f)-.0009f; if(T[i]<0)T[i]=0; }
    // выдержка камеры длиннее вспышки: на кадр попадает весь путь газа, а не один миг
    { float k=1.f/(1.f+s*.035f); for(int i=0;i<N*N;i++) A[i]+=T[i]*T[i]*k; }
  }
  float mx=1e-6f; for(int i=0;i<N*N;i++) mx=fmaxf(mx,A[i]); for(int i=0;i<N*N;i++) out[i]=powf(A[i]/mx,.62f)*.80f+T[i]*.30f;
}
static void blur(float*f,float s){ int R=(int)(s*2.5f)+1; float*k=malloc((R*2+1)*4),z=0,*t=malloc(N*N*4); for(int i=-R;i<=R;i++){k[i+R]=expf(-i*i/(2*s*s));z+=k[i+R];} for(int i=0;i<=2*R;i++)k[i]/=z;
  for(int y=0;y<N;y++)for(int x=0;x<N;x++){ float a=0; for(int i=-R;i<=R;i++){int q=x+i;if(q<0||q>=N)continue;a+=k[i+R]*f[ID(q,y)];} t[ID(x,y)]=a; }
  for(int y=0;y<N;y++)for(int x=0;x<N;x++){ float a=0; for(int i=-R;i<=R;i++){int q=y+i;if(q<0||q>=N)continue;a+=k[i+R]*t[ID(x,q)];} f[ID(x,y)]=a; } free(k);free(t); }
int main(int c,char**a){ const int C=256; float*img=calloc(C*4*C*2*3,4),*sum=malloc(N*N*4),*l=malloc(N*N*4),*g1=malloc(N*N*4),*g2=malloc(N*N*4);
  for(int k=0;k<8;k++){ int kind=k>>2,var=k&3; memset(sum,0,N*N*4); const int L=5; for(int q=0;q<L;q++){ layer(kind,var,100+k*17+q*131,l); blur(l,q<2?.8f:1.8f); for(int i=0;i<N*N;i++) sum[i]+=l[i]/L; }
    { float mx=0; for(int i=0;i<N*N;i++) mx=fmaxf(mx,sum[i]); for(int i=0;i<N*N;i++) sum[i]*=.95f/mx; } memcpy(g1,sum,N*N*4); blur(g1,7); memcpy(g2,sum,N*N*4); blur(g2,24);
    for(int y=0;y<C;y++)for(int x=0;x<C;x++){ float zx=kind?1.02f:1.16f, fx=(((x+.5f)/C-.5f)*zx+.5f)*N-.5f,fy=(((y+.5f)/C-.5f)*zx+.5f)*N-.5f; float t=smp(sum,fx,fy),h=smp(g1,fx,fy),m=smp(g2,fx,fy); float ux=(x+.5f)/C*2-1,uy=(y+.5f)/C*2-1,rr=kind?sqrtf(ux*ux*.92f+uy*uy*1.15f):sqrtf(ux*ux+uy*uy),ex=(1.f-rr)/.34f; ex=ex>1?1:ex<0?0:ex; ex=ex*ex*(3-2*ex);
      float I=(powf(t,1.75f)*1.15f+.30f*powf(h,1.6f)+.10f*m)*ex, q=I/(I+.16f);   // q: насколько горячо
      float R=I,G=I*(.30f+.56f*q),B=I*(.07f+.55f*q*q); float*o=img+(((k>>2)*C+y)*C*4+(k&3)*C+x)*3; o[0]=R;o[1]=G;o[2]=B; } fprintf(stderr,"%d ",k); }
  FILE*f=fopen(a[1],"wb"); fwrite(img,4,C*4*C*2*3,f); fclose(f); return 0; }
