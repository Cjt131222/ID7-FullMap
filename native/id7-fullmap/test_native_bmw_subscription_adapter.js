'use strict';
// v0.16.2: offline subscription regression tests.
var assert = require('assert');
var moduleUnderTest = require('./native_bmw_subscription_adapter');
var t = 10000, count = 0;
var a = moduleUnderTest.createAdapter({clock:function(){return t;}});
var V = 'de.bmw.infotainment.vehicle.Vehicle2';
var C = 'de.bmw.infrastructure.VehicleCondition';
var F = 'statusCarSpeed2';
function eq(x,y){assert.strictEqual(x,y);count++;}
function speed(raw){return a.emit(V,F,{speedVehicleCentreOfGravity:raw});}
function cond(field,n){return a.emit(C,field,{statusConditionVehicle:n});}
function snap(){return a.snapshot();}
Promise.resolve().then(function(){
    eq(snap().running,false);
    eq(a.getWatchPlan().length,6);
    eq(speed(6400),false);
    eq(a.canConnectToVehicle(),false);
    eq(a.canRenderOnVehicle(),false);
    return a.start();
}).then(function(ok){
    eq(ok,true);
    eq(snap().running,true);
    eq(speed(6400),true);
    eq(snap().values.speedKmh,100);
    eq(snap().timestamps.speedKmh,t);
    eq(speed(65535),false);
    eq(snap().values.speedKmh,undefined);
    eq(speed(0),true);
    eq(snap().values.speedKmh,0);
    t+=1000;
    eq(snap().values.speedKmh,undefined);
    eq(cond('VehicleCondition',10),true);
    eq(snap().vehicleReady,true);
    eq(cond('vehicleConditionNoCrc',7),true);
    eq(snap().vehicleReady,false);
    eq(cond('vehicleConditionNoCrc',10),true);
    eq(snap().vehicleReady,true);
    eq(cond('VehicleCondition',15),false);
    eq(snap().conditionKnown,false);
    eq(cond('VehicleCondition',10),true);
    eq(snap().vehicleReady,true);
    eq(a.setAvailable(C,false),true);
    eq(snap().vehicleReady,false);
    eq(cond('VehicleCondition',10),false);
    eq(a.setAvailable(C,true),true);
    eq(cond('VehicleCondition',10),true);
    eq(snap().vehicleReady,true);
    eq(a.emit(V,'unknown',{}),false);
    eq(a.failWatch(V,true),false);
    eq(snap().warningStatusKnown,false);
    eq(snap().vehicleOutputAllowed,false);
    eq(snap().nativeOutputEnabled,false);
    eq(snap().simulationOnly,true);
    return a.start().then(function(){throw new Error('Duplicate start accepted');},function(e){eq(e.message,'Already started');});
}).then(function(){
    var old = a.fixtureCallback(V,F);
    eq(typeof old,'function');
    a.stop();
    eq(snap().running,false);
    eq(old({speedVehicleCentreOfGravity:6400}),false);
    eq(Object.keys(snap().values).length,0);
    return a.start().then(function(ok){
        eq(ok,true);
        eq(old({speedVehicleCentreOfGravity:6400}),false);
        eq(snap().values.speedKmh,undefined);
        eq(speed(6400),true);
        a.stop();
    });
}).then(function(){
    eq(a.failWatch('unknown',true),false);
    eq(a.failWatch(V,true),true);
    return a.start();
}).then(function(ok){
    eq(ok,false);
    eq(snap().running,false);
    eq(speed(6400),false);
    eq(a.failWatch(V,false),true);
    var pending = a.start();
    a.stop();
    return pending;
}).then(function(ok){
    eq(ok,false);
    eq(snap().running,false);
    return a.start();
}).then(function(ok){
    eq(ok,true);
    eq(speed(6400),true);
    t--;
    eq(speed(6400),false);
    t++;
    eq(snap().running,false);
    eq(snap().vehicleOutputAllowed,false);
    a.stop();
    console.log('BMW subscription adapter: '+count+' assertions passed');
}).catch(function(e){a.stop();console.error(e.stack || e);process.exitCode=1;});
