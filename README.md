# Nordhaven statement generator

Generates a bank statement by editing `assets/template/source-statement.pdf` in place. Fonts, logo
and structure are kept; unchanged input returns the source file byte for byte.

## Running it

Requires Node.js 20 or later. No other tools are needed.

```sh
npm ci
npm run build
npm start            # http://127.0.0.1:3000, set PORT or HOST to change
```

Open the page, change some fields and click **Generate**.

From the command line:

```sh
npm run generate                                                    # default data, out/statement.pdf
npm run generate -- --input samples/edited.json --output out/edited.pdf
```

For development: `npm run dev` restarts on changes, `npm run check` runs types, lint, formatting and
tests.

### Input

See [samples/edited.json](samples/edited.json). Omitted top-level fields keep the source's value, so
`{}` reproduces the source. Totals and balances are calculated and cannot be entered.

`test/fixtures/sample-input.json` is accepted as supplied. Its first amount (3186.44) differs from
the PDF (3.214,50), so the defaults are taken from the PDF. Its `reference` field is accepted but not
printed, because the source prints no reference.

### Generated examples

- [samples/default.pdf](samples/default.pdf): unchanged input
- [samples/edited.pdf](samples/edited.pdf): other holder, address, period, IBAN and transactions

## Approach

A PDF is a list of numbered objects plus a table (xref) with the position of each. The program:

1. splits the file into objects and keeps each as raw bytes;
2. decompresses the content streams of the pages, which hold the drawing operators;
3. replaces the text operands, and the x position where text is right-aligned;
4. compresses the streams that changed, copies all other objects unchanged and writes a new xref.

Font objects are never decoded and re-encoded, only copied. Rebuilding the page with a PDF library
would instead embed the fonts again, with new subset tags and new object structure, and would lose or
redraw the logo, even if the page looked the same.

The code structure and the reasons behind it are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Questions

**What is a font subset tag, and what would it mean if it changed?**
A subset font normally contains only the glyphs a document uses. Its name then gets a prefix of six
capitals and a plus sign, such as `ARIALX+ArialMT`, so that it is not confused with the full font or
another subset. A different tag means the font was embedded again: the document was rebuilt, not
edited.

**Which bytes did you change, and how did you make sure you didn't touch the font objects?**

- The content streams of pages whose text changed (objects 7, 9 and 10).
- With another number of pages: the page list (object 3), plus added or removed pages.
- The xref offsets, `/Size`, `startxref` and the second half of `/ID`, which identifies the revision.

Fonts are objects 8 and 11 to 20. No code writes to them, and the tests compare their bytes with the
source for 0 to 200 transactions.

**Where does the output differ from the source?**
With unchanged input, nowhere. With changed input, only as listed above. Document metadata, such as
the creation date, keeps the source's values.

**Which tiers did you attempt?**

- **Core:** complete.
- **T2, dynamic transactions:** rows can be added and removed.
- **T3, repagination:** 15 rows on the first page and 19 on later ones, as in the source.
- **T4, validation:** errors per field, derived totals and IBAN check digits.
- **T5, CID headings:** the month heading follows the period or can be entered. The document title and
  bank name are not editable.

## Known limitations

- The editor supports the PDF features this template uses, not every PDF.
- Only characters in the embedded fonts' encoding (Western European) can be printed. Others are
  refused with an error.
- Text that does not fit is refused, not wrapped.
- Only Dutch IBANs and the five transaction types in the source are accepted.
- Transactions are printed in the order given, not sorted by date.
- In a heading with letters the source did not use, copying text relies on `/ActualText`, which a few
  PDF readers ignore.

Next I would make the title editable and add wrapping for long descriptions.

## Verification

Besides the tests, the output was checked with `qpdf --check`, `pdffonts` (same table as the source)
and by comparing rendered pages at 150 dpi (no differences for unchanged input).

## Time spent and use of AI

- **Time spent:** about one hour, from project setup to the first complete version.
- **AI:** Claude Code wrote the code, the tests and this documentation, and ran the checks above. I set
  up the project, rejected the first folder structure, questioned the architecture (MVC or layers) and
  decided to go with layers.
