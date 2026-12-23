"use strict";

/*
 * ID7-FullMap v0.12.0
 * Extended Graphics Integration Tests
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

var VERSION = "0.12.0";
var MODULE_VERSION = "0.11.0";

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
        console.error(error.stack || error.message);
    }
}

function clone(value) {
    return JSON.parse(JSON.stringify(value));
}

function approximately(actual, expected, tolerance) {
    assert.strictEqual(typeof actual, "number");
    assert.ok(isFinite(actual));

    assert.ok(
        Math.abs(actual - expected) <= tolerance,
        "Expected " + actual + " near " + expected
    );
}

function newSession() {
    now = 1000;

    session = sessionModule.createSession({
        clock: clock
    });

    return session;
}

function refresh(includeMedia) {
    assert.strictEqual(
        session.ingestVehicle(
            vehicle.createTestFrame(now)
        ).accepted,
        true
    );

    if (includeMedia !== false) {
        assert.strictEqual(
            session.ingestMedia(
                media.createTestFrame(now)
            ).accepted,
            true
        );
    }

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

    assert.strictEqual(session.start(), true);

    var frame = recover();

    assertActive(frame);

    return frame;
}

function findLayer(frame, id) {
    for (var i = 0; i < frame.layers.length; i++) {
        if (frame.layers[i].id === id) {
            return frame.layers[i];
        }
    }

    return null;
}

function findText(frame, id) {
    var layer = findLayer(frame, "dynamic_text");

    if (!layer || !layer.visible || !layer.content) {
        return null;
    }

    var commands = layer.content.commands;

    for (var i = 0; i < commands.length; i++) {
        if (commands[i].id === id) {
            return commands[i];
        }
    }

    return null;
}

function getUniforms(frame) {
    return findLayer(
        frame,
        "gauge_overlay"
    ).content.uniforms;
}

function getPanel(frame) {
    return findLayer(
        frame,
        "bc_panel"
    ).content.content;
}

function assertProtected(frame) {
    assert.strictEqual(frame.simulationOnly, true);
    assert.strictEqual(frame.nativeOutputEnabled, false);
    assert.strictEqual(frame.vehicleOutputAllowed, false);
    assert.strictEqual(frame.factoryFallbackRequired, true);
    assert.strictEqual(frame.factoryFallbackVerified, false);
    assert.strictEqual(frame.factoryFallbackExecuted, false);
}

function assertLayerProtection(layer) {
    assert.strictEqual(layer.simulationOnly, true);
    assert.strictEqual(layer.nativeOutputEnabled, false);
    assert.strictEqual(layer.vehicleOutputAllowed, false);
    assert.strictEqual(layer.exclusive, false);
    assert.strictEqual(layer.transparent, true);

    assert.strictEqual(
        layersModule.validateBounds(layer.bounds),
        true
    );

    if (!layer.visible) {
        assert.strictEqual(layer.content, null);
    }
}

function assertActive(frame) {
    assertProtected(frame);

    assert.strictEqual(frame.customDisplayVisible, true);
    assert.strictEqual(frame.gaugesVisible, true);
    assert.strictEqual(frame.state, STATES.ACTIVE);
    assert.strictEqual(frame.mode, "offline-graphics-session");
    assert.strictEqual(frame.width, 1920);
    assert.strictEqual(frame.height, 720);
    assert.strictEqual(frame.layers.length, 7);

    assert.strictEqual(
        frame.mediaVisible,
        frame.musicMetadataVisible
    );

    var count = 0;

    for (var i = 0; i < frame.layers.length; i++) {
        assertLayerProtection(frame.layers[i]);

        if (frame.layers[i].visible) {
            count++;
        }
    }

    assert.strictEqual(frame.visibleLayerCount, count);

    assert.strictEqual(
        findLayer(frame, "navigation_map").visible,
        frame.navigationVisible
    );

    assert.strictEqual(
        findLayer(frame, "album_artwork").visible,
        frame.artworkVisible
    );
}

function assertFallback(frame) {
    assertProtected(frame);

    assert.strictEqual(frame.customDisplayVisible, false);
    assert.strictEqual(frame.navigationVisible, false);
    assert.strictEqual(frame.gaugesVisible, false);
    assert.strictEqual(frame.mediaVisible, false);
    assert.strictEqual(frame.musicMetadataVisible, false);
    assert.strictEqual(frame.artworkVisible, false);
    assert.strictEqual(frame.extendedTelemetry, null);
    assert.strictEqual(frame.layers.length, 0);
    assert.strictEqual(frame.visibleLayerCount, 0);

    assert.strictEqual(
        frame.mode,
        "factory-fallback-required"
    );
}

function assertMusic(frame, artworkEnabled) {
    assertActive(frame);

    assert.strictEqual(frame.mediaVisible, true);
    assert.strictEqual(frame.musicMetadataVisible, true);
    assert.strictEqual(frame.artworkVisible, artworkEnabled);

    var panel = getPanel(frame);

    assert.strictEqual(panel.type, "music");

    assert.strictEqual(
        panel.musicMetadataVisible,
        true
    );

    assert.strictEqual(
        panel.artworkVisible,
        artworkEnabled
    );

    assert.strictEqual(
        panel.metadata.title,
        "Midnight Drive"
    );

    assert.strictEqual(
        panel.metadata.artist,
        "Night Avenue"
    );

    assert.strictEqual(
        panel.metadata.album,
        "After Dark"
    );

    assert.ok(findText(frame, "media_title"));
    assert.ok(findText(frame, "media_artist"));
    assert.ok(findText(frame, "compact_power"));

    var artwork = findLayer(frame, "album_artwork");

    assert.strictEqual(
        artwork.visible,
        artworkEnabled
    );

    if (artworkEnabled) {
        assert.strictEqual(
            artwork.content.reference,
            "simulation-artwork-placeholder"
        );

        assert.strictEqual(
            artwork.content.decoded,
            false
        );

        assert.strictEqual(
            artwork.content.textureUploaded,
            false
        );

        assert.strictEqual(artwork.bounds.width, 200);
        assert.strictEqual(artwork.bounds.height, 200);

    } else {
        assert.strictEqual(artwork.content, null);
        assert.strictEqual(panel.artwork, null);
    }
}

function assertHiddenMedia(frame) {
    assertActive(frame);

    assert.strictEqual(frame.mediaVisible, false);
    assert.strictEqual(frame.musicMetadataVisible, false);
    assert.strictEqual(frame.artworkVisible, false);

    var artwork = findLayer(frame, "album_artwork");

    assert.strictEqual(artwork.visible, false);
    assert.strictEqual(artwork.content, null);

    assert.strictEqual(
        findText(frame, "media_title"),
        null
    );

    assert.strictEqual(
        findText(frame, "media_artist"),
        null
    );
}

function assertExtendedTelemetry(frame) {
    var telemetry = frame.extendedTelemetry;

    assert.ok(telemetry);

    approximately(telemetry.gLong, 0.12, 0.001);
    approximately(telemetry.gLat, 0.08, 0.001);

    approximately(
        telemetry.gMagnitude,
        Math.sqrt(0.12 * 0.12 + 0.08 * 0.08),
        0.001
    );

    approximately(telemetry.tripKm, 38.5, 0.001);
    approximately(telemetry.averageSpeedKmh, 62.8, 0.001);
    approximately(telemetry.fuelEconomy, 42.6, 0.15);
    approximately(telemetry.consumptionL100Km, 5.52, 0.001);

    assert.strictEqual(telemetry.electricDrivingPercent, 64);
    assert.strictEqual(telemetry.electricPowerKw, 28);
    assert.strictEqual(telemetry.torqueNm, 180);
    assert.strictEqual(telemetry.rpm, 1650);
    assert.strictEqual(telemetry.batteryTempC, 24);
}

function createValidPlan() {
    var localNow = 1000;

    var bridge = bridgeModule.createBridge({
        clock: function() {
            return localNow;
        }
    });

    function update() {
        assert.strictEqual(
            bridge.ingestVehicle(
                vehicle.createTestFrame(localNow)
            ).accepted,
            true
        );

        assert.strictEqual(
            bridge.ingestMedia(
                media.createTestFrame(localNow)
            ).accepted,
            true
        );

        bridge.reportRenderer(true);
        bridge.reportConnection(true);

        return bridge.renderFrame();
    }

    update();

    for (var i = 0; i < 12; i++) {
        localNow += 250;
        update();
    }

    bridge.setBCMode(1);
    bridge.setArtworkEnabled(true);

    return layersModule.createLayerPlan(
        bridge.renderFrame()
    );
}

console.log("");
console.log("========================================");
console.log("ID7-FullMap v" + VERSION);
console.log("Extended Graphics Integration Tests");
console.log("Module compatibility: " + MODULE_VERSION);
console.log("Node.js runtime: " + process.version);
console.log("========================================");
console.log("");

/*
 * Module configuration.
 */

test("Module versions", function() {
    assert.strictEqual(
        bridgeModule.version,
        MODULE_VERSION
    );

    assert.strictEqual(
        layersModule.version,
        MODULE_VERSION
    );

    assert.strictEqual(
        sessionModule.version,
        MODULE_VERSION
    );
});

test("Graphics configuration", function() {
    var config = sessionModule.getConfiguration();

    assert.strictEqual(config.displayWidth, 1920);
    assert.strictEqual(config.displayHeight, 720);
    assert.strictEqual(config.targetFPS, 30);
    assert.strictEqual(config.recoveryDelayMs, 3000);
    assert.strictEqual(config.maxFrameAgeMs, 500);
    assert.strictEqual(config.maxSessionGapMs, 1000);
    assert.strictEqual(config.simulationOnly, true);
    assert.strictEqual(config.nativeOutputEnabled, false);
    assert.strictEqual(config.automaticRenderingEnabled, false);
    assert.strictEqual(config.independentWatchdogEnabled, false);
});

test("Independent media configuration", function() {
    var config = sessionModule.getConfiguration();

    assert.strictEqual(
        config.independentMediaVisibility,
        true
    );

    assert.strictEqual(
        config.independentArtworkVisibility,
        true
    );

    assert.strictEqual(
        config.extendedTelemetryEnabled,
        true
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
 * Session initialization.
 */

test("Initial protected session", function() {
    newSession();

    assert.strictEqual(
        session.getStatus().state,
        STATES.STOPPED
    );

    assertFallback(session.tick());
});

test("Inactive input rejection", function() {
    newSession();

    assert.strictEqual(
        session.ingestVehicle(
            vehicle.createTestFrame(now)
        ).accepted,
        false
    );

    assert.strictEqual(
        session.ingestMedia(
            media.createTestFrame(now)
        ).accepted,
        false
    );

    assert.strictEqual(
        session.ingestBC(
            bc.createTestEvent(0, now)
        ).accepted,
        false
    );
});

test("Controlled startup recovery", function() {
    newSession();

    assert.strictEqual(session.start(), true);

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

    assert.ok(second.sequence > first.sequence);
    assert.strictEqual(second.timestamp, now);
});

/*
 * Graphics layers and gauges.
 */

test("Seven unique graphics layers", function() {
    var frame = activeSession();

    var ids = {};

    for (var i = 0; i < frame.layers.length; i++) {
        var layer = frame.layers[i];

        assert.strictEqual(ids[layer.id], undefined);

        ids[layer.id] = true;

        assertLayerProtection(layer);
    }

    assert.strictEqual(Object.keys(ids).length, 7);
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

    var uniforms = getUniforms(frame);

    assert.deepStrictEqual(
        uniforms.u_resolution,
        [1920, 720]
    );

    approximately(uniforms.u_speed, 54, 1);

    assert.strictEqual(uniforms.u_power, 42);
    assert.strictEqual(uniforms.speedValid, true);
    assert.strictEqual(uniforms.powerValid, true);
});

test("Dynamic speed text", function() {
    var frame = activeSession();

    var speed = findText(frame, "speed");

    assert.ok(speed);
    assert.strictEqual(String(speed.text), "54");

    var commands = findLayer(
        frame,
        "dynamic_text"
    ).content.commands;

    for (var i = 0; i < commands.length; i++) {
        assert.strictEqual(
            commands[i].vehicleOutput,
            false
        );
    }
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

        assert.strictEqual(
            getUniforms(frame).u_theme,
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

        assert.strictEqual(
            getUniforms(frame).u_bcMode,
            mode
        );
    }
});

test("All 60 display combinations", function() {
    activeSession();

    var count = 0;

    for (var theme = 0; theme < 5; theme++) {
        session.setTheme(theme);

        for (var mode = 0; mode < 6; mode++) {
            session.setBCMode(mode);

            for (var art = 0; art < 2; art++) {
                session.setArtworkEnabled(art === 1);

                var frame = session.tick();

                assertActive(frame);

                var uniforms = getUniforms(frame);

                assert.strictEqual(
                    uniforms.u_theme,
                    theme
                );

                assert.strictEqual(
                    uniforms.u_bcMode,
                    mode
                );

                assertExtendedTelemetry(frame);

                if (mode === 1) {
                    assertMusic(frame, art === 1);
                } else {
                    assertHiddenMedia(frame);
                }

                count++;
            }
        }
    }

    assert.strictEqual(count, 60);
});

test("Invalid theme and BC rejection", function() {
    activeSession();

    assert.strictEqual(session.setTheme(99), false);
    assert.strictEqual(session.setBCMode(99), false);

    assertActive(session.tick());
});

/*
 * Extended vehicle telemetry.
 */

test("Extended telemetry propagation", function() {
    var frame = activeSession();

    assertExtendedTelemetry(frame);
});

test("G-Force BC integration", function() {
    activeSession();

    session.setBCMode(2);

    var frame = session.tick();

    assertActive(frame);

    assert.strictEqual(
        getPanel(frame).type,
        "g-force"
    );

    approximately(
        frame.extendedTelemetry.gLong,
        0.12,
        0.001
    );

    approximately(
        frame.extendedTelemetry.gLat,
        0.08,
        0.001
    );

    approximately(
        frame.extendedTelemetry.gMagnitude,
        Math.sqrt(0.0208),
        0.001
    );
});

test("Trip Data BC integration", function() {
    activeSession();

    session.setBCMode(3);

    var frame = session.tick();

    assertActive(frame);

    assert.strictEqual(
        getPanel(frame).type,
        "trip"
    );

    approximately(
        frame.extendedTelemetry.tripKm,
        38.5,
        0.001
    );

    approximately(
        frame.extendedTelemetry.averageSpeedKmh,
        62.8,
        0.001
    );
});

test("Fuel Economy BC integration", function() {
    activeSession();

    session.setBCMode(4);

    var frame = session.tick();

    assertActive(frame);

    assert.strictEqual(
        getPanel(frame).type,
        "fuel-economy"
    );

    approximately(
        frame.extendedTelemetry.fuelEconomy,
        42.6,
        0.15
    );

    assert.strictEqual(
        frame.extendedTelemetry.electricDrivingPercent,
        64
    );
});

test("Sport Displays BC integration", function() {
    activeSession();

    session.setBCMode(5);

    var frame = session.tick();

    assertActive(frame);

    assert.strictEqual(
        getPanel(frame).type,
        "sport"
    );

    var telemetry = frame.extendedTelemetry;

    assert.strictEqual(telemetry.electricPowerKw, 28);
    assert.strictEqual(telemetry.torqueNm, 180);
    assert.strictEqual(telemetry.rpm, 1650);
    assert.strictEqual(telemetry.batteryTempC, 24);
});

test("Invalid optional acceleration", function() {
    activeSession();

    session.setBCMode(2);

    var input = vehicle.createTestFrame(now);

    input.values.gLong = 99;

    session.ingestVehicle(input);

    var frame = session.tick();

    assertActive(frame);

    assert.strictEqual(
        frame.extendedTelemetry.gLong,
        null
    );

    assert.strictEqual(
        frame.extendedTelemetry.gMagnitude,
        null
    );

    assert.strictEqual(
        frame.extendedTelemetry.gLat,
        0.08
    );
});

test("Optional telemetry recovery", function() {
    activeSession();

    var input = vehicle.createTestFrame(now);

    input.values.gLong = 99;

    session.ingestVehicle(input);

    assert.strictEqual(
        session.tick().extendedTelemetry.gLong,
        null
    );

    now += 250;

    var frame = refresh();

    assertActive(frame);
    assertExtendedTelemetry(frame);
});

test("Regenerative electric power", function() {
    activeSession();

    var input = vehicle.createTestFrame(now);

    input.values.hvKw = -15;

    session.ingestVehicle(input);

    var frame = session.tick();

    assertActive(frame);

    assert.strictEqual(
        frame.extendedTelemetry.electricPowerKw,
        -15
    );
});

test("Zero engine RPM in hybrid operation", function() {
    activeSession();

    var input = vehicle.createTestFrame(now);

    input.values.rpm = 0;

    session.ingestVehicle(input);

    var frame = session.tick();

    assertActive(frame);

    assert.strictEqual(
        frame.extendedTelemetry.rpm,
        0
    );
});

/*
 * Navigation integration.
 */

test("Navigation map geometry", function() {
    var frame = activeSession();

    var map = findLayer(frame, "navigation_map");

    assert.strictEqual(map.visible, true);

    assert.deepStrictEqual(map.bounds, {
        x: 144,
        y: 0,
        width: 1632,
        height: 720
    });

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

    assert.strictEqual(frame.navigationVisible, false);
    assert.strictEqual(frame.gaugesVisible, true);

    session.setNavigationEnabled(true);

    frame = session.tick();

    assertActive(frame);

    assert.strictEqual(frame.navigationVisible, true);
});

/*
 * Independent music and artwork.
 */

test("Music metadata integration", function() {
    activeSession();

    session.setBCMode(1);

    var frame = session.tick();

    assertMusic(frame, true);

    var metadata = getPanel(frame).metadata;

    assert.strictEqual(metadata.elapsed, "1:26");
    assert.strictEqual(metadata.duration, "3:20");

    approximately(metadata.progress, 0.43, 0.001);
});

test("Music placeholder artwork", function() {
    activeSession();

    session.setBCMode(1);

    assertMusic(session.tick(), true);
});

test("Manual artwork disable", function() {
    activeSession();

    session.setBCMode(1);
    session.setArtworkEnabled(false);

    assertMusic(session.tick(), false);
});

test("Artwork restoration", function() {
    activeSession();

    session.setBCMode(1);
    session.setArtworkEnabled(false);

    assertMusic(session.tick(), false);

    session.setArtworkEnabled(true);

    assertMusic(session.tick(), true);
});

test("Metadata unchanged when artwork is disabled", function() {
    activeSession();

    session.setBCMode(1);

    var before = session.tick();

    assertMusic(before, true);

    var metadata = clone(getPanel(before).metadata);

    session.setArtworkEnabled(false);

    var after = session.tick();

    assertMusic(after, false);

    assert.deepStrictEqual(
        getPanel(after).metadata,
        metadata
    );

    assert.strictEqual(
        after.visibleLayerCount,
        before.visibleLayerCount - 1
    );
});

test("Playback progress independent of artwork", function() {
    activeSession();

    session.setBCMode(1);
    session.setArtworkEnabled(false);

    var first = session.tick();

    assertMusic(first, false);

    var originalProgress = getPanel(first).metadata.progress;

    now += 250;

    var input = media.createTestFrame(now);

    input.values.positionMs = 100000;

    assert.strictEqual(
        session.ingestMedia(input).accepted,
        true
    );

    var second = session.tick();

    assertMusic(second, false);

    assert.strictEqual(
        getPanel(second).metadata.elapsed,
        "1:40"
    );

    approximately(
        getPanel(second).metadata.progress,
        0.5,
        0.001
    );

    assert.ok(
        getPanel(second).metadata.progress >
        originalProgress
    );
});

test("Paused playback without artwork", function() {
    activeSession();

    session.setBCMode(1);
    session.setArtworkEnabled(false);

    var input = media.createTestFrame(now);

    input.values.playing = false;

    assert.strictEqual(
        session.ingestMedia(input).accepted,
        true
    );

    var first = session.tick();

    assertMusic(first, false);

    now += 250;

    var second = refresh(false);

    assertMusic(second, false);

    assert.deepStrictEqual(
        getPanel(second).metadata,
        getPanel(first).metadata
    );
});

test("Artwork disabled outside Music BC", function() {
    activeSession();

    session.setBCMode(1);

    assertMusic(session.tick(), true);

    session.setBCMode(0);

    assertHiddenMedia(session.tick());
});

test("Artwork preference across BC modes", function() {
    activeSession();

    session.setBCMode(1);
    session.setArtworkEnabled(false);

    assertMusic(session.tick(), false);

    for (var mode = 2; mode < 6; mode++) {
        session.setBCMode(mode);

        assertHiddenMedia(session.tick());
    }

    session.setBCMode(1);

    assertMusic(session.tick(), false);
});

test("Navigation independent of music metadata", function() {
    activeSession();

    session.setBCMode(1);
    session.setArtworkEnabled(false);
    session.setNavigationEnabled(false);

    var frame = session.tick();

    assertMusic(frame, false);

    assert.strictEqual(frame.navigationVisible, false);

    session.setNavigationEnabled(true);

    frame = session.tick();

    assertMusic(frame, false);

    assert.strictEqual(frame.navigationVisible, true);
});

test("Independent media expiration", function() {
    activeSession();

    session.setBCMode(1);

    assertMusic(session.tick(), true);

    var frame;

    for (var i = 0; i < 61; i++) {
        now += 250;
        frame = refresh(false);
    }

    assertHiddenMedia(frame);

    assert.strictEqual(frame.gaugesVisible, true);
    assert.strictEqual(frame.navigationVisible, true);

    assert.ok(findText(frame, "compact_power"));
});

test("Media recovery without artwork", function() {
    activeSession();

    session.setBCMode(1);
    session.setArtworkEnabled(false);

    var frame;

    for (var i = 0; i < 61; i++) {
        now += 250;
        frame = refresh(false);
    }

    assertHiddenMedia(frame);

    frame = refresh();

    assertMusic(frame, false);
});

/*
 * BC counter integration.
 */

test("BC counter integration", function() {
    activeSession();

    session.setBCMode(0);

    var baseline = session.ingestBC(
        bc.createTestEvent(0, now)
    );

    assert.strictEqual(baseline.changed, false);

    now += 300;

    refresh();

    var event = session.ingestBC(
        bc.createTestEvent(1, now)
    );

    assert.strictEqual(event.changed, true);

    var frame = session.tick();

    assertMusic(frame, true);

    assert.strictEqual(
        getUniforms(frame).u_bcMode,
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

    assert.strictEqual(duplicate.changed, false);
});

/*
 * Simulated fault protection.
 */

test("Warning suppresses every layer", function() {
    activeSession();

    session.setBCMode(1);

    assertMusic(session.tick(), true);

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

test("Artwork preference after warning recovery", function() {
    activeSession();

    session.setBCMode(1);
    session.setArtworkEnabled(false);

    var warning = vehicle.createTestFrame(now);

    warning.values.warningActive = true;

    session.ingestVehicle(warning);

    assertFallback(session.tick());

    assertMusic(recover(), false);
});

test("Ignition off suppression", function() {
    activeSession();

    var input = vehicle.createTestFrame(now);

    input.values.ignitionOn = false;

    session.ingestVehicle(input);

    assertFallback(session.tick());
});

test("Vehicle not ready suppression", function() {
    activeSession();

    var input = vehicle.createTestFrame(now);

    input.values.vehicleReady = false;

    session.ingestVehicle(input);

    assertFallback(session.tick());
});

test("Invalid speed suppression", function() {
    activeSession();

    var input = vehicle.createTestFrame(now);

    input.values.speedKmh = -100;

    session.ingestVehicle(input);

    assertFallback(session.tick());
});

test("Invalid hybrid power suppression", function() {
    activeSession();

    var input = vehicle.createTestFrame(now);

    input.values.powerPercent = 999;

    session.ingestVehicle(input);

    assertFallback(session.tick());
});

test("Invalid gear suppression", function() {
    activeSession();

    var input = vehicle.createTestFrame(now);

    input.values.stage = "INVALID";

    session.ingestVehicle(input);

    assertFallback(session.tick());
});

test("Renderer failure suppression", function() {
    activeSession();

    session.reportRenderer(false);

    assertFallback(session.tick());
});

test("Renderer recovery preserves artwork preference", function() {
    activeSession();

    session.setBCMode(1);
    session.setArtworkEnabled(false);

    session.reportRenderer(false);

    assertFallback(session.tick());

    assertMusic(recover(), false);
});

test("Connection failure suppression", function() {
    activeSession();

    session.reportConnection(false);

    assertFallback(session.tick());
});

test("Connection recovery preserves artwork preference", function() {
    activeSession();

    session.setBCMode(1);
    session.setArtworkEnabled(false);

    session.reportConnection(false);

    assertFallback(session.tick());

    assertMusic(recover(), false);
});

test("Stale telemetry suppression", function() {
    activeSession();

    now += 600;

    assertFallback(session.tick());
});

test("Stale telemetry recovery", function() {
    activeSession();

    session.setBCMode(1);
    session.setArtworkEnabled(false);

    now += 600;

    assertFallback(session.tick());

    assertMusic(recover(), false);
});

test("Session execution gap detection", function() {
    activeSession();

    now += 1100;

    assertFallback(refresh());

    assert.ok(
        session.getStatistics().sessionGaps > 0
    );
});

test("Session gap preserves artwork preference", function() {
    activeSession();

    session.setBCMode(1);
    session.setArtworkEnabled(false);

    now += 1100;

    assertFallback(refresh());

    assertMusic(recover(), false);
});

test("Clock regression protection", function() {
    activeSession();

    now -= 100;

    assertFallback(session.tick());

    assert.ok(
        session.getStatistics().clockErrors > 0
    );
});

test("Clock regression recovery", function() {
    activeSession();

    session.setBCMode(1);
    session.setArtworkEnabled(false);

    now -= 100;

    assertFallback(session.tick());

    assertMusic(recover(), false);
});

test("Live vehicle input rejection", function() {
    activeSession();

    var input = vehicle.createTestFrame(now);

    input.source = "live-vehicle";

    assert.strictEqual(
        session.ingestVehicle(input).accepted,
        false
    );
});

test("Live media input rejection", function() {
    activeSession();

    var input = media.createTestFrame(now);

    input.source = "live-media";

    assert.strictEqual(
        session.ingestMedia(input).accepted,
        false
    );
});

test("Live BC input rejection", function() {
    activeSession();

    var input = bc.createTestEvent(0, now);

    input.source = "live-vehicle";

    assert.strictEqual(
        session.ingestBC(input).accepted,
        false
    );
});

/*
 * Graphics layer validation.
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
    assert.strictEqual(
        layersModule.createLayer(
            "unknown_layer",
            true,
            {
                x: 0,
                y: 0,
                width: 100,
                height: 100
            },
            {}
        ),
        null
    );
});

test("Unsafe graphics frame rejection", function() {
    var plan = layersModule.createLayerPlan({
        mode: "offline-graphics-plan",
        simulationOnly: false,
        nativeOutputEnabled: true,
        vehicleOutputAllowed: true,
        customDisplayVisible: true
    });

    assert.strictEqual(plan.customDisplayVisible, false);
    assert.strictEqual(plan.layers.length, 0);
});

test("Missing graphics frame rejection", function() {
    var manager = layersModule.createManager();

    var plan = manager.update(null);

    assert.strictEqual(plan.customDisplayVisible, false);
    assert.strictEqual(plan.layers.length, 0);
});

test("Independent layer definitions", function() {
    var definitions = layersModule.getDefinitions();

    definitions[0].z = 999;

    assert.strictEqual(
        layersModule.getDefinitions()[0].z,
        10
    );
});

test("Valid layer plan acceptance", function() {
    var plan = createValidPlan();

    assert.strictEqual(
        sessionModule.validateLayerPlan(plan),
        true
    );
});

test("Inconsistent artwork visibility rejection", function() {
    var plan = createValidPlan();

    assert.strictEqual(
        sessionModule.validateLayerPlan(plan),
        true
    );

    plan.artworkVisible = false;

    assert.strictEqual(
        sessionModule.validateLayerPlan(plan),
        false
    );
});

test("Inconsistent music metadata rejection", function() {
    var plan = createValidPlan();

    assert.strictEqual(
        sessionModule.validateLayerPlan(plan),
        true
    );

    plan.musicMetadataVisible = false;

    assert.strictEqual(
        sessionModule.validateLayerPlan(plan),
        false
    );
});

test("Inconsistent navigation visibility rejection", function() {
    var plan = createValidPlan();

    assert.strictEqual(
        sessionModule.validateLayerPlan(plan),
        true
    );

    plan.navigationVisible = false;

    assert.strictEqual(
        sessionModule.validateLayerPlan(plan),
        false
    );
});

test("Exclusive layer rejection", function() {
    var plan = createValidPlan();

    plan.layers[0].exclusive = true;

    assert.strictEqual(
        sessionModule.validateLayerPlan(plan),
        false
    );
});

test("Invalid layer geometry rejection", function() {
    var plan = createValidPlan();

    plan.layers[0].bounds.x = -100;

    assert.strictEqual(
        sessionModule.validateLayerPlan(plan),
        false
    );
});

test("Missing layer rejection", function() {
    var plan = createValidPlan();

    plan.layers.pop();

    assert.strictEqual(
        sessionModule.validateLayerPlan(plan),
        false
    );
});

test("Incorrect visible layer count rejection", function() {
    var plan = createValidPlan();

    plan.visibleLayerCount++;

    assert.strictEqual(
        sessionModule.validateLayerPlan(plan),
        false
    );
});

test("Unverified artwork texture rejection", function() {
    var plan = createValidPlan();

    assert.strictEqual(
        sessionModule.validateLayerPlan(plan),
        true
    );

    findLayer(
        plan,
        "album_artwork"
    ).content.textureUploaded = true;

    assert.strictEqual(
        sessionModule.validateLayerPlan(plan),
        false
    );
});

/*
 * Session lifecycle and independence.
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

    assert.strictEqual(session.start(), true);

    assertFallback(refresh());

    assertActive(recover());
});

test("Manual session disable", function() {
    activeSession();

    session.setEnabled(false);

    assertFallback(session.tick());

    assert.strictEqual(session.start(), false);
});

test("Manual re-enable requires restart", function() {
    activeSession();

    session.setEnabled(false);
    session.setEnabled(true);

    assertFallback(session.tick());

    assert.strictEqual(session.start(), true);

    assertActive(recover());
});

test("Returned frame independence", function() {
    var frame = activeSession();

    var original = clone(frame);

    frame.layers[0].visible = false;
    frame.layers[1].content.uniforms.u_theme = 99;

    frame.extendedTelemetry.gLong = 999;

    var next = session.tick();

    assertActive(next);

    assert.strictEqual(
        next.layers[0].visible,
        original.layers[0].visible
    );

    assert.strictEqual(
        getUniforms(next).u_theme,
        getUniforms(original).u_theme
    );

    assert.strictEqual(
        next.extendedTelemetry.gLong,
        original.extendedTelemetry.gLong
    );
});

test("Returned metadata independence", function() {
    activeSession();

    session.setBCMode(1);

    var frame = session.tick();

    assertMusic(frame, true);

    getPanel(frame).metadata.title = "Modified";

    assertMusic(session.tick(), true);
});

test("Independent visibility status", function() {
    activeSession();

    session.setBCMode(1);
    session.setArtworkEnabled(false);

    assertMusic(session.tick(), false);

    var status = session.getStatus();

    assert.strictEqual(
        status.lastFrameVisibility.musicMetadataVisible,
        true
    );

    assert.strictEqual(
        status.lastFrameVisibility.artworkVisible,
        false
    );

    status.lastFrameVisibility.artworkVisible = true;

    assert.strictEqual(
        session.getStatus().lastFrameVisibility.artworkVisible,
        false
    );
});

test("Visibility cleared on connection failure", function() {
    activeSession();

    session.setBCMode(1);

    assertMusic(session.tick(), true);

    session.reportConnection(false);

    var visibility =
        session.getStatus().lastFrameVisibility;

    assert.strictEqual(
        visibility.customDisplayVisible,
        false
    );

    assert.strictEqual(
        visibility.musicMetadataVisible,
        false
    );

    assert.strictEqual(
        visibility.artworkVisible,
        false
    );

    assertFallback(session.tick());
});

test("Independent media statistics", function() {
    activeSession();

    session.setBCMode(1);
    session.setArtworkEnabled(true);

    assertMusic(session.tick(), true);

    session.setArtworkEnabled(false);

    assertMusic(session.tick(), false);

    var stats = session.getStatistics();

    assert.ok(stats.musicMetadataFrames > 0);
    assert.ok(stats.artworkFrames > 0);
    assert.ok(stats.metadataOnlyFrames > 0);

    assert.strictEqual(
        stats.musicMetadataFrames,
        stats.artworkFrames +
        stats.metadataOnlyFrames
    );
});

test("Session transition history", function() {
    activeSession();

    session.reportConnection(false);

    session.tick();

    var transitions = session.getTransitions();

    assert.ok(transitions.length > 0);
    assert.ok(transitions.length <= 100);

    assert.strictEqual(
        transitions[transitions.length - 1].to,
        STATES.FALLBACK
    );
});

test("Complete session reset", function() {
    activeSession();

    session.setBCMode(1);

    assertMusic(session.tick(), true);

    session.reset();

    var status = session.getStatus();
    var stats = session.getStatistics();

    assert.strictEqual(status.state, STATES.STOPPED);
    assert.strictEqual(stats.ticks, 0);
    assert.strictEqual(stats.previewFrames, 0);
    assert.strictEqual(stats.fallbackFrames, 0);
    assert.strictEqual(stats.musicMetadataFrames, 0);
    assert.strictEqual(stats.artworkFrames, 0);
    assert.strictEqual(stats.metadataOnlyFrames, 0);

    assert.strictEqual(
        session.getTransitions().length,
        0
    );

    assert.strictEqual(
        status.lastFrameVisibility.customDisplayVisible,
        false
    );

    assertFallback(session.tick());
});

/*
 * Final test summary.
 */

console.log("");
console.log("========================================");
console.log("GRAPHICS INTEGRATION SUMMARY");
console.log("========================================");

console.log("Project version: " + VERSION);
console.log("Module compatibility: " + MODULE_VERSION);
console.log("Node.js runtime: " + process.version);

console.log("Tests passed: " + passed);
console.log("Tests failed: " + failed);
console.log("Total tests: " + (passed + failed));

console.log("Gauge themes: 5");
console.log("BC modes: 6");
console.log("Artwork preferences: 2");
console.log("Display combinations targeted: 60");
console.log("Graphics layers: 7");
console.log("Display resolution: 1920x720");
console.log("Target frame rate: 30 FPS");

console.log("Extended telemetry: ENABLED");
console.log("Independent metadata: ENABLED");
console.log("Independent artwork: ENABLED");

console.log("Simulation only: YES");
console.log("Automatic rendering: DISABLED");
console.log("Independent watchdog: DISABLED");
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

console.log("========================================");
