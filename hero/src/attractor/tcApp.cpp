#include "tcApp.h"
#include "step.compute.glsl.h"
#include "particles.compute.glsl.h"

void tcApp::setup() {
    vector<Particle> initial(count);
    for (auto& p : initial) {
        p.seed = Vec4(random(-2, 2), random(-2, 2), 0, 0);
        p.state = p.seed;
    }
    particles.allocate(initial.size() * sizeof(Particle), initial.data());

    step.load(step_particles_shader_desc);
    step.setStorageBuffer(VIEW_particle_state, particles);

    points.load(draw_particles_shader_desc);
    points.setStorageBuffer(VIEW_particle_input, particles);
}

void tcApp::update() {
    float time = getElapsedTime();
    float dt = getDeltaTime();
    Vec2 mouse = getMousePos() / getWindowSize();

    // the four numbers of a Clifford attractor:
    // two drift with time, and the mouse bends them
    float a = -2.0f + sin(time * 0.33f) * 0.15f + (mouse.x - 0.5f) * 0.5f;
    float b = 2.0f + cos(time * 0.39f) * 0.15f + (mouse.y - 0.5f) * 0.5f;
    Vec4 shape(a, b, 1.0f, 0.7f);

    float stepTime = min(dt, 1 / 30.0f);
    step.setUniform(UB_step_params, Vec4(stepTime, count, 0, 0));
    step.setUniform(UB_shape_params, shape);
    step.dispatch(count / 64);
}

void tcApp::draw() {
    clear();    // transparent on the web, black elsewhere

    float aspect = (float)getWindowWidth() / getWindowHeight();
    float dotSize = 1.2f * 2 / getWindowWidth();
    float glow = 0.12f;
    float scale = 0.38f * min(1.0f, aspect);    // leaves a margin

    setBlendMode(BlendMode::Add);   // where particles overlap, it glows
    points.setUniform(UB_view_params, Vec4(aspect, dotSize, glow, scale));
    points.setUniform(UB_ink_color, ink);
    points.setUniform(UB_accent_color, accent);
    points.drawVertices(3, count);
}
