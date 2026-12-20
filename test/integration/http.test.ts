import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { publicDir } from "../../src/config.js";
import { createApp } from "../../src/http/app.js";
import { generate, template } from "./helpers.js";

let server: Server;
let url: string;

beforeAll(async () => {
  await new Promise<void>((resolve) => {
    server = createApp({ generateStatement: generate, publicDir }).listen(0, "127.0.0.1", () => {
      resolve();
    });
  });
  url = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
});

afterAll(() => {
  server.close();
});

const post = (body: string) =>
  fetch(`${url}/api/statement`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });

describe("HTTP API", () => {
  it("serves the form", async () => {
    expect(await (await fetch(url)).text()).toContain("Generate");
  });

  it("returns the source PDF when the form's defaults are posted back", async () => {
    const defaults = await (await fetch(`${url}/api/statement/defaults`)).text();
    const response = await post(defaults);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-disposition")).toBeNull();
    expect(Buffer.from(await response.arrayBuffer()).equals(template)).toBe(true);
  });

  it("answers 422 with the failing field", async () => {
    const response = await post('{"iban":"NL00"}');
    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ issues: [{ path: "iban" }] });
  });

  it("answers 400 to malformed JSON", async () => {
    expect((await post("{")).status).toBe(400);
  });
});
