'use strict';
var assert=require('assert'), t=1000, count=0;
var b=require('./native_bmw_graphics_bridge').createBridge({clock:function(){return t;}});
var V='de.bmw.infotainment.vehicle.Vehicle2';
function eq(a,c){assert.strictEqual(a,c);count++;}
function check(text,valid){var s=b.snapshot();eq(s.textCommands.length,16);eq(s.textCommands[0].text,text);eq(s.textCommands[0].valid,valid);eq(s.shaderUniforms,null);eq(s.shaderReady,false);eq(s.vehicleOutputAllowed,false);eq(s.customDisplayAllowed,false);eq(s.factoryFallbackRequired,true);eq(s.simulationOnly,true);eq(s.nativeOutputEnabled,false);eq(s.textCommands[12].text,'--');eq(s.textCommands[12].valid,false);}
Promise.resolve().then(function(){check('--',false);return b.start();}).then(function(ok){eq(ok,true);eq(b.emit(V,'statusCarSpeed2',{speedVehicleCentreOfGravity:6400}),true);check('62',true);eq(b.emit(V,'statusCarSpeed2',{speedVehicleCentreOfGravity:0}),true);check('0',true);eq(b.emit(V,'statusCarSpeed2',{speedVehicleCentreOfGravity:65535}),false);check('--',false);b.emit(V,'statusCarSpeed2',{speedVehicleCentreOfGravity:6400});t+=1000;check('--',false);b.stop();check('--',false);eq(b.canRenderOnVehicle(),false);eq(b.canConnectToVehicle(),false);console.log(count+' assertions passed');}).catch(function(e){b.stop();console.error(e.stack);process.exitCode=1;});
