"use strict";

/*
 * ID7-FullMap v0.11.0
 * Graphics Layer Management
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Offline graphics planning only.
 * Node.js 8 compatible syntax.
 * No native graphics submission.
 */

var VERSION = "0.11.0";

var WIDTH = 1920;
var HEIGHT = 720;

var LAYER_DEFINITIONS = [
    {
        id: "navigation_map",
        type: "map",
        z: 10
    },
    {
        id: "gauge_overlay",
        type: "shader",
        z: 20
    },
    {
        id: "bc_panel",
        type: "panel",
        z: 30
    },
    {
        id: "album_artwork",
        type: "artwork",
        z: 40
    },
    {
        id: "bottom_bar",
        type: "panel",
        z: 50
    },
    {
        id: "dynamic_text",
        type: "text",
        z: 60
    },
    {
        id: "navigation_guidance",
        type: "guidance",
        z: 70
    }
];

function isObject(value) {

    return value !== null &&
        typeof value === "object" &&
        !Array.isArray(value);
}

function isNumber(value) {

    return typeof value === "number" &&
        isFinite(value);
}

function clone(value) {

    return JSON.parse(JSON.stringify(value));
}

function fullBounds() {

    return {

        x: 0,
        y: 0,
        width: WIDTH,
        height: HEIGHT
    };
}

function validateBounds(bounds) {

    if (!isObject(bounds)) {

        return false;
    }

    return (

        isNumber(bounds.x) &&

        isNumber(bounds.y) &&

        isNumber(bounds.width) &&

        isNumber(bounds.height) &&

        bounds.x >= 0 &&

        bounds.y >= 0 &&

        bounds.width > 0 &&

        bounds.height > 0 &&

        bounds.x + bounds.width <= WIDTH &&

        bounds.y + bounds.height <= HEIGHT
    );
}

function getDefinitions() {

    return clone(LAYER_DEFINITIONS);
}

function getDefinition(id) {

    for (
        var i = 0;
        i < LAYER_DEFINITIONS.length;
        i++
    ) {

        if (LAYER_DEFINITIONS[i].id === id) {

            return clone(
                LAYER_DEFINITIONS[i]
            );
        }
    }

    return null;
}

function getConfiguration() {

    return {

        version: VERSION,

        displayWidth: WIDTH,

        displayHeight: HEIGHT,

        layerCount: LAYER_DEFINITIONS.length,

        simulationOnly: true,

        transparentOverlayRequired: true,

        factoryLayersManaged: false,

        factoryPriorityVerified: false,

        nativeOutputEnabled: false,

        vehicleOutputAllowed: false
    };
}

function createLayer(id, visible, bounds, content) {

    var definition = getDefinition(id);

    if (!definition ||
        !validateBounds(bounds)) {

        return null;
    }

    return {

        id: definition.id,

        type: definition.type,

        z: definition.z,

        visible: visible === true,

        bounds: clone(bounds),

        opacity: 1,

        exclusive: false,

        transparent: true,

        content: visible === true
            ? clone(content || {})
            : null,

        simulationOnly: true,

        nativeOutputEnabled: false,

        vehicleOutputAllowed: false
    };
}

function validateFrame(frame) {

    if (!isObject(frame)) {

        return false;
    }

    if (
        frame.mode !== "offline-graphics-plan" ||

        frame.simulationOnly !== true ||

        frame.nativeOutputEnabled !== false ||

        frame.vehicleOutputAllowed !== false ||

        frame.customDisplayVisible !== true ||

        frame.gaugesVisible !== true ||

        frame.width !== WIDTH ||

        frame.height !== HEIGHT
    ) {

        return false;
    }

    var graphics = frame.graphics;

    if (!isObject(graphics) ||

        graphics.simulationOnly !== true ||

        graphics.vehicleOutput !== false ||

        graphics.warning) {

        return false;
    }

    if (!isObject(graphics.shader) ||

        graphics.shader.loaded !== true ||

        graphics.shader.previewEligible !== true ||

        graphics.shader.vehicleOutput !== false) {

        return false;
    }

    var uniforms = graphics.shader.uniforms;

    if (!isObject(uniforms) ||

        !Array.isArray(uniforms.u_resolution) ||

        uniforms.u_resolution[0] !== WIDTH ||

        uniforms.u_resolution[1] !== HEIGHT ||

        !isNumber(uniforms.u_speed) ||

        uniforms.u_speed < 0 ||

        !isNumber(uniforms.u_power) ||

        uniforms.u_power < 0 ||

        uniforms.u_power > 100 ||

        uniforms.speedValid !== true ||

        uniforms.powerValid !== true) {

        return false;
    }

    if (!isNumber(uniforms.u_theme) ||

        Math.floor(uniforms.u_theme) !==
            uniforms.u_theme ||

        uniforms.u_theme < 0 ||

        uniforms.u_theme > 4 ||

        !isNumber(uniforms.u_bcMode) ||

        Math.floor(uniforms.u_bcMode) !==
            uniforms.u_bcMode ||

        uniforms.u_bcMode < 0 ||

        uniforms.u_bcMode > 5) {

        return false;
    }

    if (!Array.isArray(uniforms.u_accent) ||

        uniforms.u_accent.length !== 3) {

        return false;
    }

    for (var i = 0; i < 3; i++) {

        if (!isNumber(uniforms.u_accent[i]) ||

            uniforms.u_accent[i] < 0 ||

            uniforms.u_accent[i] > 1) {

            return false;
        }
    }

    return true;
}

function createFallback(reason) {

    return {

        version: VERSION,

        mode: "factory-fallback-required",

        reason: reason,

        width: WIDTH,

        height: HEIGHT,

        layers: [],

        visibleLayerCount: 0,

        customDisplayVisible: false,

        simulationOnly: true,

        nativeOutputEnabled: false,

        vehicleOutputAllowed: false,

        factoryFallbackRequired: true,

        factoryFallbackVerified: false,

        factoryFallbackExecuted: false
    };
}

function createLayerPlan(frame) {

    if (!validateFrame(frame)) {

        return createFallback(
            "invalid-or-unavailable-graphics"
        );
    }

    var graphics = frame.graphics;

    var layers = [];

    function add(id, visible, bounds, content) {

        var layer = createLayer(

            id,
            visible,
            bounds,
            content
        );

        if (!layer) {

            return false;
        }

        layers.push(layer);

        return true;
    }

    /*
     * Navigation map.
     *
     * Geometry describes the proposed offline
     * map area, not a verified BMW surface.
     */

    var mapVisible =

        frame.navigationVisible === true &&

        isObject(graphics.map) &&

        graphics.map.enabled === true;

    if (!add(

        "navigation_map",

        mapVisible,

        {
            x: 144,
            y: 0,
            width: 1632,
            height: 720
        },

        {
            source: "simulated-map",
            liveMapEnabled: false
        }

    )) {

        return createFallback(
            "invalid-map-layer"
        );
    }

    /*
     * Custom gauge shader.
     */

    if (!add(

        "gauge_overlay",

        true,

        fullBounds(),

        {
            shader: graphics.shader.filename,

            uniforms: graphics.shader.uniforms,

            shaderExecutionEnabled: false
        }

    )) {

        return createFallback(
            "invalid-gauge-layer"
        );
    }

    /*
     * BC information panel.
     */

    var panel = graphics.bcPanel;

    if (!isObject(panel) ||

        !validateBounds(panel.bounds)) {

        return createFallback(
            "invalid-bc-panel"
        );
    }

    var panelVisible =

        panel.visible === true &&

        graphics.shader.uniforms.u_bcMode !== 0;

    if (!add(

        "bc_panel",

        panelVisible,

        panel.bounds,

        {
            mode: panel.mode,

            content: panel.content
        }

    )) {

        return createFallback(
            "invalid-panel-layer"
        );
    }

    /*
     * Album artwork.
     *
     * Only placeholder references are prepared.
     * Actual image decoding remains disabled.
     */

    var artworkVisible =

        panelVisible &&

        graphics.shader.uniforms.u_bcMode === 1 &&

        frame.mediaVisible === true &&

        isObject(frame.artwork) &&

        frame.artwork.type === "placeholder" &&

        typeof frame.artwork.reference === "string";

    if (!add(

        "album_artwork",

        artworkVisible,

        {
            x: 1585,
            y: 160,
            width: 200,
            height: 200
        },

        {
            reference: artworkVisible
                ? frame.artwork.reference
                : null,

            decoded: false,

            textureUploaded: false
        }

    )) {

        return createFallback(
            "invalid-artwork-layer"
        );
    }

    /*
     * Bottom status bar.
     */

    if (!add(

        "bottom_bar",

        true,

        {
            x: 0,
            y: 650,
            width: WIDTH,
            height: 70
        },

        {
            configuration: graphics.bottomBar
        }

    )) {

        return createFallback(
            "invalid-bottom-bar"
        );
    }

    /*
     * Dynamic text commands.
     */

    if (!Array.isArray(graphics.text)) {

        return createFallback(
            "invalid-text-commands"
        );
    }

    var textCommands = [];

    for (
        var i = 0;
        i < graphics.text.length;
        i++
    ) {

        var command = graphics.text[i];

        if (!isObject(command) ||

            command.vehicleOutput !== false) {

            return createFallback(
                "unprotected-text-command"
            );
        }

        textCommands.push(clone(command));
    }

    if (!add(

        "dynamic_text",

        textCommands.length > 0,

        fullBounds(),

        {
            commands: textCommands
        }

    )) {

        return createFallback(
            "invalid-text-layer"
        );
    }

    /*
     * Navigation guidance.
     *
     * Reserved for simulated guidance.
     */

    var guidanceVisible =

        mapVisible &&

        isObject(graphics.guidance) &&

        graphics.guidance.simulationOnly === true;

    if (!add(

        "navigation_guidance",

        guidanceVisible,

        {
            x: 460,
            y: 80,
            width: 1000,
            height: 120
        },

        {
            guidance: guidanceVisible
                ? graphics.guidance
                : null
        }

    )) {

        return createFallback(
            "invalid-guidance-layer"
        );
    }

    layers.sort(function(a, b) {

        return a.z - b.z;
    });

    var visibleCount = 0;

    for (
        var j = 0;
        j < layers.length;
        j++
    ) {

        if (layers[j].visible) {

            visibleCount++;
        }
    }

    return {

        version: VERSION,

        mode: "offline-layer-plan",

        timestamp: frame.timestamp,

        width: WIDTH,

        height: HEIGHT,

        layers: layers,

        visibleLayerCount: visibleCount,

        customDisplayVisible: true,

        simulationOnly: true,

        factoryLayersManaged: false,

        factoryPriorityVerified: false,

        nativeOutputEnabled: false,

        vehicleOutputAllowed: false,

        factoryFallbackRequired: true,

        factoryFallbackVerified: false,

        factoryFallbackExecuted: false
    };
}

function createManager() {

    var statistics = {

        frames: 0,

        previewFrames: 0,

        fallbackFrames: 0
    };

    function update(frame) {

        statistics.frames++;

        var plan;

        try {

            plan = createLayerPlan(frame);

        } catch (error) {

            plan = createFallback(
                "layer-plan-error"
            );
        }

        if (plan.customDisplayVisible) {

            statistics.previewFrames++;

        } else {

            statistics.fallbackFrames++;
        }

        return plan;
    }

    function getStatistics() {

        return clone(statistics);
    }

    function reset() {

        statistics = {

            frames: 0,

            previewFrames: 0,

            fallbackFrames: 0
        };
    }

    return {

        update: update,

        getStatistics: getStatistics,

        reset: reset
    };
}

function canRenderOnVehicle() {

    return false;
}

module.exports = {

    version: VERSION,

    getConfiguration: getConfiguration,

    getDefinitions: getDefinitions,

    getDefinition: getDefinition,

    validateBounds: validateBounds,

    validateFrame: validateFrame,

    createLayer: createLayer,

    createLayerPlan: createLayerPlan,

    createFallback: createFallback,

    createManager: createManager,

    canRenderOnVehicle: canRenderOnVehicle
};

/*
 * Offline self-tests.
 */

if (require.main === module) {

    var assert = require("assert");

    var bridgeModule = require(
        "./graphics_bridge"
    );

    var vehicle = require(
        "./vehicle_adapter"
    );

    var media = require(
        "./media_adapter"
    );

    var now = 1000;

    var bridge = bridgeModule.createBridge({

        clock: function() {

            return now;
        }
    });

    var manager = createManager();

    function refresh() {

        assert.strictEqual(

            bridge.ingestVehicle(

                vehicle.createTestFrame(now)

            ).accepted,

            true
        );

        assert.strictEqual(

            bridge.ingestMedia(

                media.createTestFrame(now)

            ).accepted,

            true
        );

        bridge.reportRenderer(true);

        bridge.reportConnection(true);

        return manager.update(

            bridge.renderFrame()
        );
    }

    function recover() {

        var plan = refresh();

        for (var i = 0; i < 12; i++) {

            now += 250;

            plan = refresh();
        }

        return plan;
    }

    function findLayer(plan, id) {

        for (
            var i = 0;
            i < plan.layers.length;
            i++
        ) {

            if (plan.layers[i].id === id) {

                return plan.layers[i];
            }
        }

        return null;
    }

    console.log("");

    console.log(
        "ID7-FullMap v0.11.0 Graphics Layers"
    );

    console.log(
        "Node.js runtime: " + process.version
    );

    assert.strictEqual(

        getDefinitions().length,

        7
    );

    console.log("PASS: Seven graphics layers");

    assert.strictEqual(

        validateBounds(fullBounds()),

        true
    );

    assert.strictEqual(

        validateBounds({

            x: -1,
            y: 0,
            width: 100,
            height: 100

        }),

        false
    );

    assert.strictEqual(

        validateBounds({

            x: 1800,
            y: 0,
            width: 200,
            height: 100

        }),

        false
    );

    console.log("PASS: Layer bounds validation");

    var plan = manager.update(

        bridge.renderFrame()
    );

    assert.strictEqual(

        plan.customDisplayVisible,

        false
    );

    assert.strictEqual(

        plan.layers.length,

        0
    );

    console.log("PASS: Initial protected state");

    plan = recover();

    assert.strictEqual(

        plan.customDisplayVisible,

        true
    );

    assert.strictEqual(

        plan.layers.length,

        7
    );

    console.log("PASS: Graphics layer generation");

    for (
        var i = 1;
        i < plan.layers.length;
        i++
    ) {

        assert.ok(

            plan.layers[i].z >

            plan.layers[i - 1].z
        );
    }

    console.log("PASS: Graphics drawing order");

    assert.strictEqual(

        findLayer(
            plan,
            "navigation_map"
        ).visible,

        true
    );

    assert.strictEqual(

        findLayer(
            plan,
            "gauge_overlay"
        ).visible,

        true
    );

    assert.strictEqual(

        findLayer(
            plan,
            "dynamic_text"
        ).visible,

        true
    );

    console.log("PASS: Standard display layers");

    bridge.setBCMode(1);

    plan = manager.update(

        bridge.renderFrame()
    );

    assert.strictEqual(

        findLayer(
            plan,
            "bc_panel"
        ).visible,

        true
    );

    assert.strictEqual(

        findLayer(
            plan,
            "album_artwork"
        ).visible,

        true
    );

    console.log("PASS: Music display layers");

    bridge.setBCMode(0);

    plan = manager.update(

        bridge.renderFrame()
    );

    assert.strictEqual(

        findLayer(
            plan,
            "album_artwork"
        ).visible,

        false
    );

    assert.strictEqual(

        findLayer(
            plan,
            "album_artwork"
        ).content,

        null
    );

    console.log("PASS: Hidden artwork cleared");

    bridge.setNavigationEnabled(false);

    plan = manager.update(

        bridge.renderFrame()
    );

    assert.strictEqual(

        findLayer(
            plan,
            "navigation_map"
        ).visible,

        false
    );

    assert.strictEqual(

        findLayer(
            plan,
            "gauge_overlay"
        ).visible,

        true
    );

    bridge.setNavigationEnabled(true);

    console.log("PASS: Independent map visibility");

    var combinations = 0;

    for (var theme = 0; theme < 5; theme++) {

        bridge.setTheme(theme);

        for (var mode = 0; mode < 6; mode++) {

            bridge.setBCMode(mode);

            plan = manager.update(

                bridge.renderFrame()
            );

            assert.strictEqual(

                plan.customDisplayVisible,

                true
            );

            var gauge = findLayer(

                plan,

                "gauge_overlay"
            );

            assert.strictEqual(

                gauge.content.uniforms.u_theme,

                theme
            );

            assert.strictEqual(

                gauge.content.uniforms.u_bcMode,

                mode
            );

            assert.strictEqual(

                plan.vehicleOutputAllowed,

                false
            );

            combinations++;
        }
    }

    assert.strictEqual(combinations, 30);

    console.log("PASS: All 30 layer combinations");

    var invalid = bridge.renderFrame();

    invalid.vehicleOutputAllowed = true;

    plan = manager.update(invalid);

    assert.strictEqual(

        plan.layers.length,

        0
    );

    console.log("PASS: Unsafe frame rejection");

    invalid = bridge.renderFrame();

    invalid.graphics.shader.uniforms.u_theme = 99;

    plan = manager.update(invalid);

    assert.strictEqual(

        plan.layers.length,

        0
    );

    console.log("PASS: Invalid shader uniforms");

    var warning = vehicle.createTestFrame(now);

    warning.values.warningActive = true;

    bridge.ingestVehicle(warning);

    plan = manager.update(

        bridge.renderFrame()
    );

    assert.strictEqual(

        plan.layers.length,

        0
    );

    assert.strictEqual(

        plan.customDisplayVisible,

        false
    );

    console.log("PASS: Warning layer suppression");

    plan = recover();

    assert.strictEqual(

        plan.customDisplayVisible,

        true
    );

    console.log("PASS: Controlled layer recovery");

    bridge.reportConnection(false);

    plan = manager.update(

        bridge.renderFrame()
    );

    assert.strictEqual(

        plan.layers.length,

        0
    );

    console.log("PASS: Connection loss suppression");

    plan = recover();

    for (
        var j = 0;
        j < plan.layers.length;
        j++
    ) {

        assert.strictEqual(

            plan.layers[j].exclusive,

            false
        );

        assert.strictEqual(

            plan.layers[j].vehicleOutputAllowed,

            false
        );

        assert.strictEqual(

            plan.layers[j].nativeOutputEnabled,

            false
        );
    }

    assert.strictEqual(

        plan.factoryPriorityVerified,

        false
    );

    assert.strictEqual(

        canRenderOnVehicle(),

        false
    );

    console.log("PASS: Vehicle output restrictions");

    manager.reset();

    assert.strictEqual(

        manager.getStatistics().frames,

        0
    );

    console.log("PASS: Layer manager reset");

    console.log("");

    console.log("Graphics layers: 7");

    console.log("Gauge themes: 5");

    console.log("BC modes: 6");

    console.log("Graphics combinations: 30");

    console.log("Native output: DISABLED");

    console.log("Vehicle rendering: DISABLED");

    console.log("Factory priority: UNVERIFIED");

    console.log("RESULT: PASS");
}
