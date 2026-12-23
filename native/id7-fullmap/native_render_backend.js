'use strict';

// ID7-FullMap v0.16.1
// Offline native backend command planning.
// No socket access or vehicle output.

var VERSION = '0.16.1';
var safety = require('./native_safety_guard');

function createBackend(options) {
    options = options || {};

    var clock = options.clock || Date.now;
    var guard = safety.createGuard();
    var running = false;
    var quarantined = false;
    var commands = [];
    var active = false;
    var lastReason = 'not-started';

    function cleanup(reason) {
        commands = [];

        if (active) {
            commands.push({
                method: 'set',
                args: ['gauges', { visible: false }]
            });

            commands.push({
                method: 'unhost',
                args: ['map']
            });

            commands.push({
                method: 'drop',
                args: ['gauges']
            });
        }

        active = false;
        lastReason = reason;
    }

    function start() {
        if (!running) {
            guard = safety.createGuard();
            running = true;
            commands = [];
            lastReason = 'awaiting-recovery';
        }

        return getStatus();
    }

    function stop() {
        cleanup('stopped');
        running = false;
        return getStatus();
    }

    function disconnect() {
        cleanup('disconnected');
        guard = safety.createGuard();
        return getStatus();
    }

    function quarantine() {
        quarantined = true;
        cleanup('quarantined');
        return getStatus();
    }

    function validNumber(value, min, max) {
        return typeof value === 'number' &&
            isFinite(value) &&
            value >= min &&
            value <= max;
    }

    function update(input) {
        input = input || {};
        commands = [];

        if (input.quarantined === true) {
            quarantined = true;
        }

        var result = guard.evaluate(
            Object.assign({}, input, {
                connected: running &&
                    input.connected === true,
                quarantined: quarantined
            }),
            clock()
        );

        if (!running || !result.offlineReady) {
            cleanup(result.reason || 'not-running');
            return getStatus();
        }

        var values = input.values || {};

        if (!validNumber(values.speedKmh, 0, 350) ||
            !validNumber(values.powerPercent, 0, 100) ||
            !validNumber(values.fuelPercent, 0, 100) ||
            !validNumber(values.batteryPercent, 0, 100)) {

            cleanup('invalid-gauge-values');
            guard = safety.createGuard();
            return getStatus();
        }

        if (!active) {
            commands.push({
                method: 'effect',
                ref: 'gauges',
                args: [{
                    target: 'panel',
                    klass: 'overlay',
                    x: 0,
                    y: 0,
                    w: 1920,
                    h: 720,
                    visible: false,
                    exclusive: false,
                    contend: false
                }]
            });
        }

        [
            ['u_speed', values.speedKmh],
            ['u_power', values.powerPercent],
            ['u_fuel', values.fuelPercent],
            ['u_battery', values.batteryPercent]
        ].forEach(function (entry) {
            commands.push({
                method: 'uniform',
                args: [
                    'gauges',
                    entry[0],
                    [entry[1]]
                ]
            });
        });

        if (!active) {
            commands.push({
                method: 'set',
                args: ['gauges', {
                    visible: true
                }]
            });
        }

        active = true;
        lastReason = null;

        return getStatus();
    }

    function getCommands() {
        return JSON.parse(
            JSON.stringify(commands)
        );
    }

    function getStatus() {
        return {
            version: VERSION,
            running: running,
            state: active ?
                'offline-active' :
                'offline-fallback',
            reason: lastReason,
            quarantined: quarantined,
            commandCount: commands.length,
            offlineActive: active,
            simulationOnly: true,
            nativeOutputEnabled: false,
            vehicleOutputAllowed: false,
            factoryFallbackRequired: true,
            factoryFallbackVerified: false,
            factoryFallbackExecuted: false
        };
    }

    return {
        start: start,
        stop: stop,
        disconnect: disconnect,
        quarantine: quarantine,
        update: update,
        getCommands: getCommands,
        getStatus: getStatus,

        canConnectToVehicle: function () {
            return false;
        },

        canRenderOnVehicle: function () {
            return false;
        }
    };
}

module.exports = {
    version: VERSION,
    createBackend: createBackend,

    canConnectToVehicle: function () {
        return false;
    },

    canRenderOnVehicle: function () {
        return false;
    }
};
