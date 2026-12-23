'use strict';
var assert = require('assert');
var m = require('./native_bmw_signal_mapping');
var count = 0;
function eq(a,b) { assert.deepStrictEqual(a,b); count++; }
function decode(i,f,v) { return m.decode(i,f,v); }
var cds='de.bmw.infotainment.vehicle.CDS';
var cds2=cds+'2';
var veh='de.bmw.infotainment.vehicle.Vehicle2';
var cond='de.bmw.infrastructure.VehicleCondition';
var gear='de.bmw.infrastructure.VehicleInformation';
var fes='de.bmw.infotainment.drivingexcitement.FES';
var states={PARKEN_BN_NIO:1,PARKEN_BN_IO:2,STANDFUNKTIONEN_KUNDE_NICHT_IM_FZG:3,WOHNEN:5,PRUEFEN_ANALYSE_DIAGNOSE:7,FAHRBEREITSCHAFT_HERSTELLEN:8,FAHREN:10,FAHRBEREITSCHAFT_BEENDEN:12};
Object.keys(states).forEach(function(k){
 var n=states[k]; eq(m.conditionOf(k),n); eq(m.conditionOf(n),n);
 ['VehicleCondition','vehicleConditionNoCrc'].forEach(function(f){
 eq(decode(cond,f,{statusConditionVehicle:k}),{condition:n,conditionKnown:true,vehicleReady:n===10,ignitionOn:n===7||n===10,simulationOnly:true,vehicleOutputAllowed:false});
 });
});
[0,4,6,9,11,13,15,255,10.5,'10','SIGNAL_UNBEFUELLT','constructor',null,undefined,NaN].forEach(function(x){eq(m.conditionOf(x),null);});
eq(m.decodeCondition({controlBasePartialNetworks:10}).vehicleReady,false);
eq(m.decodeCondition({statusConditionVehicle:15}).conditionKnown,false);
function speed(x){return decode(veh,'statusCarSpeed2',{speedVehicleCentreOfGravity:x});}
eq(speed(0),{speedKmh:0}); eq(speed(6400),{speedKmh:100}); eq(speed(22400),{speedKmh:350});
[22401,65535,-1,1.5,'6400',null,undefined,NaN,Infinity].forEach(function(x){eq(speed(x),null);});
function rpm(x){return decode(cds,'statusEngineSpeed2',{actualValueRPMEngineCrankshaft:x});}
eq(rpm(640),{rpm:0}); eq(rpm(1599),{rpm:0}); eq(rpm(1600),{rpm:400}); eq(rpm(8000),{rpm:2000}); eq(rpm(40000),{rpm:10000}); eq(rpm(40001),null); eq(rpm(65535),null);
eq(decode(cds,'statusEngineTemperature',{temperatureEngineDrive:138,temperatureEngineOilDrive:148}),{coolantC:90,oilC:100});
eq(decode(cds,'statusEngineTemperature',{temperatureEngineDrive:255,temperatureEngineOilDrive:48}),{oilC:0});
eq(decode(cds,'statusEngineTemperature',{temperatureEngineDrive:255}),null);
['Longitudinal','Lateral'].forEach(function(axis){var f='status'+axis+'AccelerationMassCenter'; var raw=axis.toLowerCase()+'AccelerationCentreOfGravity'; var key=axis.toLowerCase()+'G'; var v={}; v[raw]=33000; var result=decode(cds2,f,v); eq(Math.abs(result[key]-1/9.80665)<1e-10,true); v[raw]=65535; eq(decode(cds2,f,v),null); v[raw]=0; eq(decode(cds2,f,v),null);});
function torque(x){return decode(fes,'statusActualValueTorque2',{actualValueTorqueCrankshaft:x});}
eq(torque(2047),{torqueNm:0}); eq(torque(2247),{torqueNm:100}); eq(torque(2000),{torqueNm:0}); eq(torque(4095),null); eq(torque(65535),null);
['P','R','N','D'].forEach(function(s,i){eq(m.stageOf(s),s);eq(m.stageOf(i+1),s);eq(decode(gear,'statusGearboxDrive',{statusActualStageDrive:i+1}),{gear:s});});
[0,5,15,'constructor',null,undefined].forEach(function(x){eq(m.stageOf(x),null);});
eq(decode(gear,'statusGearboxDrive',{statusActualGearDrive:3}),null);
eq(decode('unknown','statusCarSpeed2',{}),null); eq(decode(veh,'unknown',{}),null); eq(decode(veh,'statusCarSpeed2',null),null);
eq(m.canConnectToVehicle(),false);eq(m.canRenderOnVehicle(),false);
console.log('BMW signal mapping: '+count+' assertions passed');
