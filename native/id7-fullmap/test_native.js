"use strict";

/*
 * ID7-FullMap v0.7.0
 * Native Graphics Foundation Tests
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Offline testing only.
 * Node.js 8 compatible.
 */

var assert = require("assert");
var fs = require("fs");
var path = require("path");

var themes = require("./native_themes");
var fonts = require("./native_fonts");
var native = require("./native_renderer");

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

function findText(frame, id) {

    for (var i = 0; i < frame.text.length; i++) {

        if (frame.text[i].id === id) {
            return frame.text[i];
        }
    }

    return null;
}

function simulatedRenderer() {

    return native.createSimulation(
        native.createRenderer()
    );
}

console.log("");
console.log("ID7-FullMap v0.7.0");
console.log("Native Graphics Foundation Tests");
console.log("--------------------------------");

/*
 * Theme validation
 */

test("Theme configuration validation", function () {

    var result = themes.validateThemes();

    assert.strictEqual(
        result.valid,
        true,
        result.errors.join(", ")
    );
});

test("All five themes available", function () {

    assert.strictEqual(
        themes.getThemes().length,
        5
    );
});

test("All six BC modes available", function () {

    assert.strictEqual(
        themes.bcModes.length,
        6
    );
});

test("Theme definitions are independent copies", function () {

    var theme = themes.getTheme(
        "luxury_hybrid"
    );

    theme.speed.maximum = 999;

    assert.strictEqual(
        themes.getTheme("luxury_hybrid")
            .speed.maximum,
        160
    );
});

test("Unknown theme returns default", function () {

    assert.strictEqual(
        themes.getTheme("invalid").id,
        "luxury_hybrid"
    );
});

test("Display geometry is 1920x720", function () {

    assert.strictEqual(
        themes.display.width,
        1920
    );

    assert.strictEqual(
        themes.display.height,
        720
    );
});

test("Map geometry is within display", function () {

    assert.strictEqual(
        themes.isInsideDisplay(themes.map),
        true
    );

    assert.strictEqual(
        themes.map.width,
        1632
    );
});

test("Invalid geometry rejected", function () {

    assert.strictEqual(
        themes.isInsideDisplay({
            x: -1,
            y: 0,
            width: 100,
            height: 100
        }),
        false
    );
});

/*
 * Font and formatting validation
 */

test("Font configuration validation", function () {

    var result = fonts.validate();

    assert.strictEqual(
        result.valid,
        true,
        result.errors.join(", ")
    );
});

test("MPH conversion", function () {

    assert.strictEqual(
        fonts.formatSpeed(100, "mph"),
        "62"
    );
});

test("Missing speed is not fabricated", function () {

    assert.strictEqual(
        fonts.formatSpeed(null, "mph"),
        "--"
    );

    assert.strictEqual(
        fonts.formatSpeed(NaN, "mph"),
        "--"
    );
});

test("Battery percentage validation", function () {

    assert.strictEqual(
        fonts.formatPercent(67),
        "67%"
    );

    assert.strictEqual(
        fonts.formatPercent(101),
        "--%"
    );
});

test("Electric range conversion", function () {

    assert.strictEqual(
        fonts.formatRange(45, "mi"),
        "28 mi"
    );
});

test("Gear and driving mode formatting", function () {

    assert.strictEqual(
        fonts.formatGear("d"),
        "D"
    );

    assert.strictEqual(
        fonts.formatDrivingMode("hybrid"),
        "HYBRID"
    );

    assert.strictEqual(
        fonts.formatGear("invalid"),
        "--"
    );
});

test("Long media titles fit estimated width", function () {

    var title = fonts.fitText(
        "This is an extremely long song title",
        29,
        340
    );

    assert.ok(
        fonts.estimateWidth(title, 29) <= 340
    );
});

test("Media progress is calculated correctly", function () {

    var media = fonts.formatMedia({

        title: "Midnight Drive",
        elapsed: 86,
        duration: 200,
        playing: true
    });

    assert.strictEqual(
        media.progress,
        0.43
    );

    assert.strictEqual(
        media.elapsed,
        "1:26"
    );

    assert.strictEqual(
        media.duration,
        "3:20"
    );
});

/*
 * Renderer validation
 */

test("Renderer starts in offline mode", function () {

    var renderer = native.createRenderer();
    var frame = renderer.renderFrame();

    assert.strictEqual(
        frame.mode,
        "offline-render-plan"
    );

    assert.strictEqual(
        frame.simulationOnly,
        true
    );

    assert.strictEqual(
        frame.vehicleOutput,
        false
    );
});

test("All five themes generate render plans", function () {

    var renderer = simulatedRenderer();
    var available = themes.getThemes();

    for (var i = 0; i < available.length; i++) {

        assert.strictEqual(
            renderer.setTheme(available[i].id),
            true
        );

        var frame = renderer.renderFrame();

        assert.strictEqual(
            frame.theme.id,
            available[i].id
        );

        assert.strictEqual(
            frame.shader.uniforms.u_theme,
            i
        );

        assert.strictEqual(
            frame.shader.loaded,
            true
        );

        assert.strictEqual(
            frame.vehicleOutput,
            false
        );
    }
});

test("Invalid renderer theme rejected", function () {

    var renderer = native.createRenderer();

    assert.strictEqual(
        renderer.setTheme("invalid"),
        false
    );
});

test("Simulated speed displays 54 mph", function () {

    var frame =
        simulatedRenderer().renderFrame();

    assert.strictEqual(
        findText(frame, "speed").text,
        "54"
    );
});

test("Simulated hybrid power displays 42 percent", function () {

    var frame =
        simulatedRenderer().renderFrame();

    assert.strictEqual(
        findText(frame, "power").text,
        "42%"
    );
});

test("Missing telemetry uses placeholders", function () {

    var renderer = native.createRenderer();

    var frame = renderer.renderFrame();

    assert.strictEqual(
        findText(frame, "speed").text,
        "--"
    );

    assert.strictEqual(
        frame.shader.previewEligible,
        false
    );
});

test("Invalid telemetry is rejected", function () {

    var renderer = native.createRenderer();

    renderer.updateTelemetry({

        speedKmh: -50,
        powerPercent: 150,
        batteryPercent: -10
    });

    var frame = renderer.renderFrame();

    assert.strictEqual(
        findText(frame, "speed").text,
        "--"
    );

    assert.strictEqual(
        findText(frame, "battery").text,
        "--%"
    );

    assert.strictEqual(
        frame.shader.previewEligible,
        false
    );
});

/*
 * BC mode validation
 */

test("Standard BC shows power gauge", function () {

    var renderer = simulatedRenderer();

    renderer.setBCMode(0);

    var frame = renderer.renderFrame();

    assert.ok(findText(frame, "power"));

    assert.strictEqual(
        frame.bcPanel.visible,
        false
    );
});

test("Music BC includes song metadata", function () {

    var renderer = simulatedRenderer();

    renderer.setBCMode(1);

    var frame = renderer.renderFrame();

    assert.strictEqual(
        frame.bcPanel.content.type,
        "music"
    );

    assert.strictEqual(
        frame.bcPanel.content.metadata.title,
        "Midnight Drive"
    );

    assert.strictEqual(
        findText(frame, "media_artist").text,
        "Night Avenue"
    );
});

test("Music BC includes artwork reference", function () {

    var renderer = simulatedRenderer();

    renderer.setBCMode(1);

    var frame = renderer.renderFrame();

    assert.strictEqual(
        frame.bcPanel.content.artwork,
        "simulation-artwork-01"
    );

    assert.strictEqual(
        frame.bcPanel.content.artworkBounds.width,
        200
    );
});

test("Music BC preserves speed and compact power", function () {

    var renderer = simulatedRenderer();

    renderer.setBCMode(1);

    var frame = renderer.renderFrame();

    assert.ok(findText(frame, "speed"));
    assert.ok(findText(frame, "compact_power"));

    assert.strictEqual(
        findText(frame, "power"),
        null
    );
});

test("G-Force BC mode", function () {

    var renderer = simulatedRenderer();

    renderer.setBCMode(2);

    var content =
        renderer.renderFrame().bcPanel.content;

    assert.strictEqual(
        content.type,
        "g-force"
    );

    assert.strictEqual(
        content.longitudinal,
        0.12
    );
});

test("Trip Data BC mode", function () {

    var renderer = simulatedRenderer();

    renderer.setBCMode(3);

    assert.strictEqual(
        renderer.renderFrame()
            .bcPanel.content.type,
        "trip"
    );
});

test("Fuel Economy BC mode", function () {

    var renderer = simulatedRenderer();

    renderer.setBCMode(4);

    assert.strictEqual(
        renderer.renderFrame()
            .bcPanel.content.type,
        "fuel-economy"
    );
});

test("Sport Displays BC mode", function () {

    var renderer = simulatedRenderer();

    renderer.setBCMode(5);

    assert.strictEqual(
        renderer.renderFrame()
            .bcPanel.content.type,
        "sport"
    );
});

test("BC cycle returns to Standard", function () {

    var renderer = simulatedRenderer();

    renderer.setBCMode(5);

    assert.strictEqual(
        renderer.cycleBCMode(),
        "Standard"
    );
});

test("Invalid BC mode rejected", function () {

    var renderer = native.createRenderer();

    assert.strictEqual(
        renderer.setBCMode(99),
        false
    );

    assert.strictEqual(
        renderer.setBCMode(-1),
        false
    );
});

/*
 * Appearance and navigation
 */

test("Custom accent selection", function () {

    var renderer = simulatedRenderer();

    assert.strictEqual(
        renderer.setAccent("#ffffff"),
        true
    );

    assert.strictEqual(
        renderer.renderFrame().accent,
        "#ffffff"
    );
});

test("Invalid accent rejected", function () {

    var renderer = native.createRenderer();

    assert.strictEqual(
        renderer.setAccent("invalid"),
        false
    );
});

test("Day and night mode selection", function () {

    var renderer = simulatedRenderer();

    renderer.setNightMode(false);

    assert.strictEqual(
        renderer.renderFrame().nightMode,
        false
    );

    renderer.setNightMode(true);

    assert.strictEqual(
        renderer.renderFrame().nightMode,
        true
    );
});

test("Map can be disabled", function () {

    var renderer = simulatedRenderer();

    renderer.setMapEnabled(false);

    assert.strictEqual(
        renderer.renderFrame().map.enabled,
        false
    );
});

test("Simulated guidance available", function () {

    var renderer = simulatedRenderer();

    renderer.setGuidance({

        instruction: "Turn right",
        distance: "500 ft"
    });

    assert.strictEqual(
        renderer.renderFrame()
            .guidance.instruction,
        "Turn right"
    );
});

test("Simulated warning takes priority", function () {

    var renderer = simulatedRenderer();

    renderer.setGuidance({

        instruction: "Turn right",
        distance: "500 ft"
    });

    renderer.setWarning(
        "Simulation warning"
    );

    var frame = renderer.renderFrame();

    assert.strictEqual(
        frame.map.enabled,
        false
    );

    assert.strictEqual(
        frame.guidance,
        null
    );

    assert.ok(
        findText(frame, "simulation_warning")
    );
});

test("Map restored after simulated warning", function () {

    var renderer = simulatedRenderer();

    renderer.setWarning("Test warning");
    renderer.setWarning(null);

    assert.strictEqual(
        renderer.renderFrame().map.enabled,
        true
    );
});

test("Renderer reset restores defaults", function () {

    var renderer = simulatedRenderer();

    renderer.setTheme("modern_bmw");
    renderer.setBCMode(1);

    renderer.reset();

    var state = renderer.getState();

    assert.strictEqual(
        state.theme,
        "luxury_hybrid"
    );

    assert.strictEqual(
        state.bcMode,
        0
    );

    assert.strictEqual(
        state.telemetry.speedKmh,
        null
    );
});

/*
 * Shader and offline restrictions
 */

test("Native shader source exists", function () {

    var filename = path.join(
        __dirname,
        "native_gauges.glsl"
    );

    assert.ok(fs.existsSync(filename));

    var source = fs.readFileSync(
        filename,
        "utf8"
    );

    assert.ok(
        source.indexOf("previewGauges") !== -1
    );

    assert.ok(
        source.indexOf("protectedGauges") !== -1
    );
});

test("Shader vehicle output guard present", function () {

    var source = fs.readFileSync(

        path.join(
            __dirname,
            "native_gauges.glsl"
        ),

        "utf8"
    );

    assert.ok(
        /const\s+bool\s+VEHICLE_RENDERING_ENABLED\s*=\s*false\s*;/
            .test(source)
    );
});

test("All modules reject vehicle rendering", function () {

    assert.strictEqual(
        themes.canRenderOnVehicle(),
        false
    );

    assert.strictEqual(
        fonts.canRenderOnVehicle(),
        false
    );

    assert.strictEqual(
        native.canRenderOnVehicle(),
        false
    );

    assert.strictEqual(
        native.createRenderer()
            .canRenderOnVehicle(),
        false
    );
});

test("Every theme and BC combination stays offline", function () {

    var renderer = simulatedRenderer();
    var available = themes.getThemes();

    for (var i = 0; i < available.length; i++) {

        renderer.setTheme(available[i].id);

        for (var j = 0; j < 6; j++) {

            renderer.setBCMode(j);

            var frame = renderer.renderFrame();

            assert.strictEqual(
                frame.vehicleOutput,
                false
            );

            assert.strictEqual(
                frame.shader.vehicleOutput,
                false
            );

            assert.strictEqual(
                frame.factoryFallbackRequired,
                true
            );

            for (
                var k = 0;
                k < frame.text.length;
                k++
            ) {

                assert.strictEqual(
                    frame.text[k].vehicleOutput,
                    false
                );
            }
        }
    }
});

/*
 * Final results
 */

console.log("");
console.log("--------------------------------");
console.log("Native foundation test results");
console.log("Passed: " + passed);
console.log("Failed: " + failed);
console.log("Total: " + (passed + failed));
console.log("Vehicle rendering: DISABLED");
console.log("--------------------------------");

if (failed > 0) {

    console.error("RESULT: FAIL");

    process.exitCode = 1;

} else {

    console.log("RESULT: PASS");
}
