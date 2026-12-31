// node scripts/build-workshop-player.cjs <typescript module> <output.html>
const fs = require('node:fs'), path = require('node:path');
const ts = require(process.argv[2] || 'typescript');
const root = path.resolve(__dirname, '..');
const source = file => fs.readFileSync(path.join(root,'Web/assets/scripts', file+'.ts'),'utf8');
const panels = 'ui/mainui/panels/';
const craft = source(panels+'MainUICraftPanel');
const compile = src => ts.transpile(src.replace(/export function /g,'function '),{target:ts.ScriptTarget.ES2020});
const spec = new Function(compile(craft.slice(craft.indexOf('const WORKSHOP_MOTION ='),craft.indexOf('function bindWorkshopAnimation'))) + ';return workshopMotionSpec;')();
function config(file) {
  const out = {};
  new Function("exports",ts.transpile(source("config/"+file),{target:7,module:1}))(out);
  return out;
}
const {WORKSHOPS}=config("RecipeConfig"),{ITEM_DB}=config("ItemConfig");
const items=path.join(root,"ArtSource/scene-icons/items");
const folders=fs.readdirSync(items);
function art(id) {
  for(const dir of folders) {
    for(const file of [dir+"/item_"+id,dir+"/"+id+"/item_"+id]){
      if(fs.existsSync(path.join(items,file+".png")))return 'data:image/png;base64,'+fs.readFileSync(path.join(items,file+".png")).toString('base64');
    }
  }
  throw Error("Missing ingredient "+id);
}
const png = file => 'data:image/png;base64,'+fs.readFileSync(path.join(root,'Server/assets/textures/ui/farm/workshops',file.startsWith('room_')?'rooms':'animations',file+'.png')).toString('base64');
const packed = Object.fromEntries(Array.from(source('utils/ImageCache').matchAll(/^  (\w+): (\[\[.*\]\]),$/gm),m=>[m[1],JSON.parse(m[2])]));
const clips = WORKSHOPS.map(({name,recipes},i) => ({
  recipes:recipes.map(({product,materials,craftTime})=>({
    material:materials[0].itemId,product:product.itemId,count:product.count,name:ITEM_DB[product.itemId].name,duration:craftTime,
    garnish:i===4&&materials[1]?art(materials[1].itemId):undefined,
    ingredient:[4,5].includes(i)?art(materials[0].itemId):undefined,food:[3,4,5].includes(i)?art(product.itemId):undefined
  })),
  parts:png('process_parts'),egg:i===4?art('friedEgg'):undefined,
  
  ...spec(i),packed,name,pastry:i===3?art('cookie'):undefined,room:png('room_'+i),sheet:png(i?'motion_'+i:'mill_motion')
}));
if(clips.length!==7) throw Error('Check workshop config');
const player = compile(source(panels+'WorkshopPlayer'));
fs.writeFileSync(process.argv[3] || 'Workshop-Player.html',
  '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>工坊动画</title><body style="margin:0;background:#213e32"><script>'+
  player+';openWorkshopPlayer('+JSON.stringify(clips)+',true);</script></body></html>');
