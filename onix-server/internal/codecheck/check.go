package codecheck

import (
	"fmt"
	"go/ast"
	"go/parser"
	"go/token"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
)

type checker struct {
	files    *token.FileSet
	failures []string
}

type nestingVisitor struct {
	checker *checker
	depth   int
}

func (visitor nestingVisitor) Visit(node ast.Node) ast.Visitor {
	if node == nil {
		return nil
	}
	if _, function := node.(*ast.FuncLit); function {
		visitor.depth = 0
	}
	switch node.(type) {
	case *ast.IfStmt, *ast.ForStmt, *ast.RangeStmt, *ast.SwitchStmt, *ast.TypeSwitchStmt, *ast.SelectStmt:
		visitor.depth++
	}
	if visitor.depth > 2 && isControl(node) {
		visitor.checker.failures = append(visitor.checker.failures, fmt.Sprint(visitor.checker.files.Position(node.Pos()), ": вложенность больше двух"))
	}
	if branch, valid := node.(*ast.BranchStmt); valid && branch.Tok != token.FALLTHROUGH {
		visitor.checker.failures = append(visitor.checker.failures, fmt.Sprint(visitor.checker.files.Position(node.Pos()), ": запрещён ", branch.Tok))
	}
	return visitor
}

func isControl(node ast.Node) bool {
	control := false
	switch node.(type) {
	case *ast.IfStmt, *ast.ForStmt, *ast.RangeStmt, *ast.SwitchStmt, *ast.TypeSwitchStmt, *ast.SelectStmt:
		control = true
	}
	return control
}

func (check *checker) file(path string) error {
	source, err := parser.ParseFile(check.files, path, nil, parser.ParseComments)
	if err != nil {
		return err
	}
	for _, group := range source.Comments {
		check.comments(group)
	}
	ast.Walk(nestingVisitor{checker: check}, source)
	return nil
}

func (check *checker) comments(group *ast.CommentGroup) {
	for _, comment := range group.List {
		if !strings.HasPrefix(comment.Text, "//go:") {
			check.failures = append(check.failures, fmt.Sprint(check.files.Position(comment.Pos()), ": комментарий в исходном коде"))
		}
	}
}

func (check *checker) visit(path string, entry fs.DirEntry, err error) error {
	if err != nil {
		return err
	}
	if !entry.IsDir() && strings.HasSuffix(path, ".go") {
		return check.file(path)
	}
	return nil
}

func Run(arguments []string) int {
	directory := "."
	if len(arguments) > 0 {
		directory = arguments[0]
	}
	check := &checker{files: token.NewFileSet()}
	err := filepath.WalkDir(directory, check.visit)
	if err != nil {
		check.failures = append(check.failures, err.Error())
	}
	print_failures(check.failures)
	result := 0
	if len(check.failures) > 0 {
		result = 1
	}
	return result
}

func print_failures(failures []string) {
	for _, failure := range failures {
		fmt.Fprintln(os.Stderr, failure)
	}
}
