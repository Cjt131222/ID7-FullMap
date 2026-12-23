"use strict";

/*
 * ID7-FullMap v0.9.0
 * Media and Album Artwork Foundation
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Offline simulation only.
 * No CarPlay or Bluetooth connections.
 */

var VERSION = "0.9.0";

var LIVE_MEDIA_ENABLED = false;

var MEDIA_TIMEOUT_MS = 15000;

var MAX_ARTWORK_BYTES = 2 * 1024 * 1024;

var TRACKS = [
    {
        id: "simulation-001",
        title: "Midnight Drive",
        artist: "Night Avenue",
        album: "After Dark",
        duration: 200,
        colors: ["#071c42", "#9966ff"]
    },
    {
        id: "simulation-002",
        title: "City Lights",
        artist: "Blue Horizon",
        album: "Nightfall",
        duration: 245,
        colors: ["#062f38", "#55e6d1"]
    },
    {
        id: "simulation-003",
        title: "Golden Hour",
        artist: "Pacific Coast",
        album: "Sunset Sessions",
        duration: 218,
        colors: ["#452013", "#ffb34b"]
    }
];

function finiteNumber(value) {

    return typeof value === "number" &&
        isFinite(value);
}

function copy(value) {

    return JSON.parse(
        JSON.stringify(value)
    );
}

function cleanText(value, maxLength) {

    if (typeof value !== "string") {
        return "";
    }

    return Array.from(
        value
            .replace(
                /[\x00-\x1f\x7f]/g,
                ""
            )
            .trim()
    ).slice(0, maxLength).join("");
}

function clamp(value, min, max) {

    return Math.max(
        min,
        Math.min(max, value)
    );
}

function formatTime(seconds) {

    if (
        !finiteNumber(seconds) ||
        seconds < 0
    ) {
        return "--:--";
    }

    var minutes = Math.floor(seconds / 60);

    var remainder = Math.floor(seconds % 60);

    return minutes + ":" +
        (remainder < 10 ? "0" : "") +
        remainder;
}

function defaultArtwork() {

    return {
        type: "placeholder",
        colors: [
            "#111b26",
            "#344454"
        ],
        label: "MUSIC"
    };
}

function validateArtwork(artwork) {

    if (
        !artwork ||
        typeof artwork !== "object"
    ) {
        return defaultArtwork();
    }

    if (artwork.type === "placeholder") {

        var colors = artwork.colors;

        if (
            !Array.isArray(colors) ||
            colors.length !== 2 ||
            !colors.every(function(color) {

                return typeof color === "string" &&
                    /^#[0-9a-f]{6}$/i.test(color);
            })
        ) {
            return defaultArtwork();
        }

        return {
            type: "placeholder",
            colors: colors.slice(),
            label: cleanText(
                artwork.label,
                40
            ) || "MUSIC"
        };
    }

    /*
     * Accept bounded JPEG or PNG data.
     * Header checks are preliminary only.
     * Image decoding is not implemented.
     */

    if (artwork.type === "image") {

        if (
            artwork.mime !== "image/jpeg" &&
            artwork.mime !== "image/png"
        ) {
            return defaultArtwork();
        }

        if (
            typeof artwork.data !== "string" ||
            artwork.data.length === 0 ||
            artwork.data.length >
                Math.ceil(
                    MAX_ARTWORK_BYTES / 3
                ) * 4
        ) {
            return defaultArtwork();
        }

        if (
            artwork.data.length % 4 !== 0 ||
            !/^[A-Za-z0-9+/]+={0,2}$/.test(
                artwork.data
            )
        ) {
            return defaultArtwork();
        }

        var decoded;

        try {

            decoded = Buffer.from(
                artwork.data,
                "base64"
            );

        } catch (error) {

            return defaultArtwork();
        }

        if (
            decoded.length === 0 ||
            decoded.length >
                MAX_ARTWORK_BYTES ||
            decoded.toString("base64") !==
                artwork.data
        ) {
            return defaultArtwork();
        }

        if (artwork.mime === "image/jpeg") {

            if (
                decoded.length < 4 ||
                decoded[0] !== 255 ||
                decoded[1] !== 216 ||
                decoded[2] !== 255 ||
                decoded[decoded.length - 2] !== 255 ||
                decoded[decoded.length - 1] !== 217
            ) {
                return defaultArtwork();
            }
        }

        if (artwork.mime === "image/png") {

            var signature = [
                137, 80, 78, 71,
                13, 10, 26, 10
            ];

            if (decoded.length < 24) {
                return defaultArtwork();
            }

            for (
                var i = 0;
                i < signature.length;
                i++
            ) {

                if (
                    decoded[i] !== signature[i]
                ) {
                    return defaultArtwork();
                }
            }

            if (
                decoded.toString(
                    "ascii", 12, 16
                ) !== "IHDR"
            ) {
                return defaultArtwork();
            }

            var width =
                decoded.readUInt32BE(16);

            var height =
                decoded.readUInt32BE(20);

            if (
                width < 1 ||
                height < 1 ||
                width > 2048 ||
                height > 2048
            ) {
                return defaultArtwork();
            }
        }

        return {
            type: "image",
            mime: artwork.mime,
            data: artwork.data,
            bytes: decoded.length,
            decodedVerified: false
        };
    }

    return defaultArtwork();
}

function emptyMedia() {

    return {

        trackId: null,

        title: "No media",

        artist: "",

        album: "",

        duration: null,

        position: null,

        playing: false,

        artwork: defaultArtwork(),

        source: null,

        timestamp: null,

        valid: false
    };
}

function validateMedia(input) {

    if (
        !input ||
        typeof input !== "object" ||
        Array.isArray(input)
    ) {

        return {
            valid: false,
            reason: "invalid-media"
        };
    }

    var trackId = cleanText(
        input.trackId,
        128
    );

    var title = cleanText(
        input.title,
        120
    );

    if (!trackId || !title) {

        return {
            valid: false,
            reason: "missing-track-information"
        };
    }

    if (
        !finiteNumber(input.duration) ||
        input.duration <= 0 ||
        input.duration > 86400
    ) {

        return {
            valid: false,
            reason: "invalid-duration"
        };
    }

    if (
        !finiteNumber(input.position) ||
        input.position < 0 ||
        input.position > input.duration
    ) {

        return {
            valid: false,
            reason: "invalid-position"
        };
    }

    if (
        typeof input.playing !== "boolean"
    ) {

        return {
            valid: false,
            reason: "invalid-playback-state"
        };
    }

    return {

        valid: true,

        reason: null,

        media: {

            trackId: trackId,

            title: title,

            artist: cleanText(
                input.artist, 120
            ) || "Unknown artist",

            album: cleanText(
                input.album, 120
            ) || "Unknown album",

            duration: input.duration,

            position: input.position,

            playing: input.playing,

            artwork: validateArtwork(
                input.artwork
            )
        }
    };
}

function createStore(options) {

    options = options || {};

    var clock =
        typeof options.clock === "function"
            ? options.clock
            : Date.now;

    var current = emptyMedia();

    var accepted = 0;

    var rejected = 0;

    function update(input, source, timestamp) {

        if (source !== "simulation") {

            rejected++;

            return {
                accepted: false,
                reason: "live-media-disabled"
            };
        }

        var now = clock();

        if (
            typeof timestamp === "undefined"
        ) {
            timestamp = now;
        }

        if (
            !finiteNumber(now) ||
            !finiteNumber(timestamp) ||
            timestamp < 0 ||
            timestamp > now
        ) {

            rejected++;

            return {
                accepted: false,
                reason: "invalid-timestamp"
            };
        }

        if (
            current.timestamp !== null &&
            timestamp < current.timestamp
        ) {

            rejected++;

            return {
                accepted: false,
                reason: "out-of-order"
            };
        }

        var result = validateMedia(input);

        if (!result.valid) {

            rejected++;

            current = emptyMedia();

            current.timestamp = timestamp;

            return {
                accepted: false,
                reason: result.reason
            };
        }

        current = result.media;

        current.timestamp = timestamp;

        current.source = source;

        current.valid = true;

        accepted++;

        return {
            accepted: true,
            reason: null
        };
    }

    function snapshot() {

        var now = clock();

        var age =
            current.timestamp === null
                ? null
                : now - current.timestamp;

        var stale =

            !finiteNumber(now) ||

            age === null ||

            age < 0 ||

            age >= MEDIA_TIMEOUT_MS;

        if (!current.valid || stale) {

            return {

                version: VERSION,

                valid: false,

                stale: stale,

                simulationOnly: true,

                vehicleOutputAllowed: false,

                media: emptyMedia()
            };
        }

        var media = copy(current);

        if (media.playing) {

            media.position = clamp(
                media.position + age / 1000,
                0,
                media.duration
            );
        }

        if (
            media.position >= media.duration
        ) {
            media.playing = false;
        }

        return {

            version: VERSION,

            valid: true,

            stale: false,

            simulationOnly: true,

            vehicleOutputAllowed: false,

            media: media
        };
    }

    function reset() {

        current = emptyMedia();

        accepted = 0;

        rejected = 0;
    }

    function statistics() {

        return {
            accepted: accepted,
            rejected: rejected,
            total: accepted + rejected
        };
    }

    return {

        update: update,

        snapshot: snapshot,

        reset: reset,

        statistics: statistics
    };
}

function createDisplayModel(snapshot) {

    if (
        !snapshot ||
        snapshot.valid !== true ||
        snapshot.stale !== false ||
        snapshot.simulationOnly !== true ||
        snapshot.vehicleOutputAllowed !== false ||
        !snapshot.media
    ) {

        return {

            visible: false,

            title: "No media",

            artist: "",

            album: "",

            elapsed: "--:--",

            duration: "--:--",

            progress: null,

            playing: false,

            artwork: defaultArtwork(),

            simulationOnly: true,

            vehicleOutputAllowed: false
        };
    }

    var validated = validateMedia(
        snapshot.media
    );

    if (!validated.valid) {
        return createDisplayModel(null);
    }

    var media = validated.media;

    return {

        visible: true,

        trackId: media.trackId,

        title: media.title,

        artist: media.artist,

        album: media.album,

        elapsed: formatTime(
            media.position
        ),

        duration: formatTime(
            media.duration
        ),

        progress: clamp(
            media.position / media.duration,
            0,
            1
        ),

        playing: media.playing,

        artwork: media.artwork,

        simulationOnly: true,

        vehicleOutputAllowed: false
    };
}

/*
 * Offline music simulator.
 */

function createSimulation(store) {

    store = store || createStore();

    var trackIndex = 0;

    var position = 86;

    var playing = true;

    function publish() {

        var track = TRACKS[trackIndex];

        return store.update({

            trackId: track.id,

            title: track.title,

            artist: track.artist,

            album: track.album,

            duration: track.duration,

            position: position,

            playing: playing,

            artwork: {

                type: "placeholder",

                colors: track.colors.slice(),

                label: track.album.toUpperCase()
            }

        }, "simulation");
    }

    function next() {

        trackIndex = (
            trackIndex + 1
        ) % TRACKS.length;

        position = 0;

        return publish();
    }

    function previous() {

        trackIndex = (
            trackIndex - 1 + TRACKS.length
        ) % TRACKS.length;

        position = 0;

        return publish();
    }

    function togglePlayback() {

        playing = !playing;

        return publish();
    }

    function seek(seconds) {

        if (!finiteNumber(seconds)) {

            return {
                accepted: false,
                reason: "invalid-seek"
            };
        }

        position = clamp(
            seconds,
            0,
            TRACKS[trackIndex].duration
        );

        return publish();
    }

    function step(seconds) {

        if (
            !finiteNumber(seconds) ||
            seconds < 0 ||
            seconds > 60
        ) {

            return {
                accepted: false,
                reason: "invalid-step"
            };
        }

        if (playing) {

            position += seconds;

            while (
                position >=
                TRACKS[trackIndex].duration
            ) {

                position -=
                    TRACKS[trackIndex].duration;

                trackIndex = (
                    trackIndex + 1
                ) % TRACKS.length;
            }
        }

        return publish();
    }

    publish();

    return {

        store: store,

        next: next,

        previous: previous,

        togglePlayback: togglePlayback,

        seek: seek,

        step: step,

        snapshot: store.snapshot,

        display: function() {

            return createDisplayModel(
                store.snapshot()
            );
        }
    };
}

function canConnectToMedia() {

    return LIVE_MEDIA_ENABLED;
}

function canRenderOnVehicle() {

    return false;
}

module.exports = {

    version: VERSION,

    createStore: createStore,

    createSimulation: createSimulation,

    validateMedia: validateMedia,

    validateArtwork: validateArtwork,

    defaultArtwork: defaultArtwork,

    createDisplayModel: createDisplayModel,

    formatTime: formatTime,

    canConnectToMedia: canConnectToMedia,

    canRenderOnVehicle: canRenderOnVehicle
};

/*
 * Standalone offline smoke tests.
 */

if (require.main === module) {

    var assert = require("assert");

    var time = 1000;

    var store = createStore({

        clock: function() {
            return time;
        }
    });

    assert.strictEqual(
        store.snapshot().valid,
        false
    );

    var simulation =
        createSimulation(store);

    var display = simulation.display();

    assert.strictEqual(
        display.title,
        "Midnight Drive"
    );

    assert.strictEqual(
        display.artist,
        "Night Avenue"
    );

    assert.strictEqual(
        display.album,
        "After Dark"
    );

    assert.strictEqual(
        display.elapsed,
        "1:26"
    );

    assert.strictEqual(
        display.duration,
        "3:20"
    );

    assert.strictEqual(
        display.progress,
        86 / 200
    );

    assert.strictEqual(
        display.artwork.type,
        "placeholder"
    );

    simulation.next();

    assert.strictEqual(
        simulation.display().title,
        "City Lights"
    );

    assert.strictEqual(
        simulation.display().elapsed,
        "0:00"
    );

    simulation.previous();

    assert.strictEqual(
        simulation.display().title,
        "Midnight Drive"
    );

    simulation.togglePlayback();

    assert.strictEqual(
        simulation.display().playing,
        false
    );

    simulation.step(10);

    assert.strictEqual(
        simulation.display().elapsed,
        "0:00"
    );

    simulation.togglePlayback();

    simulation.step(10);

    assert.strictEqual(
        simulation.display().elapsed,
        "0:10"
    );

    simulation.seek(199);

    simulation.step(2);

    assert.strictEqual(
        simulation.display().title,
        "City Lights"
    );

    assert.strictEqual(
        simulation.display().elapsed,
        "0:01"
    );

    assert.strictEqual(
        validateArtwork({

            type: "image",

            mime: "image/svg+xml",

            data: "invalid"

        }).type,

        "placeholder"
    );

    assert.strictEqual(
        validateArtwork({

            type: "image",

            mime: "image/png",

            data: "AAAA"

        }).type,

        "placeholder"
    );

    assert.strictEqual(
        store.update(
            {},
            "carplay"
        ).accepted,
        false
    );

    assert.strictEqual(
        store.update(
            {},
            "bluetooth"
        ).accepted,
        false
    );

    assert.strictEqual(
        store.update(
            {},
            "simulation",
            999
        ).accepted,
        false
    );

    time += 16000;

    assert.strictEqual(
        store.snapshot().stale,
        true
    );

    assert.strictEqual(
        simulation.display().visible,
        false
    );

    simulation.step(0);

    assert.strictEqual(
        simulation.display().visible,
        true
    );

    assert.strictEqual(
        canConnectToMedia(),
        false
    );

    assert.strictEqual(
        canRenderOnVehicle(),
        false
    );

    console.log("");
    console.log("ID7-FullMap v" + VERSION);
    console.log("Media and Album Artwork Foundation");
    console.log("--------------------------------");

    console.log("PASS: Media metadata");
    console.log("PASS: Playback progress");
    console.log("PASS: Track switching");
    console.log("PASS: Play and pause");
    console.log("PASS: Automatic track advancement");
    console.log("PASS: Artwork validation");
    console.log("PASS: Placeholder artwork");
    console.log("PASS: Stale media detection");
    console.log("PASS: Live media restrictions");

    console.log("Live media connection: DISABLED");
    console.log("Vehicle rendering: DISABLED");
    console.log("RESULT: PASS");
}
