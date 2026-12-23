'use strict';
var assert = require('assert');
var m = require('./native_bmw_bc_mapping');
var a = 'IndicatorSteeringColumn', b = 'IndicatorSteeringColumnComplete', iface = 'de.bmw.body.Light';
var t = m.createTracker(), n = 0;
function eq(x,y) { assert.strictEqual(x,y); n++; }
function feed(raw,time,event) { return t.ingest(iface,event || a,{operationColumnStalks:raw},time); }
eq(feed(64,0),false); eq(feed(0,10),false); // startup held
for(var i=0;i<6;i++) { var start=1000+i*1000; eq(feed(65,start),false); eq(feed(1,start+100),true); eq(t.snapshot().mode,(i+1)%6); }
eq(feed(0,7000,b),false); eq(feed(64,7100),false); eq(feed(64,7110,b),false); eq(feed(0,7200),true); eq(feed(0,7210,b),false);
eq(feed(64,8000),false); eq(feed(0,9300),false);
eq(feed(64,9400),false); eq(feed(255,9450),false); eq(feed(0,9500),false);
eq(feed(64,9600),false); eq(feed(0,9599),false); eq(feed(0,9700),false);
[0,1,2,4,8,32,128].forEach(function(v){eq(m.decode(iface,a,{operationColumnStalks:v}).pressed,false);});
[-1,255,64.5,NaN,'64',null].forEach(function(v){eq(m.decode(iface,a,{operationColumnStalks:v}),null);});
eq(m.decode(iface,a,{operationColumnStalks:64,statusPushButtonMainBeamAssistant:'PRESSED'}).blocked,true);
eq(t.snapshot().vehicleOutputAllowed,false); eq(t.snapshot().liveButtonVerified,false); eq(t.snapshot().acceptedClicks,7);
console.log(n+' assertions passed');
