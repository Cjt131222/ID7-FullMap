"use strict";

/*
 * ID7-FullMap v0.15.0
 * Live Signal Adapter Foundation
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Offline captured-data validation only.
 * No vehicle connections.
 * No diagnostic requests.
 * No physical signal decoding.
 * No native graphics output.
 */

var VERSION = "0.15.0";

var CONFIG = {
    requiredTimeoutMs: 1000,
    optionalTimeoutMs: 5000,
    maxFutureOffsetMs: 0,
    simulationOnly: true,
    liveTelemetryEnabled: false,
    nativeOutputEnabled: false,
    vehicleOutputAllowed: false,
    factoryFallbackVerified: false
};

var DEFINITIONS = {
    speedKmh: {
        type: "number",
        min: 0,
        max: 350,
        required: true
    },

    rpm: {
        type: "number",
        min: 0,
        max: 10000
    },

    gear: {
        type: "enum",
        values: ["P", "R", "N", "D", "S", "M"],
        required: true
    },

    driveMode: {
        type: "enum",
        values: [
            "HYBRID",
            "ELECTRIC",
            "SPORT",
            "ADAPTIVE",
            "BATTERY CONTROL"
        ]
    },

    powerPercent: {
        type: "number",
        min: 0,
        max: 100
    },

    electricPowerKw: {
        type: "number",
        min: -300,
        max: 300
    },

    regenerationPercent: {
        type: "number",
        min: 0,
        max: 100
    },

    batteryPercent: {
        type: "number",
        min: 0,
        max: 100
    },

    electricRangeKm: {
        type: "number",
        min: 0,
        max: 1000
    },

    fuelPercent: {
        type: "number",
        min: 0,
        max: 100
    },

    fuelRangeKm: {
        type: "number",
        min: 0,
        max: 2500
    },

    outsideTempC: {
        type: "number",
        min: -60,
        max: 80
    },

    batteryTempC: {
        type: "number",
        min: -60,
        max: 100
    },

    longitudinalG: {
        type: "number",
        min: -3,
        max: 3
    },

    lateralG: {
        type: "number",
        min: -3,
        max: 3
    },

    tripDistanceKm: {
        type: "number",
        min: 0,
        max: 100000
    },

    averageSpeedKmh: {
        type: "number",
        min: 0,
        max: 350
    },

    consumptionL100Km: {
        type: "number",
        min: 0,
        max: 100
    },

    electricDrivingPercent: {
        type: "number",
        min: 0,
        max: 100
    },

    torqueNm: {
        type: "number",
        min: -2000,
        max: 2000
    },

    ignitionOn: {
        type: "boolean",
        required: true
    },

    vehicleReady: {
        type: "boolean",
        required: true
    },

    warningActive: {
        type: "boolean",
        required: true
    },

    bcCounter: {
        type: "integer",
        min: 0,
        max: 65535
    }
};

var SOURCES = [
    "offline-fixture",
    "captured-someip",
    "captured-shared-memory",
    "captured-diagnostics"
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

function isNumber(value) {
    return typeof value === "number" &&
        isFinite(value);
}

function isInteger(value) {
    return isNumber(value) &&
        Math.floor(value) === value;
}

function validTimestamp(value) {
    return isInteger(value) &&
        value >= 0 &&
        value <= 9007199254740991;
}

function getConfiguration() {
    return clone(CONFIG);
}

function getDefinitions() {
    return clone(DEFINITIONS);
}

function getSources() {
    return SOURCES.slice();
}

function getRequiredSignals() {
    return Object.keys(DEFINITIONS).filter(
        function (name) {
            return DEFINITIONS[name].required === true;
        }
    );
}

function validateSignal(name, value) {
    if (!has(DEFINITIONS, name)) {
        return {
            valid: false,
            reason: "unknown-signal"
        };
    }

    var definition = DEFINITIONS[name];

    if (definition.type === "boolean") {
        return {
            valid: typeof value === "boolean",
            reason: typeof value === "boolean"
                ? null
                : "invalid-boolean"
        };
    }

    if (definition.type === "enum") {
        var allowed =
            definition.values.indexOf(value) !== -1;

        return {
            valid: allowed,
            reason: allowed
                ? null
                : "invalid-enum"
        };
    }

    if (!isNumber(value)) {
        return {
            valid: false,
            reason: "invalid-number"
        };
    }

    if (
        definition.type === "integer" &&
        !isInteger(value)
    ) {
        return {
            valid: false,
            reason: "invalid-integer"
        };
    }

    if (
        value < definition.min ||
        value > definition.max
    ) {
        return {
            valid: false,
            reason: "out-of-range"
        };
    }

    return {
        valid: true,
        reason: null
    };
}

function reject(reason, signal) {
    return {
        valid: false,
        reason: reason,
        signal: signal || null,
        frame: null,
        simulationOnly: true,
        vehicleOutputAllowed: false
    };
}

function normalizeFrame(frame, now) {
    if (!validTimestamp(now)) {
        return reject("invalid-clock");
    }

    if (
        !frame ||
        typeof frame !== "object" ||
        Array.isArray(frame)
    ) {
        return reject("invalid-frame");
    }

    if (SOURCES.indexOf(frame.source) === -1) {
        return reject("unsupported-source");
    }

    if (
        frame.simulationOnly !== true ||
        frame.vehicleOutputAllowed !== false
    ) {
        return reject("unsafe-frame");
    }

    if (!validTimestamp(frame.timestamp)) {
        return reject("invalid-timestamp");
    }

    if (frame.timestamp > now) {
        return reject("future-timestamp");
    }

    if (
        now - frame.timestamp >=
        CONFIG.optionalTimeoutMs
    ) {
        return reject("stale-frame");
    }

    if (
        !frame.values ||
        typeof frame.values !== "object" ||
        Array.isArray(frame.values)
    ) {
        return reject("invalid-values");
    }

    var names = Object.keys(frame.values);

    if (names.length === 0) {
        return reject("empty-frame");
    }

    var values = {};

    for (var i = 0; i < names.length; i++) {
        var name = names[i];

        var result = validateSignal(
            name,
            frame.values[name]
        );

        if (!result.valid) {
            return reject(result.reason, name);
        }

        var timeout =
            DEFINITIONS[name].required === true
                ? CONFIG.requiredTimeoutMs
                : CONFIG.optionalTimeoutMs;

        if (now - frame.timestamp >= timeout) {
            return reject("stale-signal", name);
        }

        values[name] = frame.values[name];
    }

    return {
        valid: true,
        reason: null,
        frame: {
            source: frame.source,
            timestamp: frame.timestamp,
            values: values,
            simulationOnly: true,
            liveTelemetryVerified: false,
            nativeOutputEnabled: false,
            vehicleOutputAllowed: false
        }
    };
}

function createStatistics() {
    return {
        acceptedFrames: 0,
        rejectedFrames: 0,
        acceptedSignals: 0,
        outOfOrderFrames: 0,
        clockErrors: 0,
        snapshots: 0
    };
}

function createAdapter(options) {
    options = options || {};

    var clock =
        typeof options.clock === "function"
            ? options.clock
            : Date.now;

    var enabled = true;

    var records = Object.create(null);

    var statistics = createStatistics();

    var lastClock = null;

    var lastAcceptedTimestamp = null;

    var lastError = null;

    function readClock() {
        var now;

        try {
            now = clock();
        } catch (error) {
            statistics.clockErrors++;
            lastError = "clock-error";
            records = Object.create(null);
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
            lastError = "invalid-clock";
            records = Object.create(null);
            return null;
        }

        lastClock = now;

        return now;
    }

    function rejectFrame(reason, signal) {
        statistics.rejectedFrames++;

        lastError = reason;

        return {
            accepted: false,
            reason: reason,
            signal: signal || null,
            simulationOnly: true,
            vehicleOutputAllowed: false
        };
    }

    function ingest(frame) {
        if (!enabled) {
            return rejectFrame("disabled");
        }

        var now = readClock();

        if (now === null) {
            return rejectFrame("invalid-clock");
        }

        var result = normalizeFrame(frame, now);

        if (!result.valid) {
            return rejectFrame(
                result.reason,
                result.signal
            );
        }

        var normalized = result.frame;

        var names = Object.keys(
            normalized.values
        );

        /*
         * Validate the entire frame before
         * updating any stored signal.
         */

        for (var i = 0; i < names.length; i++) {
            var existing = records[names[i]];

            if (
                existing &&
                normalized.timestamp <=
                    existing.timestamp
            ) {
                statistics.outOfOrderFrames++;

                return rejectFrame(
                    "out-of-order-or-duplicate",
                    names[i]
                );
            }
        }

        names.forEach(function (name) {
            records[name] = {
                value: normalized.values[name],
                source: normalized.source,
                timestamp: normalized.timestamp
            };
        });

        statistics.acceptedFrames++;

        statistics.acceptedSignals += names.length;

        lastAcceptedTimestamp =
            normalized.timestamp;

        lastError = null;

        return {
            accepted: true,
            reason: null,
            signalCount: names.length,
            simulationOnly: true,
            liveTelemetryVerified: false,
            vehicleOutputAllowed: false
        };
    }

    function snapshot() {
        statistics.snapshots++;

        var now = readClock();

        var values = {};

        var signals = {};

        var missingRequired = [];

        var staleRequired = [];

        var staleOptional = [];

        Object.keys(DEFINITIONS).forEach(
            function (name) {
                var definition = DEFINITIONS[name];

                var record = records[name];

                var required =
                    definition.required === true;

                var timeout = required
                    ? CONFIG.requiredTimeoutMs
                    : CONFIG.optionalTimeoutMs;

                if (!record) {
                    if (required) {
                        missingRequired.push(name);
                    }

                    signals[name] = {
                        valid: false,
                        reason: "missing",
                        value: null
                    };

                    return;
                }

                var age = now === null
                    ? null
                    : now - record.timestamp;

                var fresh =
                    enabled &&
                    age !== null &&
                    age >= 0 &&
                    age < timeout;

                signals[name] = {
                    valid: fresh,
                    value: fresh
                        ? record.value
                        : null,
                    source: record.source,
                    timestamp: record.timestamp,
                    ageMs: age,
                    reason: fresh
                        ? null
                        : "unavailable-or-stale"
                };

                if (fresh) {
                    values[name] = record.value;
                } else if (required) {
                    staleRequired.push(name);
                } else {
                    staleOptional.push(name);
                }
            }
        );

        var healthy =
            enabled &&
            now !== null &&
            missingRequired.length === 0 &&
            staleRequired.length === 0 &&
            values.warningActive === false &&
            values.ignitionOn === true &&
            values.vehicleReady === true;

        return {
            version: VERSION,
            timestamp: now,
            enabled: enabled,
            healthy: healthy,
            values: values,
            signals: signals,
            missingRequired: missingRequired,
            staleRequired: staleRequired,
            staleOptional: staleOptional,
            simulationOnly: true,
            liveTelemetryVerified: false,
            nativeOutputEnabled: false,
            vehicleOutputAllowed: false,
            factoryFallbackRequired: true,
            factoryFallbackVerified: false,
            factoryFallbackExecuted: false
        };
    }

    function getStatus() {
        var current = snapshot();

        return {
            version: VERSION,
            enabled: enabled,
            healthy: current.healthy,
            missingRequired:
                current.missingRequired,
            staleRequired:
                current.staleRequired,
            lastAcceptedTimestamp:
                lastAcceptedTimestamp,
            lastError: lastError,
            statistics: clone(statistics),
            simulationOnly: true,
            liveTelemetryEnabled: false,
            liveTelemetryVerified: false,
            vehicleOutputAllowed: false
        };
    }

    function setEnabled(value) {
        enabled = value === true;

        if (!enabled) {
            records = Object.create(null);
            lastAcceptedTimestamp = null;
        }

        return enabled;
    }

    function reset() {
        records = Object.create(null);

        statistics = createStatistics();

        lastClock = null;

        lastAcceptedTimestamp = null;

        lastError = null;

        enabled = true;

        return true;
    }

    return {
        ingest: ingest,
        snapshot: snapshot,
        getStatus: getStatus,

        getStatistics: function () {
            return clone(statistics);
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
        vehicleOutputAllowed: false,

        values: {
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
        }
    };
}

module.exports = {
    version: VERSION,
    getConfiguration: getConfiguration,
    getDefinitions: getDefinitions,
    getSources: getSources,
    getRequiredSignals: getRequiredSignals,
    validateSignal: validateSignal,
    normalizeFrame: normalizeFrame,
    createAdapter: createAdapter,
    createTestFrame: createTestFrame,

    canConnectToVehicle: function () {
        return false;
    },

    canRenderOnVehicle: function () {
        return false;
    }
};
