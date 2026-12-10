#include "tcApp.h"

static void put(float* to, Vec3 v, float w) {
    to[0] = v.x; to[1] = v.y; to[2] = v.z; to[3] = w;
}

void tcApp::setup() {
    blobs.load(blobs_shader_desc);
}

void tcApp::update() {
    float time = getElapsedTime();
    Vec2 size = getWindowSize();
    float aspect = size.x / size.y;

    // the mouse slides a knife through the balls;
    // with no mouse on the window the knife stays clear of them
    Vec2 mouse = getMousePos() / size - Vec2(0.5f, 0.5f);
    bool away = abs(mouse.x) >= 0.5f || abs(mouse.y) >= 0.5f;
    Vec2 point(mouse.x * 4 * max(aspect, 1.0f), -mouse.y * 4 / min(aspect, 1.0f));
    float cut = away ? 3.0f : max((point.x + point.y) / sqrt(3.0f), -0.8f);

    // the balls wander, each at its own pace
    for (int i = 0; i < count; i++) {
        float t = time * (0.25f + i * 0.04f);
        Vec3 pos(sin(t + i * 1.7f), cos(t * 0.8f + i * 2.3f), sin(t * 0.6f + i) * 0.6f);
        put(params.balls[i], pos * 1.1f, 0.36f + i * 0.03f);
    }

    put(params.view, Vec3(aspect, time, cut), 0);
    put(params.ink, Vec3(ink.r, ink.g, ink.b), 1);
    put(params.accent, Vec3(accent.r, accent.g, accent.b), 1);
}

void tcApp::draw() {
    clear();    // transparent on the web, black elsewhere

    blobs.setParams(params);
    blobs.draw();
}
