'use strict';
// ID7-FullMap v0.16.1 - Offline shader binding tests.
var assert = require('assert');
var binding = require('./native_shader_binding');
var count = 0;
function fixture() {
    return { u_speed: 55, u_power: 42, u_theme: 0,
        u_bcMode: 0, u_accent: [0.2, 0.5, 1] };
}
function test(name, fn) {
    fn(); count++; console.log('PASS: ' + name);
}
test('Version and vehicle protection', function () {
    assert.strictEqual(binding.version, '0.16.1');
    assert.strictEqual(binding.canRenderOnVehicle(), false);
});
for (var theme = 0; theme < 5; theme++) {
    for (var mode = 0; mode < 6; mode++) {
        test('Theme ' + theme + ', BC mode ' + mode, function () {
            var u = fixture();
            u.u_theme = theme; u.u_bcMode = mode;
            assert.deepStrictEqual(binding.bindUniforms(u), {
                u_resolution: [1920, 720], u_speed: [55],
                u_power: [42], u_theme: [theme], u_bcMode: [mode],
                u_accent: [0.2, 0.5, 1]
            });
        });
    }
}
[0, 1].forEach(function (edge) {
    test('Gauge and accent boundary ' + edge, function () {
        var u = fixture();
        u.u_speed = 160 * edge; u.u_power = 100 * edge;
        u.u_accent = [edge, edge, edge];
        var result = binding.bindUniforms(u);
        assert.deepStrictEqual(result.u_speed, [160 * edge]);
        assert.deepStrictEqual(result.u_power, [100 * edge]);
        assert.deepStrictEqual(result.u_accent, u.u_accent);
    });
});
[
    ['u_speed', [-1, 161, NaN, Infinity, '55', undefined]],
    ['u_power', [-1, 101, NaN, Infinity, '42', undefined]],
    ['u_theme', [-1, 5, 1.5, '1', undefined]],
    ['u_bcMode', [-1, 6, 2.5, '2', undefined]],
    ['u_accent', [null, [], [1, 1], [1, 1, 1, 1],
        [-1, 0, 0], [0, 2, 0], [0, 0, NaN], ['1', 0, 0]]]
].forEach(function (entry) {
    entry[1].forEach(function (value, index) {
        test('Reject ' + entry[0] + ' case ' + index, function () {
            var u = fixture(); u[entry[0]] = value;
            assert.throws(function () { binding.bindUniforms(u); }, /Invalid gauge uniforms/);
        });
    });
});
test('Missing input', function () {
    assert.throws(function () { binding.bindUniforms(null); });
});
test('Output arrays are isolated', function () {
    var u = fixture(); var result = binding.bindUniforms(u);
    result.u_accent[0] = 1; result.u_resolution[0] = 0;
    assert.strictEqual(u.u_accent[0], 0.2);
    assert.deepStrictEqual(binding.bindUniforms(u).u_resolution, [1920, 720]);
});
console.log('Shader binding tests passed: ' + count);
console.log('Vehicle output enabled: NO');
