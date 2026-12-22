
/* SPDX-License-Identifier: MPL-2.0
 * ID7-FullMap
 * Experimental contour mask v0.1.0
 * Offline prototype only.
 */

#ifdef GL_ES
precision highp float;
#endif

// Reference cluster resolution.
const vec2 CLUSTER_SIZE = vec2(1920.0, 720.0);

// Keep vehicle rendering disabled until verified.
const bool VEHICLE_RENDERING_ENABLED = false;

// Experimental feathering width.
const float FEATHER = 24.0;

// Calculate a smooth rectangular mask.
float rectMask(vec2 p, vec2 lo, vec2 hi)
{
    vec2 a = smoothstep(lo, lo + vec2(FEATHER), p);
    vec2 b = 1.0 - smoothstep(
        hi - vec2(FEATHER), hi, p
    );

    return a.x * a.y * b.x * b.y;
}

// Experimental map visibility.
float previewMask(vec2 uv)
{
    vec2 p = uv * CLUSTER_SIZE;

    return rectMask(
        p,
        vec2(460.0, 80.0),
        vec2(1460.0, 640.0)
    );
}

// Fail closed until vehicle compatibility is verified.
float fullmapMask(vec2 uv)
{
    if (!VEHICLE_RENDERING_ENABLED)
        return 0.0;

    return previewMask(uv);
}
