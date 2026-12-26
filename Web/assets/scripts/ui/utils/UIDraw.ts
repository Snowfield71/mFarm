/**
 * 绘图工具函数
 * 封装 Cocos Creator 的 Graphics 常用绘制操作
 */
import { Color, Graphics, Node, Sprite, UITransform, Vec3, tween } from 'cc';
import { ImageCache } from '../../utils/ImageCache';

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
export function bindTaskStylePressFeedback(hitArea: Node, visual: Node = hitArea) {
    hitArea.on(Node.EventType.TOUCH_START, () => {
        tween(visual).stop();
        tween(visual)
            .to(0.06, { scale: new Vec3(0.9, 0.9, 1) }, { easing: 'quadOut' })
            .start();
    });
    const restore = () => {
        tween(visual).stop();
        tween(visual)
            .to(0.12, { scale: Vec3.ONE }, { easing: 'backOut' })
            .start();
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
