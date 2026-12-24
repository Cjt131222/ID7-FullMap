'use strict';
var assert = require('assert'), lifecycle = require('./runtime_application_lifecycle'), count = 0;
function eq(a,b){assert.strictEqual(a,b);count++;}
function fixture(){return {runtime:{nodeVersion:'8.16.2',hmi:'ID7',sdkAvailable:true,settingsAvailable:true,uiAvailable:true,loggingAvailable:true},autostart:false,startupError:false,preferences:{theme:0,bcMode:0,navigationPreferred:true,musicPreferred:true,artworkPreferred:true,appearance:'auto',accent:'#abcdef',vehicleOutputAllowed:false,nativeOutputEnabled:false,artworkEnabled:false,factoryFallbackRequired:true}};}
function safe(s){eq(s.simulationOnly,true);eq(s.vehicleOutputAllowed,false);eq(s.nativeOutputEnabled,false);eq(s.hardwareVerified,false);eq(s.factoryFallbackRequired,true);eq(s.factoryFallbackVerified,false);eq(s.installationApproved,false);eq(s.preferencesOnly,true);}
var a=lifecycle.create(), b=lifecycle.create();
eq(a.snapshot().state,'idle');safe(a.snapshot());
var s=a.start(fixture());eq(s.state,'offline-ready');safe(s);eq(b.snapshot().state,'idle');
eq(a.start(fixture()).state,'offline-ready');eq(a.snapshot().log[1].code,'START_REJECTED');
eq(a.fault().state,'blocked');safe(a.snapshot());eq(a.start(fixture()).state,'blocked');
eq(a.stop().state,'stopped');safe(a.snapshot());var n=a.snapshot().log.length;eq(a.stop().log.length,n);
eq(a.start(fixture()).state,'offline-ready');
[null,{},undefined].forEach(function(f){var r=lifecycle.create().start(f);eq(r.state,'blocked');safe(r);});
['nativeOutputEnabled','vehicleOutputAllowed','artworkEnabled'].forEach(function(k){var f=fixture();f.preferences[k]=true;var r=lifecycle.create().start(f);eq(r.state,'blocked');safe(r);});
var p=new Proxy({}, {getOwnPropertyDescriptor:function(){a.stop();throw new Error('private');}});a.stop();s=a.start(p);eq(s.state,'blocked');safe(s);eq(JSON.stringify(s).indexOf('private'),-1);
for(var i=0;i<100;i++)a.fault();s=a.snapshot();eq(s.log.length,64);s.log[0].code='changed';eq(a.snapshot().log[0].code,'RUNTIME_FAULT');eq(b.snapshot().log.length,0);
console.log('Application lifecycle: '+count+' assertions passed');
