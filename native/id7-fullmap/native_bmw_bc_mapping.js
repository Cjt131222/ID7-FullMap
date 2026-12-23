'use strict';
// Offline-only interpretation of documented BMW stalk events.
var IFACE = 'de.bmw.body.Light';
var EVENTS = ['IndicatorSteeringColumn','IndicatorSteeringColumnComplete'];
function decode(iface,event,payload) {
  if (iface !== IFACE || EVENTS.indexOf(event) < 0 || !payload || typeof payload !== 'object') return null;
  var raw = payload.operationColumnStalks;
  if (typeof raw !== 'number' || !isFinite(raw) || Math.floor(raw) !== raw || raw < 0 || raw >= 255) return null;
  var hba = payload.statusPushButtonMainBeamAssistant;
  // Unknown HBA states are conservatively blocked, not interpreted as a press.
  var blocked = hba !== undefined && !/^(KEINE|NOT_PRESSED|INACTIVE|OFF|NICHT_GEDRUECKT)$/.test(String(hba).toUpperCase());
  return {pressed: (raw & 64) !== 0, blocked: blocked};
}
function createTracker(options) {
  options = options || {};
  var mode = options.initialMode === undefined ? 0 : options.initialMode;
  if (typeof mode !== 'number' || Math.floor(mode) !== mode || mode < 0 || mode > 5) throw new Error('Invalid mode');
  var channels = {}, lastTime = null, lastClick = null, lastChannel = null, count = 0;
  function reset() { channels = {}; lastTime = null; lastClick = null; lastChannel = null; }
  function ingest(iface,event,payload,t) {
    if (typeof t !== 'number' || !isFinite(t) || t < 0 || (lastTime !== null && t < lastTime)) { reset(); return false; }
    lastTime = t;
    var d = decode(iface,event,payload);
    if (!d || d.blocked) { if (EVENTS.indexOf(event) >= 0) delete channels[event]; return false; }
    var s = channels[event];
    if (!s) { channels[event] = {armed: !d.pressed, down: null}; return false; }
    if (!s.armed) { if (!d.pressed) s.armed = true; return false; }
    if (d.pressed) { if (s.down === null) s.down = t; return false; }
    if (s.down === null) return false;
    var duration = t - s.down; s.down = null;
    if (duration <= 0 || duration > 1200) return false;
    if (lastClick !== null && t - lastClick < (lastChannel === event ? 160 : 650)) return false;
    lastClick = t; lastChannel = event; mode = (mode + 1) % 6; count++; return true;
  }
  function snapshot() { return {mode:mode,acceptedClicks:count,simulationOnly:true,liveButtonVerified:false,vehicleOutputAllowed:false}; }
  return {ingest:ingest,reset:reset,snapshot:snapshot};
}
module.exports = {version:'0.16.3',decode:decode,createTracker:createTracker};
