"use strict";

/*
 * ID7-FullMap v0.14.0
 * Navigation Adapter Foundation
 *
 * BMW G30 530e xDrive
 * iDrive 7
 *
 * Offline simulation only.
 * No live CarPlay connection.
 * No native vehicle rendering.
 */

var VERSION = "0.14.0";

var CONFIG = {
    width: 1632,
    height: 720,
    displayWidth: 1920,
    displayHeight: 720,

    targetFPS: 30,

    frameTimeoutMs: 1500,
    frozenFrameTimeoutMs: 10000,

    maxSequence: 2147483647,

    simulationOnly: true,
    liveNavigationVerified: false,
    nativeOutputEnabled: false,
    vehicleOutputAllowed: false
};

var PROVIDERS = {
    APPLE_MAPS: "apple-maps",
    WAZE: "waze",
    GOOGLE_MAPS: "google-maps"
};

var STATES = {
    DISCONNECTED: "disconnected",
    WAITING: "waiting-for-frame",
    ACTIVE: "simulation-active",
    STALE: "stale-frame",
    FROZEN: "frozen-frame",
    DISABLED: "disabled"
};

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

function validProvider(provider) {
    return provider === PROVIDERS.APPLE_MAPS ||
        provider === PROVIDERS.WAZE ||
        provider === PROVIDERS.GOOGLE_MAPS;
}

function cleanText(value, maximum) {
    if (typeof value !== "string") {
        return "";
    }

    return value
        .replace(/[\x00-\x1F\x7F]/g, "")
        .trim()
        .slice(0, maximum);
}

function getConfiguration() {
    return clone(CONFIG);
}

function getProviders() {
    return clone(PROVIDERS);
}

function getStates() {
    return clone(STATES);
}

function getProviderName(provider) {
    switch (provider) {
        case PROVIDERS.APPLE_MAPS:
            return "Apple Maps";

        case PROVIDERS.WAZE:
            return "Waze";

        case PROVIDERS.GOOGLE_MAPS:
            return "Google Maps";

        default:
            return "Unknown";
    }
}

function normalizeGuidance(guidance) {
    if (!guidance ||
        typeof guidance !== "object") {
        return null;
    }

    var instruction = cleanText(
        guidance.instruction,
        160
    );

    if (!instruction) {
        return null;
    }

    var distanceMeters = null;

    if (
        finite(guidance.distanceMeters) &&
        guidance.distanceMeters >= 0 &&
        guidance.distanceMeters <= 1000000
    ) {
        distanceMeters =
            guidance.distanceMeters;
    }

    return {
        instruction: instruction,

        roadName: cleanText(
            guidance.roadName,
            100
        ),

        distanceMeters: distanceMeters,

        simulationOnly: true,
        vehicleOutputAllowed: false
    };
}

function reject(reason) {
    return {
        valid: false,
        reason: reason,
        frame: null
    };
}

function normalizeFrame(frame, now) {
    if (!frame ||
        typeof frame !== "object") {
        return reject("invalid-frame");
    }

    if (!finite(now) || now < 0) {
        return reject("invalid-clock");
    }

    if (frame.source !== "offline-fixture") {
        return reject("unsupported-source");
    }

    if (
        frame.simulationOnly !== true ||
        frame.vehicleOutputAllowed !== false
    ) {
        return reject("unsafe-frame");
    }

    if (!validProvider(frame.provider)) {
        return reject("unsupported-provider");
    }

    if (
        !finite(frame.timestamp) ||
        frame.timestamp < 0 ||
        frame.timestamp > now
    ) {
        return reject("invalid-timestamp");
    }

    if (
        now - frame.timestamp >=
        CONFIG.frameTimeoutMs
    ) {
        return reject("expired-frame");
    }

    if (
        !integer(frame.sequence) ||
        frame.sequence < 0 ||
        frame.sequence > CONFIG.maxSequence
    ) {
        return reject("invalid-sequence");
    }

    if (
        frame.width !== CONFIG.width ||
        frame.height !== CONFIG.height
    ) {
        return reject("invalid-dimensions");
    }

    if (frame.format !== "simulation") {
        return reject("unsupported-format");
    }

    if (
        typeof frame.contentId !== "string" ||
        !/^[a-zA-Z0-9_-]{1,128}$/.test(
            frame.contentId
        )
    ) {
        return reject("invalid-content-id");
    }

    if (typeof frame.routeActive !== "boolean") {
        return reject("invalid-route-state");
    }

    if (typeof frame.nightMode !== "boolean") {
        return reject("invalid-night-mode");
    }

    return {
        valid: true,
        reason: null,

        frame: {
            source: "offline-fixture",

            provider: frame.provider,

            providerName: getProviderName(
                frame.provider
            ),

            timestamp: frame.timestamp,
            sequence: frame.sequence,

            width: CONFIG.width,
            height: CONFIG.height,

            format: "simulation",

            contentId: frame.contentId,

            routeActive: frame.routeActive,
            nightMode: frame.nightMode,

            guidance: frame.routeActive
                ? normalizeGuidance(
                    frame.guidance
                )
                : null,

            simulationOnly: true,
            liveNavigationVerified: false,
            nativeOutputEnabled: false,
            vehicleOutputAllowed: false
        }
    };
}

function createTestFrame(
    provider,
    sequence,
    timestamp,
    options
) {
    options = options || {};

    return {
        source: "offline-fixture",

        provider: provider,

        timestamp: timestamp,
        sequence: sequence,

        width: CONFIG.width,
        height: CONFIG.height,

        format: "simulation",

        contentId: options.contentId ||
            "simulation-map-" + sequence,

        routeActive:
            options.routeActive !== false,

        nightMode:
            options.nightMode !== false,

        guidance: options.guidance || {
            instruction: "Continue straight",
            roadName: "95th Street",
            distanceMeters: 800
        },

        simulationOnly: true,
        vehicleOutputAllowed: false
    };
}

function createAdapter(options) {
    options = options || {};

    var clock = typeof options.clock ===
        "function"
        ? options.clock
        : Date.now;

    var enabled = true;
    var connected = false;

    var provider = null;
    var currentFrame = null;

    var lastSequence = null;
    var lastTimestamp = null;

    var lastContentId = null;
    var lastContentChange = null;

    var lastClock = null;
    var lastReason = "not-connected";

    function createStatistics() {
        return {
            receivedFrames: 0,
            acceptedFrames: 0,
            rejectedFrames: 0,
            duplicateFrames: 0,
            outOfOrderFrames: 0,
            providerChanges: 0,
            connections: 0,
            disconnections: 0,
            clockErrors: 0
        };
    }

    var statistics = createStatistics();

    function clearFrames() {
        currentFrame = null;

        lastSequence = null;
        lastTimestamp = null;

        lastContentId = null;
        lastContentChange = null;
    }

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

            clearFrames();

            connected = false;
            provider = null;

            lastClock = null;
            lastReason = "clock-error";

            return null;
        }

        lastClock = now;

        return now;
    }

    function result(accepted, reason) {
        return {
            accepted: accepted,
            reason: reason,

            simulationOnly: true,
            nativeOutputEnabled: false,
            vehicleOutputAllowed: false
        };
    }

    function rejectFrame(reason) {
        statistics.rejectedFrames++;
        lastReason = reason;

        return result(false, reason);
    }

    function connect(nextProvider) {
        if (!enabled) {
            return result(
                false,
                "adapter-disabled"
            );
        }

        if (!validProvider(nextProvider)) {
            return result(
                false,
                "unsupported-provider"
            );
        }

        if (readClock() === null) {
            return result(
                false,
                "clock-error"
            );
        }

        if (
            connected &&
            provider === nextProvider
        ) {
            return result(
                true,
                "already-connected"
            );
        }

        if (
            provider !== null &&
            provider !== nextProvider
        ) {
            statistics.providerChanges++;
        }

        clearFrames();

        provider = nextProvider;
        connected = true;

        lastReason = "waiting-for-frame";

        statistics.connections++;

        return result(true, null);
    }

    function disconnect(reason) {
        if (connected) {
            statistics.disconnections++;
        }

        connected = false;
        provider = null;

        clearFrames();

        lastReason = cleanText(
            reason,
            100
        ) || "disconnected";

        return result(true, lastReason);
    }

    function ingest(frame) {
        statistics.receivedFrames++;

        if (!enabled) {
            return rejectFrame(
                "adapter-disabled"
            );
        }

        if (!connected) {
            return rejectFrame(
                "not-connected"
            );
        }

        var now = readClock();

        if (now === null) {
            return rejectFrame(
                "clock-error"
            );
        }

        var normalized =
            normalizeFrame(frame, now);

        if (!normalized.valid) {
            return rejectFrame(
                normalized.reason
            );
        }

        var next = normalized.frame;

        if (next.provider !== provider) {
            return rejectFrame(
                "provider-mismatch"
            );
        }

        if (
            lastSequence !== null &&
            next.sequence === lastSequence
        ) {
            statistics.duplicateFrames++;

            return rejectFrame(
                "duplicate-frame"
            );
        }

        if (lastSequence !== null) {
            var wrapped =
                lastSequence ===
                    CONFIG.maxSequence &&
                next.sequence === 0;

            if (
                next.sequence < lastSequence &&
                !wrapped
            ) {
                statistics.outOfOrderFrames++;

                return rejectFrame(
                    "out-of-order-sequence"
                );
            }
        }

        if (
            lastTimestamp !== null &&
            next.timestamp < lastTimestamp
        ) {
            statistics.outOfOrderFrames++;

            return rejectFrame(
                "out-of-order-timestamp"
            );
        }

        if (
            lastContentId === null ||
            next.contentId !== lastContentId
        ) {
            lastContentId = next.contentId;
            lastContentChange = next.timestamp;
        }

        currentFrame = next;

        lastSequence = next.sequence;
        lastTimestamp = next.timestamp;

        lastReason = null;

        statistics.acceptedFrames++;

        return result(true, null);
    }

    function evaluate() {
        var now = readClock();

        var state;
        var reason;

        var ageMs = null;
        var unchangedMs = null;

        if (!enabled) {
            state = STATES.DISABLED;
            reason = "adapter-disabled";

        } else if (now === null) {
            state = STATES.DISCONNECTED;
            reason = "clock-error";

        } else if (!connected) {
            state = STATES.DISCONNECTED;

            reason = lastReason ||
                "not-connected";

        } else if (!currentFrame) {
            state = STATES.WAITING;
            reason = "waiting-for-frame";

        } else {
            ageMs =
                now - currentFrame.timestamp;

            unchangedMs =
                now - lastContentChange;

            if (
                ageMs >= CONFIG.frameTimeoutMs
            ) {
                state = STATES.STALE;
                reason = "frame-timeout";

            } else if (
                unchangedMs >=
                CONFIG.frozenFrameTimeoutMs
            ) {
                state = STATES.FROZEN;
                reason = "content-id-unchanged";

            } else {
                state = STATES.ACTIVE;
                reason = null;
            }
        }

        var visible =
            state === STATES.ACTIVE;

        return {
            version: VERSION,

            timestamp: now,

            state: state,
            reason: reason,

            enabled: enabled,
            connected: connected,

            provider: provider,

            providerName: provider
                ? getProviderName(provider)
                : null,

            frameAgeMs: ageMs,
            unchangedContentMs: unchangedMs,

            navigationVisible: visible,

            frame: visible
                ? clone(currentFrame)
                : null,

            guidance:
                visible &&
                currentFrame.guidance
                    ? clone(
                        currentFrame.guidance
                    )
                    : null,

            fallbackRequired: !visible,

            factoryFallbackRequired: true,
            factoryFallbackVerified: false,
            factoryFallbackExecuted: false,

            simulationOnly: true,
            liveNavigationVerified: false,

            nativeOutputEnabled: false,
            vehicleOutputAllowed: false
        };
    }

    function snapshot() {
        return evaluate();
    }

    function getStatus() {
        var status = evaluate();

        status.statistics =
            clone(statistics);

        return status;
    }

    function setEnabled(value) {
        if (typeof value !== "boolean") {
            return result(
                false,
                "invalid-enabled-state"
            );
        }

        if (enabled === value) {
            return result(true, null);
        }

        enabled = value;

        disconnect(
            enabled
                ? "reconnect-required"
                : "adapter-disabled"
        );

        return result(true, null);
    }

    function reset() {
        enabled = true;
        connected = false;

        provider = null;

        clearFrames();

        lastClock = null;
        lastReason = "not-connected";

        statistics = createStatistics();

        return getStatus();
    }

    return {
        connect: connect,
        disconnect: disconnect,

        ingest: ingest,

        snapshot: snapshot,
        getStatus: getStatus,

        setEnabled: setEnabled,

        getStatistics: function () {
            return clone(statistics);
        },

        reset: reset,

        canConnectToVehicle: function () {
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

    getConfiguration: getConfiguration,
    getProviders: getProviders,
    getStates: getStates,

    getProviderName: getProviderName,
    validProvider: validProvider,

    normalizeGuidance: normalizeGuidance,
    normalizeFrame: normalizeFrame,

    createTestFrame: createTestFrame,
    createAdapter: createAdapter,

    canConnectToVehicle:
        canConnectToVehicle,

    canConnectToCarPlay:
        canConnectToCarPlay,

    canRenderOnVehicle:
        canRenderOnVehicle
};

if (require.main === module) {
    console.log(
        "ID7-FullMap Navigation Adapter v" +
        VERSION
    );

    console.log(
        "Offline simulation only."
    );

    console.log(
        "Live CarPlay connection disabled."
    );

    console.log(
        "Vehicle rendering disabled."
    );
}
