"use strict";

/*
 * ID7-FullMap v0.11.0
 * Combined Graphics Integration Tests
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Offline testing only.
 * Node.js 8 compatible syntax.
 * No vehicle connections or native graphics output.
 */

var assert = require("assert");

var bridgeModule = require("./graphics_bridge");
var layersModule = require("./graphics_layers");
var sessionModule = require("./graphics_session");

var vehicle = require("./vehicle_adapter");
var media = require("./media_adapter");
var bc = require("./bc_adapter");

var VERSION = "0.11.0";

var passed = 0;
var failed = 0;

var now = 1000;

var session;

var STATES = sessionModule.getStates();

function clock() {

    return now;
}

function test(name, callback) {

    try {

        callback();

        passed++;

        console.log("PASS: " + name);

    } catch (error) {

        failed++;

        console.error("FAIL: " + name);

        console.error(
            error.stack || error.message
        );
    }
}

function clone(value) {

    return JSON.parse(JSON.stringify(value));
}

function newSession() {

    now = 1000;

    session = sessionModule.createSession({

        clock: clock
    });

    return session;
}

function refresh() {

    var vehicleResult = session.ingestVehicle(

        vehicle.createTestFrame(now)
    );

    assert.strictEqual(

        vehicleResult.accepted,

        true
    );

    var mediaResult = session.ingestMedia(

        media.createTestFrame(now)
    );

    assert.strictEqual(

        mediaResult.accepted,

        true
    );

    session.reportRenderer(true);

    session.reportConnection(true);

    return session.tick();
}

function recover() {

    var frame = refresh();

    for (var i = 0; i < 12; i++) {

        now += 250;

        frame = refresh();
    }

    return frame;
}

function activeSession() {

    newSession();

    assert.strictEqual(

        session.start(),

        true
    );

    var frame = recover();

    assertActive(frame);

    return frame;
}

function findLayer(frame, id) {

    for (
        var i = 0;
        i < frame.layers.length;
        i++
    ) {

        if (frame.layers[i].id === id) {

            return frame.layers[i];
        }
    }

    return null;
}

function assertProtected(frame) {

    assert.strictEqual(

        frame.simulationOnly,

        true
    );

    assert.strictEqual(

        frame.nativeOutputEnabled,

        false
    );

    assert.strictEqual(

        frame.vehicleOutputAllowed,

        false
    );

    assert.strictEqual(

        frame.factoryFallbackRequired,

        true
    );

    assert.strictEqual(

        frame.factoryFallbackVerified,

        false
    );

    assert.strictEqual(

        frame.factoryFallbackExecuted,

        false
    );
}

function assertActive(frame) {

    assertProtected(frame);

    assert.strictEqual(

        frame.customDisplayVisible,

        true
    );

    assert.strictEqual(

        frame.state,

        STATES.ACTIVE
    );

    assert.strictEqual(

        frame.mode,

        "offline-graphics-session"
    );

    assert.strictEqual(

        frame.width,

        1920
    );

    assert.strictEqual(

        frame.height,

        720
    );

    assert.strictEqual(

        frame.layers.length,

        7
    );
}

function assertFallback(frame) {

    assertProtected(frame);

    assert.strictEqual(

        frame.customDisplayVisible,

        false
    );

    assert.strictEqual(

        frame.layers.length,

        0
    );

    assert.strictEqual(

        frame.visibleLayerCount,

        0
    );

    assert.strictEqual(

        frame.mode,

        "factory-fallback-required"
    );
}

function assertLayerProtection(layer) {

    assert.strictEqual(

        layer.simulationOnly,

        true
    );

    assert.strictEqual(

        layer.nativeOutputEnabled,

        false
    );

    assert.strictEqual(

        layer.vehicleOutputAllowed,

        false
    );

    assert.strictEqual(

        layer.exclusive,

        false
    );

    assert.strictEqual(

        layersModule.validateBounds(
            layer.bounds
        ),

        true
    );
}

console.log("");

console.log(
    "========================================"
);

console.log(
    "ID7-FullMap v" + VERSION
);

console.log(
    "Combined Graphics Integration Tests"
);

console.log(
    "Node.js runtime: " + process.version
);

console.log(
    "========================================"
);

console.log("");

/*
 * Module and configuration tests.
 */

test("Module versions", function() {

    assert.strictEqual(

        bridgeModule.version,

        VERSION
    );

    assert.strictEqual(

        layersModule.version,

        VERSION
    );

    assert.strictEqual(

        sessionModule.version,

        VERSION
    );
});

test("Graphics configuration", function() {

    var config =
        sessionModule.getConfiguration();

    assert.strictEqual(
        config.displayWidth, 1920
    );

    assert.strictEqual(
        config.displayHeight, 720
    );

    assert.strictEqual(
        config.targetFPS, 30
    );

    assert.strictEqual(
        config.recoveryDelayMs, 3000
    );

    assert.strictEqual(
        config.maxFrameAgeMs, 500
    );

    assert.strictEqual(
        config.maxSessionGapMs, 1000
    );

    assert.strictEqual(
        config.nativeOutputEnabled, false
    );

    assert.strictEqual(
        config.independentWatchdogEnabled,
        false
    );
});

test("Vehicle output restrictions", function() {

    assert.strictEqual(

        bridgeModule.canConnectToVehicle(),

        false
    );

    assert.strictEqual(

        bridgeModule.canRenderOnVehicle(),

        false
    );

    assert.strictEqual(

        layersModule.canRenderOnVehicle(),

        false
    );

    assert.strictEqual(

        sessionModule.canConnectToVehicle(),

        false
    );

    assert.strictEqual(

        sessionModule.canRenderOnVehicle(),

        false
    );
});

/*
 * Session initialization and recovery.
 */

test("Initial protected session", function() {

    newSession();

    assert.strictEqual(

        session.getStatus().state,

        STATES.STOPPED
    );

    assertFallback(session.tick());
});

test("Inactive vehicle input rejection", function() {

    newSession();

    var result = session.ingestVehicle(

        vehicle.createTestFrame(now)
    );

    assert.strictEqual(

        result.accepted,

        false
    );
});

test("Controlled startup recovery", function() {

    newSession();

    assert.strictEqual(

        session.start(),

        true
    );

    assertFallback(refresh());

    for (var i = 0; i < 11; i++) {

        now += 250;

        assertFallback(refresh());
    }

    now += 250;

    assertActive(refresh());
});

test("Fresh graphics sequence", function() {

    var first = activeSession();

    now += 33;

    var second = refresh();

    assertActive(second);

    assert.ok(

        second.sequence > first.sequence
    );

    assert.strictEqual(

        second.timestamp,

        now
    );
});

/*
 * Gauge and graphics integration.
 */

test("Seven unique graphics layers", function() {

    var frame = activeSession();

    var ids = {};

    for (
        var i = 0;
        i < frame.layers.length;
        i++
    ) {

        var layer = frame.layers[i];

        assert.strictEqual(

            ids[layer.id],

            undefined
        );

        ids[layer.id] = true;

        assertLayerProtection(layer);
    }

    assert.strictEqual(

        Object.keys(ids).length,

        7
    );
});

test("Graphics drawing order", function() {

    var frame = activeSession();

    var expected = [

        "navigation_map",

        "gauge_overlay",

        "bc_panel",

        "album_artwork",

        "bottom_bar",

        "dynamic_text",

        "navigation_guidance"
    ];

    for (var i = 0; i < expected.length; i++) {

        assert.strictEqual(

            frame.layers[i].id,

            expected[i]
        );

        if (i > 0) {

            assert.ok(

                frame.layers[i].z >

                frame.layers[i - 1].z
            );
        }
    }
});

test("Gauge shader uniforms", function() {

    var frame = activeSession();

    var gauge = findLayer(

        frame,

        "gauge_overlay"
    );

    assert.ok(gauge);

    assert.strictEqual(

        gauge.visible,

        true
    );

    var uniforms = gauge.content.uniforms;

    assert.deepStrictEqual(

        uniforms.u_resolution,

        [1920, 720]
    );

    assert.ok(

        Math.abs(uniforms.u_speed - 54) < 1
    );

    assert.strictEqual(

        uniforms.u_power,

        42
    );

    assert.strictEqual(

        uniforms.speedValid,

        true
    );

    assert.strictEqual(

        uniforms.powerValid,

        true
    );
});

test("Dynamic speed text", function() {

    var frame = activeSession();

    var layer = findLayer(

        frame,

        "dynamic_text"
    );

    assert.ok(layer);

    assert.strictEqual(

        layer.visible,

        true
    );

    var commands = layer.content.commands;

    var speed = null;

    for (
        var i = 0;
        i < commands.length;
        i++
    ) {

        if (commands[i].id === "speed") {

            speed = commands[i];
        }

        assert.strictEqual(

            commands[i].vehicleOutput,

            false
        );
    }

    assert.ok(speed);

    assert.strictEqual(

        String(speed.text),

        "54"
    );
});

test("All five gauge themes", function() {

    activeSession();

    for (var theme = 0; theme < 5; theme++) {

        assert.strictEqual(

            session.setTheme(theme),

            true
        );

        var frame = session.tick();

        assertActive(frame);

        var gauge = findLayer(

            frame,

            "gauge_overlay"
        );

        assert.strictEqual(

            gauge.content.uniforms.u_theme,

            theme
        );
    }
});

test("All six BC modes", function() {

    activeSession();

    for (var mode = 0; mode < 6; mode++) {

        assert.strictEqual(

            session.setBCMode(mode),

            true
        );

        var frame = session.tick();

        assertActive(frame);

        var gauge = findLayer(

            frame,

            "gauge_overlay"
        );

        assert.strictEqual(

            gauge.content.uniforms.u_bcMode,

            mode
        );
    }
});

test("All 30 theme and BC combinations", function() {

    activeSession();

    var count = 0;

    for (var theme = 0; theme < 5; theme++) {

        session.setTheme(theme);

        for (var mode = 0; mode < 6; mode++) {

            session.setBCMode(mode);

            var frame = session.tick();

            assertActive(frame);

            var gauge = findLayer(

                frame,

                "gauge_overlay"
            );

            assert.strictEqual(

                gauge.content.uniforms.u_theme,

                theme
            );

            assert.strictEqual(

                gauge.content.uniforms.u_bcMode,

                mode
            );

            for (
                var i = 0;
                i < frame.layers.length;
                i++
            ) {

                assertLayerProtection(

                    frame.layers[i]
                );
            }

            count++;
        }
    }

    assert.strictEqual(count, 30);
});

test("Invalid theme and BC rejection", function() {

    activeSession();

    assert.strictEqual(

        session.setTheme(99),

        false
    );

    assert.strictEqual(

        session.setBCMode(99),

        false
    );

    assertActive(session.tick());
});

/*
 * Navigation and music integration.
 */

test("Navigation map geometry", function() {

    var frame = activeSession();

    var map = findLayer(

        frame,

        "navigation_map"
    );

    assert.strictEqual(map.visible, true);

    assert.deepStrictEqual(

        map.bounds,

        {

            x: 144,

            y: 0,

            width: 1632,

            height: 720
        }
    );

    assert.strictEqual(

        map.content.liveMapEnabled,

        false
    );
});

test("Independent navigation visibility", function() {

    activeSession();

    session.setNavigationEnabled(false);

    var frame = session.tick();

    assertActive(frame);

    assert.strictEqual(

        findLayer(
            frame,
            "navigation_map"
        ).visible,

        false
    );

    assert.strictEqual(

        findLayer(
            frame,
            "gauge_overlay"
        ).visible,

        true
    );

    session.setNavigationEnabled(true);

    frame = session.tick();

    assert.strictEqual(

        findLayer(
            frame,
            "navigation_map"
        ).visible,

        true
    );
});

test("Music metadata integration", function() {

    activeSession();

    session.setBCMode(1);

    var frame = session.tick();

    assertActive(frame);

    var panel = findLayer(

        frame,

        "bc_panel"
    );

    assert.strictEqual(

        panel.visible,

        true
    );

    assert.strictEqual(

        panel.content.content.type,

        "music"
    );

    var metadata =
        panel.content.content.metadata;

    assert.strictEqual(

        metadata.title,

        "Midnight Drive"
    );

    assert.strictEqual(

        metadata.artist,

        "Night Avenue"
    );

    assert.strictEqual(

        metadata.elapsed,

        "1:26"
    );
});

test("Music placeholder artwork", function() {

    activeSession();

    session.setBCMode(1);

    var frame = session.tick();

    var artwork = findLayer(

        frame,

        "album_artwork"
    );

    assert.strictEqual(

        artwork.visible,

        true
    );

    assert.strictEqual(

        artwork.bounds.width,

        200
    );

    assert.strictEqual(

        artwork.bounds.height,

        200
    );

    assert.strictEqual(

        artwork.content.decoded,

        false
    );

    assert.strictEqual(

        artwork.content.textureUploaded,

        false
    );
});

test("Artwork disabled outside Music BC", function() {

    activeSession();

    session.setBCMode(1);

    assert.strictEqual(

        findLayer(

            session.tick(),

            "album_artwork"

        ).visible,

        true
    );

    session.setBCMode(0);

    var artwork = findLayer(

        session.tick(),

        "album_artwork"
    );

    assert.strictEqual(

        artwork.visible,

        false
    );

    assert.strictEqual(

        artwork.content,

        null
    );
});

test("Manual artwork visibility", function() {

    activeSession();

    session.setBCMode(1);

    session.setArtworkEnabled(false);

    var frame = session.tick();

    assertActive(frame);

    assert.strictEqual(

        findLayer(
            frame,
            "album_artwork"
        ).visible,

        false
    );

    session.setArtworkEnabled(true);

    frame = session.tick();

    assert.strictEqual(

        findLayer(
            frame,
            "album_artwork"
        ).visible,

        true
    );
});

test("BC counter integration", function() {

    activeSession();

    session.setBCMode(0);

    var baseline = session.ingestBC(

        bc.createTestEvent(0, now)
    );

    assert.strictEqual(

        baseline.changed,

        false
    );

    now += 300;

    refresh();

    var event = session.ingestBC(

        bc.createTestEvent(1, now)
    );

    assert.strictEqual(

        event.changed,

        true
    );

    var frame = session.tick();

    assert.strictEqual(

        findLayer(

            frame,

            "gauge_overlay"

        ).content.uniforms.u_bcMode,

        1
    );
});

test("Duplicate BC counter suppression", function() {

    activeSession();

    session.ingestBC(

        bc.createTestEvent(0, now)
    );

    now += 300;

    refresh();

    session.ingestBC(

        bc.createTestEvent(1, now)
    );

    var duplicate = session.ingestBC(

        bc.createTestEvent(1, now)
    );

    assert.strictEqual(

        duplicate.changed,

        false
    );
});

/*
 * Simulated fault protection.
 */

test("Warning suppresses every layer", function() {

    activeSession();

    var warning = vehicle.createTestFrame(now);

    warning.values.warningActive = true;

    session.ingestVehicle(warning);

    assertFallback(session.tick());
});

test("Warning recovery delay", function() {

    activeSession();

    var warning = vehicle.createTestFrame(now);

    warning.values.warningActive = true;

    session.ingestVehicle(warning);

    assertFallback(session.tick());

    assertFallback(refresh());

    for (var i = 0; i < 11; i++) {

        now += 250;

        assertFallback(refresh());
    }

    now += 250;

    assertActive(refresh());
});

test("Ignition off suppression", function() {

    activeSession();

    var frame = vehicle.createTestFrame(now);

    frame.values.ignitionOn = false;

    session.ingestVehicle(frame);

    assertFallback(session.tick());
});

test("Vehicle not ready suppression", function() {

    activeSession();

    var frame = vehicle.createTestFrame(now);

    frame.values.vehicleReady = false;

    session.ingestVehicle(frame);

    assertFallback(session.tick());
});

test("Invalid speed suppression", function() {

    activeSession();

    var frame = vehicle.createTestFrame(now);

    frame.values.speedKmh = -100;

    session.ingestVehicle(frame);

    assertFallback(session.tick());
});

test("Invalid hybrid power suppression", function() {

    activeSession();

    var frame = vehicle.createTestFrame(now);

    frame.values.powerPercent = 999;

    session.ingestVehicle(frame);

    assertFallback(session.tick());
});

test("Invalid gear suppression", function() {

    activeSession();

    var frame = vehicle.createTestFrame(now);

    frame.values.stage = "INVALID";

    session.ingestVehicle(frame);

    assertFallback(session.tick());
});

test("Renderer failure suppression", function() {

    activeSession();

    session.reportRenderer(false);

    assertFallback(session.tick());
});

test("Connection failure suppression", function() {

    activeSession();

    session.reportConnection(false);

    assertFallback(session.tick());
});

test("Stale telemetry suppression", function() {

    activeSession();

    now += 600;

    assertFallback(session.tick());
});

test("Session execution gap detection", function() {

    activeSession();

    now += 1100;

    assertFallback(refresh());

    assert.ok(

        session.getStatistics().sessionGaps > 0
    );
});

test("Clock regression protection", function() {

    activeSession();

    now -= 100;

    assertFallback(session.tick());

    assert.ok(

        session.getStatistics().clockErrors > 0
    );
});

test("Live vehicle input rejection", function() {

    activeSession();

    var frame = vehicle.createTestFrame(now);

    frame.source = "live-vehicle";

    var result = session.ingestVehicle(frame);

    assert.strictEqual(

        result.accepted,

        false
    );
});

test("Live media input rejection", function() {

    activeSession();

    var frame = media.createTestFrame(now);

    frame.source = "live-media";

    var result = session.ingestMedia(frame);

    assert.strictEqual(

        result.accepted,

        false
    );
});

/*
 * Layer validation.
 */

test("Invalid layer bounds rejection", function() {

    assert.strictEqual(

        layersModule.validateBounds({

            x: 1800,

            y: 0,

            width: 200,

            height: 100

        }),

        false
    );

    assert.strictEqual(

        layersModule.validateBounds({

            x: 0,

            y: -10,

            width: 100,

            height: 100

        }),

        false
    );

    assert.strictEqual(

        layersModule.validateBounds({

            x: 0,

            y: 0,

            width: 0,

            height: 100

        }),

        false
    );
});

test("Unknown graphics layer rejection", function() {

    var layer = layersModule.createLayer(

        "unknown_layer",

        true,

        {

            x: 0,

            y: 0,

            width: 100,

            height: 100
        },

        {}
    );

    assert.strictEqual(layer, null);
});

test("Unsafe graphics frame rejection", function() {

    var plan = layersModule.createLayerPlan({

        mode: "offline-graphics-plan",

        simulationOnly: false,

        nativeOutputEnabled: true,

        vehicleOutputAllowed: true,

        customDisplayVisible: true
    });

    assert.strictEqual(

        plan.customDisplayVisible,

        false
    );

    assert.strictEqual(

        plan.layers.length,

        0
    );
});

test("Missing graphics frame rejection", function() {

    var manager = layersModule.createManager();

    var plan = manager.update(null);

    assert.strictEqual(

        plan.customDisplayVisible,

        false
    );

    assert.strictEqual(

        plan.layers.length,

        0
    );
});

test("Independent layer definitions", function() {

    var definitions =
        layersModule.getDefinitions();

    definitions[0].z = 999;

    assert.strictEqual(

        layersModule.getDefinitions()[0].z,

        10
    );
});

/*
 * Session shutdown and reset.
 */

test("Session shutdown clears layers", function() {

    activeSession();

    assertFallback(session.stop());

    assert.strictEqual(

        session.getStatus().state,

        STATES.STOPPED
    );

    assertFallback(session.tick());
});

test("Session restart recovery", function() {

    activeSession();

    session.stop();

    assert.strictEqual(

        session.start(),

        true
    );

    assertFallback(refresh());

    assertActive(recover());
});

test("Manual session disable", function() {

    activeSession();

    session.setEnabled(false);

    assertFallback(session.tick());

    assert.strictEqual(

        session.start(),

        false
    );
});

test("Manual re-enable requires restart", function() {

    activeSession();

    session.setEnabled(false);

    session.setEnabled(true);

    assertFallback(session.tick());

    assert.strictEqual(

        session.start(),

        true
    );

    assertActive(recover());
});

test("Returned frame independence", function() {

    var frame = activeSession();

    var original = clone(frame);

    frame.layers[0].visible = false;

    frame.layers[1].content.uniforms.u_theme = 99;

    var next = session.tick();

    assertActive(next);

    assert.strictEqual(

        next.layers[0].visible,

        original.layers[0].visible
    );

    assert.strictEqual(

        next.layers[1].content.uniforms.u_theme,

        original.layers[1].content.uniforms.u_theme
    );
});

test("Session transition history", function() {

    activeSession();

    session.reportConnection(false);

    session.tick();

    var transitions = session.getTransitions();

    assert.ok(transitions.length > 0);

    assert.ok(transitions.length <= 100);

    var last = transitions[

        transitions.length - 1
    ];

    assert.strictEqual(

        last.to,

        STATES.FALLBACK
    );
});

test("Complete session reset", function() {

    activeSession();

    session.reset();

    assert.strictEqual(

        session.getStatus().state,

        STATES.STOPPED
    );

    assert.strictEqual(

        session.getStatistics().ticks,

        0
    );

    assert.strictEqual(

        session.getTransitions().length,

        0
    );

    assertFallback(session.tick());
});

/*
 * Final test summary.
 */

console.log("");

console.log(
    "========================================"
);

console.log("GRAPHICS INTEGRATION SUMMARY");

console.log(
    "========================================"
);

console.log("Tests passed: " + passed);

console.log("Tests failed: " + failed);

console.log("Total tests: " + (passed + failed));

console.log("Gauge themes: 5");

console.log("BC modes: 6");

console.log("Theme/BC combinations covered: 30");

console.log("Graphics layers: 7");

console.log("Display resolution: 1920x720");

console.log("Target frame rate: 30 FPS");

console.log("Simulation only: YES");

console.log("Native output: DISABLED");

console.log("Vehicle rendering: DISABLED");

console.log("Factory fallback: UNVERIFIED");

console.log("");

if (failed > 0) {

    console.error("RESULT: FAIL");

    process.exitCode = 1;

} else {

    console.log("RESULT: PASS");

    process.exitCode = 0;
}

console.log(
    "========================================"
);
