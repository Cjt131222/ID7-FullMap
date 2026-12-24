'use strict';
var mgu = require('./kit/mgu');
var preferences = require('./settings');
mgu.run({
    start: function (ctx) {
        function refresh() {
            var p = preferences.read(ctx.settings);
            ctx.log.info('ID7-FullMap preferences: theme ' + p.theme + ', BC ' + p.bcMode + '; output disabled');
        }
        ctx.ui.text('STATUS_SUMMARY', 'Preferences only - cluster unchanged');
        ctx.ui.enabled('STATUS_SUMMARY', false);
        refresh();
        ctx.settings.onChange(refresh);
    }
});
