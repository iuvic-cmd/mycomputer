// Юнит-тесты чистых функций из index.html (парсеры CSV/JSON, кодировки, Markdown, YAML, даты Excel).
// Запуск:  node tests/test.js
const fs = require('fs'), path = require('path'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const m = /\/\*#PURE-START\*\/([\s\S]*?)\/\*#PURE-END\*\//.exec(html);
if (!m) throw new Error('Не найден блок PURE в index.html');
const names = 'escH extOf joinP dirOf baseOf mimeOf copyName resolveRel decodeBytes encodeText parseCSV stringifyCSV detectDelim cmpCells jsonCheck xmlErrInfo lintYaml mdToHtml colName colIdx refToRC fmtSerial parseDateInput isDateFmt looksNum'.split(' ');
const L = new Function(m[1] + '\nreturn {' + names.join(',') + '};')();

let ok = 0, fail = 0;
const t = (name, fn) => { try { fn(); ok++; } catch (e) { fail++; console.log('✗', name, '\n   ', e.message.split('\n').slice(0, 6).join('\n    ')); } };
const eq = assert.deepStrictEqual;

/* ── CSV ── */
t('csv: простой', () => eq(L.parseCSV('a,b,c\n1,2,3\n', ','), [['a', 'b', 'c'], ['1', '2', '3']]));
t('csv: без финального перевода строки', () => eq(L.parseCSV('a,b\n1,2', ','), [['a', 'b'], ['1', '2']]));
t('csv: CRLF', () => eq(L.parseCSV('a;b\r\n1;2\r\n', ';'), [['a', 'b'], ['1', '2']]));
t('csv: кавычки, разделитель и перенос строки внутри ячейки', () => eq(L.parseCSV('a,"b,1","x\ny"\n"he said ""hi""",2,\n', ','), [['a', 'b,1', 'x\ny'], ['he said "hi"', '2', '']]));
t('csv: пустые поля и хвостовой разделитель', () => eq(L.parseCSV(',,\n,a,', ','), [['', '', ''], ['', 'a', '']]));
t('csv: пустой файл', () => eq(L.parseCSV('', ','), []));
t('csv: пустая строка посередине сохраняется', () => eq(L.parseCSV('a\n\nb\n', ','), [['a'], [''], ['b']]));
t('csv: незакрытая кавычка не ломает разбор', () => eq(L.parseCSV('a,"b\nc', ','), [['a', 'b\nc']]));
t('csv: кавычка в середине поля — обычный символ', () => eq(L.parseCSV('5" pipe,x\n', ','), [['5" pipe', 'x']]));
t('csv: tsv', () => eq(L.parseCSV('a\tb\n1\t2\n', '\t'), [['a', 'b'], ['1', '2']]));
t('csv: stringify экранирует', () => eq(L.stringifyCSV([['a', 'b,c', 'd"e', 'f\ng'], ['', '1', '2', '3']], ',', '\r\n', true), 'a,"b,c","d""e","f\ng"\r\n,1,2,3\r\n'));
t('csv: круговой обход (round-trip)', () => {
  const src = 'Имя;Город;Заметка\r\n"Иван; П.";Москва;"строка1\r\nстрока2"\r\nМария;"Санкт-Петербург";"""цитата"""\r\n';
  eq(L.stringifyCSV(L.parseCSV(src, ';'), ';', '\r\n', true), src.replace('"Санкт-Петербург"', 'Санкт-Петербург'));
});
t('csv: stringify без финального перевода строки', () => eq(L.stringifyCSV([['a'], ['b']], ',', '\n', false), 'a\nb'));
t('csv: определение разделителя ;', () => eq(L.detectDelim('a;b;c\n1,5;2,5;3\n4;5;6\n'), ';'));
t('csv: определение разделителя ,', () => eq(L.detectDelim('a,b,c\n1.5,2,3\n4,5,6\n'), ','));
t('csv: определение разделителя таб', () => eq(L.detectDelim('a\tb\tc\n1,5\t2\t3\n4\t5\t6\n'), '\t'));
t('csv: разделитель в кавычках не считается', () => eq(L.detectDelim('"a;b";c\n"1;2";3\n"x;y";z\n'), ';'));
t('csv: одна колонка → подсказка', () => eq(L.detectDelim('a\nb\nc\n', ';'), ';'));
t('csv: сортировка — числа как числа', () => eq(['10', '9', '2', '1,5', ''].sort(L.cmpCells), ['1,5', '2', '9', '10', '']));
t('csv: сортировка — русский текст и пустые в конце', () => eq(['яблоко', 'Арбуз', '', 'банан', 'file10', 'file2'].sort(L.cmpCells), ['Арбуз', 'банан', 'яблоко', 'file2', 'file10', '']));

/* ── Кодировки ── */
const b1251 = Uint8Array.from([0xCF, 0xF0, 0xE8, 0xE2, 0xE5, 0xF2, 0x2C, 0x20, 0xEC, 0xE8, 0xF0, 0x21]); // «Привет, мир!»
t('enc: windows-1251 определяется', () => { const r = L.decodeBytes(b1251); eq(r.enc, 'windows-1251'); eq(r.text, 'Привет, мир!'); });
t('enc: UTF-8 без BOM', () => { const r = L.decodeBytes(new TextEncoder().encode('Привет')); eq([r.enc, r.bom, r.text], ['utf-8', false, 'Привет']); });
t('enc: UTF-8 c BOM', () => { const r = L.decodeBytes(Uint8Array.from([0xEF, 0xBB, 0xBF, 0x61, 0x62])); eq([r.enc, r.bom, r.text], ['utf-8', true, 'ab']); });
t('enc: UTF-16LE c BOM', () => { const r = L.decodeBytes(Uint8Array.from([0xFF, 0xFE, 0x3F, 0x04, 0x61, 0x00])); eq([r.enc, r.bom, r.text], ['utf-16le', true, 'пa']); });
t('enc: 1251 round-trip', () => { const e = L.encodeText('Привет, мир!', 'windows-1251'); eq(Array.from(e.bytes), Array.from(b1251)); eq(e.lost, 0); });
t('enc: 1251 полный алфавит и «№», «ё»', () => { const s = 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдеёжзийклмнопрстуфхцчшщъыьэюя№«»—'; const e = L.encodeText(s, 'windows-1251'); eq(e.lost, 0); eq(L.decodeBytes(e.bytes).text, s); });
t('enc: 1251 — непредставимые символы считаются', () => { const e = L.encodeText('a😀b→', 'windows-1251'); eq(e.lost, 2); eq(Array.from(e.bytes), [0x61, 0x3F, 0x62, 0x3F]); });
t('enc: UTF-8 BOM при записи', () => eq(Array.from(L.encodeText('a', 'utf-8', true).bytes), [0xEF, 0xBB, 0xBF, 0x61]));
t('enc: UTF-16 round-trip', () => { for (const en of ['utf-16le', 'utf-16be']) { const e = L.encodeText('Тест ab', en, true); const r = L.decodeBytes(e.bytes); eq([r.enc, r.bom, r.text], [en, true, 'Тест ab']); } });
t('enc: CSV в 1251 с BOM=false через весь цикл', () => { const csv = 'Имя;Возраст\nИгорь;30\n'; const e = L.encodeText(csv, 'windows-1251'); const r = L.decodeBytes(e.bytes); eq(r.enc, 'windows-1251'); eq(L.parseCSV(r.text, ';'), [['Имя', 'Возраст'], ['Игорь', '30']]); });

/* ── JSON ── */
t('json: валидный', () => { for (const s of ['{}', '[]', '{"a":[1,2,{"b":null}],"c":"\\u00e9\\n","d":-1.5e+3,"e":true}', '  [ 1 , 2 ]  ', '"x"', '0', 'null']) eq(L.jsonCheck(s).ok, true, s); });
t('json: пустой файл', () => eq(L.jsonCheck('  ').ok, false));
const jerr = (s, line, col) => { const r = L.jsonCheck(s); eq(r.ok, false, s); eq([r.line, r.col], [line, col], s + ' → ' + JSON.stringify(r)); };
t('json: лишняя запятая в объекте', () => jerr('{\n  "a": 1,\n}', 3, 1));
t('json: лишняя запятая в массиве', () => jerr('[1,\n2,\n]', 3, 1));
t('json: пропущена запятая', () => jerr('{\n "a": 1\n "b": 2\n}', 3, 2));
t('json: одинарные кавычки', () => jerr("{'a': 1}", 1, 2));
t('json: не закрыта строка', () => jerr('{"a": "abc', 1, 7));
t('json: не закрыта скобка', () => { const r = L.jsonCheck('{"a": [1, 2]'); eq(r.ok, false); eq(r.line, 1); });
t('json: лишние данные', () => jerr('{} x', 1, 4));
t('json: ведущий ноль', () => eq(L.jsonCheck('{"a": 01}').ok, false));
t('json: комментарии недопустимы', () => eq(L.jsonCheck('{"a":1 // c\n}').ok, false));
t('json: NaN недопустим', () => eq(L.jsonCheck('[NaN]').ok, false));
t('json: номер строки с CRLF считается верно', () => jerr('{\r\n"a":1,\r\n"b":}', 3, 5));
t('json: согласован с JSON.parse', () => { for (const s of ['{"a":1}', '[1,]', '{"a":}', '[1 2]', '{"a" 1}', '"\\x"', '[-]', '{"a":1}}', '[.5]', '[1.]', '"a\tb"']) { let ref = true; try { JSON.parse(s); } catch { ref = false; } eq(L.jsonCheck(s).ok, ref, s); } });

/* ── XML-ошибка, YAML ── */
t('xml: разбор текста ошибки', () => eq(L.xmlErrInfo('error on line 3 at column 7: Opening and ending tag mismatch').line, 3));
t('yaml: корректный', () => eq(L.lintYaml('a: 1\nb:\n  - x\n  - y: 2\n    z: 3\nc: "q"\nd: |\n    text: not a key\n    more\ne: [1,\n  2]\n'), []));
t('yaml: табуляция', () => eq(L.lintYaml('a:\n\tb: 1\n').map(e => e.line), [2]));
t('yaml: дубли ключей', () => eq(L.lintYaml('a: 1\nb: 2\na: 3\n').map(e => e.line), [3]));
t('yaml: одинаковые ключи на разных уровнях — не ошибка', () => eq(L.lintYaml('a:\n  x: 1\nb:\n  x: 2\n'), []));
t('yaml: лишний отступ', () => eq(L.lintYaml('a: 1\n    b: 2\n').map(e => e.line), [2]));
t('yaml: сбитый уровень отступа', () => eq(L.lintYaml('a:\n    b: 1\n  c: 2\n').map(e => e.line), [3]));
t('yaml: незакрытая кавычка', () => eq(L.lintYaml('a: "abc\nb: 1\n').map(e => e.line), [1]));
t('yaml: апостроф в слове — не кавычка', () => eq(L.lintYaml("a: it's fine\nb: 'ok'\n"), []));
t('yaml: комментарии и документы', () => eq(L.lintYaml('# c\n---\na: 1 # x\n---\na: 2\n'), []));

/* ── Markdown ── */
t('md: заголовки, списки, выделение', () => { const h = L.mdToHtml('# Заг\n\ntext **bold** и *it* и `code`\n\n- a\n- b\n  - c\n\n1. x\n2. y\n'); for (const s of ['<h1>Заг</h1>', '<strong>bold</strong>', '<em>it</em>', '<code>code</code>', '<ul>', '<ol>']) assert.ok(h.includes(s), s + '\n' + h); eq((h.match(/<ul>/g) || []).length, 2); });
t('md: HTML экранируется (XSS)', () => { const h = L.mdToHtml('<script>alert(1)</script> <img src=x onerror=alert(1)>\n\n[x](javascript:alert(1)) [ok](https://a.b/?q=1&r=2)'); assert.ok(!/<script|<img/.test(h), h); assert.ok(!/href="javascript/.test(h), h); assert.ok(h.includes('href="https://a.b/?q=1&amp;r=2"'), h); });
t('md: код-блок не интерпретируется', () => { const h = L.mdToHtml('```js\n# not heading **x**\n```\n'); assert.ok(h.includes('<pre><code># not heading **x**</code></pre>'), h); });
t('md: таблица', () => { const h = L.mdToHtml('| a | b |\n|---|:-:|\n| 1 | 2 |\n'); assert.ok(h.includes('<th>a</th>') && h.includes('<td style="text-align:center">2</td>'), h); });
t('md: цитата и hr', () => { const h = L.mdToHtml('> q\n\n---\n'); assert.ok(h.includes('<blockquote>') && h.includes('<hr>'), h); });
t('md: чек-лист', () => { const h = L.mdToHtml('- [ ] a\n- [x] b\n'); assert.ok(h.includes('☐ a') && h.includes('☑ b'), h); });

/* ── Пути, имена ── */
t('path: resolveRel', () => { eq(L.resolveRel('disk:/a/b', 'x.css'), 'disk:/a/b/x.css'); eq(L.resolveRel('disk:/a/b', '../c/y.js?v=1'), 'disk:/a/c/y.js'); eq(L.resolveRel('disk:/', './i%20m.png'), 'disk:/i m.png'); eq(L.resolveRel('disk:/a', '../../x'), null); eq(L.resolveRel('disk:/a', 'https://x/y.css'), null); eq(L.resolveRel('disk:/a', '//cdn/x.js'), null); eq(L.resolveRel('disk:/a', '/abs.css'), null); eq(L.resolveRel('app:/', 'z.txt'), 'app:/z.txt'); });
t('path: dirOf/baseOf', () => { eq(L.dirOf('disk:/a/b.txt'), 'disk:/a'); eq(L.dirOf('disk:/b.txt'), 'disk:/'); eq(L.baseOf('disk:/a/b.txt'), 'b.txt'); });
t('path: copyName', () => { eq(L.copyName('a.xlsx', new Set()), 'a — копия.xlsx'); eq(L.copyName('a.xlsx', new Set(['a — копия.xlsx'])), 'a — копия 2.xlsx'); eq(L.copyName('noext', new Set(), 'оригинал'), 'noext — оригинал'); });
t('mime', () => { eq(L.mimeOf('a.XLSX'), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); eq(L.mimeOf('a.unknown'), 'application/octet-stream'); });

/* ── Excel ── */
t('xlsx: имена столбцов', () => { eq([0, 25, 26, 27, 701, 702].map(L.colName), ['A', 'Z', 'AA', 'AB', 'ZZ', 'AAA']); eq(['A', 'Z', 'AA', 'ZZ', 'AAA'].map(L.colIdx), [0, 25, 26, 701, 702]); eq(L.refToRC('C12'), {r: 11, c: 2}); eq(L.refToRC('x'), null); });
t('xlsx: серийная дата', () => { eq(L.fmtSerial(45292), '01.01.2024'); eq(L.fmtSerial(45292.5), '01.01.2024 12:00'); eq(L.fmtSerial(0.75), '18:00'); eq(L.parseDateInput('01.01.2024'), 45292); eq(L.parseDateInput('2024-01-01 12:00'), 45292.5); eq(L.parseDateInput('31.02.2024'), null); eq(L.parseDateInput('abc'), null); eq(L.parseDateInput(L.fmtSerial(45678.25)), 45678.25); });
t('xlsx: форматы дат', () => { eq(L.isDateFmt(14), true); eq(L.isDateFmt(2), false); eq(L.isDateFmt(164, 'dd.mm.yyyy'), true); eq(L.isDateFmt(165, '0.00'), false); eq(L.isDateFmt(166, '"руб" #,##0'), false); eq(L.isDateFmt(167, 'General'), false); eq(L.isDateFmt(168, '[$-419]d mmmm yyyy'), true); });
t('xlsx: looksNum', () => { eq(['12', '-1,5', '1e3', '007', 'abc', '', '1234567890123456', '0.5'].map(L.looksNum), [true, true, true, false, false, false, false, true]); });

console.log(`\nТесты: ${ok} прошли, ${fail} упали`);
process.exit(fail ? 1 : 0);
