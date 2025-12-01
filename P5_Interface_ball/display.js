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

    // Central band area
    const bandH = height * 0.8;
    const bandY = (height - bandH) / 2;
    noStroke();
    fill(30);
    rect(0, bandY, width, bandH);

    // ===== 3-Layer Gate / Target Hole =====
    const orient = (typeof window !== 'undefined' && window.goalOrient) ? window.goalOrient : 'H';
    const g      = (typeof window !== 'undefined' && window.goalAspect === +window.goalAspect) ? window.goalAspect : 1.5;
    const tol    = (typeof window !== 'undefined' && window.goalTolerance === +window.goalTolerance) ? window.goalTolerance : 0.08;

    // Target hole aspect ratio
    const targetX = (orient === 'H') ? g       : (2 - g);
    const targetY = (orient === 'H') ? (2 - g) : g;

    // Ellipse hole dimensions
    const rxHole = ball.baseR * targetX;
    const ryHole = ball.baseR * targetY;
    const holeDiameter = Math.max(rxHole * 2, ryHole * 2);

    // 3-layer gate design with highlight when ball is inside target
    const inGoal = (typeof window !== 'undefined' && window.__inGoal === true);
    
    push();
    
    // Layer 1: Outer shadow ring (black, alpha ~60, stroke weight 4, slightly larger)
    noFill();
    stroke(0, 0, 0, 60);
    strokeWeight(4);
    ellipse(ball.cx, ball.cy, rxHole * 2 + 6, ryHole * 2 + 6);
    
    // Layer 2: Outer ring - highlighted when ball is inside target
    noFill();
    if (inGoal) {
      // Warm accent color when ball is inside target
      stroke(246, 215, 176, 120);  // Warm accent, higher alpha
      strokeWeight(2.5);  // Thicker when highlighted
    } else {
      // Default: white, higher contrast
      stroke(255, 255, 255, 110);  // Higher alpha for better visibility
      strokeWeight(2);  // Thicker default stroke
    }
    ellipse(ball.cx, ball.cy, rxHole * 2, ryHole * 2);
    
    // Layer 3: Inner haze - brighter when ball is inside target
    noStroke();
    if (inGoal) {
      fill(246, 215, 176, 25);  // Warm accent glow, higher alpha when lit
    } else {
      fill(255, 255, 255, 12);  // Default subtle glow
    }
    ellipse(ball.cx, ball.cy, rxHole * 2 - 4, ryHole * 2 - 4);
    
    pop();

    // Ball (warm accent color) with breathing animation and halo when in goal
    const sx = this._currentScale?.x ?? 1;
    const sy = this._currentScale?.y ?? 1;
    const rx = ball.baseR * sx;
    const ry = ball.baseR * sy;

    // Breathing animation: subtle brightness/opacity pulse
    const breathingPhase = (frameCount * 0.02) % (Math.PI * 2);
    const breathingAmount = Math.sin(breathingPhase) * 0.08 + 1.0;  // 0.92 to 1.08
    const baseAlpha = 230;  // Reduced opacity for less solid feel
    const ballAlpha = Math.floor(baseAlpha * breathingAmount);
    const ballAlphaClamped = constrain(ballAlpha, 220, 235);

    // Halo when ball is inside target
    if (inGoal) {
      push();
      noStroke();
      // Outer halo (very faint)
      fill(246, 215, 176, 15);
      ellipse(ball.cx, ball.cy, rx * 2 + 12, ry * 2 + 12);
      // Inner halo (slightly more visible)
      fill(246, 215, 176, 25);
      ellipse(ball.cx, ball.cy, rx * 2 + 6, ry * 2 + 6);
      pop();
    }

    // Ball itself with reduced opacity
    noStroke();
    fill(246, 215, 176, ballAlphaClamped);  // Warm accent color with reduced opacity
    ellipse(ball.cx, ball.cy, rx * 2, ry * 2);

    pop();

    // Persistent player control hints near the ball (left/right)
    if (window.controller && (controller.gameState === 'PLAY' || controller.gameState === 'COUNTDOWN')) {
      push();
      textFont(window.uiFontBody || uiFontBody);  // IBM Plex Mono
      fill(230, 230, 240, 140);  // Tier 3: subtle hints, alpha ~140
      textAlign(CENTER, CENTER);
      textSize(11);
      // Left side: P1 · WIDTH
      text('P1 · HORIZONTAL', ball.cx - ball.baseR - 50, ball.cy);
      // Right side: P2 · HEIGHT
      text('P2 · VERTICAL', ball.cx + ball.baseR + 50, ball.cy);
      pop();
    }

// Note: Right panel countdown is now handled in sketch.js drawRightPanel()
// This duplicate code is removed to avoid conflicts

// === Clear Overlay ===
if (typeof window !== 'undefined' && window.__questClear) {
  const frac = window.__lastHoldFrac || 0;
  const percent = (frac * 100).toFixed(0);

  push();
  // Dark overlay - deeper black for better legibility
  noStroke();
  fill(0, 0, 0, 230);
  rect(0, 0, width, height);
  
  textFont(window.uiFontTitle || uiFontTitle);  // Space Grotesk for title
  textAlign(CENTER, CENTER);
  fill(248, 248, 255, 255);  // Tier 1: title
  textSize(32);
  text('CLEAR', width/2, height/2 - 16);
  
  textFont(window.uiFontBody || uiFontBody);  // IBM Plex Mono for stats
  fill(248, 248, 255, 200);  // Tier 2: important info (HOLD %)
  textSize(16);
  text(`HOLD INSIDE TARGET ${percent}%`, width/2, height/2 + 14);
  pop();
}

// === Fail Overlay ===
if (typeof window !== 'undefined' && window.__questFail) {
  const frac = window.__lastHoldFrac || 0;
  const target = window.__lastHoldTarget || 0.5;
  const percent = (frac * 100).toFixed(0);
  const targetPercent = (target * 100).toFixed(0);

  push();
  // Dark overlay - deeper black for better legibility
  noStroke();
  fill(0, 0, 0, 230);
  rect(0, 0, width, height);
  
  textFont(window.uiFontTitle || uiFontTitle);  // Space Grotesk for title
  textAlign(CENTER, CENTER);
  fill(248, 248, 255, 255);  // Tier 1: title
  textSize(32);
  text('FAIL', width/2, height/2 - 10);
  
  textFont(window.uiFontBody || uiFontBody);  // IBM Plex Mono for stats
  fill(248, 248, 255, 200);  // Tier 2: important info (HOLD %, NEED ≥)
  textSize(16);
  text(`YOU HELD ${percent}% · NEED ≥ ${targetPercent}%`, width/2, height/2 + 22);
  pop();
}


    // // locators for ellipse
    // push();
    // const cx = ball.cx, cy = ball.cy
    // const w = rx * 2, h = ry * 2
    // const L = 15
    // const pad = 6
    // const x1 = cx - w/2 - pad, x2 = cx + w/2 + pad;
    // const y1 = cy - h/2 - pad, y2 = cy + h/2 + pad;

    // stroke(255, 255,255, 150)
    // strokeWeight(2);

    // line(x1, y1, x1 + L, y1);
    // line(x1, y1, x1, y1 + L);

    // line(x2, y1, x2 - L, y1);
    // line(x2, y1, x2, y1 + L);

    // line(x1, y2, x1 + L, y2);
    // line(x1, y2, x1, y2 - L);

    // line(x2, y2, x2 - L, y2);
    // line(x2, y2, x2, y2 - L);

    // pop();

// === How to Play Screen ===
if (typeof window !== 'undefined' &&
    typeof controller !== 'undefined' &&
    controller.gameState === 'HOW_TO_PLAY') {

  push();
  // Dark overlay - deeper black for better legibility
  noStroke();
  fill(0, 0, 0, 230);
  rect(0, 0, width, height);
  
  textFont(window.uiFontTitle || uiFontTitle);  // Space Grotesk for title
  textAlign(CENTER, CENTER);
  fill(248, 248, 255, 255);  // Tier 1: title
  textSize(32);
  text('ORTHOGONAL BIZARRE ADVENTURE', width/2, height/2 - 80);
  
  textFont(window.uiFontBody || uiFontBody);  // IBM Plex Mono for rules
  fill(230, 230, 240, 130);  // Tier 3: secondary info
  textSize(16);
  text('Keep the ball inside the ring for as long as possible!', width/2, height/2 - 40);
  // text('Each quest has a target hold % you need to reach to clear.', width/2, height/2 - 20);
  
  // Player mappings
  fill(230, 230, 240, 130);  // Tier 3: hints
  textSize(13);
  text('P1 · HORIZONTAL | P2 · VERTICAL', width/2, height/2 + 10);
  
  // Start hint
  fill(230, 230, 240, 130);  // Tier 3: hints
  textSize(12);
  text('*Press the button to start*', width/2, height/2 + 40);
  pop();
}

// === Quest Intro Screen (LEVEL_TRANSITION) ===
if (typeof window !== 'undefined' &&
    typeof controller !== 'undefined' &&
    controller.gameState === 'LEVEL_TRANSITION') {

  const level = controller.currentLevel || 0;
  const levelCount = controller.levelCount || 3;
  const levelTargets = controller.levelTargets || [0.4, 0.55, 0.7];
  const targetPercent = Math.round((levelTargets[level] || 0.5) * 100);

  push();
  // Dark overlay - deeper black for better legibility
  noStroke();
  fill(0, 0, 0, 230);
  rect(0, 0, width, height);
  
  textFont(window.uiFontTitle || uiFontTitle);  // Space Grotesk for title
  textAlign(CENTER, CENTER);
  fill(248, 248, 255, 255);  // Tier 1: title
  textSize(32);
  text(`QUEST ${level + 1} / ${levelCount}`, width/2, height/2 - 40);
  
  textFont(window.uiFontBody || uiFontBody);  // IBM Plex Mono
  fill(248, 248, 255, 200);  // Tier 2: important info (TARGET %)
  textSize(16);
  text(`TARGET HOLD ≥ ${targetPercent}%`, width/2, height/2 - 10);
  
  fill(230, 230, 240, 130);  // Tier 3: hints
  textSize(13);
  text('Try your best to keep the ball inside the ring.', width/2, height/2 + 20);
  pop();
}

// === Final Summary Screen ===
if (typeof window !== 'undefined' &&
    typeof controller !== 'undefined' &&
    controller.gameState === 'FINAL_SUMMARY') {

  // Calculate total time
  let totalTimeSec = 0;
  if (controller.totalGameStartTime !== null && controller.totalGameEndTime !== null) {
    totalTimeSec = (controller.totalGameEndTime - controller.totalGameStartTime) / 1000;
  }

  // Calculate average hold percentage
  const levelHoldFracs = controller.levelHoldFracs || [];
  let avgFrac = 0;
  if (levelHoldFracs.length === 3) {
    avgFrac = (levelHoldFracs[0] + levelHoldFracs[1] + levelHoldFracs[2]) / 3;
  }
  const avgPercent = Math.round(avgFrac * 100);

  push();
  // Dark overlay - deeper black for better legibility
  noStroke();
  fill(0, 0, 0, 230);
  rect(0, 0, width, height);
  
  textFont(window.uiFontTitle || uiFontTitle);  // Space Grotesk for title
  textAlign(CENTER, CENTER);
  fill(248, 248, 255, 255);  // Tier 1: title
  textSize(32);
  text('ALL QUESTS CLEARED', width/2, height/2 - 40);
  
  textFont(window.uiFontBody || uiFontBody);  // IBM Plex Mono for stats
  fill(248, 248, 255, 200);  // Tier 2: important info (HOLD %)
  textSize(16);
  text(`TOTAL TIME ${totalTimeSec.toFixed(1)}s`, width/2, height/2);
  text(`AVERAGE HOLD ${avgPercent}%`, width/2, height/2 + 24);
  
  fill(230, 230, 240, 130);  // Tier 3: hints
  textSize(12);
  text('PRESS R TO RESET', width/2, height/2 + 50);
  pop();
}

// === Match Result Screen ===
if (typeof window !== 'undefined' &&
    typeof controller !== 'undefined' &&
    controller.gameState === 'MATCH_RESULT') {

  let sA = window.scoreA || 0;
  let sB = window.scoreB || 0;

  let winner;
  if (sA > sB) winner = 'P1';
  else if (sB > sA) winner = 'P2';
  else winner = 'TIE';

  push();
  // Dark overlay - deeper black for better legibility
  noStroke();
  fill(0, 0, 0, 230);
  rect(0, 0, width, height);
  
  textFont(window.uiFontTitle || uiFontTitle);  // Space Grotesk for title
  textAlign(CENTER, CENTER);
  fill(248, 248, 255, 255);  // Tier 1: title
  textSize(32);
  if (winner === 'TIE') {
    text('SET RESULT: TIE', width/2, height/2 - 24);
  } else {
    text(`${winner} WINS`, width/2, height/2 - 24);
  }
  
  textFont(window.uiFontBody || uiFontBody);  // IBM Plex Mono for stats
  fill(230, 230, 240, 130);  // Tier 3: HUD info
  textSize(16);
  text(`FINAL SCORE  P1: ${sA}   P2: ${sB}`, width/2, height/2 + 4);
  
  fill(230, 230, 240, 130);  // Tier 3: hints
  textSize(12);
  text('PRESS BUTTON TO START NEXT SET', width/2, height/2 + 30);
  pop();
}
  }
}