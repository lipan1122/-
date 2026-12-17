// rw_client.cpp — GenieRW user-mode client: PID/base lookup, IOCTL read/write, pattern scan
// build: cl /nologo /std:c++17 /O2 /EHsc /DUNICODE /D_UNICODE rw_client.cpp /Fe:rw_client.exe
#include "../common/rw.h"
#include <iostream>
#include <iomanip>
#include <sstream>
#include <fstream>
#include <vector>
#include <string>
#include <cstring>

using namespace genie;

static std::vector<int> ParsePattern(const std::string& pat) {
    std::vector<int> out;
    std::istringstream iss(pat);
    std::string tok;
    while (iss >> tok) {
        if (tok == "??" || tok == "?" || tok == "**") out.push_back(-1);
        else out.push_back((int)strtol(tok.c_str(), nullptr, 16));
    }
    return out;
}

struct Match { uint64_t addr; uint64_t offset; };

static std::vector<Match> PatternScan(Rw& rw, DWORD pid, uint64_t base, size_t size, const std::vector<int>& pat, size_t maxHits = 32) {
    std::vector<Match> hits;
    if (pat.empty() || size < pat.size()) return hits;
    const size_t CHUNK = 0x10000;
    const size_t overlap = pat.size() - 1;
    std::vector<uint8_t> buf(CHUNK + overlap);
    uint64_t pos = 0;
    while (pos < size && hits.size() < maxHits) {
        size_t want = (size_t)((size - pos) > (CHUNK + overlap) ? (CHUNK + overlap) : (size - pos));
        if (!rw.Read(pid, base + pos, buf.data(), want)) break;
        for (size_t i = 0; i + pat.size() <= want && hits.size() < maxHits; ++i) {
            bool ok = true;
            for (size_t j = 0; j < pat.size(); ++j) {
                if (pat[j] >= 0 && buf[i + j] != (uint8_t)pat[j]) { ok = false; break; }
            }
            if (ok) {
                uint64_t a = base + pos + i;
                hits.push_back({ a, a - base });
            }
        }
        if (want < overlap + 1) break;
        uint64_t advance = want - overlap;
        if (advance == 0) break;
        pos += advance;
    }
    return hits;
}

static std::string HexDump(const std::vector<uint8_t>& v) {
    std::ostringstream os;
    for (size_t i = 0; i < v.size(); i += 16) {
        os << std::setw(8) << std::setfill('0') << std::hex << i << "  ";
        for (size_t j = 0; j < 16 && i + j < v.size(); ++j) os << std::setw(2) << std::setfill('0') << (int)v[i + j] << " ";
        os << " ";
        for (size_t j = 0; j < 16 && i + j < v.size(); ++j) {
            unsigned char c = v[i + j];
            os << (c >= 32 && c < 127 ? (char)c : '.');
        }
        os << "\n";
    }
    return os.str();
}

int wmain(int argc, wchar_t** argv) {
    DWORD pid = 0;
    std::wstring procName, module, pattern, outPath;
    uint64_t addr = 0; size_t size = 0; std::string writeHex;
    bool doRead = false, doWrite = false, doBase = false, doPattern = false;

    for (int i = 1; i < argc; ++i) {
        std::wstring a = argv[i];
        auto next = [&]() -> std::wstring { return (i + 1 < argc) ? argv[++i] : L""; };
        if (a == L"--pid") pid = (DWORD)wcstoul(next().c_str(), nullptr, 0);
        else if (a == L"--name") procName = next();
        else if (a == L"--module") module = next();
        else if (a == L"--base") { module = next(); doBase = true; }
        else if (a == L"--read") { addr = wcstoull(next().c_str(), nullptr, 0); size = wcstoull(next().c_str(), nullptr, 0); doRead = true; }
        else if (a == L"--write") { addr = wcstoull(next().c_str(), nullptr, 0); writeHex = std::string(next().begin(), next().end()); doWrite = true; }
        else if (a == L"--pattern") { pattern = next(); doPattern = true; }
        else if (a == L"--out") outPath = next();
    }
    if (!pid && !procName.empty()) pid = FindPidByName(procName);
    if (!pid) { std::wcerr << L"[-] process not found (use --pid or --name)\n"; return 2; }
    if (module.empty()) module = procName;

    Rw rw;
    bool drv = rw.InitDriver();
    if (!drv) rw.InitRpm(pid);
    std::wcout << L"[*] pid=" << pid << L" driver=" << (drv ? L"yes" : L"no(rpm)") << L"\n";

    uint64_t base = module.empty() ? GetModuleBase(pid, L"") : GetModuleBase(pid, module);
    if (!base && (doBase || doPattern)) { std::wcerr << L"[-] module base not found: " << module << L"\n"; return 3; }
    if (base) std::wcout << L"[*] module=" << module << L" base=0x" << std::hex << base << std::dec << L"\n";

    if (doBase) { std::wcout << L"BASE=0x" << std::hex << base << L"\n"; return 0; }

    if (doRead) {
        std::vector<uint8_t> buf(size);
        if (!rw.Read(pid, addr, buf.data(), size)) { std::wcerr << L"[-] read failed\n"; return 4; }
        std::cout << HexDump(buf);
        if (!outPath.empty()) { std::ofstream f(std::string(outPath.begin(), outPath.end()), std::ios::binary); f.write((char*)buf.data(), buf.size()); }
        return 0;
    }

    if (doWrite) {
        std::vector<uint8_t> bytes;
        std::string clean; for (char c : writeHex) if (isxdigit((unsigned char)c)) clean += c;
        for (size_t i = 0; i + 1 < clean.size(); i += 2) bytes.push_back((uint8_t)strtoul(clean.substr(i, 2).c_str(), nullptr, 16));
        if (bytes.empty()) { std::wcerr << L"[-] bad --write hex\n"; return 5; }
        if (!rw.Write(pid, addr, bytes.data(), bytes.size())) { std::wcerr << L"[-] write failed\n"; return 6; }
        std::cout << "[+] wrote " << bytes.size() << " bytes at 0x" << std::hex << addr << "\n";
        return 0;
    }

    if (doPattern) {
        auto pat = ParsePattern(std::string(pattern.begin(), pattern.end()));
        if (pat.empty()) { std::wcerr << L"[-] bad --pattern\n"; return 7; }
        uint32_t msz = ModuleSize(pid, module);
        if (!msz) msz = 0x4000000;
        auto hits = PatternScan(rw, pid, base, msz, pat, 32);
        for (auto& h : hits) std::cout << "HIT addr=0x" << std::hex << h.addr << " offset=0x" << h.offset << std::dec << "\n";
        std::cout << "[*] matches=" << hits.size() << " scanned=0x" << std::hex << msz << std::dec << " bytes\n";
        return hits.empty() ? 8 : 0;
    }

    std::wcerr << L"用法: rw_client --name game.exe [--base module] | --read 0xADDR 0x40 | --write 0xADDR \"74 0E\" | --pattern \"48 8B 05 ?? ?? ?? ??\"\n";
    return 1;
}
