package main

import (
	"debug/pe"
	"runtime"

	"golang.org/x/sys/windows"
)

// Under emulation a Windows process can identify itself as amd64 even if its
// host cannot run x86 guests. Query only our own process, never other tasks.
func windowsHost() (string, error) {
	var process, native uint16
	if err := windows.IsWow64Process2(windows.CurrentProcess(), &process, &native); err != nil {
		return "", err
	}
	if runtime.GOARCH != "amd64" || process != pe.IMAGE_FILE_MACHINE_UNKNOWN || native != pe.IMAGE_FILE_MACHINE_AMD64 {
		return "unsupported", nil
	}
	return "amd64", nil
}
