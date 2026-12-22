/**
 * Chrono Gear – The Pendulum Puzzle
 * Modular Canvas Shell & Steampunk Pocketwatch Backdrop
 *
 * Note: Gameplay mechanics are intentionally not implemented yet.
 * This module sets up the responsive DPR-aware canvas, animation loop,
 * and ambient steampunk pocketwatch visual theme.
 */

(function ChronoGearBootstrap() {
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
      ivorySoft: "rgba(243, 230, 201, 0.58)",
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
    // Interactive pendulum nodes state
    nodes: [
      { id: "A", pos: 0.28, targetPos: 0.28, color: "#5eead4", rim: "#99f6e4" },
      { id: "B", pos: 0.7, targetPos: 0.7, color: "#fbbf24", rim: "#fde68a" },
    ],
    nodeMinGap: 0.16,
    selectedNodeIndex: 0,
    hoveredNodeIndex: -1,
    draggingNodeIndex: -1,
    keysHeld: { left: false, right: false },
    // Platform cadence state (driven by pendulum node positions)
    platforms: [
      {
        id: "A",
        color: "#5eead4",
        rim: "#99f6e4",
        pattern: "SINE",
        minFreq: 0.28,
        maxFreq: 1.05,
        freq: 0.5,
        phase: 0,
        offset: 0,
        direction: 1,
      },
      {
        id: "B",
        color: "#fbbf24",
        rim: "#fde68a",
        pattern: "SWING",
        minFreq: 0.2,
        maxFreq: 0.85,
        freq: 0.65,
        phase: 0,
        offset: 0,
        direction: -1,
      },
    ],
    // Player state for moving-platform collision & riding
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
      initialized: false,
    },
    playerKeys: { left: false, right: false, jump: false },
    // Level 1 game state
    mode: "menu", // "menu" | "level1" | "complete"
    cadenceSynced: false,
    syncTolerance: 0.12,
  };

  /* ------------------------------------------------------------------------
   * Platform Cadence System (Synchronized with Pendulum Nodes)
   * --------------------------------------------------------------------- */
  const PlatformSystem = {
    getRects(state) {
      const { centerX, centerY, dialRadius } = state;
      const railHalfHeight = dialRadius * 0.44;
      const railOffsetX = dialRadius * 1.24;
      const platformW = Math.max(46, dialRadius * 0.28);
      const platformH = Math.max(14, dialRadius * 0.082);
      const maxOffsetX = state.width * 0.5 - platformW * 0.72;
      const offsetX = Math.min(railOffsetX, Math.max(dialRadius * 0.72, maxOffsetX));

      return state.platforms.map((platform, index) => {
        const side = index === 0 ? -1 : 1;
        const rx = centerX + side * offsetX;
        const ry = centerY;
        const py = ry - platform.offset * (railHalfHeight - platformH * 0.9);
        const prevOffset = platform.prevOffset !== undefined ? platform.prevOffset : platform.offset;
        const prevPy = ry - prevOffset * (railHalfHeight - platformH * 0.9);

        return {
          index,
          id: platform.id,
          color: platform.color,
          rim: platform.rim,
          pattern: platform.pattern,
          freq: platform.freq,
          direction: platform.direction,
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
        };
      });
    },

    update(delta) {
      State.platforms.forEach((platform, index) => {
        const node = State.nodes[index];
        // Map node position [0..1] to platform cadence frequency [minFreq..maxFreq]
        const targetFreq =
          platform.minFreq + (platform.maxFreq - platform.minFreq) * node.pos;
        platform.freq += (targetFreq - platform.freq) * (1 - Math.exp(-8 * delta));

        platform.prevOffset = platform.offset;
        platform.phase += delta * platform.freq * Math.PI * 2;

        if (platform.pattern === "SINE") {
          // Smooth harmonic oscillation
          platform.offset = Math.sin(platform.phase);
        } else {
          // Distinct eased triangle wave (mechanical swing timing)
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
        const {
          rx,
          ry,
          railHalfHeight,
          width: platformW,
          height: platformH,
          centerY: py,
          side,
        } = rect;
        const bpm = Math.round(rect.freq * 60);

        ctx.save();

        // Recessed guide rail
        ctx.strokeStyle = "rgba(18, 12, 7, 0.88)";
        ctx.lineWidth = 8;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(rx, ry - railHalfHeight);
        ctx.lineTo(rx, ry + railHalfHeight);
        ctx.stroke();

        ctx.strokeStyle = `${rect.color}66`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(rx, ry - railHalfHeight);
        ctx.lineTo(rx, ry + railHalfHeight);
        ctx.stroke();

        // Rail tick marks
        ctx.strokeStyle = "rgba(244, 220, 158, 0.28)";
        ctx.lineWidth = 1;
        for (let t = -4; t <= 4; t++) {
          const ty = ry + (t / 4) * (railHalfHeight - platformH * 0.9);
          const len = t === 0 ? 11 : 6;
          ctx.beginPath();
          ctx.moveTo(rx - len, ty);
          ctx.lineTo(rx + len, ty);
          ctx.stroke();
        }

        // Top & bottom brass end-stops
        [ry - railHalfHeight, ry + railHalfHeight].forEach((ey) => {
          ctx.beginPath();
          ctx.arc(rx, ey, 5, 0, Math.PI * 2);
          ctx.fillStyle = CONFIG.palette.brassMid;
          ctx.fill();
          ctx.strokeStyle = CONFIG.palette.brassLight;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        });

        // Subtle phase connector line from platform to midpoint
        ctx.save();
        ctx.setLineDash([3, 4]);
        ctx.strokeStyle = `${rect.color}44`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(rx, py);
        ctx.lineTo(rx - side * (platformW * 0.65), py);
        ctx.stroke();
        ctx.restore();

        // Moving platform shadow
        ctx.save();
        ctx.shadowColor = "rgba(0, 0, 0, 0.65)";
        ctx.shadowBlur = 12;
        ctx.shadowOffsetY = 5;

        // Platform brass & enamel body
        const pGrad = ctx.createLinearGradient(
          rx - platformW * 0.5,
          py - platformH * 0.5,
          rx - platformW * 0.5,
          py + platformH * 0.5
        );
        pGrad.addColorStop(0, "#fff2cf");
        pGrad.addColorStop(0.28, CONFIG.palette.brassLight);
        pGrad.addColorStop(0.75, CONFIG.palette.brassMid);
        pGrad.addColorStop(1, CONFIG.palette.brassShadow);

        ctx.beginPath();
        ctx.roundRect(rect.x, rect.y, platformW, platformH, 5);
        ctx.fillStyle = pGrad;
        ctx.fill();

        ctx.shadowColor = "transparent";
        ctx.strokeStyle = rect.rim;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();

        // Glowing accent strip inside platform
        ctx.fillStyle = rect.color;
        ctx.beginPath();
        ctx.roundRect(rx - platformW * 0.34, py - 2, platformW * 0.68, 4, 2);
        ctx.fill();

        // Directional movement indicator arrow (up or down)
        const arrowY = py - rect.direction * (platformH * 0.5 + 8);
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

        // Compact cadence readout badge below the rail
        const badgeY = ry + railHalfHeight + 24;
        const badgeW = Math.max(76, platformW * 1.38);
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
   * Player & Moving Platform Collision System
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
      const key = e.key.toLowerCase();
      if (key === "j") State.playerKeys.left = true;
      if (key === "l") State.playerKeys.right = true;
      if (key === "w" || e.key === "ArrowUp" || e.code === "Space") {
        State.playerKeys.jump = true;
      }
    },

    onKeyUp(e) {
      const key = e.key.toLowerCase();
      if (key === "j") State.playerKeys.left = false;
      if (key === "l") State.playerKeys.right = false;
      if (key === "w" || e.key === "ArrowUp" || e.code === "Space") {
        State.playerKeys.jump = false;
      }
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

      // Decay landing feedback effects
      p.squash = Math.max(0, p.squash - delta * 4.8);
      p.landingFlash = Math.max(0, p.landingFlash - delta * 3.2);

      // Horizontal input (J / L keeps A / D & Arrows dedicated to pendulum nodes)
      const moveDir = (State.playerKeys.right ? 1 : 0) - (State.playerKeys.left ? 1 : 0);
      const targetVx = moveDir * this.moveSpeed;
      p.vx += (targetVx - p.vx) * (1 - Math.exp(-14 * delta));

      // Handle jump from grounded state
      if (State.playerKeys.jump && p.grounded) {
        p.vy = this.jumpVelocity;
        p.grounded = false;
        p.onPlatformIndex = -1;
        p.squash = 0.25;
        SoundFX.play("jump");
      }

      const prevX = p.x;
      const prevBottom = p.y + p.radius;

      // Apply horizontal velocity
      p.x += p.vx * delta;

      // Clamp player within viewport bounds
      p.x = Math.max(p.radius, Math.min(State.width - p.radius, p.x));

      if (p.grounded && p.onPlatformIndex !== -1) {
        const plat = rects[p.onPlatformIndex];
        const edgeTolerance = p.radius * 0.55;
        const stillOver =
          p.x + edgeTolerance >= plat.x && p.x - edgeTolerance <= plat.x + plat.width;

        if (stillOver) {
          // Accurately ride the moving platform vertically
          p.y = plat.y - p.radius;
          p.vy = 0;
        } else {
          // Walked off platform edge
          p.grounded = false;
          p.onPlatformIndex = -1;
        }
      }

      if (!p.grounded) {
        // Apply gravity
        p.vy += this.gravity * delta;
        p.y += p.vy * delta;

        const currBottom = p.y + p.radius;

        // Check swept landing & side edge collisions against all moving platforms
        for (let i = 0; i < rects.length; i++) {
          const plat = rects[i];
          const edgeTolerance = p.radius * 0.5;
          const withinX =
            p.x + edgeTolerance >= plat.x && p.x - edgeTolerance <= plat.x + plat.width;

          // Swept top-surface landing check (prevents tunneling through moving platforms)
          if (
            p.vy >= 0 &&
            withinX &&
            prevBottom <= plat.prevTop + 10 &&
            currBottom >= plat.y
          ) {
            const impactSpeed = Math.min(1, Math.abs(p.vy) / 500);
            p.y = plat.y - p.radius;
            p.vy = 0;
            p.grounded = true;
            p.onPlatformIndex = i;
            p.squash = 0.22 + impactSpeed * 0.26;
            p.landingFlash = 1;
            break;
          }

          // Side-edge collision check (when overlapping vertically with platform body)
          const overlapsY = p.y + p.radius * 0.65 > plat.y && p.y - p.radius * 0.65 < plat.y + plat.height;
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

      // Check Level 1 cadence sync & exit door trigger
      if (State.mode === "level1") {
        const wasSynced = State.cadenceSynced;
        const diff = Math.abs(State.platforms[0].freq - State.platforms[1].freq);
        State.cadenceSynced = diff <= State.syncTolerance;
        if (State.cadenceSynced && !wasSynced) {
          SoundFX.play("unlock");
        }
        Level1System.updateHUD();

        const exit = Level1System.getExitDoor(State);
        const dx = p.x - exit.x;
        const dy = p.y - (exit.y - exit.height * 0.45);
        if (State.cadenceSynced && Math.hypot(dx, dy) < exit.width * 0.7) {
          Level1System.complete();
        }
      }
    },

    render(ctx, state) {
      const p = state.player;
      if (!p.initialized) return;

      const scaleX = 1 + p.squash * 0.36;
      const scaleY = 1 - p.squash * 0.28;

      ctx.save();
      ctx.translate(p.x, p.y + p.radius * (1 - scaleY));

      // Landing ring flash feedback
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

      // Soft drop shadow
      ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 4;

      // Brass & ivory clockwork player body
      const grad = ctx.createRadialGradient(
        -p.radius * 0.3,
        -p.radius * 0.3,
        p.radius * 0.12,
        0,
        0,
        p.radius
      );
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

      // Inner luminous core
      ctx.beginPath();
      ctx.arc(0, 0, p.radius * 0.42, 0, Math.PI * 2);
      ctx.fillStyle = p.grounded ? "#fbbf24" : "#5eead4";
      ctx.fill();

      ctx.restore();
    },
  };

  /* ------------------------------------------------------------------------
   * Pendulum Geometry Helper (Shared by Rendering & Input Hit-Testing)
   * --------------------------------------------------------------------- */
  const PendulumGeometry = {
    getMetrics(state) {
      const { centerX, centerY, dialRadius, elapsed } = state;
      const pivotX = centerX;
      const pivotY = centerY - dialRadius * 0.62;
      const rodLength = dialRadius * 1.24;
      const swingAngle = Math.sin(elapsed * 1.15) * 0.24;
      const bobRadius = Math.max(15, dialRadius * 0.115);
      const mountR = Math.max(8, dialRadius * 0.052);
      const rodWidth = Math.max(5, dialRadius * 0.032);
      const slotTop = rodLength * 0.14;
      const slotBottom = rodLength * 0.82;
      const nodeRadius = Math.max(9, dialRadius * 0.056);

      return {
        pivotX,
        pivotY,
        rodLength,
        swingAngle,
        bobRadius,
        mountR,
        rodWidth,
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
      // Project pointer onto the swinging rod's downward axis (-sin, cos)
      const localY = -dx * Math.sin(metrics.swingAngle) + dy * Math.cos(metrics.swingAngle);
      const span = Math.max(1, metrics.slotBottom - metrics.slotTop);
      return (localY - metrics.slotTop) / span;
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

      const rect = this.canvas.getBoundingClientRect();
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
   * Theme Renderer (Detailed Pocketwatch Dial, Brass Gears & Lighting)
   * --------------------------------------------------------------------- */
  const ThemeRenderer = {
    render(ctx, state) {
      ctx.clearRect(0, 0, state.width, state.height);

      this.drawEnamelBackdrop(ctx, state);
      this.drawCaseShadowAndRings(ctx, state);
      this.drawAmbientGears(ctx, state);
      this.drawPendulumSilhouette(ctx, state);
      this.drawPocketwatchDial(ctx, state);
      this.drawMechanicalDetails(ctx, state);
      if (state.mode !== "menu") {
        Level1System.render(ctx, state);
      }
      PlatformSystem.render(ctx, state);
      PlayerSystem.render(ctx, state);
      this.drawGlassSheen(ctx, state);
      this.drawCenterEmblem(ctx, state);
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
      gradient.addColorStop(0, "#2f2014");
      gradient.addColorStop(0.32, CONFIG.palette.enamelCenter);
      gradient.addColorStop(0.68, CONFIG.palette.enamelMid);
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

      // Soft ambient shadow beneath the pocketwatch case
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

      // Deep outer bronze ring
      ctx.beginPath();
      ctx.arc(0, 0, dialRadius * 1.07, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(148, 95, 50, 0.34)";
      ctx.lineWidth = Math.max(2, dialRadius * 0.022);
      ctx.stroke();

      // Recessed dark brown channel
      ctx.beginPath();
      ctx.arc(0, 0, dialRadius * 1.03, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(14, 9, 5, 0.85)";
      ctx.lineWidth = Math.max(3, dialRadius * 0.03);
      ctx.stroke();

      ctx.restore();
    },

    drawGear(ctx, x, y, outerRadius, teeth, rotation, options = {}) {
      const {
        alpha = 0.45,
        tone = "brass",
        shadow = true,
        rivets = true,
      } = options;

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

      // Gear teeth & outer body path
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
      ctx.globalAlpha = alpha * 0.36;
      ctx.fill();

      ctx.shadowColor = "transparent";
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = midColor;
      ctx.lineWidth = Math.max(1.2, outerRadius * 0.028);
      ctx.stroke();

      // Inner recessed rim
      ctx.beginPath();
      ctx.arc(0, 0, rimRadius, 0, Math.PI * 2);
      ctx.strokeStyle = lightColor;
      ctx.lineWidth = Math.max(1, outerRadius * 0.018);
      ctx.globalAlpha = alpha * 0.55;
      ctx.stroke();

      // Spokes
      const spokes = Math.min(6, Math.max(4, Math.floor(teeth / 3)));
      ctx.globalAlpha = alpha * 0.85;
      for (let s = 0; s < spokes; s++) {
        const angle = (s * Math.PI * 2) / spokes;
        ctx.beginPath();
        ctx.moveTo(Math.cos(angle) * hubRadius, Math.sin(angle) * hubRadius);
        ctx.lineTo(Math.cos(angle) * rimRadius, Math.sin(angle) * rimRadius);
        ctx.strokeStyle = deepColor;
        ctx.lineWidth = Math.max(2.2, outerRadius * 0.055);
        ctx.stroke();

        // Thin specular edge on spoke
        ctx.beginPath();
        ctx.moveTo(Math.cos(angle) * hubRadius, Math.sin(angle) * hubRadius);
        ctx.lineTo(Math.cos(angle) * rimRadius, Math.sin(angle) * rimRadius);
        ctx.strokeStyle = lightColor;
        ctx.lineWidth = Math.max(0.8, outerRadius * 0.014);
        ctx.globalAlpha = alpha * 0.4;
        ctx.stroke();
        ctx.globalAlpha = alpha * 0.85;
      }

      // Rivets along the rim
      if (rivets) {
        const rivetR = Math.max(1.4, outerRadius * 0.024);
        for (let s = 0; s < spokes; s++) {
          const angle = (s * Math.PI * 2) / spokes;
          const rx = Math.cos(angle) * (rimRadius * 1.07);
          const ry = Math.sin(angle) * (rimRadius * 1.07);
          ctx.beginPath();
          ctx.arc(rx, ry, rivetR, 0, Math.PI * 2);
          ctx.fillStyle = lightColor;
          ctx.fill();
        }
      }

      // Center hub with radial metallic sheen
      const hubGrad = ctx.createRadialGradient(
        -hubRadius * 0.3,
        -hubRadius * 0.3,
        hubRadius * 0.1,
        0,
        0,
        hubRadius
      );
      hubGrad.addColorStop(0, lightColor);
      hubGrad.addColorStop(0.55, midColor);
      hubGrad.addColorStop(1, CONFIG.palette.brassShadow);

      ctx.beginPath();
      ctx.arc(0, 0, hubRadius, 0, Math.PI * 2);
      ctx.fillStyle = hubGrad;
      ctx.fill();
      ctx.strokeStyle = lightColor;
      ctx.lineWidth = Math.max(1, outerRadius * 0.02);
      ctx.stroke();

      // Center axle pin
      ctx.beginPath();
      ctx.arc(0, 0, hubRadius * 0.3, 0, Math.PI * 2);
      ctx.fillStyle = CONFIG.palette.enamelEdge;
      ctx.fill();

      ctx.restore();
    },

    drawAmbientGears(ctx, state) {
      const { centerX, centerY, dialRadius, elapsed } = state;

      // Back layer: larger, slower bronze gears for depth
      this.drawGear(
        ctx,
        centerX - dialRadius * 0.92,
        centerY + dialRadius * 0.04,
        dialRadius * 0.56,
        18,
        elapsed * 0.06,
        { alpha: 0.24, tone: "bronze", rivets: true }
      );
      this.drawGear(
        ctx,
        centerX + dialRadius * 0.94,
        centerY - dialRadius * 0.16,
        dialRadius * 0.52,
        16,
        -elapsed * 0.07,
        { alpha: 0.24, tone: "bronze", rivets: true }
      );

      // Mid layer: interlocking brass & gold gears
      this.drawGear(
        ctx,
        centerX - dialRadius * 0.74,
        centerY - dialRadius * 0.44,
        dialRadius * 0.38,
        14,
        elapsed * 0.12,
        { alpha: 0.38, tone: "brass", rivets: true }
      );
      this.drawGear(
        ctx,
        centerX + dialRadius * 0.76,
        centerY + dialRadius * 0.4,
        dialRadius * 0.44,
        16,
        -elapsed * 0.1,
        { alpha: 0.36, tone: "brass", rivets: true }
      );
      this.drawGear(
        ctx,
        centerX + dialRadius * 0.52,
        centerY - dialRadius * 0.56,
        dialRadius * 0.24,
        10,
        elapsed * 0.2,
        { alpha: 0.3, tone: "bronze", rivets: false }
      );
      this.drawGear(
        ctx,
        centerX - dialRadius * 0.52,
        centerY + dialRadius * 0.58,
        dialRadius * 0.25,
        10,
        -elapsed * 0.18,
        { alpha: 0.3, tone: "brass", rivets: false }
      );
    },

    drawPendulumSilhouette(ctx, state) {
      const { elapsed } = state;
      const metrics = PendulumGeometry.getMetrics(state);
      const {
        pivotX,
        pivotY,
        rodLength,
        swingAngle,
        bobRadius,
        mountR,
        rodWidth,
        slotTop,
        slotBottom,
        nodeRadius,
      } = metrics;

      ctx.save();
      ctx.translate(pivotX, pivotY);

      // Fixed top pivot mount housing (does not swing)
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.6)";
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 3;

      const mountGrad = ctx.createRadialGradient(
        -mountR * 0.3,
        -mountR * 0.3,
        mountR * 0.1,
        0,
        0,
        mountR
      );
      mountGrad.addColorStop(0, CONFIG.palette.brassLight);
      mountGrad.addColorStop(0.55, CONFIG.palette.brassMid);
      mountGrad.addColorStop(1, CONFIG.palette.brassShadow);

      ctx.beginPath();
      ctx.arc(0, 0, mountR, 0, Math.PI * 2);
      ctx.fillStyle = mountGrad;
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.strokeStyle = CONFIG.palette.brassLight;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Inner copper jewel bearing on pivot
      ctx.beginPath();
      ctx.arc(0, 0, mountR * 0.36, 0, Math.PI * 2);
      ctx.fillStyle = CONFIG.palette.copper;
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 240, 200, 0.7)";
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.restore();

      // Swinging assembly
      ctx.rotate(swingAngle);

      // Subtle shadow behind rod & bob
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.62)";
      ctx.shadowBlur = 12;
      ctx.shadowOffsetX = 4;
      ctx.shadowOffsetY = 5;

      // Metallic outer rod body
      const rodGrad = ctx.createLinearGradient(-rodWidth * 0.5, 0, rodWidth * 0.5, 0);
      rodGrad.addColorStop(0, CONFIG.palette.brassShadow);
      rodGrad.addColorStop(0.32, CONFIG.palette.brassLight);
      rodGrad.addColorStop(0.62, CONFIG.palette.brassMid);
      rodGrad.addColorStop(1, CONFIG.palette.bronzeDeep);

      ctx.fillStyle = rodGrad;
      ctx.fillRect(-rodWidth * 0.5, mountR * 0.5, rodWidth, rodLength - mountR * 0.5);

      // Recessed center sliding guide slot
      const slotWidth = Math.max(2, rodWidth * 0.34);
      ctx.shadowColor = "transparent";
      ctx.fillStyle = "rgba(18, 12, 7, 0.9)";
      ctx.fillRect(-slotWidth * 0.5, slotTop, slotWidth, slotBottom - slotTop);

      // Fine graduation ticks along both sides of the rod
      ctx.strokeStyle = "rgba(244, 220, 158, 0.34)";
      ctx.lineWidth = 1;
      const tickCount = 12;
      for (let i = 0; i <= tickCount; i++) {
        const ty = slotTop + ((slotBottom - slotTop) * i) / tickCount;
        const tickLen = i % 3 === 0 ? rodWidth * 0.92 : rodWidth * 0.68;
        ctx.beginPath();
        ctx.moveTo(-tickLen, ty);
        ctx.lineTo(-rodWidth * 0.55, ty);
        ctx.moveTo(rodWidth * 0.55, ty);
        ctx.lineTo(tickLen, ty);
        ctx.stroke();
      }
      ctx.restore();

      // Two interactive sliding nodes along the pendulum track
      state.nodes.forEach((node, index) => {
        const ny = slotTop + (slotBottom - slotTop) * node.pos;
        const isSelected = state.selectedNodeIndex === index;
        const isHovered = state.hoveredNodeIndex === index;
        const isDragging = state.draggingNodeIndex === index;
        const scale = isDragging ? 1.16 : isHovered ? 1.09 : 1;
        const pulse =
          (isSelected ? 0.9 : 0.68) +
          Math.sin(elapsed * 2.6 + index * Math.PI) * 0.22;

        ctx.save();
        ctx.translate(0, ny);
        ctx.scale(scale, scale);

        // Soft interactive glow halo
        const haloRadius = isSelected || isDragging ? nodeRadius * 2.3 : nodeRadius * 1.9;
        const haloGrad = ctx.createRadialGradient(0, 0, nodeRadius * 0.4, 0, 0, haloRadius);
        haloGrad.addColorStop(0, `${node.color}${isSelected ? "88" : "55"}`);
        haloGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.globalAlpha = Math.min(1, pulse);
        ctx.beginPath();
        ctx.arc(0, 0, haloRadius, 0, Math.PI * 2);
        ctx.fillStyle = haloGrad;
        ctx.fill();
        ctx.globalAlpha = 1;

        // Selection ring around active node
        if (isSelected || isDragging) {
          ctx.beginPath();
          ctx.arc(0, 0, nodeRadius * 1.38, 0, Math.PI * 2);
          ctx.strokeStyle = isDragging ? "#fff5d6" : node.rim;
          ctx.lineWidth = isDragging ? 2 : 1.5;
          ctx.setLineDash([4, 3]);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Horizontal brass collar clamp gripping the rod
        const collarW = nodeRadius * 2.1;
        const collarH = nodeRadius * 0.78;
        ctx.fillStyle = CONFIG.palette.brassDeep;
        ctx.strokeStyle = isSelected ? "#fff0c4" : CONFIG.palette.brassLight;
        ctx.lineWidth = isSelected ? 1.5 : 1.2;
        ctx.beginPath();
        ctx.roundRect(-collarW * 0.5, -collarH * 0.5, collarW, collarH, 4);
        ctx.fill();
        ctx.stroke();

        // Main circular node body
        const bodyGrad = ctx.createRadialGradient(
          -nodeRadius * 0.28,
          -nodeRadius * 0.28,
          nodeRadius * 0.12,
          0,
          0,
          nodeRadius
        );
        bodyGrad.addColorStop(0, "#fff8e1");
        bodyGrad.addColorStop(0.35, node.rim);
        bodyGrad.addColorStop(0.75, node.color);
        bodyGrad.addColorStop(1, "#2a1b08");

        ctx.beginPath();
        ctx.arc(0, 0, nodeRadius, 0, Math.PI * 2);
        ctx.fillStyle = bodyGrad;
        ctx.fill();

        // Crisp outer ring for clear visual distinction
        ctx.strokeStyle = isSelected || isDragging ? "#ffffff" : "#fff3cf";
        ctx.lineWidth = isSelected || isDragging ? 2.1 : 1.6;
        ctx.stroke();

        // Inner dark bezel ring + luminous core
        ctx.beginPath();
        ctx.arc(0, 0, nodeRadius * 0.48, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(20, 14, 8, 0.7)";
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(0, 0, nodeRadius * 0.24, 0, Math.PI * 2);
        ctx.fillStyle = "#fffaf0";
        ctx.fill();

        ctx.restore();
      });

      // Brass weight (bob) at the bottom of the rod
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.65)";
      ctx.shadowBlur = 14;
      ctx.shadowOffsetX = 4;
      ctx.shadowOffsetY = 6;

      const bobGrad = ctx.createRadialGradient(
        -bobRadius * 0.32,
        rodLength - bobRadius * 0.32,
        bobRadius * 0.1,
        0,
        rodLength,
        bobRadius
      );
      bobGrad.addColorStop(0, "#fff0c2");
      bobGrad.addColorStop(0.35, CONFIG.palette.brassLight);
      bobGrad.addColorStop(0.72, CONFIG.palette.brassMid);
      bobGrad.addColorStop(1, CONFIG.palette.brassShadow);

      ctx.beginPath();
      ctx.arc(0, rodLength, bobRadius, 0, Math.PI * 2);
      ctx.fillStyle = bobGrad;
      ctx.fill();

      ctx.shadowColor = "transparent";
      ctx.strokeStyle = CONFIG.palette.brassLight;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Concentric engraved rings on the brass weight
      ctx.beginPath();
      ctx.arc(0, rodLength, bobRadius * 0.74, 0, Math.PI * 2);
      ctx.strokeStyle = CONFIG.palette.brassShadow;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, rodLength, bobRadius * 0.48, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255, 240, 200, 0.5)";
      ctx.lineWidth = 1;
      ctx.stroke();

      // Center rivet on the bob
      ctx.beginPath();
      ctx.arc(0, rodLength, bobRadius * 0.18, 0, Math.PI * 2);
      ctx.fillStyle = CONFIG.palette.copper;
      ctx.fill();
      ctx.strokeStyle = CONFIG.palette.brassLight;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.restore();
      ctx.restore();
    },

    drawPocketwatchDial(ctx, state) {
      const { centerX, centerY, dialRadius } = state;

      ctx.save();
      ctx.translate(centerX, centerY);

      // Outer brushed brass bezel ring
      const bezelGrad = ctx.createLinearGradient(
        -dialRadius,
        -dialRadius,
        dialRadius,
        dialRadius
      );
      bezelGrad.addColorStop(0, CONFIG.palette.brassLight);
      bezelGrad.addColorStop(0.28, CONFIG.palette.brassMid);
      bezelGrad.addColorStop(0.58, CONFIG.palette.bronzeDeep);
      bezelGrad.addColorStop(0.82, CONFIG.palette.brassMid);
      bezelGrad.addColorStop(1, CONFIG.palette.brassLight);

      ctx.beginPath();
      ctx.arc(0, 0, dialRadius, 0, Math.PI * 2);
      ctx.strokeStyle = bezelGrad;
      ctx.lineWidth = Math.max(4, dialRadius * 0.038);
      ctx.stroke();

      // Fine inner highlight rim
      ctx.beginPath();
      ctx.arc(0, 0, dialRadius * 0.96, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255, 240, 196, 0.28)";
      ctx.lineWidth = 1;
      ctx.stroke();

      // Chapter ring border
      ctx.beginPath();
      ctx.arc(0, 0, dialRadius * 0.91, 0, Math.PI * 2);
      ctx.strokeStyle = CONFIG.palette.goldLineStrong;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Minute / hour tick marks
      for (let i = 0; i < 60; i++) {
        const angle = (i * Math.PI * 2) / 60 - Math.PI / 2;
        const isHour = i % 5 === 0;
        const outerR = dialRadius * 0.895;
        const innerR = isHour ? dialRadius * 0.8 : dialRadius * 0.852;

        ctx.beginPath();
        ctx.moveTo(Math.cos(angle) * innerR, Math.sin(angle) * innerR);
        ctx.lineTo(Math.cos(angle) * outerR, Math.sin(angle) * outerR);
        ctx.strokeStyle = isHour ? CONFIG.palette.brassLight : CONFIG.palette.goldLineStrong;
        ctx.lineWidth = isHour ? 2.2 : 1;
        ctx.stroke();
      }

      // Roman numerals with subtle drop shadow
      const numeralRadius = dialRadius * 0.72;
      const fontSize = Math.max(10, Math.floor(dialRadius * 0.088));
      ctx.font = `600 ${fontSize}px "Cinzel", Georgia, serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      for (let i = 0; i < 12; i++) {
        const angle = (i * Math.PI * 2) / 12 - Math.PI / 2;
        const x = Math.cos(angle) * numeralRadius;
        const y = Math.sin(angle) * numeralRadius;

        ctx.fillStyle = "rgba(0, 0, 0, 0.65)";
        ctx.fillText(CONFIG.romanNumerals[i], x + 1, y + 1.5);

        ctx.fillStyle = "rgba(244, 224, 178, 0.84)";
        ctx.fillText(CONFIG.romanNumerals[i], x, y);
      }

      // Inner hairline circles
      ctx.beginPath();
      ctx.arc(0, 0, dialRadius * 0.61, 0, Math.PI * 2);
      ctx.strokeStyle = CONFIG.palette.goldLine;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, dialRadius * 0.56, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(200, 141, 85, 0.18)";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.restore();
    },

    drawMechanicalDetails(ctx, state) {
      const { centerX, centerY, dialRadius } = state;

      ctx.save();
      ctx.translate(centerX, centerY);

      // 8 decorative brass rivets evenly spaced around the bezel
      const rivetDist = dialRadius * 1.002;
      const rivetR = Math.max(2, dialRadius * 0.011);
      for (let i = 0; i < 8; i++) {
        const angle = (i * Math.PI * 2) / 8 + Math.PI / 8;
        const rx = Math.cos(angle) * rivetDist;
        const ry = Math.sin(angle) * rivetDist;

        ctx.beginPath();
        ctx.arc(rx, ry, rivetR, 0, Math.PI * 2);
        ctx.fillStyle = CONFIG.palette.brassLight;
        ctx.fill();
        ctx.strokeStyle = CONFIG.palette.brassShadow;
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }

      // Decorative compass/cardinal diamonds at 12, 3, 6, 9 o'clock outside the ticks
      const diamondDist = dialRadius * 0.935;
      const dSize = Math.max(2.5, dialRadius * 0.014);
      ctx.fillStyle = CONFIG.palette.brassLight;
      for (let i = 0; i < 4; i++) {
        const angle = (i * Math.PI) / 2;
        const dx = Math.cos(angle) * diamondDist;
        const dy = Math.sin(angle) * diamondDist;
        ctx.save();
        ctx.translate(dx, dy);
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.moveTo(0, -dSize);
        ctx.lineTo(dSize * 0.7, 0);
        ctx.lineTo(0, dSize);
        ctx.lineTo(-dSize * 0.7, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
    },

    drawGlassSheen(ctx, state) {
      const { centerX, centerY, dialRadius } = state;

      ctx.save();
      ctx.translate(centerX, centerY);

      // Soft warm specular arc simulating domed watch crystal
      const sheenGrad = ctx.createRadialGradient(
        -dialRadius * 0.38,
        -dialRadius * 0.42,
        dialRadius * 0.05,
        -dialRadius * 0.25,
        -dialRadius * 0.25,
        dialRadius * 0.95
      );
      sheenGrad.addColorStop(0, "rgba(255, 240, 200, 0.09)");
      sheenGrad.addColorStop(0.45, "rgba(255, 240, 200, 0.03)");
      sheenGrad.addColorStop(1, "rgba(255, 240, 200, 0)");

      ctx.beginPath();
      ctx.arc(0, 0, dialRadius * 0.98, 0, Math.PI * 2);
      ctx.fillStyle = sheenGrad;
      ctx.fill();

      ctx.restore();
    },

    drawCenterEmblem(ctx, state) {
      const { centerX, centerY, dialRadius } = state;

      ctx.save();
      ctx.translate(centerX, centerY);

      // Subtle dark vignette plate behind the HTML menu overlay for crisp readability
      const plateR = dialRadius * 0.62;
      const plateGrad = ctx.createRadialGradient(0, 0, 8, 0, 0, plateR);
      plateGrad.addColorStop(0, "rgba(12, 9, 6, 0.8)");
      plateGrad.addColorStop(0.68, "rgba(12, 9, 6, 0.52)");
      plateGrad.addColorStop(1, "rgba(12, 9, 6, 0)");

      ctx.beginPath();
      ctx.arc(0, 0, plateR, 0, Math.PI * 2);
      ctx.fillStyle = plateGrad;
      ctx.fill();

      ctx.restore();
    },
  };

  /* ------------------------------------------------------------------------
   * Interactive Node Controller (Pointer Drag + Keyboard A/D & Arrows)
   * --------------------------------------------------------------------- */
  const NodeController = {
    keyboardSpeed: 0.72,
    lerpSpeed: 16,

    init(canvas) {
      this.canvas = canvas;

      canvas.addEventListener("pointerdown", (e) => this.onPointerDown(e));
      window.addEventListener("pointermove", (e) => this.onPointerMove(e));
      window.addEventListener("pointerup", () => this.onPointerUp());
      window.addEventListener("pointercancel", () => this.onPointerUp());

      window.addEventListener("keydown", (e) => this.onKeyDown(e));
      window.addEventListener("keyup", (e) => this.onKeyUp(e));
    },

    getPointerCoords(e) {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };
    },

    hitTestNode(x, y) {
      const metrics = PendulumGeometry.getMetrics(State);
      const hitRadius = metrics.nodeRadius * 1.6;

      for (let i = State.nodes.length - 1; i >= 0; i--) {
        const pos = PendulumGeometry.nodeToWorld(metrics, State.nodes[i].pos);
        const dx = x - pos.x;
        const dy = y - pos.y;
        if (dx * dx + dy * dy <= hitRadius * hitRadius) {
          return i;
        }
      }
      return -1;
    },

    clampNodeTarget(index, desired) {
      const gap = State.nodeMinGap;
      let min = 0;
      let max = 1;

      if (index === 0) {
        max = Math.max(0, State.nodes[1].targetPos - gap);
      } else {
        min = Math.min(1, State.nodes[0].targetPos + gap);
      }

      return Math.min(max, Math.max(min, desired));
    },

    onPointerDown(e) {
      const { x, y } = this.getPointerCoords(e);
      const hitIndex = this.hitTestNode(x, y);
      if (hitIndex === -1) return;

      State.selectedNodeIndex = hitIndex;
      State.draggingNodeIndex = hitIndex;
      this.canvas.style.cursor = "grabbing";

      const metrics = PendulumGeometry.getMetrics(State);
      const rawPos = PendulumGeometry.worldToTrackPos(metrics, x, y);
      State.nodes[hitIndex].targetPos = this.clampNodeTarget(hitIndex, rawPos);
    },

    onPointerMove(e) {
      const { x, y } = this.getPointerCoords(e);

      if (State.draggingNodeIndex !== -1) {
        const metrics = PendulumGeometry.getMetrics(State);
        const rawPos = PendulumGeometry.worldToTrackPos(metrics, x, y);
        State.nodes[State.draggingNodeIndex].targetPos = this.clampNodeTarget(
          State.draggingNodeIndex,
          rawPos
        );
        return;
      }

      const hitIndex = this.hitTestNode(x, y);
      State.hoveredNodeIndex = hitIndex;
      this.canvas.style.cursor = hitIndex !== -1 ? "grab" : "default";
    },

    onPointerUp() {
      if (State.draggingNodeIndex !== -1) {
        State.draggingNodeIndex = -1;
        this.canvas.style.cursor = State.hoveredNodeIndex !== -1 ? "grab" : "default";
      }
    },

    onKeyDown(e) {
      const key = e.key.toLowerCase();
      if (key === "a" || e.key === "ArrowLeft") {
        State.keysHeld.left = true;
      } else if (key === "d" || e.key === "ArrowRight") {
        State.keysHeld.right = true;
      } else if (key === "1") {
        State.selectedNodeIndex = 0;
      } else if (key === "2") {
        State.selectedNodeIndex = 1;
      } else if (key === "tab") {
        e.preventDefault();
        State.selectedNodeIndex = State.selectedNodeIndex === 0 ? 1 : 0;
      }
    },

    onKeyUp(e) {
      const key = e.key.toLowerCase();
      if (key === "a" || e.key === "ArrowLeft") {
        State.keysHeld.left = false;
      } else if (key === "d" || e.key === "ArrowRight") {
        State.keysHeld.right = false;
      }
    },

    update(delta) {
      const idx = State.selectedNodeIndex;
      const moveDir = (State.keysHeld.right ? 1 : 0) - (State.keysHeld.left ? 1 : 0);

      if (moveDir !== 0 && State.draggingNodeIndex === -1) {
        const next = State.nodes[idx].targetPos + moveDir * this.keyboardSpeed * delta;
        State.nodes[idx].targetPos = this.clampNodeTarget(idx, next);
      }

      // Smoothly interpolate node positions in real time
      const alpha = 1 - Math.exp(-this.lerpSpeed * delta);
      State.nodes.forEach((node) => {
        node.pos += (node.targetPos - node.pos) * alpha;
      });
    },
  };

  /* ------------------------------------------------------------------------
   * Main Animation Loop
   * --------------------------------------------------------------------- */
  const Loop = {
    start() {
      State.lastTimestamp = performance.now();
      const tick = (now) => {
        const rawDelta = (now - State.lastTimestamp) / 1000;
        const delta = Math.min(Math.max(rawDelta, 0), CONFIG.maxDeltaSeconds);
        State.lastTimestamp = now;
        const isPaused = State.mode === "complete" || State.mode === "gameover";
        if (!isPaused) {
          State.elapsed += delta;
          NodeController.update(delta);
          PlatformSystem.update(delta);
          PlayerSystem.update(delta);
        }
        ThemeRenderer.render(CanvasManager.ctx, State);
        State.rafId = window.requestAnimationFrame(tick);
      };

      State.rafId = window.requestAnimationFrame(tick);
    },
  };

  /* ------------------------------------------------------------------------
   * Procedural Sound Feedback (Web Audio API, zero external assets)
   * --------------------------------------------------------------------- */
  const SoundFX = {
    ctx: null,

    ensureContext() {
      try {
        if (!this.ctx) {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (AudioCtx) this.ctx = new AudioCtx();
        }
        if (this.ctx && this.ctx.state === "suspended") {
          this.ctx.resume();
        }
      } catch (_err) {
        this.ctx = null;
      }
      return this.ctx;
    },

    tone(freq, duration, type = "sine", volume = 0.08, delay = 0) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      try {
        const now = ctx.currentTime + delay;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + duration + 0.02);
      } catch (_err) {
        // Ignore audio errors gracefully
      }
    },

    play(name) {
      if (name === "jump") {
        this.tone(320, 0.11, "triangle", 0.05);
      } else if (name === "unlock") {
        this.tone(523.25, 0.22, "sine", 0.07, 0);
        this.tone(659.25, 0.28, "sine", 0.07, 0.09);
      } else if (name === "win") {
        this.tone(523.25, 0.22, "sine", 0.08, 0);
        this.tone(659.25, 0.22, "sine", 0.08, 0.1);
        this.tone(783.99, 0.35, "sine", 0.09, 0.2);
      } else if (name === "lose") {
        this.tone(240, 0.24, "sawtooth", 0.05, 0);
        this.tone(175, 0.36, "sawtooth", 0.05, 0.14);
      }
    },
  };

  /* ------------------------------------------------------------------------
   * Level 1: First Tick (Introductory Cadence Matching Stage)
   * --------------------------------------------------------------------- */
  const Level1System = {
    getDangerZoneY(state) {
      return state.height - 26;
    },

    getStartPedestal(state) {
      const rects = PlatformSystem.getRects(state);
      const platA = rects[0];
      return {
        x: Math.max(24, platA.x - platA.width * 0.95),
        y: platA.ry + platA.railHalfHeight * 0.15,
        width: 56,
        height: 16,
      };
    },

    getExitDoor(state) {
      const rects = PlatformSystem.getRects(state);
      const platB = rects[1];
      return {
        x: Math.min(state.width - 42, platB.x + platB.width + 44),
        y: platB.ry + platB.railHalfHeight * 0.15,
        width: 46,
        height: 70,
      };
    },

    start() {
      State.mode = "level1";
      State.cadenceSynced = false;

      // Reset nodes to a gentle, beginner-friendly starting mismatch
      State.nodes[0].pos = 0.22;
      State.nodes[0].targetPos = 0.22;
      State.nodes[1].pos = 0.78;
      State.nodes[1].targetPos = 0.78;
      State.selectedNodeIndex = 0;

      const rects = PlatformSystem.getRects(State);
      if (rects.length > 0) {
        PlayerSystem.spawnOnPlatform(rects[0]);
      }

      document.getElementById("menuOverlay")?.classList.add("hidden");
      document.getElementById("levelCompleteOverlay")?.classList.add("hidden");
      document.getElementById("gameOverOverlay")?.classList.add("hidden");
      document.getElementById("levelHud")?.classList.remove("hidden");
      this.updateHUD();
    },

    returnToMenu() {
      State.mode = "menu";
      document.getElementById("levelHud")?.classList.add("hidden");
      document.getElementById("levelCompleteOverlay")?.classList.add("hidden");
      document.getElementById("gameOverOverlay")?.classList.add("hidden");
      document.getElementById("menuOverlay")?.classList.remove("hidden");
    },

    complete() {
      State.mode = "complete";
      SoundFX.play("win");
      document.getElementById("levelCompleteOverlay")?.classList.remove("hidden");
    },

    gameOver() {
      State.mode = "gameover";
      SoundFX.play("lose");
      document.getElementById("gameOverOverlay")?.classList.remove("hidden");
    },

    updateHUD() {
      const badge = document.getElementById("syncBadge");
      if (!badge) return;
      if (State.cadenceSynced) {
        badge.textContent = "Cadence Matched · Door Open";
        badge.classList.add("synced");
      } else {
        const diff = Math.abs(State.platforms[0].freq - State.platforms[1].freq).toFixed(2);
        badge.textContent = `Diff: ${diff} Hz`;
        badge.classList.remove("synced");
      }
    },

    render(ctx, state) {
      const start = this.getStartPedestal(state);
      const exit = this.getExitDoor(state);
      const unlocked = state.cadenceSynced;

      ctx.save();

      // Starting pedestal on the left
      ctx.fillStyle = "rgba(42, 28, 14, 0.9)";
      ctx.strokeStyle = CONFIG.palette.brassMid;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(start.x, start.y, start.width, start.height, 4);
      ctx.fill();
      ctx.stroke();

      ctx.font = '600 9px "Cinzel", Georgia, serif';
      ctx.fillStyle = "#f3e6c9";
      ctx.textAlign = "center";
      ctx.fillText("START", start.x + start.width * 0.5, start.y + start.height + 14);

      // Ornate arched brass Exit Door on the right
      const doorX = exit.x - exit.width * 0.5;
      const doorY = exit.y - exit.height;

      // Soft glow when unlocked
      if (unlocked) {
        ctx.save();
        ctx.shadowColor = "rgba(94, 234, 212, 0.7)";
        ctx.shadowBlur = 22;
        ctx.fillStyle = "rgba(94, 234, 212, 0.22)";
        ctx.beginPath();
        ctx.roundRect(doorX - 6, doorY - 6, exit.width + 12, exit.height + 6, [24, 24, 4, 4]);
        ctx.fill();
        ctx.restore();
      }

      // Door frame
      ctx.fillStyle = unlocked ? "#134e4a" : "#1c130b";
      ctx.strokeStyle = unlocked ? "#5eead4" : CONFIG.palette.brassMid;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(doorX, doorY, exit.width, exit.height, [exit.width * 0.5, exit.width * 0.5, 4, 4]);
      ctx.fill();
      ctx.stroke();

      // Inner lock / portal emblem
      ctx.beginPath();
      ctx.arc(exit.x, doorY + exit.height * 0.52, 8, 0, Math.PI * 2);
      ctx.fillStyle = unlocked ? "#99f6e4" : CONFIG.palette.brassDeep;
      ctx.fill();
      ctx.strokeStyle = unlocked ? "#fff" : CONFIG.palette.brassLight;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.font = '600 9px "Cinzel", Georgia, serif';
      ctx.fillStyle = unlocked ? "#99f6e4" : CONFIG.palette.brassLight;
      ctx.fillText(unlocked ? "OPEN" : "EXIT", exit.x, exit.y + 16);

      // Danger zone ember strip along the bottom edge
      const dangerY = this.getDangerZoneY(state);
      const dangerGrad = ctx.createLinearGradient(0, dangerY, 0, state.height);
      dangerGrad.addColorStop(0, "rgba(217, 78, 52, 0.55)");
      dangerGrad.addColorStop(1, "rgba(92, 22, 14, 0.92)");
      ctx.fillStyle = dangerGrad;
      ctx.fillRect(0, dangerY, state.width, state.height - dangerY);

      ctx.strokeStyle = "rgba(255, 160, 120, 0.72)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, dangerY);
      ctx.lineTo(state.width, dangerY);
      ctx.stroke();

      ctx.font = '600 9px "Cinzel", Georgia, serif';
      ctx.fillStyle = "rgba(255, 220, 196, 0.85)";
      ctx.fillText("DANGER ZONE", state.width * 0.5, dangerY + 15);

      ctx.restore();
    },
  };

  /* ------------------------------------------------------------------------
   * Main Menu UI Hooks
   * --------------------------------------------------------------------- */
  const MenuUI = {
    init() {
      const startBtn = document.getElementById("startGameBtn");
      const levelBtn = document.getElementById("levelSelectBtn");
      const resetBtn = document.getElementById("resetLevelBtn");
      const backBtn = document.getElementById("backToMenuBtn");
      const replayBtn = document.getElementById("replayLevelBtn");
      const completeMenuBtn = document.getElementById("completeMenuBtn");
      const retryBtn = document.getElementById("retryLevelBtn");
      const gameOverMenuBtn = document.getElementById("gameOverMenuBtn");
      const statusEl = document.getElementById("menuStatus");

      const setStatus = (message) => {
        if (statusEl) statusEl.textContent = message;
      };

      if (startBtn) {
        startBtn.addEventListener("click", () => Level1System.start());
      }

      if (levelBtn) {
        levelBtn.addEventListener("click", () => {
          setStatus("Level 1 is ready — click Start Game to begin.");
        });
      }

      if (resetBtn) {
        resetBtn.addEventListener("click", () => Level1System.start());
      }

      if (backBtn) {
        backBtn.addEventListener("click", () => Level1System.returnToMenu());
      }

      if (replayBtn) {
        replayBtn.addEventListener("click", () => Level1System.start());
      }

      if (completeMenuBtn) {
        completeMenuBtn.addEventListener("click", () => Level1System.returnToMenu());
      }

      if (retryBtn) {
        retryBtn.addEventListener("click", () => Level1System.start());
      }

      if (gameOverMenuBtn) {
        gameOverMenuBtn.addEventListener("click", () => Level1System.returnToMenu());
      }
    },
  };

  /* ------------------------------------------------------------------------
   * App Entrypoint
   * --------------------------------------------------------------------- */
  const App = {
    init() {
      CanvasManager.init(CONFIG.canvasId);
      NodeController.init(CanvasManager.canvas);
      PlayerSystem.init();
      MenuUI.init();
      Loop.start();
    },
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => App.init());
  } else {
    App.init();
  }
})();
