"use strict";

/*
 * ID7-FullMap v0.15.2
 * Live Media Session Foundation
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Offline captured-media integration.
 * No vehicle connections.
 * No playback commands.
 * No native graphics output.
 */

var mediaMapping = require("./live_media_mapping");
var mediaAdapter = require("./media_adapter");

var VERSION = "0.15.2";

var CONFIG = {
    mediaTimeoutMs: 15000,
    simulationOnly: true,
    readOnly: true,
    mappingVerified: false,
    liveMediaEnabled: false,
    liveMediaVerified: false,
    playbackCommandsEnabled: false,
    nativeOutputEnabled: false,
    vehicleOutputAllowed: false,
    factoryFallbackVerified: false
};

var STATES = {
    STOPPED: "stopped",
    WAITING: "waiting-for-media",
    ACTIVE: "simulation-active",
    DISCONNECTED: "disconnected",
    EXPIRED: "media-expired",
    FALLBACK: "media-fallback",
    DISABLED: "disabled"
};

function clone(value) {
    return JSON.parse(JSON.stringify(value));
}

function validTimestamp(value) {
    return typeof value === "number" &&
        isFinite(value) &&
        Math.floor(value) === value &&
        value >= 0 &&
        value <= 9007199254740991;
}

function getConfiguration() {
    return clone(CONFIG);
}

function getStates() {
    return clone(STATES);
}

function createStatistics() {
    return {
        receivedFrames: 0,
        acceptedFrames: 0,
        rejectedFrames: 0,
        trackChanges: 0,
        providerChanges: 0,
        artworkUpdates: 0,
        artworkFallbacks: 0,
        expirations: 0,
        disconnections: 0,
        clockErrors: 0,
        evaluations: 0,
        transitions: 0
    };
}

function createSession(options) {
    options = options || {};

    var clock =
        typeof options.clock === "function"
            ? options.clock
            : Date.now;

    var currentTime = 0;

    function sessionClock() {
        return currentTime;
    }

    var mapper = mediaMapping.createMapper({
        clock: sessionClock
    });

    var adapter = mediaAdapter.createAdapter({
        clock: sessionClock
    });

    var running = false;
    var enabled = true;
    var connected = false;

    var preferences = {
        metadataEnabled: true,
        artworkEnabled: true
    };

    var state = STATES.STOPPED;
    var reason = "session-stopped";

    var lastClock = null;
    var lastTimestamp = null;
    var lastAcceptedTimestamp = null;

    var currentMedia = null;
    var currentProvider = null;
    var currentCaptureSource = null;

    var statistics = createStatistics();
    var transitions = [];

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

    function clearMedia() {
        currentMedia = null;
        currentProvider = null;
        currentCaptureSource = null;
        lastTimestamp = null;

        mapper.clearMedia();
        adapter.clearMedia();
    }

    function resetModules() {
        mapper.reset();
        adapter.reset();

        currentMedia = null;
        currentProvider = null;
        currentCaptureSource = null;

        lastTimestamp = null;
        lastAcceptedTimestamp = null;
    }

    function fallback(fallbackReason) {
        clearMedia();

        transition(
            STATES.FALLBACK,
            fallbackReason
        );
    }

    function rejectFrame(rejectReason) {
        statistics.rejectedFrames++;

        return {
            accepted: false,
            reason: rejectReason,
            state: state,

            simulationOnly: true,
            liveMediaVerified: false,
            playbackCommandsEnabled: false,
            nativeOutputEnabled: false,
            vehicleOutputAllowed: false
        };
    }

    function expireMedia(now) {
        if (
            currentMedia !== null &&
            lastTimestamp !== null &&
            now - lastTimestamp >=
                CONFIG.mediaTimeoutMs
        ) {
            statistics.expirations++;

            clearMedia();

            transition(
                STATES.EXPIRED,
                "media-timeout"
            );

            return true;
        }

        return false;
    }

    function start() {
        if (running) {
            return false;
        }

        resetModules();

        lastClock = null;

        running = true;
        enabled = true;
        connected = false;

        if (readClock() === null) {
            running = false;

            transition(
                STATES.STOPPED,
                "invalid-clock"
            );

            return false;
        }

        transition(
            STATES.WAITING,
            "waiting-for-connection"
        );

        return true;
    }

    function stop() {
        running = false;
        connected = false;

        clearMedia();

        transition(
            STATES.STOPPED,
            "session-stopped"
        );

        return true;
    }

    function connect() {
        if (!running || !enabled) {
            return false;
        }

        if (readClock() === null) {
            fallback("invalid-clock");

            return false;
        }

        if (connected) {
            return true;
        }

        clearMedia();

        connected = true;

        transition(
            STATES.WAITING,
            "waiting-for-media"
        );

        return true;
    }

    function disconnect(disconnectReason) {
        if (connected) {
            statistics.disconnections++;
        }

        connected = false;

        clearMedia();

        if (!running) {
            transition(
                STATES.STOPPED,
                "session-stopped"
            );
        } else if (!enabled) {
            transition(
                STATES.DISABLED,
                "session-disabled"
            );
        } else {
            transition(
                STATES.DISCONNECTED,
                typeof disconnectReason === "string"
                    ? disconnectReason.slice(0, 120)
                    : "media-disconnected"
            );
        }

        return true;
    }

    function ingest(frame) {
        statistics.receivedFrames++;

        if (!running) {
            return rejectFrame(
                "session-stopped"
            );
        }

        if (!enabled) {
            return rejectFrame(
                "session-disabled"
            );
        }

        if (!connected) {
            return rejectFrame(
                "media-disconnected"
            );
        }

        var now = readClock();

        if (now === null) {
            fallback("invalid-clock");

            return rejectFrame(
                "invalid-clock"
            );
        }

        expireMedia(now);

        /*
         * Preserve timestamp ordering across
         * expiration, fallback and reconnect.
         */

        if (
            frame &&
            validTimestamp(frame.timestamp) &&
            lastAcceptedTimestamp !== null &&
            frame.timestamp <=
                lastAcceptedTimestamp
        ) {
            return rejectFrame(
                "out-of-order-or-duplicate"
            );
        }

        var mapped = mapper.ingest(frame);

        if (mapped.valid !== true) {
            fallback(
                mapped.reason ||
                "mapping-rejected"
            );

            return rejectFrame(
                mapped.reason ||
                "mapping-rejected"
            );
        }

        var nextMedia = mapped.frame.values;

        var providerChanged =
            currentProvider !== mapped.provider;

        var trackChanged =
            currentMedia === null ||
            currentMedia.trackId !==
                nextMedia.trackId ||
            providerChanged;

        /*
         * Never retain artwork belonging to
         * a previous track or media provider.
         */

        if (trackChanged) {
            adapter.clearMedia();
        }

        var accepted;

        try {
            accepted = adapter.ingest(
                mapped.frame
            );
        } catch (error) {
            fallback("adapter-error");

            return rejectFrame(
                "adapter-error"
            );
        }

        if (
            !accepted ||
            accepted.accepted !== true
        ) {
            var adapterReason =
                accepted && accepted.reason
                    ? accepted.reason
                    : "adapter-rejected";

            fallback(adapterReason);

            return rejectFrame(
                adapterReason
            );
        }

        if (trackChanged) {
            statistics.trackChanges++;
        }

        if (providerChanged) {
            statistics.providerChanges++;
        }

        if (
            nextMedia.artwork &&
            nextMedia.artwork.type === "image"
        ) {
            statistics.artworkUpdates++;
        } else {
            statistics.artworkFallbacks++;
        }

        currentMedia = clone(nextMedia);

        currentProvider = mapped.provider;

        currentCaptureSource =
            mapped.captureSource;

        lastTimestamp =
            mapped.frame.timestamp;

        lastAcceptedTimestamp =
            mapped.frame.timestamp;

        statistics.acceptedFrames++;

        transition(
            STATES.ACTIVE,
            null
        );

        return {
            accepted: true,
            reason: null,

            state: state,

            trackChanged: trackChanged,

            providerChanged: providerChanged,

            provider: currentProvider,

            trackId: currentMedia.trackId,

            simulationOnly: true,
            mappingVerified: false,
            liveMediaVerified: false,
            playbackCommandsEnabled: false,
            nativeOutputEnabled: false,
            vehicleOutputAllowed: false
        };
    }

    function createResult() {
        var available =
            running &&
            enabled &&
            connected &&
            state === STATES.ACTIVE &&
            currentMedia !== null;

        var metadataVisible =
            available &&
            preferences.metadataEnabled;

        var artworkVisible =
            metadataVisible &&
            preferences.artworkEnabled &&
            currentMedia.artwork &&
            currentMedia.artwork.type === "image";

        artworkVisible =
            artworkVisible === true;

        var metadata = null;

        if (metadataVisible) {
            metadata = {
                trackId: currentMedia.trackId,
                title: currentMedia.title,
                artist: currentMedia.artist,
                album: currentMedia.album,

                durationMs:
                    currentMedia.durationMs,

                positionMs:
                    currentMedia.positionMs,

                playing:
                    currentMedia.playing,

                progress:
                    currentMedia.durationMs > 0
                        ? Math.min(
                            1,
                            currentMedia.positionMs /
                            currentMedia.durationMs
                        )
                        : 0
            };
        }

        var ageMs = lastTimestamp === null
            ? null
            : Math.max(
                0,
                currentTime - lastTimestamp
            );

        return {
            version: VERSION,

            timestamp: currentTime,

            state: state,
            reason: reason,

            running: running,
            enabled: enabled,
            connected: connected,

            mediaAvailable: available,

            metadataVisible:
                metadataVisible,

            artworkVisible:
                artworkVisible,

            placeholderArtworkVisible:
                metadataVisible &&
                preferences.artworkEnabled &&
                !artworkVisible,

            provider: available
                ? currentProvider
                : null,

            captureSource: available
                ? currentCaptureSource
                : null,

            metadata: metadata,

            artwork: artworkVisible
                ? clone(currentMedia.artwork)
                : null,

            ageMs: ageMs,

            lastFrameTimestamp:
                lastTimestamp,

            mediaFallbackRequired:
                !available,

            /*
             * Media failures must not request
             * a vehicle-wide graphics fallback.
             */

            vehicleFallbackRequested: false,

            preferences: clone(preferences),

            simulationOnly: true,

            readOnly: true,

            mappingVerified: false,

            liveMediaEnabled: false,

            liveMediaVerified: false,

            playbackCommandsEnabled: false,

            nativeOutputEnabled: false,

            vehicleOutputAllowed: false,

            factoryFallbackVerified: false,

            factoryFallbackExecuted: false
        };
    }

    function evaluate() {
        statistics.evaluations++;

        if (!running) {
            transition(
                STATES.STOPPED,
                "session-stopped"
            );

            return createResult();
        }

        if (!enabled) {
            transition(
                STATES.DISABLED,
                "session-disabled"
            );

            return createResult();
        }

        var now = readClock();

        if (now === null) {
            fallback("invalid-clock");

            return createResult();
        }

        if (!connected) {
            return createResult();
        }

        expireMedia(now);

        return createResult();
    }

    function setMetadataEnabled(value) {
        preferences.metadataEnabled =
            value === true;

        return preferences.metadataEnabled;
    }

    function setArtworkEnabled(value) {
        preferences.artworkEnabled =
            value === true;

        return preferences.artworkEnabled;
    }

    function setEnabled(value) {
        var nextEnabled = value === true;

        if (enabled === nextEnabled) {
            return enabled;
        }

        enabled = nextEnabled;

        connected = false;

        clearMedia();

        if (!running) {
            transition(
                STATES.STOPPED,
                "session-stopped"
            );
        } else if (!enabled) {
            transition(
                STATES.DISABLED,
                "session-disabled"
            );
        } else {
            transition(
                STATES.WAITING,
                "waiting-for-connection"
            );
        }

        return enabled;
    }

    function getStatus() {
        var result = evaluate();

        return {
            version: VERSION,

            running: running,
            enabled: enabled,
            connected: connected,

            state: result.state,
            reason: result.reason,

            mediaAvailable:
                result.mediaAvailable,

            metadataVisible:
                result.metadataVisible,

            artworkVisible:
                result.artworkVisible,

            provider:
                result.provider,

            lastFrameTimestamp:
                lastTimestamp,

            lastAcceptedTimestamp:
                lastAcceptedTimestamp,

            preferences:
                clone(preferences),

            statistics:
                clone(statistics),

            simulationOnly: true,

            mappingVerified: false,

            liveMediaEnabled: false,

            liveMediaVerified: false,

            playbackCommandsEnabled: false,

            nativeOutputEnabled: false,

            vehicleOutputAllowed: false
        };
    }

    function reset() {
        running = false;
        enabled = true;
        connected = false;

        resetModules();

        currentTime = 0;

        lastClock = null;

        preferences = {
            metadataEnabled: true,
            artworkEnabled: true
        };

        statistics = createStatistics();

        transitions = [];

        state = STATES.STOPPED;

        reason = "session-reset";

        return true;
    }

    return {
        start: start,

        stop: stop,

        connect: connect,

        disconnect: disconnect,

        ingest: ingest,

        evaluate: evaluate,

        tick: evaluate,

        setMetadataEnabled:
            setMetadataEnabled,

        setArtworkEnabled:
            setArtworkEnabled,

        setEnabled: setEnabled,

        getStatus: getStatus,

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

module.exports = {
    version: VERSION,

    getConfiguration: getConfiguration,

    getStates: getStates,

    createSession: createSession,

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
