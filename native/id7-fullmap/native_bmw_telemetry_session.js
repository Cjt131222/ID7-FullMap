'use strict';
// Offline session only: never activates a shader or connects to a vehicle.
var graphics = require('./native_bmw_graphics_bridge');
function createSession(options) {
 var bridge = graphics.createBridge(options || {});
 var sequence = 0;
 function snapshot() {
  var plan = bridge.snapshot();
  return {version:'0.16.2',mode:'offline-bmw-telemetry-session',sequence:++sequence,
   timestamp:plan.timestamp,state:plan.state,basicTelemetryReady:plan.basicTelemetryReady,
   graphicsPlan:plan,simulationOnly:true,liveTelemetryVerified:false,
   nativeOutputEnabled:false,vehicleOutputAllowed:false,customDisplayAllowed:false,
   factoryFallbackRequired:true,factoryFallbackVerified:false,factoryFallbackExecuted:false};
 }
 return {start:bridge.start,stop:bridge.stop,emit:bridge.emit,setAvailable:bridge.setAvailable,
  failWatch:bridge.failWatch,getWatchPlan:bridge.getWatchPlan,snapshot:snapshot,
  canConnectToVehicle:function(){return false;},canRenderOnVehicle:function(){return false;}};
}
module.exports={version:'0.16.2',createSession:createSession};
