'use strict';
var assert = require('assert');
var bridge = require('./native_client_bridge');
var count = 0;
function test(name, fn) { fn(); count++; console.log('PASS ' + name); }
function plan() { return { simulationOnly:true, nativeOutputEnabled:false, vehicleOutputAllowed:false, offlineActive:true, state:'offline-active', quarantined:false }; }
function commands(create, theme, mode) {
    var values = [[1920,720],60,45,theme,mode,[0.2,0.4,0.8]];
    var names = ['u_resolution','u_speed','u_power','u_theme','u_bcMode','u_accent'];
    var result = names.map(function(name,i) { return {method:'uniform',args:['gauges',name,values[i]]}; });
    if (create) {
        result.unshift({method:'effect',ref:'gauges',args:[{target:'panel',klass:'overlay',x:0,y:0,w:1920,h:720,visible:false,exclusive:false,contend:false}]});
        result.push({method:'set',args:['gauges',{visible:true}]});
    }
    return result;
}
function fresh() { var b=bridge.createBridge(); b.connect(); return b; }
function active(b) { return b.apply(plan(),commands(true,0,0)); }
test('Disconnected by default',function(){var b=bridge.createBridge(); assert.strictEqual(b.apply(plan(),commands(true,0,0)).layer,null);});
test('Create and update numeric reference',function(){var b=fresh(),s=active(b); assert.strictEqual(typeof s.layer.ref,'number'); assert.strictEqual(b.apply(plan(),commands(false,1,2)).layer.ref,s.layer.ref);});
for(var t=0;t<5;t++) for(var m=0;m<6;m++) (function(t,m){test('Theme '+t+' BC '+m,function(){var b=fresh(),s=b.apply(plan(),commands(true,t,m)); assert.strictEqual(s.layer.uniforms.u_theme,t); assert.strictEqual(s.layer.uniforms.u_bcMode,m);});})(t,m);
test('Disconnect clears layer and rejects stale updates',function(){var b=fresh(),ref=active(b).layer.ref; assert.strictEqual(b.disconnect().layer,null); b.connect(); assert.strictEqual(b.apply(plan(),commands(false,0,0)).layer,null); assert.notStrictEqual(active(b).layer.ref,ref);});
test('Quarantine prevents reconnect',function(){var b=fresh(); active(b); assert.strictEqual(b.quarantine().layer,null); assert.strictEqual(b.connect().connected,false); assert.strictEqual(b.apply(plan(),commands(true,0,0)).layer,null);});
['simulationOnly','nativeOutputEnabled','vehicleOutputAllowed','offlineActive','quarantined','state'].forEach(function(key){test('Reject invalid '+key,function(){var b=fresh(); active(b); var p=plan(); p[key]=null; assert.strictEqual(b.apply(p,commands(false,0,0)).layer,null);});});
[[-1,161,NaN],[101,-1],[5,0.5],[6,1.5],[[1,2,3],[0,0]]].forEach(function(values,i){values.forEach(function(value){test('Reject invalid uniform '+(i+1),function(){var b=fresh(),c=commands(true,0,0); c[i+2].args[2]=value; assert.strictEqual(b.apply(plan(),c).layer,null);});});});
test('Reject malformed command',function(){var b=fresh(),c=commands(true,0,0); c[0].args[0].exclusive=true; assert.strictEqual(b.apply(plan(),c).layer,null);});
test('Reject incorrect command order',function(){var b=fresh(),c=commands(true,0,0),x=c[1]; c[1]=c[2]; c[2]=x; assert.strictEqual(b.apply(plan(),c).layer,null);});
test('Status and input isolation',function(){var b=fresh(),c=commands(true,0,0),s=b.apply(plan(),c); s.layer.uniforms.u_accent[0]=1; c[6].args[2][0]=1; assert.strictEqual(b.getStatus().layer.uniforms.u_accent[0],0.2);});
test('Vehicle output disabled',function(){var b=fresh(),s=active(b); assert.strictEqual(s.simulationOnly,true); assert.strictEqual(s.nativeOutputEnabled,false); assert.strictEqual(s.vehicleOutputAllowed,false); assert.strictEqual(s.factoryFallbackVerified,false); assert.strictEqual(b.canConnectToVehicle(),false); assert.strictEqual(b.canRenderOnVehicle(),false); assert.strictEqual(bridge.canConnectToVehicle(),false); assert.strictEqual(bridge.canRenderOnVehicle(),false);});
console.log(count+' tests passed');
