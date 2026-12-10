// Ray marching: for every pixel, walk a ray into the scene
// until it touches the melted-together balls.
@vs vs
in vec2 position;
in vec2 texcoord0;
out vec2 uv;

void main() {
    gl_Position = vec4(position, 0.0, 1.0);
    uv = texcoord0;
}
@end

@fs fs
layout(binding=0) uniform blob_params {
    vec4 view;          // aspect, time, knife position
    vec4 ink;
    vec4 accent;
    vec4 balls[8];      // position, radius
};

in vec2 uv;
out vec4 frag_color;

// the smaller of two distances, with the corner rounded off
float melt(float a, float b, float k) {
    float h = max(k - abs(a - b), 0.0) / k;
    return min(a, b) - h * h * k * 0.25;
}

// distance from p to the nearest surface
float scene(vec3 p) {
    float d = 100.0;
    for (int i = 0; i < 8; i++) {
        d = melt(d, length(p - balls[i].xyz) - balls[i].w, 0.7);
    }
    return d;
}

// the knife: a flat cut facing the viewer's upper right
const vec3 knife = vec3(0.577, 0.577, 0.577);

// the balls with everything past the knife taken away
float cutScene(vec3 p) {
    return max(scene(p), dot(p, knife) - view.z);
}

// rings of colour under the skin
vec3 flesh(float depth) {
    if (depth < 0.05) return vec3(0.03, 0.07, 0.14);    // skin
    vec3 pink = vec3(1.0, 0.25, 0.6);
    vec3 yellow = vec3(1.0, 0.85, 0.2);
    vec3 lime = vec3(0.65, 1.0, 0.2);
    float ring = mod(floor(depth / 0.07), 3.0);
    return ring < 1.0 ? pink : ring < 2.0 ? yellow : lime;
}

vec3 normalAt(vec3 p) {
    vec2 e = vec2(0.005, -0.005);
    return normalize(e.xyy * scene(p + e.xyy) + e.yyx * scene(p + e.yyx) +
                     e.yxy * scene(p + e.yxy) + e.xxx * scene(p + e.xxx));
}

void main() {
    vec2 q = (uv - 0.5) * vec2(2.0 * view.x, -2.0);
    vec3 eye = vec3(0.0, 0.0, 4.0);
    vec3 ray = normalize(vec3(q, -2.0 * min(view.x, 1.0)));

    // walk along the ray
    float far = 0.0, nearest = 100.0;
    for (int i = 0; i < 64; i++) {
        float d = cutScene(eye + ray * far);
        nearest = min(nearest, d / far);
        if (d < 0.00005 || far > 8.0) break;
        far += d;
    }
    // soft edge: how close the ray came, in pixels
    float alpha = clamp(1.0 - nearest * 600.0, 0.0, 1.0);
    if (alpha == 0.0) { frag_color = vec4(0.0); return; }

    vec3 p = eye + ray * far;

    // still inside the balls: this is the cut face
    float depth = -scene(p);
    if (depth > 0.002) {
        frag_color = vec4(flesh(depth) * alpha, alpha);
        return;
    }

    vec3 n = normalAt(p);
    vec3 back = reflect(ray, n);    // what the surface mirrors

    // a dark room with two lamps: a wide one above, a warm one at the side
    float above = smoothstep(0.35, 0.9, back.y);
    float side = smoothstep(0.75, 0.95, dot(back, normalize(vec3(-0.8, -0.1, 0.5))));
    float rim = pow(1.0 - max(dot(n, -ray), 0.0), 4.0);

    vec3 color = ink.rgb * vec3(0.03, 0.07, 0.14);
    color += ink.rgb * (above * 0.8 + rim * 0.5);
    color += accent.rgb * side;
    frag_color = vec4(min(color, 1.0) * alpha, alpha);    // premultiplied
}
@end

@program blobs vs fs
