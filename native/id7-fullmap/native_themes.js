"use strict";

/*
 * ID7-FullMap v0.7.0
 * Native Gauge Theme Definitions
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Offline development only.
 * Vehicle rendering is disabled.
 */

var VERSION = "0.7.0";

var DISPLAY = {
    width: 1920,
    height: 720,
    contentHeight: 650,
    bottomBarHeight: 70
};

var SAFETY = {
    vehicleRenderingEnabled: false,
    factoryGaugesVerified: false,
    liveTelemetryVerified: false,
    factoryWarningsVerified: false,
    diagnosticPollingEnabled: false,
    simulationOnly: true
};

var COLORS = {
    background: "#070b11",
    primaryText: "#f5f8ff",
    secondaryText: "#aab9ca",
    inactive: "#39495a",
    hybrid: "#69c8ff",
    electric: "#55e6d1",
    sport: "#ff5555",
    warning: "#ffb34b",
    white: "#ffffff",
    green: "#55e6a1"
};

var MAP = {
    x: 144,
    y: 0,
    width: 1632,
    height: 720,
    layout: "id7-fullmap/wide",
    safeArea: {
        x: 460,
        y: 80,
        width: 1000,
        height: 560
    }
};

var MEDIA = {
    x: 1490,
    y: 100,
    width: 390,
    height: 510,

    artwork: {
        x: 1585,
        y: 165,
        width: 200,
        height: 200,
        radius: 7
    },

    title: {
        x: 1685,
        y: 405,
        size: 29,
        maxWidth: 340
    },

    artist: {
        x: 1685,
        y: 436,
        size: 23,
        maxWidth: 340
    },

    album: {
        x: 1685,
        y: 462,
        size: 19,
        maxWidth: 340
    },

    progress: {
        x: 1555,
        y: 490,
        width: 260,
        height: 5
    },

    elapsed: {
        x: 1580,
        y: 520,
        size: 19
    },

    duration: {
        x: 1790,
        y: 520,
        size: 19
    },

    compactPower: {
        x: 1685,
        y: 566,
        size: 22
    },

    powerBar: {
        x: 1560,
        y: 582,
        width: 250,
        height: 5
    }
};

var BC_MODES = [
    "Standard",
    "Music",
    "G-Force",
    "Trip Data",
    "Fuel Economy",
    "Sport Displays"
];

var THEMES = [

    {
        id: "luxury_hybrid",
        name: "Luxury Hybrid",
        type: "curved",

        speed: {
            x: 235,
            y: 330,
            size: 112,
            maximum: 160,
            unit: "mph"
        },

        power: {
            x: 1685,
            y: 330,
            size: 80,
            maximum: 100,
            unit: "%"
        },

        leftGauge: {
            path: "M430 70 Q65 65 55 320 Q65 565 430 580",
            width: 8,
            tickCount: 9
        },

        rightGauge: {
            path: "M1490 70 Q1855 65 1865 320 Q1855 565 1490 580",
            width: 8,
            tickCount: 9
        },

        shading: {
            leftWidth: 500,
            rightWidth: 500,
            opacity: 0.96
        },

        glow: {
            enabled: true,
            intensity: 0.25
        }
    },

    {
        id: "minimalist_fullmap",
        name: "Minimalist FullMap",
        type: "minimal",

        speed: {
            x: 235,
            y: 330,
            size: 112,
            maximum: 160,
            unit: "mph"
        },

        power: {
            x: 1685,
            y: 330,
            size: 80,
            maximum: 100,
            unit: "%"
        },

        leftGauge: {
            x: 65,
            y: 225,
            width: 340,
            height: 205,
            radius: 24
        },

        rightGauge: {
            x: 1515,
            y: 225,
            width: 340,
            height: 205,
            radius: 24
        },

        speedBar: {
            x: 85,
            y: 405,
            width: 300,
            height: 4
        },

        powerBar: {
            x: 1535,
            y: 405,
            width: 300,
            height: 4
        },

        shading: {
            leftWidth: 0,
            rightWidth: 0,
            opacity: 0.90
        },

        glow: {
            enabled: false,
            intensity: 0
        }
    },

    {
        id: "modern_bmw",
        name: "Modern BMW",
        type: "angular",

        speed: {
            x: 235,
            y: 330,
            size: 112,
            maximum: 160,
            unit: "mph"
        },

        power: {
            x: 1685,
            y: 330,
            size: 80,
            maximum: 100,
            unit: "%"
        },

        leftGauge: {
            path: "M430 70 H230 L55 320 L230 580 H430",
            width: 8,
            tickCount: 9
        },

        rightGauge: {
            path: "M1490 70 H1690 L1865 320 L1690 580 H1490",
            width: 8,
            tickCount: 9
        },

        shading: {
            leftWidth: 500,
            rightWidth: 500,
            opacity: 0.96
        },

        glow: {
            enabled: true,
            intensity: 0.20
        }
    },

    {
        id: "classic_digital",
        name: "Classic Digital",
        type: "circular",

        speed: {
            x: 235,
            y: 330,
            size: 112,
            maximum: 160,
            unit: "mph"
        },

        power: {
            x: 1685,
            y: 330,
            size: 80,
            maximum: 100,
            unit: "%"
        },

        leftGauge: {
            centerX: 235,
            centerY: 320,
            radius: 211,
            arcRadius: 195,
            startAngle: 135,
            endAngle: 405,
            tickCount: 40,
            majorTickInterval: 5
        },

        rightGauge: {
            centerX: 1685,
            centerY: 320,
            radius: 211,
            arcRadius: 195,
            startAngle: 135,
            endAngle: 405,
            tickCount: 40,
            majorTickInterval: 5
        },

        needle: {
            innerRadius: 120,
            outerRadius: 185,
            width: 5,
            animationMs: 180
        },

        shading: {
            leftWidth: 0,
            rightWidth: 0,
            opacity: 1
        },

        glow: {
            enabled: true,
            intensity: 0.15
        }
    },

    {
        id: "executive_fullview",
        name: "Executive FullView",
        type: "vertical",

        speed: {
            x: 235,
            y: 330,
            size: 112,
            maximum: 160,
            unit: "mph"
        },

        power: {
            x: 1685,
            y: 330,
            size: 80,
            maximum: 100,
            unit: "%"
        },

        leftGauge: {
            x: 55,
            top: 100,
            bottom: 540,
            width: 6,
            activeWidth: 9,
            tickCount: 9
        },

        rightGauge: {
            x: 1865,
            top: 100,
            bottom: 540,
            width: 6,
            activeWidth: 9,
            tickCount: 9
        },

        shading: {
            leftWidth: 420,
            rightWidth: 420,
            opacity: 0.96
        },

        glow: {
            enabled: false,
            intensity: 0
        }
    }
];

var BOTTOM_BAR = {

    x: 0,
    y: 650,
    width: 1920,
    height: 70,

    fuelRange: {
        x: 180,
        labelY: 676,
        valueY: 703
    },

    fuelBar: {
        x: 280,
        y: 682,
        width: 135,
        height: 6
    },

    clock: {
        x: 550,
        y: 693,
        size: 26
    },

    drivingMode: {
        x: 960,
        y: 695,
        size: 30
    },

    electricRange: {
        x: 1300,
        labelY: 676,
        valueY: 703
    },

    battery: {
        x: 1500,
        y: 677,
        width: 65,
        height: 24
    },

    batteryPercentage: {
        x: 1630,
        y: 697,
        size: 25
    },

    temperature: {
        x: 1800,
        y: 697,
        size: 25
    }
};

function clone(value) {
    return JSON.parse(JSON.stringify(value));
}

function getTheme(id) {

    for (var i = 0; i < THEMES.length; i++) {

        if (THEMES[i].id === id) {
            return clone(THEMES[i]);
        }
    }

    return clone(THEMES[0]);
}

function getThemes() {
    return clone(THEMES);
}

function getAccent(mode, customColor) {

    var allowed = [
        COLORS.hybrid,
        COLORS.white,
        COLORS.sport,
        COLORS.green
    ];

    if (allowed.indexOf(customColor) !== -1) {
        return customColor;
    }

    if (mode === "SPORT") {
        return COLORS.sport;
    }

    if (mode === "ELECTRIC") {
        return COLORS.electric;
    }

    return COLORS.hybrid;
}

function getBCMode(index) {

    if (
        typeof index !== "number" ||
        !isFinite(index) ||
        Math.floor(index) !== index ||
        index < 0 ||
        index >= BC_MODES.length
    ) {
        return BC_MODES[0];
    }

    return BC_MODES[index];
}

function normalize(value, maximum) {

    if (
        typeof value !== "number" ||
        !isFinite(value) ||
        typeof maximum !== "number" ||
        !isFinite(maximum) ||
        maximum <= 0
    ) {
        return null;
    }

    return Math.max(
        0,
        Math.min(1, value / maximum)
    );
}

function getNeedleAngle(value, maximum) {

    var ratio = normalize(value, maximum);

    if (ratio === null) {
        return null;
    }

    return 135 + 270 * ratio;
}

function isInsideDisplay(rect) {

    if (!rect) {
        return false;
    }

    var keys = ["x", "y", "width", "height"];

    for (var i = 0; i < keys.length; i++) {

        var value = rect[keys[i]];

        if (
            typeof value !== "number" ||
            !isFinite(value)
        ) {
            return false;
        }
    }

    return (
        rect.x >= 0 &&
        rect.y >= 0 &&
        rect.width > 0 &&
        rect.height > 0 &&
        rect.x + rect.width <= DISPLAY.width &&
        rect.y + rect.height <= DISPLAY.height
    );
}

function validateThemes() {

    var errors = [];
    var ids = {};

    if (THEMES.length !== 5) {
        errors.push("Expected five themes");
    }

    for (var i = 0; i < THEMES.length; i++) {

        var theme = THEMES[i];

        if (!theme.id || !theme.name) {
            errors.push("Missing theme identity");
        }

        if (ids[theme.id]) {
            errors.push(
                "Duplicate theme: " + theme.id
            );
        }

        ids[theme.id] = true;

        if (theme.speed.maximum !== 160) {
            errors.push(
                "Invalid speed scale: " + theme.id
            );
        }

        if (theme.power.maximum !== 100) {
            errors.push(
                "Invalid power scale: " + theme.id
            );
        }
    }

    if (!isInsideDisplay(MAP)) {
        errors.push("Map outside display");
    }

    if (!isInsideDisplay(MEDIA)) {
        errors.push("Media outside display");
    }

    if (!isInsideDisplay(MEDIA.artwork)) {
        errors.push("Artwork outside display");
    }

    if (!isInsideDisplay(BOTTOM_BAR)) {
        errors.push("Bottom bar outside display");
    }

    if (SAFETY.vehicleRenderingEnabled) {
        errors.push(
            "Vehicle rendering must remain disabled"
        );
    }

    return {
        valid: errors.length === 0,
        errors: errors
    };
}

function canRenderOnVehicle() {

    /*
     * Hard-disabled for the offline prototype.
     * Configuration changes cannot enable it.
     */

    return false;
}

module.exports = {

    version: VERSION,

    display: clone(DISPLAY),
    safety: clone(SAFETY),
    colors: clone(COLORS),
    map: clone(MAP),
    media: clone(MEDIA),
    bottomBar: clone(BOTTOM_BAR),
    bcModes: clone(BC_MODES),

    getTheme: getTheme,
    getThemes: getThemes,
    getAccent: getAccent,
    getBCMode: getBCMode,

    normalize: normalize,
    getNeedleAngle: getNeedleAngle,
    isInsideDisplay: isInsideDisplay,
    validateThemes: validateThemes,
    canRenderOnVehicle: canRenderOnVehicle
};

if (require.main === module) {

    var result = validateThemes();

    console.log(
        "ID7-FullMap v" + VERSION
    );

    console.log(
        "Native Gauge Theme Definitions"
    );

    console.log(
        "Themes: " + THEMES.length
    );

    console.log(
        "BC modes: " + BC_MODES.length
    );

    console.log(
        "Vehicle rendering: DISABLED"
    );

    console.log(
        "Validation: " +
        (result.valid ? "PASS" : "FAIL")
    );

    if (!result.valid) {

        console.error(result.errors);
        process.exitCode = 1;
    }
}
