'use strict';
// Offline composition; never pass a real MGU context as the fixture.
var L=require('./runtime_application_lifecycle');
var S=require('./native_bmw_runtime_supervisor');
function create(options){
 var life=L.create(), supervisor=S.createSession(options), state='idle', generation=0;
 function stop(){generation++;supervisor.stop();life.stop();state='stopped';}
 function fault(){generation++;supervisor.stop();life.fault();state='blocked';}
 function start(input){
  if(state!=='idle'&&state!=='stopped')return Promise.resolve(false);
  state='starting';var g=++generation;
  if(life.start(input).state!=='offline-ready'){fault();return Promise.resolve(false);}
  return supervisor.start().then(function(token){
   if(g!==generation)return false;
   if(typeof token!=='number'){fault();return false;}
   state='active';return true;
  }).catch(function(){if(g===generation)fault();return false;});
 }
 function snapshot(){
  var data=null;
  if(state==='active'){
   data=supervisor.snapshot();
   if(data.state!=='active'){fault();data=null;}
  }
  return {state:state,diagnostics:life.snapshot(),telemetry:data,simulationOnly:true,
   liveTelemetryVerified:false,vehicleOutputAllowed:false,nativeOutputEnabled:false,
   factoryFallbackRequired:true,factoryFallbackVerified:false,installationApproved:false};
 }
 function updatePreferences(input){stop();return start(input);}
 return {start:start,stop:stop,fault:fault,snapshot:snapshot,updatePreferences:updatePreferences};
}
module.exports={version:'0.18.0',create:create};
