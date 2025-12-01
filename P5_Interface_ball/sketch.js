/* /////////////////////////////////////
   DESIGN 6397: Design for Physical Interaction
   Dual-FSR (A0→X, A1→Y)
*/ /////////////////////////////////////

// --- Flex via Web Serial ---
let flexA = 0;   // 玩家A（x轴）
let flexB = 0;   // 玩家B（y轴）
let _serialPort = null, _serialReader = null, _decoder = null;

async function disconnectFlexSerial() {
  try { if (_serialReader) { await _serialReader.cancel(); _serialReader.releaseLock(); } } catch (e) {}
  try { if (_serialPort) { await _serialPort.close(); } } catch (e) {}
  _serialReader = null; _decoder = null; _serialPort = null;
}

async function connectFlexSerial() {
  try {
    await disconnectFlexSerial();

    if (!('serial' in navigator)) {
      alert('Your browser does not support Web Serial. Use Chrome/Edge over localhost or HTTPS.');
      return;
    }

    _serialPort = await navigator.serial.requestPort();
    await _serialPort.open({ baudRate: 115200 });

    _decoder = new TextDecoderStream();
    _serialPort.readable.pipeTo(_decoder.writable).catch(()=>{});
    const readable = _decoder.readable;
    _serialReader = readable.getReader();

    (async () => {
      let buf = '';
      for (;;) {
        const { value, done } = await _serialReader.read();
        if (done) break;
        buf += value;
        const lines = buf.split(/\r?\n/);
        buf = lines.pop() || '';

        for (let rawLn of lines) {
          const ln = rawLn.trim();
          if (!ln) continue;

          // === 新增：如果是按钮发来的 START，就当成按下了 's' ===
          if (ln === 'START') {
            console.log('[HW] START signal from button');
            if (typeof keyPressed === 'function') {
              // 伪造一次键盘事件：key = 's'
              key = 's';
              keyPressed();
            }
            continue;   // 这一行不再往下当成 FSR 数据解析
          }

          // 下面保持你原来的 FSR 解析逻辑
          // 匹配 A:0.123, B:0.456
          const m = ln.match(/A:\s*([\d.]+).*B:\s*([\d.]+)/i);
          if (m) {
            const rawA = parseFloat(m[1]);
            const rawB = parseFloat(m[2]);

            if (!isNaN(rawA) && !isNaN(rawB)) {
              let effA = 1 - rawA;
              let effB = 1 - rawB;
              effA = constrain(effA, 0, 1);
              effB = constrain(effB, 0, 1);

              flexA = 0.9 * flexA + 0.1 * effA;
              flexB = 0.9 * flexB + 0.1 * effB;

              window.flexA = flexA;
              window.flexB = flexB;

              if (!window.__flexLogTS || Date.now() - window.__flexLogTS > 150) {
                console.log(`[FSR] effA=${flexA.toFixed(2)} effB=${flexB.toFixed(2)}`);
                window.__flexLogTS = Date.now();
              }
            }
          }
        }
      }
    })();


    console.log('✅ Serial connected');
  } catch (err) {
    console.error('Serial error:', err);
    alert('Failed to open serial port. Close Arduino Serial Monitor and retry.');
    await disconnectFlexSerial();
  }
}

// --- 创建 Connect / Disconnect 按钮 ---
function addSerialButtons() {
  if ('serial' in navigator) {
    const btnC = createButton('Connect FSR');
    btnC.position(12, 12);
    btnC.mousePressed(connectFlexSerial);
    const btnD = createButton('Disconnect');
    btnD.position(120, 12);
    btnD.mousePressed(disconnectFlexSerial);
  }
}


// 可选：做一个“Disconnect”按钮
function addSerialButtons() {
  if ('serial' in navigator) {
    const btnC = createButton('Connect Flex'); btnC.position(12, 12); btnC.mousePressed(connectFlexSerial);
    const btnD = createButton('Disconnect');   btnD.position(120, 12); btnD.mousePressed(disconnectFlexSerial);
  }
}

// ===== Warm Minimal UI Theme =====
// Colors
const COLOR_BG        = [28, 27, 27];           // #1c1b1b, main background
const COLOR_HUD       = [0, 0, 0, 180];         // bottom HUD semi-transparent black
// 3-tier text color system (ghostwhite variations)
const COLOR_TEXT_TIER1 = [248, 248, 255, 255];  // Tier 1: titles (FAIL, CLEAR, timer)
const COLOR_TEXT_TIER2 = [248, 248, 255, 200];  // Tier 2: important info (HOLD %, TARGET %, NEED ≥)
const COLOR_TEXT_TIER3 = [230, 230, 240, 130];  // Tier 3: HUD, quest info, hints
const COLOR_LINE_SOFT  = [255, 255, 255, 45];    // soft thin lines
const COLOR_FILL_SOFT  = [255, 255, 255, 20];    // soft translucent fills
const COLOR_BALL       = [246, 215, 176];        // #f6d7b0, warm accent

// Typography scale
const TEXT_LG = 32;  // Large titles (ALL QUESTS CLEARED, etc.)
const TEXT_MD = 16;  // Medium text (stats, primary labels)
const TEXT_SM = 12;  // Small text (HUD, hints, secondary info)

// Layout constants
const HUD_H = 42;               // 底部 HUD 高度
const HUD_PAD = 12;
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
window.goalHoldFrames = 300

//scoring
window.scoreA = 0;
window.scoreB = 0;
window.currentAttacker = 'A'; // 默认 A 先手
window.roundInSet = 0;      // 当前这组的第几局（1~10）
window.lastSetWinner = null; // 上一组谁赢（'P1' / 'P2' / 'Tie'）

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

let uiFontTitle;  // Space Grotesk for large titles
let uiFontBody;   // IBM Plex Mono for HUD, small text

function preload() {
  uiFontTitle = loadFont('fonts/SpaceGrotesk.ttf');
  uiFontBody = loadFont('fonts/IBMPlexMono-Regular.ttf');
}


function setup() {

  createCanvas((displaySize*pixelSize), pixelSize * 10);     // dynamically sets canvas size
  // Default font is set per text element (titles use uiFontTitle, HUD uses uiFontBody)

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
  ball.baseR = min(width, height) * 0.21;  // Reduced from 0.28 to provide more vertical space

    // --- 新增：串口连接按钮（Web Serial 需要用户手势） ---
  if ('serial' in navigator) {
    const btn = createButton('Connect Flex');
    btn.position(12, 12);
    btn.mousePressed(connectFlexSerial);
  }


}

function drawHUD() {
  // HUD background bar
  push();
  noStroke();
  fill(...COLOR_HUD);
  rect(0, height - HUD_H, width, HUD_H);
  pop();

  // Layout positions
  const leftX = HUD_PAD;
  const midX  = width / 2;
  const rightX= width - HUD_PAD;

  // Calculate countdown
  let remainFrames = 0;
  if (window.controller && controller.gameState === 'COUNTDOWN') {
    remainFrames = controller.countdownFrames | 0;
  } else if (typeof window.__countdownRemaining === 'number') {
    remainFrames = window.__countdownRemaining | 0;
  }
  const remainSecs = (remainFrames / 60).toFixed(1);

  // Left side: Controls / hints and player mappings
  if (window.controller && (controller.gameState === 'PLAY' || controller.gameState === 'COUNTDOWN')) {
    push();
    textFont(uiFontBody);
    
    // Player control hints (persistent, low-contrast) - Tier 3
    fill(230, 230, 240, 130);  // Tier 3: hints
    textAlign(LEFT, CENTER);
    textSize(10);
    text('P1 · WIDTH', leftX, height - HUD_H/2 - 10);
    text('P2 · HEIGHT', leftX, height - HUD_H/2 + 2);
    
    // Controls hint (only in PLAY state) - Tier 3
    if (controller.gameState === 'PLAY') {
      fill(230, 230, 240, 130);  // Tier 3: hints
      textSize(TEXT_SM);
      text('KEYS: A / D, ← / → | S OR SPACE TO START | R TO RESTART', 
           leftX, height - HUD_H/2 + 16);
    }
    pop();
  }

  // FSR force display (if available) - Tier 3
  const effA = (typeof window.flexA === 'number') ? window.flexA : NaN;
  const effB = (typeof window.flexB === 'number') ? window.flexB : NaN;
  if (!Number.isNaN(effA) || !Number.isNaN(effB)) {
    const p1 = Number.isNaN(effA) ? '--' : (effA * 100).toFixed(0);
    const p2 = Number.isNaN(effB) ? '--' : (effB * 100).toFixed(0);

    push();
    textFont(uiFontBody);
    fill(230, 230, 240, 130);  // Tier 3: HUD info
    textAlign(LEFT, CENTER);
    textSize(TEXT_SM);
    text(`P1 FORCE: ${p1}%    P2 FORCE: ${p2}%`,
         leftX, height - HUD_H/2 - 16);
    pop();
  }

  // Center: Countdown text (only if not in COUNTDOWN state - floating panel handles that)
  // This section can stay empty or show minimal info

  // Right side: Goal info (turn info removed for cleaner HUD)
  const g  = (typeof window.goalAspect === 'number') ? window.goalAspect : 1.5;
  const o  = window.goalOrient || 'H';
  
  // Optional: Show quest progress if available (e.g., QUEST 2/3)
  const currentLevel = (controller && typeof controller.currentLevel === 'number') ? controller.currentLevel : null;
  const levelCount = (controller && typeof controller.levelCount === 'number') ? controller.levelCount : null;
  
  push();
  textFont(uiFontBody);
  
  // Show quest progress if we have level info, otherwise just goal - Tier 3
  if (currentLevel !== null && levelCount !== null && currentLevel < levelCount) {
    fill(230, 230, 240, 130);  // Tier 3: HUD info
    textAlign(RIGHT, CENTER);
    textSize(TEXT_SM);
    text(`QUEST ${currentLevel + 1}/${levelCount}`, rightX, height - HUD_H/2 - 8);
  }
  
  fill(230, 230, 240, 130);  // Tier 3: HUD info
  textSize(TEXT_SM);
  text(`GOAL ${g.toFixed(2)} | ORIENT ${o}`, rightX, height - HUD_H/2 + 8);
  pop();
}

// Floating countdown bubble – fixed top-center, no dynamic repositioning
function drawCountdownBubble() {
  // Only show during active countdown
  const inCountdown =
    (window.controller && controller.gameState === 'COUNTDOWN') ||
    ((typeof window.__countdownRemaining === 'number') && window.__countdownRemaining > 0);

  if (!inCountdown) return;

  // Remaining time
  const remainFrames =
    (controller && Number.isFinite(controller.countdownFrames) ? controller.countdownFrames : 0) ||
    (typeof window.__countdownRemaining === 'number' ? window.__countdownRemaining : 0);

  const remain = Math.max(0, remainFrames);
  const remainSecs = (remain / 60).toFixed(1);

  // Hold % vs target %
  const inGoalFrames =
    (controller && typeof controller.inGoalFrames === 'number')
      ? controller.inGoalFrames
      : 0;

  const totalCountdownFrames =
    (controller && typeof controller.totalCountdownFrames === 'number')
      ? controller.totalCountdownFrames
      : (window.goalHoldFrames || 180);

  const currentHoldPercent =
    totalCountdownFrames > 0
      ? Math.round((inGoalFrames / totalCountdownFrames) * 100)
      : 0;

  const targetHoldPercent =
    Math.round((window.__lastHoldTarget || 0.5) * 100);

  // ==== 固定位置的 panel ====
  const bubbleW = 170;   // 比之前稍微窄一点
  const bubbleH = 60;    // 比之前矮一点
  const bubbleX = width / 2 - bubbleW / 2;
  const bubbleY = 18;    // 固定在上方，整体抬高 HUD

  push();
  noStroke();
  fill(0, 0, 0, 190);        // 稍微更实一点的黑
  rect(bubbleX, bubbleY, bubbleW, bubbleH, 8, 8, 8, 8);

  const centerX = bubbleX + bubbleW / 2;
  const topY = bubbleY + 10;

  // Time – Tier 1
  textFont(uiFontTitle);
  fill(248, 248, 255, 255);
  textAlign(CENTER, TOP);
  textSize(26);
  text(`${remainSecs}s`, centerX, topY);

  // HOLD / TARGET – Tier 2
  textFont(uiFontBody);
  fill(248, 248, 255, 200);
  textSize(11);
  text(`HOLD ${currentHoldPercent}% / TARGET ${targetHoldPercent}%`,
       centerX, topY + 30);
  pop();
}

// Right panel - hidden during countdown (kept for potential debugging)
function drawRightPanel() {
  // Hide during countdown - floating bubble handles it
  const inCountdown =
    (window.controller && controller.gameState === 'COUNTDOWN') ||
    ((typeof window.__countdownRemaining === 'number') && window.__countdownRemaining > 0);

  if (inCountdown) return;  // Don't show right panel during countdown

  // Could show other info here if needed, but currently inactive
}
function draw() {
  background(...COLOR_BG);
  
  // Subtle edge lines for 1D framing
  push();
  stroke(...COLOR_LINE_SOFT);
  strokeWeight(1);
  line(10, 0, 10, height);
  line(width - 10, 0, width - 10, height);
  pop();
  
  controller.update();
  display.show();

  // Hide old P1/P2 score display - no longer used in 3-level system
  if (false) {
    if (!controller ||
        (controller.gameState !== "CLEAR" &&
         controller.gameState !== "FAIL" &&
         controller.gameState !== "MATCH_RESULT" &&
         controller.gameState !== "PLAY")) {
      drawSideScores();
    }
  }

  drawCountdownBubble();  // Floating bubble above ball
  drawRightPanel();       // Right panel (hidden during countdown)
  drawHUD();
}