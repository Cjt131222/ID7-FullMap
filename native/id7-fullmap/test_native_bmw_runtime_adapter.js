'use strict';
var assert = require('assert'), mod = require('./native_bmw_runtime_adapter');
var count = 0;
function eq(a,b){assert.strictEqual(a,b);count++;}
function fixture(mode){var calls=[];return {simulationOnly:true,calls:calls,watch:function(i,n,h){calls.push({i:i,n:n,h:h});if(mode==='throw')throw Error('fixture');if(mode==='reject')return Promise.reject(Error('fixture'));if(mode==='hang')return new Promise(function(){});return Promise.resolve({available:mode!=='missing',error:mode==='error'});}};}
function make(f){return mod.createAdapter({fixture:f,startTimeoutMs:30,clock:function(){return 100;}});}
var f=fixture(), a=make(f), old;
assert.throws(function(){mod.createAdapter({});});count++;
assert.throws(function(){mod.createAdapter({fixture:{watch:function(){}}});});count++;
eq(a.status(),'idle');eq(a.canConnectToVehicle(),false);eq(a.canRenderOnVehicle(),false);
a.start().then(function(ok){eq(ok,true);eq(a.status(),'active');eq(f.calls.length,6);f.calls.forEach(function(c){eq(c.n,'1');});old=f.calls.filter(function(c){return c.i==='de.bmw.infotainment.vehicle.Vehicle2';})[0].h.statusCarSpeed2;eq(old({speedVehicleCentreOfGravity:6400}),true);eq(a.snapshot().values.speedKmh,100);eq(a.snapshot().vehicleOutputAllowed,false);return a.start();}).then(function(ok){eq(ok,false);a.stop();eq(a.status(),'idle');eq(old({speedVehicleCentreOfGravity:6400}),false);eq(a.snapshot().values.speedKmh,undefined);return a.start();}).then(function(ok){eq(ok,true);eq(old({speedVehicleCentreOfGravity:6400}),false);a.stop();return ['throw','reject','missing','error','hang'].reduce(function(p,m){return p.then(function(){var b=make(fixture(m));return b.start().then(function(ok){eq(ok,false);eq(b.status(),'idle');eq(b.snapshot().running,false);});});},Promise.resolve());}).then(function(){var b=make(fixture('hang')), p=b.start();b.stop();return p.then(function(ok){eq(ok,false);eq(b.status(),'idle');});}).then(function(){console.log(count+' assertions passed');}).catch(function(e){console.error(e);process.exitCode=1;});
