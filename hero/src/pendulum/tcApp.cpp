#include "tcApp.h"

void Part::draw() {
    if (castingShadow) {
        shadowDraw(shape);
    } else {
        setMaterial(material);
        shape.draw();
    }
}

// satin metal
Material metal(int hex) {
    Material m;
    m.setBaseColor(Color::fromHex(hex));
    m.setMetallic(0.2f).setRoughness(0.25f);
    return m;
}

// a round bar between two points
Mesh bar(Vec2 from, Vec2 to) {
    Vec2 d = to - from, middle = (from + to) / 2;
    Mesh mesh = createCylinder(4, d.length());
    mesh.rotateZ(atan2(d.y, d.x) - TAU / 4);
    mesh.translate(middle.x, middle.y, 0);
    mesh.append(createSphere(4).translate(to.x, to.y, 0));
    return mesh;
}

void tcApp::setup() {
    float L = length;

    // the lower arm of each pendulum has its own shape
    Vec2 top(0, 0), end(0, -L), side(L / 2, -L / 2);
    Mesh weight = bar(top, end);
    weight.append(createSphere(15, 32).translate(0, -L, 0));
    Mesh bend = bar(top, side).append(bar(side, end));

    float R = L * 0.75f;
    Mesh ring = createTorus(R, 4, 16, 64);
    ring.rotateX(TAU / 4).translate(0, -R, 0);

    // a square, held a quarter of the way along one edge
    float S = L * 1.06f;
    Vec2 a(-S / 4, 0), b(S * 3 / 4, 0), c(S * 3 / 4, -S), d(-S / 4, -S);
    Mesh frame = bar(a, b).append(bar(b, c));
    frame.append(bar(c, d)).append(bar(d, a));
    frame.rotateZ(-atan(0.5f));     // its centre hangs under the grip

    int gold = 0xf2b632, copper = 0xe0825a, silver = 0xe6ecf2;
    addPendulum(Vec3(-230, 250, 20), 0.03f * TAU, weight, metal(gold));
    addPendulum(Vec3(10, 310, -220), -0.04f * TAU, ring, metal(copper));
    addPendulum(Vec3(230, 280, 110), 0.02f * TAU, frame, metal(silver));
    addPendulum(Vec3(-20, 240, 300), -0.03f * TAU, bend, metal(gold));

    floor = createBox(3000, 10, 3000).translate(0, -5, 0);
    stone = Material::plastic(Color::fromHex(0x030a14), 0.9f);

    sun.setDirectional(0.4f, -1, -0.5f);
    sun.setIntensity(2.5f);
    sun.enableShadow(2048);
    sun.setShadowArea(Vec3(0, 200, 0), 800);
    sun.setShadowSoftness(2);
    fill.setDirectional(-0.6f, -0.3f, 0.7f);
    fill.setDiffuse(0.56f, 0.83f, 1);
    fill.setIntensity(0.8f);

    cam.setTarget(0, 170, 0);
    cam.setDistance(1100);
}

// The equations of motion of a double pendulum (equal arms and weights).
Vec4 rate(Vec4 s, float L) {
    float a = s.x, b = s.y, va = s.z, vb = s.w;
    float g = 900, d = a - b;
    float k = L * (3 - cos(2 * d));
    float accA = (-3 * g * sin(a) - g * sin(a - 2 * b)
                  - 2 * sin(d) * L * (vb * vb + va * va * cos(d))) / k;
    float accB = 2 * sin(d) * (2 * va * va * L + 2 * g * cos(a)
                               + vb * vb * L * cos(d)) / k;
    return Vec4(va, vb, accA, accB);
}

void tcApp::update() {
    float dt = min((float)getDeltaTime(), 1 / 30.0f) / 8;

    for (auto& p : pendulums) {
        for (int i = 0; i < 8; i++) {
            Vec4 half = p.swing + rate(p.swing, length) * (dt / 2);
            p.swing += rate(half, length) * dt;
        }
        p.upper->setRot(p.swing.x);
        p.lower->setRot(p.swing.y - p.swing.x);     // relative to parent
    }

    // the mouse looks around
    Vec2 mouse = getMousePos() / getWindowSize();
    cam.setAzimuth((mouse.x - 0.2f) * 0.25f * TAU);
    cam.setElevation((0.04f + mouse.y * 0.1f) * TAU);
}

void tcApp::draw() {
    clear();    // transparent

    cam.begin();
    clearLights();
    addLight(sun);
    addLight(fill);
    setCameraPosition(cam.getPosition());

    beginShadowPass(sun);
    drawScene(true);
    endShadowPass();

    drawScene(false);
    clearMaterial();
    cam.end();
}

void tcApp::drawScene(bool shadow) {
    Part::castingShadow = shadow;
    if (!shadow) {
        setMaterial(stone);
        floor.draw();
    }
    Node::drawChildren();   // the pendulums
}

void tcApp::addPendulum(Vec3 pos, float turn, Mesh shape,
                        Material material) {
    Pendulum p;
    p.stand = make_shared<Part>();
    p.upper = make_shared<Part>();
    p.lower = make_shared<Part>();
    addChild(p.stand);
    p.stand->addChild(p.upper);
    p.upper->addChild(p.lower);

    // a post up from the floor, with an axle sticking out at the top
    p.stand->shape = createCylinder(4, pos.y).translate(0, -pos.y / 2, 0);
    Mesh axle = createCylinder(4, 34).rotateX(TAU / 4).translate(0, 0, 13);
    p.stand->shape.append(axle);
    p.stand->material = metal(0x8fa3bd);
    p.stand->setPos(pos);
    p.stand->setEuler(0, turn, 0);

    p.upper->shape = bar(Vec2(0, 0), Vec2(0, -length));
    p.upper->material = metal(0xe6ecf2);
    p.upper->setPos(0, 0, 16);

    p.lower->shape = shape;
    p.lower->material = material;
    p.lower->setPos(0, -length, 12);

    // start from a random pose
    float a = random(0.2f, 0.45f) * TAU, b = random(0.2f, 0.45f) * TAU;
    p.swing = Vec4(a, b, 0, 0);
    pendulums.push_back(p);
}
