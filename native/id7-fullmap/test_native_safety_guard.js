'use strict';
// ID7-FullMap v0.16.0 - offline safety regression tests.
var assert = require('assert');
var safety = require('./native_safety_guard');
var count = 0;
function fixture(now) {
    return { connected: true, warningActive: false, ignitionOn: true,
        vehicleReady: true, rendererHealthy: true, targetState: 'shown',
        rendering: 'verified', layerState: 'shown', telemetryHealthy: true,
        telemetryTimestamp: now, simulationOnly: true,
        nativeOutputEnabled: false, vehicleOutputAllowed: false };
}
function evaluate(guard, now, changes) {
    var result = guard.evaluate(Object.assign(fixture(now), changes || {}), now);
    assert.strictEqual(result.simulationOnly, true);
    assert.strictEqual(result.nativeOutputEnabled, false);
    assert.strictEqual(result.vehicleOutputAllowed, false);
    assert.strictEqual(result.factoryFallbackRequired, true);
    assert.strictEqual(result.factoryFallbackVerified, false);
    assert.strictEqual(result.factoryFallbackExecuted, false);
    return result;
}
function ready(guard, start) {
    for (var i = 0; i <= 3000; i += 250) {
        var r = evaluate(guard, start + i);
        assert.strictEqual(r.offlineReady, i === 3000);
        assert.strictEqual(r.state, i === 3000 ? 'offline-ready' : 'recovering');
    }
}
function test(name, fn) { fn(); count++; console.log('PASS: ' + name); }
assert.strictEqual(safety.version, '0.16.0');
assert.strictEqual(safety.canRenderOnVehicle(), false);
assert.strictEqual(safety.getConfiguration().timeoutMs, 1000);
assert.strictEqual(safety.getConfiguration().recoveryMs, 3000);
test('startup and continuous recovery', function () { ready(safety.createGuard(), 0); });
[
    ['disconnect', {connected:false}, 'disconnected'],
    ['warning', {warningActive:true}, 'warning-or-unknown'],
    ['unknown warning', {warningActive:undefined}, 'warning-or-unknown'],
    ['ignition off', {ignitionOn:false}, 'vehicle-not-ready'],
    ['not ready', {vehicleReady:false}, 'vehicle-not-ready'],
    ['renderer failure', {rendererHealthy:false}, 'renderer-not-verified'],
    ['unknown target', {targetState:'unknown'}, 'renderer-not-verified'],
    ['unverified rendering', {rendering:'checking'}, 'renderer-not-verified'],
    ['suspended layer', {layerState:'suspended'}, 'renderer-not-verified'],
    ['stale telemetry', {telemetryTimestamp:2250}, 'telemetry-invalid-or-stale'],
    ['future telemetry', {telemetryTimestamp:3251}, 'telemetry-invalid-or-stale'],
    ['invalid telemetry', {telemetryTimestamp:NaN}, 'telemetry-invalid-or-stale'],
    ['unhealthy telemetry', {telemetryHealthy:false}, 'telemetry-invalid-or-stale'],
    ['live input', {simulationOnly:false}, 'offline-boundary'],
    ['native output request', {nativeOutputEnabled:true}, 'offline-boundary'],
    ['vehicle output request', {vehicleOutputAllowed:true}, 'offline-boundary']
].forEach(function (entry) {
    test(entry[0] + ' and recovery', function () {
        var g = safety.createGuard(); ready(g, 0);
        var r = evaluate(g, 3250, entry[1]);
        assert.strictEqual(r.state, 'fallback-required');
        assert.strictEqual(r.reason, entry[2]);
        assert.strictEqual(r.offlineReady, false);
        ready(g, 3500);
    });
});
test('evaluation gap', function () {
    var g = safety.createGuard(); ready(g, 0);
    assert.strictEqual(evaluate(g, 4000).reason, 'evaluation-gap');
    ready(g, 4250);
});
test('clock rollback and invalid clock', function () {
    var g = safety.createGuard(); ready(g, 0);
    assert.strictEqual(evaluate(g, 2999).reason, 'invalid-clock');
    assert.strictEqual(evaluate(g, NaN).reason, 'invalid-clock');
    ready(g, 3250);
});
test('quarantine remains latched', function () {
    var g = safety.createGuard(); ready(g, 0);
    assert.strictEqual(evaluate(g, 3250, {quarantined:true}).reason, 'quarantined');
    for (var t = 3500; t <= 7500; t += 250) {
        assert.strictEqual(evaluate(g, t, {quarantined:false}).reason, 'quarantined');
    }
});
test('missing input fails closed', function () {
    var r = safety.createGuard().evaluate(null, 0);
    assert.strictEqual(r.offlineReady, false);
    assert.strictEqual(r.vehicleOutputAllowed, false);
});
console.log(count + ' offline safety regression tests passed.');
