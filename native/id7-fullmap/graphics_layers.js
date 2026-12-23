"use strict";

/*
 * ID7-FullMap v0.12.0
 * Graphics Layer Management
 * Independent Media Layer Integration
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

function createStatistics() {
    return {
        frames: 0,
        previewFrames: 0,
        fallbackFrames: 0,
        musicMetadataFrames: 0,
        artworkFrames: 0,
        metadataOnlyFrames: 0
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

        independentMediaVisibility: true,

        independentArtworkVisibility: true,

        simulationOnly: true,

        transparentOverlayRequired: true,

        imageDecodingEnabled: false,

        textureUploadEnabled: false,

        factoryLayersManaged: false,

        factoryPriorityVerified: false,

        nativeOutputEnabled: false,

        vehicleOutputAllowed: false
    };
}

function createLayer(
    id,
    visible,
    bounds,
    content
) {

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

/*
 * Independently validate music metadata
 * and supported placeholder artwork.
 *
 * Missing or inconsistent visibility flags
 * suppress the affected media content.
 *
 * They do not suppress valid gauges.
 */

function resolveMediaLayers(frame) {

    var result = {

        mediaVisible: false,

        musicMetadataVisible: false,

        artworkVisible: false,

        artworkReference: null
    };

    if (!validateFrame(frame)) {
        return result;
    }

    var graphics = frame.graphics;

    var panel = graphics.bcPanel;

    if (
        graphics.shader.uniforms.u_bcMode !== 1 ||

        !isObject(panel) ||

        panel.visible !== true ||

        !isObject(panel.content) ||

        panel.content.type !== "music" ||

        frame.mediaVisible !== true ||

        frame.musicMetadataVisible !== true ||

        graphics.musicMetadataVisible !== true ||

        panel.content.musicMetadataVisible !== true ||

        !isObject(panel.content.metadata)
    ) {

        return result;
    }

    result.mediaVisible = true;

    result.musicMetadataVisible = true;

    if (
        frame.artworkVisible !== true ||

        graphics.artworkVisible !== true ||

        panel.content.artworkVisible !== true ||

        !isObject(frame.artwork) ||

        frame.artwork.type !== "placeholder" ||

        frame.artwork.reference !==
            "simulation-artwork-placeholder" ||

        frame.artwork.decoded !== false ||

        frame.artwork.textureUploaded !== false ||

        frame.artwork.simulationOnly !== true ||

        frame.artwork.vehicleOutputAllowed !== false ||

        panel.content.artwork !==
            frame.artwork.reference
    ) {

        return result;
    }

    result.artworkVisible = true;

    result.artworkReference =
        frame.artwork.reference;

    return result;
}

/*
 * Prepare BC content without modifying
 * the original graphics bridge frame.
 */

function preparePanelContent(
    panel,
    visibility
) {

    if (!isObject(panel.content)) {
        return null;
    }

    var content = clone(panel.content);

    if (content.type !== "music") {
        return content;
    }

    content.musicMetadataVisible =
        visibility.musicMetadataVisible;

    content.artworkVisible =
        visibility.artworkVisible;

    if (!visibility.musicMetadataVisible) {

        content.metadata = null;
    }

    if (!visibility.artworkVisible) {

        content.artwork = null;
    }

    return content;
}

function isMediaText(command) {

    return isObject(command) &&

        typeof command.id === "string" &&

        command.id.indexOf("media_") === 0;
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

        navigationVisible: false,

        gaugesVisible: false,

        mediaVisible: false,

        musicMetadataVisible: false,

        artworkVisible: false,

        extendedTelemetry: null,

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

function createLayerPlan(frame) {

    if (!validateFrame(frame)) {

        return createFallback(
            "invalid-or-unavailable-graphics"
        );
    }

    var graphics = frame.graphics;

    var layers = [];

    var visibility =
        resolveMediaLayers(frame);

    function add(
        id,
        visible,
        bounds,
        content
    ) {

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
     * Layer 1: Navigation map.
     *
     * Proposed offline geometry only.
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
     * Layer 2: Custom gauge shader.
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
     * Layer 3: BC information panel.
     *
     * Music metadata remains independent
     * of the album artwork layer.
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

    var panelContent = preparePanelContent(
        panel,
        visibility
    );

    if (!add(

        "bc_panel",

        panelVisible,

        panel.bounds,

        {
            mode: panel.mode,

            content: panelContent
        }

    )) {

        return createFallback(
            "invalid-panel-layer"
        );
    }

    /*
     * Layer 4: Independent album artwork.
     *
     * Hidden artwork always has null content.
     * Only supported simulated placeholders
     * may produce a visible artwork layer.
     */

    var artworkVisible =

        panelVisible &&

        visibility.artworkVisible === true;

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
                ? visibility.artworkReference
                : null,

            decoded: false,

            textureUploaded: false,

            simulationOnly: true,

            vehicleOutputAllowed: false
        }

    )) {

        return createFallback(
            "invalid-artwork-layer"
        );
    }

    /*
     * Layer 5: Bottom status bar.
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
     * Layer 6: Dynamic text.
     *
     * Music text remains visible when
     * artwork is disabled.
     *
     * Unavailable music metadata removes
     * media-specific text commands.
     *
     * Compact ePOWER is preserved.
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

        if (
            !visibility.musicMetadataVisible &&
            isMediaText(command)
        ) {

            continue;
        }

        textCommands.push(
            clone(command)
        );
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
     * Layer 7: Navigation guidance.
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

        navigationVisible: mapVisible,

        gaugesVisible: true,

        mediaVisible:
            visibility.mediaVisible,

        musicMetadataVisible:
            visibility.musicMetadataVisible,

        artworkVisible:
            artworkVisible,

        extendedTelemetry:
            isObject(frame.extendedTelemetry)
                ? clone(frame.extendedTelemetry)
                : null,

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

    var statistics = createStatistics();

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

        if (plan.musicMetadataVisible) {

            statistics.musicMetadataFrames++;
        }

        if (plan.artworkVisible) {

            statistics.artworkFrames++;
        }

        if (
            plan.musicMetadataVisible &&
            !plan.artworkVisible
        ) {

            statistics.metadataOnlyFrames++;
        }

        return plan;
    }

    function getStatistics() {

        return clone(statistics);
    }

    function reset() {

        statistics = createStatistics();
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

    resolveMediaLayers:
        resolveMediaLayers,

    preparePanelContent:
        preparePanelContent,

    createLayer: createLayer,

    createLayerPlan: createLayerPlan,

    createFallback: createFallback,

    createManager: createManager,

    canRenderOnVehicle: canRenderOnVehicle
};

/*
 * Standalone offline regression tests.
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

    function clock() {
        return now;
    }

    var bridge = bridgeModule.createBridge({

        clock: clock
    });

    var manager = createManager();

    function render() {

        return manager.update(
            bridge.renderFrame()
        );
    }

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

        return render();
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

    function findText(plan, id) {

        var layer = findLayer(
            plan,
            "dynamic_text"
        );

        if (!layer ||
            !layer.visible ||
            !layer.content ||
            !Array.isArray(
                layer.content.commands
            )) {

            return null;
        }

        var commands =
            layer.content.commands;

        for (
            var i = 0;
            i < commands.length;
            i++
        ) {

            if (commands[i].id === id) {

                return commands[i];
            }
        }

        return null;
    }

    function assertLayerSafety(plan) {

        assert.strictEqual(
            plan.layers.length,
            7
        );

        var visibleCount = 0;

        for (
            var i = 0;
            i < plan.layers.length;
            i++
        ) {

            var layer = plan.layers[i];

            assert.strictEqual(
                validateBounds(layer.bounds),
                true
            );

            assert.strictEqual(
                layer.exclusive,
                false
            );

            assert.strictEqual(
                layer.transparent,
                true
            );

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

            if (layer.visible) {

                visibleCount++;

            } else {

                assert.strictEqual(
                    layer.content,
                    null
                );
            }

            if (i > 0) {

                assert.ok(

                    layer.z >

                    plan.layers[i - 1].z
                );
            }
        }

        assert.strictEqual(
            plan.visibleLayerCount,
            visibleCount
        );

        assert.strictEqual(
            plan.factoryPriorityVerified,
            false
        );

        assert.strictEqual(
            plan.vehicleOutputAllowed,
            false
        );
    }

    function assertHiddenMedia(plan) {

        assert.strictEqual(
            plan.mediaVisible,
            false
        );

        assert.strictEqual(
            plan.musicMetadataVisible,
            false
        );

        assert.strictEqual(
            plan.artworkVisible,
            false
        );

        var artwork = findLayer(
            plan,
            "album_artwork"
        );

        assert.strictEqual(
            artwork.visible,
            false
        );

        assert.strictEqual(
            artwork.content,
            null
        );

        assert.strictEqual(
            findText(plan, "media_title"),
            null
        );

        assert.strictEqual(
            findText(plan, "media_artist"),
            null
        );
    }

    function assertFallback(plan) {

        assert.strictEqual(
            plan.customDisplayVisible,
            false
        );

        assert.strictEqual(
            plan.layers.length,
            0
        );

        assert.strictEqual(
            plan.visibleLayerCount,
            0
        );

        assert.strictEqual(
            plan.navigationVisible,
            false
        );

        assert.strictEqual(
            plan.gaugesVisible,
            false
        );

        assert.strictEqual(
            plan.mediaVisible,
            false
        );

        assert.strictEqual(
            plan.musicMetadataVisible,
            false
        );

        assert.strictEqual(
            plan.artworkVisible,
            false
        );

        assert.strictEqual(
            plan.extendedTelemetry,
            null
        );

        assert.strictEqual(
            plan.factoryFallbackRequired,
            true
        );

        assert.strictEqual(
            plan.factoryFallbackVerified,
            false
        );

        assert.strictEqual(
            plan.factoryFallbackExecuted,
            false
        );

        assert.strictEqual(
            plan.vehicleOutputAllowed,
            false
        );
    }

    function assertMusic(plan, artworkEnabled) {

        assert.strictEqual(
            plan.customDisplayVisible,
            true
        );

        assert.strictEqual(
            plan.mediaVisible,
            true
        );

        assert.strictEqual(
            plan.musicMetadataVisible,
            true
        );

        assert.strictEqual(
            plan.artworkVisible,
            artworkEnabled
        );

        var panel = findLayer(
            plan,
            "bc_panel"
        );

        var artwork = findLayer(
            plan,
            "album_artwork"
        );

        assert.strictEqual(
            panel.visible,
            true
        );

        var content =
            panel.content.content;

        assert.strictEqual(
            content.type,
            "music"
        );

        assert.strictEqual(
            content.musicMetadataVisible,
            true
        );

        assert.strictEqual(
            content.artworkVisible,
            artworkEnabled
        );

        assert.strictEqual(
            content.metadata.title,
            "Midnight Drive"
        );

        assert.strictEqual(
            content.metadata.artist,
            "Night Avenue"
        );

        assert.strictEqual(
            content.metadata.album,
            "After Dark"
        );

        assert.ok(
            findText(plan, "media_title")
        );

        assert.ok(
            findText(plan, "media_artist")
        );

        assert.ok(
            findText(plan, "media_elapsed")
        );

        assert.ok(
            findText(plan, "media_duration")
        );

        assert.ok(
            findText(plan, "compact_power")
        );

        assert.strictEqual(
            artwork.visible,
            artworkEnabled
        );

        if (artworkEnabled) {

            assert.strictEqual(

                artwork.content.reference,

                "simulation-artwork-placeholder"
            );

            assert.strictEqual(
                artwork.content.decoded,
                false
            );

            assert.strictEqual(
                artwork.content.textureUploaded,
                false
            );

            assert.strictEqual(
                artwork.bounds.width,
                200
            );

            assert.strictEqual(
                artwork.bounds.height,
                200
            );

        } else {

            assert.strictEqual(
                artwork.content,
                null
            );

            assert.strictEqual(
                content.artwork,
                null
            );
        }

        assertLayerSafety(plan);
    }

    console.log("");

    console.log(
        "================================"
    );

    console.log(
        "ID7-FullMap v0.12.0"
    );

    console.log(
        "Independent Media Layer Integration"
    );

    console.log(
        "Module compatibility: " + VERSION
    );

    console.log(
        "Node.js runtime: " + process.version
    );

    console.log(
        "================================"
    );

    /*
     * Layer definitions and geometry.
     */

    assert.strictEqual(
        getDefinitions().length,
        7
    );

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

    assert.strictEqual(

        validateBounds({

            x: 0,
            y: 0,
            width: 0,
            height: 100

        }),

        false
    );

    console.log(
        "PASS: Layer definitions and bounds"
    );

    /*
     * Initial protected state.
     */

    var plan = render();

    assertFallback(plan);

    console.log(
        "PASS: Initial protected state"
    );

    /*
     * Controlled recovery.
     */

    plan = recover();

    assert.strictEqual(
        plan.customDisplayVisible,
        true
    );

    assertLayerSafety(plan);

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

    console.log(
        "PASS: Standard graphics layers"
    );

    /*
     * Preserve extended telemetry.
     */

    assert.strictEqual(
        plan.extendedTelemetry.gLong,
        0.12
    );

    assert.strictEqual(
        plan.extendedTelemetry.gLat,
        0.08
    );

    assert.strictEqual(
        plan.extendedTelemetry.tripKm,
        38.5
    );

    assert.strictEqual(
        plan.extendedTelemetry.electricPowerKw,
        28
    );

    assert.strictEqual(
        plan.extendedTelemetry.torqueNm,
        180
    );

    assert.strictEqual(
        plan.extendedTelemetry.rpm,
        1650
    );

    console.log(
        "PASS: Extended telemetry propagation"
    );

    /*
     * Music with artwork enabled.
     */

    bridge.setBCMode(1);

    bridge.setArtworkEnabled(true);

    plan = render();

    assertMusic(plan, true);

    var originalMetadata = clone(

        findLayer(
            plan,
            "bc_panel"
        ).content.content.metadata
    );

    var originalVisibleCount =
        plan.visibleLayerCount;

    console.log(
        "PASS: Music and artwork layers"
    );

    /*
     * Disable only album artwork.
     */

    bridge.setArtworkEnabled(false);

    plan = render();

    assertMusic(plan, false);

    assert.deepStrictEqual(

        findLayer(
            plan,
            "bc_panel"
        ).content.content.metadata,

        originalMetadata
    );

    assert.strictEqual(
        plan.visibleLayerCount,
        originalVisibleCount - 1
    );

    console.log(
        "PASS: Independent artwork disable"
    );

    /*
     * Restore artwork without losing
     * current music metadata.
     */

    bridge.setArtworkEnabled(true);

    plan = render();

    assertMusic(plan, true);

    assert.deepStrictEqual(

        findLayer(
            plan,
            "bc_panel"
        ).content.content.metadata,

        originalMetadata
    );

    console.log(
        "PASS: Independent artwork restoration"
    );

    /*
     * Preserve artwork preference when
     * changing BC modes.
     */

    bridge.setArtworkEnabled(false);

    bridge.setBCMode(0);

    plan = render();

    assertHiddenMedia(plan);

    bridge.setBCMode(1);

    plan = render();

    assertMusic(plan, false);

    console.log(
        "PASS: Artwork preference persistence"
    );

    /*
     * Navigation visibility is independent.
     */

    bridge.setNavigationEnabled(false);

    plan = render();

    assertMusic(plan, false);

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

    plan = render();

    assertMusic(plan, false);

    console.log(
        "PASS: Independent map visibility"
    );

    /*
     * All five themes, six BC modes
     * and two artwork preferences.
     */

    var combinations = 0;

    for (var theme = 0; theme < 5; theme++) {

        bridge.setTheme(theme);

        for (var mode = 0; mode < 6; mode++) {

            bridge.setBCMode(mode);

            for (var art = 0; art < 2; art++) {

                bridge.setArtworkEnabled(
                    art === 1
                );

                plan = render();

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

                assertLayerSafety(plan);

                if (mode === 1) {

                    assertMusic(
                        plan,
                        art === 1
                    );

                } else {

                    assertHiddenMedia(plan);
                }

                combinations++;
            }
        }
    }

    assert.strictEqual(
        combinations,
        60
    );

    console.log(
        "PASS: All 60 layer combinations"
    );

    /*
     * Reject inconsistent artwork flags
     * without losing valid metadata.
     */

    bridge.setBCMode(1);

    bridge.setArtworkEnabled(true);

    var invalid = bridge.renderFrame();

    invalid.artworkVisible = false;

    plan = manager.update(invalid);

    assertMusic(plan, false);

    console.log(
        "PASS: Inconsistent artwork suppression"
    );

    /*
     * Reject unsupported artwork references.
     */

    invalid = bridge.renderFrame();

    invalid.artwork.reference =
        "unsupported-image-reference";

    plan = manager.update(invalid);

    assertMusic(plan, false);

    console.log(
        "PASS: Unsupported artwork isolation"
    );

    /*
     * Reject unprotected artwork claims.
     */

    invalid = bridge.renderFrame();

    invalid.artwork.vehicleOutputAllowed = true;

    plan = manager.update(invalid);

    assertMusic(plan, false);

    console.log(
        "PASS: Artwork output restrictions"
    );

    /*
     * Missing metadata suppresses music
     * content but preserves compact ePOWER.
     */

    invalid = bridge.renderFrame();

    invalid.musicMetadataVisible = false;

    plan = manager.update(invalid);

    assertHiddenMedia(plan);

    assert.strictEqual(

        findLayer(
            plan,
            "bc_panel"
        ).content.content.metadata,

        null
    );

    assert.ok(
        findText(plan, "compact_power")
    );

    console.log(
        "PASS: Independent compact ePOWER"
    );

    /*
     * Layer preparation must not modify
     * the original bridge frame.
     */

    var sourceFrame = bridge.renderFrame();

    var originalFrame = clone(sourceFrame);

    manager.update(sourceFrame);

    assert.deepStrictEqual(
        sourceFrame,
        originalFrame
    );

    console.log(
        "PASS: Immutable source graphics"
    );

    /*
     * Media expiration while vehicle
     * telemetry remains healthy.
     */

    for (
        var stale = 0;
        stale < 61;
        stale++
    ) {

        now += 250;

        assert.strictEqual(

            bridge.ingestVehicle(

                vehicle.createTestFrame(now)

            ).accepted,

            true
        );

        bridge.reportRenderer(true);

        bridge.reportConnection(true);

        plan = render();
    }

    assert.strictEqual(
        plan.customDisplayVisible,
        true
    );

    assert.strictEqual(
        plan.gaugesVisible,
        true
    );

    assert.strictEqual(
        plan.navigationVisible,
        true
    );

    assertHiddenMedia(plan);

    assert.ok(
        findText(plan, "compact_power")
    );

    console.log(
        "PASS: Stale media layer suppression"
    );

    plan = refresh();

    assertMusic(plan, true);

    console.log(
        "PASS: Media layer recovery"
    );

    /*
     * Reject unsafe graphics frames.
     */

    invalid = bridge.renderFrame();

    invalid.vehicleOutputAllowed = true;

    plan = manager.update(invalid);

    assertFallback(plan);

    console.log(
        "PASS: Unsafe frame rejection"
    );

    /*
     * Reject invalid shader uniforms.
     */

    invalid = bridge.renderFrame();

    invalid.graphics.shader.uniforms.u_theme = 99;

    plan = manager.update(invalid);

    assertFallback(plan);

    console.log(
        "PASS: Invalid shader uniforms"
    );

    /*
     * Reject unprotected text commands.
     */

    invalid = bridge.renderFrame();

    invalid.graphics.text.push({

        id: "invalid_text",

        text: "INVALID",

        vehicleOutput: true
    });

    plan = manager.update(invalid);

    assertFallback(plan);

    console.log(
        "PASS: Unprotected text rejection"
    );

    /*
     * Warning suppression.
     */

    var warning =
        vehicle.createTestFrame(now);

    warning.values.warningActive = true;

    bridge.ingestVehicle(warning);

    plan = render();

    assertFallback(plan);

    console.log(
        "PASS: Warning layer suppression"
    );

    plan = recover();

    assertMusic(plan, true);

    console.log(
        "PASS: Controlled layer recovery"
    );

    /*
     * Renderer failure.
     */

    bridge.reportRenderer(false);

    plan = render();

    assertFallback(plan);

    plan = recover();

    assertMusic(plan, true);

    console.log(
        "PASS: Renderer failure suppression"
    );

    /*
     * Connection failure.
     */

    bridge.reportConnection(false);

    plan = render();

    assertFallback(plan);

    plan = recover();

    assertMusic(plan, true);

    console.log(
        "PASS: Connection loss suppression"
    );

    /*
     * Stale vehicle telemetry.
     */

    now += 600;

    plan = render();

    assertFallback(plan);

    plan = recover();

    assertMusic(plan, true);

    console.log(
        "PASS: Stale vehicle data suppression"
    );

    /*
     * Artwork preference survives recovery.
     */

    bridge.setArtworkEnabled(false);

    plan = render();

    assertMusic(plan, false);

    bridge.reportRenderer(false);

    plan = render();

    assertFallback(plan);

    plan = recover();

    assertMusic(plan, false);

    console.log(
        "PASS: Artwork preference after recovery"
    );

    /*
     * Manual disable and re-enable.
     */

    bridge.setEnabled(false);

    plan = render();

    assertFallback(plan);

    bridge.setEnabled(true);

    plan = recover();

    assert.strictEqual(
        plan.customDisplayVisible,
        true
    );

    assertHiddenMedia(plan);

    bridge.setBCMode(1);

    plan = render();

    assertMusic(plan, false);

    console.log(
        "PASS: Controlled manual re-enable"
    );

    /*
     * Verify layer statistics.
     */

    var stats = manager.getStatistics();

    assert.ok(
        stats.musicMetadataFrames > 0
    );

    assert.ok(
        stats.artworkFrames > 0
    );

    assert.ok(
        stats.metadataOnlyFrames > 0
    );

    assert.strictEqual(

        stats.musicMetadataFrames,

        stats.artworkFrames +
            stats.metadataOnlyFrames
    );

    assert.strictEqual(

        stats.frames,

        stats.previewFrames +
            stats.fallbackFrames
    );

    console.log(
        "PASS: Independent layer statistics"
    );

    /*
     * Final vehicle output restrictions.
     */

    assertLayerSafety(plan);

    assert.strictEqual(
        canRenderOnVehicle(),
        false
    );

    assert.strictEqual(
        plan.nativeOutputEnabled,
        false
    );

    assert.strictEqual(
        plan.factoryFallbackVerified,
        false
    );

    assert.strictEqual(
        plan.factoryFallbackExecuted,
        false
    );

    console.log(
        "PASS: Vehicle output restrictions"
    );

    /*
     * Reset layer manager.
     */

    manager.reset();

    stats = manager.getStatistics();

    assert.strictEqual(
        stats.frames,
        0
    );

    assert.strictEqual(
        stats.musicMetadataFrames,
        0
    );

    assert.strictEqual(
        stats.artworkFrames,
        0
    );

    assert.strictEqual(
        stats.metadataOnlyFrames,
        0
    );

    console.log(
        "PASS: Layer manager reset"
    );

    console.log("");

    console.log(
        "================================"
    );

    console.log(
        "GRAPHICS LAYER SUMMARY"
    );

    console.log(
        "================================"
    );

    console.log("Graphics layers: 7");

    console.log("Gauge themes: 5");

    console.log("BC modes: 6");

    console.log("Graphics combinations: 60");

    console.log("Extended telemetry: ENABLED");

    console.log("Independent metadata: ENABLED");

    console.log("Independent artwork: ENABLED");

    console.log("Image decoding: DISABLED");

    console.log("Texture uploads: DISABLED");

    console.log("Native output: DISABLED");

    console.log("Vehicle rendering: DISABLED");

    console.log("Factory priority: UNVERIFIED");

    console.log("Factory fallback: UNVERIFIED");

    console.log("RESULT: PASS");
}
