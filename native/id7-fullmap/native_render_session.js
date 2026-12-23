'use strict';
// ID7-FullMap v0.16.0 - offline session integration only.
var adapter = require('./native_render_adapter');
var safety = require('./native_safety_guard');
var VERSION = '0.16.0';
function createSession(options) {
    options = options || {};
    var clock = options.clock || function () { return Date.now(); };
    var guard = safety.createGuard();
    var running = false, compatible = false, quarantined = false;
    var last = null;
    function evaluate(input) {
        input = input || {};
        var now = clock();
        var result = guard.evaluate({
            connected: running && compatible && input.connected === true,
            quarantined: quarantined || input.quarantined === true,
            warningActive: input.warningActive,
            ignitionOn: input.ignitionOn,
            vehicleReady: input.vehicleReady,
            rendererHealthy: input.rendererHealthy,
            targetState: input.targetState,
            rendering: input.rendering,
            layerState: input.layerState,
            telemetryHealthy: input.telemetryHealthy,
            telemetryTimestamp: input.telemetryTimestamp,
            simulationOnly: input.simulationOnly,
            nativeOutputEnabled: input.nativeOutputEnabled,
            vehicleOutputAllowed: input.vehicleOutputAllowed
        }, now);
        if (input.quarantined === true) quarantined = true;
        last = {
            version: VERSION,
            timestamp: now,
            running: running,
            compatibleFixture: compatible,
            quarantined: quarantined,
            state: result.state,
            reason: result.reason,
            recoveryElapsedMs: result.recoveryElapsedMs,
            offlineReady: result.offlineReady,
            simulationOnly: true,
            nativeOutputEnabled: false,
            vehicleOutputAllowed: false,
            factoryFallbackRequired: true,
            factoryFallbackVerified: false,
            factoryFallbackExecuted: false
        };
        return Object.assign({}, last);
    }
    function start() {
        if (!running) {
            guard = safety.createGuard();
            running = true;
            compatible = false;
        }
        return evaluate();
    }
    function acceptHello(event) {
        var validation = adapter.validateHello(event);
        compatible = running && validation.compatibleFixture && !quarantined;
        // A new handshake always invalidates previous recovery evidence.
        guard = safety.createGuard();
        evaluate();
        return { accepted: compatible, reasons: validation.reasons.slice(),
            simulationOnly: true, vehicleOutputAllowed: false };
    }
    function disconnect() {
        compatible = false;
        return evaluate();
    }
    function stop() {
        running = false;
        return disconnect();
    }
    return {
        start: start, stop: stop, acceptHello: acceptHello,
        disconnect: disconnect, evaluate: evaluate,
        getStatus: function () { return evaluate(); },
        canConnectToVehicle: function () { return false; },
        canRenderOnVehicle: function () { return false; }
    };
}
module.exports = { version: VERSION, createSession: createSession,
    canConnectToVehicle: function () { return false; },
    canRenderOnVehicle: function () { return false; } };
