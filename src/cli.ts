import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { parseArgs } from "node:util";
import { createStatementGenerator } from "./application/generate-statement.js";
import { templatePath } from "./config.js";

const USAGE = "Usage: npm run generate -- [--input data.json] [--output out/statement.pdf]";

try {
  const { values } = parseArgs({
    options: {
      input: { type: "string", short: "i" },
      output: { type: "string", short: "o", default: "out/statement.pdf" },
      help: { type: "boolean", short: "h", default: false },
    },
  });
  if (values.help) {
    console.log(USAGE);
  } else {
    const input: unknown = values.input ? JSON.parse(readFileSync(values.input, "utf8")) : {};
    const pdf = createStatementGenerator(readFileSync(templatePath))(input);
    mkdirSync(dirname(values.output), { recursive: true });
    writeFileSync(values.output, pdf);
    console.log(`Wrote ${values.output} (${String(pdf.length)} bytes)`);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
