'use strict';

// ID7-FullMap v0.16.1
// Offline native backend regression tests.

var assert = require('assert');
var backend = require('./native_render_backend');

var now = 0;
var count = 0;

function create() {
    now = 0;

    return backend.createBackend({
        clock: function () {
            return now;
        }
    });
}

function fixture(timestamp) {
    return {
        connected: true,
        quarantined: false,
        warningActive: false,
        ignitionOn: true,
        vehicleReady: true,
        rendererHealthy: true,
        targetState: 'shown',
        rendering: 'verified',
        layerState: 'shown',
        telemetryHealthy: true,
        telemetryTimestamp: timestamp,
        simulationOnly: true,
        nativeOutputEnabled: false,
        vehicleOutputAllowed: false,

        values: {
            speedKmh: 88,
            powerPercent: 42,
            fuelPercent: 72,
            batteryPercent: 67
        }
    };
}

function verifySafety(status) {
    assert.strictEqual(
        status.simulationOnly, true
    );

    assert.strictEqual(
        status.nativeOutputEnabled, false
    );

    assert.strictEqual(
        status.vehicleOutputAllowed, false
    );

    assert.strictEqual(
        status.factoryFallbackRequired, true
    );

    assert.strictEqual(
        status.factoryFallbackVerified, false
    );

    assert.strictEqual(
        status.factoryFallbackExecuted, false
    );

    return status;
}

function update(b, timestamp, changes) {
    now = timestamp;

    return verifySafety(
        b.update(Object.assign(
            fixture(timestamp),
            changes || {}
        ))
    );
}

function recover(b, start) {
    for (var i = 0; i <= 3000; i += 250) {
        var status = update(b, start + i);

        assert.strictEqual(
            status.offlineActive,
            i === 3000
        );
    }
}

function activeBackend() {
    var b = create();

    verifySafety(b.start());
    recover(b, 0);

    return b;
}

function methods(b) {
    return b.getCommands().map(function (c) {
        return c.method;
    });
}

function verifyCleanup(b) {
    assert.deepStrictEqual(
        methods(b),
        ['set', 'unhost', 'drop']
    );

    assert.strictEqual(
        b.getCommands()[0].args[1].visible,
        false
    );
}

function test(name, fn) {
    fn();
    count++;

    console.log('PASS: ' + name);
}

assert.strictEqual(
    backend.version, '0.16.1'
);

test('Vehicle access remains disabled', function () {
    var b = create();

    assert.strictEqual(
        backend.canConnectToVehicle(), false
    );

    assert.strictEqual(
        backend.canRenderOnVehicle(), false
    );

    assert.strictEqual(
        b.canConnectToVehicle(), false
    );

    assert.strictEqual(
        b.canRenderOnVehicle(), false
    );
});

test('Startup remains inactive', function () {
    var b = create();

    assert.strictEqual(
        update(b, 0).offlineActive,
        false
    );

    assert.strictEqual(
        verifySafety(b.start()).offlineActive,
        false
    );

    assert.strictEqual(
        b.getCommands().length, 0
    );
});

test('Continuous recovery window', function () {
    var b = activeBackend();

    assert.strictEqual(
        b.getStatus().state,
        'offline-active'
    );
});

test('Initial layer command sequence', function () {
    var b = activeBackend();

    assert.deepStrictEqual(
        methods(b),
        [
            'effect',
            'uniform',
            'uniform',
            'uniform',
            'uniform',
            'set'
        ]
    );

    var options = b.getCommands()[0].args[0];

    assert.strictEqual(options.target, 'panel');
    assert.strictEqual(options.w, 1920);
    assert.strictEqual(options.h, 720);
    assert.strictEqual(options.visible, false);
    assert.strictEqual(options.exclusive, false);
    assert.strictEqual(options.contend, false);
});

test('Gauge uniform command values', function () {
    var b = activeBackend();
    var commands = b.getCommands();

    assert.deepStrictEqual(
        commands[1].args,
        ['gauges', 'u_speed', [88]]
    );

    assert.deepStrictEqual(
        commands[2].args,
        ['gauges', 'u_power', [42]]
    );

    assert.deepStrictEqual(
        commands[3].args,
        ['gauges', 'u_fuel', [72]]
    );

    assert.deepStrictEqual(
        commands[4].args,
        ['gauges', 'u_battery', [67]]
    );
});

test('Updates do not recreate layers', function () {
    var b = activeBackend();

    update(b, 3250);

    assert.deepStrictEqual(
        methods(b),
        [
            'uniform',
            'uniform',
            'uniform',
            'uniform'
        ]
    );
});

[
    ['Vehicle warning', {
        warningActive: true
    }],

    ['Unknown warning', {
        warningActive: undefined
    }],

    ['Ignition off', {
        ignitionOn: false
    }],

    ['Vehicle not ready', {
        vehicleReady: false
    }],

    ['Connection lost', {
        connected: false
    }],

    ['Renderer failure', {
        rendererHealthy: false
    }],

    ['Suspended layer', {
        layerState: 'suspended'
    }],

    ['Stale telemetry', {
        telemetryTimestamp: 2250
    }],

    ['Unhealthy telemetry', {
        telemetryHealthy: false
    }],

    ['Native output request', {
        nativeOutputEnabled: true
    }],

    ['Vehicle output request', {
        vehicleOutputAllowed: true
    }],

    ['Non-simulation input', {
        simulationOnly: false
    }]

].forEach(function (entry) {
    test(entry[0] + ' cleanup', function () {
        var b = activeBackend();

        assert.strictEqual(
            update(b, 3250, entry[1]).offlineActive,
            false
        );

        verifyCleanup(b);

        recover(b, 3500);
    });
});

test('Invalid gauge values', function () {
    var b = activeBackend();

    var values = fixture(3250).values;
    values.fuelPercent = 101;

    assert.strictEqual(
        update(b, 3250, {
            values: values
        }).offlineActive,
        false
    );

    verifyCleanup(b);

    recover(b, 3500);
});

test('Evaluation timeout', function () {
    var b = activeBackend();

    assert.strictEqual(
        update(b, 4000).offlineActive,
        false
    );

    verifyCleanup(b);

    recover(b, 4250);
});

test('Disconnect and recovery', function () {
    var b = activeBackend();

    assert.strictEqual(
        verifySafety(b.disconnect()).offlineActive,
        false
    );

    verifyCleanup(b);

    recover(b, 3250);
});

test('Stop requests cleanup', function () {
    var b = activeBackend();

    var status = verifySafety(b.stop());

    assert.strictEqual(status.running, false);
    assert.strictEqual(status.offlineActive, false);

    verifyCleanup(b);
});

test('Quarantine remains latched', function () {
    var b = activeBackend();

    assert.strictEqual(
        verifySafety(b.quarantine()).offlineActive,
        false
    );

    verifyCleanup(b);

    b.stop();
    b.start();

    for (var i = 3250; i <= 7000; i += 250) {
        var status = update(b, i);

        assert.strictEqual(
            status.offlineActive, false
        );

        assert.strictEqual(
            status.quarantined, true
        );
    }
});

test('Command snapshots are isolated', function () {
    var b = activeBackend();

    var commands = b.getCommands();

    commands[0].args[0].visible = true;

    assert.strictEqual(
        b.getCommands()[0].args[0].visible,
        false
    );
});

console.log('======================================');
console.log('ID7-FullMap v0.16.1');
console.log('Native backend tests passed: ' + count);
console.log('Simulation only: YES');
console.log('Native vehicle output enabled: NO');
console.log('Factory fallback verified: NO');
console.log('======================================');
