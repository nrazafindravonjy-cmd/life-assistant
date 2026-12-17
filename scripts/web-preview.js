// Builds the browser preview (native parts shimmed in web-shims/) into dist-web/, with relative paths so it runs from any folder.
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const out = path.join(__dirname, '..', 'dist-web');
fs.rmSync(out, { recursive: true, force: true });
execSync(`npx expo export -p web --output-dir ${out}`, { stdio: 'inherit' });
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
for (const f of walk(out).filter((f) => /\.(js|html|css)$/.test(f))) {
  const s = fs.readFileSync(f, 'utf8').replace(/(["'(])\/(_expo|assets)\//g, '$1$2/').replace(/href="\/favicon/g, 'href="favicon');
  fs.writeFileSync(f, s);
}
// Pin the asset base to the page's folder, then present the app at "/" so the router starts on Today.
const boot = `<script>(function(){var b=document.createElement('base');b.href=location.href.replace(/[?#].*$/,'').replace(/[^/]*$/,'');document.head.prepend(b);try{history.replaceState(null,'','/')}catch(e){}})()</script>`;
const idx = path.join(out, 'index.html');
fs.writeFileSync(idx, fs.readFileSync(idx, 'utf8').replace('<head>', '<head>' + boot + '<style>html{background:#dfe7ee}#root{max-width:480px;margin:0 auto;box-shadow:0 0 40px rgba(0,0,0,.08)}</style>').replace('<title>', '<meta name="claude:search" content="A browser preview of The Life Assistant, a personal all-in-one Android app for tasks, notes, money in Ariary, health, habits, journal and self-assessment. Glass cards over a calm ocean background with a floating tab bar. Data is sample-free and stays in this browser."><title>'));
// The artifact host reserves names starting with "_", so serve the bundle from expo/ instead of _expo/.
fs.renameSync(path.join(out, '_expo'), path.join(out, 'expo'));
for (const f of walk(out).filter((f) => /\.(js|html)$/.test(f))) fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replaceAll('_expo/static/', 'expo/static/'));
