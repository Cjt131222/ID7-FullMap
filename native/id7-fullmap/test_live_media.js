"use strict";

/*
 * ID7-FullMap v0.15.2
 * Live Media Regression Tests
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Offline testing only.
 * No vehicle connections or native output.
 */

var assert = require("assert");

var mapping = require("./live_media_mapping");
var sessionModule = require("./live_media_session");
var mediaAdapter = require("./media_adapter");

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

        console.error(
            error.stack || error.message
        );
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

function createFrame(clock, overrides) {
    var frame = mapping.createTestFrame(
        clock.now()
    );

    overrides = overrides || {};

    Object.keys(overrides).forEach(
        function (key) {
            frame.values[key] = overrides[key];
        }
    );

    return frame;
}

function createSession() {
    var clock = createClock();

    var session = sessionModule.createSession({
        clock: clock.now
    });

    assert.strictEqual(
        session.start(),
        true
    );

    assert.strictEqual(
        session.connect(),
        true
    );

    return {
        clock: clock,
        session: session,

        ingest: function (overrides) {
            return session.ingest(
                createFrame(
                    clock,
                    overrides
                )
            );
        },

        advance: function (milliseconds) {
            return clock.advance(
                milliseconds
            );
        }
    };
}

function assertSafe(result) {
    assert.strictEqual(
        result.simulationOnly,
        true
    );

    assert.strictEqual(
        result.liveMediaVerified,
        false
    );

    assert.strictEqual(
        result.nativeOutputEnabled,
        false
    );

    assert.strictEqual(
        result.vehicleOutputAllowed,
        false
    );

    if (
        Object.prototype.hasOwnProperty.call(
            result,
            "playbackCommandsEnabled"
        )
    ) {
        assert.strictEqual(
            result.playbackCommandsEnabled,
            false
        );
    }
}

/*
 * Small PNG image fixture.
 * Artwork acceptance is determined by
 * the existing media adapter.
 */

var PNG_ARTWORK = {
    type: "image",

    mimeType: "image/png",

    data:
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB" +
        "CAQAAAC1HAwCAAAAC0lEQVR42mP8/x8A" +
        "AwMCAO+jRZkAAAAASUVORK5CYII="
};

/*
 * Minimal JPEG signature fixture.
 * Used for format validation only.
 * Not a complete decodable JPEG image.
 */

var JPEG_SIGNATURE = {
    type: "image",

    mimeType: "image/jpeg",

    data: "/9j/4AAQSkZJRgABAQAAAQABAAD/2Q=="
};

console.log("");
console.log("ID7-FullMap v0.15.2");
console.log("Live Media Regression Tests");
console.log("");

/* =========================================
 * VERSION AND SAFETY
 * ========================================= */

test("Mapping version", function () {
    assert.strictEqual(
        mapping.version,
        "0.15.2"
    );
});

test("Session version", function () {
    assert.strictEqual(
        sessionModule.version,
        "0.15.2"
    );
});

test("Mapping configuration is offline", function () {
    var config = mapping.getConfiguration();

    assertSafe(config);

    assert.strictEqual(
        config.liveMediaEnabled,
        false
    );

    assert.strictEqual(
        config.mappingVerified,
        false
    );

    assert.strictEqual(
        config.readOnly,
        true
    );
});

test("Session configuration is offline", function () {
    var config =
        sessionModule.getConfiguration();

    assertSafe(config);

    assert.strictEqual(
        config.mediaTimeoutMs,
        15000
    );

    assert.strictEqual(
        config.factoryFallbackVerified,
        false
    );
});

test("Live media connections disabled", function () {
    assert.strictEqual(
        mapping.canConnectToMedia(),
        false
    );

    assert.strictEqual(
        sessionModule.canConnectToMedia(),
        false
    );
});

test("Playback commands disabled", function () {
    assert.strictEqual(
        mapping.canControlPlayback(),
        false
    );

    assert.strictEqual(
        sessionModule.canControlPlayback(),
        false
    );
});

test("Vehicle rendering disabled", function () {
    assert.strictEqual(
        mapping.canRenderOnVehicle(),
        false
    );

    assert.strictEqual(
        sessionModule.canRenderOnVehicle(),
        false
    );
});

test("Configuration copies are isolated", function () {
    var config = mapping.getConfiguration();

    config.vehicleOutputAllowed = true;

    assert.strictEqual(
        mapping.getConfiguration()
            .vehicleOutputAllowed,
        false
    );
});

/* =========================================
 * MEDIA NORMALIZATION
 * ========================================= */

test("Seconds convert to milliseconds", function () {
    assert.strictEqual(
        mapping.normalizeTime(200, "seconds"),
        200000
    );

    assert.strictEqual(
        mapping.normalizeTime(86, "seconds"),
        86000
    );
});

test("Milliseconds remain milliseconds", function () {
    assert.strictEqual(
        mapping.normalizeTime(
            200000,
            "milliseconds"
        ),
        200000
    );
});

test("Fractional seconds are supported", function () {
    assert.strictEqual(
        mapping.normalizeTime(
            1.25,
            "seconds"
        ),
        1250
    );
});

test("Invalid time units rejected", function () {
    assert.strictEqual(
        mapping.normalizeTime(200, "minutes"),
        null
    );

    assert.strictEqual(
        mapping.normalizeTime(200),
        null
    );
});

test("Invalid playback times rejected", function () {
    assert.strictEqual(
        mapping.normalizeTime(-1, "seconds"),
        null
    );

    assert.strictEqual(
        mapping.normalizeTime(
            Infinity,
            "seconds"
        ),
        null
    );

    assert.strictEqual(
        mapping.normalizeTime(
            "200",
            "seconds"
        ),
        null
    );
});

test("Playback states normalized", function () {
    assert.strictEqual(
        mapping.normalizePlayback("playing"),
        true
    );

    assert.strictEqual(
        mapping.normalizePlayback("paused"),
        false
    );

    assert.strictEqual(
        mapping.normalizePlayback("stopped"),
        false
    );

    assert.strictEqual(
        mapping.normalizePlayback(true),
        true
    );

    assert.strictEqual(
        mapping.normalizePlayback(false),
        false
    );
});

test("Unknown playback states rejected", function () {
    assert.strictEqual(
        mapping.normalizePlayback(1),
        null
    );

    assert.strictEqual(
        mapping.normalizePlayback("unknown"),
        null
    );
});

test("Media providers normalized", function () {
    var providers = mapping.getProviders();

    assert.strictEqual(
        providers.length,
        7
    );

    providers.forEach(function (provider) {
        assert.strictEqual(
            mapping.normalizeProvider(provider),
            provider
        );
    });

    assert.strictEqual(
        mapping.normalizeProvider(" CARPLAY "),
        "carplay"
    );
});

test("Unknown provider uses fallback", function () {
    assert.strictEqual(
        mapping.normalizeProvider("unsupported"),
        "unknown"
    );

    assert.strictEqual(
        mapping.normalizeProvider(null),
        "unknown"
    );
});

test("Metadata text cleaned", function () {
    assert.strictEqual(
        mapping.cleanText(
            "  Midnight\u0000  Drive  ",
            160
        ),
        "Midnight Drive"
    );

    assert.strictEqual(
        mapping.cleanText("abcdef", 3),
        "abc"
    );
});

test("Complete fixture normalized", function () {
    var clock = createClock();

    var result = mapping.mapFrame(
        createFrame(clock),
        clock.now()
    );

    assert.strictEqual(result.valid, true);

    assert.strictEqual(
        result.frame.values.title,
        "Midnight Drive"
    );

    assert.strictEqual(
        result.frame.values.artist,
        "Night Avenue"
    );

    assert.strictEqual(
        result.frame.values.album,
        "After Dark"
    );

    assert.strictEqual(
        result.frame.values.durationMs,
        200000
    );

    assert.strictEqual(
        result.frame.values.positionMs,
        86000
    );

    assert.strictEqual(
        result.frame.values.playing,
        true
    );

    assert.strictEqual(
        result.provider,
        "carplay"
    );

    assertSafe(result);
});

test("Missing track ID rejected", function () {
    var clock = createClock();

    var result = mapping.mapFrame(
        createFrame(clock, {
            trackId: ""
        }),
        clock.now()
    );

    assert.strictEqual(result.valid, false);
});

test("Missing title rejected", function () {
    var clock = createClock();

    var result = mapping.mapFrame(
        createFrame(clock, {
            title: ""
        }),
        clock.now()
    );

    assert.strictEqual(result.valid, false);
});

test("Zero duration rejected", function () {
    var clock = createClock();

    var result = mapping.mapFrame(
        createFrame(clock, {
            duration: 0,
            position: 0
        }),
        clock.now()
    );

    assert.strictEqual(result.valid, false);
});

test("Position beyond duration rejected", function () {
    var clock = createClock();

    var result = mapping.mapFrame(
        createFrame(clock, {
            duration: 200,
            position: 201
        }),
        clock.now()
    );

    assert.strictEqual(result.valid, false);
});

test("Captured source provenance retained", function () {
    var clock = createClock();

    var frame = createFrame(clock);

    frame.source = "captured-hmi-media-state";

    var result = mapping.mapFrame(
        frame,
        clock.now()
    );

    assert.strictEqual(result.valid, true);

    assert.strictEqual(
        result.captureSource,
        "captured-hmi-media-state"
    );

    assert.strictEqual(
        result.frame.source,
        "offline-fixture"
    );

    assert.strictEqual(
        result.mappingVerified,
        false
    );
});

test("Unsupported capture source rejected", function () {
    var clock = createClock();

    var frame = createFrame(clock);

    frame.source = "live-vehicle";

    assert.strictEqual(
        mapping.mapFrame(
            frame,
            clock.now()
        ).valid,
        false
    );
});

/* =========================================
 * ARTWORK VALIDATION
 * ========================================= */

test("Missing artwork uses adapter fallback", function () {
    assert.deepStrictEqual(
        mapping.normalizeArtwork(null),
        mediaAdapter.normalizeArtwork(null)
    );
});

test("PNG artwork follows adapter validation", function () {
    var expected =
        mediaAdapter.normalizeArtwork(
            clone(PNG_ARTWORK)
        );

    var actual =
        mapping.normalizeArtwork(
            clone(PNG_ARTWORK)
        );

    assert.deepStrictEqual(actual, expected);
});

test("JPEG signature follows adapter validation", function () {
    var expected =
        mediaAdapter.normalizeArtwork(
            clone(JPEG_SIGNATURE)
        );

    var actual =
        mapping.normalizeArtwork(
            clone(JPEG_SIGNATURE)
        );

    assert.deepStrictEqual(actual, expected);
});

test("Invalid artwork uses placeholder", function () {
    var actual = mapping.normalizeArtwork({
        type: "image",
        mimeType: "image/png",
        data: "invalid-image-data"
    });

    assert.deepStrictEqual(
        actual,
        mediaAdapter.normalizeArtwork(null)
    );
});

test("Unsupported artwork format rejected", function () {
    var actual = mapping.normalizeArtwork({
        type: "image",
        mimeType: "image/svg+xml",
        data: "PHN2Zz48L3N2Zz4="
    });

    assert.deepStrictEqual(
        actual,
        mediaAdapter.normalizeArtwork(null)
    );
});

test("Artwork URLs are not loaded", function () {
    var actual = mapping.normalizeArtwork({
        type: "url",
        url: "https://example.invalid/image.png"
    });

    assert.deepStrictEqual(
        actual,
        mediaAdapter.normalizeArtwork(null)
    );
});

test("Oversized artwork uses fallback", function () {
    var actual = mapping.normalizeArtwork({
        type: "image",
        mimeType: "image/png",
        data: new Array(3000001).join("A")
    });

    assert.deepStrictEqual(
        actual,
        mediaAdapter.normalizeArtwork(null)
    );
});

/* =========================================
 * FRAME SAFETY AND FRESHNESS
 * ========================================= */

test("Unsafe vehicle output rejected", function () {
    var clock = createClock();

    var frame = createFrame(clock);

    frame.vehicleOutputAllowed = true;

    assert.strictEqual(
        mapping.mapFrame(
            frame,
            clock.now()
        ).valid,
        false
    );
});

test("Non-simulation frame rejected", function () {
    var clock = createClock();

    var frame = createFrame(clock);

    frame.simulationOnly = false;

    assert.strictEqual(
        mapping.mapFrame(
            frame,
            clock.now()
        ).valid,
        false
    );
});

test("Unsafe live flags rejected", function () {
    var clock = createClock();

    [
        "liveMediaEnabled",
        "liveMediaVerified",
        "nativeOutputEnabled",
        "playbackCommandsEnabled"
    ].forEach(function (flag) {
        var frame = createFrame(clock);

        frame[flag] = true;

        assert.strictEqual(
            mapping.mapFrame(
                frame,
                clock.now()
            ).valid,
            false
        );
    });
});

test("Future timestamp rejected", function () {
    var clock = createClock();

    var frame = createFrame(clock);

    frame.timestamp++;

    assert.strictEqual(
        mapping.mapFrame(
            frame,
            clock.now()
        ).valid,
        false
    );
});

test("Frame valid before timeout boundary", function () {
    var clock = createClock();

    var frame = createFrame(clock);

    clock.advance(14999);

    assert.strictEqual(
        mapping.mapFrame(
            frame,
            clock.now()
        ).valid,
        true
    );
});

test("Frame rejected at timeout boundary", function () {
    var clock = createClock();

    var frame = createFrame(clock);

    clock.advance(15000);

    assert.strictEqual(
        mapping.mapFrame(
            frame,
            clock.now()
        ).valid,
        false
    );
});

test("Invalid clock rejected", function () {
    var clock = createClock();

    assert.strictEqual(
        mapping.mapFrame(
            createFrame(clock),
            NaN
        ).valid,
        false
    );
});

test("Mapping does not mutate input", function () {
    var clock = createClock();

    var frame = createFrame(clock);

    var original = clone(frame);

    mapping.mapFrame(
        frame,
        clock.now()
    );

    assert.deepStrictEqual(
        frame,
        original
    );
});

/* =========================================
 * MAPPER STATE
 * ========================================= */

test("Mapper accepts first media frame", function () {
    var clock = createClock();

    var mapper = mapping.createMapper({
        clock: clock.now
    });

    var result = mapper.ingest(
        createFrame(clock)
    );

    assert.strictEqual(result.valid, true);

    assert.strictEqual(
        result.trackChanged,
        true
    );

    assert.strictEqual(
        mapper.getStatus().mediaAvailable,
        true
    );
});

test("Mapper rejects duplicate timestamps", function () {
    var clock = createClock();

    var mapper = mapping.createMapper({
        clock: clock.now
    });

    var frame = createFrame(clock);

    assert.strictEqual(
        mapper.ingest(frame).valid,
        true
    );

    assert.strictEqual(
        mapper.ingest(frame).valid,
        false
    );

    assert.strictEqual(
        mapper.getStatistics().outOfOrderFrames,
        1
    );
});

test("Mapper detects provider changes", function () {
    var clock = createClock();

    var mapper = mapping.createMapper({
        clock: clock.now
    });

    mapper.ingest(createFrame(clock));

    clock.advance(250);

    var result = mapper.ingest(
        createFrame(clock, {
            provider: "bluetooth"
        })
    );

    assert.strictEqual(result.valid, true);

    assert.strictEqual(
        result.providerChanged,
        true
    );

    assert.strictEqual(
        result.trackChanged,
        true
    );
});

test("Mapper expires old media", function () {
    var clock = createClock();

    var mapper = mapping.createMapper({
        clock: clock.now
    });

    mapper.ingest(createFrame(clock));

    clock.advance(15000);

    assert.strictEqual(
        mapper.getLastResult(),
        null
    );
});

test("Mapper result copies are isolated", function () {
    var clock = createClock();

    var mapper = mapping.createMapper({
        clock: clock.now
    });

    mapper.ingest(createFrame(clock));

    var result = mapper.getLastResult();

    result.frame.values.title = "Changed";

    assert.strictEqual(
        mapper.getLastResult()
            .frame.values.title,
        "Midnight Drive"
    );
});

/* =========================================
 * MEDIA SESSION LIFECYCLE
 * ========================================= */

test("New session starts stopped", function () {
    var session = sessionModule.createSession();

    assert.strictEqual(
        session.getStatus().state,
        "stopped"
    );
});

test("Session requires connection", function () {
    var clock = createClock();

    var session = sessionModule.createSession({
        clock: clock.now
    });

    session.start();

    assert.strictEqual(
        session.ingest(
            createFrame(clock)
        ).accepted,
        false
    );
});

test("Connected session waits for media", function () {
    var context = createSession();

    assert.strictEqual(
        context.session.evaluate().state,
        "waiting-for-media"
    );
});

test("Valid media activates session", function () {
    var context = createSession();

    assert.strictEqual(
        context.ingest().accepted,
        true
    );

    var result = context.session.evaluate();

    assert.strictEqual(
        result.state,
        "simulation-active"
    );

    assert.strictEqual(
        result.mediaAvailable,
        true
    );

    assert.strictEqual(
        result.metadataVisible,
        true
    );

    assertSafe(result);
});

test("Session exposes complete metadata", function () {
    var context = createSession();

    context.ingest();

    var metadata =
        context.session.evaluate().metadata;

    assert.strictEqual(
        metadata.title,
        "Midnight Drive"
    );

    assert.strictEqual(
        metadata.artist,
        "Night Avenue"
    );

    assert.strictEqual(
        metadata.album,
        "After Dark"
    );

    assert.strictEqual(
        metadata.durationMs,
        200000
    );

    assert.strictEqual(
        metadata.positionMs,
        86000
    );

    assert.strictEqual(
        metadata.progress,
        0.43
    );
});

test("Playback progress updates", function () {
    var context = createSession();

    context.ingest();

    context.advance(250);

    assert.strictEqual(
        context.ingest({
            position: 100
        }).accepted,
        true
    );

    assert.strictEqual(
        context.session.evaluate()
            .metadata.progress,
        0.5
    );
});

test("Paused playback updates", function () {
    var context = createSession();

    context.ingest();

    context.advance(250);

    assert.strictEqual(
        context.ingest({
            playbackState: "paused"
        }).accepted,
        true
    );

    assert.strictEqual(
        context.session.evaluate()
            .metadata.playing,
        false
    );
});

test("Playback can resume in captured data", function () {
    var context = createSession();

    context.ingest({
        playbackState: "paused"
    });

    context.advance(250);

    context.ingest({
        playbackState: "playing"
    });

    assert.strictEqual(
        context.session.evaluate()
            .metadata.playing,
        true
    );
});

test("Track changes update metadata", function () {
    var context = createSession();

    context.ingest();

    context.advance(250);

    var result = context.ingest({
        trackId: "simulation-track-02",
        title: "City Lights",
        artist: "Blue Horizon",
        album: "Nightfall",
        duration: 245,
        position: 0
    });

    assert.strictEqual(
        result.accepted,
        true
    );

    assert.strictEqual(
        result.trackChanged,
        true
    );

    assert.strictEqual(
        context.session.evaluate()
            .metadata.title,
        "City Lights"
    );

    assert.strictEqual(
        context.session.evaluate()
            .metadata.progress,
        0
    );
});

test("Same track update is not a track change", function () {
    var context = createSession();

    context.ingest();

    context.advance(250);

    var result = context.ingest({
        position: 87
    });

    assert.strictEqual(
        result.accepted,
        true
    );

    assert.strictEqual(
        result.trackChanged,
        false
    );
});

test("All named providers supported offline", function () {
    var context = createSession();

    mapping.getProviders().forEach(
        function (provider) {
            context.advance(250);

            var result = context.ingest({
                provider: provider
            });

            assert.strictEqual(
                result.accepted,
                true
            );

            assert.strictEqual(
                context.session.evaluate()
                    .provider,
                provider
            );
        }
    );
});

/* =========================================
 * SESSION ARTWORK AND PREFERENCES
 * ========================================= */

test("Missing artwork preserves metadata", function () {
    var context = createSession();

    context.ingest();

    var result = context.session.evaluate();

    assert.strictEqual(
        result.metadataVisible,
        true
    );

    assert.strictEqual(
        result.artworkVisible,
        false
    );

    assert.strictEqual(
        result.placeholderArtworkVisible,
        true
    );
});

test("PNG visibility follows adapter acceptance", function () {
    var context = createSession();

    var normalized =
        mapping.normalizeArtwork(
            clone(PNG_ARTWORK)
        );

    assert.strictEqual(
        context.ingest({
            artwork: clone(PNG_ARTWORK)
        }).accepted,
        true
    );

    var result = context.session.evaluate();

    assert.strictEqual(
        result.metadataVisible,
        true
    );

    assert.strictEqual(
        result.artworkVisible,
        normalized.type === "image"
    );
});

test("New track clears previous artwork", function () {
    var context = createSession();

    assert.strictEqual(
        context.ingest({
            artwork: clone(PNG_ARTWORK)
        }).accepted,
        true
    );

    context.advance(250);

    assert.strictEqual(
        context.ingest({
            trackId: "new-track",
            title: "New Song",
            position: 0,
            artwork: null
        }).accepted,
        true
    );

    var result = context.session.evaluate();

    assert.strictEqual(
        result.metadata.title,
        "New Song"
    );

    assert.strictEqual(
        result.artwork,
        null
    );

    assert.strictEqual(
        result.artworkVisible,
        false
    );

    assert.strictEqual(
        result.placeholderArtworkVisible,
        true
    );
});

test("Artwork can be disabled independently", function () {
    var context = createSession();

    context.ingest();

    context.session.setArtworkEnabled(false);

    var result = context.session.evaluate();

    assert.strictEqual(
        result.metadataVisible,
        true
    );

    assert.strictEqual(
        result.artworkVisible,
        false
    );

    assert.strictEqual(
        result.placeholderArtworkVisible,
        false
    );
});

test("Metadata preference hides media display", function () {
    var context = createSession();

    context.ingest();

    context.session.setMetadataEnabled(false);

    var result = context.session.evaluate();

    assert.strictEqual(
        result.mediaAvailable,
        true
    );

    assert.strictEqual(
        result.metadataVisible,
        false
    );

    assert.strictEqual(
        result.metadata,
        null
    );

    assert.strictEqual(
        result.artworkVisible,
        false
    );
});

test("Metadata can be restored", function () {
    var context = createSession();

    context.ingest();

    context.session.setMetadataEnabled(false);

    context.session.setMetadataEnabled(true);

    assert.strictEqual(
        context.session.evaluate()
            .metadataVisible,
        true
    );
});

test("Artwork preference can be restored", function () {
    var context = createSession();

    context.ingest();

    context.session.setArtworkEnabled(false);

    context.session.setArtworkEnabled(true);

    assert.strictEqual(
        context.session.evaluate()
            .placeholderArtworkVisible,
        true
    );
});

/* =========================================
 * EXPIRATION AND DISCONNECTION
 * ========================================= */

test("Media remains fresh at 14999 ms", function () {
    var context = createSession();

    context.ingest();

    context.advance(14999);

    assert.strictEqual(
        context.session.evaluate()
            .mediaAvailable,
        true
    );
});

test("Media expires at 15000 ms", function () {
    var context = createSession();

    context.ingest();

    context.advance(15000);

    var result = context.session.evaluate();

    assert.strictEqual(
        result.state,
        "media-expired"
    );

    assert.strictEqual(
        result.mediaAvailable,
        false
    );

    assert.strictEqual(
        result.metadata,
        null
    );

    assert.strictEqual(
        result.artwork,
        null
    );

    assert.strictEqual(
        result.mediaFallbackRequired,
        true
    );

    assert.strictEqual(
        result.vehicleFallbackRequested,
        false
    );
});

test("Fresh frame restores expired media", function () {
    var context = createSession();

    context.ingest();

    context.advance(15000);

    context.session.evaluate();

    assert.strictEqual(
        context.ingest().accepted,
        true
    );

    assert.strictEqual(
        context.session.evaluate()
            .mediaAvailable,
        true
    );
});

test("Disconnect clears media immediately", function () {
    var context = createSession();

    context.ingest();

    context.session.disconnect();

    var result = context.session.evaluate();

    assert.strictEqual(
        result.state,
        "disconnected"
    );

    assert.strictEqual(
        result.metadataVisible,
        false
    );

    assert.strictEqual(
        result.artworkVisible,
        false
    );

    assert.strictEqual(
        result.vehicleFallbackRequested,
        false
    );
});

test("Disconnected session rejects frames", function () {
    var context = createSession();

    context.session.disconnect();

    assert.strictEqual(
        context.ingest().accepted,
        false
    );
});

test("Reconnect requires fresh media", function () {
    var context = createSession();

    context.ingest();

    context.session.disconnect();

    context.session.connect();

    assert.strictEqual(
        context.session.evaluate()
            .mediaAvailable,
        false
    );

    context.advance(250);

    assert.strictEqual(
        context.ingest().accepted,
        true
    );

    assert.strictEqual(
        context.session.evaluate()
            .mediaAvailable,
        true
    );
});

test("Reconnect rejects previously accepted frame", function () {
    var context = createSession();

    var frame = createFrame(context.clock);

    context.session.ingest(frame);

    context.session.disconnect();

    context.session.connect();

    assert.strictEqual(
        context.session.ingest(frame).accepted,
        false
    );
});

/* =========================================
 * FAULT HANDLING
 * ========================================= */

test("Duplicate session frame rejected", function () {
    var context = createSession();

    var frame = createFrame(context.clock);

    assert.strictEqual(
        context.session.ingest(frame).accepted,
        true
    );

    assert.strictEqual(
        context.session.ingest(frame).accepted,
        false
    );

    assert.strictEqual(
        context.session.evaluate()
            .mediaAvailable,
        true
    );
});

test("Out-of-order session frame rejected", function () {
    var context = createSession();

    context.ingest();

    var frame = createFrame(context.clock);

    frame.timestamp--;

    assert.strictEqual(
        context.session.ingest(frame).accepted,
        false
    );
});

test("Invalid media triggers isolated fallback", function () {
    var context = createSession();

    context.ingest();

    context.advance(250);

    assert.strictEqual(
        context.ingest({
            playbackState: 99
        }).accepted,
        false
    );

    var result = context.session.evaluate();

    assert.strictEqual(
        result.state,
        "media-fallback"
    );

    assert.strictEqual(
        result.mediaAvailable,
        false
    );

    assert.strictEqual(
        result.vehicleFallbackRequested,
        false
    );

    assertSafe(result);
});

test("Fresh media recovers after invalid frame", function () {
    var context = createSession();

    context.ingest();

    context.advance(250);

    context.ingest({
        duration: -1
    });

    context.advance(250);

    assert.strictEqual(
        context.ingest().accepted,
        true
    );

    assert.strictEqual(
        context.session.evaluate()
            .mediaAvailable,
        true
    );
});

test("Clock regression clears media", function () {
    var context = createSession();

    context.ingest();

    context.clock.set(
        context.clock.now() - 1
    );

    var result = context.session.evaluate();

    assert.strictEqual(
        result.state,
        "media-fallback"
    );

    assert.strictEqual(
        result.mediaAvailable,
        false
    );
});

test("Disabled session clears media", function () {
    var context = createSession();

    context.ingest();

    context.session.setEnabled(false);

    var result = context.session.evaluate();

    assert.strictEqual(
        result.state,
        "disabled"
    );

    assert.strictEqual(
        result.mediaAvailable,
        false
    );

    assert.strictEqual(
        context.ingest().accepted,
        false
    );
});

test("Re-enabled session requires reconnect", function () {
    var context = createSession();

    context.ingest();

    context.session.setEnabled(false);

    context.session.setEnabled(true);

    assert.strictEqual(
        context.session.evaluate().connected,
        false
    );

    context.session.connect();

    context.advance(250);

    assert.strictEqual(
        context.ingest().accepted,
        true
    );
});

test("Stopped session clears media", function () {
    var context = createSession();

    context.ingest();

    context.session.stop();

    var result = context.session.evaluate();

    assert.strictEqual(
        result.state,
        "stopped"
    );

    assert.strictEqual(
        result.mediaAvailable,
        false
    );

    assert.strictEqual(
        result.metadata,
        null
    );
});

/* =========================================
 * STATISTICS AND STATE ISOLATION
 * ========================================= */

test("Session statistics track accepted frames", function () {
    var context = createSession();

    context.ingest();

    context.advance(250);

    context.ingest({
        position: 87
    });

    var stats =
        context.session.getStatistics();

    assert.strictEqual(
        stats.receivedFrames,
        2
    );

    assert.strictEqual(
        stats.acceptedFrames,
        2
    );

    assert.strictEqual(
        stats.trackChanges,
        1
    );
});

test("Expiration counted once", function () {
    var context = createSession();

    context.ingest();

    context.advance(15000);

    context.session.evaluate();

    context.session.evaluate();

    assert.strictEqual(
        context.session.getStatistics()
            .expirations,
        1
    );
});

test("Transition history is available", function () {
    var context = createSession();

    context.ingest();

    context.session.disconnect();

    var transitions =
        context.session.getTransitions();

    assert.ok(transitions.length >= 3);

    assert.strictEqual(
        transitions[
            transitions.length - 1
        ].to,
        "disconnected"
    );
});

test("Session output copies are isolated", function () {
    var context = createSession();

    context.ingest();

    var result = context.session.evaluate();

    result.metadata.title = "Modified";

    assert.strictEqual(
        context.session.evaluate()
            .metadata.title,
        "Midnight Drive"
    );
});

test("Preferences copies are isolated", function () {
    var context = createSession();

    var preferences =
        context.session.getPreferences();

    preferences.metadataEnabled = false;

    assert.strictEqual(
        context.session.getPreferences()
            .metadataEnabled,
        true
    );
});

test("Statistics copies are isolated", function () {
    var context = createSession();

    context.ingest();

    var stats =
        context.session.getStatistics();

    stats.acceptedFrames = 999;

    assert.strictEqual(
        context.session.getStatistics()
            .acceptedFrames,
        1
    );
});

test("Reset restores default state", function () {
    var context = createSession();

    context.ingest();

    context.session.setArtworkEnabled(false);

    context.session.reset();

    var result = context.session.evaluate();

    assert.strictEqual(
        result.state,
        "stopped"
    );

    assert.strictEqual(
        result.mediaAvailable,
        false
    );

    assert.strictEqual(
        result.preferences.artworkEnabled,
        true
    );

    assert.strictEqual(
        context.session.getStatistics()
            .acceptedFrames,
        0
    );
});

/* =========================================
 * EXISTING ADAPTER COMPATIBILITY
 * ========================================= */

test("Mapped frame accepted by existing adapter", function () {
    var clock = createClock();

    var adapter = mediaAdapter.createAdapter({
        clock: clock.now
    });

    var mapped = mapping.mapFrame(
        createFrame(clock),
        clock.now()
    );

    assert.strictEqual(
        mapped.valid,
        true
    );

    var result = adapter.ingest(
        mapped.frame
    );

    assert.strictEqual(
        result.accepted,
        true
    );
});

test("All session output remains offline", function () {
    var context = createSession();

    assertSafe(
        context.session.evaluate()
    );

    context.ingest();

    assertSafe(
        context.session.evaluate()
    );

    context.session.disconnect();

    assertSafe(
        context.session.evaluate()
    );

    context.session.stop();

    assertSafe(
        context.session.evaluate()
    );
});

test("Session instance cannot control vehicle", function () {
    var context = createSession();

    assert.strictEqual(
        context.session.canConnectToMedia(),
        false
    );

    assert.strictEqual(
        context.session.canControlPlayback(),
        false
    );

    assert.strictEqual(
        context.session.canRenderOnVehicle(),
        false
    );
});

/* =========================================
 * FINAL SUMMARY
 * ========================================= */

console.log("");
console.log("====================================");
console.log("ID7-FullMap v0.15.2 Media Tests");
console.log("====================================");
console.log("Passed: " + passed);
console.log("Failed: " + failed);
console.log("Total:  " + (passed + failed));
console.log("");
console.log("Simulation only: YES");
console.log("Live media verified: NO");
console.log("Playback commands enabled: NO");
console.log("Native output enabled: NO");
console.log("Vehicle output allowed: NO");
console.log("Factory fallback verified: NO");
console.log("====================================");

if (failed > 0) {
    process.exitCode = 1;
} else {
    console.log("");
    console.log(
        "All offline media regression tests passed."
    );
}
