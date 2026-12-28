const test = require('node:test');
const assert = require('node:assert/strict');
const {plan, readCSV} = require('./door27.js');
const date = '2026-06-13';
const visit = (address, status = 'follow up', day = date) => ({address, status, date:day});
const example = rows => plan(rows, date);
test('includes the target day, puts late visits first and separates future requests', () => {
  const list = example([visit('2 Hill'), visit('9 Hill','follow up','2026-06-12'), visit('3 Hill','follow up','2026-06-14')]);
  assert.deepEqual(list.due.map(row => row.address), ['9 Hill','2 Hill']);
  assert.equal(list.later[0].address, '3 Hill');
});
test('do not knock overrides a later follow-up for the same address', () => {
  const result = example([visit('27 Cedar Street', 'do-not-knock'), visit(' 27 CEDAR  St. ')]);
  assert.equal(result.blocked, 1);
  assert.equal(result.due.length, 0);
});
test('keeps apartments distinct', () => {
  const list = example([visit('27 Oak Rd Apt 2', 'do not knock'), visit('27 Oak Road Apt 3')]);
  assert.equal(list.due.length, 1);
});
test('rescheduled and completed visits drop out of the daily list', () => {
  const list = example([visit('1 Elm'), visit('1 Elm','booked'), visit('2 Elm'), visit('2 Elm','closed'), visit('3 Elm'), visit('3 Elm', 'follow up', '2026-06-19')]);
  assert.equal(list.finished, 2);
  assert.equal(list.later.length, 1);
  assert.deepEqual(list.due, []);
});
test('reads spreadsheet quotes, line breaks, punctuation and reordered columns', () => {
  const rows = readCSV('\uFEFFdate,Status,Address,note\r\n2026-06-13,Follow Up,"27 Hill, Unit 7","He said ""Saturday,""\r\nafter 2."\r\n');
  assert.equal(example(rows).due[0].note,'He said "Saturday,"\nafter 2.');
});
test('rejects incomplete CSVs and unknown statuses instead of guessing', () => {
  assert.throws(() => readCSV('address,date\na,b'), /Missing column/);
  assert.throws(() => readCSV('address,date,status\na,b,"z'), /closing/);
  assert.throws(() => example([visit('Elm','follow')]), /Record 2/);
});
test('checks calendar dates including leap years', () => {
  assert.throws(() => example([visit('Elm','follow up','2026-02-29')]), /date/);
  assert.equal(example([visit('Elm','follow up','2024-02-29')]).due.length, 1);
});
test('one thousand fictional addresses with opt-outs, duplicate visits and bookings', () => {
  const records = ['address,status,date,note'];
  for (let n = 1; n <= 1000; n++) {
    if (n <= 100) records.push(n + ' Demo Street,do not knock,,');
    records.push(n + ' Demo St.,follow up,2026-06-13,Afternoon');
    if (n > 100 && n <= 200) records.push(n + ' Demo St,booked,,');
    if (n > 200 && n <= 300) records.push(n + ' Demo St,follow up,2026-06-14,');
  }
  const list = example(readCSV(records.join('\n')));
  assert.equal(list.unique, 1000);
  assert.equal(list.blocked, 100);
  assert.equal(list.finished, 100);
  assert.equal(list.later.length, 100);
  assert.equal(list.due.length, 700);
  assert.ok(list.due.every(row => parseInt(row.address, 10) > 300));
});

const {writeCSV,hasOptOut,addressKey} = require('./door27.js');
const timed = {...visit('27 Demo Street'), after:'14:00'};
test('keeps an after-2 request off the list at 1:59 and shows it at 2:00', () => {
  assert.equal(plan([timed],date,'13:59').later.length,1);
  assert.equal(plan([timed],date,'13:59').due.length,0);
  assert.equal(plan([timed],date,'14:00').due.length,1);
});
test('a missed appointment needs a new time before a visit', () => {
  const result = plan([timed],'2026-06-14','15:00');
  assert.equal(result.missed.length,1);
  assert.equal(result.due.length,0);
  const next = plan([timed,{...timed,date:'2026-06-14'}],'2026-06-14','15:00');
  assert.equal(next.due.length,1);
  assert.equal(next.missed.length,0);
});
test('rejects ambiguous or invalid times', () => {
  for(const after of ['2 pm','24:00','13:60','2:00','7ish']) {
    assert.throws(()=>example([{...timed,after}]),/HH:MM/);
    assert.throws(()=>plan([],date,after),/HH:MM/);
  }
});
test('the same unit stays blocked across address formats and repeat visits', () => {
  const opt = visit('27 Demo Street, Apartment 5B','do_not_knock');
  for(const addr of ['27 DEMO St. #5B', '27 Demo St Unit 5b','27 Demo Street Apt. 5B','27 Demo St Apt #5B']){
    assert.equal(hasOptOut([opt], addr),true);
    assert.equal(example([opt,visit(addr)]).due.length,0);
  }
  assert.equal(hasOptOut([opt],'27 Demo Street, Apt 5A'),false);
  assert.notEqual(addressKey('27 Unity'),addressKey('27 Unit Y'));
});
test('round-trips notes and opt-outs through CSV', () => {
  const entries=[{...timed,note:'She said "yes",\ntry later'},visit('4 A','do not knock'),visit('4 A')];
  const rows=readCSV(writeCSV(entries));
  assert.deepEqual(example(rows),example(entries));
});
test('neutralizes common formula prefixes when exporting', () => {
  for(const char of ['=','+','-','@']) {
    const item = {...timed,note:'  '+char+'example'};
    assert.equal(readCSV(writeCSV([item]))[0].note, "'"+char+'example');
  }
});
test('an agenda change cannot roll back an opt-out', () => {
  const log=[timed,visit('27 Demo St', 'do not knock'),timed];
  assert.equal(plan(log,'2026-06-12').later.length,0);
  assert.equal(plan(log,date).due.length,0);
  assert.equal(plan(log,'2026-06-14').missed.length,0);
});
test('bundled demo matches the documented walkthrough', () => {
  const fs = require('node:fs');
  const read = name => fs.readFileSync(require('node:path').join(__dirname,name),'utf8');
  const csv = read('sample.csv').replace(/\r\n/g,'\n');
  const embedded = JSON.parse(read('index.html').match(/const sampleText=(.*);<\/script>/)[1]);
  assert.equal(csv,embedded);
  const rows = readCSV(csv);
  const a = plan(rows,date,'13:59');
  const b = plan(rows,date,'14:00');
  assert.deepEqual([a.due.length,a.later.length,a.missed.length,a.blocked,a.finished], [1,2,1,1,1]);
  assert.equal(b.due[1].address,'27 Demo Street');
  assert.equal(plan(rows,'2026-06-14','14:00').missed.length,3);
});

const {suggestReturn} = require('./door27.js');
const friday = '2026-06-12';
const saturday = '2026-06-13';
const picks = (note, day = friday) => suggestReturn(note,day).options;
test('keeps both AM and PM when dictation leaves out the time of day', () => {
  const choices = [{date:saturday,after:'02:00'}, {date:saturday,after:'14:00'}];
  assert.deepEqual(picks('Quoted $350, come back Saturday after 2.'), choices);
  assert.deepEqual(picks('Saturday after two'),choices);
  assert.deepEqual(picks('Tomorrow at 12:30').map(r=>r.after),['00:30','12:30']);
});
test('reads explicit times from typed and dictated notes', () => {
  for (const note of ['Come back Saturday after 2 p.m.', 'tomorrow at two PM', 'Saturday 14:00']) {
    assert.deepEqual(picks(note),[{date:saturday,after:'14:00'}]);
  }
  assert.equal(picks('tomorrow 12 am')[0].after,'00:00');
  assert.equal(picks('today at noon')[0].after,'12:00');
  assert.equal(picks('tomorrow 12:20pm')[0].after,'12:20');
  assert.equal(picks('tomorrow 00:35')[0].after,'00:35');
  assert.deepEqual(picks('come back Saturday'),[{date:saturday,after:''}]);
});
test('uses the list date, including today and leap year boundaries', () => {
  assert.equal(picks('Friday')[0].date,friday);
  assert.equal(picks('Friday',saturday)[0].date,'2026-06-19');
  assert.equal(picks('tomorrow','2028-02-28')[0].date,'2028-02-29');
  assert.equal(picks('tomorrow','2026-12-31')[0].date,'2027-01-01');
  assert.equal(picks('tomorrow','2026-03-08')[0].date,'2026-03-09');
  assert.throws(()=>picks('tomorrow','invalid'),/list date/);
});
test('asks for manual entry on uncertain dates, negatives and unsupported times', () => {
  for (const note of ['Do not knock Saturday', 'Don’t come back until Saturday', 'Maybe Friday', 'Tomorrow?',
    'Thursday or Friday', 'tomorrow 2-3', 'today 27:00', 'tomorrow after 13 pm', 'at 5 pm Saturday',
    'next Saturday', 'Saturday 2:90', 'Saturday before noon', 'Friday after 12:30 pm and 3 pm']) {
    assert.deepEqual(picks(note),[],note);
    assert.ok(suggestReturn(note,friday).reason,note);
  }
});
test('suggestions do not override stored dates, outcomes or opt-outs', () => {
  const row = {...visit('27 Demo Street','follow up','2026-06-22'),note:'come back tomorrow after 2pm'};
  const copy = {...row};
  const suggestion = picks(row.note)[0];
  assert.deepEqual(row,copy);
  assert.equal(plan([row],saturday).due.length,0);
  const accepted = {...row,...suggestion};
  assert.equal(plan([accepted],saturday,'13:59').due.length,0);
  assert.equal(plan([accepted],saturday,'14:00').due.length,1);
  assert.equal(plan([visit('27 Demo St','do not knock'),accepted],saturday).due.length,0);
});
