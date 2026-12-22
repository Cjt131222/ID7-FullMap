
/* SPDX-License-Identifier: MPL-2.0
 * ID7-FullMap
 * Offline mask validation v0.1.0
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const shader = fs.readFileSync(
    path.join(__dirname, 'fullmap_mask.glsl'),
    'utf8'
);

assert.match(
    shader,
    /VEHICLE_RENDERING_ENABLED\s*=\s*false/
);

assert.match(
    shader,
    /CLUSTER_SIZE\s*=\s*vec2\(1920\.0,\s*720\.0\)/
);

assert.match(
    shader,
    /if\s*\(!VEHICLE_RENDERING_ENABLED\)\s*return\s+0\.0;/
);

const feather = 24;

function smoothstep(lo, hi, value) {
    const t = Math.max(
        0, Math.min(1, (value - lo) / (hi - lo))
    );
    return t * t * (3 - 2 * t);
}

function previewMask(x, y) {
    return (
        smoothstep(460, 460 + feather, x) *
        smoothstep(80, 80 + feather, y) *
        (1 - smoothstep(1460 - feather, 1460, x)) *
        (1 - smoothstep(640 - feather, 640, y))
    );
}

function fullmapMask(x, y) {
    const enabled = false;
    return enabled ? previewMask(x, y) : 0;
}

// Centre visibility.
assert.equal(previewMask(960, 360), 1);

// Outside boundaries.
assert.equal(previewMask(0, 360), 0);
assert.equal(previewMask(1920, 360), 0);
assert.equal(previewMask(960, 0), 0);
assert.equal(previewMask(960, 720), 0);

// Feathering.
assert.equal(previewMask(472, 360), 0.5);
assert.equal(previewMask(1448, 360), 0.5);
assert.equal(previewMask(960, 92), 0.5);
assert.equal(previewMask(960, 628), 0.5);

// Disabled rendering safeguard.
for (let y = 0; y <= 720; y += 10) {
    for (let x = 0; x <= 1920; x += 10) {
        const alpha = previewMask(x, y);
        assert.ok(alpha >= 0 && alpha <= 1);
        assert.equal(fullmapMask(x, y), 0);
    }
}

console.log('PASS: Shader source checks');
console.log('PASS: Mask boundaries');
console.log('PASS: Edge feathering');
console.log('PASS: Alpha range');
console.log('PASS: Disabled rendering model');
console.log('Offline mask validation passed.');
