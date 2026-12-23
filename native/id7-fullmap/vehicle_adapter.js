"use strict";

/*
 * ID7-FullMap v0.10.0
 * Read Only Vehicle Adapter
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Offline fixture processing only.
 * Node.js 8 compatible syntax.
 */

var signals = require("./vehicle_signals");

var VERSION = "0.10.0";

var SOURCE = "offline-fixture";

var FIELD_MAP = {

    speedKmh: "speedKmh",

    rpm: "rpm",

    stage: "gear",

    driveMode: "driveMode",

    powerPercent: "powerPercent",

    hvKw: "electricPowerKw",

    regenerationPercent: "regenerationPercent",

    soc: "batteryPercent",

    erangeKm: "electricRangeKm",

    fuelPercent: "fuelPercent",

    frangeKm: "fuelRangeKm",

    outsideTempC: "outsideTempC",

    battTempC: "batteryTempC",

    gLong: "longitudinalG",

    gLat: "lateralG",

    tripDistanceKm: "tripDistanceKm",

    averageSpeedKmh: "averageSpeedKmh",

    consumptionL100Km: "consumptionL100Km",

    electricDrivingPercent: "electricDrivingPercent",

    torqueNm: "torqueNm",

    ignitionOn: "ignitionOn",

    vehicleReady: "vehicleReady",

    warningActive: "warningActive",

    bcCounter: "bcCounter"
};

function owns(object, key) {

    return Object.prototype.hasOwnProperty.call(
        object,
        key
    );
}

function isNumber(value) {

    return typeof value === "number" &&
        isFinite(value);
}

function isObject(value) {

    return value !== null &&
        typeof value === "object" &&
        !Array.isArray(value);
}

function decodeStage(value) {

    switch (value) {

        case 1:
        case "P":
            return "P";

        case 2:
        case "R":
            return "R";

        case 3:
        case "N":
            return "N";

        case 4:
        case "D":
            return "D";

        default:
            return null;
    }
}

function decodeDrivingMode(value) {

    if (typeof value !== "string") {

        return null;
    }

    var mode = value.trim().toUpperCase();

    switch (mode) {

        case "HYBRID":

        case "ELECTRIC":

        case "SPORT":

        case "ADAPTIVE":

        case "BATTERY CONTROL":

            return mode;

        default:

            return null;
    }
}

function normalizeValue(field, value) {

    if (field === "stage") {

        return decodeStage(value);
    }

    if (field === "driveMode") {

        return decodeDrivingMode(value);
    }

    return value;
}

function getConfiguration() {

    return {

        version: VERSION,

        source: SOURCE,

        runtimeTarget: "Node.js 8.16.2",

        simulationOnly: true,

        readOnly: true,

        fixtureInputEnabled: true,

        liveInputEnabled: false,

        networkEnabled: false,

        diagnosticRequestsEnabled: false,

        vehicleWritesEnabled: false,

        vehicleOutputAllowed: false,

        liveTelemetryVerified: false,

        factoryFallbackVerified: false
    };
}

function normalizeFrame(frame, now) {

    var result = {

        valid: false,

        reason: null,

        timestamp: null,

        values: {},

        invalidFields: [],

        ignoredFields: [],

        simulationOnly: true,

        vehicleOutputAllowed: false
    };

    if (!isObject(frame)) {

        result.reason = "invalid-frame";

        return result;
    }

    if (frame.source !== SOURCE) {

        result.reason = "source-blocked";

        return result;
    }

    if (!isNumber(now) || now < 0) {

        result.reason = "invalid-clock";

        return result;
    }

    if (!isNumber(frame.timestamp) ||
        frame.timestamp < 0 ||
        frame.timestamp > now) {

        result.reason = "invalid-timestamp";

        return result;
    }

    if (!isObject(frame.values)) {

        result.reason = "invalid-values";

        return result;
    }

    var keys = Object.keys(frame.values);

    if (keys.length > 64) {

        result.reason = "too-many-fields";

        return result;
    }

    result.timestamp = frame.timestamp;

    keys.forEach(function(field) {

        if (!owns(FIELD_MAP, field)) {

            result.ignoredFields.push(field);

            return;
        }

        var target = FIELD_MAP[field];

        var value = normalizeValue(

            field,

            frame.values[field]
        );

        var validation = signals.validateSignal(

            target,

            value
        );

        if (!validation.valid) {

            result.invalidFields.push(field);

            result.values[target] = null;

            return;
        }

        result.values[target] = value;
    });

    if (Object.keys(result.values).length === 0) {

        result.reason = "no-supported-fields";

        return result;
    }

    result.valid = true;

    return result;
}

function createAdapter(options) {

    options = options || {};

    var clock = typeof options.clock === "function"
        ? options.clock
        : Date.now;

    var store = signals.createStore({

        clock: clock
    });

    var lastTimestamp = null;

    var statistics = {

        received: 0,

        accepted: 0,

        rejected: 0,

        invalidFields: 0,

        ignoredFields: 0
    };

    function ingest(frame) {

        statistics.received++;

        var normalized = normalizeFrame(

            frame,

            clock()
        );

        if (!normalized.valid) {

            statistics.rejected++;

            return {

                accepted: false,

                reason: normalized.reason,

                vehicleOutputAllowed: false
            };
        }

        if (lastTimestamp !== null &&
            normalized.timestamp < lastTimestamp) {

            statistics.rejected++;

            return {

                accepted: false,

                reason: "out-of-order-frame",

                vehicleOutputAllowed: false
            };
        }

        var names = Object.keys(
            normalized.values
        );

        var updated = 0;

        var rejected = 0;

        names.forEach(function(name) {

            var result = store.update(

                name,

                normalized.values[name],

                "simulation",

                normalized.timestamp
            );

            if (result.accepted) {

                updated++;

            } else {

                rejected++;
            }
        });

        lastTimestamp = normalized.timestamp;

        statistics.invalidFields +=
            normalized.invalidFields.length;

        statistics.ignoredFields +=
            normalized.ignoredFields.length;

        var accepted = updated > 0;

        if (accepted) {

            statistics.accepted++;

        } else {

            statistics.rejected++;
        }

        return {

            accepted: accepted,

            reason: accepted
                ? null
                : "no-valid-updates",

            updated: updated,

            rejected: rejected,

            invalidFields:
                normalized.invalidFields.slice(),

            ignoredFields:
                normalized.ignoredFields.slice(),

            simulationOnly: true,

            vehicleOutputAllowed: false
        };
    }

    function snapshot() {

        return store.snapshot();
    }

    function getStatistics() {

        return {

            received: statistics.received,

            accepted: statistics.accepted,

            rejected: statistics.rejected,

            invalidFields:
                statistics.invalidFields,

            ignoredFields:
                statistics.ignoredFields
        };
    }

    function getStatus() {

        return {

            version: VERSION,

            source: SOURCE,

            lastTimestamp: lastTimestamp,

            simulationOnly: true,

            readOnly: true,

            connectedToVehicle: false,

            liveTelemetryVerified: false,

            vehicleOutputAllowed: false,

            factoryFallbackRequired: true,

            factoryFallbackVerified: false,

            statistics: getStatistics(),

            telemetry: store.health()
        };
    }

    function reset() {

        store.reset();

        lastTimestamp = null;

        statistics = {

            received: 0,

            accepted: 0,

            rejected: 0,

            invalidFields: 0,

            ignoredFields: 0
        };
    }

    return {

        ingest: ingest,

        snapshot: snapshot,

        getStatus: getStatus,

        getStatistics: getStatistics,

        reset: reset
    };
}

function createTestFrame(timestamp) {

    return {

        source: SOURCE,

        timestamp: timestamp,

        values: {

            speedKmh: 86.9,

            rpm: 1650,

            stage: 4,

            driveMode: "HYBRID",

            powerPercent: 42,

            hvKw: 28,

            regenerationPercent: 0,

            soc: 67,

            erangeKm: 45,

            fuelPercent: 72,

            frangeKm: 502,

            outsideTempC: 11.1,

            battTempC: 24,

            gLong: 0.12,

            gLat: 0.08,

            tripDistanceKm: 38.5,

            averageSpeedKmh: 62.8,

            consumptionL100Km: 5.52,

            electricDrivingPercent: 64,

            torqueNm: 180,

            ignitionOn: true,

            vehicleReady: true,

            warningActive: false,

            bcCounter: 0
        }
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

    createAdapter: createAdapter,

    createTestFrame: createTestFrame,

    normalizeFrame: normalizeFrame,

    decodeStage: decodeStage,

    decodeDrivingMode: decodeDrivingMode,

    getConfiguration: getConfiguration,

    canConnectToVehicle: canConnectToVehicle,

    canRenderOnVehicle: canRenderOnVehicle
};

/*
 * Offline self-tests.
 */

if (require.main === module) {

    var assert = require("assert");

    var now = 1000;

    var adapter = createAdapter({

        clock: function() {

            return now;
        }
    });

    console.log("");

    console.log(
        "ID7-FullMap v0.10.0 Vehicle Adapter"
    );

    assert.strictEqual(decodeStage(1), "P");

    assert.strictEqual(decodeStage(2), "R");

    assert.strictEqual(decodeStage(3), "N");

    assert.strictEqual(decodeStage(4), "D");

    assert.strictEqual(decodeStage(255), null);

    console.log("PASS: Gear decoding");

    assert.strictEqual(

        decodeDrivingMode("HYBRID"),

        "HYBRID"
    );

    assert.strictEqual(

        decodeDrivingMode("ELECTRIC"),

        "ELECTRIC"
    );

    assert.strictEqual(

        decodeDrivingMode("UNKNOWN"),

        null
    );

    assert.strictEqual(

        decodeDrivingMode(4),

        null
    );

    console.log("PASS: Driving mode validation");

    var result = adapter.ingest(

        createTestFrame(now)
    );

    assert.strictEqual(result.accepted, true);

    var snapshot = adapter.snapshot();

    assert.strictEqual(

        snapshot.values.speedKmh,

        86.9
    );

    assert.strictEqual(

        snapshot.values.gear,

        "D"
    );

    assert.strictEqual(

        snapshot.values.batteryPercent,

        67
    );

    assert.strictEqual(

        snapshot.values.electricPowerKw,

        28
    );

    console.log("PASS: Vehicle field translation");

    var invalid = createTestFrame(now);

    invalid.values.speedKmh = -50;

    result = adapter.ingest(invalid);

    assert.ok(

        result.invalidFields.indexOf(
            "speedKmh"
        ) !== -1
    );

    assert.strictEqual(

        adapter.snapshot().quality.speedKmh.valid,

        false
    );

    console.log("PASS: Invalid signal handling");

    var live = createTestFrame(now);

    live.source = "vehicle";

    assert.strictEqual(

        adapter.ingest(live).accepted,

        false
    );

    console.log("PASS: Live input blocked");

    var future = createTestFrame(now + 1000);

    assert.strictEqual(

        adapter.ingest(future).accepted,

        false
    );

    console.log("PASS: Future timestamp rejected");

    now += 100;

    adapter.ingest(createTestFrame(now));

    assert.strictEqual(

        adapter.ingest(
            createTestFrame(now - 50)
        ).accepted,

        false
    );

    console.log("PASS: Out-of-order frame rejected");

    now += 600;

    assert.strictEqual(

        adapter.snapshot().quality.speedKmh.stale,

        true
    );

    console.log("PASS: Stale telemetry detection");

    assert.strictEqual(

        adapter.getStatus().connectedToVehicle,

        false
    );

    assert.strictEqual(

        adapter.getStatus().vehicleOutputAllowed,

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

    adapter.reset();

    assert.strictEqual(

        adapter.getStatistics().received,

        0
    );

    console.log("PASS: Adapter reset");

    console.log("");

    console.log("Vehicle connection: DISABLED");

    console.log("Vehicle rendering: DISABLED");

    console.log("Live telemetry: UNVERIFIED");

    console.log("RESULT: PASS");
}
