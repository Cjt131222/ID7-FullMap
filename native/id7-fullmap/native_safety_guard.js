'use strict';
// ID7-FullMap v0.16.0 - offline safety policy only.
// No socket, timers, vehicle access or rendering side effects.
var VERSION = '0.16.0';
var TIMEOUT = 1000;
var RECOVERY = 3000;
function createGuard() {
    var last = null, healthySince = null, quarantined = false;
    function evaluate(input, now) {
        var reason = null;
        input = input || {};
        if (input.quarantined === true) quarantined = true;
        if (!Number.isFinite(now) || now < 0 || (last !== null && now < last)) {
            reason = 'invalid-clock';
        } else if (last !== null && now - last >= TIMEOUT) {
            reason = 'evaluation-gap';
        }
        if (Number.isFinite(now) && now >= 0) last = now;
        if (quarantined) reason = 'quarantined';
        else if (!reason) {
            if (input.connected !== true) reason = 'disconnected';
            else if (input.warningActive !== false) reason = 'warning-or-unknown';
            else if (input.ignitionOn !== true || input.vehicleReady !== true) reason = 'vehicle-not-ready';
            else if (input.rendererHealthy !== true || input.targetState !== 'shown' || input.rendering !== 'verified' || input.layerState !== 'shown') reason = 'renderer-not-verified';
            else if (input.telemetryHealthy !== true || !Number.isFinite(input.telemetryTimestamp) || input.telemetryTimestamp < 0 || input.telemetryTimestamp > now || now - input.telemetryTimestamp >= TIMEOUT) reason = 'telemetry-invalid-or-stale';
            else if (input.simulationOnly !== true || input.nativeOutputEnabled !== false || input.vehicleOutputAllowed !== false) reason = 'offline-boundary';
        }
        if (reason) healthySince = null;
        else if (healthySince === null) healthySince = now;
        var elapsed = healthySince === null ? 0 : now - healthySince;
        var ready = !reason && elapsed >= RECOVERY;
        return {
            version: VERSION,
            state: reason ? 'fallback-required' : ready ? 'offline-ready' : 'recovering',
            reason: reason || (ready ? null : 'recovery-window'),
            recoveryElapsedMs: elapsed,
            offlineReady: ready,
            simulationOnly: true,
            nativeOutputEnabled: false,
            vehicleOutputAllowed: false,
            factoryFallbackRequired: true,
            factoryFallbackVerified: false,
            factoryFallbackExecuted: false
        };
    }
    return { evaluate: evaluate };
}
module.exports = { version: VERSION, createGuard: createGuard,
    getConfiguration: function () { return { timeoutMs: TIMEOUT, recoveryMs: RECOVERY, simulationOnly: true }; },
    canRenderOnVehicle: function () { return false; } };
