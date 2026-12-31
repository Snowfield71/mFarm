const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const root = path.resolve(__dirname,'..');
const client = path.join(root,'Web/assets/scripts/utils/ImageCache.ts');
const assets = path.join(root,'Server/assets');
const versions = {};
function index(dir) {
  for (const name of fs.readdirSync(dir).sort()) {
    const file = path.join(dir,name);
    const stat = fs.lstatSync(file);
    if (stat.isDirectory()) index(file);
    else if (stat.isFile()) versions[path.relative(assets,file).split(path.sep).join('/')] =
      crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0,24);
  }
}
index(assets);
const before = fs.readFileSync(client,'utf8').replace(/\r\n/g,'\n');
const section = /\/\/ BEGIN ASSET VERSIONS[\s\S]*?\/\/ END ASSET VERSIONS/;
if(!section.test(before)||!Object.keys(versions).length) throw Error('Missing version section or assets');
const after = before.replace(section,()=>[
  '// BEGIN ASSET VERSIONS',
  'const assetVersions: Record<string,string> = '+JSON.stringify(versions,null,2)+';',
  '// END ASSET VERSIONS'
].join('\n'));
if(after!==before){
  if(process.argv.includes('--check'))throw Error('Run node scripts/version-assets.cjs before publishing');
  fs.writeFileSync(client,after);
}
console.log('Asset versions:',Object.keys(versions).length);
