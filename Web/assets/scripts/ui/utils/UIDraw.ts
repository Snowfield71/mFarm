/**
 * 绘图工具函数
 * 封装 Cocos Creator 的 Graphics 常用绘制操作
 */
import { Color, Graphics, Node, Sprite, UITransform, Vec3, tween } from 'cc';
import { ImageCache } from '../../utils/ImageCache';

const builds=new Map<Node,(now:number)=>void>();
// Contact points in the 72-unit sprite, from foundation to roof.
const nails:Record<string,number[][]>={
    barn:[[14,-23],[-19,-11],[14,4],[-10,10],[9,21]],
    chickenCoop:[[-14,-19],[17,-8],[-17,-1],[12,4],[-9,17]],
    beehive:[[12,-22],[-15,-11],[12,-5],[-10,6],[9,17]],
    fourSeasonGreenhouse:[[-14,-21],[17,-14],[-12,4],[15,17],[-9,18]],
    garden:[[16,-20],[-15,-9],[17,2],[-10,9],[10,19]],
    house:[[-17,-21],[17,-9],[-14,5],[9,12],[13,22]],
    warehouse:[[15,-21],[-20,-11],[15,3],[-12,5],[9,15]],
    well:[[-13,-22],[17,-13],[-20,0],[17,10],[-9,20]],
    workshop0:[[12,-22],[-14,-10],[16,2],[-12,8],[-9,18]],
    workshop1:[[-15,-20],[18,-9],[-16,3],[9,13],[13,22]],
    workshop2:[[13,-21],[-16,-12],[12,2],[-13,8],[9,11]],
    workshop3:[[-14,-20],[15,-16],[-12,4],[13,10],[-9,10]],
    workshop4:[[16,-22],[-19,-16],[18,6],[-12,9],[9,17]],
    workshop5:[[-14,-21],[17,-16],[-16,5],[12,9],[10,20]],
    workshop6:[[14,-22],[-17,-12],[22,-3],[-18,6],[12,15]],
};

function constructionPose(progress:number,fast:boolean,id:string){
    const finish=Math.min(1,Math.max(0,(progress-.91)/.09));
    const cursor=Math.min(.999999,progress/.91)*5;
    const index=Math.floor(cursor), phase=cursor-index;
    const [x,hitY]=nails[id][index];
    const side=Math.sign(x);
    const beat=phase*(fast?1:7);
    const swing=beat%1;
    const hitX=x-side*4*(1-Math.cos(Math.PI*beat/3));
    // Raise, drive, contact, recover. Pause at contact for two frames.
    const arc=swing<.53?Math.min(1,(.53-swing)/.32):Math.max(0,Math.min(1,(swing-.66)/.30));
    const impact=swing<.53?0:Math.max(0,1-(swing-.53)/.47);
    // Retract between nails rather than jumping from wall to wall.
    const gripScale=Math.min(1,phase/.06,(1-phase)/.045);
    return {index,side,hitX,hitY,impact,finish,arc,gripScale};
}

// Both the Cocos site and the seekable preview sample the same 24 fps motion.
interface ConstructionBrush {
    site(show:boolean,scale:number,index:number):void;
    grip(x:number,y:number,sx:number,sy:number,angle:number):void;
    chip(x:number,y:number,radius:number,strength:number):void;
}
export function drawConstructionFrame(p:number,fast:boolean,brush:ConstructionBrush,id:string){
    const {index,side,hitX,hitY,impact,finish,arc,gripScale}=constructionPose(p,fast,id);
    const pop=Math.max(0,(finish-.4)/.6);
    const scale=1-.035*(1-pop)**3+.06*Math.sin(2*Math.PI*pop)*(1-pop);
    brush.site(finish<.4,scale,index);
    if(!finish && gripScale>.03)
        brush.grip(hitX+side*19.8,hitY+3.6,-side*gripScale,gripScale,side*(41-(hitY>12?41:57)*arc));
    const strength=finish?Math.sin(Math.PI*finish):impact;
    if(strength>0 && p<1){
        const n=finish?19:5;
        for(let j=0;j<n;j++){
            const dir=j%2?1:-1;
            const x=finish?dir*((j%9)*2.5+finish*10):hitX+dir*(1-strength)*(4+j);
            const y=finish?-24+finish*(14+j%5*12):hitY+4*(1-strength)*(strength+j*.45);
            brush.chip(x,y,strength*(finish?7+j%4:1+j%2*.5),strength);
        }
    }
    return {index,complete:finish>=.4};
}

export function tickConstruction(now:number){
    if(!builds.size)return;
    builds.forEach((paint,node)=>{
        if(!node.isValid)builds.delete(node);
        else if(node.activeInHierarchy)paint(now);
    });
}

export function mountConstruction(ui:any,frame:Node,end:number,duration:number,id:string){
    function child(parent:Node,name:string,size:number){
        const node=new Node(name);
        node.addComponent(UITransform).setContentSize(size,size);
        parent.addChild(node);
        return node;
    }
    const works=child(frame,"Works",72);
    // The grip sits at (44,210) in the 256 px tool. Rotate around it,
    // aligning the flat face at (216,106) with the current nail.
    const grip=child(works,"Grip",1);
    const hammer=child(grip,"Hammer",26);
    hammer.setPosition(84*26/256,82*26/256);
    ui.applyUiIcon("entryHammer",hammer);
    const whole=id.startsWith("workshop")?child(frame,"Complete",72):ui.createItemIcon(id,72,true);
    if(id.startsWith("workshop"))ui.applyUiIcon(id,whole);
    else frame.addChild(whole);
    whole.active=false;
    const dust=child(frame,"Sawdust",80).addComponent(Graphics);
    let lastTick=-1, stage=-1;
    let chips=false,hammerVisible=false;
    const brush:ConstructionBrush={
        site(show,scale,index){
            if(show && stage!==index){
                stage=index;
                ui.applyUiIcon("construction_"+id+"_"+index,works);
            }
            works.active=show;
            whole.active=!show;
            if(!show){
                whole.setScale(scale,scale,1);
                whole.setPosition(0,30*(scale-1));
            }
        },
        grip(x,y,sx,sy,angle){
            hammerVisible=true;
            grip.setScale(sx,sy,1);
            grip.setPosition(x,y);
            grip.angle=angle;
        },
        chip(x,y,r,strength){
            if(!chips)dust.fillColor=new Color(255,223,151,Math.round(220*strength));
            chips=true;
            dust.circle(x,y,r);
        },
    };
    const paint=(now:number)=>{
        const p=Math.min(1,Math.max(0,1-(end-now)/duration));
        const tick=p===1?Infinity:Math.floor(p*duration*24/1000);
        if(lastTick===tick)return;
        lastTick=tick;
        dust.clear();
        chips=hammerVisible=false;
        drawConstructionFrame(p,duration<=5000,brush,id);
        grip.active=hammerVisible;
        if(chips)dust.fill();
        if(p===1)builds.delete(frame);
    };
    builds.set(frame,paint);
    paint(Date.now());
}

// Yard accents use the same art as pasture decorations. They are visual only.
export function decorateBuilding(ui:any,host:Node,level:number) {
    host.getChildByName("Yard")?.destroy();
    if(level<2) return;
    const yard=new Node("Yard");
    host.addChild(yard);
    function accent(id:string,x:number,y:number,size:number){
        const icon=ui.createItemIcon(id,size,true);
        icon.setPosition(x,y);
        yard.addChild(icon);
    }
    if(level>=4) accent("sunflower",28,-15,22);
    if(level>=3) accent("fence",24,-26,25);
    if(level>=5) accent("sunflower",-29,-15,23);
    accent("flower",-25,-26,19);
}

/** The same bare close mark for task pages and farm interiors. */
export function drawTaskStyleCloseGlyph(g: Graphics) {
    g.strokeColor = new Color(132, 72, 32, 255);
    g.lineWidth = 4;
    g.moveTo(-7.5, 7.5);
    g.lineTo(7.5, -7.5);
    g.moveTo(7.5, 7.5);
    g.lineTo(-7.5, -7.5);
    g.stroke();
}

/** Shared press motion used by task-panel controls and close glyphs. */
export function bindTaskStylePressFeedback(hitArea: Node, visual: Node = hitArea, pressedScale = 0.9) {
    let motion: ReturnType<typeof tween<Node>> | undefined;
    hitArea.on(Node.EventType.TOUCH_START, () => {
        motion?.stop();
        motion = tween(visual)
            .to(0.06, { scale: new Vec3(pressedScale, pressedScale, 1) }, { easing: 'quadOut' });
        motion.start();
    });
    const restore = () => {
        motion?.stop();
        motion = tween(visual).to(0.12, { scale: Vec3.ONE }, { easing: 'backOut' });
        motion.start();
    };
    hitArea.on(Node.EventType.TOUCH_END, restore);
    hitArea.on(Node.EventType.TOUCH_CANCEL, restore);
}

export function fillRect(node: Node, w: number, h: number, color: Color) {
    const g = node.getComponent(Graphics) || node.addComponent(Graphics);
    g.clear();
    g.fillColor = color;
    g.rect(-w / 2, -h / 2, w, h);
    g.fill();
}

export function fillRoundRect(node: Node, w: number, h: number, r: number, color: Color) {
    const g = node.getComponent(Graphics) || node.addComponent(Graphics);
    g.clear();
    g.fillColor = color;
    g.roundRect(-w / 2, -h / 2, w, h, r);
    g.fill();
}

export function strokeRoundRect(node: Node, w: number, h: number, r: number, color: Color, lineW = 2) {
    const g = node.getComponent(Graphics) || node.addComponent(Graphics);
    g.strokeColor = color;
    g.lineWidth = lineW;
    g.roundRect(-w / 2, -h / 2, w, h, r);
    g.stroke();
}

type BarSkin = 'progressTrack' | 'progressGold' | 'progressGreen';

// Keep the sprite's native cap insets at artwork scale, independent of the
// layout node. Cocos proportionally compresses both caps for very short fills.
function barPart(parent: Node, name: string, key: BarSkin, width: number, height: number, x: number) {
    let part = parent.getChildByName(name);
    if (!part) {
        part = new Node(name);
        part.addComponent(UITransform);
        const sprite = part.addComponent(Sprite);
        sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        sprite.type = Sprite.Type.SLICED;
        parent.addChild(part);
        if (key === 'progressTrack') part.setSiblingIndex(0);
    }
    const sprite = part.getComponent(Sprite)!;
    const frame = ImageCache.getInstance().getCachedUiIcon(key);
    part.active = !!frame && width > 0;
    if (!frame || !part.active) return;
    if (sprite.spriteFrame !== frame) sprite.spriteFrame = frame;
    const scale = height / frame.rect.height;
    part.getComponent(UITransform)!.setContentSize(width / scale, frame.rect.height);
    part.setScale(scale, scale, 1);
    part.setPosition(x, 0);
}

export function setImageProgress(
    track: Node, width: number, height: number, ratio: number,
    tone: 'gold' | 'green' = 'gold', fillName = 'Fill',
) {
    const fraction = Number.isFinite(ratio) ? Math.max(0, Math.min(1, ratio)) : 0;
    const inset = Math.max(0.5, height / 6);
    const inner = width - 2 * inset;
    const filled = inner * fraction;
    barPart(track, 'ProgressTrackSkin', 'progressTrack', width, height, 0);
    barPart(track, fillName, tone === 'green' ? 'progressGreen' : 'progressGold',
        filled, height - 2 * inset, (filled - inner) / 2);
}

export function drawCatalogStyleProgress(
    track: Node, width: number, ratio: number,
    tone: 'gold' | 'green', fillName = 'CatalogProgressFill',
    knobName = 'CatalogProgressKnob', showKnob = true,
) {
    setImageProgress(track, width, 13, ratio, tone, fillName);
    if (showKnob) {
        const fraction = Math.max(0, Math.min(1, ratio));
        barPart(track, knobName, 'progressGold', 17, 17, width * (fraction - 0.5));
    } else {
        const knob = track.getChildByName(knobName);
        if (knob) knob.active = false;
    }
}
