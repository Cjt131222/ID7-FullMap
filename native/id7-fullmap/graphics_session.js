"use strict";

/*
 * ID7-FullMap v0.12.0
 * Graphics Session Management
 * Independent Media Session Integration
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Offline simulation only.
 * Node.js 8 compatible syntax.
 * No vehicle connections or graphics submission.
 */

var bridgeModule = require("./graphics_bridge");
var layersModule = require("./graphics_layers");

var VERSION = "0.11.0";

var WIDTH = 1920;
var HEIGHT = 720;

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

function isObject(value) {
    return value !== null &&
        typeof value === "object" &&
        !Array.isArray(value);
}

function isNumber(value) {
    return typeof value === "number" &&
        isFinite(value);
}

function clone(value) {
    return JSON.parse(JSON.stringify(value));
}

function createStatistics() {
    return {
        ticks: 0,
        previewFrames: 0,
        fallbackFrames: 0,
        staleFrames: 0,
        sessionGaps: 0,
        clockErrors: 0,
        renderErrors: 0,
        musicMetadataFrames: 0,
        artworkFrames: 0,
        metadataOnlyFrames: 0
    };
}

function createVisibility() {
    return {
        customDisplayVisible: false,
        navigationVisible: false,
        gaugesVisible: false,
        mediaVisible: false,
        musicMetadataVisible: false,
        artworkVisible: false
    };
}

function getConfiguration() {
    return {
        version: VERSION,

        runtimeTarget: "Node.js 8.16.2",

        displayWidth: WIDTH,

        displayHeight: HEIGHT,

        targetFPS: 30,

        maxFrameAgeMs: MAX_FRAME_AGE_MS,

        maxSessionGapMs: MAX_SESSION_GAP_MS,

        recoveryDelayMs: 3000,

        independentMediaVisibility: true,

        independentArtworkVisibility: true,

        extendedTelemetryEnabled: true,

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

function findLayer(plan, id) {

    if (!isObject(plan) ||
        !Array.isArray(plan.layers)) {

        return null;
    }

    for (
        var i = 0;
        i < plan.layers.length;
        i++
    ) {

        if (plan.layers[i].id === id) {

            return plan.layers[i];
        }
    }

    return null;
}

/*
 * Validate the complete offline layer plan.
 *
 * This does not establish compatibility
 * with the actual BMW instrument cluster.
 */

function validateLayerPlan(plan) {

    if (!isObject(plan) ||

        plan.mode !== "offline-layer-plan" ||

        plan.customDisplayVisible !== true ||

        plan.simulationOnly !== true ||

        plan.nativeOutputEnabled !== false ||

        plan.vehicleOutputAllowed !== false ||

        plan.factoryFallbackVerified !== false ||

        plan.factoryFallbackExecuted !== false ||

        plan.width !== WIDTH ||

        plan.height !== HEIGHT ||

        !Array.isArray(plan.layers) ||

        plan.layers.length !== 7) {

        return false;
    }

    var definitions =
        layersModule.getDefinitions();

    var visibleCount = 0;

    for (
        var i = 0;
        i < plan.layers.length;
        i++
    ) {

        var layer = plan.layers[i];

        var definition = definitions[i];

        if (!isObject(layer) ||

            layer.id !== definition.id ||

            layer.type !== definition.type ||

            layer.z !== definition.z ||

            layer.simulationOnly !== true ||

            layer.nativeOutputEnabled !== false ||

            layer.vehicleOutputAllowed !== false ||

            layer.exclusive !== false ||

            layer.transparent !== true ||

            typeof layer.visible !== "boolean" ||

            !layersModule.validateBounds(
                layer.bounds
            )) {

            return false;
        }

        if (layer.visible) {

            if (!isObject(layer.content)) {
                return false;
            }

            visibleCount++;

        } else if (layer.content !== null) {

            return false;
        }
    }

    if (visibleCount !==
        plan.visibleLayerCount) {

        return false;
    }

    var gauge = findLayer(
        plan,
        "gauge_overlay"
    );

    var map = findLayer(
        plan,
        "navigation_map"
    );

    var artwork = findLayer(
        plan,
        "album_artwork"
    );

    var panel = findLayer(
        plan,
        "bc_panel"
    );

    if (!gauge ||
        !map ||
        !artwork ||
        !panel) {

        return false;
    }

    if (gauge.visible !== true ||

        plan.gaugesVisible !== true ||

        plan.navigationVisible !== map.visible ||

        plan.artworkVisible !== artwork.visible ||

        typeof plan.musicMetadataVisible !==
            "boolean" ||

        typeof plan.mediaVisible !==
            "boolean" ||

        plan.mediaVisible !==
            plan.musicMetadataVisible) {

        return false;
    }

    if (!isObject(gauge.content.uniforms)) {

        return false;
    }

    var mode =
        gauge.content.uniforms.u_bcMode;

    if (plan.musicMetadataVisible) {

        if (mode !== 1 ||

            panel.visible !== true ||

            !isObject(panel.content) ||

            !isObject(panel.content.content) ||

            panel.content.content.type !==
                "music" ||

            panel.content.content
                .musicMetadataVisible !== true ||

            !isObject(
                panel.content.content.metadata
            )) {

            return false;
        }
    }

    if (mode === 1 && panel.visible) {

        if (!isObject(panel.content) ||

            !isObject(panel.content.content) ||

            panel.content.content.type !==
                "music") {

            return false;
        }

        var music = panel.content.content;

        if (music.musicMetadataVisible !==
            plan.musicMetadataVisible ||

            music.artworkVisible !==
                plan.artworkVisible) {

            return false;
        }

        if (!plan.musicMetadataVisible &&
            music.metadata !== null) {

            return false;
        }

        if (!plan.artworkVisible &&
            music.artwork !== null) {

            return false;
        }
    }

    if (artwork.visible) {

        if (mode !== 1 ||

            plan.musicMetadataVisible !== true ||

            !isObject(artwork.content) ||

            artwork.content.reference !==
                "simulation-artwork-placeholder" ||

            artwork.content.decoded !== false ||

            artwork.content.textureUploaded !==
                false ||

            artwork.content.simulationOnly !==
                true ||

            artwork.content.vehicleOutputAllowed
                !== false) {

            return false;
        }
    }

    return true;
}

function createSession(options) {

    options = options || {};

    var clock =
        typeof options.clock === "function"
            ? options.clock
            : Date.now;

    var bridge = bridgeModule.createBridge({
        clock: clock
    });

    var manager =
        layersModule.createManager();

    var state = STATES.STOPPED;

    var running = false;

    var enabled = true;

    var lastTick = null;

    var lastReason = "session-not-started";

    var sequence = 0;

    var transitions = [];

    var statistics = createStatistics();

    var lastVisibility = createVisibility();

    function clearVisibility() {

        lastVisibility = createVisibility();
    }

    function transition(next, reason) {

        lastReason = reason || null;

        if (state === next) {
            return;
        }

        var timestamp = clock();

        transitions.push({

            from: state,

            to: next,

            reason: lastReason,

            timestamp:
                isNumber(timestamp) &&
                timestamp >= 0
                    ? timestamp
                    : null
        });

        if (transitions.length > 100) {

            transitions.shift();
        }

        state = next;
    }

    function createFallback(reason) {

        statistics.fallbackFrames++;

        sequence++;

        clearVisibility();

        var timestamp = clock();

        return {

            version: VERSION,

            sequence: sequence,

            timestamp:
                isNumber(timestamp) &&
                timestamp >= 0
                    ? timestamp
                    : null,

            state: state,

            mode: "factory-fallback-required",

            reason: reason,

            width: WIDTH,

            height: HEIGHT,

            layers: [],

            visibleLayerCount: 0,

            customDisplayVisible: false,

            navigationVisible: false,

            gaugesVisible: false,

            mediaVisible: false,

            musicMetadataVisible: false,

            artworkVisible: false,

            extendedTelemetry: null,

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

        clearVisibility();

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

        clearVisibility();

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

            clearVisibility();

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

            clearVisibility();

            transition(

                STATES.FALLBACK,

                "connection-unavailable"
            );
        }

        return true;
    }

    /*
     * Invalidate cached adapter state.
     *
     * Preserve display preferences while
     * requiring fresh simulated inputs.
     */

    function invalidate(reason) {

        var status = bridge.getStatus();

        var preferences =
            status &&
            status.adapter &&
            status.adapter.preferences
                ? clone(
                    status.adapter.preferences
                )
                : null;

        bridge.setEnabled(false);

        bridge.setEnabled(true);

        if (preferences) {

            bridge.setTheme(
                preferences.theme
            );

            bridge.setBCMode(
                preferences.bcMode
            );

            bridge.setAccent(
                preferences.accent
            );

            bridge.setNightMode(
                preferences.nightMode === true
            );

            bridge.setNavigationEnabled(
                preferences.navigationEnabled
                    === true
            );

            bridge.setArtworkEnabled(
                preferences.artworkEnabled
                    === true
            );
        }

        clearVisibility();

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
            now - lastTick >=
                MAX_SESSION_GAP_MS) {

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
             * Request a fresh guarded frame.
             * Never reuse previous layer plans.
             */

            frame = bridge.renderFrame();

            if (!frame ||
                frame.customDisplayVisible !==
                    true) {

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

                frame.timestamp < 0 ||

                frame.timestamp > completedAt ||

                completedAt - frame.timestamp >=
                    MAX_FRAME_AGE_MS) {

                statistics.staleFrames++;

                return invalidate(
                    "stale-graphics-frame"
                );
            }

            plan = manager.update(frame);

            if (!validateLayerPlan(plan)) {

                return invalidate(
                    "layer-plan-rejected"
                );
            }

            completedAt = clock();

            if (!isNumber(completedAt) ||
                completedAt < now) {

                statistics.clockErrors++;

                return invalidate(
                    "invalid-layer-clock"
                );
            }

            if (completedAt < frame.timestamp ||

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

        if (plan.musicMetadataVisible) {

            statistics.musicMetadataFrames++;
        }

        if (plan.artworkVisible) {

            statistics.artworkFrames++;
        }

        if (plan.musicMetadataVisible &&
            !plan.artworkVisible) {

            statistics.metadataOnlyFrames++;
        }

        lastVisibility = {

            customDisplayVisible: true,

            navigationVisible:
                plan.navigationVisible,

            gaugesVisible:
                plan.gaugesVisible,

            mediaVisible:
                plan.mediaVisible,

            musicMetadataVisible:
                plan.musicMetadataVisible,

            artworkVisible:
                plan.artworkVisible
        };

        sequence++;

        return {

            version: VERSION,

            sequence: sequence,

            timestamp: frame.timestamp,

            state: state,

            mode: "offline-graphics-session",

            reason: null,

            width: WIDTH,

            height: HEIGHT,

            layers: plan.layers,

            visibleLayerCount:
                plan.visibleLayerCount,

            customDisplayVisible: true,

            navigationVisible:
                plan.navigationVisible,

            gaugesVisible:
                plan.gaugesVisible,

            mediaVisible:
                plan.mediaVisible,

            musicMetadataVisible:
                plan.musicMetadataVisible,

            artworkVisible:
                plan.artworkVisible,

            extendedTelemetry:
                isObject(plan.extendedTelemetry)
                    ? clone(
                        plan.extendedTelemetry
                    )
                    : null,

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

        clearVisibility();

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

            lastFrameVisibility:
                clone(lastVisibility),

            statistics: getStatistics(),

            bridge: bridge.getStatus(),

            layerManager:
                manager.getStatistics(),

            simulationOnly: true,

            automaticRenderingEnabled: false,

            independentWatchdogEnabled: false,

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

        statistics = createStatistics();

        clearVisibility();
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

    validateLayerPlan: validateLayerPlan,

    createSession: createSession,

    canConnectToVehicle: canConnectToVehicle,

    canRenderOnVehicle: canRenderOnVehicle
};

/*
 * Offline session regression tests.
 */

if (require.main === module) {

    var assert = require("assert");

    var vehicle = require(
        "./vehicle_adapter"
    );

    var media = require(
        "./media_adapter"
    );

    var bc = require(
        "./bc_adapter"
    );

    var now = 1000;

    function clock() {
        return now;
    }

    var session = createSession({
        clock: clock
    });

    function refresh(includeMedia) {

        assert.strictEqual(

            session.ingestVehicle(

                vehicle.createTestFrame(now)

            ).accepted,

            true
        );

        if (includeMedia !== false) {

            assert.strictEqual(

                session.ingestMedia(

                    media.createTestFrame(now)

                ).accepted,

                true
            );
        }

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
            frame.visibleLayerCount,
            0
        );

        assert.strictEqual(
            frame.navigationVisible,
            false
        );

        assert.strictEqual(
            frame.gaugesVisible,
            false
        );

        assert.strictEqual(
            frame.mediaVisible,
            false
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
            frame.extendedTelemetry,
            null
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
            frame.factoryFallbackRequired,
            true
        );

        assert.strictEqual(
            frame.factoryFallbackVerified,
            false
        );

        assert.strictEqual(
            frame.factoryFallbackExecuted,
            false
        );
    }

    function assertActive(frame) {

        assert.strictEqual(
            frame.customDisplayVisible,
            true
        );

        assert.strictEqual(
            frame.state,
            STATES.ACTIVE
        );

        assert.strictEqual(
            frame.mode,
            "offline-graphics-session"
        );

        assert.strictEqual(
            frame.layers.length,
            7
        );

        assert.strictEqual(
            frame.gaugesVisible,
            true
        );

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
            frame.factoryFallbackVerified,
            false
        );

        var count = 0;

        for (
            var i = 0;
            i < frame.layers.length;
            i++
        ) {

            var layer = frame.layers[i];

            assert.strictEqual(
                layer.exclusive,
                false
            );

            assert.strictEqual(
                layer.transparent,
                true
            );

            assert.strictEqual(
                layer.vehicleOutputAllowed,
                false
            );

            if (layer.visible) {

                count++;

            } else {

                assert.strictEqual(
                    layer.content,
                    null
                );
            }
        }

        assert.strictEqual(
            frame.visibleLayerCount,
            count
        );
    }

    function findText(frame, id) {

        var layer = findLayer(
            frame,
            "dynamic_text"
        );

        if (!layer ||
            !layer.visible ||
            !layer.content ||
            !Array.isArray(
                layer.content.commands
            )) {

            return null;
        }

        var commands =
            layer.content.commands;

        for (
            var i = 0;
            i < commands.length;
            i++
        ) {

            if (commands[i].id === id) {

                return commands[i];
            }
        }

        return null;
    }

    function assertMusic(frame, artworkEnabled) {

        assertActive(frame);

        assert.strictEqual(
            frame.mediaVisible,
            true
        );

        assert.strictEqual(
            frame.musicMetadataVisible,
            true
        );

        assert.strictEqual(
            frame.artworkVisible,
            artworkEnabled
        );

        var panel = findLayer(
            frame,
            "bc_panel"
        );

        var artwork = findLayer(
            frame,
            "album_artwork"
        );

        assert.strictEqual(
            panel.visible,
            true
        );

        var content =
            panel.content.content;

        assert.strictEqual(
            content.type,
            "music"
        );

        assert.strictEqual(
            content.musicMetadataVisible,
            true
        );

        assert.strictEqual(
            content.artworkVisible,
            artworkEnabled
        );

        assert.strictEqual(
            content.metadata.title,
            "Midnight Drive"
        );

        assert.strictEqual(
            content.metadata.artist,
            "Night Avenue"
        );

        assert.strictEqual(
            content.metadata.album,
            "After Dark"
        );

        assert.ok(
            findText(frame, "media_title")
        );

        assert.ok(
            findText(frame, "media_artist")
        );

        assert.ok(
            findText(frame, "compact_power")
        );

        assert.strictEqual(
            artwork.visible,
            artworkEnabled
        );

        if (artworkEnabled) {

            assert.strictEqual(

                artwork.content.reference,

                "simulation-artwork-placeholder"
            );

            assert.strictEqual(
                artwork.content.decoded,
                false
            );

            assert.strictEqual(
                artwork.content.textureUploaded,
                false
            );

        } else {

            assert.strictEqual(
                artwork.content,
                null
            );

            assert.strictEqual(
                content.artwork,
                null
            );
        }
    }

    function assertHiddenMedia(frame) {

        assert.strictEqual(
            frame.mediaVisible,
            false
        );

        assert.strictEqual(
            frame.musicMetadataVisible,
            false
        );

        assert.strictEqual(
            frame.artworkVisible,
            false
        );

        var artwork = findLayer(
            frame,
            "album_artwork"
        );

        assert.strictEqual(
            artwork.visible,
            false
        );

        assert.strictEqual(
            artwork.content,
            null
        );

        assert.strictEqual(
            findText(frame, "media_title"),
            null
        );

        assert.strictEqual(
            findText(frame, "media_artist"),
            null
        );
    }

    console.log("");

    console.log(
        "================================"
    );

    console.log(
        "ID7-FullMap v0.12.0"
    );

    console.log(
        "Independent Media Session Integration"
    );

    console.log(
        "Module compatibility: " + VERSION
    );

    console.log(
        "Node.js runtime: " + process.version
    );

    console.log(
        "================================"
    );

    /*
     * Initial stopped state.
     */

    assert.strictEqual(
        session.getStatus().state,
        STATES.STOPPED
    );

    assertFallback(session.tick());

    console.log(
        "PASS: Initial stopped state"
    );

    /*
     * Reject input while inactive.
     */

    assert.strictEqual(

        session.ingestVehicle(

            vehicle.createTestFrame(now)

        ).accepted,

        false
    );

    assert.strictEqual(

        session.ingestMedia(

            media.createTestFrame(now)

        ).accepted,

        false
    );

    assert.strictEqual(

        session.ingestBC(

            bc.createTestEvent(0, now)

        ).accepted,

        false
    );

    console.log(
        "PASS: Inactive input rejection"
    );

    /*
     * Controlled session initialization.
     */

    assert.strictEqual(
        session.start(),
        true
    );

    assert.strictEqual(
        session.getStatus().state,
        STATES.INITIALIZING
    );

    var frame = refresh();

    assertFallback(frame);

    for (var i = 0; i < 11; i++) {

        now += 250;

        assertFallback(refresh());
    }

    now += 250;

    frame = refresh();

    assertActive(frame);

    console.log(
        "PASS: Controlled startup recovery"
    );

    /*
     * Fresh frame sequencing.
     */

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

    console.log(
        "PASS: Fresh frame generation"
    );

    /*
     * Extended telemetry propagation.
     */

    assert.strictEqual(
        frame.extendedTelemetry.gLong,
        0.12
    );

    assert.strictEqual(
        frame.extendedTelemetry.gLat,
        0.08
    );

    assert.strictEqual(
        frame.extendedTelemetry.tripKm,
        38.5
    );

    assert.strictEqual(
        frame.extendedTelemetry.averageSpeedKmh,
        62.8
    );

    assert.strictEqual(
        frame.extendedTelemetry.electricPowerKw,
        28
    );

    assert.strictEqual(
        frame.extendedTelemetry.torqueNm,
        180
    );

    assert.strictEqual(
        frame.extendedTelemetry.rpm,
        1650
    );

    assert.strictEqual(
        frame.extendedTelemetry.batteryTempC,
        24
    );

    console.log(
        "PASS: Extended session telemetry"
    );

    /*
     * Music and artwork integration.
     */

    session.setBCMode(1);

    session.setArtworkEnabled(true);

    frame = session.tick();

    assertMusic(frame, true);

    var originalMetadata = clone(

        findLayer(
            frame,
            "bc_panel"
        ).content.content.metadata
    );

    var originalVisibleCount =
        frame.visibleLayerCount;

    console.log(
        "PASS: Music session integration"
    );

    /*
     * Disable only artwork.
     */

    session.setArtworkEnabled(false);

    frame = session.tick();

    assertMusic(frame, false);

    assert.deepStrictEqual(

        findLayer(
            frame,
            "bc_panel"
        ).content.content.metadata,

        originalMetadata
    );

    assert.strictEqual(
        frame.visibleLayerCount,
        originalVisibleCount - 1
    );

    console.log(
        "PASS: Independent artwork disable"
    );

    /*
     * Restore artwork without changing
     * the current music metadata.
     */

    session.setArtworkEnabled(true);

    frame = session.tick();

    assertMusic(frame, true);

    assert.deepStrictEqual(

        findLayer(
            frame,
            "bc_panel"
        ).content.content.metadata,

        originalMetadata
    );

    console.log(
        "PASS: Independent artwork restoration"
    );

    /*
     * Independent navigation visibility.
     */

    session.setArtworkEnabled(false);

    session.setNavigationEnabled(false);

    frame = session.tick();

    assertMusic(frame, false);

    assert.strictEqual(
        frame.navigationVisible,
        false
    );

    assert.strictEqual(

        findLayer(
            frame,
            "navigation_map"
        ).visible,

        false
    );

    assert.strictEqual(
        frame.gaugesVisible,
        true
    );

    session.setNavigationEnabled(true);

    frame = session.tick();

    assertMusic(frame, false);

    assert.strictEqual(
        frame.navigationVisible,
        true
    );

    console.log(
        "PASS: Independent navigation visibility"
    );

    /*
     * All five themes, six BC modes
     * and two artwork preferences.
     */

    var combinations = 0;

    for (var theme = 0; theme < 5; theme++) {

        assert.strictEqual(
            session.setTheme(theme),
            true
        );

        for (var mode = 0; mode < 6; mode++) {

            assert.strictEqual(
                session.setBCMode(mode),
                true
            );

            for (var art = 0; art < 2; art++) {

                session.setArtworkEnabled(
                    art === 1
                );

                frame = session.tick();

                assertActive(frame);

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

                if (mode === 1) {

                    assertMusic(
                        frame,
                        art === 1
                    );

                } else {

                    assertHiddenMedia(frame);
                }

                combinations++;
            }
        }
    }

    assert.strictEqual(
        combinations,
        60
    );

    console.log(
        "PASS: All 60 graphics combinations"
    );

    /*
     * BC counter integration.
     */

    session.setBCMode(0);

    session.setArtworkEnabled(true);

    session.ingestBC(
        bc.createTestEvent(0, now)
    );

    now += 300;

    refresh();

    var event = session.ingestBC(
        bc.createTestEvent(1, now)
    );

    assert.strictEqual(
        event.changed,
        true
    );

    frame = session.tick();

    assertMusic(frame, true);

    console.log(
        "PASS: BC counter integration"
    );

    /*
     * Artwork preference persists
     * across BC mode changes.
     */

    session.setArtworkEnabled(false);

    session.setBCMode(0);

    frame = session.tick();

    assertHiddenMedia(frame);

    session.setBCMode(1);

    frame = session.tick();

    assertMusic(frame, false);

    console.log(
        "PASS: Artwork preference persistence"
    );

    /*
     * Media expiration does not suppress
     * valid simulated vehicle gauges.
     */

    for (
        var stale = 0;
        stale < 61;
        stale++
    ) {

        now += 250;

        frame = refresh(false);
    }

    assertActive(frame);

    assertHiddenMedia(frame);

    assert.strictEqual(
        frame.navigationVisible,
        true
    );

    assert.ok(
        findText(frame, "compact_power")
    );

    console.log(
        "PASS: Independent media expiration"
    );

    frame = refresh();

    assertMusic(frame, false);

    console.log(
        "PASS: Independent media recovery"
    );

    /*
     * Warning suppression clears
     * all custom session content.
     */

    var warning =
        vehicle.createTestFrame(now);

    warning.values.warningActive = true;

    session.ingestVehicle(warning);

    assertFallback(
        session.tick()
    );

    assert.strictEqual(

        session.getStatus()
            .lastFrameVisibility
            .musicMetadataVisible,

        false
    );

    console.log(
        "PASS: Warning suppression"
    );

    frame = recover();

    assertMusic(frame, false);

    console.log(
        "PASS: Warning recovery"
    );

    /*
     * Renderer failure.
     */

    session.reportRenderer(false);

    assert.strictEqual(

        session.getStatus()
            .lastFrameVisibility
            .customDisplayVisible,

        false
    );

    assertFallback(
        session.tick()
    );

    frame = recover();

    assertMusic(frame, false);

    console.log(
        "PASS: Renderer failure and recovery"
    );

    /*
     * Connection failure.
     */

    session.reportConnection(false);

    assertFallback(
        session.tick()
    );

    frame = recover();

    assertMusic(frame, false);

    console.log(
        "PASS: Connection failure and recovery"
    );

    /*
     * Stale vehicle telemetry.
     */

    now += 600;

    assertFallback(
        session.tick()
    );

    frame = recover();

    assertMusic(frame, false);

    console.log(
        "PASS: Stale vehicle telemetry"
    );

    /*
     * Session execution gap.
     *
     * Fresh inputs cannot bypass a
     * detected execution gap.
     */

    now += 1100;

    assertFallback(refresh());

    assert.ok(
        session.getStatistics().sessionGaps > 0
    );

    frame = recover();

    assertMusic(frame, false);

    console.log(
        "PASS: Session gap protection"
    );

    /*
     * Clock regression protection.
     */

    now -= 100;

    assertFallback(
        session.tick()
    );

    assert.ok(
        session.getStatistics().clockErrors > 0
    );

    frame = recover();

    assertMusic(frame, false);

    console.log(
        "PASS: Clock regression protection"
    );

    /*
     * Validate last-frame visibility.
     *
     * This is historical status, not an
     * independent real-time watchdog.
     */

    var visibility =
        session.getStatus().lastFrameVisibility;

    assert.strictEqual(
        visibility.customDisplayVisible,
        true
    );

    assert.strictEqual(
        visibility.musicMetadataVisible,
        true
    );

    assert.strictEqual(
        visibility.artworkVisible,
        false
    );

    visibility.artworkVisible = true;

    assert.strictEqual(

        session.getStatus()
            .lastFrameVisibility
            .artworkVisible,

        false
    );

    console.log(
        "PASS: Immutable visibility status"
    );

    /*
     * Test layer-plan consistency using
     * an independent offline bridge.
     */

    var validationBridge =
        bridgeModule.createBridge({
            clock: clock
        });

    function validationRefresh() {

        validationBridge.ingestVehicle(
            vehicle.createTestFrame(now)
        );

        validationBridge.ingestMedia(
            media.createTestFrame(now)
        );

        validationBridge.reportRenderer(true);

        validationBridge.reportConnection(true);

        return validationBridge.renderFrame();
    }

    validationRefresh();

    for (var v = 0; v < 12; v++) {

        now += 250;

        validationRefresh();
    }

    validationBridge.setBCMode(1);

    validationBridge.setArtworkEnabled(true);

    var validPlan =
        layersModule.createLayerPlan(
            validationBridge.renderFrame()
        );

    assert.strictEqual(
        validateLayerPlan(validPlan),
        true
    );

    var invalidPlan = clone(validPlan);

    invalidPlan.artworkVisible = false;

    assert.strictEqual(
        validateLayerPlan(invalidPlan),
        false
    );

    invalidPlan = clone(validPlan);

    invalidPlan.musicMetadataVisible = false;

    assert.strictEqual(
        validateLayerPlan(invalidPlan),
        false
    );

    invalidPlan = clone(validPlan);

    invalidPlan.layers[0].exclusive = true;

    assert.strictEqual(
        validateLayerPlan(invalidPlan),
        false
    );

    invalidPlan = clone(validPlan);

    invalidPlan.layers[0].bounds.x = -100;

    assert.strictEqual(
        validateLayerPlan(invalidPlan),
        false
    );

    invalidPlan = clone(validPlan);

    invalidPlan.layers.pop();

    assert.strictEqual(
        validateLayerPlan(invalidPlan),
        false
    );

    invalidPlan = clone(validPlan);

    invalidPlan.visibleLayerCount++;

    assert.strictEqual(
        validateLayerPlan(invalidPlan),
        false
    );

    console.log(
        "PASS: Layer-plan consistency validation"
    );

    /*
     * Session shutdown.
     */

    assertFallback(
        session.stop()
    );

    assert.strictEqual(
        session.getStatus().state,
        STATES.STOPPED
    );

    console.log(
        "PASS: Session shutdown"
    );

    /*
     * Full restart uses default settings.
     */

    assert.strictEqual(
        session.start(),
        true
    );

    frame = recover();

    assertActive(frame);

    assertHiddenMedia(frame);

    session.setBCMode(1);

    frame = session.tick();

    assertMusic(frame, true);

    console.log(
        "PASS: Session restart"
    );

    /*
     * Manual disable.
     */

    session.setEnabled(false);

    assertFallback(
        session.tick()
    );

    assert.strictEqual(
        session.start(),
        false
    );

    assert.strictEqual(
        session.getStatus().state,
        STATES.DISABLED
    );

    console.log(
        "PASS: Manual session disable"
    );

    /*
     * Controlled manual restart.
     */

    session.setEnabled(true);

    assertFallback(
        session.tick()
    );

    session.start();

    frame = recover();

    assertActive(frame);

    console.log(
        "PASS: Manual session recovery"
    );

    /*
     * Session statistics.
     */

    var stats = session.getStatistics();

    assert.ok(
        stats.previewFrames > 0
    );

    assert.ok(
        stats.fallbackFrames > 0
    );

    assert.ok(
        stats.musicMetadataFrames > 0
    );

    assert.ok(
        stats.artworkFrames > 0
    );

    assert.ok(
        stats.metadataOnlyFrames > 0
    );

    assert.strictEqual(

        stats.musicMetadataFrames,

        stats.artworkFrames +
            stats.metadataOnlyFrames
    );

    console.log(
        "PASS: Independent session statistics"
    );

    /*
     * Transition history.
     */

    assert.ok(
        session.getTransitions().length > 0
    );

    assert.ok(
        session.getTransitions().length <= 100
    );

    console.log(
        "PASS: Session transition history"
    );

    /*
     * Vehicle output restrictions.
     */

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
        frame.factoryFallbackExecuted,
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

    assert.strictEqual(

        getConfiguration()
            .independentWatchdogEnabled,

        false
    );

    console.log(
        "PASS: Vehicle output restrictions"
    );

    /*
     * Complete session reset.
     */

    session.reset();

    stats = session.getStatistics();

    assert.strictEqual(
        stats.ticks,
        0
    );

    assert.strictEqual(
        stats.musicMetadataFrames,
        0
    );

    assert.strictEqual(
        stats.artworkFrames,
        0
    );

    assert.strictEqual(
        stats.metadataOnlyFrames,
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

    assert.strictEqual(

        session.getStatus()
            .lastFrameVisibility
            .customDisplayVisible,

        false
    );

    console.log(
        "PASS: Complete session reset"
    );

    console.log("");

    console.log(
        "================================"
    );

    console.log(
        "GRAPHICS SESSION SUMMARY"
    );

    console.log(
        "================================"
    );

    console.log("Graphics layers: 7");

    console.log("Gauge themes: 5");

    console.log("BC modes: 6");

    console.log("Graphics combinations: 60");

    console.log("Target frame rate: 30 FPS");

    console.log("Recovery delay: 3000 ms");

    console.log("Maximum frame age: 500 ms");

    console.log("Session gap limit: 1000 ms");

    console.log("Extended telemetry: ENABLED");

    console.log("Independent metadata: ENABLED");

    console.log("Independent artwork: ENABLED");

    console.log("Automatic rendering: DISABLED");

    console.log("Independent watchdog: DISABLED");

    console.log("Native output: DISABLED");

    console.log("Vehicle rendering: DISABLED");

    console.log("Factory fallback: UNVERIFIED");

    console.log("RESULT: PASS");
}
