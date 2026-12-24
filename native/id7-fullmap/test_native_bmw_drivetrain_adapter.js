'use strict';
var assert=require('assert'), mod=require('./native_bmw_drivetrain_adapter'), count=0;
function eq(a,b){assert.strictEqual(a,b);count++;}
var t=100, handlers={}, fixture={simulationOnly:true,watch:function(i,n,h){handlers[i]=h;return Promise.resolve({available:true});}};
var a=mod.createAdapter({fixture:fixture,clock:function(){return t;}});
function send(i,f,p){return handlers[i][f](p);}
function speed(n){return send('de.bmw.infotainment.vehicle.Vehicle2','statusCarSpeed2',{speedVehicleCentreOfGravity:n});}
function rpm(n){return send('de.bmw.infotainment.vehicle.CDS','statusEngineSpeed2',{actualValueRPMEngineCrankshaft:n});}
function gear(n){return send('de.bmw.infrastructure.VehicleInformation','statusGearboxDrive',{statusActualStageDrive:n});}
function condition(n,f){return send('de.bmw.infrastructure.VehicleCondition',f||'VehicleCondition',{statusConditionVehicle:n});}
function empty(){var s=a.snapshot();eq(s.speedMph,null);eq(s.rpm,null);eq(s.gear,null);eq(s.vehicleReady,null);eq(s.complete,false);}
empty();eq(a.canConnectToVehicle(),false);eq(a.canRenderOnVehicle(),false);
a.start().then(function(ok){eq(ok,true);empty();eq(speed(6400),true);eq(rpm(8000),true);eq(gear(4),true);eq(condition(10),true);var s=a.snapshot();eq(s.speedKmh,100);eq(s.speedMph,100/1.609344);eq(s.rpm,2000);eq(s.gear,'D');eq(s.vehicleReady,true);eq(s.complete,true);eq(s.simulationOnly,true);eq(s.vehicleOutputAllowed,false);eq(s.liveTelemetryVerified,false);eq(s.nativeOutputEnabled,false);eq(s.factoryFallbackRequired,true);eq(s.factoryFallbackVerified,false);
    rpm(0);eq(a.snapshot().rpm,0);eq(a.snapshot().vehicleReady,true);rpm(1599);eq(a.snapshot().rpm,0);rpm(1600);eq(a.snapshot().rpm,400);
    ['P','R','N','D'].forEach(function(g){eq(gear(g),true);eq(a.snapshot().gear,g);});
    speed(65535);eq(a.snapshot().speedMph,null);eq(a.snapshot().complete,false);speed(0);eq(a.snapshot().speedMph,0);rpm(65535);eq(a.snapshot().rpm,null);rpm(0);gear('X');eq(a.snapshot().gear,null);gear('P');condition(7);eq(a.snapshot().vehicleReady,false);condition(10,'vehicleConditionNoCrc');eq(a.snapshot().vehicleReady,null);eq(a.snapshot().complete,false);condition(10);eq(a.snapshot().vehicleReady,true);
    t=1099;eq(a.snapshot().complete,true);t=1100;empty();eq(a.snapshot().stale.indexOf('speedKmh')>=0,true);speed(64);eq(a.snapshot().speedKmh,1);eq(a.snapshot().complete,false);a.stop();empty();eq(speed(64),false);return a.start();
}).then(function(ok){eq(ok,true);empty();a.stop();console.log(count+' assertions passed');}).catch(function(e){console.error(e);process.exitCode=1;});
