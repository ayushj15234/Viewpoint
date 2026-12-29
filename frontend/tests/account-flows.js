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
      while (!(await tab.getByRole('tab', { name, exact: typeof name === 'string' }).isVisible())) await tab.getByRole('button', { name: /^Back/ }).click();
      await tab.getByRole('tab', { name, exact: typeof name === 'string' }).click();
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
        await this.openAccount(/Account Photo, name/);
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
  await phone.shown('Notes: Clear day');
  await phone.shown('Hiked May 2, 2026');

  // An edit on one device reaches the other when it is opened again.
  await phone.button('Edit this hike').click();
  await phone.button('Notes').click().catch(() => {});
  await phone.field('Hike notes').fill('Foggy after all');
  await phone.button('Save').click();
  await phone.shown('Notes: Foggy after all');
  await phone.openTab('Profile');
  await phone.shown('Saved to your account');
  await page.reload();
  await laptop.openTab('Your rankings');
  await laptop.button('Rank 2: Mount Si').click();
  await laptop.shown('Notes: Foggy after all');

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

  // A name, bio and photo are saved, and the other device shows them.
  await laptop.openAccount(/Account Photo, name/);
  await laptop.field('Your name').fill('Ana M');
  await laptop.field('Bio').fill('Lakes first, summits second');
  // A wide photo with a note hidden in its file, the way phones hide where it was taken.
  const plain = Buffer.from(await page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 1600, height: 900 });
    const draw = canvas.getContext('2d');
    draw.fillStyle = '#7fb3d5'; draw.fillRect(0, 0, 1600, 900);
    draw.fillStyle = '#2f5d46'; draw.beginPath(); draw.moveTo(350, 900); draw.lineTo(800, 200); draw.lineTo(1250, 900); draw.fill();
    return canvas.toDataURL('image/jpeg').split(',')[1];
  }), 'base64');
  const secret = Buffer.from('Exif\0\0GPS 47.4884 -121.7231');
  const tagged = Buffer.concat([plain.subarray(0, 2), Buffer.from([0xff, 0xe1, 0, secret.length + 2]), secret, plain.subarray(2)]);
  const choose = async (name, file) => {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), laptop.button(name).click()]);
    await chooser.setFiles(file);
  };
  const photoOf = person => person.tab.getByRole('img', { name: 'Your profile photo' }).filter({ visible: true }).first().getAttribute('src');
  const upload = page.waitForRequest(request => request.method() === 'POST' && request.url().includes('/object/avatars/'));
  await choose('Add a photo', { name: 'peak.jpg', mimeType: 'image/jpeg', buffer: tagged });
  await laptop.button('Change photo').waitFor();
  check(await laptop.field('Bio').inputValue() === 'Lakes first, summits second', 'Saving a photo keeps what is being typed');
  await laptop.button('Save profile').click();
  await laptop.shown('Profile saved.');
  const firstPhoto = await photoOf(laptop);
  const stored = await (await page.request.get(firstPhoto)).body();
  check(tagged.includes('GPS') && !stored.includes('GPS') && !stored.includes('Exif'), 'The stored photo has no hidden details');
  const size = await page.evaluate(async src => { const photo = await createImageBitmap(await (await fetch(src)).blob()); return [photo.width, photo.height].join(); }, firstPhoto);
  check(size === '512,512' && stored.length < 512 * 1024, `The stored photo is small and square: ${size}, ${stored.length} bytes`);
  check((await page.request.get(firstPhoto.split('?')[0])).status() >= 400, 'The photo does not open without its temporary link');
  await laptop.button('Back').click();
  await laptop.shown('Ana M');
  await laptop.shown('Lakes first, summits second');
  await phone.tab.reload();
  await phone.openTab('Profile');
  await phone.shown('Lakes first, summits second');
  check((await photoOf(phone)).includes('/avatars/'), 'The photo reaches the other device');

  // Someone else signed in can see the profile, but can't change it or its photo.
  const { authorization, apikey } = await (await upload).allHeaders();
  const other = await (await page.request.post(`${database}/auth/v1/signup`, { headers: { apikey }, data: { email: `eve-${stamp}@example.com`, password } })).json();
  const asEve = { apikey, authorization: `Bearer ${other.access_token}` };
  const seen = await (await page.request.get(`${database}/rest/v1/profiles?display_name=eq.Ana M&bio=eq.Lakes first, summits second&select=*&order=created_at.desc&limit=1`, { headers: asEve })).json();
  check(seen.length === 1 && !JSON.stringify(seen).includes('@'), 'Others see a profile without its email');
  const photoUrl = `${database}/storage/v1/object/avatars/${seen[0].photo_path}`;
  check((await page.request.get(photoUrl, { headers: asEve })).ok(), 'Others see the photo');
  await page.request.delete(photoUrl, { headers: asEve });
  check((await page.request.get(photoUrl, { headers: asEve })).ok(), 'Others can’t delete the photo');
  check(!(await page.request.post(photoUrl.replace(/[^/]+$/, 'abc.jpg'), { headers: { ...asEve, 'content-type': 'image/jpeg' }, data: stored })).ok(), 'Others can’t add a photo to this person’s folder');
  check((await (await page.request.patch(`${database}/rest/v1/profiles?id=eq.${seen[0].id}`, { headers: { ...asEve, prefer: 'return=representation' }, data: { bio: 'x' } })).json()).length === 0, 'Others can’t change the bio');
  const own = { apikey, authorization };
  check(!(await page.request.post(photoUrl.replace(/[^/]+$/, 'abc.jpg'), { headers: { ...own, 'content-type': 'text/html' }, data: '<p>' })).ok(), 'Only JPEGs are accepted');
  check(!(await page.request.post(photoUrl.replace(/[^/]+$/, 'abc.jpg'), { headers: { ...own, 'content-type': 'image/jpeg' }, data: Buffer.alloc(600 * 1024) })).ok(), 'Big files are refused');

  // Photos on a hike: picked while rating, shrunk without cropping, kept in order, and on the other device too.
  await laptop.openTab('Feed');
  await laptop.button('Log a hike').click();
  await laptop.field('Search for your hike').fill('Lake Serene');
  await laptop.button('Add Lake Serene myself').click();
  await page.getByRole('radio', { name: 'Loved it', exact: true }).click();
  await page.getByRole('radio', { name: 'Difficulty: Hard', exact: true }).click();
  const tallPhoto = Buffer.from(await page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 1500, height: 2400 });
    const draw = canvas.getContext('2d');
    // Random dots are the hardest thing to shrink, like leaves and gravel.
    const dots = draw.createImageData(1500, 2400);
    for (let i = 0; i < dots.data.length; i++) dots.data[i] = i % 4 === 3 ? 255 : Math.random() * 255;
    draw.putImageData(dots, 0, 0);
    return canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
  }), 'base64');
  const jpeg = (name, buffer) => ({ name, mimeType: 'image/jpeg', buffer });
  await choose('Add photos', [jpeg('wide.jpg', tagged), jpeg('tall.jpg', tallPhoto), jpeg('fake.jpg', Buffer.from('not a photo'))]);
  await laptop.shown('A photo couldn’t be opened. Try a JPEG or PNG.');
  await laptop.button('Remove photo 2').waitFor();
  check(await laptop.button('Remove photo 3').count() === 0, 'Only real photos are added');
  await laptop.button('Next').click();
  while (await page.getByText('Which do you prefer?', { exact: true }).isVisible()) await laptop.button('I prefer Lake Serene').click();
  await laptop.openTab('Profile');
  await laptop.shown('Saved to your account');
  await phone.tab.reload();
  await phone.openTab('Your rankings');
  await phone.button('Rank 1: Lake Serene').click();
  const hikePhoto = (person, name) => person.tab.getByRole('img', { name, exact: true }).filter({ visible: true }).first().getAttribute('src');
  await phone.shown('Ana M ranked Lake Serene #1 of 6');
  await phone.button('Open photo 1 of 2').click();
  const wideLink = await hikePhoto(phone, 'Photo 1 of 2');
  await phone.button('Next photo').click();
  const tallLink = await hikePhoto(phone, 'Photo 2 of 2');
  await phone.button('Close photo').click();
  const [wideFile, tallFile] = await Promise.all([wideLink, tallLink].map(async src => (await page.request.get(src)).body()));
  const measure = src => page.evaluate(async src => { const photo = await createImageBitmap(await (await fetch(src)).blob()); return [photo.width, photo.height].join(); }, src);
  check(!wideFile.includes('GPS') && !wideFile.includes('Exif'), 'Hike photos have no hidden details');
  check(await measure(wideLink) === '1600,900' && await measure(tallLink) === '1000,1600', 'Hike photos keep their shape');
  check(tallFile.length <= 1024 * 1024, `A detailed photo still fits: ${tallFile.length} bytes`);

  // Who can open a hike photo: its owner and accepted followers. Not strangers, pending followers or signed-out visitors.
  const [mine] = await (await page.request.get(`${database}/rest/v1/hikes?name=eq.Lake Serene&user_id=eq.${seen[0].id}&select=photos`, { headers: own })).json();
  const filePath = `${database}/storage/v1/object/hike-photos/${mine.photos[0]}`;
  const opens = async headers => (await page.request.get(filePath, { headers })).ok();
  const signs = async headers => (await page.request.post(filePath.replace('/object/', '/object/sign/'), { headers, data: { expiresIn: 60 } })).ok();
  const lists = async headers => { const files = await (await page.request.post(`${database}/storage/v1/object/list/hike-photos`, { headers, data: { prefix: seen[0].id } })).json(); return Array.isArray(files) ? files.length : 0; };
  const access = async headers => [await opens(headers), await signs(headers), await lists(headers)].join();
  const follow = `${database}/rest/v1/follows`;
  check(await access(own) === 'true,true,2', 'The owner opens their photos');
  check(await access(asEve) === 'false,false,0', 'A stranger can’t open, share or list them');
  check(await access({ apikey }) === 'false,false,0', 'A signed-out visitor can’t either');
  check((await page.request.get(filePath.replace('/object/', '/object/public/'))).status() >= 400, 'There is no public address');
  check((await page.request.post(follow, { headers: asEve, data: { followed_id: seen[0].id } })).ok(), 'Eve asks to follow');
  check(await access(asEve) === 'false,false,0', 'A pending follower can’t either');
  check((await page.request.patch(`${follow}?follower_id=eq.${other.user.id}`, { headers: own, data: { status: 'accepted' } })).ok(), 'Ana accepts');
  check(await access(asEve) === 'true,true,2', 'An accepted follower can');
  await page.request.delete(filePath, { headers: asEve });
  check(await opens(own), 'A follower can’t delete a photo');
  check(!(await page.request.post(filePath.replace(/[^/]+$/, 'abc.jpg'), { headers: { ...asEve, 'content-type': 'image/jpeg' }, data: wideFile })).ok(), 'A follower can’t add one');
  check((await page.request.delete(`${follow}?follower_id=eq.${other.user.id}`, { headers: own })).ok(), 'Ana removes Eve');
  check(await access(asEve) === 'false,false,0', 'A removed follower can’t open them any more');

  // Editing: discarding deletes only what was new, and saving deletes only what was removed.
  await phone.button('Edit this hike').click();
  const pick = async (person, files) => {
    const [chooser] = await Promise.all([person.tab.waitForEvent('filechooser'), person.button('Add photos').click()]);
    await chooser.setFiles(files);
  };
  await pick(phone, [jpeg('new.jpg', plain)]);
  await phone.button('Remove photo 3').waitFor();
  check(await lists(own) === 3, 'A picked photo is stored');
  await phone.button('Remove photo 1').click();
  await phone.button('Cancel').click();
  const settles = async (expected, message) => {
    for (let tries = 0; tries < 50 && await lists(own) !== expected; tries++) await page.waitForTimeout(100);
    check(await lists(own) === expected, message);
  };
  await settles(2, 'Discarding deletes the new photo only');
  check(await opens(own), 'Discarding keeps a photo that was removed by mistake');
  await phone.button('Edit this hike').click();
  await phone.button('Remove photo 1').click();
  await pick(phone, Array.from({ length: 6 }, (_, i) => jpeg(`${i}.jpg`, plain)));
  await phone.shown('A hike holds 5 photos, so some were left out.');
  check(await phone.button('Add photos').count() === 0, 'A full hike takes no more');
  await phone.button('Save').click();
  await phone.button('Open photo 5 of 5').waitFor();
  await settles(5, 'Saving deletes the removed photo');
  check(!(await opens(own)), 'The removed photo is gone');
  await phone.openTab('Profile');
  await phone.shown('Saved to your account');
  // Offline, the photo is refused with a reason and the hike can still be saved.
  await phone.openTab('Your rankings');
  await phone.button('Rank 2: Mailbox Peak').click();
  await phone.button('Edit this hike').click();
  await phone.tab.route(`${database}/storage/**`, route => route.abort());
  await pick(phone, [jpeg('new.jpg', plain)]);
  await phone.shown('A photo couldn’t be saved. Check your connection and try again.');
  await phone.tab.unroute(`${database}/storage/**`);
  await phone.button('Save').click();
  await phone.shown('No photos added to this hike yet.');

  // A file that isn't a photo is explained, a new photo replaces the old file, and a photo can be removed.
  await laptop.openAccount(/Account Photo, name/);
  await choose('Change photo', { name: 'fake.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not a photo') });
  await laptop.shown('That photo couldn’t be opened. Try a JPEG or PNG.');
  await choose('Change photo', { name: 'peak.jpg', mimeType: 'image/jpeg', buffer: plain });
  await page.waitForFunction(old => { const photo = document.querySelector('[aria-label="Your profile photo"] img, img[alt="Your profile photo"]'); return photo && photo.src !== old; }, firstPhoto);
  await laptop.button('Remove photo').click();
  await laptop.button('Add a photo').waitFor();
  check(!(await page.request.get(photoUrl, { headers: own })).ok(), 'The old file is gone');
  await laptop.button('Back').click();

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
  // A second visit reaches another device, which keeps one spot with the newest rating and shows both.
  await laptop.button('Log a hike').click();
  await laptop.field('Search for your hike').fill('Ebey Landing');
  await laptop.button('Log another visit to Ebey Landing').click();
  await page.getByRole('radio', { name: 'Not for me', exact: true }).click();
  await page.getByRole('radio', { name: 'Difficulty: Hard', exact: true }).click();
  await laptop.button('Save').click();
  await laptop.openTab('Profile');
  await laptop.shown('Saved to your account');
  const tablet = await prepare(await (await page.context().browser().newContext()).newPage());
  await tablet.tab.goto(site);
  await tablet.signIn(people.ben);
  await tablet.shown('Saved to your account');
  check(await tablet.ranks() === 'Ebey Landing', 'Two visits share one spot');
  await tablet.shown('Not for me · Hiked 2 times');
  await tablet.button('See all 2 ratings of Ebey Landing').click();
  await tablet.tab.getByRole('dialog').getByText('Loved it', { exact: true }).waitFor();
  await tablet.tab.getByRole('dialog').getByText('Not for me · Newest', { exact: true }).waitFor();

  // Following: Ben finds Ana, sees nothing until she accepts, and then only reads.
  const ana = phone, ben = tablet;
  await ana.log('Heather Lake');
  await ana.button('Log a hike').click();
  await ana.field('Search for your hike').fill('Heather Lake');
  await ana.button('Log another visit to Heather Lake').click();
  await ana.tab.getByRole('radio', { name: 'It was okay', exact: true }).click();
  await ana.tab.getByRole('radio', { name: 'Difficulty: Hard', exact: true }).click();
  await ana.button('Save').click();
  await ana.openTab('Profile');
  await ana.shown('Saved to your account');
  const friends = async person => { await person.openTab(/^Profile/); await person.button(/Friends/).click(); };
  await ben.button('Close ratings').click();
  await friends(ben);
  await ben.field('Find people by name').fill('nobody % here');
  await ben.shown('Nobody called “nobody % here” yet. Check the spelling, or ask your friend which name they use here.');
  await ben.field('Find people by name').fill('%%');
  await ben.shown('Nobody called “%%” yet. Check the spelling, or ask your friend which name they use here.');
  await ben.field('Find people by name').fill('ben');
  await ben.tab.getByText('Searching…', { exact: true }).waitFor({ state: 'hidden' });
  // Other test runs may have left people called Ana M, so open the one with this run's hikes.
  await ben.field('Find people by name').fill('ana m');
  const row = ben.button('Open Ana M’s profile').first();
  await row.click();
  await ben.shown('Ana’s hikes are private');
  check(await ben.button(/^Rank /).count() === 0, 'A stranger sees no hikes');
  await ben.button('Follow').click();
  await ben.shown('Request sent');
  check(await ben.button(/^Rank /).count() === 0, 'A pending follower sees no hikes');
  await ben.openTab('Feed');
  await ben.shown('Waiting for an answer');
  check(await ben.button(/^View /).count() === 0, 'A pending follower’s feed is empty');
  await friends(ben);
  await ben.field('Find people by name').fill('ana m');
  await ben.button('Open Ana M’s profile').first().click();
  await ben.button('Cancel request').click();
  await ben.button('Follow').click();
  await ben.shown('Request sent');
  await ben.button('Back').click();
  check(await ben.field('Find people by name').inputValue() === 'ana m', 'The search is still there after going back');
  await ben.shown('Requested');

  await ana.tab.reload();
  await ana.tab.getByRole('tab', { name: 'Profile, 1 follow request', exact: true }).click();
  await ana.button(/Friends 1 follow request/).click();
  await ana.button('Decline Ben').click();
  await ana.tab.getByRole('heading', { name: /^Follow requests/ }).waitFor({ state: 'hidden' });
  await ben.button('Open Ana M’s profile').first().click();
  await ben.button('Follow').click();
  await ben.shown('Request sent');
  await ana.openTab('Feed');
  await ana.openTab(/^Profile/);
  await ana.button(/Friends 1 follow request/).click();
  // A failed answer is explained and can be tried again.
  await ana.tab.route(`${database}/rest/v1/follows*`, route => route.abort());
  await ana.button('Accept Ben').click();
  await ana.shown('That didn’t work. Check your connection and try again.');
  await ana.tab.unroute(`${database}/rest/v1/follows*`);
  await ana.button('Accept Ben').click();
  await ana.shown('Followers · 1');
  await ana.openTab('Profile');
  await ana.tab.getByRole('tab', { name: 'Profile', exact: true }).waitFor();

  // The feed: Ana's hikes, newest first, with every visit, and nobody Ben doesn't follow.
  await ben.openTab('Feed');
  await ben.button('View Heather Lake, reviewed by Ana M').first().waitFor();
  const feed = () => ben.button(/^View /).evaluateAll(rows => rows.map(row => row.getAttribute('aria-label')));
  const posts = await feed();
  check(posts[0] === 'View Heather Lake, reviewed by Ana M' && posts[1] === posts[0], `The newest hikes come first: ${posts}`);
  check(posts.every(label => label.endsWith('reviewed by Ana M')), `Only followed people are in the feed: ${posts}`);
  check(posts.length === 8, `Every visit is in the feed once: ${posts.length}`);
  check(await ben.tab.getByText(/Sample|fictional/).filter({ visible: true }).count() === 0, 'No samples once signed in');
  await ben.tab.getByText(/^Logged today · Hiked /).first().waitFor();
  await ben.field('Search hikes, places, or friends').fill('serene');
  check((await feed()).join() === 'View Lake Serene, reviewed by Ana M', 'The feed can be searched');
  await ben.button('Open photo 1 of 5').click();
  await ben.tab.waitForFunction(() => { const photo = document.querySelector('[role=dialog] img'); return photo && photo.naturalWidth > 0; });
  await ben.button('Close photo').click();
  await ben.button('Clear search').click();
  await ben.button('Big climbs').click();
  check((await feed()).map(label => label.slice(5).split(',')[0]).join() === 'Heather Lake,Lake Serene,Mount Si', `Big climbs keeps hard hikes: ${await feed()}`);
  await ben.button('All hikes').click();
  await ben.button('View Heather Lake, reviewed by Ana M').first().click();
  await ben.shown('Ana’s newest visit');
  check(await ben.button(/^Edit|^Log another visit/).count() === 0, 'A hike from the feed can’t be edited');
  await ben.button('See all 2 ratings of Heather Lake').click();
  await ben.shown('Ana’s ratings of Heather Lake');
  await ben.button('Close ratings').click();
  await ben.button('Back to Feed').click();

  // Want to hike: saved from the feed or searched for, kept in the account, and gone once logged.
  await ben.button('Save Lake Serene to Next up').click();
  await ben.button('Remove Lake Serene from Next up').waitFor();
  await ben.tab.route(`${database}/rest/v1/wanted_trails*`, route => route.abort());
  await ben.button('Save Heather Lake to Next up').first().click();
  await ben.shown('Next up couldn’t be changed. Check your connection and try again.');
  await ben.button('Save Heather Lake to Next up').first().waitFor();
  await ben.tab.unroute(`${database}/rest/v1/wanted_trails*`);
  await ben.button(/A little list of what’s next. 1 hike saved/).click();
  await ben.button('Add a hike').click();
  await ben.field('Search for your hike').fill('Wallace Falls');
  await ben.button('Add Wallace Falls myself').click();
  await ben.button('Log Wallace Falls').waitFor();
  await ben.button('Remove Lake Serene from Want to hike').click();
  await ben.button('Remove Lake Serene from Want to hike').waitFor({ state: 'hidden' });
  await ben.tab.waitForTimeout(500);
  await ben.tab.reload();
  await ben.openTab('Your lists');
  await ben.button('Want to hike').click();
  await ben.button('Log Wallace Falls').waitFor();
  check(await ben.button(/^Remove .* from Want to hike$/).count() === 1, 'The list is the same after a refresh');
  await ben.button('Log Wallace Falls').click();
  await ben.tab.getByRole('radio', { name: 'Not for me', exact: true }).click();
  await ben.tab.getByRole('radio', { name: 'Difficulty: Easy', exact: true }).click();
  await ben.button(/^(Save|Next)$/).click();
  while (await ben.tab.getByText('Which do you prefer?', { exact: true }).isVisible()) await ben.button('I prefer Wallace Falls').click();
  await ben.tab.getByRole('dialog').waitFor({ state: 'hidden' });
  await ben.button('Want to hike').click();
  await ben.tab.getByText(/^Nothing here yet/).waitFor();

  // A suggestion can be saved to the account, and shows as saved after a refresh.
  await ana.tab.route('**/api/suggestions', route => route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, json: { state: 'Washington', in_state: [{ name: 'Twin Falls', location: 'King, Washington', miles: 3.8, climb_feet: 810, difficulty: 2, lat: 47.45, lon: -121.7, why: 'You loved Lake Serene. This one is about as hard.' }], other_states: [] } }));
  await ana.openTab(/^Your lists/);
  await ana.button('For you').click();
  await ana.button('Save Twin Falls to Next up').click();
  await ana.button('Remove Twin Falls from Next up').waitFor();
  await ana.tab.waitForTimeout(500);
  await ana.tab.reload();
  await ana.openTab(/^Your lists/);
  await ana.button('Want to hike').click();
  await ana.button('Log Twin Falls').waitFor();
  await ana.button('For you').click();
  await ana.button('Remove Twin Falls from Next up').click();
  await ana.button('Save Twin Falls to Next up').waitFor();

  await friends(ben);
  await ben.field('Find people by name').fill('ana m');
  await ben.button('Open Ana M’s profile').first().click();
  await ben.shown('Ana’s rankings · 7');
  const order = await ben.button(/^Rank \d/).evaluateAll(rows => rows.map(row => row.getAttribute('aria-label').replace(/^Rank \d+: /, '')).join());
  check(order === await ana.ranks(), `A follower sees the same order: ${order}`);
  await ben.button('See all 2 ratings of Heather Lake').click();
  await ben.shown('Ana’s ratings of Heather Lake');
  await ben.shown('It was okay · Newest');
  await ben.button('Close ratings').click();
  await ben.button(/^Rank \d: Lake Serene/).click();
  await ben.shown('Ana’s review');
  await ben.button('Open photo 1 of 5').click();
  await ben.tab.waitForFunction(() => { const photo = document.querySelector('[role=dialog] img'); return photo && photo.naturalWidth > 0; });
  await ben.button('Close photo').click();
  check(await ben.button(/^Edit|^Log another visit/).count() === 0, 'Someone else’s hike can’t be edited');
  await ben.button('Log this hike').click();
  await ben.tab.getByRole('dialog').getByText('Lake Serene').first().waitFor();
  await ben.button('Cancel').click();
  await ben.button('Back to Ana’s hikes').click();
  // Following is one-way.
  await friends(ana);
  await ana.button('Open Ben’s profile').click();
  await ana.shown('Follows you');
  await ana.shown('Ben’s hikes are private');
  await ana.button('Follow back').waitFor();
  await ana.button('Back').click();
  await ana.button('Remove Ben').click();
  await ana.button('Keep Ben').click();
  await ana.button('Remove Ben').click();
  await ana.button('Remove Ben').click();
  await ana.tab.getByText('Followers · 1', { exact: true }).waitFor({ state: 'hidden' });
  await ben.button('Back').click();
  await ben.button('Open Ana M’s profile').first().click();
  await ben.shown('Ana’s hikes are private');
  check(await ben.button(/^Rank /).count() === 0, 'A removed follower sees no hikes');
  await ben.openTab('Feed');
  await ben.shown('Your feed starts with a friend');
  check(await ben.button(/^View /).count() === 0, 'A removed follower’s feed is empty');
  check(await ana.ranks() === order, 'Nothing a follower did changed the ranking');

  // A second tab follows along when this one signs out.
  const second = await prepare(await page.context().newPage());
  await second.tab.goto(site);
  check(await second.ranks() === 'Wallace Falls,Ebey Landing', 'A second tab is signed in too');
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

  // On the live address, Google's own button is used, so Google shows that address. Its script and answer are faked here.
  const live = 'https://viewpoint-kohl.vercel.app';
  const visitor = await prepare(await (await page.context().browser().newContext()).newPage());
  await visitor.tab.route(`${live}/**`, async route => {
    const file = await page.request.get(route.request().url().replace(live, site));
    await route.fulfill({ status: 200, headers: { 'content-type': file.headers()['content-type'] }, body: await file.body() });
  });
  await visitor.tab.route('https://accounts.google.com/gsi/client', route => route.fulfill({ contentType: 'text/javascript', body: `
    let options;
    window.google = { accounts: { id: {
      initialize: given => { options = given; },
      renderButton: parent => { const button = document.createElement('button'); button.textContent = 'Official Google button'; button.onclick = () => options.callback({ credential: 'nonce:' + options.nonce }); parent.append(button); },
    } } };` }));
  const session = await (await page.request.post(`${database}/auth/v1/token?grant_type=password`, { headers: { apikey }, data: { email: people.ana, password } })).json();
  let answer;
  await visitor.tab.route(`${database}/auth/v1/token?grant_type=id_token`, route => {
    answer = route.request().postDataJSON();
    return route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, json: session });
  });
  await visitor.tab.goto(live);
  await visitor.openAccount(/Sign in or create an account/);
  await visitor.button('Official Google button').waitFor();
  check(!(await visitor.button('Continue with Google').isVisible()), 'Only one Google button shows');
  await visitor.button('Official Google button').click();
  await visitor.tab.getByRole('heading', { name: 'Your account', exact: true }).waitFor();
  const hashed = await page.evaluate(async text => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map(byte => byte.toString(16).padStart(2, '0')).join(''), answer.nonce);
  check(answer.provider === 'google' && answer.id_token === `nonce:${hashed}`, 'Google’s answer goes to Supabase with the matching one-time code');
  // When Google's script is blocked, the older button still works.
  await visitor.signOut();
  await visitor.tab.unroute('https://accounts.google.com/gsi/client');
  await visitor.tab.route('https://accounts.google.com/**', route => route.abort());
  await visitor.tab.reload();
  await visitor.openAccount(/Sign in or create an account/);
  await visitor.button('Continue with Google').waitFor();

  // Small and large screens.
  await page.setViewportSize({ width: 320, height: 700 });
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'The account page fits a small phone');
  await page.setViewportSize({ width: 1280, height: 800 });
  await laptop.openTab('Feed');
  await page.getByRole('heading', { name: 'From your people', exact: true }).waitFor();
  check(errors.length === 0, errors.join('\n'));
  return { flows: 'hikes moved into a new account, sign up, sign in, staying signed in, a second device, edits, offline and retry, names, sign out, a second person in the same browser, repeat visits on two devices, two tabs, bio and photo, photos on hikes, other people’s access to them, following, the friends feed, the want to hike list, saving a suggestion, both Google buttons' };
}
