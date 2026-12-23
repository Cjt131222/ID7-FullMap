"use strict";

/*
 * ID7-FullMap v0.10.0
 * Media and Artwork Adapter
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Offline fixture processing only.
 * Node.js 8 compatible syntax.
 */

var media = require("./media_signals");

var VERSION = "0.10.0";

var SOURCE = "offline-fixture";

var MAX_FRAME_AGE_MS = 15000;

var MAX_ARTWORK_BYTES = 2097152;

function isObject(value) {

    return value !== null &&
        typeof value === "object" &&
        !Array.isArray(value);
}

function isNumber(value) {

    return typeof value === "number" &&
        isFinite(value);
}

function getConfiguration() {

    return {

        version: VERSION,

        runtimeTarget: "Node.js 8.16.2",

        maxFrameAgeMs: MAX_FRAME_AGE_MS,

        maxArtworkBytes: MAX_ARTWORK_BYTES,

        simulationOnly: true,

        readOnly: true,

        liveCarPlayEnabled: false,

        liveBluetoothEnabled: false,

        playbackCommandsEnabled: false,

        vehicleOutputAllowed: false,

        liveMediaVerified: false
    };
}

function normalizeArtwork(artwork) {

    if (!isObject(artwork)) {

        return media.defaultArtwork();
    }

    if (artwork.type === "image") {

        if (typeof artwork.data !== "string") {

            return media.defaultArtwork();
        }

        if (artwork.data.length >
            Math.ceil(MAX_ARTWORK_BYTES / 3) * 4) {

            return media.defaultArtwork();
        }
    }

    return media.validateArtwork(artwork);
}

function normalizeFrame(frame, now) {

    var result = {

        valid: false,

        reason: null,

        timestamp: null,

        media: null,

        simulationOnly: true,

        vehicleOutputAllowed: false
    };

    if (!isObject(frame)) {

        result.reason = "invalid-frame";

        return result;
    }

    if (frame.source !== SOURCE) {

        result.reason = "source-blocked";

        return result;
    }

    if (!isNumber(now) || now < 0) {

        result.reason = "invalid-clock";

        return result;
    }

    if (!isNumber(frame.timestamp) ||
        frame.timestamp < 0 ||
        frame.timestamp > now) {

        result.reason = "invalid-timestamp";

        return result;
    }

    if (now - frame.timestamp >= MAX_FRAME_AGE_MS) {

        result.reason = "stale-frame";

        return result;
    }

    if (!isObject(frame.values)) {

        result.reason = "invalid-values";

        return result;
    }

    var values = frame.values;

    if (typeof values.trackId !== "string" ||
        !values.trackId.trim() ||
        typeof values.title !== "string" ||
        !values.title.trim()) {

        result.reason = "missing-track-information";

        return result;
    }

    if (!isNumber(values.durationMs) ||
        values.durationMs <= 0 ||
        values.durationMs > 86400000) {

        result.reason = "invalid-duration";

        return result;
    }

    if (!isNumber(values.positionMs) ||
        values.positionMs < 0 ||
        values.positionMs > values.durationMs) {

        result.reason = "invalid-position";

        return result;
    }

    if (typeof values.playing !== "boolean") {

        result.reason = "invalid-playback-state";

        return result;
    }

    result.media = {

        trackId: values.trackId,

        title: values.title,

        artist: values.artist,

        album: values.album,

        duration: values.durationMs / 1000,

        position: values.positionMs / 1000,

        playing: values.playing,

        artwork: normalizeArtwork(values.artwork)
    };

    result.timestamp = frame.timestamp;

    result.valid = true;

    return result;
}

function createAdapter(options) {

    options = options || {};

    var clock = typeof options.clock === "function"
        ? options.clock
        : Date.now;

    var store = media.createStore({

        clock: clock
    });

    var enabled = true;

    var lastTimestamp = null;

    var lastTrackId = null;

    var lastClock = null;

    var statistics = {

        received: 0,

        accepted: 0,

        rejected: 0,

        trackChanges: 0,

        placeholderArtwork: 0
    };

    function reject(reason) {

        statistics.rejected++;

        return {

            accepted: false,

            reason: reason,

            simulationOnly: true,

            vehicleOutputAllowed: false
        };
    }

    function ingest(frame) {

        statistics.received++;

        if (!enabled) {

            return reject("disabled");
        }

        var now = clock();

        if (!isNumber(now) || now < 0) {

            store.reset();

            return reject("invalid-clock");
        }

        if (lastClock !== null && now < lastClock) {

            store.reset();

            lastTimestamp = null;

            lastTrackId = null;

            lastClock = now;

            return reject("clock-regression");
        }

        lastClock = now;

        var normalized = normalizeFrame(frame, now);

        if (!normalized.valid) {

            return reject(normalized.reason);
        }

        if (lastTimestamp !== null &&
            normalized.timestamp < lastTimestamp) {

            return reject("out-of-order-frame");
        }

        var result = store.update(

            normalized.media,

            "simulation",

            normalized.timestamp
        );

        if (!result.accepted) {

            return reject(

                result.reason || "invalid-media"
            );
        }

        var trackChanged =

            lastTrackId !== normalized.media.trackId;

        if (trackChanged) {

            statistics.trackChanges++;
        }

        if (normalized.media.artwork.type ===
            "placeholder") {

            statistics.placeholderArtwork++;
        }

        lastTrackId = normalized.media.trackId;

        lastTimestamp = normalized.timestamp;

        statistics.accepted++;

        return {

            accepted: true,

            trackChanged: trackChanged,

            artworkType:
                normalized.media.artwork.type,

            simulationOnly: true,

            vehicleOutputAllowed: false
        };
    }

    function snapshot() {

        return store.snapshot();
    }

    function display() {

        return media.createDisplayModel(

            store.snapshot()
        );
    }

    function getStatistics() {

        return {

            received: statistics.received,

            accepted: statistics.accepted,

            rejected: statistics.rejected,

            trackChanges: statistics.trackChanges,

            placeholderArtwork:
                statistics.placeholderArtwork
        };
    }

    function getStatus() {

        var current = store.snapshot();

        return {

            version: VERSION,

            enabled: enabled,

            lastTimestamp: lastTimestamp,

            lastTrackId: lastTrackId,

            mediaAvailable:
                enabled && current.valid === true,

            simulationOnly: true,

            connectedToCarPlay: false,

            connectedToBluetooth: false,

            liveMediaVerified: false,

            playbackCommandsEnabled: false,

            vehicleOutputAllowed: false,

            statistics: getStatistics()
        };
    }

    function clearMedia() {

        store.reset();

        lastTrackId = null;
    }

    function setEnabled(value) {

        enabled = value === true;

        clearMedia();

        lastTimestamp = null;

        lastClock = null;

        return enabled;
    }

    function reset() {

        enabled = true;

        clearMedia();

        lastTimestamp = null;

        lastClock = null;

        statistics = {

            received: 0,

            accepted: 0,

            rejected: 0,

            trackChanges: 0,

            placeholderArtwork: 0
        };
    }

    return {

        ingest: ingest,

        snapshot: snapshot,

        display: display,

        clearMedia: clearMedia,

        setEnabled: setEnabled,

        getStatus: getStatus,

        getStatistics: getStatistics,

        reset: reset
    };
}

function createTestFrame(timestamp) {

    return {

        source: SOURCE,

        timestamp: timestamp,

        values: {

            trackId: "simulation-track-01",

            title: "Midnight Drive",

            artist: "Night Avenue",

            album: "After Dark",

            durationMs: 200000,

            positionMs: 86000,

            playing: true,

            artwork: media.defaultArtwork()
        }
    };
}

function canConnectToMedia() {

    return false;
}

function canControlPlayback() {

    return false;
}

function canRenderOnVehicle() {

    return false;
}

module.exports = {

    version: VERSION,

    getConfiguration: getConfiguration,

    normalizeArtwork: normalizeArtwork,

    normalizeFrame: normalizeFrame,

    createAdapter: createAdapter,

    createTestFrame: createTestFrame,

    canConnectToMedia: canConnectToMedia,

    canControlPlayback: canControlPlayback,

    canRenderOnVehicle: canRenderOnVehicle
};

/*
 * Offline self-tests.
 */

if (require.main === module) {

    var assert = require("assert");

    var now = 1000;

    var adapter = createAdapter({

        clock: function() {

            return now;
        }
    });

    console.log("");

    console.log(
        "ID7-FullMap v0.10.0 Media Adapter"
    );

    assert.strictEqual(

        adapter.display().visible,

        false
    );

    console.log("PASS: Empty media state");

    var result = adapter.ingest(

        createTestFrame(now)
    );

    assert.strictEqual(result.accepted, true);

    assert.strictEqual(result.trackChanged, true);

    var output = adapter.display();

    assert.strictEqual(

        output.title,

        "Midnight Drive"
    );

    assert.strictEqual(

        output.artist,

        "Night Avenue"
    );

    assert.strictEqual(

        output.album,

        "After Dark"
    );

    assert.strictEqual(output.visible, true);

    console.log("PASS: Music metadata");

    assert.strictEqual(output.elapsed, "1:26");

    assert.strictEqual(output.duration, "3:20");

    assert.strictEqual(output.progress, 0.43);

    console.log("PASS: Playback time conversion");

    assert.strictEqual(

        output.artwork.type,

        "placeholder"
    );

    console.log("PASS: Default album artwork");

    now += 1000;

    output = adapter.display();

    assert.strictEqual(output.elapsed, "1:27");

    console.log("PASS: Playback progress");

    var paused = createTestFrame(now);

    paused.values.positionMs = 87000;

    paused.values.playing = false;

    assert.strictEqual(

        adapter.ingest(paused).accepted,

        true
    );

    now += 2000;

    output = adapter.display();

    assert.strictEqual(output.playing, false);

    assert.strictEqual(output.elapsed, "1:27");

    console.log("PASS: Paused playback");

    var next = createTestFrame(now);

    next.values.trackId = "simulation-track-02";

    next.values.title = "City Lights";

    next.values.artist = "Blue Horizon";

    next.values.album = "Nightfall";

    next.values.durationMs = 245000;

    next.values.positionMs = 0;

    result = adapter.ingest(next);

    assert.strictEqual(result.accepted, true);

    assert.strictEqual(result.trackChanged, true);

    output = adapter.display();

    assert.strictEqual(output.title, "City Lights");

    assert.strictEqual(output.elapsed, "0:00");

    console.log("PASS: Automatic track change");

    result = adapter.ingest(next);

    assert.strictEqual(result.trackChanged, false);

    console.log("PASS: Repeated track information");

    var invalidArtwork = createTestFrame(now);

    invalidArtwork.values.artwork = {

        type: "image",

        mime: "image/png",

        data: "invalid"
    };

    assert.strictEqual(

        adapter.ingest(invalidArtwork).accepted,

        true
    );

    assert.strictEqual(

        adapter.display().artwork.type,

        "placeholder"
    );

    console.log("PASS: Invalid artwork fallback");

    var invalidDuration = createTestFrame(now);

    invalidDuration.values.durationMs = -100;

    assert.strictEqual(

        adapter.ingest(invalidDuration).accepted,

        false
    );

    console.log("PASS: Invalid duration rejection");

    var invalidPosition = createTestFrame(now);

    invalidPosition.values.positionMs = 300000;

    assert.strictEqual(

        adapter.ingest(invalidPosition).accepted,

        false
    );

    console.log("PASS: Invalid position rejection");

    var live = createTestFrame(now);

    live.source = "carplay";

    assert.strictEqual(

        adapter.ingest(live).accepted,

        false
    );

    live.source = "bluetooth";

    assert.strictEqual(

        adapter.ingest(live).accepted,

        false
    );

    console.log("PASS: Live media inputs blocked");

    assert.strictEqual(

        adapter.ingest(

            createTestFrame(now + 1000)

        ).accepted,

        false
    );

    console.log("PASS: Future timestamp rejection");

    assert.strictEqual(

        adapter.ingest(

            createTestFrame(now - 100)

        ).accepted,

        false
    );

    console.log("PASS: Out-of-order frame rejection");

    now += 16000;

    assert.strictEqual(

        adapter.display().visible,

        false
    );

    console.log("PASS: Stale media detection");

    assert.strictEqual(

        adapter.ingest(

            createTestFrame(now)

        ).accepted,

        true
    );

    assert.strictEqual(

        adapter.display().visible,

        true
    );

    console.log("PASS: Media recovery");

    adapter.clearMedia();

    assert.strictEqual(

        adapter.display().visible,

        false
    );

    console.log("PASS: Media cleared");

    adapter.setEnabled(false);

    assert.strictEqual(

        adapter.ingest(

            createTestFrame(now)

        ).accepted,

        false
    );

    adapter.setEnabled(true);

    assert.strictEqual(

        adapter.ingest(

            createTestFrame(now)

        ).accepted,

        true
    );

    console.log("PASS: Disable and recovery");

    assert.strictEqual(

        canConnectToMedia(),

        false
    );

    assert.strictEqual(

        canControlPlayback(),

        false
    );

    assert.strictEqual(

        canRenderOnVehicle(),

        false
    );

    assert.strictEqual(

        adapter.getStatus().vehicleOutputAllowed,

        false
    );

    console.log("PASS: Vehicle output restrictions");

    adapter.reset();

    assert.strictEqual(

        adapter.getStatistics().received,

        0
    );

    assert.strictEqual(

        adapter.display().visible,

        false
    );

    console.log("PASS: Adapter reset");

    console.log("");

    console.log("Live CarPlay: DISABLED");

    console.log("Live Bluetooth: DISABLED");

    console.log("Playback commands: DISABLED");

    console.log("Vehicle rendering: DISABLED");

    console.log("RESULT: PASS");
}
