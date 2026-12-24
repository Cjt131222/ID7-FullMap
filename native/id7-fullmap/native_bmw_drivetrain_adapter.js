'use strict';
// Offline drivetrain view; owns a fixture-only runtime adapter.
var runtime = require('./native_bmw_runtime_adapter');
function createAdapter(options) {
    var adapter = runtime.createAdapter(options);
    function snapshot() {
        var s = adapter.snapshot(), active = adapter.status() === 'active' && s.running === true;
        var v = active ? s.values : {}, known = active && s.conditionKnown === true;
        function number(k) { return typeof v[k] === 'number' && isFinite(v[k]) ? v[k] : null; }
        var speed = number('speedKmh'), rpm = number('rpm');
        var gear = ['P','R','N','D'].indexOf(v.gear) >= 0 ? v.gear : null;
        return {speedKmh:speed,speedMph:speed === null ? null : speed / 1.609344,
            rpm:rpm,gear:gear,vehicleReady:known ? s.vehicleReady : null,
            conditionKnown:known,complete:active && speed !== null && rpm !== null && gear !== null && known,
            stale:active ? s.stale.slice() : [],timestamp:s.timestamp,
            simulationOnly:true,liveTelemetryVerified:false,vehicleOutputAllowed:false,
            nativeOutputEnabled:false,factoryFallbackRequired:true,factoryFallbackVerified:false};
    }
    return {start:adapter.start,stop:adapter.stop,status:adapter.status,snapshot:snapshot,
        canConnectToVehicle:adapter.canConnectToVehicle,canRenderOnVehicle:adapter.canRenderOnVehicle};
}
module.exports = {version:'0.18.0',createAdapter:createAdapter};
