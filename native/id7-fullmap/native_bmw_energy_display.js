'use strict';
// Offline display-model decorator. No rendering or runtime connection.
var energy = require('./native_bmw_energy_session');
function reading(n, max, unit, factor, decimals) {
    if (typeof n !== 'number' || !isFinite(n) || n < 0 || n > max)
        return {value:null,text:'--',unit:unit,valid:false};
    var v=n*factor;
    return {value:v,text:v.toFixed(decimals),unit:unit,valid:true};
}
function createDisplay(options) {
    var session=energy.createSession(options);
    function snapshot() {
        var s=session.snapshot();
        return {version:'0.18.0',mode:'offline-energy-display',
            battery:reading(s.batteryPercent,100,'%',1,1),
            electricRange:reading(s.electricRangeKm,4092*1.609344,'mi',1/1.609344,0),
            fuelQuantity:reading(s.fuelLiters,254,'L',1,0),
            fuel:reading(null,100,'%',1,0),fuelRange:reading(null,0,'mi',1,0),
            electricPower:reading(null,0,'kW',1,0),regeneration:reading(null,0,'%',1,0),
            power:reading(null,0,'%',1,0),
            simulationOnly:true,liveTelemetryVerified:false,vehicleOutputAllowed:false,
            nativeOutputEnabled:false,customDisplayAllowed:false,factoryFallbackRequired:true,
            factoryFallbackVerified:false};
    }
    function previewOptions(){var s=snapshot();return {batteryPercent:s.battery.value,
        electricRangeKm:s.electricRange.valid?s.electricRange.value*1.609344:null,
        fuelPercent:null,fuelRangeKm:null,simulationOnly:true,vehicleOutputAllowed:false};}
    return {start:session.start,stop:session.stop,status:session.status,snapshot:snapshot,previewOptions:previewOptions};
}
module.exports={version:'0.18.0',createDisplay:createDisplay};
