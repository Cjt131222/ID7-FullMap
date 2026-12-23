'use strict';
var assert=require('assert'),mod=require('./native_bmw_navigation_session');
var t=0,s=mod.createSession({clock:function(){return t;}}),g=s.start(),p=s.getWatchPlan(),count=0;
function eq(a,b){assert.strictEqual(a,b);count++;}
function frame(n,id){return {simulationOnly:true,provider:'carplay',width:1632,height:720,sequence:n,timestamp:t,contentId:id,blank:false};}
eq(p.length,4);eq(s.snapshot().previewMapVisible,false);eq(s.ingest(g,p[2].iface,'projectedGuidanceActive',true),false);
eq(s.setAvailable(g,p[2].iface,true),true);eq(s.ingest(g,p[2].iface,'projectedGuidanceActive',true),true);eq(s.snapshot().provider,'carplay');eq(s.snapshot().fixtureVideoFresh,false);
for(var i=0;i<=3;i++){t=i*1000;eq(s.ingestVideo(g,frame(i,'frame'+i)),true);eq(s.snapshot().previewMapVisible,i===3);}
eq(s.snapshot().hostPlan.width,1632);eq(s.snapshot().hostPlan.height,720);eq(s.snapshot().vehicleOutputAllowed,false);eq(s.ingestVideo(g,frame(3,'duplicate')),false);
t=4500;eq(s.snapshot().previewMapVisible,false);eq(s.snapshot().hostPlan,null);
eq(s.ingestVideo(g,frame(4,'new')),true);eq(s.snapshot().previewMapVisible,false);
var bad=frame(5,'blank');bad.blank=true;eq(s.ingestVideo(g,bad),false);eq(s.snapshot().fixtureVideoFresh,false);
eq(s.setAvailable(g,p[3].iface,true),true);eq(s.ingest(g,p[3].iface,'projectedGuidanceActive',true),true);eq(s.snapshot().provider,null);eq(s.ingestVideo(g,frame(6,'conflict')),false);
eq(s.ingest(g,p[3].iface,'projectedGuidanceActive',false),true);eq(s.snapshot().provider,'carplay');
for(i=0;i<=10;i++){t=5000+i*1000;s.ingest(g,p[2].iface,'projectedGuidanceActive',true);s.ingest(g,p[3].iface,'projectedGuidanceActive',false);eq(s.ingestVideo(g,frame(10+i,'frozen')),true);if(i===9)eq(s.snapshot().previewMapVisible,true);}
eq(s.snapshot().previewMapVisible,false);s.stop();eq(s.ingestVideo(g,frame(30,'old')),false);var g2=s.start();eq(g2!==g,true);eq(s.setAvailable(g,p[2].iface,true),false);eq(s.snapshot().provider,null);eq(s.snapshot().factoryFallbackRequired,true);
t--;assert.throws(function(){s.snapshot();},/Invalid clock/);count++;console.log(count+' assertions passed');
