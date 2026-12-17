// aimbot.cpp — external smooth aimbot (driver-first, FOV/smooth/bone pos from offsets.ini)
// build: cl /nologo /std:c++17 /O2 /EHsc /DUNICODE /D_UNICODE aimbot.cpp user32.lib /Fe:aimbot.exe
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <string>
#include "../common/rw.h"

using namespace genie;
struct Vec3 { float x, y, z; };

struct AimOffsets {
    std::wstring process = L"game.exe";
    std::wstring module = L"game.exe";
    uint64_t viewMatrix = 0;
    uint64_t entityList = 0;
    uint64_t entityPos = 0;
    uint64_t entityTeam = 0;
    uint64_t entityHealth = 0;
    uint64_t localPos = 0;
    uint64_t localTeam = 0;
    int maxEntities = 64;
    int entityStride = 8;
    int width = 1920, height = 1080;
    float fovPixels = 120.0f;
    float smooth = 4.0f;
    int aimKey = VK_RBUTTON;
    int jitterPixels = 0;
};
static AimOffsets g;
static Rw g_rw;

static void LoadIni(const wchar_t* path) {
    std::ifstream f(path); std::string line;
    while (std::getline(f, line)) {
        auto h = line.find('#'); if (h != std::string::npos) line = line.substr(0, h);
        auto eq = line.find('='); if (eq == std::string::npos) continue;
        std::string k = line.substr(0, eq), v = line.substr(eq + 1);
        auto trim = [](std::string s) { while (!s.empty() && isspace((unsigned char)s.front())) s.erase(s.begin()); while (!s.empty() && isspace((unsigned char)s.back())) s.pop_back(); return s; };
        k = trim(k); v = trim(v);
        auto W = [](const std::string& s) { return std::wstring(s.begin(), s.end()); };
        if (k == "process") g.process = W(v);
        else if (k == "module") g.module = W(v);
        else if (k == "view_matrix") g.viewMatrix = strtoull(v.c_str(), nullptr, 0);
        else if (k == "entity_list") g.entityList = strtoull(v.c_str(), nullptr, 0);
        else if (k == "entity_pos") g.entityPos = strtoull(v.c_str(), nullptr, 0);
        else if (k == "entity_team") g.entityTeam = strtoull(v.c_str(), nullptr, 0);
        else if (k == "entity_health") g.entityHealth = strtoull(v.c_str(), nullptr, 0);
        else if (k == "local_pos") g.localPos = strtoull(v.c_str(), nullptr, 0);
        else if (k == "local_team") g.localTeam = strtoull(v.c_str(), nullptr, 0);
        else if (k == "max_entities") g.maxEntities = atoi(v.c_str());
        else if (k == "entity_stride") g.entityStride = atoi(v.c_str());
        else if (k == "width") g.width = atoi(v.c_str());
        else if (k == "height") g.height = atoi(v.c_str());
        else if (k == "fov_pixels") g.fovPixels = (float)atof(v.c_str());
        else if (k == "smooth") g.smooth = (float)atof(v.c_str());
        else if (k == "aim_key") g.aimKey = atoi(v.c_str());
        else if (k == "jitter_pixels") g.jitterPixels = atoi(v.c_str());
    }
}

static bool W2S(const float m[16], const Vec3& p, float& sx, float& sy) {
    float w = m[3] * p.x + m[7] * p.y + m[11] * p.z + m[15];
    if (w < 0.1f) return false;
    float x = (m[0] * p.x + m[4] * p.y + m[8] * p.z + m[12]) / w;
    float y = (m[1] * p.x + m[5] * p.y + m[9] * p.z + m[13]) / w;
    sx = (x + 1.0f) * 0.5f * (float)g.width;
    sy = (1.0f - y) * 0.5f * (float)g.height;
    return true;
}

int wmain(int argc, wchar_t** argv) {
    LoadIni(argc > 1 ? argv[1] : L"offsets.ini");
    DWORD pid = FindPidByName(g.process);
    if (!pid) { wprintf(L"[-] process not found\n"); return 2; }
    bool drv = g_rw.InitDriver();
    if (!drv) g_rw.InitRpm(pid);
    uint64_t base = GetModuleBase(pid, g.module.empty() ? g.process : g.module);
    if (!base) { wprintf(L"[-] module base not found\n"); return 3; }
    wprintf(L"[*] aimbot pid=%lu base=0x%llx driver=%d fov=%.0f smooth=%.1f key=%d\n", pid, (unsigned long long)base, (int)drv, g.fovPixels, g.smooth, g.aimKey);

    while (true) {
        if (GetAsyncKeyState(VK_END) & 0x8000) break;
        if (!(GetAsyncKeyState(g.aimKey) & 0x8000)) { Sleep(1); continue; }
        float view[16] = {};
        Vec3 local = {};
        int localTeam = 0;
        if (!g_rw.Read(pid, base + g.viewMatrix, view, sizeof(view))) { Sleep(2); continue; }
        if (!g_rw.Read(pid, base + g.localPos, &local, sizeof(local))) { Sleep(2); continue; }
        g_rw.Read(pid, base + g.localTeam, &localTeam, sizeof(localTeam));
        uint64_t listPtr = 0;
        if (!g_rw.ReadT(pid, base + g.entityList, listPtr) || !listPtr) { Sleep(2); continue; }

        float cx = g.width * 0.5f, cy = g.height * 0.5f;
        float bestDist = g.fovPixels + 1.0f, bestX = 0, bestY = 0;
        for (int i = 0; i < g.maxEntities; ++i) {
            uint64_t ent = 0;
            if (!g_rw.ReadT(pid, listPtr + (uint64_t)i * g.entityStride, ent) || !ent) continue;
            int team = 0, hp = 0; Vec3 pos = {};
            if (!g_rw.ReadT(pid, ent + g.entityTeam, team) || team == localTeam) continue;
            if (!g_rw.ReadT(pid, ent + g.entityHealth, hp) || hp <= 0 || hp > 1000) continue;
            if (!g_rw.Read(pid, ent + g.entityPos, &pos, sizeof(pos))) continue;
            float sx, sy;
            if (!W2S(view, pos, sx, sy)) continue;
            float d = sqrtf((sx - cx) * (sx - cx) + (sy - cy) * (sy - cy));
            if (d < bestDist) { bestDist = d; bestX = sx; bestY = sy; }
        }
        if (bestDist <= g.fovPixels) {
            float dx = (bestX - cx) / (g.smooth > 0.1f ? g.smooth : 1.0f);
            float dy = (bestY - cy) / (g.smooth > 0.1f ? g.smooth : 1.0f);
            if (g.jitterPixels > 0) {
                dx += (float)((rand() % (2 * g.jitterPixels + 1)) - g.jitterPixels) * 0.5f;
                dy += (float)((rand() % (2 * g.jitterPixels + 1)) - g.jitterPixels) * 0.5f;
            }
            INPUT in = {};
            in.type = INPUT_MOUSE;
            in.mi.dx = (LONG)dx; in.mi.dy = (LONG)dy;
            in.mi.dwFlags = MOUSEEVENTF_MOVE;
            SendInput(1, &in, sizeof(INPUT));
        }
        Sleep(1);
    }
    return 0;
}
