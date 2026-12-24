'use strict';
// Offline composition only; no SDK, timers, rendering or external callbacks.
var guard = require('./runtime_startup_guard');
function create() {
    var g = guard.create(), busy = false;
    function snapshot() {
        var s = g.snapshot();
        s.version = '0.17.1';
        s.installationApproved = false;
        s.preferencesOnly = true;
        return s;
    }
    function start(input) {
        if (busy) return snapshot();
        busy = true;
        try { g.start(input); } catch (e) { g.fault(); }
        finally { busy = false; }
        return snapshot();
    }
    function fault() { if (!busy) g.fault(); return snapshot(); }
    function stop() { if (!busy) g.stop(); return snapshot(); }
    return {start:start, fault:fault, stop:stop, snapshot:snapshot};
}
module.exports = {version:'0.17.1',create:create};
