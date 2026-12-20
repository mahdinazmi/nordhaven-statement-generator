# Architecture

This document explains how the code is organised and why. The [README](../README.md) covers how to
run it and the questions from the assignment.

## Overview

The program is a function: statement data goes in, PDF bytes come out. There is no database and no
state between requests. Almost all difficulty sits in one place, editing an existing PDF without
disturbing it, so the structure isolates that part and keeps everything else small.

```
public/                      The form: static HTML, CSS and JS
src/
  server.ts                  Entry point: read config, listen, shut down
  cli.ts                     Entry point: read JSON, write a PDF
  config.ts                  Paths and environment variables
  errors.ts                  ValidationError, the one error a user can fix
  http/                      Express app, routes, error handler
  application/               The use case: apply defaults, validate, render
  template/                  What we know about this particular statement
    layout.ts                  Positions, limits and the text used as anchors
    default-statement.ts       The 49 transactions printed in the source
    pagination.ts              Which rows go on which page
    row.ts                     Prints one transaction by cloning a source row
    renderer.ts                Applies a statement to the pages
  domain/                    Banking rules: money, IBAN, period, balances, input schema
  pdf/                       PDF mechanics: objects, content streams, fonts
test/
  unit/                      Domain rules and the content-stream editor
  integration/               Whole PDFs and the HTTP API
```

## The dependency rule

```
server.ts, cli.ts ──> http ──> application ──> template ──> pdf
                                    │              │
                                    └──────────────┴──────> domain
```

- `domain` knows nothing about PDFs. `pdf` knows nothing about banks.
- `template` is the only place where the two meet.
- `http` and `cli.ts` only call the use case.
- Only the entry points read `config.ts` and the template file. Everything below them receives what
  it needs as arguments, so tests need no mocks.

ESLint enforces this (`layer(...)` in [eslint.config.js](../eslint.config.js)): a forbidden import
fails `npm run check`.

## Decisions

### Layers instead of MVC

MVC organises an application around stored models, rendered views and controllers. Here nothing is
stored, the only view is one static form, and there is one controller action. The hard part, editing
content streams and measuring glyphs, is none of the three and would end up in a catch-all
`services/` folder. The CLI also has no place in MVC, yet needs the same logic.

The useful part of MVC, keeping HTTP away from the logic, is still here as the `http` layer.

### No more layers than needed

There are no repositories, dependency-injection container or one-implementation interfaces. The only
interface is `PdfFont`, which has two real implementations. Dependencies are passed as plain
arguments.

### A small PDF editor instead of a library or qpdf

| Option                    | Why not                                                                         |
| ------------------------- | ------------------------------------------------------------------------------- |
| `pdf-lib`, `pdfkit`, HTML | They write a new document; the assignment rules them out                        |
| qpdf JSON mode            | Works, but every user must install a binary, and it re-serialises all objects   |
| **Own editor (chosen)**   | About 150 lines in `pdf/document.ts`; untouched objects are copied as raw bytes |

The cost is generality: it reads one classic xref table, without object streams or encryption. That
is what the template has. Anything else stops with a clear error.

### Rewriting the file instead of an incremental update

PDF also allows changes to be appended to the original. That would leave the previous statement,
name and transactions included, recoverable inside every generated file. We therefore write the
changed objects in place of the old ones and rebuild the xref table.

### Rows are cloned from the source

`row.ts` takes the first credit and the first debit from the source's own content stream and changes
only text and coordinates. Colours, font sizes and rules therefore come from the document and are
not repeated in code. Two prototypes are needed because credits are green.

### Anchors must match exactly once

Fields are found by the text the source prints, for example `(Dhr J van Dalen)`. If an anchor is
missing or ambiguous, generation fails instead of producing a wrong statement. All edits are
collected against the original text and applied together, so a value typed by a user can never be
mistaken for an anchor.

### Unchanged input has no special case

Default data goes through the same code as any other data: every field and row is printed again. Only
then is each content stream compared with the original, and an equal stream is not written. The
byte-identical result therefore proves that the layout code reproduces the source exactly. A shortcut
such as "if the input is the default, return the file" would prove nothing.

### Missing glyph data is solved in the content stream

The month heading uses a CID font. The font file contains all Latin glyphs, but the `/W` (widths) and
`/ToUnicode` tables list only letters the source used. "July" would get wrong spacing and could not
be copied as text. Extending those tables would change font objects, so `IdentityHFont` corrects both
in the content stream: `TJ` offsets fix the spacing and `/ActualText` supplies the text.

### Money as integer cents

Floating-point sums drift. Amounts are converted to cents while the input is validated, and converted
back only when printed.

### Validation in two places

- `domain/statement.schema.ts` checks what is true for any statement: IBAN check digits, dates inside
  the period, the sign that belongs to a transaction type.
- `template/renderer.ts` checks what depends on this document: whether the font has the character and
  whether the text fits. Text that does not fit is refused, because silently shortening a bank
  statement is worse than an error.

Both report a `ValidationError` with the path of the field, which the form uses to mark the input.
Unknown fields are refused too. Omitted fields fall back to the source's values, so a misspelled
field would otherwise go unnoticed.

### `public/` outside `src/`

`tsc` compiles TypeScript and copies nothing else. With the form inside `src/`, `npm run dev` would
work and `npm start` would not find it.

### No `Content-Disposition: attachment`

Download managers such as IDM take over responses with that header and hand the page an empty `204`.
The form sets the file name itself, so the header is not needed.
