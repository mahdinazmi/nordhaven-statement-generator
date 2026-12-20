import type { ErrorRequestHandler } from "express";
import { ValidationError } from "../errors.js";

/** Errors body-parser raises for bad requests carry a 4xx status and a message safe to expose. */
const isClientError = (error: unknown): error is Error & { status: number } =>
  error instanceof Error &&
  "status" in error &&
  typeof error.status === "number" &&
  error.status >= 400 &&
  error.status < 500;

export const errorHandler: ErrorRequestHandler = (error: unknown, _request, response, next) => {
  if (response.headersSent) {
    next(error);
  } else if (error instanceof ValidationError) {
    response.status(422).json({ issues: error.issues });
  } else if (isClientError(error)) {
    response.status(error.status).json({ issues: [{ path: "", message: error.message }] });
  } else {
    console.error(error);
    response.status(500).json({ issues: [{ path: "", message: "Internal server error" }] });
  }
};
