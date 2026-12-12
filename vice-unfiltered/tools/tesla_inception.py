#!/usr/bin/env python3
"""Tesla Inception series: generic clip builder. Usage: build_clip.py <cfg.json> track|preview <ks>|render|audio|all"""
import cv2, numpy as np, subprocess, json, os, sys, math, wave, glob
from PIL import Image, ImageDraw, ImageFont
R='/home/user/Claude/vice-unfiltered/'; WK=R+'work/teslasky/'
CFG=json.load(open(sys.argv[1])); OUT=WK+CFG['slug']+'/'; os.makedirs(OUT,exist_ok=True)
DRIVE=WK+'drive_full_sdr.mp4'; DWAV=WK+'drive_full.wav'; SHORT=R+'exports/'+CFG['short']
COMP=R+'deliverables/2026-12-09_Compilation3/StreamUnfiltered_Compilation3_V4.mp4'; FN=R+'assets/fonts/editorial/'
FPS=30; W,H=1080,1920; BY=656; BH=608; SC=1080/960; BG=np.array([12,11,11],np.float32)/255.0
S0=CFG['s0']; LEAD=CFG.get('lead',0.30); DOFF=int(round((S0-LEAD)*FPS))
fr=lambda s:int(round(s*FPS))
J0,JA,JD,JSA,JSB=fr(CFG['start']),fr(CFG['pull']),fr(CFG['dive']),fr(CFG['slow'][0]),fr(CFG['slow'][1])
SN=JSB-JSA; SLOWN=int(round(SN/CFG.get('tempo',0.625))); TN=21
KA=JA-J0; KD=JD-J0; KS0=JSA-J0; KP2=KS0+SLOWN
P1=(KA,KA+TN); DV=(KD,KD+TN); P2=(KP2,KP2+TN)
t=lambda k:k/FPS
c1s=t(P1[1])+0.20; dv=t(DV[0])
blocks=[('head',2.7),('cap1',2.8),('cap2',2.8)]
TEXT=[]; x=c1s
avail=dv-0.25-c1s
if avail<2.7+2.8+2.8+0.3: blocks=[('head',min(3.0,avail/2-0.1)),('cap2',min(3.2,avail/2-0.1))]
if avail<4.6: blocks=[('head',min(3.4,avail))]
for kd,du in blocks: TEXT.append((kd,x,x+du)); x+=du+0.15
x=t(P2[1])+0.20; TEXT.append(('cap3',x,x+2.7)); x+=2.85; TEXT.append(('foot',x,x+1.95)); x+=2.15
BANNER=x; KEND=int(round((x+1.8)*FPS))
def jf(k):
    if k<KS0: return float(J0+k)
    if k<KS0+SLOWN: return JSA+(k-KS0)*SN/SLOWN
    return float(J0+k-SLOWN+SN)
class Reader:
    def __init__(s,path,w,h,start=0,gray=False):
        s.p=subprocess.Popen(['ffmpeg','-v','error','-ss',f'{start/FPS:.5f}','-i',path]+([] if gray else ['-vf','scale=in_color_matrix=bt709:in_range=tv:out_range=full'])+
                             ['-f','rawvideo','-pix_fmt','gray' if gray else 'bgr24','-'],stdout=subprocess.PIPE)
        s.i=start-1; s.cur=None; s.w=w; s.h=h; s.c=1 if gray else 3
    def get(s,idx):
        while s.i<idx:
            b=s.p.stdout.read(s.w*s.h*s.c)
            if len(b)<s.w*s.h*s.c: break
            s.cur=np.frombuffer(b,np.uint8).reshape(s.h,s.w,s.c) if s.c==3 else np.frombuffer(b,np.uint8).reshape(s.h,s.w); s.i+=1
        return s.cur
    def close(s):
        try: s.p.kill()
        except Exception: pass
def smooth(x): x=min(1.0,max(0.0,x)); return x*x*(3-2*x)

# ---------------- tracking ----------------
KS=8.0; SM=np.diag([KS,KS,1.0])
def small(bgr): return cv2.GaussianBlur(cv2.resize(cv2.cvtColor(bgr,cv2.COLOR_BGR2GRAY).astype(np.float32),(135,240),interpolation=cv2.INTER_AREA),(3,3),0)
def ecc_h(dg,tpl,H0):
    img=cv2.GaussianBlur(dg,(3,3),0)
    for it,eps in ((100,1e-5),(40,1e-4),(15,1e-3)):
        try:
            cc,Wm=cv2.findTransformECC(tpl,img,(H0@SM).astype(np.float32),cv2.MOTION_HOMOGRAPHY,(cv2.TERM_CRITERIA_EPS|cv2.TERM_CRITERIA_COUNT,it,eps),None,3)
            return Wm.astype(np.float64)@np.linalg.inv(SM),float(cc)
        except cv2.error: continue
    return H0,0.0
def box_h(x0,y0,y1): s=(y1-y0)/1920.0; return np.array([[s,0,x0],[0,s,y0],[0,0,1]],np.float64)

# ---------------- look ----------------
RPOLY=np.float32([[539,284],[842,284],[842,356],[539,356]])
def redact(bgr,Hm):
    poly=cv2.perspectiveTransform(RPOLY[None],np.array(Hm,np.float64))[0]
    m=np.zeros(bgr.shape[:2],np.float32); cv2.fillPoly(m,[np.round(poly*4).astype(np.int32)],1.0,lineType=cv2.LINE_AA,shift=2)
    m=cv2.GaussianBlur(m,(0,0),2.5)[...,None]
    b=cv2.GaussianBlur(bgr,(0,0),7)*0.88
    return bgr*(1-m)+b*m
def grade(x):
    lum=(0.114*x[...,0]+0.587*x[...,1]+0.299*x[...,2])[...,None]
    x=lum+(x-lum)*0.84
    x=np.clip((x-0.010)/0.990,0,1)**0.90
    sh=(1-np.clip(lum,0,1))**3
    x=x+sh*np.array([0.022,0.006,-0.004],np.float32)+np.clip(lum,0,1)**2*np.array([-0.006,0.0,0.010],np.float32)
    return np.clip(x,0,1)
yy,xx=np.mgrid[0:BH,0:W].astype(np.float32)
VIG=(1-0.18*(((xx-W/2)/(W/2))**2*0.6+((yy-BH/2)/(BH/2))**2*0.4))[...,None]
def band(dbgr):
    x=cv2.resize(dbgr,(W,BH),interpolation=cv2.INTER_LANCZOS4)
    x=x+0.45*(x-cv2.GaussianBlur(x,(0,0),1.3))
    return np.clip(x,0,1)*VIG
PAGE0=np.ones((H,W,3),np.float32)*BG
for yl in (BY-36,BY+BH+36): PAGE0[yl:yl+2,72:1008]=BG*0.8+0.20
def page(dbgr01):
    P=PAGE0.copy(); P[BY:BY+BH]=band(grade(dbgr01)); return P
rng=np.random.default_rng(7)
GRAIN=[cv2.resize(rng.normal(0,1,(H//2,W//2)).astype(np.float32),(W,H),interpolation=cv2.INTER_LINEAR) for _ in range(10)]

# ---------------- type ----------------
def serif(size,wght,opsz,italic=False):
    f=ImageFont.truetype(FN+('Newsreader-Italic[opsz,wght].ttf' if italic else 'Newsreader[opsz,wght].ttf'),size); f.set_variation_by_axes([wght,opsz]); return f
def mono(size,med=False): return ImageFont.truetype(FN+('IBMPlexMono-Medium.ttf' if med else 'IBMPlexMono-Regular.ttf'),size)
def tracked(d,x,y,s,f,fill,tr):
    for ch in s: d.text((x,y),ch,font=f,fill=fill,anchor='ls'); x+=f.getlength(ch)+tr
def wrap(s,f,maxw):
    out=[]; cur=''
    for w_ in s.split():
        t=(cur+' '+w_).strip()
        if f.getlength(t)<=maxw: cur=t
        else: out.append(cur); cur=w_
    out.append(cur); return out
def block(kind):
    img=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(img); L=72
    if kind=='head':
        l1,l2=CFG['head']; hs=150
        while True:
            hf=serif(hs,560,72)
            if max(hf.getlength(l1),hf.getlength(l2))<=900: break
            hs-=4
        kf=mono(30,True); df=mono(27)
        base=590-8; yd=base; y2=yd-62; y1=y2-int(hs*1.0); yk=y1-int(hs*0.80)-30
        tracked(d,L,yk,'STREAM UNFILTERED',kf,(198,180,255,255),5)
        d.text((L-4,y1),l1,font=hf,fill=(244,242,237,255),anchor='ls')
        d.text((L-4,y2),l2,font=hf,fill=(244,242,237,255),anchor='ls')
        tracked(d,L,yd,CFG['dateline'],df,(150,150,152,255),2)
    elif kind=='foot':
        f=mono(27); tracked(d,L,BY+BH+36+62,'Tesla FSD (Supervised) requires an attentive driver.',f,(140,140,142,255),1)
    else:
        txt=CFG[kind]
        f=serif(70,440,40); lines=wrap(txt,f,920); lh=86
        y=590-8-lh*(len(lines)-1)
        for i,l in enumerate(lines): d.text((L,y+i*lh),l,font=f,fill=(236,233,226,255),anchor='ls')
    a=np.asarray(img).astype(np.float32)/255.0
    ys=np.where(a[...,3].max(1)>0)[0]; y0,y1_=max(0,ys.min()-4),min(H,ys.max()+5)
    return y0,a[y0:y1_,:,[2,1,0]],a[y0:y1_,:,3:4]
def put_text(img,T):
    for kind,t0,t1 in TEXT:
        if kind not in BLK: continue
        if t0<=T<t1:
            fi=smooth((T-t0)/0.45); fo=smooth((t1-T)/0.30); a=min(fi,fo)
            dy=int(round((1-smooth((T-t0)/0.6))*16))
            y0,rgb,al=BLK[kind]; y0+=dy; h=rgb.shape[0]
            al=al*a; img[y0:y0+h]=img[y0:y0+h]*(1-al)+rgb*al
    return img

# ---------------- camera ----------------
CAN=np.float32([[0,0],[W,0],[W,H],[0,H]])
A3=np.array([[SC,0,0],[0,SC,BY],[0,0,1]])
CS=np.array([[1080/608,0,-656*1080/608],[0,1920/1080,0],[0,0,1]])   # comp -> Short coords
def feather(h,w,r):
    m=np.ones((h,w),np.float32); 
    for i in range(r): v=(i+0.5)/r; m[i,:]=np.minimum(m[i,:],v); m[-1-i,:]=np.minimum(m[-1-i,:],v); m[:,i]=np.minimum(m[:,i],v); m[:,-1-i]=np.minimum(m[:,-1-i],v)
    return m
MS=feather(1920,1080,10); MC=feather(1080,1920,14)
def cam(Q,u):
    a0=math.sqrt(abs(cv2.contourArea(Q))); a1=math.sqrt(W*H); a=a0*(a1/a0)**u; g=(a-a0)/(a1-a0)
    return cv2.getPerspectiveTransform(((1-g)*Q+g*CAN).astype(np.float32),CAN)
def transition(Pg,sh,cp,Hd,u,du):
    Hp=A3@Hd
    Q=cv2.perspectiveTransform(np.float32([[[0,0],[1080,0],[1080,1920],[0,1920]]]),Hp)[0]
    acc=np.zeros((H,W,3),np.float32); NS=5; asum=0
    for i in range(NS):
        uu=float(np.clip(u+(i/(NS-1)-0.5)*0.5*du,0,1)); Z=cam(Q,uu)
        base=cv2.warpPerspective(Pg,Z,(W,H),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_CONSTANT,borderValue=tuple(float(v) for v in BG))
        q=cv2.perspectiveTransform(Q[None],Z)[0]; f=(np.linalg.norm(q[3]-q[0])+np.linalg.norm(q[2]-q[1]))/2/H
        a_s=smooth((f-0.16)/(0.55-0.16)); a_c=smooth((f-0.07)/(0.34-0.07))
        if a_c>0:
            M=Z@Hp@CS; cw=cv2.warpPerspective(cp,M,(W,H),flags=cv2.INTER_LINEAR); cm=cv2.warpPerspective(MC,M,(W,H),flags=cv2.INTER_LINEAR)[...,None]*a_c
            base=base*(1-cm)+cw*cm
        if a_s>0:
            M=Z@Hp; sw=cv2.warpPerspective(sh,M,(W,H),flags=cv2.INTER_LINEAR); sm=cv2.warpPerspective(MS,M,(W,H),flags=cv2.INTER_LINEAR)[...,None]*a_s
            base=base*(1-sm)+sw*sm
        acc+=base; asum+=a_s
    return acc/NS, asum/NS


KS_=8.0; SM=np.diag([KS_,KS_,1.0])
def ecc_h(dg,tpl,H0):
    img=cv2.GaussianBlur(dg,(3,3),0)
    for it,eps in ((100,1e-5),(40,1e-4),(15,1e-3)):
        try:
            cc,Wm=cv2.findTransformECC(tpl,img,(H0@SM).astype(np.float32),cv2.MOTION_HOMOGRAPHY,(cv2.TERM_CRITERIA_EPS|cv2.TERM_CRITERIA_COUNT,it,eps),None,3)
            return Wm.astype(np.float64)@np.linalg.inv(SM),float(cc)
        except cv2.error: continue
    return H0,0.0
def tplof(g): return cv2.GaussianBlur(cv2.resize(g.astype(np.float32),(135,240),interpolation=cv2.INTER_AREA),(3,3),0)
def init_match(dg,sg):
    best=None
    for hh in range(110,330,6):
        ww=int(round(hh*1080/1920)); tp=cv2.resize(sg,(ww,hh),interpolation=cv2.INTER_AREA)
        r=cv2.matchTemplate(dg[:,:640],tp,cv2.TM_CCOEFF_NORMED); _,mv,_,ml=cv2.minMaxLoc(r)
        if best is None or mv>best[0]: best=(mv,ml,hh)
    mv,(x0,y0),hh=best; s=hh/1920.0
    return np.array([[s,0,x0],[0,s,y0],[0,0,1]],np.float64),mv
def find_comp():
    rs=Reader(SHORT,1080,1920,JA,gray=True); a=rs.get(JA).astype(np.float32); rs.close()
    a=cv2.resize(a,(135,240),interpolation=cv2.INTER_AREA); a=(a-a.mean())/(a.std()+1e-3)
    c0=S0+20.1+JA/FPS; i0=int((c0-2.5)*FPS); rc=Reader(COMP,1920,1080,i0,gray=True); best=None
    for i in range(i0,i0+150):
        c=rc.get(i)[:,656:1264].astype(np.float32); c=cv2.resize(c,(135,240),interpolation=cv2.INTER_AREA); c=(c-c.mean())/(c.std()+1e-3)
        v=float((a*c).mean())
        if best is None or v>best[0]: best=(v,i)
    rc.close(); print('comp match ncc',round(best[0],3)); return best[1]-JA
def track():
    TR={'quad':{},'red':{}}
    TR['coff']=find_comp()
    wins=CFG.get('wins') or [(JA-12,JA+TN+3),(JD-6,JD+TN+3),(JSB-6,JSB+TN+3)]
    PAD=300; KC=8.0; SC_=np.diag([KC,KC,1.0]); UNP=np.array([[1,0,-PAD],[0,1,-PAD],[0,0,1]],np.float64); CSi=np.linalg.inv(CS)
    def ecc_c(dgp,tpl,W0):
        for it,eps in ((100,1e-5),(40,1e-4),(15,1e-3)):
            try:
                cc,Wm=cv2.findTransformECC(tpl,dgp,W0.astype(np.float32),cv2.MOTION_HOMOGRAPHY,(cv2.TERM_CRITERIA_EPS|cv2.TERM_CRITERIA_COUNT,it,eps),None,3)
                return Wm.astype(np.float64),float(cc)
            except cv2.error: continue
        return W0,0.0
    for (j0,j1) in wins:
        rc=Reader(COMP,1920,1080,j0+TR['coff'],gray=True); rd=Reader(DRIVE,960,540,j0+DOFF,gray=True); Wc=None; bad=0
        for j in range(j0,j1+1):
            cg=rc.get(j+TR['coff']).astype(np.float32); dg=rd.get(j+DOFF).astype(np.float32)
            dgp=cv2.GaussianBlur(cv2.copyMakeBorder(dg,PAD,PAD,PAD,PAD,cv2.BORDER_CONSTANT,value=float(np.median(dg))),(3,3),0)
            tpl=cv2.GaussianBlur(cv2.resize(cg,(240,135),interpolation=cv2.INTER_AREA),(3,3),0)
            if Wc is None or bad>=2:
                bad=0; best=None
                for ww in range(170,520,8):
                    hh=int(round(ww*1080/1920)); tp=cv2.resize(cg,(ww,hh),interpolation=cv2.INTER_AREA)
                    r=cv2.matchTemplate(dgp[:,:PAD+470],tp,cv2.TM_CCOEFF_NORMED); _,mv,_,ml=cv2.minMaxLoc(r)
                    if best is None or mv>best[0]: best=(mv,ml,ww)
                mv,(x0,y0),ww=best; sc=ww/240.0; Wc=np.array([[sc,0,x0],[0,sc,y0],[0,0,1]],np.float64); print('init',j,round(mv,3),x0-PAD,y0-PAD,ww)
            W2,cc=ecc_c(dgp,tpl,Wc)
            if cc>0.75: Wc=W2; bad=0
            else: bad+=1
            Hc=UNP@Wc@np.linalg.inv(SC_)          # comp coords -> drive coords
            TR['quad'][str(j)]={'H':(Hc@CSi).tolist(),'cc':cc}
        rc.close(); rd.close()
    js=sorted(int(j) for j in TR['quad']); good=[j for j in js if TR['quad'][str(j)]['cc']>0.75]
    for j in js:
        e=TR['quad'][str(j)]
        if e['cc']<=0.75:
            a=max([g for g in good if g<j],default=None); b=min([g for g in good if g>j],default=None)
            if a is not None and b is not None and b-a<=24:
                w=(j-a)/(b-a); e['H']=((1-w)*np.array(TR['quad'][str(a)]['H'])+w*np.array(TR['quad'][str(b)]['H'])).tolist(); e['interp']=True
    for (a,b) in [P1,DV,P2]:
        cs=[TR['quad'][str(int(math.floor(jf(k))))]['cc'] for k in range(a,b+1)]
        print('window',a,b,'cc min',round(min(cs),2),'median',round(float(np.median(cs)),2))
    # Tesla screen redaction (SIFT on static UI vs reference frame)
    sift=cv2.SIFT_create(nfeatures=3000,contrastThreshold=0.02); REF=6585
    rr=Reader(DRIVE,960,540,REF,gray=True); ref=rr.get(REF).copy(); rr.close()
    m=np.zeros_like(ref); m[55:86,445:930]=255; m[55:282,445:522]=255; m[278:374,445:930]=255
    kr,dr=sift.detectAndCompute(ref,m); bf=cv2.BFMatcher(cv2.NORM_L2); fm=np.zeros((540,960),np.uint8); fm[:,300:]=255
    i0=int(math.floor(jf(P1[0])))+DOFF-2; i1=int(math.floor(jf(KEND)))+DOFF+2
    rd=Reader(DRIVE,960,540,i0,gray=True); Hp=None; fails=0
    for i in range(i0,i1+1):
        g=rd.get(i); kf,df=sift.detectAndCompute(g,fm); ok=False
        if df is not None and len(kf)>10:
            ms=bf.knnMatch(dr,df,k=2); good=[a for a,b in (x for x in ms if len(x)==2) if a.distance<0.75*b.distance]
            if len(good)>=12:
                Hh,inl=cv2.findHomography(np.float32([kr[q.queryIdx].pt for q in good]),np.float32([kf[q.trainIdx].pt for q in good]),cv2.RANSAC,3.0)
                if Hh is not None and inl.sum()>=12: Hp=Hh; ok=True
        if not ok: fails+=1
        TR['red'][str(i)]={'H':(Hp if Hp is not None else np.eye(3)).tolist(),'ok':ok}
    rd.close(); print('redaction frames',i1-i0+1,'fails',fails)
    json.dump(TR,open(OUT+'track.json','w'))
    # check sheet for redaction
    RP=np.float32([[539,284],[842,284],[842,356],[539,356]]); tiles=[]
    for i in np.linspace(i0+2,i1-2,8).astype(int):
        rr=Reader(DRIVE,960,540,i); c=rr.get(i).copy(); rr.close()
        p=cv2.perspectiveTransform(RP[None],np.array(TR['red'][str(i)]['H']))[0].astype(np.int32); cv2.polylines(c,[p],True,(0,0,255),2); tiles.append(cv2.resize(c,(480,270)))
    cv2.imwrite(OUT+'red_check.jpg',np.vstack([np.hstack(tiles[i:i+2]) for i in range(0,8,2)]))

def mode(k):
    for (a,b),kind in ((P1,'pull'),(DV,'dive'),(P2,'pull')):
        if a<=k<=b:
            p=(k-a)/(b-a)
            if kind=='pull': return ('short',None) if p==0 else (('car',None) if p==1 else ('pull',p))
            return ('car',None) if p==0 else (('short',None) if p==1 else ('dive',p))
    if k<P1[0]: return 'short',None
    if k<DV[0]: return 'car',None
    if k<P2[0]: return 'short',None
    return 'car',None
def u_of(m,p,dp):
    ss=lambda x:(lambda q:q*q*q*(q*(6*q-15)+10))(min(1,max(0,x)))
    f=(lambda x:ss(x)) if m=='pull' else (lambda x:1-ss(x))
    return f(p),abs(f(p+dp)-f(p))
def render(ks,write=None,preview=False):
    TR=json.load(open(OUT+'track.json')); Q={int(k):np.array(v['H']) for k,v in TR['quad'].items()}; RD={int(k):v['H'] for k,v in TR['red'].items()}; COFF=TR['coff']
    rs=Reader(SHORT,1080,1920,J0); rd=Reader(DRIVE,960,540,J0+DOFF); cc_={}; enc=None
    if write:
        enc=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','bgr24','-s',f'{W}x{H}','-r',str(FPS),'-i','-',
             '-vf','scale=in_range=full:out_range=tv:out_color_matrix=bt709','-c:v','libx264','-crf','15','-preset','slow','-pix_fmt','yuv420p',
             '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart',write],stdin=subprocess.PIPE)
    for n,k in enumerate(ks):
        T=k/FPS; m,p=mode(k); jfl=jf(k); j=int(math.floor(jfl+1e-6)); frc=jfl-j
        if m=='short':
            a=rs.get(j).astype(np.float32)/255.0
            if frc>1e-3: b=rs.get(j+1).astype(np.float32)/255.0; a=a*(1-frc)+b*frc
            out=a
        else:
            di=j+DOFF; d=rd.get(di).astype(np.float32)/255.0
            if di in RD: d=redact(d,RD[di])
            Pg=page(d)
            if m=='car': out=put_text(Pg,T); gamt=0.020
            else:
                sh=rs.get(j).astype(np.float32)/255.0; ci=j+COFF
                if ci not in cc_:
                    cc_.clear(); rc=Reader(COMP,1920,1080,ci)
                    for x_ in range(ci,ci+24): cc_[x_]=rc.get(x_).astype(np.float32)/255.0
                    rc.close()
                u,du=u_of(m,p,1.0/TN); out,a_s=transition(Pg,sh,cc_[ci],Q[j],u,du); gamt=0.020*(1-a_s)
            if gamt>0: out=out+GRAIN[k%10][...,None]*gamt
        o8=(np.clip(out,0,1)*255+0.5).astype(np.uint8)
        if enc: enc.stdin.write(o8.tobytes())
        if preview: cv2.imwrite(OUT+f'prev_{k:04d}.png',o8)
    if enc: enc.stdin.close(); enc.wait()

SR=48000
def rda(path,ss=0,tt=None,af=None):
    c=['ffmpeg','-v','error','-ss',str(ss)]+(['-t',str(tt)] if tt else [])+['-i',path]+(['-af',af] if af else [])+['-vn','-ac','2','-ar',str(SR),'-f','f32le','-']
    return np.frombuffer(subprocess.run(c,capture_output=True,check=True).stdout,np.float32).reshape(-1,2).copy()
def wr(path,x):
    w=wave.open(path,'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(x,-1,1)*32767).astype(np.int16).tobytes()); w.close()
def build_audio():
    short=rda(SHORT); drive=rda(DWAV)
    a=short[int((CFG['pull']+0.5)*SR):int((CFG['dive'])*SR)].mean(1); best=None
    for lag in range(-1200,1201,4):
        st=int(S0*SR)+int((CFG['pull']+0.5)*SR)+lag; b=drive[st:st+len(a)].mean(1)
        c=float(np.dot(a,b)/(np.linalg.norm(a)*np.linalg.norm(b)+1e-9))
        if best is None or c>best[0]: best=(c,lag)
    OA=S0+best[1]/SR; print('audio offset',round(OA,4),'corr',round(best[0],3))
    TEND=KEND/FPS; N=int(TEND*SR); tt=np.arange(N)/SR
    env=lambda pts: np.interp(tt,*zip(*pts))[:,None]
    sa,sb=JSA/FPS,JSB/FPS; st0=J0/FPS; TS=KS0/FPS; TSE=(KS0+SLOWN)/FPS; SH=TSE-TS-(sb-sa)
    slow=rda(SHORT,sa,sb-sa,'rubberband=tempo=%.4f:pitch=0.62:formant=shifted,volume=2.5dB'%(SN/SLOWN))
    cl=np.zeros((N,2),np.float32); n1=int(TS*SR); cl[:n1]=short[int(st0*SR):int(st0*SR)+n1]
    i2=int(TSE*SR); s2=int(sb*SR); L=max(0,min(N-i2,len(short)-s2)); cl[i2:i2+L]=short[s2:s2+L]
    sl=np.zeros((N,2),np.float32); sl[n1:n1+len(slow)]=slow[:N-n1]
    tp1,tp1e,tdv,tdve,tp2,tp2e=t(P1[0]),t(P1[1]),t(DV[0]),t(DV[1]),t(P2[0]),t(P2[1])
    gc=env([(0,1),(tp1,1),(tp1e,0.30),(tdv,0.30),(tdve,1),(tp2,1),(tp2e,0.30),(TEND-1.4,0.30),(TEND,0)])
    dr=np.zeros((N,2),np.float32)
    a0=int((tp1-0.1)*SR); b0=int((tdve+0.1)*SR); src=int((OA+st0+tp1-0.1)*SR); dr[a0:b0]=drive[src:src+b0-a0]
    a1=int((tp2-0.1)*SR); src=int((OA+st0+tp2-0.1-SH)*SR); dr[a1:]=drive[src:src+N-a1]
    gd=env([(0,0),(tp1,0),(tp1e,1.0),(tdv,1.0),(tdve,0),(tp2,0),(tp2e,1.0),(TEND-1.0,1.0),(TEND,0)])
    dn=wavein(R+'assets/SYNTH/drone_eerie_55hz.wav'); dn=np.tile(dn,(int(np.ceil(N/len(dn)))+1,1))[:N]/0.4
    gdn=env([(0,0),(tp1-0.1,0),(tp1+1.4,0.10),(tdv,0.10),(tdve,0),(tp2,0),(tp2e+0.6,0.10),(TEND-1.4,0.10),(TEND,0)])
    fx=np.zeros((N,2),np.float32); boom=wavein(R+'assets/SYNTH/sub_boom_reveal.wav'); s0_=int(tp1*SR); L=min(len(boom),N-s0_); fx[s0_:s0_+L]+=boom[:L]
    wh=rda(R+'assets/USER_ADDED/sfx/banner_sting/whoosh-fast-medium.flac',0,None,'rubberband=tempo=0.36:pitch=0.5,volume=4dB'); wh=wh/(np.abs(wh).max()+1e-9)*0.7
    e=int(tdve*SR); s_=e-len(wh)+int(0.08*SR); fx[s_:s_+len(wh)]+=wh[:N-s_]
    mix=cl*gc+sl+dr*gd+dn*gdn+fx
    F=np.fft.rfft(mix,axis=0); F[np.fft.rfftfreq(N,1/SR)<28]=0; mix=np.fft.irfft(F,n=N,axis=0).astype(np.float32)
    wr(OUT+'mix_raw.wav',mix/max(1.0,float(np.abs(mix).max())))
def wavein(p):
    w=wave.open(p); x=np.frombuffer(w.readframes(w.getnframes()),np.int16).astype(np.float32).reshape(-1,2)/32767; return x
def finish():
    import re as _re
    o=subprocess.run(['ffmpeg','-nostdin','-hide_banner','-i',OUT+'mix_raw.wav','-af','loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json','-f','null','-'],capture_output=True,text=True).stderr
    m=json.loads(_re.findall(r'\{[^{}]*\}',o)[-1])
    ln=f"loudnorm=I=-14:TP=-1.5:LRA=11:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true"
    av=OUT+'av.mp4'
    subprocess.run(['ffmpeg','-nostdin','-v','error','-y','-i',OUT+'video.mp4','-i',OUT+'mix_raw.wav','-filter_complex',f'[1:a]{ln},aresample=48000,alimiter=limit=0.79:level=false[a]',
                    '-map','0:v','-map','[a]','-c:v','copy','-c:a','aac','-b:a','256k','-shortest','-movflags','+faststart',av],check=True)
    D=R+'deliverables/2026-12-12_TeslaInception/'; os.makedirs(D,exist_ok=True); fin=D+CFG['out']
    if os.path.exists(fin): sys.exit('refusing to overwrite '+fin)
    subprocess.run(['python3','-I',R+'tools/follow_banner.py','apply','pill',CFG['name'],av,fin,'--start',f'{BANNER:.2f}','--mode','none','--sting',str(CFG.get('sting',1)),'--hit','0.75'],check=True,cwd=R)
    print('FINAL',fin)
if __name__=='__main__':
    cmd=sys.argv[2]
    print('schedule P1',P1,'DV',DV,'P2',P2,'KEND',KEND,'dur',round(KEND/FPS,2),'TEXT',[(a,round(b,2),round(c,2)) for a,b,c in TEXT],'banner',round(BANNER,2))
    BLK={k:block(k) for k,_,_ in TEXT}
    if cmd in('track','all'): track()
    if cmd=='preview': render(sorted(int(x) for x in sys.argv[3].split(',')),preview=True)
    if cmd in('render','all'): render(list(range(KEND)),write=OUT+'video.mp4')
    if cmd in('audio','all'): build_audio(); finish()
