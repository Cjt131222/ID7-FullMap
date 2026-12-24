'use strict';
var diagnostics = require('./runtime_diagnostics');
// Offline lifecycle only. No callbacks, SDK calls, timers or vehicle output.
function create() {
    var state = 'idle', log = [], sequence = 0;
    function record(code) {
        log.push({sequence: ++sequence, code: code});
        if (log.length > 64) log.shift();
    }
    function snapshot() {
        return {state:state, log:log.map(function(e){return {sequence:e.sequence,code:e.code};}), simulationOnly:true, vehicleOutputAllowed:false, nativeOutputEnabled:false, hardwareVerified:false, factoryFallbackRequired:true, factoryFallbackVerified:false};
    }
    function start(input) {
        if (state !== 'idle' && state !== 'stopped') {record('START_REJECTED'); return snapshot();}
        try {
            var result = diagnostics.inspect(input);
            if (result.reportedChecksPassed !== true) {
                state = 'blocked'; record('DIAGNOSTICS_FAILED');
                result.issues.forEach(function(code){record(code);});
            } else {state = 'offline-ready'; record('OFFLINE_READY');}
        } catch (e) {state = 'blocked'; record('DIAGNOSTICS_EXCEPTION');}
        return snapshot();
    }
    function fault() {state = 'blocked'; record('RUNTIME_FAULT'); return snapshot();}
    function stop() {if(state !== 'stopped'){state = 'stopped'; record('STOPPED');} return snapshot();}
    return {start:start, fault:fault, stop:stop, snapshot:snapshot};
}
module.exports = {version:'0.17.1',create:create};
