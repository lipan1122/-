// esp_overlay.cpp — external layered-window ESP (GDI DIB + UpdateLayeredWindow, driver-first)
// build: cl /nologo /std:c++17 /O2 /EHsc /DUNICODE /D_UNICODE esp_overlay.cpp user32.lib gdi32.lib /Fe:esp_overlay.exe
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <fstream>
#include <sstream>
#include <string>
#include <vector>
#include "../common/rw.h"

using namespace genie;

struct Vec3 { float x, y, z; };
struct Offsets {
    std::wstring process = L"game.exe";
    std::wstring module = L"game.exe";
    uint64_t viewMatrix = 0;   // base + offset -> 16 floats
    uint64_t entityList = 0;   // base + offset -> uint64_t* array
    uint64_t entityPos = 0;    // entity + offset -> Vec3
    uint64_t entityTeam = 0;   // entity + offset -> int
    uint64_t entityHealth = 0; // entity + offset -> int
    uint64_t localPos = 0;     // base + offset -> Vec3
    uint64_t localTeam = 0;    // base + offset -> int
    int maxEntities = 64;
    int entityStride = 8;
    int width = 1920, height = 1080;
};

static Offsets g_off;
static Rw g_rw;
static DWORD g_pid = 0;
static uint64_t g_base = 0;
static HWND g_hwnd = NULL;
static int g_screenW = 0, g_screenH = 0;
static bool g_show = true;

static void LoadOffsets(const wchar_t* path) {
    std::ifstream f(path);
    std::string line;
    while (std::getline(f, line)) {
        auto hash = line.find('#'); if (hash != std::string::npos) line = line.substr(0, hash);
        auto eq = line.find('='); if (eq == std::string::npos) continue;
        std::string k = line.substr(0, eq), v = line.substr(eq + 1);
        auto trim = [](std::string s) { while (!s.empty() && isspace((unsigned char)s.front())) s.erase(s.begin()); while (!s.empty() && isspace((unsigned char)s.back())) s.pop_back(); return s; };
        k = trim(k); v = trim(v);
        auto W = [](const std::string& s) { return std::wstring(s.begin(), s.end()); };
        if (k == "process") g_off.process = W(v);
        else if (k == "module") g_off.module = W(v);
        else if (k == "view_matrix") g_off.viewMatrix = strtoull(v.c_str(), nullptr, 0);
        else if (k == "entity_list") g_off.entityList = strtoull(v.c_str(), nullptr, 0);
        else if (k == "entity_pos") g_off.entityPos = strtoull(v.c_str(), nullptr, 0);
        else if (k == "entity_team") g_off.entityTeam = strtoull(v.c_str(), nullptr, 0);
        else if (k == "entity_health") g_off.entityHealth = strtoull(v.c_str(), nullptr, 0);
        else if (k == "local_pos") g_off.localPos = strtoull(v.c_str(), nullptr, 0);
        else if (k == "local_team") g_off.localTeam = strtoull(v.c_str(), nullptr, 0);
        else if (k == "max_entities") g_off.maxEntities = atoi(v.c_str());
        else if (k == "entity_stride") g_off.entityStride = atoi(v.c_str());
        else if (k == "width") g_off.width = atoi(v.c_str());
        else if (k == "height") g_off.height = atoi(v.c_str());
    }
}

static bool W2S(const float m[16], const Vec3& p, float& sx, float& sy, int sw, int sh) {
    float w = m[3] * p.x + m[7] * p.y + m[11] * p.z + m[15];
    if (w < 0.1f) return false;
    float x = (m[0] * p.x + m[4] * p.y + m[8] * p.z + m[12]) / w;
    float y = (m[1] * p.x + m[5] * p.y + m[9] * p.z + m[13]) / w;
    sx = (x + 1.0f) * 0.5f * (float)sw;
    sy = (1.0f - y) * 0.5f * (float)sh;
    return true;
}

static void DrawLine(HDC dc, int x1, int y1, int x2, int y2, COLORREF color) {
    HPEN pen = CreatePen(PS_SOLID, 1, color);
    HGDIOBJ old = SelectObject(dc, pen);
    MoveToEx(dc, x1, y1, NULL); LineTo(dc, x2, y2);
    SelectObject(dc, old); DeleteObject(pen);
}

static void DrawEsp(HDC dc, int sw, int sh) {
    float view[16] = {};
    Vec3 local = {};
    if (!g_rw.Read(g_pid, g_base + g_off.viewMatrix, view, sizeof(view))) return;
    if (!g_rw.Read(g_pid, g_base + g_off.localPos, &local, sizeof(local))) return;
    int localTeam = 0; g_rw.Read(g_pid, g_base + g_off.localTeam, &localTeam, sizeof(localTeam));
    uint64_t listPtr = 0;
    if (!g_rw.ReadT(g_pid, g_base + g_off.entityList, listPtr) || !listPtr) return;
    for (int i = 0; i < g_off.maxEntities; ++i) {
        uint64_t ent = 0;
        if (!g_rw.ReadT(g_pid, listPtr + (uint64_t)i * g_off.entityStride, ent) || !ent) continue;
        int team = 0, hp = 0;
        Vec3 pos = {};
        if (!g_rw.ReadT(g_pid, ent + g_off.entityTeam, team)) continue;
        if (!g_rw.ReadT(g_pid, ent + g_off.entityHealth, hp)) continue;
        if (!g_rw.Read(g_pid, ent + g_off.entityPos, &pos, sizeof(pos))) continue;
        if (hp <= 0 || hp > 1000 || team == localTeam) continue;
        float sx, sy;
        if (!W2S(view, pos, sx, sy, sw, sh)) continue;
        if (sx < -200 || sx > sw + 200 || sy < -200 || sy > sh + 200) continue;
        float dist = sqrtf((pos.x - local.x) * (pos.x - local.x) + (pos.y - local.y) * (pos.y - local.y) + (pos.z - local.z) * (pos.z - local.z));
        float h = 900.0f / (dist > 1.0f ? dist : 1.0f);
        if (h > 320.0f) h = 320.0f;
        if (h < 8.0f) continue;
        float w = h * 0.45f;
        int left = (int)(sx - w / 2), top = (int)(sy - h);
        HPEN pen = CreatePen(PS_SOLID, 1, RGB(0, 255, 120));
        HGDIOBJ oldPen = SelectObject(dc, pen);
        HGDIOBJ oldBrush = SelectObject(dc, GetStockObject(NULL_BRUSH));
        Rectangle(dc, left, top, (int)(sx + w / 2), (int)sy);
        SelectObject(dc, oldBrush); SelectObject(dc, oldPen); DeleteObject(pen);
        // health bar
        int barH = (int)(h * (hp > 100 ? 100 : hp) / 100.0f);
        HBRUSH red = CreateSolidBrush(RGB(220, 40, 40));
        RECT r = { left - 5, top, left - 2, top + h };
        FillRect(dc, &r, red);
        HBRUSH green = CreateSolidBrush(RGB(40, 220, 80));
        RECT r2 = { left - 5, top + (h - barH), left - 2, top + h };
        FillRect(dc, &r2, green);
        DeleteObject(red); DeleteObject(green);
        // distance text
        wchar_t txt[64]; swprintf(txt, 64, L"%.0fm [%d]", dist, hp);
        SetBkMode(dc, TRANSPARENT); SetTextColor(dc, RGB(255, 255, 100));
        TextOutW(dc, left, top - 16, txt, (int)wcslen(txt));
    }
}

static LRESULT CALLBACK WndProc(HWND h, UINT m, WPARAM w, LPARAM l) {
    if (m == WM_DESTROY) { PostQuitMessage(0); return 0; }
    return DefWindowProcW(h, m, w, l);
}

int wmain(int argc, wchar_t** argv) {
    const wchar_t* ini = (argc > 1) ? argv[1] : L"offsets.ini";
    LoadOffsets(ini);
    g_pid = FindPidByName(g_off.process);
    if (!g_pid) { wprintf(L"[-] process not found: %ls\n", g_off.process.c_str()); return 2; }
    bool drv = g_rw.InitDriver();
    if (!drv) g_rw.InitRpm(g_pid);
    g_base = GetModuleBase(g_pid, g_off.module.empty() ? g_off.process : g_off.module);
    if (!g_base) { wprintf(L"[-] module base not found\n"); return 3; }
    wprintf(L"[*] pid=%lu base=0x%llx driver=%d\n", g_pid, (unsigned long long)g_base, (int)drv);

    g_screenW = GetSystemMetrics(SM_CXVIRTUALSCREEN);
    g_screenH = GetSystemMetrics(SM_CYVIRTUALSCREEN);
    WNDCLASSEXW wc = { sizeof(wc) };
    wc.lpfnWndProc = WndProc; wc.hInstance = GetModuleHandleW(NULL);
    wc.lpszClassName = L"GenieOverlayClass"; wc.hCursor = LoadCursor(NULL, IDC_ARROW);
    RegisterClassExW(&wc);
    g_hwnd = CreateWindowExW(WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE,
                             wc.lpszClassName, L"GenieOverlay", WS_POPUP | WS_VISIBLE,
                             GetSystemMetrics(SM_XVIRTUALSCREEN), GetSystemMetrics(SM_YVIRTUALSCREEN),
                             g_screenW, g_screenH, NULL, NULL, wc.hInstance, NULL);
    if (!g_hwnd) { wprintf(L"[-] CreateWindow failed: %lu\n", GetLastError()); return 4; }

    HDC screenDC = GetDC(NULL);
    HDC memDC = CreateCompatibleDC(screenDC);
    BITMAPINFO bmi = {};
    bmi.bmiHeader.biSize = sizeof(BITMAPINFOHEADER);
    bmi.bmiHeader.biWidth = g_screenW; bmi.bmiHeader.biHeight = -g_screenH;
    bmi.bmiHeader.biPlanes = 1; bmi.bmiHeader.biBitCount = 32; bmi.bmiHeader.biCompression = BI_RGB;
    void* bits = nullptr;
    HBITMAP hbm = CreateDIBSection(memDC, &bmi, DIB_RGB_COLORS, &bits, NULL, 0);
    HGDIOBJ oldBm = SelectObject(memDC, hbm);

    MSG msg;
    while (true) {
        while (PeekMessageW(&msg, NULL, 0, 0, PM_REMOVE)) {
            if (msg.message == WM_QUIT) goto done;
            TranslateMessage(&msg); DispatchMessageW(&msg);
        }
        if (GetAsyncKeyState(VK_END) & 0x8000) break;
        if (GetAsyncKeyState(VK_INSERT) & 0x0001) g_show = !g_show;

        memset(bits, 0, (size_t)g_screenW * g_screenH * 4);
        if (g_show) DrawEsp(memDC, g_screenW, g_screenH);
        // GDI 写入的 alpha 为 0；非零像素置 255
        uint32_t* px = (uint32_t*)bits;
        size_t n = (size_t)g_screenW * g_screenH;
        for (size_t i = 0; i < n; ++i) if (px[i] & 0x00FFFFFF) px[i] |= 0xFF000000;

        POINT ptZero = { 0, 0 }; SIZE sz = { g_screenW, g_screenH }; POINT ptSrc = { 0, 0 };
        BLENDFUNCTION blend = { AC_SRC_OVER, 0, 255, AC_SRC_ALPHA };
        UpdateLayeredWindow(g_hwnd, screenDC, &ptZero, &sz, memDC, &ptSrc, 0, &blend, ULW_ALPHA);
        Sleep(16);
    }
done:
    SelectObject(memDC, oldBm); DeleteObject(hbm); DeleteDC(memDC); ReleaseDC(NULL, screenDC);
    DestroyWindow(g_hwnd);
    return 0;
}
