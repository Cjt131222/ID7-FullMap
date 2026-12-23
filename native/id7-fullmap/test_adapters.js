"use strict";

/*
 * ID7-FullMap v0.10.0
 * Combined Adapter Integration Tests
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Offline testing only.
 * Node.js 8 compatible syntax.
 */

var assert = require("assert");

var vehicle = require("./vehicle_adapter");
var bc = require("./bc_adapter");
var media = require("./media_adapter");
var renderer = require("./renderer_adapter");

var passed = 0;
var failed = 0;

function test(name, callback) {

    try {

        callback();

        passed++;

        console.log("PASS: " + name);

    } catch (error) {

        failed++;

        console.error("FAIL: " + name);

        console.error(error.stack);
    }
}

function createEnvironment() {

    var now = 1000;

    var app = renderer.createRenderer({

        clock: function() {

            return now;
        }
    });

    function advance(ms) {

        now += ms;
    }

    function clock() {

        return now;
    }

    function refresh() {

        assert.strictEqual(

            app.ingestVehicle(

                vehicle.createTestFrame(now)

            ).accepted,

            true
        );

        assert.strictEqual(

            app.ingestMedia(

                media.createTestFrame(now)

            ).accepted,

            true
        );

        app.reportRenderer(true);

        app.reportConnection(true);

        return app.renderFrame();
    }

    function recover() {

        var frame = refresh();

        for (var i = 0; i < 12; i++) {

            advance(250);

            frame = refresh();
        }

        return frame;
    }

    function pressBC(counter, delay) {

        advance(delay || 0);

        refresh();

        return app.ingestBC(

            bc.createTestEvent(counter, now)
        );
    }

    function updateVehicle(values) {

        var frame = vehicle.createTestFrame(now);

        Object.keys(values).forEach(function(key) {

            frame.values[key] = values[key];
        });

        return app.ingestVehicle(frame);
    }

    return {

        app: app,

        clock: clock,

        advance: advance,

        refresh: refresh,

        recover: recover,

        pressBC: pressBC,

        updateVehicle: updateVehicle
    };
}

function assertProtected(frame) {

    assert.strictEqual(

        frame.simulationOnly,

        true
    );

    assert.strictEqual(

        frame.nativeOutputEnabled,

        false
    );

    assert.strictEqual(

        frame.vehicleOutputAllowed,

        false
    );

    assert.strictEqual(

        frame.factoryFallbackVerified,

        false
    );

    assert.strictEqual(

        frame.factoryFallbackExecuted,

        false
    );
}

function assertFallback(frame) {

    assert.strictEqual(

        frame.customDisplayVisible,

        false
    );

    assert.strictEqual(

        frame.gaugesVisible,

        false
    );

    assert.strictEqual(

        frame.navigationVisible,

        false
    );

    assert.strictEqual(

        frame.mediaVisible,

        false
    );

    assert.strictEqual(

        frame.display,

        null
    );

    assert.strictEqual(

        frame.media,

        null
    );

    assert.strictEqual(

        frame.factoryFallbackRequired,

        true
    );

    assertProtected(frame);
}

console.log("");
console.log("================================");
console.log("ID7-FullMap v0.10.0");
console.log("Combined Adapter Integration Tests");
console.log("================================");
console.log("Node.js runtime: " + process.version);
console.log("");

test("All four adapters loaded", function() {

    assert.strictEqual(vehicle.version, "0.10.0");

    assert.strictEqual(bc.version, "0.10.0");

    assert.strictEqual(media.version, "0.10.0");

    assert.strictEqual(renderer.version, "0.10.0");
});

test("Initial protected display state", function() {

    var env = createEnvironment();

    assertFallback(env.app.renderFrame());
});

test("Three-second recovery delay", function() {

    var env = createEnvironment();

    assertFallback(env.refresh());

    for (var i = 0; i < 11; i++) {

        env.advance(250);

        assertFallback(env.refresh());
    }

    env.advance(250);

    var frame = env.refresh();

    assert.strictEqual(

        frame.customDisplayVisible,

        true
    );

    assertProtected(frame);
});

test("Vehicle information integration", function() {

    var env = createEnvironment();

    var frame = env.recover();

    assert.strictEqual(

        frame.display.speed.text,

        "54"
    );

    assert.strictEqual(

        frame.display.battery.text,

        "67%"
    );

    assert.strictEqual(

        frame.display.gear,

        "D"
    );

    assert.strictEqual(

        frame.display.driveMode,

        "HYBRID"
    );

    assert.strictEqual(

        frame.width,

        1920
    );

    assert.strictEqual(

        frame.height,

        720
    );
});

test("Vehicle speed updates", function() {

    var env = createEnvironment();

    env.recover();

    env.updateVehicle({

        speedKmh: 100
    });

    var frame = env.app.renderFrame();

    assert.strictEqual(

        frame.display.speed.text,

        "62"
    );

    env.updateVehicle({

        speedKmh: 0
    });

    frame = env.app.renderFrame();

    assert.strictEqual(

        frame.display.speed.text,

        "0"
    );
});

test("Hybrid battery updates", function() {

    var env = createEnvironment();

    env.recover();

    env.updateVehicle({

        soc: 85
    });

    assert.strictEqual(

        env.app.renderFrame().display.battery.text,

        "85%"
    );
});

test("Gear selection updates", function() {

    var env = createEnvironment();

    env.recover();

    var gears = ["P", "R", "N", "D"];

    for (var i = 0; i < gears.length; i++) {

        env.updateVehicle({

            stage: i + 1
        });

        assert.strictEqual(

            env.app.renderFrame().display.gear,

            gears[i]
        );
    }
});

test("Hybrid driving mode accents", function() {

    var env = createEnvironment();

    env.recover();

    env.app.setAccent("auto");

    env.updateVehicle({

        driveMode: "SPORT"
    });

    assert.strictEqual(

        env.app.renderFrame().display.accent,

        "#ff5555"
    );

    env.updateVehicle({

        driveMode: "ELECTRIC"
    });

    assert.strictEqual(

        env.app.renderFrame().display.accent,

        "#55e6d1"
    );
});

test("All five gauge themes", function() {

    var env = createEnvironment();

    env.recover();

    for (var i = 0; i < 5; i++) {

        assert.strictEqual(

            env.app.setTheme(i),

            true
        );

        var frame = env.app.renderFrame();

        assert.strictEqual(

            frame.display.theme.id,

            i
        );

        assertProtected(frame);
    }

    assert.strictEqual(

        env.app.setTheme(99),

        false
    );
});

test("Complete BC button cycle", function() {

    var env = createEnvironment();

    env.recover();

    assert.strictEqual(

        env.pressBC(0, 0).changed,

        false
    );

    for (var i = 1; i <= 6; i++) {

        var event = env.pressBC(i, 300);

        assert.strictEqual(

            event.changed,

            true
        );

        assert.strictEqual(

            env.app.renderFrame().display.bcMode.id,

            i % 6
        );
    }
});

test("Duplicate BC event protection", function() {

    var env = createEnvironment();

    env.recover();

    env.pressBC(0, 0);

    env.pressBC(1, 300);

    var event = env.pressBC(1, 300);

    assert.strictEqual(

        event.changed,

        false
    );

    assert.strictEqual(

        event.reason,

        "duplicate-event"
    );

    assert.strictEqual(

        env.app.getPreferences().bcMode,

        1
    );
});

test("Rapid BC event protection", function() {

    var env = createEnvironment();

    env.recover();

    env.pressBC(0, 0);

    env.pressBC(1, 300);

    var event = env.pressBC(2, 50);

    assert.strictEqual(

        event.changed,

        false
    );

    assert.strictEqual(

        event.reason,

        "debounced-event"
    );
});

test("BC counter rollover", function() {

    var env = createEnvironment();

    env.recover();

    env.pressBC(65535, 0);

    var event = env.pressBC(0, 300);

    assert.strictEqual(

        event.changed,

        true
    );

    assert.strictEqual(

        env.app.getPreferences().bcMode,

        1
    );
});

test("All 30 theme and BC combinations", function() {

    var env = createEnvironment();

    env.recover();

    var combinations = 0;

    for (var theme = 0; theme < 5; theme++) {

        env.app.setTheme(theme);

        for (var mode = 0; mode < 6; mode++) {

            env.app.setBCMode(mode);

            var frame = env.app.renderFrame();

            assert.strictEqual(

                frame.customDisplayVisible,

                true
            );

            assert.strictEqual(

                frame.display.theme.id,

                theme
            );

            assert.strictEqual(

                frame.display.bcMode.id,

                mode
            );

            assert.strictEqual(

                frame.mediaVisible,

                mode === 1
            );

            assertProtected(frame);

            combinations++;
        }
    }

    assert.strictEqual(combinations, 30);
});

test("Music metadata integration", function() {

    var env = createEnvironment();

    env.recover();

    env.app.setBCMode(1);

    var frame = env.app.renderFrame();

    assert.strictEqual(frame.mediaVisible, true);

    assert.strictEqual(

        frame.media.title,

        "Midnight Drive"
    );

    assert.strictEqual(

        frame.media.artist,

        "Night Avenue"
    );

    assert.strictEqual(

        frame.media.album,

        "After Dark"
    );

    assert.strictEqual(

        frame.media.elapsed,

        "1:26"
    );

    assert.strictEqual(

        frame.media.progress,

        0.43
    );
});

test("Automatic music track change", function() {

    var env = createEnvironment();

    env.recover();

    env.app.setBCMode(1);

    var song = media.createTestFrame(env.clock());

    song.values.trackId = "simulation-track-02";

    song.values.title = "City Lights";

    song.values.artist = "Blue Horizon";

    song.values.positionMs = 0;

    song.values.durationMs = 245000;

    assert.strictEqual(

        env.app.ingestMedia(song).accepted,

        true
    );

    var frame = env.app.renderFrame();

    assert.strictEqual(

        frame.media.title,

        "City Lights"
    );

    assert.strictEqual(

        frame.media.elapsed,

        "0:00"
    );
});

test("Invalid artwork fallback", function() {

    var env = createEnvironment();

    env.recover();

    env.app.setBCMode(1);

    var song = media.createTestFrame(env.clock());

    song.values.artwork = {

        type: "image",

        mime: "image/png",

        data: "invalid"
    };

    env.app.ingestMedia(song);

    var frame = env.app.renderFrame();

    assert.strictEqual(

        frame.media.artwork.type,

        "placeholder"
    );

    assert.strictEqual(

        frame.gaugesVisible,

        true
    );
});

test("Stale media does not disable gauges", function() {

    var env = createEnvironment();

    env.recover();

    env.app.setBCMode(1);

    for (var i = 0; i < 64; i++) {

        env.advance(250);

        env.app.ingestVehicle(

            vehicle.createTestFrame(env.clock())
        );

        env.app.reportRenderer(true);

        env.app.reportConnection(true);

        env.app.renderFrame();
    }

    var frame = env.app.renderFrame();

    assert.strictEqual(

        frame.mediaVisible,

        false
    );

    assert.strictEqual(

        frame.gaugesVisible,

        true
    );

    assert.strictEqual(

        frame.navigationVisible,

        true
    );
});

test("Navigation preference", function() {

    var env = createEnvironment();

    env.recover();

    env.app.setNavigationEnabled(false);

    var frame = env.app.renderFrame();

    assert.strictEqual(

        frame.navigationVisible,

        false
    );

    assert.strictEqual(

        frame.gaugesVisible,

        true
    );

    env.app.setNavigationEnabled(true);

    assert.strictEqual(

        env.app.renderFrame().navigationVisible,

        true
    );
});

test("Warning triggers protected fallback", function() {

    var env = createEnvironment();

    env.recover();

    env.app.setBCMode(1);

    env.updateVehicle({

        warningActive: true
    });

    assertFallback(env.app.renderFrame());
});

test("Ignition off triggers fallback", function() {

    var env = createEnvironment();

    env.recover();

    env.updateVehicle({

        ignitionOn: false
    });

    assertFallback(env.app.renderFrame());
});

test("Vehicle not ready triggers fallback", function() {

    var env = createEnvironment();

    env.recover();

    env.updateVehicle({

        vehicleReady: false
    });

    assertFallback(env.app.renderFrame());
});

test("Invalid speed triggers fallback", function() {

    var env = createEnvironment();

    env.recover();

    env.updateVehicle({

        speedKmh: -100
    });

    assertFallback(env.app.renderFrame());
});

test("Invalid gear triggers fallback", function() {

    var env = createEnvironment();

    env.recover();

    env.updateVehicle({

        stage: 255
    });

    assertFallback(env.app.renderFrame());
});

test("Missing warning signal blocks preview", function() {

    var env = createEnvironment();

    for (var i = 0; i < 16; i++) {

        env.advance(250);

        var frame = vehicle.createTestFrame(env.clock());

        delete frame.values.warningActive;

        env.app.ingestVehicle(frame);

        env.app.reportRenderer(true);

        env.app.reportConnection(true);

        assertFallback(env.app.renderFrame());
    }
});

test("Stale speed triggers fallback", function() {

    var env = createEnvironment();

    env.recover();

    env.advance(600);

    assertFallback(env.app.renderFrame());
});

test("Renderer failure triggers fallback", function() {

    var env = createEnvironment();

    env.recover();

    env.app.reportRenderer(false);

    assertFallback(env.app.renderFrame());
});

test("Connection failure triggers fallback", function() {

    var env = createEnvironment();

    env.recover();

    env.app.reportConnection(false);

    assertFallback(env.app.renderFrame());
});

test("Heartbeat timeout triggers fallback", function() {

    var env = createEnvironment();

    env.recover();

    env.advance(1100);

    env.app.ingestVehicle(

        vehicle.createTestFrame(env.clock())
    );

    assertFallback(env.app.renderFrame());
});

test("Recovery after warning", function() {

    var env = createEnvironment();

    env.recover();

    env.updateVehicle({

        warningActive: true
    });

    assertFallback(env.app.renderFrame());

    assertFallback(env.refresh());

    for (var i = 0; i < 11; i++) {

        env.advance(250);

        assertFallback(env.refresh());
    }

    env.advance(250);

    assert.strictEqual(

        env.refresh().customDisplayVisible,

        true
    );
});

test("Manual disable and recovery", function() {

    var env = createEnvironment();

    env.recover();

    env.app.setEnabled(false);

    assertFallback(env.app.renderFrame());

    assert.strictEqual(

        env.app.ingestVehicle(

            vehicle.createTestFrame(env.clock())

        ).accepted,

        false
    );

    env.app.setEnabled(true);

    assertFallback(env.app.renderFrame());

    assert.strictEqual(

        env.recover().customDisplayVisible,

        true
    );
});

test("Live vehicle input remains blocked", function() {

    var env = createEnvironment();

    var frame = vehicle.createTestFrame(env.clock());

    frame.source = "vehicle";

    assert.strictEqual(

        env.app.ingestVehicle(frame).accepted,

        false
    );

    assertFallback(env.app.renderFrame());
});

test("Live BC input remains blocked", function() {

    var env = createEnvironment();

    var event = bc.createTestEvent(1, env.clock());

    event.source = "vehicle";

    assert.strictEqual(

        env.app.ingestBC(event).accepted,

        false
    );

    assert.strictEqual(

        env.app.getPreferences().bcMode,

        0
    );
});

test("Live media inputs remain blocked", function() {

    var env = createEnvironment();

    var frame = media.createTestFrame(env.clock());

    frame.source = "carplay";

    assert.strictEqual(

        env.app.ingestMedia(frame).accepted,

        false
    );

    frame.source = "bluetooth";

    assert.strictEqual(

        env.app.ingestMedia(frame).accepted,

        false
    );
});

test("All vehicle output restrictions", function() {

    assert.strictEqual(

        vehicle.canConnectToVehicle(),

        false
    );

    assert.strictEqual(

        vehicle.canRenderOnVehicle(),

        false
    );

    assert.strictEqual(

        bc.canInterceptFactoryButton(),

        false
    );

    assert.strictEqual(

        media.canConnectToMedia(),

        false
    );

    assert.strictEqual(

        media.canControlPlayback(),

        false
    );

    assert.strictEqual(

        renderer.canConnectToVehicle(),

        false
    );

    assert.strictEqual(

        renderer.canRenderOnVehicle(),

        false
    );

    var env = createEnvironment();

    assertProtected(env.recover());
});

test("Complete system reset", function() {

    var env = createEnvironment();

    env.recover();

    env.app.setTheme(4);

    env.app.setBCMode(5);

    env.app.reset();

    assert.strictEqual(

        env.app.getPreferences().theme,

        0
    );

    assert.strictEqual(

        env.app.getPreferences().bcMode,

        0
    );

    assert.strictEqual(

        env.app.getStatistics().renderedFrames,

        0
    );

    assertFallback(env.app.renderFrame());
});

console.log("");
console.log("================================");
console.log("Adapter Integration Test Summary");
console.log("================================");

console.log("Passed: " + passed);

console.log("Failed: " + failed);

console.log("Total: " + (passed + failed));

console.log("");

console.log("Gauge themes: 5");

console.log("BC modes: 6");

console.log("Theme/BC combinations: 30");

console.log("Node.js runtime: " + process.version);

console.log("Live vehicle input: DISABLED");

console.log("Live BC input: DISABLED");

console.log("Live media input: DISABLED");

console.log("Native output: DISABLED");

console.log("Vehicle rendering: DISABLED");

console.log("Factory fallback: UNVERIFIED");

console.log("");

if (failed > 0) {

    console.error("RESULT: FAIL");

    process.exitCode = 1;

} else {

    console.log("RESULT: PASS");
}
