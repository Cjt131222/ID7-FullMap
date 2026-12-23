"use strict";

/*
 * ID7-FullMap v0.14.1
 * Navigation Runtime Integration Tests
 *
 * BMW G30 530e xDrive
 * iDrive 7
 *
 * Node.js 8 and Node.js 22 compatible.
 *
 * Actual graphics session integration.
 * Simulated vehicle and navigation inputs.
 *
 * Live vehicle output remains disabled.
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
        },

        set: function (value) {
            now = value;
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

    var provider = null;

    var sequence = 0;

    var lastGraphicsFrame = null;

    var lastNavigationFrame = null;

    var options = {
        vehicleEnabled: true,

        mediaEnabled: true,

        navigationEnabled: true,

        rendererHealthy: true,

        connectionHealthy: true,

        warningActive: false,

        ignitionOn: true,

        vehicleReady: true,

        frozenNavigation: false,

        routeActive: true
    };

    session.start();

    function connect(nextProvider) {
        var result =
            navigation.connect(
                nextProvider
            );

        assert.strictEqual(
            result.accepted,
            true
        );

        if (provider !== nextProvider) {
            sequence = 0;
        }

        provider = nextProvider;

        return result;
    }

    function disconnect() {
        navigation.disconnect(
            "simulation-disconnected"
        );

        provider = null;

        sequence = 0;
    }

    function refreshVehicle() {
        if (!options.vehicleEnabled) {
            return;
        }

        var frame =
            vehicleModule.createTestFrame(
                clock.read()
            );

        frame.values.warningActive =
            options.warningActive;

        frame.values.ignitionOn =
            options.ignitionOn;

        frame.values.vehicleReady =
            options.vehicleReady;

        var result =
            session.ingestVehicle(frame);

        assert.strictEqual(
            result.accepted,
            true,
            "Vehicle fixture rejected"
        );
    }

    function refreshMedia() {
        if (!options.mediaEnabled) {
            return;
        }

        var frame =
            mediaModule.createTestFrame(
                clock.read()
            );

        var result =
            session.ingestMedia(frame);

        assert.strictEqual(
            result.accepted,
            true,
            "Media fixture rejected"
        );
    }

    function refreshNavigation() {
        if (
            !options.navigationEnabled ||
            !provider
        ) {
            return;
        }

        sequence++;

        var frameOptions = {
            routeActive:
                options.routeActive
        };

        if (options.frozenNavigation) {
            frameOptions.contentId =
                "runtime-frozen-map";
        }

        var frame =
            navigationModule.createTestFrame(
                provider,
                sequence,
                clock.read(),
                frameOptions
            );

        var result =
            navigation.ingest(frame);

        assert.strictEqual(
            result.accepted,
            true,
            "Navigation fixture rejected"
        );
    }

    function refresh() {
        refreshVehicle();

        refreshMedia();

        refreshNavigation();

        session.reportRenderer(
            options.rendererHealthy
        );

        session.reportConnection(
            options.connectionHealthy
        );
    }

    function tick() {
        refresh();

        lastGraphicsFrame =
            session.tick();

        lastNavigationFrame =
            navigation.renderFrame(
                lastGraphicsFrame
            );

        return {
            graphics:
                clone(lastGraphicsFrame),

            navigation:
                clone(lastNavigationFrame)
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
        var result = tick();

        /*
         * Graphics recovery and navigation
         * recovery may occur consecutively.
         *
         * Allow up to eight simulated seconds.
         */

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
            "Runtime failed to recover: " +
            JSON.stringify({
                graphicsState:
                    result.graphics.state,

                graphicsReason:
                    result.graphics.reason,

                navigationState:
                    result.navigation.state,

                navigationReason:
                    result.navigation.reason,

                navigationStatus:
                    result.navigation.navigation
            })
        );
    }

    function recoverGraphics() {
        var result = tick();

        for (var i = 0; i < 32; i++) {
            if (
                result.graphics
                    .customDisplayVisible === true
            ) {
                return result;
            }

            result = step(250);
        }

        throw new Error(
            "Graphics session failed to recover"
        );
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

    function setNavigationEnabled(value) {
        session.setNavigationEnabled(value);

        navigation.setNavigationEnabled(
            value
        );
    }

    function stop() {
        session.stop();

        disconnect();
    }

    return {
        clock: clock,

        session: session,

        navigation: navigation,

        options: options,

        connect: connect,

        disconnect: disconnect,

        refresh: refresh,

        tick: tick,

        step: step,

        advanceSteps: advanceSteps,

        recover: recover,

        recoverGraphics: recoverGraphics,

        setTheme: setTheme,

        setBCMode: setBCMode,

        setArtworkEnabled:
            setArtworkEnabled,

        setNavigationEnabled:
            setNavigationEnabled,

        stop: stop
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

function assertActive(result) {
    assertOffline(
        result.graphics
    );

    assertOffline(
        result.navigation
    );

    assert.strictEqual(
        result.graphics
            .customDisplayVisible,
        true
    );

    assert.strictEqual(
        result.navigation
            .customDisplayVisible,
        true
    );

    assert.strictEqual(
        result.navigation.gaugesVisible,
        true
    );

    assert.strictEqual(
        result.navigation
            .navigationVisible,
        true
    );

    assert.strictEqual(
        result.navigation.layers.length,
        7
    );

    var map = findLayer(
        result.navigation,
        "navigation_map"
    );

    assert.strictEqual(
        map.visible,
        true
    );

    assert.strictEqual(
        map.content.pixelDataAvailable,
        false
    );

    assert.strictEqual(
        map.content.liveVideoAvailable,
        false
    );
}

function assertMapHidden(result) {
    assertOffline(
        result.navigation
    );

    assert.strictEqual(
        result.navigation
            .navigationVisible,
        false
    );

    assert.strictEqual(
        result.navigation.guidanceVisible,
        false
    );

    assert.strictEqual(
        result.navigation
            .navigationFallbackRequired,
        true
    );

    if (
        result.navigation.layers.length
            > 0
    ) {
        var map = findLayer(
            result.navigation,
            "navigation_map"
        );

        var guidance = findLayer(
            result.navigation,
            "navigation_guidance"
        );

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
}

function assertGraphicsPreserved(result) {
    assert.strictEqual(
        result.graphics
            .customDisplayVisible,
        true
    );

    assert.strictEqual(
        result.navigation
            .customDisplayVisible,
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

            "Unexpected modification: " + id
        );
    });

    assert.strictEqual(
        result.navigation
            .musicMetadataVisible,

        result.graphics
            .musicMetadataVisible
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

function assertFullFallback(result) {
    assertMapHidden(result);

    assert.strictEqual(
        result.navigation
            .customDisplayVisible,
        false
    );

    assert.strictEqual(
        result.navigation.gaugesVisible,
        false
    );

    assert.strictEqual(
        result.navigation
            .musicMetadataVisible,
        false
    );

    assert.strictEqual(
        result.navigation.artworkVisible,
        false
    );

    assert.strictEqual(
        result.navigation.layers.length,
        0
    );
}

console.log("");

console.log(
    "ID7-FullMap Navigation Runtime Tests v" +
    VERSION
);

console.log("");

/*
 * ACTUAL GRAPHICS SESSION
 */

test(
    "Graphics session starts without vehicle output",
    function () {
        var harness = createHarness();

        var result = harness.tick();

        assertOffline(
            result.graphics
        );

        assertOffline(
            result.navigation
        );
    }
);

test(
    "Graphics session recovers without navigation",
    function () {
        var harness = createHarness();

        var result =
            harness.recoverGraphics();

        assertMapHidden(result);

        assertGraphicsPreserved(result);
    }
);

test(
    "Actual graphics frame accepted by bridge",
    function () {
        var harness = createHarness();

        var result =
            harness.recoverGraphics();

        assert.strictEqual(
            bridgeModule.validateGraphicsFrame(
                result.graphics,
                harness.clock.read()
            ),
            true
        );
    }
);

test(
    "Navigation recovery follows graphics recovery",
    function () {
        var harness = createHarness();

        harness.connect("apple-maps");

        var initial = harness.tick();

        assertMapHidden(initial);

        var result = harness.recover();

        assertActive(result);

        assertGraphicsPreserved(result);
    }
);

/*
 * PROVIDER INTEGRATION
 */

[
    "apple-maps",
    "waze",
    "google-maps"
].forEach(function (provider) {

    test(
        provider +
            " integrates with actual graphics session",

        function () {
            var harness =
                createHarness();

            harness.connect(provider);

            var result =
                harness.recover();

            assertActive(result);

            assertGraphicsPreserved(result);

            var map = findLayer(
                result.navigation,
                "navigation_map"
            );

            assert.strictEqual(
                map.content.provider,
                provider
            );
        }
    );
});

test(
    "Provider switching preserves graphics",
    function () {
        var harness = createHarness();

        harness.connect("apple-maps");

        assertActive(
            harness.recover()
        );

        harness.connect("waze");

        var switching =
            harness.step();

        assertMapHidden(switching);

        assertGraphicsPreserved(
            switching
        );

        var result =
            harness.recover();

        assertActive(result);

        assert.strictEqual(
            result.navigation
                .navigation.provider,
            "waze"
        );
    }
);

test(
    "Sequential switching through all providers",
    function () {
        var harness = createHarness();

        [
            "apple-maps",
            "waze",
            "google-maps",
            "apple-maps"
        ].forEach(function (provider) {
            harness.connect(provider);

            var result =
                harness.recover();

            assertActive(result);

            assertGraphicsPreserved(
                result
            );

            assert.strictEqual(
                result.navigation
                    .navigation.provider,
                provider
            );
        });
    }
);

/*
 * THEMES AND BC MODES
 */

test(
    "All 30 theme and BC combinations",
    function () {
        var harness = createHarness();

        harness.connect("apple-maps");

        harness.recover();

        for (
            var theme = 0;
            theme < 5;
            theme++
        ) {
            harness.setTheme(theme);

            for (
                var bc = 0;
                bc < 6;
                bc++
            ) {
                harness.setBCMode(bc);

                var result =
                    harness.step();

                assertActive(result);

                assertGraphicsPreserved(
                    result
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
    "All providers support all 30 combinations",
    function () {
        var harness = createHarness();

        [
            "apple-maps",
            "waze",
            "google-maps"
        ].forEach(function (provider) {

            harness.connect(provider);

            harness.recover();

            for (
                var theme = 0;
                theme < 5;
                theme++
            ) {
                harness.setTheme(theme);

                for (
                    var bc = 0;
                    bc < 6;
                    bc++
                ) {
                    harness.setBCMode(bc);

                    var result =
                        harness.step();

                    assertActive(result);

                    assertGraphicsPreserved(
                        result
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
        });
    }
);

/*
 * MUSIC AND ARTWORK
 */

test(
    "Music metadata and artwork preserved",
    function () {
        var harness = createHarness();

        harness.connect("apple-maps");

        harness.setBCMode(1);

        var result =
            harness.recover();

        assertActive(result);

        assertGraphicsPreserved(result);

        assert.strictEqual(
            result.navigation
                .musicMetadataVisible,
            true
        );

        assert.strictEqual(
            result.navigation.artworkVisible,
            true
        );
    }
);

test(
    "Artwork disabled independently of navigation",
    function () {
        var harness = createHarness();

        harness.connect("waze");

        harness.setBCMode(1);

        harness.setArtworkEnabled(false);

        var result =
            harness.recover();

        assertActive(result);

        assertGraphicsPreserved(result);

        assert.strictEqual(
            result.navigation
                .musicMetadataVisible,
            true
        );

        assert.strictEqual(
            result.navigation.artworkVisible,
            false
        );
    }
);

test(
    "Navigation disconnection preserves music",
    function () {
        var harness = createHarness();

        harness.connect("google-maps");

        harness.setBCMode(1);

        harness.recover();

        harness.disconnect();

        var result =
            harness.step();

        assertMapHidden(result);

        assertGraphicsPreserved(result);

        assert.strictEqual(
            result.navigation
                .musicMetadataVisible,
            true
        );

        assert.strictEqual(
            result.navigation.artworkVisible,
            true
        );
    }
);

test(
    "Expired media does not interrupt navigation",
    function () {
        var harness = createHarness();

        harness.connect("apple-maps");

        harness.setBCMode(1);

        harness.recover();

        harness.options.mediaEnabled =
            false;

        var result =
            harness.advanceSteps(61);

        assertActive(result);

        assertGraphicsPreserved(result);

        assert.strictEqual(
            result.navigation
                .musicMetadataVisible,
            false
        );

        assert.strictEqual(
            result.navigation.artworkVisible,
            false
        );
    }
);

/*
 * MAP GEOMETRY
 */

test(
    "Full-width map uses 1632 by 720",
    function () {
        var harness = createHarness();

        harness.connect("apple-maps");

        var result =
            harness.recover();

        var map = findLayer(
            result.navigation,
            "navigation_map"
        );

        assert.deepStrictEqual(
            map.bounds,
            {
                x: 144,
                y: 0,
                width: 1632,
                height: 720
            }
        );
    }
);

test(
    "Native-size map uses 1088 by 480",
    function () {
        var harness = createHarness();

        harness.connect("waze");

        harness.navigation.setLayout(
            "native-map"
        );

        var result =
            harness.recover();

        assertActive(result);

        assertGraphicsPreserved(result);

        var map = findLayer(
            result.navigation,
            "navigation_map"
        );

        assert.deepStrictEqual(
            map.bounds,
            {
                x: 416,
                y: 120,
                width: 1088,
                height: 480
            }
        );

        assert.strictEqual(
            map.content.sourceWidth,
            1632
        );

        assert.strictEqual(
            map.content.fit,
            "contain"
        );
    }
);

test(
    "Hidden layout preserves custom graphics",
    function () {
        var harness = createHarness();

        harness.connect("apple-maps");

        harness.recover();

        harness.navigation.setLayout(
            "hidden"
        );

        var result =
            harness.advanceSteps(16);

        assertMapHidden(result);

        assertGraphicsPreserved(result);
    }
);

test(
    "Map layer remains below gauge layer",
    function () {
        var harness = createHarness();

        harness.connect("google-maps");

        var result =
            harness.recover();

        var map = findLayer(
            result.navigation,
            "navigation_map"
        );

        var gauges = findLayer(
            result.navigation,
            "gauge_overlay"
        );

        assert.ok(
            map.z < gauges.z
        );
    }
);

/*
 * NAVIGATION GUIDANCE
 */

test(
    "Active route provides guidance metadata",
    function () {
        var harness = createHarness();

        harness.connect("apple-maps");

        var result =
            harness.recover();

        assert.strictEqual(
            result.navigation.guidanceVisible,
            true
        );

        var guidance = findLayer(
            result.navigation,
            "navigation_guidance"
        );

        assert.strictEqual(
            guidance.content.type,
            "simulation-guidance"
        );

        assert.strictEqual(
            guidance.content.instruction,
            "Continue straight"
        );
    }
);

test(
    "Guidance can be disabled independently",
    function () {
        var harness = createHarness();

        harness.connect("waze");

        harness.recover();

        harness.navigation.setGuidanceEnabled(
            false
        );

        var result =
            harness.step();

        assertActive(result);

        assertGraphicsPreserved(result);

        assert.strictEqual(
            result.navigation.guidanceVisible,
            false
        );
    }
);

test(
    "Inactive route preserves map without guidance",
    function () {
        var harness = createHarness();

        harness.connect("google-maps");

        harness.options.routeActive =
            false;

        var result =
            harness.recover();

        assertActive(result);

        assert.strictEqual(
            result.navigation.guidanceVisible,
            false
        );
    }
);

/*
 * NAVIGATION FAILURE AND RECOVERY
 */

test(
    "Stale navigation preserves actual gauges",
    function () {
        var harness = createHarness();

        harness.connect("apple-maps");

        harness.recover();

        harness.options.navigationEnabled =
            false;

        var result =
            harness.advanceSteps(6);

        assertMapHidden(result);

        assertGraphicsPreserved(result);

        assert.strictEqual(
            result.navigation
                .navigation.state,
            "stale-frame"
        );
    }
);

test(
    "Stale navigation recovers after updates resume",
    function () {
        var harness = createHarness();

        harness.connect("waze");

        harness.recover();

        harness.options.navigationEnabled =
            false;

        assertMapHidden(
            harness.advanceSteps(6)
        );

        harness.options.navigationEnabled =
            true;

        var result =
            harness.recover();

        assertActive(result);

        assertGraphicsPreserved(result);
    }
);

test(
    "Frozen navigation preserves actual gauges",
    function () {
        var harness = createHarness();

        harness.connect("google-maps");

        harness.options.frozenNavigation =
            true;

        harness.recover();

        var result =
            harness.advanceSteps(41);

        assertMapHidden(result);

        assertGraphicsPreserved(result);

        assert.strictEqual(
            result.navigation
                .navigation.state,
            "frozen-frame"
        );
    }
);

test(
    "Frozen navigation recovers with fresh content",
    function () {
        var harness = createHarness();

        harness.connect("apple-maps");

        harness.options.frozenNavigation =
            true;

        harness.recover();

        assertMapHidden(
            harness.advanceSteps(41)
        );

        harness.options.frozenNavigation =
            false;

        assertActive(
            harness.recover()
        );
    }
);

test(
    "Same-provider reconnection requires recovery",
    function () {
        var harness = createHarness();

        harness.connect("waze");

        harness.recover();

        harness.disconnect();

        assertMapHidden(
            harness.step()
        );

        harness.connect("waze");

        var reconnecting =
            harness.step();

        assertMapHidden(reconnecting);

        assertGraphicsPreserved(
            reconnecting
        );

        assertActive(
            harness.recover()
        );
    }
);

test(
    "Manual navigation disable preserves gauges",
    function () {
        var harness = createHarness();

        harness.connect("apple-maps");

        harness.recover();

        harness.setNavigationEnabled(
            false
        );

        var result =
            harness.step();

        assertMapHidden(result);

        assertGraphicsPreserved(result);
    }
);

test(
    "Manual navigation re-enable recovers",
    function () {
        var harness = createHarness();

        harness.connect("apple-maps");

        harness.recover();

        harness.setNavigationEnabled(
            false
        );

        assertMapHidden(
            harness.step()
        );

        harness.setNavigationEnabled(
            true
        );

        assertActive(
            harness.recover()
        );
    }
);

/*
 * GRAPHICS FAILURE HANDLING
 */

test(
    "Vehicle warning hides all custom output",
    function () {
        var harness = createHarness();

        harness.connect("apple-maps");

        harness.recover();

        harness.options.warningActive =
            true;

        var result =
            harness.step();

        assertFullFallback(result);
    }
);

test(
    "Warning clearance allows fresh recovery",
    function () {
        var harness = createHarness();

        harness.connect("apple-maps");

        harness.recover();

        harness.options.warningActive =
            true;

        assertFullFallback(
            harness.step()
        );

        harness.options.warningActive =
            false;

        assertActive(
            harness.recover()
        );
    }
);

test(
    "Renderer failure hides all custom output",
    function () {
        var harness = createHarness();

        harness.connect("waze");

        harness.recover();

        harness.options.rendererHealthy =
            false;

        assertFullFallback(
            harness.step()
        );
    }
);

test(
    "Renderer restoration allows recovery",
    function () {
        var harness = createHarness();

        harness.connect("waze");

        harness.recover();

        harness.options.rendererHealthy =
            false;

        assertFullFallback(
            harness.step()
        );

        harness.options.rendererHealthy =
            true;

        assertActive(
            harness.recover()
        );
    }
);

test(
    "Graphics connection failure hides all output",
    function () {
        var harness = createHarness();

        harness.connect("google-maps");

        harness.recover();

        harness.options.connectionHealthy =
            false;

        assertFullFallback(
            harness.step()
        );
    }
);

test(
    "Stale vehicle telemetry hides all output",
    function () {
        var harness = createHarness();

        harness.connect("apple-maps");

        harness.recover();

        harness.options.vehicleEnabled =
            false;

        assertFullFallback(
            harness.advanceSteps(5)
        );
    }
);

test(
    "Ignition off hides all custom output",
    function () {
        var harness = createHarness();

        harness.connect("apple-maps");

        harness.recover();

        harness.options.ignitionOn =
            false;

        assertFullFallback(
            harness.step()
        );
    }
);

test(
    "Vehicle not ready hides all custom output",
    function () {
        var harness = createHarness();

        harness.connect("waze");

        harness.recover();

        harness.options.vehicleReady =
            false;

        assertFullFallback(
            harness.step()
        );
    }
);

test(
    "Graphics session gap requires recovery",
    function () {
        var harness = createHarness();

        harness.connect("apple-maps");

        harness.recover();

        assertFullFallback(
            harness.step(1000)
        );

        assertActive(
            harness.recover()
        );
    }
);

test(
    "Clock regression hides all custom output",
    function () {
        var harness = createHarness();

        harness.connect("google-maps");

        harness.recover();

        harness.clock.set(500);

        var graphics =
            harness.session.tick();

        var navigation =
            harness.navigation.renderFrame(
                graphics
            );

        assertFullFallback({
            graphics: graphics,

            navigation: navigation
        });
    }
);

/*
 * FRAME INTEGRITY
 */

test(
    "Bridge does not mutate actual graphics frame",
    function () {
        var harness = createHarness();

        harness.connect("apple-maps");

        harness.recover();

        harness.clock.advance(250);

        harness.refresh();

        var graphics =
            harness.session.tick();

        var original =
            clone(graphics);

        var output =
            harness.navigation.renderFrame(
                graphics
            );

        assert.deepStrictEqual(
            graphics,
            original
        );

        assertGraphicsPreserved({
            graphics: graphics,

            navigation: output
        });
    }
);

test(
    "Visible layer count remains accurate",
    function () {
        var harness = createHarness();

        harness.connect("apple-maps");

        harness.recover();

        for (var bc = 0; bc < 6; bc++) {
            harness.setBCMode(bc);

            var result =
                harness.step();

            var visible =
                result.navigation.layers
                    .filter(function (layer) {
                        return layer.visible;
                    }).length;

            assert.strictEqual(
                result.navigation
                    .visibleLayerCount,
                visible
            );
        }
    }
);

test(
    "Expired actual graphics frame rejected",
    function () {
        var harness = createHarness();

        harness.connect("waze");

        var result =
            harness.recover();

        harness.clock.advance(500);

        var output =
            harness.navigation.renderFrame(
                result.graphics
            );

        assertFullFallback({
            graphics:
                result.graphics,

            navigation:
                output
        });
    }
);

test(
    "Unsafe actual graphics frame rejected",
    function () {
        var harness = createHarness();

        harness.connect("apple-maps");

        var result =
            harness.recover();

        var graphics =
            clone(result.graphics);

        graphics.vehicleOutputAllowed =
            true;

        var output =
            harness.navigation.renderFrame(
                graphics
            );

        assertFullFallback({
            graphics: graphics,

            navigation: output
        });
    }
);

test(
    "All output layers remain simulation-only",
    function () {
        var harness = createHarness();

        harness.connect("google-maps");

        harness.setBCMode(1);

        var result =
            harness.recover();

        result.navigation.layers
            .forEach(function (layer) {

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
            });
    }
);

/*
 * SESSION LIFECYCLE
 */

test(
    "Stopping graphics session removes custom output",
    function () {
        var harness = createHarness();

        harness.connect("apple-maps");

        harness.recover();

        harness.stop();

        var graphics =
            harness.session.tick();

        var navigation =
            harness.navigation.renderFrame(
                graphics
            );

        assertFullFallback({
            graphics: graphics,

            navigation: navigation
        });
    }
);

test(
    "Runtime statistics record navigation frames",
    function () {
        var harness = createHarness();

        harness.connect("waze");

        harness.recover();

        harness.advanceSteps(10);

        var stats =
            harness.navigation
                .getStatistics();

        assert.ok(
            stats.navigationFrames > 0
        );

        assert.ok(
            stats.graphicsFallbackFrames > 0
        );

        assert.strictEqual(
            stats.renderErrors,
            0
        );
    }
);

test(
    "Runtime records preserved music during map loss",
    function () {
        var harness = createHarness();

        harness.connect("apple-maps");

        harness.setBCMode(1);

        harness.recover();

        harness.disconnect();

        harness.advanceSteps(5);

        var stats =
            harness.navigation
                .getStatistics();

        assert.ok(
            stats.preservedGaugeFrames > 0
        );

        assert.ok(
            stats.preservedMusicFrames > 0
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
    "ID7-FullMap Navigation Runtime Summary"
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
    "Actual graphics session tested: YES"
);

console.log(
    "Live navigation video verified: NO"
);

console.log(
    "Live CarPlay connection verified: NO"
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
        "Navigation runtime tests FAILED."
    );

    process.exitCode = 1;

} else {
    console.log(
        "All navigation runtime tests PASSED."
    );
}
