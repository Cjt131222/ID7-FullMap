"use strict";

/*
 * ID7-FullMap v0.9.0
 * BMW 530e Hybrid Vehicle Profile
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Offline development only.
 * Vehicle compatibility is unverified.
 */

var signals = require("./vehicle_signals");

var VERSION = "0.9.0";

var PROFILE = {

    id: "bmw-g30-530e-xdrive-2023",

    manufacturer: "BMW",

    model: "530e xDrive",

    chassis: "G30",

    modelYear: 2023,

    powertrain: "PHEV",

    infotainment: "iDrive 7",

    market: "US",

    mBranding: false,

    simulationOnly: true,

    compatibilityVerified: false,

    display: {

        width: 1920,

        height: 720,

        mapHeight: 650,

        statusBarHeight: 70,

        targetFPS: 30,

        mapLayout: {

            x: 144,

            y: 0,

            width: 1632,

            height: 720
        },

        safeArea: {

            x: 460,

            y: 80,

            width: 1000,

            height: 560
        }
    },

    units: {

        speed: "mph",

        distance: "mi",

        temperature: "F",

        consumption: "MPG",

        power: "kW",

        torque: "Nm",

        acceleration: "g"
    },

    gauges: {

        speed: {

            signal: "speedKmh",

            minimum: 0,

            maximum: 160,

            majorStep: 20,

            minorStep: 5,

            centerX: 235,

            centerY: 320
        },

        power: {

            signal: "powerPercent",

            minimum: 0,

            maximum: 100,

            majorStep: 20,

            minorStep: 5,

            centerX: 1685,

            centerY: 320,

            label: "ePOWER",

            verified: false
        },

        regeneration: {

            signal: "regenerationPercent",

            minimum: 0,

            maximum: 100,

            label: "CHARGE",

            verified: false
        },

        battery: {

            signal: "batteryPercent",

            minimum: 0,

            maximum: 100
        },

        fuel: {

            signal: "fuelPercent",

            minimum: 0,

            maximum: 100
        }
    },

    drivingModes: {

        HYBRID: {

            label: "HYBRID",

            accent: "#69c8ff",

            powerLabel: "ePOWER",

            showRegeneration: true
        },

        ELECTRIC: {

            label: "ELECTRIC",

            accent: "#55e6d1",

            powerLabel: "ePOWER",

            showRegeneration: true
        },

        SPORT: {

            label: "SPORT",

            accent: "#ff5555",

            powerLabel: "POWER",

            showRegeneration: true
        },

        ADAPTIVE: {

            label: "ADAPTIVE",

            accent: "#69c8ff",

            powerLabel: "POWER",

            showRegeneration: true
        },

        "BATTERY CONTROL": {

            label: "BATTERY CONTROL",

            accent: "#55e6d1",

            powerLabel: "ePOWER",

            showRegeneration: true
        }
    },

    themes: [

        {
            id: 0,
            name: "Luxury Hybrid",
            geometry: "curved"
        },

        {
            id: 1,
            name: "Minimalist FullMap",
            geometry: "minimal"
        },

        {
            id: 2,
            name: "Modern BMW",
            geometry: "angular"
        },

        {
            id: 3,
            name: "Classic Digital",
            geometry: "circular"
        },

        {
            id: 4,
            name: "Executive FullView",
            geometry: "vertical"
        }
    ],

    bcModes: [

        {
            id: 0,
            name: "Standard",
            panel: "power"
        },

        {
            id: 1,
            name: "Music",
            panel: "media"
        },

        {
            id: 2,
            name: "G-Force",
            panel: "acceleration"
        },

        {
            id: 3,
            name: "Trip Data",
            panel: "trip"
        },

        {
            id: 4,
            name: "Fuel Economy",
            panel: "efficiency"
        },

        {
            id: 5,
            name: "Sport Displays",
            panel: "performance"
        }
    ],

    accents: {

        auto: null,

        iceBlue: "#69c8ff",

        white: "#ffffff",

        red: "#ff5555",

        green: "#55e6a1"
    },

    defaults: {

        theme: 0,

        bcMode: 0,

        accent: "auto",

        nightMode: true,

        navigationEnabled: true,

        albumArtworkEnabled: true
    },

    safety: {

        vehicleConnectionEnabled: false,

        vehicleRenderingEnabled: false,

        liveTelemetryVerified: false,

        nativeRendererVerified: false,

        factoryWarningsVerified: false,

        factoryFallbackVerified: false,

        preserveFactoryWarnings: true,

        preserveFactoryTelltales: true,

        preserveFactoryInstruments: true,

        preserveAssistedDriving: true,

        preserveHUD: true,

        fallbackOnWarning: true,

        fallbackOnStaleData: true,

        fallbackOnRendererFailure: true,

        fallbackOnUnknownVehicle: true,

        fallbackOnIgnitionOff: true,

        fallbackOnConnectionLoss: true
    }
};

function copy(value) {

    return JSON.parse(
        JSON.stringify(value)
    );
}

function owns(object, key) {

    return Object.prototype.hasOwnProperty.call(
        object,
        key
    );
}

function finiteNumber(value) {

    return typeof value === "number" &&
        isFinite(value);
}

function getProfile() {

    return copy(PROFILE);
}

function getTheme(id) {

    if (
        !finiteNumber(id) ||
        Math.floor(id) !== id ||
        id < 0 ||
        id >= PROFILE.themes.length
    ) {

        return null;
    }

    return copy(PROFILE.themes[id]);
}

function getBCMode(id) {

    if (
        !finiteNumber(id) ||
        Math.floor(id) !== id ||
        id < 0 ||
        id >= PROFILE.bcModes.length
    ) {

        return null;
    }

    return copy(PROFILE.bcModes[id]);
}

function nextBCMode(id) {

    if (!getBCMode(id)) {

        return 0;
    }

    return (
        id + 1
    ) % PROFILE.bcModes.length;
}

function getDrivingMode(mode) {

    if (typeof mode !== "string") {

        return null;
    }

    mode = mode.trim().toUpperCase();

    if (!owns(PROFILE.drivingModes, mode)) {

        return null;
    }

    return copy(
        PROFILE.drivingModes[mode]
    );
}

function resolveAccent(mode, preference) {

    if (
        preference !== "auto" &&
        owns(PROFILE.accents, preference)
    ) {

        return PROFILE.accents[preference];
    }

    var configuration =
        getDrivingMode(mode);

    if (configuration) {

        return configuration.accent;
    }

    return "#ffffff";
}

function validSignal(snapshot, name) {

    if (
        !snapshot ||
        snapshot.simulationOnly !== true ||
        snapshot.vehicleOutput !== false ||
        snapshot.source !== "simulation" ||
        !snapshot.values ||
        !snapshot.quality ||
        !owns(snapshot.values, name) ||
        !owns(snapshot.quality, name)
    ) {

        return null;
    }

    var quality = snapshot.quality[name];

    if (
        !quality ||
        quality.valid !== true ||
        quality.stale !== false
    ) {

        return null;
    }

    var result = signals.validateSignal(
        name,
        snapshot.values[name]
    );

    return result.valid
        ? result.value
        : null;
}

function rounded(value, decimals) {

    if (!finiteNumber(value)) {

        return null;
    }

    var factor = Math.pow(10, decimals);

    return Math.round(
        value * factor
    ) / factor;
}

function displayValue(value, suffix) {

    if (
        value === null ||
        typeof value === "undefined"
    ) {

        return "--";
    }

    return String(value) +
        (suffix || "");
}

function normalizePreferences(input) {

    input = input || {};

    var result = copy(PROFILE.defaults);

    if (getTheme(input.theme)) {

        result.theme = input.theme;
    }

    if (getBCMode(input.bcMode)) {

        result.bcMode = input.bcMode;
    }

    if (
        typeof input.accent === "string" &&
        owns(PROFILE.accents, input.accent)
    ) {

        result.accent = input.accent;
    }

    [
        "nightMode",
        "navigationEnabled",
        "albumArtworkEnabled"
    ].forEach(function(key) {

        if (typeof input[key] === "boolean") {

            result[key] = input[key];
        }
    });

    return result;
}

function createDisplayModel(snapshot, preferences) {

    var settings =
        normalizePreferences(preferences);

    var speedKmh =
        validSignal(snapshot, "speedKmh");

    var power =
        validSignal(snapshot, "powerPercent");

    var regeneration =
        validSignal(
            snapshot,
            "regenerationPercent"
        );

    var battery =
        validSignal(snapshot, "batteryPercent");

    var fuel =
        validSignal(snapshot, "fuelPercent");

    var electricRange =
        validSignal(snapshot, "electricRangeKm");

    var fuelRange =
        validSignal(snapshot, "fuelRangeKm");

    var temperature =
        validSignal(snapshot, "outsideTempC");

    var gear =
        validSignal(snapshot, "gear");

    var mode =
        validSignal(snapshot, "driveMode");

    var warning =
        validSignal(snapshot, "warningActive");

    var ignition =
        validSignal(snapshot, "ignitionOn");

    var ready =
        validSignal(snapshot, "vehicleReady");

    var speedMph = rounded(
        signals.kmhToMph(speedKmh),
        0
    );

    var electricMiles = rounded(
        signals.kmToMiles(electricRange),
        0
    );

    var fuelMiles = rounded(
        signals.kmToMiles(fuelRange),
        0
    );

    var temperatureF = rounded(
        signals.celsiusToFahrenheit(
            temperature
        ),
        0
    );

    var drivingMode =
        getDrivingMode(mode);

    var requiredMissing =
        signals.getRequiredSignals().filter(
            function(name) {

                return validSignal(
                    snapshot, name
                ) === null;
            }
        );

    var healthy =

        requiredMissing.length === 0 &&

        warning === false &&

        ignition === true &&

        ready === true;

    return {

        version: VERSION,

        profileId: PROFILE.id,

        simulationOnly: true,

        vehicleOutputAllowed: false,

        factoryFallbackRequired: true,

        simulationHealthy: healthy,

        missingRequiredSignals:
            requiredMissing,

        theme: getTheme(settings.theme),

        bcMode: getBCMode(settings.bcMode),

        accent: resolveAccent(
            mode,
            settings.accent
        ),

        nightMode: settings.nightMode,

        navigationVisible:
            healthy &&
            settings.navigationEnabled,

        albumArtworkVisible:
            healthy &&
            settings.albumArtworkEnabled &&
            settings.bcMode === 1,

        speed: {

            value: speedMph,

            text: displayValue(speedMph),

            unit: "mph",

            valid: speedMph !== null,

            fraction: speedMph === null
                ? null
                : Math.min(
                    speedMph / 160,
                    1
                )
        },

        power: {

            value: power,

            text: displayValue(
                rounded(power, 0),
                "%"
            ),

            label: drivingMode
                ? drivingMode.powerLabel
                : "POWER",

            fraction: power === null
                ? null
                : power / 100
        },

        regeneration: {

            value: regeneration,

            text: displayValue(
                rounded(regeneration, 0),
                "%"
            ),

            fraction: regeneration === null
                ? null
                : regeneration / 100
        },

        battery: {

            value: battery,

            text: displayValue(
                rounded(battery, 0),
                "%"
            )
        },

        fuel: {

            value: fuel,

            text: displayValue(
                rounded(fuel, 0),
                "%"
            )
        },

        electricRange: {

            value: electricMiles,

            text: displayValue(
                electricMiles,
                " mi"
            )
        },

        fuelRange: {

            value: fuelMiles,

            text: displayValue(
                fuelMiles,
                " mi"
            )
        },

        temperature: {

            value: temperatureF,

            text: displayValue(
                temperatureF,
                "\u00b0F"
            )
        },

        gear: displayValue(gear),

        driveMode: displayValue(mode),

        warningActive: warning,

        ignitionOn: ignition,

        vehicleReady: ready
    };
}

function canRenderOnVehicle() {

    return false;
}

function canConnectToVehicle() {

    return false;
}

module.exports = {

    version: VERSION,

    getProfile: getProfile,

    getTheme: getTheme,

    getBCMode: getBCMode,

    nextBCMode: nextBCMode,

    getDrivingMode: getDrivingMode,

    resolveAccent: resolveAccent,

    normalizePreferences:
        normalizePreferences,

    createDisplayModel:
        createDisplayModel,

    canRenderOnVehicle:
        canRenderOnVehicle,

    canConnectToVehicle:
        canConnectToVehicle
};

/*
 * Standalone offline smoke tests.
 */

if (require.main === module) {

    var assert = require("assert");

    var time = 1000;

    var store = signals.createStore({

        clock: function() {

            return time;
        }
    });

    var simulation =
        signals.createSimulation(store);

    var profile = getProfile();

    assert.strictEqual(
        profile.model,
        "530e xDrive"
    );

    assert.strictEqual(
        profile.powertrain,
        "PHEV"
    );

    assert.strictEqual(
        profile.mBranding,
        false
    );

    assert.strictEqual(
        profile.themes.length,
        5
    );

    assert.strictEqual(
        profile.bcModes.length,
        6
    );

    assert.strictEqual(
        nextBCMode(5),
        0
    );

    assert.strictEqual(
        getTheme(99),
        null
    );

    assert.strictEqual(
        getBCMode(-1),
        null
    );

    assert.strictEqual(
        resolveAccent("SPORT", "auto"),
        "#ff5555"
    );

    assert.strictEqual(
        resolveAccent("ELECTRIC", "auto"),
        "#55e6d1"
    );

    assert.strictEqual(
        resolveAccent("HYBRID", "white"),
        "#ffffff"
    );

    var display = createDisplayModel(
        simulation.snapshot(),
        {
            theme: 0,
            bcMode: 1
        }
    );

    assert.strictEqual(
        display.speed.value,
        54
    );

    assert.strictEqual(
        display.battery.text,
        "67%"
    );

    assert.strictEqual(
        display.electricRange.text,
        "28 mi"
    );

    assert.strictEqual(
        display.fuelRange.text,
        "312 mi"
    );

    assert.strictEqual(
        display.gear,
        "D"
    );

    assert.strictEqual(
        display.albumArtworkVisible,
        true
    );

    assert.strictEqual(
        display.navigationVisible,
        true
    );

    assert.strictEqual(
        display.simulationHealthy,
        true
    );

    store.update(
        "warningActive",
        true,
        "simulation"
    );

    display = createDisplayModel(
        store.snapshot()
    );

    assert.strictEqual(
        display.navigationVisible,
        false
    );

    assert.strictEqual(
        display.simulationHealthy,
        false
    );

    time += 600;

    display = createDisplayModel(
        store.snapshot()
    );

    assert.strictEqual(
        display.speed.text,
        "--"
    );

    assert.strictEqual(
        display.speed.valid,
        false
    );

    assert.strictEqual(
        display.speed.fraction,
        null
    );

    assert.strictEqual(
        display.factoryFallbackRequired,
        true
    );

    assert.strictEqual(
        display.vehicleOutputAllowed,
        false
    );

    assert.strictEqual(
        canRenderOnVehicle(),
        false
    );

    assert.strictEqual(
        canConnectToVehicle(),
        false
    );

    console.log("");
    console.log("ID7-FullMap v" + VERSION);
    console.log("BMW 530e Hybrid Profile");
    console.log("------------------------------");

    console.log("PASS: Vehicle profile");
    console.log("PASS: Five gauge themes");
    console.log("PASS: Six BC modes");
    console.log("PASS: Driving mode configuration");
    console.log("PASS: Accent color selection");
    console.log("PASS: Display unit conversions");
    console.log("PASS: Simulated display model");
    console.log("PASS: Warning handling");
    console.log("PASS: Stale data handling");
    console.log("PASS: Vehicle output restrictions");

    console.log("Vehicle connection: DISABLED");
    console.log("Vehicle rendering: DISABLED");
    console.log("RESULT: PASS");
}
