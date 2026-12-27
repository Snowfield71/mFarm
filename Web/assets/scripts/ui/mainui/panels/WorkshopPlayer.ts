interface MotionClip {
  name: string;
  room: string;
  sheet: string;
  pastry?: string;
  rect: readonly number[];
  count: number;
  cols: number;
  fps: number;
  loopStart: number;
}

// Artwork-space centre on the tray and then on the moving wooden peel.
export function pastryPose(frame: number, i: number, pieces: number) {
  const t = Math.min(1, Math.max(0, (frame - 55) / 8));
  const travel = t * t * (3 - 2 * t);
  const theta = frame < 48 ? (frame - 40) * Math.PI / 4 : 0;
  const offset = (i - (pieces - 1) / 2) * 46;
  const depth = Math.sin(theta) * (pieces === 1 ? 1 : i ? 1 : -1);
  return {
    x: 280 + Math.cos(theta) * (pieces === 1 && frame < 48 ? 6 : offset) + 329 * travel,
    y: 407 + 3 * depth + 344 * travel,
    scale: .96 + .07 * depth,
  };
}

// Preview only. No game state, crafting jobs or timers are touched.
export function openWorkshopPlayer(clips: MotionClip[], standalone = false) {
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;inset:0;z-index:2147483647;pointer-events:auto";
  document.body.appendChild(host);
  const root = host.attachShadow({mode:"open"});
  root.innerHTML = `<style>
    *{box-sizing:border-box;font:600 14px/1.45 system-ui,sans-serif;color:#543820}
    main{height:100%;display:grid;place-items:center;background:#182f29cd;overflow:auto;overscroll-behavior:contain}
    article{width:min(450px,98vw);padding:14px;background:#fff4d8;border-radius:20px;border:2px solid #be8746;box-shadow:0 10px 60px #14252066}
    header,footer,nav,section{display:flex;gap:6px;align-items:center}
    header{justify-content:space-between}b{font-size:17px}output{font-variant-numeric:tabular-nums;color:#326048}
    figure{margin:10px 0;background:#f0d6a5;border-radius:12px;height:clamp(160px,calc(100dvh - 240px),640px);display:grid;place-items:center;overflow:hidden;position:relative}
    canvas{width:100%;height:100%;object-fit:contain;position:absolute}
    aside{position:absolute;color:white;background:#543820c9;border-radius:8px;padding:6px}
    select,button{cursor:pointer;min-width:0;border-radius:9px;background:#fffcf3;padding:7px;border:1px solid #cd9d64}
    button:active{background:#ffd77b}nav>*{flex:1}nav{margin:8px 0}#play{background:#306347;color:white}
    section{justify-content:space-between}input{width:100%;margin:10px 0 3px;accent-color:#377857}
    footer>*{flex:auto;font-size:13px}small{font-size:12px}
  </style><main><article role="dialog" aria-label="工坊动画">
    <header><b>工坊动画</b><select id="room" aria-label="建筑"></select>${standalone?"":'<button id="exit">关闭</button>'}</header>
    <figure><canvas></canvas><aside>加载中…</aside></figure>
    <section><output></output><small></small></section>
    <input type="range" min="0" value="0" aria-label="动画帧">
    <nav><button id="start">重播</button><button id="prev">上一帧</button><button id="play">暂停</button><button id="next">下一帧</button></nav>
    <footer><select id="view" aria-label="视图"><option>设备特写</option><option>完整室内</option><option>仅动画帧</option><option>静止对照</option><option>仅底图</option></select>
    <select id="loop" aria-label="循环"><option>完整循环</option><option>生产循环</option></select>
    <select id="speed" aria-label="速度"><option>0.25×</option><option>0.5×</option><option selected>1×</option><option>2×</option></select></footer>
  </article></main>`;
  const select = (id: string) => root.querySelector<HTMLSelectElement>("#"+id)!;
  const button = (id: string) => root.querySelector<HTMLButtonElement>("#"+id)!;
  const room = select("room"), view = select("view"), speed = select("speed");
  const canvas = root.querySelector("canvas")!, ctx = canvas.getContext("2d")!;
  const slider = root.querySelector("input")!, status = root.querySelector("aside")!;
  const label = root.querySelector("output")!, info = root.querySelector("small")!;
  clips.forEach(c => room.add(new Option(c.name)));
  let clip = clips[0], bg: HTMLImageElement, sheet: HTMLImageElement;
  let pastry: HTMLImageElement | undefined;
  let frame = 0, running = true, ready = false, timer = 0;
  function draw() {
    slider.value = String(frame);
    label.textContent = "第 " + (frame + 1) + " / " + clip.count + " 帧";
    info.textContent = clip.fps + " FPS  ·  " + (frame / clip.fps).toFixed(2) + " 秒";
    if (!ready) return;
    const [x,y,w,h] = clip.rect;
    const [left,top,width,height] = view.selectedIndex === 2 ? clip.rect :
      view.selectedIndex === 1 ? [0,0,bg.width,bg.height] : [x-32,y-32,w+64,h+64];
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.clearRect(0,0,width,height);
    if (view.selectedIndex !== 2) ctx.drawImage(bg,-left,-top);
    if (view.selectedIndex === 4) return;
    const pose = view.selectedIndex === 3 ? clip.count : frame;
    if (pose === clip.count && sheet.height === clip.count/clip.cols*h) return;
    ctx.drawImage(sheet,pose%clip.cols*w,Math.floor(pose/clip.cols)*h,w,h,x-left,y-top,w,h);
    if (pastry && pose >= 40 && pose < clip.count) {
      for (let i=0;i<2;i++) {
        const p = pastryPose(pose,i,2), w = 43*p.scale;
        ctx.drawImage(pastry,p.x-left-w/2,p.y-top-w/2,w,w);
      }
    }
  }
  function play(value: boolean) {
    window.clearInterval(timer);
    if (value && view.selectedIndex >= 3) view.selectedIndex = 0;
    running = value;
    button("play").textContent = value ? "暂停" : "播放";
    if (ready && running) timer = window.setInterval(() => {
      if (++frame === clip.count) frame = select("loop").selectedIndex ? clip.loopStart : 0;
      draw();
    },1000 / (clip.fps * parseFloat(speed.value)));
  }
  function loadClip() {
    clip = clips[room.selectedIndex];
    ready = false;
    frame = 0;
    play(running);
    slider.max = String(clip.count-1);
    canvas.hidden = true;
    status.hidden = false;
    status.textContent = "加载中…";
    draw();
    const background = bg = new Image(), motion = sheet = new Image();
    background.src = clip.room;
    motion.src = clip.sheet;
    pastry = clip.pastry ? new Image() : undefined;
    if (pastry) pastry.src = clip.pastry!;
    Promise.all([background.decode(),motion.decode(),pastry?.decode()]).then(() => {
      if (!host.isConnected || motion !== sheet) return;
      ready = true;
      status.hidden = true;
      canvas.hidden = false;
      draw();
      play(running);
    }).catch(() => {
      if (motion === sheet) status.textContent = "加载失败，请检查素材服务后切换工坊重试";
    });
  }
  function seek(index: number) {
    if (view.selectedIndex >= 3) view.selectedIndex = 0;
    play(false);
    frame = (index+clip.count)%clip.count;
    draw();
  }
  const close = () => { window.clearInterval(timer); host.remove(); };
  if (!standalone) button("exit").onclick = close;
  room.onchange = loadClip;
  view.onchange = () => { if (view.selectedIndex >= 3) play(false); draw(); };
  speed.onchange = () => play(running);
  slider.oninput = () => seek(+slider.value);
  button("play").onclick = () => play(!running);
  button("prev").onclick = () => seek(frame-1);
  button("next").onclick = () => seek(frame+1);
  button("start").onclick = () => { seek(0); play(true); };
  loadClip();
  return close;
}
