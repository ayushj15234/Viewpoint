async page => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  await page.setViewportSize({ width: 390, height: 844 });
  // Sample photos come from another website. Blocking them keeps runs repeatable and checks the fallback.
  await page.route('https://images.unsplash.com/**', route => route.abort());
  await page.goto('http://localhost:8095');
  await page.getByText('Photo unavailable', { exact: true }).first().waitFor();
  check(await page.getByRole('button', { name: /^View .*reviewed by/ }).count() === 3, 'Feed shows three sample reviews');
  await page.getByText('Sample feed · People and reviews are fictional.', { exact: true }).waitFor();

  // Log this hike: prefilled name, and a discard warning only after a change.
  const dialog = page.getByRole('dialog');
  const save = dialog.getByRole('button', { name: 'Save', exact: true });
  const cancel = dialog.getByRole('button', { name: 'Cancel', exact: true });
  const hikeName = dialog.getByRole('textbox', { name: 'Hike name', exact: true });
  await page.evaluate(() => { window.__prompts = 0; window.confirm = () => { window.__prompts++; return false; }; });
  await page.getByRole('button', { name: 'View Lake Minnewaska, reviewed by Sam Patel', exact: true }).click();
  await page.getByRole('heading', { name: 'Lake Minnewaska', exact: true }).waitFor();
  await page.getByText('Fairly easy', { exact: true }).filter({ visible: true }).waitFor();
  await page.setViewportSize({ width: 320, height: 700 });
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Details fit a narrow viewport');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Log this hike', exact: true }).click();
  check(await hikeName.inputValue() === 'Lake Minnewaska', 'Log this hike prefills the name');
  await cancel.click();
  await dialog.waitFor({ state: 'hidden' });
  check(await page.evaluate(() => window.__prompts === 0), 'Unchanged form closes without a warning');
  await page.getByRole('button', { name: 'Log this hike', exact: true }).click();
  await dialog.getByRole('textbox', { name: 'Hike notes', exact: true }).fill('A great morning.');
  await cancel.click();
  check(await page.evaluate(() => window.__prompts === 1), 'Changed form asks before discarding');
  check(await dialog.getByRole('textbox', { name: 'Hike notes', exact: true }).inputValue() === 'A great morning.', 'Keep editing preserves notes');
  await hikeName.fill('   ');
  await dialog.getByRole('radio', { name: 'Loved it', exact: true }).click();
  await dialog.getByRole('radio', { name: 'Difficulty: Moderate', exact: true }).click();
  check(await save.isDisabled(), 'Blank name cannot save');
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
  for (let i = 1; i <= 7; i++) {
    await page.getByRole('button', { name: 'Log a hike', exact: true }).click();
    check(await page.getByRole('button', { name: 'Save', exact: true }).isDisabled(), 'Empty form must not save');
    await page.getByRole('textbox', { name: 'Hike name', exact: true }).fill(`Test trail ${i}`);
    await page.getByRole('radio', { name: 'Loved it', exact: true }).click();
    await page.getByRole('radio', { name: 'Difficulty: Moderate', exact: true }).click();
    await page.getByRole('textbox', { name: 'Location', exact: true }).fill('New York');
    check(!(await dialog.getByRole('alert').count()), 'A location shows no number error');
    await page.getByRole('textbox', { name: 'Duration in minutes' }).fill('-1');
    check(await page.getByRole('button', { name: 'Save', exact: true }).isDisabled(), 'Invalid duration blocked');
    await page.getByRole('textbox', { name: 'Duration in minutes' }).fill('120');
    await page.getByRole('textbox', { name: 'Length in miles' }).fill('4');
    if (i === 7) {
      const date = page.getByLabel('Date hiked', { exact: true });
      await date.fill('2999-01-01');
      check(await save.isDisabled(), 'A future date cannot save');
      await date.fill('2026-03-01');
    }
    await page.getByRole('textbox', { name: 'Hike notes', exact: true }).fill(`Notes for trail ${i}`);
    if (i === 1) await page.getByRole('button', { name: 'Save', exact: true }).dblclick();
    else await page.getByRole('button', { name: 'Save', exact: true }).click();
    if (i > 1) {
      await page.getByText('Which hike did you enjoy more?', { exact: true }).waitFor();
      while (await page.getByRole('button', { name: `I enjoyed Test trail ${i} more`, exact: true }).count()) await page.getByRole('button', { name: `I enjoyed Test trail ${i} more`, exact: true }).click();
    }
    await dialog.waitFor({ state: 'hidden' });
    await page.getByRole('heading', { name: 'Your lists' }).waitFor();
    if (i < 7) await page.getByText(`Your scores unlock at 7 hikes`, { exact: false }).waitFor();
  }
  await page.getByText('Your personal scores are unlocked', { exact: true }).waitFor();
  await page.getByRole('button', { name: /Test trail 7/ }).click();
  await page.getByText('Your personal score', { exact: true }).waitFor();
  await page.getByText('Notes for trail 7', { exact: true }).waitFor();
  await page.getByText('Hiked Mar 1, 2026', { exact: true }).filter({ visible: true }).waitFor();
  check(!(await page.getByText('Revealed after seven ranked hikes', { exact: true }).count()), 'Detail unlocked');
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
  await page.getByRole('button', { name: /Test trail 7/ }).click();
  await page.getByRole('tab', { name: 'Your rankings', exact: true }).click();
  await page.getByRole('heading', { name: 'Your rankings', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Log a hike', exact: true }).click();
  await hikeName.fill('Resize me');
  await page.setViewportSize({ width: 390, height: 844 });
  check(await hikeName.inputValue() === 'Resize me', 'Resizing keeps the form');
  await cancel.click();
  await dialog.waitFor({ state: 'hidden' });
  await feedTabAt('bottom');
  check(errors.length === 0, errors.join('\n'));
  return { passed: true, flows: 'sample feed, photo fallback, prefilled log, discard warning, settings, bookmarks, location filter, validation, seven logs, binary comparisons, score unlock, duration filter, saved after refresh, two tabs, 320px layout, laptop layout', errors };
}
