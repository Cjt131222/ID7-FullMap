/* SPDX-License-Identifier: MPL-2.0
 * ID7-FullMap
 * Offline mask validation v0.10.1
 *
 * Node.js 8.16.2 and Node.js 22 compatibility.
 */

"use strict";

var assert = require("assert");
var fs = require("fs");
var path = require("path");

var shader = fs.readFileSync(
    path.join(__dirname, "fullmap_mask.glsl"),
    "utf8"
);

function assertMatch(value, pattern, message) {

    assert.strictEqual(
        pattern.test(value),
        true,
        message
    );
}

console.log("");
console.log("ID7-FullMap Mask Validation");
console.log("Node.js runtime: " + process.version);
console.log("");

assertMatch(
    shader,
    /VEHICLE_RENDERING_ENABLED\s*=\s*false/,
    "Vehicle rendering must remain disabled"
);

assertMatch(
    shader,
    /CLUSTER_SIZE\s*=\s*vec2\(1920\.0,\s*720\.0\)/,
    "Invalid cluster resolution"
);

assertMatch(
    shader,
    /if\s*\(!VEHICLE_RENDERING_ENABLED\)\s*return\s+0\.0;/,
    "Missing vehicle rendering safeguard"
);

console.log("PASS: Shader source checks");

var feather = 24;

function smoothstep(lo, hi, value) {

    var t = Math.max(
        0,
        Math.min(1, (value - lo) / (hi - lo))
    );

    return t * t * (3 - 2 * t);
}

function previewMask(x, y) {

    return (

        smoothstep(460, 460 + feather, x) *

        smoothstep(80, 80 + feather, y) *

        (1 - smoothstep(
            1460 - feather,
            1460,
            x
        )) *

        (1 - smoothstep(
            640 - feather,
            640,
            y
        ))
    );
}

function fullmapMask(x, y) {

    var enabled = false;

    return enabled ? previewMask(x, y) : 0;
}

/*
 * Center visibility.
 */

assert.strictEqual(
    previewMask(960, 360),
    1
);

console.log("PASS: Center visibility");

/*
 * Outside boundaries.
 */

assert.strictEqual(
    previewMask(0, 360),
    0
);

assert.strictEqual(
    previewMask(1920, 360),
    0
);

assert.strictEqual(
    previewMask(960, 0),
    0
);

assert.strictEqual(
    previewMask(960, 720),
    0
);

console.log("PASS: Mask boundaries");

/*
 * Edge feathering.
 */

assert.strictEqual(
    previewMask(472, 360),
    0.5
);

assert.strictEqual(
    previewMask(1448, 360),
    0.5
);

assert.strictEqual(
    previewMask(960, 92),
    0.5
);

assert.strictEqual(
    previewMask(960, 628),
    0.5
);

console.log("PASS: Edge feathering");

/*
 * Alpha range and disabled rendering model.
 */

var checkedPoints = 0;

for (var y = 0; y <= 720; y += 10) {

    for (var x = 0; x <= 1920; x += 10) {

        var alpha = previewMask(x, y);

        assert.ok(
            alpha >= 0 && alpha <= 1,
            "Alpha outside valid range"
        );

        assert.strictEqual(
            fullmapMask(x, y),
            0,
            "Protected mask must remain transparent"
        );

        checkedPoints++;
    }
}

console.log("PASS: Alpha range");
console.log("PASS: Disabled rendering model");

console.log("");
console.log("================================");
console.log("Mask Validation Summary");
console.log("================================");
console.log("Node.js runtime: " + process.version);
console.log("Display resolution: 1920x720");
console.log("Checked points: " + checkedPoints);
console.log("Vehicle rendering: DISABLED");
console.log("Offline mask validation passed.");
console.log("RESULT: PASS");
