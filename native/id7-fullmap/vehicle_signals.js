"use strict";

/*
 * ID7-FullMap v0.9.0
 * Vehicle Signal Foundation
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Offline simulation only.
 * No vehicle communication.
 * No diagnostic requests.
 * No CAN or SOME/IP connections.
 */

var VERSION = "0.9.0";

var VEHICLE_CONNECTION_ENABLED = false;
var LIVE_TELEMETRY_VERIFIED = false;

var SIGNALS = {

    speedKmh: {
        type: "number",
        min: 0,
        max: 350,
        unit: "km/h",
        timeout: 500
    },

    rpm: {
        type: "number",
        min: 0,
        max: 10000,
        unit: "rpm",
        timeout: 1000
    },

    gear: {
        type: "enum",
        values: ["P", "R", "N", "D", "S", "M"],
        timeout: 1000
    },

    driveMode: {
        type: "enum",
        values: [
            "HYBRID",
            "ELECTRIC",
            "SPORT",
            "ADAPTIVE",
            "BATTERY CONTROL"
        ],
        timeout: 3000
    },

    powerPercent: {
        type: "number",
        min: 0,
        max: 100,
        unit: "%",
        timeout: 1000
    },

    electricPowerKw: {
        type: "number",
        min: -300,
        max: 300,
        unit: "kW",
        timeout: 1000
    },

    regenerationPercent: {
        type: "number",
        min: 0,
        max: 100,
        unit: "%",
        timeout: 1000
    },

    batteryPercent: {
        type: "number",
        min: 0,
        max: 100,
        unit: "%",
        timeout: 10000
    },

    electricRangeKm: {
        type: "number",
        min: 0,
        max: 1000,
        unit: "km",
        timeout: 15000
    },

    fuelPercent: {
        type: "number",
        min: 0,
        max: 100,
        unit: "%",
        timeout: 15000
    },

    fuelRangeKm: {
        type: "number",
        min: 0,
        max: 2500,
        unit: "km",
        timeout: 15000
    },

    outsideTempC: {
        type: "number",
        min: -60,
        max: 80,
        unit: "C",
        timeout: 30000
    },

    batteryTempC: {
        type: "number",
        min: -60,
        max: 100,
        unit: "C",
        timeout: 10000
    },

    longitudinalG: {
        type: "number",
        min: -3,
        max: 3,
        unit: "g",
        timeout: 500
    },

    lateralG: {
        type: "number",
        min: -3,
        max: 3,
        unit: "g",
        timeout: 500
    },

    tripDistanceKm: {
        type: "number",
        min: 0,
        max: 100000,
        unit: "km",
        timeout: 15000
    },

    averageSpeedKmh: {
        type: "number",
        min: 0,
        max: 350,
        unit: "km/h",
        timeout: 15000
    },

    consumptionL100Km: {
        type: "number",
        min: 0,
        max: 100,
        unit: "L/100km",
        timeout: 15000
    },

    electricDrivingPercent: {
        type: "number",
        min: 0,
        max: 100,
        unit: "%",
        timeout: 15000
    },

    torqueNm: {
        type: "number",
        min: -2000,
        max: 2000,
        unit: "Nm",
        timeout: 1000
    },

    ignitionOn: {
        type: "boolean",
        timeout: 1000
    },

    vehicleReady: {
        type: "boolean",
        timeout: 1000
    },

    warningActive: {
        type: "boolean",
        timeout: 500
    },

    bcCounter: {
        type: "integer",
        min: 0,
        max: 65535,
        timeout: 3000
    }
};

var REQUIRED_SIGNALS = [
    "speedKmh",
    "gear",
    "ignitionOn",
    "vehicleReady",
    "warningActive"
];

function owns(object, key) {

    return Object.prototype.hasOwnProperty.call(
        object,
        key
    );
}

function copy(value) {

    return JSON.parse(
        JSON.stringify(value)
    );
}

function isNumber(value) {

    return typeof value === "number" &&
        isFinite(value);
}

function hasSignal(name) {

    return owns(SIGNALS, name);
}

function validateSignal(name, value) {

    if (!hasSignal(name)) {

        return {
            valid: false,
            reason: "unknown-signal",
            value: null
        };
    }

    var definition = SIGNALS[name];

    if (
        value === null ||
        typeof value === "undefined"
    ) {

        return {
            valid: false,
            reason: "missing-value",
            value: null
        };
    }

    if (
        definition.type === "number" ||
        definition.type === "integer"
    ) {

        if (!isNumber(value)) {

            return {
                valid: false,
                reason: "invalid-number",
                value: null
            };
        }

        if (
            definition.type === "integer" &&
            Math.floor(value) !== value
        ) {

            return {
                valid: false,
                reason: "invalid-integer",
                value: null
            };
        }

        if (
            value < definition.min ||
            value > definition.max
        ) {

            return {
                valid: false,
                reason: "out-of-range",
                value: null
            };
        }

    } else if (definition.type === "enum") {

        if (typeof value !== "string") {

            return {
                valid: false,
                reason: "invalid-enum",
                value: null
            };
        }

        value = value.trim().toUpperCase();

        if (
            definition.values.indexOf(value) === -1
        ) {

            return {
                valid: false,
                reason: "unsupported-value",
                value: null
            };
        }

    } else if (definition.type === "boolean") {

        if (typeof value !== "boolean") {

            return {
                valid: false,
                reason: "invalid-boolean",
                value: null
            };
        }
    }

    return {
        valid: true,
        reason: null,
        value: value
    };
}

function createEmptySignal() {

    return {
        value: null,
        timestamp: null,
        source: null,
        valid: false,
        reason: "not-received"
    };
}

function createStore(options) {

    options = options || {};

    var clock =
        typeof options.clock === "function"
            ? options.clock
            : Date.now;

    var records = Object.create(null);

    var accepted = 0;
    var rejected = 0;

    function reset() {

        Object.keys(SIGNALS).forEach(
            function(name) {

                records[name] =
                    createEmptySignal();
            }
        );

        accepted = 0;
        rejected = 0;
    }

    reset();

    function update(name, value, source, timestamp) {

        /*
         * Only explicitly simulated inputs
         * are accepted in this development phase.
         */

        if (source !== "simulation") {

            rejected++;

            return {
                accepted: false,
                reason: "live-input-disabled"
            };
        }

        if (!hasSignal(name)) {

            rejected++;

            return {
                accepted: false,
                reason: "unknown-signal"
            };
        }

        var now = clock();

        if (typeof timestamp === "undefined") {
            timestamp = now;
        }

        if (
            !isNumber(now) ||
            !isNumber(timestamp) ||
            timestamp < 0 ||
            timestamp > now
        ) {

            rejected++;

            return {
                accepted: false,
                reason: "invalid-timestamp"
            };
        }

        var previous = records[name];

        if (
            previous.timestamp !== null &&
            timestamp < previous.timestamp
        ) {

            rejected++;

            return {
                accepted: false,
                reason: "out-of-order"
            };
        }

        var result = validateSignal(
            name,
            value
        );

        records[name] = {

            value: result.valid
                ? result.value
                : null,

            timestamp: timestamp,
            source: source,
            valid: result.valid,
            reason: result.reason
        };

        if (!result.valid) {

            rejected++;

            return {
                accepted: false,
                reason: result.reason
            };
        }

        accepted++;

        return {
            accepted: true,
            reason: null
        };
    }

    function updateBatch(values, source, timestamp) {

        if (
            !values ||
            typeof values !== "object" ||
            Array.isArray(values)
        ) {

            return {
                accepted: 0,
                rejected: 1
            };
        }

        if (typeof timestamp === "undefined") {
            timestamp = clock();
        }

        var result = {
            accepted: 0,
            rejected: 0
        };

        Object.keys(values).forEach(
            function(name) {

                var response = update(
                    name,
                    values[name],
                    source,
                    timestamp
                );

                if (response.accepted) {
                    result.accepted++;
                } else {
                    result.rejected++;
                }
            }
        );

        return result;
    }

    function readAt(name, now) {

        if (!hasSignal(name)) {

            return {
                value: null,
                valid: false,
                stale: true,
                reason: "unknown-signal",
                ageMs: null
            };
        }

        var record = records[name];

        if (record.timestamp === null) {

            return {
                value: null,
                valid: false,
                stale: true,
                reason: record.reason,
                ageMs: null
            };
        }

        if (
            !isNumber(now) ||
            now < record.timestamp
        ) {

            return {
                value: null,
                valid: false,
                stale: true,
                reason: "invalid-clock",
                ageMs: null
            };
        }

        var age = now - record.timestamp;

        var stale =
            age >= SIGNALS[name].timeout;

        var valid =
            record.valid && !stale;

        return {

            value: valid
                ? record.value
                : null,

            valid: valid,
            stale: stale,

            reason: stale
                ? "stale-signal"
                : record.reason,

            ageMs: age,

            timestamp: record.timestamp,

            source: record.source
        };
    }

    function read(name) {

        return readAt(
            name,
            clock()
        );
    }

    function snapshot() {

        var values = {};
        var quality = {};
        var missing = [];

        var now = clock();

        Object.keys(SIGNALS).forEach(
            function(name) {

                var signal = readAt(name, now);

                values[name] = signal.value;

                quality[name] = {
                    valid: signal.valid,
                    stale: signal.stale,
                    ageMs: signal.ageMs,
                    reason: signal.reason
                };

                if (!signal.valid) {
                    missing.push(name);
                }
            }
        );

        return {

            version: VERSION,

            timestamp: now,

            source: "simulation",

            simulationOnly: true,

            vehicleOutput: false,

            values: values,

            quality: quality,

            missingSignals: missing
        };
    }

    function health() {

        var data = snapshot();

        var missingRequired =
            REQUIRED_SIGNALS.filter(
                function(name) {

                    return !data.quality[name].valid;
                }
            );

        var reasons = [];

        if (missingRequired.length > 0) {

            reasons.push(
                "missing-required-signals"
            );
        }

        if (data.values.ignitionOn !== true) {

            reasons.push(
                "ignition-not-confirmed"
            );
        }

        if (data.values.vehicleReady !== true) {

            reasons.push(
                "vehicle-ready-not-confirmed"
            );
        }

        if (data.values.warningActive !== false) {

            reasons.push(
                "warning-active-or-unknown"
            );
        }

        return {

            simulationHealthy:
                reasons.length === 0,

            missingRequired: missingRequired,

            reasons: reasons,

            factoryFallbackRequired: true,

            liveTelemetryVerified: false,

            vehicleOutputAllowed: false
        };
    }

    function statistics() {

        return {

            accepted: accepted,

            rejected: rejected,

            total: accepted + rejected,

            signalCount:
                Object.keys(SIGNALS).length
        };
    }

    return {

        update: update,

        updateBatch: updateBatch,

        read: read,

        snapshot: snapshot,

        health: health,

        statistics: statistics,

        reset: reset,

        canConnectToVehicle:
            canConnectToVehicle,

        canRenderOnVehicle:
            canRenderOnVehicle
    };
}

/*
 * Fictional BMW 530e-style telemetry.
 *
 * These values are for testing only.
 * They are not measured vehicle data.
 */

function simulationFrame() {

    return {

        speedKmh: 86.9,

        rpm: 1650,

        gear: "D",

        driveMode: "HYBRID",

        powerPercent: 42,

        electricPowerKw: 28,

        regenerationPercent: 0,

        batteryPercent: 67,

        electricRangeKm: 45,

        fuelPercent: 72,

        fuelRangeKm: 502,

        outsideTempC: 11.1,

        batteryTempC: 24,

        longitudinalG: 0.12,

        lateralG: 0.08,

        tripDistanceKm: 38.5,

        averageSpeedKmh: 62.8,

        consumptionL100Km: 5.52,

        electricDrivingPercent: 64,

        torqueNm: 180,

        ignitionOn: true,

        vehicleReady: true,

        warningActive: false,

        bcCounter: 0
    };
}

function createSimulation(store) {

    if (!store) {
        store = createStore();
    }

    function step(elapsedSeconds) {

        if (
            !isNumber(elapsedSeconds) ||
            elapsedSeconds < 0
        ) {

            elapsedSeconds = 0;
        }

        var frame = simulationFrame();

        var phase =
            elapsedSeconds * 0.45;

        frame.speedKmh =
            86.9 + 40 * Math.sin(phase);

        frame.powerPercent =
            42 + 28 * Math.sin(phase + 0.8);

        frame.electricPowerKw =
            28 + 18 * Math.sin(phase + 0.8);

        frame.longitudinalG =
            0.15 * Math.sin(phase);

        frame.lateralG =
            0.12 * Math.cos(phase);

        return store.updateBatch(
            frame,
            "simulation"
        );
    }

    store.updateBatch(
        simulationFrame(),
        "simulation"
    );

    return {

        store: store,

        step: step,

        snapshot: store.snapshot,

        health: store.health
    };
}

function kmhToMph(value) {

    if (!isNumber(value) || value < 0) {
        return null;
    }

    return value / 1.609344;
}

function kmToMiles(value) {

    if (!isNumber(value) || value < 0) {
        return null;
    }

    return value / 1.609344;
}

function celsiusToFahrenheit(value) {

    if (!isNumber(value)) {
        return null;
    }

    return value * 9 / 5 + 32;
}

function litersToMPG(value) {

    if (!isNumber(value) || value <= 0) {
        return null;
    }

    return 235.214583 / value;
}

function getDefinitions() {

    return copy(SIGNALS);
}

function getRequiredSignals() {

    return REQUIRED_SIGNALS.slice();
}

function canConnectToVehicle() {

    return VEHICLE_CONNECTION_ENABLED &&
        LIVE_TELEMETRY_VERIFIED;
}

function canRenderOnVehicle() {

    return false;
}

module.exports = {

    version: VERSION,

    getDefinitions: getDefinitions,

    getRequiredSignals:
        getRequiredSignals,

    validateSignal: validateSignal,

    createStore: createStore,

    createSimulation: createSimulation,

    simulationFrame: simulationFrame,

    kmhToMph: kmhToMph,

    kmToMiles: kmToMiles,

    celsiusToFahrenheit:
        celsiusToFahrenheit,

    litersToMPG: litersToMPG,

    canConnectToVehicle:
        canConnectToVehicle,

    canRenderOnVehicle:
        canRenderOnVehicle
};

/*
 * Standalone offline smoke tests.
 */

if (require.main === module) {

    var assert = require("assert");

    var testTime = 1000;

    var store = createStore({

        clock: function() {
            return testTime;
        }
    });

    assert.strictEqual(
        store.read("speedKmh").value,
        null
    );

    var simulation =
        createSimulation(store);

    var frame = simulation.snapshot();

    assert.strictEqual(
        frame.values.speedKmh,
        86.9
    );

    assert.strictEqual(
        frame.values.gear,
        "D"
    );

    assert.strictEqual(
        frame.values.batteryPercent,
        67
    );

    assert.strictEqual(
        Math.round(
            kmhToMph(frame.values.speedKmh)
        ),
        54
    );

    assert.strictEqual(
        Math.round(kmToMiles(45)),
        28
    );

    assert.strictEqual(
        simulation.health().simulationHealthy,
        true
    );

    assert.strictEqual(
        validateSignal(
            "batteryPercent", 150
        ).valid,
        false
    );

    assert.strictEqual(
        validateSignal(
            "speedKmh", NaN
        ).valid,
        false
    );

    assert.strictEqual(
        store.update(
            "speedKmh",
            100,
            "vehicle"
        ).accepted,
        false
    );

    assert.strictEqual(
        store.update(
            "speedKmh",
            100,
            "simulation",
            999
        ).accepted,
        false
    );

    testTime += 600;

    assert.strictEqual(
        store.read("speedKmh").stale,
        true
    );

    assert.strictEqual(
        store.read("speedKmh").value,
        null
    );

    assert.strictEqual(
        store.health().simulationHealthy,
        false
    );

    simulation.step(1);

    assert.strictEqual(
        store.health().simulationHealthy,
        true
    );

    store.update(
        "warningActive",
        true,
        "simulation"
    );

    assert.strictEqual(
        store.health().simulationHealthy,
        false
    );

    assert.strictEqual(
        store.health().factoryFallbackRequired,
        true
    );

    assert.strictEqual(
        canConnectToVehicle(),
        false
    );

    assert.strictEqual(
        canRenderOnVehicle(),
        false
    );

    console.log("");
    console.log("ID7-FullMap v" + VERSION);
    console.log("Vehicle Signal Foundation");
    console.log("------------------------------");

    console.log(
        "Signal definitions: " +
        Object.keys(SIGNALS).length
    );

    console.log("PASS: Signal validation");
    console.log("PASS: Simulated telemetry");
    console.log("PASS: Unit conversions");
    console.log("PASS: Stale signal detection");
    console.log("PASS: Timestamp validation");
    console.log("PASS: Warning state validation");
    console.log("PASS: Live input restrictions");

    console.log("Vehicle connection: DISABLED");
    console.log("Vehicle rendering: DISABLED");
    console.log("RESULT: PASS");
}
