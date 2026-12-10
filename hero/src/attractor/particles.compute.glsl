// Draws every particle as a tiny triangle of light.
@vs vs
struct InputParticle { vec4 state; vec4 seed; };
layout(binding=0) readonly buffer particle_input {
    InputParticle particles[];
};

// aspect, dot size, glow, scale
layout(binding=0) uniform view_params { vec4 view; };
layout(binding=1) uniform ink_color { vec4 ink; };
layout(binding=2) uniform accent_color { vec4 accent; };

out vec4 color;

void main() {
    vec4 state = particles[gl_InstanceIndex].state;
    vec2 corners[3] = vec2[](
        vec2(-1.0, -1.0), vec2(1.0, -1.0), vec2(0.0, 1.0));
    vec2 p = state.xy * view.w + corners[gl_VertexIndex] * view.y;
    gl_Position = vec4(p.x / view.x, p.y, 0.0, 1.0);

    // still: ink, moving: accent
    float speed = clamp(length(state.zw) * 0.8, 0.0, 1.0);
    // additive blending multiplies by alpha: the glow goes there
    color = vec4(mix(ink.rgb, accent.rgb, speed), view.z);
}
@end

@fs fs
in vec4 color;
layout(location=0) out vec4 frag_color;
void main() { frag_color = color; }
@end

@program draw_particles vs fs
