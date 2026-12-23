"use strict";

/*
 * ID7-FullMap v0.9.0
 * Vehicle Integration Tests
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Offline testing only.
 */

var assert = require("assert");

var signals = require("./vehicle_signals");
var profile = require("./vehicle_profile");
var media = require("./media_signals");
var safety = require("./vehicle_guard");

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

    var time = 1000;

    function clock() {

        return time;
    }

    var signalStore = signals.createStore({
        clock: clock
    });

    var vehicle = signals.createSimulation(
        signalStore
    );

    var mediaStore = media.createStore({
        clock: clock
    });

    var music = media.createSimulation(
        mediaStore
    );

    var guard = safety.createGuard({
        clock: clock
    });

    function advance(milliseconds) {

        time += milliseconds;
    }

    function refresh() {

        vehicle.step(0);

        music.step(0);

        guard.reportRenderer(true);

        guard.reportConnection(true);

        return guard.evaluate(
            signalStore.snapshot()
        );
    }

    function recover() {

        var status = refresh();

        for (var i = 0; i < 12; i++) {

            advance(250);

            status = refresh();
        }

        return status;
    }

    function render(preferences) {

        var snapshot =
            signalStore.snapshot();

        var display =
            profile.createDisplayModel(
                snapshot,
                preferences
            );

        return safety.createSafeDisplay(

            guard,

            snapshot,

            display,

            music.display()
        );
    }

    return {

        clock: clock,

        advance: advance,

        refresh: refresh,

        recover: recover,

        render: render,

        signalStore: signalStore,

        mediaStore: mediaStore,

        vehicle: vehicle,

        music: music,

        guard: guard
    };
}

console.log("");
console.log("================================");
console.log("ID7-FullMap v0.9.0");
console.log("Vehicle Integration Tests");
console.log("================================");
console.log("");

test("All four modules loaded", function() {

    assert.strictEqual(
        signals.version,
        "0.9.0"
    );

    assert.strictEqual(
        profile.version,
        "0.9.0"
    );

    assert.strictEqual(
        media.version,
        "0.9.0"
    );

    assert.strictEqual(
        safety.version,
        "0.9.0"
    );
});

test("BMW 530e vehicle profile", function() {

    var config = profile.getProfile();

    assert.strictEqual(
        config.model,
        "530e xDrive"
    );

    assert.strictEqual(
        config.modelYear,
        2023
    );

    assert.strictEqual(
        config.powertrain,
        "PHEV"
    );

    assert.strictEqual(
        config.mBranding,
        false
    );

    assert.strictEqual(
        config.display.width,
        1920
    );

    assert.strictEqual(
        config.display.height,
        720
    );
});

test("Vehicle signal definitions", function() {

    var definitions =
        signals.getDefinitions();

    assert.strictEqual(
        Object.keys(definitions).length,
        24
    );

    assert.ok(definitions.speedKmh);

    assert.ok(definitions.batteryPercent);

    assert.ok(definitions.gear);

    assert.ok(definitions.warningActive);
});

test("Speed and distance conversions", function() {

    assert.strictEqual(
        Math.round(
            signals.kmhToMph(86.9)
        ),
        54
    );

    assert.strictEqual(
        Math.round(
            signals.kmToMiles(45)
        ),
        28
    );

    assert.strictEqual(
        Math.round(
            signals.kmToMiles(502)
        ),
        312
    );

    assert.strictEqual(
        signals.celsiusToFahrenheit(0),
        32
    );
});

test("Invalid telemetry rejected", function() {

    assert.strictEqual(
        signals.validateSignal(
            "speedKmh",
            -10
        ).valid,
        false
    );

    assert.strictEqual(
        signals.validateSignal(
            "batteryPercent",
            150
        ).valid,
        false
    );

    assert.strictEqual(
        signals.validateSignal(
            "gear",
            "INVALID"
        ).valid,
        false
    );

    assert.strictEqual(
        signals.validateSignal(
            "speedKmh",
            NaN
        ).valid,
        false
    );
});

test("Initial factory fallback decision", function() {

    var env = createEnvironment();

    var result = env.render();

    assert.strictEqual(
        result.customDisplayVisible,
        false
    );

    assert.strictEqual(
        result.factoryFallbackRequired,
        true
    );
});

test("Three-second recovery period", function() {

    var env = createEnvironment();

    assert.strictEqual(
        env.refresh().state,
        safety.states.RECOVERING
    );

    for (var i = 0; i < 11; i++) {

        env.advance(250);

        env.refresh();
    }

    assert.strictEqual(
        env.guard.getStatus().state,
        safety.states.RECOVERING
    );

    env.advance(250);

    assert.strictEqual(
        env.refresh().state,
        safety.states.PREVIEW
    );
});

test("Healthy custom display preview", function() {

    var env = createEnvironment();

    env.recover();

    var output = env.render();

    assert.strictEqual(
        output.customDisplayVisible,
        true
    );

    assert.strictEqual(
        output.gaugesVisible,
        true
    );

    assert.strictEqual(
        output.navigationVisible,
        true
    );

    assert.strictEqual(
        output.display.speed.text,
        "54"
    );

    assert.strictEqual(
        output.display.battery.text,
        "67%"
    );

    assert.strictEqual(
        output.display.gear,
        "D"
    );
});

test("All five gauge themes", function() {

    var env = createEnvironment();

    env.recover();

    for (var theme = 0; theme < 5; theme++) {

        var output = env.render({
            theme: theme
        });

        assert.strictEqual(
            output.customDisplayVisible,
            true
        );

        assert.strictEqual(
            output.display.theme.id,
            theme
        );

        assert.strictEqual(
            output.vehicleOutputAllowed,
            false
        );
    }
});

test("All six BC display modes", function() {

    var env = createEnvironment();

    env.recover();

    for (var mode = 0; mode < 6; mode++) {

        var output = env.render({
            bcMode: mode
        });

        assert.strictEqual(
            output.display.bcMode.id,
            mode
        );

        assert.strictEqual(
            output.mediaVisible,
            mode === 1
        );
    }

    assert.strictEqual(
        profile.nextBCMode(5),
        0
    );
});

test("All 30 theme and BC combinations", function() {

    var env = createEnvironment();

    env.recover();

    var combinations = 0;

    for (var theme = 0; theme < 5; theme++) {

        for (var mode = 0; mode < 6; mode++) {

            var output = env.render({

                theme: theme,

                bcMode: mode
            });

            assert.strictEqual(
                output.customDisplayVisible,
                true
            );

            assert.strictEqual(
                output.display.theme.id,
                theme
            );

            assert.strictEqual(
                output.display.bcMode.id,
                mode
            );

            assert.strictEqual(
                output.vehicleOutputAllowed,
                false
            );

            combinations++;
        }
    }

    assert.strictEqual(
        combinations,
        30
    );
});

test("Music metadata and artwork", function() {

    var env = createEnvironment();

    env.recover();

    var output = env.render({
        bcMode: 1
    });

    assert.strictEqual(
        output.mediaVisible,
        true
    );

    assert.strictEqual(
        output.media.title,
        "Midnight Drive"
    );

    assert.strictEqual(
        output.media.artist,
        "Night Avenue"
    );

    assert.strictEqual(
        output.media.album,
        "After Dark"
    );

    assert.strictEqual(
        output.media.artwork.type,
        "placeholder"
    );
});

test("Music track switching", function() {

    var env = createEnvironment();

    env.recover();

    env.music.next();

    var output = env.render({
        bcMode: 1
    });

    assert.strictEqual(
        output.media.title,
        "City Lights"
    );

    env.music.previous();

    output = env.render({
        bcMode: 1
    });

    assert.strictEqual(
        output.media.title,
        "Midnight Drive"
    );
});

test("Music playback and progress", function() {

    var env = createEnvironment();

    env.recover();

    env.music.seek(100);

    var output = env.render({
        bcMode: 1
    });

    assert.strictEqual(
        output.media.elapsed,
        "1:40"
    );

    assert.strictEqual(
        output.media.progress,
        0.5
    );

    env.music.togglePlayback();

    env.music.step(10);

    output = env.render({
        bcMode: 1
    });

    assert.strictEqual(
        output.media.playing,
        false
    );

    assert.strictEqual(
        output.media.elapsed,
        "1:40"
    );
});

test("Missing media does not disable gauges", function() {

    var env = createEnvironment();

    env.recover();

    env.mediaStore.reset();

    var output = env.render({
        bcMode: 1
    });

    assert.strictEqual(
        output.mediaVisible,
        false
    );

    assert.strictEqual(
        output.gaugesVisible,
        true
    );

    assert.strictEqual(
        output.navigationVisible,
        true
    );
});

test("Navigation can be disabled", function() {

    var env = createEnvironment();

    env.recover();

    var output = env.render({

        navigationEnabled: false
    });

    assert.strictEqual(
        output.navigationVisible,
        false
    );

    assert.strictEqual(
        output.gaugesVisible,
        true
    );
});

test("Driving mode accent selection", function() {

    var env = createEnvironment();

    env.recover();

    env.signalStore.update(

        "driveMode",

        "SPORT",

        "simulation"
    );

    var output = env.render({
        accent: "auto"
    });

    assert.strictEqual(
        output.display.driveMode,
        "SPORT"
    );

    assert.strictEqual(
        output.display.accent,
        "#ff5555"
    );

    env.signalStore.update(

        "driveMode",

        "ELECTRIC",

        "simulation"
    );

    output = env.render({
        accent: "auto"
    });

    assert.strictEqual(
        output.display.accent,
        "#55e6d1"
    );
});

test("Warning triggers fallback decision", function() {

    var env = createEnvironment();

    env.recover();

    env.signalStore.update(

        "warningActive",

        true,

        "simulation"
    );

    var output = env.render({
        bcMode: 1
    });

    assert.strictEqual(
        output.customDisplayVisible,
        false
    );

    assert.strictEqual(
        output.navigationVisible,
        false
    );

    assert.strictEqual(
        output.gaugesVisible,
        false
    );

    assert.strictEqual(
        output.mediaVisible,
        false
    );

    assert.strictEqual(
        output.guard.state,
        safety.states.FALLBACK
    );
});

test("Stale speed triggers fallback decision", function() {

    var env = createEnvironment();

    env.recover();

    env.advance(600);

    var output = env.render();

    assert.strictEqual(
        output.customDisplayVisible,
        false
    );

    assert.strictEqual(
        env.signalStore.read("speedKmh").value,
        null
    );
});

test("Invalid gear triggers fallback decision", function() {

    var env = createEnvironment();

    env.recover();

    env.signalStore.update(

        "gear",

        "INVALID",

        "simulation"
    );

    assert.strictEqual(
        env.render().customDisplayVisible,
        false
    );
});

test("Renderer failure triggers fallback decision", function() {

    var env = createEnvironment();

    env.recover();

    env.guard.reportRenderer(false);

    assert.strictEqual(
        env.render().customDisplayVisible,
        false
    );
});

test("Connection loss triggers fallback decision", function() {

    var env = createEnvironment();

    env.recover();

    env.guard.reportConnection(false);

    assert.strictEqual(
        env.render().customDisplayVisible,
        false
    );
});

test("Heartbeat timeout triggers fallback decision", function() {

    var env = createEnvironment();

    env.recover();

    env.advance(1100);

    env.vehicle.step(0);

    var output = env.render();

    assert.strictEqual(
        output.customDisplayVisible,
        false
    );

    assert.ok(
        output.guard.reasons.indexOf(
            "renderer-timeout"
        ) !== -1
    );

    assert.ok(
        output.guard.reasons.indexOf(
            "connection-timeout"
        ) !== -1
    );
});

test("Ignition off disables custom preview", function() {

    var env = createEnvironment();

    env.recover();

    env.signalStore.update(

        "ignitionOn",

        false,

        "simulation"
    );

    assert.strictEqual(
        env.render().customDisplayVisible,
        false
    );
});

test("Recovery after simulated failure", function() {

    var env = createEnvironment();

    env.recover();

    env.guard.reportRenderer(false);

    assert.strictEqual(
        env.render().customDisplayVisible,
        false
    );

    assert.strictEqual(
        env.refresh().state,
        safety.states.RECOVERING
    );

    env.recover();

    assert.strictEqual(
        env.render().customDisplayVisible,
        true
    );
});

test("Manual disable and enable", function() {

    var env = createEnvironment();

    env.recover();

    env.guard.setEnabled(false);

    assert.strictEqual(
        env.render().customDisplayVisible,
        false
    );

    env.guard.setEnabled(true);

    assert.strictEqual(
        env.refresh().state,
        safety.states.RECOVERING
    );

    env.recover();

    assert.strictEqual(
        env.render().customDisplayVisible,
        true
    );
});

test("Live vehicle inputs remain blocked", function() {

    var env = createEnvironment();

    assert.strictEqual(
        env.signalStore.update(

            "speedKmh",

            100,

            "vehicle"

        ).accepted,
        false
    );

    assert.strictEqual(
        env.mediaStore.update(

            {},

            "carplay"

        ).accepted,
        false
    );

    assert.strictEqual(
        env.mediaStore.update(

            {},

            "bluetooth"

        ).accepted,
        false
    );
});

test("Old telemetry snapshots are rejected", function() {

    var env = createEnvironment();

    env.recover();

    var oldSnapshot =
        env.signalStore.snapshot();

    env.advance(600);

    env.vehicle.step(0);

    env.guard.reportRenderer(true);

    env.guard.reportConnection(true);

    assert.strictEqual(
        env.guard.evaluate(
            oldSnapshot
        ).state,
        safety.states.FALLBACK
    );
});

test("Invalid artwork uses placeholder", function() {

    var artwork = media.validateArtwork({

        type: "image",

        mime: "image/png",

        data: "invalid"
    });

    assert.strictEqual(
        artwork.type,
        "placeholder"
    );
});

test("Vehicle rendering remains disabled", function() {

    assert.strictEqual(
        signals.canConnectToVehicle(),
        false
    );

    assert.strictEqual(
        signals.canRenderOnVehicle(),
        false
    );

    assert.strictEqual(
        profile.canRenderOnVehicle(),
        false
    );

    assert.strictEqual(
        media.canConnectToMedia(),
        false
    );

    assert.strictEqual(
        media.canRenderOnVehicle(),
        false
    );

    assert.strictEqual(
        safety.canRenderOnVehicle(),
        false
    );
});

test("Factory fallback is not falsely reported", function() {

    var env = createEnvironment();

    env.recover();

    var output = env.render();

    assert.strictEqual(
        output.factoryFallbackRequired,
        true
    );

    assert.strictEqual(
        output.factoryFallbackExecuted,
        false
    );

    assert.strictEqual(
        output.guard.factoryFallbackVerified,
        false
    );

    assert.strictEqual(
        output.vehicleOutputAllowed,
        false
    );
});

console.log("");
console.log("================================");
console.log("Integration Test Summary");
console.log("================================");

console.log("Passed: " + passed);

console.log("Failed: " + failed);

console.log("Total: " + (passed + failed));

console.log("");

console.log("Gauge themes: 5");

console.log("BC modes: 6");

console.log("Theme/BC combinations: 30");

console.log("Vehicle connection: DISABLED");

console.log("Vehicle rendering: DISABLED");

console.log("Factory fallback: UNVERIFIED");

console.log("");

if (failed > 0) {

    console.error("RESULT: FAIL");

    process.exitCode = 1;

} else {

    console.log("RESULT: PASS");
}
