"use strict";

/*
 * ID7-FullMap v0.14.0
 * Navigation Guard and Recovery
 *
 * BMW G30 530e xDrive
 * iDrive 7
 *
 * Offline simulation only.
 * No live CarPlay connection.
 * No native vehicle rendering.
 */

var VERSION = "0.14.0";

var navigationAdapter =
    require("./navigation_adapter");

var CONFIG = {
    recoveryMs: 3000,

    maxFrameAgeMs: 1500,
    maxUnchangedContentMs: 10000,

    maxEvaluationGapMs: 1000,

    maxTransitions: 100,

    preserveHealthyGauges: true,

    simulationOnly: true,
    liveNavigationVerified: false,
    independentWatchdogEnabled: false,
    nativeOutputEnabled: false,
    vehicleOutputAllowed: false
};

var STATES = {
    INITIALIZING: "initializing",

    DISCONNECTED: "disconnected",

    WAITING: "waiting-for-frame",

    RECOVERING: "recovering",

    ACTIVE: "simulation-active",

    STALE: "stale-frame",

    FROZEN: "frozen-frame",

    FALLBACK: "navigation-fallback",

    SUSPENDED: "graphics-suspended",

    DISABLED: "disabled"
};

function clone(value) {
    return JSON.parse(
        JSON.stringify(value)
    );
}

function finite(value) {
    return typeof value === "number" &&
        isFinite(value);
}

function getConfiguration() {
    return clone(CONFIG);
}

function getStates() {
    return clone(STATES);
}

function validateGraphicsFrame(frame) {
    if (!frame ||
        typeof frame !== "object") {
        return false;
    }

    return frame.simulationOnly === true &&

        frame.nativeOutputEnabled === false &&

        frame.vehicleOutputAllowed === false &&

        frame.customDisplayVisible === true &&

        frame.gaugesVisible === true;
}

function validateNavigationSnapshot(
    snapshot,
    now
) {
    if (!snapshot ||
        typeof snapshot !== "object") {
        return false;
    }

    if (
        snapshot.simulationOnly !== true ||
        snapshot.nativeOutputEnabled !== false ||
        snapshot.vehicleOutputAllowed !== false ||
        snapshot.liveNavigationVerified !== false
    ) {
        return false;
    }

    if (
        !finite(now) ||
        !finite(snapshot.timestamp) ||
        snapshot.timestamp < 0 ||
        snapshot.timestamp > now
    ) {
        return false;
    }

    if (
        now - snapshot.timestamp >=
        CONFIG.maxEvaluationGapMs
    ) {
        return false;
    }

    return true;
}

function validateActiveNavigation(
    snapshot,
    now
) {
    if (
        !validateNavigationSnapshot(
            snapshot,
            now
        )
    ) {
        return false;
    }

    if (
        snapshot.enabled !== true ||
        snapshot.connected !== true ||
        snapshot.navigationVisible !== true ||
        snapshot.state !== "simulation-active"
    ) {
        return false;
    }

    if (
        !navigationAdapter.validProvider(
            snapshot.provider
        )
    ) {
        return false;
    }

    var frame = snapshot.frame;

    if (!frame ||
        typeof frame !== "object") {
        return false;
    }

    if (
        frame.simulationOnly !== true ||
        frame.nativeOutputEnabled !== false ||
        frame.vehicleOutputAllowed !== false ||
        frame.provider !== snapshot.provider
    ) {
        return false;
    }

    if (
        !finite(frame.timestamp) ||
        frame.timestamp < 0 ||
        frame.timestamp > now
    ) {
        return false;
    }

    if (
        now - frame.timestamp >=
        CONFIG.maxFrameAgeMs
    ) {
        return false;
    }

    if (
        !finite(snapshot.unchangedContentMs) ||
        snapshot.unchangedContentMs < 0 ||
        snapshot.unchangedContentMs +
            (now - snapshot.timestamp) >=
            CONFIG.maxUnchangedContentMs
    ) {
        return false;
    }

    var normalized =
        navigationAdapter.normalizeFrame(
            frame,
            now
        );

    return normalized.valid === true;
}

function createGuard(options) {
    options = options || {};

    var clock =
        typeof options.clock === "function"
            ? options.clock
            : Date.now;

    var enabled = true;

    var state = STATES.INITIALIZING;

    var lastReason = "initializing";

    var lastClock = null;

    var lastEvaluation = null;

    var recoveryStarted = null;

    var activeProvider = null;

    var transitions = [];

    var lastStatus = null;

    function createStatistics() {
        return {
            evaluations: 0,

            activeEvaluations: 0,

            fallbackEvaluations: 0,

            recoveriesStarted: 0,

            recoveriesCompleted: 0,

            providerChanges: 0,

            staleFrames: 0,

            frozenFrames: 0,

            disconnections: 0,

            graphicsSuspensions: 0,

            evaluationGaps: 0,

            clockErrors: 0,

            rejectedSnapshots: 0
        };
    }

    var statistics =
        createStatistics();

    function transition(
        nextState,
        reason,
        now
    ) {
        if (state !== nextState) {

            transitions.push({
                timestamp: now,

                from: state,

                to: nextState,

                reason: reason
            });

            if (
                transitions.length >
                CONFIG.maxTransitions
            ) {
                transitions.shift();
            }

            state = nextState;
        }

        lastReason = reason;
    }

    function clearRecovery() {
        recoveryStarted = null;
        activeProvider = null;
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

            lastClock = null;

            lastEvaluation = null;

            clearRecovery();

            return null;
        }

        lastClock = now;

        return now;
    }

    function createStatus(
        now,
        graphicsHealthy,
        navigation,
        visible
    ) {
        var recoveryElapsed = 0;

        if (
            recoveryStarted !== null &&
            finite(now)
        ) {
            recoveryElapsed =
                Math.max(
                    0,
                    now - recoveryStarted
                );
        }

        var recoveryProgress =
            state === STATES.ACTIVE
                ? 1
                : Math.min(
                    1,
                    recoveryElapsed /
                        CONFIG.recoveryMs
                );

        var mapVisible =
            visible === true &&
            graphicsHealthy === true;

        var guidanceVisible =
            mapVisible &&
            navigation !== null &&
            navigation.frame !== null &&
            navigation.frame.routeActive === true &&
            navigation.guidance !== null &&
            typeof navigation.guidance === "object";

        return {
            version: VERSION,

            timestamp: now,

            state: state,

            reason: lastReason,

            enabled: enabled,

            provider:
                navigation &&
                navigationAdapter.validProvider(
                    navigation.provider
                )
                    ? navigation.provider
                    : null,

            providerName:
                navigation &&
                navigationAdapter.validProvider(
                    navigation.provider
                )
                    ? navigationAdapter.getProviderName(
                        navigation.provider
                    )
                    : null,

            graphicsHealthy:
                graphicsHealthy === true,

            customDisplayVisible:
                graphicsHealthy === true,

            gaugesVisible:
                graphicsHealthy === true,

            navigationVisible: mapVisible,

            guidanceVisible: guidanceVisible,

            frame: mapVisible
                ? clone(navigation.frame)
                : null,

            guidance: guidanceVisible
                ? clone(navigation.guidance)
                : null,

            recoveryElapsedMs:
                recoveryElapsed,

            recoveryRequiredMs:
                CONFIG.recoveryMs,

            recoveryProgress:
                recoveryProgress,

            navigationFallbackRequired:
                !mapVisible,

            factoryFallbackRequired: true,

            factoryFallbackVerified: false,

            factoryFallbackExecuted: false,

            simulationOnly: true,

            liveNavigationVerified: false,

            independentWatchdogEnabled: false,

            nativeOutputEnabled: false,

            vehicleOutputAllowed: false
        };
    }

    function finish(
        now,
        graphicsHealthy,
        navigation,
        visible
    ) {
        lastStatus = createStatus(
            now,
            graphicsHealthy,
            navigation,
            visible
        );

        if (lastStatus.navigationVisible) {

            statistics.activeEvaluations++;

        } else {

            statistics.fallbackEvaluations++;
        }

        return clone(lastStatus);
    }

    function fallback(
        nextState,
        reason,
        now,
        graphicsHealthy,
        navigation
    ) {
        clearRecovery();

        transition(
            nextState,
            reason,
            now
        );

        return finish(
            now,
            graphicsHealthy,
            navigation,
            false
        );
    }

    function evaluate(
        navigation,
        graphicsFrame,
        preferences
    ) {
        preferences =
            preferences || {};

        statistics.evaluations++;

        var now = readClock();

        var graphicsHealthy =
            validateGraphicsFrame(
                graphicsFrame
            );

        if (now === null) {

            return fallback(
                STATES.FALLBACK,
                "clock-error",
                null,
                false,
                null
            );
        }

        var evaluationGap =
            lastEvaluation !== null &&
            now - lastEvaluation >=
                CONFIG.maxEvaluationGapMs;

        lastEvaluation = now;

        if (!enabled) {

            return fallback(
                STATES.DISABLED,
                "guard-disabled",
                now,
                graphicsHealthy,
                null
            );
        }

        if (!graphicsHealthy) {

            statistics.graphicsSuspensions++;

            return fallback(
                STATES.SUSPENDED,
                "graphics-fallback-required",
                now,
                false,
                null
            );
        }

        if (
            preferences.navigationEnabled ===
                false
        ) {

            return fallback(
                STATES.DISABLED,
                "navigation-disabled",
                now,
                true,
                null
            );
        }

        if (evaluationGap) {

            statistics.evaluationGaps++;

            return fallback(
                STATES.FALLBACK,
                "evaluation-gap",
                now,
                true,
                null
            );
        }

        if (
            !validateNavigationSnapshot(
                navigation,
                now
            )
        ) {
            statistics.rejectedSnapshots++;

            return fallback(
                STATES.FALLBACK,
                "invalid-navigation-snapshot",
                now,
                true,
                null
            );
        }

        if (
            navigation.enabled !== true
        ) {

            return fallback(
                STATES.DISABLED,
                "navigation-adapter-disabled",
                now,
                true,
                navigation
            );
        }

        if (
            navigation.connected !== true
        ) {

            statistics.disconnections++;

            return fallback(
                STATES.DISCONNECTED,
                "navigation-disconnected",
                now,
                true,
                navigation
            );
        }

        if (
            navigation.state ===
                "waiting-for-frame"
        ) {

            return fallback(
                STATES.WAITING,
                "waiting-for-navigation-frame",
                now,
                true,
                navigation
            );
        }

        if (
            navigation.state ===
                "stale-frame"
        ) {

            statistics.staleFrames++;

            return fallback(
                STATES.STALE,
                "navigation-frame-timeout",
                now,
                true,
                navigation
            );
        }

        if (
            navigation.state ===
                "frozen-frame"
        ) {

            statistics.frozenFrames++;

            return fallback(
                STATES.FROZEN,
                "navigation-content-frozen",
                now,
                true,
                navigation
            );
        }

        if (
            !validateActiveNavigation(
                navigation,
                now
            )
        ) {

            statistics.rejectedSnapshots++;

            return fallback(
                STATES.FALLBACK,
                "navigation-frame-rejected",
                now,
                true,
                navigation
            );
        }

        /*
         * Provider changes require a fresh
         * recovery period.
         */

        if (
            activeProvider !== null &&
            activeProvider !==
                navigation.provider
        ) {

            statistics.providerChanges++;

            clearRecovery();
        }

        /*
         * Start recovery only after a valid
         * navigation frame is available.
         */

        if (recoveryStarted === null) {

            recoveryStarted = now;

            activeProvider =
                navigation.provider;

            statistics.recoveriesStarted++;

            transition(
                STATES.RECOVERING,
                "navigation-recovery",
                now
            );

            return finish(
                now,
                true,
                navigation,
                false
            );
        }

        var elapsed =
            now - recoveryStarted;

        if (
            elapsed <
            CONFIG.recoveryMs
        ) {

            transition(
                STATES.RECOVERING,
                "navigation-recovery",
                now
            );

            return finish(
                now,
                true,
                navigation,
                false
            );
        }

        if (state !== STATES.ACTIVE) {

            statistics.recoveriesCompleted++;
        }

        transition(
            STATES.ACTIVE,
            null,
            now
        );

        var outputNavigation =
            navigation;

        /*
         * Guidance can be disabled separately
         * without hiding the navigation map.
         */

        if (
            preferences.guidanceEnabled ===
                false
        ) {

            outputNavigation =
                clone(navigation);

            outputNavigation.guidance =
                null;
        }

        return finish(
            now,
            true,
            outputNavigation,
            true
        );
    }

    function setEnabled(value) {

        if (typeof value !== "boolean") {
            return false;
        }

        if (enabled === value) {
            return true;
        }

        enabled = value;

        clearRecovery();

        lastEvaluation = null;

        var now = readClock();

        transition(
            enabled
                ? STATES.INITIALIZING
                : STATES.DISABLED,

            enabled
                ? "recovery-required"
                : "guard-disabled",

            now
        );

        lastStatus = createStatus(
            now,
            false,
            null,
            false
        );

        return true;
    }

    function getStatus() {

        if (lastStatus === null) {

            return createStatus(
                lastClock,
                false,
                null,
                false
            );
        }

        /*
         * Historical evaluation result.
         * Does not replace evaluate().
         */

        return clone(lastStatus);
    }

    function reset() {

        enabled = true;

        state = STATES.INITIALIZING;

        lastReason = "initializing";

        lastClock = null;

        lastEvaluation = null;

        recoveryStarted = null;

        activeProvider = null;

        transitions = [];

        lastStatus = null;

        statistics =
            createStatistics();

        return getStatus();
    }

    return {
        evaluate: evaluate,

        setEnabled: setEnabled,

        getStatus: getStatus,

        getStatistics: function () {

            return clone(statistics);
        },

        getTransitions: function () {

            return clone(transitions);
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

    getConfiguration: getConfiguration,

    getStates: getStates,

    validateGraphicsFrame:
        validateGraphicsFrame,

    validateNavigationSnapshot:
        validateNavigationSnapshot,

    validateActiveNavigation:
        validateActiveNavigation,

    createGuard: createGuard,

    canConnectToVehicle:
        canConnectToVehicle,

    canConnectToCarPlay:
        canConnectToCarPlay,

    canRenderOnVehicle:
        canRenderOnVehicle
};

if (require.main === module) {

    console.log(
        "ID7-FullMap Navigation Guard v" +
        VERSION
    );

    console.log(
        "Recovery period: " +
        CONFIG.recoveryMs +
        " ms"
    );

    console.log(
        "Frame timeout: " +
        CONFIG.maxFrameAgeMs +
        " ms"
    );

    console.log(
        "Frozen content timeout: " +
        CONFIG.maxUnchangedContentMs +
        " ms"
    );

    console.log(
        "Offline simulation only."
    );

    console.log(
        "Vehicle rendering disabled."
    );
}
