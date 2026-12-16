// Embeds web/app.html (the PC web app) into lib/webui.ts so the phone can serve it.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'web/app.html'), 'utf8');
fs.writeFileSync(path.join(root, 'lib/webui.ts'),
  `// Generated from web/app.html by scripts/build-web.js — edit the HTML, then run: node scripts/build-web.js\nexport const webApp = ${JSON.stringify(html)};\n`);
