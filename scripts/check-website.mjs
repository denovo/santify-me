import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { setTimeout } from 'node:timers/promises';

const sites = ['https://santify.me', 'https://www.santify.me'];

async function get(url, contentType, headers) {
  const response = await fetch(url, {
    headers,
    redirect: 'error',
    signal: AbortSignal.timeout(10_000),
  });
  assert.equal(response.status, 200, `${url}: expected HTTP 200`);
  assert.match(response.headers.get('content-type') ?? '', contentType, `${url}: wrong content type`);
  return response;
}

async function checkSite(origin) {
  const start = performance.now();
  const home = await get(`${origin}/`, /^text\/html\b/, {
    Accept: 'text/html',
    'Sec-Fetch-Dest': 'document',
    'User-Agent':
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
  });
  const homeMs = Math.round(performance.now() - start);
  const html = await home.text();
  assert.match(html, /<app-root>[\s\S]*?<\/app-root>/, `${origin}: homepage is missing the app shell`);
  assert.match(html, /<link rel="canonical" href="https:\/\/santify\.me\/"/);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1] ?? '{}');
  assert.ok(schema['@graph']?.some(item => item['@type'] === 'WebApplication' && item.url === 'https://santify.me/'));

  const result = await get(`${origin}/ngsw.json`, /^application\/json\b/);
  const { appData, hashTable } = await result.json();
  const release = appData?.release;
  assert.match(release ?? '', /^[a-f0-9]{10}$/, `${origin}: invalid release in the service worker`);
  const prefix = `/release/${release}`;
  const team = await (await get(`${origin}/team`, /^text\/html\b/)).text();
  assert.ok(team.includes('rel="canonical" href="https://santify.me/team"'));
  assert.ok(team.includes(`https://santify.me${prefix}/art/team-social.jpg`));
  assert.ok(html.includes(`property="og:image" content="https://santify.me${prefix}/og-image.png"`));
  assert.ok(html.includes(`${prefix}/art/wordmark.svg`), `${origin}: homepage and service worker disagree`);
  const main = Object.keys(hashTable).find((name) => /^\/main-.+\.js$/.test(name));
  const styles = Object.keys(hashTable).find((name) => /^\/styles-.+\.css$/.test(name));
  assert.ok(main && styles, `${origin}: service worker is missing the JS or CSS bundle`);
  assert.ok(html.includes(main.slice(1)) && html.includes(styles.slice(1)), `${origin}: homepage references the wrong bundles`);

  await Promise.all([
    ['/index.html', /^text\/html\b/],
    [main, /^(text|application)\/javascript\b/],
    [styles, /^text\/css\b/],
    [`${prefix}/manifest.webmanifest`, /^application\/manifest\+json\b/],
    [`${prefix}/art/wordmark.svg`, /^image\/svg\+xml\b/],
    [`${prefix}/art/example-santa.webp`, /^image\/webp\b/],
    [`${prefix}/art/example-tree.webp`, /^image\/webp\b/],
    [`${prefix}/art/example-pudding.webp`, /^image\/webp\b/],
    [`${prefix}/art/example-rudolph.webp`, /^image\/webp\b/],
    [`${prefix}/art/team-before.webp`, /^image\/webp\b/],
    [`${prefix}/art/team-after.webp`, /^image\/webp\b/],
    [`${prefix}/art/team-social.jpg`, /^image\/jpeg\b/],
    [`${prefix}/art/santa-waving.svg`, /^image\/svg\+xml\b/],
  ].map(async ([urlPath, type]) => {
    const response = await get(`${origin}${urlPath}`, type);
    const bytes = Buffer.from(await response.arrayBuffer());
    const hash = createHash('sha1').update(bytes).digest('hex');
    assert.equal(hash, hashTable[urlPath], `${origin}${urlPath}: content differs from the service worker manifest`);
  }));

  await get(`${origin}/ngsw-worker.js`, /^(text|application)\/javascript\b/);
  await get(`${origin}${prefix}/og-image.png`, /^image\/png\b/);
  console.log(`${origin} is healthy: release ${release}, homepage ${homeMs} ms`);
}

try {
  await Promise.all(sites.map(checkSite));
} catch (error) {
  // Confirm a failure before alerting; a deployment may briefly serve mixed versions.
  console.warn(`First attempt failed: ${error.message}. Checking again in 15 seconds.`);
  await setTimeout(15_000);
  await Promise.all(sites.map(checkSite));
}
