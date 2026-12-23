"use strict";

/*
 * ID7-FullMap v0.12.0
 * Vehicle Safety and Fallback Foundation
 * Independent Media Visibility
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Offline simulation only.
 * Node.js 8 compatible.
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

function isObject(value) {
    return value !== null &&
        typeof value === "object" &&
        !Array.isArray(value);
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
         * must pass evaluation during recovery.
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

/*
 * Independent media visibility.
 *
 * Music metadata must not depend on the
 * album artwork preference.
 */

function resolveMediaVisibility(display, media) {

    var result = {

        mediaVisible: false,

        musicMetadataVisible: false,

        artworkVisible: false
    };

    if (
        !isObject(display) ||
        display.simulationOnly !== true ||
        display.vehicleOutputAllowed !== false ||
        display.simulationHealthy !== true ||
        !isObject(display.bcMode) ||
        display.bcMode.id !== 1 ||
        display.musicPanelVisible !== true
    ) {

        return result;
    }

    if (
        !isObject(media) ||
        media.visible !== true ||
        media.simulationOnly !== true ||
        media.vehicleOutputAllowed !== false
    ) {

        return result;
    }

    result.mediaVisible = true;

    result.musicMetadataVisible = true;

    /*
     * Artwork is independently controlled.
     *
     * This only permits an offline artwork
     * reference. It does not verify decoding
     * or authorize a texture upload.
     */

    result.artworkVisible =

        display.albumArtworkVisible === true &&

        isObject(media.artwork) &&

        (
            media.artwork.type === "placeholder" ||
            media.artwork.type === "image"
        );

    return result;
}

/*
 * Return an independent media model.
 *
 * Disabled artwork is removed from the
 * returned model rather than simply hidden
 * using a visual preference.
 */

function prepareMedia(media, visibility) {

    if (
        !visibility ||
        visibility.musicMetadataVisible !== true ||
        !isObject(media)
    ) {

        return null;
    }

    var output = copy(media);

    output.visible = true;

    output.musicMetadataVisible = true;

    output.artworkVisible =
        visibility.artworkVisible === true;

    if (!output.artworkVisible) {
        output.artwork = null;
    }

    output.simulationOnly = true;

    output.vehicleOutputAllowed = false;

    return output;
}

function createSafeDisplay(
    guard,
    snapshot,
    display,
    media
) {

    /*
     * Evaluate immediately before preparing
     * the offline display model.
     */

    var status = guard.evaluate(snapshot);

    var allowed =

        status.previewEligibleAtLastEvaluation === true &&

        isObject(display) &&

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

            musicMetadataVisible: false,

            artworkVisible: false,

            display: null,

            media: null,

            guard: status,

            factoryFallbackRequired: true,

            factoryFallbackVerified: false,

            factoryFallbackExecuted: false,

            vehicleOutputAllowed: false
        };
    }

    var visibility =
        resolveMediaVisibility(
            display,
            media
        );

    var safeMedia =
        prepareMedia(
            media,
            visibility
        );

    return {

        mode: "simulation-preview",

        simulationOnly: true,

        customDisplayVisible: true,

        navigationVisible:
            display.navigationVisible === true,

        gaugesVisible: true,

        /*
         * Media visibility now represents
         * available music metadata.
         */

        mediaVisible:
            visibility.mediaVisible,

        musicMetadataVisible:
            visibility.musicMetadataVisible,

        /*
         * Artwork visibility is independent
         * of the music metadata.
         */

        artworkVisible:
            visibility.artworkVisible,

        display: copy(display),

        media: safeMedia,

        guard: status,

        factoryFallbackRequired: true,

        factoryFallbackVerified: false,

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

        independentMediaVisibility: true,

        independentArtworkVisibility: true,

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

    resolveMediaVisibility:
        resolveMediaVisibility,

    getConfiguration:
        getConfiguration,

    canRenderOnVehicle:
        canRenderOnVehicle
};

/*
 * Standalone offline regression tests.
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

    function renderPreferences(preferences) {

        var snapshot = store.snapshot();

        var display =
            profile.createDisplayModel(
                snapshot,
                preferences
            );

        return createSafeDisplay(
            guard,
            snapshot,
            display,
            music.display()
        );
    }

    console.log("");

    console.log(
        "ID7-FullMap v0.12.0"
    );

    console.log(
        "Independent Media Visibility"
    );

    console.log(
        "Module compatibility: " + VERSION
    );

    console.log(
        "Node.js runtime: " + process.version
    );

    console.log("--------------------------------");

    /*
     * Existing initial state and recovery.
     */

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

    console.log(
        "PASS: Initial state and recovery"
    );

    /*
     * Music with artwork enabled.
     */

    var output = renderPreferences({

        theme: 0,

        bcMode: 1,

        albumArtworkEnabled: true
    });

    assert.strictEqual(
        output.customDisplayVisible,
        true
    );

    assert.strictEqual(
        output.navigationVisible,
        true
    );

    assert.strictEqual(
        output.gaugesVisible,
        true
    );

    assert.strictEqual(
        output.mediaVisible,
        true
    );

    assert.strictEqual(
        output.musicMetadataVisible,
        true
    );

    assert.strictEqual(
        output.artworkVisible,
        true
    );

    assert.ok(output.media.artwork);

    assert.strictEqual(
        output.media.title,
        "Midnight Drive"
    );

    assert.strictEqual(
        output.vehicleOutputAllowed,
        false
    );

    assert.strictEqual(
        output.factoryFallbackRequired,
        true
    );

    console.log(
        "PASS: Music with artwork enabled"
    );

    /*
     * Music with artwork disabled.
     *
     * Metadata and playback information
     * must remain available.
     */

    var originalMedia = music.display();

    output = renderPreferences({

        theme: 0,

        bcMode: 1,

        albumArtworkEnabled: false
    });

    assert.strictEqual(
        output.customDisplayVisible,
        true
    );

    assert.strictEqual(
        output.gaugesVisible,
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
        output.musicMetadataVisible,
        true
    );

    assert.strictEqual(
        output.artworkVisible,
        false
    );

    assert.strictEqual(
        output.media.artwork,
        null
    );

    assert.strictEqual(
        output.media.title,
        originalMedia.title
    );

    assert.strictEqual(
        output.media.artist,
        originalMedia.artist
    );

    assert.strictEqual(
        output.media.album,
        originalMedia.album
    );

    assert.strictEqual(
        output.media.elapsed,
        originalMedia.elapsed
    );

    assert.strictEqual(
        output.media.duration,
        originalMedia.duration
    );

    assert.strictEqual(
        output.media.progress,
        originalMedia.progress
    );

    assert.strictEqual(
        output.media.playing,
        originalMedia.playing
    );

    console.log(
        "PASS: Music metadata without artwork"
    );

    /*
     * Re-enable artwork without losing
     * the current music information.
     */

    output = renderPreferences({

        bcMode: 1,

        albumArtworkEnabled: true
    });

    assert.strictEqual(
        output.musicMetadataVisible,
        true
    );

    assert.strictEqual(
        output.artworkVisible,
        true
    );

    assert.ok(output.media.artwork);

    assert.strictEqual(
        output.media.title,
        originalMedia.title
    );

    console.log(
        "PASS: Artwork preference restoration"
    );

    /*
     * Music must only be visible in Music BC.
     */

    for (var mode = 0; mode < 6; mode++) {

        if (mode === 1) {
            continue;
        }

        output = renderPreferences({

            bcMode: mode,

            albumArtworkEnabled: true
        });

        assert.strictEqual(
            output.customDisplayVisible,
            true
        );

        assert.strictEqual(
            output.mediaVisible,
            false
        );

        assert.strictEqual(
            output.musicMetadataVisible,
            false
        );

        assert.strictEqual(
            output.artworkVisible,
            false
        );

        assert.strictEqual(
            output.media,
            null
        );
    }

    console.log(
        "PASS: Music BC isolation"
    );

    /*
     * Test all 30 theme and BC combinations.
     * Validate both artwork preferences.
     */

    var combinations = 0;

    for (var theme = 0; theme < 5; theme++) {

        for (var bc = 0; bc < 6; bc++) {

            for (var art = 0; art < 2; art++) {

                output = renderPreferences({

                    theme: theme,

                    bcMode: bc,

                    albumArtworkEnabled:
                        art === 1
                });

                assert.strictEqual(
                    output.customDisplayVisible,
                    true
                );

                assert.strictEqual(
                    output.musicMetadataVisible,
                    bc === 1
                );

                assert.strictEqual(
                    output.artworkVisible,
                    bc === 1 && art === 1
                );

                assert.strictEqual(
                    output.vehicleOutputAllowed,
                    false
                );

                combinations++;
            }
        }
    }

    assert.strictEqual(
        combinations,
        60
    );

    console.log(
        "PASS: All 60 visibility combinations"
    );

    /*
     * Missing artwork must not remove
     * valid music metadata.
     */

    var snapshot = store.snapshot();

    var display =
        profile.createDisplayModel(
            snapshot,
            {
                theme: 0,
                bcMode: 1,
                albumArtworkEnabled: true
            }
        );

    var noArtwork = music.display();

    noArtwork.artwork = null;

    output = createSafeDisplay(

        guard,

        snapshot,

        display,

        noArtwork
    );

    assert.strictEqual(
        output.mediaVisible,
        true
    );

    assert.strictEqual(
        output.musicMetadataVisible,
        true
    );

    assert.strictEqual(
        output.artworkVisible,
        false
    );

    assert.strictEqual(
        output.media.artwork,
        null
    );

    console.log(
        "PASS: Missing artwork handling"
    );

    /*
     * Unsupported artwork types must not
     * affect valid metadata.
     */

    var invalidArtwork = music.display();

    invalidArtwork.artwork = {
        type: "unsupported"
    };

    output = createSafeDisplay(

        guard,

        snapshot,

        display,

        invalidArtwork
    );

    assert.strictEqual(
        output.musicMetadataVisible,
        true
    );

    assert.strictEqual(
        output.artworkVisible,
        false
    );

    assert.strictEqual(
        output.media.artwork,
        null
    );

    console.log(
        "PASS: Unsupported artwork handling"
    );

    /*
     * Missing media must not disable
     * the simulated gauges or map.
     */

    output = createSafeDisplay(

        guard,

        snapshot,

        display,

        null
    );

    assert.strictEqual(
        output.customDisplayVisible,
        true
    );

    assert.strictEqual(
        output.gaugesVisible,
        true
    );

    assert.strictEqual(
        output.mediaVisible,
        false
    );

    assert.strictEqual(
        output.musicMetadataVisible,
        false
    );

    assert.strictEqual(
        output.artworkVisible,
        false
    );

    assert.strictEqual(
        output.media,
        null
    );

    console.log(
        "PASS: Missing media isolation"
    );

    /*
     * Unavailable media must remain hidden.
     */

    var unavailableMedia = music.display();

    unavailableMedia.visible = false;

    output = createSafeDisplay(

        guard,

        snapshot,

        display,

        unavailableMedia
    );

    assert.strictEqual(
        output.mediaVisible,
        false
    );

    assert.strictEqual(
        output.artworkVisible,
        false
    );

    assert.strictEqual(
        output.customDisplayVisible,
        true
    );

    console.log(
        "PASS: Unavailable media isolation"
    );

    /*
     * Reject media claiming non-simulation
     * sources or vehicle output permission.
     */

    var unsafeMedia = music.display();

    unsafeMedia.simulationOnly = false;

    output = createSafeDisplay(

        guard,

        snapshot,

        display,

        unsafeMedia
    );

    assert.strictEqual(
        output.mediaVisible,
        false
    );

    assert.strictEqual(
        output.artworkVisible,
        false
    );

    unsafeMedia = music.display();

    unsafeMedia.vehicleOutputAllowed = true;

    output = createSafeDisplay(

        guard,

        snapshot,

        display,

        unsafeMedia
    );

    assert.strictEqual(
        output.musicMetadataVisible,
        false
    );

    assert.strictEqual(
        output.artworkVisible,
        false
    );

    console.log(
        "PASS: Media output restrictions"
    );

    /*
     * Verify artwork suppression does not
     * mutate the original media model.
     */

    var sourceMedia = music.display();

    var sourceCopy = copy(sourceMedia);

    var noArtworkDisplay =
        profile.createDisplayModel(
            snapshot,
            {
                bcMode: 1,
                albumArtworkEnabled: false
            }
        );

    output = createSafeDisplay(

        guard,

        snapshot,

        noArtworkDisplay,

        sourceMedia
    );

    assert.deepStrictEqual(
        sourceMedia,
        sourceCopy
    );

    assert.strictEqual(
        output.media.artwork,
        null
    );

    assert.ok(sourceMedia.artwork);

    output.media.title = "Modified title";

    assert.strictEqual(
        sourceMedia.title,
        originalMedia.title
    );

    console.log(
        "PASS: Independent media output"
    );

    /*
     * Navigation preference remains
     * independent of music and artwork.
     */

    output = renderPreferences({

        bcMode: 1,

        navigationEnabled: false,

        albumArtworkEnabled: false
    });

    assert.strictEqual(
        output.navigationVisible,
        false
    );

    assert.strictEqual(
        output.musicMetadataVisible,
        true
    );

    assert.strictEqual(
        output.artworkVisible,
        false
    );

    console.log(
        "PASS: Independent navigation preference"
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
        output.musicMetadataVisible,
        false
    );

    assert.strictEqual(
        output.artworkVisible,
        false
    );

    assert.strictEqual(
        output.media,
        null
    );

    assert.strictEqual(
        recover().state,
        STATES.PREVIEW
    );

    console.log(
        "PASS: Warning suppresses all media"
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

    output = renderPreferences({

        bcMode: 1,

        albumArtworkEnabled: true
    });

    assert.strictEqual(
        output.musicMetadataVisible,
        false
    );

    assert.strictEqual(
        output.artworkVisible,
        false
    );

    assert.strictEqual(
        recover().state,
        STATES.PREVIEW
    );

    console.log(
        "PASS: Stale telemetry suppression"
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

    console.log(
        "PASS: Cached snapshot detection"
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

    output = renderPreferences({
        bcMode: 1
    });

    assert.strictEqual(
        output.musicMetadataVisible,
        false
    );

    assert.strictEqual(
        output.artworkVisible,
        false
    );

    assert.strictEqual(
        recover().state,
        STATES.PREVIEW
    );

    console.log(
        "PASS: Renderer failure suppression"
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

    output = renderPreferences({
        bcMode: 1
    });

    assert.strictEqual(
        output.musicMetadataVisible,
        false
    );

    assert.strictEqual(
        output.artworkVisible,
        false
    );

    assert.strictEqual(
        recover().state,
        STATES.PREVIEW
    );

    console.log(
        "PASS: Connection loss suppression"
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

    console.log(
        "PASS: Heartbeat timeout"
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

    output = renderPreferences({
        bcMode: 1
    });

    assert.strictEqual(
        output.musicMetadataVisible,
        false
    );

    assert.strictEqual(
        output.artworkVisible,
        false
    );

    console.log(
        "PASS: Ignition validation"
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

    console.log(
        "PASS: Live telemetry restrictions"
    );

    /*
     * Manual disable.
     */

    guard.setEnabled(false);

    assert.strictEqual(
        refresh().state,
        STATES.DISABLED
    );

    output = renderPreferences({
        bcMode: 1
    });

    assert.strictEqual(
        output.customDisplayVisible,
        false
    );

    assert.strictEqual(
        output.musicMetadataVisible,
        false
    );

    assert.strictEqual(
        output.artworkVisible,
        false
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

    console.log(
        "PASS: Manual disable and recovery"
    );

    /*
     * Music without artwork must remain
     * available after controlled recovery.
     */

    output = renderPreferences({

        bcMode: 1,

        albumArtworkEnabled: false
    });

    assert.strictEqual(
        output.musicMetadataVisible,
        true
    );

    assert.strictEqual(
        output.artworkVisible,
        false
    );

    assert.strictEqual(
        output.media.title,
        "Midnight Drive"
    );

    console.log(
        "PASS: Independent media after recovery"
    );

    /*
     * Existing transition history and
     * vehicle output restrictions.
     */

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

    assert.strictEqual(
        output.vehicleOutputAllowed,
        false
    );

    assert.strictEqual(
        output.factoryFallbackVerified,
        false
    );

    assert.strictEqual(
        output.factoryFallbackExecuted,
        false
    );

    guard.reset();

    assert.strictEqual(
        guard.getStatus().state,
        STATES.INITIALIZING
    );

    console.log(
        "PASS: Reset and transition history"
    );

    console.log(
        "PASS: Vehicle output restrictions"
    );

    console.log("");

    console.log(
        "================================"
    );

    console.log(
        "VEHICLE GUARD SUMMARY"
    );

    console.log(
        "================================"
    );

    console.log("Gauge themes: 5");

    console.log("BC modes: 6");

    console.log("Visibility combinations: 60");

    console.log("Independent metadata: ENABLED");

    console.log("Independent artwork: ENABLED");

    console.log("Recovery delay: 3000 ms");

    console.log("Renderer timeout: 1000 ms");

    console.log("Connection timeout: 1000 ms");

    console.log("Simulation only: YES");

    console.log("Live telemetry: UNVERIFIED");

    console.log("Vehicle rendering: DISABLED");

    console.log("Factory fallback: UNVERIFIED");

    console.log("RESULT: PASS");
}
