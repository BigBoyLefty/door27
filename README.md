# Door 27

“Come back Saturday after 2” is easy to write in a spreadsheet. Door 27 makes it easy to act on. This small offline tool lets you log a visit, record a requested return time and see who is expecting you. It also works as a standalone JavaScript library.

## Take the 30-second tour

Open **index.html** in a recent browser with the other files in the same folder. No installation, API key or account is needed. The sample uses fictional addresses.

1. The sample starts on Saturday at 1:59 pm. Find 27 Demo Street under **Later**.
2. Press **Jump to Saturday at 2 pm**. The $350 quote moves into **Ready to visit**. Use the same button to go back one minute.
3. Change the date to June 14, 2026. Yesterday’s timed visits move to **Confirm a new time**.
4. Look at the two entries for 100 Example Street in the sample CSV. Its do-not-knock request takes priority over the later duplicate.

## Turn a short note into a follow-up

In **Log visit**, enter an address. Type a note or use your phone keyboard’s dictation button, then select **Suggest a time from notes**.

| Example | What you can choose |
| --- | --- |
| Quoted $350, come back Saturday after 2 | Saturday at 2 AM or 2 PM |
| Tomorrow at two PM | The next day at 2 PM |
| Today at noon | Today at 12 PM |
| Maybe Thursday or Friday | Manual entry |

Suggestions use the **list date**. A named weekday means its nearest occurrence, including that day. Choose a suggestion to fill the form and check it before pressing **Add to log**. Confirm the outcome yourself, especially for opt-outs. An imported note cannot schedule a visit.

The parser runs locally and understands a limited set of English phrases. Door 27 never requests microphone access. Your keyboard handles dictation and may use a network connection.

## Working your own route

Choose **Start empty** or **Open CSV** before logging real visits. Enter a new address with **Log visit**, or choose **Update** on a stop. Each change appends a new entry. Use **Undo** to remove the last entry added in this session. Select **Use now** to refresh the local date and time. The list is a snapshot and does not update on a timer.

Choose **Save CSV** before leaving or reloading. Check that the download succeeded. The log stays in memory and disappears on reload. **Print ready list** includes only the stops that are due. Keep exported files and printouts private.

## Spreadsheet format

Use one area per file, with the oldest entries first. Export a UTF-8 CSV with column headers. Enter the requested return date and earliest local time in their own fields. Notes are never interpreted as instructions.

| address | status | date | after | note |
| --- | --- | --- | --- | --- |
| 27 Demo Street | follow up | 2026-06-13 | 14:00 | $350 quote |
| 12 Example Lane | booked | | | |
| 5 Sample Place | do not knock | | | |

- Include address, status and date columns. The after and note columns are optional. Use YYYY-MM-DD and 24-hour HH:MM. Leave date and time blank for completed visits and opt-outs.
- The latest entry for an address wins. A **do not knock** anywhere in the same log overrides all other entries for the matching address. **Booked** and **closed** remove pending visits.
- An overdue follow-up without a specific time stays on the ready list. A missed timed visit needs confirmation. The tool does not infer closing hours or contact anyone.
- Use consistent spellings. The library recognizes common street suffixes and unit labels. It cannot check postal records, catch every typo or infer building-wide restrictions from individual units. Verify all opt-outs against your records.
- Save CSV includes the five columns above. Keep the original if you have additional columns. The exporter prefixes common formula starters with an apostrophe to keep them as text.

## Reuse the library

Run the following from this folder in Node.js. The library has no third-party dependencies.

```js
const { readCSV, plan, writeCSV, hasOptOut } = require('./door27.js');
const csv = require('node:fs').readFileSync('sample.csv', 'utf8');
const visits = readCSV(csv);
const list = plan(visits, '2026-06-13', '13:59');
console.log(list.due.length, list.later.length, list.missed.length); // 1 2 1
console.log(hasOptOut(visits, '100 Example St.')); // true
console.log(writeCSV(visits));
```

In a browser, load door27.js and use window.Door27. The plan function also accepts a plain array of visit objects. It returns due, later and missed arrays plus counts for blocked, finished and unique addresses. Omitting the time requests the whole day through 23:59. Invalid input throws an error.

`suggestReturn(note, day)` takes a note and a YYYY-MM-DD reference date. It returns an object with an `options` array of candidate dates and times, and a `reason` string for manual review. Each option contains `date` and `after`. Confirm a choice before appending it to the log.

## Tests and contributions

Run `node --test door27.test.js` on Node.js 20 or newer. The tests include a fictional 1,000-address log, unit number matching, time boundaries, malformed CSV and opt-out handling. Run `node build-demo.js` for a portable HTML file with the scripts embedded.

To report a problem, include the smallest fictional CSV that reproduces it, the selected date and time and what you expected. Never post a real lead list, even in a screenshot. For changes to matching rules, test a duplicate, a different apartment in the same building and a prior opt-out.

## License

MIT. See LICENSE.
