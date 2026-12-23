import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Vista,
  camara,
  clavesCamara,
  cortes,
  dentro,
  elementos,
  estimarDuracion,
  planificarMeta,
  suave,
  validarGuion,
  MW,
  MH,
} from './math';
import { SAMPLE_CASES } from '../data/sampleCases';

test('suave clamps and eases smoothly between 0 and 1', () => {
  assert.equal(suave(-0.5), 0);
  assert.equal(suave(0), 0);
  assert.equal(suave(0.5), 0.5);
  assert.equal(suave(1), 1);
  assert.equal(suave(2), 1);
  assert.ok(suave(0.25) < 0.25);
  assert.ok(suave(0.75) > 0.75);
});

test('dentro ray-casting detects point inside and outside Spain-like polygon', () => {
  const box: Array<[number, number]> = [
    [-9, 36],
    [3, 36],
    [3, 43],
    [-9, 43],
  ];
  assert.equal(dentro(-3.7, 40.4, box), true);
  assert.equal(dentro(12.5, 41.9, box), false);
});

test('Vista projects center point accurately', () => {
  const v = new Vista(
    [
      [40, -10],
      [50, 10],
    ],
    MW,
    MH
  );
  const [cx, cy] = v.xy(45, 0);
  assert.ok(Math.abs(cx - MW / 2) < 1e-6);
  assert.ok(Math.abs(cy - MH / 2) < 1e-6);
});

test('cortes snaps boundaries to nearby silences within 2 seconds', () => {
  const escenas = [
    { narracion: 'a'.repeat(100) },
    { narracion: 'b'.repeat(100) },
    { narracion: 'c'.repeat(100) },
  ];
  const marcas = cortes(escenas, 30, [9.2, 21.1]);
  assert.equal(marcas.length, 4);
  assert.equal(marcas[0], 0);
  assert.equal(marcas[1], 9.2);
  assert.equal(marcas[2], 21.1);
  assert.equal(marcas[3], 30);
});

test('elementos interleaves nota at index 1 and caps at 4', () => {
  const e = {
    narracion: 'Test',
    fotos: [{ archivo: '1.jpg' }, { archivo: '2.jpg' }, { archivo: '3.jpg' }, { archivo: '4.jpg' }],
    nota: { titulo: 'Nota', lineas: ['A'] },
  };
  const out = elementos(e);
  assert.equal(out.length, 4);
  assert.equal(out[0]._tipo, 'foto');
  assert.equal(out[1]._tipo, 'nota');
  assert.equal(out[2]._tipo, 'foto');
});

test('planificarMeta and clavesCamara produce valid monotonic camera path for pilot case', () => {
  const g = SAMPLE_CASES[0].guion;
  const total = estimarDuracion(g.escenas);
  const marcas = cortes(g.escenas, total, []);
  const scenes = planificarMeta(g, marcas);
  assert.equal(scenes.length, g.escenas.length);

  const keys = clavesCamara(g, scenes, total);
  assert.ok(keys.length >= g.escenas.length);
  for (let i = 1; i < keys.length; i++) {
    assert.ok(keys[i].t >= keys[i - 1].t, `keyframe ${i} time should be monotonic`);
  }

  const rectStart = camara(keys, 0);
  const rectMid = camara(keys, total * 0.5);
  const rectEnd = camara(keys, total);
  for (const r of [rectStart, rectMid, rectEnd]) {
    assert.ok(r.x0 >= 0 && r.x0 + r.vw <= MW + 1e-3);
    assert.ok(r.y0 >= 0 && r.y0 + r.vh <= MH + 1e-3);
    assert.ok(r.vw > 0 && r.vh > 0);
  }
});

test('validarGuion passes all sample cases and catches invalid map scenes', () => {
  for (const c of SAMPLE_CASES) {
    const res = validarGuion(c.guion);
    assert.equal(res.valid, true, `Sample case ${c.id} should be valid: ${res.errors.join(', ')}`);
  }

  const bad = validarGuion({
    escenas: [
      {
        narracion: 'Test',
        lugares: [{ nombre: 'Madrid', lat: 40.4, lon: -3.7 }],
        fotos: [{ archivo: 'x.jpg' }],
      },
    ],
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.length >= 1);
});

test('9:16 vertical mode keeps camera inside vertical map bounds and animates multi-card tilt', () => {
  const g = SAMPLE_CASES[0].guion;
  const total = estimarDuracion(g.escenas);
  const marcas = cortes(g.escenas, total, []);
  const scenes = planificarMeta(g, marcas, '9:16');
  const keys = clavesCamara(g, scenes, total, '9:16');

  assert.ok(keys.length > g.escenas.length);
  for (let i = 1; i < keys.length; i++) {
    assert.ok(keys[i].t >= keys[i - 1].t, `9:16 keyframe ${i} should be monotonic`);
  }
  const hasTilt = keys.some((k) => Math.abs(k.rot ?? 0) > 0.5);
  assert.equal(hasTilt, true, '9:16 multi-card tour should include subtle tilt keyframes');

  for (let f = 0; f <= 10; f++) {
    const r = camara(keys, (total * f) / 10, '9:16');
    assert.ok(r.x0 >= 0 && r.x0 + r.vw <= 3240 + 1e-3);
    assert.ok(r.y0 >= 0 && r.y0 + r.vh <= 5760 + 1e-3);
    assert.ok(r.vw > 0 && r.vh > 0);
  }
});
