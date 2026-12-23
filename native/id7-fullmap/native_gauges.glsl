/*
 * ID7-FullMap v0.7.1
 * Native Gauge Shader Foundation
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Offline development only.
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

const vec3 BACKGROUND = vec3(
    0.027, 0.043, 0.067
);

const vec3 INACTIVE = vec3(
    0.224, 0.286, 0.353
);

const float PI = 3.14159265359;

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

float strokeMask(
    float distanceValue,
    float width
) {
    return 1.0 - smoothstep(
        width * 0.5 - 1.0,
        width * 0.5 + 1.0,
        distanceValue
    );
}

float roundedRect(
    vec2 p,
    vec2 center,
    vec2 size,
    float radius
) {
    vec2 q = abs(p - center)
        - size * 0.5
        + vec2(radius);

    return length(max(q, 0.0))
        + min(max(q.x, q.y), 0.0)
        - radius;
}

vec4 paint(
    vec4 base,
    vec3 color,
    float alpha
) {
    alpha = clamp(alpha, 0.0, 1.0);

    float outAlpha =
        alpha + base.a * (1.0 - alpha);

    vec3 outColor = (
        color * alpha +
        base.rgb * base.a * (1.0 - alpha)
    ) / max(outAlpha, 0.0001);

    return vec4(outColor, outAlpha);
}

vec2 mirrorGauge(
    vec2 p,
    bool rightSide
) {
    if (rightSide) {
        p.x = 1920.0 - p.x;
    }

    return p;
}

vec4 drawCurved(
    vec2 p,
    float value,
    vec3 accent
) {
    vec4 result = vec4(0.0);

    float y = clamp(
        (p.y - 70.0) / 510.0,
        0.0,
        1.0
    );

    float curveX =
        55.0 +
        375.0 * pow(abs(y * 2.0 - 1.0), 2.0);

    float distanceValue =
        abs(p.x - curveX);

    float visibleRange =
        step(70.0, p.y) *
        step(p.y, 580.0);

    float outline =
        strokeMask(distanceValue, 8.0)
        * visibleRange;

    result = paint(
        result,
        INACTIVE,
        outline
    );

    float activeMask =
        step(1.0 - value, y);

    result = paint(
        result,
        accent,
        outline * activeMask
    );

    float glow =
        exp(-distanceValue * 0.12)
        * activeMask
        * visibleRange
        * 0.22;

    result = paint(
        result,
        accent,
        glow
    );

    return result;
}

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

    result = paint(
        result,
        BACKGROUND,
        (1.0 - smoothstep(
            -1.0, 1.0, panel
        )) * 0.92
    );

    float rail = segmentDistance(
        p,
        vec2(85.0, 407.0),
        vec2(385.0, 407.0)
    );

    result = paint(
        result,
        INACTIVE,
        strokeMask(rail, 4.0)
    );

    if (value > 0.0) {

        float activeDistance = segmentDistance(
            p,
            vec2(85.0, 407.0),
            vec2(
                85.0 + 300.0 * value,
                407.0
            )
        );

        result = paint(
            result,
            accent,
            strokeMask(activeDistance, 4.0)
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

    float d1 = segmentDistance(
        p,
        vec2(430.0, 70.0),
        vec2(230.0, 70.0)
    );

    float d2 = segmentDistance(
        p,
        vec2(230.0, 70.0),
        vec2(55.0, 320.0)
    );

    float d3 = segmentDistance(
        p,
        vec2(55.0, 320.0),
        vec2(230.0, 580.0)
    );

    float d4 = segmentDistance(
        p,
        vec2(230.0, 580.0),
        vec2(430.0, 580.0)
    );

    float distanceValue =
        min(min(d1, d2), min(d3, d4));

    float outline =
        strokeMask(distanceValue, 8.0);

    result = paint(
        result,
        INACTIVE,
        outline
    );

    float activeMask = step(
        580.0 - 510.0 * value,
        p.y
    );

    result = paint(
        result,
        accent,
        outline * activeMask
    );

    return result;
}

vec4 drawCircular(
    vec2 p,
    float value,
    vec3 accent
) {
    vec4 result = vec4(0.0);

    vec2 center = vec2(235.0, 320.0);
    vec2 delta = p - center;

    float radius = length(delta);

    float face = 1.0 - smoothstep(
        210.0,
        212.0,
        radius
    );

    result = paint(
        result,
        BACKGROUND,
        face
    );

    float angle = atan(
        delta.y,
        delta.x
    ) * 180.0 / PI;

    float relativeAngle = mod(
        angle - 135.0 + 360.0,
        360.0
    );

    float arcVisible =
        step(relativeAngle, 270.0);

    float arcMask = strokeMask(
        abs(radius - 195.0),
        7.0
    ) * arcVisible;

    result = paint(
        result,
        INACTIVE,
        arcMask
    );

    float activeMask = step(
        relativeAngle,
        270.0 * value
    );

    result = paint(
        result,
        accent,
        arcMask * activeMask
    );

    float needleAngle =
        (135.0 + 270.0 * value)
        * PI / 180.0;

    vec2 direction = vec2(
        cos(needleAngle),
        sin(needleAngle)
    );

    float needle = segmentDistance(
        p,
        center + direction * 120.0,
        center + direction * 185.0
    );

    result = paint(
        result,
        accent,
        strokeMask(needle, 5.0)
    );

    return result;
}

vec4 drawVertical(
    vec2 p,
    float value,
    vec3 accent
) {
    vec4 result = vec4(0.0);

    float rail = segmentDistance(
        p,
        vec2(55.0, 100.0),
        vec2(55.0, 540.0)
    );

    result = paint(
        result,
        INACTIVE,
        strokeMask(rail, 6.0)
    );

    if (value > 0.0) {

        float activeDistance = segmentDistance(
            p,
            vec2(55.0, 540.0),
            vec2(
                55.0,
                540.0 - 440.0 * value
            )
        );

        result = paint(
            result,
            accent,
            strokeMask(activeDistance, 9.0)
        );
    }

    return result;
}

vec4 drawTheme(
    vec2 p,
    float value,
    vec3 accent
) {
    value = clamp(value, 0.0, 1.0);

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

    vec4 left = drawTheme(
        p,
        speedValue,
        u_accent
    );

    vec4 result = left;

    if (u_bcMode < 0.5) {

        vec4 right = drawTheme(
            mirrorGauge(p, true),
            powerValue,
            u_accent
        );

        result = paint(
            result,
            right.rgb,
            right.a
        );
    }

    return result;
}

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

    /*
     * Native output remains transparent.
     * Offline tests may exercise previewGauges.
     */

    gl_FragColor = protectedGauges(p);
}
