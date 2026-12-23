"use strict";

/*
 * ID7-FullMap v0.15.0
 * Live Signal Mapping Foundation
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Offline captured-data normalization.
 *
 * Provisional field mappings only.
 * No vehicle network connections.
 * No diagnostic requests.
 * No native graphics output.
 */

var adapter = require("./live_signal_adapter");

var VERSION = "0.15.0";

var CONFIG = {
    mappingVerified: false,
    liveTelemetryEnabled: false,
    liveTelemetryVerified: false,
    simulationOnly: true,
    nativeOutputEnabled: false,
    vehicleOutputAllowed: false,
    factoryFallbackVerified: false
};

var FIELD_MAP = {
    speedKmh: "speedKmh",
    rpm: "rpm",

    stage: "gear",
    gear: "gear",

    driveMode: "driveMode",

    powerPercent: "powerPercent",

    hvKw: "electricPowerKw",
    electricPowerKw: "electricPowerKw",

    regenerationPercent: "regenerationPercent",

    soc: "batteryPercent",
    batteryPercent: "batteryPercent",

    erangeKm: "electricRangeKm",
    electricRangeKm: "electricRangeKm",

    fuelPercent: "fuelPercent",

    frangeKm: "fuelRangeKm",
    fuelRangeKm: "fuelRangeKm",

    outsideTempC: "outsideTempC",

    battTempC: "batteryTempC",
    batteryTempC: "batteryTempC",

    gLong: "longitudinalG",
    longitudinalG: "longitudinalG",

    gLat: "lateralG",
    lateralG: "lateralG",

    tripDistanceKm: "tripDistanceKm",
    averageSpeedKmh: "averageSpeedKmh",
    consumptionL100Km: "consumptionL100Km",

    electricDrivingPercent:
        "electricDrivingPercent",

    torqueNm: "torqueNm",

    ignitionOn: "ignitionOn",
    vehicleReady: "vehicleReady",
    warningActive: "warningActive",

    bcCounter: "bcCounter"
};

var GEAR_VALUES = [
    "P",
    "R",
    "N",
    "D",
    "S",
    "M"
];

var DRIVE_MODES = [
    "HYBRID",
    "ELECTRIC",
    "SPORT",
    "ADAPTIVE",
    "BATTERY CONTROL"
];

function clone(value) {
    return JSON.parse(JSON.stringify(value));
}

function has(object, key) {
    return Object.prototype.hasOwnProperty.call(
        object,
        key
    );
}

function isObject(value) {
    return value !== null &&
        typeof value === "object" &&
        !Array.isArray(value);
}

function validTimestamp(value) {
    return typeof value === "number" &&
        isFinite(value) &&
        Math.floor(value) === value &&
        value >= 0 &&
        value <= 9007199254740991;
}

function getConfiguration() {
    return clone(CONFIG);
}

function getFieldMap() {
    return clone(FIELD_MAP);
}

function getSupportedFields() {
    return Object.keys(FIELD_MAP);
}

function getSupportedSources() {
    return adapter.getSources();
}

function decodeGear(value) {
    /*
     * Only explicit textual gear values are
     * accepted until numerical BMW stage
     * definitions have been verified.
     */

    if (typeof value !== "string") {
        return null;
    }

    var normalized =
        value.trim().toUpperCase();

    if (
        GEAR_VALUES.indexOf(normalized) === -1
    ) {
        return null;
    }

    return normalized;
}

function decodeDrivingMode(value) {
    /*
     * Numerical driving-mode identifiers
     * remain unsupported until verified.
     */

    if (typeof value !== "string") {
        return null;
    }

    var normalized = value
        .trim()
        .toUpperCase()
        .replace(/[_-]+/g, " ")
        .replace(/\s+/g, " ");

    if (
        DRIVE_MODES.indexOf(normalized) === -1
    ) {
        return null;
    }

    return normalized;
}

function reject(reason, field, signal) {
    return {
        valid: false,
        reason: reason,
        field: field || null,
        signal: signal || null,
        values: null,
        frame: null,
        mappingVerified: false,
        simulationOnly: true,
        liveTelemetryVerified: false,
        nativeOutputEnabled: false,
        vehicleOutputAllowed: false
    };
}

function normalizeValue(signal, value) {
    var normalized = value;

    if (signal === "gear") {
        normalized = decodeGear(value);

        if (normalized === null) {
            return {
                valid: false,
                reason: "unsupported-gear-value"
            };
        }
    }

    if (signal === "driveMode") {
        normalized = decodeDrivingMode(value);

        if (normalized === null) {
            return {
                valid: false,
                reason: "unsupported-driving-mode"
            };
        }
    }

    var validation = adapter.validateSignal(
        signal,
        normalized
    );

    if (validation.valid !== true) {
        return {
            valid: false,
            reason: validation.reason
        };
    }

    return {
        valid: true,
        reason: null,
        value: normalized
    };
}

function mapField(field, value) {
    if (
        typeof field !== "string" ||
        !has(FIELD_MAP, field)
    ) {
        return reject(
            "unsupported-field",
            field
        );
    }

    var signal = FIELD_MAP[field];

    var normalized = normalizeValue(
        signal,
        value
    );

    if (normalized.valid !== true) {
        return reject(
            normalized.reason,
            field,
            signal
        );
    }

    return {
        valid: true,
        reason: null,
        field: field,
        signal: signal,
        value: normalized.value,
        mappingVerified: false,
        simulationOnly: true,
        vehicleOutputAllowed: false
    };
}

function mapValues(input) {
    if (!isObject(input)) {
        return reject("invalid-values");
    }

    var fields = Object.keys(input);

    if (fields.length === 0) {
        return reject("empty-values");
    }

    var values = {};

    var mappedFields = [];

    var duplicateFields = [];

    for (
        var i = 0;
        i < fields.length;
        i++
    ) {
        var field = fields[i];

        var result = mapField(
            field,
            input[field]
        );

        if (result.valid !== true) {
            return result;
        }

        var signal = result.signal;

        if (has(values, signal)) {
            if (
                values[signal] !== result.value
            ) {
                return reject(
                    "conflicting-alias-values",
                    field,
                    signal
                );
            }

            duplicateFields.push(field);

            continue;
        }

        values[signal] = result.value;

        mappedFields.push({
            field: field,
            signal: signal
        });
    }

    return {
        valid: true,
        reason: null,
        values: values,
        mappedFields: mappedFields,
        duplicateFields: duplicateFields,
        signalCount: Object.keys(values).length,
        mappingVerified: false,
        simulationOnly: true,
        liveTelemetryVerified: false,
        nativeOutputEnabled: false,
        vehicleOutputAllowed: false
    };
}

function mapFrame(frame, now) {
    if (!validTimestamp(now)) {
        return reject("invalid-clock");
    }

    if (!isObject(frame)) {
        return reject("invalid-frame");
    }

    if (
        getSupportedSources().indexOf(
            frame.source
        ) === -1
    ) {
        return reject("unsupported-source");
    }

    if (
        frame.simulationOnly !== true ||
        frame.vehicleOutputAllowed !== false
    ) {
        return reject("unsafe-frame");
    }

    if (
        frame.nativeOutputEnabled === true ||
        frame.liveTelemetryEnabled === true ||
        frame.liveTelemetryVerified === true
    ) {
        return reject("unsafe-frame-flags");
    }

    if (!validTimestamp(frame.timestamp)) {
        return reject("invalid-timestamp");
    }

    if (frame.timestamp > now) {
        return reject("future-timestamp");
    }

    var mapped = mapValues(frame.values);

    if (mapped.valid !== true) {
        return mapped;
    }

    var normalized = {
        source: frame.source,
        timestamp: frame.timestamp,
        values: mapped.values,
        simulationOnly: true,
        mappingVerified: false,
        liveTelemetryVerified: false,
        nativeOutputEnabled: false,
        vehicleOutputAllowed: false
    };

    var validation = adapter.normalizeFrame(
        normalized,
        now
    );

    if (validation.valid !== true) {
        return reject(
            validation.reason,
            null,
            validation.signal
        );
    }

    return {
        valid: true,
        reason: null,
        frame: validation.frame,
        mappedFields: mapped.mappedFields,
        duplicateFields: mapped.duplicateFields,
        signalCount: mapped.signalCount,
        mappingVerified: false,
        simulationOnly: true,
        liveTelemetryVerified: false,
        nativeOutputEnabled: false,
        vehicleOutputAllowed: false
    };
}

function createStatistics() {
    return {
        acceptedFrames: 0,
        rejectedFrames: 0,
        mappedSignals: 0,
        duplicateFields: 0,
        clockErrors: 0
    };
}

function createMapper(options) {
    options = options || {};

    var clock =
        typeof options.clock === "function"
            ? options.clock
            : Date.now;

    var enabled = true;

    var statistics = createStatistics();

    var lastClock = null;

    var lastError = null;

    var lastResult = null;

    function readClock() {
        var now;

        try {
            now = clock();
        } catch (error) {
            statistics.clockErrors++;

            return null;
        }

        if (
            !validTimestamp(now) ||
            (
                lastClock !== null &&
                now < lastClock
            )
        ) {
            statistics.clockErrors++;

            return null;
        }

        lastClock = now;

        return now;
    }

    function recordRejection(result) {
        statistics.rejectedFrames++;

        lastError = result.reason;

        lastResult = clone(result);

        return clone(result);
    }

    function ingest(frame) {
        if (!enabled) {
            return recordRejection(
                reject("disabled")
            );
        }

        var now = readClock();

        if (now === null) {
            return recordRejection(
                reject("invalid-clock")
            );
        }

        var result = mapFrame(
            frame,
            now
        );

        if (result.valid !== true) {
            return recordRejection(result);
        }

        statistics.acceptedFrames++;

        statistics.mappedSignals +=
            result.signalCount;

        statistics.duplicateFields +=
            result.duplicateFields.length;

        lastError = null;

        lastResult = clone(result);

        return clone(result);
    }

    function getStatus() {
        return {
            version: VERSION,
            enabled: enabled,
            lastError: lastError,
            statistics: clone(statistics),
            mappingVerified: false,
            simulationOnly: true,
            liveTelemetryEnabled: false,
            liveTelemetryVerified: false,
            nativeOutputEnabled: false,
            vehicleOutputAllowed: false,
            factoryFallbackVerified: false
        };
    }

    function setEnabled(value) {
        enabled = value === true;

        if (!enabled) {
            lastResult = null;
        }

        return enabled;
    }

    function reset() {
        enabled = true;

        statistics = createStatistics();

        lastClock = null;

        lastError = null;

        lastResult = null;

        return true;
    }

    return {
        ingest: ingest,

        getStatus: getStatus,

        getStatistics: function () {
            return clone(statistics);
        },

        getLastResult: function () {
            return clone(lastResult);
        },

        setEnabled: setEnabled,

        reset: reset,

        canConnectToVehicle: function () {
            return false;
        },

        canRenderOnVehicle: function () {
            return false;
        }
    };
}

function createTestFrame(timestamp) {
    return {
        source: "offline-fixture",
        timestamp: timestamp,

        simulationOnly: true,
        mappingVerified: false,
        liveTelemetryVerified: false,
        nativeOutputEnabled: false,
        vehicleOutputAllowed: false,

        values: {
            speedKmh: 86.9,
            rpm: 1650,
            stage: "D",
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

module.exports = {
    version: VERSION,

    getConfiguration: getConfiguration,

    getFieldMap: getFieldMap,

    getSupportedFields: getSupportedFields,

    getSupportedSources: getSupportedSources,

    decodeGear: decodeGear,

    decodeDrivingMode: decodeDrivingMode,

    normalizeValue: normalizeValue,

    mapField: mapField,

    mapValues: mapValues,

    mapFrame: mapFrame,

    createMapper: createMapper,

    createTestFrame: createTestFrame,

    canConnectToVehicle: function () {
        return false;
    },

    canRenderOnVehicle: function () {
        return false;
    }
};
