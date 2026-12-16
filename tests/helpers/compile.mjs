import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

export function compile(path, context = {}) {
  const source = readFileSync(path, "utf8").replaceAll("import.meta.env", "({ SSR: true })");
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(js, { exports, URL, URLSearchParams, AbortSignal, Response, ...context });
  return exports;
}
