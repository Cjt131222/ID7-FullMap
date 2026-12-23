'use strict';
// Offline fixture only. No external signal provider or vehicle connection.
var mapping = require('./native_bmw_bc_mapping');
var IFACE = 'de.bmw.body.Light';
var EVENTS = ['IndicatorSteeringColumn','IndicatorSteeringColumnComplete'];
function createAdapter(options) {
 options = options || {};
 var clock = options.clock || Date.now;
 var tracker = mapping.createTracker(options);
 var acknowledged = false, running = false, available = false, generation = 0, handlers = null, fail = false, last = null;
 function stop() { generation++; acknowledged = false; running = false; available = false; handlers = null; tracker.reset(); }
 function start() {
  if (running) return Promise.reject(new Error('Already started'));
  running = true; available = false; tracker.reset();
  var token = ++generation;
  handlers = Object.create(null);
  EVENTS.forEach(function(event) { handlers[event] = function(payload) {
   if (!running || !available || token !== generation) return false;
   try {
    var t = clock();
    if (typeof t !== 'number' || !isFinite(t) || t < 0 || (last !== null && t < last)) { stop(); return false; }
    last = t;
    return tracker.ingest(IFACE,event,payload,t);
   } catch(e) { stop(); return false; }
  }; });
  // Simulated asynchronous watch acknowledgement, not an MGU API call.
  return Promise.resolve().then(function() {
   if (token !== generation) return false;
   if (fail) { stop(); return false; }
   acknowledged = true; available = true; return true;
  });
 }
 function callback(iface,event) { return iface === IFACE && handlers && EVENTS.indexOf(event) >= 0 ? handlers[event] : null; }
 function emit(iface,event,payload) { var cb = callback(iface,event); return cb ? cb(payload) : false; }
 function setAvailable(value) { if (!running || !acknowledged || typeof value !== 'boolean') return false; if (available !== value) tracker.reset(); available = value; return true; }
 function failWatch(value) { if (running || typeof value !== 'boolean') return false; fail = value; return true; }
 function snapshot() { var s = tracker.snapshot(); s.running = running; s.available = available; s.nativeOutputEnabled = false; s.factoryFallbackRequired = true; return s; }
 return {start:start,stop:stop,emit:emit,fixtureCallback:callback,setAvailable:setAvailable,failWatch:failWatch,snapshot:snapshot,getWatchPlan:function(){return [{iface:IFACE,instance:'1',fields:EVENTS.slice()}];},canConnectToVehicle:function(){return false;},canRenderOnVehicle:function(){return false;}};
}
module.exports = {version:'0.16.3',createAdapter:createAdapter};
