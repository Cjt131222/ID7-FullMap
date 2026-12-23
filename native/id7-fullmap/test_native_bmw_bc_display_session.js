'use strict';
var assert=require('assert'), mod=require('./native_bmw_bc_display_session');
var t=0,n=0,p=mod.createPreferences(), s=mod.createSession({clock:function(){return t;},preferences:p,driver:'a'});
function eq(a,b){assert.strictEqual(a,b);n++;}
function send(raw,delta){t+=delta;return s.emitBC('de.bmw.body.Light','IndicatorSteeringColumn',{operationColumnStalks:raw});}
async function run(){
 eq(s.snapshot().bcMode,0);eq(send(64,1),false);eq(await s.start(),true);eq(s.snapshot().bcAvailable,true);eq(s.selectDriver('b'),false);
 eq(send(0,1),false);
 for(var i=1;i<=6;i++){eq(send(64,300),false);eq(send(0,100),true);eq(s.snapshot().displayPlan.bcMode,i%6);eq(p.get('a'),i%6);}
 eq(send(64,300),false);eq(send(0,1300),false);eq(s.snapshot().bcMode,0);
 eq(send(64,300),false);eq(send(0,100),true);eq(p.get('a'),1);
 eq(s.setBCAvailable(false),true);eq(send(64,300),false);eq(s.snapshot().bcAvailable,false);eq(s.setBCAvailable(true),true);eq(send(64,300),false);eq(send(0,100),false);eq(s.snapshot().bcMode,1);
 var f=s.snapshot();eq(f.vehicleOutputAllowed,false);eq(f.nativeOutputEnabled,false);eq(f.displayPlan.graphicsPlan.shaderReady,false);eq(f.factoryFallbackRequired,true);
 s.stop();eq(s.snapshot().bcAvailable,false);eq(s.selectDriver('b'),true);eq(s.snapshot().bcMode,0);eq(await s.start(),true);eq(send(0,100),false);eq(send(64,300),false);eq(send(0,100),true);eq(p.get('b'),1);s.stop();eq(s.selectDriver('a'),true);eq(s.snapshot().bcMode,1);
 var pending=s.start();s.stop();eq(await pending,false);eq(s.snapshot().state,'stopped');
 var recreated=mod.createSession({preferences:p,driver:'a'});eq(recreated.snapshot().bcMode,1);eq(recreated.canConnectToVehicle(),false);eq(recreated.canRenderOnVehicle(),false);
 assert.throws(function(){p.set('a',6);});n++;assert.throws(function(){p.get('bad id');});n++;
 console.log(n+' assertions passed');
}
run().catch(function(e){console.error(e);process.exitCode=1;});
