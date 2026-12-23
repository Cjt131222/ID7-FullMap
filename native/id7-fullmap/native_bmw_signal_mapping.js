'use strict';
// v0.16.2: offline decoding only. No subscriptions or vehicle output.
var CONDITIONS = { PARKEN_BN_NIO:1, PARKEN_BN_IO:2, STANDFUNKTIONEN_KUNDE_NICHT_IM_FZG:3, WOHNEN:5, PRUEFEN_ANALYSE_DIAGNOSE:7, FAHRBEREITSCHAFT_HERSTELLEN:8, FAHREN:10, FAHRBEREITSCHAFT_BEENDEN:12 };
function own(o,k) { return Object.prototype.hasOwnProperty.call(o,k); }
function finite(n) { return typeof n === 'number' && isFinite(n); }
function conditionOf(x) {
    var n = typeof x === 'number' ? x : typeof x === 'string' && own(CONDITIONS,x) ? CONDITIONS[x] : null;
    return [1,2,3,5,7,8,10,12].indexOf(n) >= 0 ? n : null;
}
function decodeCondition(v) {
    var n = conditionOf(v && v.statusConditionVehicle);
    return { condition:n, conditionKnown:n !== null, vehicleReady:n === 10, ignitionOn:n === 7 || n === 10, simulationOnly:true, vehicleOutputAllowed:false };
}
function scale(raw,factor,offset,invalidFrom,min,max) {
    if (!finite(raw) || Math.floor(raw) !== raw || raw < 0 || raw >= invalidFrom) return null;
    var n = raw * factor + offset;
    return n >= min && n <= max ? n : null;
}
var STAGES = { P:'P',R:'R',N:'N',D:'D',1:'P',2:'R',3:'N',4:'D' };
function stageOf(x) { return (typeof x === 'string' || typeof x === 'number') && own(STAGES,x) ? STAGES[x] : null; }
function decode(iface,field,v) {
    if (!v || typeof v !== 'object') return null;
    var n, out = {};
    function put(k,value) { if (value !== null) out[k] = value; }
    if (iface === 'de.bmw.infotainment.vehicle.Vehicle2' && field === 'statusCarSpeed2') {
        put('speedKmh',scale(v.speedVehicleCentreOfGravity,0.015625,0,65535,0,350));
    } else if (iface === 'de.bmw.infotainment.vehicle.CDS' && field === 'statusEngineSpeed2') {
        n = scale(v.actualValueRPMEngineCrankshaft,0.25,0,65535,0,10000);
        put('rpm',n !== null && n < 400 ? 0 : n);
    } else if (iface === 'de.bmw.infotainment.vehicle.CDS' && field === 'statusEngineTemperature') {
        put('coolantC',scale(v.temperatureEngineDrive,1,-48,255,-48,206));
        put('oilC',scale(v.temperatureEngineOilDrive,1,-48,255,-48,206));
    } else if (iface === 'de.bmw.infotainment.vehicle.CDS2' && field === 'statusLongitudinalAccelerationMassCenter') {
        put('longitudinalG',scale(v.longitudinalAccelerationCentreOfGravity,0.002/9.80665,-65/9.80665,65535,-3,3));
    } else if (iface === 'de.bmw.infotainment.vehicle.CDS2' && field === 'statusLateralAccelerationMassCenter') {
        put('lateralG',scale(v.lateralAccelerationCentreOfGravity,0.002/9.80665,-65/9.80665,65535,-3,3));
    } else if (iface === 'de.bmw.infotainment.drivingexcitement.FES' && field === 'statusActualValueTorque2') {
        n = scale(v.actualValueTorqueCrankshaft,0.5,-1023.5,4095,-2000,2000);
        put('torqueNm',n === null ? null : Math.max(0,n));
    } else if (iface === 'de.bmw.infrastructure.VehicleInformation' && field === 'statusGearboxDrive') {
        put('gear',stageOf(v.statusActualStageDrive));
    } else if (iface === 'de.bmw.infrastructure.VehicleCondition' && (field === 'VehicleCondition' || field === 'vehicleConditionNoCrc')) {
        return decodeCondition(v);
    } else return null;
    return Object.keys(out).length ? out : null;
}
module.exports = { version:'0.16.2', conditionOf:conditionOf, decodeCondition:decodeCondition, stageOf:stageOf, decode:decode, canConnectToVehicle:function(){return false;}, canRenderOnVehicle:function(){return false;} };
