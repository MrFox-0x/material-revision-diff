import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readMaterials, compare, reportCsv } from '../src/compare.mjs';

const table = (...rows) => readMaterials(['id;description;unit;quantity', ...rows].join('\n'));

test('matches stable IDs independently of order, with exact decimal arithmetic', () => {
  const result = compare(table('001;Wire;m;0,1', 'B;Clip;pcs;1'),
    table('B;Clip;pcs;1', '001;Wire;m;0.3'));
  assert.equal(result.length, 1);
  assert.equal(result[0].id, '001');
  assert.equal(result[0].delta, '0.2');
});

test('reports addition, removal and unit change without conversion', () => {
  const result = compare(table('A;Clip;pcs;10', 'B;Wire;m;1'),
    table('A;Clip;pack;2', 'C;Bracket;pcs;1'));
  assert.deepEqual(result.map(x => [x.id, x.kind, x.delta]),
    [['A', 'changed', ''], ['B', 'removed', ''], ['C', 'added', '']]);
});

test('rejects invalid quantities, ambiguous headers and malformed quoting', () => {
  const data = table('A;Cable;m;1', 'A;Cable;m;2', 'B;Clip;pcs;2,3.0', 'C;Clip;;1');
  assert.deepEqual(data.issues.map(x => x.id), ['A', 'B', 'C']);
  assert.equal(data.items.size, 0);
  assert.throws(() => readMaterials('id;id pozycji;description;unit;quantity'), /exactly one/);
  assert.throws(() => table('D;"open;m;1'), /Unclosed/);
});

test('reads spreadsheet CSV and neutralizes formula-like report text', () => {
  const before = readMaterials('\uFEFFid,opis,jednostka,ilość\r\nA,"tekst, ""cytat""\r\n2",szt,1', ',');
  assert.equal(before.items.get('A').description, 'tekst, "cytat"\r\n2');
  const after = table('A;=2+2;szt;0');
  const output = reportCsv(compare(before, after));
  assert.ok(output.includes('"\'=2+2"'));
  assert.ok(output.includes('"-1"'));
});

test('runs the distributed example through the command line', () => {
  const result = spawnSync(process.execPath, ['cli.mjs', 'examples/before.csv', 'examples/after.csv'],
    { cwd: new URL('../', import.meta.url), encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /"P01".*"100";"125";"25"/);
  assert.match(result.stdout, /"P02".*"pcs";"pack";"10";"2";""/);
});

test('Polish headers accept decomposed accents without changing material IDs or descriptions', () => {
  const header = 'ID pozycji;Opis;Jednostka;ILOŚĆ'.normalize('NFD');
  const id = 'Ś1'.normalize('NFD'), description = 'Taśma'.normalize('NFD');
  const data = readMaterials(header + '\n' + id + ';' + description + ';m;1,20\nŚ1;X;m;3');
  assert.deepEqual(data.issues, []);
  assert.equal(data.items.size, 2);
  assert.equal(data.items.get(id).description, description);
  assert.equal(data.items.get(id).amount, 1200000000n);
  assert.throws(() => readMaterials(header + ';ilość'), /exactly one column for quantity/);
});

test('quote errors identify the CSV record even after a multiline description', () => {
  const valid = 'A;"Line one\r\nLine two";m;2';
  for (const [row, expected] of [
    ['B;"Clip;pcs;1', /CSV record 3: Unclosed/],
    ['B;Cl"ip;pcs;1', /CSV record 3: Unexpected quote/],
    ['B;"Clip"x;pcs;1', /CSV record 3: Unexpected text/],
  ]) assert.throws(() => table(valid, row), expected);
});
