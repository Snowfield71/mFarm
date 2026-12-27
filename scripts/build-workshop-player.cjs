// node scripts/build-workshop-player.cjs <typescript module> <output.html>
const fs = require('node:fs'), path = require('node:path');
const ts = require(process.argv[2] || 'typescript');
const root = path.resolve(__dirname, '..');
const source = file => fs.readFileSync(path.join(root,'Web/assets/scripts', file+'.ts'),'utf8');
const panels = 'ui/mainui/panels/';
const craft = source(panels+'MainUICraftPanel');
const compile = src => ts.transpile(src.replace(/export function /g,'function '),{target:ts.ScriptTarget.ES2020});
const spec = new Function(compile(craft.slice(craft.indexOf('const WORKSHOP_MOTION ='),craft.indexOf('function bindWorkshopAnimation'))) + ';return workshopMotionSpec;')();
const config = source('config/RecipeConfig').split('export const WORKSHOPS = [')[1].split('].map')[0];
const png = file => 'data:image/png;base64,'+fs.readFileSync(path.join(root,'Server/assets/textures/ui/farm/workshops',file+'.png')).toString('base64');
const clips = Array.from(config.matchAll(/name: "([^"]+)"/g), ([,name],i) => ({
  ...spec(i),name,pastry:i===3?png('../../../items/Foods/item_cookie'):undefined,room:png('room_'+i),sheet:png(i?'motion_'+i:'mill_motion')
}));
if(clips.length!==7) throw Error('Check workshop config');
const player = compile(source(panels+'WorkshopPlayer'));
fs.writeFileSync(process.argv[3] || 'Workshop-Player.html',
  '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>工坊动画</title><body style="margin:0;background:#213e32"><script>'+
  player+';openWorkshopPlayer('+JSON.stringify(clips)+',true);</script></body></html>');
