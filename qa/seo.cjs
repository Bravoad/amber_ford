// node qa/seo.cjs [https://bravoad.github.io/amber_ford/]
const assert = require('node:assert/strict');
const {readFile} = require('node:fs/promises');
const {resolve} = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

const site = 'https://bravoad.github.io/amber_ford/';
const game = process.argv[2] ? new URL(process.argv[2]) : pathToFileURL(resolve(__dirname,'../dist/index.html'));
const guide = new URL('guide.html',game);
const sitemap = new URL('sitemap.xml',game);
const clean = url => url.split(/[?#]/)[0].replace(/\/index\.html$/,'/');

async function checkLink(page,target,scope='body'){
  const links = await page.locator(scope+' a[href]:visible').evaluateAll(nodes=>nodes.map(a=>a.href));
  assert(links.some(url=>clean(url)===clean(target.href)), 'Missing visible link to '+target.href);
}

async function checkPage(page,url,canonical,target){
  const response = await page.goto(url.href,{waitUntil:'domcontentloaded'});
  assert(response.ok(),url.href);
  assert.doesNotMatch(response.headers()['x-robots-tag']||'',/\b(noindex|none)\b/i);
  assert.equal(await page.locator('meta[name="robots" i][content*="noindex" i],meta[name="robots" i][content="none" i]').count(),0);
  const title = (await page.title()).trim();
  assert(title);
  const heading = page.locator('h1');
  assert.equal(await heading.count(),1);
  assert(await heading.isVisible() && (await heading.innerText()).trim());
  const meta = selector=>page.locator('meta['+selector+']').getAttribute('content');
  const summary = (await meta('name="description"')).trim();
  assert(summary.length>=40 && summary.length<=300,'Check description on '+url.href);
  assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'),canonical);
  assert.match(await meta('property="og:image"'),/^https:\/\//);
  const data = await page.locator('script[type="application/ld+json"]').allTextContents();
  assert(data.length,'Missing JSON-LD on '+url.href);
  const types = [];
  for(const json of data) JSON.parse(json,(key,value)=>{
    if(key==='@type')types.push(...[value].flat());
    return value;
  });
  if(url===game)assert(types.includes('VideoGame'));
  await checkLink(page,target);
  return title;
}

(async()=>{
  const browser = await chromium.launch({channel:'msedge',headless:true});
  try {
    const context = await browser.newContext({javaScriptEnabled:false});
    const page = await context.newPage();
    const title = await checkPage(page,game,site,guide);
    assert.notEqual(await checkPage(page,guide,site+'guide.html',game),title);
    const xml = sitemap.protocol==='file:' ? await readFile(sitemap,'utf8') :
      await (await context.request.get(sitemap.href,{failOnStatusCode:true})).text();
    const urls = await page.evaluate(source=>{
      const doc = new DOMParser().parseFromString(source,'application/xml');
      return [...doc.querySelectorAll('urlset > url > loc')].map(el=>el.textContent.trim());
    },xml);
    for(const url of [site,site+'guide.html'])assert(urls.includes(url),'Missing sitemap entry for '+url);

    const live = await browser.newPage({reducedMotion:'reduce'});
    const retryTest=process.argv.includes('--interrupt');
    let interrupted=false, retried=false;
    if(retryTest){
      assert.match(game.protocol,/^https?:$/);
      await live.route('**/art/valley.webp*',route=>{
        if(!interrupted){interrupted=true;return route.abort('connectionreset')}
        retried=true;
        return route.continue();
      });
    }
    await live.goto(game.href,{waitUntil:'domcontentloaded'});
    await live.locator('#spot1').waitFor({timeout:150000});
    if(retryTest)assert(interrupted && retried,'Failed map request was not retried');
    await live.locator('#help').click();
    await checkLink(live,guide,'#panel');
    await live.setViewportSize({width:360,height:780});
    assert(await live.locator('#panel .guide-link').evaluate(a=>parseFloat(getComputedStyle(a).fontSize)>=12));
    await live.goto(guide.href,{waitUntil:'domcontentloaded'});
    for(const [width,height] of [[1440,900],[360,800]]){
      await live.setViewportSize({width,height});
      assert(await live.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Guide overflows at '+width);
    }
    console.log('PASS: search metadata, JSON-LD, sitemap, navigation without JS, in-game help and guide layout');
  } finally {await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
