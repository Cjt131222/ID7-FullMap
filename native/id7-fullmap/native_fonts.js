"use strict";

/*
 * ID7-FullMap v0.7.0
 * Native Font and Text Foundation
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Offline development only.
 * Node.js 8 compatible.
 */

var VERSION = "0.7.0";

var VEHICLE_RENDERING_ENABLED = false;

var FONTS = {

    speed: {
        size: 112,
        weight: 500,
        align: "center"
    },

    power: {
        size: 80,
        weight: 500,
        align: "center"
    },

    unit: {
        size: 28,
        weight: 400,
        align: "center"
    },

    gaugeLabel: {
        size: 22,
        weight: 400,
        align: "center"
    },

    mediaTitle: {
        size: 29,
        weight: 500,
        align: "center"
    },

    mediaArtist: {
        size: 23,
        weight: 400,
        align: "center"
    },

    mediaAlbum: {
        size: 19,
        weight: 400,
        align: "center"
    },

    mediaTime: {
        size: 19,
        weight: 400,
        align: "center"
    },

    bottomLabel: {
        size: 17,
        weight: 400,
        align: "center"
    },

    bottomValue: {
        size: 25,
        weight: 500,
        align: "center"
    },

    drivingMode: {
        size: 30,
        weight: 500,
        align: "center"
    },

    warning: {
        size: 38,
        weight: 500,
        align: "center"
    }
};

function isNumber(value) {

    return (
        typeof value === "number" &&
        isFinite(value)
    );
}

function cleanText(value) {

    if (typeof value !== "string") {
        return "";
    }

    return value
        .replace(/[\x00-\x1F\x7F]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

function getStyle(name) {

    if (
        !Object.prototype.hasOwnProperty.call(
            FONTS, name
        )
    ) {
        return null;
    }

    return JSON.parse(
        JSON.stringify(FONTS[name])
    );
}

function estimateWidth(value, size) {

    var text = cleanText(value);

    if (!isNumber(size) || size <= 0) {
        return 0;
    }

    var width = 0;
    var chars = Array.from(text);

    for (var i = 0; i < chars.length; i++) {

        var c = chars[i];

        if (c === " ") {

            width += size * 0.30;

        } else if (
            "ilI.,:;!|".indexOf(c) !== -1
        ) {

            width += size * 0.28;

        } else if (
            "MW@%".indexOf(c) !== -1
        ) {

            width += size * 0.90;

        } else if (
            c.codePointAt(0) > 255
        ) {

            width += size;

        } else {

            width += size * 0.60;
        }
    }

    return width;
}

function fitText(value, size, maxWidth, measure) {

    var text = cleanText(value);

    if (
        !isNumber(size) ||
        !isNumber(maxWidth) ||
        size <= 0 ||
        maxWidth <= 0
    ) {
        return "";
    }

    var widthOf =
        typeof measure === "function"
        ? measure
        : estimateWidth;

    function fits(s) {

        var width = widthOf(s, size);

        return (
            isNumber(width) &&
            width >= 0 &&
            width <= maxWidth
        );
    }

    if (fits(text)) {
        return text;
    }

    var suffix = "...";

    if (!fits(suffix)) {
        return "";
    }

    var chars = Array.from(text);

    while (chars.length > 0) {

        chars.pop();

        var shortened =
            chars.join("").trim() + suffix;

        if (fits(shortened)) {
            return shortened;
        }
    }

    return suffix;
}

function formatSpeed(speedKmh, unit) {

    if (
        !isNumber(speedKmh) ||
        speedKmh < 0
    ) {
        return "--";
    }

    if (unit === "mph") {

        return String(
            Math.round(speedKmh * 0.621371)
        );
    }

    if (unit === "km/h") {

        return String(
            Math.round(speedKmh)
        );
    }

    return "--";
}

function formatPercent(value) {

    if (
        !isNumber(value) ||
        value < 0 ||
        value > 100
    ) {
        return "--%";
    }

    return Math.round(value) + "%";
}

function formatRange(kilometers, unit) {

    if (
        !isNumber(kilometers) ||
        kilometers < 0
    ) {
        return "--";
    }

    if (unit === "mi") {

        return Math.round(
            kilometers * 0.621371
        ) + " mi";
    }

    if (unit === "km") {

        return Math.round(
            kilometers
        ) + " km";
    }

    return "--";
}

function formatTime(seconds) {

    if (
        !isNumber(seconds) ||
        seconds < 0
    ) {
        return "--:--";
    }

    var total = Math.floor(seconds);

    var minutes = Math.floor(
        total / 60
    );

    var remainder = total % 60;

    return minutes + ":" +
        (remainder < 10 ? "0" : "") +
        remainder;
}

function formatGear(value) {

    var gear = cleanText(value)
        .toUpperCase();

    var allowed = [
        "P", "R", "N", "D", "S",
        "M1", "M2", "M3", "M4",
        "M5", "M6", "M7", "M8"
    ];

    if (allowed.indexOf(gear) !== -1) {
        return gear;
    }

    return "--";
}

function formatDrivingMode(value) {

    var mode = cleanText(value)
        .toUpperCase();

    var allowed = [
        "HYBRID",
        "ELECTRIC",
        "SPORT",
        "COMFORT",
        "ECO PRO",
        "ADAPTIVE",
        "BATTERY CONTROL"
    ];

    if (allowed.indexOf(mode) !== -1) {
        return mode;
    }

    return "--";
}

function formatTemperature(value, unit) {

    if (!isNumber(value)) {
        return "--";
    }

    if (unit === "F") {

        return Math.round(
            value * 9 / 5 + 32
        ) + " F";
    }

    if (unit === "C") {

        return Math.round(value) + " C";
    }

    return "--";
}

function formatMedia(media, measure) {

    media = media || {};

    var title =
        cleanText(media.title) ||
        "No media information";

    var artist =
        cleanText(media.artist);

    var album =
        cleanText(media.album);

    var duration =
        isNumber(media.duration) &&
        media.duration > 0
        ? media.duration
        : null;

    var elapsed =
        isNumber(media.elapsed) &&
        media.elapsed >= 0
        ? media.elapsed
        : null;

    if (
        duration !== null &&
        elapsed !== null
    ) {

        elapsed = Math.min(
            elapsed, duration
        );
    }

    var progress =
        duration !== null &&
        elapsed !== null
        ? elapsed / duration
        : null;

    return {

        title: fitText(
            title, 29, 340, measure
        ),

        artist: fitText(
            artist, 23, 340, measure
        ),

        album: fitText(
            album, 19, 340, measure
        ),

        elapsed: formatTime(elapsed),

        duration: formatTime(duration),

        progress: progress,

        playing: media.playing === true
    };
}

function createTextCommand(
    id,
    value,
    x,
    y,
    styleName,
    color
) {

    var style = getStyle(styleName);

    if (
        !style ||
        typeof id !== "string" ||
        !isNumber(x) ||
        !isNumber(y) ||
        x < 0 ||
        x > 1920 ||
        y < 0 ||
        y > 720
    ) {
        return null;
    }

    var safeColor =
        typeof color === "string" &&
        /^#[0-9a-fA-F]{6}$/.test(color)
        ? color
        : "#ffffff";

    return {

        id: id,
        type: "offline-text",
        text: cleanText(value),
        x: x,
        y: y,
        size: style.size,
        weight: style.weight,
        align: style.align,
        color: safeColor,
        vehicleOutput: false
    };
}

function canRenderOnVehicle() {

    return false;
}

function validate() {

    var errors = [];

    if (formatSpeed(100, "mph") !== "62") {
        errors.push("Speed conversion");
    }

    if (formatSpeed(null, "mph") !== "--") {
        errors.push("Missing speed");
    }

    if (formatPercent(67) !== "67%") {
        errors.push("Percentage formatting");
    }

    if (formatPercent(150) !== "--%") {
        errors.push("Invalid percentage");
    }

    if (formatRange(100, "mi") !== "62 mi") {
        errors.push("Range conversion");
    }

    if (formatTime(86) !== "1:26") {
        errors.push("Playback time");
    }

    if (formatTime(null) !== "--:--") {
        errors.push("Missing playback time");
    }

    if (formatGear("d") !== "D") {
        errors.push("Gear formatting");
    }

    if (
        formatDrivingMode("hybrid") !==
        "HYBRID"
    ) {
        errors.push("Driving mode");
    }

    if (formatTemperature(20, "F") !== "68 F") {
        errors.push("Temperature conversion");
    }

    var media = formatMedia({
        title: "Midnight Drive",
        artist: "Night Avenue",
        album: "After Dark",
        elapsed: 86,
        duration: 200,
        playing: true
    });

    if (media.progress !== 0.43) {
        errors.push("Media progress");
    }

    var missing = formatMedia({});

    if (missing.progress !== null) {
        errors.push("Missing media progress");
    }

    var longText = fitText(
        "This is a very long song title",
        29,
        100
    );

    if (estimateWidth(longText, 29) > 100) {
        errors.push("Text overflow");
    }

    if (
        VEHICLE_RENDERING_ENABLED ||
        canRenderOnVehicle()
    ) {
        errors.push("Vehicle rendering enabled");
    }

    return {

        valid: errors.length === 0,
        errors: errors
    };
}

module.exports = {

    version: VERSION,

    getStyle: getStyle,
    cleanText: cleanText,
    estimateWidth: estimateWidth,
    fitText: fitText,

    formatSpeed: formatSpeed,
    formatPercent: formatPercent,
    formatRange: formatRange,
    formatTime: formatTime,
    formatGear: formatGear,
    formatDrivingMode: formatDrivingMode,
    formatTemperature: formatTemperature,
    formatMedia: formatMedia,

    createTextCommand: createTextCommand,

    validate: validate,
    canRenderOnVehicle: canRenderOnVehicle
};

if (require.main === module) {

    var result = validate();

    console.log(
        "ID7-FullMap v" + VERSION
    );

    console.log(
        "Native Font and Text Foundation"
    );

    console.log(
        "Font styles: " +
        Object.keys(FONTS).length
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
