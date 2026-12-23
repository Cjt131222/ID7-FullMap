'use strict';
// Offline text-command plan only. Unknown power prevents native gauge binding.
var display = require('./native_bmw_display_bridge');
function createBridge(options) {
 var b = display.createBridge(options);
 function snapshot() {
  var s = b.snapshot();
  var fields = ['speed','gear','rpm','coolant','oil','torque','longitudinalG','lateralG','fuel','battery','fuelRange','electricRange','power','regeneration','electricPower','driveMode'];
  var commands = fields.map(function(k) {
   var r = s[k];
   return {id:k,type:'text',text:r.valid ? r.text : '--',unit:r.unit,valid:r.valid === true};
  });
  return {version:'0.16.2',mode:'offline-bmw-graphics-plan',timestamp:s.timestamp,state:s.state,width:1920,height:720,textCommands:commands,basicTelemetryReady:s.basicTelemetryReady,shaderUniforms:null,shaderReady:false,reason:'unverified-power-and-warning-status',simulationOnly:true,liveTelemetryVerified:false,nativeOutputEnabled:false,vehicleOutputAllowed:false,customDisplayAllowed:false,factoryFallbackRequired:true,factoryFallbackVerified:false,factoryFallbackExecuted:false};
 }
 return {start:b.start,stop:b.stop,emit:b.emit,setAvailable:b.setAvailable,failWatch:b.failWatch,getWatchPlan:b.getWatchPlan,snapshot:snapshot,canRenderOnVehicle:function(){return false;},canConnectToVehicle:function(){return false;}};
}
module.exports={version:'0.16.2',createBridge:createBridge};
