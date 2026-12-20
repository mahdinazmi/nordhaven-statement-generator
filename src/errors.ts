export interface ValidationIssue {
  /** Dotted path into the input, e.g. `transactions.3.amount`. */
  path: string;
  message: string;
}

/** The input is wrong and the user can fix it. Anything else thrown is a bug or a bad template. */
export class ValidationError extends Error {
  constructor(readonly issues: ValidationIssue[]) {
    super(issues.map((issue) => `${issue.path || "(input)"}: ${issue.message}`).join("\n"));
    this.name = "ValidationError";
  }
}
