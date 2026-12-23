'use strict';
// v0.16.4 offline decoder. Interface reference: Cockpit+ PL nav_tracker.js.
var G='de.bmw.infotainment.navigation.guiding.Guidance';
var P='de.bmw.infotainment.navigation.projectedmodeguiding.ProjectedModeGuiding';
var C='de.bmw.infotainment.a4a.carplay.CarPlayManager';
var A='de.bmw.infotainment.sdi.aap.androidautoprojectedmanager.AndroidAutoProjectedManager';
var plan=[{iface:G,instance:'Main_Instance',fields:['guidanceState','guidingProvider','finalDestinationInfo']},{iface:P,instance:'Main_Instance',fields:['waypoints']},{iface:C,instance:'CarPlayManagerInst1',fields:['projectedGuidanceActive']},{iface:A,instance:'AndroidAutoProjectedManagerInst1',fields:['projectedGuidanceActive']}];
function obj(v){return v!==null&&typeof v==='object'&&!Array.isArray(v);}
function num(v){return typeof v==='number'&&isFinite(v)&&v>=0;}
function destination(v){
 // Only unambiguous single-destination payloads; do not guess waypoint order.
 if(Array.isArray(v)){if(v.length!==1)return null;v=v[0];}
 if(!obj(v))return null;
 var t=v.travelTime===undefined?v.timeToDestination:v.travelTime;
 var d=v.formattedDistance===undefined?v.distanceToDestination:v.formattedDistance;
 var seconds=num(t)?Math.round(t):null;
 var meters=obj(d)&&num(d.rawDistance)?Math.round(d.rawDistance):null;
 return seconds===null&&meters===null?null:{remainingSeconds:seconds,remainingMeters:meters};
}
function decode(iface,field,v){
 if((iface===C||iface===A)&&field==='projectedGuidanceActive'){
  if(obj(v))v=v.projectedGuidanceActive;
  return typeof v==='boolean'?{source:iface===C?'carplay':'android-auto',guidanceActive:v}:null;
 }
 if(iface===G&&field==='guidanceState'){
  if(v==='ACTIVE'||v===2)return {guidanceActive:true};
  return null; // Other state enum values not verified here.
 }
 if(iface===G&&field==='guidingProvider'){
  var providers={CAR_PLAY:'carplay',ANDROID_AUTO:'android-auto',BMW:'bmw',NONE:'none'};
  return typeof v==='string'&&Object.prototype.hasOwnProperty.call(providers,v)?{source:providers[v]}:null;
 }
 if((iface===G&&field==='finalDestinationInfo')||(iface===P&&field==='waypoints'))return destination(v);
 return null;
}
function resolveProvider(carplay,android,provider){
 if(carplay===true&&android===true)return null;
 if(carplay===true)return provider==='android-auto'?null:'carplay';
 if(android===true)return provider==='carplay'?null:'android-auto';
 return provider==='bmw'?'bmw':null;
}
module.exports={version:'0.16.4',getWatchPlan:function(){return JSON.parse(JSON.stringify(plan));},decode:decode,resolveProvider:resolveProvider,simulationOnly:true,liveNavigationVerified:false,mapVideoVerified:false,vehicleOutputAllowed:false};
