# Paints the three clouds in src/sky from many soft round puffs, lit from the upper left. Needs numpy and Pillow: python3 assets/clouds.py src/sky/
import numpy as np, sys, os
from PIL import Image
def box(m,r,ax):
    m=np.moveaxis(m,ax,0); p=np.pad(m,((r+1,r),(0,0)),'edge').cumsum(0,dtype='f8'); return np.moveaxis((p[2*r+1:]-p[:-2*r-1])/(2*r+1),0,ax)
def blur(m,r,k=2):
    for _ in range(k): m=box(box(m,r,0),r,1)
    return m
def noise(h,w,rng,base,oct=5):
    out=np.zeros((h,w)); amp=1; tot=0
    for o in range(oct):
        c=max(3,base//2**o); g=rng.random((h//c+3,w//c+3)).astype('f4'); out+=amp*np.asarray(Image.fromarray(g).resize(((w//c+3)*c,(h//c+3)*c),Image.BICUBIC))[:h,:w]; tot+=amp; amp*=.55
    return (out/tot-.5)*2
def smooth(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def cloud(seed,W,H,lobes,name,out):
    rng=np.random.default_rng(seed); y,x=np.mgrid[0:H,0:W].astype('f4'); base=H*.80
    n1,n2=noise(H,W,rng,64),noise(H,W,rng,64); f1,f2=noise(H,W,rng,18,3),noise(H,W,rng,18,3); xx=x+n1*15+f1*4; yy=y+n2*15+f2*4
    col=np.full((H,W),.30,'f8'); A=np.zeros((H,W)); puffs=[]
    for cx,top,r in lobes:
        cx*=W; top*=H; r*=H; puffs.append((0,cx,top+r,r))
        for k in range(26):
            a=rng.uniform(-.15,1.15)*np.pi; q=max(H*.07,r*rng.uniform(.26,.48)); puffs.append((1+rng.random(),cx+np.cos(a)*r*rng.uniform(.72,.98),top+r-np.sin(a)*r*rng.uniform(.72,.98),q))
        for k in range(20):
            q=max(H*.085,r*rng.uniform(.26,.46)); puffs.append((2+rng.random(),cx+rng.uniform(-.95,.95)*r,top+r+rng.uniform(-.55,.9)*r,q))
        for d in np.arange(top+r,base,r*.5): puffs.append((.5,cx+rng.uniform(-.3,.3)*r,d,r*rng.uniform(.7,.95)))
    for _,cx,cy,r in sorted(puffs):
        cy=min(cy,base-r*.5); u=(xx-cx)/r; v=(yy-cy)/r; d=np.sqrt(u*u+v*v); a=1-smooth(.62,1.0,d)
        if a.max()<=0: continue
        z=np.sqrt(np.clip(1-np.minimum(d,1)**2,0,1)); lam=np.clip(-u*.42-v*.70+z*.55,0,1); depth=smooth(H*.22,base,cy); l=.46+.62*lam-.24*depth
        k=a*.80; col=col*(1-k)+np.clip(l,0,1.05)*k; A=1-(1-A)*(1-a)
    wide=blur(A,int(H*.05)); col=.35*blur(col,4)+.65*blur(col,13)+.10*(1-wide)-.20*smooth(H*.52,H*.84,y)+f1*.018
    wisp=blur(A,5)*(1+f2*.10)+n1*.05*(A>.01); edge=smooth(.10,.62,wisp); edge*=1-smooth(H*.74,H*.92,y+n2*H*.05+f1*6)
    dark,mid,lit=[np.array(c,'f4') for c in ((146,182,218),(205,226,244),(255,255,255))]; l=np.clip(col,0,1)[...,None]
    rgb=np.where(l<.5,dark+(mid-dark)*(l/.5),mid+(lit-mid)*np.clip((l-.5)/.32,0,1))
    im=Image.fromarray(np.dstack([rgb,edge*255]).clip(0,255).astype('u1'),'RGBA'); im=im.crop(im.getbbox()); im.save(out+name+'.webp',quality=74,alpha_quality=72,method=6); print(name,im.size,os.path.getsize(out+name+'.webp')); return im
out=sys.argv[1]
ims=[cloud(5,1400,680,[(.17,.50,.15),(.31,.27,.24),(.50,.12,.33),(.68,.25,.26),(.83,.47,.17)],'cloud-1',out),
cloud(8,1500,520,[(.12,.52,.16),(.25,.34,.24),(.40,.42,.20),(.57,.16,.32),(.73,.36,.24),(.87,.54,.15)],'cloud-2',out),
cloud(21,1000,500,[(.20,.42,.20),(.42,.14,.33),(.63,.30,.26),(.80,.50,.16)],'cloud-3',out)]
