// Utility: 是否按键（兼容大小写）
function _isKey(code) { return keyIsDown(code); }

class Controller {
  constructor() {
    this.display = display;
    this.ball = ball;
    this.gameState = "PLAY";
    this.goalFrames = 0;
    this.countdownFrames = 0;

  }

  update() {
    switch (this.gameState) {
      case "PLAY":
        // 兜底：若按住 S 或 空格，也可以开始挑战（与 keyPressed 二选一都行）
        if (!_isKey) {} // 仅为提示：你已经有 _isKey
        const wantStart = keyIsDown(83) || keyIsDown(32); // S 或 Space
        if (wantStart && this.gameState === 'PLAY' && !this.countdownFrames) {
          window.goalOrient = (Math.random() < 0.5) ? 'H' : 'V';
          window.__startCountdown = true;
        }

        // 逐帧施力（持续按键：A/D 控制 A；←/→ 控制 B）
        // A
        if (_isKey(65)) {
          ball.fA -= ball.step;
        }
        // D
        if (_isKey(68)) {
          ball.fA += ball.step;
        }
        // ←
        if (_isKey(37)) {
          ball.fB -= ball.step;
        }
        // →
        if (_isKey(39)) {
          ball.fB += ball.step;
        }

        ball.fA *= ball.damping;
        ball.fB *= ball.damping;

        const diff = ball.fA - ball.fB;
        const s = Math.tanh(diff * 0.06) * ball.k; // [-k, +k]

        // s -> change in xy direction
        let scaleX = 1 + s
        let scaleY = 1 - s

        // 夹紧到给定长宽比范围
        scaleX = constrain(scaleX, ball.minAspect, ball.maxAspect);
        scaleY = constrain(scaleY, ball.minAspect, ball.maxAspect);

        this.currentScale = { x: scaleX, y: scaleY };
        display._currentScale = this.currentScale;

        // === 挑战开始触发（由键盘 S/空格设置 window.__startCountdown） ===
if (window.__startCountdown) {
  window.__startCountdown = false;                // 吃掉一次触发
  this.countdownFrames = (window.goalHoldFrames || 180); // 3s=180帧@60fps
  this.gameState = "COUNTDOWN";
  // UI 状态（给 display.js 画倒计时）
  window.__questClear = false;
  window.__questFail  = false;
  window.__countdownRemaining = this.countdownFrames;
}

this.currentScale = { x: scaleX, y: scaleY };
display._currentScale = this.currentScale;

// === 双通道 FSR 输入映射（直立=1.0 为零力）===
// A 通道控制横向（x）→ 施力到 ball.fA
// B 通道控制纵向（y）→ 施力到 ball.fB

const effA = (typeof window !== 'undefined' && typeof window.flexA === 'number') ? window.flexA : 1.0;
const effB = (typeof window !== 'undefined' && typeof window.flexB === 'number') ? window.flexB : 1.0;

// 把“1.0=直 / 0=大弯”映射成 0~1 的弯曲强度；去死区后做增益
function effortToForce(eff, GAIN = 5.0, DZ = 0.03) {
  let bend = Math.max(0, 1.0 - eff);       // 直→0，弯→大
  if (bend <= DZ) return 0;
  bend = (bend - DZ) / (1 - DZ);            // 去死区重映射
  return bend * GAIN;                        // 单向正力
}

ball.fA += effortToForce(effA) * ball.step; // A 控 x
ball.fB += effortToForce(effB) * ball.step; // B 控 y

// 调试（可注释）
console.debug('[FSR]',
  'A=', (effA??1).toFixed(2),
  'B=', (effB??1).toFixed(2),
  'fA=', ball.fA.toFixed(3),
  'fB=', ball.fB.toFixed(3)
);



        break;

        case "COUNTDOWN": {
  // === 与 PLAY 相同的输入 ===
  // A / D 作用在 fA
  if (_isKey(65)) { ball.fA -= ball.step; } // A
  if (_isKey(68)) { ball.fA += ball.step; } // D
  // ← / → 作用在 fB
  if (_isKey(37)) { ball.fB -= ball.step; } // ←
  if (_isKey(39)) { ball.fB += ball.step; } // →

// === 双通道 FSR 输入映射（直立=1.0 为零力）===
const effA = (typeof window !== 'undefined' && typeof window.flexA === 'number') ? window.flexA : 1.0;
const effB = (typeof window !== 'undefined' && typeof window.flexB === 'number') ? window.flexB : 1.0;

function effortToForce(eff, GAIN = 5.0, DZ = 0.03) {
  let bend = Math.max(0, 1.0 - eff);
  if (bend <= DZ) return 0;
  bend = (bend - DZ) / (1 - DZ);
  return bend * GAIN;
}

ball.fA += effortToForce(effA) * ball.step; // A 控 x
ball.fB += effortToForce(effB) * ball.step; // B 控 y


  // 阻尼（可以略高一点让画面稳点，也可以用和 PLAY 一样的 0.90）
  ball.fA *= ball.damping;
  ball.fB *= ball.damping;

  // === 把力转成形状（与 PLAY 相同）===
  const diff = ball.fA - ball.fB;
  const s = Math.tanh(diff * 0.06) * ball.k; // 你的曲线参数保持一致
  let scaleX = 1 + s;
  let scaleY = 1 - s;
  scaleX = constrain(scaleX, ball.minAspect, ball.maxAspect);
  scaleY = constrain(scaleY, ball.minAspect, ball.maxAspect);
  this.currentScale = { x: scaleX, y: scaleY };
  display._currentScale = this.currentScale;

  // === 倒计时 ===
  this.countdownFrames = Math.max(0, this.countdownFrames - 1);
  window.__countdownRemaining = this.countdownFrames;

  // === 到点仅判一次 ===
  if (this.countdownFrames === 0) {
    const g   = (typeof window !== 'undefined' && window.goalAspect)    ? window.goalAspect    : 1.5;
    const tol = (typeof window !== 'undefined' && window.goalTolerance) ? window.goalTolerance : 0.08;
    const orient = (typeof window !== 'undefined' && window.goalOrient) ? window.goalOrient    : 'H';

    const targetX = (orient === 'H') ? g       : (2 - g);
    const targetY = (orient === 'H') ? (2 - g) : g;

    const ok = (Math.abs(scaleX - targetX) <= tol) && (Math.abs(scaleY - targetY) <= tol);
    if (ok) {
      this.gameState = "CLEAR";
      window.__questClear = true;
    } else {
      this.gameState = "FAIL";
      window.__questFail = true;
    }
  }
  break;
}


case "FAIL": {
  // 失败后缓慢回正，等待 R 重开
  this.ball.fA *= 0.85;
  this.ball.fB *= 0.85;
  break;
}


      default:
        break;
        case "CLEAR":
  // 快速衰减，让形变稳定停留
  ball.fA *= 0.8;
  ball.fB *= 0.8;
  // 不更新 currentScale（维持通关时的形状）
  break;

    }
  }
}

function keyPressed() {
  // 开始 3 秒挑战：S / Space
  if (key === 's' || key === 'S' || keyCode === 32) {
    if (controller.gameState === 'PLAY') {
      // 选择一个方向（压扁或拉长）；你也可以把这行放到 R 重启时随机
      window.goalOrient = (Math.random() < 0.5) ? 'H' : 'V';
      window.__startCountdown = true;
    }
  }

  // 已有的 R 键逻辑 —— 保留，并在重启时重置状态
  if (key === 'R' || key === 'r') {
    // （可选）重开时也换一个方向
    window.goalOrient = (Math.random() < 0.5) ? 'H' : 'V';

    // 清 UI 状态
    window.__questClear = false;
    window.__questFail  = false;
    window.__inGoal = false;
    window.__goalFrames = 0;
    window.__countdownRemaining = 0;
    controller.countdownFrames = 0;

    controller.gameState = 'PLAY';
    controller.goalFrames = 0;

    ball.fA = 0;
    ball.fB = 0;
    display._currentScale = { x: 1, y: 1 };

    // 可选：随机一个新的目标长宽比（保留你原来的 setRandomGoal() 也行）
    if (typeof setRandomGoal === 'function') setRandomGoal();

    console.log('Restart. New goalAspect =', window.goalAspect, ' orient=', window.goalOrient);
  }
}
