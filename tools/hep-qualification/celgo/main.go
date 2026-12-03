// ACT-CLINEMM-HEP-FOUNDATION-01 — cel-go reference evaluator.
//
// This is the cel-go implementation of CEL used as a REFERENCE candidate for
// the W5 selection, because the ECMAScript implementation (cel-js) exposes
// neither a static type checker nor an evaluation cost limit.
//
// The helper is deliberately minimal and is NOT part of any product runtime.
//
// Protocol (stdin -> stdout, JSON):
//
//	{"expr": "<cel expression>", "vars": {...}, "limit": <cost limit>}
//	  -> {"ok": true, "value": <json>, "type": "<cel type>", "cost": <n>}
//	  -> {"ok": false, "error": "<message>", "phase": "compile|eval"}
//
// The static type of each input variable is INFERRED from the JSON value, so
// the expression is genuinely type-checked against the shape of the input.
package main

import (
	"encoding/json"
	"fmt"
	"os"

	"github.com/google/cel-go/cel"
	"github.com/google/cel-go/common/types"
	"github.com/google/cel-go/common/types/ref"
	"reflect"
)

type request struct {
	Expr  string         `json:"expr"`
	Vars  map[string]any `json:"vars"`
	Limit uint64         `json:"limit"`
}

type response struct {
	OK    bool   `json:"ok"`
	Value any    `json:"value,omitempty"`
	Type  string `json:"type,omitempty"`
	Cost  uint64 `json:"cost,omitempty"`
	Error string `json:"error,omitempty"`
	Phase string `json:"phase,omitempty"`
}

// inferType maps a JSON value onto a CEL type, so that expressions are
// statically checked against the actual shape of their input.
func inferType(v any) *cel.Type {
	switch t := v.(type) {
	case nil:
		return cel.DynType
	case bool:
		return cel.BoolType
	case string:
		return cel.StringType
	case float64:
		if t == float64(int64(t)) {
			return cel.IntType
		}
		return cel.DoubleType
	case []any:
		if len(t) == 0 {
			return cel.ListType(cel.DynType)
		}
		return cel.ListType(inferType(t[0]))
	case map[string]any:
		// cel-go v0.26 has no ObjectType helper, so a JSON object is declared
		// as a map. Field SELECTION on a map type is therefore not statically
		// constrained by the checker; the expression body itself is still
		// type-checked, and the cost limit is enforced by the evaluator.
		_ = t
		return cel.MapType(cel.StringType, cel.DynType)
	default:
		return cel.DynType
	}
}

func main() {
	var req request
	if err := json.NewDecoder(os.Stdin).Decode(&req); err != nil {
		emit(response{OK: false, Error: err.Error(), Phase: "decode"})
		os.Exit(2)
	}

	opts := []cel.EnvOption{}
	for name, value := range req.Vars {
		opts = append(opts, cel.Variable(name, inferType(value)))
	}
	env, err := cel.NewEnv(opts...)
	if err != nil {
		emit(response{OK: false, Error: err.Error(), Phase: "env"})
		os.Exit(2)
	}

	ast, issues := env.Compile(req.Expr)
	if issues != nil && issues.Err() != nil {
		emit(response{OK: false, Error: issues.Err().Error(), Phase: "compile"})
		os.Exit(3)
	}

	progOpts := []cel.ProgramOption{cel.EvalOptions(cel.OptTrackCost)}
	if req.Limit > 0 {
		progOpts = append(progOpts, cel.CostLimit(req.Limit))
	}
	prog, err := env.Program(ast, progOpts...)
	if err != nil {
		emit(response{OK: false, Error: err.Error(), Phase: "program"})
		os.Exit(2)
	}

	out, details, err := prog.Eval(req.Vars)
	if err != nil {
		emit(response{OK: false, Error: err.Error(), Phase: "eval"})
		os.Exit(5)
	}

	cost := uint64(0)
	if details != nil {
		if actual := details.ActualCost(); actual != nil {
			cost = *actual
		}
	}
	emit(response{
		OK:    true,
		Value: native(out),
		Type:  ast.OutputType().String(),
		Cost:  cost,
	})
}

// native converts a CEL value into a JSON-marshalable Go value.
//
// A CEL map's native representation is map[ref.Val]ref.Val, which encoding/json
// cannot marshal, so lists and maps are converted through ConvertToNative.
func native(v ref.Val) any {
	switch v.Type().TypeName() {
	case "string", "bool", "int", "uint", "double", "bytes":
		return v.Value()
	case "list":
		converted, err := v.ConvertToNative(reflect.TypeOf([]any{}))
		if err != nil {
			return nil
		}
		return converted
	case "map":
		converted, err := v.ConvertToNative(reflect.TypeOf(map[string]any{}))
		if err != nil {
			return nil
		}
		return converted
	default:
		return v.Value()
	}
}

func emit(r response) {
	b, err := json.Marshal(r)
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(6)
	}
	fmt.Println(string(b))
	_ = types.Bool(true)
}
