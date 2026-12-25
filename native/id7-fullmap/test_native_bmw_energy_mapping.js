'use strict';
var a=require('assert'), m=require('./native_bmw_energy_mapping'), i=m.interfaces, count=0;
function eq(x,y){a.deepStrictEqual(x,y);count++;}
function soc(v){return m.decode(i.energy,'statusChargeOfBatteryHybrid',{displayChargingConditionHighVoltageStorage:v}).batteryPercent;}
[0,1,100,199,200].forEach(function(v){eq(soc(v),v/2);});
[-1,201,255,1.5,'100',null,undefined,NaN,Infinity].forEach(function(v){eq(soc(v),null);});
function range(v){return m.decode(i.kombi,'displayRangeElectricVehicle',{displayRangeElectricVehicle:v}).electricRangeRaw;}
[0,40,4092].forEach(function(v){eq(range(v),v);});
[4093,4094,4095,-1,0.5,'40',null].forEach(function(v){eq(range(v),null);});
function tank(v,r){return m.decode(i.kombi,'statusRangeTankStatus',{fluidLevelFuelTank:v,range:r});}
eq(tank(41,452),{fuelLiters:41,reportedRangeRaw:452});eq(tank(255,4095),{fuelLiters:null,reportedRangeRaw:null});eq(tank(0,0),{fuelLiters:0,reportedRangeRaw:0});eq(tank(-1,'2'),{fuelLiters:null,reportedRangeRaw:null});
eq(m.decode('wrong','statusRangeTankStatus',{}),null);eq(m.decode(i.kombi,'wrong',{}),null);
eq(m.electricRangeKm(10,'mi'),16.09344);eq(m.electricRangeKm(10,'km'),10);eq(m.electricRangeKm(10,null),null);eq(m.electricRangeKm(4095,'km'),null);
var s=m.createMapper();function u(v){s.ingest(i.units,'UnitBN2020',{unitOfMeasurementMileage:v});}function r(v){s.ingest(i.kombi,'displayRangeElectricVehicle',{displayRangeElectricVehicle:v});}function km(){return s.snapshot().electricRangeKm;}
r(20);eq(km(),null);u(1);eq(km(),null);r(20);eq(km(),20);u('KILOMETER');eq(km(),20);u(2);eq(km(),null);r(10);eq(km(),16.09344);u('MEILEN');eq(km(),16.09344);u(255);eq(km(),null);u(1);r(4095);eq(km(),null);r(0);eq(km(),0);s.reset();eq(km(),null);
['fuelPercent','fuelRangeKm','electricPowerKw','regenerationPercent'].forEach(function(k){eq(s.snapshot()[k],null);});eq(s.snapshot().vehicleOutputAllowed,false);eq(s.snapshot().liveTelemetryVerified,false);eq(s.snapshot().simulationOnly,true);
console.log(count+' assertions passed');
