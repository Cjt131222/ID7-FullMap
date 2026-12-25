'use strict';
var a=require('assert'), M=require('./native_bmw_runtime_supervisor'), E=require('./native_bmw_energy_mapping'), n=0,t=0,h={};
function eq(x,y){a.strictEqual(x,y);n++;}
var f={simulationOnly:true,watch:function(i,j,k){h[i]=k;return {available:true};}};
var s=M.createSession({fixture:f,clock:function(){return t;}});
function send(i,k,p){return h[i][k](p);}
async function run(){
 eq(s.snapshot().state,'idle');eq(s.snapshot().drivetrain,null);eq(s.canConnectToVehicle(),false);eq(s.canRenderOnVehicle(),false);
 var g=await s.start();eq(typeof g,'number');eq(await s.start(),false);eq(s.snapshot().drivetrainReady,false);
 send('de.bmw.infotainment.vehicle.Vehicle2','statusCarSpeed2',{speedVehicleCentreOfGravity:6400});
 send('de.bmw.infotainment.vehicle.CDS','statusEngineSpeed2',{actualValueRPMEngineCrankshaft:0});
 send('de.bmw.infrastructure.VehicleInformation','statusGearboxDrive',{statusActualStageDrive:4});
 send('de.bmw.infrastructure.VehicleCondition','VehicleCondition',{statusConditionVehicle:10});
 send(E.interfaces.energy,'statusChargeOfBatteryHybrid',{displayChargingConditionHighVoltageStorage:120});
 eq(s.snapshot().drivetrainReady,true);eq(s.snapshot().drivetrain.rpm,0);eq(s.snapshot().energy.battery.value,60);
 t=1000;eq(s.snapshot().drivetrainReady,false);eq(s.snapshot().drivetrain.speedMph,null);eq(s.snapshot().energy.battery.value,60);
 t=5000;eq(s.snapshot().energy.battery.valid,false);eq(s.snapshot().energy.battery.text,'--');
 var i='de.bmw.body.Light',k='IndicatorSteeringColumn';
 s.emitBC(g,i,k,{operationColumnStalks:0});t+=700;s.emitBC(g,i,k,{operationColumnStalks:64});t+=100;s.emitBC(g,i,k,{operationColumnStalks:0});eq(s.snapshot().bc.bcMode,1);
 ['vehicleOutputAllowed','nativeOutputEnabled','liveTelemetryVerified','factoryFallbackVerified'].forEach(function(k){eq(s.snapshot()[k],false);});eq(s.snapshot().factoryFallbackRequired,true);
 s.stop();eq(s.snapshot().energy,null);eq(s.emitBC(g,i,k,{}),false);var g2=await s.start();eq(g2===g,false);eq(s.emitBC(g,i,k,{}),false);eq(s.snapshot().energy.battery.valid,false);
 s.stop();var p=s.start();s.stop();eq(await p,false);eq(s.snapshot().state,'idle');
 var bad=M.createSession({fixture:{simulationOnly:true,watch:function(){return {available:false};}}});eq(await bad.start(),false);eq(bad.snapshot().state,'idle');eq(bad.snapshot().bc,null);
 console.log(n+' assertions passed');
}
run().catch(function(e){console.error(e);process.exitCode=1;});
