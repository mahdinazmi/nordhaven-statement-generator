import { readFileSync } from "node:fs";
import { createStatementGenerator } from "./application/generate-statement.js";
import { loadServerConfig, publicDir, templatePath } from "./config.js";
import { createApp } from "./http/app.js";

const { host, port } = loadServerConfig(process.env);
const generateStatement = createStatementGenerator(readFileSync(templatePath));

const server = createApp({ generateStatement, publicDir }).listen(port, host, (error) => {
  if (error) throw error;
  console.log(`Listening on http://${host}:${String(port)}`);
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => server.close());
}
