'use strict';
// Fixture-only subscription session; no BMW runtime imports or output.
var m=require('./native_bmw_energy_mapping');
var plan=[[m.interfaces.energy,['statusChargeOfBatteryHybrid']],[m.interfaces.kombi,['displayRangeElectricVehicle','statusRangeTankStatus']],[m.interfaces.units,['UnitBN2020']]];
function createSession(o){
 o=o||{}; var f=o.fixture, clock=o.clock||Date.now, ttl=o.freshnessMs===undefined?5000:o.freshnessMs;
 if(!f||f.simulationOnly!==true||typeof f.watch!=='function')throw Error('Fixture required');
 if(typeof ttl!=='number'||!isFinite(ttl)||ttl<=0)throw Error('Invalid freshness');
 var state='idle', generation=0, values={}, last=-Infinity, timer=null, finish=null;
 function stop(){generation++;state='idle';values={};last=-Infinity;if(timer!==null)clearTimeout(timer);timer=null;if(finish){var r=finish;finish=null;r(false);}}
 function now(){var t=clock();if(typeof t!=='number'||!isFinite(t)||t<last){stop();return null;}last=t;return t;}
 function get(k,t){var v=values[k];return v&&t-v.t<ttl?v.v:null;}
 function ingest(i,e,p){var t=now();if(t===null)return false;var d=m.decode(i,e,p);if(!d)return false;
 if(Object.prototype.hasOwnProperty.call(d,'distanceUnit')&&(get('distanceUnit',t)!==d.distanceUnit||d.distanceUnit===null))delete values.electricRangeRaw;
 if(Object.prototype.hasOwnProperty.call(d,'electricRangeRaw')&&get('distanceUnit',t)===null)d.electricRangeRaw=null;
 Object.keys(d).forEach(function(k){values[k]={v:d[k],t:t};});return true;}
 function start(){if(state!=='idle')return Promise.resolve(false);state='starting';var token=++generation;
 return new Promise(function(resolve){finish=resolve;timer=setTimeout(stop,2000);
 Promise.all(plan.map(function(g){var h=Object.create(null);g[1].forEach(function(e){h[e]=function(p){if(token!==generation||state!=='active')return false;try{return ingest(g[0],e,p);}catch(err){stop();return false;}};});
 return Promise.resolve().then(function(){if(token!==generation)return null;return f.watch(g[0],'1',h);}).then(function(s){return !!s&&!s.error&&s.available===true;});})).then(function(a){if(token!==generation)return;if(!a.every(function(x){return x;})){stop();return;}clearTimeout(timer);timer=null;finish=null;state='active';resolve(true);}).catch(function(){if(token===generation)stop();});});}
 function snapshot(){var t=state==='active'?now():null;function read(k){return t===null?null:get(k,t);}return {batteryPercent:read('batteryPercent'),fuelLiters:read('fuelLiters'),distanceUnit:read('distanceUnit'),electricRangeKm:m.electricRangeKm(read('electricRangeRaw'),read('distanceUnit')),reportedRangeRaw:read('reportedRangeRaw'),fuelPercent:null,fuelRangeKm:null,electricPowerKw:null,regenerationPercent:null,simulationOnly:true,liveTelemetryVerified:false,vehicleOutputAllowed:false};}
 return {start:start,stop:stop,snapshot:snapshot,status:function(){return state;}};
}
module.exports={version:'0.18.0',createSession:createSession};
