#pragma once

#include <TrussC.h>
using namespace std;
using namespace tc;

// 131,072 particles on the GPU, drawing a strange attractor.
class tcApp : public App {
public:
    void setup() override;
    void update() override;
    void draw() override;

private:
    static constexpr int count = 131072;

    struct Particle {
        Vec4 state;     // position, velocity
        Vec4 seed;      // where it starts from
    };

    StorageBuffer particles;
    ComputeShader step;         // moves them
    Shader points;              // draws them

    Color ink = Color::fromHex(0xebf2fa);       // still
    Color accent = Color::fromHex(0xf7cb64);    // moving
};
