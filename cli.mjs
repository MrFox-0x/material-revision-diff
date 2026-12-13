import { readFile, stat, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { readMaterials, compare, reportCsv } from './src/compare.mjs';

const usage = 'node cli.mjs OLD.csv NEW.csv [--delimiter semicolon|comma|tab] [--out NEW-report.csv]';
const delimiters = { semicolon: ';', comma: ',', tab: '\t' };

async function load(path, delimiter) {
  try {
    const info = await stat(path);
    if (!info.isFile() || info.size > 5_000_000) throw new Error('Expected a file of at most 5 MB.');
    const bytes = await readFile(path);
    return readMaterials(new TextDecoder('utf-8', { fatal: true }).decode(bytes), delimiter);
  } catch (error) {
    throw new Error(path + ': ' + error.message);
  }
}

try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { help: { type: 'boolean' }, out: { type: 'string' },
      delimiter: { type: 'string', default: 'semicolon' } },
  });
  if (values.help) console.log(usage);
  else {
    if (positionals.length !== 2 || !Object.hasOwn(delimiters, values.delimiter))
      throw new Error(usage);
    const snapshots = await Promise.all(positionals.map(path => load(path, delimiters[values.delimiter])));
    const issues = snapshots.flatMap((snapshot, i) => snapshot.issues.map(issue =>
      positionals[i] + ' record ' + issue.record + ' ' + JSON.stringify(issue.id) + ': ' + issue.message));
    if (issues.length) throw new Error(issues.join('\n') + '\nCorrect the source copies and retry.');
    const report = reportCsv(compare(...snapshots));
    if (values.out) await writeFile(values.out, report, { flag: 'wx' });
    else process.stdout.write(report);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
