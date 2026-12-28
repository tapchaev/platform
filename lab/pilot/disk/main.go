// Offline conversion of the pinned Linux disk to raw blocks. No hypervisor required.
package main

import (
	"fmt"
	qcow "github.com/lima-vm/go-qcow2reader"
	"io"
	"os"
)

func main() {
	if len(os.Args) != 2 {
		helper(os.Args[1:])
		return
	}
	f, err := os.Open(os.Args[1])
	if err != nil {
		panic(err)
	}
	defer f.Close()
	disk, err := qcow.Open(f)
	if err != nil {
		panic(err)
	}
	defer disk.Close()
	if (disk.Size() != 3758096384 && disk.Size() != 3221225472) || disk.Readable() != nil {
		panic("unexpected cloud image")
	}
	n, err := io.CopyBuffer(os.Stdout, io.NewSectionReader(disk, 0, disk.Size()), make([]byte, 1024*1024))
	if err != nil || n != disk.Size() {
		panic(fmt.Sprint("conversion failed ", n, err))
	}
}
