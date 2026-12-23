"use strict";

/*
 * ID7-FullMap v0.7.0
 * Native Renderer Foundation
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
    return (
        typeof value === "number" &&
        isFinite(value)
    );
}

function clone(value) {
    return JSON.parse(JSON.stringify(value));
}

function validNumber(value, min, max) {

    if (
        !isNumber(value) ||
        value < min ||
        value > max
    ) {
        return null;
    }

    return value;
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
            tripKm: null,
            averageSpeedKmh: null,
            fuelEconomy: null,
            electricPowerKw: null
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

        if (
            !isNumber(index) ||
            Math.floor(index) !== index ||
            index < 0 ||
            index >= themes.bcModes.length
        ) {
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
            themes.colors.green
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

            gLong: validNumber(
                data.gLong, -5, 5
            ),

            gLat: validNumber(
                data.gLat, -5, 5
            ),

            tripKm: validNumber(
                data.tripKm, 0, 100000
            ),

            averageSpeedKmh: validNumber(
                data.averageSpeedKmh, 0, 400
            ),

            fuelEconomy: validNumber(
                data.fuelEconomy, 0, 999
            ),

            electricPowerKw: validNumber(
                data.electricPowerKw, -500, 500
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

    function createTextCommands() {

        var commands = [];

        var t = state.telemetry;

        var theme = themes.getTheme(
            state.theme
        );

        var color = themes.colors.primaryText;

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
                getAccent()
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

        if (state.bcMode !== 0) {

            add(
                "compact_power",
                fonts.formatPercent(
                    t.powerPercent
                ) + " ePOWER",
                1685,
                566,
                "gaugeLabel",
                getAccent()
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

                    lateral: t.gLat
                };

                break;

            case 3:

                panel.content = {

                    type: "trip",

                    distance: fonts.formatRange(
                        t.tripKm, "mi"
                    ),

                    averageSpeed:
                        fonts.formatSpeed(
                            t.averageSpeedKmh,
                            "mph"
                        )
                };

                break;

            case 4:

                panel.content = {

                    type: "fuel-economy",

                    value: t.fuelEconomy,

                    units: null
                };

                break;

            case 5:

                panel.content = {

                    type: "sport",

                    electricPowerKw:
                        t.electricPowerKw,

                    powerPercent:
                        t.powerPercent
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

        fuelEconomy: null,
        electricPowerKw: 38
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

if (require.main === module) {

    var renderer = createSimulation(
        createRenderer()
    );

    console.log(
        "ID7-FullMap v" + VERSION
    );

    console.log(
        "Native Renderer Foundation"
    );

    console.log(
        "Vehicle rendering: DISABLED"
    );

    console.log(
        "Simulation only: YES"
    );

    for (
        var i = 0;
        i < THEME_IDS.length;
        i++
    ) {

        renderer.setTheme(
            THEME_IDS[i]
        );

        var frame = renderer.renderFrame();

        console.log(
            "Theme: " +
            frame.theme.name +
            " | Render plan generated"
        );
    }

    renderer.setBCMode(1);

    var musicFrame =
        renderer.renderFrame();

    console.log(
        "Music BC: " +
        musicFrame.bcPanel.content
            .metadata.title
    );

    if (
        VEHICLE_RENDERING_ENABLED ||
        renderer.canRenderOnVehicle()
    ) {

        console.error(
            "Unexpected vehicle output"
        );

        process.exitCode = 1;
    }
}
