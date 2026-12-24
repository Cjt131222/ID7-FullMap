'use strict';
// Preferences only: never grants renderer or vehicle access.
var schema = require('./kit/app-spec.json').settings;
function read(settings) {
    var out = {};
    schema.forEach(function (s) {
        var v = settings && typeof settings.get === 'function' ? settings.get(s.key) : undefined;
        var valid = s.type === 'bool' ? typeof v === 'boolean' : s.options.some(function (o) { return o[0] === v; });
        out[s.key] = valid ? v : s.default;
    });
    return {theme:Number(out.gaugeTheme),bcMode:Number(out.initialBcMode),navigationPreferred:out.fullMap,musicPreferred:out.music,artworkPreferred:out.artwork,appearance:out.appearance,accent:out.accent,artworkEnabled:false,vehicleOutputAllowed:false,nativeOutputEnabled:false,factoryFallbackRequired:true,factoryFallbackVerified:false};
}
module.exports = {read:read};
