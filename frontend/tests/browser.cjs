// Serves the exported web app on port 8095 and runs a flow file against it in Chromium: current-flows.js unless another is named.
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const root = path.resolve('dist');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.ttf': 'font/ttf', '.ico': 'image/x-icon' };

function serve(request, response) {
  const file = path.join(root, decodeURIComponent(request.url.split('?')[0]));
  const found = file.startsWith(root + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile();
  const target = found ? file : path.join(root, 'index.html');
  response.setHeader('Content-Type', types[path.extname(target)] ?? 'application/octet-stream');
  fs.createReadStream(target).pipe(response);
}

async function main() {
  if (!fs.existsSync(path.join(root, 'index.html'))) throw new Error('No web build found. Run: npx expo export --platform web');
  const { chromium } = require('playwright');
  // A flow file is a single function expression, the format playwright-cli run-code expects.
  const flow = (0, eval)(`(${fs.readFileSync(path.join(__dirname, process.argv[2] ?? 'current-flows.js'), 'utf8')})`);
  const server = http.createServer(serve);
  await new Promise((resolve, reject) => server.once('error', reject).listen(8095, resolve));
  const browser = await chromium.launch();
  try {
    const page = await (await browser.newContext()).newPage();
    page.setDefaultTimeout(15000);
    const result = await flow(page);
    console.log(`Browser checks passed: ${result.flows}.`);
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
