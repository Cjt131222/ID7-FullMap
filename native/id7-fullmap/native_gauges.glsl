/*
 * ID7-FullMap v0.13.0
 * Premium Gauge Shader
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Offline development only.
 * Vehicle rendering remains disabled.
 */

#ifdef GL_ES
precision highp float;
#endif

uniform vec2 u_resolution;
uniform float u_speed;
uniform float u_power;
uniform float u_theme;
uniform float u_bcMode;
uniform vec3 u_accent;

const bool VEHICLE_RENDERING_ENABLED = false;

const float PI = 3.14159265359;

const vec3 BACKGROUND = vec3(
    0.018, 0.028, 0.042
);

const vec3 INACTIVE = vec3(
    0.32, 0.39, 0.46
);

const vec3 SILVER = vec3(
    0.76, 0.83, 0.90
);

const vec3 WHITE = vec3(
    0.94, 0.97, 1.0
);

/*
 * Geometry utilities
 */

float segmentDistance(
    vec2 p,
    vec2 a,
    vec2 b
) {
    vec2 pa = p - a;
    vec2 ba = b - a;

    float h = clamp(
        dot(pa, ba) /
        max(dot(ba, ba), 0.0001),
        0.0,
        1.0
    );

    return length(pa - ba * h);
}

float lineMask(
    float d,
    float width
) {
    float halfWidth = width * 0.5;

    return 1.0 - smoothstep(
        max(0.0, halfWidth - 0.65),
        halfWidth + 0.65,
        d
    );
}

float roundedRect(
    vec2 p,
    vec2 center,
    vec2 size,
    float radius
) {
    vec2 q =
        abs(p - center)
        - size * 0.5
        + vec2(radius);

    return length(max(q, 0.0))
        + min(max(q.x, q.y), 0.0)
        - radius;
}

/*
 * Premultiplied internal compositing.
 */

vec4 paint(
    vec4 base,
    vec3 color,
    float alpha
) {
    alpha = clamp(alpha, 0.0, 1.0);

    return vec4(
        color * alpha
        + base.rgb * (1.0 - alpha),

        alpha
        + base.a * (1.0 - alpha)
    );
}

vec4 composite(
    vec4 base,
    vec4 top
) {
    return top +
        base * (1.0 - top.a);
}

vec4 stroke(
    vec4 result,
    vec2 p,
    vec2 a,
    vec2 b,
    float width,
    vec3 color,
    float opacity
) {
    float d = segmentDistance(
        p, a, b
    );

    return paint(
        result,
        color,
        lineMask(d, width) * opacity
    );
}

/*
 * Premium gauge track.
 *
 * Narrow illumination only.
 * No wide glow or ribbon effects.
 */

vec4 premiumTrack(
    vec4 result,
    float d,
    float visibility,
    float fillMask,
    vec3 accent
) {
    if (d > 5.0) {
        return result;
    }

    result = paint(
        result,
        INACTIVE,
        lineMask(d, 2.0)
        * visibility
        * 0.65
    );

    result = paint(
        result,
        accent,
        lineMask(d, 4.0)
        * visibility
        * fillMask
    );

    result = paint(
        result,
        mix(accent, WHITE, 0.35),
        lineMask(d, 1.2)
        * visibility
        * fillMask
        * 0.75
    );

    return result;
}

/*
 * Graduated tick marks.
 */

vec4 gaugeTick(
    vec4 result,
    vec2 p,
    vec2 origin,
    vec2 direction,
    float majorTick,
    float illuminated,
    vec3 accent
) {
    float tickLength = mix(
        8.0, 19.0, majorTick
    );

    float tickWidth = mix(
        1.2, 2.4, majorTick
    );

    vec3 color = mix(
        SILVER,
        accent,
        illuminated * 0.85
    );

    return stroke(
        result,
        p,
        origin,
        origin + direction * tickLength,
        tickWidth,
        color,
        mix(0.48, 0.95, majorTick)
    );
}

/*
 * THEME 0
 * Luxury Hybrid
 */

vec2 curvedPosition(float value) {

    float y =
        580.0 - 510.0 * value;

    float t =
        (y - 325.0) / 255.0;

    return vec2(
        55.0 + 185.0 * t * t,
        y
    );
}

vec2 curvedNormal(float value) {

    float y =
        580.0 - 510.0 * value;

    float t =
        (y - 325.0) / 255.0;

    float slope =
        370.0 * t / 255.0;

    return normalize(
        vec2(1.0, -slope)
    );
}

vec4 drawCurved(
    vec2 p,
    float value,
    vec3 accent
) {
    vec4 result = vec4(0.0);

    if (
        p.y < 45.0 ||
        p.y > 610.0
    ) {
        return result;
    }

    float t =
        (p.y - 325.0) / 255.0;

    float curveX =
        55.0 + 185.0 * t * t;

    float slope =
        370.0 * t / 255.0;

    float d =
        abs(p.x - curveX) /
        sqrt(1.0 + slope * slope);

    float visibleMask =
        step(70.0, p.y) *
        step(p.y, 580.0);

    float fillPosition =
        580.0 - 510.0 * value;

    float fillMask =
        smoothstep(
            fillPosition - 1.0,
            fillPosition + 1.0,
            p.y
        ) * step(0.001, value);

    /*
     * Subtle inner metallic track.
     */

    float innerDistance =
        abs(p.x - curveX - 8.0) /
        sqrt(1.0 + slope * slope);

    result = paint(
        result,
        SILVER,
        lineMask(innerDistance, 1.0)
        * visibleMask
        * 0.22
    );

    result = premiumTrack(
        result,
        d,
        visibleMask,
        fillMask,
        accent
    );

    /*
     * 32 intervals.
     * Major tick every fourth interval.
     */

    for (int i = 0; i <= 32; i++) {

        float fraction =
            float(i) / 32.0;

        float majorTick =
            1.0 - step(
                0.5,
                mod(float(i), 4.0)
            );

        vec2 origin =
            curvedPosition(fraction);

        vec2 normal =
            curvedNormal(fraction);

        origin += normal * 13.0;

        float illuminated =
            step(fraction, value);

        result = gaugeTick(
            result,
            p,
            origin,
            normal,
            majorTick,
            illuminated,
            accent
        );
    }

    /*
     * Current value marker.
     */

    vec2 marker =
        curvedPosition(value);

    vec2 markerNormal =
        curvedNormal(value);

    result = stroke(
        result,
        p,
        marker - markerNormal * 3.0,
        marker + markerNormal * 28.0,
        3.0,
        WHITE,
        0.98
    );

    return result;
}

/*
 * THEME 1
 * Minimalist FullMap
 */

vec4 drawMinimal(
    vec2 p,
    float value,
    vec3 accent
) {
    vec4 result = vec4(0.0);

    float panel = roundedRect(
        p,
        vec2(235.0, 327.5),
        vec2(340.0, 205.0),
        24.0
    );

    float panelMask =
        1.0 - smoothstep(
            -1.0, 1.0, panel
        );

    result = paint(
        result,
        BACKGROUND,
        panelMask * 0.70
    );

    result = paint(
        result,
        SILVER,
        lineMask(abs(panel), 1.0)
        * 0.24
    );

    /*
     * Horizontal progress track.
     */

    vec2 start = vec2(
        85.0, 407.0
    );

    vec2 end = vec2(
        385.0, 407.0
    );

    result = stroke(
        result,
        p,
        start,
        end,
        2.0,
        INACTIVE,
        0.75
    );

    if (value > 0.0) {

        result = stroke(
            result,
            p,
            start,
            mix(start, end, value),
            4.0,
            accent,
            1.0
        );
    }

    for (int i = 0; i <= 8; i++) {

        float fraction =
            float(i) / 8.0;

        float x =
            85.0 + 300.0 * fraction;

        float majorTick =
            1.0 - step(
                0.5,
                mod(float(i), 2.0)
            );

        result = stroke(
            result,
            p,
            vec2(x, 418.0),
            vec2(
                x,
                418.0 + mix(
                    4.0, 8.0, majorTick
                )
            ),
            1.3,
            SILVER,
            mix(0.3, 0.7, majorTick)
        );
    }

    float markerX =
        85.0 + 300.0 * value;

    result = stroke(
        result,
        p,
        vec2(markerX, 401.0),
        vec2(markerX, 413.0),
        2.5,
        WHITE,
        0.95
    );

    return result;
}

/*
 * THEME 2
 * Modern BMW
 */

vec2 angularPosition(float value) {

    /*
     * Piecewise progression along
     * the angular gauge perimeter.
     */

    if (value < 0.20) {

        return mix(
            vec2(430.0, 580.0),
            vec2(230.0, 580.0),
            value / 0.20
        );
    }

    if (value < 0.50) {

        return mix(
            vec2(230.0, 580.0),
            vec2(55.0, 320.0),
            (value - 0.20) / 0.30
        );
    }

    if (value < 0.80) {

        return mix(
            vec2(55.0, 320.0),
            vec2(230.0, 70.0),
            (value - 0.50) / 0.30
        );
    }

    return mix(
        vec2(230.0, 70.0),
        vec2(430.0, 70.0),
        (value - 0.80) / 0.20
    );
}

vec2 angularNormal(float value) {

    if (value < 0.20) {
        return vec2(0.0, -1.0);
    }

    if (value < 0.50) {
        return normalize(
            vec2(260.0, -175.0)
        );
    }

    if (value < 0.80) {
        return normalize(
            vec2(250.0, 175.0)
        );
    }

    return vec2(0.0, 1.0);
}

vec4 angularSegment(
    vec4 result,
    vec2 p,
    vec2 a,
    vec2 b,
    float startValue,
    float endValue,
    float value,
    vec3 accent
) {
    result = stroke(
        result,
        p,
        a,
        b,
        2.0,
        INACTIVE,
        0.70
    );

    float amount = clamp(
        (value - startValue) /
        (endValue - startValue),
        0.0,
        1.0
    );

    if (amount > 0.0) {

        result = stroke(
            result,
            p,
            a,
            mix(a, b, amount),
            4.0,
            accent,
            1.0
        );
    }

    return result;
}

vec4 drawAngular(
    vec2 p,
    float value,
    vec3 accent
) {
    vec4 result = vec4(0.0);

    result = angularSegment(
        result, p,
        vec2(430.0, 580.0),
        vec2(230.0, 580.0),
        0.0, 0.20,
        value, accent
    );

    result = angularSegment(
        result, p,
        vec2(230.0, 580.0),
        vec2(55.0, 320.0),
        0.20, 0.50,
        value, accent
    );

    result = angularSegment(
        result, p,
        vec2(55.0, 320.0),
        vec2(230.0, 70.0),
        0.50, 0.80,
        value, accent
    );

    result = angularSegment(
        result, p,
        vec2(230.0, 70.0),
        vec2(430.0, 70.0),
        0.80, 1.0,
        value, accent
    );

    for (int i = 0; i <= 32; i++) {

        float fraction =
            float(i) / 32.0;

        float majorTick =
            1.0 - step(
                0.5,
                mod(float(i), 4.0)
            );

        vec2 normal =
            angularNormal(fraction);

        vec2 origin =
            angularPosition(fraction)
            + normal * 12.0;

        result = gaugeTick(
            result,
            p,
            origin,
            normal,
            majorTick,
            step(fraction, value),
            accent
        );
    }

    vec2 marker =
        angularPosition(value);

    vec2 markerNormal =
        angularNormal(value);

    result = stroke(
        result,
        p,
        marker - markerNormal * 3.0,
        marker + markerNormal * 26.0,
        3.0,
        WHITE,
        0.98
    );

    return result;
}

/*
 * THEME 3
 * Classic Digital
 */

vec4 drawCircular(
    vec2 p,
    float value,
    vec3 accent
) {
    vec4 result = vec4(0.0);

    vec2 center =
        vec2(235.0, 320.0);

    vec2 delta = p - center;

    float radius = length(delta);

    if (radius > 216.0) {
        return result;
    }

    float face =
        1.0 - smoothstep(
            210.0, 212.0, radius
        );

    vec3 faceColor = mix(
        BACKGROUND * 0.65,
        BACKGROUND * 1.55,
        clamp(radius / 212.0, 0.0, 1.0)
    );

    result = paint(
        result,
        faceColor,
        face * 0.93
    );

    /*
     * Thin outer metallic bezel.
     */

    result = paint(
        result,
        SILVER,
        lineMask(
            abs(radius - 210.0),
            1.5
        ) * 0.42
    );

    float angle = 0.0;

    if (radius > 0.001) {

        angle = atan(
            delta.y,
            delta.x
        ) * 180.0 / PI;
    }

    float relativeAngle = mod(
        angle - 135.0 + 360.0,
        360.0
    );

    float arcVisible =
        step(relativeAngle, 270.0);

    float fillMask =
        step(
            relativeAngle,
            270.0 * value
        ) * step(0.001, value);

    result = premiumTrack(
        result,
        abs(radius - 195.0),
        arcVisible,
        fillMask,
        accent
    );

    /*
     * Graduated circular dial.
     */

    for (int i = 0; i <= 32; i++) {

        float fraction =
            float(i) / 32.0;

        float tickAngle =
            (135.0 + 270.0 * fraction)
            * PI / 180.0;

        vec2 direction = vec2(
            cos(tickAngle),
            sin(tickAngle)
        );

        float majorTick =
            1.0 - step(
                0.5,
                mod(float(i), 4.0)
            );

        vec2 origin =
            center + direction * 183.0;

        result = gaugeTick(
            result,
            p,
            origin,
            -direction,
            majorTick,
            step(fraction, value),
            accent
        );
    }

    /*
     * Secondary inner dial.
     */

    result = paint(
        result,
        SILVER,
        lineMask(
            abs(radius - 150.0),
            1.0
        ) * arcVisible * 0.12
    );

    /*
     * Digital needle.
     *
     * Center remains clear for
     * the large numeric readout.
     */

    float needleAngle =
        (135.0 + 270.0 * value)
        * PI / 180.0;

    vec2 needleDirection = vec2(
        cos(needleAngle),
        sin(needleAngle)
    );

    result = stroke(
        result,
        p,
        center + needleDirection * 122.0,
        center + needleDirection * 190.0,
        4.0,
        accent,
        1.0
    );

    result = stroke(
        result,
        p,
        center + needleDirection * 154.0,
        center + needleDirection * 190.0,
        1.5,
        WHITE,
        0.95
    );

    return result;
}

/*
 * THEME 4
 * Executive FullView
 */

vec4 drawVertical(
    vec2 p,
    float value,
    vec3 accent
) {
    vec4 result = vec4(0.0);

    float panel = roundedRect(
        p,
        vec2(66.0, 320.0),
        vec2(52.0, 478.0),
        12.0
    );

    result = paint(
        result,
        BACKGROUND,
        (1.0 - smoothstep(
            -1.0, 1.0, panel
        )) * 0.72
    );

    result = paint(
        result,
        SILVER,
        lineMask(abs(panel), 1.0)
        * 0.18
    );

    result = stroke(
        result,
        p,
        vec2(55.0, 100.0),
        vec2(55.0, 540.0),
        2.0,
        INACTIVE,
        0.65
    );

    if (value > 0.0) {

        result = stroke(
            result,
            p,
            vec2(55.0, 540.0),
            vec2(
                55.0,
                540.0 - 440.0 * value
            ),
            4.0,
            accent,
            1.0
        );
    }

    for (int i = 0; i <= 20; i++) {

        float fraction =
            float(i) / 20.0;

        float y =
            540.0 - 440.0 * fraction;

        float majorTick =
            1.0 - step(
                0.5,
                mod(float(i), 5.0)
            );

        result = gaugeTick(
            result,
            p,
            vec2(67.0, y),
            vec2(1.0, 0.0),
            majorTick,
            step(fraction, value),
            accent
        );
    }

    float markerY =
        540.0 - 440.0 * value;

    result = stroke(
        result,
        p,
        vec2(49.0, markerY),
        vec2(89.0, markerY),
        3.0,
        WHITE,
        0.98
    );

    return result;
}

/*
 * Theme selection.
 *
 * Keep the central navigation area
 * clear of custom gauge geometry.
 */

vec4 drawTheme(
    vec2 p,
    float value,
    vec3 accent
) {
    value = clamp(
        value, 0.0, 1.0
    );

    accent = clamp(
        accent, 0.0, 1.0
    );

    if (
        p.x < 0.0 ||
        p.x > 500.0 ||
        p.y < 0.0 ||
        p.y > 650.0
    ) {
        return vec4(0.0);
    }

    if (u_theme < 0.5) {

        return drawCurved(
            p, value, accent
        );
    }

    if (u_theme < 1.5) {

        return drawMinimal(
            p, value, accent
        );
    }

    if (u_theme < 2.5) {

        return drawAngular(
            p, value, accent
        );
    }

    if (u_theme < 3.5) {

        return drawCircular(
            p, value, accent
        );
    }

    return drawVertical(
        p, value, accent
    );
}

/*
 * Offline preview entry.
 *
 * Existing runtime interface retained.
 */

vec4 previewGauges(vec2 p) {

    float speedValue = clamp(
        u_speed / 160.0,
        0.0,
        1.0
    );

    float powerValue = clamp(
        u_power / 100.0,
        0.0,
        1.0
    );

    vec4 result = drawTheme(
        p,
        speedValue,
        u_accent
    );

    /*
     * Full right-side gauge is only
     * visible in Standard BC mode.
     */

    if (u_bcMode < 0.5) {

        vec2 rightPosition = vec2(
            1920.0 - p.x,
            p.y
        );

        vec4 right = drawTheme(
            rightPosition,
            powerValue,
            u_accent
        );

        result = composite(
            result,
            right
        );
    }

    /*
     * Convert premultiplied internal
     * colors to straight alpha.
     */

    if (result.a <= 0.0001) {
        return vec4(0.0);
    }

    return vec4(
        clamp(
            result.rgb / result.a,
            0.0,
            1.0
        ),
        result.a
    );
}

/*
 * Protected native entry.
 *
 * Vehicle output remains disabled.
 */

vec4 protectedGauges(vec2 p) {

    if (!VEHICLE_RENDERING_ENABLED) {
        return vec4(0.0);
    }

    return previewGauges(p);
}

void main() {

    vec2 resolution = max(
        u_resolution,
        vec2(1.0)
    );

    vec2 p = vec2(
        gl_FragCoord.x / resolution.x
            * 1920.0,

        (1.0 -
            gl_FragCoord.y / resolution.y)
            * 720.0
    );

    gl_FragColor = protectedGauges(p);
}
