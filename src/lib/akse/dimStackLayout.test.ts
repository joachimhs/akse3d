import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  placeDimStack,
  DIM_STACK_GAP_PX,
  type DimStackViewport,
  type DimStackSize,
} from './dimStackLayout.ts';

const lowResViewport: DimStackViewport = {
  width: 640,
  height: 520,
  leftInset: 28,
  rightInset: 28,
  topInset: 58,
  bottomInset: 12,
};

const panel: DimStackSize = { width: 260, height: 180 };

test('plasserer panelet til venstre for figuren når det er god plass', () => {
  const res = placeDimStack(
    { x: 350, y: 260 },
    { x: 450, y: 260 },
    panel,
    lowResViewport,
  );
  assert.equal(res.side, 'left');
  assert.equal(res.x, 350 - DIM_STACK_GAP_PX - panel.width);
  assert.equal(res.y, 260 - panel.height / 2);
});

test('flipper til høyre side på lav oppløsning når venstre side ville blitt klippet', () => {
  // Figuren ligger nær venstre del av lerretet: anchorLeft.x = 180 → venstre side
  // ville blitt 180 - 8 - 260 = -88 px (utenfor skjermen!), mens høyre side
  // (anchorRight.x = 280 → 288..548) får god plass innenfor 640 - 28 = 612.
  const res = placeDimStack(
    { x: 180, y: 260 },
    { x: 280, y: 260 },
    panel,
    lowResViewport,
  );
  assert.equal(res.side, 'right');
  assert.equal(res.x, 280 + DIM_STACK_GAP_PX);
  assert.ok(res.x >= lowResViewport.leftInset);
  assert.ok(res.x + panel.width <= lowResViewport.width - lowResViewport.rightInset);
});

test('klemmer panelet inn i skjermen når figuren er zoomet inn og ingen side har full plass', () => {
  // Figuren dekker nesten hele lerretet (x: 100..540) på 640 px bredde
  const res = placeDimStack(
    { x: 100, y: 260 },
    { x: 540, y: 260 },
    panel,
    lowResViewport,
  );
  assert.ok(res.x >= lowResViewport.leftInset, `x=${res.x} må være >= leftInset`);
  assert.ok(
    res.x + panel.width <= lowResViewport.width - lowResViewport.rightInset,
    `høyre kant ${res.x + panel.width} må være innenfor lerretet`,
  );
});

test('klemmer vertikalt slik at panelet aldri skjules bak toppkontrollene eller under bunnkanten', () => {
  const topp = placeDimStack({ x: 350, y: 20 }, { x: 450, y: 20 }, panel, lowResViewport);
  assert.equal(topp.y, lowResViewport.topInset);

  const bunn = placeDimStack({ x: 350, y: 500 }, { x: 450, y: 500 }, panel, lowResViewport);
  assert.equal(bunn.y, lowResViewport.height - lowResViewport.bottomInset - panel.height);
});

test('hysterese hindrer flimring mellom venstre og høyre side akkurat på grensa', () => {
  // Nøyaktig på grensa for venstre: leftX = leftInset (28) → anchorLeft.x = 28 + 8 + 260 = 296
  const atBoundary = placeDimStack(
    { x: 296, y: 260 },
    { x: 340, y: 260 },
    panel,
    lowResViewport,
    'right',
  );
  assert.equal(atBoundary.side, 'right', 'blir på høyre side ved grensa');

  const clearLeft = placeDimStack(
    { x: 312, y: 260 },
    { x: 360, y: 260 },
    panel,
    lowResViewport,
    'right',
  );
  assert.equal(clearLeft.side, 'left', 'hopper tilbake til venstre med tydelig margin');
});

test('faller tilbake til trygg sone når figuren er bak kameraet', () => {
  const res = placeDimStack(null, null, panel, lowResViewport);
  assert.equal(res.x, lowResViewport.leftInset);
  assert.equal(res.y, lowResViewport.topInset);
});
