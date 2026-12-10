#pragma once

#include <TrussC.h>
using namespace std;
using namespace tc;

// One piece of a pendulum: a mesh and a material. It follows its parent.
class Part : public Node {
public:
    static inline bool castingShadow = false;

    Mesh shape;
    Material material;

    void draw() override;
};

// Double pendulums on stands, with light and shadow.
class tcApp : public App {
public:
    void setup() override;
    void update() override;
    void draw() override;
    void drawChildren() override {}     // drawn by hand, in the camera

private:
    static constexpr float length = 100;    // of one arm

    struct Pendulum {
        shared_ptr<Part> stand, upper, lower;   // parent to child
        Vec4 swing;                             // two angles, two speeds
    };
    vector<Pendulum> pendulums;

    void addPendulum(Vec3 pos, float turn, Mesh shape, Material material);
    void drawScene(bool shadow);

    EasyCam cam;
    Light sun, fill;
    Mesh floor;
    Material stone;
};
