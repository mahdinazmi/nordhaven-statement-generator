const form = document.querySelector("#form");
const rows = document.querySelector("#rows");
const rowTemplate = document.querySelector("#row");
const errors = document.querySelector("#errors");
const generate = document.querySelector("#generate");

const field = (name) => form.elements.namedItem(name);
// An empty amount must fail validation rather than silently become 0.
const toNumber = (input) => (input.value === "" ? null : Number(input.value));

function addRow(transaction) {
  const row = rowTemplate.content.cloneNode(true).querySelector("tr");
  for (const input of row.querySelectorAll("[data-field]")) {
    const value = transaction?.[input.dataset.field];
    if (value !== undefined) input.value = value;
  }
  row.querySelector("[data-remove]").addEventListener("click", () => row.remove());
  rows.append(row);
}

function fill(statement) {
  for (const key of ["prefix", "firstName", "lastName"]) {
    field(`holder.${key}`).value = statement.holder[key];
  }
  statement.address.forEach((line, index) => {
    field(`address.${index}`).value = line;
  });
  field("period.from").value = statement.period.from;
  field("period.to").value = statement.period.to;
  for (const key of ["iban", "bic", "statementNo", "openingBalance"]) {
    field(key).value = statement[key];
  }
  for (const transaction of statement.transactions) addRow(transaction);
}

function readTransaction(row) {
  const input = (name) => row.querySelector(`[data-field="${name}"]`);
  return {
    date: input("date").value,
    name: input("name").value,
    type: input("type").value,
    amount: toNumber(input("amount")),
    description: input("description").value,
  };
}

function read() {
  const text = (name) => field(name).value;
  return {
    holder: {
      prefix: text("holder.prefix"),
      firstName: text("holder.firstName"),
      lastName: text("holder.lastName"),
    },
    address: [text("address.0"), text("address.1")],
    period: { from: text("period.from"), to: text("period.to") },
    heading: text("heading"),
    iban: text("iban"),
    bic: text("bic"),
    statementNo: text("statementNo"),
    openingBalance: toNumber(field("openingBalance")),
    transactions: Array.from(rows.rows, readTransaction),
  };
}

function inputFor(path) {
  const [, index, name] = /^transactions\.(\d+)\.(\w+)$/.exec(path) ?? [];
  if (name) return rows.rows[index]?.querySelector(`[data-field="${name}"]`);
  return field(path === "holder" ? "holder.lastName" : path);
}

function showIssues(issues) {
  for (const input of form.querySelectorAll("[aria-invalid]"))
    input.removeAttribute("aria-invalid");
  errors.replaceChildren(
    ...issues.map(({ path, message }) => {
      inputFor(path)?.setAttribute("aria-invalid", "true");
      const label = path.replace(/^transactions\.(\d+)\./, (_, i) => `transaction ${+i + 1}, `);
      const item = document.createElement("li");
      item.textContent = label ? `${label}: ${message}` : message;
      return item;
    }),
  );
}

function download(blob) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "statement.pdf";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  generate.disabled = true;
  showIssues([]);
  try {
    const response = await fetch("/api/statement", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(read()),
    });
    if (response.ok) download(await response.blob());
    else showIssues((await response.json()).issues);
  } catch {
    showIssues([{ path: "", message: "Could not reach the server" }]);
  } finally {
    generate.disabled = false;
  }
});

document.querySelector("#add").addEventListener("click", () => addRow());

try {
  fill(await (await fetch("/api/statement/defaults")).json());
} catch {
  showIssues([{ path: "", message: "Could not load the default statement" }]);
}
