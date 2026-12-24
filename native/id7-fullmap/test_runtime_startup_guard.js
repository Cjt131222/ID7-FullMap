'use strict';
var assert = require('assert'), guard = require('./runtime_startup_guard'), count = 0;
function eq(a,b){assert.strictEqual(a,b);count++;}
function fixture(){return {runtime:{nodeVersion:'8.16.2',hmi:'ID7',sdkAvailable:true,settingsAvailable:true,uiAvailable:true,loggingAvailable:true},autostart:false,startupError:false,preferences:{theme:0,bcMode:0,navigationPreferred:true,musicPreferred:true,artworkPreferred:true,appearance:'auto',accent:'#abcdef',vehicleOutputAllowed:false,nativeOutputEnabled:false,artworkEnabled:false,factoryFallbackRequired:true}};}
function safe(s){eq(s.simulationOnly,true);eq(s.vehicleOutputAllowed,false);eq(s.nativeOutputEnabled,false);eq(s.hardwareVerified,false);eq(s.factoryFallbackRequired,true);eq(s.factoryFallbackVerified,false);}
var g=guard.create();eq(g.snapshot().state,'idle');safe(g.snapshot());
var s=g.start(fixture());eq(s.state,'offline-ready');safe(s);
eq(g.start(fixture()).state,'offline-ready');eq(g.snapshot().log[1].code,'START_REJECTED');
eq(g.fault('secret').state,'blocked');eq(g.start(fixture()).state,'blocked');
eq(g.stop().state,'stopped');var n=g.snapshot().log.length;eq(g.stop().log.length,n);
eq(g.start(fixture()).state,'offline-ready');g.stop();
['vehicleOutputAllowed','nativeOutputEnabled','artworkEnabled'].forEach(function(k){var f=fixture();f.preferences[k]=true;var h=guard.create();var r=h.start(f);eq(r.state,'blocked');safe(r);eq(r.log[1].code,k);});
[null,{},undefined].forEach(function(f){var r=guard.create().start(f);eq(r.state,'blocked');safe(r);});
var f=fixture();f.autostart=true;eq(guard.create().start(f).state,'blocked');
f=fixture();f.startupError=true;eq(guard.create().start(f).state,'blocked');
f=fixture();f.runtime.sdkAvailable=false;eq(guard.create().start(f).state,'blocked');
var h=guard.create();for(var i=0;i<100;i++)h.fault('secret');s=h.snapshot();eq(s.log.length,64);eq(s.log[0].sequence,37);eq(s.log[63].sequence,100);eq(JSON.stringify(s).indexOf('secret'),-1);s.log[0].code='changed';eq(h.snapshot().log[0].code,'RUNTIME_FAULT');safe(h.snapshot());eq(guard.create().snapshot().log.length,0);
var p=new Proxy({}, {getOwnPropertyDescriptor:function(){throw new Error('secret');}});s=guard.create().start(p);eq(s.state,'blocked');eq(s.log[0].code,'DIAGNOSTICS_EXCEPTION');safe(s);
console.log('Runtime startup guard: '+count+' assertions passed');
