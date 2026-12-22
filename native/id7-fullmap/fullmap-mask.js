
/* SPDX-License-Identifier: MPL-2.0 */
'use strict';

const assert = require('assert');

const config = Object.freeze({
    displayWidth: 1920,
    displayHeight: 720,
    mapWidth: 1632,
    mapHeight: 720,
    mapX: 144,
    mapY: 0,
    feather: 52,
    vehicleRenderingEnabled: false,
    factoryGaugesVerified: false
});

function smoothstep(min, max, value) {
    const t = Math.max(0, Math.min(
        1, (value - min) / (max - min)
    ));
    return t * t * (3 - 2 * t);
}

function mapAlpha(x, y) {
    if (!Number.isFinite(x) ||
        !Number.isFinite(y)) return 0;

    const dx = Math.abs(x - 960);
    const dy = Math.abs(y - 360);

    const halfWidth = 740 - 180 *
        Math.pow(dy / 360, 2);

    const side = 1 - smoothstep(
        halfWidth - config.feather,
        halfWidth, dx
    );

    const top = smoothstep(90, 142, y);
    const bottom = 1 - smoothstep(
        554, 606, y
    );

    return side * top * bottom;
}

function selectMode(capabilities) {
    if (!config.vehicleRenderingEnabled ||
        !config.factoryGaugesVerified ||
        !capabilities ||
        capabilities.host_mask !== true) {
        return 'native-map';
    }

    return 'masked-fullview';
}

function test() {
    assert.strictEqual(mapAlpha(960, 360), 1);
    assert.strictEqual(mapAlpha(0, 360), 0);
    assert.strictEqual(mapAlpha(1920, 360), 0);
    assert.strictEqual(mapAlpha(960, 0), 0);
    assert.strictEqual(mapAlpha(960, 720), 0);
    assert.strictEqual(mapAlpha(NaN, 360), 0);

    assert.strictEqual(
        selectMode({ host_mask: true }),
        'native-map'
    );

    assert.strictEqual(
        selectMode({}),
        'native-map'
    );

    console.log(JSON.stringify({
        version: '0.3.0-dev',
        mode: 'offline-mask-prototype',
        config,
        tests: 'passed'
    }, null, 2));
}

if (require.main === module) {
    test();
}

module.exports = {
    config,
    mapAlpha,
    selectMode,
    test
};
