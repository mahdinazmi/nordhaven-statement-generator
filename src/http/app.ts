import express, { type Express } from "express";
import type { GenerateStatement } from "../application/generate-statement.js";
import { errorHandler } from "./error-handler.js";
import { statementRoutes } from "./routes.js";

export interface AppDependencies {
  generateStatement: GenerateStatement;
  publicDir: string;
}

/** Builds the app without listening, so tests can mount it on any port. */
export function createApp({ generateStatement, publicDir }: AppDependencies): Express {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.static(publicDir));
  app.use("/api", express.json({ limit: "1mb" }), statementRoutes(generateStatement));
  app.use(errorHandler);
  return app;
}
