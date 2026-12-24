'use strict';
// Offline, passive diagnostics. No SDK imports, subscriptions or renderer calls.
function own(o,k) {
    if (!o || typeof o !== 'object') return undefined;
    var d = Object.getOwnPropertyDescriptor(o,k);
    return d && Object.prototype.hasOwnProperty.call(d,'value') ? d.value : undefined;
}
function inspect(input) {
    var issues = [], checks = {};
    function check(name, ok) { checks[name] = ok; if (!ok) issues.push(name); }
    var runtime = own(input,'runtime'), p = own(input,'preferences');
    var version = own(runtime,'nodeVersion');
    var m = typeof version === 'string' && /^v?(\d+)\.(\d+)\.(\d+)$/.exec(version);
    check('nodeVersionSupported', !!m && (+m[1] > 8 || (+m[1] === 8 && +m[2] >= 7)));
    check('id7Reported', own(runtime,'hmi') === 'ID7');
    ['sdkAvailable','settingsAvailable','uiAvailable','loggingAvailable'].forEach(function(k) { check(k,own(runtime,k) === true); });
    check('manualStartup',own(input,'autostart') === false);
    function index(k,max) { var v=own(p,k); return typeof v === 'number' && isFinite(v) && Math.floor(v) === v && v >= 0 && v <= max; }
    check('themeValid',index('theme',4));
    check('bcModeValid',index('bcMode',5));
    ['navigationPreferred','musicPreferred','artworkPreferred'].forEach(function(k){check(k,typeof own(p,k)==='boolean');});
    check('appearanceValid',['auto','day','night'].indexOf(own(p,'appearance')) !== -1);
    check('accentValid',typeof own(p,'accent') === 'string' && /^#[0-9a-fA-F]{6}$/.test(own(p,'accent')));
    ['vehicleOutputAllowed','nativeOutputEnabled','artworkEnabled'].forEach(function(k){check(k,own(p,k) === false);});
    check('fallbackRequired',own(p,'factoryFallbackRequired') === true);
    check('noStartupErrorReported',own(input,'startupError') === false);
    return {version:'0.17.1',checks:checks,issues:issues,reportedChecksPassed:issues.length===0,simulationOnly:true,hardwareVerified:false,installationApproved:false,vehicleOutputAllowed:false,nativeOutputEnabled:false,factoryFallbackRequired:true,factoryFallbackVerified:false};
}
module.exports={inspect:inspect};
