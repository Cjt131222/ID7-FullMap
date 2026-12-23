"use strict";

/*
 * ID7-FullMap v0.14.1
 * Navigation Bridge Integration
 * Navigation Preference Fix
 *
 * BMW G30 530e xDrive
 * iDrive 7
 *
 * Offline simulation only.
 * Live CarPlay connection disabled.
 * Native vehicle rendering disabled.
 *
 * Module version retained for compatibility.
 */

var VERSION = "0.14.0";

var adapterModule = require("./navigation_adapter");
var layoutModule = require("./navigation_layout");
var guardModule = require("./navigation_guard");

var CONFIG = {
    width: 1920,
    height: 720,
    mapWidth: 1632,
    mapHeight: 720,
    targetFPS: 30,
    maxGraphicsFrameAgeMs: 500,

    supportedProviders: [
        "apple-maps",
        "waze",
        "google-maps"
    ],

    independentNavigationFallback: true,
    preserveHealthyGauges: true,
    preserveMusicMetadata: true,
    simulationOnly: true,
    liveNavigationVerified: false,
    nativeOutputEnabled: false,
    vehicleOutputAllowed: false
};

function clone(value) {
    return JSON.parse(JSON.stringify(value));
}

function finite(value) {
    return typeof value === "number" &&
        isFinite(value);
}

function getConfiguration() {
    return clone(CONFIG);
}

function getDefaultPreferences() {
    return {
        theme: 0,
        bcMode: 0,
        layout: "full-width",
        navigationEnabled: true,
        guidanceEnabled: true,
        artworkEnabled: true,
        nightMode: true
    };
}

function normalizePreferences(options) {
    options = options || {};

    var normalized =
        layoutModule.normalizeOptions(options);

    return {
        theme: normalized.theme,
        bcMode: normalized.bcMode,
        layout: normalized.layout,
        navigationEnabled: normalized.navigationEnabled,
        guidanceEnabled: normalized.guidanceEnabled,
        artworkEnabled: normalized.artworkEnabled,
        nightMode: normalized.nightMode
    };
}

function findLayer(frame, id) {
    if (
        !frame ||
        !Array.isArray(frame.layers)
    ) {
        return null;
    }

    for (var i = 0; i < frame.layers.length; i++) {
        if (frame.layers[i].id === id) {
            return frame.layers[i];
        }
    }

    return null;
}

/*
 * Both the graphics session and its map layer
 * must permit navigation.
 */

function graphicsAllowsNavigation(frame) {
    if (
        !frame ||
        frame.navigationVisible !== true
    ) {
        return false;
    }

    var mapLayer = findLayer(
        frame,
        "navigation_map"
    );

    return !!mapLayer &&
        mapLayer.visible === true;
}

function validateGraphicsFrame(frame, now) {
    if (
        !frame ||
        typeof frame !== "object"
    ) {
        return false;
    }

    if (
        frame.mode !== "offline-graphics-session" ||
        frame.simulationOnly !== true ||
        frame.nativeOutputEnabled !== false ||
        frame.vehicleOutputAllowed !== false ||
        frame.customDisplayVisible !== true ||
        frame.gaugesVisible !== true
    ) {
        return false;
    }

    if (
        frame.width !== CONFIG.width ||
        frame.height !== CONFIG.height
    ) {
        return false;
    }

    if (
        !finite(now) ||
        !finite(frame.timestamp) ||
        frame.timestamp < 0 ||
        frame.timestamp > now
    ) {
        return false;
    }

    if (
        now - frame.timestamp >=
        CONFIG.maxGraphicsFrameAgeMs
    ) {
        return false;
    }

    var expectedLayers = [
        "navigation_map",
        "gauge_overlay",
        "bc_panel",
        "album_artwork",
        "bottom_bar",
        "dynamic_text",
        "navigation_guidance"
    ];

    if (
        !Array.isArray(frame.layers) ||
        frame.layers.length !== expectedLayers.length
    ) {
        return false;
    }

    var visibleCount = 0;

    for (var i = 0; i < frame.layers.length; i++) {
        var layer = frame.layers[i];

        if (
            !layer ||
            layer.id !== expectedLayers[i]
        ) {
            return false;
        }

        if (
            layer.simulationOnly !== true ||
            layer.nativeOutputEnabled !== false ||
            layer.vehicleOutputAllowed !== false
        ) {
            return false;
        }

        if (typeof layer.visible !== "boolean") {
            return false;
        }

        if (layer.z !== (i + 1) * 10) {
            return false;
        }

        if (
            !layoutModule.validateBounds(
                layer.bounds
            )
        ) {
            return false;
        }

        if (layer.visible) {
            if (
                !layer.content ||
                typeof layer.content !== "object"
            ) {
                return false;
            }

            visibleCount++;

        } else if (layer.content !== null) {
            return false;
        }
    }

    if (
        visibleCount !== frame.visibleLayerCount
    ) {
        return false;
    }

    var gauges = findLayer(
        frame,
        "gauge_overlay"
    );

    if (
        !gauges ||
        gauges.visible !== true ||
        !gauges.content.uniforms
    ) {
        return false;
    }

    var u = gauges.content.uniforms;

    if (
        !layoutModule.validTheme(u.u_theme) ||
        !layoutModule.validBCMode(u.u_bcMode)
    ) {
        return false;
    }

    return true;
}

function formatDistance(meters) {
    if (
        !finite(meters) ||
        meters < 0
    ) {
        return "";
    }

    var feet = meters * 3.28084;

    if (feet < 1000) {
        return Math.round(feet / 10) * 10 + " ft";
    }

    var miles = meters / 1609.344;

    return miles.toFixed(1) + " mi";
}

function createNavigationContent(
    navigation,
    geometry
) {
    if (
        !navigation ||
        navigation.navigationVisible !== true ||
        !navigation.frame ||
        !geometry
    ) {
        return null;
    }

    var frame = navigation.frame;

    return {
        type: "simulation-navigation",
        provider: frame.provider,
        providerName: frame.providerName,
        contentId: frame.contentId,
        sequence: frame.sequence,
        timestamp: frame.timestamp,
        routeActive: frame.routeActive,
        nightMode: frame.nightMode,
        sourceWidth: frame.width,
        sourceHeight: frame.height,
        displayBounds: clone(geometry.bounds),
        safeArea: clone(geometry.safeArea),
        preserveAspectRatio: true,
        fit: "contain",
        pixelDataAvailable: false,
        liveVideoAvailable: false,
        simulationOnly: true,
        liveNavigationVerified: false,
        nativeOutputEnabled: false,
        vehicleOutputAllowed: false
    };
}

function createGuidanceContent(navigation) {
    if (
        !navigation ||
        navigation.guidanceVisible !== true ||
        !navigation.frame
    ) {
        return null;
    }

    var guidance =
        adapterModule.normalizeGuidance(
            navigation.frame.guidance
        );

    if (
        !guidance ||
        navigation.frame.routeActive !== true
    ) {
        return null;
    }

    return {
        type: "simulation-guidance",
        instruction: guidance.instruction,
        roadName: guidance.roadName,
        distanceMeters: guidance.distanceMeters,
        distance: formatDistance(
            guidance.distanceMeters
        ),
        provider: navigation.frame.provider,
        simulationOnly: true,
        nativeOutputEnabled: false,
        vehicleOutputAllowed: false
    };
}

function hideLayer(layer) {
    if (!layer) {
        return;
    }

    layer.visible = false;
    layer.content = null;
}

function countVisibleLayers(layers) {
    var count = 0;

    layers.forEach(function (layer) {
        if (layer.visible === true) {
            count++;
        }
    });

    return count;
}

function createFallback(
    now,
    reason,
    navigation
) {
    return {
        version: VERSION,
        timestamp: now,
        mode: "offline-navigation-bridge",
        state: "graphics-fallback-required",
        reason: reason,
        width: CONFIG.width,
        height: CONFIG.height,
        layers: [],
        visibleLayerCount: 0,
        customDisplayVisible: false,
        gaugesVisible: false,
        navigationVisible: false,
        guidanceVisible: false,
        mediaVisible: false,
        musicMetadataVisible: false,
        artworkVisible: false,
        extendedTelemetry: null,

        navigation: navigation
            ? clone(navigation)
            : null,

        navigationLayout: null,
        navigationFallbackRequired: true,
        factoryFallbackRequired: true,
        factoryFallbackVerified: false,
        factoryFallbackExecuted: false,
        simulationOnly: true,
        liveNavigationVerified: false,
        nativeOutputEnabled: false,
        vehicleOutputAllowed: false
    };
}

function mergeGraphicsFrame(
    graphicsFrame,
    navigation,
    preferences,
    now
) {
    if (
        !validateGraphicsFrame(
            graphicsFrame,
            now
        )
    ) {
        return createFallback(
            now,
            "invalid-graphics-frame",
            null
        );
    }

    preferences =
        normalizePreferences(preferences);

    var output = clone(graphicsFrame);

    var gaugeLayer = findLayer(
        output,
        "gauge_overlay"
    );

    var mapLayer = findLayer(
        output,
        "navigation_map"
    );

    var guidanceLayer = findLayer(
        output,
        "navigation_guidance"
    );

    var uniforms =
        gaugeLayer.content.uniforms;

    /*
     * Preserve the active graphics theme,
     * BC mode and artwork preference.
     */

    preferences.theme = uniforms.u_theme;
    preferences.bcMode = uniforms.u_bcMode;

    preferences.artworkEnabled =
        output.artworkVisible === true;

    var navigationHealthy =
        navigation &&
        navigation.simulationOnly === true &&
        navigation.nativeOutputEnabled === false &&
        navigation.vehicleOutputAllowed === false &&
        navigation.liveNavigationVerified === false &&
        navigation.state === "simulation-active" &&
        navigation.graphicsHealthy === true &&
        navigation.navigationVisible === true &&
        navigation.frame &&
        finite(navigation.timestamp) &&
        navigation.timestamp >= 0 &&
        navigation.timestamp <= now &&
        now - navigation.timestamp < 500;

    if (navigationHealthy) {
        navigationHealthy =
            adapterModule.normalizeFrame(
                navigation.frame,
                now
            ).valid === true;
    }

    /*
     * v0.14.1 preference fix:
     *
     * Never restore a navigation layer that
     * the original graphics session disabled.
     */

    var mapAllowed =
        navigationHealthy &&
        preferences.navigationEnabled &&
        graphicsAllowsNavigation(graphicsFrame) &&
        preferences.layout !== "hidden";

    var guidanceAllowed =
        mapAllowed &&
        preferences.guidanceEnabled &&
        navigation.guidanceVisible === true;

    var plan = layoutModule.createLayout({
        theme: preferences.theme,
        bcMode: preferences.bcMode,

        layout: mapAllowed
            ? preferences.layout
            : "hidden",

        navigationEnabled:
            mapAllowed === true,

        guidanceEnabled:
            guidanceAllowed === true,

        artworkEnabled:
            preferences.artworkEnabled,

        nightMode:
            preferences.nightMode
    });

    var validation =
        layoutModule.validateLayout(plan);

    if (!validation.valid) {
        plan =
            layoutModule.createFallbackLayout(
                preferences
            );

        mapAllowed = false;
        guidanceAllowed = false;
    }

    /*
     * Only navigation layers are modified.
     * Existing gauges, media, artwork and
     * dynamic text remain unchanged.
     */

    hideLayer(mapLayer);
    hideLayer(guidanceLayer);

    if (
        mapAllowed &&
        plan.navigationVisible &&
        plan.map
    ) {
        var mapContent =
            createNavigationContent(
                navigation,
                plan.map
            );

        if (mapContent) {
            mapLayer.visible = true;

            mapLayer.bounds =
                clone(plan.map.bounds);

            mapLayer.content = mapContent;
        }
    }

    if (
        mapLayer.visible &&
        guidanceAllowed
    ) {
        var guidanceContent =
            createGuidanceContent(
                navigation
            );

        var guidanceBounds =
            layoutModule.getGuidanceBounds(
                plan.layout
            );

        if (
            guidanceContent &&
            layoutModule.validateBounds(
                guidanceBounds
            )
        ) {
            guidanceLayer.visible = true;
            guidanceLayer.bounds = guidanceBounds;
            guidanceLayer.content = guidanceContent;
        }
    }

    output.version = VERSION;

    output.mode =
        "offline-navigation-bridge";

    output.timestamp = now;

    output.graphicsTimestamp =
        graphicsFrame.timestamp;

    output.navigationVisible =
        mapLayer.visible === true;

    output.guidanceVisible =
        guidanceLayer.visible === true;

    output.visibleLayerCount =
        countVisibleLayers(output.layers);

    output.navigation =
        navigation &&
        navigation.simulationOnly === true &&
        navigation.vehicleOutputAllowed === false

            ? {
                state: navigation.state,
                reason: navigation.reason,
                provider: navigation.provider,
                providerName: navigation.providerName,

                recoveryProgress:
                    navigation.recoveryProgress,

                simulationOnly: true,
                vehicleOutputAllowed: false
            }

            : null;

    output.navigationLayout = plan;

    output.navigationFallbackRequired =
        !output.navigationVisible;

    output.factoryFallbackRequired = true;
    output.factoryFallbackVerified = false;
    output.factoryFallbackExecuted = false;
    output.simulationOnly = true;
    output.liveNavigationVerified = false;
    output.nativeOutputEnabled = false;
    output.vehicleOutputAllowed = false;

    return output;
}

function createBridge(options) {
    options = options || {};

    var clock =
        typeof options.clock === "function"
            ? options.clock
            : Date.now;

    var adapter =
        adapterModule.createAdapter({
            clock: clock
        });

    var guard =
        guardModule.createGuard({
            clock: clock
        });

    var preferences =
        normalizePreferences(
            options.preferences ||
            getDefaultPreferences()
        );

    var enabled = true;
    var lastClock = null;
    var lastFrame = null;

    function createStatistics() {
        return {
            frames: 0,
            navigationFrames: 0,
            guidanceFrames: 0,
            navigationFallbackFrames: 0,
            graphicsFallbackFrames: 0,
            preservedGaugeFrames: 0,
            preservedMusicFrames: 0,
            rejectedGraphicsFrames: 0,
            clockErrors: 0,
            renderErrors: 0
        };
    }

    var statistics = createStatistics();

    function readClock() {
        var now;

        try {
            now = clock();

        } catch (error) {
            now = null;
        }

        if (
            !finite(now) ||
            now < 0 ||
            (
                lastClock !== null &&
                now < lastClock
            )
        ) {
            statistics.clockErrors++;

            lastClock = null;

            adapter.reset();
            guard.reset();

            if (!enabled) {
                adapter.setEnabled(false);
                guard.setEnabled(false);
            }

            return null;
        }

        lastClock = now;

        return now;
    }

    function connect(provider) {
        if (!enabled) {
            return {
                accepted: false,
                reason: "bridge-disabled"
            };
        }

        var previous =
            adapter.getStatus();

        var result =
            adapter.connect(provider);

        if (
            result.accepted &&
            (
                previous.connected !== true ||
                previous.provider !== provider
            )
        ) {
            guard.reset();

            lastFrame = null;
        }

        return result;
    }

    function disconnect(reason) {
        var result =
            adapter.disconnect(
                reason || "disconnected"
            );

        guard.reset();

        if (!enabled) {
            guard.setEnabled(false);
        }

        lastFrame = null;

        return result;
    }

    function ingest(frame) {
        if (!enabled) {
            return {
                accepted: false,
                reason: "bridge-disabled"
            };
        }

        return adapter.ingest(frame);
    }

    function finish(frame) {
        lastFrame = clone(frame);

        if (
            frame.customDisplayVisible !== true
        ) {
            statistics.graphicsFallbackFrames++;

        } else {
            if (frame.navigationVisible) {
                statistics.navigationFrames++;

            } else {
                statistics.navigationFallbackFrames++;

                if (frame.gaugesVisible) {
                    statistics.preservedGaugeFrames++;
                }

                if (
                    frame.musicMetadataVisible === true
                ) {
                    statistics.preservedMusicFrames++;
                }
            }

            if (frame.guidanceVisible) {
                statistics.guidanceFrames++;
            }
        }

        return clone(lastFrame);
    }

    function renderFrame(graphicsFrame) {
        statistics.frames++;

        var now = readClock();

        if (now === null) {
            return finish(
                createFallback(
                    null,
                    "clock-error",
                    null
                )
            );
        }

        try {
            var validGraphics =
                validateGraphicsFrame(
                    graphicsFrame,
                    now
                );

            var snapshot =
                adapter.snapshot();

            if (!validGraphics) {
                statistics.rejectedGraphicsFrames++;

                guard.evaluate(
                    snapshot,
                    null,
                    preferences
                );

                return finish(
                    createFallback(
                        now,
                        "graphics-fallback-required",
                        null
                    )
                );
            }

            var navigationPreferences =
                clone(preferences);

            /*
             * v0.14.1 recovery preference fix:
             *
             * The guard receives the effective
             * navigation preference, including
             * the original graphics session.
             *
             * This prevents recovery from
             * continuing while navigation is
             * disabled by the graphics session.
             */

            if (
                !enabled ||
                !graphicsAllowsNavigation(
                    graphicsFrame
                )
            ) {
                navigationPreferences
                    .navigationEnabled = false;
            }

            var navigation =
                guard.evaluate(
                    snapshot,
                    graphicsFrame,
                    navigationPreferences
                );

            var completedAt = readClock();

            if (
                completedAt === null ||
                !validateGraphicsFrame(
                    graphicsFrame,
                    completedAt
                )
            ) {
                guard.reset();

                if (!enabled) {
                    guard.setEnabled(false);
                }

                return finish(
                    createFallback(
                        completedAt,
                        "graphics-frame-expired",
                        null
                    )
                );
            }

            var output =
                mergeGraphicsFrame(
                    graphicsFrame,
                    navigation,
                    navigationPreferences,
                    completedAt
                );

            return finish(output);

        } catch (error) {
            statistics.renderErrors++;

            guard.reset();

            if (!enabled) {
                guard.setEnabled(false);
            }

            return finish(
                createFallback(
                    now,
                    "navigation-bridge-error",
                    null
                )
            );
        }
    }

    function setNavigationEnabled(value) {
        if (typeof value !== "boolean") {
            return false;
        }

        if (
            preferences.navigationEnabled !== value
        ) {
            preferences.navigationEnabled = value;

            guard.reset();

            if (!enabled) {
                guard.setEnabled(false);
            }

            lastFrame = null;
        }

        return true;
    }

    function setGuidanceEnabled(value) {
        if (typeof value !== "boolean") {
            return false;
        }

        preferences.guidanceEnabled = value;

        lastFrame = null;

        return true;
    }

    function setLayout(value) {
        if (
            !layoutModule.validLayout(value)
        ) {
            return false;
        }

        if (preferences.layout !== value) {
            preferences.layout = value;

            guard.reset();

            if (!enabled) {
                guard.setEnabled(false);
            }

            lastFrame = null;
        }

        return true;
    }

    function setNightMode(value) {
        if (typeof value !== "boolean") {
            return false;
        }

        preferences.nightMode = value;

        lastFrame = null;

        return true;
    }

    function setEnabled(value) {
        if (typeof value !== "boolean") {
            return false;
        }

        if (enabled === value) {
            return true;
        }

        enabled = value;

        adapter.setEnabled(value);
        guard.setEnabled(value);

        lastFrame = null;

        return true;
    }

    function getStatus() {
        return {
            version: VERSION,
            enabled: enabled,

            preferences:
                clone(preferences),

            adapter:
                adapter.getStatus(),

            guard:
                guard.getStatus(),

            statistics:
                clone(statistics),

            lastFrameVisibility:
                lastFrame

                    ? {
                        customDisplayVisible:
                            lastFrame.customDisplayVisible,

                        gaugesVisible:
                            lastFrame.gaugesVisible,

                        navigationVisible:
                            lastFrame.navigationVisible,

                        guidanceVisible:
                            lastFrame.guidanceVisible,

                        musicMetadataVisible:
                            lastFrame.musicMetadataVisible,

                        artworkVisible:
                            lastFrame.artworkVisible
                    }

                    : null,

            simulationOnly: true,
            liveNavigationVerified: false,
            nativeOutputEnabled: false,
            vehicleOutputAllowed: false
        };
    }

    function reset() {
        enabled = true;

        lastClock = null;
        lastFrame = null;

        preferences =
            getDefaultPreferences();

        adapter.reset();
        guard.reset();

        statistics =
            createStatistics();

        return getStatus();
    }

    return {
        connect: connect,
        disconnect: disconnect,
        ingest: ingest,
        renderFrame: renderFrame,

        setNavigationEnabled:
            setNavigationEnabled,

        setGuidanceEnabled:
            setGuidanceEnabled,

        setLayout: setLayout,
        setNightMode: setNightMode,
        setEnabled: setEnabled,
        getStatus: getStatus,

        getStatistics: function () {
            return clone(statistics);
        },

        getTransitions: function () {
            return guard.getTransitions();
        },

        reset: reset,

        canConnectToVehicle: function () {
            return false;
        },

        canConnectToCarPlay: function () {
            return false;
        },

        canRenderOnVehicle: function () {
            return false;
        }
    };
}

function canConnectToVehicle() {
    return false;
}

function canConnectToCarPlay() {
    return false;
}

function canRenderOnVehicle() {
    return false;
}

module.exports = {
    version: VERSION,

    getConfiguration:
        getConfiguration,

    getDefaultPreferences:
        getDefaultPreferences,

    normalizePreferences:
        normalizePreferences,

    findLayer: findLayer,

    validateGraphicsFrame:
        validateGraphicsFrame,

    formatDistance:
        formatDistance,

    createNavigationContent:
        createNavigationContent,

    createGuidanceContent:
        createGuidanceContent,

    mergeGraphicsFrame:
        mergeGraphicsFrame,

    createBridge:
        createBridge,

    canConnectToVehicle:
        canConnectToVehicle,

    canConnectToCarPlay:
        canConnectToCarPlay,

    canRenderOnVehicle:
        canRenderOnVehicle
};

if (require.main === module) {
    console.log(
        "ID7-FullMap Navigation Bridge v" +
        VERSION
    );

    console.log(
        "Navigation preference fix: v0.14.1"
    );

    console.log(
        "Supported simulation providers:"
    );

    CONFIG.supportedProviders.forEach(
        function (provider) {
            console.log(
                " - " +
                adapterModule.getProviderName(
                    provider
                )
            );
        }
    );

    console.log(
        "Graphics navigation preference respected."
    );

    console.log(
        "Independent navigation fallback enabled."
    );

    console.log(
        "Live CarPlay connection disabled."
    );

    console.log(
        "Vehicle rendering disabled."
    );
}
