#pragma once
#include <stdint.h>

#ifndef GENIE_IOCTL_DEFINED
#define GENIE_IOCTL_DEFINED
#include <winioctl.h>
#define GENIE_DEVICE_NAME   L"\\Device\\GenieRw"
#define GENIE_SYMLINK_NAME  L"\\DosDevices\\GenieRw"
#define GENIE_USER_DEVICE   L"\\\\.\\GenieRw"
#define GENIE_MAX_XFER      0x1000

#define IOCTL_GENIE_PING   CTL_CODE(FILE_DEVICE_UNKNOWN, 0x800, METHOD_BUFFERED, FILE_ANY_ACCESS)
#define IOCTL_GENIE_READ   CTL_CODE(FILE_DEVICE_UNKNOWN, 0x801, METHOD_BUFFERED, FILE_ANY_ACCESS)
#define IOCTL_GENIE_WRITE  CTL_CODE(FILE_DEVICE_UNKNOWN, 0x802, METHOD_BUFFERED, FILE_ANY_ACCESS)

#pragma pack(push, 1)
typedef struct _GENIE_RW_REQ {
    uint32_t pid;          // target process id
    uint64_t address;      // target virtual address
    uint32_t size;         // transfer size (<= GENIE_MAX_XFER)
    uint32_t reserved;     // status / flags
    uint8_t  data[GENIE_MAX_XFER]; // inline payload (read output / write input)
} GENIE_RW_REQ;
#pragma pack(pop)
#endif
