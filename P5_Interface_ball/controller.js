// Utility: 是否按键（兼容大小写）
function _isKey(code) { return keyIsDown(code); }

class Controller {
  constructor() {
    this.display = display;
    this.ball = ball;
    this.gameState = "HOW_TO_PLAY";  // Start with how-to-play overlay
    this.goalFrames = 0;
    this.countdownFrames = 0;
    this.resultFrames = 0;

    // ==== 目标框 morph 用的状态 ====
    this.morphT = 0;                 // 时间累积（秒感）
    this.shapeSeed  = random(1000);  // noise 种子，让每次开局曲线不一样
    this.jitterSeed = random(1000);
    this.flipSeed   = random(1000);
    this.prevFlipNoise = undefined;

    // ==== 计在框里时间 ====
    this.inGoalFrames = 0;        // 本轮有多少帧在框里
    this.totalCountdownFrames = 0; // 本轮倒计时总帧数（方便算占比）

    // ==== 3-level quest system ====
    this.currentLevel = 0;         // 0, 1, 2 for Level 1-3
    this.levelCount = 3;
    this.levelHoldFracs = [];      // store frac per cleared level
    this.levelTargets = [0.4, 0.55, 0.7]; // required frac for levels 1,2,3
    this.levelMsgFrames = 0;       // frames remaining for level transition message
    this.totalGameStartTime = null; // start time for first level
    this.totalGameEndTime = null;   // end time when all levels cleared

  }

  update() {
    switch (this.gameState) {
      case "PLAY": {
        // 兜底：若按住 S 或 空格，也可以开始挑战
        const wantStart = keyIsDown(83) || keyIsDown(32); // S 或 Space
        if (wantStart && !this.countdownFrames) {
          window.goalOrient = (Math.random() < 0.5) ? 'H' : 'V';
          window.__startCountdown = true;
        }

        // === 1) 键盘施力：A/D → fA,  ←/→ → fB ===
        if (_isKey(65)) ball.fA -= ball.step; // A
        if (_isKey(68)) ball.fA += ball.step; // D
        if (_isKey(37)) ball.fB -= ball.step; // ←
        if (_isKey(39)) ball.fB += ball.step; // →

        // === 2) FSR 施力：flexA / flexB 直接加到 fA / fB 上 ===
        const INVERT_A = false; // 若你发现 A 压下去值变小，改成 true
        const INVERT_B = false;

        let effA = (typeof window.flexA === "number") ? window.flexA : 0;
        let effB = (typeof window.flexB === "number") ? window.flexB : 0;
        effA = constrain(effA, 0, 1);
        effB = constrain(effB, 0, 1);
        if (INVERT_A) effA = 1 - effA;
        if (INVERT_B) effB = 1 - effB;

        function effortToForce(eff, GAIN = 5.0, DZ = 0.05) {
          // eff: 0~1, 越大用力越大；去掉小抖动
          let x = Math.max(0, eff - DZ);
          x = x / (1 - DZ);
          return x * GAIN;
        }

        ball.fA += effortToForce(effA) * ball.step;
        ball.fB += effortToForce(effB) * ball.step;

        // === 3) 阻尼（保留惯性）===
        ball.fA *= ball.damping;
        ball.fB *= ball.damping;

        // === 4) 差值 → 形变（对抗制：谁大偏哪边，差越大越极端）===
        const diff  = ball.fA - ball.fB;              // >0: A 强 → 横扁；<0: B 强 → 竖长
        const alpha = 0.06;
        const s     = Math.tanh(diff * alpha) * ball.k;  // [-k, +k]

        let scaleX = 1 + s;
        let scaleY = 1 - s;

        scaleX = constrain(scaleX, ball.minAspect, ball.maxAspect);
        scaleY = constrain(scaleY, ball.minAspect, ball.maxAspect);

        this.currentScale = { x: scaleX, y: scaleY };
        display._currentScale = this.currentScale;

        this.updateMorphingGoal(1.0 / 60.0);


        // === 挑战开始触发（由键盘 S/空格设置 window.__startCountdown） ===
        if (window.__startCountdown) {
          window.__startCountdown = false;

          // Record start time for first level
          if (this.currentLevel === 0 && this.totalGameStartTime === null) {
            this.totalGameStartTime = millis();
          }

          // Go to LEVEL_TRANSITION (quest intro), then auto-start COUNTDOWN
          this.gameState = "LEVEL_TRANSITION";
          this.levelMsgFrames = 120; // ~2 seconds at 60 FPS for quest intro
          window.__questClear = false;
          window.__questFail  = false;
        }


        // 调试输出
        console.debug('[PLAY FSR]',
          'A=', effA.toFixed(2),
          'B=', effB.toFixed(2),
          'fA=', ball.fA.toFixed(3),
          'fB=', ball.fB.toFixed(3),
          's=', s.toFixed(3)
        );
        break;
      }

      case "COUNTDOWN": {
        // === 1) 键盘施力（和 PLAY 一样）===
        if (_isKey(65)) ball.fA -= ball.step; // A
        if (_isKey(68)) ball.fA += ball.step; // D
        if (_isKey(37)) ball.fB -= ball.step; // ←
        if (_isKey(39)) ball.fB += ball.step; // →

        // === 2) FSR 施力 ===
        const INVERT_A = false;
        const INVERT_B = false;

        let effA = (typeof window.flexA === "number") ? window.flexA : 0;
        let effB = (typeof window.flexB === "number") ? window.flexB : 0;
        effA = constrain(effA, 0, 1);
        effB = constrain(effB, 0, 1);
        if (INVERT_A) effA = 1 - effA;
        if (INVERT_B) effB = 1 - effB;

        function effortToForce(eff, GAIN = 5.0, DZ = 0.05) {
          let x = Math.max(0, eff - DZ);
          x = x / (1 - DZ);
          return x * GAIN;
        }

        ball.fA += effortToForce(effA) * ball.step;
        ball.fB += effortToForce(effB) * ball.step;

        // === 3) 阻尼 ===
        ball.fA *= ball.damping;
        ball.fB *= ball.damping;

        // === 4) 差值 → 形变（和 PLAY 一样）===
        const diff  = ball.fA - ball.fB;
        const alpha = 0.06;
        const s     = Math.tanh(diff * alpha) * ball.k;

        let scaleX = 1 + s;
        let scaleY = 1 - s;
        scaleX = constrain(scaleX, ball.minAspect, ball.maxAspect);
        scaleY = constrain(scaleY, ball.minAspect, ball.maxAspect);

        this.currentScale = { x: scaleX, y: scaleY };
        display._currentScale = this.currentScale;

        // 在挑战阶段也持续 morph，这样玩家是在追一个“活的洞”
        this.updateMorphingGoal(1.0 / 60.0);

        // === 先计算这一帧是不是在洞里 ===
        const g   = window.goalAspect    ?? 1.5;
        const tol = window.goalTolerance ?? 0.08;
        const orient = window.goalOrient ?? 'H';

        const targetX = (orient === 'H') ? g       : (2 - g);
        const targetY = (orient === 'H') ? (2 - g) : g;

        const ok = (Math.abs(scaleX - targetX) <= tol) &&
                   (Math.abs(scaleY - targetY) <= tol);

        // 如果这一帧在框里，就累计
        if (ok) {
          this.inGoalFrames++;
        }

        // 把当前状态抛给 UI 用（比如以后你想画个“已保持 X%”）
        window.__inGoal       = ok;
        window.__goalFrames   = this.inGoalFrames;

        // === 倒计时 ===
        this.countdownFrames = Math.max(0, this.countdownFrames - 1);
        window.__countdownRemaining = this.countdownFrames;

        // === 到点判定（用整轮在框里时间占比） ===
        if (this.countdownFrames === 0) {
          const total = this.totalCountdownFrames || window.goalHoldFrames || 180;
          const frac  = total > 0 ? (this.inGoalFrames / total) : 0;  // 0~1

          // Use level-based difficulty target
          const requireFrac = this.levelTargets[this.currentLevel] || 0.5;

          // 把这轮的表现塞到全局，方便 HUD 或 debug 用
          window.__lastHoldFrac   = frac;
          window.__lastHoldTarget = requireFrac;

          if (frac >= requireFrac) {
            // ✅ 这一轮整体完成度够高：判定为 CLEAR
            this.gameState = "CLEAR";
            window.__questClear = true;
            window.__questFail  = false;

            // Store per-level result
            this.levelHoldFracs[this.currentLevel] = frac;

            // —— 原来的加分逻辑（基于最后一帧）先保留但不用 —— 
            /*
            const atk = window.currentAttacker || 'A';
            if (atk === 'A') {
              window.scoreA = (window.scoreA || 0) + 1;
            } else {
              window.scoreB = (window.scoreB || 0) + 1;
            }
            */
          } else {
            // ❌ 在框里时间不够：FAIL
            this.gameState = "FAIL";
            window.__questClear = false;
            window.__questFail  = true;
          }

          // 这一轮结算画面停 2 秒
          this.resultFrames = 120;
        }
        break;

      }

      case "HOW_TO_PLAY": {
        // Wait for player to press S or button to start
        // This state is handled by keyPressed() to transition to LEVEL_TRANSITION
        // No automatic updates needed here
        break;
      }

      case "LEVEL_TRANSITION": {
        // Show quest intro message, then auto-start COUNTDOWN
        this.levelMsgFrames = Math.max(0, this.levelMsgFrames - 1);

        if (this.levelMsgFrames === 0) {
          // Initialize COUNTDOWN
          this.countdownFrames       = (window.goalHoldFrames || 180);
          this.totalCountdownFrames  = this.countdownFrames;
          this.inGoalFrames          = 0;
          this.gameState = "COUNTDOWN";
          window.__countdownRemaining = this.countdownFrames;
        }
        break;
      }

      case "FINAL_SUMMARY": {
        // Final summary screen - wait for R to reset
        break;
      }

      case "MATCH_RESULT": {
        // 只给 UI 一个倒计时数字用来显示，但不自动切状态
        this.resultFrames = Math.max(0, this.resultFrames - 1);
        window.__setCountdown = this.resultFrames;
        // 等待玩家按 R（或实体 Button）来重新开始整组
        break;
      }

      case "CLEAR":
      case "FAIL": {
        // 结果界面：只倒计时，不再更新形状
        this.resultFrames = Math.max(0, this.resultFrames - 1);

        if (this.resultFrames === 0) {
          if (this.gameState === "CLEAR") {
            // === Level cleared ===
            this.currentLevel++;

            // Check if all levels cleared
            if (this.currentLevel >= this.levelCount) {
              // Record end time
              this.totalGameEndTime = millis();
              this.gameState = "FINAL_SUMMARY";
              window.__questClear = false;
              window.__questFail  = false;
              return;
            }

            // More levels to go - transition to next level
            // Reset ball state
            ball.fA = 0;
            ball.fB = 0;
            this.currentScale = { x: 1, y: 1 };
            display._currentScale = this.currentScale;

            // Random new target
            if (typeof setRandomGoal === 'function') setRandomGoal();
            window.goalOrient = (Math.random() < 0.5) ? 'H' : 'V';

            // Go to LEVEL_TRANSITION for next level
            this.gameState = "LEVEL_TRANSITION";
            this.levelMsgFrames = 120; // ~2 seconds for quest intro
            window.__questClear = false;
            window.__questFail  = false;
          } else if (this.gameState === "FAIL") {
            // === Level failed - auto restart same level COUNTDOWN ===
            // Reset ball state
            ball.fA = 0;
            ball.fB = 0;
            this.currentScale = { x: 1, y: 1 };
            display._currentScale = this.currentScale;

            // Reset per-trial timers/counters for this level
            this.countdownFrames       = (window.goalHoldFrames || 180);
            this.totalCountdownFrames  = this.countdownFrames;
            this.inGoalFrames          = 0;

            // Go directly to COUNTDOWN (same level, same goal requirement)
            this.gameState = "COUNTDOWN";
            window.__countdownRemaining = this.countdownFrames;
            window.__questClear = false;
            window.__questFail  = false;
          }
        }

        break;
      }

    }
  }

    // === 根据时间更新 goalAspect / goalOrient，让洞一直 morph ===
  updateMorphingGoal(dt) {
    const a = ball.minAspect;
    // Constrain max aspect to prevent extreme tall gates that overlap with UI
    const b = Math.min(ball.maxAspect, 1.65);  // Reduced from 1.8 to prevent overlap

    // 时间往前走
    this.morphT += dt;

    // ---- 形状：用 noise + 非线性 + jitter，避免老蹲在中间 ----
    let n = noise(this.morphT * 0.7 + this.shapeSeed); // 0~1

    // 把 0.5 中间的“舒适区”压下去，偏向两端一点
    if (n < 0.5) {
      n = 0.5 * pow(n * 2.0, 1.7);               // 左半边往 0 拉
    } else {
      n = 1.0 - 0.5 * pow((1.0 - n) * 2.0, 1.7); // 右半边往 1 拉
    }

    // 再叠一个高频小噪声，防止“顿在一小块”
    const jitter = (noise(this.morphT * 3.0 + this.jitterSeed) - 0.5) * 0.18; // ±0.09
    n = constrain(n + jitter, 0.02, 0.98);  // 不让它贴死在 0/1

    const g = a + (b - a) * n;
    window.goalAspect = g;

    // ---- 横 / 竖翻转：用 noise 触发，不按固定拍子 ----
    const nf = noise(this.morphT * 0.35 + this.flipSeed);
    if (this.prevFlipNoise === undefined) {
      this.prevFlipNoise = nf;
    }

    // 从 <0.45 跳到 >0.55 视作“触发一次翻转”
    if (this.prevFlipNoise < 0.45 && nf > 0.55) {
      const cur = window.goalOrient || 'H';
      window.goalOrient = (cur === 'H') ? 'V' : 'H';
    }
    this.prevFlipNoise = nf;
  }

}

function keyPressed() {
  // Handle S / Space key
  if (key === 's' || key === 'S' || keyCode === 32) {
    // If in HOW_TO_PLAY state, transition to quest intro
    if (controller.gameState === 'HOW_TO_PLAY') {
      // Set up first quest
      if (!window.currentAttacker || window.currentAttacker === 'B') {
        window.currentAttacker = 'A';
      } else {
        window.currentAttacker = 'B';
      }

      // Random goal
      if (typeof setRandomGoal === 'function') setRandomGoal();
      window.goalOrient = (Math.random() < 0.5) ? 'H' : 'V';

      // Go to quest intro (LEVEL_TRANSITION)
      controller.gameState = "LEVEL_TRANSITION";
      controller.levelMsgFrames = 120; // ~2 seconds
      controller.currentLevel = 0; // Reset to first level
      controller.levelHoldFracs = [];
      controller.totalGameStartTime = null;
      controller.totalGameEndTime = null;

      console.log('Starting game: goalAspect=', window.goalAspect, ' orient=', window.goalOrient);
    }
    // If in PLAY state, start a quest
    else if (controller.gameState === 'PLAY') {
      // 轮流指定当前回合的"进洞方"
      if (!window.currentAttacker || window.currentAttacker === 'B') {
        window.currentAttacker = 'A';
      } else {
        window.currentAttacker = 'B';
      }

      // 随机一个目标洞（形状 + 方向）
      if (typeof setRandomGoal === 'function') setRandomGoal();
      window.goalOrient = (Math.random() < 0.5) ? 'H' : 'V';

      // 触发 quest intro（让 update() 里捕捉到）
      window.__startCountdown = true;

      console.log('New round: attacker =', window.currentAttacker,
                  ' goalAspect=', window.goalAspect,
                  ' orient=', window.goalOrient);
    }
  }

  // R：重置整组游戏（在 FINAL_SUMMARY 或任意时候都可以用）
  if (key === 'R' || key === 'r') {
    // 1) 清分数 & 回合 & 上一组赢家
    window.scoreA = 0;
    window.scoreB = 0;
    window.roundInSet = 0;
    window.lastSetWinner = null;

    // 2) 默认让 P1 先手（你也可以改成轮流）
    window.currentAttacker = 'A';

    // 3) 随机新目标（形状 + 方向）
    if (typeof setRandomGoal === 'function') setRandomGoal();
    window.goalOrient = (Math.random() < 0.5) ? 'H' : 'V';

    // 4) 清各种 UI / 状态 flag
    window.__questClear = false;
    window.__questFail  = false;
    window.__inGoal = false;
    window.__goalFrames = 0;
    window.__countdownRemaining = 0;
    window.__setCountdown = 0;

    controller.countdownFrames = 0;
    controller.resultFrames = 0;
    controller.goalFrames = 0;

    // 5) 重置 level system
    controller.currentLevel = 0;
    controller.levelHoldFracs = [];
    controller.totalGameStartTime = null;
    controller.totalGameEndTime = null;
    controller.levelMsgFrames = 0;

    // 6) 球回到圆形
    ball.fA = 0;
    ball.fB = 0;
    display._currentScale = { x: 1, y: 1 };

    // 回到「等待开始」状态
    controller.gameState = 'HOW_TO_PLAY';

    console.log('Restart whole set. New goalAspect =', window.goalAspect,
                ' orient=', window.goalOrient);
  }

}
const cloudyConfig = {
  baseShape: "ringCloud",
  material: "softWhite",

  mapping: {
    // input: normalized.cloudCover, normalized.airQuality...

    deformFactor:   { from: "cloudCover", min: 0.1, max: 0.8 },
    softness:       { from: "cloudCover", min: 0.4, max: 0.9 },
    trailLength:    { from: "cloudCover", min: 0.2, max: 0.7 },

    turbulence:     { from: "airQuality", min: 0.2, max: 0.7 },
    noiseScaleSmall:{ from: "airQuality", min: 0.8, max: 0.3 },

    spawnRate:      { from: "cloudCover", min: 0.3, max: 1.2 }
  }
}