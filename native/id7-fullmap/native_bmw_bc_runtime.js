'use strict';
// Offline BC runtime bridge. Never intercepts or transmits factory stalk events.
var B = require('./native_bmw_bc_subscription');
function createSession(options) {
 options=options||{};
 var mode=options.initialMode===undefined?0:options.initialMode;
 var b=B.createAdapter({clock:options.clock,initialMode:mode});
 var generation=0,state='stopped';
 function stop(){generation++;state='stopped';b.stop();}
 function start(){
  if(state!=='stopped')return Promise.resolve(false);
  var g=++generation;state='starting';
  return b.start().then(function(ok){if(g!==generation)return false;if(!ok){stop();return false;}state='running';return g;},function(){if(g===generation)stop();return false;});
 }
 function active(g){return state==='running'&&g===generation;}
 function emit(g,i,e,p){if(!active(g))return false;var ok=b.emit(i,e,p);if(ok)mode=b.snapshot().mode;if(!b.snapshot().running)stop();return ok;}
 function snapshot(){return {state:state,bcMode:mode,available:state==='running'&&b.snapshot().available,simulationOnly:true,liveButtonVerified:false,factoryBCVerified:false,factoryInputIntercepted:false,vehicleOutputAllowed:false,nativeOutputEnabled:false,factoryFallbackRequired:true,centeredMapFallbackRequired:true,factoryFallbackVerified:false};}
 return {start:start,stop:stop,emit:emit,snapshot:snapshot,setAvailable:function(g,v){return active(g)&&b.setAvailable(v);},getWatchPlan:b.getWatchPlan,canConnectToVehicle:function(){return false;},canRenderOnVehicle:function(){return false;}};
}
module.exports={version:'0.18.0',createSession:createSession};
