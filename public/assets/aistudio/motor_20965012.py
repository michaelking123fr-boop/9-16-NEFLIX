#!/usr/bin/env python3
"""Motor de documentales de tablero de investigación (1080p, 30 fps, a color).

Gemini NO edita este archivo: solo escribe guion.json.

  python motor.py guion.json --fotos fotos --voz voz.mp3 --revisar
  python motor.py guion.json --fotos fotos --voz voz.mp3 --vistas vistas.jpg
  python motor.py guion.json --fotos fotos --voz voz.mp3 --salida documental.mp4

Si la ejecución se corta, se vuelve a lanzar el mismo comando: sigue donde quedó.
Necesita: Python, Pillow, numpy y ffmpeg.
"""
import argparse, hashlib, json, math, os, re, shutil, subprocess, sys, time, wave
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageFont, ImageOps

sys.path.insert(0, str(Path(__file__).resolve().parent))
import mapa

W, H, FPS, SR = 1920, 1080, 30, 48000
BW, BH = 2880, 1620                      # tablero: 1.5 veces la pantalla
VERSION = "14"
COLORES = {"rojo": (224, 52, 52), "azul": (46, 130, 240), "naranja": (240, 138, 32),
           "verde": (44, 190, 120), "violeta": (150, 90, 240)}
CREMA, TINTA, ROJO = (238, 231, 213), (34, 30, 27), (214, 40, 38)

# ------------------------------------------------------------------ utilidades
def suave(x):
    x = min(1.0, max(0.0, x))
    return x * x * (3 - 2 * x)

def rebote(x, s=1.7):
    x = min(1.0, max(0.0, x)) - 1
    return 1 + (s + 1) * x ** 3 + s * x ** 2

FUENTES = {
    "titulo": ["DejaVuSans-Bold.ttf", "LiberationSans-Bold.ttf", "FreeSansBold.ttf", "arialbd.ttf", "Arial Bold.ttf"],
    "serif": ["DejaVuSerif-Bold.ttf", "LiberationSerif-Bold.ttf", "FreeSerifBold.ttf", "georgiab.ttf", "timesbd.ttf"],
    "mono": ["DejaVuSansMono-Bold.ttf", "LiberationMono-Bold.ttf", "FreeMonoBold.ttf", "courbd.ttf", "consolab.ttf"],
}
_rutas, _fuentes = {}, {}

def ruta_fuente(tipo):
    if tipo not in _rutas:
        carpetas = ["/usr/share/fonts", "/usr/local/share/fonts", "C:/Windows/Fonts", "/Library/Fonts",
                    "/System/Library/Fonts"]
        _rutas[tipo] = None
        for nombre in FUENTES[tipo]:
            for c in carpetas:
                if os.path.isdir(c):
                    hit = next(iter(Path(c).rglob(nombre)), None)
                    if hit:
                        _rutas[tipo] = str(hit)
                        return _rutas[tipo]
    return _rutas[tipo]

def fuente(tipo, tam):
    clave = (tipo, int(tam))
    if clave not in _fuentes:
        r = ruta_fuente(tipo)
        if r:
            _fuentes[clave] = ImageFont.truetype(r, int(tam))
        else:
            try:
                _fuentes[clave] = ImageFont.load_default(size=int(tam))
            except TypeError:
                _fuentes[clave] = ImageFont.load_default()
    return _fuentes[clave]

def ancho(txt, f):
    return f.getbbox(txt)[2] if txt else 0

def ajustar(txt, tipo, tam, max_w, max_lineas=1):
    """Devuelve (fuente, lineas) sin salirse de max_w."""
    palabras = str(txt).split() or [""]
    while True:
        f = fuente(tipo, tam)
        lineas, act = [], ""
        for p in palabras:
            prueba = (act + " " + p).strip()
            if ancho(prueba, f) <= max_w or not act:
                act = prueba
            else:
                lineas.append(act)
                act = p
        if act or not lineas:
            lineas.append(act)
        if (len(lineas) <= max_lineas and all(ancho(l, f) <= max_w for l in lineas)) or tam <= 20:
            return f, lineas[:max_lineas]
        tam = int(tam * 0.92)

# ------------------------------------------------------------------ fotos
def buscar_foto(carpeta, nombre):
    if not nombre or not carpeta or not Path(carpeta).is_dir():
        return None
    base = Path(carpeta)
    if (base / nombre).is_file():
        return base / nombre
    stem = Path(nombre).stem.lower()
    for p in sorted(base.rglob("*")):
        if p.is_file() and p.stem.lower() == stem and p.suffix.lower() in (".jpg", ".jpeg", ".png", ".webp", ".bmp"):
            return p
    return None

def abrir(ruta):
    return ImageOps.exif_transpose(Image.open(ruta)).convert("RGB")

def sin_foto(w, h, color):
    im = Image.new("RGB", (w, h), (26, 28, 34))
    d = ImageDraw.Draw(im)
    for x in range(-h, w, 46):
        d.line([(x, h), (x + h, 0)], fill=(40, 43, 52), width=10)
    cx, cy, r = w // 2, int(h * 0.40), int(h * 0.17)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(78, 82, 94))
    d.pieslice([cx - 2 * r, cy + r, cx + 2 * r, cy + 5 * r], 180, 360, fill=(78, 82, 94))
    f, l = ajustar("ARCHIVO CLASIFICADO", "mono", int(h * 0.09), int(w * 0.9))
    d.text(((w - ancho(l[0], f)) // 2, int(h * 0.84)), l[0], font=f, fill=color)
    return im

def montar(papel, rot):
    """Sombra y giro. Devuelve (RGBA, pin_dx, pin_dy)."""
    cw, ch = papel.size
    m = 60
    lienzo = Image.new("RGBA", (cw + 2 * m, ch + 2 * m), (0, 0, 0, 0))
    sombra = Image.new("L", lienzo.size, 0)
    ImageDraw.Draw(sombra).rectangle([m + 6, m + 26, m + cw + 6, m + ch + 26], fill=165)
    lienzo.putalpha(sombra.filter(ImageFilter.GaussianBlur(24)))
    lienzo.alpha_composite(papel.convert("RGBA"), (m, m))
    girada = lienzo.rotate(rot, resample=Image.BICUBIC, expand=True)
    ay = -(ch / 2 - 14)
    a = math.radians(rot)
    return girada, ay * math.sin(a), ay * math.cos(a)

def tarjeta_foto(foto, pie, max_w, max_h, color):
    borde, alto_pie = 22, 86 if pie else 22
    iw_max, ih_max = max_w - 2 * borde, max_h - borde - alto_pie
    if foto is None:
        iw, ih = iw_max, min(ih_max, int(iw_max * 0.72))
        img = sin_foto(iw, ih, color)
    else:
        asp = min(1.65, max(0.78, foto.width / foto.height))
        iw = int(min(iw_max, ih_max * asp))
        ih = int(iw / asp)
        img = ImageOps.fit(foto, (iw, ih), Image.LANCZOS, centering=(0.5, 0.38))
        img = ImageEnhance.Color(ImageEnhance.Contrast(img).enhance(1.08)).enhance(1.08)
        img = img.filter(ImageFilter.UnsharpMask(radius=2, percent=55, threshold=2))
    cw = iw + 2 * borde
    papel = Image.new("RGB", (cw, ih + borde + alto_pie), CREMA)
    papel.paste(img, (borde, borde))
    if pie:
        d = ImageDraw.Draw(papel)
        f, l = ajustar(pie.upper(), "mono", 46, cw - 2 * borde)
        d.text(((cw - ancho(l[0], f)) // 2, ih + borde + (alto_pie - f.size) // 2 - 4), l[0], font=f, fill=TINTA)
    return papel

def papel_nota(nota, max_w, max_h, letras, subrayado):
    """Apunte escrito a máquina; «letras» controla cuánto se ha tecleado."""
    cw, ch = min(max_w, 900), min(max_h, 700)
    papel = Image.new("RGB", (cw, ch), (230, 220, 196))
    d = ImageDraw.Draw(papel)
    for y in range(150, ch, 56):
        d.line([(0, y), (cw, y)], fill=(203, 192, 168), width=3)
    d.line([(64, 0), (64, ch)], fill=(190, 90, 80), width=3)
    f, l = ajustar(str(nota.get("titulo", "REGISTRO")).upper(), "mono", 62, cw - 130)
    d.text((88, 56), l[0], font=f, fill=TINTA)
    y, quedan = 180, letras
    for i, texto in enumerate((nota.get("lineas") or [])[:6]):
        fl, ll = ajustar(str(texto).upper(), "mono", 46, cw - 140)
        visible = ll[0][:max(0, quedan)]
        quedan -= len(ll[0])
        d.text((88, y), visible, font=fl, fill=TINTA)
        if i == 0 and subrayado > 0:
            w = ancho(ll[0], fl) * subrayado
            d.line([(84, y + fl.size + 14), (88 + w, y + fl.size + 8)], fill=ROJO, width=9)
        y += 84
    return papel

def pin(capa, x, y):
    d = ImageDraw.Draw(capa)
    d.ellipse([x - 17, y - 9, x + 23, y + 31], fill=(0, 0, 0, 90))
    d.ellipse([x - 22, y - 22, x + 22, y + 22], fill=(150, 20, 22, 255))
    d.ellipse([x - 18, y - 19, x + 16, y + 15], fill=ROJO + (255,))
    d.ellipse([x - 10, y - 12, x + 0, y - 2], fill=(255, 190, 185, 255))

def sello(texto):
    f = fuente("titulo", 104)
    w, h = ancho(texto, f) + 90, 180
    s = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(s)
    d.rectangle([4, 4, w - 5, h - 5], fill=(245, 238, 222, 225), outline=ROJO + (255,), width=12)
    d.rectangle([24, 24, w - 25, h - 25], outline=ROJO + (255,), width=4)
    d.text((45, (h - f.size) // 2 - 8), texto, font=f, fill=ROJO + (255,))
    a = np.array(s)
    ruido = np.random.default_rng(5).random(a.shape[:2])
    a[..., 3] = np.where(ruido < 0.10, a[..., 3] // 3, a[..., 3])
    return Image.fromarray(a, "RGBA").rotate(-11, resample=Image.BICUBIC, expand=True)

def trazo_circulo(lienzo, cx, cy, rx, ry, u, semilla):
    """Círculo rojo dibujado a mano."""
    n = max(2, int(70 * u))
    pts = []
    for i in range(n):
        th = -2.3 + 2 * math.pi * 1.08 * i / 69
        j = 1 + 0.035 * math.sin(i * 0.7 + semilla)
        pts.append((cx + rx * j * math.cos(th), cy + ry * j * math.sin(th)))
    ImageDraw.Draw(lienzo).line(pts, fill=ROJO, width=13, joint="curve")

HUECOS = {
    1: [(1440, 880, 1640, 1100, -2)],
    2: [(790, 860, 1240, 1020, -3.5), (2090, 880, 1240, 1020, 3)],
    3: [(610, 830, 900, 920, -4), (1440, 910, 900, 920, 2.5), (2270, 830, 900, 920, -2)],
    4: [(760, 575, 960, 545, -3), (2120, 580, 960, 545, 2.5), (840, 1130, 960, 545, 2), (2040, 1125, 960, 545, -3)],
}

def cabecera(lienzo, escena, color, letras):
    d = ImageDraw.Draw(lienzo, "RGBA")
    tit = str(escena.get("etiqueta", "")).upper()
    fecha = str(escena.get("fecha", "")).upper()
    if tit and letras > 0:
        f, l = ajustar(tit, "titulo", 112, 1750)
        visible = l[0][:letras]
        w = ancho(visible, f)
        d.rounded_rectangle([108, 96, 108 + w + 84, 250], 24, fill=(12, 12, 14, 235))
        d.rectangle([108, 232, 108 + w + 84, 250], fill=color + (255,))
        d.text((150, 100 + (132 - f.size) // 2), visible, font=f, fill=(255, 255, 255))
    if fecha and letras > 0:
        f, l = ajustar(fecha, "serif", 96, 800)
        w = ancho(l[0], f)
        x = BW - 150 - w
        d.rounded_rectangle([x - 40, 100, x + w + 40, 244], 20, fill=CREMA + (245,))
        d.text((x, 104 + (124 - f.size) // 2), l[0], font=f, fill=TINTA)

def medidas_rotulo(dato, k):
    texto = str(dato.get("nombre", "")).upper()
    f, l = ajustar(texto, "titulo", int(58 * k), int(640 * k))
    extra = str(dato.get("dato", ""))
    fd, ld = ajustar(extra, "mono", int(34 * k), int(640 * k))
    w = max(ancho(l[0], f), ancho(ld[0], fd)) + int(52 * k)
    return l[0], ld[0], f, fd, w, int((142 if extra else 92) * k)

def sitios_rotulo(x, y, w, alto, k):
    a, b, c = 122 * k, 90 * k, 80 * k
    return [(x + a, y - alto / 2), (x - a - w, y - alto / 2), (x - w / 2, y + 96 * k), (x - w / 2, y - 96 * k - alto),
            (x + b, y + c), (x - b - w, y + c), (x + b, y - c - alto), (x - b - w, y - c - alto)]

def elegir_sitio(x, y, w, alto, k, ocupadas):
    def choque(n):
        x0, y0 = sitios_rotulo(x, y, w, alto, k)[n]
        area = 0.0
        for a, b, cc, dd in ocupadas:
            area += max(0, min(x0 + w, cc) - max(x0, a)) * max(0, min(y0 + alto, dd) - max(y0, b))
        fuera = max(0, 30 - x0) + max(0, x0 + w - (W - 30)) + max(0, 190 - y0) + max(0, y0 + alto - (H - 180))
        return area + fuera * 400 + n
    n = min(range(8), key=choque)
    x0, y0 = sitios_rotulo(x, y, w, alto, k)[n]
    ocupadas.append((x0, y0, x0 + w, y0 + alto))
    return n

def etiqueta_lugar(lienzo, dato, x, y, letras, n, k):
    nombre, extra, f, fd, w, alto = medidas_rotulo(dato, k)
    if letras <= 0 or not nombre:
        return
    x0, y0 = sitios_rotulo(x, y, w, alto, k)[n]
    visible, resto = nombre[:letras], extra[:max(0, letras - len(nombre))]
    ancho_vis = max(ancho(visible, f), ancho(resto, fd)) + int(52 * k)
    d = ImageDraw.Draw(lienzo, "RGBA")
    d.rounded_rectangle([x0, y0, x0 + ancho_vis, y0 + alto], int(14 * k), fill=(14, 12, 12, 238))
    d.rectangle([x0, y0 + alto - int(10 * k), x0 + ancho_vis, y0 + alto], fill=ROJO + (255,))
    d.text((x0 + 26 * k, y0 + 8 * k), visible, font=f, fill=(255, 255, 255))
    if resto:
        d.text((x0 + 26 * k, y0 + 84 * k), resto, font=fd, fill=(236, 214, 160))

def elementos(escena):
    if escena.get("lugares"):
        return [dict(l, _tipo="lugar") for l in escena["lugares"][:4]]
    cosas = [dict(f, _tipo="foto") for f in (escena.get("fotos") or [])]
    if escena.get("nota"):
        cosas.insert(min(1, len(cosas)), dict(escena["nota"], _tipo="nota"))
    return cosas[:4]

def tiempos_escena(dur, n, inicio, mapa=False):
    """Segundo en que entra cada elemento, el sello y la frase."""
    inicio = min(inicio, dur * 0.35)
    util = max(1.0, dur * (0.74 if mapa else 0.58) - inicio)
    entradas = [inicio + i * (util / max(1, n)) for i in range(n)]
    return entradas, min(dur - 1.2, dur * 0.74), min(dur - 1.0, dur * 0.64)

class Pantalla:
    def __init__(self):
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        r = ((xx - W / 2) / (W * 0.66)) ** 2 + ((yy - H / 2) / (H * 0.66)) ** 2
        self.vineta = Image.fromarray((np.clip((r - 0.7) * 0.35, 0, 0.18) * 255).astype(np.uint8))
        self.negro = Image.new("RGB", (W, H), (0, 0, 0))
        tramado = np.random.default_rng(3).integers(127, 130, (H, W)).astype(np.uint8)
        self.tramado = Image.fromarray(tramado).convert("RGB")     # evita bandas, no se ve grano

    def acabado(self, img, n):
        img = Image.composite(self.negro, img, self.vineta)
        return ImageChops.add(img, self.tramado, 1.0, -128)

def texto_centro(d, y, linea, f, color, alfa, borde=0):
    d.text(((W - ancho(linea, f)) / 2, y), linea, font=f, fill=color + (alfa,),
           stroke_width=borde, stroke_fill=(0, 0, 0, alfa))

# ------------------------------------------------------------------ guion y tiempos
def ejecutar(cmd):
    r = subprocess.run(cmd, capture_output=True)
    if r.returncode != 0:
        sys.exit("Falló ffmpeg:\n" + r.stderr.decode("utf-8", "ignore")[-1500:])
    return r

def leer_guion(ruta):
    try:
        g = json.loads(Path(ruta).read_text(encoding="utf-8-sig"))
    except Exception as e:
        sys.exit(f"guion.json no se puede leer: {e}")
    if not g.get("escenas"):
        sys.exit("guion.json necesita la lista «escenas».")
    for i, e in enumerate(g["escenas"], 1):
        if not str(e.get("narracion", "")).strip():
            sys.exit(f"La escena {i} no tiene «narracion».")
        if e.get("lugares") and (e.get("fotos") or e.get("nota")):
            sys.exit(f"La escena {i} es de mapa: usa «lugares» sin «fotos» ni «nota».")
        if e.get("lugares") and not g.get("mapa"):
            if any("lat" not in l or "lon" not in l for l in e["lugares"]):
                sys.exit(f"La escena {i}: cada lugar necesita «lat» y «lon».")
        if len(e.get("lugares") or []) > 4:
            sys.exit(f"La escena {i} tiene más de 4 lugares.")
        if len(e.get("fotos") or []) + bool(e.get("nota")) > 4:
            sys.exit(f"La escena {i} tiene más de 4 elementos (fotos más nota).")
    return g

def leer_voz(voz):
    """Muestras de la voz con sus mismos canales: así no cambia su volumen."""
    import tempfile
    with tempfile.TemporaryDirectory() as tmp:
        wav = Path(tmp) / "voz.wav"
        ejecutar(["ffmpeg", "-y", "-v", "error", "-i", str(voz), "-vn", "-c:a", "pcm_s16le", "-ar", str(SR), str(wav)])
        with wave.open(str(wav), "rb") as w:
            canales = w.getnchannels()
            datos = w.readframes(w.getnframes())
    return np.frombuffer(datos, np.int16).reshape(-1, canales)

def silencios(voz):
    r = subprocess.run(["ffmpeg", "-i", str(voz), "-af", "silencedetect=n=-35dB:d=0.22", "-f", "null", "-"],
                       capture_output=True)
    txt = r.stderr.decode("utf-8", "ignore")
    ini = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", txt)]
    fin = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", txt)]
    return [(a + b) / 2 for a, b in zip(ini, fin)]

def cortes(escenas, total, pausas):
    pesos = [max(1, len(e["narracion"])) for e in escenas]
    suma, acum, marcas = sum(pesos), 0, [0.0]
    minimo = min(3.0, total / len(escenas) * 0.6)
    for i, p in enumerate(pesos[:-1]):
        acum += p
        t = total * acum / suma
        cerca = min(pausas, key=lambda x: abs(x - t), default=t)
        if abs(cerca - t) <= 2.0:
            t = cerca
        resto = len(pesos) - 1 - i
        marcas.append(min(max(t, marcas[-1] + minimo), total - minimo * resto))
    marcas.append(total)
    return marcas

# ------------------------------------------------------------------ sonido
def efectos(voz, marcas, g):
    """Suma efectos suaves. La voz queda a su volumen original."""
    total = len(voz)
    fx = np.zeros(total, np.float32)
    rng = np.random.default_rng(9)

    def poner(s, en, gan):
        i = int(en * SR)
        if 0 <= i < total:
            e = min(total, i + len(s))
            fx[i:e] += gan * s[: e - i]

    L = int(1.8 * SR)
    soplo = np.convolve(rng.normal(0, 1, L), np.ones(24) / 24, "same") * np.sin(np.linspace(0, math.pi, L)) ** 2
    soplo /= np.abs(soplo).max()
    tt = np.arange(int(0.7 * SR)) / SR
    golpe = np.sin(2 * math.pi * (60 * np.exp(-tt * 7) + 42) * tt) * np.exp(-tt * 8)
    tc = np.arange(int(0.05 * SR)) / SR
    clic = rng.normal(0, 1, len(tc)) * np.exp(-tc * 160)
    clic /= np.abs(clic).max()
    for i, e in enumerate(g["escenas"]):
        ini, dur = marcas[i], marcas[i + 1] - marcas[i]
        cosas = elementos(e)
        entradas, t_sello, _ = tiempos_escena(dur, len(cosas), inicio_fotos(g, i), bool(e.get("lugares")))
        if i:
            poner(soplo, ini + 0.1, 0.09)
        if i and e.get("lugar") and e.get("fecha"):
            poner(golpe, ini + 0.9, 0.08)
        for c, te in zip(cosas, entradas):
            poner(clic, ini + te + 0.12, 0.07)
            if c["_tipo"] == "nota":
                largo = sum(len(str(x)) for x in (c.get("lineas") or [])[:6])
                for k in range(0, largo, 2):
                    poner(clic, ini + te + 0.35 + k / 30, 0.035)
        if e.get("sello"):
            poner(golpe, ini + t_sello + 0.25, 0.18)
    suma = voz.astype(np.float32) + (fx * 32767)[:, None]
    return np.clip(suma, -32768, 32767).astype(np.int16)

# ------------------------------------------------------------------ un solo tablero para todo el video
MW, MH = 5760, 3240                      # el mapa gigante donde ocurre todo
ESC = 1920 / BW                          # tamaño de las fotos sobre el mapa
SITIOS = [(x, y) for y in range(540, MH - 539, 180) for x in range(960, MW - 959, 240)]
TINTES = {"rojo": ((44, 8, 8), (146, 42, 30), (232, 164, 112)),
          "azul": ((4, 14, 34), (24, 78, 136), (134, 200, 228)),
          "naranja": ((40, 18, 4), (150, 86, 34), (236, 196, 132)),
          "verde": ((2, 22, 16), (18, 94, 68), (144, 216, 166)),
          "violeta": ((20, 6, 38), (86, 48, 134), (200, 168, 232))}

def color_de(escena, i):
    return COLORES.get(str(escena.get("color", "")).lower(), list(COLORES.values())[i % len(COLORES)])

def inicio_fotos(g, i):
    """Segundo (dentro de la escena) en que entra el primer elemento."""
    e = g["escenas"][i]
    if i == 0:
        return 2.8 if g.get("titulo") else 0.5
    if not e.get("lugares"):
        return 0.35              # las fotos entran mientras la cámara viaja: nunca llega a un sitio vacío
    return 2.6 if e.get("lugar") and e.get("fecha") else 1.6

MUNDO = [(55.0, -110.0), (-20.0, 100.0)]      # historia sin lugares: mapamundi

def puntos_historia(g):
    pts = []
    for e in g["escenas"]:
        pts += [(float(l["lat"]), float(l["lon"])) for l in (e.get("lugares") or []) if "lat" in l]
        u = e.get("ubicacion") or g.get("ubicacion")
        if u:
            pts.append((float(u["lat"]), float(u["lon"])))
    return list(dict.fromkeys(pts)) or MUNDO

def hacer_mapa(g, carpeta):
    propio = buscar_foto(carpeta, g.get("mapa"))
    if propio:
        return ImageOps.fit(abrir(propio), (MW, MH), Image.LANCZOS)
    estilo = str(g.get("color", "antiguo")).lower()
    img, _ = mapa.dibujar(puntos_historia(g), MW, MH, fuente, "natural" if estilo == "natural" else "antiguo",
                         puntos_historia(g) is not MUNDO)
    if estilo in TINTES and estilo != "rojo":
        oscuro, medio, claro = TINTES[estilo]
        viejo = ImageOps.colorize(ImageOps.grayscale(img), black=oscuro, white=claro, mid=medio, midpoint=130)
        img = Image.blend(viejo, img, 0.36)
    return img

def planificar(g, marcas):
    """Dónde va cada cosa sobre el mapa, cuándo entra y por dónde pasa la cámara."""
    v = mapa.Vista(puntos_historia(g), MW, MH)
    ciudades = [v.xy(float(l["lat"]), float(l["lon"])) for e in g["escenas"]
                for l in (e.get("lugares") or []) if "lat" in l]
    rutas = []
    for e in g["escenas"]:
        ps = [v.xy(float(l["lat"]), float(l["lon"])) for l in (e.get("lugares") or []) if "lat" in l]
        for a, b in zip(ps, ps[1:]):
            rutas += [(a[0] + (b[0] - a[0]) * k / 12, a[1] + (b[1] - a[1]) * k / 12) for k in range(13)]
    usadas, antes, escenas = [], (MW / 2, MH / 2), []
    for i, e in enumerate(g["escenas"]):
        T, d = marcas[i], marcas[i + 1] - marcas[i]
        cosas = elementos(e)
        es_mapa = bool(cosas) and cosas[0]["_tipo"] == "lugar"
        entradas, t_sello, _ = tiempos_escena(d, len(cosas), inicio_fotos(g, i), es_mapa)
        info = {"i": i, "T": T, "d": d, "mapa": es_mapa, "cosas": cosas, "color": color_de(e, i),
                "entradas": [T + x for x in entradas], "t_sello": T + t_sello, "vence": 1e9, "escena": e}
        if es_mapa:
            info["puntos"] = [v.xy(float(l["lat"]), float(l["lon"])) if "lat" in l
                              else (float(l.get("x", .5)) * MW, float(l.get("y", .5)) * MH) for l in cosas]
            antes = info["puntos"][-1]
        else:
            u = e.get("ubicacion") or g.get("ubicacion")
            meta = v.xy(float(u["lat"]), float(u["lon"])) if u else antes
            if not cosas:
                info["centro"] = antes
                escenas.append(info)
                continue
            while True:
                libres = [c for c in SITIOS
                          if all(abs(c[0] - q[0]) >= 1900 or abs(c[1] - q[1]) >= 1000 for q, _ in usadas)]
                if libres:
                    break
                usadas.pop(0)[1]["vence"] = T - 0.5      # tablero lleno: se retira el grupo más viejo
            def costo(c):
                tapa = sum(abs(p[0] - c[0]) < 900 and abs(p[1] - c[1]) < 520 for p in ciudades)
                cruza = sum(abs(p[0] - c[0]) < 900 and abs(p[1] - c[1]) < 520 for p in rutas)
                return math.dist(c, meta) + 2500 * tapa + 350 * cruza
            info["centro"] = min(libres, key=costo)
            usadas.append((info["centro"], info))
            antes = info["centro"]
        escenas.append(info)
    return escenas

def claves_camara(g, escenas, total):
    """Un solo recorrido continuo: (segundo, x, y, ancho de la ventana)."""
    K = []

    def poner(t, x, y, vw):
        if K and t < K[-1][0] + 0.35:
            t = K[-1][0] + 0.35
        K.append((t, x, y, min(MW, vw)))

    dur_c = min(2.8, escenas[-1]["d"] * 0.3) if g.get("cierre") else 0.0
    for e in escenas:
        i, T, d = e["i"], e["T"], e["d"]
        viaje = min(2.2, d * 0.32)
        llega = 0.0 if i == 0 else T + viaje * 0.55
        ultima = i == len(escenas) - 1
        sale = T + d - viaje * 0.45
        if e["mapa"]:
            n = len(e["puntos"])
            for j, (p, ta) in enumerate(zip(e["puntos"], e["entradas"])):
                poner(max(ta, llega), p[0], p[1], 1640)
                sig = e["entradas"][j + 1] if j + 1 < n else T + d * 0.78
                poner(ta + (sig - ta) * 0.34, p[0], p[1], 1540)
            xs, ys = [p[0] for p in e["puntos"]], [p[1] for p in e["puntos"]]
            mx, my = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2
            vtodo = max(2000, (max(xs) - min(xs)) * 1.45, (max(ys) - min(ys)) * 1.45 * 16 / 9)
            fin = (mx, my, vtodo)
        else:
            cx, cy = e["centro"]
            varios = len(e["cosas"]) > 1
            ix, iy = cx, cy
            if varios:
                hx, hy = HUECOS[len(e["cosas"])][0][:2]
                ix, iy = cx + (hx - BW / 2) * ESC * 0.5, cy + (hy - BH / 2) * ESC * 0.5
            poner(llega, ix, iy, 1920 / (1.18 if varios else 1.0))
            fin = (cx, cy, 1920 / (1.0 if varios else 1.13))
        if not ultima:
            if not e["mapa"]:
                poner(max(llega + 0.8, T + d * 0.74), *fin)
                poner(sale, fin[0] + (22 if i % 2 else -22), fin[1], fin[2] * 0.975)
            else:
                poner(sale, *fin)
        else:                                            # al final se abre todo el caso
            abre = T + d - dur_c - 1.2
            quieto = max(abre - 2.8, llega + 0.8, e["entradas"][-1] + 1.6 if e["entradas"] else T)
            poner(quieto, *fin)
            usados = [p for x in escenas for p in (x["puntos"] if x["mapa"] else [x["centro"]])]
            xs, ys = [p[0] for p in usados], [p[1] for p in usados]
            todo = max((max(xs) - min(xs)) + 2300, ((max(ys) - min(ys)) + 1350) * 16 / 9)
            poner(max(abre, quieto + 1.8), (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2, todo)
            poner(total, (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2, todo * 0.975)
    return K

def camara(K, t):
    if t <= K[0][0]:
        a = b = K[0]
        u = 0.0
    else:
        a, b = next(((a, b) for a, b in zip(K, K[1:]) if a[0] <= t <= b[0]), (K[-1], K[-1]))
        u = suave((t - a[0]) / max(0.001, b[0] - a[0]))
    vw = math.exp(math.log(a[3]) + (math.log(b[3]) - math.log(a[3])) * u)
    lejos = math.dist(a[1:3], b[1:3])
    if lejos > 0.45 * min(a[3], b[3]):                   # viaje largo: alejarse a medio camino
        medio = min(MW, max(a[3], b[3], lejos * 1.25))
        if medio > vw:
            vw *= (medio / vw) ** math.sin(math.pi * u)
    x, y = a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u
    vw = min(vw, MW)
    vh = vw * 9 / 16
    return min(max(x - vw / 2, 0), MW - vw), min(max(y - vh / 2, 0), MH - vh), vw, vh

# ------------------------------------------------------------------ dibujo suave sobre la pantalla
def pegar(img, sprite, cx, cy, escala, alfa=1.0):
    """Pega con precisión de fracción de píxel, para que nada tiemble al moverse la cámara."""
    dw, dh = sprite.width * escala, sprite.height * escala
    x0, y0 = cx - dw / 2, cy - dh / 2
    ix, iy = max(0, math.ceil(x0)), max(0, math.ceil(y0))
    jx, jy = min(W, math.floor(x0 + dw)), min(H, math.floor(y0 + dh))
    if jx - ix < 2 or jy - iy < 2 or alfa <= 0.01:
        return
    caja = (max(0.0, (ix - x0) / escala), max(0.0, (iy - y0) / escala),
            min(float(sprite.width), (jx - x0) / escala), min(float(sprite.height), (jy - y0) / escala))
    trozo = sprite.resize((jx - ix, jy - iy), Image.BICUBIC, box=caja)
    masc = trozo.getchannel("A")
    if alfa < 0.999:
        masc = masc.point(lambda q: int(q * alfa))
    img.paste(trozo, (ix, iy), masc)

def trazo(img, pts, color, grosor):
    """Línea con bordes suaves."""
    if len(pts) < 2:
        return
    m = int(grosor * 2 + 4)
    x0 = max(0, int(min(p[0] for p in pts)) - m)
    y0 = max(0, int(min(p[1] for p in pts)) - m)
    x1 = min(W, int(max(p[0] for p in pts)) + m)
    y1 = min(H, int(max(p[1] for p in pts)) + m)
    if x1 - x0 < 2 or y1 - y0 < 2:
        return
    f = 2 if (x1 - x0) * (y1 - y0) > 500000 else 3
    masc = Image.new("L", ((x1 - x0) * f, (y1 - y0) * f), 0)
    ImageDraw.Draw(masc).line([((x - x0) * f, (y - y0) * f) for x, y in pts], fill=255,
                              width=max(1, int(grosor * f)), joint="curve")
    img.paste(color, (x0, y0, x1, y1), masc.reduce(f))

def cuerda(img, a, b, u, grosor, comba):
    if u <= 0:
        return
    pts = []
    for k in range(33):
        s = u * k / 32
        pts.append((a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s + math.sin(math.pi * s) * comba))
    trazo(img, [(x + grosor * .6, y + grosor) for x, y in pts], (14, 5, 4), grosor)
    trazo(img, pts, ROJO, grosor)

def ovalo(img, cx, cy, rx, ry, u, semilla, grosor):
    n = max(2, int(90 * u))
    pts = []
    for k in range(n):
        th = -2.3 + 2 * math.pi * 1.08 * k / 89
        j = 1 + 0.035 * math.sin(k * 0.55 + semilla)
        pts.append((cx + rx * j * math.cos(th), cy + ry * j * math.sin(th)))
    trazo(img, pts, (255, 240, 214), grosor + 5)
    trazo(img, pts, ROJO, grosor)

def punteada(img, a, b, u, grosor):
    largo = math.dist(a, b)
    pasos = max(8, min(220, int(largo / 22)))

    def p(s):
        return (a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s - math.sin(math.pi * s) * largo * 0.12)

    for borde, tinta in ((grosor + 5, (255, 240, 214)), (grosor, ROJO)):
        for k in range(0, int(pasos * u), 2):
            trazo(img, [p(k / pasos), p((k + .6) / pasos), p(min(1.0, (k + 1.2) / pasos))], tinta, borde)

def hacer_pin():
    s = Image.new("RGBA", (256, 256), (0, 0, 0, 0))
    d = ImageDraw.Draw(s)
    d.ellipse([40, 62, 232, 254], fill=(0, 0, 0, 90))
    d.ellipse([28, 28, 228, 228], fill=(150, 20, 22, 255))
    d.ellipse([46, 40, 200, 194], fill=ROJO + (255,))
    d.ellipse([78, 68, 124, 114], fill=(255, 190, 185, 255))
    return s

# ------------------------------------------------------------------ escenario
class Escenario:
    def __init__(self, g, carpeta, marcas, mapa_img):
        self.g, self.mapa = g, mapa_img
        self.total = marcas[-1]
        self.escenas = planificar(g, marcas)
        self.K = claves_camara(g, self.escenas, self.total)
        self.pantalla = Pantalla()
        self.pin = hacer_pin()
        self.cab = {}
        for e in self.escenas:
            e["sello"] = sello(str(e["escena"]["sello"]).upper()) if e["escena"].get("sello") else None
            if e["mapa"]:
                continue
            cartas = []
            for i, dato in enumerate(e["cosas"]):
                hx, hy, mw, mh, rot = HUECOS[len(e["cosas"])][i]
                pos = (e["centro"][0] + (hx - BW / 2) * ESC, e["centro"][1] + (hy - BH / 2) * ESC)
                if dato["_tipo"] == "foto":
                    ruta = buscar_foto(carpeta, dato.get("archivo"))
                    papel = tarjeta_foto(abrir(ruta) if ruta else None, str(dato.get("pie", "")), mw, mh, e["color"])
                else:
                    papel = papel_nota(dato, mw, mh, 0, 0)
                img, px, py = montar(papel, rot)
                cartas.append({"img": img, "pos": pos, "pin": (pos[0] + px * ESC, pos[1] + py * ESC), "rot": rot,
                               "ancho": papel.width, "alto": papel.height, "caja": (mw, mh), "dato": dato,
                               "memo": None})
            e["cartas"] = cartas
        self.sitio, mapas = {}, [x for x in self.escenas if x["mapa"]]
        for x in mapas:
            self.sitio.update(self.sitios_para(x["T"] + x["d"] * 0.93, [x], 1.0))
        self.sitio_final = self.sitios_para(self.total, mapas, 0.7) if mapas else {}

    def fotos_en(self, t, pant, s):
        """Rectángulos de pantalla que ocupan las fotos, para no ponerles rótulos encima."""
        cajas = []
        for x in self.escenas:
            if x["mapa"] or not x["cartas"] or t < x["entradas"][0] or t >= x["vence"]:
                continue
            for c in x["cartas"]:
                cx, cy = pant(c["pos"])
                w2, h2 = c["ancho"] * ESC * s / 2, c["alto"] * ESC * s / 2
                cajas.append((cx - w2, cy - h2, cx + w2, cy + h2))
        return cajas

    def sitios_para(self, momento, escenas, k):
        """Se decide una sola vez, con la cámara de ese momento."""
        x0, y0, vw, vh = camara(self.K, momento)
        s = W / vw

        def pant(p):
            return (p[0] - x0) * s, (p[1] - y0) * s

        ocupadas = self.fotos_en(momento, pant, s)
        for x in escenas:
            ocupadas += [(q[0] - 60, q[1] - 48, q[0] + 60, q[1] + 48) for q in map(pant, x["puntos"])]
        salen = {}
        for x in escenas:
            for j, punto_ in enumerate(x["puntos"]):
                px, py = pant(punto_)
                w, alto = medidas_rotulo(x["cosas"][j], k)[4:]
                salen[(x["i"], j)] = elegir_sitio(px, py, w, alto, k, ocupadas)
        return salen

    def dibujar_rotulos(self, img, t, pant, abre_final):
        mapas = [x for x in self.escenas if x["mapa"]]
        if abre_final is not None and t >= abre_final:      # vuelven todos para el plano final
            for x in mapas:
                for j, punto_ in enumerate(x["puntos"]):
                    px, py = pant(punto_)
                    etiqueta_lugar(img, x["cosas"][j], px, py, int((t - abre_final - 0.5) * 22),
                                   self.sitio_final[(x["i"], j)], 0.7)
            return
        for x in mapas:
            if t >= x["T"] + x["d"] + 1.0:                  # se van cuando la cámara se va
                continue
            for j, punto_ in enumerate(x["puntos"]):
                if t >= x["entradas"][j] - 0.2:
                    px, py = pant(punto_)
                    if -100 < px < W + 100 and -100 < py < H + 100:
                        etiqueta_lugar(img, x["cosas"][j], px, py, int((t - x["entradas"][j] - 0.3) * 18),
                                       self.sitio[(x["i"], j)], 1.0)

    def sprite(self, c, t, te):
        if c["dato"]["_tipo"] != "nota":
            return c["img"]
        largo = sum(len(str(x)) for x in (c["dato"].get("lineas") or [])[:6])
        letras = int(min(largo, max(0, t - te - 0.5) * 28))
        sub = round(suave((t - te - 1.8) / 0.6), 2)
        if c["memo"] is None or c["memo"][0] != (letras, sub):
            papel = papel_nota(c["dato"], c["caja"][0], c["caja"][1], letras, sub)
            c["memo"] = ((letras, sub), montar(papel, c["rot"])[0])
        return c["memo"][1]

    def dibujar_fotos(self, img, e, t, pant, s):
        cx, cy = pant(e["centro"])
        if cx < -1300 * s or cx > W + 1300 * s or cy < -800 * s or cy > H + 800 * s:
            return
        k = ESC * s                                      # píxeles de pantalla por unidad de foto
        cartas, entradas = e["cartas"], e["entradas"]
        for c, te in zip(cartas, entradas):
            if t >= te:
                u = suave((t - te) / 0.9)
                x, y = pant(c["pos"])
                pegar(img, self.sprite(c, t, te), x, y - 34 * k * (1 - u), k * (1.07 - 0.07 * u), u)
        for i in range(1, len(cartas)):
            cuerda(img, pant(cartas[i - 1]["pin"]), pant(cartas[i]["pin"]),
                   suave((t - entradas[i] - 0.6) / 1.0), max(2.0, 8 * k), 34 * k)
        for i, (c, te) in enumerate(zip(cartas, entradas)):
            if t >= te + 0.6:
                x, y = pant(c["pin"])
                pegar(img, self.pin, x, y, max(14, 50 * k) / 200)
            if c["dato"].get("circulo") and t >= te + 1.2:
                x, y = pant(c["pos"])
                ovalo(img, x, y - c["alto"] * 0.10 * k, c["ancho"] * 0.27 * k, c["alto"] * 0.29 * k,
                      suave((t - te - 1.2) / 0.9), i * 1.7, max(3.0, 12 * k))
        if e["sello"] is not None and t >= e["t_sello"]:
            u = suave((t - e["t_sello"]) / 0.45)
            escala = 1.0
            if len(cartas) in (0, 4):
                px, py, escala = e["centro"][0], e["centro"][1] + 45 * ESC, 0.82
            else:
                c = cartas[-1]
                px, py = c["pos"][0] + c["ancho"] * 0.12 * ESC, c["pos"][1] + (c["alto"] / 2 - 180) * ESC
            x, y = pant((px, py))
            pegar(img, e["sello"], x, y, k * escala * (1.4 - 0.4 * u), u)

    def dibujar_lugares(self, img, e, t, pant, s):
        pos = [pant(p) for p in e["puntos"]]
        entradas = e["entradas"]
        k = min(1.0, max(0.35, s / 1.2))
        for i in range(1, len(pos)):
            ti = max(entradas[i - 1] + 0.8, entradas[i] - 1.6)
            if t >= ti:
                punteada(img, pos[i - 1], pos[i], suave((t - ti) / max(0.5, entradas[i] - ti)), max(3.0, 11 * k))
        activos = [i for i, te in enumerate(entradas) if t >= te - 0.2]
        for i in activos:
            x, y = pos[i]
            if -200 < x < W + 200 and -200 < y < H + 200:
                ovalo(img, x, y, 96 * k, 70 * k, suave((t - entradas[i] + 0.2) / 1.0), i * 1.7, max(3.0, 9 * k))
                pegar(img, self.pin, x, y, max(16, 40 * k) / 200)
        if e["sello"] is not None and t >= e["t_sello"] and t < e["T"] + e["d"]:
            u = suave((t - e["t_sello"]) / 0.45)
            pegar(img, e["sello"], W - 330, H - 300, 0.66 * (1.4 - 0.4 * u), u)

    def cabecera_de(self, e, tl):
        letras = min(80, int(max(0.0, tl - (0.35 if e["i"] == 0 else 0.8)) * 20))
        clave = (e["i"], letras)
        if clave not in self.cab:
            capa = Image.new("RGBA", (BW, BH), (0, 0, 0, 0))
            cabecera(capa, e["escena"], e["color"], letras)
            self.cab[clave] = capa.resize((W, H), Image.LANCZOS)
        return self.cab[clave]

    def cuadro(self, t):
        x0, y0, vw, vh = camara(self.K, t)
        img = self.mapa.resize((W, H), Image.BICUBIC, box=(x0, y0, x0 + vw, y0 + vh))
        s = W / vw

        def pant(p):
            return (p[0] - x0) * s, (p[1] - y0) * s

        e = next((x for x in reversed(self.escenas) if t >= x["T"] - 1e-6), self.escenas[0])
        tl = t - e["T"]
        ultima = e["i"] == len(self.escenas) - 1
        dur_c = min(2.8, e["d"] * 0.3) if ultima and self.g.get("cierre") else 0.0
        abre = e["d"] - dur_c - 3.6 if ultima else 1e9
        for x in self.escenas:                           # primero las rutas, encima las fotos
            if x["mapa"] and t >= x["entradas"][0] - 0.2:
                self.dibujar_lugares(img, x, t, pant, s)
        for x in self.escenas:
            if not x["mapa"] and t >= (x["entradas"][0] if x["entradas"] else x["T"] + 1.0) and t < x["vence"]:
                self.dibujar_fotos(img, x, t, pant, s)
        self.dibujar_rotulos(img, t, pant, e["T"] + abre if ultima else None)
        if ultima and tl > abre + 0.6:                   # hilos que unen toda la historia
            centros = [pant(x["cartas"][0]["pin"]) for x in self.escenas if not x["mapa"] and x["cartas"] and t < x["vence"]]
            for i in range(1, len(centros)):
                cuerda(img, centros[i - 1], centros[i], suave((tl - abre - 0.6 - i * 0.15) / 0.8), 4.0, 30)
            for p in centros:
                pegar(img, self.pin, p[0], p[1], 0.14, suave((tl - abre - 0.6) / 0.4))
        img = self.pantalla.acabado(img, 0)
        sale = 1.0 - suave((tl - (e["d"] - 0.7)) / 0.5) if not ultima else 1.0 - suave((tl - abre) / 0.6)
        if sale > 0.01:
            cab = self.cabecera_de(e, tl)
            masc = cab.getchannel("A")
            if sale < 0.999:
                masc = masc.point(lambda q: int(q * sale))
            img.paste(cab, (0, 0), masc)
        img = rotulos(img, tl, e, self.g, len(self.escenas), sale)
        if t > self.total - 0.6:                         # fundido a negro
            img = Image.blend(img, self.pantalla.negro, suave((t - self.total + 0.6) / 0.55))
        if t < 0.3:
            img = Image.blend(self.pantalla.negro, img, 0.35 + 0.65 * t / 0.3)
        return img

BLANCO = (255, 255, 255)

def sombrear(d, cuanto, a):
    """Oscurece solo el fondo; las letras van encima, en blanco."""
    d.rectangle([0, 0, W, H], fill=(0, 0, 0, int(255 * cuanto * a)))

def titular(d, lineas, f, a, y=None):
    paso = f.size * 1.2
    y = (H - len(lineas) * paso) / 2 if y is None else y
    for l in lineas:
        texto_centro(d, y, l, f, BLANCO, int(255 * a), 3)
        y += paso
    return y

def rotulos(img, t, e, g, total_escenas, sale):
    i, esc, color, dur = e["i"], e["escena"], e["color"], e["d"]
    capa = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(capa)
    usado = False
    ultima = i == total_escenas - 1
    inicio = inicio_fotos(g, i)
    dur_cierre = min(2.8, dur * 0.3) if ultima and g.get("cierre") else 0
    fin = dur_cierre and t > dur - dur_cierre

    if i == 0 and g.get("titulo") and t < inicio:                          # título de apertura
        a = suave(t / 0.25) * (1 - suave((t - inicio + 0.6) / 0.6))
        if a > 0:
            usado = True
            sombrear(d, 0.6, a)
            f, lineas = ajustar(g["titulo"].upper(), "serif", 118, W - 260, 3)
            y = titular(d, lineas, f, a)
            d.rectangle([W / 2 - 220, y + 14, W / 2 - 220 + 440 * suave(t / 0.7), y + 24], fill=color + (int(255 * a),))
            if g.get("subtitulo"):
                fs, ls = ajustar(g["subtitulo"].upper(), "mono", 44, W - 300)
                texto_centro(d, y + 52, ls[0], fs, BLANCO, int(255 * a), 2)

    if i and esc.get("lugar") and esc.get("fecha") and 1.3 < t < 3.5:      # año: cuando la cámara ya llegó
        a = suave((t - 1.3) / 0.5) * (1 - suave((t - 2.9) / 0.6))
        usado = True
        sombrear(d, 0.45, a)
        f, l = ajustar(str(esc["lugar"]).upper(), "mono", 48, W - 300)
        texto_centro(d, 340, l[0], f, BLANCO, int(255 * a), 2)
        f2, l2 = ajustar(str(esc["fecha"]).upper(), "serif", 210, W - 500)
        texto_centro(d, 420, l2[0], f2, BLANCO, int(255 * a), 3)
        medio, largo = ancho(l2[0], f2) / 2 + 60, 300 * suave((t - 1.5) / 0.8)
        for lado in (-1, 1):
            x = W / 2 + lado * medio
            d.line([(x, 545), (x + lado * largo, 545)], fill=color + (int(255 * a),), width=6)

    tesis = esc.get("tesis") or {}
    t_tesis = max(inicio + 1.0, dur - 3.8 - (dur_cierre + 3.6 if ultima else 0.6))
    en_tesis = bool(tesis.get("tachado") and tesis.get("respuesta")) and t_tesis <= t < t_tesis + 3.4 and not fin
    if en_tesis:                                                           # idea tachada y respuesta
        u = t - t_tesis
        a = suave(u / 0.4) * (1 - suave((u - 2.9) / 0.5))
        usado = True
        sombrear(d, 0.55, a)
        f, l = ajustar(str(tesis["tachado"]).upper(), "mono", 66, W - 320)
        x = (W - ancho(l[0], f)) / 2
        d.text((x, 360), l[0][:int(u * 30)], font=f, fill=BLANCO + (int(255 * a),))
        if u > 1.0:
            d.line([(x - 14, 400), (x - 14 + (ancho(l[0], f) + 28) * suave((u - 1.0) / 0.4), 396)],
                   fill=ROJO + (int(255 * a),), width=11)
        if u > 1.45:
            f2, l2 = ajustar(str(tesis["respuesta"]).upper(), "serif", 170, W - 280)
            x2 = (W - ancho(l2[0] + ".", f2)) / 2
            visible = l2[0][:int((u - 1.45) * 18)]
            d.text((x2, 490), visible, font=f2, fill=BLANCO + (int(255 * a),))
            if len(visible) == len(l2[0]):
                d.text((x2 + ancho(l2[0], f2), 490), ".", font=f2, fill=ROJO + (int(255 * a),))

    frase = str(esc.get("frase", "")).upper()
    _, _, t_frase = tiempos_escena(dur, len(e["cosas"]), inicio, e["mapa"])
    if frase and t >= t_frase and not en_tesis and not fin and sale > 0.01:   # frase de la escena
        a = suave((t - t_frase) / 0.4) * sale
        usado = True
        f, lineas = ajustar(frase, "titulo", 64, W - 260)
        w = ancho(lineas[0], f)
        x0, y0 = (W - w) / 2 - 36, H - 150 + 30 * (1 - a)
        d.rounded_rectangle([x0, y0, x0 + w + 72, y0 + 104], 16, fill=(10, 10, 12, int(232 * a)))
        d.rectangle([x0, y0 + 92, x0 + (w + 72) * suave((t - t_frase) / 0.9), y0 + 104], fill=color + (int(255 * a),))
        d.text((x0 + 36, y0 + (92 - f.size) / 2 - 4), lineas[0], font=f, fill=(255, 255, 255, int(255 * a)))

    letrero = None
    if fin:                                                                # título de cierre
        u = t - (dur - dur_cierre)
        a = suave(u / 0.5)
        usado = True
        sombrear(d, 0.78, a)
        letrero = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        f, lineas = ajustar(g["cierre"].upper(), "serif", 124, W - 260, 3)
        titular(ImageDraw.Draw(letrero), lineas, f, a)
        if u < 0.5 or 1.55 < u < 1.7:                                      # interferencia
            azar = np.random.default_rng(int(u * FPS) + 11)
            for _ in range(10):
                y0 = int(azar.integers(int(H * 0.30), int(H * 0.66)))
                alto, dx = int(azar.integers(8, 40)), int(azar.integers(-60, 60))
                tira = letrero.crop((0, y0, W, y0 + alto))
                letrero.paste((0, 0, 0, 0), (0, y0, W, y0 + alto))
                letrero.paste(tira, (dx, y0))
    if usado:
        img.paste(capa, (0, 0), capa)
    if letrero is not None:
        img.paste(letrero, (0, 0), letrero)
    return img

# ------------------------------------------------------------------ render
def render_escena(args):
    g, i, cortes_f, carpeta, destino, ruta_mapa = args
    destino = Path(destino)
    t0 = time.time()
    esc = Escenario(g, carpeta, [c / FPS for c in cortes_f], Image.fromarray(np.load(ruta_mapa)))
    tmp = destino.with_suffix(".parcial.mp4")
    ff = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
                           "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18",
                           "-pix_fmt", "yuv420p", str(tmp)], stdin=subprocess.PIPE)
    for n in range(cortes_f[i], cortes_f[i + 1]):
        ff.stdin.write(esc.cuadro(n / FPS).tobytes())
    ff.stdin.close()
    if ff.wait() != 0:
        raise RuntimeError(f"ffmpeg no pudo guardar la escena {i + 1}")
    tmp.replace(destino)
    print(f"  escena {i + 1}/{len(cortes_f) - 1} lista en {time.time() - t0:.0f} s", flush=True)

def firma(g, cortes_f, carpeta):
    """El recorrido es uno solo: si algo cambia, se rehace todo."""
    datos = [VERSION, g, cortes_f]
    nombres = [g.get("mapa")] + [f.get("archivo") for e in g["escenas"] for f in (e.get("fotos") or [])]
    for nombre in nombres:
        r = buscar_foto(carpeta, nombre)
        datos.append([r.name, r.stat().st_size] if r else None)
    return hashlib.md5(json.dumps(datos, ensure_ascii=False, sort_keys=True).encode()).hexdigest()[:10]

def renderizar(trabajos, max_segundos, nucleos):
    """En paralelo si el entorno lo permite; si no, una por una."""
    inicio = time.time()
    pendientes = [t for t in trabajos if not Path(t[4]).is_file()]
    while pendientes:
        if max_segundos and time.time() - inicio > max_segundos:
            return False
        lote, pendientes = pendientes[:nucleos], pendientes[nucleos:]
        if nucleos > 1:
            try:
                from concurrent.futures import ProcessPoolExecutor
                with ProcessPoolExecutor(nucleos) as grupo:
                    list(grupo.map(render_escena, lote))
                continue
            except Exception as e:
                print("Sin paralelo, sigo una por una:", type(e).__name__)
                nucleos = 1
        for t in lote:
            if not Path(t[4]).is_file():
                render_escena(t)
    return True

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("guion")
    ap.add_argument("--fotos", default="fotos")
    ap.add_argument("--voz", required=True)
    ap.add_argument("--salida", default="documental.mp4")
    ap.add_argument("--vistas", default="")
    ap.add_argument("--revisar", action="store_true")
    ap.add_argument("--max-segundos", type=int, default=0, help="parar antes de que el entorno corte; 0 = sin tope")
    ap.add_argument("--nucleos", type=int, default=0)
    a = ap.parse_args()
    if not shutil.which("ffmpeg"):
        sys.exit("Falta ffmpeg en este entorno.")
    if not Path(a.voz).is_file():
        sys.exit(f"No encuentro la voz: {a.voz}")
    g = leer_guion(a.guion)
    escenas = g["escenas"]
    voz = leer_voz(a.voz)
    total = len(voz) / SR
    marcas = cortes(escenas, total, silencios(a.voz))
    cortes_f = [int(round(m * FPS)) for m in marcas]
    nfs = [b - c for c, b in zip(cortes_f, cortes_f[1:])]
    faltan = []
    print(f"Voz: {total:.1f} s | escenas: {len(escenas)} | fuente: {ruta_fuente('titulo') or 'básica de Pillow'}")
    for i, (e, nf) in enumerate(zip(escenas, nfs)):
        print(f"  escena {i + 1}: {marcas[i]:6.1f} a {marcas[i + 1]:6.1f} s")
        n = len(e.get("lugares") or [])
        if nf / FPS > 20:
            print(f"AVISO: la escena {i + 1} es larga; conviene partirla.")
        if n and nf / FPS < 3.5 * n + 2:
            print(f"AVISO: la escena {i + 1} es de mapa y es corta; alarga su narración o usa menos lugares.")
        for dato in (e.get("fotos") or []):
            r = buscar_foto(a.fotos, dato.get("archivo"))
            if not r:
                faltan.append(f"escena {i + 1}: {dato.get('archivo')}")
            elif min(Image.open(r).size) < 700:
                print(f"AVISO: {r.name} tiene poca resolución y se verá borrosa; usa una de 1000 px o más.")
    print("Fotos que faltan: " + ("ninguna" if not faltan else "; ".join(faltan)))
    if a.revisar:
        return
    cuadros_g = [c / FPS for c in cortes_f]
    if a.vistas:
        esc = Escenario(g, a.fotos, cuadros_g, hacer_mapa(g, a.fotos))
        cols = 2 if len(escenas) < 5 else 3
        hoja = Image.new("RGB", (cols * 640, math.ceil(len(escenas) / cols) * 360), (0, 0, 0))
        for i, e in enumerate(esc.escenas):
            parte = 0.45 if i == len(escenas) - 1 else 0.82
            im = esc.cuadro(e["T"] + e["d"] * parte)
            hoja.paste(im.resize((640, 360), Image.LANCZOS), ((i % cols) * 640, (i // cols) * 360))
        hoja.save(a.vistas, quality=92)
        print("Vistas guardadas en", a.vistas)
        return
    trabajo = Path(a.salida).resolve().parent / "_partes"
    trabajo.mkdir(parents=True, exist_ok=True)
    marca = firma(g, cortes_f, a.fotos)
    partes = [trabajo / f"escena_{i:02d}_{marca}.mp4" for i in range(len(nfs))]
    ruta_mapa = trabajo / f"mapa_{marca}.npy"
    if not ruta_mapa.is_file():
        np.save(ruta_mapa, np.asarray(hacer_mapa(g, a.fotos)))
    trabajos = [(g, i, cortes_f, a.fotos, str(p), str(ruta_mapa)) for i, p in enumerate(partes)]
    nucleos = a.nucleos or max(1, min(4, os.cpu_count() or 1))
    if not renderizar(trabajos, a.max_segundos, nucleos):
        print(f"PAUSA: faltan {sum(not p.is_file() for p in partes)} escenas. Vuelve a ejecutar el mismo comando.")
        return
    lista = trabajo / "lista.txt"
    lista.write_text("".join(f"file '{p.name}'\n" for p in partes), encoding="utf-8")
    mezcla = trabajo / "audio.wav"
    with wave.open(str(mezcla), "wb") as w:
        w.setnchannels(voz.shape[1])
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(efectos(voz, marcas, g).tobytes())
    ejecutar(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(lista), "-i", str(mezcla),
              "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k",
              "-movflags", "+faststart", str(Path(a.salida).resolve())])
    print("LISTO:", a.salida)

if __name__ == "__main__":
    main()
