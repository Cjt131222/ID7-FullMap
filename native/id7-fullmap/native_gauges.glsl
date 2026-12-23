/*
 * ID7-FullMap v0.8.1
 * Premium Native Gauge Shader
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
    0.018, 0.028, 0.042
);

const vec3 INACTIVE = vec3(
    0.24, 0.31, 0.39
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
    float d,
    float width
) {
    return 1.0 - smoothstep(
        max(0.0, width * 0.5 - 1.0),
        width * 0.5 + 1.0,
        d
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

vec4 premiumStroke(
    vec4 result,
    float d,
    float visibleMask,
    float activeMask,
    vec3 accent
) {
    float glow =
        exp(-d * 0.20)
        * 0.18
        * activeMask
        * visibleMask;

    result = paint(
        result,
        accent,
        glow
    );

    result = paint(
        result,
        INACTIVE,
        strokeMask(d, 5.0)
        * visibleMask
    );

    result = paint(
        result,
        accent,
        strokeMask(d, 5.0)
        * activeMask
        * visibleMask
    );

    result = paint(
        result,
        mix(accent, vec3(1.0), 0.45),
        strokeMask(d, 1.5)
        * activeMask
        * visibleMask
    );

    return result;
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
        p.y,
        70.0,
        580.0
    );

    float t =
        (y - 325.0) / 255.0;

    float curveX =
        55.0 + 185.0 * t * t;

    float slope =
        370.0 * t / 255.0;

    float d =
        abs(p.x - curveX) /
        sqrt(1.0 + slope * slope);

    float visibleMask =
        smoothstep(70.0, 73.0, p.y)
        *
        (1.0 - smoothstep(
            577.0, 580.0, p.y
        ));

    float fillPosition =
        580.0 - 510.0 * value;

    float activeMask =
        smoothstep(
            fillPosition - 2.0,
            fillPosition + 2.0,
            p.y
        ) * step(0.001, value);

    return premiumStroke(
        result,
        d,
        visibleMask,
        activeMask,
        accent
    );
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
        )) * 0.94
    );

    result = paint(
        result,
        INACTIVE,
        strokeMask(abs(panel), 2.0)
        * 0.45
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

        float activeDistance =
            segmentDistance(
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
            strokeMask(
                activeDistance,
                4.0
            )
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

    float d =
        min(min(d1, d2), min(d3, d4));

    float fillPosition =
        580.0 - 510.0 * value;

    float activeMask =
        smoothstep(
            fillPosition - 2.0,
            fillPosition + 2.0,
            p.y
        ) * step(0.001, value);

    return premiumStroke(
        result,
        d,
        1.0,
        activeMask,
        accent
    );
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

    float face =
        1.0 - smoothstep(
            210.0, 212.0, radius
        );

    result = paint(
        result,
        BACKGROUND,
        face * 0.97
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

    float activeMask =
        step(
            relativeAngle,
            270.0 * value
        ) * step(0.001, value);

    result = premiumStroke(
        result,
        abs(radius - 195.0),
        arcVisible,
        activeMask,
        accent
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
        strokeMask(needle, 3.5)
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
        strokeMask(rail, 4.0)
    );

    if (value > 0.0) {

        float activeDistance =
            segmentDistance(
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
            strokeMask(
                activeDistance,
                5.0
            )
        );

        result = paint(
            result,
            mix(
                accent,
                vec3(1.0),
                0.4
            ),
            strokeMask(
                activeDistance,
                1.5
            )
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

    vec4 result = drawTheme(
        p,
        speedValue,
        u_accent
    );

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

    gl_FragColor = protectedGauges(p);
}
