"use strict";

/*
 * ID7-FullMap v0.12.0
 * Native Graphics Bridge
 * Extended Telemetry and Independent Media
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Offline graphics preparation only.
 * Node.js 8 compatible syntax.
 * No vehicle connections or native graphics output.
 */

var native = require("./native_renderer");
var adapters = require("./renderer_adapter");

var VERSION = "0.11.0";

var THEME_IDS = [
    "luxury_hybrid",
    "minimalist_fullmap",
    "modern_bmw",
    "classic_digital",
    "executive_fullview"
];

function isObject(value) {
    return value !== null &&
        typeof value === "object" &&
        !Array.isArray(value);
}

function isNumber(value) {
    return typeof value === "number" &&
        isFinite(value);
}

function validNumber(value, min, max) {
    if (!isNumber(value) ||
        value < min ||
        value > max) {
        return null;
    }

    return value;
}

function clone(value) {
    return JSON.parse(JSON.stringify(value));
}

function createStatistics() {
    return {
        frames: 0,
        previewFrames: 0,
        fallbackFrames: 0,
        musicMetadataFrames: 0,
        artworkFrames: 0,
        metadataOnlyFrames: 0
    };
}

function getConfiguration() {
    return {
        version: VERSION,
        runtimeTarget: "Node.js 8.16.2",
        displayWidth: 1920,
        displayHeight: 720,
        themeCount: 5,
        bcModeCount: 6,

        extendedTelemetryEnabled: true,
        independentMediaVisibility: true,
        independentArtworkVisibility: true,

        imageDecodingEnabled: false,
        textureUploadEnabled: false,
        liveTelemetryVerified: false,

        simulationOnly: true,
        nativeOutputEnabled: false,
        vehicleOutputAllowed: false,
        factoryFallbackVerified: false
    };
}

function resolveTheme(id) {
    if (!isNumber(id) ||
        Math.floor(id) !== id ||
        id < 0 ||
        id >= THEME_IDS.length) {
        return null;
    }

    return THEME_IDS[id];
}

function parseTime(value) {
    if (isNumber(value)) {
        return validNumber(value, 0, 86400);
    }

    if (typeof value !== "string") {
        return null;
    }

    var parts = value.split(":");

    if (parts.length !== 2 &&
        parts.length !== 3) {
        return null;
    }

    var seconds = 0;

    for (var i = 0; i < parts.length; i++) {

        if (!/^\d+$/.test(parts[i])) {
            return null;
        }

        var number = Number(parts[i]);

        if (i > 0 && number >= 60) {
            return null;
        }

        seconds = seconds * 60 + number;
    }

    return validNumber(seconds, 0, 86400);
}

/*
 * Only simulated placeholder artwork
 * is supported by the graphics bridge.
 *
 * Actual image decoding and texture
 * uploads remain disabled.
 */

function resolveArtwork(artwork) {

    if (!isObject(artwork)) {
        return null;
    }

    if (artwork.type === "placeholder") {
        return "simulation-artwork-placeholder";
    }

    return null;
}

function getDisplayValue(field, min, max) {

    if (!isObject(field) ||
        field.valid === false) {
        return null;
    }

    return validNumber(
        field.value,
        min,
        max
    );
}

function getExtendedValue(
    group,
    key,
    unit,
    min,
    max
) {

    if (!isObject(group)) {
        return null;
    }

    var field = group[key];

    if (!isObject(field) ||
        field.valid !== true ||
        field.simulationOnly !== true ||
        field.unit !== unit) {
        return null;
    }

    return validNumber(
        field.value,
        min,
        max
    );
}

/*
 * Preserve extended telemetry.
 *
 * Missing, invalid or stale optional
 * signals remain null.
 */

function convertExtendedTelemetry(display) {

    display = display || {};

    var extended = display.extendedTelemetry;

    var result = {
        gLong: null,
        gLat: null,
        gMagnitude: null,
        tripKm: null,
        averageSpeedKmh: null,
        fuelEconomy: null,
        consumptionL100Km: null,
        electricPowerKw: null,
        electricDrivingPercent: null,
        torqueNm: null,
        rpm: null,
        batteryTempC: null
    };

    if (!isObject(extended) ||
        extended.simulationOnly !== true ||
        extended.liveTelemetryVerified !== false ||
        extended.vehicleOutputAllowed !== false) {
        return result;
    }

    result.gLong = getExtendedValue(
        extended.acceleration,
        "longitudinal",
        "g",
        -3,
        3
    );

    result.gLat = getExtendedValue(
        extended.acceleration,
        "lateral",
        "g",
        -3,
        3
    );

    if (result.gLong !== null &&
        result.gLat !== null) {

        result.gMagnitude = Math.sqrt(
            result.gLong * result.gLong +
            result.gLat * result.gLat
        );
    }

    result.tripKm = getExtendedValue(
        extended.trip,
        "distanceKm",
        "km",
        0,
        100000
    );

    result.averageSpeedKmh = getExtendedValue(
        extended.trip,
        "averageSpeedKmh",
        "km/h",
        0,
        350
    );

    result.fuelEconomy = getExtendedValue(
        extended.efficiency,
        "fuelEconomyMPG",
        "MPG",
        0,
        999
    );

    result.consumptionL100Km = getExtendedValue(
        extended.efficiency,
        "consumptionL100Km",
        "L/100km",
        0,
        100
    );

    result.electricDrivingPercent = getExtendedValue(
        extended.efficiency,
        "electricDrivingPercent",
        "%",
        0,
        100
    );

    result.electricPowerKw = getExtendedValue(
        extended.performance,
        "electricPowerKw",
        "kW",
        -300,
        300
    );

    result.torqueNm = getExtendedValue(
        extended.performance,
        "torqueNm",
        "Nm",
        -2000,
        2000
    );

    result.rpm = getExtendedValue(
        extended.performance,
        "engineRPM",
        "RPM",
        0,
        10000
    );

    result.batteryTempC = getExtendedValue(
        extended.battery,
        "temperatureC",
        "\u00b0C",
        -60,
        100
    );

    return result;
}

function convertTelemetry(display) {

    display = display || {};

    var speed = getDisplayValue(
        display.speed,
        0,
        400
    );

    var electricRange = getDisplayValue(
        display.electricRange,
        0,
        2000
    );

    var fuelRange = getDisplayValue(
        display.fuelRange,
        0,
        3000
    );

    var temperature = getDisplayValue(
        display.temperature,
        -112,
        176
    );

    var extended =
        convertExtendedTelemetry(display);

    return {

        speedKmh: speed === null
            ? null
            : speed / 0.621371,

        powerPercent: getDisplayValue(
            display.power,
            0,
            100
        ),

        batteryPercent: getDisplayValue(
            display.battery,
            0,
            100
        ),

        fuelPercent: getDisplayValue(
            display.fuel,
            0,
            100
        ),

        electricRangeKm: electricRange === null
            ? null
            : electricRange / 0.621371,

        fuelRangeKm: fuelRange === null
            ? null
            : fuelRange / 0.621371,

        temperatureC: temperature === null
            ? null
            : (temperature - 32) * 5 / 9,

        gear: typeof display.gear === "string"
            ? display.gear
            : null,

        drivingMode:
            typeof display.driveMode === "string"
                ? display.driveMode
                : null,

        gLong: extended.gLong,

        gLat: extended.gLat,

        tripKm: extended.tripKm,

        averageSpeedKmh:
            extended.averageSpeedKmh,

        fuelEconomy:
            extended.fuelEconomy,

        electricPowerKw:
            extended.electricPowerKw,

        gMagnitude:
            extended.gMagnitude,

        consumptionL100Km:
            extended.consumptionL100Km,

        electricDrivingPercent:
            extended.electricDrivingPercent,

        torqueNm:
            extended.torqueNm,

        rpm:
            extended.rpm,

        batteryTempC:
            extended.batteryTempC
    };
}

function emptyMedia() {

    return {
        title: "",
        artist: "",
        album: "",
        elapsed: null,
        duration: null,
        playing: false,
        artwork: null
    };
}

/*
 * Convert music metadata independently
 * from artwork visibility.
 *
 * Preserve the existing public function
 * interface. The second argument is optional.
 */

function convertMedia(display, artworkEnabled) {

    if (!isObject(display) ||
        display.visible !== true ||
        display.musicMetadataVisible === false) {

        return emptyMedia();
    }

    var elapsed = parseTime(
        display.elapsed
    );

    var duration = parseTime(
        display.duration
    );

    if (elapsed !== null &&
        duration !== null &&
        elapsed > duration) {

        elapsed = null;
    }

    var artworkAllowed =

        artworkEnabled !== false &&

        display.artworkVisible !== false;

    return {

        title: display.title,

        artist: display.artist,

        album: display.album,

        elapsed: elapsed,

        duration: duration,

        playing: display.playing === true,

        artwork: artworkAllowed
            ? resolveArtwork(display.artwork)
            : null
    };
}

/*
 * Resolve independent graphics visibility.
 *
 * Artwork availability is different from
 * artwork rendering capability.
 *
 * Only supported placeholder references
 * can become visible graphics artwork.
 */

function resolveMediaVisibility(frame) {

    var result = {
        mediaVisible: false,
        musicMetadataVisible: false,
        artworkVisible: false,
        artwork: null
    };

    if (!isObject(frame) ||
        frame.simulationOnly !== true ||
        frame.nativeOutputEnabled !== false ||
        frame.vehicleOutputAllowed !== false ||
        frame.customDisplayVisible !== true ||
        frame.gaugesVisible !== true ||
        !isObject(frame.display) ||
        !isObject(frame.display.bcMode) ||
        frame.display.bcMode.id !== 1 ||
        frame.mediaVisible !== true ||
        frame.musicMetadataVisible !== true ||
        !isObject(frame.media) ||
        frame.media.visible !== true ||
        frame.media.musicMetadataVisible !== true ||
        frame.media.simulationOnly !== true ||
        frame.media.vehicleOutputAllowed !== false) {

        return result;
    }

    result.mediaVisible = true;

    result.musicMetadataVisible = true;

    if (frame.artworkVisible !== true ||
        frame.media.artworkVisible !== true ||
        !isObject(frame.media.artwork)) {

        return result;
    }

    var reference = resolveArtwork(
        frame.media.artwork
    );

    if (reference === null) {

        /*
         * Unsupported image formats do not
         * suppress otherwise valid metadata.
         */

        return result;
    }

    result.artworkVisible = true;

    result.artwork = {

        type: frame.media.artwork.type,

        reference: reference,

        decoded: false,

        textureUploaded: false,

        simulationOnly: true,

        vehicleOutputAllowed: false
    };

    return result;
}

function createBridge(options) {

    options = options || {};

    var clock =
        typeof options.clock === "function"
            ? options.clock
            : Date.now;

    var adapter = adapters.createRenderer({
        clock: clock
    });

    var renderer = native.createRenderer();

    var statistics = createStatistics();

    function fallback(reason) {

        renderer.reset();

        statistics.fallbackFrames++;

        return {

            version: VERSION,

            mode: "factory-fallback-required",

            reason: reason,

            simulationOnly: true,

            customDisplayVisible: false,

            gaugesVisible: false,

            navigationVisible: false,

            mediaVisible: false,

            musicMetadataVisible: false,

            artworkVisible: false,

            graphics: null,

            artwork: null,

            extendedTelemetry: null,

            nativeOutputEnabled: false,

            vehicleOutputAllowed: false,

            factoryFallbackRequired: true,

            factoryFallbackVerified: false,

            factoryFallbackExecuted: false
        };
    }

    function renderFrame() {

        statistics.frames++;

        /*
         * Always obtain a fresh guarded
         * adapter frame.
         */

        var frame = adapter.renderFrame();

        if (!isObject(frame) ||
            frame.simulationOnly !== true ||
            frame.vehicleOutputAllowed !== false ||
            frame.nativeOutputEnabled !== false ||
            frame.customDisplayVisible !== true ||
            frame.gaugesVisible !== true ||
            !isObject(frame.display)) {

            return fallback(
                "adapter-preview-unavailable"
            );
        }

        var display = frame.display;

        if (!isObject(display.theme) ||
            !isObject(display.bcMode)) {

            return fallback(
                "invalid-display-model"
            );
        }

        var theme = resolveTheme(
            display.theme.id
        );

        if (theme === null) {

            return fallback(
                "invalid-theme"
            );
        }

        if (!renderer.setTheme(theme)) {

            return fallback(
                "theme-rejected"
            );
        }

        if (!renderer.setBCMode(
            display.bcMode.id
        )) {

            return fallback(
                "bc-mode-rejected"
            );
        }

        var telemetry =
            convertTelemetry(display);

        if (telemetry.speedKmh === null) {

            return fallback(
                "invalid-speed"
            );
        }

        if (telemetry.powerPercent === null) {

            return fallback(
                "invalid-power"
            );
        }

        renderer.updateTelemetry(
            telemetry
        );

        /*
         * Preserve existing accent behavior.
         */

        renderer.setAccent(null);

        if (typeof display.accent === "string") {

            renderer.setAccent(
                display.accent
            );
        }

        renderer.setNightMode(
            display.nightMode === true
        );

        renderer.setMapEnabled(
            frame.navigationVisible === true
        );

        renderer.setWarning(null);

        renderer.setGuidance(null);

        /*
         * Music metadata and artwork
         * are resolved independently.
         */

        var visibility =
            resolveMediaVisibility(frame);

        var mediaModel = convertMedia(

            visibility.musicMetadataVisible
                ? frame.media
                : null,

            visibility.artworkVisible
        );

        /*
         * Always replace renderer media.
         * Never retain previous artwork
         * or metadata when unavailable.
         */

        renderer.updateMedia(
            mediaModel
        );

        var graphics = renderer.renderFrame();

        if (!isObject(graphics) ||
            graphics.simulationOnly !== true ||
            graphics.vehicleOutput !== false ||
            !isObject(graphics.shader) ||
            graphics.shader.loaded !== true ||
            graphics.shader.previewEligible !== true ||
            graphics.shader.vehicleOutput !== false) {

            return fallback(
                "native-render-plan-rejected"
            );
        }

        /*
         * Attach independent visibility
         * information to the offline plan.
         */

        graphics.mediaVisible =
            visibility.mediaVisible;

        graphics.musicMetadataVisible =
            visibility.musicMetadataVisible;

        graphics.artworkVisible =
            visibility.artworkVisible;

        if (isObject(graphics.bcPanel) &&
            isObject(graphics.bcPanel.content) &&
            graphics.bcPanel.content.type === "music") {

            var content =
                graphics.bcPanel.content;

            content.musicMetadataVisible =
                visibility.musicMetadataVisible;

            content.artworkVisible =
                visibility.artworkVisible;

            if (!visibility.artworkVisible) {

                content.artwork = null;
            }

            if (!visibility.musicMetadataVisible) {

                content.metadata = null;
            }
        }

        /*
         * Suppress music text commands when
         * no valid music metadata is available.
         *
         * Compact ePOWER remains independent.
         */

        if (!visibility.musicMetadataVisible &&
            Array.isArray(graphics.text)) {

            graphics.text = graphics.text.filter(
                function(command) {

                    if (!isObject(command)) {
                        return false;
                    }

                    return !(
                        typeof command.id === "string" &&
                        command.id.indexOf("media_") === 0
                    );
                }
            );
        }

        statistics.previewFrames++;

        if (visibility.musicMetadataVisible) {

            statistics.musicMetadataFrames++;
        }

        if (visibility.artworkVisible) {

            statistics.artworkFrames++;
        }

        if (visibility.musicMetadataVisible &&
            !visibility.artworkVisible) {

            statistics.metadataOnlyFrames++;
        }

        return {

            version: VERSION,

            mode: "offline-graphics-plan",

            timestamp: frame.timestamp,

            width: 1920,

            height: 720,

            simulationOnly: true,

            customDisplayVisible: true,

            gaugesVisible: true,

            navigationVisible:
                frame.navigationVisible === true,

            mediaVisible:
                visibility.mediaVisible,

            musicMetadataVisible:
                visibility.musicMetadataVisible,

            artworkVisible:
                visibility.artworkVisible,

            graphics: graphics,

            extendedTelemetry:
                convertExtendedTelemetry(display),

            artwork: visibility.artwork,

            nativeOutputEnabled: false,

            vehicleOutputAllowed: false,

            factoryFallbackRequired: true,

            factoryFallbackVerified: false,

            factoryFallbackExecuted: false
        };
    }

    function getStatistics() {

        return clone(statistics);
    }

    function getStatus() {

        return {

            version: VERSION,

            adapter: adapter.getStatus(),

            statistics: getStatistics(),

            extendedTelemetryEnabled: true,

            independentMediaVisibility: true,

            independentArtworkVisibility: true,

            simulationOnly: true,

            nativeOutputEnabled: false,

            vehicleOutputAllowed: false,

            factoryFallbackVerified: false
        };
    }

    function setEnabled(value) {

        renderer.reset();

        return adapter.setEnabled(value);
    }

    function reset() {

        adapter.reset();

        renderer.reset();

        statistics = createStatistics();
    }

    return {

        ingestVehicle: adapter.ingestVehicle,

        ingestBC: adapter.ingestBC,

        ingestMedia: adapter.ingestMedia,

        reportRenderer: adapter.reportRenderer,

        reportConnection: adapter.reportConnection,

        setTheme: adapter.setTheme,

        setBCMode: adapter.setBCMode,

        setAccent: adapter.setAccent,

        setNightMode: adapter.setNightMode,

        setNavigationEnabled:
            adapter.setNavigationEnabled,

        setArtworkEnabled:
            adapter.setArtworkEnabled,

        setEnabled: setEnabled,

        renderFrame: renderFrame,

        getStatus: getStatus,

        getStatistics: getStatistics,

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

    resolveTheme: resolveTheme,

    parseTime: parseTime,

    resolveArtwork: resolveArtwork,

    convertExtendedTelemetry:
        convertExtendedTelemetry,

    convertTelemetry: convertTelemetry,

    convertMedia: convertMedia,

    resolveMediaVisibility:
        resolveMediaVisibility,

    createBridge: createBridge,

    canConnectToVehicle: canConnectToVehicle,

    canRenderOnVehicle: canRenderOnVehicle
};

/*
 * Standalone offline regression tests.
 */

if (require.main === module) {

    var assert = require("assert");

    var vehicle = require("./vehicle_adapter");

    var media = require("./media_adapter");

    var profile = require("./vehicle_profile");

    var signals = require("./vehicle_signals");

    var now = 1000;

    function clock() {

        return now;
    }

    var bridge = createBridge({
        clock: clock
    });

    function refresh() {

        assert.strictEqual(
            bridge.ingestVehicle(
                vehicle.createTestFrame(now)
            ).accepted,
            true
        );

        assert.strictEqual(
            bridge.ingestMedia(
                media.createTestFrame(now)
            ).accepted,
            true
        );

        bridge.reportRenderer(true);

        bridge.reportConnection(true);

        return bridge.renderFrame();
    }

    function recover() {

        var frame = refresh();

        for (var i = 0; i < 12; i++) {

            now += 250;

            frame = refresh();
        }

        return frame;
    }

    function approximately(
        actual,
        expected,
        tolerance
    ) {

        assert.strictEqual(
            typeof actual,
            "number"
        );

        assert.ok(
            Math.abs(actual - expected) <
                tolerance
        );
    }

    function findText(frame, id) {

        var commands = frame.graphics.text;

        for (var i = 0; i < commands.length; i++) {

            if (commands[i].id === id) {

                return commands[i];
            }
        }

        return null;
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
            frame.artwork,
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
            frame.graphics,
            null
        );

        assert.strictEqual(
            frame.extendedTelemetry,
            null
        );

        assertHiddenMedia(frame);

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

        var content =
            frame.graphics.bcPanel.content;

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
            artwork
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
            findText(frame, "media_album")
        );

        assert.ok(
            findText(frame, "media_elapsed")
        );

        assert.ok(
            findText(frame, "media_duration")
        );

        assert.ok(
            findText(frame, "compact_power")
        );

        if (artwork) {

            assert.ok(frame.artwork);

            assert.strictEqual(
                frame.artwork.reference,
                "simulation-artwork-placeholder"
            );

            assert.strictEqual(
                frame.artwork.decoded,
                false
            );

            assert.strictEqual(
                frame.artwork.textureUploaded,
                false
            );

            assert.strictEqual(
                content.artwork,
                "simulation-artwork-placeholder"
            );

        } else {

            assert.strictEqual(
                frame.artwork,
                null
            );

            assert.strictEqual(
                content.artwork,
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
        "Independent Media Graphics Integration"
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
     * Theme and playback time conversion.
     */

    assert.strictEqual(
        resolveTheme(0),
        "luxury_hybrid"
    );

    assert.strictEqual(
        resolveTheme(4),
        "executive_fullview"
    );

    assert.strictEqual(
        resolveTheme(99),
        null
    );

    assert.strictEqual(
        parseTime("1:26"),
        86
    );

    assert.strictEqual(
        parseTime("3:20"),
        200
    );

    assert.strictEqual(
        parseTime("1:02:03"),
        3723
    );

    assert.strictEqual(
        parseTime("1:99"),
        null
    );

    assert.strictEqual(
        parseTime("invalid"),
        null
    );

    console.log(
        "PASS: Theme and playback conversion"
    );

    /*
     * Extended telemetry conversion.
     */

    var store = signals.createStore({
        clock: clock
    });

    var simulation =
        signals.createSimulation(store);

    var display =
        profile.createDisplayModel(
            simulation.snapshot(),
            {
                bcMode: 2
            }
        );

    var telemetry =
        convertTelemetry(display);

    assert.strictEqual(
        telemetry.gLong,
        0.12
    );

    assert.strictEqual(
        telemetry.gLat,
        0.08
    );

    approximately(
        telemetry.gMagnitude,
        Math.sqrt(
            0.12 * 0.12 +
            0.08 * 0.08
        ),
        0.0001
    );

    assert.strictEqual(
        telemetry.tripKm,
        38.5
    );

    assert.strictEqual(
        telemetry.averageSpeedKmh,
        62.8
    );

    approximately(
        telemetry.fuelEconomy,
        42.6,
        0.15
    );

    assert.strictEqual(
        telemetry.consumptionL100Km,
        5.52
    );

    assert.strictEqual(
        telemetry.electricDrivingPercent,
        64
    );

    assert.strictEqual(
        telemetry.electricPowerKw,
        28
    );

    assert.strictEqual(
        telemetry.torqueNm,
        180
    );

    assert.strictEqual(
        telemetry.rpm,
        1650
    );

    assert.strictEqual(
        telemetry.batteryTempC,
        24
    );

    console.log(
        "PASS: Extended telemetry conversion"
    );

    /*
     * Missing telemetry remains null.
     */

    var missing =
        convertExtendedTelemetry({});

    Object.keys(missing).forEach(
        function(key) {

            assert.strictEqual(
                missing[key],
                null
            );
        }
    );

    console.log(
        "PASS: Missing telemetry handling"
    );

    /*
     * Invalid values and units.
     */

    var invalid = clone(display);

    invalid.extendedTelemetry
        .acceleration.longitudinal.value = 99;

    assert.strictEqual(
        convertTelemetry(invalid).gLong,
        null
    );

    assert.strictEqual(
        convertTelemetry(invalid).gMagnitude,
        null
    );

    invalid = clone(display);

    invalid.extendedTelemetry
        .trip.distanceKm.unit = "mi";

    assert.strictEqual(
        convertTelemetry(invalid).tripKm,
        null
    );

    invalid = clone(display);

    invalid.extendedTelemetry
        .performance.electricPowerKw.valid = false;

    assert.strictEqual(
        convertTelemetry(invalid).electricPowerKw,
        null
    );

    invalid = clone(display);

    invalid.extendedTelemetry
        .simulationOnly = false;

    assert.strictEqual(
        convertTelemetry(invalid).gLong,
        null
    );

    assert.strictEqual(
        convertTelemetry(invalid).rpm,
        null
    );

    console.log(
        "PASS: Extended telemetry validation"
    );

    /*
     * Signed electric power and zero RPM.
     */

    store.update(
        "electricPowerKw",
        -15,
        "simulation"
    );

    store.update(
        "rpm",
        0,
        "simulation"
    );

    display =
        profile.createDisplayModel(
            store.snapshot()
        );

    telemetry =
        convertTelemetry(display);

    assert.strictEqual(
        telemetry.electricPowerKw,
        -15
    );

    assert.strictEqual(
        telemetry.rpm,
        0
    );

    console.log(
        "PASS: Regeneration and zero RPM"
    );

    /*
     * Optional telemetry expiration.
     */

    now += 600;

    display =
        profile.createDisplayModel(
            store.snapshot()
        );

    telemetry =
        convertTelemetry(display);

    assert.strictEqual(
        telemetry.gLong,
        null
    );

    assert.strictEqual(
        telemetry.gLat,
        null
    );

    assert.strictEqual(
        telemetry.gMagnitude,
        null
    );

    assert.strictEqual(
        telemetry.tripKm,
        38.5
    );

    console.log(
        "PASS: Stale optional telemetry"
    );

    /*
     * Initial fallback and recovery.
     */

    var frame = bridge.renderFrame();

    assertFallback(frame);

    frame = recover();

    assert.strictEqual(
        frame.customDisplayVisible,
        true
    );

    assert.strictEqual(
        frame.mode,
        "offline-graphics-plan"
    );

    assert.strictEqual(
        frame.graphics.shader.loaded,
        true
    );

    approximately(
        frame.graphics.shader.uniforms.u_speed,
        54,
        1
    );

    assert.strictEqual(
        frame.graphics.shader.uniforms.u_power,
        42
    );

    assert.deepStrictEqual(
        frame.graphics.shader.uniforms.u_resolution,
        [1920, 720]
    );

    assert.ok(
        frame.graphics.text.length > 0
    );

    console.log(
        "PASS: Native graphics plan"
    );

    /*
     * Guarded extended telemetry.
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

    approximately(
        frame.extendedTelemetry.fuelEconomy,
        42.6,
        0.15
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

    console.log(
        "PASS: Guarded extended telemetry"
    );

    /*
     * Extended BC modes.
     */

    var extendedModes = [
        {
            id: 2,
            type: "g-force"
        },
        {
            id: 3,
            type: "trip"
        },
        {
            id: 4,
            type: "fuel-economy"
        },
        {
            id: 5,
            type: "sport"
        }
    ];

    for (
        var e = 0;
        e < extendedModes.length;
        e++
    ) {

        bridge.setBCMode(
            extendedModes[e].id
        );

        frame = bridge.renderFrame();

        assert.strictEqual(
            frame.customDisplayVisible,
            true
        );

        assert.strictEqual(
            frame.graphics.bcPanel.content.type,
            extendedModes[e].type
        );

        assert.strictEqual(
            frame.extendedTelemetry.gLong,
            0.12
        );

        assert.strictEqual(
            frame.extendedTelemetry.tripKm,
            38.5
        );

        assert.strictEqual(
            frame.extendedTelemetry.electricPowerKw,
            28
        );

        assertHiddenMedia(frame);
    }

    console.log(
        "PASS: Extended BC mode integration"
    );

    /*
     * Invalid optional telemetry must not
     * disable the entire graphics plan.
     */

    var optional =
        vehicle.createTestFrame(now);

    optional.values.gLong = 99;

    bridge.ingestVehicle(optional);

    frame = bridge.renderFrame();

    assert.strictEqual(
        frame.customDisplayVisible,
        true
    );

    assert.strictEqual(
        frame.extendedTelemetry.gLong,
        null
    );

    assert.strictEqual(
        frame.extendedTelemetry.gMagnitude,
        null
    );

    frame = refresh();

    assert.strictEqual(
        frame.extendedTelemetry.gLong,
        0.12
    );

    console.log(
        "PASS: Optional telemetry recovery"
    );

    /*
     * Music with artwork enabled.
     */

    bridge.setBCMode(1);

    bridge.setArtworkEnabled(true);

    frame = bridge.renderFrame();

    assertMusic(frame, true);

    assert.strictEqual(
        frame.graphics.bcPanel.content.metadata.elapsed,
        "1:26"
    );

    var originalMetadata = clone(
        frame.graphics.bcPanel.content.metadata
    );

    console.log(
        "PASS: Music with artwork enabled"
    );

    /*
     * Music without artwork.
     */

    bridge.setArtworkEnabled(false);

    frame = bridge.renderFrame();

    assertMusic(frame, false);

    assert.deepStrictEqual(
        frame.graphics.bcPanel.content.metadata,
        originalMetadata
    );

    assert.strictEqual(
        frame.navigationVisible,
        true
    );

    console.log(
        "PASS: Music metadata without artwork"
    );

    /*
     * Re-enable artwork without changing
     * the current playback metadata.
     */

    bridge.setArtworkEnabled(true);

    frame = bridge.renderFrame();

    assertMusic(frame, true);

    assert.deepStrictEqual(
        frame.graphics.bcPanel.content.metadata,
        originalMetadata
    );

    console.log(
        "PASS: Independent artwork restoration"
    );

    /*
     * Preserve artwork preference across
     * BC mode changes.
     */

    bridge.setArtworkEnabled(false);

    bridge.setBCMode(0);

    frame = bridge.renderFrame();

    assertHiddenMedia(frame);

    bridge.setBCMode(1);

    frame = bridge.renderFrame();

    assertMusic(frame, false);

    console.log(
        "PASS: Artwork preference persistence"
    );

    /*
     * All five themes, six BC modes,
     * and two artwork preferences.
     */

    var combinations = 0;

    for (var theme = 0; theme < 5; theme++) {

        assert.strictEqual(
            bridge.setTheme(theme),
            true
        );

        for (var mode = 0; mode < 6; mode++) {

            assert.strictEqual(
                bridge.setBCMode(mode),
                true
            );

            for (var art = 0; art < 2; art++) {

                bridge.setArtworkEnabled(
                    art === 1
                );

                frame = bridge.renderFrame();

                assert.strictEqual(
                    frame.customDisplayVisible,
                    true
                );

                assert.strictEqual(
                    frame.graphics.shader.uniforms.u_theme,
                    theme
                );

                assert.strictEqual(
                    frame.graphics.shader.uniforms.u_bcMode,
                    mode
                );

                assert.strictEqual(
                    frame.vehicleOutputAllowed,
                    false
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
     * Unsupported image references must
     * not disable valid music metadata.
     */

    var mediaFixture = {

        simulationOnly: true,

        nativeOutputEnabled: false,

        vehicleOutputAllowed: false,

        customDisplayVisible: true,

        gaugesVisible: true,

        mediaVisible: true,

        musicMetadataVisible: true,

        artworkVisible: true,

        display: {
            bcMode: {
                id: 1
            }
        },

        media: {

            visible: true,

            musicMetadataVisible: true,

            artworkVisible: true,

            simulationOnly: true,

            vehicleOutputAllowed: false,

            title: "Midnight Drive",

            artist: "Night Avenue",

            album: "After Dark",

            elapsed: "1:26",

            duration: "3:20",

            playing: true,

            artwork: {
                type: "image"
            }
        }
    };

    var visibility =
        resolveMediaVisibility(mediaFixture);

    assert.strictEqual(
        visibility.musicMetadataVisible,
        true
    );

    assert.strictEqual(
        visibility.artworkVisible,
        false
    );

    assert.strictEqual(
        visibility.artwork,
        null
    );

    var converted = convertMedia(
        mediaFixture.media,
        visibility.artworkVisible
    );

    assert.strictEqual(
        converted.title,
        "Midnight Drive"
    );

    assert.strictEqual(
        converted.elapsed,
        86
    );

    assert.strictEqual(
        converted.artwork,
        null
    );

    console.log(
        "PASS: Unsupported artwork isolation"
    );

    /*
     * Reject unsafe media visibility claims.
     */

    mediaFixture.media.vehicleOutputAllowed = true;

    visibility =
        resolveMediaVisibility(mediaFixture);

    assert.strictEqual(
        visibility.musicMetadataVisible,
        false
    );

    assert.strictEqual(
        visibility.artworkVisible,
        false
    );

    console.log(
        "PASS: Media output restrictions"
    );

    /*
     * Independent navigation visibility.
     */

    bridge.setBCMode(1);

    bridge.setArtworkEnabled(false);

    bridge.setNavigationEnabled(false);

    frame = bridge.renderFrame();

    assertMusic(frame, false);

    assert.strictEqual(
        frame.graphics.map.enabled,
        false
    );

    bridge.setNavigationEnabled(true);

    frame = bridge.renderFrame();

    assertMusic(frame, false);

    assert.strictEqual(
        frame.graphics.map.enabled,
        true
    );

    console.log(
        "PASS: Independent navigation visibility"
    );

    /*
     * Allow music to expire while vehicle
     * telemetry and heartbeats remain fresh.
     */

    bridge.setArtworkEnabled(true);

    for (var stale = 0; stale < 61; stale++) {

        now += 250;

        assert.strictEqual(
            bridge.ingestVehicle(
                vehicle.createTestFrame(now)
            ).accepted,
            true
        );

        bridge.reportRenderer(true);

        bridge.reportConnection(true);

        frame = bridge.renderFrame();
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

    assert.strictEqual(
        findText(frame, "media_title"),
        null
    );

    assert.strictEqual(
        findText(frame, "media_artist"),
        null
    );

    assert.ok(
        findText(frame, "compact_power")
    );

    assert.strictEqual(
        frame.graphics.bcPanel.content.metadata,
        null
    );

    console.log(
        "PASS: Stale media graphics suppression"
    );

    frame = refresh();

    assertMusic(frame, true);

    console.log(
        "PASS: Media graphics recovery"
    );

    /*
     * Simulated warning fallback.
     */

    var warning =
        vehicle.createTestFrame(now);

    warning.values.warningActive = true;

    bridge.ingestVehicle(warning);

    frame = bridge.renderFrame();

    assertFallback(frame);

    console.log(
        "PASS: Warning graphics suppression"
    );

    frame = recover();

    assertMusic(frame, true);

    console.log(
        "PASS: Controlled graphics recovery"
    );

    /*
     * Renderer failure.
     */

    bridge.reportRenderer(false);

    frame = bridge.renderFrame();

    assertFallback(frame);

    console.log(
        "PASS: Renderer failure suppression"
    );

    frame = recover();

    assertMusic(frame, true);

    /*
     * Connection failure.
     */

    bridge.reportConnection(false);

    frame = bridge.renderFrame();

    assertFallback(frame);

    console.log(
        "PASS: Connection failure suppression"
    );

    frame = recover();

    assertMusic(frame, true);

    /*
     * Stale vehicle telemetry.
     */

    now += 600;

    frame = bridge.renderFrame();

    assertFallback(frame);

    console.log(
        "PASS: Stale telemetry suppression"
    );

    frame = recover();

    assertMusic(frame, true);

    /*
     * Preserve disabled artwork preference
     * during failure and recovery.
     */

    bridge.setArtworkEnabled(false);

    frame = bridge.renderFrame();

    assertMusic(frame, false);

    bridge.reportRenderer(false);

    frame = bridge.renderFrame();

    assertFallback(frame);

    frame = recover();

    assertMusic(frame, false);

    console.log(
        "PASS: Artwork preference after recovery"
    );

    /*
     * Manual graphics disable.
     */

    bridge.setEnabled(false);

    frame = bridge.renderFrame();

    assertFallback(frame);

    console.log(
        "PASS: Manual graphics disable"
    );

    bridge.setEnabled(true);

    frame = recover();

    assert.strictEqual(
        frame.customDisplayVisible,
        true
    );

    assertHiddenMedia(frame);

    bridge.setBCMode(1);

    frame = bridge.renderFrame();

    assertMusic(frame, false);

    console.log(
        "PASS: Controlled graphics re-enable"
    );

    /*
     * Independent visibility statistics.
     */

    var stats = bridge.getStatistics();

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
        stats.frames,
        stats.previewFrames +
            stats.fallbackFrames
    );

    console.log(
        "PASS: Graphics visibility statistics"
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

    console.log(
        "PASS: Vehicle output restrictions"
    );

    /*
     * Full bridge reset.
     */

    bridge.reset();

    stats = bridge.getStatistics();

    assert.strictEqual(
        stats.frames,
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

    assertFallback(
        bridge.renderFrame()
    );

    console.log(
        "PASS: Graphics bridge reset"
    );

    console.log("");

    console.log(
        "================================"
    );

    console.log(
        "GRAPHICS BRIDGE SUMMARY"
    );

    console.log(
        "================================"
    );

    console.log("Gauge themes: 5");

    console.log("BC modes: 6");

    console.log("Graphics combinations: 60");

    console.log("Extended telemetry: ENABLED");

    console.log("Independent metadata: ENABLED");

    console.log("Independent artwork: ENABLED");

    console.log("Media expiration: TESTED");

    console.log("Image decoding: DISABLED");

    console.log("Texture uploads: DISABLED");

    console.log("Simulation only: YES");

    console.log("Live telemetry: UNVERIFIED");

    console.log("Native output: DISABLED");

    console.log("Vehicle rendering: DISABLED");

    console.log("Factory fallback: UNVERIFIED");

    console.log("RESULT: PASS");
}
