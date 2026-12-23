"use strict";

/*
 * ID7-FullMap v0.11.0
 * Graphics Session Management
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Offline simulation only.
 * Node.js 8 compatible syntax.
 * No vehicle connections or graphics submission.
 */

var bridgeModule = require("./graphics_bridge");
var layersModule = require("./graphics_layers");

var VERSION = "0.11.0";

var MAX_FRAME_AGE_MS = 500;
var MAX_SESSION_GAP_MS = 1000;

var STATES = {

    STOPPED: "stopped",

    INITIALIZING: "initializing",

    RECOVERING: "recovering",

    ACTIVE: "simulation-active",

    FALLBACK: "factory-fallback-required",

    DISABLED: "disabled"
};

function isNumber(value) {

    return typeof value === "number" &&
        isFinite(value);
}

function clone(value) {

    return JSON.parse(JSON.stringify(value));
}

function getConfiguration() {

    return {

        version: VERSION,

        runtimeTarget: "Node.js 8.16.2",

        displayWidth: 1920,

        displayHeight: 720,

        targetFPS: 30,

        maxFrameAgeMs: MAX_FRAME_AGE_MS,

        maxSessionGapMs: MAX_SESSION_GAP_MS,

        recoveryDelayMs: 3000,

        simulationOnly: true,

        automaticRenderingEnabled: false,

        independentWatchdogEnabled: false,

        nativeOutputEnabled: false,

        vehicleOutputAllowed: false,

        factoryFallbackVerified: false
    };
}

function getStates() {

    return clone(STATES);
}

function createSession(options) {

    options = options || {};

    var clock = typeof options.clock === "function"
        ? options.clock
        : Date.now;

    var bridge = bridgeModule.createBridge({

        clock: clock
    });

    var manager = layersModule.createManager();

    var state = STATES.STOPPED;

    var running = false;

    var enabled = true;

    var lastTick = null;

    var lastReason = "session-not-started";

    var sequence = 0;

    var transitions = [];

    var statistics = {

        ticks: 0,

        previewFrames: 0,

        fallbackFrames: 0,

        staleFrames: 0,

        sessionGaps: 0,

        clockErrors: 0,

        renderErrors: 0
    };

    function transition(next, reason) {

        lastReason = reason || null;

        if (state === next) {

            return;
        }

        transitions.push({

            from: state,

            to: next,

            reason: lastReason,

            timestamp: clock()
        });

        if (transitions.length > 100) {

            transitions.shift();
        }

        state = next;
    }

    function createFallback(reason) {

        statistics.fallbackFrames++;

        sequence++;

        return {

            version: VERSION,

            sequence: sequence,

            timestamp: clock(),

            state: state,

            mode: "factory-fallback-required",

            reason: reason,

            width: 1920,

            height: 720,

            layers: [],

            visibleLayerCount: 0,

            customDisplayVisible: false,

            simulationOnly: true,

            nativeOutputEnabled: false,

            vehicleOutputAllowed: false,

            factoryFallbackRequired: true,

            factoryFallbackVerified: false,

            factoryFallbackExecuted: false
        };
    }

    function start() {

        if (!enabled) {

            return false;
        }

        if (running) {

            return true;
        }

        bridge.reset();

        manager.reset();

        running = true;

        lastTick = null;

        transition(

            STATES.INITIALIZING,

            "session-started"
        );

        return true;
    }

    function stop() {

        running = false;

        lastTick = null;

        bridge.setEnabled(false);

        manager.reset();

        transition(

            STATES.STOPPED,

            "session-stopped"
        );

        return createFallback(

            "session-stopped"
        );
    }

    function rejectInput(reason) {

        return {

            accepted: false,

            reason: reason,

            simulationOnly: true,

            vehicleOutputAllowed: false
        };
    }

    function ingestVehicle(frame) {

        if (!running || !enabled) {

            return rejectInput(

                "session-inactive"
            );
        }

        return bridge.ingestVehicle(frame);
    }

    function ingestBC(event) {

        if (!running || !enabled) {

            return rejectInput(

                "session-inactive"
            );
        }

        return bridge.ingestBC(event);
    }

    function ingestMedia(frame) {

        if (!running || !enabled) {

            return rejectInput(

                "session-inactive"
            );
        }

        return bridge.ingestMedia(frame);
    }

    function reportRenderer(healthy) {

        if (!running || !enabled) {

            return false;
        }

        bridge.reportRenderer(

            healthy === true
        );

        if (healthy !== true) {

            transition(

                STATES.FALLBACK,

                "renderer-unavailable"
            );
        }

        return true;
    }

    function reportConnection(healthy) {

        if (!running || !enabled) {

            return false;
        }

        bridge.reportConnection(

            healthy === true
        );

        if (healthy !== true) {

            transition(

                STATES.FALLBACK,

                "connection-unavailable"
            );
        }

        return true;
    }

    function invalidate(reason) {

        /*
         * Clear adapter state and require fresh
         * telemetry and recovery heartbeats.
         */

        bridge.setEnabled(false);

        bridge.setEnabled(true);

        transition(

            STATES.FALLBACK,

            reason
        );

        return createFallback(reason);
    }

    function tick() {

        statistics.ticks++;

        if (!enabled) {

            transition(

                STATES.DISABLED,

                "session-disabled"
            );

            return createFallback(

                "session-disabled"
            );
        }

        if (!running) {

            return createFallback(

                "session-not-started"
            );
        }

        var now = clock();

        if (!isNumber(now) || now < 0) {

            statistics.clockErrors++;

            lastTick = null;

            return invalidate(

                "invalid-clock"
            );
        }

        if (lastTick !== null &&
            now < lastTick) {

            statistics.clockErrors++;

            lastTick = now;

            return invalidate(

                "clock-regression"
            );
        }

        if (lastTick !== null &&
            now - lastTick >= MAX_SESSION_GAP_MS) {

            statistics.sessionGaps++;

            lastTick = now;

            return invalidate(

                "session-tick-timeout"
            );
        }

        lastTick = now;

        var frame;
        var plan;

        try {

            /*
             * Generate a fresh graphics frame.
             * Never reuse an earlier layer plan.
             */

            frame = bridge.renderFrame();

            if (!frame ||
                frame.customDisplayVisible !== true) {

                var status = bridge.getStatus();

                var guard = status.adapter &&
                    status.adapter.guard;

                if (guard &&
                    guard.state === "recovering") {

                    transition(

                        STATES.RECOVERING,

                        "waiting-for-recovery"
                    );

                } else {

                    transition(

                        STATES.FALLBACK,

                        "graphics-unavailable"
                    );
                }

                return createFallback(

                    lastReason
                );
            }

            var completedAt = clock();

            if (!isNumber(completedAt) ||
                completedAt < now) {

                statistics.clockErrors++;

                return invalidate(

                    "invalid-completion-clock"
                );
            }

            if (!isNumber(frame.timestamp) ||
                frame.timestamp > completedAt ||
                completedAt - frame.timestamp >=
                    MAX_FRAME_AGE_MS) {

                statistics.staleFrames++;

                return invalidate(

                    "stale-graphics-frame"
                );
            }

            plan = manager.update(frame);

            if (!plan ||
                plan.customDisplayVisible !== true ||
                plan.simulationOnly !== true ||
                plan.nativeOutputEnabled !== false ||
                plan.vehicleOutputAllowed !== false ||
                !Array.isArray(plan.layers)) {

                return invalidate(

                    "layer-plan-rejected"
                );
            }

            for (
                var i = 0;
                i < plan.layers.length;
                i++
            ) {

                var layer = plan.layers[i];

                if (
                    layer.simulationOnly !== true ||

                    layer.nativeOutputEnabled !== false ||

                    layer.vehicleOutputAllowed !== false ||

                    layer.exclusive !== false
                ) {

                    return invalidate(

                        "unprotected-layer"
                    );
                }
            }

            completedAt = clock();

            if (!isNumber(completedAt) ||
                completedAt < now ||
                completedAt < frame.timestamp ||
                completedAt - frame.timestamp >=
                    MAX_FRAME_AGE_MS) {

                statistics.staleFrames++;

                return invalidate(

                    "expired-layer-plan"
                );
            }

        } catch (error) {

            statistics.renderErrors++;

            return invalidate(

                "graphics-session-error"
            );
        }

        transition(

            STATES.ACTIVE,

            null
        );

        statistics.previewFrames++;

        sequence++;

        return {

            version: VERSION,

            sequence: sequence,

            timestamp: frame.timestamp,

            state: state,

            mode: "offline-graphics-session",

            reason: null,

            width: 1920,

            height: 720,

            layers: plan.layers,

            visibleLayerCount:
                plan.visibleLayerCount,

            customDisplayVisible: true,

            simulationOnly: true,

            nativeOutputEnabled: false,

            vehicleOutputAllowed: false,

            factoryFallbackRequired: true,

            factoryFallbackVerified: false,

            factoryFallbackExecuted: false
        };
    }

    function setEnabled(value) {

        enabled = value === true;

        running = false;

        lastTick = null;

        bridge.setEnabled(false);

        manager.reset();

        if (!enabled) {

            transition(

                STATES.DISABLED,

                "session-disabled"
            );

        } else {

            transition(

                STATES.STOPPED,

                "restart-required"
            );
        }

        return enabled;
    }

    function getStatistics() {

        return clone(statistics);
    }

    function getTransitions() {

        return clone(transitions);
    }

    function getStatus() {

        return {

            version: VERSION,

            state: state,

            running: running,

            enabled: enabled,

            lastTick: lastTick,

            lastReason: lastReason,

            sequence: sequence,

            statistics: getStatistics(),

            bridge: bridge.getStatus(),

            layerManager:
                manager.getStatistics(),

            simulationOnly: true,

            nativeOutputEnabled: false,

            vehicleOutputAllowed: false,

            factoryFallbackVerified: false
        };
    }

    function reset() {

        bridge.reset();

        manager.reset();

        state = STATES.STOPPED;

        running = false;

        enabled = true;

        lastTick = null;

        lastReason = "session-reset";

        sequence = 0;

        transitions = [];

        statistics = {

            ticks: 0,

            previewFrames: 0,

            fallbackFrames: 0,

            staleFrames: 0,

            sessionGaps: 0,

            clockErrors: 0,

            renderErrors: 0
        };
    }

    return {

        start: start,

        stop: stop,

        tick: tick,

        ingestVehicle: ingestVehicle,

        ingestBC: ingestBC,

        ingestMedia: ingestMedia,

        reportRenderer: reportRenderer,

        reportConnection: reportConnection,

        setTheme: bridge.setTheme,

        setBCMode: bridge.setBCMode,

        setAccent: bridge.setAccent,

        setNightMode: bridge.setNightMode,

        setNavigationEnabled:
            bridge.setNavigationEnabled,

        setArtworkEnabled:
            bridge.setArtworkEnabled,

        setEnabled: setEnabled,

        getStatus: getStatus,

        getStatistics: getStatistics,

        getTransitions: getTransitions,

        reset: reset
    };
}

function canConnectToVehicle() {

    return false;
}

function canRenderOnVehicle() {

    return false;
}

module.exports = {

    version: VERSION,

    getConfiguration: getConfiguration,

    getStates: getStates,

    createSession: createSession,

    canConnectToVehicle: canConnectToVehicle,

    canRenderOnVehicle: canRenderOnVehicle
};

/*
 * Offline self-tests.
 */

if (require.main === module) {

    var assert = require("assert");

    var vehicle = require("./vehicle_adapter");

    var media = require("./media_adapter");

    var bc = require("./bc_adapter");

    var now = 1000;

    var session = createSession({

        clock: function() {

            return now;
        }
    });

    function refresh() {

        assert.strictEqual(

            session.ingestVehicle(

                vehicle.createTestFrame(now)

            ).accepted,

            true
        );

        assert.strictEqual(

            session.ingestMedia(

                media.createTestFrame(now)

            ).accepted,

            true
        );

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

    function assertFallback(frame) {

        assert.strictEqual(

            frame.customDisplayVisible,

            false
        );

        assert.strictEqual(

            frame.layers.length,

            0
        );

        assert.strictEqual(

            frame.vehicleOutputAllowed,

            false
        );

        assert.strictEqual(

            frame.factoryFallbackExecuted,

            false
        );
    }

    function findLayer(frame, id) {

        for (
            var i = 0;
            i < frame.layers.length;
            i++
        ) {

            if (frame.layers[i].id === id) {

                return frame.layers[i];
            }
        }

        return null;
    }

    console.log("");

    console.log(
        "ID7-FullMap v0.11.0 Graphics Session"
    );

    console.log(
        "Node.js runtime: " + process.version
    );

    assert.strictEqual(

        session.getStatus().state,

        STATES.STOPPED
    );

    assertFallback(session.tick());

    console.log("PASS: Initial stopped state");

    assert.strictEqual(

        session.ingestVehicle(

            vehicle.createTestFrame(now)

        ).accepted,

        false
    );

    console.log("PASS: Inactive input rejection");

    assert.strictEqual(session.start(), true);

    assert.strictEqual(

        session.getStatus().state,

        STATES.INITIALIZING
    );

    console.log("PASS: Session initialization");

    var frame = refresh();

    assertFallback(frame);

    for (var i = 0; i < 11; i++) {

        now += 250;

        assertFallback(refresh());
    }

    now += 250;

    frame = refresh();

    assert.strictEqual(

        frame.customDisplayVisible,

        true
    );

    assert.strictEqual(

        frame.state,

        STATES.ACTIVE
    );

    assert.strictEqual(

        frame.layers.length,

        7
    );

    console.log("PASS: Controlled startup recovery");

    var previousSequence = frame.sequence;

    now += 33;

    frame = refresh();

    assert.ok(

        frame.sequence > previousSequence
    );

    assert.strictEqual(

        frame.timestamp,

        now
    );

    console.log("PASS: Fresh frame generation");

    var combinations = 0;

    for (var theme = 0; theme < 5; theme++) {

        session.setTheme(theme);

        for (var mode = 0; mode < 6; mode++) {

            session.setBCMode(mode);

            frame = session.tick();

            assert.strictEqual(

                frame.customDisplayVisible,

                true
            );

            var gauge = findLayer(

                frame,

                "gauge_overlay"
            );

            assert.strictEqual(

                gauge.content.uniforms.u_theme,

                theme
            );

            assert.strictEqual(

                gauge.content.uniforms.u_bcMode,

                mode
            );

            combinations++;
        }
    }

    assert.strictEqual(combinations, 30);

    console.log("PASS: All 30 graphics combinations");

    session.setBCMode(0);

    session.ingestBC(

        bc.createTestEvent(0, now)
    );

    now += 300;

    refresh();

    var event = session.ingestBC(

        bc.createTestEvent(1, now)
    );

    assert.strictEqual(event.changed, true);

    frame = session.tick();

    assert.strictEqual(

        findLayer(

            frame,

            "album_artwork"

        ).visible,

        true
    );

    console.log("PASS: BC and music integration");

    session.setNavigationEnabled(false);

    frame = session.tick();

    assert.strictEqual(

        findLayer(

            frame,

            "navigation_map"

        ).visible,

        false
    );

    assert.strictEqual(

        findLayer(

            frame,

            "gauge_overlay"

        ).visible,

        true
    );

    session.setNavigationEnabled(true);

    console.log("PASS: Independent map visibility");

    var warning = vehicle.createTestFrame(now);

    warning.values.warningActive = true;

    session.ingestVehicle(warning);

    assertFallback(session.tick());

    console.log("PASS: Warning suppression");

    frame = recover();

    assert.strictEqual(

        frame.customDisplayVisible,

        true
    );

    console.log("PASS: Warning recovery");

    session.reportRenderer(false);

    assertFallback(session.tick());

    console.log("PASS: Renderer failure suppression");

    recover();

    session.reportConnection(false);

    assertFallback(session.tick());

    console.log("PASS: Connection failure suppression");

    recover();

    now += 600;

    assertFallback(session.tick());

    console.log("PASS: Stale telemetry suppression");

    recover();

    now += 1100;

    /*
     * Even fresh inputs cannot bypass a
     * detected session execution gap.
     */

    assertFallback(refresh());

    assert.ok(

        session.getStatistics().sessionGaps > 0
    );

    console.log("PASS: Session gap detection");

    frame = recover();

    assert.strictEqual(

        frame.customDisplayVisible,

        true
    );

    now -= 100;

    assertFallback(session.tick());

    assert.ok(

        session.getStatistics().clockErrors > 0
    );

    console.log("PASS: Clock regression protection");

    frame = recover();

    assert.strictEqual(

        frame.customDisplayVisible,

        true
    );

    assertFallback(session.stop());

    assert.strictEqual(

        session.getStatus().state,

        STATES.STOPPED
    );

    console.log("PASS: Session shutdown");

    session.start();

    frame = recover();

    assert.strictEqual(

        frame.customDisplayVisible,

        true
    );

    console.log("PASS: Session restart");

    session.setEnabled(false);

    assertFallback(session.tick());

    assert.strictEqual(

        session.start(),

        false
    );

    console.log("PASS: Manual disable");

    session.setEnabled(true);

    assertFallback(session.tick());

    session.start();

    frame = recover();

    assert.strictEqual(

        frame.customDisplayVisible,

        true
    );

    console.log("PASS: Manual recovery");

    assert.strictEqual(

        frame.nativeOutputEnabled,

        false
    );

    assert.strictEqual(

        frame.vehicleOutputAllowed,

        false
    );

    assert.strictEqual(

        frame.factoryFallbackVerified,

        false
    );

    assert.strictEqual(

        canConnectToVehicle(),

        false
    );

    assert.strictEqual(

        canRenderOnVehicle(),

        false
    );

    console.log("PASS: Vehicle output restrictions");

    assert.ok(

        session.getTransitions().length > 0
    );

    console.log("PASS: Session transition history");

    session.reset();

    assert.strictEqual(

        session.getStatistics().ticks,

        0
    );

    assert.strictEqual(

        session.getTransitions().length,

        0
    );

    assert.strictEqual(

        session.getStatus().state,

        STATES.STOPPED
    );

    console.log("PASS: Complete session reset");

    console.log("");

    console.log("Graphics layers: 7");

    console.log("Gauge themes: 5");

    console.log("BC modes: 6");

    console.log("Graphics combinations: 30");

    console.log("Target frame rate: 30 FPS");

    console.log("Native output: DISABLED");

    console.log("Vehicle rendering: DISABLED");

    console.log("Factory fallback: UNVERIFIED");

    console.log("RESULT: PASS");
}
