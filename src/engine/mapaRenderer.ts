import { feature } from 'topojson-client';
import type { FeatureCollection, Geometry, Position } from 'geojson';
import worldAtlas50m from 'world-atlas/countries-50m.json';
import { translateCountryName } from '../data/countryNamesEs';
import type { AspectMode, EstiloMapa, RGB } from '../types/documentary';
import { createRng, dentro, getLayoutConfig, normalizeStyle, TINTES, Vista } from './math';

export interface ParsedCountry {
  name: string;
  rings: Array<Array<[number, number]>>; // [lon, lat]
}

interface Palette {
  mar: [RGB, RGB];
  halos: [RGB, RGB];
  sombra: RGB;
  tierras: RGB[];
  destacado: RGB;
  borde: RGB;
  bordeDestacado: string;
  rotuloTierra: string;
  haloTierra: string;
  haloTierraDestacado: string;
  rotuloMar: RGB;
  haloMar: RGB;
  graticula: string;
  relieveAlpha: number;
}

const TIERRAS_NATURAL: RGB[] = [
  [222, 199, 146],
  [181, 199, 139],
  [226, 178, 132],
  [170, 193, 160],
  [214, 172, 152],
  [205, 190, 152],
];

const PALETAS: Record<'natural' | 'antiguo' | 'terror', Palette> = {
  natural: {
    mar: [
      [48, 124, 170],
      [18, 58, 100],
    ],
    halos: [
      [74, 156, 190],
      [128, 202, 214],
    ],
    sombra: [6, 26, 48],
    tierras: TIERRAS_NATURAL,
    destacado: [244, 164, 58],
    borde: [92, 66, 46],
    bordeDestacado: 'rgba(255, 244, 214, 0.98)',
    rotuloTierra: 'rgba(58, 36, 20, 1)',
    haloTierra: 'rgba(252, 238, 204, 0.65)',
    haloTierraDestacado: 'rgba(252, 238, 204, 0.9)',
    rotuloMar: [214, 238, 246],
    haloMar: [14, 52, 90],
    graticula: 'rgba(255, 255, 255, 0.11)',
    relieveAlpha: 0.55,
  },
  // Exact warm antique atlas palette from mapa.py
  antiguo: {
    mar: [
      [156, 70, 42], // #9c462a
      [86, 32, 20],  // #562014
    ],
    halos: [
      [182, 94, 56],  // #b65e38
      [216, 138, 84], // #d88a54
    ],
    sombra: [44, 12, 6], // #2c0c06
    tierras: [
      [236, 207, 152], // #eccf98
      [219, 178, 122], // #dbb27a
      [231, 196, 140], // #e7c48c
      [208, 166, 112], // #d0a670
      [241, 218, 168], // #f1daa8
      [224, 193, 143], // #e0c18f
    ],
    destacado: [255, 184, 46], // #ffb82e
    borde: [104, 56, 30],      // #68381e
    bordeDestacado: 'rgba(255, 244, 214, 0.98)',
    rotuloTierra: 'rgba(58, 36, 20, 1)',
    haloTierra: 'rgba(252, 238, 204, 0.65)',
    haloTierraDestacado: 'rgba(252, 238, 204, 0.9)',
    rotuloMar: [250, 226, 188],
    haloMar: [96, 38, 22],
    graticula: 'rgba(255, 255, 255, 0.11)',
    relieveAlpha: 0.55,
  },
  // Terror Oscuro: charcoal-crimson sea (#261015 -> #12090b), dark ash land (#5c524b / #3d3530),
  // blood-red highlighted country (#b3121b) with cream border (#f2e8d5)
  terror: {
    mar: [
      [38, 16, 21], // #261015
      [18, 9, 11],  // #12090b
    ],
    halos: [
      [56, 21, 26],
      [82, 28, 33],
    ],
    sombra: [8, 3, 4],
    tierras: [
      [92, 82, 75], // #5c524b
      [76, 67, 61], // #4c433d
      [61, 53, 48], // #3d3530
      [84, 74, 67], // #544a43
      [69, 60, 55], // #453c37
      [98, 87, 79], // #62574f
    ],
    destacado: [179, 18, 27], // #b3121b
    borde: [28, 22, 20],
    bordeDestacado: 'rgba(242, 232, 213, 0.98)', // #f2e8d5
    rotuloTierra: 'rgba(242, 232, 213, 0.92)',
    haloTierra: 'rgba(18, 9, 11, 0.88)',
    haloTierraDestacado: 'rgba(42, 6, 9, 0.94)',
    rotuloMar: [194, 150, 148],
    haloMar: [18, 9, 11],
    graticula: 'rgba(242, 232, 213, 0.08)',
    relieveAlpha: 0.42,
  },
};

const MARES: Array<[string, number, number]> = [
  ['Océano Atlántico', 30, -42],
  ['Océano Atlántico', -22, -18],
  ['Océano Pacífico', 8, -130],
  ['Océano Pacífico', 18, 160],
  ['Océano Índico', -18, 78],
  ['Mar Caribe', 15, -75],
  ['Golfo de México', 25, -90],
  ['Mar Mediterráneo', 35, 17],
  ['Mar del Norte', 56.5, 3],
  ['Mar Báltico', 58, 20],
  ['Mar Negro', 43.2, 34.5],
  ['Mar Rojo', 20, 38.3],
  ['Mar Arábigo', 14, 64],
  ['Golfo de Bengala', 14, 88],
  ['Mar de China', 15, 115],
  ['Mar de Japón', 40, 135],
  ['Mar Caspio', 42, 50.5],
];

let _cachedCountries: ParsedCountry[] | null = null;
let _noiseTable: Float32Array | null = null;

function getNoiseTable(): Float32Array {
  if (!_noiseTable) {
    const rng = createRng(11);
    _noiseTable = new Float32Array(256 * 256);
    for (let i = 0; i < _noiseTable.length; i++) {
      _noiseTable[i] = rng();
    }
  }
  return _noiseTable;
}

function sampleNoise(x: number, y: number, table: Float32Array): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  let fx = x - xi;
  let fy = y - yi;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = xi & 255;
  const b = yi & 255;
  const a1 = (a + 1) & 255;
  const b1 = (b + 1) & 255;
  const row0 = b * 256;
  const row1 = b1 * 256;
  const top = table[row0 + a] * (1 - fx) + table[row0 + a1] * fx;
  const bot = table[row1 + a] * (1 - fx) + table[row1 + a1] * fx;
  return top * (1 - fy) + bot * fy;
}

function extractRings(geom: Geometry | null): Array<Array<[number, number]>> {
  const out: Array<Array<[number, number]>> = [];
  if (!geom) return out;
  const pushRing = (posList: Position[]) => {
    if (posList.length < 3) return;
    const ring: Array<[number, number]> = new Array(posList.length);
    for (let i = 0; i < posList.length; i++) {
      ring[i] = [posList[i][0], posList[i][1]];
    }
    out.push(ring);
  };
  if (geom.type === 'Polygon') {
    if (geom.coordinates[0]) pushRing(geom.coordinates[0]);
  } else if (geom.type === 'MultiPolygon') {
    for (const poly of geom.coordinates) {
      if (poly[0]) pushRing(poly[0]);
    }
  }
  return out;
}

export function getCountries(): ParsedCountry[] {
  if (_cachedCountries) return _cachedCountries;
  const topo = worldAtlas50m as unknown as Parameters<typeof feature>[0] & {
    objects: { countries: Parameters<typeof feature>[1] };
  };
  const geo = feature(topo, topo.objects.countries) as unknown as FeatureCollection<
    Geometry,
    { name?: string }
  >;
  const list: ParsedCountry[] = [];
  for (const f of geo.features) {
    const rawName = f.properties?.name || '';
    const rings = extractRings(f.geometry);
    if (rings.length > 0) {
      list.push({
        name: translateCountryName(rawName),
        rings,
      });
    }
  }
  _cachedCountries = list;
  return _cachedCountries;
}

// Logical map canvas draw scale (2/3 of MWxMH = 3840x2160 in 16:9 or 2160x3840 in 9:16)
export const MAP_DRAW_SCALE = 2 / 3;
export const MAP_CW = Math.round(5760 * MAP_DRAW_SCALE); // 3840
export const MAP_CH = Math.round(3240 * MAP_DRAW_SCALE); // 2160

function unwrapLongitudes(lons: number[]): number[] {
  const out = new Array<number>(lons.length);
  out[0] = lons[0];
  for (let i = 1; i < lons.length; i++) {
    let diff = lons[i] - out[i - 1];
    while (diff > 180) diff -= 360;
    while (diff < -180) diff += 360;
    out[i] = out[i - 1] + diff;
  }
  return out;
}

// Draw full relief map with exact mapa.py palette, mountain shading, coastal halos & Spanish serif labels
export function drawWorldMap(
  puntos: Array<[number, number]>,
  estiloRaw: string | EstiloMapa = 'antiguo',
  marcar = true,
  customMapImage?: HTMLImageElement | null,
  aspect: AspectMode = '16:9'
): { canvas: HTMLCanvasElement; vista: Vista } {
  const cfg = getLayoutConfig(aspect);
  const mapCW = Math.round(cfg.MW * MAP_DRAW_SCALE);
  const mapCH = Math.round(cfg.MH * MAP_DRAW_SCALE);
  const isVert = aspect === '9:16';

  const vista = new Vista(puntos, cfg.MW, cfg.MH);
  const canvas = document.createElement('canvas');
  canvas.width = mapCW;
  canvas.height = mapCH;
  const ctx = canvas.getContext('2d', { willReadFrequently: false })!;

  // If user supplied a custom map background image, cover-fit it directly
  if (customMapImage && customMapImage.naturalWidth > 0) {
    const iw = customMapImage.naturalWidth;
    const ih = customMapImage.naturalHeight;
    const scale = Math.max(mapCW / iw, mapCH / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    ctx.drawImage(customMapImage, (mapCW - dw) / 2, (mapCH - dh) / 2, dw, dh);
    return { canvas, vista };
  }

  const estilo = normalizeStyle(estiloRaw);
  const pal =
    estilo === 'natural'
      ? PALETAS.natural
      : estilo === 'terror'
      ? PALETAS.terror
      : PALETAS.antiguo;
  const v = new Vista(puntos, mapCW, mapCH);

  const margen = 3;
  const izq = v.lon0 - mapCW / 2 / (v.s * v.k) - margen;
  const der = v.lon0 + mapCW / 2 / (v.s * v.k) + margen;
  const abajo = v.lat0 - mapCH / 2 / v.s - margen;
  const arriba = v.lat0 + mapCH / 2 / v.s + margen;

  const countries = getCountries();
  const visibles: Array<{
    name: string;
    pixelRings: Array<Array<[number, number]>>;
    marked: boolean;
  }> = [];

  for (const country of countries) {
    const pixelRings: Array<Array<[number, number]>> = [];
    let marked = false;
    for (const ring of country.rings) {
      let minLat = Infinity;
      let maxLat = -Infinity;
      const rawLons: number[] = new Array(ring.length);
      for (let i = 0; i < ring.length; i++) {
        rawLons[i] = ring[i][0];
        const lat = ring[i][1];
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
      }
      const ptpLon = Math.max(...rawLons) - Math.min(...rawLons);
      const lons = ptpLon > 180 && minLat > -60 ? unwrapLongitudes(rawLons) : rawLons;
      let sumLon = 0;
      for (let i = 0; i < lons.length; i++) sumLon += lons[i];
      const meanLon = sumLon / lons.length;
      const shift = meanLon - v.lon0 > 180 ? -360 : meanLon - v.lon0 < -180 ? 360 : 0;

      let minLon = Infinity;
      let maxLon = -Infinity;
      for (let i = 0; i < lons.length; i++) {
        const lv = lons[i] + shift;
        if (lv < minLon) minLon = lv;
        if (lv > maxLon) maxLon = lv;
      }

      if (maxLon < izq || minLon > der || maxLat < abajo || minLat > arriba) {
        continue;
      }

      const pxRing: Array<[number, number]> = new Array(ring.length);
      for (let i = 0; i < ring.length; i++) {
        pxRing[i] = v.xy(ring[i][1], lons[i] + shift);
      }
      pixelRings.push(pxRing);

      if (marcar && !marked) {
        for (const [pla, plo] of puntos) {
          if (dentro(plo, pla, ring)) {
            marked = true;
            break;
          }
        }
      }
    }
    if (pixelRings.length > 0) {
      visibles.push({ name: country.name, pixelRings, marked });
    }
  }

  // Helper to trace polygon rings onto a context
  const traceRing = (c: CanvasRenderingContext2D, ring: Array<[number, number]>, s = 1) => {
    if (ring.length < 2) return;
    c.moveTo(ring[0][0] * s, ring[0][1] * s);
    for (let i = 1; i < ring.length; i++) {
      c.lineTo(ring[i][0] * s, ring[i][1] * s);
    }
    c.closePath();
  };

  // 1. Sea radial gradient matching aspect ratio cleanly
  const sgW = isVert ? 90 : 160;
  const sgH = isVert ? 160 : 90;
  const seaCanvas = document.createElement('canvas');
  seaCanvas.width = sgW;
  seaCanvas.height = sgH;
  const sctx = seaCanvas.getContext('2d')!;
  const seaImg = sctx.createImageData(sgW, sgH);
  for (let y = 0; y < sgH; y++) {
    for (let x = 0; x < sgW; x++) {
      const rx = (x - sgW / 2) / (sgW * 0.65);
      const ry = (y - sgH / 2) / (sgH * 0.72);
      const r = Math.min(1, Math.max(0, rx * rx + ry * ry));
      const idx = (y * sgW + x) * 4;
      seaImg.data[idx] = Math.round(pal.mar[0][0] * (1 - r) + pal.mar[1][0] * r);
      seaImg.data[idx + 1] = Math.round(pal.mar[0][1] * (1 - r) + pal.mar[1][1] * r);
      seaImg.data[idx + 2] = Math.round(pal.mar[0][2] * (1 - r) + pal.mar[1][2] * r);
      seaImg.data[idx + 3] = 255;
    }
  }
  sctx.putImageData(seaImg, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(seaCanvas, 0, 0, mapCW, mapCH);

  // 2. Low-res land mask for coastal halos & drop shadow (fast & smooth!)
  const ms = 1 / 8;
  const mW = Math.round(mapCW * ms);
  const mH = Math.round(mapCH * ms);
  const maskSmall = document.createElement('canvas');
  maskSmall.width = mW;
  maskSmall.height = mH;
  const mctx = maskSmall.getContext('2d')!;
  mctx.fillStyle = '#ffffff';
  mctx.beginPath();
  for (const vis of visibles) {
    for (const ring of vis.pixelRings) {
      traceRing(mctx, ring, ms);
    }
  }
  mctx.fill('evenodd');

  // Helper to paint tinted blurred halo layer
  const drawHaloLayer = (blurPx: number, color: RGB, opacity: number, offX = 0, offY = 0) => {
    const tmp = document.createElement('canvas');
    tmp.width = mW;
    tmp.height = mH;
    const tctx = tmp.getContext('2d')!;
    tctx.filter = `blur(${blurPx}px)`;
    tctx.drawImage(maskSmall, 0, 0);
    tctx.filter = 'none';
    tctx.globalCompositeOperation = 'source-in';
    tctx.fillStyle = `rgb(${color[0]},${color[1]},${color[2]})`;
    tctx.fillRect(0, 0, mW, mH);
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.drawImage(tmp, offX, offY, mapCW, mapCH);
    ctx.restore();
  };

  // Coastal halos
  drawHaloLayer(10, pal.halos[0], 0.85);
  drawHaloLayer(3.2, pal.halos[1], 0.9);

  // Continent drop shadow
  const maxDim = Math.max(mapCW, mapCH);
  drawHaloLayer(2, pal.sombra, 0.55, maxDim * 0.003, maxDim * 0.006);

  // 3. Land polygons + relief mountain shading onto landCanvas
  const landCanvas = document.createElement('canvas');
  landCanvas.width = mapCW;
  landCanvas.height = mapCH;
  const lctx = landCanvas.getContext('2d')!;

  // Clip strictly to land mask
  lctx.save();
  lctx.beginPath();
  for (const vis of visibles) {
    for (const ring of vis.pixelRings) {
      traceRing(lctx, ring, 1);
    }
  }
  lctx.clip();

  // Fill each country with base tone / highlighted country tone
  visibles.forEach((vis, i) => {
    const fill = vis.marked ? pal.destacado : pal.tierras[i % pal.tierras.length];
    lctx.fillStyle = `rgb(${fill[0]},${fill[1]},${fill[2]})`;
    lctx.beginPath();
    for (const ring of vis.pixelRings) {
      traceRing(lctx, ring, 1);
    }
    lctx.fill();
  });

  // Procedural mountain relief shading overlay matching aspect ratio
  const rw = isVert ? 405 : 720;
  const rh = isVert ? 720 : 405;
  const reliefCanvas = computeReliefOverlay(v, rw, rh);
  lctx.save();
  lctx.globalCompositeOperation = 'overlay';
  lctx.globalAlpha = pal.relieveAlpha;
  lctx.drawImage(reliefCanvas, 0, 0, mapCW, mapCH);
  lctx.restore();
  lctx.restore();

  ctx.drawImage(landCanvas, 0, 0);

  // 4. Country borders
  const grosor = Math.max(2, Math.round(maxDim / 1900));
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = `rgba(${pal.borde[0]},${pal.borde[1]},${pal.borde[2]},0.84)`;
  ctx.lineWidth = grosor;
  ctx.beginPath();
  for (const vis of visibles) {
    for (const ring of vis.pixelRings) {
      if (ring.length < 2) continue;
      ctx.moveTo(ring[0][0], ring[0][1]);
      for (let i = 1; i < ring.length; i++) ctx.lineTo(ring[i][0], ring[i][1]);
      ctx.closePath();
    }
  }
  ctx.stroke();

  // Thick cream highlight border around marked countries
  ctx.strokeStyle = pal.bordeDestacado;
  ctx.lineWidth = grosor * 3;
  ctx.beginPath();
  for (const vis of visibles) {
    if (!vis.marked) continue;
    for (const ring of vis.pixelRings) {
      if (ring.length < 2) continue;
      ctx.moveTo(ring[0][0], ring[0][1]);
      for (let i = 1; i < ring.length; i++) ctx.lineTo(ring[i][0], ring[i][1]);
      ctx.closePath();
    }
  }
  ctx.stroke();

  // 5. Latitude / longitude graticule lines
  const paso = mapCW / v.s < 45 ? 5 : mapCW / v.s < 100 ? 10 : 20;
  ctx.strokeStyle = pal.graticula;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let lon = Math.floor(izq / paso) * paso; lon <= der; lon += paso) {
    const x = v.xy(0, lon)[0];
    ctx.moveTo(x, 0);
    ctx.lineTo(x, mapCH);
  }
  for (let lat = Math.floor(abajo / paso) * paso; lat <= arriba; lat += paso) {
    const y = v.xy(lat, 0)[1];
    ctx.moveTo(0, y);
    ctx.lineTo(mapCW, y);
  }
  ctx.stroke();

  // 6. Country & Ocean Serif Labels with halo
  const occupied = puntos.map(([la, lo]) => v.xy(la, lo));

  const drawLabel = (
    texto: string,
    cx: number,
    cy: number,
    rawTam: number,
    tinta: string,
    halo: string
  ) => {
    const tam = Math.max(18, Math.round(rawTam * 0.72));
    ctx.font = `700 ${tam}px "Libre Baskerville", Georgia, "Liberation Serif", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const tw = ctx.measureText(texto).width;
    if (!(tw / 2 + 20 < cx && cx < mapCW - tw / 2 - 20 && tam < cy && cy < mapCH - tam)) {
      return;
    }
    let yPos = cy;
    for (const [px, py] of occupied) {
      if (Math.abs(px - cx) < tw / 2 + mapCW * 0.035 && Math.abs(py - yPos) < tam + mapCH * 0.04) {
        yPos = yPos <= py ? py - mapCH * 0.07 : py + mapCH * 0.07;
      }
    }
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    ctx.lineWidth = Math.max(4, Math.round(tam / 6.5));
    ctx.strokeStyle = halo;
    ctx.strokeText(texto, cx, yPos);
    ctx.fillStyle = tinta;
    ctx.fillText(texto, cx, yPos);
  };

  for (const vis of visibles) {
    if (!vis.name) continue;
    let mayor = vis.pixelRings[0];
    let bestArea = -1;
    for (const r of vis.pixelRings) {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const [px, py] of r) {
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
      }
      const area = (maxX - minX) * (maxY - minY);
      if (area > bestArea) {
        bestArea = area;
        mayor = r;
      }
    }
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    let sumX = 0, sumY = 0;
    for (const [px, py] of mayor) {
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
      sumX += Math.min(mapCW, Math.max(0, px));
      sumY += Math.min(mapCH, Math.max(0, py));
    }
    const x0 = Math.max(0, minX);
    const y0 = Math.max(0, minY);
    const x1 = Math.min(mapCW, maxX);
    const y1 = Math.min(mapCH, maxY);
    const lado = Math.min(x1 - x0, (y1 - y0) * 1.8);
    if (lado < maxDim * 0.052) continue;

    const cx = sumX / mayor.length;
    const cy = sumY / mayor.length;
    const tam = Math.min(
      maxDim * 0.03,
      Math.max(maxDim * 0.012, (lado * 0.9) / Math.max(4, vis.name.length))
    );
    drawLabel(
      vis.name.toUpperCase(),
      cx,
      cy,
      vis.marked ? tam * 1.15 : tam,
      pal.rotuloTierra,
      vis.marked ? pal.haloTierraDestacado : pal.haloTierra
    );
  }

  // Sea labels (only drawn over water using maskSmall pixel lookup!)
  const mImg = mctx.getImageData(0, 0, mW, mH).data;
  for (const [nombre, lat, lon] of MARES) {
    if (mapCW / v.s > 120 && !nombre.startsWith('Océano')) continue;
    if (izq + margen < lon && lon < der - margen && abajo + margen < lat && lat < arriba - margen) {
      const [x, y] = v.xy(lat, lon);
      const mx = Math.min(mW - 1, Math.max(0, Math.round(x * ms)));
      const my = Math.min(mH - 1, Math.max(0, Math.round(y * ms)));
      if (mImg[(my * mW + mx) * 4 + 3] < 60) {
        const spaced = nombre.toUpperCase().split('').join(' ');
        drawLabel(
          spaced,
          x,
          y,
          maxDim * 0.0125,
          `rgba(${pal.rotuloMar[0]},${pal.rotuloMar[1]},${pal.rotuloMar[2]},0.92)`,
          `rgba(${pal.haloMar[0]},${pal.haloMar[1]},${pal.haloMar[2]},0.78)`
        );
      }
    }
  }

  // 7. Apply style tint blend (azul, verde, violeta, naranja) matching motor.py `TINTES`
  if (estilo in TINTES && estilo !== 'antiguo' && estilo !== 'natural' && estilo !== 'terror') {
    const [oscuro, medio, claro] = TINTES[estilo];
    const tinted = applyTricolorTint(canvas, oscuro, medio, claro, 0.64);
    return { canvas: tinted, vista };
  }

  return { canvas, vista };
}

function computeReliefOverlay(v: Vista, rw: number, rh: number): HTMLCanvasElement {
  const esc = rw / v.w;
  const table = getNoiseTable();
  const pxGrado = v.s * esc;
  const xs = new Float32Array(rw);
  const ys = new Float32Array(rh);
  for (let x = 0; x < rw; x++) xs[x] = (x / esc - v.w / 2) / (v.s * v.k) + v.lon0;
  for (let y = 0; y < rh; y++) ys[y] = v.lat0 - (y / esc - v.h / 2) / v.s;

  const vl = Math.min(xs[0], xs[rw - 1]);
  const vr = Math.max(xs[0], xs[rw - 1]);
  const vb = Math.min(ys[0], ys[rh - 1]);
  const vt = Math.max(ys[0], ys[rh - 1]);

  // Filter mountain ranges inside viewport
  const ranges = CORDILLERAS_CLEAN.filter(([pts, anch]) => {
    const m = anch * 2.5;
    let minLa = Infinity, maxLa = -Infinity, minLo = Infinity, maxLo = -Infinity;
    for (const [la, lo] of pts) {
      if (la < minLa) minLa = la;
      if (la > maxLa) maxLa = la;
      if (lo < minLo) minLo = lo;
      if (lo > maxLo) maxLo = lo;
    }
    return !(maxLo + m < vl || minLo - m > vr || maxLa + m < vb || minLa - m > vt);
  });

  const elev = new Float32Array(rw * rh);
  const montes = new Float32Array(rw * rh);

  for (let y = 0; y < rh; y++) {
    const lat = ys[y];
    for (let x = 0; x < rw; x++) {
      const lon = xs[x];
      const idx = y * rw + x;

      // Multi-octave ridge noise matching mapa.py
      let crestas = 0;
      let detalle = 0;
      let suma = 0;
      let amp = 1.0;
      let frec = 0.9;
      while (frec < pxGrado / 5 && frec < 40) {
        const n = sampleNoise(lon * frec * v.k + 31.7, lat * frec + 7.3, table);
        const ridge = 1 - Math.abs(2 * n - 1);
        crestas += amp * ridge * ridge;
        detalle += amp * n;
        suma += amp;
        amp *= 0.55;
        frec *= 2.1;
      }
      crestas /= suma || 1;
      detalle /= suma || 1;

      const wx = lon + (sampleNoise(lon * 0.8 + 3, lat * 0.8, table) - 0.5) * 1.5;
      const wy = lat + (sampleNoise(lon * 0.8, lat * 0.8 + 9, table) - 0.5) * 1.5;

      let altura = 0;
      for (let r = 0; r < ranges.length; r++) {
        const [pts, anch, alto] = ranges[r];
        const invAnch2 = 1 / (anch * anch);
        let d2 = 1e9;
        for (let k = 0; k < pts.length - 1; k++) {
          const aLa = pts[k][0];
          const aLo = pts[k][1];
          const ex = (pts[k + 1][1] - aLo) * v.k;
          const ey = pts[k + 1][0] - aLa;
          const px = (wx - aLo) * v.k;
          const py = wy - aLa;
          const u = Math.min(1, Math.max(0, (px * ex + py * ey) / (ex * ex + ey * ey + 1e-9)));
          const dx = px - u * ex;
          const dy = py - u * ey;
          const dist2 = dx * dx + dy * dy;
          if (dist2 < d2) d2 = dist2;
        }
        const hVal = alto * Math.exp(-d2 * invAnch2);
        if (hVal > altura) altura = hVal;
      }

      const m = altura * (0.25 + 1.1 * crestas);
      montes[idx] = m;
      elev[idx] = m + detalle * 0.14;
    }
  }

  const c = document.createElement('canvas');
  c.width = rw;
  c.height = rh;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(rw, rh);
  for (let y = 0; y < rh; y++) {
    const ym = Math.max(0, y - 1);
    const yp = Math.min(rh - 1, y + 1);
    for (let x = 0; x < rw; x++) {
      const xm = Math.max(0, x - 1);
      const xp = Math.min(rw - 1, x + 1);
      const idx = y * rw + x;
      const gx = (elev[y * rw + xp] - elev[y * rw + xm]) * 0.5;
      const gy = (elev[yp * rw + x] - elev[ym * rw + x]) * 0.5;
      const slope = (gx + gy) * pxGrado * 0.42;
      const m = montes[idx];
      const shade = Math.min(255, Math.max(0, Math.round(128 + slope * 185 - m * 36)));
      const nieve = Math.min(1, Math.max(0, (m - 0.78) / 0.22));
      const p = idx * 4;
      img.data[p] = Math.round(shade * (1 - nieve) + 250 * nieve);
      img.data[p + 1] = Math.round(shade * (1 - nieve) + 246 * nieve);
      img.data[p + 2] = Math.round(shade * (1 - nieve) + 236 * nieve);
      img.data[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

// Clean mountain tuples (exact data from mapa.py)
const CORDILLERAS_CLEAN: Array<[Array<[number, number]>, number, number]> = [
  [[[10, -73], [5, -76], [0, -78.5], [-6, -78], [-13, -72], [-17, -68], [-24, -67], [-33, -70], [-41, -71.5], [-52, -73]], 1.5, 1.0].slice(0) as [Array<[number, number]>, number, number],
  [[[1, -77], [4, -75.4], [7, -75.2], [9, -74.5]], 0.55, 0.75],
  [[[2, -76.6], [7, -76.5]], 0.45, 0.6],
  [[[8, -72], [11, -73]], 0.5, 0.8],
  [[[8, -72], [10, -68], [10.5, -64]], 0.6, 0.5],
  [[[31, -109], [25, -106], [20, -103]], 1.1, 0.7],
  [[[28, -101], [22, -99], [18, -96.5]], 0.8, 0.6],
  [[[17, -92], [14.5, -90], [12, -85], [9, -83]], 0.7, 0.6],
  [[[60, -128], [53, -120], [47, -114], [40, -106], [33, -106]], 2.0, 0.9],
  [[[40, -121], [35.5, -118]], 0.8, 0.75],
  [[[49, -121], [42, -122]], 0.7, 0.6],
  [[[34, -84.5], [38, -80], [42, -75], [46, -70]], 1.0, 0.45],
  [[[61, -150], [63, -145], [60, -138]], 1.5, 0.85],
  [[[44.2, 6.8], [46, 7.5], [46.8, 10], [47.2, 13], [47.5, 15.5]], 0.75, 0.95],
  [[[43.1, -1.5], [42.5, 2]], 0.45, 0.7],
  [[[44.5, 9], [42, 13.5], [39.5, 16]], 0.55, 0.55],
  [[[49.3, 19], [48, 24], [45.5, 25.5], [45, 22.5]], 0.8, 0.6],
  [[[46, 14], [43.5, 18], [40, 21]], 0.8, 0.55],
  [[[40.5, -5], [41, -3]], 0.6, 0.4],
  [[[37, -5], [38.5, -0.5]], 0.6, 0.5],
  [[[59, 7], [63, 11], [68, 18], [70, 23]], 1.3, 0.65],
  [[[51, 58], [60, 59], [67, 65]], 1.0, 0.55],
  [[[44, 39], [43, 43], [41, 48]], 0.8, 0.95],
  [[[30, -9], [32.5, -4], [35, 2], [36.5, 7]], 1.0, 0.65],
  [[[13, 38.5], [9, 39], [7, 39]], 1.8, 0.7],
  [[[-1, 35], [-3, 37], [-9, 34]], 1.0, 0.55],
  [[[-30.5, 28], [-28, 29.5]], 1.0, 0.6],
  [[[37, 30], [37.5, 35], [38.5, 40]], 0.8, 0.65],
  [[[38, 45], [33, 49], [29, 53], [27, 57]], 1.4, 0.75],
  [[[37, 49], [36, 53]], 0.6, 0.7],
  [[[34.5, 68], [36, 71]], 1.4, 0.85],
  [[[35, 74], [31, 79], [28, 85], [27.8, 90], [29, 95]], 1.5, 1.0],
  [[[33, 82], [34, 90], [33, 98]], 4.0, 0.5],
  [[[40, 70], [42, 80], [43, 90]], 1.4, 0.8],
  [[[50, 86], [47, 92], [44, 98]], 1.4, 0.65],
  [[[35, 137.5], [37, 138.5], [40, 141]], 0.6, 0.65],
  [[[-17, 145], [-28, 152], [-37, 147]], 1.2, 0.45],
  [[[-45.5, 168], [-42, 172]], 0.5, 0.8],
  [[[5, 95], [-4, 102], [-7, 108], [-8, 115]], 0.6, 0.55],
  [[[21, 103], [16, 107], [12, 108]], 0.7, 0.5],
  [[[-12, -43], [-20, -44], [-27, -50]], 2.0, 0.3],
];

// Colorize grayscale blend matching PIL ImageOps.colorize + Image.blend(viejo, img, 0.36)
function applyTricolorTint(
  src: HTMLCanvasElement,
  oscuro: RGB,
  medio: RGB,
  claro: RGB,
  tintStrength: number
): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = src.width;
  out.height = src.height;
  const ctx = out.getContext('2d')!;
  ctx.drawImage(src, 0, 0);
  const img = ctx.getImageData(0, 0, out.width, out.height);
  const d = img.data;
  const mid = 130;
  const invMid = 1 / mid;
  const invRest = 1 / (255 - mid);
  const keep = 1 - tintStrength;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    let tr: number, tg: number, tb: number;
    if (lum <= mid) {
      const f = lum * invMid;
      tr = oscuro[0] + (medio[0] - oscuro[0]) * f;
      tg = oscuro[1] + (medio[1] - oscuro[1]) * f;
      tb = oscuro[2] + (medio[2] - oscuro[2]) * f;
    } else {
      const f = (lum - mid) * invRest;
      tr = medio[0] + (claro[0] - medio[0]) * f;
      tg = medio[1] + (claro[1] - medio[1]) * f;
      tb = medio[2] + (claro[2] - medio[2]) * f;
    }
    d[i] = Math.round(tr * tintStrength + r * keep);
    d[i + 1] = Math.round(tg * tintStrength + g * keep);
    d[i + 2] = Math.round(tb * tintStrength + b * keep);
  }
  ctx.putImageData(img, 0, 0);
  return out;
}
