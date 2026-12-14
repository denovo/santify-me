import { readFileSync, writeFileSync } from 'node:fs';

// Both entry points boot the same Angular build, but crawlers and social
// preview bots need the team metadata before JavaScript runs.
const root = 'dist/santify-me/browser';
const index = readFileSync(`${root}/index.html`, 'utf8');
const styles = index.match(/<link rel="stylesheet"[^>]*>/g);
const scripts = index.match(/<script src="[^"]+" type="module"><\/script>/g);
if (!styles || !scripts) throw new Error('Angular entry points missing from index.html');
const team = readFileSync('src/team.html', 'utf8')
  .replace('</head>', `${styles.join('')}\n  </head>`)
  .replace('</body>', `${scripts.join('')}\n  </body>`);
writeFileSync(`${root}/team.html`, team);
