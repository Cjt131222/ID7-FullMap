'use strict';
// SPDX-License-Identifier: GPL-3.0-or-later
// ID7-FullMap v0.16.1: offline shader uniform binding.
function number(v, max, integer) {
    return typeof v === 'number' && isFinite(v) && v >= 0 && v <= max && (!integer || Math.floor(v) === v);
}
function bindUniforms(u) {
    if (!u || !number(u.u_speed, 160) || !number(u.u_power, 100) ||
        !number(u.u_theme, 4, true) || !number(u.u_bcMode, 5, true) ||
        !Array.isArray(u.u_accent) || u.u_accent.length !== 3 ||
        !u.u_accent.every(function (v) { return number(v, 1); })) {
        throw new Error('Invalid gauge uniforms');
    }
    return {
        u_resolution: [1920, 720],
        u_speed: [u.u_speed],
        u_power: [u.u_power],
        u_theme: [u.u_theme],
        u_bcMode: [u.u_bcMode],
        u_accent: u.u_accent.slice()
    };
}
module.exports = {
    version: '0.16.1',
    bindUniforms: bindUniforms,
    canRenderOnVehicle: function () { return false; }
};
