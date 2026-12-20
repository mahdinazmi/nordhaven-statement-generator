// @ts-check
import eslint from "@eslint/js";
import tseslint from "typescript-eslint";
import prettier from "eslint-config-prettier";

/**
 * Enforces the dependency rule between the layers in src/, see docs/ARCHITECTURE.md.
 * @param {string} name
 * @param {string[]} forbidden
 */
const layer = (name, forbidden) => ({
  files: [`src/${name}/**/*.ts`],
  rules: {
    "no-restricted-imports": /** @type {const} */ ([
      "error",
      {
        patterns: [
          {
            group: [...forbidden.map((other) => `**/${other}/**`), "**/config.js"],
            message: `src/${name} must not depend on this module, see docs/ARCHITECTURE.md.`,
          },
        ],
      },
    ]),
  },
});

export default tseslint.config(
  { ignores: ["dist/", "coverage/", "out/"] },
  eslint.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      "@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: true }],
    },
  },
  layer("domain", ["pdf", "template", "application", "http"]),
  layer("pdf", ["domain", "template", "application", "http"]),
  layer("template", ["application", "http"]),
  layer("application", ["pdf", "http"]),
  layer("http", ["domain", "pdf", "template"]),
  { files: ["**/*.js"], ...tseslint.configs.disableTypeChecked },
  {
    files: ["public/**/*.js"],
    languageOptions: {
      globals: { document: "readonly", fetch: "readonly", setTimeout: "readonly", URL: "readonly" },
    },
  },
  prettier,
);
