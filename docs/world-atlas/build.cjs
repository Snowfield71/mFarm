/* Run node docs/world-atlas/build.cjs from the repository root. No browser or runtime assets written. */
const fs=require('fs'),assert=require('assert').strict;
const read=f=>fs.readFileSync(f,'utf8'), write=(f,s)=>fs.writeFileSync(__dirname+'/'+f,s);
const recipes=read('Web/assets/scripts/config/RecipeConfig.ts');
const ids=[...recipes.matchAll(/name: "([^"]+)", price: \d+, verb: "/g)].map(m=>m[1]);
const shops=[[245,96],[389,145],[585,161],[481,237],[289,308],[192,207],[589,304]];
assert.equal(ids.length,shops.length);
const ink='#443d2d',terrain='#dbe8bd';
function label(x,y,s,size=18,c=ink){return '<text x="'+x+'" y="'+y+'" fill="'+c+'" font-size="'+size+'">'+s+'</text>'}
function path(d,col,w){return '<path d="'+d+'" fill="none" stroke="'+col+'" stroke-width="'+w+'"/>'}
function road(d){return path(d,'#bc965c',17)+path(d,'#fff0bd',12)}
function river(d){return path(d,'#7ab7b3',38)+path(d,'#ade0df',32)+path(d,'#daf3e8',2)}
function hill(x,y,w,h,c){return '<ellipse cx="'+x+'" cy="'+y+'" rx="'+w+'" ry="'+h+'" fill="'+c+'"/>'}
function bridge(x,y){return '<g transform="translate('+x+' '+y+')">'+path('M0 -25V25','#744d34',26)+path('M0 -25V25','#db9e61',20)+[-16,-8,0,8,16].map(i=>path('M-9 '+i+'h18','#af6e41',2)).join('')+'</g>'}
function pin(x,y,s,id='',w=134,color='#fff9e4'){
 let tag=id?' role="button" tabindex="0" aria-label="'+s+'" data-id="'+id+'"':'';
 return '<g transform="translate('+x+' '+y+')"'+tag+'><rect x="'+(-w/2)+'" y="-22" width="'+w+'" height="44" rx="16" fill="'+color+'" stroke="'+(id?'#82603c':'#adb196')+'" stroke-width="2"/>'+label(0,7,s,19,id?ink:'#69765a')+'</g>'
}
function trees(x,y){return [[0,-16],[-16,5],[15,9]].map(([dx,dy],n)=>hill(x+dx,y+dy,17,19,['#77aa75','#528a6d','#90b974'][n])).join('')}
function base(title,body){
return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 720" width="800" height="720" aria-label="'+title+'" font-family="Microsoft YaHei, sans-serif" font-weight="bold" text-anchor="middle" stroke-linejoin="round" stroke-linecap="round"><rect width="800" height="720" rx="30" fill="'+terrain+'"/>'+body+label(743,46,'北 ↑',18)+label(400,694,title,19)+'</svg>'
}
const world=base('麦穗谷   /   区域关系草图   01',
 hill(173,163,165,125,'#b3d1a0')+hill(605,116,135,87,'#b3d1a0')+
 hill(398,238,157,104,'#efdca6')+hill(392,499,190,105,'#f3d8a6')+
 river('M0 190Q120 309 264 251T538 251Q650 321 715 365T800 412')+
 road('M400 161V483Q404 550 286 615L220 649M400 483Q533 467 620 557M400 483Q260 507 146 422')+
 bridge(400,211)+trees(102,96)+trees(216,115)+trees(575,68)+trees(676,126)+trees(78,505)+trees(718,559)+
 label(400,60,'云岭  /  北部山脊',21,'#537454')+label(398,109,'北坡',17)+
 pin(400,158,'我的庄园','estate',158,'#ffdf88')+label(466,306,'南口',17)+
 pin(400,488,'钟楼集市','town',156,'#ffdf88')+pin(621,561,'邻里名册','friends')+
 pin(146,411,'西站  预留')+pin(188,642,'南行商路  预留','',176)+
 pin(135,167,'林地  预留')+pin(619,151,'山口  预留')+label(666,416,'东湖方向 →',18,'#35696f')+
 label(412,562,'公共镇区',17)+label(283,337,'进镇路',16));
const atlas=fs.readFileSync('Server/assets/textures/ui/farm/workshops/buildings.png').toString('base64');
function building([x,y],j){
 return '<g role="button" tabindex="0" data-id="shop'+j+'" aria-label="'+ids[j]+'"><svg x="'+(x-37)+'" y="'+(y-40)+'" width="74" height="74" viewBox="'+(256*j)+' 0 256 256" overflow="hidden"><use href="#shops"/></svg>'+label(x,y+51,ids[j],17)+'</g>'
}
const estate=base('私人庄园   /   路网与建筑落点   01',
 '<defs><image id="shops" width="1792" height="256" href="data:image/png;base64,'+atlas+'"/></defs>'+
 hill(401,206,323,157,'#e7e9bc')+hill(174,534,151,97,'#f6df97')+hill(626,534,145,97,'#b8da96')+
 river('M0 370Q90 414 192 391T400 388Q531 410 610 391T800 398')+
 road('M171 532L180 392L192 207L245 96M625 532L624 389L589 304L585 161M398 373Q356 275 398 231L389 145M398 231L245 96M398 231L585 161M398 231L192 207M398 231L481 237M398 360L289 308M398 360L589 304M398 360V624M171 532H625')+
 bridge(180,393)+bridge(398,388)+bridge(623,390)+
 trees(81,139)+trees(706,178)+trees(63,316)+trees(735,527)+
 label(399,42,'北坡生产基地',23)+label(120,402,'西桥')+label(340,398,'中桥')+label(681,399,'东桥')+
 label(462,347,'出货院',16)+label(400,503,'东西田间路',17)+
 pin(171,532,'西田农场','farm',146,'#ffefbd')+pin(625,532,'东坡牧场','ranch',146,'#e4f3cc')+
 pin(398,625,'南口去小镇','town',165,'#ffdf88')+
 label(171,600,'谷物与蔬果',17)+label(625,600,'牛奶与鸡蛋',17)+shops.map(building).join(''));
write('world.svg',world);write('estate.svg',estate);
write('sites.json',JSON.stringify({units:'800x720, north up, x east, y south; concept only',farm:[171,532],ranch:[625,532],south:[398,625],shops:shops.map(([x,y],index)=>({index,name:ids[index],x,y}))},null,2));
function model(){
 let page='estate',home='estate',guest=false;
 function go(id){
  if(id==='home'){page=home;guest=false}
  else if(id==='visit'&&page==='friends'){guest=true;page='estate'}
  else if(guest && (id==='world'||id==='town'||id==='friends'))return;
  else if(['world','town','estate','friends','farm','ranch'].includes(id)||/^shop[0-6]$/.test(id)){
    if(!guest&&['farm','ranch','estate'].includes(page)&&['world','town','friends'].includes(id))home=page;
    page=id;
  }
 }
 return {go,state:()=>({page,home,guest})}
}
function start(names){
 const nav=model(),el=id=>document.getElementById(id);
 function render(){
 const {page,guest}=nav.state(), shop=page.startsWith('shop');
 el('owner').textContent=guest?'邻居阿栗的庄园  /  只读演示':({world:'麦穗谷',town:'钟楼集市',friends:'邻里名册'})[page]||'我的庄园';
 for(const id of ['world','estate'])el(id).hidden=id!==page;
 const texts={world:'从庄园沿路向南赶集，或打开邻里名册。灰色地名为远期预留。',estate:'点七栋工坊查看分工，点农场或牧场查看镜头。',farm:'朝北看：风车在前方，西桥通向北坡。右边的田间路去牧场。',ranch:'朝北看：左前方乳品工坊较近，山坡遮住磨坊。向西返回农场。',town:'南口外的公共小镇。赶集日，镇民把采购单挂到钟楼旁的订单墙上。',friends:'从名册拜访邻居，不给每位玩家永久占一块世界地图。'};
 el('copy').textContent=shop?names[+page.slice(4)]+'：'+['收西田小麦，磨粉送烘坊','接磨坊面粉和东坡黄油','经东桥收奶','在乳品工坊下坡处','出货院西侧的厨房','西桥接收时令蔬果','东侧水源附近，靠近出货院'][+page.slice(4)]:texts[page];
 const buttons=[];
 if(page==='friends')buttons.push(['visit','参观阿栗家']);
 if(page==='town')buttons.push(['friends','查看邻里名册']);
 if(page==='farm')buttons.push(['ranch','向东去牧场']);
 if(page==='ranch')buttons.push(['farm','向西去农场']);
 if(page!=='estate')buttons.push(['estate',guest?'邻居庄园':'我的庄园']);
 if(!guest&&page!=='world')buttons.push(['world','世界地图']);
 if(guest||['friends','world','town'].includes(page))buttons.push(['home','回到出发地']);
 el('actions').replaceChildren();
 for(const [id,text] of buttons){const b=document.createElement('button');b.dataset.id=id;b.textContent=text;el('actions').append(b)}
 const exit=el('estate').querySelector('[data-id="town"]');
 exit.style.display=guest?'none':'';
 }
 function hit(e){const n=e.target.closest('[data-id]');if(!n)return;nav.go(n.dataset.id);render()}
 document.addEventListener('click',hit);
 document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('g[data-id]')){e.preventDefault();hit(e)}});
 render()
}
const html='<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>萌田农场｜地图推演</title><style>body{margin:0;background:#f8f2e3;color:#463324;font:16px/1.5 system-ui}main{max-width:700px;margin:auto;padding:16px}header{color:#786344;letter-spacing:2px;font-size:13px}h1{font-size:24px;margin:8px 0}section>svg{width:100%;height:auto;display:block}button{background:#ffe4a1;color:#503718;border:1px solid #ad783a;border-radius:18px;padding:10px 15px;font:bold 15px system-ui;margin:3px}button,[data-id]{cursor:pointer}g[data-id]:hover,g[data-id]:focus{filter:brightness(1.08)}p{margin:12px 0}</style><main><header>萌田农场 / 地图交互草案 / 仅演示</header><h1 id="owner"></h1><section id="estate">'+estate+'</section><section id="world" hidden>'+world+'</section><p id="copy"></p><nav id="actions"></nav></main><script>'+model.toString()+';('+start.toString()+')('+JSON.stringify(ids)+')</script></html>';
write('atlas.html',html);
new Function(html.split('<script>')[1].split('</script>')[0]);
for(const loc of ['farm','ranch','estate']){
 const nav=model();
 for(const id of [loc,'world','town','friends','visit','farm','town'])nav.go(id);
 assert.deepEqual(nav.state(),{page:'farm',home:loc,guest:true});
 nav.go('home');assert.deepEqual(nav.state(),{page:loc,home:loc,guest:false});
}
shops.forEach(([x,y],j)=>{
 assert(estate.includes('data-id="shop'+j+'"'));
 for(const [a,b] of shops.slice(j+1))assert(Math.abs(a-x)>=84||Math.abs(b-y)>=106);
});
assert(shops[0][0]>171 && shops[0][0]<625 && shops[2][0]<625);
console.log('PASS 7 sites, 3 round trips, guest restriction, viewer syntax and sightlines. No live browser.');


