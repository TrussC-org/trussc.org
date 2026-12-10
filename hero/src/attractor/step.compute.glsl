// Moves every particle one step.
@cs cs
layout(local_size_x=64) in;

struct Particle { vec4 state; vec4 seed; };
layout(binding=0) buffer particle_state { Particle particles[]; };

// dt, count
layout(binding=0) uniform step_params { vec4 params; };
// a, b, c, d
layout(binding=1) uniform shape_params { vec4 k; };

// one step of the Clifford attractor
vec2 attract(vec2 p) {
    return vec2(sin(k.x * p.y) + k.z * cos(k.x * p.x),
                sin(k.y * p.x) + k.w * cos(k.y * p.y));
}

void main() {
    uint i = gl_GlobalInvocationID.x;
    if (i >= uint(params.y)) return;

    // where the attractor sends this particle
    vec2 goal = particles[i].seed.xy;
    for (int n = 0; n < 6; n++) goal = attract(goal);

    // glide there
    vec2 pos = particles[i].state.xy;
    vec2 vel = (goal - pos) * 4.0;
    pos += vel * params.x;
    particles[i].state = vec4(pos, vel);
}
@end
@program step_particles cs
