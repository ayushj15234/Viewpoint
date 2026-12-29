async page => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  await page.setViewportSize({ width: 390, height: 844 });
  // Sample photos come from another website. Blocking them keeps runs repeatable and checks the fallback.
  await page.route('https://images.unsplash.com/**', route => route.abort());
  // The hike search runs on the live site's server. This stands in for it.
  let searches = 0;
  let searchDown = false;
  await page.route('**/api/hikes?*', route => {
    searches++;
    if (searchDown) return route.fulfill({ status: 503, body: 'busy' });
    const query = new URL(route.request().url()).searchParams.get('q');
    const trail = { name: query.replace(/\b[a-z]/g, letter => letter.toUpperCase()), location: 'Ulster, New York' };
    return route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, json: { trails: query.startsWith('nothing') ? [] : [trail] } });
  });
  // So does the Python service that suggests hikes. Its own tests are in backend/suggestions.
  let asked;
  let suggestionsDown = true;
  await page.route('**/api/suggestions', route => {
    asked = route.request().postDataJSON();
    if (suggestionsDown) return route.fulfill({ status: 503, body: 'busy' });
    return route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, json: { state: 'Washington', in_state: [{ name: 'Twin Falls', location: 'King, Washington', miles: 3.8, climb_feet: 1810, difficulty: 2, lat: 47.45, lon: -121.7, why: 'You loved Rattlesnake Ledge. This one is about as long.' }], other_states: [{ name: 'Rim Rock Trail', location: 'Teton, Wyoming', miles: 4, climb_feet: 700, difficulty: 2, lat: 43.7, lon: -110.7, why: 'You loved Rattlesnake Ledge. This one is about as long.' }] } });
  });
  await page.goto('http://localhost:8095');
  await page.getByText('Photo unavailable', { exact: true }).first().waitFor();
  check(await page.getByRole('button', { name: /^View .*reviewed by/ }).count() === 3, 'Feed shows three sample reviews');
  await page.getByText('Sample feed · People and reviews are fictional.', { exact: true }).waitFor();

  // Log this hike: prefilled name, and a discard warning only after a change.
  const dialog = page.getByRole('dialog');
  const save = dialog.getByRole('button', { name: /^(Save|Next)$/ });
  const search = dialog.getByRole('textbox', { name: 'Search for your hike', exact: true });
  const cancel = dialog.getByRole('button', { name: 'Cancel', exact: true });
  await page.evaluate(() => { window.__prompts = 0; window.confirm = () => { window.__prompts++; return false; }; });
  await page.getByRole('button', { name: 'View Lake Minnewaska, reviewed by Sam Patel', exact: true }).click();
  await page.getByRole('heading', { name: 'Lake Minnewaska', exact: true }).waitFor();
  await page.getByText('Loved it · Fairly easy', { exact: true }).filter({ visible: true }).waitFor();
  await page.setViewportSize({ width: 320, height: 700 });
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Details fit a narrow viewport');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Log this hike', exact: true }).click();
  await dialog.getByText('Lake Minnewaska', { exact: true }).waitFor();
  check(!(await search.count()), 'Log this hike skips the search');
  await cancel.click();
  await dialog.waitFor({ state: 'hidden' });
  check(await page.evaluate(() => window.__prompts === 0), 'Unchanged form closes without a warning');
  await page.getByRole('button', { name: 'Log this hike', exact: true }).click();
  await dialog.getByRole('button', { name: 'Notes', exact: true }).click();
  await dialog.getByRole('textbox', { name: 'Hike notes', exact: true }).fill('A great morning.');
  await cancel.click();
  check(await page.evaluate(() => window.__prompts === 1), 'Changed form asks before discarding');
  check(await dialog.getByRole('textbox', { name: 'Hike notes', exact: true }).inputValue() === 'A great morning.', 'Keep editing preserves notes');
  await dialog.getByRole('radio', { name: 'Loved it', exact: true }).click();
  check(await save.isDisabled(), 'Difficulty is needed to save');
  await page.evaluate(() => { window.confirm = () => true; });
  await cancel.click();
  await dialog.waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: 'Back to Feed', exact: true }).click();

  // Going back keeps the feed filter and scroll position.
  await page.getByRole('button', { name: 'Easy days', exact: true }).click();
  const lake = page.getByRole('button', { name: /^View Lake Minnewaska/ });
  await lake.scrollIntoViewIfNeeded();
  const before = (await lake.boundingBox()).y;
  await lake.click();
  await page.getByRole('button', { name: 'Back to Feed', exact: true }).click();
  check(await page.getByRole('button', { name: /^View .*reviewed by/ }).count() === 1, 'Back keeps the filter');
  check(Math.abs((await lake.boundingBox()).y - before) < 2, 'Back keeps the scroll position');
  await page.getByRole('button', { name: 'Reset', exact: true }).click();


  await page.getByRole('button', { name: 'Open settings' }).click();
  await page.getByText('Settings', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Save Mount Tammany to Next up' }).click();
  await page.getByRole('tab', { name: /Your lists/ }).click();
  await page.getByRole('button', { name: 'Want to hike', exact: true }).click();
  await page.getByText('Mount Tammany', { exact: true }).waitFor();
  await page.getByRole('textbox', { name: 'Filter by location' }).fill('nowhere');
  await page.getByText('No hikes match yet.', { exact: false }).waitFor();
  await page.getByRole('button', { name: 'Reset filters' }).click();
  await page.getByRole('button', { name: 'Ranked', exact: true }).click();
  // Search: no match, a failed search, then adding by hand is always possible.
  await page.getByRole('button', { name: 'Log a hike', exact: true }).click();
  await search.pressSequentially('nothing here', { delay: 20 });
  await dialog.getByText('No hikes found', { exact: false }).waitFor();
  check(searches === 1, `Typing a name sends one search, not ${searches}`);
  searchDown = true;
  await search.fill('broken');
  await dialog.getByRole('alert').waitFor();
  check(await dialog.getByRole('button', { name: 'Add broken myself', exact: true }).isVisible(), 'A failed search still allows adding by hand');
  searchDown = false;
  await dialog.getByRole('button', { name: 'Try again', exact: true }).click();
  await dialog.getByRole('button', { name: 'Broken, Ulster, New York', exact: true }).waitFor();
  // Suggestions from an earlier answer show at once, before the search replies.
  await dialog.getByRole('textbox', { name: 'State, optional', exact: true }).fill('ny');
  await dialog.getByText('Shown first', { exact: true }).waitFor();
  await search.fill('misty');
  await dialog.getByRole('button', { name: 'Misty, Ulster, New York', exact: true }).waitFor();
  searchDown = true;
  await search.fill('mist');
  check(await dialog.getByRole('button', { name: 'Misty, Ulster, New York', exact: true }).isVisible(), 'Known hikes show at once while typing');
  searchDown = false;
  await cancel.click();
  await dialog.waitFor({ state: 'hidden' });

  for (let i = 1; i <= 7; i++) {
    await page.getByRole('button', { name: 'Log a hike', exact: true }).click();
    await search.fill(`Test trail ${i}`);
    // The last one is added by hand, as if the search had missed it.
    if (i === 7) await dialog.getByRole('button', { name: 'Add Test trail 7 myself', exact: true }).click();
    else await dialog.getByRole('button', { name: `Test Trail ${i}, Ulster, New York`, exact: true }).click();
    check(await save.isDisabled(), 'Empty form must not save');
    await page.getByRole('radio', { name: 'Loved it', exact: true }).click();
    await page.getByRole('radio', { name: 'Difficulty: Moderate', exact: true }).click();
    await page.getByText('Sign in from your profile to add photos.', { exact: false }).waitFor();
    await dialog.getByRole('button', { name: 'Time and length', exact: true }).click();
    const [hours, minutes] = ['Hours', 'Minutes'].map(name => page.getByRole('textbox', { name, exact: true }));
    await minutes.fill('-1');
    check(await save.isDisabled(), 'Invalid duration blocked');
    await minutes.fill('0');
    check(await save.isDisabled(), 'A time of zero is blocked');
    await hours.fill('1');
    await minutes.fill('45');
    await page.getByRole('textbox', { name: 'Length in miles' }).fill('4');
    if (i === 7) {
      await dialog.getByRole('button', { name: 'Date hiked', exact: true }).click();
      const date = dialog.locator('input[type=date]');
      await date.fill('2999-01-01');
      check(await save.isDisabled(), 'A future date cannot save');
      await date.fill('2026-03-01');
    }
    await dialog.getByRole('button', { name: 'Notes', exact: true }).click();
    await page.getByRole('textbox', { name: 'Hike notes', exact: true }).fill(`Notes for trail ${i}`);
    if (i === 1) await save.dblclick();
    else await save.click();
    if (i > 1) {
      await page.getByText('Which do you prefer?', { exact: true }).waitFor();
      const prefer = page.getByRole('button', { name: new RegExp(`^I prefer Test trail ${i}$`, 'i') });
      while (await prefer.count()) await prefer.click();
    }
    await dialog.waitFor({ state: 'hidden' });
    await page.getByRole('heading', { name: 'Your lists' }).waitFor();
    if (i < 7) await page.getByText(`Your scores unlock at 7 hikes`, { exact: false }).waitFor();
  }
  await page.getByText('Your personal scores are unlocked', { exact: true }).waitFor();
  await page.getByRole('button', { name: /Test trail 7/ }).click();
  await page.getByLabel('Score: 10.0 out of 10', { exact: true }).filter({ visible: true }).waitFor();
  await page.getByText('You ranked Test trail 7 #1 of 7', { exact: true }).waitFor();
  await page.getByText('Notes: Notes for trail 7', { exact: true }).waitFor();
  await page.getByText('Hiked Mar 1, 2026', { exact: true }).filter({ visible: true }).waitFor();
  await page.getByRole('button', { name: /Back to/ }).click();
  await page.getByRole('button', { name: 'Log a hike', exact: true }).click();
  await search.fill('test trail 1');
  // Repeat visits: both dates show, the trail keeps one spot, and that spot follows the newest visit.
  await dialog.getByRole('button', { name: 'Test Trail 1, Ulster, New York, ranked #7, log another visit', exact: true }).click();
  await dialog.getByText('You’ve been here before.', { exact: false }).waitFor();
  const visitDate = async value => { await dialog.getByRole('button', { name: 'Date hiked', exact: true }).click(); await dialog.locator('input[type=date]').fill(value); };
  await dialog.getByRole('radio', { name: 'Loved it', exact: true }).click();
  await dialog.getByRole('radio', { name: 'Difficulty: Easy', exact: true }).click();
  check(await save.innerText() === 'Save', 'The same rating keeps the spot without comparing');
  await dialog.getByRole('button', { name: 'Compare again', exact: true }).click();
  while (await dialog.getByText('Which do you prefer?', { exact: true }).isVisible()) await dialog.getByRole('button', { name: 'I prefer Test Trail 1', exact: true }).click();
  await dialog.waitFor({ state: 'hidden' });
  await page.getByText('7 hikes · Filters apply', { exact: false }).waitFor();
  const visited = page.getByRole('button', { name: /Test Trail 1.*Hiked 2 times/ });
  check((await page.getByRole('button', { name: /Test trail \d/i }).first().innerText()).startsWith('Test Trail 1'), 'The new visit moved the trail to the top');
  await visited.click();
  await page.getByLabel('Score: 10.0 out of 10', { exact: true }).filter({ visible: true }).waitFor();
  await page.getByText('Notes for trail 1', { exact: true }).waitFor();
  // An older visit is added without moving the trail, and can be edited on its own.
  await page.getByRole('button', { name: 'Log another visit', exact: true }).click();
  await visitDate('2025-07-04');
  await dialog.getByText('this one won’t change it', { exact: false }).waitFor();
  await dialog.getByRole('radio', { name: 'Not for me', exact: true }).click();
  await dialog.getByRole('radio', { name: 'Difficulty: Hard', exact: true }).click();
  await save.click();
  await dialog.waitFor({ state: 'hidden' });
  // Pressing the rating shows the one from every visit.
  await page.getByRole('button', { name: 'See all 3 ratings of Test Trail 1', exact: true }).click();
  await dialog.getByText('Jul 4, 2025', { exact: true }).waitFor();
  check(await dialog.getByText(/^(10\.0|7\.0|4\.0)$/).allInnerTexts().then(all => all.join()) === '10.0,7.0,4.0', 'Each visit shows its own score');
  await dialog.getByRole('button', { name: 'Close ratings', exact: true }).click();
  await page.getByRole('button', { name: /Test Trail 1.*Hiked 3 times.*Jul 4, 2025/ }).click();
  await page.getByText('Test Trail 1 #1 of 7', { exact: false }).waitFor();
  await page.getByRole('button', { name: 'Edit visit, Jul 4, 2025', exact: true }).click();
  await dialog.getByRole('button', { name: 'Notes', exact: true }).click();
  await dialog.getByRole('textbox', { name: 'Hike notes', exact: true }).fill('Too hot.');
  await save.click();
  await dialog.waitFor({ state: 'hidden' });
  await page.getByText('Too hot.', { exact: true }).waitFor();
  // Moving the date makes that visit the newest, so its rating now decides the spot.
  await page.getByRole('button', { name: 'Edit visit, Jul 4, 2025', exact: true }).click();
  await visitDate(await page.evaluate(() => { const now = new Date(); return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(part => String(part).padStart(2, '0')).join('-'); }));
  await save.click();
  await dialog.waitFor({ state: 'hidden' });
  await page.getByText('Test Trail 1 #7 of 7', { exact: false }).waitFor();
  await page.getByText('Your newest visit', { exact: true }).waitFor();
  // Back to loved and last in its group, as the checks below expect.
  await page.getByRole('button', { name: 'Edit this hike', exact: true }).click();
  await dialog.getByRole('radio', { name: 'Loved it', exact: true }).click();
  await save.click();
  while (await dialog.getByText('Which do you prefer?', { exact: true }).isVisible()) await dialog.getByRole('button', { name: /^I prefer Test trail [2-7]$/i }).click();
  await dialog.waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: /Back to/ }).click();
  await page.getByRole('button', { name: /1 hour/, exact: false }).click();
  await page.getByText('No hikes match yet.', { exact: false }).waitFor();
  await page.getByRole('button', { name: 'Reset filters' }).click();
  await page.getByRole('tab', { name: 'Your rankings', exact: true }).click();
  await page.getByRole('heading', { name: 'Your rankings', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Rank 1: Test trail 7', exact: true }).click();
  await page.getByRole('button', { name: 'Back to Your rankings', exact: true }).click();
  await page.getByRole('heading', { name: 'Your rankings', exact: true }).waitFor();

  // A refresh keeps the hikes, their order, the date and the saved trail.
  const ranks = () => page.getByRole('button', { name: /^Rank \d/ }).evaluateAll(rows => rows.map(row => row.getAttribute('aria-label')).join());
  const ranked = await ranks();
  await page.reload();
  await page.evaluate(() => { window.confirm = () => true; });
  await page.getByRole('button', { name: 'Remove Mount Tammany from Next up', exact: true }).waitFor();
  await page.getByRole('tab', { name: 'Your rankings', exact: true }).click();
  await page.getByRole('button', { name: 'Rank 1: Test trail 7', exact: true }).waitFor();
  check(await ranks() === ranked, 'A refresh keeps the ranking');
  await page.getByRole('button', { name: 'Rank 1: Test trail 7', exact: true }).click();
  await page.getByText('Hiked Mar 1, 2026', { exact: true }).filter({ visible: true }).waitFor();
  await page.getByRole('button', { name: 'Back to Your rankings', exact: true }).click();

  // Edit: a typo keeps the rank, a new rating compares again, and a hike can never be deleted.
  const open = name => page.getByRole('button', { name, exact: true }).click();
  const names = async () => (await ranks()).replace(/Rank \d: Test trail /gi, '');
  const edit = page.getByRole('button', { name: 'Edit this hike', exact: true });
  const hikeName = dialog.getByRole('textbox', { name: 'Hike name', exact: true });
  await open('Rank 1: Test trail 7');
  check(!(await page.getByRole('button', { name: /delete/i }).count()), 'Hikes cannot be deleted');
  await edit.click();
  await page.evaluate(() => { window.__prompts = 0; window.confirm = () => { window.__prompts++; return true; }; });
  await cancel.click();
  await dialog.waitFor({ state: 'hidden' });
  check(await page.evaluate(() => window.__prompts === 0), 'An unchanged edit closes without a warning');
  await edit.click();
  await hikeName.fill('');
  check(await save.isDisabled(), 'A name is needed');
  await hikeName.fill('Test Trail 6');
  await dialog.getByText('You already logged another hike', { exact: false }).waitFor();
  check(await save.isDisabled(), 'An edit cannot copy another hike');
  await hikeName.fill('Fixed name');
  await save.dblclick();
  await dialog.waitFor({ state: 'hidden' });
  await page.getByRole('heading', { name: 'Fixed name', exact: true }).waitFor();
  await page.getByText('Notes: Notes for trail 7', { exact: true }).waitFor();
  await open('Back to Your rankings');
  check(await names() === 'Rank 1: Fixed name,6,5,4,3,2,1', `A typo fix keeps the rank: ${await names()}`);
  // Compare again: always preferring the other hike sends this one to the bottom of its group.
  const loseAll = async () => { while (await dialog.getByText('Which do you prefer?', { exact: true }).isVisible()) await dialog.getByRole('button', { name: /^I prefer Test/ }).click(); };
  await open('Rank 1: Fixed name');
  await edit.click();
  await dialog.getByRole('button', { name: 'Compare again', exact: true }).click();
  await loseAll();
  await dialog.waitFor({ state: 'hidden' });
  await open('Back to Your rankings');
  check(await names() === '6,5,4,3,2,1,Rank 7: Fixed name', `Compare again moves it: ${await names()}`);
  await open('Rank 1: Test Trail 6');
  await edit.click();
  await dialog.getByRole('radio', { name: 'Not for me', exact: true }).click();
  await save.click();
  await dialog.waitFor({ state: 'hidden' });
  await page.getByText('Not for me', { exact: true }).filter({ visible: true }).waitFor();
  await open('Back to Your rankings');
  await page.reload();
  await page.getByRole('tab', { name: 'Your rankings', exact: true }).click();
  await page.evaluate(() => { window.confirm = () => true; });
  await page.getByRole('button', { name: 'Rank 1: Test Trail 5', exact: true }).waitFor();
  check(await names() === '5,4,3,2,1,Rank 6: Fixed name,6', `Edits survive a refresh: ${await names()}`);

  // A second tab shows the same hikes, and neither tab overwrites the other's changes.
  const other = await page.context().newPage();
  await other.route('https://images.unsplash.com/**', route => route.abort());
  await other.goto('http://localhost:8095');
  await other.getByRole('button', { name: 'Save Breakneck Ridge to Next up', exact: true }).click();
  await other.close();
  await page.getByRole('tab', { name: 'Feed', exact: true }).click();
  await page.getByRole('button', { name: 'Remove Breakneck Ridge from Next up', exact: true }).click();
  await page.getByRole('button', { name: 'Remove Mount Tammany from Next up', exact: true }).waitFor();
  await page.getByRole('tab', { name: 'Profile', exact: true }).click();
  await page.getByRole('heading', { name: 'Profile', exact: true }).waitFor();
  await page.getByRole('button', { name: /Settings Appearance/ }).click();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('heading', { name: 'Profile', exact: true }).waitFor();
  await page.getByRole('tab', { name: 'Your lists', exact: true }).click();
  await page.setViewportSize({ width: 320, height: 700 });
  const plus = await page.getByRole('button', { name: 'Log a hike', exact: true }).boundingBox();
  check(Math.abs(plus.x + plus.width / 2 - 160) < 1, 'Plus remains centered');
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'No narrow viewport overflow');

  // Laptop width: left menu instead of bottom tabs, and an open form survives a resize.
  await page.setViewportSize({ width: 1280, height: 800 });
  // Waits for the Feed tab to sit near the top (left menu) or the bottom (phone tabs).
  const feedTabAt = place => page.waitForFunction(where => {
    const tab = document.querySelector('[role="tab"][aria-label="Feed"]');
    return tab && (tab.getBoundingClientRect().y > innerHeight / 2 ? 'bottom' : 'top') === where;
  }, place);
  await feedTabAt('top');
  await page.getByRole('button', { name: /Fixed name/ }).click();
  await page.getByRole('tab', { name: 'Your rankings', exact: true }).click();
  await page.getByRole('heading', { name: 'Your rankings', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Log a hike', exact: true }).click();
  await search.fill('Resize me');
  await dialog.getByRole('button', { name: 'Resize Me, Ulster, New York', exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  check(await dialog.getByText('Resize Me', { exact: true }).isVisible(), 'Resizing keeps the form');
  await cancel.click();
  await dialog.waitFor({ state: 'hidden' });
  await feedTabAt('bottom');

  // The demo: sample hikes to rank, and this device's own hikes stay exactly as they were.
  const stored = () => page.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()));
  const storedBefore = await stored();
  const ownRanks = await ranks();
  await page.getByRole('tab', { name: 'Feed', exact: true }).click();
  await page.getByRole('button', { name: 'Try the demo', exact: true }).click();
  await page.getByRole('button', { name: 'Rank 7: Mailbox Peak', exact: true }).waitFor();
  check(!/Test trail/i.test(await ranks()), 'The demo shows none of this device’s hikes');
  await page.getByText('The hikes are samples, and nothing you add is saved.', { exact: false }).waitFor();
  await page.getByRole('button', { name: 'See all 2 ratings of Rattlesnake Ledge', exact: true }).click();
  await dialog.getByRole('button', { name: 'Close ratings', exact: true }).click();
  // Suggestions: a failed answer can be retried, and only what is needed is sent.
  await page.getByRole('button', { name: /Hikes you might like/ }).click();
  await page.getByText('Couldn’t get suggestions.', { exact: false }).waitFor();
  suggestionsDown = false;
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await page.getByText('3.8 mi · 1,810 ft climb · Fairly easy', { exact: true }).waitFor();
  check(asked.hikes.length === 7 && asked.hikes[0].name === 'Skyline Trail' && asked.hikes.every(hike => Object.keys(hike).sort().join() === 'difficulty,location,miles,name,sentiment'), 'Suggestions get the ranking without notes, dates or photos');
  await page.setViewportSize({ width: 320, height: 700 });
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Suggestions fit a narrow viewport');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Other states', exact: true }).click();
  await page.getByText('Teton, Wyoming', { exact: true }).waitFor();
  check(!(await page.getByText('Twin Falls', { exact: true }).count()), 'Other states leaves out the home state');
  await page.getByRole('button', { name: 'In Washington', exact: true }).click();
  await page.getByRole('button', { name: 'Log Twin Falls', exact: true }).click();
  await dialog.getByText('Twin Falls', { exact: true }).waitFor();
  await cancel.click();
  await dialog.waitFor({ state: 'hidden' });
  await page.getByRole('tab', { name: 'Feed', exact: true }).click();
  check(!(await page.getByRole('button', { name: 'Try the demo', exact: true }).count()), 'The demo can’t start twice');
  await page.getByRole('button', { name: 'Save Mount Tammany to Next up', exact: true }).or(page.getByRole('button', { name: 'Remove Mount Tammany from Next up', exact: true })).click();
  await page.getByRole('button', { name: 'View Mount Tammany, reviewed by Maya Chen', exact: true }).click();
  await page.getByRole('button', { name: 'Log this hike', exact: true }).click();
  await dialog.getByRole('radio', { name: 'Loved it', exact: true }).click();
  await dialog.getByRole('radio', { name: 'Difficulty: Hard', exact: true }).click();
  await save.click();
  while (await dialog.getByText('Which do you prefer?', { exact: true }).isVisible()) await dialog.getByRole('button', { name: 'I prefer Mount Tammany', exact: true }).click();
  await dialog.waitFor({ state: 'hidden' });
  await page.getByRole('tab', { name: 'Your rankings', exact: true }).click();
  await page.getByRole('button', { name: 'Rank 1: Mount Tammany', exact: true }).click();
  await page.getByRole('button', { name: 'Edit this hike', exact: true }).click();
  await dialog.getByRole('radio', { name: 'Not for me', exact: true }).click();
  await save.click();
  while (await dialog.getByText('Which do you prefer?', { exact: true }).isVisible()) await dialog.getByRole('button', { name: 'I prefer Mailbox Peak', exact: true }).click();
  await dialog.waitFor({ state: 'hidden' });
  await page.getByText('Mount Tammany #8 of 8', { exact: false }).waitFor();
  await page.setViewportSize({ width: 320, height: 700 });
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'The demo bar fits a narrow viewport');
  await open('Back to Your rankings');
  // Signing in from the demo talks about this device's real hikes, not the samples.
  await page.getByRole('tab', { name: 'Profile', exact: true }).click();
  await page.getByRole('button', { name: /Sign in or create an account/ }).click();
  await page.getByText('The 9 hikes on this device will move', { exact: false }).waitFor();
  check(await stored() === storedBefore, 'The demo saves nothing');
  await page.getByRole('button', { name: 'Leave demo', exact: true }).click();
  await page.getByRole('tab', { name: 'Your rankings', exact: true }).click();
  check(await ranks() === ownRanks, 'Leaving the demo brings this device’s hikes back');
  await page.getByRole('tab', { name: 'Feed', exact: true }).click();
  await page.getByRole('button', { name: 'Try the demo', exact: true }).click();
  check(!/Tammany/.test(await ranks()), 'The demo starts fresh each time');
  await page.reload();
  await page.getByRole('button', { name: 'Try the demo', exact: true }).waitFor();
  check(await stored() === storedBefore, 'Reloading ends the demo and changes nothing');
  check(errors.length === 0, errors.join('\n'));
  return { passed: true, flows: 'sample feed, photo fallback, hike search, prefilled log, discard warning, settings, bookmarks, location filter, validation, seven logs, repeat visits, binary comparisons, score unlock, duration filter, editing, saved after refresh, two tabs, 320px layout, laptop layout, demo, suggestions', errors };
}
