import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {unpackNames} from '../dist/names.mjs';

const data=file=>readFileSync(new URL('../dist/data/'+file,import.meta.url));
const years=JSON.parse(data('status.json')).trade_years;
assert.ok(years.length);
for (const year of years) {
  const base='names-'+year;
  const packed=data(base+'.compact.gz');
  const decoded=unpackNames(JSON.parse(gunzipSync(packed)));
  const raw=JSON.parse(data(base+'.json'));
  // Compare the complete sequence without printing millions of characters on failure.
  assert.ok(JSON.stringify(decoded)===JSON.stringify(raw),base+' lookup order or contents changed');
  console.log(year, Object.keys(raw).length, 'labels,', packed.length, 'bytes');
  if (packed.length>3000000) console.warn('::warning::'+base+' lookup exceeds 3 MB');
}
