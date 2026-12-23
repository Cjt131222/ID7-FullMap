"use strict";

/*
 * ID7-FullMap v0.15.4
 * Display Pipeline Bridge
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Offline display integration foundation.
 * No vehicle communication.
 * No native graphics output.
 * Node.js 8 compatible.
 */

var signalAdapter = require("./live_signal_adapter");

var VERSION = "0.15.4";

var CONFIG = {
    telemetryTimeoutMs: 1000,
    mediaTimeoutMs: 15000,
    recoveryMs: 3000,
    width: 1920,
    height: 720,

    simulationOnly: true,
    nativeOutputEnabled: false,
    vehicleOutputAllowed: false,
    liveTelemetryVerified: false,
    liveMediaVerified: false,
    factoryFallbackVerified: false
};

var STATES = {
    STOPPED: "stopped",
    WAITING: "waiting-for-telemetry",
    ACTIVE: "simulation-active",
    FALLBACK: "display-fallback",
    DISABLED: "disabled"
};

function clone(value) {
    return JSON.parse(JSON.stringify(value));
}

function isObject(value) {
    return value !== null &&
        typeof value === "object" &&
        !Array.isArray(value);
}

function validTimestamp(value) {
    return typeof value === "number" &&
        isFinite(value) &&
        Math.floor(value) === value &&
        value >= 0 &&
        value <= 9007199254740991;
}

function isSafe(value) {
    return isObject(value) &&
        value.simulationOnly === true &&
        value.nativeOutputEnabled === false &&
        value.vehicleOutputAllowed === false &&
        value.liveTelemetryVerified !== true &&
        value.liveMediaVerified !== true &&
        value.factoryFallbackExecuted !== true;
}

function getConfiguration() {
    return clone(CONFIG);
}

function getStates() {
    return clone(STATES);
}

function createStatistics() {
    return {
        evaluations: 0,
        activeFrames: 0,
        fallbackFrames: 0,
        mediaFrames: 0,
        metadataOnlyFrames: 0,
        artworkFrames: 0,
        mediaFallbackFrames: 0,
        telemetryErrors: 0,
        mediaErrors: 0,
        clockErrors: 0,
        transitions: 0
    };
}

/* =========================================
 * TELEMETRY VALIDATION
 * ========================================= */

function validateTelemetry(result, now) {
    if (!validTimestamp(now)) {
        return {
            valid: false,
            reason: "invalid-clock"
        };
    }

    if (!isSafe(result)) {
        return {
            valid: false,
            reason: "unsafe-telemetry"
        };
    }

    if (
        !validTimestamp(result.timestamp) ||
        result.timestamp > now ||
        now - result.timestamp >=
            CONFIG.telemetryTimeoutMs
    ) {
        return {
            valid: false,
            reason: "stale-telemetry-result"
        };
    }

    if (
        result.warningActive === true ||
        (
            isObject(result.values) &&
            result.values.warningActive === true
        )
    ) {
        return {
            valid: false,
            reason: "vehicle-warning"
        };
    }

    if (
        result.state !== "simulation-active" ||
        result.running !== true ||
        result.enabled !== true ||
        result.healthy !== true ||
        result.telemetryHealthy !== true ||
        result.telemetryVisible !== true ||
        result.telemetryFallbackRequired !== false
    ) {
        return {
            valid: false,
            reason: result.reason ||
                "telemetry-unavailable"
        };
    }

    if (
        result.recoveryElapsedMs <
            CONFIG.recoveryMs ||
        result.recoveryProgress !== 1
    ) {
        return {
            valid: false,
            reason: "telemetry-recovering"
        };
    }

    if (
        !Array.isArray(result.missingRequired) ||
        result.missingRequired.length !== 0 ||
        !Array.isArray(result.staleRequired) ||
        result.staleRequired.length !== 0
    ) {
        return {
            valid: false,
            reason: "required-signals-unavailable"
        };
    }

    if (!isObject(result.values)) {
        return {
            valid: false,
            reason: "missing-telemetry-values"
        };
    }

    var values = result.values;

    if (
        values.ignitionOn !== true ||
        values.vehicleReady !== true ||
        values.warningActive !== false
    ) {
        return {
            valid: false,
            reason: "vehicle-not-ready"
        };
    }

    if (
        !validTimestamp(
            result.lastFrameTimestamp
        ) ||
        result.lastFrameTimestamp > now ||
        now - result.lastFrameTimestamp >=
            CONFIG.telemetryTimeoutMs
    ) {
        return {
            valid: false,
            reason: "stale-telemetry-frame"
        };
    }

    var required =
        signalAdapter.getRequiredSignals();

    var missing = required.filter(
        function (name) {
            return !Object.prototype
                .hasOwnProperty.call(
                    values,
                    name
                );
        }
    );

    if (missing.length > 0) {
        return {
            valid: false,
            reason: "missing-required-signals"
        };
    }

    return {
        valid: true,
        reason: null,
        values: clone(values),
        timestamp: result.lastFrameTimestamp
    };
}

/* =========================================
 * MEDIA VALIDATION
 * ========================================= */

function emptyMedia(reason) {
    return {
        available: false,
        reason: reason || null,
        provider: null,
        metadataVisible: false,
        artworkVisible: false,
        placeholderArtworkVisible: false,
        metadata: null,
        artwork: null
    };
}

function validateMedia(result, now) {
    if (!validTimestamp(now)) {
        return emptyMedia("invalid-clock");
    }

    if (!isSafe(result)) {
        return emptyMedia("unsafe-media");
    }

    if (
        !validTimestamp(result.timestamp) ||
        result.timestamp > now ||
        now - result.timestamp >=
            CONFIG.mediaTimeoutMs
    ) {
        return emptyMedia(
            "stale-media-result"
        );
    }

    if (
        result.state !== "simulation-active" ||
        result.running !== true ||
        result.enabled !== true ||
        result.connected !== true ||
        result.mediaAvailable !== true ||
        result.mediaFallbackRequired !== false
    ) {
        return emptyMedia(
            result.reason ||
            "media-unavailable"
        );
    }

    if (
        !validTimestamp(
            result.lastFrameTimestamp
        ) ||
        result.lastFrameTimestamp > now ||
        now - result.lastFrameTimestamp >=
            CONFIG.mediaTimeoutMs
    ) {
        return emptyMedia("stale-media-frame");
    }

    if (result.metadataVisible !== true) {
        var hidden = emptyMedia(
            "metadata-disabled"
        );

        hidden.available = true;

        hidden.provider = result.provider;

        return hidden;
    }

    if (!isObject(result.metadata)) {
        return emptyMedia("invalid-metadata");
    }

    var metadata = result.metadata;

    if (
        typeof metadata.trackId !== "string" ||
        !metadata.trackId ||
        typeof metadata.title !== "string" ||
        !metadata.title ||
        typeof metadata.artist !== "string" ||
        typeof metadata.album !== "string" ||
        typeof metadata.playing !== "boolean" ||
        typeof metadata.durationMs !== "number" ||
        !isFinite(metadata.durationMs) ||
        metadata.durationMs <= 0 ||
        typeof metadata.positionMs !== "number" ||
        !isFinite(metadata.positionMs) ||
        metadata.positionMs < 0 ||
        metadata.positionMs >
            metadata.durationMs
    ) {
        return emptyMedia("invalid-metadata");
    }

    var artworkVisible =
        result.artworkVisible === true &&
        isObject(result.artwork) &&
        result.artwork.type === "image";

    var normalizedMetadata = clone(metadata);

    normalizedMetadata.progress =
        metadata.positionMs /
        metadata.durationMs;

    return {
        available: true,
        reason: null,
        provider: result.provider,

        metadataVisible: true,

        artworkVisible: artworkVisible,

        placeholderArtworkVisible:
            !artworkVisible &&
            result.placeholderArtworkVisible === true,

        metadata: normalizedMetadata,

        artwork: artworkVisible
            ? clone(result.artwork)
            : null
    };
}

/* =========================================
 * DISPLAY BRIDGE
 * ========================================= */

function createBridge(options) {
    options = options || {};

    var clock =
        typeof options.clock === "function"
            ? options.clock
            : Date.now;

    var telemetrySession =
        options.telemetrySession;

    var mediaSession =
        options.mediaSession;

    if (
        !telemetrySession ||
        typeof telemetrySession.evaluate !==
            "function"
    ) {
        throw new Error(
            "Telemetry session required"
        );
    }

    if (
        !mediaSession ||
        typeof mediaSession.evaluate !==
            "function"
    ) {
        throw new Error(
            "Media session required"
        );
    }

    var running = false;
    var enabled = true;

    var currentTime = 0;
    var lastClock = null;

    var state = STATES.STOPPED;
    var reason = "bridge-stopped";

    var latestFrame = null;
    var sequence = 0;

    var statistics = createStatistics();
    var transitions = [];

    var preferences = {
        metadataEnabled: true,
        artworkEnabled: true
    };

    function transition(nextState, nextReason) {
        nextReason = nextReason || null;

        if (
            state === nextState &&
            reason === nextReason
        ) {
            return;
        }

        transitions.push({
            timestamp: currentTime,
            from: state,
            to: nextState,
            reason: nextReason
        });

        if (transitions.length > 100) {
            transitions.shift();
        }

        state = nextState;
        reason = nextReason;

        statistics.transitions++;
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
        currentTime = now;

        return now;
    }

    function createFrame(telemetry, media) {
        var active =
            running &&
            enabled &&
            state === STATES.ACTIVE &&
            telemetry !== null &&
            telemetry.valid === true;

        var metadataVisible =
            active &&
            media.available === true &&
            media.metadataVisible === true &&
            preferences.metadataEnabled === true;

        var artworkVisible =
            metadataVisible &&
            media.artworkVisible === true &&
            preferences.artworkEnabled === true;

        var placeholderVisible =
            metadataVisible &&
            !artworkVisible &&
            preferences.artworkEnabled === true &&
            media.placeholderArtworkVisible === true;

        sequence++;

        return {
            version: VERSION,

            sequence: sequence,
            timestamp: currentTime,

            state: state,
            reason: reason,

            mode: "offline-display-input",

            width: CONFIG.width,
            height: CONFIG.height,

            customDisplayAllowed: active,

            telemetryVisible: active,

            telemetryValues: active
                ? clone(telemetry.values)
                : {},

            telemetryTimestamp: active
                ? telemetry.timestamp
                : null,

            telemetryFallbackRequired:
                !active,

            mediaAvailable:
                active && media.available,

            mediaProvider:
                active && media.available
                    ? media.provider
                    : null,

            mediaReason: media.reason,

            musicMetadataVisible:
                metadataVisible,

            artworkVisible:
                artworkVisible,

            placeholderArtworkVisible:
                placeholderVisible,

            mediaMetadata: metadataVisible
                ? clone(media.metadata)
                : null,

            mediaArtwork: artworkVisible
                ? clone(media.artwork)
                : null,

            mediaFallbackRequired:
                !media.available,

            mediaVehicleFallbackRequested:
                false,

            preferences: clone(preferences),

            simulationOnly: true,

            liveTelemetryVerified: false,

            liveMediaVerified: false,

            playbackCommandsEnabled: false,

            nativeOutputEnabled: false,

            vehicleOutputAllowed: false,

            factoryFallbackRequired: true,

            factoryFallbackVerified: false,

            factoryFallbackExecuted: false
        };
    }

    function publish(frame) {
        latestFrame = clone(frame);

        if (frame.customDisplayAllowed) {
            statistics.activeFrames++;
        } else {
            statistics.fallbackFrames++;
        }

        if (frame.musicMetadataVisible) {
            statistics.mediaFrames++;

            if (!frame.artworkVisible) {
                statistics.metadataOnlyFrames++;
            }
        }

        if (frame.artworkVisible) {
            statistics.artworkFrames++;
        }

        if (frame.mediaFallbackRequired) {
            statistics.mediaFallbackFrames++;
        }

        return clone(frame);
    }

    function fallback(nextState, nextReason) {
        transition(
            nextState,
            nextReason
        );

        return publish(
            createFrame(
                null,
                emptyMedia(
                    "display-unavailable"
                )
            )
        );
    }

    function start() {
        if (running) {
            return false;
        }

        lastClock = null;
        latestFrame = null;

        if (readClock() === null) {
            return false;
        }

        running = true;
        enabled = true;

        transition(
            STATES.WAITING,
            "waiting-for-telemetry"
        );

        return true;
    }

    function stop() {
        running = false;

        fallback(
            STATES.STOPPED,
            "bridge-stopped"
        );

        return true;
    }

    function evaluate() {
        statistics.evaluations++;

        if (!running) {
            return fallback(
                STATES.STOPPED,
                "bridge-stopped"
            );
        }

        if (!enabled) {
            return fallback(
                STATES.DISABLED,
                "bridge-disabled"
            );
        }

        if (readClock() === null) {
            return fallback(
                STATES.FALLBACK,
                "invalid-clock"
            );
        }

        var telemetry;
        var telemetryResult;

        /*
         * Telemetry is authoritative.
         * Invalid telemetry prevents display
         * input from being published.
         */

        try {
            telemetryResult =
                telemetrySession.evaluate();

            if (readClock() === null) {
                return fallback(
                    STATES.FALLBACK,
                    "invalid-clock"
                );
            }

            telemetry = validateTelemetry(
                telemetryResult,
                currentTime
            );
        } catch (error) {
            statistics.telemetryErrors++;

            return fallback(
                STATES.FALLBACK,
                "telemetry-exception"
            );
        }

        if (telemetry.valid !== true) {
            return fallback(
                STATES.FALLBACK,
                telemetry.reason
            );
        }

        /*
         * Media is independent.
         * Media errors must not invalidate
         * otherwise healthy telemetry.
         */

        var media;
        var mediaResult;

        try {
            mediaResult =
                mediaSession.evaluate();

            if (readClock() === null) {
                return fallback(
                    STATES.FALLBACK,
                    "invalid-clock"
                );
            }

            media = validateMedia(
                mediaResult,
                currentTime
            );
        } catch (error) {
            statistics.mediaErrors++;

            media = emptyMedia(
                "media-exception"
            );
        }

        /*
         * Recheck freshness after media
         * processing before publishing.
         */

        if (readClock() === null) {
            return fallback(
                STATES.FALLBACK,
                "invalid-clock"
            );
        }

        telemetry = validateTelemetry(
            telemetryResult,
            currentTime
        );

        if (telemetry.valid !== true) {
            return fallback(
                STATES.FALLBACK,
                telemetry.reason
            );
        }

        if (media.available) {
            media = validateMedia(
                mediaResult,
                currentTime
            );
        }

        transition(
            STATES.ACTIVE,
            null
        );

        return publish(
            createFrame(
                telemetry,
                media
            )
        );
    }

    function setMetadataEnabled(value) {
        preferences.metadataEnabled =
            value === true;

        latestFrame = null;

        return preferences.metadataEnabled;
    }

    function setArtworkEnabled(value) {
        preferences.artworkEnabled =
            value === true;

        latestFrame = null;

        return preferences.artworkEnabled;
    }

    function setEnabled(value) {
        enabled = value === true;

        latestFrame = null;

        if (!running) {
            transition(
                STATES.STOPPED,
                "bridge-stopped"
            );
        } else if (!enabled) {
            fallback(
                STATES.DISABLED,
                "bridge-disabled"
            );
        } else {
            transition(
                STATES.WAITING,
                "waiting-for-telemetry"
            );
        }

        return enabled;
    }

    function getLatestFrame() {
        /*
         * Reevaluate rather than returning
         * a potentially stale cached frame.
         */

        return evaluate();
    }

    function getStatus() {
        var frame = evaluate();

        return {
            version: VERSION,

            running: running,
            enabled: enabled,

            state: frame.state,
            reason: frame.reason,

            customDisplayAllowed:
                frame.customDisplayAllowed,

            telemetryVisible:
                frame.telemetryVisible,

            mediaAvailable:
                frame.mediaAvailable,

            musicMetadataVisible:
                frame.musicMetadataVisible,

            artworkVisible:
                frame.artworkVisible,

            placeholderArtworkVisible:
                frame.placeholderArtworkVisible,

            mediaProvider:
                frame.mediaProvider,

            preferences: clone(preferences),

            statistics: clone(statistics),

            simulationOnly: true,

            nativeOutputEnabled: false,

            vehicleOutputAllowed: false,

            factoryFallbackVerified: false
        };
    }

    function reset() {
        running = false;
        enabled = true;

        currentTime = 0;
        lastClock = null;

        latestFrame = null;
        sequence = 0;

        statistics = createStatistics();
        transitions = [];

        preferences = {
            metadataEnabled: true,
            artworkEnabled: true
        };

        state = STATES.STOPPED;
        reason = "bridge-reset";

        return true;
    }

    return {
        start: start,

        stop: stop,

        evaluate: evaluate,

        tick: evaluate,

        getLatestFrame: getLatestFrame,

        getStatus: getStatus,

        setMetadataEnabled:
            setMetadataEnabled,

        setArtworkEnabled:
            setArtworkEnabled,

        setEnabled: setEnabled,

        getPreferences: function () {
            return clone(preferences);
        },

        getStatistics: function () {
            return clone(statistics);
        },

        getTransitions: function () {
            return clone(transitions);
        },

        reset: reset,

        canConnectToVehicle: function () {
            return false;
        },

        canRenderOnVehicle: function () {
            return false;
        }
    };
}

module.exports = {
    version: VERSION,

    getConfiguration: getConfiguration,

    getStates: getStates,

    validateTelemetry: validateTelemetry,

    validateMedia: validateMedia,

    createBridge: createBridge,

    canConnectToVehicle: function () {
        return false;
    },

    canRenderOnVehicle: function () {
        return false;
    }
};
