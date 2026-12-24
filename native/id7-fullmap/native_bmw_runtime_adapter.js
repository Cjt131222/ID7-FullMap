'use strict';
// Offline contract adapter. Only an explicitly supplied fixture is accepted.
var sourceModule = require('./native_bmw_telemetry_source');
function createAdapter(options) {
    options = options || {};
    var fixture = options.fixture;
    if (!fixture || fixture.simulationOnly !== true || typeof fixture.watch !== 'function') throw new Error('Simulation fixture required');
    var source = sourceModule.createSource(options), plan = source.getWatchPlan();
    var state = 'idle', generation = 0, timer = null, finish = null;
    var timeout = options.startTimeoutMs === undefined ? 2000 : options.startTimeoutMs;
    if (typeof timeout !== 'number' || !isFinite(timeout) || timeout <= 0 || timeout > 30000) throw new Error('Invalid startup timeout');
    function stop() {
        generation++; state = 'idle'; source.stop();
        if (timer !== null) clearTimeout(timer);
        timer = null;
        if (finish) { var done = finish; finish = null; done(false); }
    }
    function start() {
        if (state !== 'idle') return Promise.resolve(false);
        try { source.start(); } catch (e) { stop(); return Promise.resolve(false); }
        state = 'starting'; var token = ++generation;
        return new Promise(function(resolve) {
            finish = resolve; timer = setTimeout(stop, timeout);
            var jobs = plan.map(function(group) {
                var handlers = Object.create(null);
                group.fields.forEach(function(field) {
                    handlers[field] = function(payload) {
                        if (token !== generation || state !== 'active') return false;
                        try { return source.ingest(group.iface, field, payload); }
                        catch (e) { stop(); return false; }
                    };
                });
                return Promise.resolve().then(function() {
                    if (token !== generation) return null;
                    return fixture.watch(group.iface, group.instance, handlers);
                }).then(function(sub) {
                    if (token !== generation) return false;
                    return !!sub && !sub.error && sub.available === true && source.setAvailable(group.iface, true);
                });
            });
            Promise.all(jobs).then(function(results) {
                if (token !== generation) return;
                if (!results.every(function(ok) { return ok; })) { stop(); return; }
                clearTimeout(timer); timer = null; finish = null; state = 'active'; resolve(true);
            }).catch(function() { if (token === generation) stop(); });
        });
    }
    function snapshot() { try { return source.snapshot(); } catch(e) { stop(); throw e; } }
    return {start:start,stop:stop,snapshot:snapshot,status:function(){return state;},getWatchPlan:source.getWatchPlan,
        canConnectToVehicle:function(){return false;},canRenderOnVehicle:function(){return false;}};
}
module.exports = {version:'0.18.0',createAdapter:createAdapter};
