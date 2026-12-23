'use strict';
// v0.16.2: offline-only BMW telemetry pipeline. Never authorizes rendering.
var adapterModule = require('./native_bmw_subscription_adapter');
var REQUIRED = ['speedKmh', 'gear'];
var UNVERIFIED = ['fuelPercent','batteryPercent','fuelRangeKm','electricRangeKm',
    'powerPercent','regenerationPercent','electricPowerKw','driveMode','warningActive'];
function createPipeline(options) {
    var adapter = adapterModule.createAdapter(options || {});
    var generation = 0, state = 'stopped', reason = 'not-started';
    function stop() {
        generation++; adapter.stop(); state = 'stopped'; reason = 'stopped';
    }
    function start() {
        if (state !== 'stopped' && state !== 'failed') return Promise.resolve(false);
        var token = ++generation;
        state = 'starting'; reason = 'subscriptions-pending';
        return Promise.resolve().then(function() {
            if (token !== generation) return false;
            return adapter.start();
        }).then(function(ok) {
            if (token !== generation) return false;
            state = ok ? 'running' : 'failed';
            reason = ok ? null : 'subscription-failure';
            if (!ok) adapter.stop();
            return ok === true;
        }).catch(function() {
            if (token === generation) { adapter.stop(); state = 'failed'; reason = 'subscription-failure'; }
            return false;
        });
    }
    function snapshot() {
        var s = null;
        if (state === 'running') {
            try { s = adapter.snapshot(); }
            catch (e) { adapter.stop(); state = 'failed'; reason = 'source-failure'; }
            if (s && !s.running) { adapter.stop(); state = 'failed'; reason = 'source-stopped'; s = null; }
        }
        var values = s ? s.values : {};
        var missing = REQUIRED.filter(function(k) { return !Object.prototype.hasOwnProperty.call(values,k); });
        var ready = !!(s && s.conditionKnown && s.vehicleReady);
        return {version:'0.16.2',state:state,reason:reason,
            timestamp:s ? s.timestamp : null, values:values,timestamps:s ? s.timestamps : {},
            stale:s ? s.stale : [],missingRequired:missing,unverifiedSignals:UNVERIFIED.slice(),
            condition:s ? s.condition : null,conditionKnown:!!(s && s.conditionKnown),
            vehicleReady:ready,ignitionOn:!!(s && s.ignitionOn),
            basicTelemetryReady:ready && missing.length === 0,
            warningStatusKnown:false,subscriptionHealthVerified:false,
            simulationOnly:true,liveTelemetryVerified:false,nativeOutputEnabled:false,
            vehicleOutputAllowed:false,customDisplayAllowed:false,factoryFallbackRequired:true,
            factoryFallbackVerified:false,factoryFallbackExecuted:false};
    }
    function emit(iface,field,payload) { return state === 'running' && adapter.emit(iface,field,payload); }
    function setAvailable(iface,value) { return state === 'running' && adapter.setAvailable(iface,value); }
    function failWatch(iface,value) { return (state === 'stopped' || state === 'failed') && adapter.failWatch(iface,value); }
    return {start:start,stop:stop,snapshot:snapshot,emit:emit,setAvailable:setAvailable,
        failWatch:failWatch,getWatchPlan:adapter.getWatchPlan,
        canConnectToVehicle:function(){return false;},canRenderOnVehicle:function(){return false;}};
}
module.exports = {version:'0.16.2',createPipeline:createPipeline};
