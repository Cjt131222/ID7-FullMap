'use strict';
var assert = require('assert');
var t = 10000, count = 0;
var p = require('./native_bmw_telemetry_pipeline').createPipeline({clock:function(){return t;}});
var V='de.bmw.infotainment.vehicle.Vehicle2', C='de.bmw.infrastructure.VehicleCondition', G='de.bmw.infrastructure.VehicleInformation';
function eq(a,b){assert.strictEqual(a,b);count++;}
function s(){return p.snapshot();}
function speed(n){return p.emit(V,'statusCarSpeed2',{speedVehicleCentreOfGravity:n});}
function gear(){return p.emit(G,'statusGearboxDrive',{statusActualStageDrive:'D'});}
function condition(n,field){return p.emit(C,field || 'VehicleCondition',{statusConditionVehicle:n});}
function safe(){var x=s(); ['liveTelemetryVerified','nativeOutputEnabled','vehicleOutputAllowed','customDisplayAllowed','warningStatusKnown','subscriptionHealthVerified','factoryFallbackVerified','factoryFallbackExecuted'].forEach(function(k){eq(x[k],false);});eq(x.simulationOnly,true);eq(x.factoryFallbackRequired,true);eq(p.canConnectToVehicle(),false);eq(p.canRenderOnVehicle(),false);}
Promise.resolve().then(function(){
 eq(s().state,'stopped');eq(speed(6400),false);eq(p.getWatchPlan().length,6);safe();return p.start();
}).then(function(ok){
 eq(ok,true);eq(s().state,'running');eq(s().basicTelemetryReady,false);eq(speed(6400),true);eq(s().values.speedKmh,100);eq(gear(),true);eq(s().values.gear,'D');eq(condition(10),true);eq(s().basicTelemetryReady,true);safe();
 eq(condition(7,'vehicleConditionNoCrc'),true);eq(s().basicTelemetryReady,false);eq(condition(10,'vehicleConditionNoCrc'),true);eq(s().basicTelemetryReady,true);
 eq(p.setAvailable(V,false),true);eq(s().basicTelemetryReady,false);eq(speed(6400),false);eq(p.setAvailable(V,true),true);eq(s().basicTelemetryReady,false);eq(speed(6400),true);eq(s().basicTelemetryReady,true);
 t+=1000;eq(s().basicTelemetryReady,false);eq(s().values.speedKmh,undefined);eq(s().conditionKnown,false);safe();return p.start();
}).then(function(ok){
 eq(ok,false);p.stop();eq(s().state,'stopped');eq(Object.keys(s().values).length,0);eq(p.failWatch(V,true),true);return p.start();
}).then(function(ok){
 eq(ok,false);eq(s().state,'failed');safe();eq(p.failWatch(V,false),true);var pending=p.start();p.stop();return pending;
}).then(function(ok){
 eq(ok,false);eq(s().state,'stopped');return p.start();
}).then(function(ok){
 eq(ok,true);eq(s().basicTelemetryReady,false);eq(speed(0),true);eq(s().values.speedKmh,0);t--;eq(s().state,'failed');safe();p.stop();console.log('BMW telemetry pipeline: '+count+' assertions passed');
}).catch(function(e){p.stop();console.error(e.stack || e);process.exitCode=1;});
