import math, random, subprocess, sys, os
from functools import lru_cache
from PIL import Image, ImageDraw, ImageFont, ImageFilter

W, H, FPS = 1080, 1920, 30
A = 'assets/'
FONT = '/usr/share/fonts/truetype/google-fonts/ofl/montserrat/Montserrat[wght].ttf'
RED, GOLD, WHITE, MUTE = (229, 56, 59), (245, 194, 75), (238, 246, 242), (169, 196, 186)

@lru_cache(None)
def font(size, wght=900):
    f = ImageFont.truetype(FONT, size)
    try: f.set_variation_by_axes([wght])
    except Exception: pass
    return f

def ease_out(x): x = max(0, min(1, x)); return 1 - (1 - x) ** 3
def back_out(x):
    x = max(0, min(1, x)); c1 = 1.9; c3 = c1 + 1
    return 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2
def prog(t, start, dur): return max(0.0, min(1.0, (t - start) / dur))

# ---------- background ----------
def make_bg():
    bg = Image.new('RGB', (W, H))
    px = bg.load()
    top, bot = (14, 40, 33), (0, 0, 0)
    for y in range(H):
        k = min(1, y / (H * .62))
        c = tuple(int(top[i] * (1 - k) + bot[i] * k) for i in range(3))
        for x in range(W): px[x, y] = c
    glow = Image.new('L', (W, H), 0)
    ImageDraw.Draw(glow).ellipse((-300, 1500, W + 300, 2600), fill=70)
    glow = glow.filter(ImageFilter.GaussianBlur(160))
    bg = Image.composite(Image.new('RGB', (W, H), (40, 12, 14)), bg, glow)
    return bg.convert('RGBA')
BG = make_bg()

rnd = random.Random(7)
FLAKES = [(rnd.random() * W, rnd.random() * H, rnd.random() * 3.5 + 1.5, rnd.random() * 60 + 50, rnd.random() * 6) for _ in range(160)]
BULB_COLS = [RED, GOLD, (79, 209, 139), (77, 141, 240)]

def base(t):
    im = BG.copy()
    d = ImageDraw.Draw(im, 'RGBA')
    for x0, y0, r, sp, ph in FLAKES:
        y = (y0 + t * sp) % (H + 20) - 10
        x = x0 + math.sin(t * 1.2 + ph) * 14
        d.ellipse((x - r, y - r, x + r, y + r), fill=(255, 255, 255, 190))
    # garland
    pts = [(x, 60 + 38 * math.sin(math.pi * x / W)) for x in range(-20, W + 21, 10)]
    d.line(pts, fill=(46, 107, 85, 255), width=6)
    for i in range(16):
        x = 30 + i * (W - 60) / 15
        y = 60 + 38 * math.sin(math.pi * x / W) + 14
        c = BULB_COLS[i % 4]
        on = 0.55 + 0.45 * math.sin(t * 5 + i * 1.7)
        g = int(120 * on)
        d.ellipse((x - 22, y - 22, x + 22, y + 22), fill=c + (int(60 * on),))
        d.ellipse((x - 10, y - 13, x + 10, y + 13), fill=tuple(int(v * (0.6 + 0.4 * on)) for v in c) + (255,))
    return im

# ---------- text sprites ----------
@lru_cache(None)
def text_sprite(txt, size, color, stroke=0, wght=900, glow=None):
    f = font(size, wght)
    l, tp, r, b = f.getbbox(txt, stroke_width=stroke)
    pad = 40 if glow else 6
    im = Image.new('RGBA', (r - l + pad * 2, b - tp + pad * 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if glow:
        gl = Image.new('RGBA', im.size, (0, 0, 0, 0))
        ImageDraw.Draw(gl).text((pad - l, pad - tp), txt, font=f, fill=glow + (200,), stroke_width=stroke + 6, stroke_fill=glow + (200,))
        im = Image.alpha_composite(im, gl.filter(ImageFilter.GaussianBlur(18)))
        d = ImageDraw.Draw(im)
    d.text((pad - l, pad - tp), txt, font=f, fill=color, stroke_width=stroke, stroke_fill=(0, 0, 0))
    return im

def put(im, spr, cx, cy, alpha=1.0, scale=1.0):
    if alpha <= 0.01 or scale <= 0.01: return
    s = spr
    if abs(scale - 1) > 0.005:
        s = spr.resize((max(1, int(spr.width * scale)), max(1, int(spr.height * scale))), Image.BICUBIC)
    if alpha < 0.999:
        s = s.copy(); a = s.getchannel('A').point(lambda v: int(v * alpha)); s.putalpha(a)
    im.alpha_composite(s, (int(cx - s.width / 2), int(cy - s.height / 2)))

def txt(im, t, s, size, color, cx, cy, start, kind='up', dur=0.45, stroke=0, glow=None):
    p = prog(t, start, dur)
    if p <= 0: return
    spr = text_sprite(s, size, color, stroke, 900, glow)
    if kind == 'up': put(im, spr, cx, cy + (1 - ease_out(p)) * 90, ease_out(p))
    elif kind == 'pop': put(im, spr, cx, cy, min(1, p * 3), back_out(p))
    elif kind == 'punch': put(im, spr, cx, cy, min(1, p * 4), 1 + (1 - ease_out(p)) * 0.9)
    else: put(im, spr, cx, cy, ease_out(p))

@lru_cache(None)
def img(name, w=None):
    im = Image.open(A + name).convert('RGBA')
    if w: im = im.resize((w, int(im.height * w / im.width)), Image.LANCZOS)
    return im

def radial_glow(im, cx, cy, r, color, a):
    g = Image.new('RGBA', (r * 2, r * 2), (0, 0, 0, 0))
    ImageDraw.Draw(g).ellipse((r * .25, r * .25, r * 1.75, r * 1.75), fill=color + (int(a),))
    g = g.filter(ImageFilter.GaussianBlur(r * .28))
    im.alpha_composite(g, (int(cx - r), int(cy - r)))

def rounded(im_src, w, h, rad):
    src = im_src.copy()
    sc = max(w / src.width, h / src.height)
    src = src.resize((int(src.width * sc) + 1, int(src.height * sc) + 1), Image.LANCZOS)
    l = (src.width - w) // 2; tp = (src.height - h) // 2
    src = src.crop((l, tp, l + w, tp + h))
    m = Image.new('L', (w, h), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, w - 1, h - 1), rad, fill=255)
    src.putalpha(m); return src

def pill(im, cx, cy, w, h, fill, outline=None, text=None, tsize=44, tcolor=WHITE, alpha=1.0, scale=1.0):
    if alpha <= 0.01: return
    lay = Image.new('RGBA', (w + 40, h + 40), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    d.rounded_rectangle((20, 20, 20 + w, 20 + h), h // 2 if h < 140 else 36, fill=fill, outline=outline, width=4 if outline else 0)
    if text:
        f = font(tsize); l, tp, r, b = f.getbbox(text)
        d.text((20 + w / 2 - (r - l) / 2 - l, 20 + h / 2 - (b - tp) / 2 - tp), text, font=f, fill=tcolor)
    put(im, lay, cx, cy, alpha, scale)

# ---------- scenes ----------
def s1(t):
    im = base(t + 0)
    p = prog(t, 0.1, 0.7)
    radial_glow(im, W // 2, 610, 420, RED, 110 * ease_out(p))
    put(im, img('logo.png', 560), W // 2, 600, min(1, p * 2.5), back_out(p) * (1 + 0.02 * math.sin(t * 4)))
    txt(im, t, 'НОВОГОДНЯЯ', 96, WHITE, W // 2, 1000, 0.75)
    txt(im, t, 'ДУЭЛЬ', 150, WHITE, W // 2, 1130, 0.95)
    txt(im, t, '1 НА 1', 250, RED, W // 2, 1340, 1.3, 'punch', 0.4, glow=RED)
    txt(im, t, 'COUNTER-STRIKE 2', 46, GOLD, W // 2, 1520, 1.8, 'fade', 0.5)
    return im

def s2(t):
    im = base(t + 3.5)
    for spr, cx, ph, st in (('ct.png', 245, 0, 0.9), ('t.png', 835, 1.6, 1.05)):
        p = prog(t, st, 0.7)
        if p <= 0: continue
        o = img(spr, 400)
        ang = math.sin(t * 2.2 + ph) * 7
        r = o.rotate(ang, resample=Image.BICUBIC, center=(o.width // 2, 0), expand=False)
        top = int(860 - (1 - ease_out(p)) * 700)
        ImageDraw.Draw(im).line((cx, 105, cx + math.sin(math.radians(-ang)) * 4, top + 4), fill=(207, 227, 218, 255), width=3)
        im.alpha_composite(r, (int(cx - o.width / 2), top))
    txt(im, t, 'ДУМАЕШЬ,', 104, WHITE, W // 2, 330, 0.1)
    txt(im, t, 'ПЕРЕИГРАЕШЬ', 112, WHITE, W // 2, 460, 0.35)
    txt(im, t, 'UZZ?', 260, GOLD, W // 2, 680, 0.7, 'punch', 0.4, glow=(200, 140, 30))
    txt(im, t, 'VS', 200, RED, W // 2, 1230, 1.6, 'punch', 0.35, stroke=10, glow=RED)
    txt(im, t, 'ПРОВЕРИМ?', 80, WHITE, W // 2, 1560, 2.2, 'up')
    return im

MAPS = [('aim_map.jpg', 'AIM_MAP'), ('dust2.jpg', 'DUST II'), ('mirage.jpg', 'MIRAGE'), ('lego.jpg', 'AWP_LEGO_2')]
WEAP = ['AK-47', 'M4A4', 'AWP', 'DEAGLE', 'НОЖИ']
@lru_cache(None)
def map_card(i):
    name, lab = MAPS[i]
    cw, ch = 470, 330
    card = Image.new('RGBA', (cw + 12, ch + 12), (0, 0, 0, 0))
    ImageDraw.Draw(card).rounded_rectangle((0, 0, cw + 11, ch + 11), 34, fill=GOLD + (255,))
    card.alpha_composite(rounded(img(name), cw, ch, 28), (6, 6))
    d = ImageDraw.Draw(card, 'RGBA')
    d.rounded_rectangle((6, ch - 74, cw + 5, ch + 5), 28, fill=(0, 0, 0, 170))
    d.rectangle((6, ch - 74, cw + 5, ch - 40), fill=(0, 0, 0, 170))
    f = font(44); l, tp, r, b = f.getbbox(lab)
    d.text((6 + cw / 2 - (r - l) / 2 - l, ch - 37 - (b - tp) / 2 - tp), lab, font=f, fill=WHITE)
    return card

def s3(t):
    im = base(t + 7)
    txt(im, t, 'ВЫБЕРИ КАРТУ', 100, WHITE, W // 2, 300, 0.05)
    pos = [(285, 610), (795, 610), (285, 990), (795, 990)]
    for i, (cx, cy) in enumerate(pos):
        p = prog(t, 0.35 + i * 0.28, 0.5)
        if p > 0: put(im, map_card(i), cx, cy, min(1, p * 2), back_out(p) * 0.98 + 0.02)
    txt(im, t, 'И ОРУЖИЕ', 100, WHITE, W // 2, 1300, 1.7)
    widths = [250, 230, 190, 250, 210]
    rows = [WEAP[:3], WEAP[3:]]
    k = 0
    for ri, row in enumerate(rows):
        ws = [widths[WEAP.index(w)] for w in row]; tot = sum(ws) + 30 * (len(ws) - 1)
        x = W / 2 - tot / 2
        for w, wd in zip(row, ws):
            p = prog(t, 2.0 + k * 0.15, 0.4)
            pill(im, x + wd / 2, 1440 + ri * 120, wd, 96, RED + (255,) if w == 'AK-47' else (255, 255, 255, 30), (255, 255, 255, 80), w, 42, WHITE, min(1, p * 2), back_out(p) if p > 0 else 0)
            x += wd + 30; k += 1
    return im


def step_card(n, lines, w=900, h=230):
    c = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(c)
    d.rounded_rectangle((0, 0, w - 1, h - 1), 40, fill=(255, 255, 255, 24), outline=(255, 255, 255, 60), width=3)
    d.ellipse((40, h / 2 - 70, 180, h / 2 + 70), fill=GOLD + (255,))
    f = font(90); l, tp, r, b = f.getbbox(n)
    d.text((110 - (r - l) / 2 - l, h / 2 - (b - tp) / 2 - tp), n, font=f, fill=(30, 22, 0))
    f2 = font(54, 800)
    y = h / 2 - len(lines) * 34
    for ln in lines:
        d.text((220, y), ln, font=f2, fill=WHITE); y += 68
    return c
STEPS = [step_card('1', ['Выбери карту,', 'оружие и время']), step_card('2', ['Вставь код дружбы', 'и свой контакт']), step_card('3', ['uzz напишет тебе', 'в Telegram'])]

def s5(t):
    im = base(t + 11)
    txt(im, t, 'КАК ЭТО', 120, WHITE, W // 2, 290, 0.05, 'up')
    txt(im, t, 'РАБОТАЕТ?', 130, GOLD, W // 2, 430, 0.25, 'punch', 0.35)
    for i, c in enumerate(STEPS):
        p = prog(t, 0.8 + i * 0.9, 0.55)
        if p > 0: put(im, c, W // 2 - (1 - ease_out(p)) * 700, 720 + i * 290, ease_out(p))
    return im

def check_row(s, w=920, h=150):
    c = Image.new('RGBA', (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(c)
    d.ellipse((10, h / 2 - 50, 110, h / 2 + 50), fill=(47, 168, 107, 255))
    d.line([(36, h / 2), (55, h / 2 + 20), (86, h / 2 - 22)], fill=WHITE, width=12, joint='curve')
    f = font(48, 800); d.text((140, h / 2 - 30), s, font=f, fill=WHITE)
    return c
RULES = [check_row(x) for x in ['Без читов и макросов', 'Каждая дуэль — в демо', 'Проигравший поздравляет', 'В конце — gg 🤝'.replace(' 🤝', '')]]

def s6(t):
    im = base(t + 17)
    txt(im, t, 'ЧЕСТНАЯ', 140, WHITE, W // 2, 330, 0.05, 'up')
    txt(im, t, 'ИГРА', 190, RED, W // 2, 500, 0.3, 'punch', 0.35, glow=RED)
    for i, c in enumerate(RULES):
        p = prog(t, 0.9 + i * 0.7, 0.45)
        if p > 0: put(im, c, W // 2 + 40, 800 + i * 190, min(1, p * 2), back_out(p))
    return im

URL = 'ibrohimbe77-cmd.github.io/cs-public-1v1'
def s4(t):
    im = base(t + 11.5)
    txt(im, t, 'БРОСЬ', 170, WHITE, W // 2, 380, 0.05, 'punch', 0.35)
    txt(im, t, 'ВЫЗОВ!', 200, RED, W // 2, 570, 0.3, 'punch', 0.35, glow=RED)
    txt(im, t, 'Заявка приходит', 62, MUTE, W // 2, 780, 0.8, 'up')
    txt(im, t, 'прямо в Telegram', 62, WHITE, W // 2, 860, 0.95, 'up')
    p = prog(t, 1.3, 0.45)
    pulse = 1 + 0.045 * math.sin(max(0, t - 1.7) * 6) if t > 1.7 else 1
    if p > 0:
        radial_glow(im, W // 2, 1060, 420, RED, 90 * ease_out(p))
        pill(im, W // 2, 1060, 760, 140, RED + (255,), None, 'ОТПРАВИТЬ ЗАЯВКУ', 54, WHITE, min(1, p * 2), back_out(p) * pulse)
    p = prog(t, 1.8, 0.5)
    if p > 0:
        box = Image.new('RGBA', (960, 210), (0, 0, 0, 0))
        d = ImageDraw.Draw(box)
        d.rounded_rectangle((0, 0, 959, 209), 34, fill=(255, 255, 255, 22), outline=GOLD + (255,), width=4)
        f = font(30, 600); s = 'ЗАХОДИ НА САЙТ'; l, tp, r, b = f.getbbox(s)
        d.text((480 - (r - l) / 2 - l, 40 - tp), s, font=f, fill=GOLD)
        f2 = font(40, 800); l, tp, r, b = f2.getbbox(URL)
        d.text((480 - (r - l) / 2 - l, 105 - tp), URL, font=f2, fill=WHITE)
        put(im, box, W // 2, 1320 + (1 - ease_out(p)) * 80, ease_out(p))
    p = prog(t, 2.3, 0.5)
    if p > 0:
        put(im, img('logo.png', 170), W // 2 - 215, 1555, ease_out(p))
        put(im, text_sprite('CS 1v1 · uzz', 64, WHITE, 0, 900, None), W // 2 + 85, 1575, ease_out(p))
    return im

SCENES = [('s1', s1, 4.0), ('s2', s2, 4.5), ('s3', s3, 5.0), ('s5', s5, 5.5), ('s6', s6, 5.0), ('s4', s4, 6.0)]
FADE = 8

def frame(fn, t, dur):
    im = fn(t).convert('RGB')
    n = int(round(t * FPS)); N = int(round(dur * FPS))
    k = min(n / FADE if n < FADE else 1, (N - 1 - n) / FADE if N - 1 - n < FADE else 1)
    if k < 1: im = Image.blend(Image.new('RGB', (W, H)), im, max(0, k))
    return im

if __name__ == '__main__':
    mode = sys.argv[1]
    if mode == 'stills':
        for name, fn, dur in SCENES:
            for tt in (dur * .55, dur - .4):
                fn(tt).convert('RGB').save(f'still_{name}_{tt:.1f}.jpg', quality=85)
    else:
        name, fn, dur = next(s for s in SCENES if s[0] == mode)
        tmp = f'{name}.part.mp4'
        p = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                              '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-f', 'mp4', tmp], stdin=subprocess.PIPE)
        N = int(round(dur * FPS))
        for n in range(N):
            p.stdin.write(frame(fn, n / FPS, dur).tobytes())
        p.stdin.close()
        if p.wait() == 0: os.replace(tmp, f'{name}.mp4')
        else: sys.exit(1)
