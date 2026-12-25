'use strict';
var a=require('assert'), M=require('./native_bmw_application_session'), n=0;
function eq(x,y){a.strictEqual(x,y);n++;}
function input(){return {runtime:{nodeVersion:'8.16.2',hmi:'ID7',sdkAvailable:true,settingsAvailable:true,uiAvailable:true,loggingAvailable:true},autostart:false,startupError:false,preferences:{theme:0,bcMode:0,navigationPreferred:true,musicPreferred:true,artworkPreferred:true,appearance:'auto',accent:'#abcdef',vehicleOutputAllowed:false,nativeOutputEnabled:false,artworkEnabled:false,factoryFallbackRequired:true}};}
var calls=0;
function fixture(ok){return {simulationOnly:true,watch:function(){calls++;return {available:ok};}};}
function safe(s){eq(s.simulationOnly,true);['liveTelemetryVerified','vehicleOutputAllowed','nativeOutputEnabled','factoryFallbackVerified','installationApproved'].forEach(function(k){eq(s[k],false);});eq(s.factoryFallbackRequired,true);}
async function run(){
 var s=M.create({fixture:fixture(true)});eq(s.snapshot().state,'idle');safe(s.snapshot());
 eq(await s.start({}),false);eq(calls,0);eq(s.snapshot().state,'blocked');eq(s.snapshot().telemetry,null);
 s.stop();eq(await s.start(input()),true);eq(s.snapshot().state,'active');eq(s.snapshot().diagnostics.state,'offline-ready');safe(s.snapshot());eq(await s.start(input()),false);
 eq(await s.updatePreferences(input()),true);eq(s.snapshot().state,'active');
 var bad=input();bad.preferences.nativeOutputEnabled=true;eq(await s.updatePreferences(bad),false);eq(s.snapshot().telemetry,null);safe(s.snapshot());
 s.stop();var p=s.start(input());s.stop();eq(await p,false);eq(s.snapshot().state,'stopped');
 eq(await s.start(input()),true);s.fault();eq(s.snapshot().state,'blocked');eq(s.snapshot().telemetry,null);safe(s.snapshot());
 var b=M.create({fixture:fixture(false)});eq(await b.start(input()),false);eq(b.snapshot().state,'blocked');eq(b.snapshot().telemetry,null);safe(b.snapshot());
 console.log(n+' assertions passed');
}
run().catch(function(e){console.error(e);process.exitCode=1;});
