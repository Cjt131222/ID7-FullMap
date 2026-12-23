"use strict";

/*
 * ID7-FullMap v0.12.0
 * Extended Native Renderer
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Offline simulation only.
 * Node.js 8 compatible.
 * No vehicle connections or diagnostic requests.
 */

var fs = require("fs");
var path = require("path");

var themes = require("./native_themes");
var fonts = require("./native_fonts");

var VERSION = "0.7.0";

var VEHICLE_RENDERING_ENABLED = false;

var THEME_IDS = [
    "luxury_hybrid",
    "minimalist_fullmap",
    "modern_bmw",
    "classic_digital",
    "executive_fullview"
];

function isNumber(value) {
    return typeof value === "number" &&
        isFinite(value);
}

function clone(value) {
    return JSON.parse(JSON.stringify(value));
}

function validNumber(value, min, max) {
    if (!isNumber(value) ||
        value < min ||
        value > max) {
        return null;
    }

    return value;
}

function formatNumeric(value, decimals, unit) {
    if (!isNumber(value)) {
        return "--";
    }

    return value.toFixed(decimals) +
        (unit ? " " + unit : "");
}

function loadShader() {
    var filename = path.join(
        __dirname,
        "native_gauges.glsl"
    );

    return fs.readFileSync(
        filename,
        "utf8"
    );
}

function createState() {
    return {
        theme: THEME_IDS[0],
        bcMode: 0,
        accent: null,
        nightMode: true,
        mapEnabled: true,

        telemetry: {
            speedKmh: null,
            powerPercent: null,
            batteryPercent: null,
            fuelPercent: null,
            electricRangeKm: null,
            fuelRangeKm: null,
            temperatureC: null,
            gear: null,
            drivingMode: null,

            gLong: null,
            gLat: null,
            gMagnitude: null,

            tripKm: null,
            averageSpeedKmh: null,

            fuelEconomy: null,
            consumptionL100Km: null,
            electricDrivingPercent: null,

            electricPowerKw: null,
            torqueNm: null,
            rpm: null,
            batteryTempC: null
        },

        media: {
            title: "",
            artist: "",
            album: "",
            elapsed: null,
            duration: null,
            playing: false,
            artwork: null
        },

        guidance: null,
        warning: null,

        simulationOnly: true,
        vehicleOutput: false
    };
}

function createRenderer() {

    var state = createState();

    var shader = loadShader();

    function setTheme(id) {
        if (THEME_IDS.indexOf(id) === -1) {
            return false;
        }

        state.theme = id;

        return true;
    }

    function setBCMode(index) {
        if (!isNumber(index) ||
            Math.floor(index) !== index ||
            index < 0 ||
            index >= themes.bcModes.length) {
            return false;
        }

        state.bcMode = index;

        return true;
    }

    function cycleBCMode() {
        state.bcMode =
            (state.bcMode + 1) %
            themes.bcModes.length;

        return themes.getBCMode(
            state.bcMode
        );
    }

    function setAccent(color) {
        var allowed = [
            themes.colors.hybrid,
            themes.colors.white,
            themes.colors.sport,
            themes.colors.green,

            "#69c8ff",
            "#55e6d1",
            "#55e6a1",
            "#ff5555",
            "#ffffff"
        ];

        if (color === null) {
            state.accent = null;

            return true;
        }

        if (allowed.indexOf(color) === -1) {
            return false;
        }

        state.accent = color;

        return true;
    }

    function setNightMode(enabled) {
        state.nightMode = enabled === true;
    }

    function setMapEnabled(enabled) {
        state.mapEnabled = enabled === true;
    }

    function updateTelemetry(data) {

        data = data || {};

        var longitudinal = validNumber(
            data.gLong, -5, 5
        );

        var lateral = validNumber(
            data.gLat, -5, 5
        );

        var magnitude = null;

        /*
         * Calculate combined acceleration
         * from validated individual axes.
         */

        if (longitudinal !== null &&
            lateral !== null) {

            magnitude = Math.sqrt(
                longitudinal * longitudinal +
                lateral * lateral
            );
        }

        state.telemetry = {

            speedKmh: validNumber(
                data.speedKmh, 0, 400
            ),

            powerPercent: validNumber(
                data.powerPercent, 0, 100
            ),

            batteryPercent: validNumber(
                data.batteryPercent, 0, 100
            ),

            fuelPercent: validNumber(
                data.fuelPercent, 0, 100
            ),

            electricRangeKm: validNumber(
                data.electricRangeKm, 0, 2000
            ),

            fuelRangeKm: validNumber(
                data.fuelRangeKm, 0, 3000
            ),

            temperatureC: validNumber(
                data.temperatureC, -80, 80
            ),

            gear: fonts.formatGear(
                data.gear
            ),

            drivingMode:
                fonts.formatDrivingMode(
                    data.drivingMode
                ),

            gLong: longitudinal,

            gLat: lateral,

            gMagnitude: magnitude,

            tripKm: validNumber(
                data.tripKm, 0, 100000
            ),

            averageSpeedKmh: validNumber(
                data.averageSpeedKmh, 0, 400
            ),

            fuelEconomy: validNumber(
                data.fuelEconomy, 0, 999
            ),

            consumptionL100Km: validNumber(
                data.consumptionL100Km, 0, 100
            ),

            electricDrivingPercent: validNumber(
                data.electricDrivingPercent, 0, 100
            ),

            electricPowerKw: validNumber(
                data.electricPowerKw, -500, 500
            ),

            torqueNm: validNumber(
                data.torqueNm, -2000, 2000
            ),

            rpm: validNumber(
                data.rpm, 0, 10000
            ),

            batteryTempC: validNumber(
                data.batteryTempC, -60, 100
            )
        };
    }

    function updateMedia(data) {

        data = data || {};

        state.media = {

            title: fonts.cleanText(data.title),

            artist: fonts.cleanText(data.artist),

            album: fonts.cleanText(data.album),

            elapsed: validNumber(
                data.elapsed, 0, 86400
            ),

            duration: validNumber(
                data.duration, 0, 86400
            ),

            playing: data.playing === true,

            artwork:
                typeof data.artwork === "string"
                    ? data.artwork.slice(0, 128)
                    : null
        };
    }

    function setGuidance(data) {
        if (!data) {
            state.guidance = null;

            return;
        }

        state.guidance = {

            instruction: fonts.cleanText(
                data.instruction
            ).slice(0, 120),

            distance: fonts.cleanText(
                data.distance
            ).slice(0, 32),

            simulationOnly: true
        };
    }

    function setWarning(message) {

        var text = fonts.cleanText(
            message
        ).slice(0, 120);

        state.warning = text || null;
    }

    function getAccent() {

        if (state.accent !== null) {
            return state.accent;
        }

        return themes.getAccent(
            state.telemetry.drivingMode,
            state.accent
        );
    }

    function hexToRGB(color) {
        return [

            parseInt(
                color.slice(1, 3), 16
            ) / 255,

            parseInt(
                color.slice(3, 5), 16
            ) / 255,

            parseInt(
                color.slice(5, 7), 16
            ) / 255
        ];
    }

    function createUniforms() {

        var t = state.telemetry;

        var speedValid =
            t.speedKmh !== null;

        var powerValid =
            t.powerPercent !== null;

        return {

            u_resolution: [1920, 720],

            u_speed: speedValid
                ? t.speedKmh * 0.621371
                : 0,

            u_power: powerValid
                ? t.powerPercent
                : 0,

            u_theme: THEME_IDS.indexOf(
                state.theme
            ),

            u_bcMode: state.bcMode,

            u_accent: hexToRGB(
                getAccent()
            ),

            speedValid: speedValid,

            powerValid: powerValid
        };
    }

    function createExtendedTelemetry() {

        var t = state.telemetry;

        var batteryTempF =
            t.batteryTempC === null
                ? null
                : t.batteryTempC * 9 / 5 + 32;

        return {

            simulationOnly: true,

            liveTelemetryVerified: false,

            vehicleOutput: false,

            acceleration: {

                longitudinal: t.gLong,

                lateral: t.gLat,

                magnitude: t.gMagnitude,

                longitudinalText:
                    formatNumeric(
                        t.gLong, 2, "g"
                    ),

                lateralText:
                    formatNumeric(
                        t.gLat, 2, "g"
                    ),

                magnitudeText:
                    formatNumeric(
                        t.gMagnitude, 2, "g"
                    ),

                valid:
                    t.gLong !== null &&
                    t.gLat !== null
            },

            trip: {

                distanceKm: t.tripKm,

                distanceMiles:
                    t.tripKm === null
                        ? null
                        : t.tripKm * 0.621371,

                averageSpeedKmh:
                    t.averageSpeedKmh,

                averageSpeedMph:
                    t.averageSpeedKmh === null
                        ? null
                        : t.averageSpeedKmh *
                            0.621371
            },

            efficiency: {

                fuelEconomyMPG:
                    t.fuelEconomy,

                consumptionL100Km:
                    t.consumptionL100Km,

                electricDrivingPercent:
                    t.electricDrivingPercent
            },

            performance: {

                electricPowerKw:
                    t.electricPowerKw,

                torqueNm: t.torqueNm,

                rpm: t.rpm
            },

            battery: {

                temperatureC:
                    t.batteryTempC,

                temperatureF:
                    batteryTempF,

                temperatureText:
                    formatNumeric(
                        batteryTempF,
                        1,
                        "\u00b0F"
                    )
            }
        };
    }

    function createTextCommands() {

        var commands = [];

        var t = state.telemetry;

        var theme = themes.getTheme(
            state.theme
        );

        var color = themes.colors.primaryText;

        var accent = getAccent();

        function add(
            id, value, x, y, style, textColor
        ) {

            var command =
                fonts.createTextCommand(
                    id,
                    value,
                    x,
                    y,
                    style,
                    textColor || color
                );

            if (command) {
                commands.push(command);
            }
        }

        add(
            "speed",
            fonts.formatSpeed(
                t.speedKmh, "mph"
            ),
            theme.speed.x,
            theme.speed.y,
            "speed"
        );

        add(
            "speed_unit",
            "mph",
            theme.speed.x,
            378,
            "unit"
        );

        if (state.bcMode === 0) {

            add(
                "power",
                fonts.formatPercent(
                    t.powerPercent
                ),
                theme.power.x,
                theme.power.y,
                "power"
            );

            add(
                "power_label",
                "ePOWER",
                theme.power.x,
                375,
                "unit",
                accent
            );
        }

        add(
            "fuel_range",
            fonts.formatRange(
                t.fuelRangeKm, "mi"
            ),
            180,
            703,
            "bottomValue"
        );

        add(
            "electric_range",
            fonts.formatRange(
                t.electricRangeKm, "mi"
            ),
            1300,
            703,
            "bottomValue"
        );

        add(
            "battery",
            fonts.formatPercent(
                t.batteryPercent
            ),
            1630,
            697,
            "bottomValue"
        );

        add(
            "temperature",
            fonts.formatTemperature(
                t.temperatureC, "F"
            ),
            1800,
            697,
            "bottomValue"
        );

        add(
            "gear_mode",
            fonts.formatGear(t.gear) +
                "  " +
                fonts.formatDrivingMode(
                    t.drivingMode
                ),
            960,
            695,
            "drivingMode"
        );

        /*
         * Music BC.
         * Preserve the existing text layout.
         */

        if (state.bcMode === 1) {

            var media = fonts.formatMedia(
                state.media
            );

            add(
                "media_title",
                media.title,
                1685,
                405,
                "mediaTitle"
            );

            add(
                "media_artist",
                media.artist,
                1685,
                436,
                "mediaArtist"
            );

            add(
                "media_album",
                media.album,
                1685,
                462,
                "mediaAlbum"
            );

            add(
                "media_elapsed",
                media.elapsed,
                1580,
                520,
                "mediaTime"
            );

            add(
                "media_duration",
                media.duration,
                1790,
                520,
                "mediaTime"
            );
        }

        /*
         * G-Force BC.
         */

        if (state.bcMode === 2) {

            add(
                "gforce_heading",
                "G-FORCE",
                1685,
                145,
                "gaugeLabel",
                accent
            );

            add(
                "gforce_magnitude",
                formatNumeric(
                    t.gMagnitude, 2, "g"
                ),
                1685,
                410,
                "power"
            );

            add(
                "gforce_longitudinal",
                "LONG  " +
                    formatNumeric(
                        t.gLong, 2, "g"
                    ),
                1685,
                470,
                "gaugeLabel"
            );

            add(
                "gforce_lateral",
                "LAT  " +
                    formatNumeric(
                        t.gLat, 2, "g"
                    ),
                1685,
                510,
                "gaugeLabel"
            );
        }

        /*
         * Trip Data BC.
         */

        if (state.bcMode === 3) {

            var tripMiles =
                t.tripKm === null
                    ? null
                    : t.tripKm * 0.621371;

            var averageMph =
                t.averageSpeedKmh === null
                    ? null
                    : t.averageSpeedKmh *
                        0.621371;

            add(
                "trip_heading",
                "TRIP DATA",
                1685,
                145,
                "gaugeLabel",
                accent
            );

            add(
                "trip_distance_label",
                "DISTANCE",
                1685,
                220,
                "gaugeLabel"
            );

            add(
                "trip_distance",
                formatNumeric(
                    tripMiles, 1, "mi"
                ),
                1685,
                285,
                "power"
            );

            add(
                "trip_average_label",
                "AVERAGE SPEED",
                1685,
                375,
                "gaugeLabel"
            );

            add(
                "trip_average_speed",
                formatNumeric(
                    averageMph, 0, "mph"
                ),
                1685,
                440,
                "power"
            );
        }

        /*
         * Fuel Economy BC.
         */

        if (state.bcMode === 4) {

            add(
                "economy_heading",
                "FUEL ECONOMY",
                1685,
                145,
                "gaugeLabel",
                accent
            );

            add(
                "economy_average_label",
                "AVERAGE CONSUMPTION",
                1685,
                220,
                "gaugeLabel"
            );

            add(
                "economy_mpg",
                formatNumeric(
                    t.fuelEconomy, 1, "MPG"
                ),
                1685,
                285,
                "power"
            );

            add(
                "economy_electric_label",
                "ELECTRIC DRIVING",
                1685,
                385,
                "gaugeLabel"
            );

            add(
                "economy_electric_percent",
                fonts.formatPercent(
                    t.electricDrivingPercent
                ),
                1685,
                450,
                "power",
                accent
            );
        }

        /*
         * Sport Displays BC.
         * No M branding.
         */

        if (state.bcMode === 5) {

            add(
                "sport_heading",
                "SPORT DISPLAYS",
                1685,
                145,
                "gaugeLabel",
                accent
            );

            add(
                "sport_power_label",
                "ELECTRIC POWER",
                1685,
                205,
                "gaugeLabel"
            );

            add(
                "sport_electric_power",
                formatNumeric(
                    t.electricPowerKw, 1, "kW"
                ),
                1685,
                265,
                "power"
            );

            add(
                "sport_torque_label",
                "TORQUE",
                1685,
                325,
                "gaugeLabel"
            );

            add(
                "sport_torque",
                formatNumeric(
                    t.torqueNm, 0, "Nm"
                ),
                1685,
                370,
                "mediaTitle"
            );

            add(
                "sport_rpm_label",
                "ENGINE SPEED",
                1685,
                425,
                "gaugeLabel"
            );

            add(
                "sport_rpm",
                formatNumeric(
                    t.rpm, 0, "RPM"
                ),
                1685,
                470,
                "mediaTitle"
            );

            var batteryTempF =
                t.batteryTempC === null
                    ? null
                    : t.batteryTempC *
                        9 / 5 + 32;

            add(
                "sport_battery_temperature",
                "BATTERY  " +
                    formatNumeric(
                        batteryTempF,
                        1,
                        "\u00b0F"
                    ),
                1685,
                515,
                "gaugeLabel"
            );
        }

        /*
         * Preserve compact hybrid power
         * across all secondary BC modes.
         */

        if (state.bcMode !== 0) {

            add(
                "compact_power",
                fonts.formatPercent(
                    t.powerPercent
                ) + " ePOWER",
                1685,
                566,
                "gaugeLabel",
                accent
            );
        }

        if (state.warning) {

            add(
                "simulation_warning",
                fonts.fitText(
                    state.warning,
                    38,
                    720
                ),
                960,
                335,
                "warning",
                themes.colors.warning
            );
        }

        return commands;
    }

    function createBCPanel() {

        var t = state.telemetry;

        var extended =
            createExtendedTelemetry();

        var panel = {

            mode: themes.getBCMode(
                state.bcMode
            ),

            visible: state.bcMode !== 0,

            bounds: {
                x: 1490,
                y: 100,
                width: 390,
                height: 510
            },

            simulationOnly: true,

            content: null
        };

        switch (state.bcMode) {

            case 1:

                panel.content = {

                    type: "music",

                    metadata: fonts.formatMedia(
                        state.media
                    ),

                    artwork: state.media.artwork,

                    artworkBounds: clone(
                        themes.media.artwork
                    )
                };

                break;

            case 2:

                panel.content = {

                    type: "g-force",

                    longitudinal: t.gLong,

                    lateral: t.gLat,

                    magnitude: t.gMagnitude,

                    longitudinalText:
                        extended.acceleration
                            .longitudinalText,

                    lateralText:
                        extended.acceleration
                            .lateralText,

                    magnitudeText:
                        extended.acceleration
                            .magnitudeText,

                    valid:
                        extended.acceleration.valid
                };

                break;

            case 3:

                panel.content = {

                    type: "trip",

                    /*
                     * Retain the original
                     * formatted fields.
                     */

                    distance: fonts.formatRange(
                        t.tripKm, "mi"
                    ),

                    averageSpeed:
                        fonts.formatSpeed(
                            t.averageSpeedKmh,
                            "mph"
                        ),

                    /*
                     * Additional precise fields.
                     */

                    distanceKm:
                        extended.trip.distanceKm,

                    distanceMiles:
                        extended.trip.distanceMiles,

                    distanceText:
                        formatNumeric(
                            extended.trip
                                .distanceMiles,
                            1,
                            "mi"
                        ),

                    averageSpeedKmh:
                        extended.trip
                            .averageSpeedKmh,

                    averageSpeedMph:
                        extended.trip
                            .averageSpeedMph,

                    averageSpeedText:
                        formatNumeric(
                            extended.trip
                                .averageSpeedMph,
                            0,
                            "mph"
                        )
                };

                break;

            case 4:

                panel.content = {

                    type: "fuel-economy",

                    value: t.fuelEconomy,

                    units: "MPG",

                    fuelEconomyMPG:
                        t.fuelEconomy,

                    fuelEconomyText:
                        formatNumeric(
                            t.fuelEconomy,
                            1,
                            "MPG"
                        ),

                    consumptionL100Km:
                        t.consumptionL100Km,

                    electricDrivingPercent:
                        t.electricDrivingPercent,

                    electricDrivingText:
                        fonts.formatPercent(
                            t.electricDrivingPercent
                        )
                };

                break;

            case 5:

                panel.content = {

                    type: "sport",

                    electricPowerKw:
                        t.electricPowerKw,

                    powerPercent:
                        t.powerPercent,

                    torqueNm:
                        t.torqueNm,

                    rpm:
                        t.rpm,

                    batteryTempC:
                        t.batteryTempC,

                    batteryTempF:
                        extended.battery
                            .temperatureF,

                    electricPowerText:
                        formatNumeric(
                            t.electricPowerKw,
                            1,
                            "kW"
                        ),

                    torqueText:
                        formatNumeric(
                            t.torqueNm,
                            0,
                            "Nm"
                        ),

                    rpmText:
                        formatNumeric(
                            t.rpm,
                            0,
                            "RPM"
                        ),

                    batteryTemperatureText:
                        extended.battery
                            .temperatureText
                };

                break;
        }

        return panel;
    }

    function renderFrame() {

        var uniforms = createUniforms();

        return {

            version: VERSION,

            mode: "offline-render-plan",

            simulationOnly: true,

            vehicleOutput: false,

            theme: themes.getTheme(
                state.theme
            ),

            nightMode: state.nightMode,

            accent: getAccent(),

            map: {

                enabled:
                    state.mapEnabled &&
                    !state.warning,

                geometry: clone(themes.map),

                source: "simulated-map"
            },

            shader: {

                filename:
                    "native_gauges.glsl",

                loaded: shader.length > 0,

                uniforms: uniforms,

                previewEligible:
                    uniforms.speedValid &&
                    uniforms.powerValid,

                vehicleOutput: false
            },

            text: createTextCommands(),

            bcPanel: createBCPanel(),

            extendedTelemetry:
                createExtendedTelemetry(),

            bottomBar: clone(
                themes.bottomBar
            ),

            guidance: state.warning
                ? null
                : clone(state.guidance),

            warning: state.warning,

            factoryFallbackRequired: true
        };
    }

    function getState() {
        return clone(state);
    }

    function reset() {
        state = createState();
    }

    function canRenderOnVehicle() {
        return false;
    }

    return {

        setTheme: setTheme,

        setBCMode: setBCMode,

        cycleBCMode: cycleBCMode,

        setAccent: setAccent,

        setNightMode: setNightMode,

        setMapEnabled: setMapEnabled,

        updateTelemetry: updateTelemetry,

        updateMedia: updateMedia,

        setGuidance: setGuidance,

        setWarning: setWarning,

        renderFrame: renderFrame,

        getState: getState,

        reset: reset,

        canRenderOnVehicle:
            canRenderOnVehicle
    };
}

function createSimulation(renderer) {

    renderer.updateTelemetry({

        speedKmh: 86.9,

        powerPercent: 42,

        batteryPercent: 67,

        fuelPercent: 72,

        electricRangeKm: 45,

        fuelRangeKm: 502,

        temperatureC: 11,

        gear: "D",

        drivingMode: "HYBRID",

        gLong: 0.12,

        gLat: -0.08,

        tripKm: 38.4,

        averageSpeedKmh: 62,

        fuelEconomy: 42.6,

        consumptionL100Km: 5.52,

        electricDrivingPercent: 64,

        electricPowerKw: 38,

        torqueNm: 180,

        rpm: 1650,

        batteryTempC: 24
    });

    renderer.updateMedia({

        title: "Midnight Drive",

        artist: "Night Avenue",

        album: "After Dark",

        elapsed: 86,

        duration: 200,

        playing: true,

        artwork: "simulation-artwork-01"
    });

    return renderer;
}

module.exports = {

    version: VERSION,

    createRenderer: createRenderer,

    createSimulation: createSimulation,

    canRenderOnVehicle: function () {
        return false;
    }
};

/*
 * Standalone offline regression tests.
 */

if (require.main === module) {

    var assert = require("assert");

    var renderer = createSimulation(
        createRenderer()
    );

    function findText(frame, id) {

        for (
            var i = 0;
            i < frame.text.length;
            i++
        ) {

            if (frame.text[i].id === id) {

                return frame.text[i];
            }
        }

        return null;
    }

    console.log("");

    console.log(
        "================================"
    );

    console.log(
        "ID7-FullMap v0.12.0"
    );

    console.log(
        "Extended Native Renderer"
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
     * Existing gauge and theme validation.
     */

    for (
        var i = 0;
        i < THEME_IDS.length;
        i++
    ) {

        assert.strictEqual(
            renderer.setTheme(THEME_IDS[i]),
            true
        );

        var frame = renderer.renderFrame();

        assert.strictEqual(
            frame.shader.loaded,
            true
        );

        assert.strictEqual(
            frame.shader.previewEligible,
            true
        );

        assert.strictEqual(
            frame.shader.uniforms.u_theme,
            i
        );

        assert.strictEqual(
            frame.vehicleOutput,
            false
        );

        console.log(
            "PASS: Theme " +
            frame.theme.name
        );
    }

    /*
     * Existing Music BC validation.
     */

    renderer.setBCMode(1);

    var musicFrame =
        renderer.renderFrame();

    assert.strictEqual(
        musicFrame.bcPanel.content.type,
        "music"
    );

    assert.strictEqual(
        musicFrame.bcPanel.content
            .metadata.title,
        "Midnight Drive"
    );

    assert.strictEqual(
        musicFrame.bcPanel.content.artwork,
        "simulation-artwork-01"
    );

    assert.ok(
        findText(
            musicFrame,
            "media_title"
        )
    );

    console.log(
        "PASS: Music BC compatibility"
    );

    /*
     * G-Force validation.
     */

    renderer.setBCMode(2);

    frame = renderer.renderFrame();

    assert.strictEqual(
        frame.bcPanel.content.type,
        "g-force"
    );

    assert.strictEqual(
        frame.bcPanel.content.longitudinal,
        0.12
    );

    assert.strictEqual(
        frame.bcPanel.content.lateral,
        -0.08
    );

    assert.ok(
        Math.abs(
            frame.bcPanel.content.magnitude -
            Math.sqrt(
                0.12 * 0.12 +
                0.08 * 0.08
            )
        ) < 0.0001
    );

    assert.strictEqual(
        frame.bcPanel.content.magnitudeText,
        "0.14 g"
    );

    assert.ok(
        findText(
            frame,
            "gforce_magnitude"
        )
    );

    console.log(
        "PASS: Extended G-Force display"
    );

    /*
     * Trip Data validation.
     */

    renderer.setBCMode(3);

    frame = renderer.renderFrame();

    assert.strictEqual(
        frame.bcPanel.content.type,
        "trip"
    );

    assert.strictEqual(
        frame.bcPanel.content.distanceKm,
        38.4
    );

    assert.strictEqual(
        frame.bcPanel.content.distanceText,
        "23.9 mi"
    );

    assert.strictEqual(
        frame.bcPanel.content.averageSpeedKmh,
        62
    );

    assert.strictEqual(
        frame.bcPanel.content.averageSpeedText,
        "39 mph"
    );

    assert.ok(
        findText(
            frame,
            "trip_distance"
        )
    );

    console.log(
        "PASS: Extended trip display"
    );

    /*
     * Fuel Economy validation.
     */

    renderer.setBCMode(4);

    frame = renderer.renderFrame();

    assert.strictEqual(
        frame.bcPanel.content.type,
        "fuel-economy"
    );

    assert.strictEqual(
        frame.bcPanel.content.value,
        42.6
    );

    assert.strictEqual(
        frame.bcPanel.content.units,
        "MPG"
    );

    assert.strictEqual(
        frame.bcPanel.content.fuelEconomyText,
        "42.6 MPG"
    );

    assert.strictEqual(
        frame.bcPanel.content
            .electricDrivingPercent,
        64
    );

    assert.ok(
        findText(
            frame,
            "economy_mpg"
        )
    );

    console.log(
        "PASS: Extended fuel economy display"
    );

    /*
     * Sport Displays validation.
     */

    renderer.setBCMode(5);

    frame = renderer.renderFrame();

    assert.strictEqual(
        frame.bcPanel.content.type,
        "sport"
    );

    assert.strictEqual(
        frame.bcPanel.content.electricPowerKw,
        38
    );

    assert.strictEqual(
        frame.bcPanel.content.torqueNm,
        180
    );

    assert.strictEqual(
        frame.bcPanel.content.rpm,
        1650
    );

    assert.strictEqual(
        frame.bcPanel.content.batteryTempC,
        24
    );

    assert.strictEqual(
        frame.bcPanel.content
            .batteryTemperatureText,
        "75.2 \u00b0F"
    );

    assert.ok(
        findText(
            frame,
            "sport_rpm"
        )
    );

    assert.ok(
        findText(
            frame,
            "sport_torque"
        )
    );

    console.log(
        "PASS: Extended sport displays"
    );

    /*
     * Compact hybrid power remains visible
     * in every secondary BC mode.
     */

    for (
        var mode = 1;
        mode < 6;
        mode++
    ) {

        renderer.setBCMode(mode);

        frame = renderer.renderFrame();

        assert.ok(
            findText(
                frame,
                "compact_power"
            )
        );
    }

    console.log(
        "PASS: Compact hybrid power"
    );

    /*
     * Validate all 30 theme and BC combinations.
     */

    var combinations = 0;

    for (
        var theme = 0;
        theme < THEME_IDS.length;
        theme++
    ) {

        renderer.setTheme(
            THEME_IDS[theme]
        );

        for (
            var bc = 0;
            bc < 6;
            bc++
        ) {

            renderer.setBCMode(bc);

            frame = renderer.renderFrame();

            assert.strictEqual(
                frame.shader.uniforms.u_theme,
                theme
            );

            assert.strictEqual(
                frame.shader.uniforms.u_bcMode,
                bc
            );

            assert.strictEqual(
                frame.vehicleOutput,
                false
            );

            combinations++;
        }
    }

    assert.strictEqual(
        combinations,
        30
    );

    console.log(
        "PASS: All 30 theme/BC combinations"
    );

    /*
     * Signed electric power and zero RPM
     * must remain valid.
     */

    renderer.updateTelemetry({

        speedKmh: 50,

        powerPercent: 20,

        electricPowerKw: -15,

        torqueNm: 0,

        rpm: 0,

        batteryTempC: 24
    });

    renderer.setBCMode(5);

    frame = renderer.renderFrame();

    assert.strictEqual(
        frame.bcPanel.content.electricPowerKw,
        -15
    );

    assert.strictEqual(
        frame.bcPanel.content.rpm,
        0
    );

    assert.strictEqual(
        frame.bcPanel.content.rpmText,
        "0 RPM"
    );

    assert.strictEqual(
        frame.bcPanel.content.torqueNm,
        0
    );

    console.log(
        "PASS: Regeneration and zero RPM"
    );

    /*
     * Missing optional telemetry must not
     * be converted into fabricated readings.
     */

    renderer.updateTelemetry({

        speedKmh: 50,

        powerPercent: 20
    });

    frame = renderer.renderFrame();

    assert.strictEqual(
        frame.bcPanel.content.electricPowerKw,
        null
    );

    assert.strictEqual(
        frame.bcPanel.content.torqueText,
        "--"
    );

    assert.strictEqual(
        frame.bcPanel.content.rpmText,
        "--"
    );

    assert.strictEqual(
        frame.bcPanel.content
            .batteryTemperatureText,
        "--"
    );

    assert.strictEqual(
        frame.shader.previewEligible,
        true
    );

    console.log(
        "PASS: Missing optional telemetry"
    );

    /*
     * Reject invalid extended telemetry.
     */

    renderer.updateTelemetry({

        speedKmh: 50,

        powerPercent: 20,

        gLong: 99,

        gLat: 0.1,

        gMagnitude: 0.5,

        torqueNm: 99999,

        rpm: -100,

        batteryTempC: 999,

        electricDrivingPercent: 101
    });

    frame = renderer.renderFrame();

    assert.strictEqual(
        frame.extendedTelemetry
            .acceleration.longitudinal,
        null
    );

    assert.strictEqual(
        frame.extendedTelemetry
            .acceleration.magnitude,
        null
    );

    assert.strictEqual(
        frame.extendedTelemetry
            .performance.torqueNm,
        null
    );

    assert.strictEqual(
        frame.extendedTelemetry
            .performance.rpm,
        null
    );

    assert.strictEqual(
        frame.extendedTelemetry
            .battery.temperatureC,
        null
    );

    assert.strictEqual(
        frame.extendedTelemetry
            .efficiency.electricDrivingPercent,
        null
    );

    console.log(
        "PASS: Invalid telemetry rejection"
    );

    /*
     * Explicit electric-mode accent.
     */

    assert.strictEqual(
        renderer.setAccent("#55e6d1"),
        true
    );

    frame = renderer.renderFrame();

    assert.strictEqual(
        frame.accent,
        "#55e6d1"
    );

    assert.strictEqual(
        renderer.setAccent("invalid"),
        false
    );

    renderer.setAccent(null);

    console.log(
        "PASS: Hybrid and electric accents"
    );

    /*
     * Required gauge data must remain valid
     * before a plan becomes preview eligible.
     */

    renderer.updateTelemetry({

        speedKmh: null,

        powerPercent: 20
    });

    frame = renderer.renderFrame();

    assert.strictEqual(
        frame.shader.previewEligible,
        false
    );

    renderer.updateTelemetry({

        speedKmh: 50,

        powerPercent: null
    });

    frame = renderer.renderFrame();

    assert.strictEqual(
        frame.shader.previewEligible,
        false
    );

    console.log(
        "PASS: Required gauge validation"
    );

    /*
     * Preserve existing warning behavior.
     */

    createSimulation(renderer);

    renderer.setGuidance({

        instruction: "Turn right",

        distance: "500 ft"
    });

    renderer.setWarning(
        "SIMULATED WARNING"
    );

    frame = renderer.renderFrame();

    assert.strictEqual(
        frame.map.enabled,
        false
    );

    assert.strictEqual(
        frame.guidance,
        null
    );

    assert.ok(
        findText(
            frame,
            "simulation_warning"
        )
    );

    renderer.setWarning(null);

    console.log(
        "PASS: Simulated warning handling"
    );

    /*
     * Confirm returned telemetry does not
     * mutate the renderer's internal state.
     */

    frame = renderer.renderFrame();

    frame.extendedTelemetry.performance.rpm =
        9999;

    assert.strictEqual(
        renderer.getState().telemetry.rpm,
        1650
    );

    console.log(
        "PASS: Independent render output"
    );

    /*
     * Reset must clear extended telemetry.
     */

    renderer.reset();

    frame = renderer.renderFrame();

    assert.strictEqual(
        frame.extendedTelemetry
            .performance.rpm,
        null
    );

    assert.strictEqual(
        frame.extendedTelemetry
            .acceleration.magnitude,
        null
    );

    assert.strictEqual(
        frame.shader.previewEligible,
        false
    );

    console.log(
        "PASS: Extended renderer reset"
    );

    /*
     * Vehicle output restrictions.
     */

    assert.strictEqual(
        VEHICLE_RENDERING_ENABLED,
        false
    );

    assert.strictEqual(
        renderer.canRenderOnVehicle(),
        false
    );

    assert.strictEqual(
        module.exports.canRenderOnVehicle(),
        false
    );

    assert.strictEqual(
        frame.vehicleOutput,
        false
    );

    assert.strictEqual(
        frame.extendedTelemetry.vehicleOutput,
        false
    );

    assert.strictEqual(
        frame.factoryFallbackRequired,
        true
    );

    console.log(
        "PASS: Vehicle output restrictions"
    );

    console.log("");

    console.log(
        "================================"
    );

    console.log(
        "NATIVE RENDERER SUMMARY"
    );

    console.log(
        "================================"
    );

    console.log("Gauge themes: 5");

    console.log("BC modes: 6");

    console.log("Theme/BC combinations: 30");

    console.log("Extended G-Force: ENABLED");

    console.log("Extended trip data: ENABLED");

    console.log("Extended efficiency: ENABLED");

    console.log("Extended sport displays: ENABLED");

    console.log("Battery temperature: ENABLED");

    console.log("Simulation only: YES");

    console.log("Live telemetry: UNVERIFIED");

    console.log("Native output: DISABLED");

    console.log("Vehicle rendering: DISABLED");

    console.log("Factory fallback: UNVERIFIED");

    console.log("RESULT: PASS");
}
