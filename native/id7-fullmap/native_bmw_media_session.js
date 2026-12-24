'use strict';
// Offline fixture only. No vehicle connections or playback commands.
var mapping=require('./native_bmw_media_mapping');
var I=mapping.interfaces;
var plan=[{iface:I.mediaPlayer,instance:'CarPlayMedia',provider:'carplay',fields:['currentItemMetadata','currentItemTime','playerState']},{iface:I.hmi,instance:'HMI_CID',provider:'hmi',fields:['playerMetadata','trackProgress','coverArt']},{iface:I.androidAuto,instance:'AndroidAutoProjectedMediaPlayerInst1',provider:'android-auto',fields:['currentItemMetadata','playbackStatus']}];
function createSession(options){
 options=options||{};var clock=options.clock||Date.now,last=null,running=false,generation=0,epoch=0,provider=null,available=false,metadata=null,progress=null,state=null;
 function clear(){metadata=null;progress=null;state=null;}
 function stop(){running=false;generation++;epoch++;provider=null;available=false;clear();}
 function now(){var t=clock();if(typeof t!=='number'||!isFinite(t)||(last!==null&&t<last)){stop();throw new Error('Invalid clock');}last=t;return t;}
 function start(){now();if(running)throw new Error('Already running');clear();running=true;return ++generation;}
 function select(token,p){if(!running||token!==generation||!plan.some(function(x){return x.provider===p;}))return null;now();provider=p;available=false;clear();return ++epoch;}
 function valid(token,e){return running&&token===generation&&e===epoch&&provider!==null;}
 function setAvailable(token,e,v){if(!valid(token,e)||typeof v!=='boolean')return false;now();if(!v){clear();available=false;epoch++;return epoch;}available=true;return epoch;}
 function ingest(token,e,iface,instance,event,payload,unit){if(!valid(token,e)||!available)return false;var g=plan.filter(function(x){return x.provider===provider&&x.iface===iface&&x.instance===instance&&x.fields.indexOf(event)>=0;})[0];if(!g)return false;var t=now(),d=mapping.decode(iface,instance,event,payload,unit);
 if(event==='coverArt')return false; // No verified track association or image decoder.
 if(event==='currentItemMetadata'||event==='playerMetadata'){clear();if(!d)return false;metadata={value:d.value,time:t};return true;}
 if(!metadata||t-metadata.time>=15000){clear();return false;}
 if(event==='currentItemTime'||event==='trackProgress'){progress=d?{value:d.value,time:t}:null;return !!d;}
 state=d?{value:d.value,time:t}:null;return !!d;
 }
 function snapshot(){var t=now();if(metadata&&t-metadata.time>=15000)clear();var ready=running&&available&&!!metadata;return {version:'0.16.4',running:running,provider:provider,available:available,mediaAvailable:ready,metadata:ready?Object.assign({},metadata.value):null,progress:ready&&progress&&t-progress.time<15000?Object.assign({},progress.value):null,playbackState:ready&&state&&t-state.time<15000?state.value:null,artwork:null,placeholderArtworkVisible:ready,simulationOnly:true,liveMediaVerified:false,playbackCommandsEnabled:false,nativeOutputEnabled:false,vehicleOutputAllowed:false,factoryFallbackRequired:true,factoryFallbackVerified:false};}
 return {start:start,stop:stop,select:select,setAvailable:setAvailable,ingest:ingest,snapshot:snapshot,getWatchPlan:function(){return JSON.parse(JSON.stringify(plan));}};
}
module.exports={version:'0.16.4',createSession:createSession};
