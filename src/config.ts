import { fileURLToPath } from "node:url";

// This file sits one level below the project root both as src/config.ts and dist/config.js,
// so assets resolve the same way under tsx and after a build, whatever the working directory.
const fromRoot = (path: string): string => fileURLToPath(new URL(`../${path}`, import.meta.url));

function parsePort(value = "3000"): number {
  const port = Number(value);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`PORT must be an integer between 0 and 65535, got "${value}"`);
  }
  return port;
}

export const templatePath = fromRoot("assets/template/source-statement.pdf");
export const publicDir = fromRoot("public");

export const loadServerConfig = (env: NodeJS.ProcessEnv) => ({
  port: parsePort(env.PORT),
  host: env.HOST ?? "127.0.0.1",
});
