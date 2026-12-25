'use strict';
// Independent offline decoder of signal definitions observed in:
// https://github.com/suhailpatel/id7-apps (apps/ixcluster/evcar.js)
// https://github.com/cauliflowermossgrape/idrive7-apps (apps/live_data/signals.js)
var E='de.bmw.infotainment.drivingexcitement.Efficiencytainment2';
var K='de.bmw.infotainment.KombiIF';
var U='de.bmw.infrastructure.EnvironmentalInformation';
function valid(n,max){return typeof n==='number' && isFinite(n) && Math.floor(n)===n && n>=0 && n<=max;}
function decode(iface,event,payload){
    var p=payload && typeof payload==='object' ? payload : {};
    var v, out;
    if(iface===E && event==='statusChargeOfBatteryHybrid'){
        v=p.displayChargingConditionHighVoltageStorage;
        out={batteryPercent:valid(v,200)?v/2:null};
    }else if(iface===U && event==='UnitBN2020'){
        v=p.unitOfMeasurementMileage;
        out={distanceUnit:v===1||v==='KILOMETER'?'km':v===2||v==='MEILEN'?'mi':null};
    }else if(iface===K && event==='displayRangeElectricVehicle'){
        v=p.displayRangeElectricVehicle;
        out={electricRangeRaw:valid(v,4092)?v:null};
    }else if(iface===K && event==='statusRangeTankStatus'){
        out={fuelLiters:valid(p.fluidLevelFuelTank,254)?p.fluidLevelFuelTank:null,
            reportedRangeRaw:valid(p.range,4092)?p.range:null};
    }else{return null;}
    return out;
}
// Unit must be independently established for the same range observation.
function electricRangeKm(raw,unit){return !valid(raw,4092)?null:unit==='km'?raw:unit==='mi'?raw*1.609344:null;}
function createMapper(){
    var unit=null, range=null;
    return {ingest:function(iface,event,payload){
        var d=decode(iface,event,payload);
        if(!d)return null;
        if(Object.prototype.hasOwnProperty.call(d,'distanceUnit')){if(unit!==d.distanceUnit || !d.distanceUnit)range=null;unit=d.distanceUnit;}
        if(Object.prototype.hasOwnProperty.call(d,'electricRangeRaw'))range=unit?d.electricRangeRaw:null;
        return d;
    },snapshot:function(){return {electricRangeKm:electricRangeKm(range,unit),distanceUnit:unit, fuelPercent:null,fuelRangeKm:null,electricPowerKw:null,regenerationPercent:null,simulationOnly:true,liveTelemetryVerified:false,vehicleOutputAllowed:false};},reset:function(){unit=null;range=null;}};
}
module.exports={version:'0.18.0',decode:decode,electricRangeKm:electricRangeKm,createMapper:createMapper,interfaces:{energy:E,kombi:K,units:U}};
