'use strict';
// v0.16.1 - isolated mock transport only. Single-use lifecycle.
var backendModule = require('./native_render_backend');
var socketModule = require('./native_socket_client_bridge');
function disabled() { return false; }
function createPipeline(options) {
    options = options || {};
    var backend = backendModule.createBackend({clock:options.clock || Date.now});
    var bridge = socketModule.createBridge();
    var running = false, used = false, terminal = false, busy = false;
    var quarantined = false, reason = 'not-started';
    function status() {
        var b = backend.getStatus(), c = bridge.getStatus();
        var active = running && !busy && !terminal && c.connected && b.offlineActive && !!c.layer;
        return {version:'0.16.1', running:running && c.connected, connected:c.connected && !terminal,
            offlineActive:active, state:active?'offline-active':'offline-fallback',
            reason:reason, quarantined:quarantined, terminal:terminal, busy:busy,
            backend:b, client:c, simulationOnly:true, nativeOutputEnabled:false,
            vehicleOutputAllowed:false, factoryFallbackRequired:true,
            factoryFallbackVerified:false, factoryFallbackExecuted:false};
    }
    async function shutdown(why) {
        terminal = true; running = false; reason = why;
        backend.stop(); await bridge.close();
    }
    async function start() {
        if (used || terminal || busy) throw Error('pipeline is single-use');
        used = true; busy = true;
        try { await bridge.start(); backend.start(); running = true; reason = 'awaiting-recovery'; }
        catch(e) { await shutdown('startup-error'); throw e; }
        finally { busy = false; }
        return status();
    }
    async function update(input) {
        if (busy) throw Error('operation in progress');
        if (!running || terminal) return status();
        busy = true;
        try {
            input = input || {};
            if (input.quarantined === true) {
                quarantined = true; backend.quarantine(); await shutdown('quarantined');
            } else if (input.connected !== true || !bridge.getStatus().connected) {
                await shutdown('disconnected');
            } else {
                var plan = backend.update(input);
                var result = await bridge.apply(plan, backend.getCommands());
                reason = plan.reason;
                if (!result.connected || (plan.offlineActive !== !!result.layer)) {
                    await shutdown('client-rejected-plan');
                }
            }
        } catch(e) { await shutdown('pipeline-error'); throw e; }
        finally { busy = false; }
        return status();
    }
    async function stop() {
        if (busy) throw Error('operation in progress');
        if (!terminal) { busy = true; try { await shutdown('stopped'); } finally { busy = false; } }
        return status();
    }
    return {start:start,update:update,stop:stop,getStatus:status,
        snapshot:function(){return bridge.snapshot();},canConnectToVehicle:disabled,canRenderOnVehicle:disabled};
}
module.exports = {version:'0.16.1',createPipeline:createPipeline,canConnectToVehicle:disabled,canRenderOnVehicle:disabled};
