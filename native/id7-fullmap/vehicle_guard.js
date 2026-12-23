"use strict";

/*
 * ID7-FullMap v0.9.0
 * Vehicle Safety and Fallback Foundation
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Offline simulation only.
 * No vehicle communication.
 * No factory display modification.
 */

var signals = require("./vehicle_signals");

var VERSION = "0.9.0";

var VEHICLE_RENDERING_ENABLED = false;

var FACTORY_FALLBACK_VERIFIED = false;

var RECOVERY_DELAY_MS = 3000;

var RENDERER_TIMEOUT_MS = 1000;

var CONNECTION_TIMEOUT_MS = 1000;

var STATES = {

    INITIALIZING: "initializing",

    FALLBACK: "factory-fallback",

    RECOVERING: "recovering",

    PREVIEW: "simulation-preview",

    DISABLED: "disabled"
};

function finiteNumber(value) {

    return typeof value === "number" &&
        isFinite(value);
}

function copy(value) {

    return JSON.parse(
        JSON.stringify(value)
    );
}

function validTimestamp(value, now) {

    return finiteNumber(value) &&
        finiteNumber(now) &&
        value >= 0 &&
        value <= now;
}

function createGuard(options) {

    options = options || {};

    var clock =
        typeof options.clock === "function"
            ? options.clock
            : Date.now;

    var enabled = true;

    var rendererHealthy = false;

    var connectionHealthy = false;

    var rendererTimestamp = null;

    var connectionTimestamp = null;

    var recoveryStarted = null;

    var lastEvaluation = null;

    var state = STATES.INITIALIZING;

    var reasons = ["initializing"];

    var transitions = [];

    function transition(next, why, now) {

        if (state !== next) {

            transitions.push({

                from: state,

                to: next,

                timestamp: now,

                reasons: why.slice()
            });

            if (transitions.length > 100) {

                transitions.shift();
            }
        }

        state = next;

        reasons = why.slice();
    }

    function reportRenderer(healthy) {

        var now = clock();

        rendererHealthy =
            healthy === true &&
            validTimestamp(now, now);

        rendererTimestamp =
            rendererHealthy ? now : null;

        if (!rendererHealthy) {

            recoveryStarted = null;

            transition(
                STATES.FALLBACK,
                ["renderer-unhealthy"],
                now
            );
        }

        return rendererHealthy;
    }

    function reportConnection(healthy) {

        var now = clock();

        connectionHealthy =
            healthy === true &&
            validTimestamp(now, now);

        connectionTimestamp =
            connectionHealthy ? now : null;

        if (!connectionHealthy) {

            recoveryStarted = null;

            transition(
                STATES.FALLBACK,
                ["connection-lost"],
                now
            );
        }

        return connectionHealthy;
    }

    function setEnabled(value) {

        enabled = value === true;

        recoveryStarted = null;

        if (!enabled) {

            transition(
                STATES.DISABLED,
                ["disabled-by-user"],
                clock()
            );

        } else {

            transition(
                STATES.INITIALIZING,
                ["awaiting-validation"],
                clock()
            );
        }

        return enabled;
    }

    function validateTelemetry(snapshot, now) {

        var problems = [];

        if (
            !snapshot ||
            snapshot.simulationOnly !== true ||
            snapshot.vehicleOutput !== false ||
            snapshot.source !== "simulation" ||
            !snapshot.values ||
            !snapshot.quality
        ) {

            return [
                "invalid-telemetry-source"
            ];
        }

        if (
            !validTimestamp(
                snapshot.timestamp,
                now
            )
        ) {

            return [
                "invalid-telemetry-timestamp"
            ];
        }

        var definitions =
            signals.getDefinitions();

        var required =
            signals.getRequiredSignals();

        required.forEach(function(name) {

            var quality =
                snapshot.quality[name];

            var result =
                signals.validateSignal(
                    name,
                    snapshot.values[name]
                );

            if (
                !quality ||
                quality.valid !== true ||
                quality.stale !== false ||
                !result.valid
            ) {

                problems.push(
                    "invalid-signal:" + name
                );

                return;
            }

            if (
                !finiteNumber(quality.ageMs) ||
                quality.ageMs < 0 ||
                quality.ageMs >
                    snapshot.timestamp
            ) {

                problems.push(
                    "invalid-signal-age:" + name
                );

                return;
            }

            var effectiveAge =

                quality.ageMs +

                now -

                snapshot.timestamp;

            if (
                effectiveAge >=
                definitions[name].timeout
            ) {

                problems.push(
                    "stale-signal:" + name
                );
            }
        });

        if (
            snapshot.values.warningActive !== false
        ) {

            problems.push(
                "warning-active-or-unknown"
            );
        }

        if (
            snapshot.values.ignitionOn !== true
        ) {

            problems.push(
                "ignition-off-or-unknown"
            );
        }

        if (
            snapshot.values.vehicleReady !== true
        ) {

            problems.push(
                "vehicle-not-ready"
            );
        }

        return problems;
    }

    function evaluate(snapshot) {

        var now = clock();

        var problems = [];

        if (!enabled) {

            recoveryStarted = null;

            transition(
                STATES.DISABLED,
                ["disabled-by-user"],
                now
            );

            return getStatus();
        }

        if (
            !validTimestamp(now, now) ||
            (
                lastEvaluation !== null &&
                now < lastEvaluation
            )
        ) {

            recoveryStarted = null;

            rendererHealthy = false;

            connectionHealthy = false;

            rendererTimestamp = null;

            connectionTimestamp = null;

            transition(
                STATES.FALLBACK,
                ["invalid-clock"],
                now
            );

            return getStatus();
        }

        lastEvaluation = now;

        problems = validateTelemetry(
            snapshot,
            now
        );

        if (
            !rendererHealthy ||
            !validTimestamp(
                rendererTimestamp,
                now
            )
        ) {

            problems.push(
                "renderer-unhealthy"
            );

        } else if (
            now - rendererTimestamp >=
                RENDERER_TIMEOUT_MS
        ) {

            problems.push(
                "renderer-timeout"
            );
        }

        if (
            !connectionHealthy ||
            !validTimestamp(
                connectionTimestamp,
                now
            )
        ) {

            problems.push(
                "connection-unhealthy"
            );

        } else if (
            now - connectionTimestamp >=
                CONNECTION_TIMEOUT_MS
        ) {

            problems.push(
                "connection-timeout"
            );
        }

        if (problems.length > 0) {

            recoveryStarted = null;

            transition(
                STATES.FALLBACK,
                problems,
                now
            );

            return getStatus();
        }

        /*
         * All simulated safety conditions
         * must remain healthy during recovery.
         */

        if (recoveryStarted === null) {

            recoveryStarted = now;
        }

        if (
            now - recoveryStarted <
                RECOVERY_DELAY_MS
        ) {

            transition(
                STATES.RECOVERING,
                ["waiting-for-stable-data"],
                now
            );

            return getStatus();
        }

        transition(
            STATES.PREVIEW,
            [],
            now
        );

        return getStatus();
    }

    function getStatus() {

        var now = clock();

        var remaining = null;

        if (
            state === STATES.RECOVERING &&
            recoveryStarted !== null &&
            validTimestamp(
                recoveryStarted,
                now
            )
        ) {

            remaining = Math.max(

                0,

                RECOVERY_DELAY_MS -
                    (now - recoveryStarted)
            );
        }

        return {

            version: VERSION,

            state: state,

            reasons: reasons.slice(),

            enabled: enabled,

            simulationOnly: true,

            previewEligibleAtLastEvaluation:
                state === STATES.PREVIEW,

            recoveryRemainingMs: remaining,

            rendererHealthy:
                rendererHealthy,

            connectionHealthy:
                connectionHealthy,

            lastEvaluation:
                lastEvaluation,

            factoryFallbackRequired: true,

            factoryFallbackVerified: false,

            factoryFallbackExecuted: false,

            vehicleOutputAllowed: false
        };
    }

    function getTransitions() {

        return copy(transitions);
    }

    function reset() {

        enabled = true;

        rendererHealthy = false;

        connectionHealthy = false;

        rendererTimestamp = null;

        connectionTimestamp = null;

        recoveryStarted = null;

        lastEvaluation = null;

        transitions = [];

        state = STATES.INITIALIZING;

        reasons = ["initializing"];

        return getStatus();
    }

    return {

        evaluate: evaluate,

        reportRenderer: reportRenderer,

        reportConnection: reportConnection,

        setEnabled: setEnabled,

        getStatus: getStatus,

        getTransitions: getTransitions,

        reset: reset
    };
}

function createSafeDisplay(
    guard,
    snapshot,
    display,
    media
) {

    /*
     * Evaluate again immediately before
     * preparing an offline display model.
     */

    var status = guard.evaluate(snapshot);

    var allowed =

        status.previewEligibleAtLastEvaluation === true &&

        display &&

        display.simulationOnly === true &&

        display.vehicleOutputAllowed === false &&

        display.simulationHealthy === true;

    if (!allowed) {

        return {

            mode: "factory-fallback-required",

            simulationOnly: true,

            customDisplayVisible: false,

            navigationVisible: false,

            gaugesVisible: false,

            mediaVisible: false,

            display: null,

            media: null,

            guard: status,

            factoryFallbackRequired: true,

            factoryFallbackExecuted: false,

            vehicleOutputAllowed: false
        };
    }

    var mediaAllowed =

        display.albumArtworkVisible === true &&

        media &&

        media.visible === true &&

        media.simulationOnly === true &&

        media.vehicleOutputAllowed === false;

    return {

        mode: "simulation-preview",

        simulationOnly: true,

        customDisplayVisible: true,

        navigationVisible:
            display.navigationVisible === true,

        gaugesVisible: true,

        mediaVisible:
            mediaAllowed === true,

        display: copy(display),

        media: mediaAllowed
            ? copy(media)
            : null,

        guard: status,

        factoryFallbackRequired: true,

        factoryFallbackExecuted: false,

        vehicleOutputAllowed: false
    };
}

function getConfiguration() {

    return {

        recoveryDelayMs:
            RECOVERY_DELAY_MS,

        rendererTimeoutMs:
            RENDERER_TIMEOUT_MS,

        connectionTimeoutMs:
            CONNECTION_TIMEOUT_MS,

        vehicleRenderingEnabled:
            VEHICLE_RENDERING_ENABLED,

        factoryFallbackVerified:
            FACTORY_FALLBACK_VERIFIED
    };
}

function canRenderOnVehicle() {

    return false;
}

module.exports = {

    version: VERSION,

    states: copy(STATES),

    createGuard: createGuard,

    createSafeDisplay:
        createSafeDisplay,

    getConfiguration:
        getConfiguration,

    canRenderOnVehicle:
        canRenderOnVehicle
};

/*
 * Standalone offline smoke tests.
 */

if (require.main === module) {

    var assert = require("assert");

    var profile =
        require("./vehicle_profile");

    var mediaSignals =
        require("./media_signals");

    var time = 1000;

    function clock() {

        return time;
    }

    var store = signals.createStore({

        clock: clock
    });

    var simulation =
        signals.createSimulation(store);

    var mediaStore =
        mediaSignals.createStore({

            clock: clock
        });

    var music =
        mediaSignals.createSimulation(
            mediaStore
        );

    var guard = createGuard({

        clock: clock
    });

    function refresh() {

        simulation.step(0);

        music.step(0);

        guard.reportRenderer(true);

        guard.reportConnection(true);

        return guard.evaluate(
            store.snapshot()
        );
    }

    function recover() {

        var status = refresh();

        for (var i = 0; i < 12; i++) {

            time += 250;

            status = refresh();
        }

        return status;
    }

    assert.strictEqual(
        guard.getStatus().state,
        STATES.INITIALIZING
    );

    assert.strictEqual(
        guard.evaluate(
            store.snapshot()
        ).state,
        STATES.FALLBACK
    );

    assert.strictEqual(
        refresh().state,
        STATES.RECOVERING
    );

    assert.strictEqual(
        recover().state,
        STATES.PREVIEW
    );

    var snapshot = store.snapshot();

    var display =
        profile.createDisplayModel(
            snapshot,
            {
                theme: 0,
                bcMode: 1
            }
        );

    var output = createSafeDisplay(

        guard,

        snapshot,

        display,

        music.display()
    );

    assert.strictEqual(
        output.customDisplayVisible,
        true
    );

    assert.strictEqual(
        output.navigationVisible,
        true
    );

    assert.strictEqual(
        output.mediaVisible,
        true
    );

    assert.strictEqual(
        output.vehicleOutputAllowed,
        false
    );

    assert.strictEqual(
        output.factoryFallbackRequired,
        true
    );

    /*
     * Vehicle warning simulation.
     */

    store.update(

        "warningActive",

        true,

        "simulation"
    );

    assert.strictEqual(
        guard.evaluate(
            store.snapshot()
        ).state,
        STATES.FALLBACK
    );

    output = createSafeDisplay(

        guard,

        store.snapshot(),

        display,

        music.display()
    );

    assert.strictEqual(
        output.customDisplayVisible,
        false
    );

    assert.strictEqual(
        output.navigationVisible,
        false
    );

    assert.strictEqual(
        output.gaugesVisible,
        false
    );

    assert.strictEqual(
        output.mediaVisible,
        false
    );

    assert.strictEqual(
        recover().state,
        STATES.PREVIEW
    );

    /*
     * Stale speed and warning data.
     */

    time += 600;

    assert.strictEqual(
        guard.evaluate(
            store.snapshot()
        ).state,
        STATES.FALLBACK
    );

    assert.strictEqual(
        recover().state,
        STATES.PREVIEW
    );

    /*
     * Reject an old cached snapshot.
     */

    var cached = store.snapshot();

    time += 600;

    assert.strictEqual(
        guard.evaluate(cached).state,
        STATES.FALLBACK
    );

    assert.strictEqual(
        recover().state,
        STATES.PREVIEW
    );

    /*
     * Renderer failure.
     */

    guard.reportRenderer(false);

    assert.strictEqual(
        guard.evaluate(
            store.snapshot()
        ).state,
        STATES.FALLBACK
    );

    assert.strictEqual(
        recover().state,
        STATES.PREVIEW
    );

    /*
     * Connection loss.
     */

    guard.reportConnection(false);

    assert.strictEqual(
        guard.evaluate(
            store.snapshot()
        ).state,
        STATES.FALLBACK
    );

    assert.strictEqual(
        recover().state,
        STATES.PREVIEW
    );

    /*
     * Renderer and connection timeout.
     */

    time += 1100;

    simulation.step(0);

    var status = guard.evaluate(
        store.snapshot()
    );

    assert.strictEqual(
        status.state,
        STATES.FALLBACK
    );

    assert.ok(
        status.reasons.indexOf(
            "renderer-timeout"
        ) !== -1
    );

    assert.ok(
        status.reasons.indexOf(
            "connection-timeout"
        ) !== -1
    );

    assert.strictEqual(
        recover().state,
        STATES.PREVIEW
    );

    /*
     * Ignition switched off.
     */

    store.update(

        "ignitionOn",

        false,

        "simulation"
    );

    assert.strictEqual(
        guard.evaluate(
            store.snapshot()
        ).state,
        STATES.FALLBACK
    );

    /*
     * Reject non-simulation telemetry.
     */

    var invalid = store.snapshot();

    invalid.source = "vehicle";

    assert.strictEqual(
        guard.evaluate(invalid).state,
        STATES.FALLBACK
    );

    /*
     * Manual disable.
     */

    guard.setEnabled(false);

    assert.strictEqual(
        refresh().state,
        STATES.DISABLED
    );

    guard.setEnabled(true);

    assert.strictEqual(
        refresh().state,
        STATES.RECOVERING
    );

    assert.strictEqual(
        recover().state,
        STATES.PREVIEW
    );

    assert.ok(
        guard.getTransitions().length > 0
    );

    assert.strictEqual(
        canRenderOnVehicle(),
        false
    );

    assert.strictEqual(
        guard.getStatus()
            .factoryFallbackVerified,
        false
    );

    assert.strictEqual(
        guard.getStatus()
            .factoryFallbackExecuted,
        false
    );

    guard.reset();

    assert.strictEqual(
        guard.getStatus().state,
        STATES.INITIALIZING
    );

    console.log("");
    console.log("ID7-FullMap v" + VERSION);
    console.log("Vehicle Safety Foundation");
    console.log("--------------------------------");

    console.log("PASS: Initial safety state");
    console.log("PASS: Recovery delay");
    console.log("PASS: Safe preview eligibility");
    console.log("PASS: Warning fallback decision");
    console.log("PASS: Stale telemetry detection");
    console.log("PASS: Cached snapshot detection");
    console.log("PASS: Renderer failure handling");
    console.log("PASS: Connection loss handling");
    console.log("PASS: Heartbeat timeout");
    console.log("PASS: Ignition validation");
    console.log("PASS: Manual disable");
    console.log("PASS: Live telemetry restrictions");
    console.log("PASS: State transition history");

    console.log("Factory fallback: UNVERIFIED");
    console.log("Vehicle rendering: DISABLED");
    console.log("RESULT: PASS");
}
