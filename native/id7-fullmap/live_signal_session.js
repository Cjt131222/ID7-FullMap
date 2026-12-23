"use strict";

/*
 * ID7-FullMap v0.15.1
 * Live Signal Session - Telemetry Continuity Fix
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Internal API version: 0.15.0
 *
 * Offline telemetry session management.
 * No vehicle network connections.
 * No diagnostic requests.
 * No native graphics output.
 */

var signalAdapter = require("./live_signal_adapter");
var signalMapping = require("./live_signal_mapping");

var VERSION = "0.15.0";

var CONFIG = {
    recoveryMs: 3000,
    maxSessionGapMs: 1000,
    simulationOnly: true,
    liveTelemetryEnabled: false,
    liveTelemetryVerified: false,
    nativeOutputEnabled: false,
    vehicleOutputAllowed: false,
    factoryFallbackVerified: false
};

var STATES = {
    STOPPED: "stopped",
    INITIALIZING: "initializing",
    WAITING: "waiting-for-telemetry",
    RECOVERING: "recovering",
    ACTIVE: "simulation-active",
    FALLBACK: "telemetry-fallback",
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
        acceptedFrames: 0,
        rejectedFrames: 0,
        evaluations: 0,
        activeEvaluations: 0,
        fallbackEvaluations: 0,
        recoveryStarts: 0,
        recoveryCompletions: 0,
        warningFallbacks: 0,
        clockErrors: 0,
        sessionGaps: 0,
        continuityBreaks: 0,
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

    var adapter = signalAdapter.createAdapter({
        clock: sessionClock
    });

    var mapper = signalMapping.createMapper({
        clock: sessionClock
    });

    var running = false;
    var enabled = true;

    var state = STATES.STOPPED;
    var reason = "session-stopped";

    var lastClock = null;
    var lastEvaluation = null;
    var recoveryStarted = null;
    var lastFrameTimestamp = null;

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

    function clearTelemetry() {
        adapter.reset();
        mapper.reset();

        recoveryStarted = null;
        lastFrameTimestamp = null;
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

    function fallback(fallbackReason) {
        recoveryStarted = null;

        transition(
            STATES.FALLBACK,
            fallbackReason
        );
    }

    function createResult(snapshot) {
        var active =
            running &&
            enabled &&
            state === STATES.ACTIVE &&
            snapshot !== null &&
            snapshot.healthy === true;

        var recoveryElapsed = 0;

        if (recoveryStarted !== null) {
            recoveryElapsed = Math.max(
                0,
                currentTime - recoveryStarted
            );
        }

        if (active) {
            recoveryElapsed = CONFIG.recoveryMs;
        }

        var recoveryProgress = Math.min(
            1,
            recoveryElapsed / CONFIG.recoveryMs
        );

        return {
            version: VERSION,

            timestamp: currentTime,

            state: state,

            reason: reason,

            running: running,

            enabled: enabled,

            healthy: active,

            telemetryHealthy:
                snapshot !== null &&
                snapshot.healthy === true,

            telemetryVisible: active,

            values: active
                ? clone(snapshot.values)
                : {},

            missingRequired: snapshot
                ? snapshot.missingRequired.slice()
                : signalAdapter.getRequiredSignals(),

            staleRequired: snapshot
                ? snapshot.staleRequired.slice()
                : [],

            staleOptional: snapshot
                ? snapshot.staleOptional.slice()
                : [],

            warningActive:
                snapshot !== null &&
                snapshot.values.warningActive === true,

            recoveryElapsedMs: Math.min(
                recoveryElapsed,
                CONFIG.recoveryMs
            ),

            recoveryRequiredMs:
                CONFIG.recoveryMs,

            recoveryProgress:
                recoveryProgress,

            lastFrameTimestamp:
                lastFrameTimestamp,

            telemetryFallbackRequired:
                !active,

            simulationOnly: true,

            mappingVerified: false,

            liveTelemetryEnabled: false,

            liveTelemetryVerified: false,

            nativeOutputEnabled: false,

            vehicleOutputAllowed: false,

            factoryFallbackRequired: true,

            factoryFallbackVerified: false,

            factoryFallbackExecuted: false
        };
    }

    function start() {
        if (running) {
            return false;
        }

        clearTelemetry();

        lastClock = null;
        lastEvaluation = null;

        running = true;
        enabled = true;

        var now = readClock();

        if (now === null) {
            running = false;

            transition(
                STATES.STOPPED,
                "invalid-clock"
            );

            return false;
        }

        transition(
            STATES.INITIALIZING,
            "session-started"
        );

        return true;
    }

    function stop() {
        running = false;

        clearTelemetry();

        lastEvaluation = null;

        transition(
            STATES.STOPPED,
            "session-stopped"
        );

        return true;
    }

    function rejectFrame(rejectReason) {
        statistics.rejectedFrames++;

        return {
            accepted: false,
            reason: rejectReason,
            state: state,
            simulationOnly: true,
            liveTelemetryVerified: false,
            nativeOutputEnabled: false,
            vehicleOutputAllowed: false
        };
    }

    function checkSessionGap(now) {
        if (
            lastEvaluation !== null &&
            now - lastEvaluation >=
                CONFIG.maxSessionGapMs
        ) {
            statistics.sessionGaps++;

            clearTelemetry();

            lastEvaluation = now;

            fallback("session-gap");

            return false;
        }

        return true;
    }

    /*
     * v0.15.1 continuity protection.
     *
     * Check the existing required signals
     * before incoming telemetry can replace
     * their original timestamps.
     *
     * A fresh frame cannot retroactively
     * establish continuous telemetry health.
     */

    function checkTelemetryContinuity() {
        var monitoring =
            state === STATES.ACTIVE ||
            state === STATES.RECOVERING;

        if (!monitoring) {
            return true;
        }

        var previous = adapter.snapshot();

        if (
            previous.staleRequired.length > 0 ||
            previous.missingRequired.length > 0 ||
            previous.healthy !== true
        ) {
            statistics.continuityBreaks++;

            var continuityReason =
                "telemetry-continuity-lost";

            if (
                previous.staleRequired.length > 0
            ) {
                continuityReason =
                    "stale-required-signals";
            } else if (
                previous.missingRequired.length > 0
            ) {
                continuityReason =
                    "missing-required-signals";
            } else if (
                previous.values.warningActive === true
            ) {
                continuityReason =
                    "vehicle-warning";
            } else if (
                previous.values.ignitionOn === false
            ) {
                continuityReason =
                    "ignition-off";
            } else if (
                previous.values.vehicleReady === false
            ) {
                continuityReason =
                    "vehicle-not-ready";
            }

            /*
             * Preserve stored timestamps so
             * duplicate and out-of-order
             * rejection remains effective.
             *
             * The incoming frame may still
             * be accepted, but it must not
             * bypass a new recovery period.
             */

            fallback(continuityReason);

            return false;
        }

        return true;
    }

    function ingest(frame) {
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

        var now = readClock();

        if (now === null) {
            clearTelemetry();

            fallback("invalid-clock");

            return rejectFrame(
                "invalid-clock"
            );
        }

        if (!checkSessionGap(now)) {
            return rejectFrame(
                "session-gap"
            );
        }

        /*
         * Critical ordering:
         *
         * 1. Check existing telemetry.
         * 2. Map incoming telemetry.
         * 3. Validate and store the frame.
         * 4. Check resulting telemetry.
         */

        var continuityPreserved =
            checkTelemetryContinuity();

        var mapped = mapper.ingest(frame);

        if (mapped.valid !== true) {
            clearTelemetry();

            fallback(
                mapped.reason ||
                "mapping-rejected"
            );

            return rejectFrame(
                mapped.reason ||
                "mapping-rejected"
            );
        }

        var accepted = adapter.ingest(
            mapped.frame
        );

        if (accepted.accepted !== true) {
            clearTelemetry();

            fallback(
                accepted.reason ||
                "adapter-rejected"
            );

            return rejectFrame(
                accepted.reason ||
                "adapter-rejected"
            );
        }

        statistics.acceptedFrames++;

        lastFrameTimestamp =
            mapped.frame.timestamp;

        var snapshot = adapter.snapshot();

        if (
            snapshot.values.warningActive === true
        ) {
            if (
                state !== STATES.FALLBACK ||
                reason !== "vehicle-warning"
            ) {
                statistics.warningFallbacks++;
            }

            fallback("vehicle-warning");

        } else if (
            snapshot.values.ignitionOn === false
        ) {
            fallback("ignition-off");

        } else if (
            snapshot.values.vehicleReady === false
        ) {
            fallback("vehicle-not-ready");

        } else if (
            snapshot.healthy !== true &&
            (
                state === STATES.ACTIVE ||
                state === STATES.RECOVERING
            )
        ) {
            fallback("telemetry-unhealthy");
        }

        return {
            accepted: true,
            reason: null,

            signalCount:
                accepted.signalCount,

            continuityPreserved:
                continuityPreserved,

            state: state,

            simulationOnly: true,

            mappingVerified: false,

            liveTelemetryVerified: false,

            nativeOutputEnabled: false,

            vehicleOutputAllowed: false
        };
    }

    function evaluate() {
        statistics.evaluations++;

        if (!running) {
            transition(
                STATES.STOPPED,
                "session-stopped"
            );

            return createResult(null);
        }

        if (!enabled) {
            transition(
                STATES.DISABLED,
                "session-disabled"
            );

            return createResult(null);
        }

        var now = readClock();

        if (now === null) {
            clearTelemetry();

            fallback("invalid-clock");

            statistics.fallbackEvaluations++;

            return createResult(null);
        }

        if (!checkSessionGap(now)) {
            statistics.fallbackEvaluations++;

            return createResult(null);
        }

        lastEvaluation = now;

        var snapshot = adapter.snapshot();

        if (
            snapshot.values.warningActive === true
        ) {
            if (
                state !== STATES.FALLBACK ||
                reason !== "vehicle-warning"
            ) {
                statistics.warningFallbacks++;
            }

            fallback("vehicle-warning");

            statistics.fallbackEvaluations++;

            return createResult(snapshot);
        }

        if (
            snapshot.values.ignitionOn === false
        ) {
            fallback("ignition-off");

            statistics.fallbackEvaluations++;

            return createResult(snapshot);
        }

        if (
            snapshot.values.vehicleReady === false
        ) {
            fallback("vehicle-not-ready");

            statistics.fallbackEvaluations++;

            return createResult(snapshot);
        }

        if (
            snapshot.staleRequired.length > 0
        ) {
            if (
                state === STATES.ACTIVE ||
                state === STATES.RECOVERING
            ) {
                statistics.continuityBreaks++;
            }

            fallback("stale-required-signals");

            statistics.fallbackEvaluations++;

            return createResult(snapshot);
        }

        if (
            snapshot.missingRequired.length > 0
        ) {
            recoveryStarted = null;

            if (
                state === STATES.ACTIVE ||
                state === STATES.RECOVERING
            ) {
                statistics.continuityBreaks++;
            }

            if (
                state === STATES.ACTIVE ||
                state === STATES.RECOVERING ||
                state === STATES.FALLBACK
            ) {
                fallback(
                    "missing-required-signals"
                );
            } else {
                transition(
                    STATES.WAITING,
                    "waiting-for-required-signals"
                );
            }

            statistics.fallbackEvaluations++;

            return createResult(snapshot);
        }

        if (snapshot.healthy !== true) {
            fallback("telemetry-unhealthy");

            statistics.fallbackEvaluations++;

            return createResult(snapshot);
        }

        if (state === STATES.ACTIVE) {
            statistics.activeEvaluations++;

            return createResult(snapshot);
        }

        if (recoveryStarted === null) {
            recoveryStarted = now;

            statistics.recoveryStarts++;

            transition(
                STATES.RECOVERING,
                "healthy-telemetry-recovery"
            );

            return createResult(snapshot);
        }

        if (
            now - recoveryStarted <
                CONFIG.recoveryMs
        ) {
            transition(
                STATES.RECOVERING,
                "healthy-telemetry-recovery"
            );

            return createResult(snapshot);
        }

        transition(
            STATES.ACTIVE,
            null
        );

        statistics.recoveryCompletions++;

        statistics.activeEvaluations++;

        return createResult(snapshot);
    }

    function setEnabled(value) {
        var nextEnabled = value === true;

        if (enabled === nextEnabled) {
            return enabled;
        }

        enabled = nextEnabled;

        clearTelemetry();

        lastEvaluation = null;

        if (!running) {
            transition(
                STATES.STOPPED,
                "session-stopped"
            );

            return enabled;
        }

        if (!enabled) {
            transition(
                STATES.DISABLED,
                "session-disabled"
            );

            return false;
        }

        transition(
            STATES.INITIALIZING,
            "session-reenabled"
        );

        return true;
    }

    function getStatus() {
        return {
            version: VERSION,

            running: running,

            enabled: enabled,

            state: state,

            reason: reason,

            lastFrameTimestamp:
                lastFrameTimestamp,

            lastEvaluationTimestamp:
                lastEvaluation,

            recoveryStartedTimestamp:
                recoveryStarted,

            statistics: clone(statistics),

            adapter: adapter.getStatus(),

            mapper: mapper.getStatus(),

            simulationOnly: true,

            mappingVerified: false,

            liveTelemetryEnabled: false,

            liveTelemetryVerified: false,

            nativeOutputEnabled: false,

            vehicleOutputAllowed: false,

            factoryFallbackVerified: false
        };
    }

    function reset() {
        running = false;
        enabled = true;

        clearTelemetry();

        currentTime = 0;

        lastClock = null;
        lastEvaluation = null;

        statistics = createStatistics();

        transitions = [];

        state = STATES.STOPPED;

        reason = "session-reset";

        return true;
    }

    return {
        start: start,

        stop: stop,

        ingest: ingest,

        evaluate: evaluate,

        tick: evaluate,

        setEnabled: setEnabled,

        getStatus: getStatus,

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

    createSession: createSession,

    canConnectToVehicle: function () {
        return false;
    },

    canRenderOnVehicle: function () {
        return false;
    }
};
