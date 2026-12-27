package main

import (
	"onix/server/internal/codecheck"
	"os"
)

func main() {
	os.Exit(codecheck.Run(os.Args[1:]))
}
