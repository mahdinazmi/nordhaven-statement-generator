import { parseStatement } from "../domain/statement.schema.js";
import { ValidationError } from "../errors.js";
import { DEFAULT_STATEMENT } from "../template/default-statement.js";
import { renderStatement } from "../template/renderer.js";

export { DEFAULT_STATEMENT };

export type GenerateStatement = (input: unknown) => Buffer;

/** The one use case, shared by the CLI and the HTTP API. */
export const createStatementGenerator =
  (template: Buffer): GenerateStatement =>
  (input) =>
    renderStatement(template, parseStatement(withDefaults(input)));

/** Omitted top-level fields keep the source's value; keys starting with "_" are comments. */
function withDefaults(input: unknown): unknown {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new ValidationError([{ path: "", message: "Expected a JSON object" }]);
  }
  const fields = Object.entries(input).filter(([key]) => !key.startsWith("_"));
  return { ...DEFAULT_STATEMENT, ...Object.fromEntries(fields) };
}
