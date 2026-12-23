'use strict';
var assert = require('assert');
var t=10000, count=0;
var b=require('./native_bmw_display_bridge').createBridge({clock:function(){return t;}});
var V='de.bmw.infotainment.vehicle.Vehicle2', C='de.bmw.infrastructure.VehicleCondition', G='de.bmw.infrastructure.VehicleInformation', E='de.bmw.infotainment.vehicle.CDS', A='de.bmw.infotainment.vehicle.CDS2', T='de.bmw.infotainment.drivingexcitement.FES';
function eq(a,c){assert.strictEqual(a,c);count++;}
function s(){return b.snapshot();}
function emit(i,f,p){eq(b.emit(i,f,p),true);}
function speed(n){emit(V,'statusCarSpeed2',{speedVehicleCentreOfGravity:n});}
function condition(n,f){emit(C,f||'VehicleCondition',{statusConditionVehicle:n});}
function missing(k){var x=s()[k];eq(x.valid,false);eq(x.value,null);eq(x.text,'--');}
function reading(k,text,unit){var x=s()[k];eq(x.valid,true);eq(x.text,text);eq(x.unit,unit);}
function safe(){var x=s();['liveTelemetryVerified','nativeOutputEnabled','vehicleOutputAllowed','customDisplayAllowed','warningStatusKnown','subscriptionHealthVerified','factoryFallbackVerified','factoryFallbackExecuted'].forEach(function(k){eq(x[k],false);});eq(x.simulationOnly,true);eq(x.factoryFallbackRequired,true);eq(x.warningActive,null);eq(b.canConnectToVehicle(),false);eq(b.canRenderOnVehicle(),false);}
Promise.resolve().then(function(){
 eq(s().state,'stopped');eq(s().mode,'offline-bmw-display-model');missing('speed');missing('gear');eq(s().ignitionOn,null);safe();eq(b.getWatchPlan().length,6);return b.start();
}).then(function(ok){
 eq(ok,true);eq(s().state,'running');eq(s().basicTelemetryReady,false);speed(6400);reading('speed','62','mph');eq(s().speed.value,100/1.609344);
 ['P','R','N','D'].forEach(function(g){emit(G,'statusGearboxDrive',{statusActualStageDrive:g});reading('gear',g,'');});
 condition(10);eq(s().vehicleReady,true);eq(s().ignitionOn,true);eq(s().basicTelemetryReady,true);
 emit(E,'statusEngineSpeed2',{actualValueRPMEngineCrankshaft:8000});reading('rpm','2000','rpm');
 emit(E,'statusEngineTemperature',{temperatureEngineDrive:148,temperatureEngineOilDrive:138});reading('coolant','212','F');reading('oil','194','F');
 emit(T,'statusActualValueTorque2',{actualValueTorqueCrankshaft:2447});reading('torque','200','Nm');
 emit(A,'statusLongitudinalAccelerationMassCenter',{longitudinalAccelerationCentreOfGravity:35000});reading('longitudinalG','0.51','g');
 emit(A,'statusLateralAccelerationMassCenter',{lateralAccelerationCentreOfGravity:30000});reading('lateralG','-0.51','g');
 ['fuel','battery','fuelRange','electricRange','power','regeneration','electricPower','driveMode'].forEach(missing);safe();
 condition(7,'vehicleConditionNoCrc');eq(s().conditionKnown,false);eq(s().vehicleReady,null);eq(s().basicTelemetryReady,false);condition(10,'vehicleConditionNoCrc');eq(s().basicTelemetryReady,true);
 eq(b.emit(V,'statusCarSpeed2',{speedVehicleCentreOfGravity:65535}),false);missing('speed');eq(s().basicTelemetryReady,false);speed(0);reading('speed','0','mph');
 eq(b.setAvailable(V,false),true);missing('speed');eq(b.setAvailable(V,true),true);missing('speed');speed(6400);eq(s().basicTelemetryReady,true);
 t+=1000;['speed','gear','rpm','coolant','oil','torque','longitudinalG','lateralG'].forEach(missing);eq(s().conditionKnown,false);eq(s().basicTelemetryReady,false);safe();b.stop();eq(s().state,'stopped');missing('speed');eq(b.failWatch(V,true),true);return b.start();
}).then(function(ok){eq(ok,false);eq(s().state,'failed');safe();eq(b.failWatch(V,false),true);return b.start();}).then(function(ok){eq(ok,true);speed(6400);t--;eq(s().state,'failed');missing('speed');safe();b.stop();console.log('BMW display bridge: '+count+' assertions passed');}).catch(function(e){b.stop();console.error(e.stack||e);process.exitCode=1;});
