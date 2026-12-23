"use strict";

/*
 * ID7-FullMap v0.12.0
 * Independent Media Adapter Integration
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Offline simulation only.
 * Node.js 8 compatible syntax.
 * No vehicle communication.
 */

var vehicle = require("./vehicle_adapter");
var bc = require("./bc_adapter");
var media = require("./media_adapter");
var profile = require("./vehicle_profile");
var safety = require("./vehicle_guard");

var VERSION = "0.10.0";

function getConfiguration() {
    return {
        version: VERSION,
        runtimeTarget: "Node.js 8.16.2",
        displayWidth: 1920,
        displayHeight: 720,
        themeCount: 5,
        bcModeCount: 6,

        independentMediaVisibility: true,
        independentArtworkVisibility: true,

        simulationOnly: true,
        liveInputEnabled: false,
        nativeOutputEnabled: false,
        vehicleOutputAllowed: false,
        factoryFallbackVerified: false
    };
}

function createPreferences() {
    return {
        theme: 0,
        bcMode: 0,
        accent: "auto",
        nightMode: true,
        navigationEnabled: true,
        artworkEnabled: true
    };
}

function createStatistics() {
    return {
        vehicleFrames: 0,
        bcEvents: 0,
        mediaFrames: 0,
        renderedFrames: 0,
        previewFrames: 0,
        fallbackFrames: 0,

        musicMetadataFrames: 0,
        artworkFrames: 0,
        metadataOnlyFrames: 0
    };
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

function createRenderer(options) {

    options = options || {};

    var clock =
        typeof options.clock === "function"
            ? options.clock
            : Date.now;

    var vehicleAdapter = vehicle.createAdapter({
        clock: clock
    });

    var bcAdapter = bc.createAdapter({
        clock: clock
    });

    var mediaAdapter = media.createAdapter({
        clock: clock
    });

    var guard = safety.createGuard({
        clock: clock
    });

    var preferences = createPreferences();

    var statistics = createStatistics();

    var enabled = true;

    function ingestVehicle(frame) {

        if (!enabled) {
            return {
                accepted: false,
                reason: "disabled"
            };
        }

        statistics.vehicleFrames++;

        return vehicleAdapter.ingest(frame);
    }

    function ingestBC(event) {

        if (!enabled) {
            return {
                accepted: false,
                reason: "disabled"
            };
        }

        statistics.bcEvents++;

        var result = bcAdapter.ingest(event);

        if (result.accepted) {
            preferences.bcMode = result.mode.id;
        }

        return result;
    }

    function ingestMedia(frame) {

        if (!enabled) {
            return {
                accepted: false,
                reason: "disabled"
            };
        }

        statistics.mediaFrames++;

        return mediaAdapter.ingest(frame);
    }

    function reportRenderer(healthy) {

        guard.reportRenderer(
            enabled && healthy === true
        );
    }

    function reportConnection(healthy) {

        guard.reportConnection(
            enabled && healthy === true
        );
    }

    function setTheme(theme) {

        if (!profile.getTheme(theme)) {
            return false;
        }

        preferences.theme = theme;

        return true;
    }

    function setBCMode(mode) {

        if (!bcAdapter.setMode(mode)) {
            return false;
        }

        preferences.bcMode = mode;

        return true;
    }

    function setAccent(accent) {

        var allowed = [
            "auto",
            "iceBlue",
            "white",
            "red",
            "green"
        ];

        if (allowed.indexOf(accent) === -1) {
            return false;
        }

        preferences.accent = accent;

        return true;
    }

    function setNightMode(value) {

        preferences.nightMode =
            value === true;
    }

    function setNavigationEnabled(value) {

        preferences.navigationEnabled =
            value === true;
    }

    function setArtworkEnabled(value) {

        preferences.artworkEnabled =
            value === true;
    }

    function getPreferences() {

        return copy(preferences);
    }

    /*
     * Preserve the v0.11.1 preference
     * compatibility fix.
     *
     * The adapter uses artworkEnabled.
     * The vehicle profile expects
     * albumArtworkEnabled.
     */

    function getProfilePreferences() {

        return {
            theme: preferences.theme,

            bcMode: preferences.bcMode,

            accent: preferences.accent,

            nightMode: preferences.nightMode,

            navigationEnabled:
                preferences.navigationEnabled,

            albumArtworkEnabled:
                preferences.artworkEnabled
        };
    }

    /*
     * Prepare independent media output.
     *
     * Music metadata is not dependent
     * on the artwork preference.
     *
     * Disabled artwork must not remain
     * in the returned media payload.
     */

    function prepareMediaOutput(
        output,
        visible
    ) {

        var result = {
            mediaVisible: false,
            musicMetadataVisible: false,
            artworkVisible: false,
            media: null
        };

        if (
            !visible ||
            preferences.bcMode !== 1 ||
            !isObject(output) ||
            output.mediaVisible !== true ||
            output.musicMetadataVisible !== true ||
            !isObject(output.media) ||
            output.media.visible !== true ||
            output.media.simulationOnly !== true ||
            output.media.vehicleOutputAllowed !== false
        ) {
            return result;
        }

        result.mediaVisible = true;

        result.musicMetadataVisible = true;

        result.artworkVisible =

            preferences.artworkEnabled === true &&

            output.artworkVisible === true &&

            output.media.artworkVisible === true &&

            isObject(output.media.artwork) &&

            (
                output.media.artwork.type ===
                    "placeholder" ||

                output.media.artwork.type ===
                    "image"
            );

        result.media = copy(output.media);

        result.media.visible = true;

        result.media.musicMetadataVisible = true;

        result.media.artworkVisible =
            result.artworkVisible;

        if (!result.artworkVisible) {

            result.media.artwork = null;
        }

        result.media.simulationOnly = true;

        result.media.vehicleOutputAllowed = false;

        return result;
    }

    function renderFrame() {

        statistics.renderedFrames++;

        /*
         * Always request a fresh snapshot.
         */

        var snapshot =
            vehicleAdapter.snapshot();

        var display =
            profile.createDisplayModel(
                snapshot,
                getProfilePreferences()
            );

        var mediaDisplay =
            mediaAdapter.display();

        var output =
            safety.createSafeDisplay(
                guard,
                snapshot,
                display,
                mediaDisplay
            );

        var visible =

            enabled &&

            output.customDisplayVisible === true &&

            output.simulationOnly === true &&

            output.vehicleOutputAllowed === false;

        var mediaOutput =
            prepareMediaOutput(
                output,
                visible
            );

        if (visible) {

            statistics.previewFrames++;

        } else {

            statistics.fallbackFrames++;
        }

        if (mediaOutput.musicMetadataVisible) {

            statistics.musicMetadataFrames++;
        }

        if (mediaOutput.artworkVisible) {

            statistics.artworkFrames++;
        }

        if (
            mediaOutput.musicMetadataVisible &&
            !mediaOutput.artworkVisible
        ) {

            statistics.metadataOnlyFrames++;
        }

        return {

            version: VERSION,

            timestamp: clock(),

            mode: visible
                ? "simulation-preview"
                : "factory-fallback-required",

            width: 1920,

            height: 720,

            simulationOnly: true,

            customDisplayVisible: visible,

            gaugesVisible:

                visible &&

                output.gaugesVisible === true,

            navigationVisible:

                visible &&

                output.navigationVisible === true,

            /*
             * Existing mediaVisible field
             * now represents metadata visibility.
             */

            mediaVisible:
                mediaOutput.mediaVisible,

            musicMetadataVisible:
                mediaOutput.musicMetadataVisible,

            artworkVisible:
                mediaOutput.artworkVisible,

            display: visible
                ? output.display
                : null,

            media: mediaOutput.media,

            guard: output.guard,

            nativeOutputEnabled: false,

            vehicleOutputAllowed: false,

            factoryFallbackRequired: true,

            factoryFallbackVerified: false,

            factoryFallbackExecuted: false
        };
    }

    function getStatistics() {

        return copy(statistics);
    }

    function getStatus() {

        return {

            version: VERSION,

            enabled: enabled,

            preferences: getPreferences(),

            vehicle: vehicleAdapter.getStatus(),

            bc: bcAdapter.getStatus(),

            media: mediaAdapter.getStatus(),

            guard: guard.getStatus(),

            statistics: getStatistics(),

            independentMediaVisibility: true,

            independentArtworkVisibility: true,

            simulationOnly: true,

            connectedToVehicle: false,

            nativeOutputEnabled: false,

            vehicleOutputAllowed: false,

            factoryFallbackVerified: false
        };
    }

    function setEnabled(value) {

        enabled = value === true;

        vehicleAdapter.reset();

        bcAdapter.setEnabled(enabled);

        mediaAdapter.setEnabled(enabled);

        /*
         * Preserve display preferences
         * while resetting the BC mode.
         */

        preferences.bcMode = 0;

        guard.reset();

        guard.setEnabled(enabled);

        return enabled;
    }

    function reset() {

        enabled = true;

        vehicleAdapter.reset();

        bcAdapter.reset();

        mediaAdapter.reset();

        guard.reset();

        preferences = createPreferences();

        statistics = createStatistics();
    }

    return {

        ingestVehicle: ingestVehicle,

        ingestBC: ingestBC,

        ingestMedia: ingestMedia,

        reportRenderer: reportRenderer,

        reportConnection: reportConnection,

        setTheme: setTheme,

        setBCMode: setBCMode,

        setAccent: setAccent,

        setNightMode: setNightMode,

        setNavigationEnabled:
            setNavigationEnabled,

        setArtworkEnabled:
            setArtworkEnabled,

        getPreferences: getPreferences,

        renderFrame: renderFrame,

        getStatistics: getStatistics,

        getStatus: getStatus,

        setEnabled: setEnabled,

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

    createRenderer: createRenderer,

    canConnectToVehicle: canConnectToVehicle,

    canRenderOnVehicle: canRenderOnVehicle
};

/*
 * Standalone offline regression tests.
 */

if (require.main === module) {

    var assert = require("assert");

    var now = 1000;

    var renderer = createRenderer({

        clock: function() {
            return now;
        }
    });

    function refresh() {

        assert.strictEqual(

            renderer.ingestVehicle(
                vehicle.createTestFrame(now)
            ).accepted,

            true
        );

        assert.strictEqual(

            renderer.ingestMedia(
                media.createTestFrame(now)
            ).accepted,

            true
        );

        renderer.reportRenderer(true);

        renderer.reportConnection(true);

        return renderer.renderFrame();
    }

    function recover() {

        var frame = refresh();

        for (var i = 0; i < 12; i++) {

            now += 250;

            frame = refresh();
        }

        return frame;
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

        assert.strictEqual(
            frame.media,
            null
        );
    }

    function assertFallback(frame) {

        assert.strictEqual(
            frame.customDisplayVisible,
            false
        );

        assert.strictEqual(
            frame.gaugesVisible,
            false
        );

        assert.strictEqual(
            frame.navigationVisible,
            false
        );

        assert.strictEqual(
            frame.display,
            null
        );

        assertHiddenMedia(frame);

        assert.strictEqual(
            frame.factoryFallbackRequired,
            true
        );

        assert.strictEqual(
            frame.factoryFallbackExecuted,
            false
        );

        assert.strictEqual(
            frame.vehicleOutputAllowed,
            false
        );
    }

    function assertMusic(frame, artwork) {

        assert.strictEqual(
            frame.customDisplayVisible,
            true
        );

        assert.strictEqual(
            frame.gaugesVisible,
            true
        );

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
            artwork
        );

        assert.strictEqual(
            frame.media.title,
            "Midnight Drive"
        );

        assert.strictEqual(
            frame.media.artist,
            "Night Avenue"
        );

        assert.strictEqual(
            frame.media.album,
            "After Dark"
        );

        assert.strictEqual(
            frame.media.musicMetadataVisible,
            true
        );

        assert.strictEqual(
            frame.media.artworkVisible,
            artwork
        );

        if (artwork) {

            assert.ok(frame.media.artwork);

            assert.strictEqual(
                frame.media.artwork.type,
                "placeholder"
            );

        } else {

            assert.strictEqual(
                frame.media.artwork,
                null
            );
        }
    }

    console.log("");

    console.log(
        "================================"
    );

    console.log(
        "ID7-FullMap v0.12.0"
    );

    console.log(
        "Independent Media Adapter Integration"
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
     * Initial protected state.
     */

    var frame = renderer.renderFrame();

    assertFallback(frame);

    console.log(
        "PASS: Initial fallback decision"
    );

    /*
     * Controlled recovery.
     */

    frame = recover();

    assert.strictEqual(
        frame.customDisplayVisible,
        true
    );

    assert.strictEqual(
        frame.gaugesVisible,
        true
    );

    assert.strictEqual(
        frame.navigationVisible,
        true
    );

    assert.strictEqual(
        frame.display.speed.text,
        "54"
    );

    assert.strictEqual(
        frame.display.battery.text,
        "67%"
    );

    console.log(
        "PASS: Vehicle data integration"
    );

    /*
     * Verify extended telemetry is preserved.
     */

    assert.ok(
        frame.display.extendedTelemetry
    );

    assert.strictEqual(
        frame.display.extendedTelemetry
            .acceleration.longitudinal.value,
        0.12
    );

    assert.strictEqual(
        frame.display.extendedTelemetry
            .performance.torqueNm.value,
        180
    );

    assert.strictEqual(
        frame.display.extendedTelemetry
            .performance.engineRPM.value,
        1650
    );

    console.log(
        "PASS: Extended telemetry preservation"
    );

    /*
     * Validate all five gauge themes.
     */

    for (var theme = 0; theme < 5; theme++) {

        assert.strictEqual(
            renderer.setTheme(theme),
            true
        );

        frame = renderer.renderFrame();

        assert.strictEqual(
            frame.display.theme.id,
            theme
        );
    }

    assert.strictEqual(
        renderer.setTheme(99),
        false
    );

    console.log(
        "PASS: All five gauge themes"
    );

    /*
     * BC button simulation.
     */

    renderer.setBCMode(0);

    renderer.ingestBC(
        bc.createTestEvent(0, now)
    );

    for (var mode = 1; mode <= 6; mode++) {

        now += 300;

        refresh();

        var result = renderer.ingestBC(
            bc.createTestEvent(mode, now)
        );

        assert.strictEqual(
            result.changed,
            true
        );

        frame = renderer.renderFrame();

        assert.strictEqual(
            frame.display.bcMode.id,
            mode % 6
        );
    }

    console.log(
        "PASS: BC button integration"
    );

    /*
     * Music with artwork enabled.
     */

    renderer.setBCMode(1);

    renderer.setArtworkEnabled(true);

    frame = renderer.renderFrame();

    assertMusic(frame, true);

    assert.strictEqual(
        frame.display.albumArtworkVisible,
        true
    );

    assert.strictEqual(
        renderer.getPreferences().artworkEnabled,
        true
    );

    console.log(
        "PASS: Music with artwork enabled"
    );

    /*
     * Capture current metadata before
     * disabling artwork.
     */

    var originalMedia = copy(frame.media);

    renderer.setArtworkEnabled(false);

    frame = renderer.renderFrame();

    assertMusic(frame, false);

    assert.strictEqual(
        frame.display.albumArtworkVisible,
        false
    );

    assert.strictEqual(
        renderer.getPreferences().artworkEnabled,
        false
    );

    assert.strictEqual(
        frame.navigationVisible,
        true
    );

    assert.strictEqual(
        frame.media.elapsed,
        originalMedia.elapsed
    );

    assert.strictEqual(
        frame.media.duration,
        originalMedia.duration
    );

    assert.strictEqual(
        frame.media.progress,
        originalMedia.progress
    );

    assert.strictEqual(
        frame.media.playing,
        originalMedia.playing
    );

    console.log(
        "PASS: Music metadata without artwork"
    );

    /*
     * Restore artwork without changing
     * the current music information.
     */

    renderer.setArtworkEnabled(true);

    frame = renderer.renderFrame();

    assertMusic(frame, true);

    assert.strictEqual(
        frame.media.title,
        originalMedia.title
    );

    assert.strictEqual(
        frame.media.elapsed,
        originalMedia.elapsed
    );

    console.log(
        "PASS: Independent artwork restoration"
    );

    /*
     * Preserve disabled artwork preference
     * across BC mode changes.
     */

    renderer.setArtworkEnabled(false);

    renderer.setBCMode(0);

    frame = renderer.renderFrame();

    assertHiddenMedia(frame);

    assert.strictEqual(
        frame.display.albumArtworkVisible,
        false
    );

    renderer.setBCMode(1);

    frame = renderer.renderFrame();

    assertMusic(frame, false);

    assert.strictEqual(
        renderer.getPreferences().artworkEnabled,
        false
    );

    console.log(
        "PASS: Artwork preference across BC modes"
    );

    /*
     * Music metadata and artwork must be
     * hidden outside Music BC.
     */

    renderer.setArtworkEnabled(true);

    for (var other = 0; other < 6; other++) {

        if (other === 1) {
            continue;
        }

        renderer.setBCMode(other);

        frame = renderer.renderFrame();

        assertHiddenMedia(frame);

        assert.strictEqual(
            frame.customDisplayVisible,
            true
        );

        assert.strictEqual(
            frame.display.albumArtworkVisible,
            false
        );
    }

    console.log(
        "PASS: Music BC isolation"
    );

    /*
     * Validate five themes, six BC modes,
     * and both artwork preferences.
     */

    var combinations = 0;

    for (var t = 0; t < 5; t++) {

        assert.strictEqual(
            renderer.setTheme(t),
            true
        );

        for (var m = 0; m < 6; m++) {

            assert.strictEqual(
                renderer.setBCMode(m),
                true
            );

            for (var art = 0; art < 2; art++) {

                renderer.setArtworkEnabled(
                    art === 1
                );

                frame = renderer.renderFrame();

                assert.strictEqual(
                    frame.customDisplayVisible,
                    true
                );

                assert.strictEqual(
                    frame.display.theme.id,
                    t
                );

                assert.strictEqual(
                    frame.display.bcMode.id,
                    m
                );

                assert.strictEqual(
                    frame.vehicleOutputAllowed,
                    false
                );

                if (m === 1) {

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
        "PASS: All 60 visibility combinations"
    );

    /*
     * Independent navigation preferences.
     */

    renderer.setBCMode(1);

    renderer.setArtworkEnabled(false);

    renderer.setNavigationEnabled(false);

    frame = renderer.renderFrame();

    assertMusic(frame, false);

    assert.strictEqual(
        frame.navigationVisible,
        false
    );

    renderer.setNavigationEnabled(true);

    frame = renderer.renderFrame();

    assert.strictEqual(
        frame.navigationVisible,
        true
    );

    assertMusic(frame, false);

    console.log(
        "PASS: Independent navigation preferences"
    );

    /*
     * Preserve display preferences.
     */

    renderer.setNightMode(false);

    assert.strictEqual(
        renderer.getPreferences().nightMode,
        false
    );

    renderer.setNightMode(true);

    assert.strictEqual(
        renderer.setAccent("red"),
        true
    );

    assert.strictEqual(
        renderer.getPreferences().accent,
        "red"
    );

    assert.strictEqual(
        renderer.setAccent("invalid"),
        false
    );

    renderer.setAccent("auto");

    console.log(
        "PASS: Display preferences"
    );

    /*
     * Verify returned media cannot mutate
     * the internal media adapter state.
     */

    renderer.setArtworkEnabled(true);

    frame = renderer.renderFrame();

    assertMusic(frame, true);

    frame.media.title = "Modified title";

    frame.media.artwork = null;

    frame = renderer.renderFrame();

    assertMusic(frame, true);

    console.log(
        "PASS: Independent media output"
    );

    /*
     * Allow media to expire while continuing
     * to refresh vehicle telemetry and
     * simulated connection heartbeats.
     */

    for (var stale = 0; stale < 61; stale++) {

        now += 250;

        assert.strictEqual(

            renderer.ingestVehicle(
                vehicle.createTestFrame(now)
            ).accepted,

            true
        );

        renderer.reportRenderer(true);

        renderer.reportConnection(true);

        frame = renderer.renderFrame();
    }

    assert.strictEqual(
        frame.customDisplayVisible,
        true
    );

    assert.strictEqual(
        frame.gaugesVisible,
        true
    );

    assert.strictEqual(
        frame.navigationVisible,
        true
    );

    assertHiddenMedia(frame);

    console.log(
        "PASS: Stale media isolation"
    );

    frame = refresh();

    assertMusic(frame, true);

    console.log(
        "PASS: Media recovery"
    );

    /*
     * Warning simulation with Music BC
     * and artwork currently enabled.
     */

    var warning = vehicle.createTestFrame(now);

    warning.values.warningActive = true;

    renderer.ingestVehicle(warning);

    frame = renderer.renderFrame();

    assertFallback(frame);

    console.log(
        "PASS: Warning suppresses all media"
    );

    frame = recover();

    assertMusic(frame, true);

    console.log(
        "PASS: Recovery after warning"
    );

    /*
     * Renderer failure.
     */

    renderer.reportRenderer(false);

    frame = renderer.renderFrame();

    assertFallback(frame);

    console.log(
        "PASS: Renderer failure handling"
    );

    frame = recover();

    assertMusic(frame, true);

    /*
     * Connection failure.
     */

    renderer.reportConnection(false);

    frame = renderer.renderFrame();

    assertFallback(frame);

    console.log(
        "PASS: Connection failure handling"
    );

    frame = recover();

    assertMusic(frame, true);

    /*
     * Stale vehicle telemetry.
     */

    now += 600;

    frame = renderer.renderFrame();

    assertFallback(frame);

    console.log(
        "PASS: Stale telemetry handling"
    );

    frame = recover();

    assertMusic(frame, true);

    /*
     * Preserve disabled artwork preference
     * during simulated failure and recovery.
     */

    renderer.setArtworkEnabled(false);

    frame = renderer.renderFrame();

    assertMusic(frame, false);

    renderer.reportRenderer(false);

    frame = renderer.renderFrame();

    assertFallback(frame);

    frame = recover();

    assertMusic(frame, false);

    assert.strictEqual(
        renderer.getPreferences().artworkEnabled,
        false
    );

    console.log(
        "PASS: Artwork preference after recovery"
    );

    /*
     * Manual disable.
     */

    renderer.setEnabled(false);

    frame = renderer.renderFrame();

    assertFallback(frame);

    assert.strictEqual(

        renderer.ingestVehicle(
            vehicle.createTestFrame(now)
        ).accepted,

        false
    );

    assert.strictEqual(

        renderer.ingestMedia(
            media.createTestFrame(now)
        ).accepted,

        false
    );

    assert.strictEqual(

        renderer.ingestBC(
            bc.createTestEvent(1, now)
        ).accepted,

        false
    );

    console.log(
        "PASS: Manual disable"
    );

    /*
     * Controlled re-enable.
     */

    renderer.setEnabled(true);

    frame = renderer.renderFrame();

    assertFallback(frame);

    frame = recover();

    assert.strictEqual(
        frame.customDisplayVisible,
        true
    );

    assertHiddenMedia(frame);

    assert.strictEqual(
        renderer.getPreferences().bcMode,
        0
    );

    assert.strictEqual(
        renderer.getPreferences().artworkEnabled,
        false
    );

    renderer.setBCMode(1);

    frame = renderer.renderFrame();

    assertMusic(frame, false);

    console.log(
        "PASS: Controlled re-enable"
    );

    /*
     * Independent visibility statistics.
     */

    var stats = renderer.getStatistics();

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

    assert.strictEqual(

        stats.renderedFrames,

        stats.previewFrames +
            stats.fallbackFrames
    );

    console.log(
        "PASS: Independent visibility statistics"
    );

    /*
     * Preserve vehicle output restrictions.
     */

    assert.strictEqual(
        canConnectToVehicle(),
        false
    );

    assert.strictEqual(
        canRenderOnVehicle(),
        false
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
        frame.factoryFallbackExecuted,
        false
    );

    assert.strictEqual(
        frame.factoryFallbackVerified,
        false
    );

    console.log(
        "PASS: Vehicle output restrictions"
    );

    /*
     * Full renderer reset.
     */

    renderer.reset();

    assert.strictEqual(
        renderer.getStatistics().renderedFrames,
        0
    );

    assert.strictEqual(
        renderer.getStatistics().musicMetadataFrames,
        0
    );

    assert.strictEqual(
        renderer.getStatistics().artworkFrames,
        0
    );

    assert.strictEqual(
        renderer.getStatistics().metadataOnlyFrames,
        0
    );

    assert.strictEqual(
        renderer.getPreferences().theme,
        0
    );

    assert.strictEqual(
        renderer.getPreferences().bcMode,
        0
    );

    assert.strictEqual(
        renderer.getPreferences().artworkEnabled,
        true
    );

    assertFallback(
        renderer.renderFrame()
    );

    console.log(
        "PASS: Renderer reset"
    );

    console.log("");

    console.log(
        "================================"
    );

    console.log(
        "RENDERER ADAPTER SUMMARY"
    );

    console.log(
        "================================"
    );

    console.log("Gauge themes: 5");

    console.log("BC modes: 6");

    console.log("Visibility combinations: 60");

    console.log("Extended telemetry: ENABLED");

    console.log("Independent metadata: ENABLED");

    console.log("Independent artwork: ENABLED");

    console.log("Artwork preference mapping: PASS");

    console.log("Media expiration: TESTED");

    console.log("Simulation only: YES");

    console.log("Vehicle connection: DISABLED");

    console.log("Vehicle rendering: DISABLED");

    console.log("Factory fallback: UNVERIFIED");

    console.log("RESULT: PASS");
}
