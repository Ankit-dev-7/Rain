const PALETTE = {
  skyTop: "#e6f2fa",
  skyBottom: "#cde6f5",
  cloud: "#ffffff",
  cloudShadow: "#dceaf3",
  rainDrop: "rgba(59, 130, 182, 0.58)",
  runoffWater: "rgba(44, 125, 184, 0.85)",
  percolationDrop: "rgba(59, 130, 182, 0.65)",
  groundwaterStream: "rgba(77, 148, 196, 0.55)",
  grassTop: "#5c9e63",
  grassEdge: "#44804b",
  wetlandPatch: "#5b9c8c",
  drainGrate: "#4c5459",
  road: "#7b8287",
  roadLine: "#d8dee2",
  buildingWall: "#f2ece1",
  buildingRoof: "#b5654c",
  buildingWindow: "#7da8c4",
  riverWater: "#4d94c4",
  riverDeep: "#36739e",
  floodWater: "rgba(59, 130, 182, 0.48)",
  topsoil: "#8c6445",
  topsoilWet: "#6d4b31",
  sandyTopsoil: "#b89568",
  sandyWet: "#947349",
  clayTopsoil: "#785745",
  clayWet: "#573d2f",
  subsoil: "#6e4d34",
  bedrock: "#524942",
  layerDivider: "rgba(35, 43, 36, 0.14)",
  splitDivider: "rgba(35, 43, 36, 0.28)"
};

const SOIL_VISUALS = {
  sandy: {
    dry: PALETTE.sandyTopsoil,
    wet: PALETTE.sandyWet,
    percolationMultiplier: 1.55
  },
  loamy: {
    dry: PALETTE.topsoil,
    wet: PALETTE.topsoilWet,
    percolationMultiplier: 1.0
  },
  clay: {
    dry: PALETTE.clayTopsoil,
    wet: PALETTE.clayWet,
    percolationMultiplier: 0.45
  }
};

export class LandscapeRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");

    this.splitComparison = false;
    this.showVillageDetails = false;
    this.vegetationCoverage = 0.5;
    this.groundSlope = 0.35;
    this.riverLevel = 0.25;
    this.villageMeasures = {
      plantTrees: false,
      greenSpaces: false,
      restoreWetlands: false,
      reduceConcrete: false,
      improveDrainage: false
    };

    this.clouds = [
      { xRatio: 0.16, yRatio: 0.13, scale: 1.0, speedRatio: 0.012 },
      { xRatio: 0.48, yRatio: 0.09, scale: 0.85, speedRatio: 0.008 },
      { xRatio: 0.78, yRatio: 0.15, scale: 0.95, speedRatio: 0.015 }
    ];

    this.rainIntensity = 0.5;
    this.maxDrops = 160;
    this.drops = Array.from({ length: this.maxDrops }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      speed: 0.75 + (i % 7) * 0.06,
      length: 9 + (i % 5) * 2
    }));

    this.soilType = "loamy";
    this.runoffRate = 0;
    this.rechargeRate = 0;
    this.soilSaturation = 0.38;

    this.runoffParticles = Array.from({ length: 28 }, (_, i) => ({
      t: i / 28,
      speed: 0.22 + (i % 5) * 0.04,
      offset: (i % 3) * 1.5
    }));

    this.subsurfaceParticles = Array.from({ length: 24 }, (_, i) => ({
      xRatio: 0.08 + ((i * 0.032) % 0.65),
      depthProgress: (i % 8) / 8,
      speed: 0.14 + (i % 4) * 0.03
    }));
  }

  setRainIntensity(value) {
    this.rainIntensity = Math.max(0, Math.min(1, Number(value) || 0));
  }

  setVegetationCoverage(value) {
    this.vegetationCoverage = Math.max(0, Math.min(1, Number(value) || 0));
  }

  setGroundSlope(value) {
    this.groundSlope = Math.max(0.05, Math.min(1.0, Number(value) || 0.05));
  }

  setSplitComparison(enabled) {
    this.splitComparison = Boolean(enabled);
  }

  setVillageMode(enabled) {
    this.showVillageDetails = Boolean(enabled);
  }

  syncSimulationState(sim) {
    if (!sim) return;
    this.soilType = sim.soilType || "loamy";
    this.vegetationCoverage = sim.vegetationCoverage ?? this.vegetationCoverage;
    this.groundSlope = sim.groundSlope ?? this.groundSlope;
    this.riverLevel = sim.riverLevel ?? this.riverLevel;
    this.runoffRate = sim.currentRunoffRate || 0;
    this.rechargeRate = sim.currentRechargeRate || 0;
    this.soilSaturation = sim.getSoilSaturationRatio();
    if (sim.villageMeasures) {
      this.villageMeasures = { ...sim.villageMeasures };
    }
  }

  getMetrics(width = this.canvas.width, height = this.canvas.height) {
    const slopeShift = (this.groundSlope - 0.35) * height * 0.12;
    const surfaceLeftY = Math.max(height * 0.31, Math.min(height * 0.49, height * 0.42 - slopeShift));
    const riverY = height * 0.55;
    const subsoilTopY = height * 0.66;
    const bedrockTopY = height * 0.83;

    return {
      w: width,
      h: height,
      surfaceLeftY,
      riverY,
      subsoilTopY,
      bedrockTopY,
      riverStartX: width * 0.72,
      riverEndX: width * 0.88
    };
  }

  getSurfaceYAt(x, m) {
    const slopeEnd = m.riverStartX;
    if (x <= slopeEnd) {
      const t = Math.max(0, Math.min(1, x / slopeEnd));
      const smooth = t * t * (3 - 2 * t);
      return m.surfaceLeftY + (m.riverY - m.surfaceLeftY) * smooth;
    }

    if (x <= m.riverEndX) {
      const span = Math.max(1, m.riverEndX - m.riverStartX);
      const u = (x - m.riverStartX) / span;
      const bowl = 4 * u * (1 - u);
      return m.riverY + m.h * 0.025 * bowl;
    }

    const rightT = Math.max(0, Math.min(1, (x - m.riverEndX) / (m.w - m.riverEndX)));
    return m.riverY - m.h * 0.035 * rightT;
  }

  update(dtSeconds) {
    const dt = Math.min(dtSeconds, 0.05);

    for (const cloud of this.clouds) {
      cloud.xRatio += cloud.speedRatio * dt;
      if (cloud.xRatio > 1.12) {
        cloud.xRatio = -0.12;
      }
    }

    if (this.rainIntensity > 0.01) {
      const activeCount = Math.floor(this.maxDrops * this.rainIntensity);
      for (let i = 0; i < activeCount; i++) {
        const drop = this.drops[i];
        drop.y += drop.speed * (0.75 + this.rainIntensity * 0.55) * dt;
        drop.x += drop.speed * 0.08 * dt;

        if (drop.y > 0.68 || drop.x > 1.05) {
          drop.x = Math.random() * 1.05 - 0.05;
          drop.y = -0.05 - Math.random() * 0.1;
        }
      }
    }

    const slopeSpeedBoost = 0.75 + this.groundSlope * 0.85;
    const runoffFactor = Math.min(1.6, Math.max(0.15, this.runoffRate / 2.5)) * slopeSpeedBoost;
    for (const p of this.runoffParticles) {
      p.t += p.speed * (0.35 + runoffFactor) * dt;
      if (p.t > 1) {
        p.t = Math.random() * 0.15;
      }
    }

    const soilVis = SOIL_VISUALS[this.soilType] || SOIL_VISUALS.loamy;
    const subFactor =
      Math.max(0.15, Math.min(1.5, this.soilSaturation + this.rechargeRate * 0.4)) *
      soilVis.percolationMultiplier;

    for (const sp of this.subsurfaceParticles) {
      sp.depthProgress += sp.speed * subFactor * dt;
      sp.xRatio += 0.022 * Math.min(1.4, subFactor) * dt;

      if (sp.depthProgress > 1 || sp.xRatio > 0.74) {
        sp.depthProgress = 0;
        sp.xRatio = 0.06 + Math.random() * 0.6;
      }
    }
  }

  drawSkyAndClouds(m) {
    const skyGrad = this.ctx.createLinearGradient(0, 0, 0, m.riverY + m.h * 0.04);
    skyGrad.addColorStop(0, PALETTE.skyTop);
    skyGrad.addColorStop(1, PALETTE.skyBottom);

    this.ctx.fillStyle = skyGrad;
    this.ctx.fillRect(0, 0, m.w, m.riverY + m.h * 0.04);

    const baseScale = Math.max(0.65, Math.min(1.3, m.w / 900));
    for (const cloud of this.clouds) {
      this.drawCloud(cloud.xRatio * m.w, cloud.yRatio * m.h, baseScale * cloud.scale);
    }
  }

  drawCloud(cx, cy, scale) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.fillStyle = PALETTE.cloud;
    ctx.beginPath();
    ctx.arc(-24, 4, 18, 0, Math.PI * 2);
    ctx.arc(-4, -6, 24, 0, Math.PI * 2);
    ctx.arc(20, 0, 19, 0, Math.PI * 2);
    ctx.arc(36, 8, 13, 0, Math.PI * 2);
    ctx.roundRect(-34, 4, 78, 18, 9);
    ctx.fill();
    ctx.fillStyle = PALETTE.cloudShadow;
    ctx.fillRect(-26, 18, 62, 3);
    ctx.restore();
  }

  drawRain(m) {
    if (this.rainIntensity <= 0.01) return;

    const activeCount = Math.floor(this.maxDrops * this.rainIntensity);
    const ctx = this.ctx;

    ctx.save();
    ctx.strokeStyle = PALETTE.rainDrop;
    ctx.lineWidth = Math.max(1.1, m.w / 750);
    ctx.lineCap = "round";

    ctx.beginPath();
    for (let i = 0; i < activeCount; i++) {
      const drop = this.drops[i];
      const px = drop.x * m.w;
      const py = drop.y * m.h;
      const groundY = this.getSurfaceYAt(px, m);

      if (py >= groundY) continue;

      const endY = Math.min(py + drop.length, groundY);
      const ratio = (endY - py) / Math.max(1, drop.length);
      const endX = px + drop.length * 0.14 * ratio;
      ctx.moveTo(px, py);
      ctx.lineTo(endX, endY);
    }
    ctx.stroke();
    ctx.restore();
  }

  drawSoilLayers(m, soilSatOverride = null) {
    const ctx = this.ctx;
    const soilVis = SOIL_VISUALS[this.soilType] || SOIL_VISUALS.loamy;
    const sat = soilSatOverride ?? this.soilSaturation;

    ctx.fillStyle = sat > 0.6 ? soilVis.wet : soilVis.dry;
    ctx.beginPath();
    ctx.moveTo(0, m.h);
    for (let x = 0; x <= m.w; x += 12) {
      ctx.lineTo(x, this.getSurfaceYAt(x, m));
    }
    ctx.lineTo(m.w, m.h);
    ctx.closePath();
    ctx.fill();

    if (sat > 0.05) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, m.subsoilTopY);
      for (let x = 0; x <= m.w; x += 12) {
        ctx.lineTo(x, this.getSurfaceYAt(x, m));
      }
      ctx.lineTo(m.w, m.subsoilTopY);
      ctx.closePath();
      ctx.fillStyle = `rgba(59, 130, 182, ${0.06 + sat * 0.12})`;
      ctx.fill();
      ctx.restore();
    }

    ctx.fillStyle = PALETTE.subsoil;
    ctx.fillRect(0, m.subsoilTopY, m.w, m.bedrockTopY - m.subsoilTopY);
    ctx.fillStyle = PALETTE.bedrock;
    ctx.fillRect(0, m.bedrockTopY, m.w, m.h - m.bedrockTopY);
    ctx.strokeStyle = PALETTE.layerDivider;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, m.subsoilTopY);
    ctx.lineTo(m.w, m.subsoilTopY);
    ctx.moveTo(0, m.bedrockTopY);
    ctx.lineTo(m.w, m.bedrockTopY);
    ctx.stroke();
  }

  drawWaterMovement(m, runoffRateOverride = null, percolateScale = 1) {
    const ctx = this.ctx;
    const effectiveRunoff = runoffRateOverride ?? this.runoffRate;
    const activeRunoffCount = Math.min(
      this.runoffParticles.length,
      Math.floor((effectiveRunoff / 3.5) * this.runoffParticles.length)
    );

    if (activeRunoffCount > 0) {
      ctx.save();
      ctx.fillStyle = PALETTE.runoffWater;
      const startX = m.w * 0.05;
      const endX = m.riverStartX;

      for (let i = 0; i < activeRunoffCount; i++) {
        const p = this.runoffParticles[i];
        const x = startX + (endX - startX) * p.t;
        const y = this.getSurfaceYAt(x, m) - 2 - p.offset;
        ctx.beginPath();
        ctx.ellipse(x, y, 4.5, 2, 0.15, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.save();
    for (const sp of this.subsurfaceParticles) {
      const px = sp.xRatio * m.w;
      const topY = this.getSurfaceYAt(px, m) + 6;
      const bottomY = m.bedrockTopY - 6;
      if (bottomY <= topY) continue;
      const prog = (sp.depthProgress * percolateScale) % 1;
      const py = topY + (bottomY - topY) * prog;
      const isDeep = py > m.subsoilTopY;
      ctx.fillStyle = isDeep ? PALETTE.groundwaterStream : PALETTE.percolationDrop;
      ctx.beginPath();
      ctx.arc(px, py, isDeep ? 2.8 : 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawTerrainAndRiver(m, showGrass = true) {
    const ctx = this.ctx;

    if (showGrass) {
      ctx.strokeStyle = PALETTE.grassTop;
      ctx.lineWidth = Math.max(7, m.h * 0.02);
      ctx.lineCap = "round";
      ctx.beginPath();
      for (let x = 0; x <= m.w; x += 8) {
        const y = this.getSurfaceYAt(x, m);
        if (x >= m.riverStartX - 6 && x <= m.riverEndX + 6) {
          ctx.moveTo(x, y);
          continue;
        }
        if (x === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
    }

    if (this.showVillageDetails && this.villageMeasures.restoreWetlands) {
      const wetStart = m.w * 0.61;
      const wetEnd = m.riverStartX - 2;
      const wetY = this.getSurfaceYAt((wetStart + wetEnd) * 0.5, m);
      ctx.save();
      ctx.fillStyle = PALETTE.wetlandPatch;
      ctx.beginPath();
      ctx.ellipse((wetStart + wetEnd) * 0.5, wetY + 1, (wetEnd - wetStart) * 0.52, 6, 0.06, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const leftBankY = this.getSurfaceYAt(m.riverStartX, m);
    const rightBankY = this.getSurfaceYAt(m.riverEndX, m);
    const centerX = (m.riverStartX + m.riverEndX) * 0.5;
    const channelSpan = m.riverEndX - m.riverStartX;
    const maxDepth = m.h * 0.065;
    const clampedLevel = Math.max(0.12, Math.min(1.65, this.riverLevel));
    const depthRatio = Math.min(1.15, clampedLevel);
    const currentDepth = maxDepth * depthRatio;
    const waterSurfaceY = Math.max(leftBankY, rightBankY) - Math.max(0, (depthRatio - 0.5) * maxDepth * 0.45);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(m.riverStartX, waterSurfaceY);
    ctx.lineTo(m.riverEndX, waterSurfaceY);
    ctx.quadraticCurveTo(
      centerX,
      waterSurfaceY + currentDepth * 1.45,
      m.riverStartX,
      waterSurfaceY
    );
    ctx.closePath();

    ctx.fillStyle = PALETTE.riverWater;
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = PALETTE.riverDeep;
    ctx.beginPath();
    ctx.moveTo(m.riverStartX + channelSpan * 0.12, waterSurfaceY + currentDepth * 0.55);
    ctx.lineTo(m.riverEndX - channelSpan * 0.12, waterSurfaceY + currentDepth * 0.55);
    ctx.quadraticCurveTo(
      centerX,
      waterSurfaceY + currentDepth * 1.45,
      m.riverStartX + channelSpan * 0.12,
      waterSurfaceY + currentDepth * 0.55
    );
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    if (this.riverLevel > 1.0) {
      const overflowExcess = Math.min(0.65, this.riverLevel - 1.0);
      const spreadRatio = Math.min(0.32, overflowExcess * 0.45);
      const floodStartX = Math.max(m.w * 0.38, m.riverStartX - m.w * spreadRatio);
      const floodEndX = Math.min(m.w * 0.98, m.riverEndX + m.w * (spreadRatio * 0.6));
      const floodLift = 2 + overflowExcess * 6;

      ctx.save();
      ctx.fillStyle = PALETTE.floodWater;
      ctx.beginPath();
      for (let x = floodStartX; x <= floodEndX; x += 8) {
        const yTop = this.getSurfaceYAt(x, m) - floodLift;
        if (x === floodStartX) ctx.moveTo(x, yTop);
        else ctx.lineTo(x, yTop);
      }
      ctx.lineTo(floodEndX, this.getSurfaceYAt(floodEndX, m) + 3);
      for (let x = floodEndX; x >= floodStartX; x -= 8) {
        ctx.lineTo(x, this.getSurfaceYAt(x, m) + 3);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  drawTree(x, groundY, scale) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, groundY);
    ctx.scale(scale, scale);

    ctx.fillStyle = "#694932";
    ctx.fillRect(-4, -24, 8, 24);

    ctx.fillStyle = PALETTE.grassEdge;
    ctx.beginPath();
    ctx.arc(0, -32, 15, 0, Math.PI * 2);
    ctx.arc(-10, -24, 11, 0, Math.PI * 2);
    ctx.arc(10, -24, 11, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.grassTop;
    ctx.beginPath();
    ctx.arc(-2, -35, 12, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  drawRoadAndBuildings(m, heavyConcrete = false) {
    const ctx = this.ctx;
    const scale = Math.max(0.7, Math.min(1.2, m.w / 950));

    const concreteReduction = this.showVillageDetails && this.villageMeasures.reduceConcrete ? 0.55 : 1.0;
    const roadStartX = heavyConcrete ? m.w * 0.14 : m.w * 0.44;
    const roadWidth = (heavyConcrete ? m.w * 0.46 : m.w * 0.15) * concreteReduction;
    const roadStartY = this.getSurfaceYAt(roadStartX, m);
    const roadEndY = this.getSurfaceYAt(roadStartX + roadWidth, m);

    ctx.strokeStyle = PALETTE.road;
    ctx.lineWidth = Math.max(7, (heavyConcrete ? 11 : 9) * scale);
    ctx.beginPath();
    ctx.moveTo(roadStartX, roadStartY + 1);
    ctx.lineTo(roadStartX + roadWidth, roadEndY + 1);
    ctx.stroke();

    ctx.save();
    ctx.strokeStyle = PALETTE.roadLine;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(roadStartX + 6, roadStartY + 1);
    ctx.lineTo(roadStartX + roadWidth - 6, roadEndY + 1);
    ctx.stroke();
    ctx.restore();

    if (this.showVillageDetails && this.villageMeasures.improveDrainage) {
      const drainX = roadStartX + roadWidth + 6;
      const drainY = this.getSurfaceYAt(drainX, m);
      ctx.fillStyle = PALETTE.drainGrate;
      ctx.fillRect(drainX - 4, drainY - 2, 8, 4);
    }

    const houseX = heavyConcrete ? m.w * 0.34 : m.w * 0.52;
    const houseY = this.getSurfaceYAt(houseX, m);
    this.drawHouse(houseX, houseY, scale * 0.85);

    if (this.showVillageDetails) {
      const cottageX = m.w * 0.39;
      const cottageY = this.getSurfaceYAt(cottageX, m);
      this.drawHouse(cottageX, cottageY, scale * 0.72);
    }

    if (heavyConcrete) {
      const secondHouseX = m.w * 0.52;
      const secondHouseY = this.getSurfaceYAt(secondHouseX, m);
      this.drawHouse(secondHouseX, secondHouseY, scale * 0.8);
    }
  }

  drawHouse(x, groundY, scale) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, groundY);
    ctx.scale(scale, scale);

    ctx.fillStyle = PALETTE.buildingWall;
    ctx.strokeStyle = "#cfc7b8";
    ctx.lineWidth = 1.5;
    ctx.fillRect(-18, -24, 36, 24);
    ctx.strokeRect(-18, -24, 36, 24);

    ctx.fillStyle = PALETTE.buildingRoof;
    ctx.beginPath();
    ctx.moveTo(-22, -24);
    ctx.lineTo(0, -40);
    ctx.lineTo(22, -24);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = PALETTE.buildingWindow;
    ctx.fillRect(-6, -16, 10, 9);

    ctx.restore();
  }

  drawPaneLabel(label, x, y) {
    const ctx = this.ctx;
    ctx.save();
    ctx.font = "600 12px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    const padX = 8;
    const textW = ctx.measureText(label).width;
    ctx.fillStyle = "rgba(255, 255, 255, 0.88)";
    ctx.strokeStyle = "rgba(35, 43, 36, 0.15)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, textW + padX * 2, 22, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#232b24";
    ctx.fillText(label, x + padX, y + 15);
    ctx.restore();
  }

  renderSingleScene(w, h, mode) {
    const m = this.getMetrics(w, h);
    this.drawSkyAndClouds(m);

    const isConcretePane = mode === "concrete";
    const sat = isConcretePane ? Math.max(0.1, this.soilSaturation * 0.75) : this.soilSaturation;
    this.drawSoilLayers(m, sat);

    const runoffOverride = isConcretePane
      ? Math.max(this.runoffRate * 1.65, this.rainIntensity * 4.5)
      : Math.max(0, this.runoffRate * 0.45);

    this.drawWaterMovement(m, runoffOverride, isConcretePane ? 0.35 : 1.15);
    this.drawTerrainAndRiver(m, !isConcretePane);

    const treeScale = Math.max(0.65, Math.min(1.15, w / 950));
    if (!isConcretePane) {
      const allTreeRatios = [0.09, 0.18, 0.27, 0.36, 0.46, 0.56];
      const activeTrees = Math.max(1, Math.round(allTreeRatios.length * this.vegetationCoverage));
      for (let i = 0; i < activeTrees; i++) {
        const tx = w * allTreeRatios[i];
        const ty = this.getSurfaceYAt(tx, m);
        this.drawTree(tx, ty, treeScale * 0.9);
      }
      this.drawRoadAndBuildings(m, false);
    } else {
      const urbanTrees = Math.round(2 * this.vegetationCoverage);
      for (let i = 0; i < urbanTrees; i++) {
        const tx = w * (0.09 + i * 0.08);
        const ty = this.getSurfaceYAt(tx, m);
        this.drawTree(tx, ty, treeScale * 0.75);
      }
      this.drawRoadAndBuildings(m, true);
    }

    this.drawRain(m);
  }

  render() {
    if (!this.canvas || this.canvas.width === 0 || this.canvas.height === 0) {
      return;
    }

    const w = this.canvas.width;
    const h = this.canvas.height;
    this.ctx.clearRect(0, 0, w, h);

    if (!this.splitComparison) {
      this.renderSingleScene(w, h, "default");
      return;
    }

    const halfW = Math.floor(w / 2);

    this.ctx.save();
    this.ctx.beginPath();
    this.ctx.rect(0, 0, halfW, h);
    this.ctx.clip();
    this.renderSingleScene(halfW, h, "forest");
    this.drawPaneLabel("Forest (Pervious)", 12, 12);
    this.ctx.restore();

    this.ctx.save();
    this.ctx.translate(halfW, 0);
    this.ctx.beginPath();
    this.ctx.rect(0, 0, w - halfW, h);
    this.ctx.clip();
    this.renderSingleScene(w - halfW, h, "concrete");
    this.drawPaneLabel("Concrete (Impervious)", 12, 12);
    this.ctx.restore();

    this.ctx.save();
    this.ctx.strokeStyle = PALETTE.splitDivider;
    this.ctx.lineWidth = 2;
    this.ctx.beginPath();
    this.ctx.moveTo(halfW, 0);
    this.ctx.lineTo(halfW, h);
    this.ctx.stroke();
    this.ctx.restore();
  }
}