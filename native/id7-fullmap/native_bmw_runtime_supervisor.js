'use strict';
// Offline coordinator. Never grants vehicle output or claims factory recovery.
var D=require('./native_bmw_drivetrain_adapter');
var E=require('./native_bmw_energy_display');
var B=require('./native_bmw_bc_runtime');
function createSession(o){
 o=o||{};
 var d=D.createAdapter(o), e=E.createDisplay(o), b=B.createSession(o);
 var state='idle', generation=0, bcToken=null;
 function stop(){generation++;state='idle';bcToken=null;d.stop();e.stop();b.stop();}
 function start(){
  if(state!=='idle')return Promise.resolve(false);
  state='starting';var g=++generation;
  return Promise.resolve().then(function(){if(g!==generation)return false;
   return Promise.all([d.start(),e.start(),b.start()]);
  }).then(function(r){if(g!==generation)return false;
   if(!r||r[0]!==true||r[1]!==true||typeof r[2]!=='number'){stop();return false;}
   bcToken=r[2];state='active';return g;
  }).catch(function(){if(g===generation)stop();return false;});
 }
 function snapshot(){
  var ds=null,es=null,bs=null;
  if(state==='active')try{
   ds=d.snapshot();es=e.snapshot();bs=b.snapshot();
   if(d.status()!=='active'||e.status()!=='active'||bs.state!=='running'){stop();ds=es=bs=null;}
  }catch(err){stop();ds=es=bs=null;}
  return {state:state,drivetrain:ds,energy:es,bc:bs,
   drivetrainReady:!!ds&&ds.complete===true&&ds.vehicleReady===true,
   simulationOnly:true,liveTelemetryVerified:false,vehicleOutputAllowed:false,
   nativeOutputEnabled:false,factoryFallbackRequired:true,factoryFallbackVerified:false};
 }
 return {start:start,stop:stop,snapshot:snapshot,emitBC:function(g,i,n,p){return state==='active'&&g===generation&&b.emit(bcToken,i,n,p);},canConnectToVehicle:function(){return false;},canRenderOnVehicle:function(){return false;}};
}
module.exports={version:'0.18.0',createSession:createSession};
