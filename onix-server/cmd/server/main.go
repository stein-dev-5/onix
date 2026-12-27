package main

import (
	"onix/server/internal/application"
	"os"
)

func main() {
	application.Execute(os.Args[1:])
}
