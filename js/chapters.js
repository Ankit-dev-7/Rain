export const CHAPTERS = {
  1: {
    id: 1,
    title: "1. The Rain Begins",
    summary: "Change rainfall intensity to see how rain splits between entering the soil and flowing across the surface.",
    hint: "Watch rain infiltrate soil, flow as runoff, and recharge groundwater",
    explanation:
      "When rain hits the ground, some water soaks into pores (infiltration) and some flows downhill over the surface (surface runoff) toward the river. Water that enters soil can be stored or slowly percolate deeper toward groundwater (recharge).",
    assumption:
      "Simplified model: Water depth is tracked in millimeters (mm) on a conceptual side-view slope."
  },
  2: {
    id: 2,
    title: "2. Under the Surface",
    summary: "Compare Sandy, Loamy, and Clay soil to see how grain size and pore space shape water movement.",
    hint: "Switch between Sandy, Loamy, and Clay soil to compare infiltration & runoff",
    explanation:
      "Sandy soil lets water enter and percolate quickly but holds less total moisture. Clay soil has tiny pores that soak up water slowly and drain downward slowly, increasing runoff during intense rain. Loamy soil balances intake, storage, and drainage.",
    assumption:
      "Simplified model: Soil presets use representative educational rates and capacities rather than site measurements."
  },
  3: {
    id: 3,
    title: "3. Forest vs Concrete",
    summary: "Compare a vegetated slope against concrete surfaces receiving the exact same rainfall.",
    hint: "Compare Forest vs. Concrete side-by-side and adjust vegetation coverage",
    explanation:
      "Leaves and branches intercept a small fraction of rain, while plant roots and porous soil support infiltration. Paved roads and rooftops block infiltration, sending more water straight across the surface as runoff.",
    assumption:
      "Simplified model: Both sides receive identical rain intensity and share the selected soil type."
  },
  4: {
    id: 4,
    title: "4. Create a Flood",
    summary: "Test how heavy rain, longer duration, wet soil, steep slope, and low vegetation push river level past capacity.",
    hint: "Adjust rain, duration, soil moisture, slope, and vegetation to test river overflow",
    explanation:
      "Flooding in this model happens when water reaches the river faster than the channel can drain it. Steep slopes speed runoff, already-wet soil leaves less room to absorb new rain, and less vegetation reduces interception and soil buffering.",
    assumption:
      "Educational simulation only — river level is an illustrative ratio, not a real flood prediction system."
  },
  5: {
    id: 5,
    title: "5. Save the Village",
    summary: "Combine nature-based and drainage actions, save a baseline run, and compare before and after.",
    hint: "Apply village interventions, save a baseline run, and compare results",
    explanation:
      "Trees, green spaces, and wetlands slow and store water before it surges into the river, while reduced concrete lets more water soak in and improved drainage helps move excess water safely.",
    assumption:
      "Simplified model: Interventions apply smooth conceptual multipliers to storage, runoff, and river outflow."
  }
};