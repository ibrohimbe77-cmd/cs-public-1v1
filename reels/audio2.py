import numpy as np, wave

SR = 44100
DUR = 30.0
N = int(SR * DUR)
L = np.zeros(N); R = np.zeros(N)
BPM = 120; BEAT = 60 / BPM
rng = np.random.default_rng(3)

def add(sig, t, gain=1.0, pan=0.0):
    i = int(t * SR)
    if i >= N: return
    s = sig[:N - i] * gain
    L[i:i + len(s)] += s * (1 - max(0, pan))
    R[i:i + len(s)] += s * (1 + min(0, pan))

def env(n, a=0.005, d=0.3):
    t = np.arange(n) / SR
    return np.minimum(1, t / a) * np.exp(-t / d)

def kick():
    n = int(.35 * SR); t = np.arange(n) / SR
    f = 50 + 110 * np.exp(-t * 30)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9) * 1.0

def snare():
    n = int(.25 * SR); t = np.arange(n) / SR
    noise = rng.standard_normal(n)
    noise = noise - np.convolve(noise, np.ones(4) / 4, 'same')
    return (noise * .55 + np.sin(2 * np.pi * 190 * t) * .4) * np.exp(-t * 18)

def hat(open_=False):
    n = int((.18 if open_ else .05) * SR); t = np.arange(n) / SR
    x = rng.standard_normal(n); x = x - np.convolve(x, np.ones(3) / 3, 'same')
    return x * np.exp(-t * (14 if open_ else 70)) * .22

def sleigh():
    n = int(.12 * SR); t = np.arange(n) / SR
    s = sum(np.sin(2 * np.pi * f * t + rng.random() * 6) for f in (5200, 6100, 7300, 8400))
    return s * np.exp(-t * 30) * .05 * (1 + rng.standard_normal(n) * .3)

def bell(freq, dur):
    n = int((dur + .6) * SR); t = np.arange(n) / SR
    s = (np.sin(2 * np.pi * freq * t) + .45 * np.sin(2 * np.pi * freq * 2.0 * t) * np.exp(-t * 3)
         + .25 * np.sin(2 * np.pi * freq * 3.01 * t) * np.exp(-t * 5) + .12 * np.sin(2 * np.pi * freq * 4.2 * t) * np.exp(-t * 8))
    return s * env(n, .004, .45) * .22

def bass(freq, dur):
    n = int(dur * SR); t = np.arange(n) / SR
    s = np.tanh(2.2 * (np.sin(2 * np.pi * freq * t) + .3 * np.sin(2 * np.pi * freq * 2 * t)))
    return s * np.minimum(1, t / .01) * np.exp(-t * 1.2) * .28

def pad(freqs, dur):
    n = int(dur * SR); t = np.arange(n) / SR
    s = sum(np.sin(2 * np.pi * f * t + np.sin(2 * np.pi * .3 * t) * .5) for f in freqs)
    e = np.minimum(1, t / .3) * np.minimum(1, (dur - t) / .3)
    return s * e * .035

def whoosh(d=.6):
    n = int(d * SR); t = np.arange(n) / SR
    x = rng.standard_normal(n)
    out = np.zeros(n); y = 0.0
    a = .02 + .5 * (t / d) ** 2
    for i in range(n): y += a[i] * (x[i] - y); out[i] = y
    return out * np.sin(np.pi * t / d) ** 2 * .7

def boom():
    n = int(1.2 * SR); t = np.arange(n) / SR
    f = 38 + 80 * np.exp(-t * 12)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 3.2)
    nz = rng.standard_normal(n) * np.exp(-t * 25) * .3
    return (s + nz) * .9


BPM2 = 112; B = 60 / BPM2
def ep(freqs, dur):  # soft electric piano chord
    n = int((dur + .8) * SR); t = np.arange(n) / SR
    s = sum(np.sin(2*np.pi*f*t) + .3*np.sin(2*np.pi*f*2*t)*np.exp(-t*4) for f in freqs)
    trem = 1 + .15*np.sin(2*np.pi*4.5*t)
    return s * trem * np.minimum(1, t/.02) * np.exp(-t*.9) * .06
def pluck(f, d=.35):
    n = int(d*SR); t = np.arange(n)/SR
    return (np.sin(2*np.pi*f*t) + .5*np.sin(2*np.pi*2*f*t)*np.exp(-t*12)) * np.exp(-t*9) * .09
def sub(f, d):
    n = int(d*SR); t = np.arange(n)/SR
    return np.sin(2*np.pi*f*t) * np.minimum(1, t/.01) * np.minimum(1, (d-t)/.05) * .32
def clap():
    n = int(.2*SR); t = np.arange(n)/SR
    x = rng.standard_normal(n); x = x - np.convolve(x, np.ones(6)/6, 'same')
    e = np.exp(-t*30) + .6*np.exp(-np.maximum(0, t-.012)*30)*(t > .012)
    return x * e * .35
def shaker():
    n = int(.07*SR); t = np.arange(n)/SR
    x = rng.standard_normal(n); x = x - np.convolve(x, np.ones(2)/2, 'same')
    return x * np.sin(np.pi*t/.07) * .07
def softkick():
    n = int(.3*SR); t = np.arange(n)/SR
    f = 48 + 70*np.exp(-t*25)
    return np.sin(2*np.pi*np.cumsum(f)/SR) * np.exp(-t*10) * .8
C = lambda *ns: [261.63*2**((n)/12) for n in ns]
PROG = [(65.41, C(0,4,7,11)), (55.0, C(-3,0,4,7)), (43.65, C(-7,-3,0,4)), (49.0, C(-5,-1,2,5))]  # Cmaj7 Am7 Fmaj7 G7
ARP = [[0,4,7,11,12,11,7,4],[-3,0,4,7,9,7,4,0],[-7,-3,0,4,5,4,0,-3],[-5,-1,2,5,7,5,2,-1]]
MEL = [(12,1),(14,.5),(16,1.5),(19,1),(16,1),(14,1),(12,1),(9,2),(12,.5),(14,.5),(16,1),(14,1),(12,2),
       (16,1),(19,.5),(21,1.5),(19,1),(16,1),(14,1),(16,1),(12,2),(11,1),(12,1),(14,2)]
t0 = 0.45
bar = 4*B
nbars = int((DUR - t0)/bar) + 1
for b in range(nbars):
    bt = t0 + b*bar; root, ch = PROG[b % 4]
    add(ep(ch, bar), bt, 1, 0)
    for k in range(4):
        add(softkick(), bt + k*B, .75)
        add(sub(root*2 if k % 2 else root*2, B*.9), bt + k*B, 1)
        if k % 2: add(clap(), bt + k*B, .7, .1)
    for k in range(8):
        add(pluck(261.63*2**((ARP[b % 4][k]+12)/12)), bt + k*B/2, 1, .25 if k % 2 else -.25)
        add(shaker(), bt + k*B/2 + B/4, 1, .4)
    if b >= 1:
        pass
tm = t0 + bar
for rep in range(3):
    for n, d in MEL:
        if tm > DUR - 2: break
        add(bell(261.63*2**(n/12), d*B), tm, .55, .1); tm += d*B
# scene transitions and punches (seconds)
for ts in (3.7, 8.2, 13.2, 18.7, 23.7):
    add(whoosh(.6), ts, .3)
for tp in (1.3, 4.7, 5.6, 13.75, 19.3, 24.05, 24.3):
    add(boom(), tp, .45)
add(boom(), 0.1, .4)
# shimmer on logo reveal
for i, f in enumerate((1046.5, 1318.5, 1568, 2093)):
    add(bell(f, .3), .15 + i * .07, .6, .3 - i * .2)

mix = np.stack([L, R], 1)
fade = int(1.8 * SR); mix[-fade:] *= np.linspace(1, 0, fade)[:, None]
mix = np.tanh(mix * 1.1)
mix /= np.abs(mix).max() / .89
pcm = (mix * 32767).astype('<i2')
with wave.open('music2.wav', 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print('ok')
