/**
 * Chrono Gear – The Pendulum Puzzle
 * Main Game Screen: Responsive Canvas & Steampunk Pocketwatch Backdrop
 *
 * Note: Gameplay mechanics are intentionally not implemented yet.
 */

(function ChronoGearMainScreen() {
  "use strict";

  /* ------------------------------------------------------------------------
   * Configuration
   * --------------------------------------------------------------------- */
  const CONFIG = {
    canvasId: "gameCanvas",
    maxDeltaSeconds: 0.05,
    palette: {
      enamelCenter: "#241911",
      enamelMid: "#17100b",
      enamelEdge: "#090604",
      brassLight: "#f4dc9e",
      brassMid: "#c99b49",
      brassDeep: "#80581e",
      brassShadow: "#3a250a",
      bronzeLight: "#c88d55",
      bronzeMid: "#945f32",
      bronzeDeep: "#523117",
      copper: "#a8643a",
      ivory: "#f3e6c9",
      goldLine: "rgba(232, 201, 126, 0.24)",
      goldLineStrong: "rgba(232, 201, 126, 0.58)",
    },
    romanNumerals: [
      "XII", "I", "II", "III", "IV", "V",
      "VI", "VII", "VIII", "IX", "X", "XI",
    ],
  };

  /* ------------------------------------------------------------------------
   * Application State
   * --------------------------------------------------------------------- */
  const State = {
    width: 0,
    height: 0,
    dpr: 1,
    centerX: 0,
    centerY: 0,
    dialRadius: 0,
    elapsed: 0,
    lastTimestamp: 0,
    rafId: null,
    // Interactive pendulum nodes (2 in Level 1, 4 in Level 2)
    nodes: [
      { id: "A", pos: 0.3, targetPos: 0.3, color: "#5eead4", rim: "#99f6e4", glow: "rgba(94, 234, 212, 0.42)" },
      { id: "B", pos: 0.72, targetPos: 0.72, color: "#fbbf24", rim: "#fde68a", glow: "rgba(251, 191, 36, 0.42)" },
      { id: "C", pos: 0.56, targetPos: 0.56, color: "#f59e0b", rim: "#fde68a", glow: "rgba(245, 158, 11, 0.42)" },
      { id: "D", pos: 0.86, targetPos: 0.86, color: "#38bdf8", rim: "#bae6fd", glow: "rgba(56, 189, 248, 0.42)" },
    ],
    nodeMinGap: 0.12,
    selectedNodeIndex: 0,
    hoveredNodeIndex: -1,
    draggingNodeIndex: -1,
    keysHeld: { left: false, right: false },
    // Moving platforms driven by pendulum node positions
    platforms: [
      { id: "A", color: "#5eead4", rim: "#99f6e4", pattern: "SINE", minFreq: 0.28, maxFreq: 1.05, freq: 0.5, phase: 0, offset: 0, prevOffset: 0, direction: 1 },
      { id: "B", color: "#fbbf24", rim: "#fde68a", pattern: "SWING", minFreq: 0.2, maxFreq: 0.85, freq: 0.65, phase: Math.PI, offset: 0, prevOffset: 0, direction: -1 },
      { id: "C", color: "#f59e0b", rim: "#fde68a", pattern: "SINE", minFreq: 0.3, maxFreq: 1.1, freq: 0.6, phase: 0.8, offset: 0, prevOffset: 0, direction: 1 },
      { id: "D", color: "#38bdf8", rim: "#bae6fd", pattern: "SWING", minFreq: 0.25, maxFreq: 0.95, freq: 0.55, phase: 2.1, offset: 0, prevOffset: 0, direction: -1 },
    ],
    // Clockwork player state
    player: {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      radius: 13,
      grounded: false,
      onPlatformIndex: -1,
      squash: 0,
      landingFlash: 0,
      damageFlash: 0,
      walkPhase: 0,
      initialized: false,
    },
    playerKeys: { left: false, right: false, jump: false },
    // Level state
    currentLevel: 1, // 1 | 2
    mode: "menu", // "menu" | "level1" | "complete" | "gameover"
    paused: false,
    levelElapsed: 0,
    cadenceSynced: false,
    syncedCount: 0,
    syncTolerance: 0.14,
    level2Unlocked: false,
  };

  /* ------------------------------------------------------------------------
   * Moving Platform System (Synced to Pendulum Nodes)
   * --------------------------------------------------------------------- */
  const PlatformSystem = {
    getRects(state) {
      const { centerX, centerY, dialRadius } = state;
      const isL2 = state.currentLevel === 2;
      const railHalfHeight = dialRadius * (isL2 ? 0.5 : 0.44);
      const railOffsetX = dialRadius * (isL2 ? 1.32 : 1.24);
      const platformW = Math.max(46, dialRadius * (isL2 ? 0.24 : 0.3));
      const platformH = Math.max(14, dialRadius * 0.082);
      const maxOffsetX = state.width * 0.5 - platformW * 0.72;
      const offsetX = Math.min(railOffsetX, Math.max(dialRadius * 0.72, maxOffsetX));

      const activeCount = state.currentLevel === 2 ? 4 : 2;
      const activePlatforms = state.platforms.slice(0, activeCount);

      return activePlatforms.map((platform, index) => {
        const side = index === 0 ? -1 : index === 1 ? 1 : index === 2 ? -0.45 : 0.45;
        const rx = centerX + side * offsetX;
        const ry = index >= 2 ? centerY - dialRadius * 0.12 : centerY;
        const travel = railHalfHeight - platformH * 0.9;
        const py = ry - platform.offset * travel;
        const prevPy = ry - platform.prevOffset * travel;

        return {
          index,
          id: platform.id,
          color: platform.color,
          rim: platform.rim,
          pattern: platform.pattern,
          freq: platform.freq,
          rx,
          ry,
          railHalfHeight,
          x: rx - platformW * 0.5,
          y: py - platformH * 0.5,
          width: platformW,
          height: platformH,
          centerY: py,
          prevTop: prevPy - platformH * 0.5,
          side,
          direction: platform.direction,
        };
      });
    },

    update(delta) {
      const activeCount = State.currentLevel === 2 ? 4 : 2;

      // Compute base target frequencies from pendulum nodes
      const tempoMult = State.currentLevel === 2 ? TempoShiftSystem.currentMultiplier : 1;
      const baseFreqs = State.platforms.slice(0, activeCount).map((platform, index) => {
        const node = State.nodes[index];
        return (platform.minFreq + (platform.maxFreq - platform.minFreq) * node.pos) * tempoMult;
      });

      // Level 2 coupled gear momentum: neighboring platforms influence each other's cadence
      const coupledTargets = baseFreqs.map((freq, index) => {
        if (State.currentLevel !== 2) return freq;
        const leftNeighbor = index > 0 ? baseFreqs[index - 1] : freq;
        const rightNeighbor = index < activeCount - 1 ? baseFreqs[index + 1] : freq;
        const neighborAvg = (leftNeighbor + rightNeighbor) * 0.5;
        return freq * 0.72 + neighborAvg * 0.28;
      });

      State.platforms.slice(0, activeCount).forEach((platform, index) => {
        const targetFreq = coupledTargets[index];
        platform.freq += (targetFreq - platform.freq) * (1 - Math.exp(-8 * delta));
        platform.prevOffset = platform.offset;
        platform.phase += delta * platform.freq * Math.PI * 2;

        if (platform.pattern === "SINE") {
          platform.offset = Math.sin(platform.phase);
        } else {
          // Eased triangle wave for distinct mechanical swing timing
          const norm = ((platform.phase / (Math.PI * 2)) % 1 + 1) % 1;
          const tri = norm < 0.5 ? norm * 4 - 1 : 3 - norm * 4;
          platform.offset = Math.tanh(tri * 1.45) / Math.tanh(1.45);
        }

        if (Math.abs(platform.offset - platform.prevOffset) > 0.0001) {
          platform.direction = platform.offset > platform.prevOffset ? 1 : -1;
        }
      });
    },

    render(ctx, state) {
      const rects = this.getRects(state);
      rects.forEach((rect) => {
        const { rx, ry, railHalfHeight, width: w, height: h, centerY: py } = rect;
        ctx.save();

        // Guide rail
        ctx.strokeStyle = "rgba(18, 12, 7, 0.85)";
        ctx.lineWidth = 8;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(rx, ry - railHalfHeight);
        ctx.lineTo(rx, ry + railHalfHeight);
        ctx.stroke();

        ctx.strokeStyle = `${rect.color}66`;
        ctx.lineWidth = 2;
        ctx.stroke();

        // End stops
        [ry - railHalfHeight, ry + railHalfHeight].forEach((ey) => {
          ctx.beginPath();
          ctx.arc(rx, ey, 5, 0, Math.PI * 2);
          ctx.fillStyle = CONFIG.palette.brassMid;
          ctx.fill();
          ctx.strokeStyle = CONFIG.palette.brassLight;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        });

        // Platform body
        ctx.shadowColor = "rgba(0, 0, 0, 0.62)";
        ctx.shadowBlur = 12;
        ctx.shadowOffsetY = 5;

        const pGrad = ctx.createLinearGradient(rect.x, rect.y, rect.x, rect.y + h);
        pGrad.addColorStop(0, "#fff2cf");
        pGrad.addColorStop(0.3, CONFIG.palette.brassLight);
        pGrad.addColorStop(0.75, CONFIG.palette.brassMid);
        pGrad.addColorStop(1, CONFIG.palette.brassShadow);

        ctx.beginPath();
        ctx.roundRect(rect.x, rect.y, w, h, 5);
        ctx.fillStyle = pGrad;
        ctx.fill();
        ctx.shadowColor = "transparent";
        ctx.strokeStyle = rect.rim;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Accent bar
        ctx.fillStyle = rect.color;
        ctx.beginPath();
        ctx.roundRect(rx - w * 0.34, py - 2, w * 0.68, 4, 2);
        ctx.fill();

        // Directional movement indicator arrow
        const arrowY = py - rect.direction * (h * 0.5 + 8);
        ctx.fillStyle = rect.rim;
        ctx.beginPath();
        if (rect.direction > 0) {
          ctx.moveTo(rx, arrowY - 5);
          ctx.lineTo(rx - 5, arrowY + 2);
          ctx.lineTo(rx + 5, arrowY + 2);
        } else {
          ctx.moveTo(rx, arrowY + 5);
          ctx.lineTo(rx - 5, arrowY - 2);
          ctx.lineTo(rx + 5, arrowY - 2);
        }
        ctx.closePath();
        ctx.fill();

        // Cadence readout badge below the rail
        const bpm = Math.round(rect.freq * 60);
        const badgeY = ry + railHalfHeight + 24;
        const badgeW = Math.max(78, w * 1.42);
        const badgeH = 34;

        ctx.fillStyle = "rgba(14, 10, 7, 0.84)";
        ctx.strokeStyle = `${rect.color}88`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(rx - badgeW * 0.5, badgeY - badgeH * 0.5, badgeW, badgeH, 6);
        ctx.fill();
        ctx.stroke();

        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = '600 10px "Cinzel", Georgia, serif';
        ctx.fillStyle = rect.rim;
        ctx.fillText(`PLAT ${rect.id} · ${rect.pattern}`, rx, badgeY - 6);

        ctx.font = '600 11px "Cinzel", Georgia, serif';
        ctx.fillStyle = "#f3e6c9";
        ctx.fillText(`${rect.freq.toFixed(2)} Hz · ${bpm} BPM`, rx, badgeY + 8);

        ctx.restore();
      });
    },
  };

  /* ------------------------------------------------------------------------
   * Player & Moving-Platform Collision System
   * --------------------------------------------------------------------- */
  const PlayerSystem = {
    gravity: 980,
    moveSpeed: 210,
    jumpVelocity: -430,

    init() {
      window.addEventListener("keydown", (e) => this.onKeyDown(e));
      window.addEventListener("keyup", (e) => this.onKeyUp(e));
    },

    onKeyDown(e) {
      if (State.paused) return;
      const key = e.key.toLowerCase();
      if (key === "j") State.playerKeys.left = true;
      if (key === "l") State.playerKeys.right = true;
      if (key === "w" || e.code === "Space") State.playerKeys.jump = true;
    },

    onKeyUp(e) {
      const key = e.key.toLowerCase();
      if (key === "j") State.playerKeys.left = false;
      if (key === "l") State.playerKeys.right = false;
      if (key === "w" || e.code === "Space") State.playerKeys.jump = false;
    },

    spawnOnPlatform(rect) {
      const p = State.player;
      p.x = rect.rx;
      p.y = rect.y - p.radius;
      p.vx = 0;
      p.vy = 0;
      p.grounded = true;
      p.onPlatformIndex = rect.index;
      p.initialized = true;
    },

    update(delta) {
      const p = State.player;
      const rects = PlatformSystem.getRects(State);
      if (rects.length === 0) return;

      if (!p.initialized) {
        this.spawnOnPlatform(rects[0]);
        return;
      }

      // Decay feedback effects & advance walk cycle
      p.squash = Math.max(0, p.squash - delta * 4.8);
      p.landingFlash = Math.max(0, p.landingFlash - delta * 3.2);
      p.damageFlash = Math.max(0, p.damageFlash - delta * 2.5);
      if (p.grounded && Math.abs(p.vx) > 12) {
        p.walkPhase += delta * (Math.abs(p.vx) * 0.06);
      } else {
        p.walkPhase = 0;
      }

      // Horizontal movement (J/L so A/D & Arrows stay on pendulum nodes)
      const moveDir = (State.playerKeys.right ? 1 : 0) - (State.playerKeys.left ? 1 : 0);
      p.vx += (moveDir * this.moveSpeed - p.vx) * (1 - Math.exp(-14 * delta));

      if (State.playerKeys.jump && p.grounded) {
        p.vy = this.jumpVelocity;
        p.grounded = false;
        p.onPlatformIndex = -1;
        p.squash = 0.25;
        ParticleSystem.burst(p.x, p.y + p.radius, "#f4dc9e", 6);
        SoundFX.play("jump");
      }

      const prevX = p.x;
      const prevBottom = p.y + p.radius;

      p.x += p.vx * delta;
      p.x = Math.max(p.radius, Math.min(State.width - p.radius, p.x));

      if (p.grounded && p.onPlatformIndex !== -1) {
        const plat = rects[p.onPlatformIndex];
        const edgeTol = p.radius * 0.55;
        if (p.x + edgeTol >= plat.x && p.x - edgeTol <= plat.x + plat.width) {
          // Accurately ride the moving platform
          p.y = plat.y - p.radius;
          p.vy = 0;
        } else {
          p.grounded = false;
          p.onPlatformIndex = -1;
        }
      }

      if (!p.grounded) {
        p.vy += this.gravity * delta;
        p.y += p.vy * delta;
        const currBottom = p.y + p.radius;

        for (let i = 0; i < rects.length; i++) {
          const plat = rects[i];
          const edgeTol = p.radius * 0.5;
          const withinX = p.x + edgeTol >= plat.x && p.x - edgeTol <= plat.x + plat.width;

          // Swept top-surface collision (prevents falling through moving platforms)
          if (p.vy >= 0 && withinX && prevBottom <= plat.prevTop + 10 && currBottom >= plat.y) {
            const impact = Math.min(1, Math.abs(p.vy) / 500);
            p.y = plat.y - p.radius;
            p.vy = 0;
            p.grounded = true;
            p.onPlatformIndex = i;
            p.squash = 0.22 + impact * 0.26;
            p.landingFlash = 1;
            ParticleSystem.burst(p.x, p.y + p.radius, "#fff3cf", 8);
            SoundFX.play("land");
            break;
          }

          // Side-edge collision resolution
          const overlapsY =
            p.y + p.radius * 0.65 > plat.y && p.y - p.radius * 0.65 < plat.y + plat.height;
          if (overlapsY) {
            if (prevX + p.radius <= plat.x && p.x + p.radius > plat.x) {
              p.x = plat.x - p.radius;
              p.vx = 0;
            } else if (prevX - p.radius >= plat.x + plat.width && p.x - p.radius < plat.x + plat.width) {
              p.x = plat.x + plat.width + p.radius;
              p.vx = 0;
            }
          }
        }
      }

      // Danger zone lose condition in Level 1; safety respawn outside Level 1
      const dangerY = Level1System.getDangerZoneY(State);
      if (State.mode === "level1") {
        if (p.y + p.radius >= dangerY) {
          Level1System.gameOver();
          return;
        }
      } else if (p.y - p.radius > State.height + 60) {
        this.spawnOnPlatform(rects[0]);
      }

      // Level 1 & 2 cadence matching & exit door check
      if (State.mode === "level1") {
        const wasSynced = State.cadenceSynced;
        if (State.currentLevel === 2) {
          const freqs = State.platforms.slice(0, 4).map((plat) => plat.freq);
          const avg = freqs.reduce((sum, f) => sum + f, 0) / freqs.length;
          const maxDiff = Math.max(...freqs) - Math.min(...freqs);
          State.syncedCount = freqs.filter((f) => Math.abs(f - avg) <= State.syncTolerance * 0.6).length;
          State.cadenceSynced = maxDiff <= State.syncTolerance;
        } else {
          const diff = Math.abs(State.platforms[0].freq - State.platforms[1].freq);
          State.cadenceSynced = diff <= State.syncTolerance;
          State.syncedCount = State.cadenceSynced ? 2 : 0;
        }

        if (State.cadenceSynced && !wasSynced) {
          SoundFX.play("unlock");
        }
        Level1System.updateHUD();

        const exit = Level1System.getExitDoor(State);
        const dx = p.x - exit.x;
        const dy = p.y - (exit.y - exit.height * 0.45);
        if (State.cadenceSynced && Math.hypot(dx, dy) < exit.width * 0.72) {
          Level1System.complete();
        }
      }
    },

    render(ctx, state) {
      const p = state.player;
      if (!p.initialized) return;

      const airStretch = p.grounded ? 0 : Math.min(0.16, Math.abs(p.vy) / 2200);
      const walkBob = p.grounded && Math.abs(p.vx) > 12 ? Math.abs(Math.sin(p.walkPhase)) * 2.2 : 0;
      const scaleX = 1 + p.squash * 0.36 - airStretch * 0.45;
      const scaleY = 1 - p.squash * 0.28 + airStretch;

      ctx.save();
      ctx.translate(p.x, p.y - walkBob + p.radius * (1 - scaleY));

      if (p.landingFlash > 0.01) {
        const ringR = p.radius * (1.2 + (1 - p.landingFlash) * 1.4);
        ctx.save();
        ctx.globalAlpha = p.landingFlash * 0.7;
        ctx.strokeStyle = "#fff0c4";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, p.radius * 0.75, ringR, ringR * 0.32, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.scale(scaleX, scaleY);
      ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 4;

      const grad = ctx.createRadialGradient(-p.radius * 0.3, -p.radius * 0.3, p.radius * 0.12, 0, 0, p.radius);
      grad.addColorStop(0, "#fffdf5");
      grad.addColorStop(0.45, CONFIG.palette.brassLight);
      grad.addColorStop(0.85, CONFIG.palette.brassMid);
      grad.addColorStop(1, CONFIG.palette.brassShadow);

      ctx.beginPath();
      ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.strokeStyle = p.grounded ? "#fff3cf" : "#99f6e4";
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, p.radius * 0.42, 0, Math.PI * 2);
      ctx.fillStyle = p.damageFlash > 0.1 ? "#ef4444" : p.grounded ? "#fbbf24" : "#5eead4";
      ctx.fill();

      ctx.restore();
    },
  };

  /* ------------------------------------------------------------------------
   * Pendulum Geometry Helper (Shared by Rendering & Input)
   * --------------------------------------------------------------------- */
  const PendulumGeometry = {
    getMetrics(state) {
      const { centerX, centerY, dialRadius, elapsed } = state;
      const pivotX = centerX;
      const pivotY = centerY - dialRadius * 0.62;
      const rodLength = dialRadius * 1.24;
      const swingAngle = Math.sin(elapsed * 1.15) * 0.22;
      const bobRadius = Math.max(15, dialRadius * 0.115);
      const rodWidth = Math.max(6, dialRadius * 0.036);
      const mountR = Math.max(8, dialRadius * 0.052);
      const slotTop = rodLength * 0.14;
      const slotBottom = rodLength * 0.82;
      const nodeRadius = Math.max(9, dialRadius * 0.056);

      return {
        pivotX,
        pivotY,
        rodLength,
        swingAngle,
        bobRadius,
        rodWidth,
        mountR,
        slotTop,
        slotBottom,
        nodeRadius,
      };
    },

    nodeToWorld(metrics, pos) {
      const localY = metrics.slotTop + (metrics.slotBottom - metrics.slotTop) * pos;
      return {
        x: metrics.pivotX - Math.sin(metrics.swingAngle) * localY,
        y: metrics.pivotY + Math.cos(metrics.swingAngle) * localY,
      };
    },

    worldToTrackPos(metrics, wx, wy) {
      const dx = wx - metrics.pivotX;
      const dy = wy - metrics.pivotY;
      const localY = -dx * Math.sin(metrics.swingAngle) + dy * Math.cos(metrics.swingAngle);
      const span = Math.max(1, metrics.slotBottom - metrics.slotTop);
      return (localY - metrics.slotTop) / span;
    },
  };

  /* ------------------------------------------------------------------------
   * Interactive Pendulum Node Controller
   * --------------------------------------------------------------------- */
  const NodeController = {
    canvas: null,

    init(canvas) {
      this.canvas = canvas;

      canvas.addEventListener("pointerdown", (e) => this.onPointerDown(e));
      window.addEventListener("pointermove", (e) => this.onPointerMove(e));
      window.addEventListener("pointerup", () => this.onPointerUp());
      window.addEventListener("keydown", (e) => this.onKeyDown(e));
      window.addEventListener("keyup", (e) => this.onKeyUp(e));
    },

    getPointerPos(e) {
      const rect = this.canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    },

    hitTestNode(wx, wy) {
      const metrics = PendulumGeometry.getMetrics(State);
      const hitRadius = metrics.nodeRadius * 1.65;
      const activeCount = State.currentLevel === 2 ? 4 : 2;
      for (let i = activeCount - 1; i >= 0; i--) {
        const pos = PendulumGeometry.nodeToWorld(metrics, State.nodes[i].pos);
        if (Math.hypot(wx - pos.x, wy - pos.y) <= hitRadius) {
          return i;
        }
      }
      return -1;
    },

    clampNodePos(index, rawPos) {
      const gap = State.nodeMinGap;
      const activeCount = State.currentLevel === 2 ? 4 : 2;
      const min = index > 0 ? Math.min(1, State.nodes[index - 1].targetPos + gap) : 0;
      const max = index < activeCount - 1 ? Math.max(0, State.nodes[index + 1].targetPos - gap) : 1;
      return Math.max(min, Math.min(max, rawPos));
    },

    onPointerDown(e) {
      if (State.paused) return;
      const { x, y } = this.getPointerPos(e);
      const hit = this.hitTestNode(x, y);
      if (hit !== -1) {
        State.selectedNodeIndex = hit;
        State.draggingNodeIndex = hit;
        this.canvas.style.cursor = "grabbing";
        e.preventDefault();
      }
    },

    onPointerMove(e) {
      if (State.paused) return;
      const { x, y } = this.getPointerPos(e);
      if (State.draggingNodeIndex !== -1) {
        const metrics = PendulumGeometry.getMetrics(State);
        const rawPos = PendulumGeometry.worldToTrackPos(metrics, x, y);
        State.nodes[State.draggingNodeIndex].targetPos = this.clampNodePos(
          State.draggingNodeIndex,
          rawPos
        );
        this.canvas.style.cursor = "grabbing";
      } else {
        const hit = this.hitTestNode(x, y);
        State.hoveredNodeIndex = hit;
        this.canvas.style.cursor = hit !== -1 ? "grab" : "default";
      }
    },

    onPointerUp() {
      if (State.draggingNodeIndex !== -1) {
        State.draggingNodeIndex = -1;
        this.canvas.style.cursor = State.hoveredNodeIndex !== -1 ? "grab" : "default";
      }
    },

    onKeyDown(e) {
      if (State.paused) return;
      const key = e.key.toLowerCase();
      const activeCount = State.currentLevel === 2 ? 4 : 2;
      if (key === "1") State.selectedNodeIndex = 0;
      if (key === "2") State.selectedNodeIndex = 1;
      if (key === "3" && activeCount >= 3) State.selectedNodeIndex = 2;
      if (key === "4" && activeCount >= 4) State.selectedNodeIndex = 3;
      if (e.key === "Tab") {
        e.preventDefault();
        State.selectedNodeIndex = (State.selectedNodeIndex + 1) % activeCount;
      }
      if (key === "a" || e.key === "ArrowLeft" || e.key === "ArrowUp") {
        State.keysHeld.left = true;
      }
      if (key === "d" || e.key === "ArrowRight" || e.key === "ArrowDown") {
        State.keysHeld.right = true;
      }
    },

    onKeyUp(e) {
      const key = e.key.toLowerCase();
      if (key === "a" || e.key === "ArrowLeft" || e.key === "ArrowUp") {
        State.keysHeld.left = false;
      }
      if (key === "d" || e.key === "ArrowRight" || e.key === "ArrowDown") {
        State.keysHeld.right = false;
      }
    },

    update(delta) {
      const speed = 0.72;
      const dir = (State.keysHeld.right ? 1 : 0) - (State.keysHeld.left ? 1 : 0);
      if (dir !== 0 && State.draggingNodeIndex === -1) {
        const idx = State.selectedNodeIndex;
        State.nodes[idx].targetPos = this.clampNodePos(
          idx,
          State.nodes[idx].targetPos + dir * speed * delta
        );
      }

      const smooth = 1 - Math.exp(-14 * delta);
      State.nodes.forEach((node) => {
        const prev = node.pos;
        node.pos += (node.targetPos - node.pos) * smooth;
        if (Math.abs(node.pos - prev) > 0.0025) {
          SoundFX.playSlide();
        }
      });
    },
  };

  /* ------------------------------------------------------------------------
   * Canvas Manager (Responsive + HiDPI Scaling)
   * --------------------------------------------------------------------- */
  const CanvasManager = {
    canvas: null,
    ctx: null,

    init(canvasId) {
      const canvas = document.getElementById(canvasId);
      if (!canvas) {
        throw new Error(`Canvas element with id "${canvasId}" was not found.`);
      }

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        throw new Error("Could not initialize 2D canvas rendering context.");
      }

      this.canvas = canvas;
      this.ctx = ctx;
      this.resize();

      window.addEventListener("resize", () => this.resize());
    },

    resize() {
      const parent = this.canvas.parentElement;
      if (!parent) return;

      const rect = parent.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      State.width = Math.max(1, Math.floor(rect.width));
      State.height = Math.max(1, Math.floor(rect.height));
      State.dpr = dpr;

      this.canvas.width = Math.floor(State.width * dpr);
      this.canvas.height = Math.floor(State.height * dpr);

      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      State.centerX = State.width * 0.5;
      State.centerY = State.height * 0.5;
      State.dialRadius = Math.min(State.width, State.height) * 0.42;
    },
  };

  /* ------------------------------------------------------------------------
   * Pocketwatch Theme Renderer
   * --------------------------------------------------------------------- */
  const ThemeRenderer = {
    render(ctx, state) {
      ctx.clearRect(0, 0, state.width, state.height);

      this.drawEnamelBackdrop(ctx, state);
      this.drawCaseShadowAndRings(ctx, state);
      this.drawCrownAndBow(ctx, state);
      this.drawAmbientGears(ctx, state);
      if (state.currentLevel === 2 && state.mode !== "menu") {
        this.drawLevel2Interior(ctx, state);
      }
      this.drawPendulumSilhouette(ctx, state);
      this.drawPocketwatchDial(ctx, state);
      this.drawMechanicalDetails(ctx, state);
      // Subtle dashed connection lines from active nodes to their linked platforms
      if (state.mode !== "menu") {
        const rects = PlatformSystem.getRects(state);
        const metrics = PendulumGeometry.getMetrics(state);
        ctx.save();
        ctx.setLineDash([4, 6]);
        ctx.lineWidth = 1;
        rects.forEach((rect, idx) => {
          const node = state.nodes[idx];
          if (!node) return;
          const world = PendulumGeometry.nodeToWorld(metrics, node.pos);
          ctx.strokeStyle = `${rect.color}44`;
          ctx.beginPath();
          ctx.moveTo(world.x, world.y);
          ctx.lineTo(rect.rx, rect.centerY);
          ctx.stroke();
        });
        ctx.restore();
      }

      if (state.mode !== "menu") {
        Level1System.render(ctx, state);
      }
      PlatformSystem.render(ctx, state);
      if (state.currentLevel === 2 && state.mode !== "menu") {
        SpringHazardSystem.render(ctx, state);
      }
      PlayerSystem.render(ctx, state);
      ParticleSystem.render(ctx);
      this.drawGlassSheen(ctx, state);
    },

    drawEnamelBackdrop(ctx, state) {
      const { width, height, centerX, centerY, dialRadius } = state;
      const maxR = Math.max(width, height) * 0.74;

      const gradient = ctx.createRadialGradient(
        centerX - dialRadius * 0.14,
        centerY - dialRadius * 0.18,
        12,
        centerX,
        centerY,
        maxR
      );
      gradient.addColorStop(0, state.currentLevel === 2 ? "#21140b" : "#2f2014");
      gradient.addColorStop(0.32, state.currentLevel === 2 ? "#160d07" : CONFIG.palette.enamelCenter);
      gradient.addColorStop(0.68, state.currentLevel === 2 ? "#0d0804" : CONFIG.palette.enamelMid);
      gradient.addColorStop(1, CONFIG.palette.enamelEdge);

      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);

      // Subtle concentric lathe (guilloche) rings inside the dial
      ctx.save();
      ctx.translate(centerX, centerY);
      ctx.strokeStyle = "rgba(210, 168, 92, 0.045)";
      ctx.lineWidth = 1;
      for (let r = dialRadius * 0.25; r < dialRadius * 0.96; r += dialRadius * 0.07) {
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    },

    drawCaseShadowAndRings(ctx, state) {
      const { centerX, centerY, dialRadius } = state;

      ctx.save();
      ctx.translate(centerX, centerY);

      const outerR = dialRadius * 1.12;
      const shadowGrad = ctx.createRadialGradient(
        dialRadius * 0.04,
        dialRadius * 0.06,
        dialRadius * 0.82,
        dialRadius * 0.04,
        dialRadius * 0.06,
        outerR * 1.18
      );
      shadowGrad.addColorStop(0, "rgba(0, 0, 0, 0.65)");
      shadowGrad.addColorStop(0.6, "rgba(0, 0, 0, 0.28)");
      shadowGrad.addColorStop(1, "rgba(0, 0, 0, 0)");

      ctx.beginPath();
      ctx.arc(0, 0, outerR * 1.2, 0, Math.PI * 2);
      ctx.fillStyle = shadowGrad;
      ctx.fill();

      // Outer bronze ring
      ctx.beginPath();
      ctx.arc(0, 0, dialRadius * 1.07, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(148, 95, 50, 0.34)";
      ctx.lineWidth = Math.max(2, dialRadius * 0.022);
      ctx.stroke();

      // Recessed dark channel
      ctx.beginPath();
      ctx.arc(0, 0, dialRadius * 1.03, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(14, 9, 5, 0.85)";
      ctx.lineWidth = Math.max(3, dialRadius * 0.03);
      ctx.stroke();

      ctx.restore();
    },

    drawGear(ctx, x, y, outerRadius, teeth, rotation, options = {}) {
      const { alpha = 0.45, tone = "brass", shadow = true, rivets = true } = options;
      const innerRadius = outerRadius * 0.84;
      const rimRadius = innerRadius * 0.78;
      const hubRadius = outerRadius * 0.27;
      const step = (Math.PI * 2) / teeth;

      const lightColor = tone === "bronze" ? CONFIG.palette.bronzeLight : CONFIG.palette.brassLight;
      const midColor = tone === "bronze" ? CONFIG.palette.bronzeMid : CONFIG.palette.brassMid;
      const deepColor = tone === "bronze" ? CONFIG.palette.bronzeDeep : CONFIG.palette.brassDeep;

      ctx.save();
      ctx.translate(x, y);

      if (shadow) {
        ctx.shadowColor = "rgba(0, 0, 0, 0.58)";
        ctx.shadowBlur = Math.max(8, outerRadius * 0.14);
        ctx.shadowOffsetX = outerRadius * 0.04;
        ctx.shadowOffsetY = outerRadius * 0.06;
      }

      ctx.rotate(rotation);
      ctx.globalAlpha = alpha;

      // Gear teeth & outer ring
      ctx.beginPath();
      for (let i = 0; i < teeth; i++) {
        const a0 = i * step;
        const a1 = a0 + step * 0.2;
        const a2 = a0 + step * 0.5;
        const a3 = a0 + step * 0.7;

        if (i === 0) {
          ctx.moveTo(Math.cos(a0) * innerRadius, Math.sin(a0) * innerRadius);
        } else {
          ctx.lineTo(Math.cos(a0) * innerRadius, Math.sin(a0) * innerRadius);
        }
        ctx.lineTo(Math.cos(a1) * outerRadius, Math.sin(a1) * outerRadius);
        ctx.lineTo(Math.cos(a2) * outerRadius, Math.sin(a2) * outerRadius);
        ctx.lineTo(Math.cos(a3) * innerRadius, Math.sin(a3) * innerRadius);
      }
      ctx.closePath();

      const bodyGrad = ctx.createLinearGradient(
        -outerRadius,
        -outerRadius,
        outerRadius,
        outerRadius
      );
      bodyGrad.addColorStop(0, lightColor);
      bodyGrad.addColorStop(0.45, midColor);
      bodyGrad.addColorStop(1, deepColor);

      ctx.fillStyle = bodyGrad;
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.strokeStyle = "rgba(255, 240, 196, 0.35)";
      ctx.lineWidth = 1;
      ctx.stroke();

      // Inner cutout
      ctx.beginPath();
      ctx.arc(0, 0, rimRadius, 0, Math.PI * 2);
      ctx.fillStyle = CONFIG.palette.enamelMid;
      ctx.fill();
      ctx.strokeStyle = midColor;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Spokes
      const spokes = 5;
      ctx.strokeStyle = midColor;
      ctx.lineWidth = Math.max(3, outerRadius * 0.08);
      for (let s = 0; s < spokes; s++) {
        const angle = (s * Math.PI * 2) / spokes;
        ctx.beginPath();
        ctx.moveTo(Math.cos(angle) * hubRadius, Math.sin(angle) * hubRadius);
        ctx.lineTo(Math.cos(angle) * rimRadius, Math.sin(angle) * rimRadius);
        ctx.stroke();
      }

      // Decorative rivets on gear rim
      if (rivets) {
        const rivetR = Math.max(1.5, outerRadius * 0.028);
        const rivetOrbit = (innerRadius + rimRadius) * 0.5;
        ctx.fillStyle = lightColor;
        for (let r = 0; r < spokes; r++) {
          const angle = (r * Math.PI * 2) / spokes;
          ctx.beginPath();
          ctx.arc(
            Math.cos(angle) * rivetOrbit,
            Math.sin(angle) * rivetOrbit,
            rivetR,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
      }

      // Center hub
      ctx.beginPath();
      ctx.arc(0, 0, hubRadius, 0, Math.PI * 2);
      ctx.fillStyle = bodyGrad;
      ctx.fill();
      ctx.strokeStyle = lightColor;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, hubRadius * 0.42, 0, Math.PI * 2);
      ctx.fillStyle = CONFIG.palette.enamelEdge;
      ctx.fill();

      ctx.restore();
    },

    drawCrownAndBow(ctx, state) {
      const { centerX, centerY, dialRadius } = state;
      const crownW = Math.max(22, dialRadius * 0.14);
      const crownH = Math.max(12, dialRadius * 0.075);
      const neckW = crownW * 0.58;
      const crownTopY = centerY - dialRadius - crownH * 1.15;

      ctx.save();
      ctx.translate(centerX, 0);

      // Pocketwatch bow (top loop ring)
      const bowR = crownW * 0.72;
      ctx.beginPath();
      ctx.arc(0, crownTopY - bowR * 0.45, bowR, Math.PI * 0.85, Math.PI * 0.15, true);
      ctx.strokeStyle = CONFIG.palette.brassMid;
      ctx.lineWidth = Math.max(3, dialRadius * 0.02);
      ctx.stroke();

      // Stem neck
      ctx.fillStyle = CONFIG.palette.bronzeMid;
      ctx.fillRect(-neckW * 0.5, centerY - dialRadius - crownH * 0.55, neckW, crownH * 0.6);

      // Knurled winding crown
      const crownGrad = ctx.createLinearGradient(-crownW * 0.5, 0, crownW * 0.5, 0);
      crownGrad.addColorStop(0, CONFIG.palette.brassShadow);
      crownGrad.addColorStop(0.28, CONFIG.palette.brassLight);
      crownGrad.addColorStop(0.65, CONFIG.palette.brassMid);
      crownGrad.addColorStop(1, CONFIG.palette.brassShadow);

      ctx.fillStyle = crownGrad;
      ctx.strokeStyle = CONFIG.palette.brassLight;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(-crownW * 0.5, crownTopY - crownH * 0.1, crownW, crownH * 0.8, 3);
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    },

    drawMechanicalDetails(ctx, state) {
      const { centerX, centerY, dialRadius } = state;

      ctx.save();
      ctx.translate(centerX, centerY);

      // Inner metallic filigree ring
      ctx.beginPath();
      ctx.arc(0, 0, dialRadius * 0.58, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(232, 201, 126, 0.2)";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Cardinal diamond markers (XII, III, VI, IX)
      for (let i = 0; i < 4; i++) {
        const angle = (i * Math.PI) / 2;
        const r = dialRadius * 0.93;
        const size = Math.max(3.5, dialRadius * 0.022);
        ctx.save();
        ctx.rotate(angle);
        ctx.translate(0, -r);
        ctx.fillStyle = CONFIG.palette.brassLight;
        ctx.beginPath();
        ctx.moveTo(0, -size);
        ctx.lineTo(size * 0.72, 0);
        ctx.lineTo(0, size);
        ctx.lineTo(-size * 0.72, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Decorative recessed brass screws along the inner bezel
      const screwR = Math.max(2.5, dialRadius * 0.014);
      const screwOrbit = dialRadius * 0.965;
      for (let s = 0; s < 8; s++) {
        const angle = (s * Math.PI) / 4 + Math.PI / 8;
        const sx = Math.cos(angle) * screwOrbit;
        const sy = Math.sin(angle) * screwOrbit;

        ctx.beginPath();
        ctx.arc(sx, sy, screwR, 0, Math.PI * 2);
        ctx.fillStyle = CONFIG.palette.brassMid;
        ctx.fill();
        ctx.strokeStyle = CONFIG.palette.brassShadow;
        ctx.lineWidth = 0.8;
        ctx.stroke();

        // Screw slot
        ctx.beginPath();
        ctx.moveTo(sx - screwR * 0.65, sy - screwR * 0.2);
        ctx.lineTo(sx + screwR * 0.65, sy + screwR * 0.2);
        ctx.strokeStyle = "#1c1208";
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }

      ctx.restore();
    },

    drawLevel2Interior(ctx, state) {
      const { centerX, centerY, dialRadius, elapsed } = state;
      const fA = state.platforms[0].freq;
      const fB = state.platforms[1].freq;
      const fC = state.platforms[2].freq;
      const fD = state.platforms[3].freq;
      const avgFreq = (fA + fB + fC + fD) * 0.25;

      // Interconnected puzzle rings driven by coupled momentum
      ctx.save();
      ctx.translate(centerX, centerY);
      [0.42, 0.66, 0.84].forEach((scale, idx) => {
        ctx.save();
        ctx.rotate(elapsed * avgFreq * (idx % 2 === 0 ? 0.14 : -0.11));
        ctx.beginPath();
        ctx.arc(0, 0, dialRadius * scale, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(180, 125, 58, 0.28)";
        ctx.lineWidth = idx === 1 ? 2.2 : 1.2;
        ctx.setLineDash(idx === 1 ? [10, 8] : [4, 6]);
        ctx.stroke();
        ctx.restore();
      });

      // Momentum transfer arcs between neighboring gears
      ctx.strokeStyle = "rgba(251, 191, 36, 0.28)";
      ctx.lineWidth = 1.6;
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * avgFreq * 6);
      ctx.globalAlpha = 0.25 + pulse * 0.35;
      ctx.beginPath();
      ctx.moveTo(-dialRadius * 0.34, dialRadius * 0.18);
      ctx.lineTo(0, 0);
      ctx.lineTo(dialRadius * 0.34, -dialRadius * 0.18);
      ctx.stroke();
      ctx.restore();

      // Meshed counter-rotating gears synchronized to coupled platform frequencies
      this.drawGear(ctx, centerX, centerY, dialRadius * 0.28, 12, elapsed * avgFreq * 0.35, {
        alpha: 0.28,
        tone: "bronze",
      });
      this.drawGear(
        ctx,
        centerX - dialRadius * 0.34,
        centerY + dialRadius * 0.18,
        dialRadius * 0.17,
        10,
        -elapsed * fA * 0.55,
        { alpha: 0.34, tone: "brass" }
      );
      this.drawGear(
        ctx,
        centerX + dialRadius * 0.34,
        centerY - dialRadius * 0.18,
        dialRadius * 0.17,
        10,
        -elapsed * fB * 0.55,
        { alpha: 0.34, tone: "brass" }
      );
    },

    drawAmbientGears(ctx, state) {
      const { centerX, centerY, dialRadius, elapsed } = state;

      // Top-left large brass gear
      this.drawGear(
        ctx,
        centerX - dialRadius * 0.56,
        centerY - dialRadius * 0.42,
        dialRadius * 0.34,
        14,
        elapsed * 0.12,
        { alpha: 0.28, tone: "brass" }
      );

      // Bottom-right large bronze gear
      this.drawGear(
        ctx,
        centerX + dialRadius * 0.58,
        centerY + dialRadius * 0.36,
        dialRadius * 0.38,
        16,
        -elapsed * 0.09,
        { alpha: 0.24, tone: "bronze" }
      );

      // Bottom-left medium gear
      this.drawGear(
        ctx,
        centerX - dialRadius * 0.62,
        centerY + dialRadius * 0.48,
        dialRadius * 0.22,
        10,
        -elapsed * 0.18,
        { alpha: 0.22, tone: "bronze" }
      );

      // Top-right small accent gear
      this.drawGear(
        ctx,
        centerX + dialRadius * 0.64,
        centerY - dialRadius * 0.46,
        dialRadius * 0.19,
        9,
        elapsed * 0.22,
        { alpha: 0.24, tone: "brass" }
      );
    },

    drawPendulumSilhouette(ctx, state) {
      const metrics = PendulumGeometry.getMetrics(state);
      const {
        pivotX,
        pivotY,
        rodLength,
        swingAngle,
        bobRadius,
        rodWidth,
        mountR,
        slotTop,
        slotBottom,
        nodeRadius: nodeR,
      } = metrics;

      ctx.save();
      ctx.translate(pivotX, pivotY);

      // Fixed top pivot mount bracket
      ctx.beginPath();
      ctx.arc(0, 0, mountR, 0, Math.PI * 2);
      const mountGrad = ctx.createRadialGradient(-mountR * 0.3, -mountR * 0.3, 1, 0, 0, mountR);
      mountGrad.addColorStop(0, "#fff2cf");
      mountGrad.addColorStop(0.55, CONFIG.palette.brassMid);
      mountGrad.addColorStop(1, CONFIG.palette.brassShadow);
      ctx.fillStyle = mountGrad;
      ctx.fill();
      ctx.strokeStyle = CONFIG.palette.brassLight;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.rotate(swingAngle);

      // Soft drop shadow for pendulum assembly
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 6;

      // Metallic pendulum rod
      const rodGrad = ctx.createLinearGradient(-rodWidth * 0.5, 0, rodWidth * 0.5, 0);
      rodGrad.addColorStop(0, CONFIG.palette.brassShadow);
      rodGrad.addColorStop(0.28, CONFIG.palette.brassLight);
      rodGrad.addColorStop(0.6, CONFIG.palette.brassMid);
      rodGrad.addColorStop(1, CONFIG.palette.brassShadow);

      ctx.fillStyle = rodGrad;
      ctx.beginPath();
      ctx.roundRect(-rodWidth * 0.5, 0, rodWidth, rodLength, rodWidth * 0.4);
      ctx.fill();
      ctx.restore();

      // Recessed dark guide slot along rod for sliding nodes
      ctx.fillStyle = "rgba(12, 8, 5, 0.88)";
      ctx.beginPath();
      ctx.roundRect(-rodWidth * 0.24, slotTop, rodWidth * 0.48, slotBottom - slotTop, 3);
      ctx.fill();
      ctx.strokeStyle = "rgba(244, 220, 158, 0.3)";
      ctx.lineWidth = 0.8;
      ctx.stroke();

      // Graduated calibration ticks along the slot
      ctx.strokeStyle = "rgba(244, 220, 158, 0.42)";
      ctx.lineWidth = 1;
      const tickCount = 8;
      for (let i = 0; i <= tickCount; i++) {
        const ty = slotTop + ((slotBottom - slotTop) * i) / tickCount;
        const halfLen = i % 2 === 0 ? rodWidth * 0.85 : rodWidth * 0.58;
        ctx.beginPath();
        ctx.moveTo(-halfLen, ty);
        ctx.lineTo(-rodWidth * 0.38, ty);
        ctx.moveTo(rodWidth * 0.38, ty);
        ctx.lineTo(halfLen, ty);
        ctx.stroke();
      }

      // Interactive sliding nodes (2 in Level 1, 4 in Level 2)
      const activeCount = state.currentLevel === 2 ? 4 : 2;
      state.nodes.slice(0, activeCount).forEach((node, index) => {
        const ny = slotTop + (slotBottom - slotTop) * node.pos;
        const isSelected = index === state.selectedNodeIndex;
        const isHovered = index === state.hoveredNodeIndex;
        const isDragging = index === state.draggingNodeIndex;
        const scale = isDragging ? 1.12 : isHovered ? 1.06 : 1;

        ctx.save();
        ctx.translate(0, ny);
        ctx.scale(scale, scale);

        // Selection ring
        if (isSelected) {
          ctx.beginPath();
          ctx.arc(0, 0, nodeR * 1.48, 0, Math.PI * 2);
          ctx.strokeStyle = node.rim;
          ctx.lineWidth = 1.6;
          ctx.setLineDash([4, 3]);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Collar clamp gripping the rod
        ctx.fillStyle = "rgba(24, 17, 11, 0.92)";
        ctx.strokeStyle = isSelected ? node.rim : CONFIG.palette.brassMid;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(-nodeR * 1.15, -nodeR * 0.52, nodeR * 2.3, nodeR * 1.04, 4);
        ctx.fill();
        ctx.stroke();

        // Outer halo glow (pulsing brighter on active/selected node)
        const pulseGlow = isSelected ? 1.35 + Math.sin(state.elapsed * 5) * 0.12 : isDragging ? 1.38 : 1.18;
        ctx.beginPath();
        ctx.arc(0, 0, nodeR * pulseGlow, 0, Math.PI * 2);
        ctx.fillStyle = node.glow;
        ctx.fill();

        // Node jewel body
        const nodeGrad = ctx.createRadialGradient(
          -nodeR * 0.28,
          -nodeR * 0.28,
          nodeR * 0.12,
          0,
          0,
          nodeR
        );
        nodeGrad.addColorStop(0, "#ffffff");
        nodeGrad.addColorStop(0.32, node.rim);
        nodeGrad.addColorStop(0.85, node.color);
        nodeGrad.addColorStop(1, "rgba(18, 12, 7, 0.9)");

        ctx.beginPath();
        ctx.arc(0, 0, nodeR, 0, Math.PI * 2);
        ctx.fillStyle = nodeGrad;
        ctx.fill();
        ctx.strokeStyle = isSelected ? "#ffffff" : node.rim;
        ctx.lineWidth = isSelected ? 2 : 1.6;
        ctx.stroke();

        // Crisp node label
        ctx.fillStyle = "#16100a";
        ctx.font = `700 ${Math.max(9, Math.floor(nodeR * 0.95))}px "Cinzel", Georgia, serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(node.id, 0, 0.5);

        ctx.restore();
      });

      // Detailed brass pendulum weight (bob)
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.65)";
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 6;

      const bobGrad = ctx.createRadialGradient(
        -bobRadius * 0.3,
        rodLength - bobRadius * 0.3,
        bobRadius * 0.1,
        0,
        rodLength,
        bobRadius
      );
      bobGrad.addColorStop(0, "#fff8de");
      bobGrad.addColorStop(0.35, CONFIG.palette.brassLight);
      bobGrad.addColorStop(0.75, CONFIG.palette.brassMid);
      bobGrad.addColorStop(1, CONFIG.palette.brassShadow);

      ctx.beginPath();
      ctx.arc(0, rodLength, bobRadius, 0, Math.PI * 2);
      ctx.fillStyle = bobGrad;
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.strokeStyle = "#fff0c4";
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Concentric engraved rings on the brass bob
      ctx.beginPath();
      ctx.arc(0, rodLength, bobRadius * 0.7, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(74, 52, 18, 0.6)";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, rodLength, bobRadius * 0.32, 0, Math.PI * 2);
      ctx.fillStyle = CONFIG.palette.copper;
      ctx.fill();
      ctx.strokeStyle = CONFIG.palette.brassLight;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.restore();

      // Central pivot pin rivet on top
      ctx.beginPath();
      ctx.arc(0, 0, mountR * 0.42, 0, Math.PI * 2);
      ctx.fillStyle = "#1a120a";
      ctx.fill();
      ctx.strokeStyle = CONFIG.palette.brassLight;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.restore();
    },

    drawPocketwatchDial(ctx, state) {
      const { centerX, centerY, dialRadius } = state;

      ctx.save();
      ctx.translate(centerX, centerY);

      // Main brass bezel ring
      const bezelGrad = ctx.createLinearGradient(
        -dialRadius,
        -dialRadius,
        dialRadius,
        dialRadius
      );
      bezelGrad.addColorStop(0, CONFIG.palette.brassLight);
      bezelGrad.addColorStop(0.32, CONFIG.palette.brassMid);
      bezelGrad.addColorStop(0.7, CONFIG.palette.brassDeep);
      bezelGrad.addColorStop(1, CONFIG.palette.brassMid);

      ctx.beginPath();
      ctx.arc(0, 0, dialRadius, 0, Math.PI * 2);
      ctx.strokeStyle = bezelGrad;
      ctx.lineWidth = Math.max(4, dialRadius * 0.036);
      ctx.stroke();

      // Inner delicate gold ring
      ctx.beginPath();
      ctx.arc(0, 0, dialRadius * 0.93, 0, Math.PI * 2);
      ctx.strokeStyle = CONFIG.palette.goldLineStrong;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // 60 minute tick marks
      for (let i = 0; i < 60; i++) {
        const angle = (i * Math.PI) / 30 - Math.PI / 2;
        const isHour = i % 5 === 0;
        const rOuter = dialRadius * 0.91;
        const rInner = isHour ? dialRadius * 0.83 : dialRadius * 0.875;

        ctx.beginPath();
        ctx.moveTo(Math.cos(angle) * rInner, Math.sin(angle) * rInner);
        ctx.lineTo(Math.cos(angle) * rOuter, Math.sin(angle) * rOuter);
        ctx.strokeStyle = isHour
          ? CONFIG.palette.brassLight
          : CONFIG.palette.goldLine;
        ctx.lineWidth = isHour ? 2 : 1;
        ctx.stroke();
      }

      // Roman numerals
      const numRadius = dialRadius * 0.74;
      const fontSize = Math.max(12, Math.floor(dialRadius * 0.088));
      ctx.font = `600 ${fontSize}px "Cinzel", Georgia, serif`;
      ctx.fillStyle = "rgba(243, 230, 201, 0.78)";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      CONFIG.romanNumerals.forEach((numeral, index) => {
        const angle = (index * Math.PI) / 6 - Math.PI / 2;
        ctx.fillText(
          numeral,
          Math.cos(angle) * numRadius,
          Math.sin(angle) * numRadius
        );
      });

      ctx.restore();
    },

    drawGlassSheen(ctx, state) {
      const { centerX, centerY, dialRadius } = state;

      ctx.save();
      ctx.beginPath();
      ctx.arc(centerX, centerY, dialRadius * 0.96, 0, Math.PI * 2);
      ctx.clip();

      const sheenGrad = ctx.createLinearGradient(
        centerX - dialRadius,
        centerY - dialRadius,
        centerX + dialRadius * 0.35,
        centerY + dialRadius * 0.25
      );
      sheenGrad.addColorStop(0, "rgba(255, 248, 224, 0.09)");
      sheenGrad.addColorStop(0.35, "rgba(255, 248, 224, 0.025)");
      sheenGrad.addColorStop(0.5, "rgba(255, 248, 224, 0)");

      ctx.fillStyle = sheenGrad;
      ctx.fillRect(
        centerX - dialRadius,
        centerY - dialRadius,
        dialRadius * 2,
        dialRadius * 2
      );
      ctx.restore();
    },
  };

  /* ------------------------------------------------------------------------
   * Lightweight Particle System (Sparks, Jump & Landing Dust)
   * --------------------------------------------------------------------- */
  const ParticleSystem = {
    items: [],
    gearSparkTimer: 0,

    burst(x, y, color, count = 6) {
      for (let i = 0; i < count; i++) {
        if (this.items.length >= 60) this.items.shift();
        const angle = -Math.PI * Math.random();
        const speed = 40 + Math.random() * 90;
        this.items.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 20,
          life: 0.35 + Math.random() * 0.25,
          maxLife: 0.6,
          size: 1.8 + Math.random() * 2,
          color,
        });
      }
    },

    update(delta) {
      this.gearSparkTimer += delta;
      if (this.gearSparkTimer >= 0.35 && State.dialRadius > 0) {
        this.gearSparkTimer = 0;
        const side = Math.random() < 0.5 ? -1 : 1;
        const sx = State.centerX + side * State.dialRadius * 0.56;
        const sy = State.centerY + (Math.random() - 0.5) * State.dialRadius * 0.7;
        this.burst(sx, sy, "#fbbf24", 2);
      }

      for (let i = this.items.length - 1; i >= 0; i--) {
        const pt = this.items[i];
        pt.x += pt.vx * delta;
        pt.y += pt.vy * delta;
        pt.vy += 180 * delta;
        pt.life -= delta;
        if (pt.life <= 0) {
          this.items.splice(i, 1);
        }
      }
    },

    render(ctx) {
      if (this.items.length === 0) return;
      ctx.save();
      this.items.forEach((pt) => {
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();
    },
  };

  /* ------------------------------------------------------------------------
   * Web Audio Sound Feedback
   * --------------------------------------------------------------------- */
  const SoundFX = {
    ctx: null,
    muted: false,
    tickTimer: 0,
    tickAlt: false,
    gearTimer: 0,
    lastSlideTime: 0,

    ensureContext() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    },

    toggleMute() {
      this.muted = !this.muted;
      const btn = document.getElementById("muteBtn");
      if (btn) {
        btn.textContent = this.muted ? "Sound: Muted" : "Sound: On";
      }
    },

    tone(freq, duration, type = "sine", gainVal = 0.08, delay = 0) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    },

    playSlide() {
      const now = performance.now();
      if (now - this.lastSlideTime < 90) return;
      this.lastSlideTime = now;
      this.tone(420, 0.045, "triangle", 0.022);
    },

    updateAmbient(delta) {
      if (this.muted || State.mode !== "level1") return;
      this.tickTimer += delta;
      if (this.tickTimer >= 1.0) {
        this.tickTimer -= 1.0;
        this.tickAlt = !this.tickAlt;
        this.tone(this.tickAlt ? 880 : 740, 0.035, "square", 0.016);
      }

      this.gearTimer += delta;
      if (this.gearTimer >= 0.45) {
        this.gearTimer -= 0.45;
        this.tone(140, 0.06, "triangle", 0.012);
      }
    },

    play(name) {
      if (this.muted) return;
      if (name === "jump") {
        this.tone(320, 0.12, "triangle", 0.06);
      } else if (name === "land") {
        this.tone(150, 0.09, "sine", 0.055);
      } else if (name === "unlock") {
        this.tone(523.25, 0.18, "sine", 0.07, 0);
        this.tone(659.25, 0.24, "sine", 0.07, 0.09);
      } else if (name === "win") {
        this.tone(523.25, 0.18, "triangle", 0.08, 0);
        this.tone(659.25, 0.18, "triangle", 0.08, 0.1);
        this.tone(783.99, 0.34, "triangle", 0.09, 0.2);
      } else if (name === "lose") {
        this.tone(240, 0.22, "sawtooth", 0.05, 0);
        this.tone(165, 0.32, "sawtooth", 0.05, 0.14);
      }
    },
  };

  /* ------------------------------------------------------------------------
   * Level 2: Dynamic Tempo Shifting System
   * --------------------------------------------------------------------- */
  const TempoShiftSystem = {
    patterns: [
      { name: "Adagio", mult: 0.75 },
      { name: "Andante", mult: 1.0 },
      { name: "Allegro", mult: 1.22 },
      { name: "Presto", mult: 1.38 },
    ],
    currentPattern: "Andante",
    currentMultiplier: 1.0,
    targetMultiplier: 1.0,
    timer: 5.0,

    reset() {
      this.currentPattern = "Andante";
      this.currentMultiplier = 1.0;
      this.targetMultiplier = 1.0;
      this.timer = 5.0;
    },

    update(delta) {
      if (State.currentLevel !== 2 || State.mode !== "level1") {
        this.currentMultiplier = 1.0;
        return;
      }

      this.timer -= delta;
      if (this.timer <= 0) {
        const next = this.patterns[Math.floor(Math.random() * this.patterns.length)];
        this.currentPattern = next.name;
        this.targetMultiplier = next.mult;
        this.timer = 4.5 + Math.random() * 3.0;
      }

      this.currentMultiplier +=
        (this.targetMultiplier - this.currentMultiplier) * (1 - Math.exp(-2.8 * delta));
    },
  };

  /* ------------------------------------------------------------------------
   * Level 2: Slipping Mainspring Hazards
   * --------------------------------------------------------------------- */
  const SpringHazardSystem = {
    springs: [
      { yOffset: -0.22, speed: 1.35, phase: 0, state: "idle", timer: 1.6, progress: 0, dir: 1 },
      { yOffset: 0.18, speed: 1.75, phase: 2.4, state: "idle", timer: 2.8, progress: 1, dir: -1 },
    ],

    reset() {
      this.springs[0].state = "idle";
      this.springs[0].timer = 1.6;
      this.springs[0].progress = 0;
      this.springs[0].dir = 1;
      this.springs[1].state = "idle";
      this.springs[1].timer = 2.8;
      this.springs[1].progress = 1;
      this.springs[1].dir = -1;
    },

    getWorldBounds(spring, state) {
      const span = state.dialRadius * 1.45;
      const startX = state.centerX - span * 0.5;
      const x = startX + spring.progress * span;
      const y = state.centerY + spring.yOffset * state.dialRadius;
      const radius = Math.max(13, state.dialRadius * 0.068);
      return { x, y, radius, startX, endX: startX + span };
    },

    update(delta) {
      if (State.currentLevel !== 2 || State.mode !== "level1") return;

      const p = State.player;
      this.springs.forEach((s) => {
        s.phase += delta * 8;
        s.timer -= delta;

        if (s.state === "idle" && s.timer <= 0) {
          s.state = "warning";
          s.timer = 1.1; // Fair telegraph before slipping
        } else if (s.state === "warning" && s.timer <= 0) {
          s.state = "slipping";
        } else if (s.state === "slipping") {
          s.progress += s.dir * s.speed * delta;
          if (s.progress >= 1 || s.progress <= 0) {
            s.progress = Math.max(0, Math.min(1, s.progress));
            s.dir *= -1;
            s.state = "idle";
            s.timer = 1.4 + Math.random() * 0.8;
          }

          // Check player collision with active slipping coil
          const b = this.getWorldBounds(s, State);
          if (p.initialized && Math.hypot(p.x - b.x, p.y - b.y) < p.radius + b.radius * 0.82) {
            Level1System.gameOver();
          }
        }
      });
    },

    render(ctx, state) {
      this.springs.forEach((s) => {
        const b = this.getWorldBounds(s, state);

        // Warning telegraph track
        if (s.state === "warning" || s.state === "slipping") {
          const pulse = 0.5 + 0.5 * Math.sin(state.elapsed * 14);
          ctx.save();
          ctx.strokeStyle =
            s.state === "warning"
              ? `rgba(245, 158, 11, ${0.35 + pulse * 0.45})`
              : "rgba(239, 68, 68, 0.45)";
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 6]);
          ctx.beginPath();
          ctx.moveTo(b.startX, b.y);
          ctx.lineTo(b.endX, b.y);
          ctx.stroke();
          ctx.restore();
        }

        // Animated mainspring coil
        ctx.save();
        ctx.translate(b.x, b.y);

        // Danger / warning aura
        if (s.state === "slipping") {
          ctx.beginPath();
          ctx.arc(0, 0, b.radius * 1.45, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(239, 68, 68, 0.28)";
          ctx.fill();
        } else if (s.state === "warning") {
          const warnPulse = 0.2 + 0.2 * Math.sin(state.elapsed * 14);
          ctx.beginPath();
          ctx.arc(0, 0, b.radius * 1.4, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(245, 158, 11, ${warnPulse})`;
          ctx.fill();
        }

        // Spiral spring coil
        ctx.strokeStyle = s.state === "slipping" ? "#fca5a5" : CONFIG.palette.copper;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        const turns = 2.6;
        const steps = 28;
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const ang = t * Math.PI * 2 * turns + s.phase * (s.state === "slipping" ? 1 : 0.2);
          const r = b.radius * (0.22 + 0.78 * t);
          const px = Math.cos(ang) * r;
          const py = Math.sin(ang) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();

        // Center rivet
        ctx.beginPath();
        ctx.arc(0, 0, b.radius * 0.26, 0, Math.PI * 2);
        ctx.fillStyle = s.state === "warning" ? "#fbbf24" : "#ef4444";
        ctx.fill();

        ctx.restore();
      });
    },
  };

  /* ------------------------------------------------------------------------
   * Persistent Progress & High-Score System (localStorage)
   * --------------------------------------------------------------------- */
  const ProgressSystem = {
    STORAGE_KEY: "chronoGearProgress_v1",
    data: {
      completedLevels: [],
      bestTime: null,
      attempts: 0,
      wins: 0,
      level2Unlocked: false,
    },

    load() {
      try {
        const raw = window.localStorage.getItem(this.STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          this.data = {
            completedLevels: Array.isArray(parsed.completedLevels) ? parsed.completedLevels : [],
            bestTime: typeof parsed.bestTime === "number" ? parsed.bestTime : null,
            attempts: Number(parsed.attempts) || 0,
            wins: Number(parsed.wins) || 0,
            level2Unlocked: Boolean(parsed.level2Unlocked),
          };
        }
      } catch (_) {
        // Ignore storage errors in restricted environments
      }
      State.level2Unlocked = this.data.level2Unlocked;
      this.render();
    },

    save() {
      try {
        window.localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.data));
      } catch (_) {}
    },

    recordAttempt() {
      this.data.attempts += 1;
      this.save();
      this.render();
    },

    recordWin(levelNum, timeSeconds) {
      this.data.wins += 1;
      if (!this.data.completedLevels.includes(levelNum)) {
        this.data.completedLevels.push(levelNum);
      }
      if (levelNum === 1) {
        this.data.level2Unlocked = true;
      }
      if (this.data.bestTime === null || timeSeconds < this.data.bestTime) {
        this.data.bestTime = timeSeconds;
      }
      this.save();
      this.render();
    },

    clear() {
      if (!window.confirm("Clear all saved Chrono Gear progress and best times?")) {
        return;
      }
      this.data = {
        completedLevels: [],
        bestTime: null,
        attempts: 0,
        wins: 0,
        level2Unlocked: false,
      };
      State.level2Unlocked = false;
      this.save();
      this.render();
      LevelSelectUI.refresh();
    },

    render() {
      const summaryEl = document.getElementById("progressSummary");
      const statsEl = document.getElementById("progressStats");
      if (summaryEl) {
        const best = this.data.bestTime !== null ? `${this.data.bestTime.toFixed(1)}s` : "--";
        summaryEl.textContent = `Completed: ${this.data.completedLevels.length}/2 • Best Time: ${best}`;
      }
      if (statsEl) {
        statsEl.textContent = `Attempts: ${this.data.attempts} • Completions: ${this.data.wins}`;
      }
    },
  };

  /* ------------------------------------------------------------------------
   * Level 1 & 2: Playable Puzzle Stages
   * --------------------------------------------------------------------- */
  const Level1System = {
    getDangerZoneY(state) {
      return state.height - 28;
    },
    getStartPad(state) {
      const rects = PlatformSystem.getRects(state);
      const leftPlat = rects[0];
      return {
        x: Math.max(44, leftPlat.x - 42),
        y: leftPlat.ry + 8,
      };
    },

    getExitDoor(state) {
      const rects = PlatformSystem.getRects(state);
      const rightPlat = rects[1];
      const w = Math.max(36, state.dialRadius * 0.19);
      const h = Math.max(54, state.dialRadius * 0.3);
      return {
        x: Math.min(state.width - w, rightPlat.x + rightPlat.width + 44),
        y: rightPlat.ry + 8,
        width: w,
        height: h,
      };
    },

    start(levelNum = 1) {
      State.currentLevel = levelNum;
      State.mode = "level1";
      State.paused = false;
      State.levelElapsed = 0;
      State.syncTolerance = levelNum === 2 ? 0.09 : 0.14;
      ProgressSystem.recordAttempt();
      this.reset();

      const titleEl = document.querySelector(".hud-title");
      const instEl = document.querySelector(".hud-instructions");
      if (titleEl) {
        titleEl.textContent = levelNum === 2 ? "Level 2: Twin Escapement" : "Level 1: First Tick";
      }
      if (instEl) {
        instEl.textContent =
          levelNum === 2
            ? "Nodes: Drag / 1-4 / A,D • Move: J/L • Jump: W/Space"
            : "Nodes: Drag / 1-2 / A,D • Move: J/L • Jump: W/Space";
      }

      document.getElementById("menuOverlay")?.classList.add("hidden");
      document.getElementById("levelHud")?.classList.remove("hidden");
      document.getElementById("touchControls")?.classList.remove("hidden");
      document.getElementById("levelCompleteOverlay")?.classList.add("hidden");
      document.getElementById("gameOverOverlay")?.classList.add("hidden");
      document.getElementById("pauseOverlay")?.classList.add("hidden");
      const pauseBtn = document.getElementById("pauseBtn");
      if (pauseBtn) pauseBtn.textContent = "Pause";
    },

    togglePause() {
      if (State.mode !== "level1") return;
      State.paused = !State.paused;
      if (State.paused) {
        State.playerKeys.left = false;
        State.playerKeys.right = false;
        State.playerKeys.jump = false;
        State.keysHeld.left = false;
        State.keysHeld.right = false;
      }
      const pauseBtn = document.getElementById("pauseBtn");
      if (pauseBtn) pauseBtn.textContent = State.paused ? "Resume" : "Pause";
      document.getElementById("pauseOverlay")?.classList.toggle("hidden", !State.paused);
    },

    reset() {
      State.nodes[0].pos = 0.18;
      State.nodes[0].targetPos = 0.18;
      State.nodes[1].pos = 0.42;
      State.nodes[1].targetPos = 0.42;
      State.nodes[2].pos = 0.66;
      State.nodes[2].targetPos = 0.66;
      State.nodes[3].pos = 0.88;
      State.nodes[3].targetPos = 0.88;
      State.selectedNodeIndex = 0;
      State.cadenceSynced = false;
      State.playerKeys.left = false;
      State.playerKeys.right = false;
      State.playerKeys.jump = false;
      State.keysHeld.left = false;
      State.keysHeld.right = false;
      TempoShiftSystem.reset();
      SpringHazardSystem.reset();
      const rects = PlatformSystem.getRects(State);
      if (rects.length > 0) {
        PlayerSystem.spawnOnPlatform(rects[0]);
      }
      this.updateHUD();
    },

    complete() {
      State.mode = "complete";
      State.level2Unlocked = true;
      ProgressSystem.recordWin(State.currentLevel, State.levelElapsed);
      ParticleSystem.burst(State.player.x, State.player.y, "#5eead4", 16);
      SoundFX.play("win");
      const replayBtn = document.getElementById("replayLevelBtn");
      const descEl = document.querySelector("#levelCompleteOverlay .complete-desc");
      if (replayBtn) {
        replayBtn.textContent = State.currentLevel === 2 ? "Replay Level 2" : "Replay Level 1";
      }
      if (descEl) {
        descEl.textContent =
          State.currentLevel === 2
            ? "You mastered the Twin Escapement, evaded the mainsprings, and unlocked the brass exit."
            : "You aligned the pendulum cadence and reached the brass exit door.";
      }
      document.getElementById("touchControls")?.classList.add("hidden");
      document.getElementById("levelCompleteOverlay")?.classList.remove("hidden");
    },

    gameOver() {
      State.mode = "gameover";
      State.player.damageFlash = 1;
      ParticleSystem.burst(State.player.x, State.player.y, "#ef4444", 12);
      SoundFX.play("lose");
      document.getElementById("touchControls")?.classList.add("hidden");
      const retryBtn = document.getElementById("retryLevelBtn");
      const descEl = document.querySelector("#gameOverOverlay .complete-desc");
      if (retryBtn) {
        retryBtn.textContent = State.currentLevel === 2 ? "Replay Level 2" : "Replay";
      }
      if (descEl) {
        descEl.textContent =
          State.currentLevel === 2
            ? "You were caught by a slipping mainspring or fell below the escapement mechanism."
            : "You fell into the danger zone below the pocketwatch mechanism.";
      }
      document.getElementById("gameOverOverlay")?.classList.remove("hidden");
    },

    backToMenu() {
      State.mode = "menu";
      State.paused = false;
      document.getElementById("levelHud")?.classList.add("hidden");
      document.getElementById("touchControls")?.classList.add("hidden");
      document.getElementById("levelCompleteOverlay")?.classList.add("hidden");
      document.getElementById("gameOverOverlay")?.classList.add("hidden");
      document.getElementById("pauseOverlay")?.classList.add("hidden");
      document.getElementById("menuOverlay")?.classList.remove("hidden");
    },

    updateHUD() {
      const badge = document.getElementById("syncBadge");
      const statusEl = document.getElementById("playerStatusBadge");
      const cadenceEl = document.getElementById("cadenceReadout");
      const hazardEl = document.getElementById("hazardWarningBadge");

      if (statusEl) {
        statusEl.textContent = State.player.grounded ? "Status: Grounded" : "Status: Airborne";
      }

      if (cadenceEl) {
        const count = State.currentLevel === 2 ? 4 : 2;
        cadenceEl.textContent = State.platforms
          .slice(0, count)
          .map((p) => `${p.id}: ${p.freq.toFixed(2)}Hz (${Math.round(p.freq * 60)} BPM)`)
          .join(" • ");
      }

      if (hazardEl) {
        if (State.currentLevel === 2) {
          hazardEl.classList.remove("hidden", "warning", "danger");
          const hasSlip = SpringHazardSystem.springs.some((s) => s.state === "slipping");
          const hasWarn = SpringHazardSystem.springs.some((s) => s.state === "warning");
          if (hasSlip) {
            hazardEl.textContent = "Spring Active!";
            hazardEl.classList.add("danger");
          } else if (hasWarn) {
            hazardEl.textContent = "Spring Warning!";
            hazardEl.classList.add("warning");
          } else {
            hazardEl.textContent = "Springs: Safe";
          }
        } else {
          hazardEl.classList.add("hidden");
        }
      }

      if (!badge) return;
      const tempoPrefix =
        State.currentLevel === 2
          ? `Tempo: ${TempoShiftSystem.currentPattern} (${TempoShiftSystem.currentMultiplier.toFixed(2)}x) · `
          : "";
      if (State.cadenceSynced) {
        badge.textContent = `${tempoPrefix}Sync: Matched! Exit Open`;
        badge.classList.add("synced");
      } else if (State.currentLevel === 2) {
        badge.textContent = `${tempoPrefix}Sync: ${State.syncedCount}/4 Nodes`;
        badge.classList.remove("synced");
      } else {
        badge.textContent = `${tempoPrefix}Sync: Adjusting`;
        badge.classList.remove("synced");
      }
    },

    render(ctx, state) {
      const start = this.getStartPad(state);
      const exit = this.getExitDoor(state);

      // Start marker
      ctx.save();
      ctx.fillStyle = "rgba(18, 13, 9, 0.86)";
      ctx.strokeStyle = CONFIG.palette.brassMid;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(start.x - 24, start.y - 10, 48, 20, 5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = CONFIG.palette.brassLight;
      ctx.font = '600 10px "Cinzel", Georgia, serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("START", start.x, start.y);
      ctx.restore();

      // Arched brass exit door
      ctx.save();
      const unlocked = state.cadenceSynced;
      ctx.shadowColor = unlocked ? "rgba(94, 234, 212, 0.55)" : "rgba(0, 0, 0, 0.65)";
      ctx.shadowBlur = unlocked ? 18 : 10;

      ctx.fillStyle = unlocked ? "rgba(18, 66, 62, 0.92)" : "rgba(22, 16, 11, 0.92)";
      ctx.strokeStyle = unlocked ? "#5eead4" : CONFIG.palette.brassMid;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(
        exit.x - exit.width * 0.5,
        exit.y - exit.height,
        exit.width,
        exit.height,
        [exit.width * 0.5, exit.width * 0.5, 4, 4]
      );
      ctx.fill();
      ctx.stroke();

      ctx.shadowColor = "transparent";
      ctx.fillStyle = unlocked ? "#99f6e4" : CONFIG.palette.ivory;
      ctx.font = '600 9px "Cinzel", Georgia, serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(unlocked ? "EXIT" : "LOCKED", exit.x, exit.y - exit.height * 0.42);
      ctx.restore();

      // Danger zone indicator along the bottom
      const dangerY = this.getDangerZoneY(state);
      ctx.save();
      const dzGrad = ctx.createLinearGradient(0, dangerY, 0, state.height);
      dzGrad.addColorStop(0, "rgba(217, 95, 67, 0.25)");
      dzGrad.addColorStop(1, "rgba(120, 32, 18, 0.75)");
      ctx.fillStyle = dzGrad;
      ctx.fillRect(0, dangerY, state.width, state.height - dangerY);
      ctx.strokeStyle = "rgba(245, 158, 122, 0.55)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, dangerY);
      ctx.lineTo(state.width, dangerY);
      ctx.stroke();
      ctx.restore();
    },
  };

  /* ------------------------------------------------------------------------
   * Screen Transition Helper
   * --------------------------------------------------------------------- */
  const ScreenTransition = {
    busy: false,

    run(callback) {
      const veil = document.getElementById("screenFade");
      if (!veil || this.busy) {
        callback();
        return;
      }
      this.busy = true;
      veil.classList.add("active");
      window.setTimeout(() => {
        callback();
        window.requestAnimationFrame(() => {
          veil.classList.remove("active");
          this.busy = false;
        });
      }, 170);
    },
  };

  /* ------------------------------------------------------------------------
   * Level Selection UI
   * --------------------------------------------------------------------- */
  const LevelSelectUI = {
    open() {
      ScreenTransition.run(() => {
        this.refresh();
        document.getElementById("menuOverlay")?.classList.add("hidden");
        document.getElementById("levelSelectOverlay")?.classList.remove("hidden");
      });
    },

    close() {
      ScreenTransition.run(() => {
        document.getElementById("levelSelectOverlay")?.classList.add("hidden");
        document.getElementById("menuOverlay")?.classList.remove("hidden");
      });
    },

    refresh() {
      const card2 = document.getElementById("level2Card");
      const badge2 = document.getElementById("level2StatusBadge");
      const play2 = document.getElementById("playLevel2Btn");
      if (!card2 || !badge2 || !play2) return;

      if (State.level2Unlocked) {
        card2.classList.remove("locked");
        badge2.textContent = "Unlocked";
        badge2.classList.remove("locked");
        badge2.classList.add("unlocked");
        play2.disabled = false;
        play2.textContent = "Play";
        play2.classList.remove("btn-secondary");
        play2.classList.add("btn-primary");
      } else {
        card2.classList.add("locked");
        badge2.textContent = "Locked";
        badge2.classList.remove("unlocked");
        badge2.classList.add("locked");
        play2.disabled = true;
        play2.textContent = "Locked";
      }
    },
  };

  /* ------------------------------------------------------------------------
   * Main Menu & Level 1 UI Wiring
   * --------------------------------------------------------------------- */
  const MenuUI = {
    init() {
      const startBtn = document.getElementById("startGameBtn");
      const levelBtn = document.getElementById("levelSelectBtn");

      if (startBtn) {
        startBtn.addEventListener("click", () => ScreenTransition.run(() => Level1System.start(1)));
      }

      if (levelBtn) {
        levelBtn.addEventListener("click", () => LevelSelectUI.open());
      }

      document.getElementById("levelSelectBackBtn")?.addEventListener("click", () => LevelSelectUI.close());
      document.getElementById("playLevel1Btn")?.addEventListener("click", () => {
        ScreenTransition.run(() => {
          document.getElementById("levelSelectOverlay")?.classList.add("hidden");
          Level1System.start(1);
        });
      });
      document.getElementById("playLevel2Btn")?.addEventListener("click", () => {
        if (State.level2Unlocked) {
          ScreenTransition.run(() => {
            document.getElementById("levelSelectOverlay")?.classList.add("hidden");
            Level1System.start(2);
          });
        }
      });

      document.getElementById("clearProgressBtn")?.addEventListener("click", () => ProgressSystem.clear());
      document.getElementById("muteBtn")?.addEventListener("click", () => SoundFX.toggleMute());
      document.getElementById("pauseBtn")?.addEventListener("click", () => Level1System.togglePause());
      document.getElementById("resumeGameBtn")?.addEventListener("click", () => Level1System.togglePause());
      document.getElementById("pauseRestartBtn")?.addEventListener("click", () => Level1System.start(State.currentLevel));
      document.getElementById("pauseMenuBtn")?.addEventListener("click", () => Level1System.backToMenu());
      document.getElementById("resetLevelBtn")?.addEventListener("click", () => Level1System.start(State.currentLevel));

      window.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && State.mode === "level1") {
          Level1System.togglePause();
        }
      });

      const bindHold = (id, key) => {
        const el = document.getElementById(id);
        if (!el) return;
        const set = (val) => {
          if (!State.paused) State.playerKeys[key] = val;
        };
        el.addEventListener("pointerdown", (e) => {
          e.preventDefault();
          set(true);
        });
        el.addEventListener("pointerup", () => set(false));
        el.addEventListener("pointerleave", () => set(false));
        el.addEventListener("pointercancel", () => set(false));
      };
      bindHold("touchLeftBtn", "left");
      bindHold("touchRightBtn", "right");
      bindHold("touchJumpBtn", "jump");
      document.getElementById("backToMenuBtn")?.addEventListener("click", () => Level1System.backToMenu());
      document.getElementById("replayLevelBtn")?.addEventListener("click", () => Level1System.start(State.currentLevel));
      document.getElementById("completeMenuBtn")?.addEventListener("click", () => Level1System.backToMenu());
      document.getElementById("retryLevelBtn")?.addEventListener("click", () => Level1System.start(State.currentLevel));
      document.getElementById("gameOverMenuBtn")?.addEventListener("click", () => Level1System.backToMenu());
    },
  };

  /* ------------------------------------------------------------------------
   * Animation Loop
   * --------------------------------------------------------------------- */
  function frame(timestamp) {
    if (!State.lastTimestamp) {
      State.lastTimestamp = timestamp;
    }

    const rawDelta = (timestamp - State.lastTimestamp) / 1000;
    const delta = Math.min(Math.max(rawDelta, 0), CONFIG.maxDeltaSeconds);
    State.lastTimestamp = timestamp;

    // Pause all simulation (gears, pendulum, platforms, player, hazards) when paused or on end overlays
    if (!State.paused && State.mode !== "complete" && State.mode !== "gameover") {
      State.elapsed += delta;
      if (State.mode === "level1") {
        State.levelElapsed += delta;
      }
      TempoShiftSystem.update(delta);
      NodeController.update(delta);
      PlatformSystem.update(delta);
      PlayerSystem.update(delta);
      SpringHazardSystem.update(delta);
      ParticleSystem.update(delta);
      SoundFX.updateAmbient(delta);
    }
    ThemeRenderer.render(CanvasManager.ctx, State);
    State.rafId = window.requestAnimationFrame(frame);
  }

  /* ------------------------------------------------------------------------
   * Bootstrap
   * --------------------------------------------------------------------- */
  function init() {
    CanvasManager.init(CONFIG.canvasId);
    NodeController.init(CanvasManager.canvas);
    PlayerSystem.init();
    MenuUI.init();
    ProgressSystem.load();
    State.rafId = window.requestAnimationFrame(frame);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
