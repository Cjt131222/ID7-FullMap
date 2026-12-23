'use strict';
var assert = require('assert');
var bridge = require('./native_socket_client_bridge');
var count = 0;
function plan() { return {simulationOnly:true,nativeOutputEnabled:false,vehicleOutputAllowed:false,offlineActive:true,state:'offline-active',quarantined:false}; }
function commands(create,t,m,speed) {
    var names=['u_resolution','u_speed','u_power','u_theme','u_bcMode','u_accent'];
    var values=[[1920,720],[speed],[45],[t],[m],[0.2,0.4,0.8]];
    var c=names.map(function(n,i){return {method:'uniform',args:['gauges',n,values[i]]};});
    if(create){c.unshift({method:'effect',ref:'gauges',args:[{target:'panel',klass:'overlay',x:0,y:0,w:1920,h:720,visible:false,exclusive:false,contend:false}]});c.push({method:'set',args:['gauges',{visible:true}]});}
    return c;
}
function pass(name){count++;console.log('PASS '+name);}
async function main(){
    var b=bridge.createBridge();
    try {
        assert.strictEqual(b.getStatus().connected,false);
        await b.apply(plan(),commands(true,0,0,60)).then(function(){throw Error('accepted before start');},function(e){assert.strictEqual(e.message,'bridge unavailable');});
        pass('Disconnected startup');
        assert.strictEqual((await b.start()).connected,true);pass('Private socket handshake');
        var first=await b.apply(plan(),commands(true,0,0,60));
        var ref=first.layer.ref;assert.strictEqual(typeof ref,'number');pass('Numeric reference');
        for(var t=0;t<5;t++) for(var m=0;m<6;m++){
            var speed=60+t*6+m;
            var result=await b.apply(plan(),commands(false,t,m,speed));
            var layers=b.snapshot().layers;assert.strictEqual(layers.length,1);
            assert.strictEqual(layers[0].ref,ref);assert.strictEqual(result.layer.ref,ref);
            assert.strictEqual(layers[0].options.visible,1);
            assert.deepStrictEqual(layers[0].uniforms,{u_resolution:[1920,720],u_speed:[speed],u_power:[45],u_theme:[t],u_bcMode:[m],u_accent:[0.2,0.4,0.8]});
            pass('Theme '+t+' BC '+m);
        }
        var invalid=commands(false,0,0,161);
        assert.strictEqual((await b.apply(plan(),invalid)).layer,null);assert.strictEqual(b.snapshot().layers.length,0);pass('Invalid speed clears remote layer');
        var fresh=await b.apply(plan(),commands(true,0,0,40));assert.notStrictEqual(fresh.layer.ref,ref);pass('Fresh reference after cleanup');
        var p=plan();p.vehicleOutputAllowed=true;
        assert.strictEqual((await b.apply(p,commands(false,0,0,40))).layer,null);assert.strictEqual(b.snapshot().layers.length,0);pass('Unsafe plan clears remote layer');
        var status=b.getStatus();assert.strictEqual(status.simulationOnly,true);assert.strictEqual(status.nativeOutputEnabled,false);assert.strictEqual(status.vehicleOutputAllowed,false);assert.strictEqual(status.factoryFallbackVerified,false);assert.strictEqual(b.canConnectToVehicle(),false);assert.strictEqual(b.canRenderOnVehicle(),false);pass('Vehicle output disabled');
    } finally {await b.close();}
    assert.strictEqual(b.getStatus().connected,false);
    await b.start().then(function(){throw Error('restarted closed bridge');},function(e){assert.strictEqual(e.message,'bridge is single-use');});pass('Close and restart rejection');
    console.log(count+' tests passed');
}
main().catch(function(e){console.error(e.stack);process.exitCode=1;});
