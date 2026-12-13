# Material Revision Diff

Compare two bills of materials by stable item ID. The report shows additions, removals and changed fields, including quantity changes when units match. It is designed for material takeoffs that arrive as successive spreadsheet exports.

## Run

With Node.js 22 or newer, run this from the repository root. No package installation is required.

```sh
node cli.mjs examples/before.csv examples/after.csv --out example-report.csv
npm test
```

In the example, P01 increases by 25 m, P02 changes from pieces to packages, P03 disappears and P04 is added. The sample data is fictional.

Export both revisions as UTF-8 CSV using the same delimiter. Use `--delimiter comma` or `--delimiter tab` when needed. The default is semicolon. Required columns are `id, description, unit, quantity`. Polish headers `ID pozycji, opis, jednostka, ilość` are also accepted. Extra columns are ignored. IDs are case-sensitive and retain leading zeros. Counts accept a decimal comma or point, with up to 15 integer and 9 fractional digits and no thousands separator.

The tool reads files locally and stops with record-level errors if IDs repeat or required values are invalid. It never overwrites an existing output. A header-only CSV represents an empty list. Reports are semicolon-separated UTF-8 CSV, and formula-like text is escaped for spreadsheet import. When opening a report in a spreadsheet, import the ID column as text to preserve leading zeros.

The report compares supplied values. A qualified person decides whether a unit change or material substitution is acceptable.

## Po polsku

Porównywarka dwóch wersji zestawienia materiałów. Użyj tego samego identyfikatora materiału w obu plikach. Raport pokaże dodane, usunięte i zmienione pozycje. Zmiana jednostki pozostaje widoczna, a różnica ilości jest liczona tylko przy zgodnej jednostce. Zacznij od polecenia z przykładu powyżej.

## Contributing

Report reproducible issues with a small fictional CSV pair and the expected result. See [CONTRIBUTING.md](CONTRIBUTING.md).

Released under the [MIT license](LICENSE).
