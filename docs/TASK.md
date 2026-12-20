# Take-home task — Faithful PDF statement generator

## The challenge

You are given one PDF: **`source-statement.pdf`** — a bank account statement (a fictional bank,
"Nordhaven Bank"; see *About the document* at the bottom).

Build a small tool that **regenerates this statement from input data** (account holder, address,
statement period, IBAN, opening balance, and a list of transactions) and produces a **new PDF that
is faithful to the original**.

Alongside it, build a **simple web form**: a page where someone fills in the fields, clicks
**Generate**, and gets the resulting PDF back. Nothing fancy — a plain form that we can actually use.

## The one rule that matters most

> **You must edit the existing PDF in place. You may not rebuild it from scratch.**

The fonts in this document are **embedded, subset CID fonts**, and there is a **vector logo** and
other structure that must come through **unchanged**. If you load the data into a PDF *library* and
"draw" a fresh document (e.g. `pdf-lib`, `reportlab`, `pdfkit`, `jsPDF`, a HTML-to-PDF renderer,
etc.), you will **re-embed or drop those fonts and lose the structure** — even though the result may
*look* identical on screen. That is exactly the failure mode this task is testing for, and it will
not pass.

Instead, treat the source PDF as the thing you **modify**: open it, find the text you need to
change, and rewrite only those bytes, leaving every font object, image and the overall object
structure intact.

**A note on the fonts in this document (this shapes the difficulty).** The statement deliberately
mixes two kinds of embedded font:

- **Most of the text** — the account holder, address, period, IBAN, the balances box and the whole
  transaction table — is set in a **standard (WinAnsi) embedded font**. In the content stream this
  text appears as **readable strings** (e.g. `(van Dalen)`), so you can find and rewrite it directly.
  **All the Core fields below live in this font.** This is the main task.
- **A few headings** — the document title, the bank name in the logo, and the big month heading
  (e.g. "September 2026") — are set in a **CID / Identity-H embedded font**. In the content stream
  this text is **glyph IDs, not characters** (e.g. `<00360048...>`), so editing it means mapping
  characters to glyph IDs via the embedded font. **You do not need to touch these for Core** — but
  editing them is a bonus (see T4 below).

There are good tools for this. One we like is **qpdf's JSON mode**
(`qpdf --json-output` / `qpdf --json-input`), which lets you explode a PDF to editable JSON, change
content, and reassemble it without touching the fonts. You are **not required** to use qpdf — mutool,
direct content-stream editing, or anything else that preserves the originals is fine — but you should
be able to explain *why* your approach keeps the fonts and structure byte-for-byte.

## What you're given

- `source-statement.pdf` — the statement to reproduce (3 pages, 49 transactions).
- `sample-input.json` — an example of the input shape your tool should accept. You may refine the
  exact JSON structure; just cover at least those fields.

## Core requirements (this is what we grade)

1. **Faithful generation.** Given input data, produce a PDF where the editable text is replaced and
   **the embedded fonts and document structure are preserved** (the original font objects survive;
   the logo stays vector). Feeding in the **default / unchanged data must reproduce the source PDF**
   essentially byte-for-byte.
2. **Editable fields.** At minimum: account holder (prefix / first / last name), address, statement
   period, IBAN, opening balance, and the transactions (date, name, type, amount, description).
3. **A simple HTML form** served by a small backend: fill in the fields → **Generate** → download the
   generated PDF. Keep it simple; it only has to work.
4. **A README** (see *What to deliver*).

A clean, correct **Core** submission is a **pass**. We would much rather see Core done with real
fidelity than every bonus below done sloppily.

## Bonus tiers (nice to have, in rough order of value)

These are where the harder, more interesting work is. Attempt what you can in the time; partial is
fine, and it is completely OK to not reach these.

- **T2 — Dynamic transactions.** The number of transactions is variable. The form lets you add/remove
  rows and the table re-flows correctly.
- **T3 — Repagination.** Enough transactions spill onto additional pages (and fewer collapse onto
  fewer pages); page chrome and the **"Pagina N van M"** footer update accordingly.
- **T4 — Validation & consistency.** Per-field validation with helpful errors; the derived numbers
  stay consistent (Totaal bij / Totaal af / Eindsaldo and the per-row running balance recompute from
  the transactions); the IBAN has valid check digits.
- **T5 — Edit the CID headings (the hard one).** Make the **month heading** (and, if you like, the
  document title / bank name) editable too — i.e. edit text set in the **CID / Identity-H font** by
  remapping characters to glyph IDs through the embedded font. This is the genuinely tricky part and
  is worth real credit even if only partly working; it is completely fine to skip it.

## How we'll judge it

We will run your tool and **check fidelity ourselves** — you don't need to prove it to us in the
README. Concretely, we look at whether, for unchanged input, the output's **fonts are identical to
the source** (same names, still embedded, same subset tags), the structure is intact, and the pages
render pixel-for-pixel like the original; and whether edited fields come out correct and well-placed.

**You can check your own work the same way we will** (optional, but these are the tools we use):

- `qpdf --check output.pdf` — structural sanity.
- `pdffonts source-statement.pdf` and `pdffonts output.pdf` — the font tables should match
  (names, "emb"/"sub" columns, and the `XXXXXX+` subset tags). If the fonts disappear, change name,
  or lose their subset tags, you've rebuilt the document instead of editing it.
- `mutool draw -r 150 -o page-%d.png file.pdf` to rasterise, then
  `magick compare -metric AE source-N.png output-N.png diff-N.png` per page — for unchanged input the
  difference should be ~zero pixels.

(`qpdf`, `pdffonts`/poppler, `mutool`/mupdf and ImageMagick are all free; install whatever you need.)

## Using AI

**Using AI tools (Claude, Copilot, agents, whatever you use day to day) is allowed and encouraged** —
we use them too. There is exactly one condition:

> **You must fully understand and be able to explain everything you submit.**

We will ask. In your README — and in a short follow-up conversation if we move forward — be ready to
explain *why* regenerating the PDF would fail, what your approach does to keep the fonts intact, what
a subset tag is, and where (if anywhere) your output differs from the source.

## What to deliver

Send us a **zip that includes the `.git` history** (we like to see how you worked), containing:

1. **Your source code** and clear **run instructions** in the README (exact setup + commands).
2. **The generated PDFs**: one from the **default/unchanged** input, and one with **a few fields
   changed** so we can see editing working.
3. A short **README** with:
   - How to run it.
   - Your approach, and specifically **why it preserves the fonts/structure** (and why a
     rebuild-from-scratch approach would not).
   - Short answers to: *What is a font subset tag, and what would it mean if it changed?* ·
     *Which bytes did you change, and how did you make sure you didn't touch the font objects?* ·
     *Which tiers did you attempt, and what are the known limitations?*
   - **Honest time spent**, and which parts AI helped with.

If we move forward, we'll ask you to walk us through your submission in the next interview — run it,
change a field live, and explain how it works and why the fonts stay intact. So build something you
can stand behind and explain, not just hand over.

Please **don't** include real personal data, and don't re-host the sample document publicly.

## Scope & time

Aim for **about a day**. The intended split: most of your time on a solid **Core** (faithful
generation + a working form), then as much of the bonus tiers as you can reach. We are explicitly
**not** expecting all four tiers in a day, and we are not scoring you on polish or styling of the
form. Submit what you have, and use the README to tell us what you'd do next.

## About the document

`source-statement.pdf` is **entirely fictional**. "Nordhaven Bank", the account holder, the IBAN and
every transaction are invented for this exercise; it is not a real bank or a real person's statement.
Treat it only as test input.

Good luck — we're looking forward to seeing how you think about this.
