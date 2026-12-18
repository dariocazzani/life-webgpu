struct Params {
    width: u32,
    height: u32,
    birth: u32,
    survive: u32,
    seed: u32,
    density: u32,
}

@group(0) @binding(0) var<uniform> params: Params;
@group(0) @binding(1) var<storage, read> current: array<i32>;
@group(0) @binding(2) var<storage, read_write> next: array<i32>;
var<workgroup> tile: array<i32, 324>;

@compute @workgroup_size(16, 16)
fn initialize(@builtin(global_invocation_id) cell: vec3u) {
    if (cell.x >= params.width || cell.y >= params.height) {
        return;
    }
    let index = cell.y * params.width + cell.x;
    var hash = index ^ params.seed;
    hash = (hash ^ (hash >> 16u)) * 0x7feb352du;
    hash = (hash ^ (hash >> 15u)) * 0x846ca68bu;
    hash ^= hash >> 16u;
    next[index] = select(0, 1, (hash >> 8u) < params.density);
}

fn wrap(value: i32, size: u32) -> u32 {
    // A partial workgroup can extend past the edge even after wrapping once.
    return u32((value % i32(size) + i32(size)) % i32(size));
}

@compute @workgroup_size(16, 16)
fn evolve(
    @builtin(global_invocation_id) cell: vec3u,
    @builtin(workgroup_id) group: vec3u,
    @builtin(local_invocation_id) local: vec3u,
    @builtin(local_invocation_index) lane: u32,
) {
    let origin = vec2i(group.xy * 16u) - vec2i(1);
    for (var slot = lane; slot < 324u; slot += 256u) {
        let x = wrap(origin.x + i32(slot % 18u), params.width);
        let y = wrap(origin.y + i32(slot / 18u), params.height);
        tile[slot] = current[y * params.width + x];
    }
    workgroupBarrier();

    if (cell.x >= params.width || cell.y >= params.height) {
        return;
    }
    let center = (local.y + 1u) * 18u + local.x + 1u;
    var neighbors = 0u;
    for (var y = -1; y <= 1; y++) {
        for (var x = -1; x <= 1; x++) {
            if (x != 0 || y != 0) {
                neighbors += u32(tile[u32(i32(center) + y * 18 + x)] > 0);
            }
        }
    }

    // Positive is time alive, negative is time since death, zero is untouched.
    let age = tile[center];
    let mask = select(params.birth, params.survive, age > 0);
    var updated = 0;
    if (((mask >> neighbors) & 1u) != 0u) {
        updated = min(max(age, 0) + 1, 65536);
    } else if (age > 0) {
        updated = -1;
    } else if (age < 0) {
        updated = max(age - 1, -65535);
    }
    next[cell.y * params.width + cell.x] = updated;
}
