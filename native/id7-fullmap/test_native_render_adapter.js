/* ID7-FullMap v0.16.0 - offline protocol tests */
'use strict';
var assert = require('assert');
var adapter = require('./native_render_adapter.js');
assert.strictEqual(adapter.version, '0.16.0');
function packet(message) {
    var bytes = adapter.encodeFixture(message);
    assert(Buffer.isBuffer(bytes));
    assert.strictEqual(bytes.readUInt32LE(0), bytes.length - 4);
    assert.strictEqual(bytes[4], 0x4a);
    assert.deepStrictEqual(JSON.parse(bytes.slice(5).toString('utf8')), message);
}
packet({op:'hello', app:'ID7-FullMap', proto:1});
packet({op:'status'});
packet({op:'hello', app:'FullMap \ud83d\ude80', proto:1});
[null, [], {op:'layer'}, {op:'host'}, {op:'hello', app:'\ud800'},
 {op:'hello', app:'\udc00'}, {op:'hello', proto:Infinity},
 {op:'hello', app:{}}, {op:'hello', app:'x'.repeat(5529664)}].forEach(function (message) {
    assert.throws(function () { adapter.encodeFixture(message); });
});
function check(event, expected) {
    var result = adapter.validateHello(event);
    assert.strictEqual(result.compatibleFixture, expected);
    assert.strictEqual(result.simulationOnly, true);
    assert.strictEqual(result.nativeOutputEnabled, false);
    assert.strictEqual(result.vehicleOutputAllowed, false);
    assert.strictEqual(result.factoryFallbackVerified, false);
    assert.strictEqual(result.reasons.length === 0, expected);
}
check(adapter.createTestHello(), true);
check(null, false);
check({ev:'quarantine', reason:'loss guard'}, false);
[['proto',2], ['backend','id8'], ['targets','panel:1088x480'],
 ['targets','panel:1920x720'], ['host_layers',0], ['host_layout',0],
 ['host_card',0], ['text',0], ['cutout',0]].forEach(function (entry) {
    var event = adapter.createTestHello();
    event[entry[0]] = entry[1];
    check(event, false);
});
['host_layers','host_layout','host_card','text','cutout'].forEach(function (key) {
    var event = adapter.createTestHello();
    delete event[key];
    check(event, false);
});
assert.strictEqual(adapter.canConnectToVehicle(), false);
assert.strictEqual(adapter.canRenderOnVehicle(), false);
console.log('Native render adapter offline tests passed');
