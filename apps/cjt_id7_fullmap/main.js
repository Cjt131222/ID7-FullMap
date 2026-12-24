'use strict';
var mgu = require('./kit/mgu');
var preferences = require('./settings');
var lifecycle = require('./runtime_application_lifecycle');
mgu.run({start:function(ctx) {
    var session = lifecycle.create();
    function refresh() {
        try {
            session.stop();
            var p = preferences.read(ctx.settings);
            var result = session.start({runtime:{nodeVersion:process.version,
                hmi:undefined, sdkAvailable:true,
                settingsAvailable:typeof ctx.settings.get === 'function',
                uiAvailable:typeof ctx.ui.text === 'function',
                loggingAvailable:typeof ctx.log.info === 'function'},
                preferences:p, autostart:false, startupError:false});
            ctx.ui.text('STATUS_SUMMARY', 'Preferences only - hardware unverified');
            ctx.log.info('ID7-FullMap diagnostic state: ' + result.state + '; output disabled');
        } catch (e) {
            session.fault();
            try { ctx.log.info('ID7-FullMap preference refresh failed; output disabled'); } catch (ignored) {}
        }
    }
    ctx.ui.enabled('STATUS_SUMMARY', false);
    refresh();
    ctx.settings.onChange(refresh);
}});
