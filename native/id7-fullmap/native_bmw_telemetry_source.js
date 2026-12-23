'use strict';
// v0.16.2 - offline subscription fixture; never opens a vehicle connection.
var mapping = require('./native_bmw_signal_mapping');
var CONDITION = 'de.bmw.infrastructure.VehicleCondition';
var GROUPS = {
    'de.bmw.infotainment.vehicle.Vehicle2': {statusCarSpeed2:['speedKmh']},
    'de.bmw.infotainment.vehicle.CDS': {statusEngineSpeed2:['rpm'],statusEngineTemperature:['coolantC','oilC']},
    'de.bmw.infotainment.vehicle.CDS2': {statusLongitudinalAccelerationMassCenter:['longitudinalG'],statusLateralAccelerationMassCenter:['lateralG']},
    'de.bmw.infotainment.drivingexcitement.FES': {statusActualValueTorque2:['torqueNm']},
    'de.bmw.infrastructure.VehicleInformation': {statusGearboxDrive:['gear']},
    'de.bmw.infrastructure.VehicleCondition': {VehicleCondition:[],vehicleConditionNoCrc:[]}
};
function own(o,k) { return Object.prototype.hasOwnProperty.call(o,k); }
function finite(n) { return typeof n === 'number' && isFinite(n); }
function createSource(options) {
    options = options || {};
    var clock = options.clock || Date.now;
    var timeout = options.timeoutMs === undefined ? 1000 : options.timeoutMs;
    if (!finite(timeout) || timeout <= 0) throw new Error('Invalid timeout');
    var running = false, last = null, records = {}, conditions = {}, available = {};
    function clear() { records = {}; conditions = {}; available = {}; }
    function now() {
        var t = clock();
        if (!finite(t) || (last !== null && t < last)) { running = false; clear(); throw new Error('Invalid clock'); }
        last = t; return t;
    }
    function start() { now(); clear(); running = true; }
    function stop() { running = false; clear(); }
    function setAvailable(iface, value) {
        if (!running || !own(GROUPS,iface) || typeof value !== 'boolean') return false;
        now(); available[iface] = value;
        if (!value) {
            Object.keys(GROUPS[iface]).forEach(function(field) {
                GROUPS[iface][field].forEach(function(k){ delete records[k]; });
            });
            if (iface === CONDITION) conditions = {};
        }
        return true;
    }
    function ingest(iface,field,payload) {
        if (!running || !own(GROUPS,iface) || !own(GROUPS[iface],field) || available[iface] !== true) return false;
        var t = now(), decoded = mapping.decode(iface,field,payload);
        if (iface === CONDITION) {
            conditions[field] = {value:decoded && decoded.conditionKnown ? decoded.condition : null,timestamp:t};
            return conditions[field].value !== null;
        }
        var valid = false;
        GROUPS[iface][field].forEach(function(k){
            if (decoded && own(decoded,k)) { records[k] = {value:decoded[k],timestamp:t}; valid = true; }
            else delete records[k];
        });
        return valid;
    }
    function snapshot() {
        var t = now(), values = {}, timestamps = {}, stale = [];
        Object.keys(records).forEach(function(k){
            var r = records[k];
            if (t-r.timestamp < timeout) { values[k]=r.value; timestamps[k]=r.timestamp; }
            else stale.push(k);
        });
        var copies = Object.keys(conditions).map(function(k){return conditions[k];});
        // Conservative: every observed copy must be fresh, valid and agree.
        var known = running && copies.length > 0 && copies.every(function(c){return c.value !== null && t-c.timestamp < timeout && c.value === copies[0].value;});
        var condition = known ? copies[0].value : null;
        return {version:'0.16.2',timestamp:t,running:running,values:values,timestamps:timestamps,stale:stale,
            condition:condition,conditionKnown:known,vehicleReady:condition===10,ignitionOn:condition===7||condition===10,
            warningStatusKnown:false,simulationOnly:true,liveTelemetryVerified:false,nativeOutputEnabled:false,vehicleOutputAllowed:false,factoryFallbackRequired:true,factoryFallbackVerified:false};
    }
    function getWatchPlan() { return Object.keys(GROUPS).map(function(iface){return {iface:iface,instance:'1',fields:Object.keys(GROUPS[iface])};}); }
    return {start:start,stop:stop,setAvailable:setAvailable,ingest:ingest,snapshot:snapshot,getWatchPlan:getWatchPlan,canConnectToVehicle:function(){return false;},canRenderOnVehicle:function(){return false;}};
}
module.exports = {version:'0.16.2',createSource:createSource};
