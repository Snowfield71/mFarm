/**
 * 绘图工具函数
 * 封装 Cocos Creator 的 Graphics 常用绘制操作
 */
import { Color, Graphics, Node, Vec3, tween } from 'cc';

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

export function drawCatalogStyleProgress(
    track: Node,
    width: number,
    ratio: number,
    trackColor: Color,
    fillColor: Color,
    fillName = 'CatalogProgressFill',
    knobName = 'CatalogProgressKnob',
    showKnob = true,
) {
    const normalized = Math.max(0, Math.min(1, ratio));
    fillRoundRect(track, width, 13, 7, trackColor);

    let fill = track.getChildByName(fillName);
    if (!fill) {
        fill = new Node(fillName);
        track.addChild(fill);
    }
    const fillWidth = width * normalized;
    fill.active = fillWidth > 0;
    if (fill.active) {
        fill.setPosition(-width / 2 + fillWidth / 2, 0);
        fillRoundRect(fill, fillWidth, 9, 5, fillColor);
    }

    let knob = track.getChildByName(knobName);
    if (!showKnob) {
        if (knob) knob.active = false;
        return;
    }
    if (!knob) {
        knob = new Node(knobName);
        track.addChild(knob);
    }
    knob.active = true;
    knob.setPosition(-width / 2 + width * normalized, 0);
    const graphics = knob.getComponent(Graphics) || knob.addComponent(Graphics);
    graphics.clear();
    graphics.fillColor = new Color(255, 247, 226, 255);
    graphics.circle(0, 0, 9);
    graphics.fill();
    graphics.strokeColor = new Color(126, 78, 48, 225);
    graphics.lineWidth = 1.6;
    graphics.circle(0, 0, 9);
    graphics.stroke();
}
