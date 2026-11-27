import { test } from 'node:test';
import assert from 'node:assert/strict';
import { labelScaleFor, MIN_LABEL_PX } from './labelScale.ts';

test('stort lerret: ingen oppskalering', () => {
    // 2,8 mm × 5 px/mm = 14 px, godt over gulvet
    assert.equal(labelScaleFor(2.8, 5), 1);
});

test('lite lerret: skalerer opp til gulvet', () => {
    // 2,8 mm × 2 px/mm = 5,6 px → må løftes til MIN_LABEL_PX
    const s = labelScaleFor(2.8, 2);
    assert.ok(s > 1);
    assert.equal(2.8 * s * 2, MIN_LABEL_PX);
});

test('mindre grunnstørrelse gir større faktor', () => {
    // Gruppe-guidene (2,2 mm) må løftes mer enn mål-etikettene (2,8 mm)
    assert.ok(labelScaleFor(2.2, 2) > labelScaleFor(2.8, 2));
});

test('krymper aldri', () => {
    for (const px of [0.1, 1, 10, 100]) {
        assert.ok(labelScaleFor(2.8, px) >= 1, `px/mm=${px}`);
    }
});

test('tåler at målingen ikke er gjort ennå', () => {
    assert.equal(labelScaleFor(2.8, 0), 1);
    assert.equal(labelScaleFor(2.8, NaN), 1);
    assert.equal(labelScaleFor(0, 5), 1);
});
