'use strict';
var assert=require('assert'),F=require('./native_bmw_fullmap_session'),count=0,t=0;
function eq(a,b){assert.strictEqual(a,b);count++;}
var s=F.createSession({clock:function(){return t;}});
async function run(){
 eq(s.snapshot().state,'stopped');var g=await s.start();eq(typeof g,'number');
 var p=s.navigationPlan()[2].iface,m=s.mediaPlan()[0];
 eq(s.setNavigationAvailable(g,p,true),true);eq(s.emitNavigation(g,p,'projectedGuidanceActive',true),true);
 var e=s.selectMedia(g,'carplay');eq(s.setMediaAvailable(g,e,true),e);
 eq(s.emitMedia(g,e,m.iface,m.instance,'currentItemMetadata',{title:'Track'}),true);
 for(var i=0;i<4;i++){t=i*1000;eq(s.emitVideo(g,{simulationOnly:true,provider:'carplay',width:1632,height:720,sequence:i,timestamp:t,contentId:'f'+i,blank:false}),true);}
 var a=s.snapshot();eq(a.previewPlan.map.width,1632);eq(a.media.metadata.title,'Track');eq(a.previewPlan.music,null);eq(a.vehicleOutputAllowed,false);eq(a.factoryFallbackRequired,true);
 e=s.setMediaAvailable(g,e,false);eq(s.snapshot().media.mediaAvailable,false);eq(s.snapshot().previewPlan.map.width,1632);
 t=4500;eq(s.snapshot().previewPlan.map,null);s.stop();eq(s.snapshot().state,'stopped');eq(s.emitNavigation(g,p,'projectedGuidanceActive',true),false);
 var h=await s.start();eq(h!==g,true);eq(s.setNavigationAvailable(g,p,true),false);eq(s.snapshot().media.mediaAvailable,false);s.stop();
 var pending=s.start();s.stop();eq(await pending,false);eq(s.snapshot().state,'stopped');eq(s.canRenderOnVehicle(),false);eq(s.canConnectToVehicle(),false);
 console.log(count+' assertions passed');
}
run().catch(function(e){console.error(e);process.exitCode=1;});
