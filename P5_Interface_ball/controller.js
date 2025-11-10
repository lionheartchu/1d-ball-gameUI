// Utility: 是否按键（兼容大小写）
function _isKey(code) { return keyIsDown(code); }

class Controller {
  constructor() {
    this.display = display;
    this.ball = ball;
    this.gameState = "PLAY";
    this.goalFrames = 0;
  }

  update() {
    switch (this.gameState) {
      case "PLAY":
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

        // 赋值后（保持原有两行）：
this.currentScale = { x: scaleX, y: scaleY };
display._currentScale = this.currentScale;

// === 目标框判定 + 帧计时通关 ===
const g  = (typeof window !== 'undefined' && window.goalAspect)    ? window.goalAspect    : 1.5;
const tol= (typeof window !== 'undefined' && window.goalTolerance)  ? window.goalTolerance : 0.06;
const need = (typeof window !== 'undefined' && window.goalHoldFrames)? window.goalHoldFrames: 180;

// 理论目标：横向达标时 (g, 2-g)，纵向达标时 (2-g, g)
const gx = g, gy = 2 - g;

// 是否命中“横向目标框”
const inH = (Math.abs(scaleX - gx) <= tol) && (Math.abs(scaleY - gy) <= tol);
// 是否命中“纵向目标框”
const inV = (Math.abs(scaleX - gy) <= tol) && (Math.abs(scaleY - gx) <= tol);

const inGoal = inH || inV;

// 帧计时
if (inGoal) this.goalFrames++; else this.goalFrames = 0;

// 给 UI（目标框高亮/倒计时显示）
if (typeof window !== 'undefined') {
  window.__inGoal = inGoal;
  window.__goalFrames = this.goalFrames;
}

if (this.goalFrames >= need) {
  this.gameState = 'CLEAR';
  if (typeof window !== 'undefined') window.__questClear = true;
  // 删掉按钮调用
  console.log('Quest Clear! Press R to restart.');
}

// === Flex 输入映射（直立=1.0 为零力）===
// 读取全局 flexEffort（0~1）
let eff = (typeof window !== 'undefined' && typeof window.flexEffort === 'number')
  ? window.flexEffort : 1.0;

// 以 1.0 为基线：弯曲 => eff 下降 => 施力增大（单向推）
// 若你想反向（弯了往左/减力），把 (1.0 - eff) 改回 eff 或在末尾加负号
let bend = Math.max(0, 1.0 - eff);     // 0（直）→ 1（大弯）

// deadzone
const DZ = 0.03;                        // 3% 死区，可调 0.02~0.06
if (bend <= DZ) bend = 0;
else bend = (bend - DZ) / (1 - DZ);     // 去死区后重新归一化

// 灵敏度（增益）。感觉慢就把 GAIN 提高；太躁就降一点
const GAIN = 5.0
let flexForce = bend * GAIN;            // 单向正力；想双向用 ((eff - 0.5)*2*GAIN)

// 叠加到 A 侧（你可以换成 fB 就是控制另一侧）
ball.fA += flexForce * ball.step;

// 调试（可注释）
console.debug('[Flex]', 'eff=', eff.toFixed(2), 'bend=', bend.toFixed(2),
              'force=', (flexForce*ball.step).toFixed(3), 'fA=', ball.fA.toFixed(3));



        break;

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

// // r for reset
// function keyPressed() {
//   if (key === 'r' || key === 'R') {
//     if (typeof window !== 'undefined') {
//       window.__questClear = false;
//       window.__inGoal = false;
//       window.__goalFrames = 0;
//     }
//     controller.gameState = 'PLAY';
//     controller.goalFrames = 0;
//     ball.fA = 0;
//     ball.fB = 0;
//     display._currentScale = { x: 1, y: 1 };
//     console.log('Game restarted');
//   }
// }

function keyPressed() {
  if (key === 'R' || key === 'r') {
    // 随机一个新的目标阈值
    if (typeof setRandomGoal === 'function') setRandomGoal();

    // 清状态并回到可玩
    if (typeof window !== 'undefined') {
      window.__questClear = false;
      window.__inGoal = false;
      window.__goalFrames = 0;
    }
    controller.gameState = 'PLAY';
    controller.goalFrames = 0;

    // 复位形变/合力
    ball.fA = 0;
    ball.fB = 0;
    display._currentScale = { x: 1, y: 1 };

    console.log('Restart. New goalAspect =', window.goalAspect);
  }
}

