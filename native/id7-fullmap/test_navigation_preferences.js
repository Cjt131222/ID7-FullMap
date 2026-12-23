"use strict";

/*
 * ID7-FullMap v0.14.1
 * Navigation Preference Regression Tests
 *
 * BMW G30 530e xDrive
 * iDrive 7
 *
 * Node.js 8 and Node.js 22 compatible.
 *
 * Offline simulation only.
 * Native vehicle output remains disabled.
 */

var assert = require("assert");

var sessionModule =
    require("./graphics_session");

var vehicleModule =
    require("./vehicle_adapter");

var mediaModule =
    require("./media_adapter");

var navigationModule =
    require("./navigation_adapter");

var bridgeModule =
    require("./navigation_bridge");

var VERSION = "0.14.1";

var passed = 0;
var failed = 0;

function clone(value) {
    return JSON.parse(
        JSON.stringify(value)
    );
}

function test(name, callback) {
    try {
        callback();

        passed++;

        console.log("[PASS] " + name);

    } catch (error) {
        failed++;

        console.error("[FAIL] " + name);

        console.error(
            error.stack || error.message
        );
    }
}

function createClock() {
    var now = 1000;

    return {
        read: function () {
            return now;
        },

        advance: function (milliseconds) {
            now += milliseconds;

            return now;
        }
    };
}

function findLayer(frame, id) {
    return bridgeModule.findLayer(
        frame,
        id
    );
}

function createHarness() {
    var clock = createClock();

    var session =
        sessionModule.createSession({
            clock: clock.read
        });

    var navigation =
        bridgeModule.createBridge({
            clock: clock.read
        });

    var provider = "apple-maps";

    var sequence = 0;

    session.start();

    assert.strictEqual(
        navigation.connect(provider).accepted,
        true
    );

    function connect(nextProvider) {
        if (provider !== nextProvider) {
            sequence = 0;
        }

        provider = nextProvider;

        assert.strictEqual(
            navigation.connect(provider).accepted,
            true
        );
    }

    function refresh() {
        var timestamp = clock.read();

        var vehicle =
            vehicleModule.createTestFrame(
                timestamp
            );

        var media =
            mediaModule.createTestFrame(
                timestamp
            );

        sequence++;

        var map =
            navigationModule.createTestFrame(
                provider,
                sequence,
                timestamp
            );

        assert.strictEqual(
            session.ingestVehicle(vehicle).accepted,
            true
        );

        assert.strictEqual(
            session.ingestMedia(media).accepted,
            true
        );

        assert.strictEqual(
            navigation.ingest(map).accepted,
            true
        );

        session.reportRenderer(true);

        session.reportConnection(true);
    }

    function graphicsFrame() {
        refresh();

        return session.tick();
    }

    function tick() {
        var graphics = graphicsFrame();

        var output =
            navigation.renderFrame(
                graphics
            );

        return {
            graphics: clone(graphics),
            navigation: clone(output)
        };
    }

    function step(milliseconds) {
        clock.advance(
            milliseconds === undefined
                ? 250
                : milliseconds
        );

        return tick();
    }

    function advanceSteps(count) {
        var result = null;

        for (var i = 0; i < count; i++) {
            result = step(250);
        }

        return result;
    }

    function recover() {
        var result = step(250);

        for (var i = 0; i < 32; i++) {
            if (
                result.graphics
                    .customDisplayVisible === true &&

                result.navigation
                    .navigationVisible === true
            ) {
                return result;
            }

            result = step(250);
        }

        throw new Error(
            "Navigation recovery failed: " +
            JSON.stringify(
                result.navigation.navigation
            )
        );
    }

    function setGraphicsNavigation(value) {
        session.setNavigationEnabled(value);
    }

    function setBridgeNavigation(value) {
        navigation.setNavigationEnabled(value);
    }

    function setTheme(value) {
        session.setTheme(value);
    }

    function setBCMode(value) {
        session.setBCMode(value);
    }

    function setArtworkEnabled(value) {
        session.setArtworkEnabled(value);
    }

    return {
        clock: clock,
        session: session,
        navigation: navigation,
        connect: connect,
        refresh: refresh,
        graphicsFrame: graphicsFrame,
        tick: tick,
        step: step,
        advanceSteps: advanceSteps,
        recover: recover,

        setGraphicsNavigation:
            setGraphicsNavigation,

        setBridgeNavigation:
            setBridgeNavigation,

        setTheme: setTheme,
        setBCMode: setBCMode,

        setArtworkEnabled:
            setArtworkEnabled
    };
}

function assertOffline(frame) {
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
        frame.factoryFallbackRequired,
        true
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

function assertHidden(result) {
    var frame = result.navigation;

    assertOffline(frame);

    assert.strictEqual(
        frame.navigationVisible,
        false
    );

    assert.strictEqual(
        frame.guidanceVisible,
        false
    );

    assert.strictEqual(
        frame.navigationFallbackRequired,
        true
    );

    var map = findLayer(
        frame,
        "navigation_map"
    );

    var guidance = findLayer(
        frame,
        "navigation_guidance"
    );

    assert.ok(map);

    assert.ok(guidance);

    assert.strictEqual(
        map.visible,
        false
    );

    assert.strictEqual(
        map.content,
        null
    );

    assert.strictEqual(
        guidance.visible,
        false
    );

    assert.strictEqual(
        guidance.content,
        null
    );
}

function assertVisible(result) {
    var frame = result.navigation;

    assertOffline(frame);

    assert.strictEqual(
        frame.navigationVisible,
        true
    );

    assert.strictEqual(
        frame.navigationFallbackRequired,
        false
    );

    var map = findLayer(
        frame,
        "navigation_map"
    );

    assert.ok(map);

    assert.strictEqual(
        map.visible,
        true
    );

    assert.ok(map.content);

    assert.strictEqual(
        map.content.pixelDataAvailable,
        false
    );

    assert.strictEqual(
        map.content.liveVideoAvailable,
        false
    );
}

function assertGraphicsPreserved(result) {
    assert.strictEqual(
        result.graphics.customDisplayVisible,
        true
    );

    assert.strictEqual(
        result.navigation.customDisplayVisible,
        true
    );

    assert.strictEqual(
        result.navigation.gaugesVisible,
        true
    );

    [
        "gauge_overlay",
        "bc_panel",
        "album_artwork",
        "bottom_bar",
        "dynamic_text"
    ].forEach(function (id) {
        assert.deepStrictEqual(
            findLayer(
                result.navigation,
                id
            ),

            findLayer(
                result.graphics,
                id
            ),

            "Unexpected layer modification: " + id
        );
    });

    assert.strictEqual(
        result.navigation.musicMetadataVisible,

        result.graphics.musicMetadataVisible
    );

    assert.strictEqual(
        result.navigation.artworkVisible,

        result.graphics.artworkVisible
    );

    assert.deepStrictEqual(
        result.navigation.extendedTelemetry,

        result.graphics.extendedTelemetry
    );
}

function assertLayerCount(frame) {
    var count = frame.layers.filter(
        function (layer) {
            return layer.visible === true;
        }
    ).length;

    assert.strictEqual(
        frame.visibleLayerCount,
        count
    );
}

console.log("");

console.log(
    "ID7-FullMap Navigation Preference Tests v" +
    VERSION
);

console.log("");

/*
 * BASIC PREFERENCE MATRIX
 */

test(
    "Both navigation preferences enabled",
    function () {
        var harness = createHarness();

        var result = harness.recover();

        assertVisible(result);

        assertGraphicsPreserved(result);
    }
);

test(
    "Graphics disabled and bridge enabled",
    function () {
        var harness = createHarness();

        harness.recover();

        harness.setGraphicsNavigation(false);

        var result = harness.step();

        assert.strictEqual(
            result.graphics.navigationVisible,
            false
        );

        assertHidden(result);

        assertGraphicsPreserved(result);
    }
);

test(
    "Graphics enabled and bridge disabled",
    function () {
        var harness = createHarness();

        harness.recover();

        harness.setBridgeNavigation(false);

        var result = harness.step();

        assertHidden(result);

        assertGraphicsPreserved(result);
    }
);

test(
    "Both navigation preferences disabled",
    function () {
        var harness = createHarness();

        harness.recover();

        harness.setGraphicsNavigation(false);

        harness.setBridgeNavigation(false);

        var result = harness.step();

        assertHidden(result);

        assertGraphicsPreserved(result);
    }
);

/*
 * PREFERENCE RECOVERY
 */

test(
    "Graphics preference disable hides map immediately",
    function () {
        var harness = createHarness();

        harness.recover();

        harness.setGraphicsNavigation(false);

        assertHidden(
            harness.step()
        );
    }
);

test(
    "Disabled graphics preference remains hidden",
    function () {
        var harness = createHarness();

        harness.recover();

        harness.setGraphicsNavigation(false);

        for (var i = 0; i < 48; i++) {
            var result = harness.step();

            assertHidden(result);

            assertGraphicsPreserved(result);
        }
    }
);

test(
    "Graphics preference re-enable requires recovery",
    function () {
        var harness = createHarness();

        harness.recover();

        harness.setGraphicsNavigation(false);

        harness.advanceSteps(16);

        harness.setGraphicsNavigation(true);

        var initial = harness.step();

        assertHidden(initial);

        assertGraphicsPreserved(initial);

        for (var i = 0; i < 11; i++) {
            var recovering = harness.step();

            assertHidden(recovering);

            assertGraphicsPreserved(recovering);
        }

        var recovered = harness.recover();

        assertVisible(recovered);

        assertGraphicsPreserved(recovered);
    }
);

test(
    "Bridge re-enable cannot override graphics disable",
    function () {
        var harness = createHarness();

        harness.recover();

        harness.setGraphicsNavigation(false);

        harness.setBridgeNavigation(false);

        harness.step();

        harness.setBridgeNavigation(true);

        var result =
            harness.advanceSteps(20);

        assertHidden(result);

        assertGraphicsPreserved(result);
    }
);

test(
    "Graphics re-enable cannot override bridge disable",
    function () {
        var harness = createHarness();

        harness.recover();

        harness.setGraphicsNavigation(false);

        harness.setBridgeNavigation(false);

        harness.step();

        harness.setGraphicsNavigation(true);

        var result =
            harness.advanceSteps(20);

        assertHidden(result);

        assertGraphicsPreserved(result);
    }
);

test(
    "Both preferences restored allow recovery",
    function () {
        var harness = createHarness();

        harness.recover();

        harness.setGraphicsNavigation(false);

        harness.setBridgeNavigation(false);

        harness.advanceSteps(8);

        harness.setGraphicsNavigation(true);

        harness.setBridgeNavigation(true);

        assertHidden(
            harness.step()
        );

        assertVisible(
            harness.recover()
        );
    }
);

test(
    "Repeated preference toggling remains safe",
    function () {
        var harness = createHarness();

        harness.recover();

        for (var i = 0; i < 5; i++) {
            harness.setGraphicsNavigation(false);

            assertHidden(
                harness.step()
            );

            harness.setGraphicsNavigation(true);

            assertHidden(
                harness.step()
            );

            assertVisible(
                harness.recover()
            );
        }
    }
);

/*
 * PROVIDER INDEPENDENCE
 */

[
    "apple-maps",
    "waze",
    "google-maps"
].forEach(function (provider) {

    test(
        provider +
            " respects graphics navigation preference",

        function () {
            var harness = createHarness();

            harness.connect(provider);

            assertVisible(
                harness.recover()
            );

            harness.setGraphicsNavigation(false);

            var result = harness.step();

            assertHidden(result);

            assertGraphicsPreserved(result);

            harness.setGraphicsNavigation(true);

            assertHidden(
                harness.step()
            );

            assertVisible(
                harness.recover()
            );
        }
    );
});

test(
    "Provider switching cannot restore disabled map",
    function () {
        var harness = createHarness();

        harness.recover();

        harness.setGraphicsNavigation(false);

        [
            "waze",
            "google-maps",
            "apple-maps"
        ].forEach(function (provider) {
            harness.connect(provider);

            var result =
                harness.advanceSteps(20);

            assertHidden(result);

            assertGraphicsPreserved(result);
        });

        harness.setGraphicsNavigation(true);

        assertVisible(
            harness.recover()
        );
    }
);

/*
 * MUSIC AND ARTWORK
 */

test(
    "Music metadata preserved when graphics map disabled",
    function () {
        var harness = createHarness();

        harness.setBCMode(1);

        harness.recover();

        harness.setGraphicsNavigation(false);

        var result = harness.step();

        assertHidden(result);

        assertGraphicsPreserved(result);

        assert.strictEqual(
            result.navigation.musicMetadataVisible,
            true
        );
    }
);

test(
    "Album artwork preserved when graphics map disabled",
    function () {
        var harness = createHarness();

        harness.setBCMode(1);

        harness.setArtworkEnabled(true);

        harness.recover();

        harness.setGraphicsNavigation(false);

        var result = harness.step();

        assertHidden(result);

        assertGraphicsPreserved(result);

        assert.strictEqual(
            result.navigation.artworkVisible,
            true
        );
    }
);

test(
    "Disabled artwork remains disabled",
    function () {
        var harness = createHarness();

        harness.setBCMode(1);

        harness.setArtworkEnabled(false);

        harness.recover();

        harness.setGraphicsNavigation(false);

        var result = harness.step();

        assertHidden(result);

        assertGraphicsPreserved(result);

        assert.strictEqual(
            result.navigation.musicMetadataVisible,
            true
        );

        assert.strictEqual(
            result.navigation.artworkVisible,
            false
        );
    }
);

/*
 * THEME AND BC MODE COMPATIBILITY
 */

test(
    "All 30 theme and BC combinations respect disable",
    function () {
        var harness = createHarness();

        harness.recover();

        harness.setGraphicsNavigation(false);

        for (var theme = 0; theme < 5; theme++) {
            harness.setTheme(theme);

            for (var bc = 0; bc < 6; bc++) {
                harness.setBCMode(bc);

                var result = harness.step();

                assertHidden(result);

                assertGraphicsPreserved(result);

                assertLayerCount(
                    result.navigation
                );

                assert.strictEqual(
                    result.navigation
                        .navigationLayout.theme,
                    theme
                );

                assert.strictEqual(
                    result.navigation
                        .navigationLayout.bcMode,
                    bc
                );
            }
        }
    }
);

test(
    "All 90 provider theme BC combinations respect disable",
    function () {
        var harness = createHarness();

        harness.recover();

        harness.setGraphicsNavigation(false);

        [
            "apple-maps",
            "waze",
            "google-maps"
        ].forEach(function (provider) {

            harness.connect(provider);

            for (var theme = 0; theme < 5; theme++) {
                harness.setTheme(theme);

                for (var bc = 0; bc < 6; bc++) {
                    harness.setBCMode(bc);

                    var result = harness.step();

                    assertHidden(result);

                    assertGraphicsPreserved(result);

                    assertLayerCount(
                        result.navigation
                    );
                }
            }
        });
    }
);

/*
 * INDEPENDENT LAYOUT PREFERENCES
 */

test(
    "Full-width layout cannot override graphics disable",
    function () {
        var harness = createHarness();

        harness.recover();

        harness.setGraphicsNavigation(false);

        harness.navigation.setLayout(
            "native-map"
        );

        harness.step();

        harness.navigation.setLayout(
            "full-width"
        );

        var result =
            harness.advanceSteps(20);

        assertHidden(result);

        assertGraphicsPreserved(result);
    }
);

test(
    "Native layout cannot override graphics disable",
    function () {
        var harness = createHarness();

        harness.recover();

        harness.setGraphicsNavigation(false);

        harness.navigation.setLayout(
            "native-map"
        );

        var result =
            harness.advanceSteps(20);

        assertHidden(result);

        assertGraphicsPreserved(result);
    }
);

test(
    "Hidden layout remains hidden after graphics enable",
    function () {
        var harness = createHarness();

        harness.recover();

        harness.navigation.setLayout(
            "hidden"
        );

        harness.setGraphicsNavigation(false);

        harness.step();

        harness.setGraphicsNavigation(true);

        var result =
            harness.advanceSteps(20);

        assertHidden(result);

        assertGraphicsPreserved(result);
    }
);

test(
    "Guidance enable cannot override disabled map",
    function () {
        var harness = createHarness();

        harness.recover();

        harness.setGraphicsNavigation(false);

        harness.navigation.setGuidanceEnabled(false);

        harness.step();

        harness.navigation.setGuidanceEnabled(true);

        var result =
            harness.advanceSteps(20);

        assertHidden(result);

        assertGraphicsPreserved(result);
    }
);

/*
 * DIRECT FRAME PROTECTION
 */

test(
    "False graphics visibility flag prevents map restore",
    function () {
        var harness = createHarness();

        harness.recover();

        harness.clock.advance(250);

        var graphics =
            harness.graphicsFrame();

        graphics.navigationVisible = false;

        var original = clone(graphics);

        var output =
            harness.navigation.renderFrame(
                graphics
            );

        assertHidden({
            graphics: graphics,
            navigation: output
        });

        assertGraphicsPreserved({
            graphics: graphics,
            navigation: output
        });

        assert.deepStrictEqual(
            graphics,
            original
        );
    }
);

test(
    "Hidden graphics map layer prevents map restore",
    function () {
        var harness = createHarness();

        harness.recover();

        harness.clock.advance(250);

        var graphics =
            harness.graphicsFrame();

        var map = findLayer(
            graphics,
            "navigation_map"
        );

        assert.strictEqual(
            map.visible,
            true
        );

        map.visible = false;

        map.content = null;

        graphics.visibleLayerCount--;

        /*
         * Keep the top-level visibility flag
         * enabled to test inconsistent input.
         */

        graphics.navigationVisible = true;

        var original = clone(graphics);

        var output =
            harness.navigation.renderFrame(
                graphics
            );

        assertHidden({
            graphics: graphics,
            navigation: output
        });

        assertGraphicsPreserved({
            graphics: graphics,
            navigation: output
        });

        assert.deepStrictEqual(
            graphics,
            original
        );

        assertLayerCount(output);
    }
);

test(
    "Graphics frame remains unchanged after preference fix",
    function () {
        var harness = createHarness();

        harness.recover();

        harness.setGraphicsNavigation(false);

        harness.clock.advance(250);

        var graphics =
            harness.graphicsFrame();

        var original = clone(graphics);

        var output =
            harness.navigation.renderFrame(
                graphics
            );

        assert.deepStrictEqual(
            graphics,
            original
        );

        assertHidden({
            graphics: graphics,
            navigation: output
        });
    }
);

test(
    "Visible layer count remains correct when disabled",
    function () {
        var harness = createHarness();

        harness.recover();

        harness.setGraphicsNavigation(false);

        var result = harness.step();

        assertHidden(result);

        assertLayerCount(
            result.navigation
        );
    }
);

/*
 * SAFETY AND STATISTICS
 */

test(
    "Preference fallback preserves simulation restrictions",
    function () {
        var harness = createHarness();

        harness.recover();

        harness.setGraphicsNavigation(false);

        var result = harness.step();

        assertOffline(result.navigation);

        result.navigation.layers.forEach(
            function (layer) {

                assert.strictEqual(
                    layer.simulationOnly,
                    true
                );

                assert.strictEqual(
                    layer.nativeOutputEnabled,
                    false
                );

                assert.strictEqual(
                    layer.vehicleOutputAllowed,
                    false
                );
            }
        );
    }
);

test(
    "Disabled navigation records preserved gauges and music",
    function () {
        var harness = createHarness();

        harness.setBCMode(1);

        harness.recover();

        harness.setGraphicsNavigation(false);

        harness.advanceSteps(8);

        var stats =
            harness.navigation.getStatistics();

        assert.ok(
            stats.navigationFallbackFrames > 0
        );

        assert.ok(
            stats.preservedGaugeFrames > 0
        );

        assert.ok(
            stats.preservedMusicFrames > 0
        );

        assert.strictEqual(
            stats.renderErrors,
            0
        );
    }
);

test(
    "Graphics preference does not change bridge preference",
    function () {
        var harness = createHarness();

        harness.recover();

        harness.setGraphicsNavigation(false);

        harness.step();

        var status =
            harness.navigation.getStatus();

        assert.strictEqual(
            status.preferences.navigationEnabled,
            true
        );

        harness.setGraphicsNavigation(true);

        assertVisible(
            harness.recover()
        );
    }
);

/*
 * FINAL SUMMARY
 */

console.log("");

console.log(
    "========================================"
);

console.log(
    "ID7-FullMap Navigation Preference Summary"
);

console.log(
    "========================================"
);

console.log(
    "Version: " + VERSION
);

console.log(
    "Passed: " + passed
);

console.log(
    "Failed: " + failed
);

console.log(
    "Total: " + (passed + failed)
);

console.log(
    "Graphics session preference tested: YES"
);

console.log(
    "Navigation bridge preference tested: YES"
);

console.log(
    "Navigation recovery tested: YES"
);

console.log(
    "Provider switching tested: YES"
);

console.log(
    "Theme and BC combinations tested: YES"
);

console.log(
    "Live CarPlay verified: NO"
);

console.log(
    "Vehicle rendering enabled: NO"
);

console.log(
    "Factory fallback verified: NO"
);

console.log(
    "========================================"
);

if (failed > 0) {
    console.error(
        "Navigation preference tests FAILED."
    );

    process.exitCode = 1;

} else {
    console.log(
        "All navigation preference tests PASSED."
    );
}
