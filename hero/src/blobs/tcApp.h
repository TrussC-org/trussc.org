#pragma once

#include <TrussC.h>
#include "blobs.glsl.h"
using namespace std;
using namespace tc;

// Balls that melt into each other, drawn by one fragment shader.
// The mouse slices them open.
class tcApp : public App {
public:
    void setup() override;
    void update() override;
    void draw() override;

private:
    static constexpr int count = 8;     // same as in the shader

    FullscreenShader blobs;
    blob_params_t params = {};

    Color ink = Color::fromHex(0xebf2fa);       // surface
    Color accent = Color::fromHex(0xf7cb64);    // light
};
