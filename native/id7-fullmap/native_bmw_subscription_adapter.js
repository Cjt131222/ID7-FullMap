'use strict';
// v0.16.2: isolated MGU-style subscription fixture. No external provider accepted.
var sourceModule = require('./native_bmw_telemetry_source');
function createAdapter(options) {
    options = options || {};
    var source = sourceModule.createSource(options);
    var plan = source.getWatchPlan();
    var generation = 0, running = false, watches = Object.create(null);
    var failed = Object.create(null), pending = null;
    // Private mock of ctx.signals.watch(iface, instance, handlers, log).
    var ctx = {signals:{watch:function(iface, instance, handlers) {
        if (instance !== '1' || watches[iface]) return Promise.reject(new Error('Invalid watch'));
        if (failed[iface]) return Promise.reject(new Error('Fixture subscription failure'));
        var sub = {available:true, handlers:handlers};
        watches[iface] = sub;
        return Promise.resolve(sub);
    }}};
    function stop() {
        generation++; running = false; watches = Object.create(null);
        pending = null; source.stop();
    }
    function start() {
        if (running || pending) return Promise.reject(new Error('Already started'));
        source.start(); running = true;
        var token = ++generation;
        var jobs = plan.map(function(group) {
            var handlers = {};
            group.fields.forEach(function(field) {
                handlers[field] = function(payload) {
                    if (!running || token !== generation) return false;
                    try { return source.ingest(group.iface, field, payload); }
                    catch (e) { stop(); return false; }
                };
            });
            return ctx.signals.watch(group.iface, group.instance, handlers).then(function(sub) {
                if (!running || token !== generation) return false;
                return source.setAvailable(group.iface, sub.available === true);
            }, function() {
                if (running && token === generation) source.setAvailable(group.iface, false);
                return false;
            });
        });
        pending = Promise.all(jobs).then(function(results) {
            if (token !== generation) return false;
            pending = null;
            if (!results.every(function(ok){return ok;})) { stop(); return false; }
            return true;
        }).catch(function(e) { if (token === generation) stop(); throw e; });
        return pending;
    }
    function fixtureCallback(iface, field) {
        var sub = watches[iface];
        return sub && Object.prototype.hasOwnProperty.call(sub.handlers,field) ? sub.handlers[field] : null;
    }
    function emit(iface, field, payload) {
        var cb = fixtureCallback(iface, field);
        return cb ? cb(payload) : false;
    }
    function setAvailable(iface, value) {
        if (!running || !watches[iface] || typeof value !== 'boolean') return false;
        try { var ok = source.setAvailable(iface,value); if (ok) watches[iface].available = value; return ok; }
        catch (e) { stop(); return false; }
    }
    function failWatch(iface, value) {
        if (running || typeof value !== 'boolean' || !plan.some(function(g){return g.iface === iface;})) return false;
        failed[iface] = value; return true;
    }
    function snapshot() { try { return source.snapshot(); } catch(e) { stop(); throw e; } }
    return {start:start,stop:stop,emit:emit,setAvailable:setAvailable,failWatch:failWatch,
        fixtureCallback:fixtureCallback,snapshot:snapshot,getWatchPlan:source.getWatchPlan,
        canConnectToVehicle:function(){return false;},canRenderOnVehicle:function(){return false;}};
}
module.exports = {version:'0.16.2',createAdapter:createAdapter};
