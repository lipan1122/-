#pragma once
// common/rw.h — GenieRW client helpers (driver-first, optional RPM fallback)
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <tlhelp32.h>
#include <stdint.h>
#include <string>
#include <vector>
#include "../ioctl.h"

namespace genie {

inline HANDLE OpenDriver() {
    return CreateFileW(GENIE_USER_DEVICE, GENERIC_READ | GENERIC_WRITE,
                       FILE_SHARE_READ | FILE_SHARE_WRITE, NULL, OPEN_EXISTING, 0, NULL);
}

class Rw {
public:
    Rw() : drv_(INVALID_HANDLE_VALUE), pid_(0), hproc_(NULL) {}
    ~Rw() { if (drv_ != INVALID_HANDLE_VALUE) CloseHandle(drv_); if (hproc_) CloseHandle(hproc_); }

    bool InitDriver() {
        drv_ = OpenDriver();
        return drv_ != INVALID_HANDLE_VALUE;
    }
    bool InitRpm(DWORD pid) {
        pid_ = pid;
        hproc_ = OpenProcess(PROCESS_VM_READ | PROCESS_VM_WRITE | PROCESS_VM_OPERATION | PROCESS_QUERY_INFORMATION, FALSE, pid);
        return hproc_ != NULL;
    }
    void SetPid(DWORD pid) { pid_ = pid; }
    bool usingDriver() const { return drv_ != INVALID_HANDLE_VALUE; }

    bool DriverIo(DWORD code, GENIE_RW_REQ& req) {
        DWORD bytes = 0;
        return DeviceIoControl(drv_, code, &req, sizeof(req), &req, sizeof(req), &bytes, NULL) != 0;
    }

    bool Read(uint32_t pid, uint64_t addr, void* out, size_t size) {
        uint8_t* dst = (uint8_t*)out;
        while (size > 0) {
            uint32_t chunk = (uint32_t)(size > GENIE_MAX_XFER ? GENIE_MAX_XFER : size);
            if (drv_ != INVALID_HANDLE_VALUE) {
                GENIE_RW_REQ req = {};
                req.pid = pid; req.address = addr; req.size = chunk;
                if (!DriverIo(IOCTL_GENIE_READ, req)) return false;
                memcpy(dst, req.data, chunk);
            } else {
                SIZE_T got = 0;
                if (!hproc_ || !ReadProcessMemory(hproc_, (LPCVOID)(uintptr_t)addr, dst, chunk, &got) || got != chunk) return false;
            }
            dst += chunk; addr += chunk; size -= chunk;
        }
        return true;
    }

    bool Write(uint32_t pid, uint64_t addr, const void* in, size_t size) {
        const uint8_t* src = (const uint8_t*)in;
        while (size > 0) {
            uint32_t chunk = (uint32_t)(size > GENIE_MAX_XFER ? GENIE_MAX_XFER : size);
            if (drv_ != INVALID_HANDLE_VALUE) {
                GENIE_RW_REQ req = {};
                req.pid = pid; req.address = addr; req.size = chunk;
                memcpy(req.data, src, chunk);
                if (!DriverIo(IOCTL_GENIE_WRITE, req)) return false;
            } else {
                SIZE_T put = 0;
                if (!hproc_ || !WriteProcessMemory(hproc_, (LPVOID)(uintptr_t)addr, src, chunk, &put) || put != chunk) return false;
            }
            src += chunk; addr += chunk; size -= chunk;
        }
        return true;
    }

    template <typename T> bool ReadT(uint32_t pid, uint64_t addr, T& value) {
        return Read(pid, addr, &value, sizeof(T));
    }
    template <typename T> bool WriteT(uint32_t pid, uint64_t addr, const T& value) {
        return Write(pid, addr, &value, sizeof(T));
    }

private:
    HANDLE drv_;
    uint32_t pid_;
    HANDLE hproc_;
};

inline DWORD FindPidByName(const std::wstring& name) {
    HANDLE snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
    if (snap == INVALID_HANDLE_VALUE) return 0;
    PROCESSENTRY32W pe = {}; pe.dwSize = sizeof(pe);
    DWORD pid = 0;
    if (Process32FirstW(snap, &pe)) {
        do {
            if (_wcsicmp(pe.szExeFile, name.c_str()) == 0) { pid = pe.th32ProcessID; break; }
        } while (Process32NextW(snap, &pe));
    }
    CloseHandle(snap);
    return pid;
}

inline uint64_t GetModuleBase(DWORD pid, const std::wstring& modName) {
    HANDLE snap = CreateToolhelp32Snapshot(TH32CS_SNAPMODULE | TH32CS_SNAPMODULE32, pid);
    if (snap == INVALID_HANDLE_VALUE) return 0;
    MODULEENTRY32W me = {}; me.dwSize = sizeof(me);
    uint64_t base = 0;
    if (Module32FirstW(snap, &me)) {
        do {
            if (modName.empty() || _wcsicmp(me.szModule, modName.c_str()) == 0) {
                base = (uint64_t)(uintptr_t)me.modBaseAddr; break;
            }
        } while (Module32NextW(snap, &me));
    }
    CloseHandle(snap);
    return base;
}

inline uint32_t ModuleSize(DWORD pid, const std::wstring& modName) {
    HANDLE snap = CreateToolhelp32Snapshot(TH32CS_SNAPMODULE | TH32CS_SNAPMODULE32, pid);
    if (snap == INVALID_HANDLE_VALUE) return 0;
    MODULEENTRY32W me = {}; me.dwSize = sizeof(me);
    uint32_t sz = 0;
    if (Module32FirstW(snap, &me)) {
        do {
            if (_wcsicmp(me.szModule, modName.c_str()) == 0) { sz = me.modBaseSize; break; }
        } while (Module32NextW(snap, &me));
    }
    CloseHandle(snap);
    return sz;
}

} // namespace genie
