// RwDriver.c — GenieRW WDM kernel driver (x64)
// IOCTL: PING / READ / WRITE via MmCopyVirtualMemory (no user-mode handle to target needed)
#include <ntddk.h>
#include <ntifs.h>
#include "../ioctl.h"

#define GENIE_TAG 'eGWR'
#define REQ_HDR_SIZE ((ULONG)FIELD_OFFSET(GENIE_RW_REQ, data))

static PDEVICE_OBJECT g_DeviceObject = NULL;

static NTSTATUS GenieCreateClose(PDEVICE_OBJECT DeviceObject, PIRP Irp) {
    UNREFERENCED_PARAMETER(DeviceObject);
    Irp->IoStatus.Status = STATUS_SUCCESS;
    Irp->IoStatus.Information = 0;
    IoCompleteRequest(Irp, IO_NO_INCREMENT);
    return STATUS_SUCCESS;
}

static NTSTATUS GenieReadProcess(ULONG pid, ULONG64 address, PVOID outBuf, ULONG size) {
    PEPROCESS proc = NULL;
    NTSTATUS status = PsLookupProcessByProcessId((HANDLE)(ULONG_PTR)pid, &proc);
    if (!NT_SUCCESS(status)) return status;
    SIZE_T copied = 0;
    status = MmCopyVirtualMemory(proc, (PVOID)(ULONG_PTR)address,
                                 PsGetCurrentProcess(), outBuf, (SIZE_T)size,
                                 UserMode, &copied);
    ObDereferenceObject(proc);
    if (!NT_SUCCESS(status)) return status;
    if (copied != (SIZE_T)size) return STATUS_PARTIAL_COPY;
    return STATUS_SUCCESS;
}

static NTSTATUS GenieWriteProcess(ULONG pid, ULONG64 address, PVOID inBuf, ULONG size) {
    PEPROCESS proc = NULL;
    NTSTATUS status = PsLookupProcessByProcessId((HANDLE)(ULONG_PTR)pid, &proc);
    if (!NT_SUCCESS(status)) return status;
    SIZE_T copied = 0;
    status = MmCopyVirtualMemory(PsGetCurrentProcess(), inBuf,
                                 proc, (PVOID)(ULONG_PTR)address, (SIZE_T)size,
                                 UserMode, &copied);
    ObDereferenceObject(proc);
    if (!NT_SUCCESS(status)) return status;
    if (copied != (SIZE_T)size) return STATUS_PARTIAL_COPY;
    return STATUS_SUCCESS;
}

static NTSTATUS GenieDeviceControl(PDEVICE_OBJECT DeviceObject, PIRP Irp) {
    UNREFERENCED_PARAMETER(DeviceObject);
    PIO_STACK_LOCATION stack = IoGetCurrentIrpStackLocation(Irp);
    ULONG code = stack->Parameters.DeviceIoControl.IoControlCode;
    ULONG inLen = stack->Parameters.DeviceIoControl.InputBufferLength;
    ULONG outLen = stack->Parameters.DeviceIoControl.OutputBufferLength;
    NTSTATUS status = STATUS_SUCCESS;
    ULONG info = 0;
    GENIE_RW_REQ* req = (GENIE_RW_REQ*)Irp->AssociatedIrp.SystemBuffer;

    if (!req || inLen < REQ_HDR_SIZE) {
        status = STATUS_BUFFER_TOO_SMALL;
        goto done;
    }

    switch (code) {
    case IOCTL_GENIE_PING:
        req->reserved = 0xCAFE1234;
        info = REQ_HDR_SIZE;
        status = STATUS_SUCCESS;
        break;

    case IOCTL_GENIE_READ: {
        if (req->size == 0 || req->size > GENIE_MAX_XFER || outLen < REQ_HDR_SIZE + req->size) {
            status = STATUS_INVALID_PARAMETER;
            break;
        }
        status = GenieReadProcess(req->pid, req->address, req->data, req->size);
        if (NT_SUCCESS(status)) {
            info = REQ_HDR_SIZE + req->size;
        }
        break;
    }

    case IOCTL_GENIE_WRITE: {
        if (req->size == 0 || req->size > GENIE_MAX_XFER || inLen < REQ_HDR_SIZE + req->size) {
            status = STATUS_INVALID_PARAMETER;
            break;
        }
        status = GenieWriteProcess(req->pid, req->address, req->data, req->size);
        if (NT_SUCCESS(status)) {
            info = REQ_HDR_SIZE;
        }
        break;
    }

    default:
        status = STATUS_INVALID_DEVICE_REQUEST;
        break;
    }

done:
    Irp->IoStatus.Status = status;
    Irp->IoStatus.Information = info;
    IoCompleteRequest(Irp, IO_NO_INCREMENT);
    return status;
}

static VOID GenieUnload(PDRIVER_OBJECT DriverObject) {
    UNICODE_STRING symLink;
    RtlInitUnicodeString(&symLink, GENIE_SYMLINK_NAME);
    IoDeleteSymbolicLink(&symLink);
    if (DriverObject->DeviceObject) {
        IoDeleteDevice(DriverObject->DeviceObject);
    }
    g_DeviceObject = NULL;
}

NTSTATUS DriverEntry(PDRIVER_OBJECT DriverObject, PUNICODE_STRING RegistryPath) {
    UNREFERENCED_PARAMETER(RegistryPath);
    UNICODE_STRING devName, symLink;
    PDEVICE_OBJECT device = NULL;
    NTSTATUS status;

    RtlInitUnicodeString(&devName, GENIE_DEVICE_NAME);
    RtlInitUnicodeString(&symLink, GENIE_SYMLINK_NAME);

    status = IoCreateDevice(DriverObject, 0, &devName, FILE_DEVICE_UNKNOWN,
                            FILE_DEVICE_SECURE_OPEN, FALSE, &device);
    if (!NT_SUCCESS(status)) return status;

    status = IoCreateSymbolicLink(&symLink, &devName);
    if (!NT_SUCCESS(status)) {
        IoDeleteDevice(device);
        return status;
    }
    g_DeviceObject = device;

    DriverObject->MajorFunction[IRP_MJ_CREATE] = GenieCreateClose;
    DriverObject->MajorFunction[IRP_MJ_CLOSE] = GenieCreateClose;
    DriverObject->MajorFunction[IRP_MJ_DEVICE_CONTROL] = GenieDeviceControl;
    DriverObject->DriverUnload = GenieUnload;
    return STATUS_SUCCESS;
}
