'use strict';
// v0.16.1: in-memory command translation only. No sockets or vehicle I/O.
var VERSION = '0.16.1';
var names = ['u_resolution','u_speed','u_power','u_theme','u_bcMode','u_accent'];
function createBridge() {
    var layer = null, nextRef = 1, connected = false, quarantined = false;
    function clear() { layer = null; }
    function status() {
        return { version: VERSION, connected: connected, quarantined: quarantined,
            layer: JSON.parse(JSON.stringify(layer)), simulationOnly: true,
            nativeOutputEnabled: false, vehicleOutputAllowed: false,
            factoryFallbackVerified: false };
    }
    function apply(plan, commands) {
        try {
            if (!connected || quarantined || !plan || plan.simulationOnly !== true ||
                plan.nativeOutputEnabled !== false || plan.vehicleOutputAllowed !== false ||
                plan.offlineActive !== true || plan.state !== 'offline-active' ||
                plan.quarantined !== false || !Array.isArray(commands)) throw Error('inactive');
            var creating = !layer;
            if (commands.length !== (creating ? 8 : 6)) throw Error('command count');
            var offset = creating ? 1 : 0;
            if (creating) {
                var c = commands[0], o = c.args[0];
                if (c.method !== 'effect' || c.ref !== 'gauges' || o.target !== 'panel' ||
                    o.klass !== 'overlay' || o.x !== 0 || o.y !== 0 || o.w !== 1920 || o.h !== 720 ||
                    o.visible !== false || o.exclusive !== false || o.contend !== false) throw Error('effect');
                var last = commands[7];
                if (last.method !== 'set' || last.args[0] !== 'gauges' || last.args[1].visible !== true) throw Error('visibility');
            }
            var uniforms = {};
            names.forEach(function(name, i) {
                var c = commands[i + offset];
                if (c.method !== 'uniform' || c.args[0] !== 'gauges' || c.args[1] !== name) throw Error('uniform');
                var value = c.args[2];
                // Backend emits one-element arrays for scalar uniforms.
                // Retain scalar fixture compatibility; validate after normalization.
                if (i >= 1 && i <= 4 && Array.isArray(value)) {
                    if (value.length !== 1) throw Error('scalar uniform length');
                    value = value[0];
                }
                uniforms[name] = value;
            });
            function number(v, max) { return typeof v === 'number' && isFinite(v) && v >= 0 && v <= max; }
            var r = uniforms.u_resolution, a = uniforms.u_accent;
            if (!Array.isArray(r) || r.length !== 2 || r[0] !== 1920 || r[1] !== 720 ||
                !number(uniforms.u_speed,160) || !number(uniforms.u_power,100) ||
                !number(uniforms.u_theme,4) || Math.floor(uniforms.u_theme) !== uniforms.u_theme ||
                !number(uniforms.u_bcMode,5) || Math.floor(uniforms.u_bcMode) !== uniforms.u_bcMode ||
                !Array.isArray(a) || a.length !== 3 || !a.every(function(v){return number(v,1);})) throw Error('values');
            layer = { ref: creating ? nextRef++ : layer.ref, visible: true,
                uniforms: JSON.parse(JSON.stringify(uniforms)) };
        } catch (e) { clear(); }
        return status();
    }
    return { apply: apply, getStatus: status,
        connect: function(){ clear(); connected = !quarantined; return status(); },
        disconnect: function(){ clear(); connected = false; return status(); },
        quarantine: function(){ clear(); connected = false; quarantined = true; return status(); },
        canConnectToVehicle: disabled, canRenderOnVehicle: disabled };
}
function disabled(){return false;}
module.exports = {version: VERSION, createBridge: createBridge,
    canConnectToVehicle: disabled, canRenderOnVehicle: disabled};
