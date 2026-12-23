"use strict";

/*
 * ID7-FullMap v0.12.0
 * Native Graphics Bridge
 * Extended Telemetry Integration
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

function getConfiguration() {
    return {
        version: VERSION,
        runtimeTarget: "Node.js 8.16.2",
        displayWidth: 1920,
        displayHeight: 720,
        themeCount: 5,
        bcModeCount: 6,
        extendedTelemetryEnabled: true,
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

function resolveArtwork(artwork) {
    if (!isObject(artwork)) {
        return null;
    }

    if (artwork.type === "placeholder") {
        return "simulation-artwork-placeholder";
    }

    /*
     * Actual image decoding and texture upload
     * are not implemented by this bridge.
     */

    return null;
}

function getDisplayValue(field, min, max) {
    if (!isObject(field) ||
        field.valid === false) {
        return null;
    }

    return validNumber(field.value, min, max);
}

/*
 * Extended telemetry fields must explicitly
 * report valid data and the expected units.
 */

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

    return validNumber(field.value, min, max);
}

/*
 * Convert the extended vehicle profile
 * into native renderer telemetry.
 *
 * Missing, invalid or stale optional signals
 * remain null rather than becoming zero.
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
        display.speed, 0, 400
    );

    var electricRange = getDisplayValue(
        display.electricRange, 0, 2000
    );

    var fuelRange = getDisplayValue(
        display.fuelRange, 0, 3000
    );

    var temperature = getDisplayValue(
        display.temperature, -112, 176
    );

    var extended = convertExtendedTelemetry(
        display
    );

    /*
     * The existing display model uses US units
     * for its primary gauges.
     *
     * The native renderer expects metric inputs
     * for speed, distance and temperature.
     *
     * Extended telemetry already preserves
     * its original metric values.
     */

    return {
        speedKmh: speed === null
            ? null
            : speed / 0.621371,

        powerPercent: getDisplayValue(
            display.power, 0, 100
        ),

        batteryPercent: getDisplayValue(
            display.battery, 0, 100
        ),

        fuelPercent: getDisplayValue(
            display.fuel, 0, 100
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

        /*
         * Existing native renderer fields.
         */

        gLong: extended.gLong,

        gLat: extended.gLat,

        tripKm: extended.tripKm,

        averageSpeedKmh:
            extended.averageSpeedKmh,

        fuelEconomy:
            extended.fuelEconomy,

        electricPowerKw:
            extended.electricPowerKw,

        /*
         * Additional fields prepared for
         * subsequent native renderer support.
         */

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

function convertMedia(display) {
    if (!isObject(display) ||
        display.visible !== true) {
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

    var elapsed = parseTime(display.elapsed);

    var duration = parseTime(display.duration);

    if (elapsed !== null &&
        duration !== null &&
        elapsed > duration) {
        elapsed = null;
    }

    return {
        title: display.title,

        artist: display.artist,

        album: display.album,

        elapsed: elapsed,

        duration: duration,

        playing: display.playing === true,

        artwork: resolveArtwork(
            display.artwork
        )
    };
}

function createBridge(options) {
    options = options || {};

    var clock = typeof options.clock === "function"
        ? options.clock
        : Date.now;

    var adapter = adapters.createRenderer({
        clock: clock
    });

    var renderer = native.createRenderer();

    var statistics = {
        frames: 0,
        previewFrames: 0,
        fallbackFrames: 0
    };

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
         * Always request a fresh guarded frame.
         * Never reuse cached adapter frames.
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
            return fallback("invalid-theme");
        }

        if (!renderer.setTheme(theme)) {
            return fallback("theme-rejected");
        }

        if (!renderer.setBCMode(
            display.bcMode.id
        )) {
            return fallback("bc-mode-rejected");
        }

        var telemetry = convertTelemetry(display);

        if (telemetry.speedKmh === null) {
            return fallback("invalid-speed");
        }

        /*
         * Never substitute zero for missing
         * hybrid power data.
         */

        if (telemetry.powerPercent === null) {
            return fallback("invalid-power");
        }

        renderer.updateTelemetry(telemetry);

        /*
         * Preserve the existing accent selection
         * behavior of the native renderer.
         */

        renderer.setAccent(null);

        if (typeof display.accent === "string") {
            renderer.setAccent(display.accent);
        }

        renderer.setNightMode(
            display.nightMode === true
        );

        renderer.setMapEnabled(
            frame.navigationVisible === true
        );

        renderer.setWarning(null);

        renderer.setGuidance(null);

        renderer.updateMedia(
            convertMedia(
                frame.mediaVisible
                    ? frame.media
                    : null
            )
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

        statistics.previewFrames++;

        /*
         * Extended telemetry is also included
         * in the offline bridge output for
         * diagnostics and future runtime use.
         *
         * This does not submit graphics or
         * communicate with the vehicle.
         */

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
                frame.mediaVisible === true,

            graphics: graphics,

            extendedTelemetry:
                convertExtendedTelemetry(display),

            artwork:
                frame.mediaVisible &&
                frame.media &&
                frame.media.artwork
                    ? {
                        type: frame.media.artwork.type,

                        reference: resolveArtwork(
                            frame.media.artwork
                        ),

                        decoded: false,

                        textureUploaded: false
                    }
                    : null,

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

        statistics = {
            frames: 0,
            previewFrames: 0,
            fallbackFrames: 0
        };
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

    createBridge: createBridge,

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

    var profile = require("./vehicle_profile");

    var signals = require("./vehicle_signals");

    var now = 1000;

    var bridge = createBridge({
        clock: function() {
            return now;
        }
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

    console.log("");

    console.log(
        "ID7-FullMap v0.12.0 Graphics Bridge"
    );

    console.log(
        "Module compatibility version: " +
        VERSION
    );

    console.log(
        "Node.js runtime: " + process.version
    );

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

    console.log("PASS: Theme ID conversion");

    assert.strictEqual(parseTime("1:26"), 86);

    assert.strictEqual(parseTime("3:20"), 200);

    assert.strictEqual(parseTime("1:02:03"), 3723);

    assert.strictEqual(parseTime("1:99"), null);

    assert.strictEqual(parseTime("invalid"), null);

    console.log("PASS: Playback time conversion");

    /*
     * Extended telemetry conversion tests.
     */

    var store = signals.createStore({
        clock: function() {
            return now;
        }
    });

    var simulation = signals.createSimulation(
        store
    );

    var display = profile.createDisplayModel(
        simulation.snapshot(),
        {
            bcMode: 2
        }
    );

    var telemetry = convertTelemetry(display);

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
        Math.sqrt(0.12 * 0.12 + 0.08 * 0.08),
        0.0001
    );

    console.log("PASS: G-Force telemetry conversion");

    assert.strictEqual(
        telemetry.tripKm,
        38.5
    );

    assert.strictEqual(
        telemetry.averageSpeedKmh,
        62.8
    );

    console.log("PASS: Trip telemetry conversion");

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

    console.log("PASS: Efficiency telemetry conversion");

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

    console.log("PASS: Performance telemetry conversion");

    /*
     * Missing extended telemetry must remain
     * unavailable.
     */

    var missing = convertTelemetry({});

    assert.strictEqual(missing.gLong, null);

    assert.strictEqual(missing.gLat, null);

    assert.strictEqual(missing.tripKm, null);

    assert.strictEqual(missing.averageSpeedKmh, null);

    assert.strictEqual(missing.fuelEconomy, null);

    assert.strictEqual(missing.electricPowerKw, null);

    assert.strictEqual(missing.torqueNm, null);

    assert.strictEqual(missing.rpm, null);

    console.log("PASS: Missing telemetry handling");

    /*
     * Reject invalid values, units and
     * non-simulation telemetry.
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

    invalid.extendedTelemetry.simulationOnly = false;

    assert.strictEqual(
        convertTelemetry(invalid).gLong,
        null
    );

    assert.strictEqual(
        convertTelemetry(invalid).rpm,
        null
    );

    console.log("PASS: Extended telemetry validation");

    /*
     * Signed electric power and zero engine
     * speed are valid simulated readings.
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

    display = profile.createDisplayModel(
        store.snapshot()
    );

    telemetry = convertTelemetry(display);

    assert.strictEqual(
        telemetry.electricPowerKw,
        -15
    );

    assert.strictEqual(
        telemetry.rpm,
        0
    );

    console.log("PASS: Regeneration and zero RPM");

    /*
     * Verify optional acceleration expiration.
     */

    now += 600;

    display = profile.createDisplayModel(
        store.snapshot()
    );

    telemetry = convertTelemetry(display);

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

    console.log("PASS: Stale optional telemetry");

    /*
     * Existing graphics bridge integration tests.
     */

    var frame = bridge.renderFrame();

    assert.strictEqual(
        frame.customDisplayVisible,
        false
    );

    assert.strictEqual(frame.graphics, null);

    assert.strictEqual(
        frame.extendedTelemetry,
        null
    );

    console.log("PASS: Initial protected state");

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

    console.log("PASS: Native graphics plan");

    approximately(
        frame.graphics.shader.uniforms.u_speed,
        54,
        1
    );

    assert.strictEqual(
        frame.graphics.shader.uniforms.u_power,
        42
    );

    console.log("PASS: Gauge uniform conversion");

    assert.strictEqual(
        frame.graphics.shader.uniforms
            .u_resolution[0],
        1920
    );

    assert.strictEqual(
        frame.graphics.shader.uniforms
            .u_resolution[1],
        720
    );

    console.log("PASS: Display resolution");

    assert.ok(frame.graphics.text.length > 0);

    console.log("PASS: Dynamic text commands");

    /*
     * Verify extended telemetry reaches
     * the guarded graphics bridge.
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

    console.log("PASS: Guarded extended telemetry");

    /*
     * Verify BC panel types and confirm
     * the extended bridge data remains
     * available for each mode.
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
    }

    console.log("PASS: Extended BC mode integration");

    /*
     * Missing optional telemetry must not
     * disable the entire graphics session.
     */

    var optional = vehicle.createTestFrame(now);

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

    console.log("PASS: Optional telemetry recovery");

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

            combinations++;
        }
    }

    assert.strictEqual(combinations, 30);

    console.log("PASS: All 30 graphics combinations");

    bridge.setBCMode(1);

    frame = bridge.renderFrame();

    assert.strictEqual(frame.mediaVisible, true);

    assert.strictEqual(
        frame.graphics.bcPanel.content.type,
        "music"
    );

    assert.strictEqual(
        frame.graphics.bcPanel.content.metadata.title,
        "Midnight Drive"
    );

    assert.strictEqual(
        frame.graphics.bcPanel.content.metadata.elapsed,
        "1:26"
    );

    console.log("PASS: Music graphics integration");

    assert.strictEqual(
        frame.artwork.decoded,
        false
    );

    assert.strictEqual(
        frame.artwork.textureUploaded,
        false
    );

    console.log("PASS: Artwork output restrictions");

    /*
     * Preserve the v0.11.1 artwork fix.
     */

    bridge.setArtworkEnabled(false);

    frame = bridge.renderFrame();

    assert.strictEqual(
        frame.customDisplayVisible,
        true
    );

    assert.strictEqual(
        frame.artwork,
        null
    );

    bridge.setArtworkEnabled(true);

    frame = bridge.renderFrame();

    assert.ok(frame.artwork);

    console.log("PASS: Artwork visibility regression");

    bridge.setNavigationEnabled(false);

    frame = bridge.renderFrame();

    assert.strictEqual(
        frame.graphics.map.enabled,
        false
    );

    bridge.setNavigationEnabled(true);

    console.log("PASS: Map visibility");

    var warning = vehicle.createTestFrame(now);

    warning.values.warningActive = true;

    bridge.ingestVehicle(warning);

    frame = bridge.renderFrame();

    assert.strictEqual(
        frame.customDisplayVisible,
        false
    );

    assert.strictEqual(frame.graphics, null);

    assert.strictEqual(frame.artwork, null);

    assert.strictEqual(
        frame.extendedTelemetry,
        null
    );

    console.log("PASS: Warning graphics suppression");

    frame = recover();

    assert.strictEqual(
        frame.customDisplayVisible,
        true
    );

    console.log("PASS: Controlled graphics recovery");

    bridge.reportRenderer(false);

    frame = bridge.renderFrame();

    assert.strictEqual(frame.graphics, null);

    console.log("PASS: Renderer failure suppression");

    recover();

    bridge.reportConnection(false);

    frame = bridge.renderFrame();

    assert.strictEqual(frame.graphics, null);

    console.log("PASS: Connection failure suppression");

    recover();

    now += 600;

    frame = bridge.renderFrame();

    assert.strictEqual(frame.graphics, null);

    assert.strictEqual(
        frame.extendedTelemetry,
        null
    );

    console.log("PASS: Stale telemetry suppression");

    recover();

    bridge.setEnabled(false);

    frame = bridge.renderFrame();

    assert.strictEqual(frame.graphics, null);

    console.log("PASS: Manual graphics disable");

    bridge.setEnabled(true);

    frame = recover();

    assert.strictEqual(
        frame.customDisplayVisible,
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

    assert.strictEqual(
        canConnectToVehicle(),
        false
    );

    assert.strictEqual(
        canRenderOnVehicle(),
        false
    );

    console.log("PASS: Vehicle output restrictions");

    bridge.reset();

    assert.strictEqual(
        bridge.getStatistics().frames,
        0
    );

    assert.strictEqual(
        bridge.renderFrame().graphics,
        null
    );

    console.log("PASS: Graphics bridge reset");

    console.log("");

    console.log("Gauge themes: 5");

    console.log("BC modes: 6");

    console.log("Graphics combinations: 30");

    console.log("Extended telemetry: ENABLED");

    console.log("Live telemetry: UNVERIFIED");

    console.log("Native output: DISABLED");

    console.log("Vehicle rendering: DISABLED");

    console.log("Factory fallback: UNVERIFIED");

    console.log("RESULT: PASS");
}
