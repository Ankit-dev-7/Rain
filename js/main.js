import { CHAPTERS } from "./chapters.js";
import { LandscapeRenderer } from "./landscape.js";
import { WaterSimulation } from "./simulation.js";

const SOIL_NOTES = {
  sandy: "Fast intake, lower storage",
  loamy: "Balanced intake & storage",
  clay: "Slow intake, more runoff"
};

function formatRainLabel(percent) {
  if (percent === 0) return "Dry (0%)";
  if (percent < 35) return `Light (${percent}%)`;
  if (percent < 75) return `Moderate (${percent}%)`;
  return `Heavy (${percent}%)`;
}

function formatSlopeLabel(percent) {
  if (percent < 25) return `Gentle (${percent}%)`;
  if (percent < 65) return `Moderate (${percent}%)`;
  return `Steep (${percent}%)`;
}

document.addEventListener("DOMContentLoaded", () => {
  const introScreen = document.getElementById("intro-screen");
  const appScreen = document.getElementById("app-screen");
  const startBtn = document.getElementById("start-btn");
  const backIntroBtn = document.getElementById("back-intro-btn");
  const canvas = document.getElementById("landscape-canvas");
  const statusHint = document.getElementById("canvas-status");
  const chapterTitle = document.getElementById("chapter-title");
  const chapterSummary = document.getElementById("chapter-summary");
  const chapterExplanation = document.getElementById("chapter-explanation");
  const chapterAssumption = document.getElementById("chapter-assumption");
  const pills = Array.from(document.querySelectorAll("#chapter-nav .pill"));
  const soilButtons = Array.from(document.querySelectorAll("#soil-type-group .seg-btn"));
  const soilTypeNote = document.getElementById("soil-type-note");
  const rainSlider = document.getElementById("rain-intensity-slider");
  const rainLabel = document.getElementById("rain-intensity-label");
  const vegSlider = document.getElementById("vegetation-slider");
  const vegLabel = document.getElementById("vegetation-label");

  const floodControls = document.getElementById("flood-controls");
  const slopeSlider = document.getElementById("slope-slider");
  const slopeLabel = document.getElementById("slope-label");
  const initMoistureSlider = document.getElementById("init-moisture-slider");
  const initMoistureLabel = document.getElementById("init-moisture-label");
  const statRiverLevel = document.getElementById("stat-river-level");
  const floodBadge = document.getElementById("flood-badge");

  const villageControls = document.getElementById("village-controls");
  const measureInputs = Array.from(document.querySelectorAll("#village-controls input[data-measure]"));
  const saveBaselineBtn = document.getElementById("save-baseline-btn");
  const rerunVillageBtn = document.getElementById("rerun-village-btn");
  const villageCompareBox = document.getElementById("village-compare-box");
  const beforeRunVals = document.getElementById("before-run-vals");
  const afterRunVals = document.getElementById("after-run-vals");

  const resetBtn = document.getElementById("reset-sim-btn");

  const comparisonBox = document.getElementById("comparison-box");
  const compForestVals = document.getElementById("comp-forest-vals");
  const compConcreteVals = document.getElementById("comp-concrete-vals");

  const statInfiltration = document.getElementById("stat-infiltration");
  const statRunoff = document.getElementById("stat-runoff");
  const statSoil = document.getElementById("stat-soil");
  const statDuration = document.getElementById("stat-duration");

  const simulation = new WaterSimulation();
  const renderer = new LandscapeRenderer(canvas);

  let activeChapter = 1;
  let rafId = null;
  let lastTimestamp = null;
  let uiSyncAccumulator = 0;

  function canAnimate() {
    return !document.hidden && !appScreen.hidden;
  }

  function updateReadouts() {
    const snap = simulation.getSnapshot();
    if (statInfiltration) {
      statInfiltration.textContent = `${snap.infiltrationRate.toFixed(1)} mm/s`;
    }
    if (statRunoff) {
      statRunoff.textContent = `${snap.runoffRate.toFixed(1)} mm/s`;
    }
    if (statSoil) {
      statSoil.textContent = `${Math.round(snap.soilStorage)} / ${snap.maxSoilStorage} mm`;
    }
    if (statDuration) {
      statDuration.textContent = `${Math.floor(snap.elapsedDurationSec)} s`;
    }

    if (statRiverLevel && floodBadge) {
      const riverPct = Math.round(snap.riverLevel * 100);
      statRiverLevel.textContent = `${riverPct}%`;
      if (snap.isFlooding) {
        floodBadge.textContent = "Overflow";
        floodBadge.className = "flood-badge alert";
      } else {
        floodBadge.textContent = "Normal";
        floodBadge.className = "flood-badge calm";
      }
    }

    if (activeChapter === 3 && comparisonBox && compForestVals && compConcreteVals) {
      const comp = simulation.getComparisonSnapshot();
      compForestVals.textContent = `${comp.forest.runoffRate.toFixed(1)} / ${comp.forest.infiltrationRate.toFixed(1)} mm/s`;
      compConcreteVals.textContent = `${comp.concrete.runoffRate.toFixed(1)} / ${comp.concrete.infiltrationRate.toFixed(1)} mm/s`;
    }

    if (activeChapter === 5 && snap.savedComparison && villageCompareBox && beforeRunVals && afterRunVals) {
      villageCompareBox.hidden = false;
      beforeRunVals.textContent = `${snap.savedComparison.runoffRate.toFixed(1)} mm/s / ${Math.round(snap.savedComparison.riverLevel * 100)}%`;
      afterRunVals.textContent = `${snap.runoffRate.toFixed(1)} mm/s / ${Math.round(snap.riverLevel * 100)}%`;
    } else if (villageCompareBox) {
      villageCompareBox.hidden = true;
    }
  }

  function setSoilType(soilKey) {
    simulation.setSoilType(soilKey, false);
    renderer.syncSimulationState(simulation);

    soilButtons.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.soil === soilKey);
    });

    if (soilTypeNote) {
      soilTypeNote.textContent = SOIL_NOTES[soilKey] || SOIL_NOTES.loamy;
    }

    updateReadouts();
  }

  function resetCurrentScenarioRun({ clearMeasures = false } = {}) {
    if (clearMeasures) {
      simulation.clearVillageMeasures();
      measureInputs.forEach((input) => {
        input.checked = false;
      });
    }

    const currentRain = (Number(rainSlider?.value) || 0) / 100;
    const currentVeg = (Number(vegSlider?.value) || 0) / 100;
    const currentSlope = (Number(slopeSlider?.value) || 35) / 100;
    const currentMoist = (Number(initMoistureSlider?.value) || 38) / 100;

    simulation.setGroundSlope(currentSlope);
    simulation.reset();
    simulation.setInitialSoilMoisture(currentMoist);
    simulation.setRainIntensity(currentRain);
    simulation.setVegetationCoverage(currentVeg);
    renderer.syncSimulationState(simulation);
    updateReadouts();
  }

  function stepAnimation(timestamp) {
    if (!canAnimate()) {
      rafId = null;
      lastTimestamp = null;
      return;
    }

    if (lastTimestamp === null) {
      lastTimestamp = timestamp;
    }
    const dtSeconds = (timestamp - lastTimestamp) / 1000;
    lastTimestamp = timestamp;

    simulation.step(dtSeconds);
    renderer.syncSimulationState(simulation);
    renderer.update(dtSeconds);
    renderer.render();

    uiSyncAccumulator += dtSeconds;
    if (uiSyncAccumulator >= 0.12) {
      uiSyncAccumulator = 0;
      updateReadouts();
    }

    rafId = requestAnimationFrame(stepAnimation);
  }

  function startAnimationLoop() {
    if (rafId !== null || !canAnimate()) return;
    lastTimestamp = null;
    rafId = requestAnimationFrame(stepAnimation);
  }

  function stopAnimationLoop() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    lastTimestamp = null;
  }

  function resizeCanvas() {
    if (appScreen.hidden || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.floor(rect.width * dpr));
    const height = Math.max(1, Math.floor(rect.height * dpr));

    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    if (!rafId && canAnimate()) {
      renderer.render();
    }
  }

  function setChapter(chapterNum) {
    activeChapter = chapterNum;
    pills.forEach((pill) => {
      const isCurrent = Number(pill.dataset.chapter) === chapterNum;
      pill.classList.toggle("active", isCurrent);
    });

    const isChapterThree = chapterNum === 3;
    const isChapterFour = chapterNum === 4;
    const isChapterFive = chapterNum === 5;

    renderer.setSplitComparison(isChapterThree);
    renderer.setVillageMode(isChapterFive);

    if (comparisonBox) {
      comparisonBox.hidden = !isChapterThree;
    }
    if (floodControls) {
      floodControls.hidden = !isChapterFour;
    }
    if (villageControls) {
      villageControls.hidden = !isChapterFive;
    }

    const chapterData = CHAPTERS[chapterNum] || CHAPTERS[1];
    if (chapterTitle) chapterTitle.textContent = chapterData.title;
    if (chapterSummary) chapterSummary.textContent = chapterData.summary;
    if (chapterExplanation) chapterExplanation.textContent = chapterData.explanation;
    if (chapterAssumption) chapterAssumption.textContent = chapterData.assumption;
    if (statusHint) statusHint.textContent = chapterData.hint;

    updateReadouts();
  }

  function showApp() {
    introScreen.hidden = true;
    appScreen.hidden = false;
    resizeCanvas();
    updateReadouts();
    startAnimationLoop();
  }

  function showIntro() {
    stopAnimationLoop();
    appScreen.hidden = true;
    introScreen.hidden = false;
  }

  function handleVisibilityChange() {
    if (canAnimate()) {
      resizeCanvas();
      startAnimationLoop();
    } else {
      stopAnimationLoop();
    }
  }

  soilButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      setSoilType(btn.dataset.soil);
    });
  });

  if (rainSlider && rainLabel) {
    const initialPercent = Number(rainSlider.value) || 0;
    simulation.setRainIntensity(initialPercent / 100);
    renderer.setRainIntensity(initialPercent / 100);
    rainLabel.textContent = formatRainLabel(initialPercent);

    rainSlider.addEventListener("input", () => {
      const pct = Number(rainSlider.value) || 0;
      const ratio = pct / 100;
      simulation.setRainIntensity(ratio);
      renderer.setRainIntensity(ratio);
      rainLabel.textContent = formatRainLabel(pct);
    });
  }

  if (vegSlider && vegLabel) {
    const initialVeg = Number(vegSlider.value) || 0;
    simulation.setVegetationCoverage(initialVeg / 100);
    renderer.setVegetationCoverage(initialVeg / 100);
    vegLabel.textContent = `${initialVeg}%`;

    vegSlider.addEventListener("input", () => {
      const pct = Number(vegSlider.value) || 0;
      const ratio = pct / 100;
      simulation.setVegetationCoverage(ratio);
      renderer.setVegetationCoverage(ratio);
      vegLabel.textContent = `${pct}%`;
      updateReadouts();
    });
  }

  if (slopeSlider && slopeLabel) {
    const initialSlope = Number(slopeSlider.value) || 35;
    simulation.setGroundSlope(initialSlope / 100);
    renderer.setGroundSlope(initialSlope / 100);
    slopeLabel.textContent = formatSlopeLabel(initialSlope);

    slopeSlider.addEventListener("input", () => {
      const pct = Number(slopeSlider.value) || 5;
      const ratio = pct / 100;
      simulation.setGroundSlope(ratio);
      renderer.setGroundSlope(ratio);
      slopeLabel.textContent = formatSlopeLabel(pct);
      updateReadouts();
    });
  }

  if (initMoistureSlider && initMoistureLabel) {
    const initialMoist = Number(initMoistureSlider.value) || 38;
    simulation.setInitialSoilMoisture(initialMoist / 100);
    initMoistureLabel.textContent = `${initialMoist}%`;

    initMoistureSlider.addEventListener("input", () => {
      const pct = Number(initMoistureSlider.value) || 0;
      simulation.setInitialSoilMoisture(pct / 100);
      initMoistureLabel.textContent = `${pct}%`;
      updateReadouts();
    });
  }

  measureInputs.forEach((input) => {
    input.addEventListener("change", () => {
      simulation.setVillageMeasure(input.dataset.measure, input.checked);
      renderer.syncSimulationState(simulation);
      updateReadouts();
    });
  });

  if (saveBaselineBtn) {
    saveBaselineBtn.addEventListener("click", () => {
      simulation.captureComparisonBaseline();
      updateReadouts();
    });
  }

  if (rerunVillageBtn) {
    rerunVillageBtn.addEventListener("click", () => {
      resetCurrentScenarioRun({ clearMeasures: false });
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      resetCurrentScenarioRun({ clearMeasures: true });
    });
  }

  startBtn.addEventListener("click", showApp);
  backIntroBtn.addEventListener("click", showIntro);

  pills.forEach((pill) => {
    pill.addEventListener("click", () => {
      setChapter(Number(pill.dataset.chapter));
    });
  });

  window.addEventListener("resize", resizeCanvas);
  document.addEventListener("visibilitychange", handleVisibilityChange);
});