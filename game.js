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
      enamelCenter: "#1f1a15",
      enamelMid: "#14110e",
      enamelEdge: "#090807",
      brassLight: "#f0d696",
      brassMid: "#c59b4b",
      brassDeep: "#7d5a21",
      brassShadow: "#3d2a0d",
      copper: "#a8643a",
      ivory: "#f3e6c9",
      ivorySoft: "rgba(243, 230, 201, 0.58)",
      goldLine: "rgba(232, 201, 126, 0.24)",
      goldLineStrong: "rgba(232, 201, 126, 0.52)",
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
   * Theme Renderer (Ambient Pocketwatch Dial, Gears & Pendulum)
   * --------------------------------------------------------------------- */
  const ThemeRenderer = {
    render(ctx, state) {
      ctx.clearRect(0, 0, state.width, state.height);

      this.drawEnamelBackdrop(ctx, state);
      this.drawAmbientGears(ctx, state);
      this.drawPendulumSilhouette(ctx, state);
      this.drawPocketwatchDial(ctx, state);
      this.drawCenterEmblem(ctx, state);
    },

    drawEnamelBackdrop(ctx, state) {
      const { width, height, centerX, centerY } = state;
      const maxR = Math.max(width, height) * 0.72;

      const gradient = ctx.createRadialGradient(
        centerX,
        centerY * 0.92,
        10,
        centerX,
        centerY,
        maxR
      );
      gradient.addColorStop(0, CONFIG.palette.enamelCenter);
      gradient.addColorStop(0.55, CONFIG.palette.enamelMid);
      gradient.addColorStop(1, CONFIG.palette.enamelEdge);

      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);
    },

    drawGear(ctx, x, y, outerRadius, teeth, rotation, alpha) {
      const innerRadius = outerRadius * 0.84;
      const hubRadius = outerRadius * 0.28;
      const step = (Math.PI * 2) / teeth;

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rotation);
      ctx.globalAlpha = alpha;

      // Gear teeth & outer body
      ctx.beginPath();
      for (let i = 0; i < teeth; i++) {
        const a0 = i * step;
        const a1 = a0 + step * 0.22;
        const a2 = a0 + step * 0.5;
        const a3 = a0 + step * 0.72;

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

      ctx.strokeStyle = CONFIG.palette.brassMid;
      ctx.lineWidth = Math.max(1.2, outerRadius * 0.03);
      ctx.fillStyle = "rgba(140, 102, 38, 0.14)";
      ctx.fill();
      ctx.stroke();

      // Inner cutout ring
      ctx.beginPath();
      ctx.arc(0, 0, innerRadius * 0.76, 0, Math.PI * 2);
      ctx.strokeStyle = CONFIG.palette.goldLine;
      ctx.lineWidth = Math.max(1, outerRadius * 0.02);
      ctx.stroke();

      // Spokes
      const spokes = Math.min(6, Math.max(4, Math.floor(teeth / 3)));
      for (let s = 0; s < spokes; s++) {
        const angle = (s * Math.PI * 2) / spokes;
        ctx.beginPath();
        ctx.moveTo(Math.cos(angle) * hubRadius, Math.sin(angle) * hubRadius);
        ctx.lineTo(Math.cos(angle) * innerRadius * 0.76, Math.sin(angle) * innerRadius * 0.76);
        ctx.strokeStyle = CONFIG.palette.brassDeep;
        ctx.lineWidth = Math.max(2, outerRadius * 0.05);
        ctx.stroke();
      }

      // Center hub
      ctx.beginPath();
      ctx.arc(0, 0, hubRadius, 0, Math.PI * 2);
      ctx.fillStyle = CONFIG.palette.brassShadow;
      ctx.fill();
      ctx.strokeStyle = CONFIG.palette.brassLight;
      ctx.lineWidth = Math.max(1, outerRadius * 0.025);
      ctx.stroke();

      ctx.restore();
    },

    drawAmbientGears(ctx, state) {
      const { centerX, centerY, dialRadius, elapsed } = state;

      // Subtle interlocking decorative gears in the background
      this.drawGear(
        ctx,
        centerX - dialRadius * 0.78,
        centerY - dialRadius * 0.42,
        dialRadius * 0.42,
        14,
        elapsed * 0.12,
        0.35
      );
      this.drawGear(
        ctx,
        centerX + dialRadius * 0.82,
        centerY + dialRadius * 0.36,
        dialRadius * 0.48,
        16,
        -elapsed * 0.1,
        0.32
      );
      this.drawGear(
        ctx,
        centerX + dialRadius * 0.56,
        centerY - dialRadius * 0.54,
        dialRadius * 0.28,
        10,
        elapsed * 0.18,
        0.25
      );
      this.drawGear(
        ctx,
        centerX - dialRadius * 0.55,
        centerY + dialRadius * 0.58,
        dialRadius * 0.26,
        10,
        -elapsed * 0.16,
        0.24
      );
    },

    drawPendulumSilhouette(ctx, state) {
      const { centerX, centerY, dialRadius, elapsed } = state;
      const pivotY = centerY - dialRadius * 0.1;
      const rodLength = dialRadius * 0.88;
      const swingAngle = Math.sin(elapsed * 1.15) * 0.26;
      const bobRadius = Math.max(10, dialRadius * 0.095);

      ctx.save();
      ctx.translate(centerX, pivotY);
      ctx.rotate(swingAngle);

      // Rod
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, rodLength);
      ctx.strokeStyle = "rgba(197, 155, 75, 0.36)";
      ctx.lineWidth = Math.max(1.5, dialRadius * 0.014);
      ctx.stroke();

      // Pendulum bob
      const bobGrad = ctx.createRadialGradient(
        -bobRadius * 0.28,
        rodLength - bobRadius * 0.28,
        bobRadius * 0.1,
        0,
        rodLength,
        bobRadius
      );
      bobGrad.addColorStop(0, "rgba(240, 214, 150, 0.55)");
      bobGrad.addColorStop(0.65, "rgba(197, 155, 75, 0.32)");
      bobGrad.addColorStop(1, "rgba(61, 42, 13, 0.45)");

      ctx.beginPath();
      ctx.arc(0, rodLength, bobRadius, 0, Math.PI * 2);
      ctx.fillStyle = bobGrad;
      ctx.fill();
      ctx.strokeStyle = "rgba(232, 201, 126, 0.42)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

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
      bezelGrad.addColorStop(0.35, CONFIG.palette.brassMid);
      bezelGrad.addColorStop(0.7, CONFIG.palette.brassDeep);
      bezelGrad.addColorStop(1, CONFIG.palette.brassLight);

      ctx.beginPath();
      ctx.arc(0, 0, dialRadius, 0, Math.PI * 2);
      ctx.strokeStyle = bezelGrad;
      ctx.lineWidth = Math.max(3, dialRadius * 0.032);
      ctx.stroke();

      // Inner filigree ring
      ctx.beginPath();
      ctx.arc(0, 0, dialRadius * 0.91, 0, Math.PI * 2);
      ctx.strokeStyle = CONFIG.palette.goldLineStrong;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Minute / hour tick marks
      for (let i = 0; i < 60; i++) {
        const angle = (i * Math.PI * 2) / 60 - Math.PI / 2;
        const isHour = i % 5 === 0;
        const outerR = dialRadius * 0.89;
        const innerR = isHour ? dialRadius * 0.81 : dialRadius * 0.85;

        ctx.beginPath();
        ctx.moveTo(Math.cos(angle) * innerR, Math.sin(angle) * innerR);
        ctx.lineTo(Math.cos(angle) * outerR, Math.sin(angle) * outerR);
        ctx.strokeStyle = isHour ? CONFIG.palette.brassLight : CONFIG.palette.goldLineStrong;
        ctx.lineWidth = isHour ? 2 : 1;
        ctx.stroke();
      }

      // Roman numerals
      const numeralRadius = dialRadius * 0.72;
      const fontSize = Math.max(10, Math.floor(dialRadius * 0.088));
      ctx.font = `600 ${fontSize}px "Cinzel", Georgia, serif`;
      ctx.fillStyle = "rgba(243, 230, 201, 0.78)";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      for (let i = 0; i < 12; i++) {
        const angle = (i * Math.PI * 2) / 12 - Math.PI / 2;
        const x = Math.cos(angle) * numeralRadius;
        const y = Math.sin(angle) * numeralRadius;
        ctx.fillText(CONFIG.romanNumerals[i], x, y);
      }

      // Inner hairline circle
      ctx.beginPath();
      ctx.arc(0, 0, dialRadius * 0.56, 0, Math.PI * 2);
      ctx.strokeStyle = CONFIG.palette.goldLine;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.restore();
    },

    drawCenterEmblem(ctx, state) {
      const { centerX, centerY, dialRadius } = state;

      ctx.save();
      ctx.translate(centerX, centerY);

      // Subtle dark plate behind text for crisp readability
      const plateR = dialRadius * 0.44;
      const plateGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, plateR);
      plateGrad.addColorStop(0, "rgba(18, 14, 11, 0.88)");
      plateGrad.addColorStop(0.75, "rgba(18, 14, 11, 0.55)");
      plateGrad.addColorStop(1, "rgba(18, 14, 11, 0)");

      ctx.beginPath();
      ctx.arc(0, 0, plateR, 0, Math.PI * 2);
      ctx.fillStyle = plateGrad;
      ctx.fill();

      // Title
      const titleSize = Math.max(15, Math.floor(dialRadius * 0.125));
      ctx.font = `700 ${titleSize}px "Cinzel", Georgia, serif`;
      ctx.fillStyle = CONFIG.palette.brassLight;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("CHRONO GEAR", 0, -dialRadius * 0.05);

      // Subtitle
      const subSize = Math.max(10, Math.floor(dialRadius * 0.068));
      ctx.font = `italic 500 ${subSize}px "Cormorant Garamond", Georgia, serif`;
      ctx.fillStyle = CONFIG.palette.ivorySoft;
      ctx.fillText("The Pendulum Puzzle", 0, dialRadius * 0.075);

      // Small center pivot jewel
      ctx.beginPath();
      ctx.arc(0, -dialRadius * 0.17, Math.max(3, dialRadius * 0.018), 0, Math.PI * 2);
      ctx.fillStyle = CONFIG.palette.copper;
      ctx.fill();
      ctx.strokeStyle = CONFIG.palette.brassLight;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.restore();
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
        State.elapsed += delta;

        ThemeRenderer.render(CanvasManager.ctx, State);
        State.rafId = window.requestAnimationFrame(tick);
      };

      State.rafId = window.requestAnimationFrame(tick);
    },
  };

  /* ------------------------------------------------------------------------
   * App Entrypoint
   * --------------------------------------------------------------------- */
  const App = {
    init() {
      CanvasManager.init(CONFIG.canvasId);
      Loop.start();
    },
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => App.init());
  } else {
    App.init();
  }
})();
