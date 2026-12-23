"""Mapa del mundo real (contornos de Natural Earth) con relieve dibujado."""
import gzip, json, math
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

DATOS = Path(__file__).resolve().parent.parent / "datos" / "mundo.json.gz"
_paises = None

MARES = [("Océano Atlántico", 30, -42), ("Océano Atlántico", -22, -18), ("Océano Pacífico", 8, -130),
         ("Océano Pacífico", 18, 160), ("Océano Índico", -18, 78), ("Mar Caribe", 15, -75),
         ("Golfo de México", 25, -90), ("Mar Mediterráneo", 35, 17), ("Mar del Norte", 56.5, 3),
         ("Mar Báltico", 58, 20), ("Mar Negro", 43.2, 34.5), ("Mar Rojo", 20, 38.3), ("Mar Arábigo", 14, 64),
         ("Golfo de Bengala", 14, 88), ("Mar de China", 15, 115), ("Mar de Japón", 40, 135),
         ("Mar Caspio", 42, 50.5)]

# Cordilleras principales en su ubicación aproximada: (puntos lat,lon), ancho en grados, altura 0-1
CORDILLERAS = [
    ([(10, -73), (5, -76), (0, -78.5), (-6, -78), (-13, -72), (-17, -68), (-24, -67), (-33, -70), (-41, -71.5), (-52, -73)], 1.5, 1.0),
    ([(1, -77), (4, -75.4), (7, -75.2), (9, -74.5)], .55, .75), ([(2, -76.6), (7, -76.5)], .45, .6),
    ([(8, -72), (11, -73)], .5, .8), ([(8, -72), (10, -68), (10.5, -64)], .6, .5),
    ([(31, -109), (25, -106), (20, -103)], 1.1, .7), ([(28, -101), (22, -99), (18, -96.5)], .8, .6),
    ([(17, -92), (14.5, -90), (12, -85), (9, -83)], .7, .6), ([(60, -128), (53, -120), (47, -114), (40, -106), (33, -106)], 2.0, .9),
    ([(40, -121), (35.5, -118)], .8, .75), ([(49, -121), (42, -122)], .7, .6), ([(34, -84.5), (38, -80), (42, -75), (46, -70)], 1.0, .45),
    ([(61, -150), (63, -145), (60, -138)], 1.5, .85), ([(44.2, 6.8), (46, 7.5), (46.8, 10), (47.2, 13), (47.5, 15.5)], .75, .95),
    ([(43.1, -1.5), (42.5, 2)], .45, .7), ([(44.5, 9), (42, 13.5), (39.5, 16)], .55, .55),
    ([(49.3, 19), (48, 24), (45.5, 25.5), (45, 22.5)], .8, .6), ([(46, 14), (43.5, 18), (40, 21)], .8, .55),
    ([(40.5, -5), (41, -3)], .6, .4), ([(37, -5), (38.5, -.5)], .6, .5), ([(59, 7), (63, 11), (68, 18), (70, 23)], 1.3, .65),
    ([(51, 58), (60, 59), (67, 65)], 1.0, .55), ([(44, 39), (43, 43), (41, 48)], .8, .95),
    ([(30, -9), (32.5, -4), (35, 2), (36.5, 7)], 1.0, .65), ([(13, 38.5), (9, 39), (7, 39)], 1.8, .7),
    ([(-1, 35), (-3, 37), (-9, 34)], 1.0, .55), ([(-30.5, 28), (-28, 29.5)], 1.0, .6), ([(37, 30), (37.5, 35), (38.5, 40)], .8, .65),
    ([(38, 45), (33, 49), (29, 53), (27, 57)], 1.4, .75), ([(37, 49), (36, 53)], .6, .7), ([(34.5, 68), (36, 71)], 1.4, .85),
    ([(35, 74), (31, 79), (28, 85), (27.8, 90), (29, 95)], 1.5, 1.0), ([(33, 82), (34, 90), (33, 98)], 4.0, .5),
    ([(40, 70), (42, 80), (43, 90)], 1.4, .8), ([(50, 86), (47, 92), (44, 98)], 1.4, .65),
    ([(35, 137.5), (37, 138.5), (40, 141)], .6, .65), ([(-17, 145), (-28, 152), (-37, 147)], 1.2, .45),
    ([(-45.5, 168), (-42, 172)], .5, .8), ([(5, 95), (-4, 102), (-7, 108), (-8, 115)], .6, .55),
    ([(21, 103), (16, 107), (12, 108)], .7, .5), ([(-12, -43), (-20, -44), (-27, -50)], 2.0, .3)]

TIERRAS = [(222, 199, 146), (181, 199, 139), (226, 178, 132), (170, 193, 160), (214, 172, 152), (205, 190, 152)]
DESTACADO = (244, 164, 58)

PALETAS = {
    "natural": dict(mar=((48, 124, 170), (18, 58, 100)), halos=((74, 156, 190), (128, 202, 214)), sombra=(6, 26, 48),
                    tierras=TIERRAS, destacado=DESTACADO, borde=(92, 66, 46), rotulo_mar=(214, 238, 246),
                    halo_mar=(14, 52, 90)),
    # atlas antiguo cálido: mar teja y tierras de pergamino
    "antiguo": dict(mar=((156, 70, 42), (86, 32, 20)), halos=((182, 94, 56), (216, 138, 84)), sombra=(44, 12, 6),
                    tierras=[(236, 207, 152), (219, 178, 122), (231, 196, 140), (208, 166, 112), (241, 218, 168),
                             (224, 193, 143)],
                    destacado=(255, 184, 46), borde=(104, 56, 30), rotulo_mar=(250, 226, 188), halo_mar=(96, 38, 22)),
}


def paises():
    global _paises
    if _paises is None:
        with gzip.open(DATOS, "rt", encoding="utf-8") as f:
            _paises = [{"n": p["n"], "a": [np.array(a, np.float32).reshape(-1, 2) / 100 for a in p["a"]]}
                       for p in json.load(f)]
    return _paises


def dentro(lon, lat, anillo):
    x, y = anillo[:, 0], anillo[:, 1]
    x2, y2 = np.roll(x, 1), np.roll(y, 1)
    cruza = (y > lat) != (y2 > lat)
    if not cruza.any():
        return False
    xi = (x2[cruza] - x[cruza]) * (lat - y[cruza]) / (y2[cruza] - y[cruza]) + x[cruza]
    return int((lon < xi).sum()) % 2 == 1


class Vista:
    """Convierte latitud/longitud en píxeles de una imagen w x h."""
    def __init__(self, puntos, w, h):
        lats = [p[0] for p in puntos]
        lons = [p[1] for p in puntos]
        self.lat0 = (max(lats) + min(lats)) / 2
        self.lon0 = (max(lons) + min(lons)) / 2
        self.k = max(0.25, math.cos(math.radians(self.lat0)))
        ancho = max((max(lons) - min(lons)) * self.k * 1.7, (max(lats) - min(lats)) * 1.7 * w / h, 30.0)
        self.w, self.h = w, h
        self.s = w / ancho                                  # píxeles por grado

    def xy(self, lat, lon):
        return ((lon - self.lon0) * self.k * self.s + self.w / 2, (self.lat0 - lat) * self.s + self.h / 2)


def ruido_geo(x, y, tabla):
    xi, yi = np.floor(x).astype(np.int32), np.floor(y).astype(np.int32)
    fx, fy = x - xi, y - yi
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    a, b = xi & 255, yi & 255
    a1, b1 = (a + 1) & 255, (b + 1) & 255
    arriba = tabla[b, a] * (1 - fx) + tabla[b, a1] * fx
    abajo = tabla[b1, a] * (1 - fx) + tabla[b1, a1] * fx
    return arriba * (1 - fy) + abajo * fy


def relieve(v, w, h):
    """(altura de montañas, textura del terreno) en una rejilla w x h."""
    esc = w / v.w
    xs = (np.arange(w, dtype=np.float32) / esc - v.w / 2) / (v.s * v.k) + v.lon0
    ys = v.lat0 - (np.arange(h, dtype=np.float32) / esc - v.h / 2) / v.s
    lon, lat = np.meshgrid(xs, ys)
    tabla = np.random.default_rng(11).random((256, 256)).astype(np.float32)
    px_grado = v.s * esc
    crestas, suma, amp, frec = np.zeros_like(lon), 0.0, 1.0, 0.9
    detalle = np.zeros_like(lon)
    while frec < px_grado / 5 and frec < 120:
        n = ruido_geo(lon * frec * v.k + 31.7, lat * frec + 7.3, tabla)
        crestas += amp * (1 - np.abs(2 * n - 1)) ** 2
        detalle += amp * n
        suma += amp
        amp *= 0.55
        frec *= 2.1
    crestas /= suma or 1
    detalle /= suma or 1
    altura = np.zeros_like(lon)
    # deformar un poco las coordenadas para que las cordilleras no sean líneas rectas
    wx = lon + (ruido_geo(lon * 0.8 + 3, lat * 0.8, tabla) - 0.5) * 1.5
    wy = lat + (ruido_geo(lon * 0.8, lat * 0.8 + 9, tabla) - 0.5) * 1.5
    vl, vr, vb, vt = float(xs.min()), float(xs.max()), float(ys.min()), float(ys.max())
    for puntos, anchura, alto in CORDILLERAS:
        la = [p[0] for p in puntos]
        lo = [p[1] for p in puntos]
        m = anchura * 2.5
        if max(lo) + m < vl or min(lo) - m > vr or max(la) + m < vb or min(la) - m > vt:
            continue
        d2 = np.full(lon.shape, 1e9, np.float32)
        for (a_la, a_lo), (b_la, b_lo) in zip(puntos, puntos[1:]):
            ex, ey = (b_lo - a_lo) * v.k, b_la - a_la
            px, py = (wx - a_lo) * v.k, wy - a_la
            u = np.clip((px * ex + py * ey) / (ex * ex + ey * ey + 1e-9), 0, 1)
            d2 = np.minimum(d2, (px - u * ex) ** 2 + (py - u * ey) ** 2)
        altura = np.maximum(altura, alto * np.exp(-d2 / (anchura ** 2)))
    return altura * (0.25 + 1.1 * crestas), detalle


def dibujar(puntos, w, h, fuente, estilo="antiguo", marcar=True):
    """Imagen del mapa y la función de proyección. puntos = [(lat, lon), ...]"""
    pal = PALETAS.get(estilo, PALETAS["antiguo"])
    v = Vista(puntos, w, h)
    margen = 3
    izq = v.lon0 - w / 2 / (v.s * v.k) - margen
    der = v.lon0 + w / 2 / (v.s * v.k) + margen
    abajo = v.lat0 - h / 2 / v.s - margen
    arriba = v.lat0 + h / 2 / v.s + margen

    visibles = []                                           # (país, anillos en píxeles, destacado)
    for p in paises():
        anillos = []
        marcado = False
        for a in p["a"]:
            lon = a[:, 0]
            if np.ptp(lon) > 180 and a[:, 1].min() > -60:      # cruza el antimeridiano: sin rayas
                lon = np.degrees(np.unwrap(np.radians(lon)))
            if lon.mean() - v.lon0 > 180:
                lon = lon - 360
            elif lon.mean() - v.lon0 < -180:
                lon = lon + 360
            if lon.max() < izq or lon.min() > der or a[:, 1].max() < abajo or a[:, 1].min() > arriba:
                continue
            x, y = v.xy(a[:, 1], lon)
            anillos.append(np.stack([x, y], axis=1))
            if marcar and any(dentro(lo, la, a) for la, lo in puntos):
                marcado = True
        if anillos:
            visibles.append((p["n"], anillos, marcado))

    mascara = Image.new("L", (w, h), 0)
    md = ImageDraw.Draw(mascara)
    for _, anillos, _m in visibles:
        for a in anillos:
            md.polygon([tuple(q) for q in a.tolist()], fill=255)

    # mar: degradado limpio y aguas claras junto a la costa
    yy, xx = np.mgrid[0:90, 0:160].astype(np.float32)
    r = np.clip(((xx - 80) / 105) ** 2 + ((yy - 45) / 70) ** 2, 0, 1)[..., None]
    mar = np.array(pal["mar"][0], np.float32) * (1 - r) + np.array(pal["mar"][1], np.float32) * r
    base = Image.fromarray(mar.astype(np.uint8), "RGB").resize((w, h), Image.BICUBIC)
    chica = mascara.resize((w // 8, h // 8), Image.BILINEAR)
    for radio, color, fuerza in ((14, pal["halos"][0], 1.4), (4, pal["halos"][1], 1.5)):
        halo = chica.filter(ImageFilter.GaussianBlur(radio)).point(lambda q, f=fuerza: min(255, int(q * f)))
        base.paste(Image.new("RGB", (w, h), color), (0, 0), halo.resize((w, h), Image.BICUBIC))

    # sombra bajo los países: la tierra se ve levantada del mar
    sombra = chica.filter(ImageFilter.GaussianBlur(2)).resize((w, h), Image.BICUBIC)
    sombra = ImageChops.offset(sombra, int(w * 0.003), int(w * 0.006)).point(lambda q: int(q * 0.55))
    base.paste(Image.new("RGB", (w, h), pal["sombra"]), (0, 0), sombra)

    tierra = Image.new("RGB", (w, h), pal["tierras"][0])
    td = ImageDraw.Draw(tierra)
    for i, (_, anillos, marcado) in enumerate(visibles):
        for a in anillos:
            td.polygon([tuple(q) for q in a.tolist()], fill=pal["destacado"] if marcado else pal["tierras"][i % len(pal["tierras"])])

    # relieve: sombreado de montañas
    rw, rh = w // 2, h // 2
    montes, textura = relieve(v, rw, rh)
    elev = montes * 1.0 + textura * 0.10
    px_grado = v.s * rw / v.w
    gy, gx = np.gradient(elev.astype(np.float32))
    pendiente = (gx + gy) * px_grado * 0.16
    luz = np.clip(1 + pendiente, 0.55, 1.34).astype(np.float32)
    arr = np.asarray(tierra.resize((rw, rh), Image.BILINEAR), np.float32)
    color = np.asarray(tierra, np.float32)
    peso = np.clip((montes - 0.18) / 0.55, 0, 1)
    nieve = np.clip((montes - 0.80) / 0.22, 0, 1)
    pintado = arr * (1 - peso[..., None] * 0.55) + np.array([150, 108, 72], np.float32) * (peso[..., None] * 0.55)
    pintado = pintado * (1 - nieve[..., None]) + np.array([244, 240, 232], np.float32) * nieve[..., None]
    # diferencia respecto al color plano, ampliada: los bordes entre países siguen nítidos
    delta = np.clip(pintado * luz[..., None] - arr, -128, 127)
    delta_img = Image.fromarray((delta + 128).astype(np.uint8), "RGB").resize((w, h), Image.BICUBIC)
    tierra = ImageChops.add(tierra, delta_img, 1.0, -128)
    del color
    base.paste(tierra, (0, 0), mascara)

    d = ImageDraw.Draw(base, "RGBA")
    grosor = max(3, w // 1900)
    for _, anillos, marcado in visibles:
        for a in anillos:
            linea = [tuple(q) for q in a.tolist()]
            d.line(linea + linea[:1], fill=pal["borde"] + (215,), width=grosor)
    for _, anillos, marcado in visibles:
        if marcado:
            for a in anillos:
                linea = [tuple(q) for q in a.tolist()]
                d.line(linea + linea[:1], fill=(255, 244, 214, 255), width=grosor * 3, joint="curve")
    paso = 5 if w / v.s < 45 else 10 if w / v.s < 100 else 20
    for lon in range(int(izq // paso) * paso, int(der) + 1, paso):
        x = v.xy(0, lon)[0]
        d.line([(x, 0), (x, h)], fill=(255, 255, 255, 28), width=2)
    for lat in range(int(abajo // paso) * paso, int(arriba) + 1, paso):
        y = v.xy(lat, 0)[1]
        d.line([(0, y), (w, y)], fill=(255, 255, 255, 28), width=2)

    ocupado = [v.xy(lat, lon) for lat, lon in puntos]

    def rotular(texto, cx, cy, tam, tinta, halo):
        tam = int(tam * 0.72)
        f = fuente("serif", tam)
        caja = f.getbbox(texto)
        tw = caja[2]
        if not (tw / 2 + 20 < cx < w - tw / 2 - 20 and tam < cy < h - tam):
            return
        for px, py in ocupado:
            if abs(px - cx) < tw / 2 + w * 0.035 and abs(py - cy) < tam + h * 0.04:
                cy = py - h * 0.085 if cy <= py else py + h * 0.085
        d.text((cx - tw / 2, cy - tam / 2), texto, font=f, fill=tinta, stroke_width=max(3, tam // 16), stroke_fill=halo)

    for nombre, anillos, marcado in visibles:
        if not nombre:
            continue
        mayor = max(anillos, key=lambda a: np.ptp(a[:, 0]) * np.ptp(a[:, 1]))
        x0, y0 = max(0.0, float(mayor[:, 0].min())), max(0.0, float(mayor[:, 1].min()))
        x1, y1 = min(float(w), float(mayor[:, 0].max())), min(float(h), float(mayor[:, 1].max()))
        lado = min(x1 - x0, (y1 - y0) * 1.8)
        if lado < w * 0.055:
            continue
        cx, cy = float(np.clip(mayor[:, 0], 0, w).mean()), float(np.clip(mayor[:, 1], 0, h).mean())
        tam = int(min(w * 0.030, max(w * 0.013, lado * 0.9 / max(4, len(nombre)))))
        rotular(nombre.upper(), cx, cy, tam if not marcado else int(tam * 1.15),
                (58, 36, 20, 255), (252, 238, 204, 220 if marcado else 150))
    for nombre, lat, lon in MARES:
        if w / v.s > 120 and not nombre.startswith("Océano"):    # mapamundi: solo océanos
            continue
        if izq + margen < lon < der - margen and abajo + margen < lat < arriba - margen:
            x, y = v.xy(lat, lon)
            if mascara.getpixel((int(min(w - 1, max(0, x))), int(min(h - 1, max(0, y))))) == 0:
                rotular(" ".join(nombre.upper()), x, y, int(w * 0.012), pal["rotulo_mar"] + (235,), pal["halo_mar"] + (190,))
    return base, v
