'use strict';
// Offline display session; preferences are in-memory, not BMW profiles.
var bc = require('./native_bmw_bc_subscription');
var telemetry = require('./native_bmw_telemetry_session');
function createPreferences() {
 var modes = Object.create(null);
 function valid(id) { return typeof id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(id); }
 return {get:function(id){if(!valid(id)) throw new Error('Invalid driver'); return modes[id] === undefined ? 0 : modes[id];},set:function(id,mode){if(!valid(id)||typeof mode !== 'number'||mode%1!==0||mode<0||mode>5) throw new Error('Invalid preference'); modes[id]=mode;}};
}
function createSession(options) {
 options=options||{};
 var prefs=options.preferences||createPreferences(), driver=options.driver||'default';
 var mode=prefs.get(driver), buttons=null, data=telemetry.createSession({clock:options.clock,timeoutMs:options.timeoutMs}), generation=0, state='stopped';
 function stop(){generation++;state='stopped';if(buttons)buttons.stop();data.stop();}
 function start(){
  if(state!=='stopped')return Promise.reject(new Error('Already started'));
  var token=++generation;state='starting';
  buttons=bc.createAdapter({clock:options.clock,initialMode:mode});
  return Promise.resolve().then(function(){if(token!==generation)return false;return Promise.all([buttons.start(),data.start()]);}).then(function(results){
   if(token!==generation)return false;
   if(!results||results[0]!==true||results[1]!==true){stop();return false;}
   state='running';return true;
  }).catch(function(){if(token===generation)stop();return false;});
 }
 function selectDriver(id){if(state!=='stopped')return false;var next=prefs.get(id);driver=id;mode=next;return true;}
 function emitBC(iface,event,payload){if(state!=='running')return false;var accepted=buttons.emit(iface,event,payload);if(accepted){mode=buttons.snapshot().mode;prefs.set(driver,mode);}return accepted;}
 function snapshot(){var frame=data.snapshot();var status=buttons?buttons.snapshot():null;return {version:'0.16.3',state:state,driver:driver,bcMode:mode,bcAvailable:state==='running'&&!!status&&status.available===true,telemetry:frame,displayPlan:{bcMode:mode,graphicsPlan:frame.graphicsPlan},simulationOnly:true,liveButtonVerified:false,nativeOutputEnabled:false,vehicleOutputAllowed:false,customDisplayAllowed:false,factoryFallbackRequired:true,factoryFallbackVerified:false};}
 return {start:start,stop:stop,selectDriver:selectDriver,emitBC:emitBC,emitTelemetry:function(i,e,p){return state==='running'&&data.emit(i,e,p);},setBCAvailable:function(v){return state==='running'&&buttons.setAvailable(v);},snapshot:snapshot,canConnectToVehicle:function(){return false;},canRenderOnVehicle:function(){return false;}};
}
module.exports={version:'0.16.3',createPreferences:createPreferences,createSession:createSession};
