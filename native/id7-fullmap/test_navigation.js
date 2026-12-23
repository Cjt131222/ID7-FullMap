"use strict";

/*
 * ID7-FullMap v0.14.0
 * Navigation Integration Tests
 *
 * BMW G30 530e xDrive
 * iDrive 7
 *
 * Node.js 8 and Node.js 22 compatible.
 * Offline simulation only.
 */

var assert = require("assert");

var adapterModule =
    require("./navigation_adapter");

var layoutModule =
    require("./navigation_layout");

var guardModule =
    require("./navigation_guard");

var bridgeModule =
    require("./navigation_bridge");

var VERSION = "0.14.0";

var passed = 0;
var failed = 0;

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

function clone(value) {
    return JSON.parse(
        JSON.stringify(value)
    );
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

function createGraphicsFrame(
    timestamp,
    theme,
    bcMode,
    artworkEnabled
) {
    theme = theme === undefined
        ? 0
        : theme;

    bcMode = bcMode === undefined
        ? 0
        : bcMode;

    artworkEnabled =
        artworkEnabled !== false;

    var musicVisible =
        bcMode === 1;

    var artworkVisible =
        musicVisible &&
        artworkEnabled;

    function layer(
        id,
        type,
        z,
        visible,
        bounds,
        content
    ) {
        return {
            id: id,

            type: type,

            z: z,

            visible: visible,

            bounds: bounds,

            opacity: 1,

            exclusive: false,

            transparent: true,

            content: visible
                ? content
                : null,

            simulationOnly: true,

            nativeOutputEnabled: false,

            vehicleOutputAllowed: false
        };
    }

    var layers = [
        layer(
            "navigation_map",
            "map",
            10,
            true,
            {
                x: 144,
                y: 0,
                width: 1632,
                height: 720
            },
            {
                type: "simulation-map"
            }
        ),

        layer(
            "gauge_overlay",
            "shader",
            20,
            true,
            {
                x: 0,
                y: 0,
                width: 1920,
                height: 720
            },
            {
                uniforms: {
                    u_resolution: [
                        1920, 720
                    ],

                    u_speed: 54,

                    u_power: 42,

                    u_theme: theme,

                    u_bcMode: bcMode,

                    u_accent: [
                        0.41, 0.78, 1
                    ]
                }
            }
        ),

        layer(
            "bc_panel",
            "panel",
            30,
            bcMode !== 0,
            {
                x: 1490,
                y: 100,
                width: 390,
                height: 510
            },
            {
                mode: bcMode,

                content: {
                    type: musicVisible
                        ? "music"
                        : "simulation-panel",

                    metadata: musicVisible
                        ? {
                            title:
                                "Midnight Drive",

                            artist:
                                "Night Avenue",

                            album:
                                "After Dark"
                        }
                        : null,

                    musicMetadataVisible:
                        musicVisible,

                    artworkVisible:
                        artworkVisible
                }
            }
        ),

        layer(
            "album_artwork",
            "artwork",
            40,
            artworkVisible,
            {
                x: 1585,
                y: 160,
                width: 200,
                height: 200
            },
            {
                reference:
                    "simulation-artwork-placeholder",

                decoded: false,

                textureUploaded: false
            }
        ),

        layer(
            "bottom_bar",
            "panel",
            50,
            true,
            {
                x: 0,
                y: 650,
                width: 1920,
                height: 70
            },
            {
                gear: "D",

                driveMode: "HYBRID",

                batteryPercent: 67
            }
        ),

        layer(
            "dynamic_text",
            "text",
            60,
            true,
            {
                x: 0,
                y: 0,
                width: 1920,
                height: 720
            },
            {
                commands: [
                    {
                        id: "speed",

                        text: "54",

                        vehicleOutput: false
                    }
                ]
            }
        ),

        layer(
            "navigation_guidance",
            "guidance",
            70,
            false,
            {
                x: 460,
                y: 80,
                width: 1000,
                height: 120
            },
            null
        )
    ];

    return {
        version: "0.11.0",

        timestamp: timestamp,

        state: "simulation-active",

        mode: "offline-graphics-session",

        width: 1920,

        height: 720,

        layers: layers,

        visibleLayerCount:
            layers.filter(function (item) {
                return item.visible;
            }).length,

        customDisplayVisible: true,

        gaugesVisible: true,

        navigationVisible: true,

        mediaVisible: musicVisible,

        musicMetadataVisible:
            musicVisible,

        artworkVisible: artworkVisible,

        extendedTelemetry: {
            simulationOnly: true,

            vehicleOutputAllowed: false
        },

        simulationOnly: true,

        nativeOutputEnabled: false,

        vehicleOutputAllowed: false,

        factoryFallbackRequired: true,

        factoryFallbackVerified: false,

        factoryFallbackExecuted: false
    };
}

function createHarness() {
    var clock = createClock();

    var bridge =
        bridgeModule.createBridge({
            clock: clock.read
        });

    var provider = "apple-maps";

    var sequence = 0;

    function connect(nextProvider) {
        provider = nextProvider;

        sequence = 0;

        return bridge.connect(provider);
    }

    function ingest(options) {
        sequence++;

        return bridge.ingest(
            adapterModule.createTestFrame(
                provider,
                sequence,
                clock.read(),
                options
            )
        );
    }

    function render(
        theme,
        bcMode,
        artworkEnabled
    ) {
        return bridge.renderFrame(
            createGraphicsFrame(
                clock.read(),
                theme,
                bcMode,
                artworkEnabled
            )
        );
    }

    function step(
        milliseconds,
        theme,
        bcMode,
        options,
        artworkEnabled
    ) {
        clock.advance(milliseconds);

        assert.strictEqual(
            ingest(options).accepted,
            true
        );

        return render(
            theme,
            bcMode,
            artworkEnabled
        );
    }

    function recover(
        theme,
        bcMode,
        options,
        artworkEnabled
    ) {
        assert.strictEqual(
            ingest(options).accepted,
            true
        );

        var output = render(
            theme,
            bcMode,
            artworkEnabled
        );

        for (var i = 0; i < 12; i++) {
            output = step(
                250,
                theme,
                bcMode,
                options,
                artworkEnabled
            );
        }

        return output;
    }

    return {
        clock: clock,

        bridge: bridge,

        connect: connect,

        ingest: ingest,

        render: render,

        step: step,

        recover: recover
    };
}

function assertOffline(output) {
    assert.strictEqual(
        output.simulationOnly,
        true
    );

    assert.strictEqual(
        output.nativeOutputEnabled,
        false
    );

    assert.strictEqual(
        output.vehicleOutputAllowed,
        false
    );

    assert.strictEqual(
        output.factoryFallbackRequired,
        true
    );

    assert.strictEqual(
        output.factoryFallbackVerified,
        false
    );

    assert.strictEqual(
        output.factoryFallbackExecuted,
        false
    );
}

function assertNavigationHidden(output) {
    assert.strictEqual(
        output.navigationVisible,
        false
    );

    assert.strictEqual(
        output.guidanceVisible,
        false
    );

    assert.strictEqual(
        output.navigationFallbackRequired,
        true
    );

    if (output.layers.length > 0) {
        var map =
            bridgeModule.findLayer(
                output,
                "navigation_map"
            );

        var guidance =
            bridgeModule.findLayer(
                output,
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

    assertOffline(output);
}

function assertNavigationActive(output) {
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
        output.navigationFallbackRequired,
        false
    );

    assert.strictEqual(
        output.layers.length,
        7
    );

    var map =
        bridgeModule.findLayer(
            output,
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

    assertOffline(output);
}

console.log("");
console.log(
    "ID7-FullMap Navigation Tests v" +
    VERSION
);
console.log("");

/*
 * MODULE CONFIGURATION
 */

test(
    "All navigation modules use v0.14.0",
    function () {
        [
            adapterModule,
            layoutModule,
            guardModule,
            bridgeModule
        ].forEach(function (module) {
            assert.strictEqual(
                module.version,
                VERSION
            );
        });
    }
);

test(
    "All modules prohibit vehicle rendering",
    function () {
        [
            adapterModule,
            layoutModule,
            guardModule,
            bridgeModule
        ].forEach(function (module) {
            assert.strictEqual(
                module.canConnectToVehicle(),
                false
            );

            assert.strictEqual(
                module.canRenderOnVehicle(),
                false
            );
        });
    }
);

test(
    "Live CarPlay connection is disabled",
    function () {
        [
            adapterModule,
            guardModule,
            bridgeModule
        ].forEach(function (module) {
            assert.strictEqual(
                module.canConnectToCarPlay(),
                false
            );
        });
    }
);

test(
    "Three supported simulation providers",
    function () {
        var providers =
            adapterModule.getProviders();

        assert.strictEqual(
            providers.APPLE_MAPS,
            "apple-maps"
        );

        assert.strictEqual(
            providers.WAZE,
            "waze"
        );

        assert.strictEqual(
            providers.GOOGLE_MAPS,
            "google-maps"
        );

        assert.strictEqual(
            adapterModule.validProvider(
                "unknown"
            ),
            false
        );
    }
);

/*
 * NAVIGATION ADAPTER
 */

test(
    "Valid fixture normalization",
    function () {
        var frame =
            adapterModule.createTestFrame(
                "apple-maps",
                1,
                1000
            );

        var result =
            adapterModule.normalizeFrame(
                frame,
                1000
            );

        assert.strictEqual(
            result.valid,
            true
        );

        assert.strictEqual(
            result.frame.width,
            1632
        );

        assert.strictEqual(
            result.frame.height,
            720
        );

        assert.strictEqual(
            result.frame.providerName,
            "Apple Maps"
        );
    }
);

test(
    "Unsupported live source rejected",
    function () {
        var frame =
            adapterModule.createTestFrame(
                "waze",
                1,
                1000
            );

        frame.source = "live-carplay";

        assert.strictEqual(
            adapterModule.normalizeFrame(
                frame,
                1000
            ).valid,
            false
        );
    }
);

test(
    "Unsafe vehicle output flag rejected",
    function () {
        var frame =
            adapterModule.createTestFrame(
                "apple-maps",
                1,
                1000
            );

        frame.vehicleOutputAllowed = true;

        assert.strictEqual(
            adapterModule.normalizeFrame(
                frame,
                1000
            ).valid,
            false
        );
    }
);

test(
    "Invalid frame dimensions rejected",
    function () {
        var frame =
            adapterModule.createTestFrame(
                "google-maps",
                1,
                1000
            );

        frame.width = 1920;

        assert.strictEqual(
            adapterModule.normalizeFrame(
                frame,
                1000
            ).reason,
            "invalid-dimensions"
        );
    }
);

test(
    "Future timestamps rejected",
    function () {
        var frame =
            adapterModule.createTestFrame(
                "apple-maps",
                1,
                2000
            );

        assert.strictEqual(
            adapterModule.normalizeFrame(
                frame,
                1000
            ).reason,
            "invalid-timestamp"
        );
    }
);

test(
    "Expired frames rejected",
    function () {
        var frame =
            adapterModule.createTestFrame(
                "apple-maps",
                1,
                1000
            );

        assert.strictEqual(
            adapterModule.normalizeFrame(
                frame,
                2500
            ).reason,
            "expired-frame"
        );
    }
);

test(
    "Disconnected adapter rejects frames",
    function () {
        var clock = createClock();

        var adapter =
            adapterModule.createAdapter({
                clock: clock.read
            });

        var frame =
            adapterModule.createTestFrame(
                "apple-maps",
                1,
                clock.read()
            );

        assert.strictEqual(
            adapter.ingest(frame).reason,
            "not-connected"
        );
    }
);

test(
    "Adapter waits for initial frame",
    function () {
        var clock = createClock();

        var adapter =
            adapterModule.createAdapter({
                clock: clock.read
            });

        adapter.connect("apple-maps");

        assert.strictEqual(
            adapter.snapshot().state,
            "waiting-for-frame"
        );
    }
);

test(
    "Duplicate frame rejected",
    function () {
        var clock = createClock();

        var adapter =
            adapterModule.createAdapter({
                clock: clock.read
            });

        adapter.connect("waze");

        var frame =
            adapterModule.createTestFrame(
                "waze",
                1,
                clock.read()
            );

        assert.strictEqual(
            adapter.ingest(frame).accepted,
            true
        );

        assert.strictEqual(
            adapter.ingest(frame).reason,
            "duplicate-frame"
        );
    }
);

test(
    "Out-of-order sequence rejected",
    function () {
        var clock = createClock();

        var adapter =
            adapterModule.createAdapter({
                clock: clock.read
            });

        adapter.connect("waze");

        adapter.ingest(
            adapterModule.createTestFrame(
                "waze",
                10,
                clock.read()
            )
        );

        assert.strictEqual(
            adapter.ingest(
                adapterModule.createTestFrame(
                    "waze",
                    9,
                    clock.read()
                )
            ).reason,
            "out-of-order-sequence"
        );
    }
);

test(
    "Provider mismatch rejected",
    function () {
        var clock = createClock();

        var adapter =
            adapterModule.createAdapter({
                clock: clock.read
            });

        adapter.connect("apple-maps");

        assert.strictEqual(
            adapter.ingest(
                adapterModule.createTestFrame(
                    "waze",
                    1,
                    clock.read()
                )
            ).reason,
            "provider-mismatch"
        );
    }
);

test(
    "Adapter detects stale frames",
    function () {
        var clock = createClock();

        var adapter =
            adapterModule.createAdapter({
                clock: clock.read
            });

        adapter.connect("apple-maps");

        adapter.ingest(
            adapterModule.createTestFrame(
                "apple-maps",
                1,
                clock.read()
            )
        );

        clock.advance(1500);

        var snapshot = adapter.snapshot();

        assert.strictEqual(
            snapshot.state,
            "stale-frame"
        );

        assert.strictEqual(
            snapshot.navigationVisible,
            false
        );
    }
);

test(
    "Adapter detects unchanged content",
    function () {
        var clock = createClock();

        var adapter =
            adapterModule.createAdapter({
                clock: clock.read
            });

        adapter.connect("google-maps");

        for (var i = 0; i <= 40; i++) {
            adapter.ingest(
                adapterModule.createTestFrame(
                    "google-maps",
                    i,
                    clock.read(),
                    {
                        contentId:
                            "frozen-map"
                    }
                )
            );

            if (i < 40) {
                clock.advance(250);
            }
        }

        assert.strictEqual(
            adapter.snapshot().state,
            "frozen-frame"
        );
    }
);

test(
    "Adapter clock regression disconnects",
    function () {
        var clock = createClock();

        var adapter =
            adapterModule.createAdapter({
                clock: clock.read
            });

        adapter.connect("apple-maps");

        clock.set(500);

        assert.strictEqual(
            adapter.snapshot().connected,
            false
        );
    }
);

/*
 * NAVIGATION LAYOUTS
 */

test(
    "Full-width map geometry",
    function () {
        var plan =
            layoutModule.createLayout({});

        assert.deepStrictEqual(
            plan.map.bounds,
            {
                x: 144,
                y: 0,
                width: 1632,
                height: 720
            }
        );

        assert.deepStrictEqual(
            plan.map.localSafeArea,
            {
                x: 316,
                y: 80,
                width: 1000,
                height: 560
            }
        );

        assert.strictEqual(
            layoutModule.validateLayout(
                plan
            ).valid,
            true
        );
    }
);

test(
    "Native-size map geometry",
    function () {
        var plan =
            layoutModule.createLayout({
                layout: "native-map"
            });

        assert.deepStrictEqual(
            plan.map.bounds,
            {
                x: 416,
                y: 120,
                width: 1088,
                height: 480
            }
        );

        assert.strictEqual(
            layoutModule.validateLayout(
                plan
            ).valid,
            true
        );
    }
);

test(
    "Hidden navigation layout",
    function () {
        var plan =
            layoutModule.createFallbackLayout({
                theme: 3,
                bcMode: 1
            });

        assert.strictEqual(
            plan.navigationVisible,
            false
        );

        assert.strictEqual(
            plan.guidanceVisible,
            false
        );

        assert.strictEqual(
            plan.map,
            null
        );

        assert.strictEqual(
            plan.theme,
            3
        );

        assert.strictEqual(
            plan.bcMode,
            1
        );

        assert.strictEqual(
            layoutModule.validateLayout(
                plan
            ).valid,
            true
        );
    }
);

test(
    "All 30 full-width theme and BC combinations",
    function () {
        for (var theme = 0; theme < 5; theme++) {
            for (var bc = 0; bc < 6; bc++) {
                var plan =
                    layoutModule.createLayout({
                        theme: theme,
                        bcMode: bc,
                        layout: "full-width"
                    });

                var validation =
                    layoutModule.validateLayout(
                        plan
                    );

                assert.strictEqual(
                    validation.valid,
                    true,
                    validation.errors.join(", ")
                );

                assert.strictEqual(
                    plan.layers.length,
                    7
                );
            }
        }
    }
);

test(
    "All 30 native-size theme and BC combinations",
    function () {
        for (var theme = 0; theme < 5; theme++) {
            for (var bc = 0; bc < 6; bc++) {
                var plan =
                    layoutModule.createLayout({
                        theme: theme,
                        bcMode: bc,
                        layout: "native-map"
                    });

                assert.strictEqual(
                    layoutModule.validateLayout(
                        plan
                    ).valid,
                    true
                );
            }
        }
    }
);

test(
    "Invalid map bounds rejected",
    function () {
        var plan =
            layoutModule.createLayout({});

        plan.map.bounds.x = -100;

        assert.strictEqual(
            layoutModule.validateLayout(
                plan
            ).valid,
            false
        );
    }
);

test(
    "Invalid layer order rejected",
    function () {
        var plan =
            layoutModule.createLayout({});

        plan.layers.reverse();

        assert.strictEqual(
            layoutModule.validateLayout(
                plan
            ).valid,
            false
        );
    }
);

test(
    "Artwork disabled independently",
    function () {
        var plan =
            layoutModule.createLayout({
                bcMode: 1,
                artworkEnabled: false
            });

        assert.strictEqual(
            plan.artworkVisible,
            false
        );

        assert.strictEqual(
            plan.navigationVisible,
            true
        );

        assert.strictEqual(
            plan.layers[2].visible,
            true
        );
    }
);

/*
 * NAVIGATION GUARD
 */

test(
    "Recovery period is three seconds",
    function () {
        assert.strictEqual(
            guardModule.getConfiguration()
                .recoveryMs,
            3000
        );
    }
);

test(
    "Guard rejects invalid graphics state",
    function () {
        var clock = createClock();

        var guard =
            guardModule.createGuard({
                clock: clock.read
            });

        var result =
            guard.evaluate(
                null,
                null,
                {}
            );

        assert.strictEqual(
            result.state,
            "graphics-suspended"
        );

        assert.strictEqual(
            result.gaugesVisible,
            false
        );

        assert.strictEqual(
            result.navigationVisible,
            false
        );
    }
);

test(
    "Guard rejects unsafe graphics flags",
    function () {
        var frame =
            createGraphicsFrame(1000);

        frame.vehicleOutputAllowed = true;

        assert.strictEqual(
            guardModule.validateGraphicsFrame(
                frame
            ),
            false
        );
    }
);

/*
 * GRAPHICS BRIDGE
 */

test(
    "Valid graphics fixture accepted",
    function () {
        assert.strictEqual(
            bridgeModule.validateGraphicsFrame(
                createGraphicsFrame(1000),
                1000
            ),
            true
        );
    }
);

test(
    "Expired graphics frame rejected",
    function () {
        assert.strictEqual(
            bridgeModule.validateGraphicsFrame(
                createGraphicsFrame(1000),
                1500
            ),
            false
        );
    }
);

test(
    "Disconnected navigation preserves gauges",
    function () {
        var harness = createHarness();

        var output = harness.render();

        assertNavigationHidden(output);

        assert.strictEqual(
            output.gaugesVisible,
            true
        );

        assert.strictEqual(
            output.customDisplayVisible,
            true
        );
    }
);

test(
    "Recovery initially hides navigation",
    function () {
        var harness = createHarness();

        harness.connect("apple-maps");

        harness.ingest();

        var output = harness.render();

        assertNavigationHidden(output);

        assert.strictEqual(
            output.navigation.state,
            "recovering"
        );
    }
);

test(
    "Apple Maps fixture recovery",
    function () {
        var harness = createHarness();

        harness.connect("apple-maps");

        var output = harness.recover();

        assertNavigationActive(output);

        assert.strictEqual(
            output.navigation.provider,
            "apple-maps"
        );

        assert.strictEqual(
            output.guidanceVisible,
            true
        );
    }
);

test(
    "Waze fixture recovery",
    function () {
        var harness = createHarness();

        harness.connect("waze");

        var output = harness.recover();

        assertNavigationActive(output);

        assert.strictEqual(
            output.navigation.provider,
            "waze"
        );
    }
);

test(
    "Google Maps fixture recovery",
    function () {
        var harness = createHarness();

        harness.connect("google-maps");

        var output = harness.recover();

        assertNavigationActive(output);

        assert.strictEqual(
            output.navigation.provider,
            "google-maps"
        );
    }
);

test(
    "All 30 graphics theme and BC combinations",
    function () {
        var harness = createHarness();

        harness.connect("apple-maps");

        harness.recover();

        for (var theme = 0; theme < 5; theme++) {
            for (var bc = 0; bc < 6; bc++) {
                var output =
                    harness.step(
                        250,
                        theme,
                        bc
                    );

                assertNavigationActive(
                    output
                );

                assert.strictEqual(
                    output.navigationLayout.theme,
                    theme
                );

                assert.strictEqual(
                    output.navigationLayout.bcMode,
                    bc
                );

                assert.strictEqual(
                    output.musicMetadataVisible,
                    bc === 1
                );
            }
        }
    }
);

test(
    "Provider switching requires recovery",
    function () {
        var harness = createHarness();

        harness.connect("apple-maps");

        assertNavigationActive(
            harness.recover()
        );

        harness.connect("waze");

        harness.ingest();

        var output = harness.render();

        assertNavigationHidden(output);

        assert.strictEqual(
            output.navigation.state,
            "recovering"
        );

        output = harness.recover();

        assertNavigationActive(output);

        assert.strictEqual(
            output.navigation.provider,
            "waze"
        );
    }
);

test(
    "Connection loss preserves music and gauges",
    function () {
        var harness = createHarness();

        harness.connect("apple-maps");

        harness.recover(0, 1);

        harness.bridge.disconnect(
            "connection-lost"
        );

        var output =
            harness.render(0, 1);

        assertNavigationHidden(output);

        assert.strictEqual(
            output.gaugesVisible,
            true
        );

        assert.strictEqual(
            output.musicMetadataVisible,
            true
        );

        assert.strictEqual(
            output.artworkVisible,
            true
        );
    }
);

test(
    "Reconnect restores navigation after recovery",
    function () {
        var harness = createHarness();

        harness.connect("apple-maps");

        harness.recover();

        harness.bridge.disconnect();

        assertNavigationHidden(
            harness.render()
        );

        harness.connect("apple-maps");

        assertNavigationActive(
            harness.recover()
        );
    }
);

test(
    "Stale navigation hides map only",
    function () {
        var harness = createHarness();

        harness.connect("waze");

        harness.recover();

        var output;

        for (var i = 0; i < 6; i++) {
            harness.clock.advance(250);

            output = harness.render();
        }

        assertNavigationHidden(output);

        assert.strictEqual(
            output.gaugesVisible,
            true
        );

        assert.strictEqual(
            output.navigation.state,
            "stale-frame"
        );
    }
);

test(
    "Frozen navigation hides map only",
    function () {
        var harness = createHarness();

        harness.connect("google-maps");

        var options = {
            contentId: "unchanged-map"
        };

        var output =
            harness.recover(
                0,
                0,
                options
            );

        assertNavigationActive(output);

        for (var i = 0; i < 28; i++) {
            output = harness.step(
                250,
                0,
                0,
                options
            );
        }

        assertNavigationHidden(output);

        assert.strictEqual(
            output.navigation.state,
            "frozen-frame"
        );

        assert.strictEqual(
            output.gaugesVisible,
            true
        );
    }
);

test(
    "Fresh content recovers frozen navigation",
    function () {
        var harness = createHarness();

        harness.connect("apple-maps");

        var options = {
            contentId: "frozen-map"
        };

        harness.recover(
            0,
            0,
            options
        );

        for (var i = 0; i < 28; i++) {
            harness.step(
                250,
                0,
                0,
                options
            );
        }

        assertNavigationHidden(
            harness.render()
        );

        var output =
            harness.recover();

        assertNavigationActive(output);
    }
);

test(
    "Guidance disabled independently",
    function () {
        var harness = createHarness();

        harness.connect("apple-maps");

        harness.recover();

        harness.bridge.setGuidanceEnabled(
            false
        );

        var output =
            harness.step(250);

        assertNavigationActive(output);

        assert.strictEqual(
            output.guidanceVisible,
            false
        );

        assert.strictEqual(
            bridgeModule.findLayer(
                output,
                "navigation_guidance"
            ).content,
            null
        );
    }
);

test(
    "Inactive route has no guidance",
    function () {
        var harness = createHarness();

        harness.connect("waze");

        var output =
            harness.recover(
                0,
                0,
                {
                    routeActive: false
                }
            );

        assertNavigationActive(output);

        assert.strictEqual(
            output.guidanceVisible,
            false
        );
    }
);

test(
    "Manual navigation disable preserves gauges",
    function () {
        var harness = createHarness();

        harness.connect("apple-maps");

        harness.recover();

        harness.bridge.setNavigationEnabled(
            false
        );

        var output =
            harness.render();

        assertNavigationHidden(output);

        assert.strictEqual(
            output.gaugesVisible,
            true
        );
    }
);

test(
    "Manual navigation re-enable recovers",
    function () {
        var harness = createHarness();

        harness.connect("apple-maps");

        harness.recover();

        harness.bridge.setNavigationEnabled(
            false
        );

        harness.render();

        harness.bridge.setNavigationEnabled(
            true
        );

        assertNavigationActive(
            harness.recover()
        );
    }
);

test(
    "Native-size bridge layout",
    function () {
        var harness = createHarness();

        harness.connect("waze");

        harness.bridge.setLayout(
            "native-map"
        );

        var output =
            harness.recover();

        assertNavigationActive(output);

        var map =
            bridgeModule.findLayer(
                output,
                "navigation_map"
            );

        assert.strictEqual(
            map.bounds.width,
            1088
        );

        assert.strictEqual(
            map.bounds.height,
            480
        );

        assert.strictEqual(
            map.bounds.x,
            416
        );

        assert.strictEqual(
            map.bounds.y,
            120
        );
    }
);

test(
    "Hidden bridge layout preserves gauges",
    function () {
        var harness = createHarness();

        harness.connect("apple-maps");

        harness.bridge.setLayout(
            "hidden"
        );

        var output =
            harness.recover();

        assertNavigationHidden(output);

        assert.strictEqual(
            output.gaugesVisible,
            true
        );
    }
);

test(
    "Artwork disabled preserves music metadata",
    function () {
        var harness = createHarness();

        harness.connect("apple-maps");

        var output =
            harness.recover(
                0,
                1,
                {},
                false
            );

        assertNavigationActive(output);

        assert.strictEqual(
            output.musicMetadataVisible,
            true
        );

        assert.strictEqual(
            output.artworkVisible,
            false
        );
    }
);

test(
    "Graphics failure hides all custom layers",
    function () {
        var harness = createHarness();

        harness.connect("apple-maps");

        harness.recover();

        var frame =
            createGraphicsFrame(
                harness.clock.read()
            );

        frame.customDisplayVisible = false;

        frame.gaugesVisible = false;

        var output =
            harness.bridge.renderFrame(
                frame
            );

        assertNavigationHidden(output);

        assert.strictEqual(
            output.gaugesVisible,
            false
        );

        assert.strictEqual(
            output.layers.length,
            0
        );
    }
);

test(
    "Unsafe graphics layer rejected",
    function () {
        var harness = createHarness();

        var frame =
            createGraphicsFrame(
                harness.clock.read()
            );

        frame.layers[1]
            .vehicleOutputAllowed = true;

        var output =
            harness.bridge.renderFrame(
                frame
            );

        assert.strictEqual(
            output.customDisplayVisible,
            false
        );

        assert.strictEqual(
            output.layers.length,
            0
        );

        assertOffline(output);
    }
);

test(
    "Evaluation gap requires fresh recovery",
    function () {
        var harness = createHarness();

        harness.connect("waze");

        harness.recover();

        harness.clock.advance(1000);

        harness.ingest();

        var output = harness.render();

        assertNavigationHidden(output);

        assert.strictEqual(
            output.navigation.reason,
            "evaluation-gap"
        );

        assertNavigationActive(
            harness.recover()
        );
    }
);

test(
    "Bridge clock regression requires fallback",
    function () {
        var harness = createHarness();

        harness.connect("apple-maps");

        harness.recover();

        harness.clock.set(500);

        var output = harness.render();

        assertNavigationHidden(output);

        assert.strictEqual(
            output.customDisplayVisible,
            false
        );

        assert.strictEqual(
            output.reason,
            "clock-error"
        );
    }
);

test(
    "Bridge preserves non-navigation layers",
    function () {
        var harness = createHarness();

        harness.connect("apple-maps");

        harness.recover(3, 1);

        var original =
            createGraphicsFrame(
                harness.clock.read(),
                3,
                1
            );

        var saved = clone(original);

        var output =
            harness.bridge.renderFrame(
                original
            );

        assertNavigationActive(output);

        [
            "gauge_overlay",
            "bc_panel",
            "album_artwork",
            "bottom_bar",
            "dynamic_text"
        ].forEach(function (id) {
            assert.deepStrictEqual(
                bridgeModule.findLayer(
                    output,
                    id
                ),

                bridgeModule.findLayer(
                    original,
                    id
                )
            );
        });

        assert.deepStrictEqual(
            original,
            saved
        );
    }
);

test(
    "Distance formatting",
    function () {
        assert.strictEqual(
            bridgeModule.formatDistance(
                100
            ),
            "330 ft"
        );

        assert.strictEqual(
            bridgeModule.formatDistance(
                1609.344
            ),
            "1.0 mi"
        );

        assert.strictEqual(
            bridgeModule.formatDistance(
                null
            ),
            ""
        );
    }
);

test(
    "Bridge disabled preserves healthy gauges",
    function () {
        var harness = createHarness();

        harness.connect("apple-maps");

        harness.recover();

        harness.bridge.setEnabled(false);

        var output = harness.render();

        assertNavigationHidden(output);

        assert.strictEqual(
            output.gaugesVisible,
            true
        );
    }
);

test(
    "Bridge reset restores defaults",
    function () {
        var harness = createHarness();

        harness.connect("waze");

        harness.recover();

        harness.bridge.setLayout(
            "native-map"
        );

        harness.bridge.setNavigationEnabled(
            false
        );

        var status =
            harness.bridge.reset();

        assert.strictEqual(
            status.preferences.layout,
            "full-width"
        );

        assert.strictEqual(
            status.preferences.navigationEnabled,
            true
        );

        assert.strictEqual(
            status.adapter.connected,
            false
        );

        assert.strictEqual(
            status.statistics.frames,
            0
        );
    }
);

/*
 * FINAL TEST SUMMARY
 */

console.log("");
console.log(
    "========================================"
);

console.log(
    "ID7-FullMap Navigation Test Summary"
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
        "Navigation tests FAILED."
    );

    process.exitCode = 1;

} else {
    console.log(
        "All offline navigation tests PASSED."
    );
}
