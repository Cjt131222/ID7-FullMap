'use strict';
var assert=require('assert'),m=require('./native_bmw_navigation_mapping'),p=m.getWatchPlan(),n=0;
function eq(a,b){assert.deepStrictEqual(a,b);n++;}
var g=p[0].iface,w=p[1].iface,c=p[2].iface,a=p[3].iface;
eq(p.length,4);eq(p[2].instance,'CarPlayManagerInst1');eq(p[3].instance,'AndroidAutoProjectedManagerInst1');
p[0].fields.length=0;eq(m.getWatchPlan()[0].fields.length,3);
[true,false].forEach(function(v){eq(m.decode(c,'projectedGuidanceActive',v),{source:'carplay',guidanceActive:v});eq(m.decode(a,'projectedGuidanceActive',{projectedGuidanceActive:v}),{source:'android-auto',guidanceActive:v});});
[null,0,1,'true',{},[]].forEach(function(v){eq(m.decode(c,'projectedGuidanceActive',v),null);});
eq(m.decode(g,'guidanceState',2),{guidanceActive:true});eq(m.decode(g,'guidanceState','ACTIVE'),{guidanceActive:true});eq(m.decode(g,'guidanceState',99),null);
['CAR_PLAY','ANDROID_AUTO','BMW','NONE'].forEach(function(v,i){eq(m.decode(g,'guidingProvider',v),{source:['carplay','android-auto','bmw','none'][i]});});
eq(m.decode(g,'guidingProvider','constructor'),null);eq(m.decode(g,'guidingProvider',1),null);
eq(m.decode(g,'finalDestinationInfo',{travelTime:120,formattedDistance:{rawDistance:500}}),{remainingSeconds:120,remainingMeters:500});
eq(m.decode(w,'waypoints',[{timeToDestination:0,distanceToDestination:{rawDistance:0}}]),{remainingSeconds:0,remainingMeters:0});
[null,[],[{},{}],{travelTime:-1},{travelTime:Infinity},{travelTime:'10'}].forEach(function(v){eq(m.decode(w,'waypoints',v),null);});
eq(m.decode(c,'unknown',true),null);eq(m.decode('unknown','guidanceState',2),null);
eq(m.resolveProvider(true,true,null),null);eq(m.resolveProvider(true,false,'android-auto'),null);eq(m.resolveProvider(false,true,'carplay'),null);eq(m.resolveProvider(true,false,null),'carplay');eq(m.resolveProvider(false,true,null),'android-auto');eq(m.resolveProvider(false,false,'carplay'),null);eq(m.resolveProvider(false,false,'bmw'),'bmw');
eq(m.simulationOnly,true);eq(m.liveNavigationVerified,false);eq(m.mapVideoVerified,false);eq(m.vehicleOutputAllowed,false);
console.log(n+' assertions passed');
