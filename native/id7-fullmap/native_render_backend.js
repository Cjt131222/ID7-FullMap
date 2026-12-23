'use strict';
// ID7-FullMap v0.16.1 - offline shader command planning only.
var VERSION = '0.16.1';
var safety = require('./native_safety_guard');
var binding = require('./native_shader_binding');

function createBackend(options) {
    options = options || {};
    var clock = options.clock || Date.now;
    var guard = safety.createGuard();
    var running = false, quarantined = false, active = false;
    var commands = [], lastReason = 'not-started';

    function cleanup(reason) {
        // Preserve pending cleanup across repeated inactive evaluations.
        if (active) {
            commands = [
                { method: 'set', args: ['gauges', { visible: false }] },
                { method: 'unhost', args: ['map'] },
                { method: 'drop', args: ['gauges'] }
            ];
        } else if (!commands.length || commands[0].method !== 'set') {
            commands = [];
        }
        active = false;
        lastReason = reason;
    }
    function start() {
        if (!running) {
            guard = safety.createGuard();
            running = true;
            lastReason = 'awaiting-recovery';
        }
        return getStatus();
    }
    function stop() {
        cleanup('stopped'); running = false; return getStatus();
    }
    function disconnect() {
        cleanup('disconnected'); guard = safety.createGuard(); return getStatus();
    }
    function quarantine() {
        quarantined = true; cleanup('quarantined'); return getStatus();
    }
    function validNumber(v, max) {
        return typeof v === 'number' && isFinite(v) && v >= 0 && v <= max;
    }
    function update(input) {
        input = input || {};
        if (input.quarantined === true) quarantined = true;
        var result = guard.evaluate(Object.assign({}, input, {
            connected: running && input.connected === true,
            quarantined: quarantined
        }), clock());
        if (!running || !result.offlineReady) {
            cleanup(result.reason || 'not-running'); return getStatus();
        }
        var values = input.values || {};
        var prefs = input.shaderPreferences || {};
        var uniforms;
        try {
            if (!validNumber(values.speedKmh, 350) ||
                !validNumber(values.fuelPercent, 100) ||
                !validNumber(values.batteryPercent, 100)) {
                throw new Error('Invalid telemetry');
            }
            uniforms = binding.bindUniforms({
                u_speed: values.speedKmh / 1.609344,
                u_power: values.powerPercent,
                u_theme: prefs.theme,
                u_bcMode: prefs.bcMode,
                u_accent: prefs.accent
            });
        } catch (e) {
            cleanup('invalid-gauge-values');
            guard = safety.createGuard(); return getStatus();
        }
        commands = [];
        if (!active) {
            // Symbolic plan, not an executable effect: no shader source supplied.
            commands.push({ method: 'effect', ref: 'gauges', args: [{
                target: 'panel', klass: 'overlay', x: 0, y: 0,
                w: 1920, h: 720, visible: false,
                exclusive: false, contend: false
            }] });
        }
        ['u_resolution', 'u_speed', 'u_power', 'u_theme', 'u_bcMode', 'u_accent']
            .forEach(function (name) {
                commands.push({ method: 'uniform', args: ['gauges', name, uniforms[name]] });
            });
        if (!active) commands.push({ method: 'set', args: ['gauges', { visible: true }] });
        active = true; lastReason = null; return getStatus();
    }
    function getCommands() { return JSON.parse(JSON.stringify(commands)); }
    function getStatus() {
        return {
            version: VERSION, running: running,
            state: active ? 'offline-active' : 'offline-fallback',
            reason: lastReason, quarantined: quarantined,
            commandCount: commands.length, offlineActive: active,
            simulationOnly: true, nativeOutputEnabled: false,
            vehicleOutputAllowed: false, factoryFallbackRequired: true,
            factoryFallbackVerified: false, factoryFallbackExecuted: false
        };
    }
    return { start: start, stop: stop, disconnect: disconnect,
        quarantine: quarantine, update: update, getCommands: getCommands,
        getStatus: getStatus, canConnectToVehicle: disabled, canRenderOnVehicle: disabled };
}
function disabled() { return false; }
module.exports = { version: VERSION, createBackend: createBackend,
    canConnectToVehicle: disabled, canRenderOnVehicle: disabled };
