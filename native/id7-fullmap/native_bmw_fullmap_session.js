'use strict';
// Offline coordinator only. No vehicle connections or rendering calls.
var B=require('./native_bmw_bc_display_session');
var N=require('./native_bmw_navigation_session');
var M=require('./native_bmw_media_session');
function createSession(options){
 options=options||{};
 var b=B.createSession(options), n=N.createSession(options), m=M.createSession(options);
 var state='stopped', generation=0, nt=null, mt=null;
 function stop(){generation++;state='stopped';nt=null;mt=null;b.stop();n.stop();m.stop();}
 function start(){
  if(state!=='stopped')return Promise.reject(new Error('Already started'));
  var g=++generation;state='starting';
  return Promise.resolve().then(function(){if(g!==generation)return false;nt=n.start();mt=m.start();return b.start();}).then(function(ok){if(g!==generation)return false;if(ok!==true){stop();return false;}state='running';return g;}).catch(function(){if(g===generation)stop();return false;});
 }
 function invoke(g,fn,args){if(state!=='running'||g!==generation)return false;try{return fn.apply(null,args);}catch(e){stop();throw e;}}
 function snapshot(){try{
  var bs=b.snapshot(),ns=n.snapshot(),ms=m.snapshot(),active=state==='running';
  return {version:'0.16.4',state:state,bcMode:bs.bcMode,driver:bs.driver,telemetry:bs.telemetry,navigation:ns,media:ms,previewPlan:{bcMode:bs.bcMode,graphicsPlan:active?bs.displayPlan.graphicsPlan:null,map:active&&ns.previewMapVisible?ns.hostPlan:null,music:active&&bs.bcMode===1&&ms.mediaAvailable?ms.metadata:null,artwork:null},simulationOnly:true,liveTelemetryVerified:false,liveButtonVerified:false,liveNavigationVerified:false,liveMediaVerified:false,nativeOutputEnabled:false,vehicleOutputAllowed:false,customDisplayAllowed:false,playbackCommandsEnabled:false,factoryFallbackRequired:true,factoryFallbackVerified:false};
 }catch(e){stop();throw e;}}
 return {start:start,stop:stop,snapshot:snapshot,selectDriver:function(id){return state==='stopped'&&b.selectDriver(id);},emitBC:function(g,i,f,p){return invoke(g,b.emitBC,[i,f,p]);},emitTelemetry:function(g,i,f,p){return invoke(g,b.emitTelemetry,[i,f,p]);},setBCAvailable:function(g,v){return invoke(g,b.setBCAvailable,[v]);},navigationPlan:n.getWatchPlan,mediaPlan:m.getWatchPlan,setNavigationAvailable:function(g,i,v){return invoke(g,n.setAvailable,[nt,i,v]);},emitNavigation:function(g,i,f,p){return invoke(g,n.ingest,[nt,i,f,p]);},emitVideo:function(g,f){return invoke(g,n.ingestVideo,[nt,f]);},selectMedia:function(g,p){return invoke(g,m.select,[mt,p]);},setMediaAvailable:function(g,e,v){return invoke(g,m.setAvailable,[mt,e,v]);},emitMedia:function(g,e,i,inst,f,p,u){return invoke(g,m.ingest,[mt,e,i,inst,f,p,u]);},canConnectToVehicle:function(){return false;},canRenderOnVehicle:function(){return false;}};
}
module.exports={version:'0.16.4',createSession:createSession};
