'use strict';
// ID7-FullMap v0.16.0 - offline session regression tests.
var assert = require('assert');
var adapter = require('./native_render_adapter');
var session = require('./native_render_session');
var now = 0;
function create() {
    now = 0;
    return session.createSession({clock: function () { return now; }});
}
function check(r) {
    assert.strictEqual(r.simulationOnly, true);
    assert.strictEqual(r.nativeOutputEnabled, false);
    assert.strictEqual(r.vehicleOutputAllowed, false);
    assert.strictEqual(r.factoryFallbackRequired, true);
    assert.strictEqual(r.factoryFallbackVerified, false);
    assert.strictEqual(r.factoryFallbackExecuted, false);
    return r;
}
function evaluate(s, t, changes) {
    now = t;
    return check(s.evaluate(Object.assign({connected:true,
        warningActive:false, ignitionOn:true, vehicleReady:true,
        rendererHealthy:true, targetState:'shown', rendering:'verified',
        layerState:'shown', telemetryHealthy:true, telemetryTimestamp:t,
        simulationOnly:true, nativeOutputEnabled:false,
        vehicleOutputAllowed:false}, changes || {})));
}
function ready(s, start) {
    for (var i = 0; i <= 3000; i += 250) {
        assert.strictEqual(evaluate(s, start+i).offlineReady, i === 3000);
    }
}
function connected() {
    var s = create();
    check(s.start());
    assert.strictEqual(s.acceptHello(adapter.createTestHello()).accepted,true);
    return s;
}
var s = create();
assert.strictEqual(s.acceptHello(adapter.createTestHello()).accepted,false);
assert.strictEqual(check(s.start()).offlineReady,false);
assert.strictEqual(s.acceptHello(null).accepted,false);
assert.strictEqual(evaluate(s,0).offlineReady,false);
console.log('PASS: startup and handshake rejection');
s = connected(); ready(s,0);
console.log('PASS: continuous recovery');
[
    {connected:false}, {warningActive:true}, {ignitionOn:false},
    {vehicleReady:false}, {rendererHealthy:false}, {telemetryTimestamp:2250},
    {telemetryHealthy:false}, {simulationOnly:false},
    {nativeOutputEnabled:true}, {vehicleOutputAllowed:true}
].forEach(function (fault) {
    var x = connected(); ready(x,0);
    assert.strictEqual(evaluate(x,3250,fault).offlineReady,false);
    ready(x,3500);
});
console.log('PASS: fault rejection and recovery');
s = connected(); ready(s,0);
assert.strictEqual(evaluate(s,4000).offlineReady,false);
ready(s,4250);
console.log('PASS: evaluation timeout');
s = connected(); ready(s,0);
assert.strictEqual(check(s.disconnect()).offlineReady,false);
assert.strictEqual(evaluate(s,3250).offlineReady,false);
assert.strictEqual(s.acceptHello(adapter.createTestHello()).accepted,true);
ready(s,3500);
assert.strictEqual(check(s.stop()).running,false);
assert.strictEqual(evaluate(s,6750).offlineReady,false);
console.log('PASS: disconnect, reconnect and stop');
s = connected(); ready(s,0);
assert.strictEqual(evaluate(s,3250,{quarantined:true}).offlineReady,false);
check(s.stop()); check(s.start());
assert.strictEqual(s.acceptHello(adapter.createTestHello()).accepted,false);
assert.strictEqual(evaluate(s,3500).offlineReady,false);
assert.strictEqual(s.canConnectToVehicle(),false);
assert.strictEqual(s.canRenderOnVehicle(),false);
assert.strictEqual(session.canRenderOnVehicle(),false);
console.log('PASS: quarantine and offline boundary');
console.log('Native render session offline regression tests passed.');
