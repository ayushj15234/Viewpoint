const assert = require('node:assert/strict');
const ts = require('typescript');
const fs = require('node:fs');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, filename);
const { comparisonBounds, personalScore, personalScores, filterHikes } = require('../src/ranking.ts');
const hike = (id, sentiment = 'Loved it', difficulty = 3) => ({ id: String(id), name: `Trail ${id}`, difficulty, notes: '', sentiment, location: 'New York', durationMinutes: 120, lengthMiles: 4 });
const ranked = Array.from({ length: 7 }, (_, i) => hike(i));
assert.equal(personalScore('0', ranked.slice(0, 6)), undefined);
assert.equal(personalScore('0', ranked), 10);
assert.equal(personalScore('6', ranked), 7);
assert.equal(personalScore('3', ranked), 8.5);
assert.equal(personalScore('unknown', ranked), undefined);
// Bands: loved 7-10, okay 4.5-6.9, not for me 0-4.4. A very hard hike you loved is not docked; one you disliked is.
const mixed = [hike('a', 'Loved it', 5), hike('b'), hike('c', 'It was okay'), hike('d', 'It was okay'), hike('e', 'Not for me', 5), hike('f', 'Not for me'), hike('g', 'Not for me')];
const scores = personalScores(mixed);
assert.deepEqual(mixed.map(h => scores.get(h.id)), [10, 7, 6.9, 4.5, 3.6, 2.2, 0]);
for (let i = 1; i < mixed.length; i++) assert.ok(scores.get(mixed[i].id) <= scores.get(mixed[i - 1].id), 'scores follow list order');
assert.deepEqual(comparisonBounds([], 'Loved it'), { low: 0, high: 0 });
const tiers = [hike(0), hike(1), hike(2, 'It was okay'), hike(3, 'Not for me')];
assert.deepEqual(comparisonBounds(tiers, 'It was okay'), { low: 2, high: 3 });
// Simulate comparison choices for every insertion position, including both ends.
for (let position = 0; position <= ranked.length; position++) {
  let { low, high } = comparisonBounds(ranked, 'Loved it');
  let comparisons = 0;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (position <= mid) high = mid; else low = mid + 1;
    comparisons++;
  }
  assert.equal(low, position);
  assert.ok(comparisons <= 3);
}
const filters = { location: 'new YORK', difficulty: 3, duration: 120, length: 4 };
assert.equal(filterHikes(ranked, filters).length, 7);
for (const mismatch of [{ location: 'Jersey' }, { difficulty: 1 }, { duration: 119 }, { length: 3.9 }]) assert.equal(filterHikes(ranked, { ...filters, ...mismatch }).length, 0);
assert.equal(filterHikes([{ ...hike(0), lengthMiles: undefined }], filters).length, 0);
const { positiveNumber } = require('../src/hikes.ts');
for (const [text, value] of [['3.5', 3.5], ['3,5', 3.5], [' 5 ', 5], ['.5', 0.5], ['120', 120]]) assert.equal(positiveNumber(text), value);
for (const text of ['', '0', '-1', '1,000', '1e3', '0x10', 'abc', '3.5.1']) assert.equal(positiveNumber(text), undefined, text);
const { findHike, insertHike, replaceHike, toggle } = require('../src/journal.ts');
assert.deepEqual([0, 1, 2].map(rank => insertHike([hike('a'), hike('b')], hike('new'), rank).map(h => h.id).join()), ['new,a,b', 'a,new,b', 'a,b,new']);
const order = [hike('a'), hike('b'), hike('c')];
assert.deepEqual(replaceHike(order, { ...hike('b'), name: 'Fixed' }).map(h => h.name), ['Trail a', 'Fixed', 'Trail c'], 'an edit keeps the rank');
assert.deepEqual([0, 1, 2].map(rank => replaceHike(order, hike('b'), rank).map(h => h.id).join()), ['b,a,c', 'a,b,c', 'a,c,b']);
assert.ok(findHike([hike('a')], { name: ' trail A ' }));
assert.ok(!findHike([hike('a')], { name: 'Trail B' }));
assert.ok(!findHike([hike('a')], { name: 'Trail a', location: 'Maine' }), 'same name in another place is another hike');
const { readTrails } = require('../../backend/geoapify.ts');
const place = (name, result_type, category, county, state, country_code = 'us', country = 'United States') => ({ name, result_type, category, county, state, country_code, country });
const found = (query, ...places) => readTrails(query, places).map(trail => `${trail.name}, ${trail.location}`);
assert.deepEqual(found('angels landing', place('Angels Landing Trail', 'street', undefined, 'Clark County', 'Nevada'), place('Angels Landing Way', 'street', undefined, 'Duval County', 'Florida'), place('Angels Landing', 'amenity', 'natural.mountain.peak', 'Washington County', 'Utah')),
  ['Angels Landing, Washington County, Utah', 'Angels Landing Trail, Clark County, Nevada']);
assert.deepEqual(found('mailbox', place('Mailbox Peak', 'amenity', 'natural.mountain.peak', 'King', 'Washington'), place('Mailbox Peak', 'amenity', 'natural.mountain.peak', 'King County', 'Washington'), place('Mailbox Peak Trail Parking Lot', 'amenity', 'parking.cars', 'King County', 'Washington'), place('Mailbox Peak Parking lot', 'street', undefined, 'King County', 'Washington')), ['Mailbox Peak, King, Washington']);
// Snow Lake: the chosen state comes first, and typing the state works too.
const { findState, usualState, matchesQuery } = require('../src/hikeSearch.ts');
const snowLakes = [place('Snow Lake', 'city', 'populated_place', 'Desha County', 'Arkansas'), place('Snow Lake', 'amenity', 'natural.water', 'Elko County', 'Nevada'), place('Snow Lake', 'amenity', undefined, 'King County', 'Washington')];
assert.deepEqual(readTrails('snow l', snowLakes, 'Washington').map(trail => trail.location), ['King County, Washington', 'Elko County, Nevada']);
assert.deepEqual(readTrails('snow lake washington', snowLakes).map(trail => trail.location), ['King County, Washington']);
assert.deepEqual(found('hidden lake lookout', place('Hidden Lake Lookout', 'amenity', 'accommodation.hut', 'Skagit County', 'Washington'), place('Lake Stevens School District', 'amenity', undefined, 'Snohomish County', 'Washington')), ['Hidden Lake Lookout, Skagit County, Washington']);
assert.ok(matchesQuery('mt si', { name: 'Mount Si' }) && matchesQuery('ebeys', { name: "Ebey's Landing" }) && !matchesQuery('washington', { name: 'Mount Si', location: 'King County, Washington' }));
assert.deepEqual([findState(' wa '), findState('new york'), findState('wash')], ['Washington', 'New York', undefined]);
assert.equal(usualState([{ location: 'Utah' }, { location: 'King County, Washington' }, { location: 'Chelan County, Washington' }, {}]), 'Washington');
assert.deepEqual(found('dipsea', place('Dipsea Trail', 'street', undefined, 'Marin County', 'California'), place('Steep Ravine Trail', 'street', undefined, 'Marin County', 'California'), place('Diesel', 'amenity', 'catering.bar', 'King County', 'Washington')), ['Dipsea Trail, Marin County, California']);
assert.deepEqual(found('dipsee', place('Dipsea Trail', 'street', undefined, 'Marin County', 'California')), ['Dipsea Trail, Marin County, California'], 'a typo still finds the trail');
assert.deepEqual(found('half dome', place('Half Dome', 'amenity', 'natural.mountain.peak', undefined, 'British Columbia', 'ca', 'Canada')), ['Half Dome, British Columbia, Canada']);
assert.deepEqual(found('precipice', place('Precipice Trail', 'amenity', undefined, 'Hancock County', 'Maine')), ['Precipice Trail, Hancock County, Maine']);
assert.deepEqual(toggle(toggle(['x'], 'y'), 'x'), ['y']);
const { splitMinutes, formatDuration, readDuration } = require('../src/hikes.ts');
assert.deepEqual([45, 60, 135, 90.5, 0.25, 119.999].map(formatDuration), ['45 min', '1 hr', '2 hr 15 min', '1 hr 30.5 min', '0.25 min', '2 hr']);
assert.deepEqual([['2', '15'], ['', '45'], ['3', ''], ['1.5', ''], ['1,5', '0'], ['', '90'], ['', ' ']].map(([h, m]) => readDuration(h, m)), [135, 45, 180, 90, 90, 90, undefined]);
for (const [h, m] of [['0', '0'], ['-1', '30'], ['1', 'x'], ['', '-5']]) assert.equal(readDuration(h, m), null, `${h}:${m}`);
for (let total = 1; total <= 1500; total++) { const { hours, minutes } = splitMinutes(total); assert.equal(readDuration(String(hours), String(minutes)), total); }
const { validDate, formatDate, today, loggedText } = require('../src/hikes.ts');
const at = (month, day, hour) => new Date(2026, month - 1, day, hour);
assert.deepEqual([at(12, 28, 1), at(12, 27, 23), at(12, 22, 12), at(12, 21, 12), at(12, 29, 0)].map(time => loggedText(time.toISOString(), at(12, 28, 9))), ['today', 'yesterday', '6 days ago', 'Dec 21, 2026', 'today']);
assert.equal(loggedText(at(3, 7, 12).toISOString(), at(3, 9, 0)), '2 days ago', 'a clock change doesn’t shift the day');
for (const text of ['2026-12-23', '2024-02-29', '1900-01-01']) assert.ok(validDate(text), text);
for (const text of ['', '2026-02-29', '2026-13-01', '2026-1-5', '12/23/2026', '0026-12-23', 'incomplete']) assert.ok(!validDate(text), text);
assert.equal(formatDate('2026-03-01'), 'Mar 1, 2026');
assert.equal(today(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
const { parseJournal, serializeJournal } = require('../src/journal.ts');
const journal = { hikes: [{ ...hike('b'), hikedOn: '2026-12-01' }, hike('a')], saved: ['sample-lake'], unsent: [] };
assert.deepEqual(parseJournal(serializeJournal(journal)), { ...journal, complete: true });
assert.deepEqual(parseJournal(null), { hikes: [], saved: [], unsent: [], complete: true });
for (const text of ['', '{oops', 'null', '[]', '{"version":2,"hikes":[],"saved":[]}', '{"version":1,"hikes":{}}']) assert.equal(parseJournal(text).complete, false, text);
const damaged = JSON.stringify({ version: 1, hikes: [hike('a'), null, { ...hike('b'), difficulty: 9 }, { ...hike('c'), hikedOn: 'soon' }], saved: ['x', 3] });
assert.deepEqual(parseJournal(damaged), { hikes: [hike('a')], saved: ['x'], unsent: [], complete: false });
console.log('Ranking, seven-hike unlock, insertion boundaries, edits, number entry, dates, saved data, trail search results, and combined filters passed.');
