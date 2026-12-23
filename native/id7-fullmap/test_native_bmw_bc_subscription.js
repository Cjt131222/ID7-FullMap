'use strict';
var assert = require('assert');
var mod = require('./native_bmw_bc_subscription');
var t = 0, count = 0;
function eq(a,b){assert.strictEqual(a,b);count++;}
var a = mod.createAdapter({clock:function(){return t;}});
var iface = 'de.bmw.body.Light', event = 'IndicatorSteeringColumn';
function send(raw,delta){t+=delta;return a.emit(iface,event,{operationColumnStalks:raw});}
async function run(){
 eq(a.getWatchPlan().length,1);eq(a.getWatchPlan()[0].fields.length,2);
 eq(send(64,1),false);var pending=a.start();eq(send(0,1),false);eq(a.setAvailable(true),false);eq(await pending,true);
 eq(a.snapshot().available,true);eq(send(0,1),false);eq(send(64,100),false);eq(send(0,100),true);eq(a.snapshot().mode,1);
 var old=a.fixtureCallback(iface,event);eq(a.setAvailable(false),true);eq(send(64,1000),false);eq(a.setAvailable(true),true);
 eq(send(64,100),false);eq(send(0,100),false);eq(send(64,100),false);eq(send(0,100),true);eq(a.snapshot().mode,2);
 a.stop();eq(old({operationColumnStalks:64}),false);eq(a.snapshot().running,false);eq(await a.start(),true);eq(old({operationColumnStalks:0}),false);
 eq(send(0,100),false);eq(send(64,100),false);eq(send(0,1300),false);eq(a.snapshot().mode,2);
 eq(send(64,100),false);eq(send(0,100),true);eq(a.snapshot().mode,3);
 eq(send(64,-1),false);eq(a.snapshot().running,false);
 eq(a.failWatch(true),true);eq(await a.start(),false);eq(a.snapshot().available,false);eq(a.failWatch(false),true);
 pending=a.start();a.stop();eq(await pending,false);eq(a.snapshot().running,false);
 eq(a.canConnectToVehicle(),false);eq(a.canRenderOnVehicle(),false);eq(a.snapshot().vehicleOutputAllowed,false);eq(a.snapshot().nativeOutputEnabled,false);
 console.log(count+' assertions passed');
}
run().catch(function(e){console.error(e);process.exitCode=1;});
