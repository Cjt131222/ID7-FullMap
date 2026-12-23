'use strict';
// ID7-FullMap v0.16.1: offline backend regression tests.
var assert = require('assert');
var backend = require('./native_render_backend');
var count = 0;
function test(name, fn) { fn(); count++; console.log('PASS: ' + name); }
function fixture(t) {
    return { connected: true, quarantined: false, warningActive: false,
        ignitionOn: true, vehicleReady: true, rendererHealthy: true,
        targetState: 'shown', rendering: 'verified', layerState: 'shown',
        telemetryHealthy: true, telemetryTimestamp: t, simulationOnly: true,
        nativeOutputEnabled: false, vehicleOutputAllowed: false,
        values: { speedKmh: 88, powerPercent: 42, fuelPercent: 72, batteryPercent: 67 },
        shaderPreferences: { theme: 0, bcMode: 0, accent: [0.2, 0.5, 1] } };
}
function setup() {
    var now = 0;
    var b = backend.createBackend({clock: function () { return now; }});
    function update(t, changes) {
        now = t;
        var s = b.update(Object.assign(fixture(t), changes || {}));
        assert.strictEqual(s.simulationOnly, true);
        assert.strictEqual(s.nativeOutputEnabled, false);
        assert.strictEqual(s.vehicleOutputAllowed, false);
        assert.strictEqual(s.factoryFallbackRequired, true);
        assert.strictEqual(s.factoryFallbackVerified, false);
        assert.strictEqual(s.factoryFallbackExecuted, false);
        return s;
    }
    function recover(t, changes) {
        for (var i = 0; i <= 3000; i += 250) {
            assert.strictEqual(update(t + i, changes).offlineActive, i === 3000);
        }
    }
    b.start();
    return { b: b, update: update, recover: recover };
}
function active() { var x = setup(); x.recover(0); return x; }
function methods(b) { return b.getCommands().map(function(c) { return c.method; }); }
function cleanup(b) {
    assert.deepStrictEqual(methods(b), ['set','unhost','drop']);
    assert.deepStrictEqual(b.getCommands()[0].args, ['gauges', {visible:false}]);
}
function uniforms(b) {
    var u = {};
    b.getCommands().filter(function(c) { return c.method === 'uniform'; }).forEach(function(c) { u[c.args[1]] = c.args[2]; });
    return u;
}
assert.strictEqual(backend.version, '0.16.1');
test('Vehicle access disabled', function() {
    var x = setup();
    [backend, x.b].forEach(function(b) { assert.strictEqual(b.canConnectToVehicle(), false); assert.strictEqual(b.canRenderOnVehicle(), false); });
});
test('Startup and continuous recovery', function() { var x = setup(); assert.strictEqual(x.b.getStatus().offlineActive,false); x.recover(0); });
test('Initial layer and uniform sequence', function() {
    var x = active(), c = x.b.getCommands();
    assert.deepStrictEqual(methods(x.b), ['effect','uniform','uniform','uniform','uniform','uniform','uniform','set']);
    assert.deepStrictEqual(c[0].args[0], {target:'panel',klass:'overlay',x:0,y:0,w:1920,h:720,visible:false,exclusive:false,contend:false});
    assert.deepStrictEqual(c[7].args, ['gauges',{visible:true}]);
    assert.deepStrictEqual(uniforms(x.b), {u_resolution:[1920,720],u_speed:[88/1.609344],u_power:[42],u_theme:[0],u_bcMode:[0],u_accent:[0.2,0.5,1]});
});
test('Updates do not recreate layers', function() { var x = active(); x.update(3250); assert.deepStrictEqual(methods(x.b), Array(6).fill('uniform')); });
for (var theme=0; theme<5; theme++) for (var bc=0; bc<6; bc++) {
    test('Theme '+theme+' BC '+bc, function() {
        var x=setup(); x.recover(0,{shaderPreferences:{theme:theme,bcMode:bc,accent:[1,0,0.5]}});
        var u=uniforms(x.b); assert.deepStrictEqual(u.u_theme,[theme]); assert.deepStrictEqual(u.u_bcMode,[bc]); assert.deepStrictEqual(u.u_accent,[1,0,0.5]);
    });
}
[
 ['Warning',{warningActive:true}], ['Unknown warning',{warningActive:undefined}],
 ['Ignition off',{ignitionOn:false}], ['Not ready',{vehicleReady:false}],
 ['Connection lost',{connected:false}], ['Renderer failure',{rendererHealthy:false}],
 ['Suspended layer',{layerState:'suspended'}], ['Stale telemetry',{telemetryTimestamp:2250}],
 ['Unhealthy telemetry',{telemetryHealthy:false}], ['Native output',{nativeOutputEnabled:true}],
 ['Vehicle output',{vehicleOutputAllowed:true}], ['Non-simulation',{simulationOnly:false}],
 ['Missing preferences',{shaderPreferences:undefined}], ['Invalid theme',{shaderPreferences:{theme:5,bcMode:0,accent:[1,1,1]}}],
 ['Invalid BC',{shaderPreferences:{theme:0,bcMode:6,accent:[1,1,1]}}], ['Invalid accent',{shaderPreferences:{theme:0,bcMode:0,accent:[1,2,1]}}],
 ['Invalid fuel',{values:{speedKmh:88,powerPercent:42,fuelPercent:101,batteryPercent:67}}],
 ['Invalid battery',{values:{speedKmh:88,powerPercent:42,fuelPercent:72,batteryPercent:-1}}],
 ['Invalid power',{values:{speedKmh:88,powerPercent:101,fuelPercent:72,batteryPercent:67}}],
 ['Speed above shader range',{values:{speedKmh:300,powerPercent:42,fuelPercent:72,batteryPercent:67}}]
].forEach(function(e) { test(e[0]+' fallback and recovery',function(){var x=active(); assert.strictEqual(x.update(3250,e[1]).offlineActive,false); cleanup(x.b); x.recover(3500);}); });
test('Cleanup persists across inactive evaluations',function(){var x=active(); x.update(3250,{warningActive:true}); x.update(3500,{warningActive:true}); cleanup(x.b);});
test('Evaluation timeout',function(){var x=active(); assert.strictEqual(x.update(4000).offlineActive,false); cleanup(x.b); x.recover(4250);});
test('Disconnect and recovery',function(){var x=active(); x.b.disconnect(); cleanup(x.b); x.recover(3250);});
test('Stop cleanup',function(){var x=active(); var s=x.b.stop(); assert.strictEqual(s.running,false); assert.strictEqual(s.offlineActive,false); cleanup(x.b);});
test('Quarantine remains latched',function(){var x=active(); x.b.quarantine(); cleanup(x.b); x.b.stop(); x.b.start(); for(var t=3250;t<=7000;t+=250){var s=x.update(t); assert.strictEqual(s.offlineActive,false); assert.strictEqual(s.quarantined,true);}});
test('Command snapshots isolated',function(){var x=active(); var c=x.b.getCommands(); c[0].args[0].visible=true; c[1].args[2][0]=0; assert.strictEqual(x.b.getCommands()[0].args[0].visible,false); assert.deepStrictEqual(uniforms(x.b).u_resolution,[1920,720]);});
console.log('Native backend tests passed: '+count);
console.log('Simulation only: YES; vehicle output enabled: NO');
