"use strict";

/*
 * ID7-FullMap v0.14.0
 * Navigation Layout Foundation
 *
 * BMW G30 530e xDrive
 * iDrive 7
 *
 * Offline simulation only.
 * Native vehicle rendering disabled.
 */

var VERSION = "0.14.0";

var DISPLAY = {
    width: 1920,
    height: 720,
    statusBarHeight: 70
};

var CONFIG = {
    displayWidth: 1920,
    displayHeight: 720,

    mapWidth: 1632,
    mapHeight: 720,

    nativeMapWidth: 1088,
    nativeMapHeight: 480,

    themeCount: 5,
    bcModeCount: 6,

    simulationOnly: true,
    liveNavigationVerified: false,
    nativeOutputEnabled: false,
    vehicleOutputAllowed: false
};

var LAYOUTS = {
    FULL_WIDTH: "full-width",
    NATIVE: "native-map",
    HIDDEN: "hidden"
};

var THEMES = [
    "luxury_hybrid",
    "minimalist_fullmap",
    "modern_bmw",
    "classic_digital",
    "executive_fullview"
];

var BC_MODES = [
    "standard",
    "music",
    "g-force",
    "trip-data",
    "fuel-economy",
    "sport-displays"
];

function clone(value) {
    return JSON.parse(JSON.stringify(value));
}

function finite(value) {
    return typeof value === "number" &&
        isFinite(value);
}

function integer(value) {
    return finite(value) &&
        Math.floor(value) === value;
}

function validTheme(theme) {
    return integer(theme) &&
        theme >= 0 &&
        theme < THEMES.length;
}

function validBCMode(mode) {
    return integer(mode) &&
        mode >= 0 &&
        mode < BC_MODES.length;
}

function validLayout(layout) {
    return layout === LAYOUTS.FULL_WIDTH ||
        layout === LAYOUTS.NATIVE ||
        layout === LAYOUTS.HIDDEN;
}

function createBounds(x, y, width, height) {
    return {
        x: x,
        y: y,
        width: width,
        height: height
    };
}

function validateBounds(bounds) {
    if (!bounds ||
        typeof bounds !== "object") {
        return false;
    }

    return finite(bounds.x) &&
        finite(bounds.y) &&
        finite(bounds.width) &&
        finite(bounds.height) &&

        bounds.x >= 0 &&
        bounds.y >= 0 &&

        bounds.width > 0 &&
        bounds.height > 0 &&

        bounds.x + bounds.width <=
            DISPLAY.width &&

        bounds.y + bounds.height <=
            DISPLAY.height;
}

function containsBounds(outer, inner) {
    if (
        !validateBounds(outer) ||
        !validateBounds(inner)
    ) {
        return false;
    }

    return inner.x >= outer.x &&
        inner.y >= outer.y &&

        inner.x + inner.width <=
            outer.x + outer.width &&

        inner.y + inner.height <=
            outer.y + outer.height;
}

function intersects(a, b) {
    if (
        !validateBounds(a) ||
        !validateBounds(b)
    ) {
        return false;
    }

    return a.x < b.x + b.width &&
        a.x + a.width > b.x &&
        a.y < b.y + b.height &&
        a.y + a.height > b.y;
}

function getConfiguration() {
    return clone(CONFIG);
}

function getLayouts() {
    return clone(LAYOUTS);
}

function getThemes() {
    return THEMES.slice();
}

function getBCModes() {
    return BC_MODES.slice();
}

function getDisplayBounds() {
    return createBounds(
        0,
        0,
        DISPLAY.width,
        DISPLAY.height
    );
}

function getStatusBarBounds() {
    return createBounds(
        0,
        DISPLAY.height -
            DISPLAY.statusBarHeight,
        DISPLAY.width,
        DISPLAY.statusBarHeight
    );
}

function getFullWidthBounds() {
    return createBounds(
        144,
        0,
        CONFIG.mapWidth,
        CONFIG.mapHeight
    );
}

function getNativeMapBounds() {
    return createBounds(
        416,
        120,
        CONFIG.nativeMapWidth,
        CONFIG.nativeMapHeight
    );
}

function getSafeArea(layout) {
    if (layout === LAYOUTS.FULL_WIDTH) {
        return createBounds(
            460,
            80,
            1000,
            560
        );
    }

    if (layout === LAYOUTS.NATIVE) {
        return createBounds(
            460,
            140,
            1000,
            440
        );
    }

    return null;
}

function getGuidanceBounds(layout) {
    if (layout === LAYOUTS.FULL_WIDTH) {
        return createBounds(
            710,
            80,
            500,
            90
        );
    }

    if (layout === LAYOUTS.NATIVE) {
        return createBounds(
            710,
            140,
            500,
            90
        );
    }

    return null;
}

function getGaugeBounds(theme) {
    if (!validTheme(theme)) {
        return null;
    }

    var left;

    switch (theme) {
        case 0:
            left = createBounds(
                0, 40, 460, 590
            );
            break;

        case 1:
            left = createBounds(
                35, 185, 400, 300
            );
            break;

        case 2:
            left = createBounds(
                0, 40, 460, 590
            );
            break;

        case 3:
            left = createBounds(
                0, 80, 460, 480
            );
            break;

        case 4:
            left = createBounds(
                0, 60, 460, 550
            );
            break;
    }

    return {
        theme: theme,
        themeName: THEMES[theme],

        left: left,

        right: createBounds(
            DISPLAY.width -
                left.x -
                left.width,
            left.y,
            left.width,
            left.height
        ),

        simulationOnly: true,
        vehicleOutputAllowed: false
    };
}

function getBCPanelBounds(mode) {
    if (!validBCMode(mode) ||
        mode === 0) {
        return null;
    }

    return createBounds(
        1490,
        100,
        390,
        510
    );
}

function getArtworkBounds(mode) {
    if (mode !== 1) {
        return null;
    }

    return createBounds(
        1585,
        160,
        200,
        200
    );
}

function getCompactPowerBounds(mode) {
    if (!validBCMode(mode) ||
        mode === 0) {
        return null;
    }

    return createBounds(
        1505,
        550,
        360,
        65
    );
}

function getMapBounds(layout) {
    switch (layout) {
        case LAYOUTS.FULL_WIDTH:
            return getFullWidthBounds();

        case LAYOUTS.NATIVE:
            return getNativeMapBounds();

        default:
            return null;
    }
}

function normalizeOptions(options) {
    options = options || {};

    return {
        theme: validTheme(options.theme)
            ? options.theme
            : 0,

        bcMode: validBCMode(options.bcMode)
            ? options.bcMode
            : 0,

        layout: validLayout(options.layout)
            ? options.layout
            : LAYOUTS.FULL_WIDTH,

        navigationEnabled:
            options.navigationEnabled !== false,

        guidanceEnabled:
            options.guidanceEnabled !== false,

        artworkEnabled:
            options.artworkEnabled !== false,

        nightMode:
            options.nightMode !== false,

        simulationOnly: true,
        vehicleOutputAllowed: false
    };
}

function selectLayout(options) {
    var preferences =
        normalizeOptions(options);

    if (!preferences.navigationEnabled) {
        return LAYOUTS.HIDDEN;
    }

    return preferences.layout;
}

function createMapGeometry(layout) {
    var bounds = getMapBounds(layout);

    if (!bounds) {
        return null;
    }

    var safeArea = getSafeArea(layout);

    return {
        bounds: bounds,

        source: {
            width: bounds.width,
            height: bounds.height
        },

        safeArea: safeArea,

        localSafeArea: {
            x: safeArea.x - bounds.x,
            y: safeArea.y - bounds.y,
            width: safeArea.width,
            height: safeArea.height
        },

        preserveAspectRatio: true,

        fit: "contain",

        zIndex: 10,

        behindCustomGauges: true,

        behindFactoryGaugesVerified: false,

        simulationOnly: true,
        nativeOutputEnabled: false,
        vehicleOutputAllowed: false
    };
}

function createLayer(
    id,
    visible,
    bounds,
    zIndex
) {
    return {
        id: id,

        visible: visible === true,

        bounds: visible === true
            ? clone(bounds)
            : null,

        zIndex: zIndex,

        simulationOnly: true,
        nativeOutputEnabled: false,
        vehicleOutputAllowed: false
    };
}

function createLayout(options) {
    var preferences =
        normalizeOptions(options);

    var layout = selectLayout(preferences);

    var mapVisible =
        layout !== LAYOUTS.HIDDEN;

    var geometry =
        createMapGeometry(layout);

    var gauges =
        getGaugeBounds(preferences.theme);

    var panel =
        getBCPanelBounds(preferences.bcMode);

    var artwork =
        getArtworkBounds(preferences.bcMode);

    var compactPower =
        getCompactPowerBounds(
            preferences.bcMode
        );

    var guidanceVisible =
        mapVisible &&
        preferences.guidanceEnabled;

    var artworkVisible =
        preferences.bcMode === 1 &&
        preferences.artworkEnabled;

    var layers = [
        createLayer(
            "navigation_map",
            mapVisible,
            geometry
                ? geometry.bounds
                : null,
            10
        ),

        createLayer(
            "gauge_overlay",
            true,
            getDisplayBounds(),
            20
        ),

        createLayer(
            "bc_panel",
            preferences.bcMode !== 0,
            panel,
            30
        ),

        createLayer(
            "album_artwork",
            artworkVisible,
            artwork,
            40
        ),

        createLayer(
            "bottom_bar",
            true,
            getStatusBarBounds(),
            50
        ),

        createLayer(
            "dynamic_text",
            true,
            getDisplayBounds(),
            60
        ),

        createLayer(
            "navigation_guidance",
            guidanceVisible,
            getGuidanceBounds(layout),
            70
        )
    ];

    return {
        version: VERSION,

        mode: "offline-navigation-layout",

        layout: layout,

        width: DISPLAY.width,
        height: DISPLAY.height,

        theme: preferences.theme,

        themeName:
            THEMES[preferences.theme],

        bcMode: preferences.bcMode,

        bcModeName:
            BC_MODES[preferences.bcMode],

        nightMode: preferences.nightMode,

        navigationVisible: mapVisible,

        guidanceVisible: guidanceVisible,

        artworkVisible: artworkVisible,

        map: geometry,

        gauges: gauges,

        bcPanel: panel,

        compactPower: compactPower,

        statusBar: getStatusBarBounds(),

        layers: layers,

        factoryFallbackRequired: true,
        factoryFallbackVerified: false,
        factoryFallbackExecuted: false,

        simulationOnly: true,
        liveNavigationVerified: false,
        nativeOutputEnabled: false,
        vehicleOutputAllowed: false
    };
}

function validateLayout(plan) {
    var errors = [];

    if (!plan ||
        typeof plan !== "object") {
        return {
            valid: false,
            errors: ["invalid-layout"]
        };
    }

    if (
        plan.simulationOnly !== true ||
        plan.nativeOutputEnabled !== false ||
        plan.vehicleOutputAllowed !== false
    ) {
        errors.push("unsafe-layout");
    }

    if (
        plan.width !== DISPLAY.width ||
        plan.height !== DISPLAY.height
    ) {
        errors.push("invalid-display-size");
    }

    if (!validLayout(plan.layout)) {
        errors.push("invalid-layout-type");
    }

    if (!validTheme(plan.theme)) {
        errors.push("invalid-theme");
    }

    if (!validBCMode(plan.bcMode)) {
        errors.push("invalid-bc-mode");
    }

    if (
        typeof plan.navigationVisible !==
            "boolean" ||

        typeof plan.guidanceVisible !==
            "boolean" ||

        typeof plan.artworkVisible !==
            "boolean"
    ) {
        errors.push(
            "invalid-visibility-state"
        );
    }

    if (plan.navigationVisible) {
        if (!plan.map) {
            errors.push("missing-map");

        } else {
            if (!validateBounds(
                plan.map.bounds
            )) {
                errors.push(
                    "invalid-map-bounds"
                );
            }

            if (!containsBounds(
                plan.map.bounds,
                plan.map.safeArea
            )) {
                errors.push(
                    "invalid-safe-area"
                );
            }

            if (
                plan.map.simulationOnly !== true ||
                plan.map.nativeOutputEnabled !== false ||
                plan.map.vehicleOutputAllowed !== false
            ) {
                errors.push(
                    "unsafe-map-geometry"
                );
            }
        }

    } else if (plan.map !== null) {
        errors.push("hidden-map-present");
    }

    if (
        plan.layout === LAYOUTS.HIDDEN &&
        plan.navigationVisible
    ) {
        errors.push(
            "hidden-layout-visible"
        );
    }

    if (
        !plan.navigationVisible &&
        plan.guidanceVisible
    ) {
        errors.push(
            "guidance-without-map"
        );
    }

    if (
        !plan.gauges ||
        !validateBounds(plan.gauges.left) ||
        !validateBounds(plan.gauges.right)
    ) {
        errors.push(
            "invalid-gauge-bounds"
        );
    }

    if (!validateBounds(plan.statusBar)) {
        errors.push(
            "invalid-status-bar"
        );
    }

    if (
        plan.artworkVisible &&
        plan.bcMode !== 1
    ) {
        errors.push(
            "artwork-outside-music-mode"
        );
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
        !Array.isArray(plan.layers) ||
        plan.layers.length !==
            expectedLayers.length
    ) {
        errors.push(
            "invalid-layer-count"
        );

    } else {
        plan.layers.forEach(
            function (layer, index) {

                if (
                    !layer ||
                    layer.id !==
                        expectedLayers[index]
                ) {
                    errors.push(
                        "invalid-layer-order"
                    );

                    return;
                }

                if (
                    layer.simulationOnly !== true ||
                    layer.nativeOutputEnabled !== false ||
                    layer.vehicleOutputAllowed !== false
                ) {
                    errors.push(
                        "unsafe-layer-" +
                        layer.id
                    );
                }

                if (
                    layer.zIndex !==
                        (index + 1) * 10
                ) {
                    errors.push(
                        "invalid-layer-depth-" +
                        layer.id
                    );
                }

                if (
                    typeof layer.visible !==
                        "boolean"
                ) {
                    errors.push(
                        "invalid-layer-visibility-" +
                        layer.id
                    );
                }

                if (
                    layer.visible &&
                    !validateBounds(layer.bounds)
                ) {
                    errors.push(
                        "invalid-layer-bounds-" +
                        layer.id
                    );
                }

                if (
                    !layer.visible &&
                    layer.bounds !== null
                ) {
                    errors.push(
                        "hidden-layer-bounds-" +
                        layer.id
                    );
                }
            }
        );

        if (
            plan.layers[0] &&
            plan.layers[0].visible !==
                plan.navigationVisible
        ) {
            errors.push(
                "map-visibility-mismatch"
            );
        }

        if (
            plan.layers[3] &&
            plan.layers[3].visible !==
                plan.artworkVisible
        ) {
            errors.push(
                "artwork-visibility-mismatch"
            );
        }

        if (
            plan.layers[6] &&
            plan.layers[6].visible !==
                plan.guidanceVisible
        ) {
            errors.push(
                "guidance-visibility-mismatch"
            );
        }
    }

    return {
        valid: errors.length === 0,
        errors: errors
    };
}

function createFallbackLayout(options) {
    var preferences =
        normalizeOptions(options);

    preferences.layout =
        LAYOUTS.HIDDEN;

    preferences.navigationEnabled =
        false;

    preferences.guidanceEnabled =
        false;

    return createLayout(preferences);
}

function createManager(options) {
    var preferences =
        normalizeOptions(options);

    var statistics = {
        layoutsCreated: 0,
        validLayouts: 0,
        rejectedLayouts: 0,
        fallbackLayouts: 0
    };

    function update(next) {
        next = next || {};

        Object.keys(next).forEach(
            function (key) {

                if (
                    Object.prototype
                        .hasOwnProperty.call(
                            preferences,
                            key
                        ) &&

                    key !== "simulationOnly" &&
                    key !== "vehicleOutputAllowed"
                ) {
                    preferences[key] =
                        next[key];
                }
            }
        );

        preferences =
            normalizeOptions(preferences);

        return getLayout();
    }

    function getLayout() {
        statistics.layoutsCreated++;

        var plan =
            createLayout(preferences);

        var validation =
            validateLayout(plan);

        if (!validation.valid) {
            statistics.rejectedLayouts++;
            statistics.fallbackLayouts++;

            return createFallbackLayout(
                preferences
            );
        }

        statistics.validLayouts++;

        return plan;
    }

    function fallback() {
        statistics.fallbackLayouts++;

        return createFallbackLayout(
            preferences
        );
    }

    function reset() {
        preferences =
            normalizeOptions({});

        statistics = {
            layoutsCreated: 0,
            validLayouts: 0,
            rejectedLayouts: 0,
            fallbackLayouts: 0
        };

        return getLayout();
    }

    return {
        update: update,

        getLayout: getLayout,

        fallback: fallback,

        getPreferences: function () {
            return clone(preferences);
        },

        getStatistics: function () {
            return clone(statistics);
        },

        reset: reset,

        canRenderOnVehicle: function () {
            return false;
        }
    };
}

function canConnectToVehicle() {
    return false;
}

function canRenderOnVehicle() {
    return false;
}

module.exports = {
    version: VERSION,

    getConfiguration: getConfiguration,
    getLayouts: getLayouts,
    getThemes: getThemes,
    getBCModes: getBCModes,

    validTheme: validTheme,
    validBCMode: validBCMode,
    validLayout: validLayout,

    createBounds: createBounds,
    validateBounds: validateBounds,
    containsBounds: containsBounds,
    intersects: intersects,

    getDisplayBounds: getDisplayBounds,
    getStatusBarBounds: getStatusBarBounds,

    getFullWidthBounds: getFullWidthBounds,
    getNativeMapBounds: getNativeMapBounds,

    getMapBounds: getMapBounds,
    getSafeArea: getSafeArea,
    getGuidanceBounds: getGuidanceBounds,

    getGaugeBounds: getGaugeBounds,
    getBCPanelBounds: getBCPanelBounds,
    getArtworkBounds: getArtworkBounds,

    getCompactPowerBounds:
        getCompactPowerBounds,

    normalizeOptions: normalizeOptions,
    selectLayout: selectLayout,

    createMapGeometry: createMapGeometry,

    createLayout: createLayout,
    validateLayout: validateLayout,

    createFallbackLayout:
        createFallbackLayout,

    createManager: createManager,

    canConnectToVehicle:
        canConnectToVehicle,

    canRenderOnVehicle:
        canRenderOnVehicle
};

if (require.main === module) {
    var layout = createLayout({
        theme: 0,
        bcMode: 0,
        layout: LAYOUTS.FULL_WIDTH
    });

    var validation =
        validateLayout(layout);

    console.log(
        "ID7-FullMap Navigation Layout v" +
        VERSION
    );

    console.log(
        "Layout validation: " +
        (validation.valid ? "PASS" : "FAIL")
    );

    console.log(
        "Display: 1920 x 720"
    );

    console.log(
        "Navigation: 1632 x 720"
    );

    console.log(
        "Vehicle rendering disabled."
    );

    if (!validation.valid) {
        console.error(validation.errors);
        process.exitCode = 1;
    }
}
