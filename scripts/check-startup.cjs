// Check the shipped markup and run the Cocos handoff against a simulated render clock.
const fs=require("node:fs"),assert=require("node:assert/strict"),ts=require(process.argv[2]||"typescript");
const source=fs.readFileSync("Web/assets/scripts/ui/GameLoadingScreen.ts","utf8");
const gateSource=source.slice(source.indexOf("function loadingHandoff"),source.indexOf("/** 启动阶段"));
const gate=ts.transpile(gateSource,{target:7})+";return loadingHandoff();";
for(const path of ["preview-template","build-templates/web-mobile","build-templates/web-desktop"]){
  const page=fs.readFileSync("Web/"+path+"/index.ejs","utf8");
  assert(page.indexOf('id="StartupShell"')<page.indexOf("include(cocosTemplate"));
  assert(page.includes("data:image/jpeg;base64,/9j/"));
  assert(fs.readFileSync("Web/"+path+"/startup-loading.png").equals(fs.readFileSync("Web/assets/resources/loading/bg_loading_farm.png")));
  const script=page.split("<!-- BEGIN FARM BOOT -->")[1].split("<script>")[1].split("</script>")[0];
  const win={},bar={style:{}},label={},img={addEventListener(){}};
  const shell={querySelector:k=>({img,i:bar,span:label})[k],style:{},remove(){this.gone=true}};
  new Function("window","document","setTimeout",script)(win,{getElementById:()=>shell},fn=>fn());
  win.__farmProgress(4,10);
  assert.equal(bar.style.width,"40%");assert(!shell.gone);
  win.__removeMoefarmStartupArtwork();assert(shell.gone);
}
async function check(delay,missing=false){
  let now=0,remove=0,paint,waits=[];
  const controller=new Function("director","Director","removeDirectStartupArtwork","Date","setTimeout","clearTimeout",gate)(
    {once:(e,fn)=>paint=fn,off:()=>paint=null},{EVENT_AFTER_DRAW:"draw"},()=>remove++,
    {now:()=>now},(fn,t)=>{waits.push(t);fn()},()=>{});
  if(!missing){
    controller.ready();assert.equal(remove,0);
    paint();assert.equal(remove,1);now+=delay;
  }
  await controller.waitForReveal();
  assert.deepEqual(waits,missing?[1200]:delay<1400?[1400-delay]:[]);
  if(missing){controller.ready();assert(!paint);assert.equal(remove,0)}
}
Promise.all([check(50),check(1900),check(0,true)]).then(()=>console.log("PASS 3 templates, progress, first draw, warm cache, slow load, missing artwork"));
