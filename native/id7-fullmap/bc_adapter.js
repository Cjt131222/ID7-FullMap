"use strict";

/*
 * ID7-FullMap v0.10.0
 * BC Button Adapter
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Offline simulation only.
 * Node.js 8 compatible syntax.
 */

var VERSION = "0.10.0";

var SOURCE = "offline-fixture";

var DEBOUNCE_MS = 250;

var COUNTER_MAX = 65535;

var MODES = [

    { id: 0, name: "Standard" },

    { id: 1, name: "Music" },

    { id: 2, name: "G-Force" },

    { id: 3, name: "Trip Data" },

    { id: 4, name: "Fuel Economy" },

    { id: 5, name: "Sport Displays" }
];

function isNumber(value) {

    return typeof value === "number" &&
        isFinite(value);
}

function isInteger(value) {

    return isNumber(value) &&
        Math.floor(value) === value;
}

function validMode(value) {

    return isInteger(value) &&
        value >= 0 &&
        value < MODES.length;
}

function validCounter(value) {

    return isInteger(value) &&
        value >= 0 &&
        value <= COUNTER_MAX;
}

function getModes() {

    return MODES.map(function(mode) {

        return {

            id: mode.id,

            name: mode.name
        };
    });
}

function getMode(id) {

    if (!validMode(id)) {

        return null;
    }

    return {

        id: MODES[id].id,

        name: MODES[id].name
    };
}

function nextMode(id) {

    if (!validMode(id)) {

        return 0;
    }

    return (id + 1) % MODES.length;
}

function getConfiguration() {

    return {

        version: VERSION,

        debounceMs: DEBOUNCE_MS,

        counterMaximum: COUNTER_MAX,

        modeCount: MODES.length,

        simulationOnly: true,

        liveInputEnabled: false,

        factoryButtonInterceptEnabled: false,

        vehicleWritesEnabled: false,

        vehicleOutputAllowed: false,

        factoryButtonCompatibilityVerified: false
    };
}

function createAdapter(options) {

    options = options || {};

    var clock = typeof options.clock === "function"
        ? options.clock
        : Date.now;

    var mode = validMode(options.initialMode)
        ? options.initialMode
        : 0;

    var enabled = true;

    var lastCounter = null;

    var lastTimestamp = null;

    var lastPress = null;

    var statistics = {

        received: 0,

        switched: 0,

        duplicates: 0,

        debounced: 0,

        resynchronized: 0,

        rejected: 0
    };

    function result(accepted, changed, reason) {

        return {

            accepted: accepted,

            changed: changed,

            reason: reason,

            mode: getMode(mode),

            simulationOnly: true,

            vehicleOutputAllowed: false
        };
    }

    function reject(reason) {

        statistics.rejected++;

        return result(false, false, reason);
    }

    function ingest(event) {

        statistics.received++;

        if (!enabled) {

            return reject("disabled");
        }

        if (!event ||
            typeof event !== "object" ||
            Array.isArray(event)) {

            return reject("invalid-event");
        }

        if (event.source !== SOURCE) {

            return reject("source-blocked");
        }

        var now = clock();

        if (!isNumber(now) || now < 0) {

            return reject("invalid-clock");
        }

        if (!isNumber(event.timestamp) ||
            event.timestamp < 0 ||
            event.timestamp > now) {

            return reject("invalid-timestamp");
        }

        if (lastTimestamp !== null &&
            now < lastTimestamp) {

            return reject("clock-regression");
        }

        if (lastTimestamp !== null &&
            event.timestamp < lastTimestamp) {

            return reject("out-of-order-event");
        }

        if (now - event.timestamp >= 1000) {

            return reject("stale-event");
        }

        if (!validCounter(event.counter)) {

            return reject("invalid-counter");
        }

        if (lastCounter === null) {

            lastCounter = event.counter;

            lastTimestamp = event.timestamp;

            return result(

                true,

                false,

                "baseline-established"
            );
        }

        if (event.counter === lastCounter) {

            lastTimestamp = event.timestamp;

            statistics.duplicates++;

            return result(

                true,

                false,

                "duplicate-event"
            );
        }

        var expectedCounter =

            (lastCounter + 1) %
            (COUNTER_MAX + 1);

        lastCounter = event.counter;

        lastTimestamp = event.timestamp;

        if (event.counter !== expectedCounter) {

            statistics.resynchronized++;

            return result(

                true,

                false,

                "counter-resynchronized"
            );
        }

        if (lastPress !== null &&
            event.timestamp - lastPress <
            DEBOUNCE_MS) {

            statistics.debounced++;

            return result(

                true,

                false,

                "debounced-event"
            );
        }

        lastPress = event.timestamp;

        mode = nextMode(mode);

        statistics.switched++;

        return result(

            true,

            true,

            "mode-changed"
        );
    }

    function setMode(value) {

        if (!enabled || !validMode(value)) {

            return false;
        }

        mode = value;

        return true;
    }

    function setEnabled(value) {

        enabled = value === true;

        lastCounter = null;

        lastTimestamp = null;

        lastPress = null;

        if (!enabled) {

            mode = 0;
        }

        return enabled;
    }

    function getStatistics() {

        return {

            received: statistics.received,

            switched: statistics.switched,

            duplicates: statistics.duplicates,

            debounced: statistics.debounced,

            resynchronized:
                statistics.resynchronized,

            rejected: statistics.rejected
        };
    }

    function getStatus() {

        return {

            version: VERSION,

            enabled: enabled,

            mode: getMode(mode),

            lastCounter: lastCounter,

            lastTimestamp: lastTimestamp,

            simulationOnly: true,

            connectedToVehicle: false,

            factoryButtonInterceptEnabled: false,

            factoryButtonCompatibilityVerified:
                false,

            vehicleOutputAllowed: false,

            statistics: getStatistics()
        };
    }

    function reset() {

        mode = 0;

        enabled = true;

        lastCounter = null;

        lastTimestamp = null;

        lastPress = null;

        statistics = {

            received: 0,

            switched: 0,

            duplicates: 0,

            debounced: 0,

            resynchronized: 0,

            rejected: 0
        };
    }

    return {

        ingest: ingest,

        setMode: setMode,

        setEnabled: setEnabled,

        getStatus: getStatus,

        getStatistics: getStatistics,

        reset: reset
    };
}

function createTestEvent(counter, timestamp) {

    return {

        source: SOURCE,

        counter: counter,

        timestamp: timestamp
    };
}

function canConnectToVehicle() {

    return false;
}

function canInterceptFactoryButton() {

    return false;
}

function canRenderOnVehicle() {

    return false;
}

module.exports = {

    version: VERSION,

    getModes: getModes,

    getMode: getMode,

    nextMode: nextMode,

    getConfiguration: getConfiguration,

    createAdapter: createAdapter,

    createTestEvent: createTestEvent,

    canConnectToVehicle: canConnectToVehicle,

    canInterceptFactoryButton:
        canInterceptFactoryButton,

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

    function send(counter, delay) {

        now += delay || 0;

        return adapter.ingest(

            createTestEvent(counter, now)
        );
    }

    console.log("");

    console.log(
        "ID7-FullMap v0.10.0 BC Button Adapter"
    );

    assert.strictEqual(getModes().length, 6);

    assert.strictEqual(nextMode(5), 0);

    assert.strictEqual(getMode(99), null);

    console.log("PASS: Six BC display modes");

    var output = send(0, 0);

    assert.strictEqual(output.changed, false);

    assert.strictEqual(output.mode.id, 0);

    console.log("PASS: Initial counter baseline");

    for (var i = 1; i <= 6; i++) {

        output = send(i, 300);

        assert.strictEqual(output.changed, true);

        assert.strictEqual(output.mode.id, i % 6);
    }

    console.log("PASS: Complete BC mode cycle");

    output = send(6, 300);

    assert.strictEqual(output.changed, false);

    assert.strictEqual(

        output.reason,

        "duplicate-event"
    );

    console.log("PASS: Duplicate event protection");

    output = send(7, 300);

    assert.strictEqual(output.changed, true);

    output = send(8, 50);

    assert.strictEqual(output.changed, false);

    assert.strictEqual(

        output.reason,

        "debounced-event"
    );

    console.log("PASS: Rapid event protection");

    output = send(15, 300);

    assert.strictEqual(output.changed, false);

    assert.strictEqual(

        output.reason,

        "counter-resynchronized"
    );

    output = send(16, 300);

    assert.strictEqual(output.changed, true);

    console.log("PASS: Counter resynchronization");

    adapter.reset();

    send(65535, 300);

    output = send(0, 300);

    assert.strictEqual(output.changed, true);

    assert.strictEqual(output.mode.id, 1);

    console.log("PASS: Counter rollover");

    output = adapter.ingest({

        source: "vehicle",

        counter: 1,

        timestamp: now
    });

    assert.strictEqual(output.accepted, false);

    console.log("PASS: Live input blocked");

    output = adapter.ingest(

        createTestEvent(-1, now)
    );

    assert.strictEqual(output.accepted, false);

    output = adapter.ingest(

        createTestEvent(65536, now)
    );

    assert.strictEqual(output.accepted, false);

    console.log("PASS: Invalid counter rejection");

    output = adapter.ingest(

        createTestEvent(1, now + 1000)
    );

    assert.strictEqual(output.accepted, false);

    console.log("PASS: Future timestamp rejection");

    output = adapter.ingest(

        createTestEvent(1, now - 100)
    );

    assert.strictEqual(output.accepted, false);

    console.log("PASS: Out-of-order event rejection");

    adapter.reset();

    output = adapter.ingest(

        createTestEvent(1, now - 1000)
    );

    assert.strictEqual(output.accepted, false);

    assert.strictEqual(output.reason, "stale-event");

    console.log("PASS: Stale event rejection");

    assert.strictEqual(adapter.setMode(5), true);

    assert.strictEqual(

        adapter.getStatus().mode.id,

        5
    );

    assert.strictEqual(adapter.setMode(99), false);

    console.log("PASS: Manual mode selection");

    adapter.setEnabled(false);

    assert.strictEqual(

        adapter.getStatus().mode.id,

        0
    );

    assert.strictEqual(

        send(1, 300).accepted,

        false
    );

    adapter.setEnabled(true);

    assert.strictEqual(

        send(1, 300).changed,

        false
    );

    assert.strictEqual(

        send(2, 300).changed,

        true
    );

    console.log("PASS: Disable and recovery");

    assert.strictEqual(

        canConnectToVehicle(),

        false
    );

    assert.strictEqual(

        canInterceptFactoryButton(),

        false
    );

    assert.strictEqual(

        canRenderOnVehicle(),

        false
    );

    assert.strictEqual(

        adapter.getStatus().vehicleOutputAllowed,

        false
    );

    console.log("PASS: Vehicle output restrictions");

    adapter.reset();

    assert.strictEqual(

        adapter.getStatistics().received,

        0
    );

    assert.strictEqual(

        adapter.getStatus().mode.id,

        0
    );

    console.log("PASS: Adapter reset");

    console.log("");

    console.log("BC display modes: 6");

    console.log("Live BC input: DISABLED");

    console.log("Factory button interception: DISABLED");

    console.log("Vehicle rendering: DISABLED");

    console.log("RESULT: PASS");
}
