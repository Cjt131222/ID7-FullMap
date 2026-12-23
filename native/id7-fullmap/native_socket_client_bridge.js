'use strict';
// v0.16.1 - private mock socket transport, not a vehicle client.
var net = require('net');
var mock = require('./native_mock_render_server');
var validator = require('./native_client_bridge');
function createBridge() {
    var server = mock.createServer();
    var validation = validator.createBridge();
    var socket, ready = false, closed = false, busy = false, ref = null;
    var buffer = Buffer.alloc(0), failure = null;
    function status() {
        return {connected: ready, layer: validation.getStatus().layer,
            simulationOnly:true, nativeOutputEnabled:false, vehicleOutputAllowed:false,
            factoryFallbackVerified:false, error:failure};
    }
    function fail(reason) {
        failure = reason; ready = false; ref = null; validation.disconnect();
        if (socket) socket.destroy();
    }
    function send(message) {
        if (!socket || socket.destroyed) throw Error('socket unavailable');
        socket.write(mock.encode(message));
    }
    function waitFor(predicate) {
        return new Promise(function(resolve,reject) {
            var deadline = Date.now()+2000;
            function poll() {
                if (failure || closed) return reject(Error(failure || 'closed'));
                if (predicate()) return resolve();
                if (Date.now() >= deadline) return reject(Error('mock acknowledgement timeout'));
                setTimeout(poll,10);
            }
            poll();
        });
    }
    async function start() {
        if (socket || closed || busy) throw Error('bridge is single-use');
        busy = true;
        try {
            var address = await server.start();
            if (closed) throw Error('closed');
            socket = net.createConnection(address);
            socket.on('error',function(){fail('socket-error');});
            socket.on('close',function(){fail('socket-closed');});
            socket.on('connect',function(){send({op:'hello',proto:1,app:'id7_private_fixture'});});
            socket.on('data',function(chunk){
                try {
                    buffer = Buffer.concat([buffer,chunk]);
                    while (buffer.length >= 4) {
                        var len = buffer.readUInt32LE(0);
                        if (len < 1 || len > 1048576) throw Error('frame length');
                        if (buffer.length < len+4) return;
                        if (buffer[4] !== 74) throw Error('frame type');
                        var m = JSON.parse(buffer.slice(5,len+4).toString('utf8'));
                        buffer = buffer.slice(len+4);
                        if (m.ev === 'hello' && m.proto === 1 && m.backend === 'offline-mock') ready = true;
                        if (m.ev === 'error' || m.ev === 'quarantine') return fail(m.ev);
                    }
                } catch(e) { fail('invalid-response'); }
            });
            await waitFor(function(){return ready;});
            validation.connect(); return status();
        } catch(e) { fail(e.message); throw e; } finally { busy = false; }
    }
    async function apply(plan, commands) {
        if (!ready || busy || closed) throw Error('bridge unavailable');
        busy = true;
        try {
            var result = validation.apply(plan,commands);
            if (!result.layer) {
                if (ref !== null) {
                    send({op:'set',ref:ref,visible:0});
                    send({op:'unhost',target:'map',into:''});
                    send({op:'drop',ref:ref});
                    await waitFor(function(){return server.snapshot().layers.length === 0;});
                    ref = null;
                }
                return status();
            }
            var layer = result.layer;
            if (ref === null) {
                ref = layer.ref;
                // Transparent fixture shader only; never actual cluster graphics.
                send({op:'layer',ref:ref,kind:'effect',target:'panel',klass:'overlay',x:0,y:0,w:1920,h:720,visible:0,exclusive:0,contend:0,fs:'void main(){gl_FragColor=vec4(0.0);}'});
            }
            Object.keys(layer.uniforms).forEach(function(name){
                var v = layer.uniforms[name];
                send({op:'uniform',ref:ref,name:name,v:[].concat(v).join(' ')});
            });
            send({op:'set',ref:ref,visible:1});
            await waitFor(function(){
                var layers = server.snapshot().layers;
                return layers.length === 1 && layers[0].ref === ref && layers[0].options.visible === 1 &&
                    Object.keys(layer.uniforms).every(function(name){return JSON.stringify(layers[0].uniforms[name]) === JSON.stringify([].concat(layer.uniforms[name]));});
            });
            return status();
        } catch(e) { fail(e.message); throw e; } finally { busy = false; }
    }
    async function close() {
        closed = true; ready = false; validation.disconnect();
        if (socket) socket.destroy();
        await server.close();
    }
    return {start:start,apply:apply,close:close,getStatus:status,
        snapshot:function(){return server.snapshot();},
        canConnectToVehicle:function(){return false;},canRenderOnVehicle:function(){return false;}};
}
module.exports = {version:'0.16.1',createBridge:createBridge};
