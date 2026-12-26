// Plays out several devices sharing one account, with a plain Map as the database.
const assert = require('node:assert/strict');
const ts = require('typescript');
const fs = require('node:fs');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, filename);
const { bringIn, fromRow, insertHike, markSent, merge, newId, place, rankedTrails, renameTrail, replaceHike, toRow, visitScore, withUuids, serializeJournal, parseJournal } = require('../src/journal.ts');
const { hikedText } = require('../src/hikes.ts');
const { comparisonBounds } = require('../src/ranking.ts');

const empty = () => ({ hikes: [], saved: [], unsent: [] });
const hike = (name, sentiment = 'Loved it', more = {}) => ({ id: newId(), name, difficulty: 3, notes: '', sentiment, ...more });
const names = journal => journal.hikes.map(item => item.name).join();
const log = (journal, item, rank) => place({ ...journal, hikes: insertHike(journal.hikes, item, rank) }, item.id);
const rows = database => [...database.values()].map(fromRow).sort((a, b) => a.rankOrder - b.rankOrder || (a.id < b.id ? -1 : 1));
function sync(journal, database, answered = true) {
  const merged = merge(journal, rows(database));
  const sending = merged.hikes.filter(item => merged.unsent.includes(item.id));
  for (const item of sending) database.set(item.id, JSON.parse(JSON.stringify(toRow(item))));
  return answered ? markSent(merged, sending) : merged;
}

// Hikes already in a browser arrive in the same order, once, even when the answer gets lost and it tries again.
const old = [hike('a'), hike('b'), hike('c', 'It was okay'), hike('d', 'Not for me')].map((item, i) => ({ ...item, id: `176650000000${i}` }));
let database = new Map();
let laptop = bringIn(empty(), withUuids(old));
laptop = sync(laptop, database, false);
assert.equal(laptop.unsent.length, 4);
laptop = sync(bringIn(laptop, laptop.hikes), database);
assert.deepEqual([names(laptop), database.size, laptop.unsent.length], ['a,b,c,d', 4, 0]);
assert.equal(names(sync(empty(), database)), 'a,b,c,d', 'another device gets the same ranking');

// A second device's own hikes join after the ones in each group. An identical review is not added twice, a different one is kept.
let phone = sync(bringIn(empty(), [hike('b'), hike('e'), hike('a', 'Loved it', { location: 'Maine' }), hike('f', 'It was okay')]), database);
assert.equal(names(phone), 'a,b,e,a,c,f,d');
laptop = sync(laptop, database);
assert.equal(names(laptop), 'a,b,e,a,c,f,d');

// Ranking one hike sends one hike. Unsent changes survive a restart and an edit made while sending is sent again.
laptop = log(laptop, hike('g'), 1);
assert.deepEqual([names(laptop), laptop.unsent.length], ['a,g,b,e,a,c,f,d', 1]);
assert.deepEqual(parseJournal(serializeJournal(laptop)).unsent, laptop.unsent);
const sending = laptop.hikes.filter(item => laptop.unsent.includes(item.id));
const edited = { ...laptop, hikes: laptop.hikes.map(item => item.name === 'g' ? { ...item, notes: 'New' } : item) };
assert.equal(markSent(edited, sending).unsent.length, 1);
assert.equal(markSent(laptop, sending).unsent.length, 0);

// Always ranking between the same two hikes runs out of numbers in between, and the order still holds.
let crowded = [hike('top'), hike('bottom')].reduce((journal, item, i) => log(journal, item, i), empty());
for (let i = 0; i < 200; i++) crowded = log(crowded, hike(`n${i}`), 1);
const numbers = crowded.hikes.map(item => item.rankOrder);
assert.ok(numbers.every((value, i) => !i || value > numbers[i - 1]));

// Photos travel with the hike, and adding one to a hike that was already sent sends it again.
const withPhotos = { ...laptop.hikes[0], photos: ['me/1.jpg', 'me/2.jpg'] };
laptop = sync({ ...laptop, hikes: replaceHike(laptop.hikes, withPhotos), unsent: [withPhotos.id] }, database);
assert.deepEqual(sync(empty(), database).hikes[0].photos, withPhotos.photos);
assert.deepEqual(parseJournal(serializeJournal(laptop)).hikes[0].photos, withPhotos.photos);

// Repeat visits: one spot per trail, held by the newest visit, on every device.
const spots = journal => rankedTrails(journal.hikes).map(item => item.notes ? `${item.name}:${item.notes}` : item.name).join();
const visit = (notes, sentiment, hikedOn, minute) => ({ ...hike('Mount Si', sentiment, { notes, hikedOn }), id: newId(Date.UTC(2026, 11, 26, 10, minute)) });
database = new Map();
let si = [visit('first', 'Loved it', '2026-06-01', 0), hike('Rattlesnake Ledge'), hike('Lake 22', 'It was okay'), hike('Poo Poo Point', 'Not for me')].reduce((journal, item, i) => log(journal, item, i), empty());
assert.equal(spots(si), 'Mount Si:first,Rattlesnake Ledge,Lake 22,Poo Poo Point');
si = log(si, visit('second', 'It was okay', '2026-12-26', 1), 2); // Below Rattlesnake Ledge and Lake 22.
assert.equal(spots(si), 'Rattlesnake Ledge,Lake 22,Mount Si:second,Poo Poo Point');
si = log(si, visit('third, same day', 'Loved it', '2026-12-26', 2), 1);
assert.equal(spots(si), 'Rattlesnake Ledge,Mount Si:third, same day,Lake 22,Poo Poo Point', 'the later one on a day counts');
si = log(si, visit('old', 'Not for me', '2020-01-01', 3), 4);
assert.equal(spots(si), 'Rattlesnake Ledge,Mount Si:third, same day,Lake 22,Poo Poo Point', 'an older visit does not move the trail');
const loved = ['Tiger Mountain', 'Little Si', 'Wallace Falls', 'Heather Lake'].reduce((journal, name) => log(journal, hike(name), 0), si);
assert.deepEqual(['third, same day', 'second', 'first', 'old'].map(notes => visitScore(loved.hikes, loved.hikes.find(item => item.notes === notes))), [7, 4.5, 10, 0], 'every visit keeps a score of its own');
si = sync(si, database);
assert.deepEqual([database.size, spots(sync(empty(), database))], [7, spots(si)], 'every visit is kept');
assert.equal(rankedTrails(renameTrail(si.hikes, { name: 'mount si ' }, { name: 'Mt Si', location: 'King County' })).length, 4, 'a rename keeps visits together');
assert.equal(hikedText(si.hikes.slice(0, 1)), 'Hiked Jun 1, 2026');
assert.equal(hikedText([{ hikedOn: '2026-12-26' }, { hikedOn: '2026-06-01' }, {}]), 'Hiked 3 times · Dec 26, 2026 · Jun 1, 2026');

// Half an emoji would make the database refuse the whole batch.
assert.equal(toRow(hike('x', 'Loved it', { notes: 'ok \ud83c' })).notes, 'ok ');

// Two devices log, edit and rank at random and sync at different times. Both end with every hike, grouped, in the same order.
for (let round = 0; round < 200; round++) {
  database = new Map();
  let devices = [empty(), empty()];
  let logged = 0;
  for (let step = 0; step < 30; step++) {
    const at = Math.random() < 0.5 ? 0 : 1;
    let journal = devices[at];
    const sentiment = ['Loved it', 'It was okay', 'Not for me'][Math.floor(Math.random() * 3)];
    const action = Math.random();
    if (action < 0.5) {
      // Sometimes another visit to a trail this device knows.
      const again = Math.random() < 0.3 && journal.hikes[Math.floor(Math.random() * journal.hikes.length)];
      const item = { ...hike(again ? again.name : `h${logged}`, sentiment), id: newId(1766500000000 + logged++) };
      const { low, high } = comparisonBounds(rankedTrails(journal.hikes).filter(other => other.name !== item.name), sentiment);
      const rank = low + Math.floor(Math.random() * (high - low + 1));
      journal = log(journal, item, rank);
      assert.equal(rankedTrails(journal.hikes)[rank].id, item.id);
    } else if (action < 0.7 && journal.hikes.length) {
      const item = { ...journal.hikes[Math.floor(Math.random() * journal.hikes.length)], sentiment };
      const { low, high } = comparisonBounds(rankedTrails(journal.hikes).filter(other => other.name !== item.name), sentiment);
      journal = place({ ...journal, hikes: replaceHike(journal.hikes, item, low + Math.floor(Math.random() * (high - low + 1))) }, item.id);
    } else journal = sync(journal, database, Math.random() < 0.8);
    const order = journal.hikes.map(item => ['Loved it', 'It was okay', 'Not for me'].indexOf(item.sentiment));
    assert.ok(order.every((tier, i) => !i || tier >= order[i - 1]), 'hikes stay grouped by rating');
    devices[at] = journal;
  }
  for (let i = 0; i < 2; i++) devices = devices.map(journal => sync(journal, database));
  assert.equal(database.size, logged);
  assert.deepEqual(devices[0].hikes.map(item => item.id), devices[1].hikes.map(item => item.id));
  assert.equal(devices[0].hikes.length, logged);
}
console.log('Bringing hikes into an account, retries, copies, rank numbers, repeat visits, and two devices sharing an account passed.');
