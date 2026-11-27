import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseLengthMm,
  svgScaleMmPerUnit,
  normalizeSvgPolylines,
  DEFAULT_SVG_MAX_MM,
} from './svgImport.ts';

// Merk: selve bane-tolkningen gjøres av three sin SVGLoader, som trenger
// DOMParser. Testene her dekker mm-laget rundt — regnestykket som kan gå galt.

test('parseLengthMm forstår fysiske enheter', () => {
  assert.equal(parseLengthMm('210mm'), 210);
  assert.equal(parseLengthMm('21cm'), 210);
  assert.equal(parseLengthMm('  12.5 mm '), 12.5);
  assert.ok(Math.abs(parseLengthMm('1in')! - 25.4) < 1e-9);
  assert.ok(Math.abs(parseLengthMm('72pt')! - 25.4) < 1e-9);
});

test('parseLengthMm avviser det som ikke sier noe om fysisk størrelse', () => {
  assert.equal(parseLengthMm('1024'), null, 'rene tall er brukerenheter');
  assert.equal(parseLengthMm('800px'), null, 'px er skjermpiksler');
  assert.equal(parseLengthMm('100%'), null);
  assert.equal(parseLengthMm(''), null);
  assert.equal(parseLengthMm(null), null);
  assert.equal(parseLengthMm('0mm'), null, 'null bredde er ikke en størrelse');
  assert.equal(parseLengthMm('-5mm'), null);
});

test('mm per enhet regnes ut fra width og viewBox', () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="200mm" height="100mm" viewBox="0 0 400 200">';
  assert.equal(svgScaleMmPerUnit(svg), 0.5);
});

test('width uten viewBox betyr at enheten alt er filens egen', () => {
  assert.equal(svgScaleMmPerUnit('<svg width="50mm" height="50mm">'), 1);
});

test('SVG uten fysisk bredde gir ingen målestokk', () => {
  assert.equal(svgScaleMmPerUnit('<svg width="1024" height="768" viewBox="0 0 1024 768">'), null);
  assert.equal(svgScaleMmPerUnit('<svg viewBox="0 0 10 10">'), null);
  assert.equal(svgScaleMmPerUnit('ikke en svg'), null);
});

test('viewBox med komma og mellomrom leses likt', () => {
  assert.equal(svgScaleMmPerUnit('<svg width="100mm" viewBox="0,0,200,100">'), 0.5);
  assert.equal(svgScaleMmPerUnit("<svg width='100mm' viewBox='0 0 200 100'>"), 0.5);
});

/** Et kvadrat 0..100 i SVG-koordinater (y nedover). */
const KVADRAT = [[0, 0, 100, 0, 100, 100, 0, 100, 0, 0]];

test('y snus, så tegningen ikke kommer inn speilvendt', () => {
  // Punkt nær toppen i SVG (liten y) skal få størst y i Akse.
  const { paths } = normalizeSvgPolylines([[0, 0, 0, 100, 50, 100]], { mmPerUnit: 1 });
  const ys: number[] = [];
  for (let i = 1; i < paths[0].length; i += 2) ys.push(paths[0][i]);
  assert.ok(ys[0] > ys[1], `første punkt (${ys[0]}) skal ligge over det andre (${ys[1]})`);
});

test('tegningen sentreres om origo', () => {
  const { paths, widthMm, heightMm } = normalizeSvgPolylines(
    [[100, 100, 200, 100, 200, 200, 100, 200, 100, 100]],
    { mmPerUnit: 1 },
  );
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of paths) {
    for (let i = 0; i < p.length; i += 2) {
      minX = Math.min(minX, p[i]); maxX = Math.max(maxX, p[i]);
      minY = Math.min(minY, p[i + 1]); maxY = Math.max(maxY, p[i + 1]);
    }
  }
  assert.ok(Math.abs(minX + maxX) < 1e-9, `x: ${minX}..${maxX}`);
  assert.ok(Math.abs(minY + maxY) < 1e-9, `y: ${minY}..${maxY}`);
  assert.equal(widthMm, 100);
  assert.equal(heightMm, 100);
});

test('oppgitt fysisk størrelse beholdes', () => {
  const r = normalizeSvgPolylines(KVADRAT, { mmPerUnit: 0.5 });
  assert.equal(r.widthMm, 50);
  assert.equal(r.heightMm, 50);
  assert.equal(r.scaledToFit, false);
});

test('ukjent enhet skaleres til en håndterlig størrelse', () => {
  const r = normalizeSvgPolylines([[0, 0, 1024, 0, 1024, 768, 0, 768, 0, 0]], { mmPerUnit: null });
  assert.equal(r.scaledToFit, true);
  assert.ok(Math.abs(r.widthMm - DEFAULT_SVG_MAX_MM) < 1e-9, `bredde ${r.widthMm}`);
  assert.ok(Math.abs(r.heightMm - (768 / 1024) * DEFAULT_SVG_MAX_MM) < 1e-6, 'aspektet beholdes');
});

test('høy tegning tilpasses etter høyden, ikke bredden', () => {
  const r = normalizeSvgPolylines([[0, 0, 100, 0, 100, 1000, 0, 1000, 0, 0]], { mmPerUnit: null });
  assert.ok(Math.abs(r.heightMm - DEFAULT_SVG_MAX_MM) < 1e-9, `høyde ${r.heightMm}`);
  assert.ok(r.widthMm < DEFAULT_SVG_MAX_MM);
});

test('tegning større enn arbeidsplaten krympes selv når størrelsen er oppgitt', () => {
  const r = normalizeSvgPolylines([[0, 0, 500, 0, 500, 250, 0, 250, 0, 0]], {
    mmPerUnit: 1,
    maxMm: 100,
  });
  assert.equal(r.scaledToFit, true);
  assert.ok(Math.abs(r.widthMm - 100) < 1e-9);
  assert.ok(Math.abs(r.heightMm - 50) < 1e-9, 'aspektet beholdes også her');
});

test('punkter som ligger oppå hverandre tynnes bort', () => {
  // 200 punkter langs 10 mm: tettere enn 0,4 mm.
  const tett: number[] = [];
  for (let i = 0; i < 200; i++) tett.push((i * 10) / 199, 0);
  const r = normalizeSvgPolylines([tett], { mmPerUnit: 1 });
  assert.ok(r.pointCount < 40, `${r.pointCount} punkter skal være tynnet kraftig ned`);
  assert.ok(r.pointCount > 2, 'men formen skal fortsatt være der');
});

test('uttynningen beholder sluttpunktet, så lukkede former ikke sprekker opp', () => {
  const sti = [0, 0, 50, 0, 50, 50, 0, 50, 0, 0];
  const { paths } = normalizeSvgPolylines([sti], { mmPerUnit: 1 });
  const p = paths[0];
  assert.ok(
    Math.abs(p[0] - p[p.length - 2]) < 1e-9 && Math.abs(p[1] - p[p.length - 1]) < 1e-9,
    'første og siste punkt skal fortsatt møtes',
  );
});

test('baner med færre enn to punkter droppes', () => {
  const r = normalizeSvgPolylines([[5, 5], [], KVADRAT[0]], { mmPerUnit: 1 });
  assert.equal(r.paths.length, 1);
});

test('tom fil gir et tomt resultat i stedet for NaN', () => {
  const r = normalizeSvgPolylines([], {});
  assert.deepEqual(r, { paths: [], widthMm: 0, heightMm: 0, pointCount: 0, scaledToFit: false });
});

test('en tegning uten utstrekning gir ikke deling på null', () => {
  const r = normalizeSvgPolylines([[7, 7, 7, 7, 7, 7]], { mmPerUnit: null });
  assert.ok(Number.isFinite(r.widthMm) && Number.isFinite(r.heightMm));
  for (const p of r.paths) for (const v of p) assert.ok(Number.isFinite(v));
});
