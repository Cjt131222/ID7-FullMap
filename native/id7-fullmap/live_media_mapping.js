"use strict";

/*
 * ID7-FullMap v0.15.2
 * Live Media Mapping Foundation
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Offline captured-media normalization.
 * No vehicle connections.
 * No playback commands.
 * No filesystem artwork access.
 * Node.js 8 compatible syntax.
 */

var mediaAdapter = require("./media_adapter");

var VERSION = "0.15.2";

var CONFIG = {
    maxFrameAgeMs: 15000,
    maxDurationMs: 86400000,
    maxArtworkBytes: 2097152,
    maxTitleLength: 160,
    maxArtistLength: 80,
    maxAlbumLength: 80,
    maxTrackIdLength: 256,

    simulationOnly: true,
    readOnly: true,
    mappingVerified: false,
    liveMediaEnabled: false,
    liveMediaVerified: false,
    playbackCommandsEnabled: false,
    nativeOutputEnabled: false,
    vehicleOutputAllowed: false
};

var SOURCES = [
    "offline-fixture",
    "captured-hmi-media-state",
    "captured-media-player"
];

var PROVIDERS = [
    "carplay",
    "android-auto",
    "bluetooth",
    "usb",
    "internal",
    "online",
    "unknown"
];

function clone(value) {
    return JSON.parse(JSON.stringify(value));
}

function isObject(value) {
    return value !== null &&
        typeof value === "object" &&
        !Array.isArray(value);
}

function isNumber(value) {
    return typeof value === "number" &&
        isFinite(value);
}

function validTimestamp(value) {
    return isNumber(value) &&
        Math.floor(value) === value &&
        value >= 0 &&
        value <= 9007199254740991;
}

function getConfiguration() {
    return clone(CONFIG);
}

function getSources() {
    return SOURCES.slice();
}

function getProviders() {
    return PROVIDERS.slice();
}

function cleanText(value, maxLength) {
    if (typeof value !== "string") {
        return "";
    }

    return value
        .replace(/[\u0000-\u001f\u007f]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, maxLength)
        .trim();
}

function normalizeProvider(value) {
    if (typeof value !== "string") {
        return "unknown";
    }

    var normalized = value
        .trim()
        .toLowerCase();

    if (PROVIDERS.indexOf(normalized) !== -1) {
        return normalized;
    }

    return "unknown";
}

function normalizeTime(value, unit) {
    if (!isNumber(value) || value < 0) {
        return null;
    }

    var result;

    if (unit === "milliseconds") {
        result = value;
    } else if (unit === "seconds") {
        result = value * 1000;
    } else {
        return null;
    }

    if (
        !isNumber(result) ||
        result > CONFIG.maxDurationMs
    ) {
        return null;
    }

    return Math.round(result);
}

function normalizePlayback(value) {
    /*
     * Only explicit playback booleans and
     * recognized textual states are accepted.
     *
     * Numerical BMW playback states are
     * intentionally unsupported.
     */

    if (typeof value === "boolean") {
        return value;
    }

    if (typeof value !== "string") {
        return null;
    }

    var normalized = value
        .trim()
        .toLowerCase();

    if (normalized === "playing") {
        return true;
    }

    if (
        normalized === "paused" ||
        normalized === "stopped"
    ) {
        return false;
    }

    return null;
}

function normalizeArtwork(artwork) {
    /*
     * Delegate image validation to the
     * existing FullMap media adapter.
     *
     * Never open artwork paths or URLs.
     */

    if (!isObject(artwork)) {
        return mediaAdapter.normalizeArtwork(null);
    }

    if (artwork.type === "image") {
        if (typeof artwork.data !== "string") {
            return mediaAdapter.normalizeArtwork(null);
        }

        var maxEncodedLength =
            Math.ceil(CONFIG.maxArtworkBytes / 3) * 4;

        if (
            artwork.data.length >
            maxEncodedLength
        ) {
            return mediaAdapter.normalizeArtwork(null);
        }

        return mediaAdapter.normalizeArtwork({
            type: "image",
            mimeType: artwork.mimeType,
            data: artwork.data
        });
    }

    return mediaAdapter.normalizeArtwork(null);
}

function reject(reason) {
    return {
        valid: false,
        reason: reason,
        frame: null,
        provider: null,
        captureSource: null,
        mappingVerified: false,
        simulationOnly: true,
        liveMediaVerified: false,
        nativeOutputEnabled: false,
        vehicleOutputAllowed: false
    };
}

function normalizeMetadata(values) {
    if (!isObject(values)) {
        return reject("invalid-values");
    }

    var trackId = cleanText(
        values.trackId,
        CONFIG.maxTrackIdLength
    );

    var title = cleanText(
        values.title,
        CONFIG.maxTitleLength
    );

    var artist = cleanText(
        values.artist,
        CONFIG.maxArtistLength
    );

    var album = cleanText(
        values.album,
        CONFIG.maxAlbumLength
    );

    if (!trackId || !title) {
        return reject("missing-track-information");
    }

    if (
        values.timeUnit !== "milliseconds" &&
        values.timeUnit !== "seconds"
    ) {
        return reject("unsupported-time-unit");
    }

    var durationMs = normalizeTime(
        values.duration,
        values.timeUnit
    );

    var positionMs = normalizeTime(
        values.position,
        values.timeUnit
    );

    if (
        durationMs === null ||
        durationMs <= 0
    ) {
        return reject("invalid-duration");
    }

    if (
        positionMs === null ||
        positionMs > durationMs
    ) {
        return reject("invalid-position");
    }

    var playing = normalizePlayback(
        values.playbackState
    );

    if (playing === null) {
        return reject("invalid-playback-state");
    }

    var artwork = normalizeArtwork(
        values.artwork
    );

    return {
        valid: true,
        reason: null,

        provider: normalizeProvider(
            values.provider
        ),

        values: {
            trackId: trackId,
            title: title,
            artist: artist,
            album: album,
            durationMs: durationMs,
            positionMs: positionMs,
            playing: playing,
            artwork: artwork
        },

        mappingVerified: false,
        simulationOnly: true,
        liveMediaVerified: false,
        vehicleOutputAllowed: false
    };
}

function mapFrame(frame, now) {
    if (!validTimestamp(now)) {
        return reject("invalid-clock");
    }

    if (!isObject(frame)) {
        return reject("invalid-frame");
    }

    if (SOURCES.indexOf(frame.source) === -1) {
        return reject("unsupported-source");
    }

    if (
        frame.simulationOnly !== true ||
        frame.vehicleOutputAllowed !== false
    ) {
        return reject("unsafe-frame");
    }

    if (
        frame.liveMediaEnabled === true ||
        frame.liveMediaVerified === true ||
        frame.nativeOutputEnabled === true ||
        frame.playbackCommandsEnabled === true
    ) {
        return reject("unsafe-frame-flags");
    }

    if (!validTimestamp(frame.timestamp)) {
        return reject("invalid-timestamp");
    }

    if (frame.timestamp > now) {
        return reject("future-timestamp");
    }

    if (
        now - frame.timestamp >=
        CONFIG.maxFrameAgeMs
    ) {
        return reject("stale-frame");
    }

    var normalized = normalizeMetadata(
        frame.values
    );

    if (normalized.valid !== true) {
        return normalized;
    }

    /*
     * The existing adapter accepts offline
     * fixtures only. Preserve that restriction.
     *
     * Original capture provenance is retained
     * separately in the mapping result.
     */

    var outputFrame = {
        source: "offline-fixture",
        timestamp: frame.timestamp,

        values: normalized.values,

        simulationOnly: true,
        liveMediaVerified: false,
        nativeOutputEnabled: false,
        vehicleOutputAllowed: false
    };

    var validation =
        mediaAdapter.normalizeFrame(
            outputFrame,
            now
        );

    if (validation.valid !== true) {
        return reject(
            validation.reason ||
            "adapter-validation-failed"
        );
    }

    return {
        valid: true,
        reason: null,

        frame: outputFrame,

        provider: normalized.provider,

        captureSource: frame.source,

        artworkType:
            normalized.values.artwork.type,

        mappingVerified: false,
        simulationOnly: true,
        liveMediaEnabled: false,
        liveMediaVerified: false,
        playbackCommandsEnabled: false,
        nativeOutputEnabled: false,
        vehicleOutputAllowed: false
    };
}

function createStatistics() {
    return {
        receivedFrames: 0,
        acceptedFrames: 0,
        rejectedFrames: 0,
        outOfOrderFrames: 0,
        trackChanges: 0,
        providerChanges: 0,
        placeholderArtwork: 0,
        imageArtwork: 0,
        clockErrors: 0
    };
}

function createMapper(options) {
    options = options || {};

    var clock =
        typeof options.clock === "function"
            ? options.clock
            : Date.now;

    var enabled = true;

    var statistics = createStatistics();

    var lastClock = null;
    var lastTimestamp = null;
    var lastTrackId = null;
    var lastProvider = null;
    var lastError = null;
    var lastResult = null;

    function recordRejection(result) {
        statistics.rejectedFrames++;

        lastError = result.reason;

        lastResult = null;

        return clone(result);
    }

    function readClock() {
        var now;

        try {
            now = clock();
        } catch (error) {
            statistics.clockErrors++;
            return null;
        }

        if (
            !validTimestamp(now) ||
            (
                lastClock !== null &&
                now < lastClock
            )
        ) {
            statistics.clockErrors++;
            return null;
        }

        lastClock = now;

        return now;
    }

    function ingest(frame) {
        statistics.receivedFrames++;

        if (!enabled) {
            return recordRejection(
                reject("disabled")
            );
        }

        var now = readClock();

        if (now === null) {
            return recordRejection(
                reject("invalid-clock")
            );
        }

        var result = mapFrame(
            frame,
            now
        );

        if (result.valid !== true) {
            return recordRejection(result);
        }

        if (
            lastTimestamp !== null &&
            result.frame.timestamp <=
                lastTimestamp
        ) {
            statistics.outOfOrderFrames++;

            return recordRejection(
                reject(
                    "out-of-order-or-duplicate"
                )
            );
        }

        var trackId =
            result.frame.values.trackId;

        var provider = result.provider;

        var providerChanged =
            lastProvider !== provider;

        var trackChanged =
            lastTrackId !== trackId ||
            providerChanged;

        if (trackChanged) {
            statistics.trackChanges++;
        }

        if (providerChanged) {
            statistics.providerChanges++;
        }

        if (result.artworkType === "image") {
            statistics.imageArtwork++;
        } else {
            statistics.placeholderArtwork++;
        }

        statistics.acceptedFrames++;

        lastTimestamp =
            result.frame.timestamp;

        lastTrackId = trackId;
        lastProvider = provider;
        lastError = null;

        result.trackChanged = trackChanged;
        result.providerChanged = providerChanged;

        lastResult = clone(result);

        return clone(result);
    }

    function getLastResult() {
        if (
            !enabled ||
            lastResult === null
        ) {
            return null;
        }

        var now = readClock();

        if (
            now === null ||
            now - lastTimestamp >=
                CONFIG.maxFrameAgeMs
        ) {
            lastResult = null;

            return null;
        }

        return clone(lastResult);
    }

    function getStatus() {
        var current = getLastResult();

        return {
            version: VERSION,
            enabled: enabled,

            mediaAvailable:
                current !== null,

            lastTimestamp: lastTimestamp,
            lastTrackId: lastTrackId,
            lastProvider: lastProvider,
            lastError: lastError,

            statistics: clone(statistics),

            mappingVerified: false,
            simulationOnly: true,
            liveMediaEnabled: false,
            liveMediaVerified: false,
            playbackCommandsEnabled: false,
            nativeOutputEnabled: false,
            vehicleOutputAllowed: false
        };
    }

    function clearMedia() {
        /*
         * Preserve timestamp ordering until
         * an explicit session reset.
         */

        lastTrackId = null;
        lastProvider = null;
        lastResult = null;

        return true;
    }

    function setEnabled(value) {
        enabled = value === true;

        if (!enabled) {
            clearMedia();
        }

        return enabled;
    }

    function reset() {
        enabled = true;

        statistics = createStatistics();

        lastClock = null;
        lastTimestamp = null;
        lastTrackId = null;
        lastProvider = null;
        lastError = null;
        lastResult = null;

        return true;
    }

    return {
        ingest: ingest,

        getLastResult: getLastResult,

        getStatus: getStatus,

        getStatistics: function () {
            return clone(statistics);
        },

        clearMedia: clearMedia,

        setEnabled: setEnabled,

        reset: reset,

        canConnectToMedia: function () {
            return false;
        },

        canControlPlayback: function () {
            return false;
        },

        canRenderOnVehicle: function () {
            return false;
        }
    };
}

function createTestFrame(timestamp) {
    return {
        source: "offline-fixture",

        timestamp: timestamp,

        simulationOnly: true,
        mappingVerified: false,
        liveMediaVerified: false,
        nativeOutputEnabled: false,
        vehicleOutputAllowed: false,

        values: {
            provider: "carplay",

            trackId: "simulation-track-01",

            title: "Midnight Drive",

            artist: "Night Avenue",

            album: "After Dark",

            duration: 200,

            position: 86,

            timeUnit: "seconds",

            playbackState: "playing",

            artwork: null
        }
    };
}

module.exports = {
    version: VERSION,

    getConfiguration: getConfiguration,

    getSources: getSources,

    getProviders: getProviders,

    cleanText: cleanText,

    normalizeProvider: normalizeProvider,

    normalizeTime: normalizeTime,

    normalizePlayback: normalizePlayback,

    normalizeArtwork: normalizeArtwork,

    normalizeMetadata: normalizeMetadata,

    mapFrame: mapFrame,

    createMapper: createMapper,

    createTestFrame: createTestFrame,

    canConnectToMedia: function () {
        return false;
    },

    canControlPlayback: function () {
        return false;
    },

    canRenderOnVehicle: function () {
        return false;
    }
};
