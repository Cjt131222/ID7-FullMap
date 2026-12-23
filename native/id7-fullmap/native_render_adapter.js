/* ID7-FullMap v0.16.0 - offline protocol adapter. No socket access. */
'use strict';
var VERSION = '0.16.0';
var MAX_MESSAGE = 5529664;
function flatObject(value) {
    return value && typeof value === 'object' && !Array.isArray(value) &&
        Object.keys(value).every(function (key) {
            var v = value[key];
            return typeof v === 'string' || typeof v === 'boolean' ||
                (typeof v === 'number' && isFinite(v));
        });
}
function validUnicode(s) {
    for (var i = 0; i < s.length; i++) {
        var c = s.charCodeAt(i);
        if (c >= 0xd800 && c <= 0xdbff) {
            var n = s.charCodeAt(++i);
            if (!(n >= 0xdc00 && n <= 0xdfff)) return false;
        } else if (c >= 0xdc00 && c <= 0xdfff) return false;
    }
    return true;
}
function encode(message) {
    if (!flatObject(message) || ['hello', 'status'].indexOf(message.op) < 0)
        throw new Error('Only offline hello/status fixtures are allowed');
    if (!Object.keys(message).every(function (k) {
        return validUnicode(k) && (typeof message[k] !== 'string' || validUnicode(message[k]));
    })) throw new Error('Invalid Unicode');
    var body = Buffer.from(JSON.stringify(message), 'utf8');
    if (body.length + 1 > MAX_MESSAGE) throw new Error('Message too large');
    var packet = Buffer.alloc(body.length + 5);
    packet.writeUInt32LE(body.length + 1, 0);
    packet[4] = 0x4a;
    body.copy(packet, 5);
    return packet;
}
function validateHello(event) {
    var reasons = [];
    if (!flatObject(event) || event.ev !== 'hello') reasons.push('invalid hello');
    else {
        if (event.proto !== 1) reasons.push('unsupported protocol');
        if (event.backend !== 'id7') reasons.push('unsupported backend');
        var targets = typeof event.targets === 'string' ? event.targets.split(',') : [];
        if (targets.indexOf('panel:1920x720') < 0) reasons.push('panel size mismatch');
        if (targets.indexOf('map:1088x480') < 0) reasons.push('map size mismatch');
        ['host_layers', 'host_layout', 'host_card', 'text', 'cutout'].forEach(function (key) {
            if (event[key] !== 1 && event[key] !== true) reasons.push('missing capability: ' + key);
        });
    }
    return { compatibleFixture: reasons.length === 0, reasons: reasons,
        simulationOnly: true, nativeOutputEnabled: false, vehicleOutputAllowed: false,
        factoryFallbackVerified: false };
}
function createTestHello() {
    return {ev:'hello',proto:1,backend:'id7',targets:'map:1088x480,panel:1920x720,hud:800x480',
        host_layers:1,host_layout:1,host_card:1,text:1,cutout:1};
}
module.exports = {version:VERSION, encodeFixture:encode, validateHello:validateHello,
    createTestHello:createTestHello, canConnectToVehicle:function(){return false;},
    canRenderOnVehicle:function(){return false;}};
