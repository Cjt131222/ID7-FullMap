// SPDX-License-Identifier: MPL-2.0
'use strict';

const assert = require('assert');
const config = require('./cluster-map-layouts.json');

const ID = 'id7-fullmap';
const VERSION = '0.1.0';

const layout = config.layouts.find(
    item => item.name === 'fullscreen'
);

assert(layout, 'Fullscreen layout missing');
assert(layout.w === 1920);
assert(layout.h === 720);
assert(layout.safe.x >= 0);
assert(layout.safe.y >= 0);
assert(layout.safe.x + layout.safe.w <= layout.w);
assert(layout.safe.y + layout.safe.h <= layout.h);

console.log(JSON.stringify({
    id: ID,
    version: VERSION,
    mode: 'offline-prototype',
    layout: layout,
    factoryGaugesVerified: false,
    vehicleRenderingEnabled: false
}, null, 2));

console.log('Layout validation passed.');
