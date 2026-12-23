"use strict";

/*
 * ID7-FullMap v0.11.1
 * Native Renderer Integration Foundation
 * Album Artwork Visibility Fix
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Offline simulation only.
 * Node.js 8 compatible syntax.
 */

var vehicle = require("./vehicle_adapter");
var bc = require("./bc_adapter");
var media = require("./media_adapter");
var profile = require("./vehicle_profile");
var safety = require("./vehicle_guard");

/*
 * Preserve the existing module version
 * for compatibility with adapter tests.
 */

var VERSION = "0.10.0";

function getConfiguration() {

    return {

        version: VERSION,

        runtimeTarget: "Node.js 8.16.2",

        displayWidth: 1920,

        displayHeight: 720,

        themeCount: 5,

        bcModeCount: 6,

        simulationOnly: true,

        liveInputEnabled: false,

        nativeOutputEnabled: false,

        vehicleOutputAllowed: false,

        factoryFallbackVerified: false
    };
}

function createRenderer(options) {

    options = options || {};

    var clock = typeof options.clock === "function"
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

    var preferences = {

        theme: 0,

        bcMode: 0,

        accent: "auto",

        nightMode: true,

        navigationEnabled: true,

        artworkEnabled: true
    };

    var enabled = true;

    var statistics = {

        vehicleFrames: 0,

        bcEvents: 0,

        mediaFrames: 0,

        renderedFrames: 0,

        previewFrames: 0,

        fallbackFrames: 0
    };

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

        preferences.nightMode = value === true;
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

        return {

            theme: preferences.theme,

            bcMode: preferences.bcMode,

            accent: preferences.accent,

            nightMode: preferences.nightMode,

            navigationEnabled:
                preferences.navigationEnabled,

            artworkEnabled:
                preferences.artworkEnabled
        };
    }

    /*
     * v0.11.1 preference compatibility fix.
     *
     * The renderer adapter uses artworkEnabled.
     * The vehicle profile expects
     * albumArtworkEnabled.
     *
     * Translate the preference before creating
     * the vehicle display model.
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

    function renderFrame() {

        statistics.renderedFrames++;

        var snapshot = vehicleAdapter.snapshot();

        var display = profile.createDisplayModel(

            snapshot,

            getProfilePreferences()
        );

        var mediaDisplay = mediaAdapter.display();

        var output = safety.createSafeDisplay(

            guard,

            snapshot,

            display,

            mediaDisplay
        );

        var visible =

            enabled &&

            output.customDisplayVisible === true;

        if (visible) {

            statistics.previewFrames++;

        } else {

            statistics.fallbackFrames++;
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

            mediaVisible:

                visible &&

                output.mediaVisible === true,

            display: visible
                ? output.display
                : null,

            media:

                visible && output.mediaVisible
                    ? output.media
                    : null,

            guard: output.guard,

            nativeOutputEnabled: false,

            vehicleOutputAllowed: false,

            factoryFallbackRequired: true,

            factoryFallbackVerified: false,

            factoryFallbackExecuted: false
        };
    }

    function getStatistics() {

        return {

            vehicleFrames:
                statistics.vehicleFrames,

            bcEvents:
                statistics.bcEvents,

            mediaFrames:
                statistics.mediaFrames,

            renderedFrames:
                statistics.renderedFrames,

            previewFrames:
                statistics.previewFrames,

            fallbackFrames:
                statistics.fallbackFrames
        };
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

        preferences = {

            theme: 0,

            bcMode: 0,

            accent: "auto",

            nightMode: true,

            navigationEnabled: true,

            artworkEnabled: true
        };

        statistics = {

            vehicleFrames: 0,

            bcEvents: 0,

            mediaFrames: 0,

            renderedFrames: 0,

            previewFrames: 0,

            fallbackFrames: 0
        };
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
 * Offline self-tests.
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

    console.log("");

    console.log(
        "ID7-FullMap v0.11.1 Renderer Adapter Fix"
    );

    console.log(
        "Module compatibility version: " + VERSION
    );

    var frame = renderer.renderFrame();

    assert.strictEqual(

        frame.customDisplayVisible,

        false
    );

    console.log("PASS: Initial fallback decision");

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

    console.log("PASS: Vehicle data integration");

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

    console.log("PASS: All five themes");

    assert.strictEqual(

        renderer.setTheme(99),

        false
    );

    console.log("PASS: Invalid theme rejected");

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

    console.log("PASS: BC button integration");

    renderer.setBCMode(1);

    frame = renderer.renderFrame();

    assert.strictEqual(

        frame.mediaVisible,

        true
    );

    assert.strictEqual(

        frame.media.title,

        "Midnight Drive"
    );

    assert.strictEqual(

        frame.media.artwork.type,

        "placeholder"
    );

    console.log("PASS: Media integration");

    /*
     * v0.11.1 artwork regression tests.
     */

    assert.strictEqual(

        renderer.getPreferences().artworkEnabled,

        true
    );

    assert.strictEqual(

        frame.display.albumArtworkVisible,

        true
    );

    renderer.setArtworkEnabled(false);

    frame = renderer.renderFrame();

    assert.strictEqual(

        renderer.getPreferences().artworkEnabled,

        false
    );

    assert.strictEqual(

        frame.display.albumArtworkVisible,

        false
    );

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

    console.log(
        "PASS: Manual artwork disable"
    );

    renderer.setArtworkEnabled(true);

    frame = renderer.renderFrame();

    assert.strictEqual(

        renderer.getPreferences().artworkEnabled,

        true
    );

    assert.strictEqual(

        frame.display.albumArtworkVisible,

        true
    );

    assert.strictEqual(

        frame.mediaVisible,

        true
    );

    assert.strictEqual(

        frame.media.title,

        "Midnight Drive"
    );

    console.log(
        "PASS: Manual artwork re-enable"
    );

    /*
     * Verify the disabled preference survives
     * BC mode changes.
     */

    renderer.setArtworkEnabled(false);

    renderer.setBCMode(0);

    frame = renderer.renderFrame();

    assert.strictEqual(

        frame.display.albumArtworkVisible,

        false
    );

    renderer.setBCMode(1);

    frame = renderer.renderFrame();

    assert.strictEqual(

        frame.display.albumArtworkVisible,

        false
    );

    assert.strictEqual(

        renderer.getPreferences().artworkEnabled,

        false
    );

    console.log(
        "PASS: Artwork preference across BC modes"
    );

    renderer.setArtworkEnabled(true);

    frame = renderer.renderFrame();

    assert.strictEqual(

        frame.display.albumArtworkVisible,

        true
    );

    renderer.setBCMode(0);

    frame = renderer.renderFrame();

    assert.strictEqual(

        frame.display.albumArtworkVisible,

        false
    );

    console.log(
        "PASS: Artwork hidden outside Music BC"
    );

    var combinations = 0;

    for (var t = 0; t < 5; t++) {

        renderer.setTheme(t);

        for (var m = 0; m < 6; m++) {

            renderer.setBCMode(m);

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

            combinations++;
        }
    }

    assert.strictEqual(combinations, 30);

    console.log("PASS: All 30 combinations");

    renderer.setNavigationEnabled(false);

    frame = renderer.renderFrame();

    assert.strictEqual(

        frame.navigationVisible,

        false
    );

    assert.strictEqual(

        frame.gaugesVisible,

        true
    );

    renderer.setNavigationEnabled(true);

    console.log("PASS: Navigation preferences");

    renderer.setNightMode(false);

    assert.strictEqual(

        renderer.getPreferences().nightMode,

        false
    );

    renderer.setNightMode(true);

    console.log("PASS: Display preferences");

    var warning = vehicle.createTestFrame(now);

    warning.values.warningActive = true;

    renderer.ingestVehicle(warning);

    frame = renderer.renderFrame();

    assert.strictEqual(

        frame.customDisplayVisible,

        false
    );

    assert.strictEqual(

        frame.navigationVisible,

        false
    );

    assert.strictEqual(

        frame.mediaVisible,

        false
    );

    assert.strictEqual(

        frame.factoryFallbackRequired,

        true
    );

    console.log("PASS: Warning fallback decision");

    frame = recover();

    assert.strictEqual(

        frame.customDisplayVisible,

        true
    );

    console.log("PASS: Recovery after warning");

    renderer.reportRenderer(false);

    frame = renderer.renderFrame();

    assert.strictEqual(

        frame.customDisplayVisible,

        false
    );

    console.log("PASS: Renderer failure handling");

    recover();

    renderer.reportConnection(false);

    frame = renderer.renderFrame();

    assert.strictEqual(

        frame.customDisplayVisible,

        false
    );

    console.log("PASS: Connection failure handling");

    recover();

    now += 600;

    frame = renderer.renderFrame();

    assert.strictEqual(

        frame.customDisplayVisible,

        false
    );

    console.log("PASS: Stale telemetry handling");

    recover();

    renderer.setEnabled(false);

    frame = renderer.renderFrame();

    assert.strictEqual(

        frame.customDisplayVisible,

        false
    );

    assert.strictEqual(

        renderer.ingestVehicle(

            vehicle.createTestFrame(now)

        ).accepted,

        false
    );

    console.log("PASS: Manual disable");

    renderer.setEnabled(true);

    frame = renderer.renderFrame();

    assert.strictEqual(

        frame.customDisplayVisible,

        false
    );

    frame = recover();

    assert.strictEqual(

        frame.customDisplayVisible,

        true
    );

    console.log("PASS: Controlled recovery");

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

    console.log("PASS: Vehicle output restrictions");

    renderer.setArtworkEnabled(false);

    renderer.reset();

    assert.strictEqual(

        renderer.getStatistics().renderedFrames,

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

    console.log("PASS: Renderer reset");

    console.log("");

    console.log("Gauge themes: 5");

    console.log("BC modes: 6");

    console.log("Theme/BC combinations: 30");

    console.log("Artwork preference mapping: PASS");

    console.log("Vehicle connection: DISABLED");

    console.log("Vehicle rendering: DISABLED");

    console.log("Factory fallback: UNVERIFIED");

    console.log("RESULT: PASS");
}
