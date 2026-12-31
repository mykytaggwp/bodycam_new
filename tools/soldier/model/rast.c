#include <math.h>
#include <string.h>
// тр. растеризатор: P экранные xyz (z глубже больше), N нормали вида, C цвет линейный, глянец g на тело
void rast(int W,int H,float*img,float*zb,const float*P,const float*N,const float*C,const float*G,const int*T,int nt,const float*L,int two){
 for(int t=0;t<nt;t++){const int*q=T+3*t;const float*a=P+3*q[0],*b=P+3*q[1],*c=P+3*q[2];float A=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);if(fabsf(A)<1e-9f)continue;
  int x0=floorf(fminf(a[0],fminf(b[0],c[0]))),x1=ceilf(fmaxf(a[0],fmaxf(b[0],c[0]))),y0=floorf(fminf(a[1],fminf(b[1],c[1]))),y1=ceilf(fmaxf(a[1],fmaxf(b[1],c[1])));if(x0<0)x0=0;if(y0<0)y0=0;if(x1>W)x1=W;if(y1>H)y1=H;float iA=1/A;
  for(int y=y0;y<y1;y++)for(int x=x0;x<x1;x++){float px=x+.5f,py=y+.5f;float u=((b[0]-px)*(c[1]-py)-(b[1]-py)*(c[0]-px))*iA,v=((c[0]-px)*(a[1]-py)-(c[1]-py)*(a[0]-px))*iA,w=1-u-v;if(u<0||v<0||w<0)continue;float z=u*a[2]+v*b[2]+w*c[2];if(z>=zb[y*W+x])continue;zb[y*W+x]=z;
   float n[3],k[3];for(int i=0;i<3;i++){n[i]=u*N[3*q[0]+i]+v*N[3*q[1]+i]+w*N[3*q[2]+i];k[i]=u*C[3*q[0]+i]+v*C[3*q[1]+i]+w*C[3*q[2]+i];}float g=u*G[q[0]]+v*G[q[1]]+w*G[q[2]];float l=sqrtf(n[0]*n[0]+n[1]*n[1]+n[2]*n[2])+1e-9f;for(int i=0;i<3;i++)n[i]/=l;if(two&&n[2]<0)for(int i=0;i<3;i++)n[i]=-n[i];
   float d=n[0]*L[0]+n[1]*L[1]+n[2]*L[2];if(d<0)d=0;float d2=-n[0]*.6f+n[1]*.2f+n[2]*.5f;if(d2<0)d2=0;float hx=L[0],hy=L[1],hz=L[2]+1;float hl=sqrtf(hx*hx+hy*hy+hz*hz);float s=(n[0]*hx+n[1]*hy+n[2]*hz)/hl;if(s<0)s=0;s=powf(s,40)*g;float am=.30f+.14f*n[1];
   for(int i=0;i<3;i++)img[3*(y*W+x)+i]=k[i]*(am+.72f*d+.16f*d2)+s;}}
}
