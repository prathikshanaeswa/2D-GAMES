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
      this.drawPendulumSilhouette(ctx, state);
      this.drawPocketwatchDial(ctx, state);
      this.drawMechanicalDetails(ctx, state);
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
      const { centerX, centerY, dialRadius, elapsed } = state;
      const pivotX = centerX;
      const pivotY = centerY - dialRadius * 0.62;
      const rodLength = dialRadius * 1.24;
      const swingAngle = Math.sin(elapsed * 1.15) * 0.22;
      const bobRadius = Math.max(15, dialRadius * 0.11);

      ctx.save();
      ctx.translate(pivotX, pivotY);
      ctx.rotate(swingAngle);

      // Subtle pendulum rod
      const rodGrad = ctx.createLinearGradient(-4, 0, 4, 0);
      rodGrad.addColorStop(0, "rgba(128, 88, 30, 0.35)");
      rodGrad.addColorStop(0.5, "rgba(244, 220, 158, 0.55)");
      rodGrad.addColorStop(1, "rgba(128, 88, 30, 0.35)");

      ctx.fillStyle = rodGrad;
      ctx.fillRect(-3, 0, 6, rodLength);

      // Pendulum bob
      const bobGrad = ctx.createRadialGradient(
        -bobRadius * 0.28,
        rodLength - bobRadius * 0.28,
        bobRadius * 0.1,
        0,
        rodLength,
        bobRadius
      );
      bobGrad.addColorStop(0, "rgba(255, 243, 207, 0.68)");
      bobGrad.addColorStop(0.5, "rgba(201, 155, 73, 0.52)");
      bobGrad.addColorStop(1, "rgba(58, 37, 10, 0.65)");

      ctx.beginPath();
      ctx.arc(0, rodLength, bobRadius, 0, Math.PI * 2);
      ctx.fillStyle = bobGrad;
      ctx.fill();
      ctx.strokeStyle = "rgba(244, 220, 158, 0.48)";
      ctx.lineWidth = 1.6;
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
   * Main Menu UI Wiring (No Gameplay Yet)
   * --------------------------------------------------------------------- */
  const MenuUI = {
    init() {
      const startBtn = document.getElementById("startGameBtn");
      const levelBtn = document.getElementById("levelSelectBtn");
      const statusEl = document.getElementById("menuStatus");

      if (startBtn && statusEl) {
        startBtn.addEventListener("click", () => {
          statusEl.textContent = "Start Game selected — gameplay coming soon.";
        });
      }

      if (levelBtn && statusEl) {
        levelBtn.addEventListener("click", () => {
          statusEl.textContent = "Level Selection coming soon.";
        });
      }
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
    State.elapsed += delta;

    ThemeRenderer.render(CanvasManager.ctx, State);
    State.rafId = window.requestAnimationFrame(frame);
  }

  /* ------------------------------------------------------------------------
   * Bootstrap
   * --------------------------------------------------------------------- */
  function init() {
    CanvasManager.init(CONFIG.canvasId);
    MenuUI.init();
    State.rafId = window.requestAnimationFrame(frame);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
