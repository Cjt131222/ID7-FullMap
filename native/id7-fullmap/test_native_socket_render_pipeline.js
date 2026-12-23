'use strict';
var assert = require('assert');
var mod = require('./native_socket_render_pipeline');
function fixture(t) {
    return { connected: true, quarantined: false, warningActive: false,
        ignitionOn: true, vehicleReady: true, rendererHealthy: true,
        targetState: 'shown', rendering: 'verified', layerState: 'shown',
        telemetryHealthy: true, telemetryTimestamp: t, simulationOnly: true,
        nativeOutputEnabled: false, vehicleOutputAllowed: false,
        values: { speedKmh: 88, powerPercent: 42, fuelPercent: 72, batteryPercent: 67 },
        shaderPreferences: { theme: 0, bcMode: 0, accent: [0.2, 0.5, 1] } };
}

var count=0;
async function main(){
 var now=0, p=mod.createPipeline({clock:function(){return now;}});
 async function update(t,changes){now=t;var s=await p.update(Object.assign(fixture(t),changes||{}));assert.strictEqual(s.simulationOnly,true);assert.strictEqual(s.vehicleOutputAllowed,false);assert.strictEqual(s.nativeOutputEnabled,false);assert.strictEqual(s.factoryFallbackVerified,false);assert.strictEqual(p.snapshot().layers.length,s.offlineActive?1:0);return s;}
 async function recover(t){var s;for(var i=0;i<=3000;i+=250){s=await update(t+i);assert.strictEqual(s.offlineActive,i===3000);}return s;}
 function pass(name){count++;console.log('PASS '+name);}
 try {
 assert.strictEqual(p.canRenderOnVehicle(),false);assert.strictEqual(p.canConnectToVehicle(),false);await p.start();var s=await recover(0);var ref=s.client.layer.ref;pass('Startup recovery');
 for(var t=0;t<5;t++)for(var m=0;m<6;m++){s=await update(now+250,{shaderPreferences:{theme:t,bcMode:m,accent:[0.2,0.5,1]}});assert.strictEqual(s.offlineActive,true);assert.strictEqual(s.client.layer.ref,ref);var u=p.snapshot().layers[0].uniforms;assert.deepStrictEqual(u.u_theme,[t]);assert.deepStrictEqual(u.u_bcMode,[m]);assert.deepStrictEqual(u.u_speed,[88/1.609344]);pass('Theme '+t+' BC '+m);}
 var faults=[{warningActive:true},{rendererHealthy:false},{telemetryTimestamp:0},{vehicleOutputAllowed:true},{shaderPreferences:null}];
 for(var j=0;j<faults.length;j++){s=await update(now+250,faults[j]);assert.strictEqual(s.offlineActive,false);s=await recover(now+250);assert.notStrictEqual(s.client.layer.ref,ref);ref=s.client.layer.ref;pass('Fault cleanup and recovery '+j);}
 s=await update(now+250,{connected:false});assert.strictEqual(s.terminal,true);assert.strictEqual(s.connected,false);assert.strictEqual((await p.update(fixture(now))).offlineActive,false);await p.start().then(function(){throw Error('unexpected restart');},function(e){assert.strictEqual(e.message,'pipeline is single-use');});pass('Disconnect and restart rejection');
 }finally{await p.stop();}
 now=0;p=mod.createPipeline({clock:function(){return now;}});try{await p.start();await recover(0);s=await update(3250,{quarantined:true});assert.strictEqual(s.quarantined,true);assert.strictEqual(s.terminal,true);pass('Quarantine cleanup');}finally{await p.stop();}
 console.log(count+' tests passed');
}
main().catch(function(e){console.error(e.stack);process.exitCode=1;});
