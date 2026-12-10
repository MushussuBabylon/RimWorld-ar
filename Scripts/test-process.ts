// Tests for the build-time text pipeline, in particular the WordInfo table handling.
//
// The shipped translation is shaped (Arabic presentation forms) and reordered into visual order by
// Scripts/process.ts. That is right for ordinary strings, but a WordInfo line is `key; value`: reversing the
// whole line would move the value in front of the key and disable the table. These tests pin that behaviour
// down so a future change to process.ts cannot silently break the language worker's lookup data.
//
// Run: npm run test:process

import { processText, processWordInfoText, isWordInfoFile } from './process';

let passed = 0;
const failures: string[] = [];

function check(name: string, condition: boolean, detail?: string): void {
  if (condition) {
    passed++;
    return;
  }
  failures.push(detail ? `${name} (${detail})` : name);
}

function equals(name: string, expected: string, actual: string): void {
  check(name, expected === actual, `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

// --- isWordInfoFile ---------------------------------------------------------------------------------------

check('detects WordInfo tables', isWordInfoFile('Data/Core/Languages/Arabic/WordInfo/Plural.txt'));
check('detects nested WordInfo tables', isWordInfoFile('Mods/X/Languages/Arabic/WordInfo/Gender/Male.txt'));
check('detects Windows paths', isWordInfoFile('Data\\Core\\Languages\\Arabic\\WordInfo\\Dual.txt'));
check('ignores other txt files', !isWordInfoFile('Data/Core/Languages/Arabic/Strings/Words/Terrain.txt'));
check('ignores xml files', !isWordInfoFile('Data/Core/Languages/Arabic/WordInfo/Plural.xml'));

// --- field-by-field processing ---------------------------------------------------------------------------

const key = processText('دواء');
const plural = processText('أدوية');
const line = processWordInfoText('دواء; أدوية');

equals('key is shaped and reordered like a label', key, processText('دواء'));
equals('value is shaped and reordered like a label', plural, processText('أدوية'));

const fields = line.split(';').map((f) => f.trim());
check('line still has exactly two fields', fields.length === 2, JSON.stringify(line));
equals('key stays first', key, fields[0]);
equals('value stays second', plural, fields[1]);

check(
  'a whole-line processText would have produced a different (broken) order',
  processText('دواء; أدوية') !== line,
  JSON.stringify(processText('دواء; أدوية'))
);

// --- multiple lines and no-Arabic lines ------------------------------------------------------------------

const twoLines = processWordInfoText('دواء; أدوية\nمكون; مكونات');
check('line count is preserved', twoLines.split('\n').length === 2, JSON.stringify(twoLines));
const twoLineKeys = twoLines.split('\n').map((l) => l.split(';')[0].trim());
equals('first key stays first', processText('دواء'), twoLineKeys[0]);
equals('second key stays first', processText('مكون'), twoLineKeys[1]);

check('trailing newline is preserved', processWordInfoText('دواء; أدوية\n').endsWith('\n'));
check(
  'CRLF is preserved',
  processWordInfoText('دواء; أدوية\r\n').endsWith('\r\n'),
  JSON.stringify(processWordInfoText('دواء; أدوية\r\n'))
);

equals('Latin-only lines are untouched', 'medicine; medicines', processWordInfoText('medicine; medicines'));
equals('empty input stays empty', '', processWordInfoText(''));

// --- gender forms ----------------------------------------------------------------------------------------

const gendered = processWordInfoText('ممرض; ممرضون; ممرضون; ممرضات');
const genderedFields = gendered.split(';').map((f) => f.trim());
check('gendered row keeps four fields', genderedFields.length === 4, JSON.stringify(gendered));
equals('gendered row key stays first', processText('ممرض'), genderedFields[0]);
equals('gendered masculine form', processText('ممرضون'), genderedFields[2]);
equals('gendered feminine form', processText('ممرضات'), genderedFields[3]);

// --- comments --------------------------------------------------------------------------------------------

equals(
  'comment lines are left alone (the game logs them as parse errors, the build does not create them)',
  '// ThingDef',
  processWordInfoText('// ThingDef')
);

// --- result ----------------------------------------------------------------------------------------------

console.log(`Passed: ${passed}`);
if (failures.length > 0) {
  console.log(`Failed: ${failures.length}`);
  for (const failure of failures) console.log(`  - ${failure}`);
  process.exit(1);
}
console.log('All pipeline tests passed.');
