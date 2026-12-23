'use strict';
// Offline fixture session: no sockets, vehicle subscriptions or rendering calls.
var mapping = require('./native_bmw_navigation_mapping');
function createSession(options) {
 options=options||{};
 var clock=options.clock||Date.now, plan=mapping.getWatchPlan();
 var running=false, generation=0, last=null, records={}, available={}, video=null, recovery=null;
 function clear(){records={};available={};video=null;recovery=null;}
 function now(){var t=clock();if(typeof t!=='number'||!isFinite(t)||(last!==null&&t<last)){running=false;generation++;clear();throw new Error('Invalid clock');}last=t;return t;}
 function start(){now();if(running)throw new Error('Already running');clear();running=true;return ++generation;}
 function stop(){running=false;generation++;clear();}
 function group(iface){return plan.filter(function(p){return p.iface===iface;})[0];}
 function valid(token){return running&&token===generation;}
 function setAvailable(token,iface,value){if(!valid(token)||!group(iface)||typeof value!=='boolean')return false;now();available[iface]=value;if(!value){delete records[iface];video=null;recovery=null;}return true;}
 function ingest(token,iface,field,payload){var g=group(iface);if(!valid(token)||!g||g.fields.indexOf(field)<0||available[iface]!==true)return false;var t=now(),d=mapping.decode(iface,field,payload);records[iface]=records[iface]||{};if(!d){delete records[iface][field];return false;}records[iface][field]={value:d,time:t};return true;}
 function read(i,f,t){var r=records[plan[i].iface];r=r&&r[f];return r&&t-r.time<15000?r.value:null;}
 function provider(t){var c=read(2,'projectedGuidanceActive',t),a=read(3,'projectedGuidanceActive',t),p=read(0,'guidingProvider',t);return mapping.resolveProvider(c&&c.guidanceActive,a&&a.guidanceActive,p&&p.source);}
 function ingestVideo(token,frame){if(!valid(token))return false;var t=now();if(!frame||frame.simulationOnly!==true||frame.provider!==provider(t)||!frame.provider||frame.width!==1632||frame.height!==720||typeof frame.sequence!=='number'||!isFinite(frame.sequence)||Math.floor(frame.sequence)!==frame.sequence||frame.sequence<0||typeof frame.timestamp!=='number'||!isFinite(frame.timestamp)||frame.timestamp>t||t-frame.timestamp>=1500||typeof frame.contentId!=='string'||!frame.contentId||frame.blank!==false){video=null;recovery=null;return false;}
 if(video&&frame.provider===video.provider&&frame.sequence<=video.sequence)return false;
 var continuous=video&&video.provider===frame.provider&&t-video.timestamp<1500;
 var changed=continuous&&video.contentId===frame.contentId?video.changed:t;
 if(!continuous||t-changed>=10000)recovery=null;
 if(recovery===null&&t-changed<10000)recovery=t;
 video={provider:frame.provider,sequence:frame.sequence,timestamp:frame.timestamp,contentId:frame.contentId,changed:changed};return true;}
 function snapshot(){var t=now(),p=provider(t),fresh=!!(running&&video&&p===video.provider&&t-video.timestamp<1500&&t-video.changed<10000);if(!fresh){video=null;recovery=null;}var ready=fresh&&recovery!==null&&t-recovery>=3000;return {version:'0.16.4',running:running,provider:p,guidanceProviderKnown:!!p,fixtureVideoFresh:fresh,previewMapVisible:ready,hostPlan:ready?{target:'panel',source:'map',x:144,y:0,width:1632,height:720}:null,simulationOnly:true,liveNavigationVerified:false,mapVideoVerified:false,nativeOutputEnabled:false,vehicleOutputAllowed:false,factoryFallbackRequired:true,factoryFallbackVerified:false};}
 return {start:start,stop:stop,getWatchPlan:mapping.getWatchPlan,setAvailable:setAvailable,ingest:ingest,ingestVideo:ingestVideo,snapshot:snapshot};
}
module.exports={version:'0.16.4',createSession:createSession};
