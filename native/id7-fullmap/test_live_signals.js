"use strict";

/*
 * ID7-FullMap v0.15.0
 * Live Signal Regression Tests
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Offline testing only.
 */

var assert = require("assert");

var adapter = require("./live_signal_adapter");
var mapping = require("./live_signal_mapping");
var session = require("./live_signal_session");

var passed = 0;
var failed = 0;

function test(name, callback) {
    try {
        callback();

        passed++;

        console.log("PASS: " + name);
    } catch (error) {
        failed++;

        console.error("FAIL: " + name);
        console.error(error.stack || error);
    }
}

function clone(value) {
    return JSON.parse(JSON.stringify(value));
}

function createClock() {
    var now = 100000;

    return {
        now: function () {
            return now;
        },

        advance: function (ms) {
            now += ms;
            return now;
        },

        set: function (value) {
            now = value;
            return now;
        }
    };
}

function assertProtected(result) {
    assert.strictEqual(
        result.simulationOnly,
        true
    );

    assert.strictEqual(
        result.vehicleOutputAllowed,
        false
    );

    if (
        Object.prototype.hasOwnProperty.call(
            result,
            "nativeOutputEnabled"
        )
    ) {
        assert.strictEqual(
            result.nativeOutputEnabled,
            false
        );
    }

    if (
        Object.prototype.hasOwnProperty.call(
            result,
            "liveTelemetryVerified"
        )
    ) {
        assert.strictEqual(
            result.liveTelemetryVerified,
            false
        );
    }
}

function createHarness() {
    var clock = createClock();

    var instance = session.createSession({
        clock: clock.now
    });

    assert.strictEqual(
        instance.start(),
        true
    );

    function feed(overrides) {
        var frame = mapping.createTestFrame(
            clock.now()
        );

        Object.keys(
            overrides || {}
        ).forEach(function (key) {
            frame.values[key] = overrides[key];
        });

        var result = instance.ingest(frame);

        assert.strictEqual(
            result.accepted,
            true,
            result.reason || "frame rejected"
        );

        assertProtected(result);

        return result;
    }

    function step(ms, overrides) {
        clock.advance(ms);

        feed(overrides);

        var result = instance.evaluate();

        assertProtected(result);

        return result;
    }

    function recover() {
        feed();

        var result = instance.evaluate();

        for (var i = 0; i < 12; i++) {
            result = step(250);
        }

        assert.strictEqual(
            result.state,
            "simulation-active"
        );

        assert.strictEqual(
            result.telemetryVisible,
            true
        );

        return result;
    }

    return {
        clock: clock,
        instance: instance,
        feed: feed,
        step: step,
        recover: recover
    };
}

console.log("");
console.log("ID7-FullMap v0.15.0");
console.log("Live Signal Regression Tests");
console.log("");

/*
 * Module configuration tests.
 */

test("All module versions are v0.15.0", function () {
    assert.strictEqual(adapter.version, "0.15.0");
    assert.strictEqual(mapping.version, "0.15.0");
    assert.strictEqual(session.version, "0.15.0");
});

test("All modules prohibit vehicle connections", function () {
    [adapter, mapping, session].forEach(
        function (module) {
            assert.strictEqual(
                module.canConnectToVehicle(),
                false
            );

            assert.strictEqual(
                module.canRenderOnVehicle(),
                false
            );

            assertProtected(
                module.getConfiguration()
            );
        }
    );
});

test("Exactly 24 standardized signals", function () {
    assert.strictEqual(
        Object.keys(
            adapter.getDefinitions()
        ).length,
        24
    );
});

test("Exactly five required signals", function () {
    assert.deepStrictEqual(
        adapter.getRequiredSignals().sort(),
        [
            "speedKmh",
            "gear",
            "ignitionOn",
            "vehicleReady",
            "warningActive"
        ].sort()
    );
});

test("Configuration objects are independent", function () {
    var config = adapter.getConfiguration();

    config.vehicleOutputAllowed = true;

    assert.strictEqual(
        adapter.getConfiguration()
            .vehicleOutputAllowed,
        false
    );
});

test("Definitions cannot mutate internal configuration", function () {
    var definitions = adapter.getDefinitions();

    definitions.speedKmh.max = 9999;

    assert.strictEqual(
        adapter.getDefinitions().speedKmh.max,
        350
    );
});

/*
 * Signal validation tests.
 */

test("All 24 fixture signals validate", function () {
    var frame = adapter.createTestFrame(100000);

    Object.keys(frame.values).forEach(
        function (name) {
            assert.strictEqual(
                adapter.validateSignal(
                    name,
                    frame.values[name]
                ).valid,
                true,
                name
            );
        }
    );
});

test("Zero speed is valid", function () {
    assert.strictEqual(
        adapter.validateSignal(
            "speedKmh",
            0
        ).valid,
        true
    );
});

test("Negative speed is rejected", function () {
    assert.strictEqual(
        adapter.validateSignal(
            "speedKmh",
            -1
        ).valid,
        false
    );
});

test("Excessive speed is rejected", function () {
    assert.strictEqual(
        adapter.validateSignal(
            "speedKmh",
            351
        ).valid,
        false
    );
});

test("Non-finite numeric values are rejected", function () {
    [NaN, Infinity, -Infinity].forEach(
        function (value) {
            assert.strictEqual(
                adapter.validateSignal(
                    "speedKmh",
                    value
                ).valid,
                false
            );
        }
    );
});

test("Numeric strings are rejected", function () {
    assert.strictEqual(
        adapter.validateSignal(
            "speedKmh",
            "65"
        ).valid,
        false
    );
});

test("Invalid battery percentages are rejected", function () {
    [-1, 101].forEach(function (value) {
        assert.strictEqual(
            adapter.validateSignal(
                "batteryPercent",
                value
            ).valid,
            false
        );
    });
});

test("Negative electric power is supported", function () {
    assert.strictEqual(
        adapter.validateSignal(
            "electricPowerKw",
            -35
        ).valid,
        true
    );
});

test("All supported gears validate", function () {
    ["P", "R", "N", "D", "S", "M"].forEach(
        function (gear) {
            assert.strictEqual(
                adapter.validateSignal(
                    "gear",
                    gear
                ).valid,
                true
            );
        }
    );
});

test("Unknown gear is rejected", function () {
    assert.strictEqual(
        adapter.validateSignal(
            "gear",
            "UNKNOWN"
        ).valid,
        false
    );
});

test("Boolean signals require actual booleans", function () {
    [0, 1, "true", "false", null].forEach(
        function (value) {
            assert.strictEqual(
                adapter.validateSignal(
                    "warningActive",
                    value
                ).valid,
                false
            );
        }
    );
});

test("BC counter boundaries are validated", function () {
    [0, 65535].forEach(function (value) {
        assert.strictEqual(
            adapter.validateSignal(
                "bcCounter",
                value
            ).valid,
            true
        );
    });

    [-1, 65536, 1.5].forEach(function (value) {
        assert.strictEqual(
            adapter.validateSignal(
                "bcCounter",
                value
            ).valid,
            false
        );
    });
});

test("Unknown signals are rejected", function () {
    assert.strictEqual(
        adapter.validateSignal(
            "unknownSignal",
            1
        ).reason,
        "unknown-signal"
    );
});

/*
 * Frame normalization tests.
 */

test("Complete telemetry frame normalizes", function () {
    var result = adapter.normalizeFrame(
        adapter.createTestFrame(100000),
        100000
    );

    assert.strictEqual(result.valid, true);

    assertProtected(result.frame);

    assert.strictEqual(
        Object.keys(result.frame.values).length,
        24
    );
});

test("Unsupported source is rejected", function () {
    var frame = adapter.createTestFrame(100000);

    frame.source = "live-vehicle";

    assert.strictEqual(
        adapter.normalizeFrame(
            frame,
            100000
        ).reason,
        "unsupported-source"
    );
});

test("Unsafe output flags are rejected", function () {
    var frame = adapter.createTestFrame(100000);

    frame.vehicleOutputAllowed = true;

    assert.strictEqual(
        adapter.normalizeFrame(
            frame,
            100000
        ).reason,
        "unsafe-frame"
    );
});

test("Future timestamps are rejected", function () {
    assert.strictEqual(
        adapter.normalizeFrame(
            adapter.createTestFrame(100001),
            100000
        ).reason,
        "future-timestamp"
    );
});

test("Invalid timestamps are rejected", function () {
    var frame = adapter.createTestFrame(100000);

    frame.timestamp = -1;

    assert.strictEqual(
        adapter.normalizeFrame(
            frame,
            100000
        ).reason,
        "invalid-timestamp"
    );
});

test("Expired frames are rejected", function () {
    assert.strictEqual(
        adapter.normalizeFrame(
            adapter.createTestFrame(95000),
            100000
        ).reason,
        "stale-frame"
    );
});

test("Required signal timeout is enforced", function () {
    assert.strictEqual(
        adapter.normalizeFrame(
            adapter.createTestFrame(99000),
            100000
        ).reason,
        "stale-signal"
    );
});

test("Empty frames are rejected", function () {
    var frame = adapter.createTestFrame(100000);

    frame.values = {};

    assert.strictEqual(
        adapter.normalizeFrame(
            frame,
            100000
        ).reason,
        "empty-frame"
    );
});

/*
 * Adapter storage tests.
 */

test("Complete frame produces healthy telemetry", function () {
    var clock = createClock();

    var instance = adapter.createAdapter({
        clock: clock.now
    });

    assert.strictEqual(
        instance.ingest(
            adapter.createTestFrame(clock.now())
        ).accepted,
        true
    );

    var snapshot = instance.snapshot();

    assert.strictEqual(snapshot.healthy, true);

    assertProtected(snapshot);
});

test("Empty adapter reports missing signals", function () {
    var instance = adapter.createAdapter();

    var snapshot = instance.snapshot();

    assert.strictEqual(snapshot.healthy, false);

    assert.strictEqual(
        snapshot.missingRequired.length,
        5
    );
});

test("Duplicate frames are rejected", function () {
    var clock = createClock();

    var instance = adapter.createAdapter({
        clock: clock.now
    });

    var frame = adapter.createTestFrame(
        clock.now()
    );

    instance.ingest(frame);

    assert.strictEqual(
        instance.ingest(frame).reason,
        "out-of-order-or-duplicate"
    );
});

test("Out-of-order frames are rejected", function () {
    var clock = createClock();

    var instance = adapter.createAdapter({
        clock: clock.now
    });

    instance.ingest(
        adapter.createTestFrame(clock.now())
    );

    assert.strictEqual(
        instance.ingest(
            adapter.createTestFrame(
                clock.now() - 1
            )
        ).reason,
        "out-of-order-or-duplicate"
    );
});

test("Rejected frame cannot partially update storage", function () {
    var clock = createClock();

    var instance = adapter.createAdapter({
        clock: clock.now
    });

    instance.ingest(
        adapter.createTestFrame(clock.now())
    );

    clock.advance(250);

    var frame = adapter.createTestFrame(
        clock.now()
    );

    frame.values.speedKmh = 120;
    frame.values.batteryPercent = 101;

    assert.strictEqual(
        instance.ingest(frame).accepted,
        false
    );

    assert.strictEqual(
        instance.snapshot().values.speedKmh,
        86.9
    );
});

test("Required signals expire after 1000 ms", function () {
    var clock = createClock();

    var instance = adapter.createAdapter({
        clock: clock.now
    });

    instance.ingest(
        adapter.createTestFrame(clock.now())
    );

    clock.advance(1000);

    var snapshot = instance.snapshot();

    assert.strictEqual(snapshot.healthy, false);

    assert.strictEqual(
        snapshot.staleRequired.length,
        5
    );
});

test("Optional signals expire after 5000 ms", function () {
    var clock = createClock();

    var instance = adapter.createAdapter({
        clock: clock.now
    });

    instance.ingest(
        adapter.createTestFrame(clock.now())
    );

    clock.advance(5000);

    assert.strictEqual(
        instance.snapshot().staleOptional.length,
        19
    );
});

test("Disabling adapter clears stored telemetry", function () {
    var clock = createClock();

    var instance = adapter.createAdapter({
        clock: clock.now
    });

    instance.ingest(
        adapter.createTestFrame(clock.now())
    );

    instance.setEnabled(false);

    assert.strictEqual(
        instance.snapshot().healthy,
        false
    );

    assert.strictEqual(
        instance.ingest(
            adapter.createTestFrame(clock.now())
        ).reason,
        "disabled"
    );

    instance.setEnabled(true);

    assert.strictEqual(
        instance.snapshot().missingRequired.length,
        5
    );
});

test("Snapshot mutation cannot change stored values", function () {
    var clock = createClock();

    var instance = adapter.createAdapter({
        clock: clock.now
    });

    instance.ingest(
        adapter.createTestFrame(clock.now())
    );

    var snapshot = instance.snapshot();

    snapshot.values.speedKmh = 300;

    assert.strictEqual(
        instance.snapshot().values.speedKmh,
        86.9
    );
});

/*
 * Signal mapping tests.
 */

test("All 24 upstream fixture fields map correctly", function () {
    var result = mapping.mapFrame(
        mapping.createTestFrame(100000),
        100000
    );

    assert.strictEqual(result.valid, true);

    assert.strictEqual(result.signalCount, 24);

    assert.deepStrictEqual(
        result.frame.values,
        adapter.createTestFrame(100000).values
    );

    assertProtected(result.frame);
});

test("Hybrid signal aliases map correctly", function () {
    var result = mapping.mapValues({
        hvKw: 35,
        soc: 75,
        erangeKm: 42,
        frangeKm: 500
    });

    assert.strictEqual(result.valid, true);

    assert.deepStrictEqual(result.values, {
        electricPowerKw: 35,
        batteryPercent: 75,
        electricRangeKm: 42,
        fuelRangeKm: 500
    });
});

test("Acceleration aliases map correctly", function () {
    var result = mapping.mapValues({
        gLong: 0.3,
        gLat: -0.2
    });

    assert.deepStrictEqual(result.values, {
        longitudinalG: 0.3,
        lateralG: -0.2
    });
});

test("Matching aliases are accepted", function () {
    var result = mapping.mapValues({
        soc: 75,
        batteryPercent: 75
    });

    assert.strictEqual(result.valid, true);

    assert.strictEqual(result.signalCount, 1);

    assert.strictEqual(
        result.duplicateFields.length,
        1
    );
});

test("Conflicting aliases are rejected", function () {
    var result = mapping.mapValues({
        soc: 75,
        batteryPercent: 80
    });

    assert.strictEqual(result.valid, false);

    assert.strictEqual(
        result.reason,
        "conflicting-alias-values"
    );
});

test("Textual gear normalization works", function () {
    assert.strictEqual(
        mapping.decodeGear(" d "),
        "D"
    );
});

test("Unverified numerical gears are rejected", function () {
    [0, 1, 2, 3, 4, 5].forEach(
        function (value) {
            assert.strictEqual(
                mapping.decodeGear(value),
                null
            );
        }
    );
});

test("Driving mode normalization works", function () {
    assert.strictEqual(
        mapping.decodeDrivingMode(
            "battery_control"
        ),
        "BATTERY CONTROL"
    );

    assert.strictEqual(
        mapping.decodeDrivingMode(" hybrid "),
        "HYBRID"
    );
});

test("Numerical driving modes are rejected", function () {
    assert.strictEqual(
        mapping.decodeDrivingMode(1),
        null
    );
});

test("Unknown upstream fields are rejected", function () {
    assert.strictEqual(
        mapping.mapValues({
            unknownField: 1
        }).reason,
        "unsupported-field"
    );
});

test("Unsafe native output request is rejected", function () {
    var frame = mapping.createTestFrame(100000);

    frame.nativeOutputEnabled = true;

    assert.strictEqual(
        mapping.mapFrame(
            frame,
            100000
        ).reason,
        "unsafe-frame-flags"
    );
});

test("Unverified live telemetry claims are rejected", function () {
    var frame = mapping.createTestFrame(100000);

    frame.liveTelemetryVerified = true;

    assert.strictEqual(
        mapping.mapFrame(
            frame,
            100000
        ).reason,
        "unsafe-frame-flags"
    );
});

test("Mapping does not mutate the original frame", function () {
    var frame = mapping.createTestFrame(100000);

    var original = clone(frame);

    mapping.mapFrame(frame, 100000);

    assert.deepStrictEqual(frame, original);
});

test("Mapper statistics record accepted and rejected frames", function () {
    var clock = createClock();

    var instance = mapping.createMapper({
        clock: clock.now
    });

    instance.ingest(
        mapping.createTestFrame(clock.now())
    );

    var invalid = mapping.createTestFrame(
        clock.now()
    );

    invalid.values.soc = 101;

    instance.ingest(invalid);

    var statistics = instance.getStatistics();

    assert.strictEqual(
        statistics.acceptedFrames,
        1
    );

    assert.strictEqual(
        statistics.rejectedFrames,
        1
    );

    assert.strictEqual(
        statistics.mappedSignals,
        24
    );
});

/*
 * Session lifecycle tests.
 */

test("Session starts in stopped state", function () {
    var instance = session.createSession();

    assert.strictEqual(
        instance.getStatus().state,
        "stopped"
    );
});

test("Stopped session rejects telemetry", function () {
    var instance = session.createSession();

    assert.strictEqual(
        instance.ingest(
            mapping.createTestFrame(Date.now())
        ).reason,
        "session-stopped"
    );
});

test("Started session waits for required telemetry", function () {
    var harness = createHarness();

    var result = harness.instance.evaluate();

    assert.strictEqual(
        result.state,
        "waiting-for-telemetry"
    );

    assert.strictEqual(
        result.telemetryVisible,
        false
    );

    assertProtected(result);
});

test("First healthy frame starts recovery", function () {
    var harness = createHarness();

    harness.feed();

    var result = harness.instance.evaluate();

    assert.strictEqual(
        result.state,
        "recovering"
    );

    assert.strictEqual(
        result.telemetryVisible,
        false
    );

    assert.deepStrictEqual(result.values, {});
});

test("Recovery requires 3000 milliseconds", function () {
    var harness = createHarness();

    harness.feed();

    harness.instance.evaluate();

    var result;

    for (var i = 0; i < 11; i++) {
        result = harness.step(250);

        assert.strictEqual(
            result.telemetryVisible,
            false
        );
    }

    result = harness.step(249);

    assert.strictEqual(
        result.recoveryElapsedMs,
        2999
    );

    assert.strictEqual(
        result.telemetryVisible,
        false
    );

    result = harness.step(1);

    assert.strictEqual(
        result.state,
        "simulation-active"
    );

    assert.strictEqual(
        result.telemetryVisible,
        true
    );
});

test("Healthy recovery exposes all 24 signals", function () {
    var harness = createHarness();

    var result = harness.recover();

    assert.strictEqual(
        Object.keys(result.values).length,
        24
    );

    assert.strictEqual(
        result.values.speedKmh,
        86.9
    );

    assert.strictEqual(
        result.values.gear,
        "D"
    );

    assertProtected(result);
});

test("Active telemetry updates correctly", function () {
    var harness = createHarness();

    harness.recover();

    var result = harness.step(250, {
        speedKmh: 110,
        soc: 60,
        hvKw: 45
    });

    assert.strictEqual(
        result.values.speedKmh,
        110
    );

    assert.strictEqual(
        result.values.batteryPercent,
        60
    );

    assert.strictEqual(
        result.values.electricPowerKw,
        45
    );
});

/*
 * Fallback and recovery tests.
 */

test("Vehicle warning hides simulated telemetry", function () {
    var harness = createHarness();

    harness.recover();

    var result = harness.step(250, {
        warningActive: true
    });

    assert.strictEqual(
        result.state,
        "telemetry-fallback"
    );

    assert.strictEqual(
        result.reason,
        "vehicle-warning"
    );

    assert.strictEqual(
        result.telemetryVisible,
        false
    );

    assert.deepStrictEqual(result.values, {});
});

test("Warning clearance requires fresh recovery", function () {
    var harness = createHarness();

    harness.recover();

    harness.step(250, {
        warningActive: true
    });

    var result = harness.step(250);

    assert.strictEqual(
        result.state,
        "recovering"
    );

    for (var i = 0; i < 12; i++) {
        result = harness.step(250);
    }

    assert.strictEqual(
        result.state,
        "simulation-active"
    );
});

test("Ignition off triggers fallback", function () {
    var harness = createHarness();

    harness.recover();

    var result = harness.step(250, {
        ignitionOn: false
    });

    assert.strictEqual(
        result.reason,
        "ignition-off"
    );

    assert.strictEqual(
        result.telemetryVisible,
        false
    );
});

test("Vehicle not ready triggers fallback", function () {
    var harness = createHarness();

    harness.recover();

    var result = harness.step(250, {
        vehicleReady: false
    });

    assert.strictEqual(
        result.reason,
        "vehicle-not-ready"
    );

    assert.strictEqual(
        result.telemetryVisible,
        false
    );
});

test("Stale telemetry triggers fallback", function () {
    var harness = createHarness();

    harness.recover();

    var result;

    for (var i = 0; i < 4; i++) {
        harness.clock.advance(250);

        result = harness.instance.evaluate();
    }

    assert.strictEqual(
        result.reason,
        "stale-required-signals"
    );

    assert.strictEqual(
        result.telemetryVisible,
        false
    );
});

test("Session interruption clears telemetry", function () {
    var harness = createHarness();

    harness.recover();

    harness.clock.advance(1000);

    var result = harness.instance.evaluate();

    assert.strictEqual(
        result.reason,
        "session-gap"
    );

    assert.strictEqual(
        result.telemetryVisible,
        false
    );
});

test("Session interruption resets recovery", function () {
    var harness = createHarness();

    harness.feed();

    harness.instance.evaluate();

    harness.step(250);
    harness.step(250);

    harness.clock.advance(1000);

    var result = harness.instance.evaluate();

    assert.strictEqual(
        result.reason,
        "session-gap"
    );

    result = harness.step(250);

    assert.strictEqual(
        result.state,
        "recovering"
    );

    assert.strictEqual(
        result.recoveryElapsedMs,
        0
    );
});

test("Warning interrupts incomplete recovery", function () {
    var harness = createHarness();

    harness.feed();

    harness.instance.evaluate();

    harness.step(250);
    harness.step(250);

    var result = harness.step(250, {
        warningActive: true
    });

    assert.strictEqual(
        result.recoveryProgress,
        0
    );

    result = harness.step(250);

    assert.strictEqual(
        result.state,
        "recovering"
    );

    assert.strictEqual(
        result.recoveryElapsedMs,
        0
    );
});

test("Invalid telemetry clears session data", function () {
    var harness = createHarness();

    harness.recover();

    harness.clock.advance(250);

    var frame = mapping.createTestFrame(
        harness.clock.now()
    );

    frame.values.soc = 150;

    assert.strictEqual(
        harness.instance.ingest(frame).accepted,
        false
    );

    var result = harness.instance.evaluate();

    assert.strictEqual(
        result.telemetryVisible,
        false
    );

    assert.strictEqual(
        result.missingRequired.length,
        5
    );
});

test("Clock regression triggers fallback", function () {
    var harness = createHarness();

    harness.recover();

    harness.clock.advance(-1);

    var result = harness.instance.evaluate();

    assert.strictEqual(
        result.reason,
        "invalid-clock"
    );

    assert.strictEqual(
        result.telemetryVisible,
        false
    );
});

test("Clock exception triggers fallback", function () {
    var broken = false;

    var instance = session.createSession({
        clock: function () {
            if (broken) {
                throw new Error("clock failure");
            }

            return 100000;
        }
    });

    instance.start();

    broken = true;

    var result = instance.evaluate();

    assert.strictEqual(
        result.reason,
        "invalid-clock"
    );

    assert.strictEqual(
        result.telemetryVisible,
        false
    );
});

test("Disabling session hides all telemetry", function () {
    var harness = createHarness();

    harness.recover();

    harness.instance.setEnabled(false);

    var result = harness.instance.evaluate();

    assert.strictEqual(
        result.state,
        "disabled"
    );

    assert.strictEqual(
        result.telemetryVisible,
        false
    );

    assert.deepStrictEqual(result.values, {});
});

test("Reenabled session requires recovery", function () {
    var harness = createHarness();

    harness.recover();

    harness.instance.setEnabled(false);

    harness.instance.setEnabled(true);

    var result = harness.step(250);

    assert.strictEqual(
        result.state,
        "recovering"
    );

    assert.strictEqual(
        result.telemetryVisible,
        false
    );
});

test("Stopping session clears telemetry", function () {
    var harness = createHarness();

    harness.recover();

    harness.instance.stop();

    var result = harness.instance.evaluate();

    assert.strictEqual(
        result.state,
        "stopped"
    );

    assert.strictEqual(
        result.telemetryVisible,
        false
    );
});

test("Session reset clears statistics and history", function () {
    var harness = createHarness();

    harness.recover();

    harness.instance.reset();

    assert.strictEqual(
        harness.instance.getStatus().state,
        "stopped"
    );

    assert.strictEqual(
        harness.instance.getStatistics()
            .acceptedFrames,
        0
    );

    assert.strictEqual(
        harness.instance.getTransitions().length,
        0
    );
});

test("Session statistics record completed recovery", function () {
    var harness = createHarness();

    harness.recover();

    var statistics =
        harness.instance.getStatistics();

    assert.strictEqual(
        statistics.recoveryStarts,
        1
    );

    assert.strictEqual(
        statistics.recoveryCompletions,
        1
    );

    assert.ok(
        statistics.activeEvaluations >= 1
    );
});

test("Transition history cannot mutate session", function () {
    var harness = createHarness();

    harness.recover();

    var transitions =
        harness.instance.getTransitions();

    transitions.length = 0;

    assert.ok(
        harness.instance.getTransitions().length > 0
    );
});

test("Active session never authorizes vehicle output", function () {
    var harness = createHarness();

    var result = harness.recover();

    assertProtected(result);

    assert.strictEqual(
        result.liveTelemetryEnabled,
        false
    );

    assert.strictEqual(
        result.factoryFallbackVerified,
        false
    );

    assert.strictEqual(
        result.factoryFallbackExecuted,
        false
    );

    assert.strictEqual(
        result.factoryFallbackRequired,
        true
    );

    assert.strictEqual(
        harness.instance.canConnectToVehicle(),
        false
    );

    assert.strictEqual(
        harness.instance.canRenderOnVehicle(),
        false
    );
});

/*
 * Telemetry continuity regression.
 *
 * A fresh complete frame must not conceal
 * a period during which required signals
 * had already expired.
 */

test("Expired telemetry cannot bypass recovery", function () {
    var harness = createHarness();

    harness.recover();

    harness.clock.advance(250);

    harness.instance.evaluate();

    harness.clock.advance(750);

    harness.feed();

    var result = harness.instance.evaluate();

    assert.strictEqual(
        result.telemetryVisible,
        false,
        "Expired telemetry must restart recovery"
    );
});

/*
 * Final test summary.
 */

console.log("");
console.log("----------------------------------------");
console.log("ID7-FullMap v0.15.0 Test Summary");
console.log("----------------------------------------");
console.log("Passed: " + passed);
console.log("Failed: " + failed);
console.log("Total:  " + (passed + failed));
console.log("");
console.log("Live telemetry enabled: NO");
console.log("Vehicle output enabled: NO");
console.log("Factory fallback verified: NO");
console.log("BMW protocol verified: NO");
console.log("----------------------------------------");

if (failed > 0) {
    process.exitCode = 1;
} else {
    console.log("All offline regression tests passed.");
}
