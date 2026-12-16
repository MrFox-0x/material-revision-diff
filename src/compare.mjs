export function readCsv(source, delimiter) {
  const rows = [];
  let row = [], field = '', state = 'plain';
  const csvError = message => new Error('CSV record ' + (rows.length + 1) + ': ' + message);
  const endField = () => { row.push(field); field = ''; state = 'plain'; };
  const endRow = () => {
    endField();
    rows.push({ cells: row, record: rows.length + 1 });
    row = [];
  };
  const text = source.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (state === 'quoted') {
      if (char === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (char === '"') state = 'closed';
      else field += char;
      continue;
    }
    if (char === delimiter) endField();
    else if (char === '\r' || char === '\n') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      endRow();
    } else if (state === 'closed') throw csvError('Unexpected text after a closing quote.');
    else if (char === '"') {
      if (field) throw csvError('Unexpected quote in an unquoted field.');
      state = 'quoted';
    } else field += char;
  }
  if (state === 'quoted') throw csvError('Unclosed quoted field.');
  if (row.length || field || state === 'closed') endRow();
  return rows.filter(({ cells }) => cells.length > 1 || cells[0].trim());
}

const aliases = [
  ['id', 'id pozycji'], ['description', 'opis'],
  ['unit', 'jednostka'], ['quantity', 'ilość', 'ilosc'],
];

function quantity(value) {
  if (!/^\d{1,15}(?:[.,]\d{1,9})?$/.test(value)) return null;
  const [whole, fraction = ''] = value.split(/[.,]/);
  return BigInt(whole + fraction.padEnd(9, '0'));
}

function formatQuantity(value) {
  const absolute = (value < 0n ? -value : value).toString().padStart(10, '0');
  const fraction = absolute.slice(-9).replace(/0+$/, '');
  return (value < 0n ? '-' : '') + absolute.slice(0, -9) + (fraction ? '.' + fraction : '');
}

export function readMaterials(source, delimiter = ';') {
  const [header, ...rows] = readCsv(source, delimiter);
  if (!header) throw new Error('Missing header.');
  const names = header.cells.map(cell => cell.trim().normalize('NFC').toLowerCase());
  const indices = aliases.map(options => {
    const matches = names.map((name, i) => options.includes(name) ? i : -1).filter(i => i >= 0);
    if (matches.length !== 1) throw new Error('Expected exactly one column for ' + options[0] + '.');
    return matches[0];
  });
  const items = new Map(), invalid = new Set(), seen = new Set(), issues = [];
  for (const { cells, record } of rows) {
    const [id, description, unit, rawQuantity] = indices.map(i => (cells[i] ?? '').trim());
    const amount = quantity(rawQuantity);
    const problems = [];
    if (cells.length !== names.length) problems.push('wrong column count');
    if (!id) problems.push('missing ID');
    if (!unit) problems.push('missing unit');
    if (amount === null) problems.push('invalid or missing quantity');
    if (id && seen.has(id)) problems.push('duplicate ID');
    if (id) seen.add(id);
    if (problems.length) {
      issues.push({ record, id, message: problems.join(', ') });
      if (id) { invalid.add(id); items.delete(id); }
      continue;
    }
    items.set(id, { description, unit, amount });
  }
  return { items, invalid, issues };
}

export function compare(before, after) {
  const changes = [];
  const ids = [...new Set([...before.items.keys(), ...after.items.keys()])].sort();
  for (const id of ids) {
    if (before.invalid.has(id) || after.invalid.has(id)) continue;
    const a = before.items.get(id), b = after.items.get(id);
    const kind = !a ? 'added' : !b ? 'removed' : 'changed';
    const fields = a && b ? ['description', 'unit', 'amount'].filter(key => a[key] !== b[key]) : [];
    if (kind === 'changed' && !fields.length) continue;
    const delta = a && b && a.unit === b.unit ? formatQuantity(b.amount - a.amount) : '';
    changes.push({
      id, kind, fields: fields.map(field => field === 'amount' ? 'quantity' : field).join(','),
      beforeDescription: a?.description ?? '', afterDescription: b?.description ?? '',
      beforeUnit: a?.unit ?? '', afterUnit: b?.unit ?? '',
      beforeQuantity: a ? formatQuantity(a.amount) : '',
      afterQuantity: b ? formatQuantity(b.amount) : '', delta,
    });
  }
  return changes;
}

const columns = ['id', 'kind', 'fields', 'beforeDescription', 'afterDescription', 'beforeUnit',
  'afterUnit', 'beforeQuantity', 'afterQuantity', 'delta'];
export function reportCsv(changes) {
  const cell = value => '"' + String(value).replaceAll('"', '""') + '"';
  const safeText = value => /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/u.test(value) ? "'" + value : value;
  const rows = changes.map(change => columns.map(key => {
    const value = change[key];
    return cell(['id', 'beforeDescription', 'afterDescription', 'beforeUnit', 'afterUnit'].includes(key)
      ? safeText(value) : value);
  }).join(';'));
  return '\uFEFF' + [columns.join(';'), ...rows].join('\r\n') + '\r\n';
}
