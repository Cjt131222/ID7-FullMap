'use strict';
var a=require('assert'),m=require('./native_bmw_energy_mapping'),s=require('./native_bmw_energy_session'),t=0,h={},count=0;
function eq(x,y){a.strictEqual(x,y);count++;}
var f={simulationOnly:true,watch:function(i,n,handlers){h[i]=handlers;return {available:true};}};
var x=s.createSession({fixture:f,clock:function(){return t;}}),E=m.interfaces.energy,K=m.interfaces.kombi,U=m.interfaces.units;
x.start().then(function(ok){eq(ok,true);eq(x.status(),'active');eq(x.snapshot().batteryPercent,null);
 h[E].statusChargeOfBatteryHybrid({displayChargingConditionHighVoltageStorage:120});eq(x.snapshot().batteryPercent,60);
 h[K].displayRangeElectricVehicle({displayRangeElectricVehicle:20});eq(x.snapshot().electricRangeKm,null);
 h[U].UnitBN2020({unitOfMeasurementMileage:2});eq(x.snapshot().electricRangeKm,null);
 h[K].displayRangeElectricVehicle({displayRangeElectricVehicle:20});eq(x.snapshot().electricRangeKm,20*1.609344);
 h[K].statusRangeTankStatus({fluidLevelFuelTank:30,range:100});eq(x.snapshot().fuelLiters,30);eq(x.snapshot().fuelRangeKm,null);
 h[U].UnitBN2020({unitOfMeasurementMileage:1});eq(x.snapshot().electricRangeKm,null);
 h[K].displayRangeElectricVehicle({displayRangeElectricVehicle:20});eq(x.snapshot().electricRangeKm,20);
 t=5000;eq(x.snapshot().batteryPercent,null);eq(x.snapshot().electricRangeKm,null);eq(x.snapshot().fuelLiters,null);
 h[E].statusChargeOfBatteryHybrid({displayChargingConditionHighVoltageStorage:0});eq(x.snapshot().batteryPercent,0);
 h[E].statusChargeOfBatteryHybrid({displayChargingConditionHighVoltageStorage:255});eq(x.snapshot().batteryPercent,null);
 var old=h[E].statusChargeOfBatteryHybrid;x.stop();eq(old({displayChargingConditionHighVoltageStorage:100}),false);eq(x.snapshot().batteryPercent,null);
 return x.start().then(function(ok){eq(ok,true);eq(old({}),false);eq(x.snapshot().vehicleOutputAllowed,false);eq(x.snapshot().liveTelemetryVerified,false);x.stop();});
}).then(function(){return s.createSession({fixture:{simulationOnly:true,watch:function(){return {available:false};}}}).start();}).then(function(ok){eq(ok,false);console.log(count+' assertions passed');}).catch(function(e){console.error(e);process.exitCode=1;});
