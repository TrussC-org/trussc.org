#include "tcApp.h"

int main() {
    tc::WindowSettings settings;
    settings.setSize(960, 600);
    if constexpr (tc::Platform::isWeb()) settings.setTransparent(true);

    return TC_RUN_APP(tcApp, settings);
}
