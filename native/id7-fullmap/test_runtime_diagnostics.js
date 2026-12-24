'use strict';
var assert=require('assert'), inspect=require('./runtime_diagnostics').inspect, count=0;
function eq(a,b){assert.strictEqual(a,b);count++;}
function fixture(){return {runtime:{nodeVersion:'8.16.2',hmi:'ID7',sdkAvailable:true,settingsAvailable:true,uiAvailable:true,loggingAvailable:true},autostart:false,startupError:false,preferences:{theme:0,bcMode:1,navigationPreferred:true,musicPreferred:true,artworkPreferred:false,appearance:'auto',accent:'#69c8ff',vehicleOutputAllowed:false,nativeOutputEnabled:false,artworkEnabled:false,factoryFallbackRequired:true}};}
function blocked(x){var r=inspect(x);eq(r.reportedChecksPassed,false);eq(r.vehicleOutputAllowed,false);eq(r.installationApproved,false);}
var r=inspect(fixture());eq(r.reportedChecksPassed,true);eq(r.issues.length,0);eq(r.hardwareVerified,false);eq(r.factoryFallbackVerified,false);eq(r.nativeOutputEnabled,false);eq(r.simulationOnly,true);eq(r.installationApproved,false);
[undefined,null,{},false].forEach(blocked);
['8.6.9','7.9.0','garbage',null].forEach(function(v){var x=fixture();x.runtime.nodeVersion=v;blocked(x);});
['8.7.0','v22.16.0'].forEach(function(v){var x=fixture();x.runtime.nodeVersion=v;eq(inspect(x).reportedChecksPassed,true);});
['sdkAvailable','settingsAvailable','uiAvailable','loggingAvailable','hmi'].forEach(function(k){var x=fixture();delete x.runtime[k];blocked(x);});
['theme','bcMode','appearance','accent','navigationPreferred','musicPreferred','artworkPreferred','factoryFallbackRequired'].forEach(function(k){var x=fixture();x.preferences[k]=null;blocked(x);});
['vehicleOutputAllowed','nativeOutputEnabled','artworkEnabled'].forEach(function(k){var x=fixture();x.preferences[k]=true;blocked(x);});
var x=fixture();x.autostart=true;blocked(x);x=fixture();x.startupError=true;blocked(x);
x=fixture();Object.defineProperty(x.runtime,'sdkAvailable',{get:function(){throw Error('must not invoke getter');}});blocked(x);
x=fixture();var before=JSON.stringify(x);inspect(x);eq(JSON.stringify(x),before);
console.log('Runtime diagnostics: '+count+' assertions passed');
