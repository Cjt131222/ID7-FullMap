'use strict';
// v0.16.1 - offline coordination only; no socket or vehicle access.
var backendModule = require('./native_render_backend');
var bridgeModule = require('./native_client_bridge');
var VERSION = '0.16.1';
function disabled() { return false; }
function createPipeline(options) {
    options = options || {};
    var backend = backendModule.createBackend({clock: options.clock || Date.now});
    var bridge = bridgeModule.createBridge();
    var running = false, connected = false, quarantined = false;
    var reason = 'not-started';
    function status() {
        var b = backend.getStatus(), c = bridge.getStatus();
        var active = running && connected && !quarantined && b.offlineActive && !!c.layer;
        return {version: VERSION, running: running, connected: connected,
            quarantined: quarantined, offlineActive: active,
            state: active ? 'offline-active' : 'offline-fallback', reason: reason,
            backend: b, client: c, simulationOnly: true,
            nativeOutputEnabled: false, vehicleOutputAllowed: false,
            factoryFallbackRequired: true, factoryFallbackVerified: false,
            factoryFallbackExecuted: false};
    }
    function disconnect() {
        bridge.disconnect(); backend.disconnect(); connected = false;
        reason = 'disconnected'; return status();
    }
    function connect() {
        if (running && !quarantined && !connected) {
            backend.disconnect(); bridge.connect(); connected = true;
            reason = 'awaiting-recovery';
        }
        return status();
    }
    function start() {
        if (!running && !quarantined) {
            backend.start(); running = true; connect();
        }
        return status();
    }
    function stop() {
        bridge.disconnect(); backend.stop(); running = false; connected = false;
        reason = 'stopped'; return status();
    }
    function quarantine() {
        quarantined = true; connected = false;
        bridge.quarantine(); backend.quarantine(); reason = 'quarantined';
        return status();
    }
    function update(input) {
        try {
            input = input || {};
            if (input.quarantined === true) return quarantine();
            if (!running || quarantined) return status();
            if (input.connected !== true) return disconnect();
            if (!connected) return status(); // Explicit reconnect required.
            var plan = backend.update(input);
            var result = bridge.apply(plan, backend.getCommands());
            reason = plan.reason;
            if (plan.offlineActive && !result.layer) {
                disconnect(); reason = 'client-rejected-plan';
            }
            return status();
        } catch (e) {
            disconnect(); reason = 'pipeline-error'; return status();
        }
    }
    return {start: start, stop: stop, connect: connect, disconnect: disconnect,
        quarantine: quarantine, update: update, getStatus: status,
        canConnectToVehicle: disabled, canRenderOnVehicle: disabled};
}
module.exports = {version: VERSION, createPipeline: createPipeline,
    canConnectToVehicle: disabled, canRenderOnVehicle: disabled};
