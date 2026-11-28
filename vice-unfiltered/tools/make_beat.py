"""Synthesize an original upbeat bed (no samples, no copyright). Usage: make_beat.py out.wav seconds [bpm]"""
import sys, numpy as np, wave
SR=48000; out=sys.argv[1]; dur=float(sys.argv[2]); bpm=float(sys.argv[3]) if len(sys.argv)>3 else 118
beat=60/bpm; N=int(SR*dur); L=np.zeros(N); R=np.zeros(N); rng=np.random.default_rng(7)
def lp(x,a):  # one-pole lowpass
    y=np.empty_like(x); s=0.0
    for i,v in enumerate(x): s+=a*(v-s); y[i]=s
    return y
def put(sig,t,gl=1,gr=1):
    i=int(t*SR); j=min(N,i+len(sig))
    if i<N: L[i:j]+=sig[:j-i]*gl; R[i:j]+=sig[:j-i]*gr
def kick():
    t=np.arange(int(.32*SR))/SR; f=45+80*np.exp(-t*28); ph=2*np.pi*np.cumsum(f)/SR
    return np.sin(ph)*np.exp(-t*9)*0.95
def clap():
    t=np.arange(int(.18*SR))/SR; n=rng.standard_normal(len(t)); n=n-lp(n,0.08)
    return n*np.exp(-t*24)*0.16
def hat(open_=False):
    t=np.arange(int((.12 if open_ else .04)*SR))/SR; n=rng.standard_normal(len(t)); n=n-lp(n,0.5)
    return n*np.exp(-t*(30 if open_ else 90))*0.12
def saw(f,d):
    t=np.arange(int(d*SR))/SR; return 2*((t*f)%1)-1
def note(m): return 440*2**((m-69)/12)
prog=[(57,[69,72,76]),(53,[65,69,72]),(48,[67,72,76]),(55,[67,71,74])]  # Am F C G
bar=4*beat; t=0.0; b=0
while t<dur:
    root,ch=prog[b%4]
    for k in range(4):
        tb=t+k*beat; put(kick(),tb)
        if k in(1,3): put(clap(),tb)
        put(hat(),tb+beat/2,0.8,1.0); put(hat(),tb+beat/4,0.4,0.5); put(hat(),tb+3*beat/4,0.5,0.4)
        for e in(0.5,):  # offbeat bass + chord stab (pumping house feel)
            d=beat*0.42; bs=lp(saw(note(root-12),d),0.06)*np.exp(-np.arange(int(d*SR))/SR*6)*0.45; put(bs,tb+e*beat)
            st=sum(lp(saw(note(m)*(1+dt),d),0.12) for m in ch for dt in(-0.004,0.004))/6
            env=np.minimum(1,np.arange(len(st))/(0.005*SR))*np.exp(-np.arange(len(st))/SR*7)
            put(st*env*0.42,tb+e*beat,0.9,1.0)
    t+=bar; b+=1
mix=np.stack([L,R],1); fade=int(.35*SR); mix[-fade:]*=np.linspace(1,0,fade)[:,None]; mix[:int(.02*SR)]*=np.linspace(0,1,int(.02*SR))[:,None]
mix=mix/np.max(np.abs(mix))*0.6
w=wave.open(out,'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix*32767).astype('<i2').tobytes()); w.close()
