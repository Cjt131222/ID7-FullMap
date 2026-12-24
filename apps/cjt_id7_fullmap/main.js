'use strict';
// Development shell only. No vehicle subscriptions or cluster output.
var mgu = require('./kit/mgu');
mgu.run({
    start: function (ctx) {
        ctx.ui.text('STATUS_SUMMARY', 'Development only - cluster unchanged');
        ctx.ui.enabled('STATUS_SUMMARY', false);
        ctx.log.info('ID7-FullMap 0.17.0: inactive development shell');
    }
});
