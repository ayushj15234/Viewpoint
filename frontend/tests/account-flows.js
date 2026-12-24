async page => {
  const site = 'http://localhost:8095';
  const database = 'http://127.0.0.1:54321';
  const errors = [];
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  const stamp = Date.now();
  const people = { ana: `ana-${stamp}@example.com`, ben: `ben-${stamp}@example.com` };
  const password = 'long enough 1';

  async function prepare(tab) {
    tab.setDefaultTimeout(15000);
    tab.on('pageerror', error => errors.push(error.message));
    tab.on('dialog', dialog => dialog.accept());
    await tab.setViewportSize({ width: 390, height: 844 });
    await tab.route('https://images.unsplash.com/**', route => route.abort());
    await tab.route('**/api/hikes?*', route => route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, json: { trails: [] } }));
    const button = name => tab.getByRole('button', { name, exact: typeof name === 'string' });
    const field = name => tab.getByRole('textbox', { name, exact: true });
    // Phones hide the tabs behind the account page and an open hike, so go back first.
    const openTab = async name => {
      while (!(await tab.getByRole('tab', { name, exact: true }).isVisible())) await tab.getByRole('button', { name: /^Back/ }).click();
      await tab.getByRole('tab', { name, exact: true }).click();
    };
    const shown = text => tab.getByText(text, { exact: true }).filter({ visible: true }).first().waitFor();
    const ranks = async () => {
      await openTab('Your rankings');
      return (await tab.getByRole('button', { name: /^Rank \d/ }).evaluateAll(rows => rows.map(row => row.getAttribute('aria-label').replace(/^Rank \d+: /, '')))).join();
    };
    return {
      tab, button, field, openTab, shown, ranks,
      async openAccount(name) { await openTab('Profile'); await button(name).click(); },
      async signIn(email) {
        await this.openAccount(/Sign in or create an account/);
        await field('Email').fill(email);
        await field('Password').fill(password);
        await field('Password').press('Enter');
        await tab.getByRole('heading', { name: 'Your account', exact: true }).waitFor();
      },
      async signUp(name, email) {
        await this.openAccount(/Sign in or create an account/);
        await button('Create an account').click();
        await field('Your name').fill(name);
        await field('Email').fill(email);
        await field('Password').fill('short');
        check(await button('Create account').isDisabled(), 'A short password is refused');
        await field('Password').fill(password);
        await button('Create account').click();
      },
      async signOut() {
        await this.openAccount(/Account Your name/);
        await button('Sign out').click();
        await tab.getByRole('heading', { name: 'Sign in', exact: true }).waitFor();
        await button('Back').click();
      },
      // Always prefers the new hike, so it ends up first in its group.
      async log(name) {
        if (!(await button('Log a hike').isVisible())) await openTab('Feed');
        await button('Log a hike').click();
        const dialog = tab.getByRole('dialog');
        await field('Search for your hike').fill(name);
        await dialog.getByRole('button', { name: `Add ${name} myself`, exact: true }).click();
        await dialog.getByRole('radio', { name: 'Loved it', exact: true }).click();
        await dialog.getByRole('radio', { name: 'Difficulty: Moderate', exact: true }).click();
        await dialog.getByRole('button', { name: /^(Save|Next)$/ }).click();
        while (await dialog.getByText('Which do you prefer?', { exact: true }).isVisible()) await dialog.getByRole('button', { name: `I prefer ${name}`, exact: true }).click();
        await dialog.waitFor({ state: 'hidden' });
      },
    };
  }

  // Hikes saved by the version before accounts, with its ids.
  const laptop = await prepare(page);
  await page.goto(site);
  await page.evaluate(() => localStorage.setItem('viewpoint.journal', JSON.stringify({ version: 1, saved: ['sample-lake'], hikes: [
    { id: '1766500000001', name: 'Mount Si', location: 'King County, Washington', difficulty: 4, notes: 'Clear day', sentiment: 'Loved it', hikedOn: '2026-05-02' },
    { id: '1766500000002', name: 'Snow Lake', difficulty: 3, notes: '', sentiment: 'Loved it', lengthMiles: 7.2 },
    { id: '1766500000003', name: 'Tiger Mountain', difficulty: 2, notes: '', sentiment: 'Not for me' },
  ] })));
  await page.reload();
  check(await laptop.ranks() === 'Mount Si,Snow Lake,Tiger Mountain', 'Saved hikes show without an account');

  // Signing up moves them into the account, in the same order.
  await laptop.signUp('Ana', people.ana);
  await page.getByRole('heading', { name: 'Your account', exact: true }).waitFor();
  await laptop.shown('Saved to your account');
  await laptop.openTab('Profile');
  await laptop.shown('Ana');
  check(await laptop.ranks() === 'Mount Si,Snow Lake,Tiger Mountain', 'The ranking survives signing up');
  check(await page.evaluate(() => JSON.parse(localStorage.getItem('viewpoint.journal')).hikes.length) === 0, 'The hikes moved, so another person here can’t get them');
  await laptop.log('Rattlesnake Ledge');
  await laptop.openTab('Profile');
  await laptop.shown('Saved to your account');
  await page.reload();
  check(await laptop.ranks() === 'Rattlesnake Ledge,Mount Si,Snow Lake,Tiger Mountain', 'Staying signed in after a refresh');

  // Another device: a wrong password fails, the right one shows the same ranking and details.
  const phone = await prepare(await (await page.context().browser().newContext()).newPage());
  await phone.tab.goto(site);
  await phone.openAccount(/Sign in or create an account/);
  await phone.field('Email').fill(people.ana);
  await phone.field('Password').fill('wrong password');
  await phone.button('Sign in').click();
  await phone.shown('That email and password don’t match an account.');
  await phone.openTab('Profile');
  await phone.signIn(people.ana);
  await phone.shown('Saved to your account');
  check(await phone.ranks() === 'Rattlesnake Ledge,Mount Si,Snow Lake,Tiger Mountain', 'The other device shows the same ranking');
  await phone.button('Rank 2: Mount Si').click();
  await phone.shown('Clear day');
  await phone.shown('Hiked May 2, 2026');

  // An edit on one device reaches the other when it is opened again.
  await phone.button('Edit this hike').click();
  await phone.button('Notes').click().catch(() => {});
  await phone.field('Hike notes').fill('Foggy after all');
  await phone.button('Save').click();
  await phone.shown('Foggy after all');
  await phone.openTab('Profile');
  await phone.shown('Saved to your account');
  await page.reload();
  await laptop.openTab('Your rankings');
  await laptop.button('Rank 2: Mount Si').click();
  await laptop.shown('Foggy after all');

  // With the database out of reach, a hike waits on the device, survives a refresh, and goes out once.
  await page.route(`${database}/**`, route => route.abort());
  await laptop.log('Mailbox Peak');
  await page.getByText('1 hike hasn’t reached your account yet.', { exact: false }).waitFor();
  await page.reload();
  check(await laptop.ranks() === 'Mailbox Peak,Rattlesnake Ledge,Mount Si,Snow Lake,Tiger Mountain', 'Hikes show while offline');
  await page.getByText('1 hike hasn’t reached your account yet.', { exact: false }).waitFor();
  await page.unroute(`${database}/**`);
  await laptop.button('Try again').click();
  await laptop.openTab('Profile');
  await laptop.shown('Saved to your account');
  await phone.tab.reload();
  await phone.openTab('Your rankings');
  await phone.button('Rank 1: Mailbox Peak').waitFor();

  // A name change is saved.
  await laptop.openAccount(/Account Your name/);
  await laptop.field('Your name').fill('Ana M');
  await laptop.button('Save name').click();
  await laptop.button('Back').click();
  await laptop.shown('Ana M');

  // Signing out hides the hikes. The next person in this browser sees none of them, on screen or in storage.
  await laptop.signOut();
  check(await laptop.ranks() === '', 'Signing out hides the hikes');
  await laptop.signUp('Copy', people.ana);
  await laptop.shown('There is already an account with this email. Sign in instead.');
  await laptop.openTab('Profile');
  await laptop.signUp('Ben', people.ben);
  await page.getByRole('heading', { name: 'Your account', exact: true }).waitFor();
  await laptop.shown('Saved to your account');
  check(await laptop.ranks() === '', 'A second account does not see the first one’s hikes');
  check(!(await page.evaluate(() => JSON.stringify(localStorage))).includes('Mailbox'), 'No trace of the first account is left');
  await laptop.log('Ebey Landing');

  // A second tab follows along when this one signs out.
  const second = await prepare(await page.context().newPage());
  await second.tab.goto(site);
  check(await second.ranks() === 'Ebey Landing', 'A second tab is signed in too');
  await laptop.signOut();
  await second.openTab('Profile');
  await second.button(/Sign in or create an account/).waitFor();
  check(await second.ranks() === '', 'Signing out reaches the other tab');

  // Google: the button leaves for Supabase with this site as the way back, and a refusal is explained.
  await laptop.openAccount(/Sign in or create an account/);
  let target;
  await page.route(`${database}/auth/v1/authorize?*`, route => { target = new URL(route.request().url()); return route.fulfill({ body: 'Google' }); });
  await laptop.button('Continue with Google').click();
  await page.getByText('Google', { exact: true }).waitFor();
  check(target.searchParams.get('provider') === 'google' && target.searchParams.get('redirect_to') === `${site}/`, `Google comes back to this site: ${target}`);
  await page.goto(`${site}/?error=access_denied&error_description=x`);
  await laptop.shown('Google sign-in didn’t finish. Try again, or use your email.');
  check(!page.url().includes('error'), 'The error leaves the address');
  // A confirmation link opened in a browser that didn't sign up can't sign in by itself.
  await page.goto(`${site}/?code=from-another-browser`);
  await laptop.shown('Sign-in didn’t finish here. If you just confirmed your email, sign in below.');

  // Small and large screens.
  await page.setViewportSize({ width: 320, height: 700 });
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'The account page fits a small phone');
  await page.setViewportSize({ width: 1280, height: 800 });
  await laptop.openTab('Feed');
  await page.getByRole('heading', { name: 'From your people', exact: true }).waitFor();
  check(errors.length === 0, errors.join('\n'));
  return { flows: 'hikes moved into a new account, sign up, sign in, staying signed in, a second device, edits, offline and retry, names, sign out, a second person in the same browser, two tabs, Google redirect' };
}
