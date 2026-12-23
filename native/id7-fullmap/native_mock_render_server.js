'use strict';
// v0.16.1: offline protocol fixture. Never binds the vehicle socket.
var net = require('net');
var fs = require('fs');
var os = require('os');
var path = require('path');
// host_layers is advertised solely to exercise unhost cleanup; host is refused.
var MAX = 1024 * 1024;
function encode(obj) {
    var body = Buffer.from(JSON.stringify(obj), 'utf8');
    var out = Buffer.alloc(body.length + 5);
    out.writeUInt32LE(body.length + 1, 0);
    out[4] = 74;
    body.copy(out, 5);
    return out;
}
function createServer() {
    var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'id7-mock-'));
    var socketPath = path.join(dir, 'render.sock');
    var peers = new Map();
    var history = [];
    var started = false, closed = false;
    function send(sock, obj) { if (!sock.destroyed) sock.write(encode(obj)); }
    function handle(sock, peer, m) {
        if (!m || typeof m !== 'object' || typeof m.op !== 'string') return sock.destroy();
        if (history.length >= 4096) history.shift();
        history.push(JSON.parse(JSON.stringify(m)));
        function refuse(reason) { send(sock, {ev:'error', op:m.op, ref:m.ref, reason:reason}); }
        if (!peer.hello) {
            if (m.op !== 'hello' || m.proto !== 1 || typeof m.app !== 'string' || !m.app) return sock.destroy();
            peer.hello = true;
            send(sock, {ev:'hello', proto:1, backend:'offline-mock', targets:'panel map', host_layers:1});
            return;
        }
        if (peer.quarantine) return;
        var validRef = Number.isSafeInteger(m.ref) && m.ref > 0;
        if (m.op === 'layer') {
            if (!validRef || peer.layers.has(m.ref) || peer.layers.size >= 64 || m.kind !== 'effect' || m.target !== 'panel' || typeof m.fs !== 'string' || !m.fs) return refuse('invalid-layer');
            peer.layers.set(m.ref, {options:m, uniforms:Object.create(null)});
            send(sock, {ev:'layer', ref:m.ref, state:m.visible === 0 ? 'hidden' : 'shown', reason:'mock-only'});
        } else if (m.op === 'uniform') {
            var layer = peer.layers.get(m.ref);
            var widths = {u_resolution:2,u_speed:1,u_power:1,u_theme:1,u_bcMode:1,u_accent:3};
            if (!layer || !Object.prototype.hasOwnProperty.call(widths,m.name) || typeof m.v !== 'string' || !m.v.trim()) return refuse('invalid-uniform');
            var values = m.v.trim().split(/\s+/).map(Number);
            if (values.length !== widths[m.name] || !values.every(Number.isFinite)) return refuse('invalid-uniform-values');
            layer.uniforms[m.name] = values;
        } else if (m.op === 'set') {
            var existing = peer.layers.get(m.ref);
            // This fixture supports visibility only, not arbitrary render state.
            if (!existing || (m.visible !== 0 && m.visible !== 1) ||
                Object.keys(m).some(function(k) { return ['op','ref','visible'].indexOf(k) < 0; })) return refuse('invalid-set');
            existing.options.visible = m.visible;
            send(sock, {ev:'layer', ref:m.ref, state:m.visible ? 'shown' : 'hidden', reason:'mock-set'});
        } else if (m.op === 'unhost') {
            // Idempotent cleanup; this fixture does not implement map hosting.
            if (m.target !== 'map' || (m.into !== '' && m.into !== 'panel')) return refuse('invalid-unhost');
            send(sock, {ev:'host', target:'map', into:'', reason:'mock-unhost'});
        } else if (m.op === 'drop') {
            if (!peer.layers.delete(m.ref)) return refuse('unknown-layer');
            send(sock, {ev:'layer', ref:m.ref, state:'hidden', reason:'mock-drop'});
        } else if (m.op === 'status') {
            send(sock, {ev:'status', text:'offline mock only'});
        } else { refuse('unsupported-mock-operation'); }
    }
    var server = net.createServer(function(sock) {
        if (peers.size >= 8) return sock.destroy();
        var peer = {hello:false, quarantine:false, layers:new Map(), buffer:Buffer.alloc(0)};
        peers.set(sock, peer);
        sock.on('error', function() {});
        sock.on('close', function() { peers.delete(sock); });
        sock.on('data', function(chunk) {
            peer.buffer = Buffer.concat([peer.buffer, chunk]);
            while (peer.buffer.length >= 4) {
                var len = peer.buffer.readUInt32LE(0);
                if (len < 1 || len > MAX) return sock.destroy();
                if (peer.buffer.length < len + 4) return;
                if (peer.buffer[4] !== 74) return sock.destroy();
                var m;
                try { m = JSON.parse(peer.buffer.slice(5, len + 4).toString('utf8')); }
                catch (e) { return sock.destroy(); }
                peer.buffer = peer.buffer.slice(len + 4);
                handle(sock, peer, m);
                if (sock.destroyed) return;
            }
        });
    });
    function start() {
        return new Promise(function(resolve, reject) {
            if (started || closed) return reject(new Error('server already used'));
            started = true;
            server.once('error', reject);
            server.listen(socketPath, function() {
                server.removeListener('error', reject);
                resolve(socketPath);
            });
        });
    }
    function disconnect() {
        // Revoke mock layer ownership synchronously before closing sockets.
        // Socket close events may arrive after server.close() completes.
        peers.forEach(function(p,s) {
            p.quarantine = true;
            p.layers.clear();
            s.destroy();
        });
        peers.clear();
    }
    function quarantine() {
        peers.forEach(function(p,s) {
            p.quarantine = true;
            p.layers.clear();
            send(s, {ev:'quarantine', reason:'mock-quarantine'});
        });
    }
    function snapshot() {
        var layers = [];
        peers.forEach(function(p) { p.layers.forEach(function(l,r) { layers.push({ref:r, options:l.options, uniforms:l.uniforms}); }); });
        return JSON.parse(JSON.stringify({connections:peers.size,layers:layers,history:history,simulationOnly:true,vehicleOutputAllowed:false}));
    }
    function close() {
        return new Promise(function(resolve,reject) {
            if (closed) return resolve();
            closed = true;
            disconnect();
            function cleanup() {
                try { if (fs.existsSync(socketPath)) fs.unlinkSync(socketPath); fs.rmdirSync(dir); resolve(); }
                catch(e) { reject(e); }
            }
            if (server.listening) server.close(cleanup); else cleanup();
        });
    }
    return {start:start, close:close, disconnect:disconnect, quarantine:quarantine, snapshot:snapshot, socketPath:socketPath, simulationOnly:true, vehicleOutputAllowed:false};
}
module.exports = {version:'0.16.1',createServer:createServer,encode:encode};
