'use strict';
var assert = require('assert');
var mod = require('./native_render_pipeline');
var count = 0;
function test(name, fn) { fn(); count++; console.log('PASS: '+name); }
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
    var now=0, p=mod.createPipeline({clock:function(){return now;}});
    function update(t, changes) {
        now=t;
        var s=p.update(Object.assign(fixture(t),changes||{}));
        assert.strictEqual(s.simulationOnly,true);
        assert.strictEqual(s.nativeOutputEnabled,false);
        assert.strictEqual(s.vehicleOutputAllowed,false);
        assert.strictEqual(s.factoryFallbackVerified,false);
        assert.strictEqual(s.factoryFallbackExecuted,false);
        if (!s.offlineActive) assert.strictEqual(s.client.layer,null);
        return s;
    }
    function recover(t, changes) {
        var s;
        for(var i=0;i<=3000;i+=250){s=update(t+i,changes);assert.strictEqual(s.offlineActive,i===3000);}
        return s;
    }
    p.start();
    return {p:p,update:update,recover:recover};
}
test('Vehicle access disabled',function(){var x=setup();[mod,x.p].forEach(function(m){assert.strictEqual(m.canConnectToVehicle(),false);assert.strictEqual(m.canRenderOnVehicle(),false);});});
test('Startup recovery and stable reference',function(){var x=setup(),s=x.recover(0),ref=s.client.layer.ref;assert.strictEqual(x.update(3250).client.layer.ref,ref);assert.strictEqual(s.client.layer.uniforms.u_speed,88/1.609344);});
for(var theme=0;theme<5;theme++) for(var bc=0;bc<6;bc++) {
    test('Theme '+theme+' BC '+bc,function(){var x=setup(),s=x.recover(0,{shaderPreferences:{theme:theme,bcMode:bc,accent:[1,0,0.5]}});assert.strictEqual(s.client.layer.uniforms.u_theme,theme);assert.strictEqual(s.client.layer.uniforms.u_bcMode,bc);});
}
[['Warning',{warningActive:true}],['Renderer failure',{rendererHealthy:false}],['Stale telemetry',{telemetryTimestamp:2250}],['Unsafe output',{vehicleOutputAllowed:true}],['Invalid preferences',{shaderPreferences:null}]].forEach(function(e){test(e[0]+' cleanup and recovery',function(){var x=setup(),ref=x.recover(0).client.layer.ref;assert.strictEqual(x.update(3250,e[1]).offlineActive,false);assert.notStrictEqual(x.recover(3500).client.layer.ref,ref);});});
test('Explicit reconnect required',function(){var x=setup(),ref=x.recover(0).client.layer.ref;assert.strictEqual(x.update(3250,{connected:false}).connected,false);assert.strictEqual(x.update(3500).offlineActive,false);x.p.connect();assert.notStrictEqual(x.recover(3750).client.layer.ref,ref);});
test('Quarantine latched',function(){var x=setup();x.recover(0);x.update(3250,{quarantined:true});x.p.stop();x.p.start();x.p.connect();assert.strictEqual(x.update(3500).quarantined,true);assert.strictEqual(x.p.getStatus().offlineActive,false);});
test('Stop clears layer',function(){var x=setup();x.recover(0);var s=x.p.stop();assert.strictEqual(s.running,false);assert.strictEqual(s.client.layer,null);assert.strictEqual(x.update(3250).offlineActive,false);});
console.log('Native pipeline tests passed: '+count);
