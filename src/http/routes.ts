import { Router } from "express";
import { DEFAULT_STATEMENT, type GenerateStatement } from "../application/generate-statement.js";

export function statementRoutes(generateStatement: GenerateStatement): Router {
  const router = Router();

  router.get("/statement/defaults", (_request, response) => {
    response.json(DEFAULT_STATEMENT);
  });

  router.post("/statement", (request, response) => {
    const pdf = generateStatement(request.body);
    // No "Content-Disposition: attachment": download managers such as IDM hijack such responses and
    // leave the page with an empty body. The form names the file itself.
    response.type("application/pdf").send(pdf);
  });

  return router;
}
