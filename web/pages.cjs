// Only the hosted edition needs the web encoders. Keep the offline PNG originals.
const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');

async function build(assets) {
  process.chdir(path.join(__dirname, '..'));
  await fs.mkdir('dist/art', {recursive:true});
  for (const name of assets) {
    await sharp(`art/${name}.png`).webp({quality:91, effort:5}).toFile(`dist/art/${name}.webp`);
  }
  const preview = await sharp('qa/map.png').jpeg({quality:91, chromaSubsampling:'4:4:4'}).toFile('dist/preview.jpg');
  if (preview.width !== 1440 || preview.height !== 900) {
    throw new Error('Update the Open Graph dimensions to match qa/map.png');
  }
  for (const image of ['chains','flames']) {
    await sharp(`qa/${image}.png`).webp({quality:90}).toFile(`dist/art/${image}.webp`);
  }
  for (const page of ['guide.html','favicon.svg','sitemap.xml']) {
    await fs.copyFile('web/' + page, 'dist/' + page);
  }
  await fs.copyFile('.nojekyll', 'dist/.nojekyll');
}
build(process.argv.slice(2)).catch(error => { console.error(error); process.exitCode = 1; });
