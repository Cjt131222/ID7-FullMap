"use strict";

/*
 * ID7-FullMap v0.15.4
 * Display Pipeline Regression Tests
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Offline integration tests.
 * Node.js 8 compatible.
 */

var assert = require("assert");

var signalMapping = require("./live_signal_mapping");
var signalSession = require("./live_signal_session");
var mediaMapping = require("./live_media_mapping");
var mediaSession = require("./live_media_session");
var pipeline = require("./display_pipeline_bridge");

var passed = 0;
var failed = 0;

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

function createClock() {
    var now = 100000;

    return {
        now: function () {
            return now;
        },

        advance: function (milliseconds) {
            now += milliseconds;
            return now;
        },

        set: function (value) {
            now = value;
            return now;
        }
    };
}

function assertSafe(frame) {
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
        frame.liveTelemetryVerified,
        false
    );

    assert.strictEqual(
        frame.liveMediaVerified,
        false
    );

    assert.strictEqual(
        frame.factoryFallbackVerified,
        false
    );

    assert.strictEqual(
        frame.factoryFallbackExecuted,
        false
    );

    assert.strictEqual(
        frame.playbackCommandsEnabled,
        false
    );
}

function createContext() {
    var clock = createClock();

    var telemetry = signalSession.createSession({
        clock: clock.now
    });

    var media = mediaSession.createSession({
        clock: clock.now
    });

    var bridge = pipeline.createBridge({
        clock: clock.now,
        telemetrySession: telemetry,
        mediaSession: media
    });

    telemetry.start();
    media.start();
    media.connect();
    bridge.start();

    function feedTelemetry(overrides) {
        var frame = signalMapping.createTestFrame(
            clock.now()
        );

        overrides = overrides || {};

        Object.keys(overrides).forEach(
            function (key) {
                frame.values[key] = overrides[key];
            }
        );

        var result = telemetry.ingest(frame);

        assert.strictEqual(
            result.accepted,
            true,
            JSON.stringify(result)
        );

        return result;
    }

    function feedMedia(overrides) {
        var frame = mediaMapping.createTestFrame(
            clock.now()
        );

        overrides = overrides || {};

        Object.keys(overrides).forEach(
            function (key) {
                frame.values[key] = overrides[key];
            }
        );

        var result = media.ingest(frame);

        assert.strictEqual(
            result.accepted,
            true,
            JSON.stringify(result)
        );

        return result;
    }

    function step(milliseconds, overrides) {
        clock.advance(milliseconds);

        feedTelemetry(overrides);

        return bridge.evaluate();
    }

    function recover() {
        var result;

        for (var i = 0; i < 13; i++) {
            result = step(250);
        }

        return result;
    }

    function activate() {
        feedTelemetry();
        feedMedia();

        bridge.evaluate();

        return recover();
    }

    return {
        clock: clock,
        telemetry: telemetry,
        media: media,
        bridge: bridge,

        feedTelemetry: feedTelemetry,
        feedMedia: feedMedia,

        step: step,
        recover: recover,
        activate: activate
    };
}

function assertActive(frame) {
    assert.strictEqual(
        frame.state,
        "simulation-active",
        JSON.stringify(frame)
    );

    assert.strictEqual(
        frame.customDisplayAllowed,
        true
    );

    assert.strictEqual(
        frame.telemetryVisible,
        true
    );

    assert.strictEqual(
        frame.telemetryFallbackRequired,
        false
    );

    assertSafe(frame);
}

function assertFallback(frame) {
    assert.strictEqual(
        frame.customDisplayAllowed,
        false
    );

    assert.strictEqual(
        frame.telemetryVisible,
        false
    );

    assert.strictEqual(
        frame.telemetryFallbackRequired,
        true
    );

    assert.deepStrictEqual(
        frame.telemetryValues,
        {}
    );

    assert.strictEqual(
        frame.musicMetadataVisible,
        false
    );

    assert.strictEqual(
        frame.artworkVisible,
        false
    );

    assert.strictEqual(
        frame.mediaMetadata,
        null
    );

    assert.strictEqual(
        frame.mediaArtwork,
        null
    );

    assertSafe(frame);
}

console.log("");
console.log("ID7-FullMap v0.15.4");
console.log("Display Pipeline Regression Tests");
console.log("");

/* =========================================
 * CONFIGURATION AND SAFETY
 * ========================================= */

test("Pipeline version", function () {
    assert.strictEqual(
        pipeline.version,
        "0.15.4"
    );
});

test("Pipeline dimensions", function () {
    var config = pipeline.getConfiguration();

    assert.strictEqual(config.width, 1920);
    assert.strictEqual(config.height, 720);
});

test("Pipeline timeout configuration", function () {
    var config = pipeline.getConfiguration();

    assert.strictEqual(
        config.telemetryTimeoutMs,
        1000
    );

    assert.strictEqual(
        config.mediaTimeoutMs,
        15000
    );

    assert.strictEqual(
        config.recoveryMs,
        3000
    );
});

test("Vehicle output remains disabled", function () {
    assert.strictEqual(
        pipeline.canConnectToVehicle(),
        false
    );

    assert.strictEqual(
        pipeline.canRenderOnVehicle(),
        false
    );
});

test("Configuration copies are isolated", function () {
    var config = pipeline.getConfiguration();

    config.vehicleOutputAllowed = true;

    assert.strictEqual(
        pipeline.getConfiguration()
            .vehicleOutputAllowed,
        false
    );
});

test("Missing sessions rejected", function () {
    assert.throws(function () {
        pipeline.createBridge({});
    });
});

/* =========================================
 * TELEMETRY SESSION INTEGRATION
 * ========================================= */

test("Display hidden before telemetry arrives", function () {
    var context = createContext();

    assertFallback(
        context.bridge.evaluate()
    );
});

test("Display hidden during initial recovery", function () {
    var context = createContext();

    context.feedTelemetry();

    assertFallback(
        context.bridge.evaluate()
    );

    for (var i = 0; i < 11; i++) {
        assertFallback(
            context.step(250)
        );
    }
});

test("Healthy telemetry activates display", function () {
    var context = createContext();

    assertActive(
        context.activate()
    );
});

test("Required telemetry reaches display", function () {
    var context = createContext();

    var frame = context.activate();

    assertActive(frame);

    assert.strictEqual(
        typeof frame.telemetryValues.speedKmh,
        "number"
    );

    assert.strictEqual(
        typeof frame.telemetryValues.gear,
        "string"
    );

    assert.strictEqual(
        frame.telemetryValues.ignitionOn,
        true
    );

    assert.strictEqual(
        frame.telemetryValues.vehicleReady,
        true
    );

    assert.strictEqual(
        frame.telemetryValues.warningActive,
        false
    );
});

test("Speed updates reach display", function () {
    var context = createContext();

    context.activate();

    var frame = context.step(250, {
        speedKmh: 100
    });

    assertActive(frame);

    assert.strictEqual(
        frame.telemetryValues.speedKmh,
        100
    );
});

test("Hybrid power updates reach display", function () {
    var context = createContext();

    context.activate();

    var frame = context.step(250, {
        powerPercent: 65
    });

    assertActive(frame);

    assert.strictEqual(
        frame.telemetryValues.powerPercent,
        65
    );
});

test("Extended telemetry reaches display", function () {
    var context = createContext();

    context.activate();

    var frame = context.step(250, {
        tripDistanceKm: 42,
        averageSpeedKmh: 60,
        consumptionL100Km: 5.5
    });

    assertActive(frame);

    assert.strictEqual(
        frame.telemetryValues.tripDistanceKm,
        42
    );

    assert.strictEqual(
        frame.telemetryValues.averageSpeedKmh,
        60
    );

    assert.strictEqual(
        frame.telemetryValues.consumptionL100Km,
        5.5
    );
});

test("Telemetry timestamp retained", function () {
    var context = createContext();

    var frame = context.activate();

    assert.strictEqual(
        frame.telemetryTimestamp,
        context.clock.now()
    );
});

/* =========================================
 * VEHICLE WARNING AND RECOVERY
 * ========================================= */

test("Vehicle warning triggers fallback", function () {
    var context = createContext();

    context.activate();

    var frame = context.step(250, {
        warningActive: true
    });

    assertFallback(frame);
});

test("Warning fallback hides media too", function () {
    var context = createContext();

    var active = context.activate();

    assert.strictEqual(
        active.musicMetadataVisible,
        true
    );

    var frame = context.step(250, {
        warningActive: true
    });

    assertFallback(frame);
});

test("Warning clearance requires recovery", function () {
    var context = createContext();

    context.activate();

    context.step(250, {
        warningActive: true
    });

    assertFallback(
        context.step(250, {
            warningActive: false
        })
    );

    for (var i = 0; i < 11; i++) {
        assertFallback(
            context.step(250)
        );
    }
});

test("Display restores after warning recovery", function () {
    var context = createContext();

    context.activate();

    context.step(250, {
        warningActive: true
    });

    assertActive(
        context.recover()
    );
});

test("Ignition off triggers fallback", function () {
    var context = createContext();

    context.activate();

    assertFallback(
        context.step(250, {
            ignitionOn: false
        })
    );
});

test("Vehicle not ready triggers fallback", function () {
    var context = createContext();

    context.activate();

    assertFallback(
        context.step(250, {
            vehicleReady: false
        })
    );
});

test("Stale telemetry triggers fallback", function () {
    var context = createContext();

    context.activate();

    context.clock.advance(1000);

    assertFallback(
        context.bridge.evaluate()
    );
});

test("Fresh telemetry recovers after expiration", function () {
    var context = createContext();

    context.activate();

    context.clock.advance(1000);

    assertFallback(
        context.bridge.evaluate()
    );

    assertActive(
        context.recover()
    );
});

/* =========================================
 * MEDIA SESSION INTEGRATION
 * ========================================= */

test("Media metadata reaches display", function () {
    var context = createContext();

    var frame = context.activate();

    assertActive(frame);

    assert.strictEqual(
        frame.musicMetadataVisible,
        true
    );

    assert.strictEqual(
        frame.mediaMetadata.title,
        "Midnight Drive"
    );

    assert.strictEqual(
        frame.mediaMetadata.artist,
        "Night Avenue"
    );

    assert.strictEqual(
        frame.mediaMetadata.album,
        "After Dark"
    );

    assert.strictEqual(
        frame.mediaProvider,
        "carplay"
    );
});

test("Playback progress reaches display", function () {
    var context = createContext();

    context.activate();

    context.clock.advance(250);

    context.feedTelemetry();

    context.feedMedia({
        position: 100
    });

    var frame = context.bridge.evaluate();

    assertActive(frame);

    assert.strictEqual(
        frame.mediaMetadata.progress,
        0.5
    );

    assert.strictEqual(
        frame.mediaMetadata.positionMs,
        100000
    );
});

test("Paused playback reaches display", function () {
    var context = createContext();

    context.activate();

    context.clock.advance(250);

    context.feedTelemetry();

    context.feedMedia({
        playbackState: "paused"
    });

    var frame = context.bridge.evaluate();

    assert.strictEqual(
        frame.mediaMetadata.playing,
        false
    );
});

test("Track changes reach display", function () {
    var context = createContext();

    context.activate();

    context.clock.advance(250);

    context.feedTelemetry();

    context.feedMedia({
        trackId: "track-02",
        title: "City Lights",
        artist: "Blue Horizon",
        position: 0
    });

    var frame = context.bridge.evaluate();

    assertActive(frame);

    assert.strictEqual(
        frame.mediaMetadata.title,
        "City Lights"
    );

    assert.strictEqual(
        frame.mediaMetadata.progress,
        0
    );
});

test("Media provider changes reach display", function () {
    var context = createContext();

    context.activate();

    context.clock.advance(250);

    context.feedTelemetry();

    context.feedMedia({
        provider: "bluetooth"
    });

    var frame = context.bridge.evaluate();

    assertActive(frame);

    assert.strictEqual(
        frame.mediaProvider,
        "bluetooth"
    );
});

test("Missing artwork preserves metadata", function () {
    var context = createContext();

    var frame = context.activate();

    assert.strictEqual(
        frame.musicMetadataVisible,
        true
    );

    assert.strictEqual(
        frame.artworkVisible,
        false
    );

    assert.strictEqual(
        frame.placeholderArtworkVisible,
        true
    );
});

test("Artwork preference preserves metadata", function () {
    var context = createContext();

    context.activate();

    context.bridge.setArtworkEnabled(false);

    var frame = context.bridge.evaluate();

    assertActive(frame);

    assert.strictEqual(
        frame.musicMetadataVisible,
        true
    );

    assert.strictEqual(
        frame.artworkVisible,
        false
    );

    assert.strictEqual(
        frame.placeholderArtworkVisible,
        false
    );
});

test("Metadata preference hides music only", function () {
    var context = createContext();

    context.activate();

    context.bridge.setMetadataEnabled(false);

    var frame = context.bridge.evaluate();

    assertActive(frame);

    assert.strictEqual(
        frame.musicMetadataVisible,
        false
    );

    assert.strictEqual(
        frame.mediaMetadata,
        null
    );

    assert.strictEqual(
        frame.mediaAvailable,
        true
    );
});

test("Metadata preference restores music", function () {
    var context = createContext();

    context.activate();

    context.bridge.setMetadataEnabled(false);
    context.bridge.setMetadataEnabled(true);

    var frame = context.bridge.evaluate();

    assertActive(frame);

    assert.strictEqual(
        frame.musicMetadataVisible,
        true
    );
});

/* =========================================
 * MEDIA FAILURE ISOLATION
 * ========================================= */

test("Media disconnect preserves telemetry", function () {
    var context = createContext();

    context.activate();

    context.media.disconnect();

    var frame = context.bridge.evaluate();

    assertActive(frame);

    assert.strictEqual(
        frame.mediaAvailable,
        false
    );

    assert.strictEqual(
        frame.musicMetadataVisible,
        false
    );

    assert.strictEqual(
        frame.mediaMetadata,
        null
    );

    assert.strictEqual(
        frame.mediaFallbackRequired,
        true
    );

    assert.strictEqual(
        frame.mediaVehicleFallbackRequested,
        false
    );
});

test("Media reconnect requires fresh metadata", function () {
    var context = createContext();

    context.activate();

    context.media.disconnect();
    context.media.connect();

    var frame = context.bridge.evaluate();

    assertActive(frame);

    assert.strictEqual(
        frame.musicMetadataVisible,
        false
    );
});

test("Fresh media restores music after reconnect", function () {
    var context = createContext();

    context.activate();

    context.media.disconnect();
    context.media.connect();

    context.clock.advance(250);

    context.feedTelemetry();
    context.feedMedia();

    var frame = context.bridge.evaluate();

    assertActive(frame);

    assert.strictEqual(
        frame.musicMetadataVisible,
        true
    );
});

test("Expired media preserves healthy telemetry", function () {
    var context = createContext();

    context.activate();

    var frame;

    for (var i = 0; i < 60; i++) {
        frame = context.step(250);

        assertActive(frame);
    }

    assert.strictEqual(
        frame.mediaAvailable,
        false
    );

    assert.strictEqual(
        frame.musicMetadataVisible,
        false
    );

    assert.strictEqual(
        frame.mediaFallbackRequired,
        true
    );
});

test("Invalid media preserves healthy telemetry", function () {
    var context = createContext();

    context.activate();

    context.clock.advance(250);

    context.feedTelemetry();

    var invalid = mediaMapping.createTestFrame(
        context.clock.now()
    );

    invalid.values.playbackState = 999;

    var result = context.media.ingest(invalid);

    assert.strictEqual(
        result.accepted,
        false
    );

    var frame = context.bridge.evaluate();

    assertActive(frame);

    assert.strictEqual(
        frame.musicMetadataVisible,
        false
    );
});

test("Media session exception is isolated", function () {
    var context = createContext();

    context.activate();

    context.media.evaluate = function () {
        throw new Error(
            "Simulated media exception"
        );
    };

    var frame = context.bridge.evaluate();

    assertActive(frame);

    assert.strictEqual(
        frame.mediaAvailable,
        false
    );

    assert.strictEqual(
        frame.mediaReason,
        "media-exception"
    );
});

test("Telemetry exception triggers fallback", function () {
    var context = createContext();

    context.activate();

    context.telemetry.evaluate = function () {
        throw new Error(
            "Simulated telemetry exception"
        );
    };

    assertFallback(
        context.bridge.evaluate()
    );
});

/* =========================================
 * INPUT VALIDATION
 * ========================================= */

test("Unsafe telemetry result rejected", function () {
    var context = createContext();

    context.activate();

    var result = context.telemetry.evaluate();

    result.vehicleOutputAllowed = true;

    assert.strictEqual(
        pipeline.validateTelemetry(
            result,
            context.clock.now()
        ).valid,
        false
    );
});

test("Unsafe media result rejected", function () {
    var context = createContext();

    context.activate();

    var result = context.media.evaluate();

    result.nativeOutputEnabled = true;

    assert.strictEqual(
        pipeline.validateMedia(
            result,
            context.clock.now()
        ).available,
        false
    );
});

test("Missing required signal rejected", function () {
    var context = createContext();

    context.activate();

    var result = context.telemetry.evaluate();

    delete result.values.speedKmh;

    assert.strictEqual(
        pipeline.validateTelemetry(
            result,
            context.clock.now()
        ).valid,
        false
    );
});

test("Future telemetry timestamp rejected", function () {
    var context = createContext();

    context.activate();

    var result = context.telemetry.evaluate();

    result.timestamp =
        context.clock.now() + 1;

    assert.strictEqual(
        pipeline.validateTelemetry(
            result,
            context.clock.now()
        ).valid,
        false
    );
});

test("Invalid media progress rejected", function () {
    var context = createContext();

    context.activate();

    var result = context.media.evaluate();

    result.metadata.positionMs =
        result.metadata.durationMs + 1;

    assert.strictEqual(
        pipeline.validateMedia(
            result,
            context.clock.now()
        ).available,
        false
    );
});

test("Invalid clock rejected", function () {
    var context = createContext();

    context.activate();

    assert.strictEqual(
        pipeline.validateTelemetry(
            context.telemetry.evaluate(),
            NaN
        ).valid,
        false
    );
});

test("Clock regression triggers fallback", function () {
    var context = createContext();

    context.activate();

    context.clock.set(
        context.clock.now() - 1
    );

    assertFallback(
        context.bridge.evaluate()
    );
});

/* =========================================
 * BRIDGE LIFECYCLE
 * ========================================= */

test("Disabled bridge hides display", function () {
    var context = createContext();

    context.activate();

    context.bridge.setEnabled(false);

    var frame = context.bridge.evaluate();

    assertFallback(frame);

    assert.strictEqual(
        frame.state,
        "disabled"
    );
});

test("Stopped bridge hides display", function () {
    var context = createContext();

    context.activate();

    context.bridge.stop();

    var frame = context.bridge.evaluate();

    assertFallback(frame);

    assert.strictEqual(
        frame.state,
        "stopped"
    );
});

test("Latest frame cannot bypass freshness", function () {
    var context = createContext();

    context.activate();

    context.clock.advance(1000);

    assertFallback(
        context.bridge.getLatestFrame()
    );
});

test("Frame sequence increases", function () {
    var context = createContext();

    var first = context.activate();

    var second = context.step(250);

    assert.ok(
        second.sequence > first.sequence
    );
});

test("Frame dimensions remain consistent", function () {
    var context = createContext();

    var frame = context.activate();

    assert.strictEqual(frame.width, 1920);
    assert.strictEqual(frame.height, 720);

    assert.strictEqual(
        frame.mode,
        "offline-display-input"
    );
});

test("Frame copies are isolated", function () {
    var context = createContext();

    var frame = context.activate();

    frame.telemetryValues.speedKmh = 999;

    frame.mediaMetadata.title = "Modified";

    var next = context.bridge.evaluate();

    assert.notStrictEqual(
        next.telemetryValues.speedKmh,
        999
    );

    assert.strictEqual(
        next.mediaMetadata.title,
        "Midnight Drive"
    );
});

test("Preferences copies are isolated", function () {
    var context = createContext();

    var preferences =
        context.bridge.getPreferences();

    preferences.metadataEnabled = false;

    assert.strictEqual(
        context.bridge.getPreferences()
            .metadataEnabled,
        true
    );
});

test("Statistics record active frames", function () {
    var context = createContext();

    context.activate();

    var stats = context.bridge.getStatistics();

    assert.ok(stats.evaluations > 0);
    assert.ok(stats.activeFrames > 0);
    assert.ok(stats.mediaFrames > 0);
});

test("Statistics record fallback frames", function () {
    var context = createContext();

    context.activate();

    context.step(250, {
        warningActive: true
    });

    assert.ok(
        context.bridge.getStatistics()
            .fallbackFrames > 0
    );
});

test("Transition history records fallback", function () {
    var context = createContext();

    context.activate();

    context.step(250, {
        warningActive: true
    });

    var transitions =
        context.bridge.getTransitions();

    assert.strictEqual(
        transitions[transitions.length - 1].to,
        "display-fallback"
    );
});

test("Reset restores bridge defaults", function () {
    var context = createContext();

    context.activate();

    context.bridge.setArtworkEnabled(false);

    context.bridge.reset();

    assert.strictEqual(
        context.bridge.getStatistics()
            .activeFrames,
        0
    );

    assert.strictEqual(
        context.bridge.getPreferences()
            .artworkEnabled,
        true
    );

    assertFallback(
        context.bridge.evaluate()
    );
});

test("All bridge states remain offline", function () {
    var context = createContext();

    assertSafe(
        context.bridge.evaluate()
    );

    assertSafe(
        context.activate()
    );

    context.media.disconnect();

    assertSafe(
        context.bridge.evaluate()
    );

    assertSafe(
        context.step(250, {
            warningActive: true
        })
    );

    context.bridge.stop();

    assertSafe(
        context.bridge.evaluate()
    );
});

/* =========================================
 * FINAL SUMMARY
 * ========================================= */

console.log("");
console.log("======================================");
console.log("ID7-FullMap v0.15.4 Pipeline Tests");
console.log("======================================");
console.log("Passed: " + passed);
console.log("Failed: " + failed);
console.log("Total:  " + (passed + failed));
console.log("");
console.log("Simulation only: YES");
console.log("Live telemetry verified: NO");
console.log("Live media verified: NO");
console.log("Native output enabled: NO");
console.log("Vehicle output allowed: NO");
console.log("Factory fallback verified: NO");
console.log("======================================");

if (failed > 0) {
    process.exitCode = 1;
} else {
    console.log("");
    console.log(
        "All display pipeline regression tests passed."
    );
}
