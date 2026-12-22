
/* SPDX-License-Identifier: MPL-2.0
 * ID7-FullMap
 * Adaptive contour mask v0.3.1-dev
 * Offline prototype only.
 */

#ifdef GL_ES
precision highp float;
#endif

const vec2 CLUSTER_SIZE = vec2(1920.0, 720.0);

const bool VEHICLE_RENDERING_ENABLED = false;
const bool FACTORY_GAUGES_VERIFIED = false;

const float FEATHER = 52.0;

float previewMask(vec2 uv)
{
    vec2 p = uv * CLUSTER_SIZE;

    float dx = abs(p.x - 960.0);
    float dy = abs(p.y - 360.0);

    float normalizedY = dy / 360.0;

    float halfWidth = 740.0 -
        180.0 * normalizedY * normalizedY;

    float side = 1.0 - smoothstep(
        halfWidth - FEATHER,
        halfWidth,
        dx
    );

    float top = smoothstep(
        90.0, 142.0, p.y
    );

    float bottom = 1.0 - smoothstep(
        554.0, 606.0, p.y
    );

    return side * top * bottom;
}

float fullmapMask(vec2 uv)
{
    if (!VEHICLE_RENDERING_ENABLED)
        return 0.0;

    if (!FACTORY_GAUGES_VERIFIED)
        return 0.0;

    return previewMask(uv);
}
