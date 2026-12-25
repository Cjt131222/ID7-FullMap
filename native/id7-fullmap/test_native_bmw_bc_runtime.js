'use strict';
var assert=require('assert'), M=require('./native_bmw_bc_runtime'), t=0,n=0;
function eq(a,b){assert.strictEqual(a,b);n++;}
async function run(){
 var s=M.createSession({clock:function(){return t;}}), i='de.bmw.body.Light', a='IndicatorSteeringColumn', b='IndicatorSteeringColumnComplete';
 function send(g,e,r,d){t+=d;return s.emit(g,i,e,{operationColumnStalks:r});}
 eq(s.snapshot().bcMode,0);eq(s.canConnectToVehicle(),false);eq(s.canRenderOnVehicle(),false);
 var g=await s.start();eq(typeof g,'number');eq(await s.start(),false);
 eq(send(g,a,0,1),false);eq(send(g,b,0,1),false);
 for(var k=1;k<=6;k++){eq(send(g,a,64,700),false);eq(send(g,b,64,1),false);eq(send(g,a,0,100),true);eq(send(g,b,0,1),false);eq(s.snapshot().bcMode,k%6);}
 eq(send(g,a,64,700),false);eq(send(g,a,0,1300),false);eq(s.snapshot().bcMode,0);
 eq(send(g,a,1,700),false);eq(send(g,a,0,100),false);
 eq(s.setAvailable(g,false),true);eq(send(g,a,64,700),false);eq(s.snapshot().available,false);eq(s.setAvailable(g,true),true);eq(send(g,a,64,1),false);eq(send(g,a,0,100),false);
 eq(send(g,a,64,700),false);eq(send(g,a,0,100),true);eq(s.snapshot().bcMode,1);
 s.stop();eq(s.snapshot().available,false);var h=await s.start();eq(g===h,false);eq(send(g,a,64,700),false);eq(s.setAvailable(g,false),false);eq(s.snapshot().bcMode,1);
 eq(send(h,a,0,1),false);eq(send(h,a,64,700),false);eq(send(h,a,0,100),true);eq(s.snapshot().bcMode,2);
 ['vehicleOutputAllowed','nativeOutputEnabled','liveButtonVerified','factoryBCVerified','factoryInputIntercepted','factoryFallbackVerified'].forEach(function(k){eq(s.snapshot()[k],false);});eq(s.snapshot().centeredMapFallbackRequired,true);
 s.stop();var p=s.start();s.stop();eq(await p,false);eq(s.snapshot().state,'stopped');console.log(n+' assertions passed');
}
run().catch(function(e){console.error(e);process.exitCode=1;});
