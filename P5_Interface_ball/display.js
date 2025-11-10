// This is used to aggregrate visual information from all objects before we display them. 
// First we populate display and then we show it to user.
// This is particularly helpful once you start outputting your game to an LED strip, of if you want to have two separate 'screens'


class Display {
  constructor(_displaySize, _pixelSize) {
    this.displaySize   = _displaySize;
    this.pixelSize     = _pixelSize;
    this.initColor     = color(0, 0, 0);
    this.displayBuffer = new Array(this.displaySize).fill(this.initColor);

    this._currentScale = { x: 1, y: 1 };
  }

  setPixel(_index, _color) {
    this.displayBuffer[_index] = _color;
  }
  setAllPixels(_color) {
    for (let i = 0; i < this.displaySize; i++) this.setPixel(i, _color);
  }
  clear() {
    for (let i = 0; i < this.displaySize; i++) this.displayBuffer[i] = this.initColor;
  }

  // new renders
  show() {
    push();

    // band area
    const bandH = height * 0.8;
    const bandY = (height - bandH) / 2
    noStroke()
    // band self
    fill(30);
    rect(0, bandY, width, bandH);

    // ellipse
    const sx = this._currentScale?.x ?? 1;
    const sy = this._currentScale?.y ?? 1;
    const rx = ball.baseR * sx;
    const ry = ball.baseR * sy;

    fill(255,99,71)
    ellipse(ball.cx, ball.cy, rx * 2, ry * 2);

    pop();
// === Target frame & UI ===
const goal = (typeof window !== 'undefined' && window.goalAspect) ? window.goalAspect : 1.5;
const tol  = (typeof window !== 'undefined' && window.goalTolerance) ? window.goalTolerance : 0.06;
const need = (typeof window !== 'undefined' && window.goalHoldFrames) ? window.goalHoldFrames : 180;
const inGoal = (typeof window !== 'undefined' && window.__inGoal) ? window.__inGoal : false;
const held   = (typeof window !== 'undefined' && window.__goalFrames) ? window.__goalFrames : 0;

// 两套“目标椭圆”（横向/纵向）
const g1x = constrain(goal, ball.minAspect, ball.maxAspect);
const g1y = constrain(2 - goal, ball.minAspect, ball.maxAspect);
const g2x = g1y, g2y = g1x;

// 画目标框
push();
noFill();
stroke(inGoal ? color(0,255,128,200) : color(255,255,255,120));
strokeWeight(2);
// 横向目标椭圆
ellipse(ball.cx, ball.cy, ball.baseR * g1x * 2, ball.baseR * g1y * 2);
// 纵向目标椭圆
ellipse(ball.cx, ball.cy, ball.baseR * g2x * 2, ball.baseR * g2y * 2);

// 把“容差带”可视化（可选：淡淡的内外两圈）
stroke(255,255,255,50);
strokeWeight(1);
// 横向容差外圈
ellipse(ball.cx, ball.cy, ball.baseR * (g1x+tol) * 2, ball.baseR * (g1y+tol) * 2);
// 纵向容差外圈
ellipse(ball.cx, ball.cy, ball.baseR * (g2x+tol) * 2, ball.baseR * (g2y+tol) * 2);
pop();

// 倒计时（停留进度）
if (!window.__questClear && inGoal) {
  push();
  textAlign(CENTER, TOP);
  noStroke();
  fill(255);
  textSize(14);
  const remain = Math.max(0, need - held);
  text(`Hold ${ (remain/60).toFixed(1) }s`, ball.cx, ball.cy + ball.baseR + 18);
  pop();
}




    // locators for ellipse
    push();
    const cx = ball.cx, cy = ball.cy
    const w = rx * 2, h = ry * 2
    const L = 15
    const pad = 6
    const x1 = cx - w/2 - pad, x2 = cx + w/2 + pad;
    const y1 = cy - h/2 - pad, y2 = cy + h/2 + pad;

    stroke(255, 255,255, 150)
    strokeWeight(2);

    line(x1, y1, x1 + L, y1);
    line(x1, y1, x1, y1 + L);

    line(x2, y1, x2 - L, y1);
    line(x2, y1, x2, y1 + L);

    line(x1, y2, x1 + L, y2);
    line(x1, y2, x1, y2 - L);

    line(x2, y2, x2 - L, y2);
    line(x2, y2, x2, y2 - L);

    pop();

    if (typeof window !== 'undefined' && window.__questClear) {
      push();
      noStroke();
      fill(0, 0, 0, 180);
      rect(0, 0, width, height);
      textAlign(CENTER, CENTER);
      fill(255);
      textSize(36);
      text('QUEST CLEAR', width/2, height/2 - 10);
      textSize(16);
      text('Click R to play again', width/2, height/2 + 22);
      pop();
    }
  }
}
