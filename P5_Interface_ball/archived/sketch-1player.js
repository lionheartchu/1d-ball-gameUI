/* /////////////////////////////////////

  DESIGN 6397: Design for Physical Interaction
  February 9, 2024
  Marcelo Coelho

*/ /////////////////////////////////////
// --- Flex via Web Serial ---
// let flexEffort = 0;   
let _serialPort = null, _serialReader = null, _decoder = null;

async function disconnectFlexSerial() {
  try {
    if (_serialReader) { await _serialReader.cancel(); _serialReader.releaseLock(); }
  } catch (e) {}
  try {
    if (_decoder) { /* pipeTo 已经结束就行 */ }
  } catch (e) {}
  try {
    if (_serialPort) { await _serialPort.close(); }
  } catch (e) {}
  _serialReader = null; _decoder = null; _serialPort = null;
}

async function connectFlexSerial() {
  try {
    // 若已连接则先断开，避免“占用中”
    await disconnectFlexSerial();

    if (!('serial' in navigator)) {
      alert('This browser does not support Web Serial. Use Chrome/Edge over http://localhost or HTTPS.');
      return;
    }

    _serialPort = await navigator.serial.requestPort();
    await _serialPort.open({ baudRate: 115200 });

    _decoder = new TextDecoderStream();
    // 注意：保持一个 reader，避免多 reader 抢占导致异常
    _serialPort.readable.pipeTo(_decoder.writable).catch(()=>{});
    const readable = _decoder.readable;
    _serialReader = readable.getReader();

    // 异步读取循环
    (async () => {
      let buf = '';
      for (;;) {
        const { value, done } = await _serialReader.read();
        if (done) break;
        buf += value;
        const lines = buf.split(/\r?\n/);
        buf = lines.pop() || '';
        for (const ln of lines) {
          const v = parseFloat(ln.trim());
          if (!isNaN(v)) {
            const x = Math.min(1, Math.max(0, v));
    
            // flexEffort = 0.9 * flexEffort + 0.1 * x;
            // window.flexEffort = flexEffort;

        if (!window.__flexLogTS || Date.now() - window.__flexLogTS > 100) {
          console.log('[Flex] raw=', x.toFixed(3), ' smoothed=', flexEffort.toFixed(3));
          window.__flexLogTS = Date.now();
        }
          }
        }
      }
    })();

    console.log('Serial connected');
  } catch (err) {
    console.error('Serial error:', err);
    alert(
      'Failed to open serial port.\n\n'
      + '请按顺序检查：\n'
      + '1) 关闭 Arduino IDE 的串口监视器/绘图器；\n'
      + '2) 用 Chrome/Edge，并通过 http://localhost 打开页面；\n'
      + '3) 拔插板子后再 Connect；\n'
      + '4) 选择正确的端口。'
    );
    await disconnectFlexSerial();
  }
}

// 可选：做一个“Disconnect”按钮
function addSerialButtons() {
  if ('serial' in navigator) {
    const btnC = createButton('Connect Flex'); btnC.position(12, 12); btnC.mousePressed(connectFlexSerial);
    const btnD = createButton('Disconnect');   btnD.position(120, 12); btnD.mousePressed(disconnectFlexSerial);
  }
}

// ===== UI theme (HUD) =====
const HUD_H = 42;               // 底部 HUD 高度
const HUD_PAD = 12;
const COLOR_BG = [0, 0, 0];
const COLOR_HUD = [0, 0, 0, 160]; // 半透明黑
const COLOR_TEXT = [240, 240, 240];
// === Right-side countdown panel ===
const PANEL_W = 120;     // 右侧倒计时板宽度
const PANEL_PAD = 10;    // 内边距



let displaySize = 30;   // how many pixels are visible in the game
let pixelSize = 40;     // how big each 'pixel' looks on screen

let playerOne;    // Adding 2 players to the game
let playerTwo;
let target;       // and one target for players to catch.

let display;      // Aggregates our final visual output before showing it on the screen

let controller;   // This is where the state machine and game logic lives

let collisionAnimation;   // Where we store and manage the collision animation

let score;        // Where we keep track of score and winner

//our ball!
let ball = {
  cx: 0,
  cy: 0,
  baseR: 0,
  k: 1,
  minAspect: 0.30,
  maxAspect: 1.85,
  fA: 0,          // Player A 当前合力
  fB: 0,          // Player B 当前合力
  step: 1,
  damping: 0.82
};

window.goalAspect = 1.50;  // 目标长宽比
window.goalTolerance = 0.08;  // 容差（越大越好进框）
window.goalHoldFrames = 180

// 状态给 UI 用
window.__inGoal = false;        // 当前是否在框内
window.__goalFrames = 0;        // 已经累计的停留帧
window.__questClear = false;    // 通关遮罩开关
window.goalAspect = 1.5
let restartBtn = null;


// 随机生成可用的 goalAspect（确保横/纵目标都在允许的长宽比区间内）
function setRandomGoal() {
  const a = ball.minAspect, b = Math.min(ball.maxAspect, 1.50)
  // 目标对 (g, 2-g) 需要都在 [a,b] 内 ⇒ g 同时满足：
  //   g ∈ [a, b] ∩ [2-b, 2-a]
  const lo = Math.max(1.05, Math.max(a, 2 - b));     // >1 稍微偏离 1 防止太小
  const hi = Math.min(b, 2 - a);
  // 兜底：若范围太窄，微调一下
  const L = Math.max(hi - lo, 0.02);
  const g = lo + Math.random() * L;
  window.goalAspect = Number(g.toFixed(2));          // 保留两位小数更好看
}



function setup() {

  createCanvas((displaySize*pixelSize), pixelSize * 8);     // dynamically sets canvas size

  frameRate(60);

  display = new Display(displaySize, pixelSize);        //Initializing the display

  playerOne = new Player(color(144,233,144), parseInt(random(0,displaySize)), displaySize);   // Initializing players
  playerTwo = new Player(color(0,0,255), parseInt(random(0,displaySize)), displaySize);

  target = new Player(color(255,255,0), parseInt(random(0,displaySize)), displaySize);    // Initializing target using the Player class 

  collisionAnimation = new Animation();     // Initializing animation
  controller = new Controller();            // Initializing controller

  score = {max:3, winner:color(0,0,0)};     // score stores max number of points, and color 

  //intialize ball geo
  ball.cx = width / 2;
  ball.cy = height / 2;
  ball.baseR = min(width, height) * 0.28;

    // --- 新增：串口连接按钮（Web Serial 需要用户手势） ---
  if ('serial' in navigator) {
    const btn = createButton('Connect Flex');
    btn.position(12, 12);
    btn.mousePressed(connectFlexSerial);
  }


}

function drawHUD() {
  // 背景条
  push();
  noStroke();
  fill(...COLOR_HUD);
  rect(0, height - HUD_H, width, HUD_H);
  pop();

  // 文案：左侧显示提示，中间显示倒计时，右侧显示目标信息
  const leftX = HUD_PAD;
  const midX  = width / 2;
  const rightX= width - HUD_PAD;

  // 计算倒计时（优先读 controller.countdownFrames，兜底读全局）
  let remainFrames = 0;
  if (window.controller && controller.gameState === 'COUNTDOWN') {
    remainFrames = controller.countdownFrames | 0;
  } else if (typeof window.__countdownRemaining === 'number') {
    remainFrames = window.__countdownRemaining | 0;
  }
  const remainSecs = (remainFrames / 60).toFixed(1);

  // 左侧：操作提示（仅在 PLAY 显示，CLEAR/FAIL 就不挤占）
  if (window.controller && controller.gameState === 'PLAY') {
    push();
    fill(...COLOR_TEXT);
    textAlign(LEFT, CENTER);
    textSize(12);
    text('Keys: A/D ←/→  |  Press S (or Space) to start challenge  |  R to restart', leftX, height - HUD_H/2);
    pop();
  }

  // 中间：倒计时（在 COUNTDOWN 时稳定显示在底部，不会被目标洞口挤掉）
  if (window.controller && controller.gameState === 'COUNTDOWN' && remainFrames > 0) {
    push();
    fill(255);
    textAlign(CENTER, CENTER);
    textSize(16);
    text(`Hold pose… ${remainSecs}s`, midX, height - HUD_H/2);
    pop();
  }

  // 右侧：当前目标（方向 + 数值）
  const g  = (typeof window.goalAspect === 'number') ? window.goalAspect : 1.5;
  const o  = window.goalOrient || 'H';
  push();
  fill(200);
  textAlign(RIGHT, CENTER);
  textSize(12);
  text(`Goal: ${g.toFixed(2)}  |  Orient: ${o}`, rightX, height - HUD_H/2);
  pop();
}

function drawRightPanel() {
  const inCountdown =
  (window.controller && controller.gameState === 'COUNTDOWN') ||
  ((typeof window.__countdownRemaining === 'number') && window.__countdownRemaining > 0);

if (!inCountdown) return;


  // 读取剩余帧数（优先 controller，兜底全局）
  const remainFrames =
    (controller && Number.isFinite(controller.countdownFrames) ? controller.countdownFrames : 0) ||
    (typeof window.__countdownRemaining === 'number' ? window.__countdownRemaining : 0);

  const remain = Math.max(0, remainFrames);
  const remainSecs = (remain / 60).toFixed(1);

  // 目标信息（只读，不改动）
  const g = (typeof window.goalAspect === 'number') ? window.goalAspect : 1.5;
  const o = (window.goalOrient === 'V') ? 'TALL' : 'WIDE';

  // 右侧面板区域
  const x0 = width - PANEL_W;
  const y0 = 0;
  const h  = height;

  // 背板
  noStroke();
  fill(0, 0, 0, 180);
  rect(x0, y0, PANEL_W, h);

  // 文字
  fill(255);
  textAlign(CENTER, TOP);
  textSize(14);
  text('COUNTDOWN', x0 + PANEL_W/2, y0 + PANEL_PAD);

  textSize(32);
  text(`${remainSecs}s`, x0 + PANEL_W/2, y0 + 36);

  textSize(12);
  text(`${o}  target=${g.toFixed(2)}`, x0 + PANEL_W/2, y0 + 80);
}

function draw() {
  // start with a blank screen
  background(...COLOR_BG);    
  // Runs state machine at determined framerate
  controller.update();
  // After we've updated our states, we show the current one 
  display.show();

  drawRightPanel();
  drawHUD();

}


