//go:build !windows

package main

func windowsHost() (string, error) {
	return "unsupported", nil
}
