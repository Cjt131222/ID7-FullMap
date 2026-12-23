'use strict';
// v0.16.1: upstream client protocol integration, private socket only.
var assert = require('assert');
var fs = require('fs');
var mock = require('./native_mock_render_server');
var ClusterRender = require('./cluster_render_client').ClusterRender;
var server = mock.createServer();
var client;
var checks = 0;
function check(value, message) { assert.ok(value, message); checks++; }
function waitFor(predicate, label) {
    return new Promise(function(resolve, reject) {
        var deadline = Date.now() + 5000;
        function poll() {
            try {
                if (predicate()) return resolve();
                if (Date.now() >= deadline) return reject(new Error('Timeout: ' + label));
                setTimeout(poll, 10);
            } catch (e) { reject(e); }
        }
        poll();
    });
}
function layer(ref) {
    return server.snapshot().layers.filter(function(l) { return l.ref === ref; })[0];
}
function effect() {
    return client.effect({target:'panel', klass:'overlay', x:0, y:0, w:1920, h:720,
        exclusive:false, contend:false, fs:'void main(){gl_FragColor=vec4(0.0);}'});
}
async function run() {
    var socketPath = await server.start();
    check(socketPath === server.socketPath && socketPath !== '/dev/shm/cluster-render/render.sock', 'private socket');
    client = new ClusterRender('id7_fullmap_offline_test', socketPath);
    var readyCount = 0, disconnectCount = 0, quarantineCount = 0, refused = [];
    client.on('ready', function() { readyCount++; });
    client.on('disconnected', function() { disconnectCount++; });
    client.on('quarantine', function(reason) { if (reason) quarantineCount++; });
    client.on('refused', function(op, ref, reason) { refused.push({op:op,ref:ref,reason:reason}); });
    client.connect();
    await waitFor(function() { return readyCount === 1; }, 'handshake');
    check(client.ready && client.backend === 'offline-mock', 'mock handshake');
    var ref = effect();
    check(Number.isSafeInteger(ref) && ref > 0, 'numeric reference');
    var uniforms = {u_resolution:[1920,720],u_speed:[54],u_power:[42],u_theme:[4],u_bcMode:[5],u_accent:[0.2,0.4,0.8]};
    Object.keys(uniforms).forEach(function(name) { client.uniform(ref,name,uniforms[name]); });
    await waitFor(function() { var l = layer(ref); return l && Object.keys(l.uniforms).length === 6; }, 'six uniforms');
    Object.keys(uniforms).forEach(function(name) { assert.deepStrictEqual(layer(ref).uniforms[name], uniforms[name]); checks++; });
    client.uniform(ref,'u_speed',[65]);
    await waitFor(function() { return layer(ref).uniforms.u_speed[0] === 65; }, 'speed update');
    check(server.snapshot().layers.length === 1, 'update preserves reference');
    client.uniform(ref,'u_speed',[1,2]);
    await waitFor(function() { return refused.length === 1; }, 'invalid uniform refusal');
    check(layer(ref).uniforms.u_speed[0] === 65, 'invalid uniform not applied');
    // Remove retained state before reconnect; the upstream client otherwise replays it.
    client.drop(ref);
    await waitFor(function() { return !layer(ref); }, 'drop');
    check(server.snapshot().layers.length === 0, 'layer removed');
    var stale = effect();
    await waitFor(function() { return !!layer(stale); }, 'second layer');
    client.once('disconnected', function() { client.drop(stale); });
    server.disconnect();
    await waitFor(function() { return readyCount === 2; }, 'reconnect');
    check(disconnectCount === 1, 'disconnect event');
    check(!layer(stale) && server.snapshot().layers.length === 0, 'no stale replay after explicit drop');
    var fresh = effect();
    check(fresh > stale, 'fresh reference');
    await waitFor(function() { return !!layer(fresh); }, 'fresh layer');
    server.quarantine();
    await waitFor(function() { return quarantineCount === 1; }, 'quarantine');
    check(server.snapshot().layers.length === 0, 'quarantine clears layers');
    client.drop(fresh);
    var blocked = effect();
    client.uniform(blocked,'u_speed',[30]);
    // A status request is also blocked by the upstream client during quarantine.
    await new Promise(function(resolve) { setTimeout(resolve,100); });
    check(!layer(blocked), 'quarantined layer not transmitted');
    client.drop(blocked);
    check(server.snapshot().simulationOnly && !server.snapshot().vehicleOutputAllowed, 'offline flags');
}
run().then(function() {
    client.close();
    return server.close();
}).then(function() {
    check(!fs.existsSync(server.socketPath), 'socket removed');
    console.log('Mock render server: ' + checks + ' assertions passed');
}).catch(function(err) {
    if (client) client.close();
    server.close().then(function() { console.error(err.stack); process.exitCode = 1; }, function(cleanup) { console.error(err.stack, cleanup.stack); process.exitCode = 1; });
});
