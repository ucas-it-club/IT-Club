import js from "@eslint/js";
import eslintPluginPrettier from "eslint-plugin-prettier/recommended";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";

const TOOL_DIRECTIVE =
  /^\s*(eslint-|oxlint-|@ts-(expect-error|ignore|nocheck)|@vite-ignore|#__PURE__|@__PURE__|prettier-ignore|deno-lint-ignore|\/\s*<reference)/;

const local = {
  rules: {
    "no-comments": {
      meta: {
        type: "suggestion",
        messages: { banned: "No comments: see docs/adr/0001-comments-move-to-adrs.md." },
      },
      create: (context) => ({
        Program() {
          for (const comment of context.sourceCode.getAllComments()) {
            if (!TOOL_DIRECTIVE.test(comment.value))
              context.report({ loc: comment.loc, messageId: "banned" });
          }
        },
      }),
    },
  },
};

export default tseslint.config(
  {
    ignores: [
      "dist",
      ".output",
      ".vinxi",
      ".artifact-work",
      "tools",
      ".impeccable",
      ".claude/worktrees",
      "supabase/.branches",
    ],
  },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "server-only",
              message:
                "TanStack Start does not use the Next.js `server-only` package. Rename the module to `*.server.ts` or mark it with `@tanstack/react-start/server-only`.",
            },
          ],
        },
      ],
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
      "@typescript-eslint/no-unused-vars": "off",
      "no-empty": ["error", { allowEmptyCatch: true }],
    },
  },
  {
    files: ["**/*.{ts,tsx,js,mjs}"],
    ignores: ["src/components/ui/**", "src/routeTree.gen.ts"],
    plugins: { local },
    rules: { "local/no-comments": "error" },
  },
  eslintPluginPrettier,
);
