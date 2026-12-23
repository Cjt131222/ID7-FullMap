/*
 * ID7-FullMap v0.13.0
 * Premium Display Module
 *
 * Browser preview only.
 * Vehicle output remains disabled.
 */

(function (root) {
    "use strict";

    var VERSION = "0.13.0";
    var WIDTH = 1920;
    var HEIGHT = 720;

    var VEHICLE_RENDERING_ENABLED = false;

    var FONT =
        '"BMW Type Next", "Helvetica Neue", Arial, sans-serif';

    var COLORS = {
        white: "#f3f7fc",
        silver: "#b9c5d2",
        muted: "#8494a5",
        dark: "#101923",
        blue: "#69c8ff",
        green: "#55e6d1",
        red: "#ff5555"
    };

    var THEMES = [
        "Luxury Hybrid",
        "Minimalist FullMap",
        "Modern BMW",
        "Classic Digital",
        "Executive FullView"
    ];

    function clamp(value, minimum, maximum) {
        return Math.max(
            minimum,
            Math.min(maximum, value)
        );
    }

    function finite(value) {
        return typeof value === "number" &&
            isFinite(value);
    }

    function validTheme(theme) {
        return finite(theme) &&
            Math.floor(theme) === theme &&
            theme >= 0 &&
            theme < THEMES.length;
    }

    function safeText(value, fallback) {
        if (
            typeof value !== "string" ||
            !value.trim()
        ) {
            return fallback || "--";
        }

        return value
            .replace(/[\x00-\x1f\x7f]/g, "")
            .trim()
            .slice(0, 128);
    }

    function safeColor(value, fallback) {
        if (
            typeof value === "string" &&
            /^#[0-9a-fA-F]{6}$/.test(value)
        ) {
            return value;
        }

        return fallback || COLORS.blue;
    }

    function getConfiguration() {
        return {
            version: VERSION,
            width: WIDTH,
            height: HEIGHT,
            themeCount: 5,
            speedMaximum: 160,
            powerMaximum: 100,
            simulationOnly: true,
            vehicleOutputEnabled: false,
            nativeOutputEnabled: false
        };
    }

    /*
     * Canvas typography
     */

    function drawText(
        ctx,
        text,
        x,
        y,
        options
    ) {
        options = options || {};

        ctx.save();

        var size = finite(options.size)
            ? options.size
            : 24;

        var weight = options.weight || 400;

        ctx.font =
            weight + " " +
            size + "px " + FONT;

        ctx.textAlign =
            options.align || "center";

        ctx.textBaseline =
            options.baseline || "middle";

        ctx.fillStyle = safeColor(
            options.color,
            COLORS.white
        );

        ctx.globalAlpha = finite(options.alpha)
            ? clamp(options.alpha, 0, 1)
            : 1;

        if (
            finite(options.maxWidth) &&
            options.maxWidth > 0
        ) {
            ctx.fillText(
                String(text),
                x,
                y,
                options.maxWidth
            );
        } else {
            ctx.fillText(
                String(text),
                x,
                y
            );
        }

        ctx.restore();
    }

    function drawLine(
        ctx,
        x1,
        y1,
        x2,
        y2,
        color,
        width,
        alpha
    ) {
        ctx.save();

        ctx.strokeStyle = safeColor(
            color,
            COLORS.silver
        );

        ctx.lineWidth = width || 1;

        ctx.globalAlpha = finite(alpha)
            ? clamp(alpha, 0, 1)
            : 1;

        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        ctx.restore();
    }

    /*
     * Coordinate helpers
     */

    function normalizeVector(x, y) {
        var length = Math.sqrt(
            x * x + y * y
        );

        if (length < 0.0001) {
            return { x: 1, y: 0 };
        }

        return {
            x: x / length,
            y: y / length
        };
    }

    function interpolate(a, b, amount) {
        return {
            x: a.x + (b.x - a.x) * amount,
            y: a.y + (b.y - a.y) * amount
        };
    }

    function mirrorPoint(point, right) {
        return {
            x: right
                ? WIDTH - point.x
                : point.x,
            y: point.y
        };
    }

    /*
     * Luxury Hybrid
     *
     * Matches curvedPosition() in
     * native_gauges.glsl v0.13.0.
     */

    function curvedLabelPosition(value) {
        var y = 580 - 510 * value;
        var t = (y - 325) / 255;

        var x = 55 + 185 * t * t;
        var slope = 370 * t / 255;

        var normal = normalizeVector(
            1,
            -slope
        );

        return {
            x: x + normal.x * 58,
            y: y + normal.y * 58
        };
    }

    /*
     * Minimalist FullMap
     */

    function minimalLabelPosition(value) {
        return {
            x: 85 + 300 * value,
            y: 451
        };
    }

    /*
     * Modern BMW
     *
     * Matches angularPosition() in
     * the premium gauge shader.
     */

    function angularLabelPosition(value) {
        var point;
        var normal;

        if (value < 0.20) {
            point = interpolate(
                { x: 430, y: 580 },
                { x: 230, y: 580 },
                value / 0.20
            );

            normal = { x: 0, y: -1 };

        } else if (value < 0.50) {
            point = interpolate(
                { x: 230, y: 580 },
                { x: 55, y: 320 },
                (value - 0.20) / 0.30
            );

            normal = normalizeVector(
                260,
                -175
            );

        } else if (value < 0.80) {
            point = interpolate(
                { x: 55, y: 320 },
                { x: 230, y: 70 },
                (value - 0.50) / 0.30
            );

            normal = normalizeVector(
                250,
                175
            );

        } else {
            point = interpolate(
                { x: 230, y: 70 },
                { x: 430, y: 70 },
                (value - 0.80) / 0.20
            );

            normal = { x: 0, y: 1 };
        }

        return {
            x: point.x + normal.x * 58,
            y: point.y + normal.y * 58
        };
    }

    /*
     * Classic Digital
     */

    function circularLabelPosition(value) {
        var angle =
            (135 + 270 * value) *
            Math.PI / 180;

        return {
            x: 235 + Math.cos(angle) * 143,
            y: 320 + Math.sin(angle) * 143
        };
    }

    /*
     * Executive FullView
     */

    function verticalLabelPosition(value) {
        return {
            x: 111,
            y: 540 - 440 * value
        };
    }

    function getLabelPosition(theme, value) {
        value = clamp(value, 0, 1);

        switch (theme) {
            case 0:
                return curvedLabelPosition(value);

            case 1:
                return minimalLabelPosition(value);

            case 2:
                return angularLabelPosition(value);

            case 3:
                return circularLabelPosition(value);

            case 4:
                return verticalLabelPosition(value);

            default:
                return null;
        }
    }

    /*
     * Theme-specific gauge scales
     */

    function getSpeedLabels(theme) {
        if (theme === 1 || theme === 4) {
            return [0, 40, 80, 120, 160];
        }

        return [
            0, 20, 40, 60, 80,
            100, 120, 140, 160
        ];
    }

    function getPowerLabels(theme) {
        if (theme === 1 || theme === 4) {
            return [0, 25, 50, 75, 100];
        }

        return [0, 25, 50, 75, 100];
    }

    function drawGaugeLabels(
        ctx,
        theme,
        currentValue,
        maximum,
        right,
        accent
    ) {
        if (!validTheme(theme)) {
            return;
        }

        var labels = right
            ? getPowerLabels(theme)
            : getSpeedLabels(theme);

        labels.forEach(function (value) {
            var fraction = value / maximum;

            var position = getLabelPosition(
                theme,
                fraction
            );

            if (!position) {
                return;
            }

            position = mirrorPoint(
                position,
                right
            );

            var illuminated =
                finite(currentValue) &&
                currentValue >= value;

            var size =
                theme === 1 ? 17 :
                theme === 4 ? 18 : 21;

            drawText(
                ctx,
                value,
                position.x,
                position.y,
                {
                    size: size,
                    weight: 500,
                    color: illuminated
                        ? COLORS.white
                        : COLORS.muted,
                    alpha: illuminated
                        ? 0.98
                        : 0.76
                }
            );
        });
    }

    /*
     * Digital instrument readouts
     */

    function getReadoutLayout(theme) {
        var layouts = [
            {
                x: 265,
                y: 325,
                size: 112,
                unitY: 405
            },
            {
                x: 235,
                y: 313,
                size: 94,
                unitY: 377
            },
            {
                x: 270,
                y: 325,
                size: 108,
                unitY: 405
            },
            {
                x: 235,
                y: 320,
                size: 100,
                unitY: 388
            },
            {
                x: 270,
                y: 320,
                size: 116,
                unitY: 405
            }
        ];

        return layouts[theme] || layouts[0];
    }

    function drawDigitalReadout(
        ctx,
        theme,
        value,
        unit,
        right,
        accent
    ) {
        var layout = getReadoutLayout(theme);

        var x = right
            ? WIDTH - layout.x
            : layout.x;

        var displayValue = finite(value)
            ? Math.round(value)
            : "--";

        drawText(
            ctx,
            displayValue,
            x,
            layout.y,
            {
                size: layout.size,
                weight: 500,
                color: COLORS.white,
                maxWidth: 310
            }
        );

        drawText(
            ctx,
            unit,
            x,
            layout.unitY,
            {
                size: 24,
                weight: 400,
                color: COLORS.silver
            }
        );

        if (theme !== 1 && theme !== 3) {
            drawLine(
                ctx,
                x - 28,
                layout.unitY + 25,
                x + 28,
                layout.unitY + 25,
                accent,
                2,
                0.75
            );
        }
    }

    /*
     * Compact power display for
     * non-standard BC modes.
     */

    function drawCompactPower(
        ctx,
        power,
        accent
    ) {
        var value = finite(power)
            ? clamp(power, 0, 100)
            : null;

        var x = 1505;
        var y = 603;
        var width = 360;

        drawText(
            ctx,
            "ePOWER",
            x,
            y - 25,
            {
                size: 19,
                weight: 500,
                align: "left",
                color: COLORS.silver
            }
        );

        drawText(
            ctx,
            value === null
                ? "--%"
                : Math.round(value) + "%",
            x + width,
            y - 25,
            {
                size: 23,
                weight: 500,
                align: "right",
                color: COLORS.white
            }
        );

        drawLine(
            ctx,
            x,
            y,
            x + width,
            y,
            COLORS.muted,
            2,
            0.40
        );

        if (value !== null && value > 0) {
            drawLine(
                ctx,
                x,
                y,
                x + width * value / 100,
                y,
                accent,
                4,
                1
            );
        }
    }

    /*
     * Main offline gauge typography.
     *
     * Does not clear the canvas.
     * Caller controls layer ordering.
     */

    function drawGauges(ctx, options) {
        options = options || {};

        if (
            !ctx ||
            typeof ctx.save !== "function" ||
            options.simulationOnly !== true ||
            options.vehicleOutputAllowed !== false ||
            options.visible !== true ||
            !validTheme(options.theme)
        ) {
            return false;
        }

        var theme = options.theme;

        var bcMode = finite(options.bcMode)
            ? options.bcMode
            : 0;

        if (
            bcMode < 0 ||
            bcMode > 5 ||
            Math.floor(bcMode) !== bcMode
        ) {
            return false;
        }

        var accent = safeColor(
            options.accent,
            COLORS.blue
        );

        var speed = finite(options.speedMph)
            ? options.speedMph
            : null;

        var power = finite(options.powerPercent)
            ? options.powerPercent
            : null;

        if (
            speed === null ||
            speed < 0 ||
            power === null ||
            power < 0 ||
            power > 100
        ) {
            return false;
        }

        drawGaugeLabels(
            ctx,
            theme,
            speed,
            160,
            false,
            accent
        );

        drawDigitalReadout(
            ctx,
            theme,
            speed,
            "mph",
            false,
            accent
        );

        if (bcMode === 0) {
            drawGaugeLabels(
                ctx,
                theme,
                power,
                100,
                true,
                accent
            );

            drawDigitalReadout(
                ctx,
                theme,
                power,
                "ePOWER %",
                true,
                accent
            );
        } else {
            drawCompactPower(
                ctx,
                power,
                accent
            );
        }

        return true;
    }

    /*
     * Premium music metadata.
     *
     * Artwork remains managed by
     * the existing runtime layer.
     */

    function drawMusicMetadata(ctx, options) {
        options = options || {};

        if (
            !ctx ||
            options.simulationOnly !== true ||
            options.vehicleOutputAllowed !== false ||
            options.visible !== true
        ) {
            return false;
        }

        var artworkVisible =
            options.artworkVisible === true;

        var centerX = 1685;

        var titleY = artworkVisible
            ? 393
            : 245;

        var artistY = titleY + 40;
        var albumY = titleY + 72;
        var progressY = titleY + 116;

        var accent = safeColor(
            options.accent,
            COLORS.blue
        );

        drawText(
            ctx,
            safeText(options.title, "No track"),
            centerX,
            titleY,
            {
                size: 31,
                weight: 600,
                maxWidth: 350,
                color: COLORS.white
            }
        );

        drawText(
            ctx,
            safeText(options.artist, "Unknown artist"),
            centerX,
            artistY,
            {
                size: 24,
                weight: 400,
                maxWidth: 350,
                color: COLORS.silver
            }
        );

        drawText(
            ctx,
            safeText(options.album, ""),
            centerX,
            albumY,
            {
                size: 18,
                weight: 400,
                maxWidth: 350,
                color: COLORS.muted
            }
        );

        var progress = finite(options.progress)
            ? clamp(options.progress, 0, 1)
            : 0;

        drawLine(
            ctx,
            1515,
            progressY,
            1855,
            progressY,
            COLORS.muted,
            2,
            0.40
        );

        if (progress > 0) {
            drawLine(
                ctx,
                1515,
                progressY,
                1515 + 340 * progress,
                progressY,
                accent,
                3,
                1
            );
        }

        drawText(
            ctx,
            safeText(options.elapsed, "0:00"),
            1515,
            progressY + 24,
            {
                size: 18,
                align: "left",
                color: COLORS.silver
            }
        );

        drawText(
            ctx,
            safeText(options.duration, "0:00"),
            1855,
            progressY + 24,
            {
                size: 18,
                align: "right",
                color: COLORS.silver
            }
        );

        return true;
    }

    /*
     * Bottom status bar typography
     */

    function drawStatusField(
        ctx,
        label,
        value,
        x,
        accent
    ) {
        drawText(
            ctx,
            label,
            x,
            665,
            {
                size: 13,
                weight: 500,
                color: COLORS.muted
            }
        );

        drawText(
            ctx,
            value,
            x,
            693,
            {
                size: 25,
                weight: 500,
                color: accent || COLORS.white,
                maxWidth: 260
            }
        );
    }

    function drawStatusBar(ctx, options) {
        options = options || {};

        if (
            !ctx ||
            options.simulationOnly !== true ||
            options.vehicleOutputAllowed !== false ||
            options.visible !== true
        ) {
            return false;
        }

        var accent = safeColor(
            options.accent,
            COLORS.blue
        );

        ctx.save();

        var gradient = ctx.createLinearGradient(
            0, 650, 0, 720
        );

        gradient.addColorStop(
            0,
            "rgba(9,16,24,0.94)"
        );

        gradient.addColorStop(
            1,
            "rgba(4,8,13,0.99)"
        );

        ctx.fillStyle = gradient;
        ctx.fillRect(0, 650, WIDTH, 70);

        ctx.restore();

        drawLine(
            ctx,
            0, 650,
            WIDTH, 650,
            COLORS.silver,
            1,
            0.22
        );

        drawStatusField(
            ctx,
            "FUEL RANGE",
            safeText(options.fuelRange, "-- mi"),
            145
        );

        drawStatusField(
            ctx,
            "TIME",
            safeText(options.time, "--:--"),
            390
        );

        drawStatusField(
            ctx,
            "GEAR",
            safeText(options.gear, "--"),
            680
        );

        drawStatusField(
            ctx,
            "DRIVE MODE",
            safeText(options.driveMode, "--"),
            960,
            accent
        );

        drawStatusField(
            ctx,
            "ELECTRIC RANGE",
            safeText(options.electricRange, "-- mi"),
            1240
        );

        drawStatusField(
            ctx,
            "BATTERY",
            safeText(options.battery, "--%"),
            1530,
            COLORS.green
        );

        drawStatusField(
            ctx,
            "OUTSIDE TEMP",
            safeText(options.temperature, "--"),
            1770
        );

        return true;
    }

    /*
     * Public browser module.
     *
     * No sockets.
     * No vehicle connections.
     * No automatic rendering.
     */

    var api = {
        version: VERSION,

        getConfiguration: getConfiguration,

        getThemes: function () {
            return THEMES.slice();
        },

        getLabelPosition: getLabelPosition,
        getReadoutLayout: getReadoutLayout,

        drawGauges: drawGauges,
        drawMusicMetadata: drawMusicMetadata,
        drawStatusBar: drawStatusBar,

        canConnectToVehicle: function () {
            return false;
        },

        canRenderOnVehicle: function () {
            return VEHICLE_RENDERING_ENABLED;
        }
    };

    if (
        typeof module !== "undefined" &&
        module.exports
    ) {
        module.exports = api;
    }

    if (root) {
        root.ID7PremiumDisplay = api;
    }

}(
    typeof window !== "undefined"
        ? window
        : null
));
