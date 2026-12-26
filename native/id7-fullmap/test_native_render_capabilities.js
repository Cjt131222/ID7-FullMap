'use strict';
var a=require('assert'), m=require('./native_render_capabilities'), n=0;
function eq(x,y){a.strictEqual(x,y);n++;}
function reject(k,v){var p=m.fixture();p[k]=v;var r=m.validate(p);eq(r.valid,false);eq(r.errors.indexOf(k)>=0,true);eq(r.vehicleOutputAllowed,false);}
eq(m.validate(m.fixture()).valid,true);
[null,undefined,0,'fixture',[],{}].forEach(function(p){eq(m.validate(p).valid,false);});
reject('protocol',4);reject('transport','vehicle');reject('width',1088);reject('height',480);reject('themes',6);reject('bcModes',5);reject('simulationOnly',false);reject('vehicleOutputAllowed',true);
['panel','map','fallback'].forEach(function(k){['x','y','w','h'].forEach(function(f){var p=m.fixture();p[k][f]++;eq(m.validate(p).valid,false);});reject(k,null);});
var p=m.fixture();p.map.x=0;eq(m.fixture().map.x,144);
var r=m.validate(m.fixture());eq(r.hardwareVerified,false);eq(r.nativeOutputEnabled,false);eq(r.factoryFallbackRequired,true);eq(r.factoryFallbackVerified,false);eq(m.canConnectToVehicle(),false);eq(m.canRenderOnVehicle(),false);
console.log(n+' assertions passed');
