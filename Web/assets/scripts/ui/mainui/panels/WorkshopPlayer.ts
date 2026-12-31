type PreviewIcon = string | {
  url: string;
  rect: { x: number; y: number; width: number; height: number };
};

interface MotionClip {
  name: string;
  room: string;
  sheet: string;
  packed?: Record<string, number[][]>;
  pastry?: PreviewIcon;
  parts: string;
  egg?: PreviewIcon;
  recipes?: { name: string; product: string; duration: number; count: number; material?: string; food?: PreviewIcon; ingredient?: PreviewIcon; garnish?: PreviewIcon }[];
  rect: readonly number[];
  count: number;
  cols: number;
  fps: number;
  loopStart: number;
}

// Oven contents only. The shared order shelf owns every completed product.
export function pastryPose(frame: number, i: number, pieces: number) {
  if (frame < 40 || frame >= 56) return null;
  const theta = frame < 48 ? (frame - 40) * Math.PI / 4 : 0;
  const offset = (i - (pieces - 1) / 2) * 46;
  const depth = Math.sin(theta) * (pieces === 1 ? 1 : i ? 1 : -1);
  return {
    x: 280 + Math.cos(theta) * (pieces === 1 && frame < 48 ? 6 : offset),
    y: 407 + 3 * depth,
    scale: .96 + .07 * depth,
  };
}

// Each part is drawn in the machine's original coordinates. The two renderers
// consume the same ordered list. Anchors are top-left, rotations about the centre.
type Piece = (id:number,x:number,y:number,w:number,h:number,alpha?:number,angle?:number,tint?:boolean)=>void;
export function workshopPieces(shop:number,n:number,pair:boolean,open:boolean,draw:Piece,heatTick=n) {
  const ease=(v:number)=>{const u=Math.max(0,Math.min(1,v));return u*u*(3-2*u);};
  function fire(x:number,y:number,w:number,h:number) {
    const heat=ease(heatTick/4), burn=ease((heatTick-4)/5);
    // Keep a solid bed under the crossfade. Only the flame tips change after ignition.
    if(heat<1) draw(0,x,y,w,h);
    if(heat && burn<1) draw(1,x,y,w,h,heat);
    if(burn) {
      draw(2,x,y,w,h,burn);
      const phase=Math.PI*heatTick/4;
      draw(3,x,y,w,h,burn*(.5-.5*Math.cos(phase)));
    }
  }
  // The final pose reuses the room's own parts. No separate idle texture.
  if(shop===1 && n===40){draw(0,39,216,171,90);return;}
  if(shop===2 && n===16)n=4;
  if(shop===4 && n===48){
    draw(0,91,405,110,65);
    if(!open)draw(4,33,76,226,112);
    return;
  }
  if(shop===5 && n===24){draw(0,62,364,98,46);return;}
  if(shop===1){
    fire(39,216,171,90);
    draw(4,12,28,218,129,ease(n/5)*(.87+.12*Math.cos(n*Math.PI/4)));
    // The peel head is centred 90 px from its left edge. The dough
    // follows that point until the short downward release at the sill.
    if(n<6)return;
    const approach=ease((n-6)/5), pull=ease((n-12)/4);
    const dx=115*(1-approach),dy=92*(1-approach);
    if(n<16)draw(7,31+dx+126*pull,116+dy+85*pull,244,124,(n===6 ? .72 : 1)*(1-pull));
    const bake=ease((n-23)/5);
    const top=97+dy-18*(1-ease((n-12)/2));
    if(bake<1)draw(5,48+dx,top,146,63,1-bake*bake);
    if(bake)draw(6,48,top+9*(1-bake),146,54+9*bake,1-(1-bake)**2);
    return;
  }

  if(shop===2){
    draw(0,16,220,144,22);
    draw(1,19,7+25.5*(1-Math.cos(n*Math.PI/8)),138,212);
    draw(2,16,229,144,13);
    return;
  }
  if(shop===3){
    draw(0,0,10,248,141);
    draw(n<16?6+Math.floor(n/2)%4:10,108,280,209,118);
    if(n>=32 && n<48)draw(3,38,44,155,63);
    if(n>=16 && n<40){
      const retract=ease((n-25)/3);
      const x=212+74*ease((n-16)/2)-168*ease((n-20)/4);
      const y=357-279*ease((n-16)/4)+14*ease((n-23)/2);
      if(n<28)draw(4,x+176*retract-52,y-5*retract-10,191,20,1-retract);
      const h=23+12*ease((n-32)/7), top=y-4+6*ease((n-25)/2)-h;
      if(pair){
        draw(5,x-42.5,top,39,h);
        draw(5,x+3.5,top,39,h);
      }else draw(5,x-24,top,48,h);
    }
    const door=n<16?0:n<32?Math.min(ease((n-16)/4),ease((31-n)/3)):
      n<48?0:Math.min(ease((n-48)/4),ease((63-n)/4));
    const height=Math.cos(door*2.08);
    if(height>.01)draw(1,32,111-88*height,168,88*height);
    else if(height<0)draw(2,33,103,164,-90*height);
    return;
  }
  if(shop===4){
    fire(91,405,110,65);
    if(!open){
      const lift=1-ease(n/7),rock=n<16?0:Math.sin(n*Math.PI/4);
      draw(4,33-25*lift+2*rock,76-75*lift-(n>=32?17+15*rock:3*Math.abs(rock)),226,112,1,-9*lift+4*rock);
    }
    return;
  }
  if(shop===5){
    fire(62,364,98,46);
    return;
  }
  if(shop!==6)return;
  const dry=n>=33, step=dry?4+2*(n-33):n;
  const k=ease(step/8)-ease((step-13)/8);
  function wet(id:number,x:number,y:number,w:number,h:number,alpha=1){
    draw(id,x,y,w,h,alpha);
    draw(id+1,x,y,w,h,alpha,0,true);
  }
  draw(0,120,40+24*k,52,151);
  draw(1,112,116,68,68);
  draw(2+Math.round(k*8)%4,5,24*k,282,96);
  wet(7,56,253,182,34);
  draw(6,80,184+24*k,132,91-15*k);
  if(!dry && n>=4 && n<=22){
    wet(n<6?9:n<8?11:n<10?13:n<16?15:n<19?17:n<21?19:21,44,310,211,77);
  }
  const level=dry?0:ease((n-12)/11), leave=dry?0:ease((n-24)/5), enter=dry?0:ease((n-26)/5);
  if(leave<1){
    const x=129+62*leave;
    draw(25,x,400,44,40,1-leave);
    if(level){
      const w=28+4*level, h=4+17*level;
      wet(26,x+22-w/2,434-h,w,h,(1-leave)*Math.min(1,level*8));
    }
  }
  if(enter)draw(25,129-62*(1-enter),400,44,40,enter);
  // Only start falling once the trough reaches the lip. Overlap its
  // final three source rows so filtering cannot open a gap at small scales.
  if(!dry && n>=10 && n<=23){
    const tip=n===10?393:n===11?404:431-16*level;
    const tail=ease((n-21)/3);
    const top=n===23?398:384;
    const width=24-16*tail;
    wet(23,151-width/2,top,width,tip-top,1-tail);
  }
}

export function queuePose(value: number) {
  const ease = (v: number) => (1 - Math.cos(Math.PI * Math.max(0, Math.min(1, v)))) / 2;
  const first = ease((value - .2) / .42);
  const second = ease((value - 1) / .55);
  const third = ease((value - 2) / .55);
  return {
    text: -26 - 16 * first - 11 * second - 12 * third,
    arrow: 61 - 17 * first - 22 * second - 22 * third,
    arrowAlpha: ease(value / .2),
    x: [61 - 22 * second - 22 * third, 61 - 22 * third, 61],
    opacity: [ease((value - .62) / .38), ease((value - 1.55) / .45), ease((value - 2.55) / .45)],
  };
}

export function productionGlyphs(name: string, remaining: number) {
  const clock = remaining + "秒";
  const step = Math.min(12, 84 / name.length);
  let x = -(name.length * step + 6 + (clock.length - 1) * 7 + 12) / 2;
  return (name + clock).split("").map((char, i) => {
    const time = i >= name.length;
    if (i === name.length) x += 6;
    const width = time ? (char === "秒" ? 12 : 7) : step;
    x += width;
    return { char, time, x: x - width / 2 };
  });
}

export function productionWave(cycle: number, index: number) {
  return 2.4 * Math.sin(2 * Math.PI * cycle - index * .68);
}

// All dimensions use the room master (752 x 1359). Only transient material,
// liquid and vapour are animated independently from the machine.
type MotionTime = { craftDuration: number; progress: number };

// Keep loading and removal at 12 fps even for long recipes. The two
// loops between those actions scale with the actual job clock.
export function dessertFrame(job: MotionTime, elapsed = job.craftDuration * job.progress / 100) {
  const tick = Math.floor(elapsed * 12);
  const start = Math.floor(job.craftDuration * .4 * 12);
  const end = job.craftDuration * 12 - 8;
  if (tick < start) return tick % 16;
  if (tick >= end) return Math.min(55, 48 + tick - end);
  if (tick < start + 16) return 16 + tick - start;
  const rise = Math.floor((end - start - 16) * .6);
  const baking = tick - start - 16;
  return baking < rise ? 32 + Math.floor(baking * 8 / rise) : 40 + Math.floor((baking - rise) / 2) % 8;
}

function bakeryFrame(job: MotionTime, elapsed = job.craftDuration * job.progress / 100) {
  const tick = Math.floor(elapsed * 8);
  if (tick < 16) return tick;
  const brown = Math.max(24, Math.floor(job.craftDuration * .7 * 8));
  if (tick < brown) return 16 + tick % 8;
  // Play the rise only once, then keep the baked loaf at its final size.
  return tick < brown + 8 ? 24 + tick - brown : 32 + (tick - brown) % 8;
}

function kitchenFrame(job: MotionTime, elapsed = job.craftDuration * job.progress / 100) {
  const tick = Math.floor(elapsed * 12);
  const simmer = Math.floor(job.craftDuration * .4 * 12);
  const boil = Math.floor(job.craftDuration * .8 * 12);
  if (tick >= boil) return 32 + (tick - boil) % 16;
  if (tick >= simmer) return 16 + (tick - simmer) % 16;
  // Source poses 7..0 lift the seated lid. Stay open for the entire toss.
  if (tick < 8) return 7 - tick;
  if (tick < 20) return 0;
  return tick < 28 ? tick - 20 : 8 + tick % 8;
}

export function workshopPose(index: number, product: string, elapsed: number, duration: number,
    spec: Pick<MotionClip, "count" | "fps" | "loopStart">) {
  const { fps, count, loopStart } = spec;
  const job = { craftDuration: duration, progress: elapsed / duration * 100 };
  const tick = Math.floor(elapsed * fps);
  if (index === 1) return bakeryFrame(job, elapsed);
  if (index === 2 && product === "cheese") return elapsed >= duration * .65 ? 8 : Math.floor(elapsed * 6) % 16;
  if (index === 3) return dessertFrame(job, elapsed);
  if (index === 4) {
    const group = kitchenGroup(product);
    return group === "凉拌" ? count : group === "煎烤" ? (tick<8?tick:8+tick%8) : kitchenFrame(job, elapsed);
  }
  if (index === 6) {
    // Three virtual dry poses give a full stroke with an empty cup.
    // End on the raised pose so the dispensing pass starts seamlessly.
    const start = Math.max(0, Math.round(duration * fps) - count);
    if (tick >= start) return Math.min(count - 1, tick - start);
    const cycles = Math.max(1, Math.round(start / 16));
    const phase = Math.round(tick * cycles * 8 / start) % 8;
    return [0,2,33,34,35,34,33,2][phase];
  }
  return tick < count ? tick : loopStart + (tick - count) % (count - loopStart);
}

export function kitchenGroup(id: string) {
  if (["friedEgg", "eggSandwich", "roastedBrusselsSprouts", "winterRoastPlatter"].indexOf(id) >= 0) return "煎烤";
  if (["beetrootSalad", "kaleSalad", "greenEnergyBowl"].indexOf(id) >= 0) return "凉拌";
  return "炖煮";
}

type Part = number | "food" | "egg" | "ingredient" | "garnish";
interface WorkshopBrush {
  vapor(points: number[], opacity: number, rgb?: number): void;
  sprite(part: Part, x: number, y: number, width: number, height: number, alpha?: number, mix?: number): void;
}

// Only pigment is multiplied by these RGB values. The same neutral
// highlights, glass, grain trajectories and equipment serve every recipe.
export function workshopTint(shop: number, product?: string, material?: string) {
  if (shop === 0) return material === "corn" ? 0xff9720 : material === "oatmeal" ? 0xeaba80 : 0xffce50;
  return product === "watermelonJuice" ? 0xf44152 : product === "celeryJuice" ? 0x8dc537 : 0xfbb02c;
}

const JAM_DROP_END = .8;
function jamTiming(duration: number) {
  // Keep a complete stir after landing, even when the machine pose loops.
  const available = Math.max(0, duration * .7 - JAM_DROP_END);
  const start = JAM_DROP_END + Math.min(16 / 12, available * .32);
  const end = start + Math.min(3, available * .68);
  return { start, end };
}

export function sauceLayer(id: number, mix = 1) {
  if (id < 12 || id > 16) return undefined;
  const base = 12;
  const target = [0xf94926,0xffdf8a,0xffba22,0xe73465,0x9d1438][id-base];
  const channel = (shift: number) => Math.round(255 + (((target >> shift) & 255) - 255) * mix);
  return { base, rgb: (channel(16) << 16) | (channel(8) << 8) | channel(0), water: 1 - mix };
}

// All stamps use the same centre coordinates in the 752 x 1359 room.
export function workshopEffects(brush: WorkshopBrush, shop: number, product: string,
  elapsed: number, duration: number, frame: number, occupied: boolean, material?: string) {
  const { sprite } = brush;
  const p = elapsed / duration;
  if (p < 0 || p >= 1) return;
  const clamp = (x: number) => Math.max(0, Math.min(1, x));
  const wave = Math.sin(elapsed * 6);
  // A tapered, drifting ribbon with staggered lifetimes, shared by both renderers.
  function steam(x: number, y: number) {
    for (let i=0;i<3;i++) {
      const phase = (elapsed * (.61 + i*.07) + i*.37) % 1;
      const points: number[] = [];
      for (let j=0;j<=32;j++) {
        const u = 1 - Math.abs(j-16)/16;
        const a = 6*u + i*2.3 - elapsed*3;
        const dx = Math.sin(a)*(4+5*u) + 2.5*Math.sin(1.73*a+phase);
        const r = (j<16?1:-1)*Math.sin(Math.PI*u)*(2+4*u+phase*2);
        points.push(x+(i-1)*26+dx+r, y-31*phase-u*(37+15*phase));
      }
      brush.vapor(points, .47*Math.sin(Math.PI*phase));
    }
  }
  // Coordinates are in the room, so changing atlas trims cannot move the outlets.
  function drop(x:number,y:number,rx:number,ry:number,color:number,alpha:number) {
    brush.vapor([x-rx,y,x-.7*rx,y-.8*ry,x,y-ry,x+.7*rx,y-.8*ry,
      x+rx,y,x+.7*rx,y+.8*ry,x,y+ry,x-.7*rx,y+.8*ry],alpha,color);
  }
  if (shop === 0) {
    const rgb=workshopTint(0,product,material);
    for (const side of [-1,1]) for (let k=0;k<6;k++) {
      const t=((elapsed*2)%1 + k*.381 + (side+1)*.12)%1;
      const x=358+side*(58+k*3+14*t-7*t*t);
      // The front rim rises toward the sides. Fade before crossing its edge.
      const y=823+k*1.5+(17-2*k)*t*t-8*Math.sin(t*Math.PI);
      const r=2.4+(k%3)*.72;
      const a=Math.min(1,t*6,(1-t)*5);
      drop(x,y,r,r*(.7+t*.44),rgb,a);
      if (k%2===0) drop(x-1,y-1,r*.47,r*.34,0xfff2ba,.85*a);
    }
    return;
  }
  if (shop === 3 && frame>=50 && frame<=59) steam(285,407);
  if (shop === 6 && frame>=9 && frame<=21) {
    for (const side of [-1,1]) {
      const t=((frame-9+(side===1?2:0))%5)/5;
      drop(339+side*(3+10*t),838-24*t*(1-t),2.2,2.6,workshopTint(6,product),.88*Math.sin(t*Math.PI));
    }
  }
  if (shop === 1 && frame >= 32) steam(365, 685);
  if (shop === 2 && !(product === "cheese" && p >= .65)) {
    // The barrel lip is at y=601. Two staggered crests follow the downstroke.
    for (const side of [-1,1]) {
      const t = ((frame + (side < 0 ? 15 : 14)) % 16) / 11;
      if (t <= 0 || t >= 1) continue;
      const x = 356+side*42;
      const height = (side < 0 ? 33 : 26)*Math.sin(Math.PI*t)*(1.15-.45*t);
      const crest = [x-24,601];
      for (let j=-12;j<=12;j++) {
        const u=j/12;
        const peak=(.65+.26*Math.cos(8*u+side*t*5)+.09*Math.sin(14*u-t*6));
        crest.push(x+23*u,601-height*(1-u*u)*peak);
      }
      crest.push(x+24,601);
      brush.vapor(crest,.96,0xfff9e4);
      for (let n=0;n<3;n++) {
        const f=clamp(t*1.22-n*.1);
        if (f===0 || f===1) continue;
        const cx=x+(n-1)*(8+19*f),cy=599-(29+6*n)*4*f*(1-f);
        const drop:number[]=[];
        for (let j=0;j<12;j++) {
          const a=j*Math.PI/6;
          drop.push(cx+Math.cos(a)*(2.2+n*.45),cy+Math.sin(a)*(3+Math.abs(.5-f)*4));
        }
        brush.vapor(drop,Math.min(1,(1-f)*5),0xfffbed);
      }
    }
  }
  if (shop === 2 && product === "cheese" && p > .35) {
    for (const side of [-1,1]) {
      const x=356+side*(47+wave*5);
      drop(x,595-side*wave*3,9,4.6,0xffefbd,.96);
      drop(x-2,593-side*wave*3,4,1.7,0xfffceb,.98);
    }
  }
  if (shop === 4) {
    const group = kitchenGroup(product);
    const cold = group === "凉拌";
    const fry = group === "煎烤";
    const egg = product === "friedEgg" || product === "eggSandwich";
    if (!cold && !fry && frame>=16 && frame<48) {
      for (const side of [-1,1]) {
        const t=((frame+(side<0?0:8))%16)/16;
        const line:number[]=[];
        for (let j=0;j<=24;j++) {
          const u=1-Math.abs(j-12)/12;
          const x=364+side*(93+9*t+4*Math.sin(6*u+t*3));
          line.push(x+(j<12?1:-1)*3*Math.sin(Math.PI*u),579-45*t-32*u);
        }
        brush.vapor(line,.5*Math.sin(Math.PI*t));
      }
    }
    if (cold || fry) {
      // Start and end with the same seated pot as the idle room.
      const fade=clamp(Math.min(elapsed,duration-elapsed)/(8/12));
      const out=clamp(fade*2),enter=clamp(fade*2-1);
      const clear=out*out*(3-2*out);
      const blend=enter*enter*(3-2*enter);
      sprite(9,365,638,310,180,clear);
      if (clear<1) sprite(23,364,557-12*clear,232,108,1-clear);
      if (blend<.01) return;
      const lift=24*(1-blend);
      const utensil=(id:Part,x:number,y:number,w:number,h:number,a=1)=>
        sprite(id,x,y-lift,w,h,a*blend);
      if (cold) {
        utensil("food",364,654,205,145);
        const t = (elapsed*.8)%1;
        utensil("ingredient",364+42*wave,609-46*Math.sin(t*Math.PI),42,40,Math.sin(t*Math.PI));
      } else {
        const shift = egg ? 0 : wave * 5;
        utensil(8,408 + shift,661.5,344,109);
        const size = .74 + .26 * clamp(p * 2);
        if (egg) utensil("egg",364,648,142*size,45*size);
        else for (let k=0;k<3;k++) {
          const y = 628 - 26 * Math.max(0,Math.sin(elapsed*6+k*2));
          utensil(k===1 && product==="winterRoastPlatter" ? "garnish" : "ingredient",312+k*51+shift,y,63,52);
        }
        utensil(22,408+shift,661.5,344,109);
        if (blend>.95) steam(357,578);
      }
    }
    const toss = elapsed-8/12;
    if (toss >= 0 && toss < 1 && !egg) {
      const t = toss;
      if (cold || fry) {
        const fade = clamp((1-t)*6);
        sprite("ingredient",204+160*t,(cold?565:615)-88*Math.sin(t*Math.PI),58*fade,58*fade,fade);
      } else {
        // Enter from the left under the lifted lid, then sink behind the rim.
        const fade = clamp((1-t)*7);
        sprite("ingredient",155+209*t*t,640-54*t-76*Math.sin(t*Math.PI),51*fade,51*fade,fade);
      }
    }
    if (!cold && duration-elapsed < 1.5 && product !== "friedEgg" && !occupied) {
      const t = clamp((elapsed-duration+1.5)/.55);
      sprite("food",610,791-47*t,112*t,112*t,t);
    }
    if (product === "eggSandwich" && p > .58 && p < .87) {
      const t = clamp((p-.58)*12);
      sprite("garnish",364,556+65*t,134,64,t);
    }
  }
  if (shop === 5) {
    const flavor = ["ketchup","sugar","bananaSauce","jam","cherryJam"].indexOf(product);
    const k = Math.max(0,flavor);
    const x = 374 + 52*Math.sin((elapsed*12+0.6)*Math.PI/8);
    sprite(10,384,573,248,122);
    const { start, end } = jamTiming(duration);
    const u = clamp((elapsed - start) / Math.max(.001, end - start));
    sprite(12+k,371,614,232,39,1,u*u*(3-2*u));
    const t = 1-(duration-elapsed)/Math.min(2.5,duration*.3);
    if (t < 0 || product !== "sugar") sprite(11,x+34,565,91,116);
    else if (product === "sugar" && t<.2) sprite(11,x+34,565-24*t,91,116,1-t*5);
    const bubble=x>370?316:420;
    const rise=elapsed*2%1;
    drop(bubble,615-rise*7,4+rise*4,3+rise*3,0xffe6a9,.65*Math.sin(Math.PI*rise));
    drop(bubble-2,613-rise*7,2,1.3,0xfff7d4,.86*Math.sin(Math.PI*rise));
    steam(354,602);
    if (t<0) return;
    if (product==="sugar") {
      // Crystals form inside the liquid. Only the completed order owns bowls.
      for (let n=0;n<16;n++) {
        const grow=clamp((t-n*.041)*4);
        if (!grow) continue;
        const cx=372+((n*47)%145)-72, cy=615+3*Math.sin(n*2.2);
        const r=grow*(3+n%3);
        brush.vapor([cx-r,cy,cx-1,cy-r,cx+r,cy-1,cx+1,cy+r*.65,cx-r,cy],.93,0xfff9db);
      }
      return;
    }
  }
}

export function workshopFeed(shop: number, time: number) {
  if (shop !== 5 || time < 0 || time >= JAM_DROP_END) return;
  const t = time / JAM_DROP_END;
  return {x:120+184*t, y:683-71*t-460*t*(1-t), size:44*Math.min(1,t*6,(1-t)*5)};
}

// Use the same clock as the order. Long recipes often finish with a short,
// fixed-duration action that is easy to miss when scrubbing by percentage.
export function workshopHighlight(shop: number, product: string, duration: number) {
  switch (shop) {
    case 0: return { name: "研磨", time: duration * .8 };
    case 1: return { name: "上色", time: duration * .7 + .5 };
    case 2: return { name: product === "cheese" ? "凝乳" : "搅打", time: duration * .8 };
    case 3: return { name: "出炉", time: duration - .33 };
    case 4: return { name: kitchenGroup(product), time: duration * .87 };
    case 5: {
      if (product === "sugar") return { name: "结晶", time: duration - Math.min(2.5, duration * .3) * .4 };
      const { start, end } = jamTiming(duration);
      return { name: "上色", time: (start + end) / 2 };
    }
    default: return { name: "装杯", time: duration - 1 };
  }
}

// Source ticks stay on the recipe clock. Hold every other in-between
// during repetitive motion, but keep one-shot actions at full cadence.
export function workshopTick(shop: number, product: string, duration: number, fps: number, tick: number) {
  const end = Math.ceil(duration * fps);
  if (tick % 2 === 0 || tick >= end - 1 || tick === Math.round(workshopHighlight(shop, product, duration).time * fps))
    return tick;
  const near = (at: number) => Math.abs(tick - at) <= 1;
  switch (shop) {
    case 0: return tick; // Skipping odd ticks would hide two of the four wheel angles.
    case 1: {
      const brown = Math.max(24, Math.floor(duration * .7 * fps));
      if (tick < 16 || (tick >= brown - 1 && tick < brown + 8)) return tick;
      break;
    }
    case 2:
      if (product === "cheese" && (near(end * .35) || near(end * .65) || near(end * .8))) return tick;
      if (near(end / 2)) return tick;
      break;
    case 3: {
      const start = Math.floor(duration * .4 * fps);
      // Loading, each stage of rising, tray rotation and removal.
      if (tick >= end - 9 || (tick >= start - 1 && tick < start + 16) ||
          (tick >= start + 16 && tick < end - 8 && dessertFrame({craftDuration: duration, progress: 0}, tick / fps)
            !== dessertFrame({craftDuration: duration, progress: 0}, (tick - 1) / fps))) return tick;
      break;
    }
    case 4:
      if (tick < 28 || tick >= end - 1.5 * fps || near(Math.floor(duration * .4 * fps)) || near(Math.floor(duration * .8 * fps))) return tick;
      break;
    case 5:
      if (tick <= JAM_DROP_END * fps + 1 || (product === "sugar" &&
          tick >= (duration - Math.min(2.5, duration * .3)) * fps - 1)) return tick;
      break;
    case 6:
      if (tick >= end - 32) return tick;
      break;
  }
  return tick - 1;
}

// Source ticks are never renumbered. Cut only repeated cycles between
// the one-shot actions, so scrubbing still points to the actual order clock.
export function workshopPreviewTicks(shop:number, product:string, duration:number, fps:number, compact:boolean) {
  const end=Math.ceil(duration*fps);
  const key=Math.min(end-1,Math.round(workshopHighlight(shop,product,duration).time*fps));
  const skip=new Set<number>();
  function fold(from:number, until:number, period:number) {
    // Remove complete periods on either side of the exact highlight tick.
    const anchor=key>=from && key<until ? key : from;
    const left=anchor-Math.floor((anchor-from)/period)*period;
    const right=anchor+Math.max(0,Math.floor((until-anchor)/period)-1)*period;
    for(let k=left;k<anchor;k++) skip.add(k);
    for(let k=anchor+period;k<right+period;k++) skip.add(k);
  }
  if (compact) {
    if (shop===0) fold(0,end,32);
    if (shop===1) {
      const brown=Math.max(24,Math.floor(duration*.7*fps));
      fold(16,brown,8);
      fold(brown+8,end,8);
    }
    if (shop===2) {
      if (product==="cheese") {
        const set=Math.ceil(end*.65);
        fold(0,Math.floor(end*.35),32);
        fold(Math.floor(end*.35),set,32);
        fold(set,end,16);
      } else {
        fold(0,Math.floor(end/2),16);
        fold(Math.floor(end/2),end,16);
      }
    }
    if (shop===3) {
      const load=Math.floor(duration*.4*fps);
      const turn=load+16+Math.floor((end-8-load-16)*.6);
      fold(0,load,16);
      for(let t=load+17;t<turn;t++){
        const job={craftDuration:duration,progress:0};
        if(dessertFrame(job,t/fps)===dessertFrame(job,(t-1)/fps)) skip.add(t);
      }
      fold(turn,end-8,16);
    }
    if (shop===4) {
      if (kitchenGroup(product)==="炖煮") {
        const simmer=Math.floor(duration*.4*fps), boil=Math.floor(duration*.8*fps);
        fold(28,simmer,8);
        fold(simmer,boil,16);
        fold(boil,end-18,16);
      } else if (product==="eggSandwich") {
        fold(20,Math.floor(end*.58),8);
        fold(Math.ceil(end*.58)+6,Math.floor(end*.87),8);
        fold(Math.ceil(end*.87),end-18,8);
      } else fold(20,end-18,16);
    }
    if (shop===5) fold(Math.ceil(jamTiming(duration).end*fps),Math.floor((duration-Math.min(2.5,duration*.3))*fps),16);
    if (shop===6) {
      const start=end-32;
      const cycle=Math.round(start/Math.max(1,Math.round(start/16)));
      for(let k=cycle;k<start;k++) skip.add(k);
    }
  }
  const ticks:number[]=[];
  for(let t=0;t<end;t++){
    if (t!==0 && t!==key && t!==end-1 && skip.has(t)) continue;
    if (workshopTick(shop,product,duration,fps,t)===t) ticks.push(t);
  }
  if (product==="sugar") ticks.push(end);
  return ticks;
}

export function sugarPreview(brush:WorkshopBrush, count:number) {
  // Same table centre, icon sizes and rear/front offsets as setTableProduct.
  if(count>1) brush.sprite("food",590,757,81,81);
  brush.sprite("food",count>1?630:610,count>1?761:749,count>1?81:101,count>1?81:101);
}

// Preview only. No game state, crafting jobs or timers are touched.
// Standalone HTML embeds individual PNGs. The in-game debugger uses atlas regions.
const previewRects = new WeakMap<HTMLImageElement, Exclude<PreviewIcon, string>["rect"]>();
function previewImage(asset?: PreviewIcon) {
  if (!asset) return undefined;
  const image = new Image();
  if (typeof asset !== "string") previewRects.set(image, asset.rect);
  image.src = typeof asset === "string" ? asset : asset.url;
  return image;
}
function drawPreview(ctx: CanvasRenderingContext2D, image: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const rect = previewRects.get(image);
  if (rect) ctx.drawImage(image, rect.x, rect.y, rect.width, rect.height, x, y, w, h);
  else ctx.drawImage(image, x, y, w, h);
}

// The player owns only a local frame cursor. It never creates a land slot or a job.
export function openConstructionPlayer(
  choices:{id:string;name:string;art:PreviewIcon;pasture:boolean}[],
  icon:(key:string)=>PreviewIcon,
  render:typeof import("../../utils/UIDraw").drawConstructionFrame,
){
  const host=document.createElement("div");
  host.style.cssText="position:fixed;inset:0;z-index:2147483647;pointer-events:auto";
  const root=host.attachShadow({mode:"open"});
  root.innerHTML=`<style>
    *{box-sizing:border-box;font:600 14px/1.4 system-ui,sans-serif;color:#543820}
    main{height:100%;display:grid;place-items:center;background:#182f29cd;overflow:auto;overscroll-behavior:contain}
    article{width:min(398px,96vw);padding:14px;background:#fff4d8;border-radius:18px;border:2px solid #be8746}
    header,section,nav{display:flex;gap:6px;align-items:center;justify-content:space-between}
    b{font-size:17px}output,small{font-size:13px;font-variant-numeric:tabular-nums;color:#306347}
    button,select{min-width:0;cursor:pointer;border-radius:9px;background:#fffcf3;padding:7px 6px;border:1px solid #cd9d64}
    section{margin-top:9px}section select{flex:1}#building{max-width:43%}
    figure{margin:10px 0;position:relative;height:clamp(132px,48dvh,338px);background:radial-gradient(#d3ed94,#95c76a);border-radius:14px;display:grid;place-items:center}
    canvas{position:absolute;width:100%;height:100%;object-fit:contain}
    aside{position:absolute;padding:6px;color:white;background:#345338dd;border-radius:9px}
    input{width:100%;margin:12px 0;accent-color:#306347;touch-action:none}
    nav>*{flex:auto}#play{background:#306347;color:white}
  </style><main><article role="dialog" aria-label="建造动画">
    <header><b>建造动画</b><button id="exit">关闭</button></header>
    <section><select id="building" aria-label="建筑"></select>
      <select id="time" aria-label="工期"><option>普通 30 秒</option><option>教学 5 秒</option></select>
      <select id="speed" aria-label="播放速度"><option value=".5">0.5×</option><option value="1">1×</option><option value="2" selected>2×</option><option value="4">4×</option></select></section>
    <figure><canvas width="520" height="520"></canvas><aside>加载中…</aside></figure>
    <header><output></output><small></small></header>
    <input type="range" min="0" max="720" value="0" aria-label="建造进度">
    <nav><button id="reset">重播</button><button id="prev">上一帧</button><button id="play">暂停</button><button id="next">下一帧</button></nav>
  </article></main>`;
  document.body.appendChild(host);
  const get=<T extends HTMLElement>(key:string)=>root.querySelector<T>(key)!;
  const building=get<HTMLSelectElement>("#building"),time=get<HTMLSelectElement>("#time");
  const speed=get<HTMLSelectElement>("#speed"),slider=get<HTMLInputElement>("input");
  const play=get("#play"),status=get("aside"),label=get("output"),clock=get("small");
  const canvas=get<HTMLCanvasElement>("canvas"),ctx=canvas.getContext("2d")!;
  for(const choice of choices)building.add(new Option(choice.name));
  let frame:HTMLImageElement;
  let hammer=previewImage(icon("entryHammer"))!;
  let pad:HTMLImageElement,whole:HTMLImageElement;
  let pos=0,total=720,playing=true,ready=false,closed=false,last=0,request=0;
  function draw(){
    const t=pos/total;
    slider.value=String(pos);
    clock.textContent=(pos/24).toFixed(2)+" / "+total/24+" 秒";
    play.textContent=playing?"暂停":pos===total?"重播":"播放";
    if(!ready)return;
    ctx.setTransform(5,0,0,5,260,260);
    ctx.clearRect(-52,-52,104,104);
    drawPreview(ctx,pad,-48,-48,96,96);
    ctx.translate(0,choices[building.selectedIndex].pasture?-5:-3);
    const id=choices[building.selectedIndex].id;
    const {index,complete}=render(t,total===120,{
      site(show,scale,n){
        if(show){
          const asset=icon("construction_"+id+"_"+n);
          if(asset && typeof asset!=="string")previewRects.set(frame,asset.rect);
          drawPreview(ctx,frame,-36,-36,72,72);
        }
        else drawPreview(ctx,whole,-36*scale,30*(1-scale)-36*scale,72*scale,72*scale);
      },
      grip(x,y,sx,sy,angle){
        ctx.save();ctx.translate(x,-y);ctx.rotate(-angle*Math.PI/180);ctx.scale(sx,sy);
        drawPreview(ctx,hammer,84*26/256-13,-82*26/256-13,26,26);ctx.restore();
      },
      chip(x,y,r,strength){
        ctx.fillStyle="rgba(255,223,151,"+strength*220/255+")";
        ctx.beginPath();ctx.arc(x,-y,r,0,Math.PI*2);ctx.fill();
      },
    },id);
    const stage=complete?"建造完成":t>.91?"完工收尾":["铺设地基","立柱砌墙","搭建骨架","封墙装窗","屋顶收尾"][index];
    label.textContent=stage+" · "+(complete?6:index+1)+"/6";
  }
  function animate(now:number){
    request=0;
    if(!playing || !ready || closed)return;
    const next=Math.min(total,Math.floor((now-last)*24*Number(speed.value)/1000));
    if(next!==pos){
      pos=next;
      if(pos===total)playing=false;
      draw();
    }
    if(playing)request=window.requestAnimationFrame(animate);
  }
  function seek(n:number,run:boolean){
    if(request)window.cancelAnimationFrame(request);
    request=0;
    pos=Math.max(0,Math.min(total,n));playing=run;
    last=performance.now()-pos*1000/(24*Number(speed.value));
    draw();
    if(ready && playing)request=window.requestAnimationFrame(animate);
  }
  function load(){
    ready=false;canvas.hidden=true;status.hidden=false;status.textContent="加载中…";
    const choice=choices[building.selectedIndex];
    frame=previewImage(icon("construction_"+choice.id+"_0"))!;
    const target=whole=previewImage(choice.art)!;
    pad=previewImage(icon(choice.pasture?"buildingPadSpring":"workshopPadSpring"))!;
    Promise.all([frame,hammer,pad,target].map(img=>img.decode())).then(()=>{
      if(closed || target!==whole)return;
      ready=true;canvas.hidden=false;status.hidden=true;
      seek(pos,playing);
    }).catch(()=>{
      if(!closed && target===whole)status.textContent="图片加载失败，点击重播重试";
    });
  }
  building.onchange=load;
  time.onchange=()=>{
    const ratio=pos/total;
    total=time.selectedIndex?120:720;slider.max=String(total);
    seek(Math.round(ratio*total),playing);
  };
  speed.onchange=()=>seek(pos,playing);
  slider.oninput=()=>seek(Number(slider.value),false);
  get("#prev").onclick=()=>seek(pos-1,false);
  get("#next").onclick=()=>seek(pos+1,false);
  get("#reset").onclick=()=>{
    seek(0,true);
    if(!ready){
      hammer=previewImage(icon("entryHammer"))!;
      load();
    }
  };
  play.onclick=()=>seek(pos===total?0:pos,!playing);
  function close(){
    closed=true;
    if(request)window.cancelAnimationFrame(request);
    host.remove();
  }
  get("#exit").onclick=close;
  load();
  return close;
}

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
    figure{margin:10px 0;background:#f0d6a5;border-radius:12px;height:clamp(160px,calc(100dvh - 285px),640px);display:grid;place-items:center;overflow:hidden;position:relative}
    canvas{width:100%;height:100%;object-fit:contain;position:absolute}
    aside{position:absolute;color:white;background:#543820c9;border-radius:8px;padding:6px}
    select,button{cursor:pointer;min-width:0;border-radius:9px;background:#fffcf3;padding:7px;border:1px solid #cd9d64}
    button:active{background:#ffd77b}nav>*{flex:1}nav{margin:8px 0}#play{background:#306347;color:white}
    section{justify-content:space-between}input{width:100%;margin:10px 0 3px;accent-color:#377857}
    footer>*{flex:auto;font-size:13px}small{font-size:12px}
    #recipeBar{margin-top:7px}#recipe{flex:1}#highlight{background:#ffdf94;white-space:nowrap}
    #mode{color:#276043}#recipeBar[hidden]{display:none}
  </style><main><article role="dialog" aria-label="工坊动画">
    <header><b>工坊动画</b><select id="room" aria-label="建筑"></select>${standalone?"":'<button id="exit">关闭</button>'}</header>
    <section id="recipeBar"><label for="recipe">配方</label><select id="recipe" aria-label="生产配方"></select><button id="highlight"></button></section>
    <figure><canvas></canvas><aside>加载中…</aside></figure>
    <section><output></output><small></small></section>
    <input type="range" min="0" value="0" aria-label="动画帧">
    <nav><button id="start">重播</button><button id="prev">上一帧</button><button id="play">暂停</button><button id="next">下一帧</button></nav>
    <footer><select id="view" aria-label="视图"><option>设备特写</option><option>完整室内</option><option>仅动画帧</option><option>静止对照</option><option>仅底图</option></select>
    <select id="mode" aria-label="播放模式"><option>精简预览</option><option>原始图集</option><option>图集生产循环</option><option>完整生产</option></select>
    <select id="speed" aria-label="速度"><option>0.25×</option><option>0.5×</option><option selected>1×</option><option>2×</option></select></footer>
  </article></main>`;
  const select = (id: string) => root.querySelector<HTMLSelectElement>("#"+id)!;
  const button = (id: string) => root.querySelector<HTMLButtonElement>("#"+id)!;
  const room = select("room"), view = select("view"), speed = select("speed");
  const canvas = root.querySelector("canvas")!, ctx = canvas.getContext("2d")!;
  const slider = root.querySelector("input")!, status = root.querySelector("aside")!;
  const label = root.querySelector("output")!, info = root.querySelector("output + small")!;
  const mode = select("mode"), highlight = button("highlight");
  clips.forEach(c => room.add(new Option(c.name)));
  let clip = clips[0], bg: HTMLImageElement, sheet: HTMLImageElement;
  let pastry: HTMLImageElement | undefined;
  const recipe = select("recipe");
  let demo: NonNullable<MotionClip["recipes"]>[number] | undefined;
  let feedImage: HTMLImageElement | undefined;
  let length = clip.count;
  let frame = 0, running = true, ready = false, timer = 0;
  let garnish: HTMLImageElement | undefined;
  let parts: HTMLImageElement, egg: HTMLImageElement | undefined;
  // One scratch surface for the current mask only, never a per-color frame cache.
  const scratch = document.createElement("canvas");
  const ink = scratch.getContext("2d")!;
  function drawInk(img: HTMLImageElement, region: number[], color: number,
                   x: number, y: number, w: number, h: number) {
    const [sx,sy,sw,sh] = region;
    if (scratch.width < sw || scratch.height < sh) {
      scratch.width = Math.max(scratch.width,sw);
      scratch.height = Math.max(scratch.height,sh);
    }
    ink.clearRect(0,0,sw,sh);
    ink.drawImage(img,sx,sy,sw,sh,0,0,sw,sh);
    ink.globalCompositeOperation = "source-in";
    ink.fillStyle = "#" + color.toString(16);
    ink.fillRect(0,0,sw,sh);
    ink.globalCompositeOperation = "source-over";
    ctx.drawImage(scratch,0,0,sw,sh,x,y,w,h);
  }
  const brush: WorkshopBrush = {
    vapor(points, opacity, rgb=0xfff9e9) {
      ctx.globalAlpha=opacity;
      ctx.fillStyle="#"+rgb.toString(16);
      ctx.beginPath();
      ctx.moveTo(points[0],points[1]);
      for(let i=2;i<points.length;i+=2) ctx.lineTo(points[i],points[i+1]);
      ctx.closePath();
      ctx.fill();
    },
    sprite(id,x,y,w,h,alpha=1,mix=1) {
      ctx.globalAlpha = alpha;
      if (typeof id === "number") {
        const sauce = sauceLayer(id,mix);
        const cell = [8,9,10,11,12,13,22,23].indexOf(sauce ? sauce.base : id);
        const u=cell%4*320+3, v=Math.floor(cell/4)*192+3;
        ctx.drawImage(parts,u,v,314,186,x-w/2,y-h/2,w,h);
        if (sauce) {
          drawInk(parts,[u+320,v,314,186],sauce.rgb,x-w/2,y-h/2,w,h);
          if (sauce.water > 0) {
            ctx.globalAlpha = alpha*sauce.water;
            ctx.drawImage(parts,u+320,v,314,186,x-w/2,y-h/2,w,h);
            ctx.globalAlpha = alpha;
          }
        }
      } else {
        const img = id === "food" ? pastry : id === "egg" ? egg : id === "garnish" ? garnish : feedImage;
        if (img) drawPreview(ctx,img,x-w/2,y-h/2,w,h);
      }
    },
  };
  let ticks: number[] = [];
  let clock = 0;
  function draw() {
    slider.value = String(frame);
    label.textContent = "第 " + (frame + 1) + " / " + length + " 帧";
    info.textContent = (demo ? "生产时间 " : clip.fps + " FPS  ") + (ticks[frame] / clip.fps).toFixed(2) + " 秒";
    if (!ready) return;
    const [x,y,w,h] = clip.rect;
    const [left,top,width,height] = view.selectedIndex === 2 ? clip.rect :
      view.selectedIndex === 1 ? [0,0,bg.width,bg.height] : demo ? [36,280,680,670] : [x-32,y-32,w+64,h+64];
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.clearRect(0,0,width,height);
    if (view.selectedIndex !== 2) ctx.drawImage(bg,-left,-top);
    if (view.selectedIndex === 4) return;
    const i = room.selectedIndex, elapsed = ticks[frame] / clip.fps;
    const order = view.selectedIndex === 3 ? undefined : demo;
    const complete = order?.product==="sugar" && elapsed>=order.duration;
    const pose = view.selectedIndex === 3 || complete ? clip.count : order ?
      workshopPose(i, order.product, elapsed, order.duration, clip) : frame;
    if (pose === clip.count && (i===0 || (!clip.packed && sheet.height === clip.count/clip.cols*h))) return;
    const open=!!order && i===4 && kitchenGroup(order.product)!=="炖煮";
    if(!clip.packed){
      ctx.drawImage(sheet,pose%clip.cols*w,Math.floor(pose/clip.cols)*h,w,h,x-left,y-top,w,h);
    }else if(!i){
      const [sx,sy,sw,sh,l,t]=clip.packed.mill_motion[pose];
      ctx.drawImage(sheet,sx,sy,sw,sh,x-left+l,y-top+t,sw,sh);
    }else{
      const cells=clip.packed["motion_"+i];
      workshopPieces(i,pose,(order?.count??2)>1,open,
        (id,px,py,pw,ph,alpha=1,angle=0,tint=false)=>{
          const cell=cells[id];
          ctx.save();
          ctx.globalAlpha=alpha;
          ctx.translate(x-left,y-top);
          if(i===2 && id===1){
            ctx.beginPath();ctx.rect(0,0,w,229);ctx.clip();
          }
          ctx.translate(px+pw/2,py+ph/2);
          if(angle)ctx.rotate(angle*Math.PI/180);
          if(tint)drawInk(sheet,cell,workshopTint(i,order?.product,order?.material),-pw/2,-ph/2,pw,ph);
          else ctx.drawImage(sheet,cell[0],cell[1],cell[2],cell[3],-pw/2,-ph/2,pw,ph);
          ctx.restore();
        },i===4 ? Math.floor(elapsed*clip.fps) : pose);
    }
    if (!order && (i === 0 || i === 5) && pose < clip.count) {
      ctx.save();
      ctx.translate(-left,-top);
      workshopEffects(brush,i,i===0?"flour":"jam",pose/clip.fps,10,pose,false);
      ctx.restore();
    }
    if (order) {
      ctx.save();
      ctx.translate(-left,-top);
      if (complete) sugarPreview(brush,order.count);
      else workshopEffects(brush,i,order.product,elapsed,order.duration,pose,false,order.material);
      ctx.globalAlpha = 1;
      const feed = workshopFeed(i,elapsed);
      if (feed && feedImage) drawPreview(ctx,feedImage,feed.x-feed.size/2,feed.y-feed.size/2,feed.size,feed.size);
      ctx.restore();
    }
    if (pastry && i === 3) {
      const pieces = Math.min(2,order?.count ?? 2);
      for (let i=0;i<pieces;i++) {
        const p = pastryPose(pose,i,pieces);
        if (!p) break;
        const w = 43*p.scale;
        drawPreview(ctx,pastry,p.x-left-w/2,p.y-top-w/2,w,w);
      }
    }
  }
  function play(value: boolean) {
    window.clearInterval(timer);
    if (value && view.selectedIndex >= 3) view.selectedIndex = 0;
    running = value;
    button("play").textContent = value ? "暂停" : "播放";
    clock = ticks[frame];
    if (ready && running) timer = window.setInterval(() => {
      const next=ticks[frame+1] ?? ticks[frame]+1;
      const hold=demo?.product==="sugar" && frame===length-1 ? Math.round(.8*clip.fps) :
        mode.selectedIndex===0 ? Math.min(2,next-ticks[frame]) : next-ticks[frame];
      if (++clock < ticks[frame]+hold) return;
      if (++frame === length) frame = mode.selectedIndex === 2 ? clip.loopStart : 0;
      clock = ticks[frame];
      draw();
    },1000 / (clip.fps * parseFloat(speed.value)));
  }
  function loadClip(reset = true) {
    clip = clips[room.selectedIndex];
    if (reset) {
      recipe.length = 0;
      clip.recipes?.forEach(r => recipe.add(new Option(r.name)));
      const defaults = ["flour", "bread", "cheese", "cookie", "friedEgg", "ketchup", "watermelonJuice"];
      recipe.selectedIndex = Math.max(0, clip.recipes?.findIndex(r => r.product === defaults[room.selectedIndex]) ?? 0);
      mode.options[0].disabled = mode.options[3].disabled = !recipe.length;
      mode.selectedIndex = recipe.length ? 0 : 1;
      root.querySelector<HTMLElement>("#recipeBar")!.hidden = !clip.recipes?.length;
    }
    if (view.selectedIndex >= 3) view.selectedIndex = 0;
    demo = mode.selectedIndex === 0 || mode.selectedIndex === 3 ? clip.recipes?.[recipe.selectedIndex] : undefined;
    recipe.disabled = !demo;
    const key = demo && workshopHighlight(room.selectedIndex, demo.product, demo.duration);
    highlight.textContent = key ? "跳到" + key.name : "查看生产动画";
    highlight.onclick = () => {
      if (key) seek(ticks.indexOf(Math.min(ticks[length - 1], Math.round(key.time * clip.fps))));
      else { mode.selectedIndex = 0; loadClip(false); }
    };
    ticks = demo ? workshopPreviewTicks(room.selectedIndex,demo.product,demo.duration,clip.fps,mode.selectedIndex===0)
      : Array.from({length:clip.count},(_,t)=>t);
    length = ticks.length;
    ready = false;
    frame = 0;
    play(running);
    slider.max = String(length-1);
    canvas.hidden = true;
    status.hidden = false;
    status.textContent = "加载中…";
    draw();
    const background = bg = new Image(), motion = sheet = new Image();
    background.src = clip.room;
    motion.src = clip.sheet;
    parts = new Image();
    if (room.selectedIndex===4 || room.selectedIndex===5) parts.src = clip.parts;
    egg = previewImage(clip.egg);
    const food = demo?.food ?? clip.pastry;
    pastry = previewImage(food);
    feedImage = previewImage(demo?.ingredient);
    garnish = previewImage(demo?.garnish);
    Promise.all([garnish?.decode(),background.decode(),motion.decode(),parts.src ? parts.decode() : undefined,egg?.decode(),pastry?.decode(),feedImage?.decode()]).then(() => {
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
    frame = (index+length)%length;
    draw();
  }
  const close = () => { window.clearInterval(timer); host.remove(); };
  if (!standalone) button("exit").onclick = close;
  room.onchange = () => loadClip();
  mode.onchange = () => loadClip(false);
  recipe.onchange = () => loadClip(false);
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

export function openProductionQueue(badges: PreviewIcon[]) {
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;inset:0;z-index:2147483647;pointer-events:auto";
  document.body.appendChild(host);
  const root = host.attachShadow({mode:"open"});
  root.innerHTML = `<style>
    *{box-sizing:border-box;font:600 14px/1.45 system-ui,sans-serif;color:#543820}
    main{height:100%;display:grid;place-items:center;background:#182f29cd;overflow:auto;overscroll-behavior:contain}
    article{width:min(336px,98vw);padding:12px;background:#fff4d8;border-radius:20px;border:2px solid #be8746;box-shadow:0 10px 60px #14252066}
    header,footer,section{display:flex;gap:6px;align-items:center}
    header{justify-content:space-between}b{font-size:17px}
    select,button{cursor:pointer;min-width:0;border-radius:9px;background:#fffcf3;padding:7px;border:1px solid #cd9d64}
    #queue{position:relative;width:268px;height:38px;margin:8px auto 0;background:#fff3c2;border:1px solid #854412;border-radius:10px}
    #queue>*{position:absolute;top:11px;transform:translate(-50%,-50%);white-space:nowrap;font:bold 12px system-ui}
    #queue canvas{width:18px;height:18px}
    #queue i{left:108px;top:29px;width:197px;height:7px;border:1px solid #875326;border-radius:4px;background:linear-gradient(to right,#94cf35 40%,#e4c285 40%)}
    #queue em{left:238px;top:18px;background:#ffcb59;padding:5px 10px;border-radius:9px}
    #queueControls{margin-top:5px}#queueControls input{margin:0;flex:1;min-width:0}#queueControls button{white-space:nowrap;flex:none}
    #queue span>*{position:absolute;transform:translate(-50%,-50%);font:bold 12px system-ui}
    #queue span{color:#5b321a}#queue span strong{color:#0e6759}
    footer{margin-top:12px;justify-content:space-between}
  </style><main><article role="dialog" aria-label="生产队列">
    <header><b>生产队列</b><button id="exit">关闭</button></header>
    <div id="queue"><span></span><b>❯</b><canvas aria-label="排队一" width="96" height="96"></canvas><canvas aria-label="排队二" width="96" height="96"></canvas><i></i><em>加速</em></div>
    <section id="queueControls"><button id="replayQueue">队列重播</button><input id="phase" type="range" min="0" max="2" step=".01" value="2" aria-label="排队动画进度"><button id="empty">无排队</button><button id="one">1</button><button id="two">2</button></section>
    <footer><button id="pause">暂停波浪</button>
    <select id="speed" aria-label="速度"><option>0.25×</option><option>0.5×</option><option selected>1×</option><option>2×</option></select></footer>
  </article></main>`;
  const button = (id: string) => root.querySelector<HTMLButtonElement>("#"+id)!;
  const speed = root.querySelector<HTMLSelectElement>("#speed")!;
  const line = root.querySelector<HTMLElement>("#queue span")!;
  const letters = productionGlyphs("番茄酱", 2).map(g => {
    const el = document.createElement(g.time ? "strong" : "span");
    el.textContent = g.char;
    el.style.left = g.x + "px";
    line.appendChild(el);
    return el;
  });
  let cycle = 0, last = performance.now(), paused = false, waveTimer = 0;
  function wave(now: number) {
    if (!paused) {
      cycle = (cycle + (now - last) * parseFloat(speed.value) / 1600) % 1;
      letters.forEach((el, i) => el.style.top = -productionWave(cycle, i) + "px");
    }
    last = now;
    waveTimer = requestAnimationFrame(wave);
  }
  waveTimer = requestAnimationFrame(wave);
  button("pause").onclick = () => {
    paused = !paused;
    button("pause").textContent = paused ? "播放波浪" : "暂停波浪";
  };
  const phase = root.querySelector<HTMLInputElement>("#phase")!;
  const icons = Array.from(root.querySelectorAll<HTMLCanvasElement>("#queue canvas"));
  icons.forEach((canvas, i) => {
    const image = previewImage(badges[i]);
    if (image) image.onload = () => drawPreview(canvas.getContext("2d")!, image, 0, 0, 96, 96);
  });
  let queueTimer = 0;
  function previewQueue(t: number) {
    phase.value = String(t);
    const pose = queuePose(t);
    const arrow = root.querySelector<HTMLElement>("#queue b")!;
    arrow.style.left = 133 + pose.arrow + "px";
    arrow.style.opacity = String(pose.arrowAlpha);
    line.style.left = 133 + pose.text + "px";
    icons.forEach((icon, i) => {
      icon.style.left = 133 + pose.x[i] + "px";
      icon.style.opacity = String(pose.opacity[i]);
    });
  }
  function scrub(t: number) {
    cancelAnimationFrame(queueTimer);
    previewQueue(t);
  }
  phase.oninput = () => scrub(+phase.value);
  ["empty","one","two"].forEach((id,i) => button(id).onclick = () => scrub(i));
  button("replayQueue").onclick = () => {
    scrub(0);
    let previous = performance.now(), t = 0;
    const step = (now: number) => {
      t = Math.min(2, t + Math.max(0, now - previous) * parseFloat(speed.value) / 360);
      previous = now;
      previewQueue(t);
      if (t < 2) queueTimer = requestAnimationFrame(step);
    };
    queueTimer = requestAnimationFrame(step);
  };
  previewQueue(2);
  const close = () => {
    cancelAnimationFrame(queueTimer);
    cancelAnimationFrame(waveTimer);
    host.remove();
  };
  button("exit").onclick = close;
  return close;
}
