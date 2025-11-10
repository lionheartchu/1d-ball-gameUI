/* /////////////////////////////////////

  DESIGN 6397: Design for Physical Interaction
  February 9, 2024
  Marcelo Coelho

*/ /////////////////////////////////////
// --- Flex via Web Serial ---
let flexEffort = 0;   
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
    
            flexEffort = 0.9 * flexEffort + 0.1 * x;
            window.flexEffort = flexEffort;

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

// 在 setup() 末尾调用一次
// addSerialButtons();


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
window.goalHoldFrames = 120

// 状态给 UI 用
window.__inGoal = false;        // 当前是否在框内
window.__goalFrames = 0;        // 已经累计的停留帧
window.__questClear = false;    // 通关遮罩开关
window.goalAspect = 1.5
let restartBtn = null;


// 随机生成可用的 goalAspect（确保横/纵目标都在允许的长宽比区间内）
function setRandomGoal() {
  const a = ball.minAspect, b = ball.maxAspect; // 例如 0.30 ~ 1.85 见你的定义 :contentReference[oaicite:0]{index=0}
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

function draw() {

  // start with a blank screen
  background(0, 0, 0);    

  // Runs state machine at determined framerate
  controller.update();

  // After we've updated our states, we show the current one 
  display.show();


}


