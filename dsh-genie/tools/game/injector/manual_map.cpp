// manual_map.cpp — x64 external manual mapper (headers/sections/reloc/imports/shellcode DllMain call)
// build: cl /nologo /std:c++17 /O2 /EHsc manual_map.cpp /Fe:manual_map.exe
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <tlhelp32.h>
#include <stdio.h>
#include <stdint.h>
#include <vector>
#include <string>
#include <cstring>

static bool ReadFileAll(const char* path, std::vector<uint8_t>& out) {
    FILE* f = fopen(path, "rb");
    if (!f) return false;
    fseek(f, 0, SEEK_END); long sz = ftell(f); fseek(f, 0, SEEK_SET);
    if (sz <= 0) { fclose(f); return false; }
    out.resize((size_t)sz);
    size_t rd = fread(out.data(), 1, (size_t)sz, f);
    fclose(f);
    return rd == (size_t)sz;
}

static uint64_t RemoteModuleBase(DWORD pid, const wchar_t* moduleName) {
    HANDLE snap = CreateToolhelp32Snapshot(TH32CS_SNAPMODULE | TH32CS_SNAPMODULE32, pid);
    if (snap == INVALID_HANDLE_VALUE) return 0;
    MODULEENTRY32W me = {}; me.dwSize = sizeof(me);
    uint64_t base = 0;
    if (Module32FirstW(snap, &me)) {
        do {
            if (_wcsicmp(me.szModule, moduleName) == 0) { base = (uint64_t)(uintptr_t)me.modBaseAddr; break; }
        } while (Module32NextW(snap, &me));
    }
    CloseHandle(snap);
    return base;
}

static bool RemoteWrite(HANDLE hProc, uint64_t addr, const void* data, size_t size) {
    SIZE_T put = 0;
    return WriteProcessMemory(hProc, (LPVOID)(uintptr_t)addr, data, size, &put) && put == size;
}

static bool ApplyRelocs(uint8_t* localImage, uint64_t remoteBase, uint64_t preferredBase) {
    auto* dos = (IMAGE_DOS_HEADER*)localImage;
    if (dos->e_magic != IMAGE_DOS_SIGNATURE) return false;
    auto* nt = (IMAGE_NT_HEADERS64*)(localImage + dos->e_lfanew);
    if (nt->Signature != IMAGE_NT_SIGNATURE || nt->OptionalHeader.Magic != IMAGE_NT_OPTIONAL_HDR64_MAGIC) return false;
    uint64_t delta = remoteBase - preferredBase;
    if (delta == 0) return true;
    auto& dir = nt->OptionalHeader.DataDirectory[IMAGE_DIRECTORY_ENTRY_BASERELOC];
    if (!dir.Size || !dir.VirtualAddress) return true;
    auto* reloc = (IMAGE_BASE_RELOCATION*)(localImage + dir.VirtualAddress);
    uint8_t* end = (uint8_t*)reloc + dir.Size;
    while ((uint8_t*)reloc < end && reloc->SizeOfBlock) {
        uint32_t count = (reloc->SizeOfBlock - sizeof(IMAGE_BASE_RELOCATION)) / sizeof(uint16_t);
        auto* entries = (uint16_t*)(reloc + 1);
        for (uint32_t i = 0; i < count; ++i) {
            uint16_t type = entries[i] >> 12;
            uint16_t off = entries[i] & 0x0FFF;
            if (type == IMAGE_REL_BASED_DIR64) {
                uint64_t* ptr = (uint64_t*)((uint8_t*)localImage + reloc->VirtualAddress + off);
                *ptr += delta;
            } else if (type == IMAGE_REL_BASED_HIGHLOW) {
                uint32_t* ptr = (uint32_t*)((uint8_t*)localImage + reloc->VirtualAddress + off);
                *ptr += (uint32_t)delta;
            }
        }
        reloc = (IMAGE_BASE_RELOCATION*)((uint8_t*)reloc + reloc->SizeOfBlock);
    }
    return true;
}

static bool ResolveImports(uint8_t* localImage, DWORD pid, uint64_t remoteBase) {
    auto* dos = (IMAGE_DOS_HEADER*)localImage;
    auto* nt = (IMAGE_NT_HEADERS64*)(localImage + dos->e_lfanew);
    auto& dir = nt->OptionalHeader.DataDirectory[IMAGE_DIRECTORY_ENTRY_IMPORT];
    if (!dir.Size || !dir.VirtualAddress) return true;
    auto* imp = (IMAGE_IMPORT_DESCRIPTOR*)(localImage + dir.VirtualAddress);
    for (; imp->Name; ++imp) {
        const char* dllNameA = (const char*)(localImage + imp->Name);
        wchar_t wname[MAX_PATH] = {};
        MultiByteToWideChar(CP_ACP, 0, dllNameA, -1, wname, MAX_PATH);
        uint64_t remoteDll = RemoteModuleBase(pid, wname);
        if (!remoteDll) {
            fprintf(stderr, "[-] target does not have module loaded: %s\n", dllNameA);
            return false;
        }
        HMODULE localDll = LoadLibraryExA(dllNameA, NULL, DONT_RESOLVE_DLL_REFERENCES);
        if (!localDll) { fprintf(stderr, "[-] local load failed: %s\n", dllNameA); return false; }
        auto* thunk = (IMAGE_THUNK_DATA64*)(localImage + (imp->OriginalFirstThunk ? imp->FirstThunk : 0));
        auto* iat = (IMAGE_THUNK_DATA64*)(localImage + imp->FirstThunk);
        if (!imp->OriginalFirstThunk) thunk = iat;
        for (; thunk->u1.AddressOfData; ++thunk, ++iat) {
            uint64_t rva;
            if (thunk->u1.Ordinal & IMAGE_ORDINAL_FLAG64) {
                rva = (uint64_t)(uintptr_t)GetProcAddress(localDll, (LPCSTR)(thunk->u1.Ordinal & 0xFFFF));
            } else {
                auto* ibn = (IMAGE_IMPORT_BY_NAME*)(localImage + thunk->u1.AddressOfData);
                rva = (uint64_t)(uintptr_t)GetProcAddress(localDll, (LPCSTR)ibn->Name);
            }
            if (!rva) { fprintf(stderr, "[-] import not resolved\n"); return false; }
            uint64_t localBase = (uint64_t)(uintptr_t)localDll;
            uint64_t remoteProc = remoteDll + (rva - localBase);
            iat->u1.Function = remoteProc;
        }
    }
    return true;
}

static bool MapDll(DWORD pid, const char* dllPath) {
    std::vector<uint8_t> image;
    if (!ReadFileAll(dllPath, image)) { fprintf(stderr, "[-] read dll failed\n"); return false; }
    auto* dos = (IMAGE_DOS_HEADER*)image.data();
    if (dos->e_magic != IMAGE_DOS_SIGNATURE) { fprintf(stderr, "[-] bad DOS header\n"); return false; }
    auto* nt = (IMAGE_NT_HEADERS64*)(image.data() + dos->e_lfanew);
    if (nt->Signature != IMAGE_NT_SIGNATURE || nt->OptionalHeader.Magic != IMAGE_NT_OPTIONAL_HDR64_MAGIC) {
        fprintf(stderr, "[-] not a PE32+ x64 dll\n"); return false;
    }
    SIZE_T imageSize = nt->OptionalHeader.SizeOfImage;
    uint64_t preferredBase = nt->OptionalHeader.ImageBase;
    DWORD entryRva = nt->OptionalHeader.AddressOfEntryPoint;

    HANDLE hProc = OpenProcess(PROCESS_ALL_ACCESS, FALSE, pid);
    if (!hProc) { fprintf(stderr, "[-] OpenProcess failed: %lu\n", GetLastError()); return false; }

    void* remoteBasePtr = VirtualAllocEx(hProc, NULL, imageSize, MEM_COMMIT | MEM_RESERVE, PAGE_READWRITE);
    if (!remoteBasePtr) { fprintf(stderr, "[-] VirtualAllocEx failed: %lu\n", GetLastError()); CloseHandle(hProc); return false; }
    uint64_t remoteBase = (uint64_t)(uintptr_t)remoteBasePtr;

    if (!RemoteWrite(hProc, remoteBase, image.data(), nt->OptionalHeader.SizeOfHeaders)) {
        fprintf(stderr, "[-] write headers failed\n"); return false;
    }
    auto* sec = IMAGE_FIRST_SECTION(nt);
    for (WORD i = 0; i < nt->FileHeader.NumberOfSections; ++i, ++sec) {
        if (!sec->SizeOfRawData) continue;
        if (!RemoteWrite(hProc, remoteBase + sec->VirtualAddress, image.data() + sec->PointerToRawData, sec->SizeOfRawData)) {
            fprintf(stderr, "[-] write section %d failed\n", i); return false;
        }
    }

    if (!ApplyRelocs(image.data(), remoteBase, preferredBase)) { fprintf(stderr, "[-] relocation failed\n"); return false; }
    if (!ResolveImports(image.data(), pid, remoteBase)) { fprintf(stderr, "[-] import resolution failed\n"); return false; }
    // 重新写入已修正的节（重定位/导入修改在本地镜像中完成）
    sec = IMAGE_FIRST_SECTION(nt);
    for (WORD i = 0; i < nt->FileHeader.NumberOfSections; ++i, ++sec) {
        if (!sec->SizeOfRawData) continue;
        RemoteWrite(hProc, remoteBase + sec->VirtualAddress, image.data() + sec->PointerToRawData, sec->SizeOfRawData);
    }

    // 设置节保护
    sec = IMAGE_FIRST_SECTION(nt);
    for (WORD i = 0; i < nt->FileHeader.NumberOfSections; ++i, ++sec) {
        DWORD prot = PAGE_READONLY;
        DWORD ch = sec->Characteristics;
        if (ch & IMAGE_SCN_MEM_EXECUTE) prot = (ch & IMAGE_SCN_MEM_WRITE) ? PAGE_EXECUTE_READWRITE : PAGE_EXECUTE_READ;
        else if (ch & IMAGE_SCN_MEM_WRITE) prot = PAGE_READWRITE;
        DWORD old = 0;
        VirtualProtectEx(hProc, (LPVOID)(uintptr_t)(remoteBase + sec->VirtualAddress), sec->Misc.VirtualSize ? sec->Misc.VirtualSize : sec->SizeOfRawData, prot, &old);
    }

    // shellcode: mov rcx, remoteBase; mov edx, 1; xor r8d, r8d; mov rax, entry; call rax; ret
    uint8_t stub[64]; size_t p = 0;
    stub[p++] = 0x48; stub[p++] = 0xB9; memcpy(stub + p, &remoteBase, 8); p += 8;
    stub[p++] = 0xBA; uint32_t attach = 1; memcpy(stub + p, &attach, 4); p += 4;
    stub[p++] = 0x45; stub[p++] = 0x31; stub[p++] = 0xC0;
    uint64_t entryAddr = remoteBase + entryRva;
    stub[p++] = 0x48; stub[p++] = 0xB8; memcpy(stub + p, &entryAddr, 8); p += 8;
    stub[p++] = 0xFF; stub[p++] = 0xD0;
    stub[p++] = 0xC3;

    void* code = VirtualAllocEx(hProc, NULL, 0x1000, MEM_COMMIT | MEM_RESERVE, PAGE_EXECUTE_READWRITE);
    if (!code) { fprintf(stderr, "[-] alloc shellcode failed\n"); return false; }
    RemoteWrite(hProc, (uint64_t)(uintptr_t)code, stub, p);
    HANDLE th = CreateRemoteThread(hProc, NULL, 0, (LPTHREAD_START_ROUTINE)code, NULL, 0, NULL);
    if (!th) { fprintf(stderr, "[-] CreateRemoteThread failed: %lu\n", GetLastError()); return false; }
    WaitForSingleObject(th, 3000);
    CloseHandle(th);
    printf("[+] manual map done pid=%lu base=0x%llx entry=0x%llx\n", pid, (unsigned long long)remoteBase, (unsigned long long)entryAddr);
    CloseHandle(hProc);
    return true;
}

int main(int argc, char** argv) {
    if (argc < 3) { printf("用法: manual_map.exe <pid> <path\\to\\payload.dll>\n"); return 1; }
    DWORD pid = (DWORD)strtoul(argv[1], nullptr, 0);
    return MapDll(pid, argv[2]) ? 0 : 2;
}
