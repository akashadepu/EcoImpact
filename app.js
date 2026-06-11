/**
 * Carbon Footprint Awareness Platform - Core Application Logic
 * 
 * Features:
 * - Local math engine utilizing standardized EPA/FAO carbon factors
 * - Local storage persistence for user data and configurations
 * - Interactive Chart.js doughnut chart rendering
 * - Standardized Dynamic Recommendation Engine (100% Local and Static Deployment Ready)
 * - Daily Eco Habits checklist interactive scoring system
 */

// ==========================================================================
// Constants & Configuration
// ==========================================================================

// Carbon Emission Factors (kg CO2e per unit per month/km)
const EMISSION_FACTORS = {
  transport: {
    petrol: 0.20,      // kg CO2e / km
    diesel: 0.22,      // kg CO2e / km
    hybrid: 0.12,      // kg CO2e / km
    electric: 0.05,    // kg CO2e / km
    public: 0.04       // kg CO2e / km
  },
  energy: {
    kwhToCo2: 0.40,    // kg CO2e / kWh
    avgKwhCost: 0.15   // Average cost per kWh ($)
  },
  diet: {
    heavy: 250,        // kg CO2e / month (Heavy Meat)
    balanced: 180,     // kg CO2e / month (Balanced)
    vegetarian: 100,   // kg CO2e / month (Vegetarian)
    vegan: 60          // kg CO2e / month (Vegan)
  }
};

// Target carbon levels for comparison (kg CO2e / month)
const NET_ZERO_TARGET = 150;
const GLOBAL_AVERAGE = 400;

// Rotating Sustainability Tips for Loader
const ROTATING_TIPS = [
  "Switching to LED light bulbs uses up to 85% less energy than incandescent lighting.",
  "Reducing thermostat settings by just 1°C can save up to 10% on your heating bills.",
  "Replacing one beef meal per week with a plant-based alternative saves about 15kg of CO2.",
  "Inflating your car tires to the recommended pressure improves fuel economy by up to 3%.",
  "Unplugging electronics when not in use stops 'vampire draw', saving up to 10% of household power.",
  "Air drying your laundry instead of using a dryer for six months saves approximately 90kg of CO2."
];

// ==========================================================================
// Application State
// ==========================================================================
let appState = {
  metrics: null,
  recommendations: null,
  ecoPoints: 0
};

// Global Chart.js reference
let carbonChart = null;
let tipInterval = null;

// ==========================================================================
// Initialization
// ==========================================================================
document.addEventListener("DOMContentLoaded", () => {
  initAppState();
  registerEventListeners();
  
  // Render layout if saved metrics are present
  if (appState.metrics) {
    populateFormFromState();
    calculateFootprint(false); // Calculate without prompting transition wait
    renderRecommendations(appState.recommendations);
  }
});

/**
 * Initializes state from LocalStorage and sets defaults
 */
function initAppState() {
  const savedMetrics = localStorage.getItem("ecoimpact_user_metrics");
  if (savedMetrics) {
    try {
      appState.metrics = JSON.parse(savedMetrics);
    } catch (e) {
      console.error("Error parsing saved metrics", e);
    }
  }

  const savedRecommendations = localStorage.getItem("ecoimpact_recommendations");
  if (savedRecommendations) {
    try {
      appState.recommendations = JSON.parse(savedRecommendations);
    } catch (e) {
      console.error("Error parsing saved recommendations", e);
    }
  }

  // Load saved Eco points score
  const savedPoints = localStorage.getItem("ecoimpact_points");
  if (savedPoints) {
    appState.ecoPoints = parseInt(savedPoints, 10) || 0;
    updatePointsUI();
  }
}

/**
 * Binds UI action events to standard handler functions
 */
function registerEventListeners() {
  // Navigation sidebar handler
  const sidebarLinks = document.querySelectorAll(".sidebar-menu-item a");
  sidebarLinks.forEach(link => {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      const targetView = link.getAttribute("href").replace("#", "");
      navigateTo(targetView);
    });
  });

  // Energy input toggling (kWh vs Bill amount)
  const energyRadios = document.querySelectorAll("input[name='energyInputType']");
  energyRadios.forEach(radio => {
    radio.addEventListener("change", (e) => {
      toggleEnergyInputs(e.target.value);
    });
  });

  // Main calculator form submit handler
  const calcForm = document.getElementById("calculatorForm");
  calcForm.addEventListener("submit", (e) => {
    e.preventDefault();
    if (validateForm(calcForm)) {
      calculateFootprint(true); // Recalculate and trigger recommendations
    }
  });

  // Allow enter key press to select diet options via keyboard
  const dietCards = document.querySelectorAll(".diet-card");
  dietCards.forEach(card => {
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        selectDietCard(card);
      }
    });
  });
}

// ==========================================================================
// Interactive Habits Tracker Widget
// ==========================================================================

/**
 * Toggles checks on habits and increments/decrements Eco points
 * @param {HTMLElement} itemEl - Habit card element
 * @param {number} points - Points value to add or subtract
 */
function toggleHabit(itemEl, points) {
  const isCompleted = itemEl.classList.toggle("completed");
  
  if (isCompleted) {
    appState.ecoPoints += points;
  } else {
    appState.ecoPoints = Math.max(0, appState.ecoPoints - points);
  }

  // Save points value
  localStorage.setItem("ecoimpact_points", appState.ecoPoints.toString());
  updatePointsUI();
}

/**
 * Updates UI counter showing user eco accomplishment points
 */
function updatePointsUI() {
  const badge = document.getElementById("habit-score-badge");
  if (badge) {
    badge.innerText = `${appState.ecoPoints} Points`;
  }
}

// ==========================================================================
// Tab Navigation SPA Engine
// ==========================================================================

/**
 * Changes active tab and updates aria properties
 * @param {string} viewId - Section ID to render ('dashboard', 'calculator', 'insights')
 */
function navigateTo(viewId) {
  // Hide all sections
  const sections = document.querySelectorAll(".app-view");
  sections.forEach(sec => sec.classList.add("d-none"));

  // Translate routing labels to UI section mappings
  let mappedId = "view-dashboard";
  if (viewId === "calculator") mappedId = "view-calculator";
  if (viewId === "insights" || viewId === "ai-insights") mappedId = "view-insights";

  // Show selected section
  const targetSection = document.getElementById(mappedId);
  if (targetSection) {
    targetSection.classList.remove("d-none");
  }

  // Update navigation items state
  const sidebarItems = document.querySelectorAll(".sidebar-menu-item");
  sidebarItems.forEach(item => {
    item.classList.remove("active");
    const link = item.querySelector("a");
    if (link) {
      link.removeAttribute("aria-current");
    }
  });

  let activeItem = document.getElementById("nav-dashboard");
  if (viewId === "calculator") activeItem = document.getElementById("nav-calculator");
  if (viewId === "insights" || viewId === "ai-insights") activeItem = document.getElementById("nav-insights");

  if (activeItem) {
    activeItem.classList.add("active");
    const link = activeItem.querySelector("a");
    if (link) {
      link.setAttribute("aria-current", "page");
    }
  }

  // Scroll main content to top on view changes
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// ==========================================================================
// Form Mechanics
// ==========================================================================

/**
 * Switches the energy input field group based on selection (kWh consumption vs Average Bill)
 * @param {string} type - 'kwh' or 'bill'
 */
function toggleEnergyInputs(type) {
  const kwhGroup = document.getElementById("kwh-input-group");
  const billGroup = document.getElementById("bill-input-group");
  
  const kwhInput = document.getElementById("monthlyKwh");
  const billInput = document.getElementById("monthlyBill");

  if (type === "kwh") {
    kwhGroup.classList.remove("d-none");
    billGroup.classList.add("d-none");
    kwhInput.setAttribute("required", "required");
    billInput.removeAttribute("required");
  } else {
    kwhGroup.classList.add("d-none");
    billGroup.classList.remove("d-none");
    kwhInput.removeAttribute("required");
    billInput.setAttribute("required", "required");
  }
}

/**
 * Toggles class selections on diet radio grid cards
 * @param {HTMLElement} selectedCard - The clicked diet card element
 */
function selectDietCard(selectedCard) {
  const cards = document.querySelectorAll(".diet-card");
  cards.forEach(card => {
    card.classList.remove("selected");
    card.setAttribute("aria-checked", "false");
  });

  selectedCard.classList.add("selected");
  selectedCard.setAttribute("aria-checked", "true");

  const val = selectedCard.getAttribute("data-value");
  document.getElementById("dietSelection").value = val;
}

/**
 * Pre-populates the inputs if metrics exist in app state
 */
function populateFormFromState() {
  if (!appState.metrics) return;

  const m = appState.metrics;
  document.getElementById("weeklyDistance").value = m.weeklyDistance;
  document.getElementById("fuelType").value = m.fuelType;

  if (m.energyType === "kwh") {
    document.getElementById("energyTypeKwh").checked = true;
    toggleEnergyInputs("kwh");
    document.getElementById("monthlyKwh").value = m.monthlyKwh;
  } else {
    document.getElementById("energyTypeBill").checked = true;
    toggleEnergyInputs("bill");
    document.getElementById("monthlyBill").value = m.monthlyBill;
  }

  const dietCards = document.querySelectorAll(".diet-card");
  dietCards.forEach(card => {
    if (card.getAttribute("data-value") === m.dietSelection) {
      selectDietCard(card);
    }
  });
}

/**
 * Enforces standard client-side validation
 * @param {HTMLFormElement} form 
 */
function validateForm(form) {
  form.classList.add("was-validated");
  return form.checkValidity();
}

// ==========================================================================
// Mathematical Footprint Engine
// ==========================================================================

/**
 * Runs calculations on user data inputs immediately
 * @param {boolean} triggerAi - True if we should request insights
 */
function calculateFootprint(triggerAi = true) {
  const weeklyDistance = parseFloat(document.getElementById("weeklyDistance").value);
  const fuelType = document.getElementById("fuelType").value;
  const energyType = document.querySelector("input[name='energyInputType']:checked").value;
  const monthlyKwh = parseFloat(document.getElementById("monthlyKwh").value) || 0;
  const monthlyBill = parseFloat(document.getElementById("monthlyBill").value) || 0;
  const dietSelection = document.getElementById("dietSelection").value;

  // 1. Calculate transport carbon footprint
  // Monthly distance = weekly * 4.33
  const monthlyDistance = weeklyDistance * 4.33;
  const transportFactor = EMISSION_FACTORS.transport[fuelType] || 0;
  const transportScore = monthlyDistance * transportFactor;

  // 2. Calculate home energy carbon footprint
  let energyScore = 0;
  if (energyType === "kwh") {
    energyScore = monthlyKwh * EMISSION_FACTORS.energy.kwhToCo2;
  } else {
    // estimate consumption from bill: kWh = Bill / rate
    const estimatedKwh = monthlyBill / EMISSION_FACTORS.energy.avgKwhCost;
    energyScore = estimatedKwh * EMISSION_FACTORS.energy.kwhToCo2;
  }

  // 3. Calculate diet carbon footprint
  const dietScore = EMISSION_FACTORS.diet[dietSelection] || 0;

  // 4. Calculate total estimated footprint
  const totalScore = transportScore + energyScore + dietScore;

  // Update App State
  appState.metrics = {
    weeklyDistance,
    fuelType,
    energyType,
    monthlyKwh,
    monthlyBill,
    dietSelection,
    scores: {
      transport: transportScore,
      energy: energyScore,
      diet: dietScore,
      total: totalScore
    }
  };

  // Persist metrics locally
  localStorage.setItem("ecoimpact_user_metrics", JSON.stringify(appState.metrics));

  // Update DOM & Visuals
  renderDashboardMetrics(appState.metrics.scores);
  renderComparisonBadge(totalScore);
  renderChart(appState.metrics.scores);

  // Navigate back to Dashboard to display metrics
  navigateTo("dashboard");

  // Fetch local recommendation calculations
  if (triggerAi) {
    calculateRecommendations();
  }
}

/**
 * Updates calculation values inside dashboard display tags
 * @param {object} scores 
 */
function renderDashboardMetrics(scores) {
  document.getElementById("total-score-value").innerText = scores.total.toFixed(1);
  document.getElementById("metric-transport").innerText = `${scores.transport.toFixed(1)} kg`;
  document.getElementById("metric-energy").innerText = `${scores.energy.toFixed(1)} kg`;
  document.getElementById("metric-diet").innerText = `${scores.diet.toFixed(1)} kg`;
}

/**
 * Renders the relative comparison metrics badge and progress meter
 * @param {number} totalScore 
 */
function renderComparisonBadge(totalScore) {
  const percentText = document.getElementById("score-percentage-text");
  const progressMeter = document.getElementById("comparison-progress-bar");
  const statusBadge = document.getElementById("score-status-badge");

  // Progress meter scales up to 600kg max
  const scaleMax = 600;
  const calculatedPercent = Math.min(100, (totalScore / scaleMax) * 100);
  
  progressMeter.style.width = `${calculatedPercent}%`;

  // Remove previous status colors
  progressMeter.className = "comparison-progress";
  statusBadge.className = "badge-eco";

  if (totalScore <= NET_ZERO_TARGET) {
    percentText.innerText = "Below Net-Zero Target!";
    progressMeter.classList.add("bg-success");
    statusBadge.classList.add("badge-eco-success");
    statusBadge.innerHTML = `<i class="bi bi-star-fill" aria-hidden="true"></i> Eco Champion`;
  } else if (totalScore <= GLOBAL_AVERAGE) {
    const overTargetPct = ((totalScore - NET_ZERO_TARGET) / NET_ZERO_TARGET * 100).toFixed(0);
    percentText.innerText = `${overTargetPct}% above Net-Zero goal`;
    progressMeter.classList.add("bg-warning");
    statusBadge.classList.add("badge-eco-warning");
    statusBadge.innerHTML = `<i class="bi bi-activity" aria-hidden="true"></i> Moderate Impact`;
  } else {
    const overWorldPct = ((totalScore - GLOBAL_AVERAGE) / GLOBAL_AVERAGE * 100).toFixed(0);
    percentText.innerText = `${overWorldPct}% above Global Avg`;
    progressMeter.classList.add("bg-danger");
    statusBadge.classList.add("badge-eco-danger");
    statusBadge.innerHTML = `<i class="bi bi-exclamation-octagon-fill" aria-hidden="true"></i> High Impact`;
  }
}

/**
 * Redraws the carbon distribution donut chart (Optimized colors for Dark Theme)
 * @param {object} scores 
 */
function renderChart(scores) {
  const ctx = document.getElementById("carbonBreakdownChart").getContext("2d");
  const placeholder = document.getElementById("chart-placeholder");

  // Hide placeholder image
  if (placeholder) {
    placeholder.classList.add("d-none");
  }

  // Destroy previous Chart instance to resolve canvas re-allocation bugs
  if (carbonChart) {
    carbonChart.destroy();
  }

  carbonChart = new Chart(ctx, {
    type: "doughnut",
    data: {
      labels: ["Transport", "Energy", "Diet"],
      datasets: [{
        data: [
          parseFloat(scores.transport.toFixed(1)),
          parseFloat(scores.energy.toFixed(1)),
          parseFloat(scores.diet.toFixed(1))
        ],
        backgroundColor: [
          "#52b788", // Transport (mint green)
          "#2ec4b6", // Energy (electric teal)
          "#99d98c"  // Diet (spring lime green)
        ],
        borderWidth: 2,
        borderColor: "#071610"
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: "bottom",
          labels: {
            boxWidth: 12,
            color: "#d0e6dc",
            font: {
              family: "Inter",
              size: 12
            }
          }
        },
        tooltip: {
          callbacks: {
            label: function(context) {
              const label = context.label || "";
              const val = context.parsed || 0;
              const total = context.dataset.data.reduce((a, b) => a + b, 0);
              const percentage = ((val / total) * 100).toFixed(1);
              return ` ${label}: ${val} kg CO2e (${percentage}%)`;
            }
          }
        }
      },
      cutout: "70%"
    }
  });
}

// ==========================================================================
// Dynamic Standalone Recommendation Engine (100% Client-Side)
// ==========================================================================

/**
 * Generates 3 hyper-personalized carbon reduction recommendations dynamically
 * based on user's exact transit, home energy, and diet statistics.
 */
function calculateRecommendations() {
  if (!appState.metrics) return;

  const spinner = document.getElementById("ai-loading-container");
  const recList = document.getElementById("ai-recommendations-list");

  // Reset list and start animated tip-loader to keep interactive feel
  recList.innerHTML = "";
  spinner.classList.remove("d-none");
  navigateTo("insights");
  startRotatingTips();

  // 1.5 Second timeout delay to mimic deep processing calculation
  setTimeout(() => {
    spinner.classList.add("d-none");
    stopRotatingTips();

    const m = appState.metrics;
    const weeklyDistance = m.weeklyDistance;
    const fuelType = m.fuelType;
    const energyType = m.energyType;
    const monthlyKwh = m.monthlyKwh;
    const monthlyBill = m.monthlyBill;
    const dietSelection = m.dietSelection;

    const recommendations = [];

    // --- 1. Transportation Recommendation ---
    if (fuelType === "petrol" || fuelType === "diesel") {
      const distanceReduction = weeklyDistance * 0.4; // assume 40% switch to remote/carpool
      const carbonSavings = distanceReduction * 4.33 * EMISSION_FACTORS.transport[fuelType];
      recommendations.push({
        category: "Transport",
        title: "Telecommute or Share Rides",
        description: `By working from home or ridesharing 2 days a week, you will eliminate 40% of your weekly driven distance (approx. ${distanceReduction.toFixed(0)} km fewer per week).`,
        impact: `Saves ~${carbonSavings.toFixed(1)} kg CO2e / month`,
        difficulty: "Easy"
      });
    } else if (fuelType === "hybrid") {
      const carbonSavings = (weeklyDistance * 4.33 * 0.15) * EMISSION_FACTORS.transport.hybrid;
      recommendations.push({
        category: "Transport",
        title: "Practice Hybrid Eco-Driving",
        description: "Maintain steady highway speeds and maximize regenerative braking to boost fuel economy by 15%. Regularly inspect tire pressure to decrease rolling friction.",
        impact: `Saves ~${carbonSavings.toFixed(1)} kg CO2e / month`,
        difficulty: "Easy"
      });
    } else if (fuelType === "electric") {
      recommendations.push({
        category: "Transport",
        title: "Off-Peak EV Grid Charging",
        description: "Schedule your vehicle charging cycles for late-night off-peak periods when the utility grid relies more heavily on renewable sources (wind and hydro) rather than thermal plants.",
        impact: "Saves ~12.0 kg CO2e / month",
        difficulty: "Easy"
      });
    } else {
      recommendations.push({
        category: "Transport",
        title: "Active Transit Integration",
        description: "For short-range trips under 2 km, swap city transit for walking or biking. Active transit decreases public energy demands while promoting physical fitness.",
        impact: "Saves ~5.0 kg CO2e / month",
        difficulty: "Easy"
      });
    }

    // --- 2. Home Energy Recommendation ---
    const energyKwh = energyType === "kwh" ? monthlyKwh : monthlyBill / EMISSION_FACTORS.energy.avgKwhCost;
    if (energyKwh > 400) {
      const carbonSavings = (energyKwh * 0.15) * EMISSION_FACTORS.energy.kwhToCo2;
      recommendations.push({
        category: "Energy",
        title: "Optimize Heating & Cooling",
        description: "Lower your thermostat setting by 1.5°C during winters (and raise it by 1.5°C in summer). Adjusting conditioning levels can decrease monthly HVAC load by up to 15%.",
        impact: `Saves ~${carbonSavings.toFixed(1)} kg CO2e / month`,
        difficulty: "Easy"
      });
    } else {
      recommendations.push({
        category: "Energy",
        title: "Efficiency LED Upgrades",
        description: "Swap remaining halogen light fixtures for Energy Star LED bulbs (85% less power consumption) and wash laundry loads using cold water cycles to cut water heating draw.",
        impact: "Saves ~15.0 kg CO2e / month",
        difficulty: "Easy"
      });
    }

    // --- 3. Dietary Recommendation ---
    if (dietSelection === "heavy") {
      recommendations.push({
        category: "Diet",
        title: "Adopt Meatless Mondays",
        description: "Replace beef and pork with legume, bean, and vegetable proteins at least one day per week to decrease upstream agricultural deforestation pressure.",
        impact: "Saves ~24.0 kg CO2e / month",
        difficulty: "Easy"
      });
    } else if (dietSelection === "balanced") {
      recommendations.push({
        category: "Diet",
        title: "Swap Beef for Poultry",
        description: "Replace beef dishes with chicken, turkey, or sustainably caught fish. Poultry requires up to 8 times less feed and land area than red meat production.",
        impact: "Saves ~18.0 kg CO2e / month",
        difficulty: "Easy"
      });
    } else if (dietSelection === "vegetarian") {
      recommendations.push({
        category: "Diet",
        title: "Source Local and Seasonal Food",
        description: "Procure organic fruits and vegetables from farmers markets. This cuts down carbon-intensive supply chain 'food miles' and commercial packaging emissions.",
        impact: "Saves ~10.0 kg CO2e / month",
        difficulty: "Easy"
      });
    } else {
      recommendations.push({
        category: "Diet",
        title: "Minimize Packaged Groceries",
        description: "Since your vegan diet is highly optimized, focus on buying ingredients in bulk to eliminate single-use plastics and chemical wrapper manufacturing cycles.",
        impact: "Saves ~8.0 kg CO2e / month",
        difficulty: "Easy"
      });
    }

    // Persist and cache local recommendations
    appState.recommendations = recommendations;
    localStorage.setItem("ecoimpact_recommendations", JSON.stringify(recommendations));
    
    // Render
    renderRecommendations(recommendations);
  }, 1500);
}

/**
 * Populates recommendation HTML blocks inside the recommendations view and Dashboard
 * @param {Array} recommendations 
 */
function renderRecommendations(recommendations) {
  const recList = document.getElementById("ai-recommendations-list");
  const dashboardRecSummary = document.getElementById("dashboard-insights-summary");

  if (!recommendations || recommendations.length === 0) {
    return;
  }

  // Clear templates
  recList.innerHTML = "";
  dashboardRecSummary.innerHTML = "";

  // 1. Render in full recommendations view
  recommendations.forEach(rec => {
    const diffClass = `difficulty-${rec.difficulty.toLowerCase()}`;
    const badgeColor = rec.difficulty === "Easy" ? "success" : (rec.difficulty === "Medium" ? "warning" : "danger");
    
    let iconClass = "bi-stars";
    if (rec.category === "Transport") iconClass = "bi-car-front-fill";
    if (rec.category === "Energy") iconClass = "bi-lightning-charge-fill";
    if (rec.category === "Diet") iconClass = "bi-egg-fried";

    const cardHtml = `
      <article class="recommendation-card ${diffClass}" tabindex="0">
        <div class="d-flex justify-content-between align-items-start mb-2 flex-wrap gap-2">
          <div class="d-flex align-items-center gap-2">
            <i class="bi ${iconClass} text-success" aria-hidden="true"></i>
            <h4 class="h6 mb-0 fw-bold text-white">${rec.title}</h4>
          </div>
          <div class="d-flex gap-2">
            <span class="badge bg-dark text-success text-uppercase border border-success small" style="font-size: 0.75rem;">${rec.category}</span>
            <span class="badge bg-${badgeColor} text-white text-uppercase small" style="font-size: 0.75rem;">${rec.difficulty}</span>
          </div>
        </div>
        <p class="mb-3 small text-muted">${rec.description}</p>
        <div class="d-flex align-items-center gap-2 border-top pt-2" style="border-color: var(--glass-border) !important;">
          <i class="bi bi-graph-down-arrow text-success" aria-hidden="true"></i>
          <span class="small fw-semibold text-success">${rec.impact}</span>
        </div>
      </article>
    `;
    recList.insertAdjacentHTML("beforeend", cardHtml);
  });

  // 2. Render summary list in Home Dashboard
  const dashboardContainer = document.createElement("div");
  dashboardContainer.className = "row";
  
  recommendations.forEach(rec => {
    let iconClass = "bi-stars";
    if (rec.category === "Transport") iconClass = "bi-car-front-fill";
    if (rec.category === "Energy") iconClass = "bi-lightning-charge-fill";
    if (rec.category === "Diet") iconClass = "bi-egg-fried";

    const summaryHtml = `
      <div class="col-md-4">
        <div class="border rounded p-3 mb-2 h-100 d-flex flex-column justify-content-between" style="background-color: var(--primary-forest-light); border-color: var(--glass-border) !important;">
          <div>
            <div class="d-flex align-items-center gap-2 mb-2">
              <i class="bi ${iconClass} text-success" aria-hidden="true"></i>
              <h4 class="h6 mb-0 fw-semibold text-white">${rec.title}</h4>
            </div>
            <p class="small text-muted mb-3 text-truncate-2" style="display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; min-height: 2.4rem;">
              ${rec.description}
            </p>
          </div>
          <span class="badge text-success align-self-start fw-semibold" style="background-color: rgba(56, 176, 0, 0.12);"><i class="bi bi-patch-check" aria-hidden="true"></i> ${rec.impact}</span>
        </div>
      </div>
    `;
    dashboardContainer.insertAdjacentHTML("beforeend", summaryHtml);
  });

  dashboardRecSummary.appendChild(dashboardContainer);
}

// ==========================================================================
// Auxiliary Helper Utilities
// ==========================================================================

/**
 * Initiates intervals to cycle educational snippets on loaders
 */
function startRotatingTips() {
  const tipEl = document.getElementById("sustainability-tip");
  if (!tipEl) return;

  let index = 0;
  tipEl.innerText = `Tip: ${ROTATING_TIPS[index]}`;

  tipInterval = setInterval(() => {
    index = (index + 1) % ROTATING_TIPS.length;
    tipEl.innerText = `Tip: ${ROTATING_TIPS[index]}`;
  }, 3000);
}

/**
 * Halts loading loop timers
 */
function stopRotatingTips() {
  if (tipInterval) {
    clearInterval(tipInterval);
    tipInterval = null;
  }
}
