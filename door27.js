/* Door 27 | MIT. The order of visits in the sheet is oldest to newest. */
(function () {
  'use strict';
  const suffixes = new Map(Object.entries({
    street: 'st', avenue: 'ave', drive: 'dr', lane: 'ln', boulevard: 'blvd',
    road: 'rd', place: 'pl', court: 'ct', circle: 'cir', way: 'way'
  }));

  function addressKey(text) {
    // Normalize common suffixes and unit labels while preserving the actual unit.
    return text.normalize('NFKC').toLowerCase().replace(/[.,]/g, ' ')
      .replace(/(?:\s+(?:apt|apartment|unit)(?:\s+#?\s*|#\s*|(?=\d))|\s*#\s*)([\da-z][\da-z-]*)\s*$/i, ' unit $1')
      .replace(/\s+/g,' ').trim()
      .replace(/\b[a-z]+(?=$| (?:apt|unit|suite|#))/g, word => suffixes.get(word) || word);
  }

  function validDay(s) {
    if (!/^\d{4}-\d\d-\d\d$/.test(s)) return false;
    const stamp = Date.parse(s + 'T00:00:00Z');
    return Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0,10) === s;
  }

  function readCSV(text) {
    // Quoted fields can contain commas, newlines, and escaped double quotes.
    const input = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    const records = [];
    let record = [], field = '', quoted = false, closed = false;
    for (let i = 0; i <= input.length; i++) {
      const c = i === input.length ? '\n' : input[i];
      if (quoted) {
        if (c !== '"') field += c;
        else if (input[i + 1] === '"') { field += '"'; i++; }
        else { quoted = false; closed = true; }
      } else if (c === ',' || c === '\n') {
        record.push(field.trim());
        field = '';
        closed = false;
        if (c === '\n') {
          if (record.some(Boolean)) records.push(record);
          record = [];
        }
      } else if (c === '"' && !field.trim() && !closed) {
        quoted = true;
        field = '';
      } else if (closed && /\s/.test(c)) continue;
      else if (closed || c === '"') throw Error('Check the quotation marks in record ' + (records.length + 1) + '.');
      else field += c;
    }
    if (quoted) throw Error('A quoted field is missing its closing quotation mark.');
    const headers = (records.shift() || []).map(s => s.toLowerCase());
    for (const key of ['address','status','date']) {
      if (!headers.includes(key)) throw Error('Missing column: ' + key + '. Use address, status, date and optional note.');
    }
    if (new Set(headers).size !== headers.length) throw Error('Each column needs its own name.');
    return records.map((cells, i) => {
      if (cells.length !== headers.length) throw Error('Check the number of fields in record ' + (i + 2) + '. Put commas inside quotes.');
      return Object.fromEntries(headers.map((header, n) => [header, cells[n]]));
    });
  }

  function validTime(s) {
    return /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
  }

  // Suggestions are for manual review. Imported CSV notes never affect the plan.
  function suggestReturn(note, day) {
    if (!validDay(day)) throw Error('Choose a valid list date first.');
    const text = String(note ?? '').normalize('NFKC').toLowerCase()
      .replace(/’/g, "'").replace(/\b([ap])\.\s*m\.?/g, '$1m')
      .replace(/\s+/g, ' ').trim().replace(/[.!]+$/, '');
    const review = reason => ({options: [], reason});
    if (!text) return review('');
    if (/\b(?:no|never|not|don't|dont|won't|stop|declined|cancel(?:led|ed)?|avoid|unsure|maybe|possibly|might|before|until|between|or|instead|next|if|except)\b|\?/.test(text)) {
      return review('Check the request and set the outcome and time yourself.');
    }
    const names = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
    const days = text.match(/\b(?:today|tomorrow|sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/g) || [];
    if (days.length !== 1 || /\d[/-]\d|\b(?:last|yesterday|week|month)\b/.test(text)) {
      return review('Use one day and time, like “tomorrow after 2 pm”.');
    }
    const date = new Date(day + 'T00:00:00Z');
    const token = days[0];
    const offset = token === 'today' ? 0 : token === 'tomorrow' ? 1 :
      (names.indexOf(token) - date.getUTCDay() + 7) % 7;
    date.setUTCDate(date.getUTCDate() + offset);
    const target = date.toISOString().slice(0, 10);
    if (!validDay(target)) return review('Set the date manually.');
    const [prefix, tail] = text.split(token);
    if (/\d:\d|\d\s*[ap]m\b|\b(?:at|after)\s+\d/.test(prefix)) {
      return review('Put one time after the day so the visit is clear.');
    }
    const when = tail.trim().replace(/^,\s*/, '').replace(/^(?:after|at)\s+/, '');
    const result = times => ({options: times.map(after => ({date: target, after})), reason: ''});
    if (!when) return result(['']);
    if (when === 'noon') return result(['12:00']);
    const words = ['one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve'];
    const numeric = when.replace(/^[a-z]+\b/, word => words.includes(word) ? String(words.indexOf(word)+1) : word);
    const clock = /^(\d{1,2})(?::([0-5]\d))?\s*(am|pm)?$/.exec(numeric);
    if (!clock) return review('Use a time like 2 pm or 14:30, or set it manually.');
    const hour = Number(clock[1]), part = clock[3];
    const asTime = hour24 => String(hour24).padStart(2,'0') + ':' + (clock[2] || '00');
    if (hour >= 1 && hour <= 12) {
      const am = asTime(hour % 12), pm = asTime(hour % 12 + 12);
      return result(part ? [part === 'pm' ? pm : am] : [am, pm]);
    }
    if (hour <= 23 && !part && clock[2]) return result([asTime(hour)]);
    return review('Check the hour and choose the time manually.');
  }

  function plan(rows, day, time = '23:59') {
    if (!validDay(day)) throw Error('Choose a valid date.');
    if (!validTime(time)) throw Error('Choose a time using HH:MM.');
    const latest = new Map(), blocked = new Set();
    const clean = s => String(s ?? '').trim();
    rows.forEach((row, index) => {
      const address = clean(row.address), key = addressKey(address);
      const status = clean(row.status).toLowerCase().replace(/[-_\s]+/g,' ');
      const date = clean(row.date), note = clean(row.note);
      const fail = message => { throw Error('Record ' + (index + 2) + ': ' + message); };
      if (!key) fail('add an address.');
      if (!['follow up','booked','closed','do not knock'].includes(status)) {
        fail('use follow up, booked, closed or do not knock.');
      }
      if (status === 'follow up' && !validDay(date)) fail('enter the follow-up date in YYYY-MM-DD format.');
      const after = clean(row.after);
      if (status === 'follow up' && after && !validTime(after)) fail('use HH:MM in the after column, for example 14:00.');
      if (status === 'do not knock') blocked.add(key);
      latest.set(key, {address, status, date, after, note});
    });
    const due = [], later = [], missed = [];
    let finished = 0;
    for (const [key, row] of latest) {
      if (blocked.has(key)) continue;
      if (row.status !== 'follow up') { finished++; continue; }
      // A time-limited invitation on a past day is not permission to arrive today.
      if (row.date < day && row.after) missed.push(row);
      else if (row.date > day || (row.date === day && row.after > time)) later.push(row);
      else due.push(row);
    }
    const order = (a,b) => a.date.localeCompare(b.date) || a.after.localeCompare(b.after) || a.address.localeCompare(b.address, 'en', { numeric: true });
    return { due: due.sort(order), later: later.sort(order), missed: missed.sort(order), blocked: blocked.size, finished, unique: latest.size };
  }

  function hasOptOut(rows, address) {
    const key = addressKey(address);
    return rows.some(row => String(row.status).trim().toLowerCase().replace(/[-_\s]+/g,' ') === 'do not knock'
      && addressKey(row.address) === key);
  }

  function writeCSV(rows) {
    // Prefix possible formulas in text fields before passing them to a spreadsheet.
    const columns = ['address','status','date','after','note'];
    function cell(value) {
      let text = String(value ?? '').trim();
      if (/^[=+@-]/.test(text.normalize('NFKC'))) text = "'" + text;
      return '"' + text.replace(/"/g, '""') + '"';
    }
    return [columns.join(','), ...rows.map(row => columns.map(k => cell(row[k])).join(','))].join('\r\n') + '\r\n';
  }

  const api = {plan, readCSV, writeCSV, hasOptOut, addressKey, suggestReturn};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else globalThis.Door27 = api;
})();
