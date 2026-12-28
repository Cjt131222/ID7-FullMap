'use strict';
var A=require('assert'),G=require('./native_gauge_plan'),C=require('./native_render_capabilities'),n=0,t=0,h={};
function eq(a,b){A.strictEqual(a,b);n++;}
function get(p,k){return p.commands.filter(function(c){return c.id===k;})[0];}
var s=G.createSession({clock:function(){return t;},fixture:{simulationOnly:true,watch:function(i,j,k){h[i]=k;return {available:true};}}});
function send(i,k,p){h[i][k](p);}
async function run(){
 eq(get(s.snapshot(),'speed').text,'--');eq(await s.start()>0,true);
 send('de.bmw.infotainment.vehicle.Vehicle2','statusCarSpeed2',{speedVehicleCentreOfGravity:6400});
 send('de.bmw.infotainment.vehicle.CDS','statusEngineSpeed2',{actualValueRPMEngineCrankshaft:0});
 send('de.bmw.infrastructure.VehicleInformation','statusGearboxDrive',{statusActualStageDrive:4});
 send('de.bmw.infrastructure.VehicleCondition','VehicleCondition',{statusConditionVehicle:10});
 send('de.bmw.infotainment.drivingexcitement.Efficiencytainment2','statusChargeOfBatteryHybrid',{displayChargingConditionHighVoltageStorage:120});
 var p=s.snapshot();eq(get(p,'speed').text,'62');eq(get(p,'rpm').value,0);eq(p.gear,'D');eq(get(p,'battery').value,60);eq(get(p,'battery').fraction,0.6);
 ['fuel','power','regeneration'].forEach(function(k){eq(get(p,k).value,null);eq(get(p,k).fraction,null);eq(get(p,k).text,'--');});
 for(var i=0;i<5;i++){eq(s.setTheme(i),true);eq(s.snapshot().theme,i);}
 [-1,5,1.5,NaN,'2',null].forEach(function(v){eq(s.setTheme(v),false);});eq(s.snapshot().theme,4);
 ['nativeOutputEnabled','vehicleOutputAllowed','shaderReady','factoryFallbackVerified'].forEach(function(k){eq(p[k],false);});eq(p.shaderUniforms,null);eq(p.factoryFallbackRequired,true);
 t=1000;eq(get(s.snapshot(),'speed').value,null);eq(get(s.snapshot(),'battery').value,60);t=5000;eq(get(s.snapshot(),'battery').value,null);s.stop();eq(get(s.snapshot(),'battery').text,'--');
 eq(G.build(null,C.fixture(),0).theme,null);eq(G.build({},C.fixture(),0).theme,null);
 var bad=C.fixture();bad.width=1;eq(G.build({},bad,0).theme,null);
 console.log(n+' assertions passed');
}
run().catch(function(e){console.error(e);process.exitCode=1;});
