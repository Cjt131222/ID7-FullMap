'use strict';
// v0.16.2: offline display model only; no renderer or vehicle connection.
var pipelineModule = require('./native_bmw_telemetry_pipeline');
function createBridge(options) {
    var pipeline = pipelineModule.createPipeline(options || {});
    function snapshot() {
        var s = pipeline.snapshot();
        var v = s.values;
        function number(key, unit, convert, decimals) {
            var n = v[key];
            if (typeof n !== 'number' || !isFinite(n)) return unavailable(unit);
            n = convert(n);
            return {value:n,text:n.toFixed(decimals),unit:unit,valid:true};
        }
        function unavailable(unit) { return {value:null,text:'--',unit:unit,valid:false}; }
        function identity(n) { return n; }
        function fahrenheit(n) { return n * 9 / 5 + 32; }
        var gear = ['P','R','N','D'].indexOf(v.gear) >= 0 ?
            {value:v.gear,text:v.gear,unit:'',valid:true} : unavailable('');
        return {
            version:'0.16.2',mode:'offline-bmw-display-model',state:s.state,
            reason:s.reason,timestamp:s.timestamp,
            speed:number('speedKmh','mph',function(n){return n/1.609344;},0),
            gear:gear,rpm:number('rpm','rpm',identity,0),
            coolant:number('coolantC','F',fahrenheit,0),
            oil:number('oilC','F',fahrenheit,0),
            torque:number('torqueNm','Nm',identity,0),
            longitudinalG:number('longitudinalG','g',identity,2),
            lateralG:number('lateralG','g',identity,2),
            fuel:unavailable('%'),battery:unavailable('%'),
            fuelRange:unavailable('mi'),electricRange:unavailable('mi'),
            power:unavailable('%'),regeneration:unavailable('%'),
            electricPower:unavailable('kW'),driveMode:unavailable(''),
            condition:s.condition,conditionKnown:s.conditionKnown,
            ignitionOn:s.conditionKnown ? s.ignitionOn : null,
            vehicleReady:s.conditionKnown ? s.vehicleReady : null,
            basicTelemetryReady:s.basicTelemetryReady,
            missingRequired:s.missingRequired.slice(),stale:s.stale.slice(),
            timestamps:s.timestamps,unverifiedSignals:s.unverifiedSignals.slice(),
            warningActive:null,warningStatusKnown:false,subscriptionHealthVerified:false,
            simulationOnly:true,liveTelemetryVerified:false,nativeOutputEnabled:false,
            vehicleOutputAllowed:false,customDisplayAllowed:false,
            factoryFallbackRequired:true,factoryFallbackVerified:false,factoryFallbackExecuted:false
        };
    }
    return {start:pipeline.start,stop:pipeline.stop,snapshot:snapshot,
        emit:pipeline.emit,setAvailable:pipeline.setAvailable,failWatch:pipeline.failWatch,
        getWatchPlan:pipeline.getWatchPlan,
        canConnectToVehicle:function(){return false;},canRenderOnVehicle:function(){return false;}};
}
module.exports = {version:'0.16.2',createBridge:createBridge};
