export const SOIL_TYPES = {
  sandy: {
    id: "sandy",
    label: "Sandy",
    maxSoilStorage: 85,
    initialSoilStorage: 25,
    infiltrationCapacityMmPerSec: 6.4,
    percolationRateMmPerSec: 2.2
  },
  loamy: {
    id: "loamy",
    label: "Loamy",
    maxSoilStorage: 120,
    initialSoilStorage: 45,
    infiltrationCapacityMmPerSec: 4.2,
    percolationRateMmPerSec: 1.1
  },
  clay: {
    id: "clay",
    label: "Clay",
    maxSoilStorage: 140,
    initialSoilStorage: 75,
    infiltrationCapacityMmPerSec: 1.5,
    percolationRateMmPerSec: 0.35
  }
};

export class WaterSimulation {
  constructor() {
    this.soilType = "loamy";
    this.maxSoilStorage = SOIL_TYPES.loamy.maxSoilStorage;
    this.groundSlope = 0.35;
    this.initialSoilMoistureRatio = 0.38;

    this.villageMeasures = {
      plantTrees: false,
      greenSpaces: false,
      restoreWetlands: false,
      reduceConcrete: false,
      improveDrainage: false
    };

    this.savedComparison = null;
    this.reset();
  }

  applySoilPreset(soilKey, resetStorage = false) {
    const preset = SOIL_TYPES[soilKey] || SOIL_TYPES.loamy;
    this.soilType = preset.id;
    this.maxSoilStorage = preset.maxSoilStorage;
    this.infiltrationCapacityMmPerSec = preset.infiltrationCapacityMmPerSec;
    this.percolationRateMmPerSec = preset.percolationRateMmPerSec;

    if (resetStorage) {
      const target = this.maxSoilStorage * this.initialSoilMoistureRatio;
      this.soilStorage = Math.max(0, Math.min(target, this.maxSoilStorage));
    } else {
      this.soilStorage = Math.max(0, Math.min(this.soilStorage, this.maxSoilStorage));
    }
  }

  setSoilType(soilKey, resetStorage = false) {
    this.applySoilPreset(soilKey, resetStorage);
  }

  setVegetationCoverage(coverage01) {
    this.vegetationCoverage = Math.max(0, Math.min(1, Number(coverage01) || 0));
  }

  setGroundSlope(slope01) {
    this.groundSlope = Math.max(0.05, Math.min(1.0, Number(slope01) || 0.05));
  }

  setInitialSoilMoisture(ratio01) {
    this.initialSoilMoistureRatio = Math.max(0, Math.min(1, Number(ratio01) || 0));
    this.soilStorage = this.maxSoilStorage * this.initialSoilMoistureRatio;
  }

  setVillageMeasure(key, enabled) {
    if (Object.prototype.hasOwnProperty.call(this.villageMeasures, key)) {
      this.villageMeasures[key] = Boolean(enabled);
    }
  }

  getEffectiveVegetation() {
    let veg = this.vegetationCoverage;
    if (this.villageMeasures.plantTrees) veg = Math.min(1, veg + 0.25);
    if (this.villageMeasures.greenSpaces) veg = Math.min(1, veg + 0.15);
    return veg;
  }

  getEffectiveImperviousFraction() {
    let imp = this.imperviousFraction;
    if (this.villageMeasures.greenSpaces) imp = Math.max(0.04, imp - 0.08);
    if (this.villageMeasures.reduceConcrete) imp = Math.max(0.04, imp - 0.14);
    return imp;
  }

  getEffectiveMaxSoilStorage() {
    const bonus = this.villageMeasures.greenSpaces ? 20 : 0;
    return this.maxSoilStorage + bonus;
  }

  captureComparisonBaseline() {
    const snap = this.getSnapshot();
    this.savedComparison = {
      runoffRate: snap.runoffRate,
      riverLevel: snap.riverLevel,
      infiltrationRate: snap.infiltrationRate,
      totalRunoffMm: snap.totalRunoffMm
    };
  }

  reset() {
    this.rainIntensity = 0.5;
    this.rainRateMmPerSec = 0.5 * 8.0;

    this.vegetationCoverage = 0.5;
    this.imperviousFraction = 0.28;
    this.elapsedDurationSec = 0;

    this.applySoilPreset(this.soilType || "loamy", true);

    this.canopyStorage = 0;
    this.maxCanopyStorage = 6;
    this.groundwaterStorage = 30;
    this.wetlandStorage = 0;
    this.maxWetlandStorage = 25;

    this.riverLevel = 0.25;
    this.riverCapacity = 1.0;

    this.totalRainfallMm = 0;
    this.totalInterceptedMm = 0;
    this.totalInfiltratedMm = 0;
    this.totalRunoffMm = 0;
    this.totalRechargeMm = 0;

    this.currentRainRate = this.rainRateMmPerSec;
    this.currentInterceptionRate = 0;
    this.currentInfiltrationRate = 0;
    this.currentRunoffRate = 0;
    this.currentRechargeRate = 0;
  }

  setRainIntensity(intensity01) {
    const clamped = Math.max(0, Math.min(1, Number(intensity01) || 0));
    this.rainIntensity = clamped;
    this.rainRateMmPerSec = clamped * 8.0;
  }

  computeInstantRates(vegCoverage, imperviousFrac, soilRatio) {
    const rainRate = this.rainRateMmPerSec;
    const interceptionRate = rainRate * (0.25 * vegCoverage);
    const groundWaterRate = Math.max(0, rainRate - interceptionRate);

    const slopeIntakeFactor = 1.12 - this.groundSlope * 0.28;
    const perviousFactor = Math.max(0, 1 - imperviousFrac);
    const availableSpaceRatio = Math.max(0, 1 - soilRatio);
    const maxIntakeRate =
      this.infiltrationCapacityMmPerSec *
      (0.25 + 0.75 * availableSpaceRatio) *
      perviousFactor *
      slopeIntakeFactor;

    const infiltrationRate = Math.min(groundWaterRate, maxIntakeRate);
    const runoffRate = Math.max(0, groundWaterRate - infiltrationRate);

    return {
      rainRate,
      interceptionRate,
      infiltrationRate,
      runoffRate
    };
  }

  step(dtSeconds) {
    const dt = Math.max(0, Math.min(dtSeconds, 0.05));
    if (dt === 0) return;

    this.elapsedDurationSec += dt;
    this.currentRainRate = this.rainRateMmPerSec;
    const rainInputMm = this.currentRainRate * dt;
    this.totalRainfallMm += rainInputMm;

    const effectiveVeg = this.getEffectiveVegetation();
    const effectiveImpervious = this.getEffectiveImperviousFraction();
    const effectiveMaxSoil = this.getEffectiveMaxSoilStorage();

    const potentialCanopyIntake = rainInputMm * (0.25 * effectiveVeg);
    const availableCanopySpace = Math.max(0, this.maxCanopyStorage - this.canopyStorage);
    const interceptedMm = Math.min(potentialCanopyIntake, availableCanopySpace);
    this.canopyStorage += interceptedMm;
    this.totalInterceptedMm += interceptedMm;

    const canopyReleaseMm = Math.min(this.canopyStorage, 0.35 * dt);
    this.canopyStorage -= canopyReleaseMm;

    const waterAtGroundMm = Math.max(0, rainInputMm - interceptedMm + canopyReleaseMm);

    const slopeIntakeFactor = 1.12 - this.groundSlope * 0.28;
    const perviousFactor = Math.max(0, 1 - effectiveImpervious);
    const availableSoilSpaceMm = Math.max(0, effectiveMaxSoil - this.soilStorage);
    const saturationFactor = effectiveMaxSoil > 0 ? availableSoilSpaceMm / effectiveMaxSoil : 0;

    const maxInfiltrationThisStepMm =
      this.infiltrationCapacityMmPerSec *
      (0.25 + 0.75 * saturationFactor) *
      perviousFactor *
      slopeIntakeFactor *
      dt;

    const infiltratedMm = Math.min(waterAtGroundMm, maxInfiltrationThisStepMm, availableSoilSpaceMm);
    this.soilStorage += infiltratedMm;
    this.totalInfiltratedMm += infiltratedMm;

    const rawRunoffMm = Math.max(0, waterAtGroundMm - infiltratedMm);

    let wetlandAbsorbedMm = 0;
    if (this.villageMeasures.restoreWetlands && rawRunoffMm > 0) {
      const availWetland = Math.max(0, this.maxWetlandStorage - this.wetlandStorage);
      wetlandAbsorbedMm = Math.min(rawRunoffMm * 0.45, availWetland);
      this.wetlandStorage += wetlandAbsorbedMm;
    }
    const wetlandDrainMm = Math.min(this.wetlandStorage, 0.25 * dt);
    this.wetlandStorage -= wetlandDrainMm;

    const netRunoffMm = Math.max(0, rawRunoffMm - wetlandAbsorbedMm + wetlandDrainMm * 0.35);
    this.totalRunoffMm += netRunoffMm;

    // 4. Groundwater recharge
    const soilMoistureRatio = effectiveMaxSoil > 0 ? this.soilStorage / effectiveMaxSoil : 0;
    const rechargeDrive = Math.max(0, (soilMoistureRatio - 0.25) / 0.75);
    const rechargeMm = Math.min(
      this.soilStorage,
      this.percolationRateMmPerSec * rechargeDrive * dt
    );

    this.soilStorage -= rechargeMm;
    this.groundwaterStorage += rechargeMm;
    this.totalRechargeMm += rechargeMm;

    const baseflowMm = Math.min(this.groundwaterStorage, this.groundwaterStorage * 0.04 * dt);
    this.groundwaterStorage -= baseflowMm;

    const slopeDeliveryFactor = 0.65 + this.groundSlope * 0.9;
    const drainageInflowReduction = this.villageMeasures.improveDrainage ? 0.78 : 1.0;
    const drainageOutflowBoost = this.villageMeasures.improveDrainage ? 1.45 : 1.0;

    const inflowToRiver =
      (netRunoffMm * slopeDeliveryFactor * drainageInflowReduction + baseflowMm * 0.5) * 0.14;
    const channelDrainage =
      Math.max(0.015, this.riverLevel * 0.055 * drainageOutflowBoost) * dt;

    this.riverLevel = Math.max(0.12, Math.min(1.65, this.riverLevel + inflowToRiver - channelDrainage));

    this.currentInterceptionRate = interceptedMm / dt;
    this.currentInfiltrationRate = infiltratedMm / dt;
    this.currentRunoffRate = netRunoffMm / dt;
    this.currentRechargeRate = rechargeMm / dt;
  }

  getSoilSaturationRatio() {
    const cap = this.getEffectiveMaxSoilStorage();
    if (cap <= 0) return 0;
    return Math.max(0, Math.min(1, this.soilStorage / cap));
  }

  getComparisonSnapshot() {
    const soilRatio = this.getSoilSaturationRatio();
    const forest = this.computeInstantRates(this.getEffectiveVegetation(), 0.05, soilRatio);
    const concrete = this.computeInstantRates(this.vegetationCoverage * 0.1, 0.75, soilRatio);

    return {
      forest,
      concrete,
      soilStorageMm: this.soilStorage,
      maxSoilStorageMm: this.getEffectiveMaxSoilStorage()
    };
  }

  getSnapshot() {
    return {
      soilType: this.soilType,
      vegetationCoverage: this.getEffectiveVegetation(),
      groundSlope: this.groundSlope,
      elapsedDurationSec: this.elapsedDurationSec,
      riverLevel: this.riverLevel,
      isFlooding: this.riverLevel > this.riverCapacity,
      rainRate: this.currentRainRate,
      interceptionRate: this.currentInterceptionRate,
      infiltrationRate: this.currentInfiltrationRate,
      runoffRate: this.currentRunoffRate,
      rechargeRate: this.currentRechargeRate,
      soilStorage: this.soilStorage,
      maxSoilStorage: this.getEffectiveMaxSoilStorage(),
      groundwaterStorage: this.groundwaterStorage,
      wetlandStorage: this.wetlandStorage,
      totalRainfallMm: this.totalRainfallMm,
      totalInterceptedMm: this.totalInterceptedMm,
      totalInfiltratedMm: this.totalInfiltratedMm,
      totalRunoffMm: this.totalRunoffMm,
      totalRechargeMm: this.totalRechargeMm,
      villageMeasures: { ...this.villageMeasures },
      savedComparison: this.savedComparison
    };
  }
}