struct View {
    dimensions: vec4f,
    camera: vec4f,
    fades: vec4f,
    newborn: vec4f,
    mature: vec4f,
    trail: vec4f,
    background: vec4f,
}

@group(0) @binding(0) var<uniform> view: View;
@group(0) @binding(1) var<storage, read> cells: array<i32>;

@vertex
fn vertex(@builtin(vertex_index) index: u32) -> @builtin(position) vec4f {
    let vertices = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
    return vec4f(vertices[index], 0, 1);
}

fn curve(t: f32, kind: f32) -> f32 {
    if (kind == 1) {
        return (1 - exp(-4 * t)) / (1 - exp(-4.0));
    }
    if (kind == 2) {
        return smoothstep(0, 1, t);
    }
    return t;
}

fn color_at(point: vec2f) -> vec3f {
    if (any(point < vec2f(0)) || any(point >= view.dimensions.xy)) {
        return view.background.rgb;
    }
    let cell = vec2u(point);
    let age = cells[cell.y * u32(view.dimensions.x) + cell.x];
    if (age > 0) {
        if (view.fades.x == 0) {
            return view.newborn.rgb;
        }
        let t = clamp(f32(age - 1) / view.fades.x, 0, 1);
        return mix(view.newborn.rgb, view.mature.rgb, curve(t, view.fades.z));
    }
    if (age < 0 && f32(-age) < view.fades.y) {
        let t = f32(-age) / view.fades.y;
        return mix(view.trail.rgb, view.background.rgb, curve(t, view.fades.w));
    }
    return view.background.rgb;
}

@fragment
fn fragment(@builtin(position) position: vec4f) -> @location(0) vec4f {
    let center = (position.xy - view.dimensions.zw * 0.5) / view.camera.z + view.camera.xy;
    if (view.camera.z >= 1) {
        return vec4f(color_at(center), 1);
    }
    // Sample across the pixel footprint when multiple cells share a pixel.
    let delta = 0.25 / view.camera.z;
    let sum = color_at(center + vec2f(-delta, -delta))
        + color_at(center + vec2f(delta, -delta))
        + color_at(center + vec2f(-delta, delta))
        + color_at(center + vec2f(delta, delta));
    return vec4f(sum * 0.25, 1);
}
