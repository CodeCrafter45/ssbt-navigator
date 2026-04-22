const UI_LOCATIONS = window.APP_DATA.LOCATIONS;
const UI_CATEGORY_ORDER = window.APP_DATA.CATEGORY_ORDER;
const UI_CATEGORY_META = window.APP_DATA.CATEGORY_META;
const UI_NOTICES = window.APP_DATA.CAMPUS_NOTICES;
const RECENT_SEARCH_STORAGE_KEY = "ssbt-recent-searches";
const SIDEBAR_WIDTH_STORAGE_KEY = "ssbt-sidebar-width";

//const REDUCED_MOTION_QUERY = window.matchMedia("(prefers-reduced-motion: reduce)");

const UI_STATE = {
  activePanel: "places",
  mobileTab: "map",
  activeCategory: "All",
  searchQuery: "",
  activePlaceId: null,
  selectedDestinationId: null,
  currentRoute: null,
  trackingWatchId: null,
  currentStepIndex: -1,
  lastRerouteAt: 0,
  arrived: false,
  followMode: false,
  lastGpsPosition: null,
  routeStartedAt: null,
  lastRenderedPlaceKey: "",
  lastCategoryAnimationKey: "",
  recentSearches: loadRecentSearches(),
};

function byId(id) {
  return document.getElementById(id);
}

function escapeText(value) {
  return String(value).replace(/[&<>"']/g, (char) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]
  ));
}

function debounce(callback, wait) {
  let timeoutId = null;
  return (...args) => {
    window.clearTimeout(timeoutId);
    timeoutId = window.setTimeout(() => callback(...args), wait);
  };
}

function formatMeters(meters) {
  return meters >= 1000
    ? `${(meters / 1000).toFixed(2)} km`
    : `${Math.round(meters)} m`;
}

function loadRecentSearches() {
  try {
    const parsed = JSON.parse(localStorage.getItem(RECENT_SEARCH_STORAGE_KEY) || "[]");
    return Array.isArray(parsed) ? parsed.slice(0, 5) : [];
  } catch {
    return [];
  }
}

function persistRecentSearches() {
  localStorage.setItem(RECENT_SEARCH_STORAGE_KEY, JSON.stringify(UI_STATE.recentSearches.slice(0, 5)));
}

function addRecentSearch(placeName) {
  UI_STATE.recentSearches = [placeName]
    .concat(UI_STATE.recentSearches.filter((entry) => entry !== placeName))
    .slice(0, 5);
  persistRecentSearches();
  renderRecentSearches();
}

function removeRecentSearch(placeName) {
  UI_STATE.recentSearches = UI_STATE.recentSearches.filter((entry) => entry !== placeName);
  persistRecentSearches();
  renderRecentSearches();
}

function highlightText(text, query) {
  if (!query) {
    return escapeText(text);
  }

  const safe = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return escapeText(text).replace(new RegExp(`(${safe})`, "ig"), "<mark>$1</mark>");
}

function getDirectionSvg(iconName) {
  const icons = {
    start: "M12 2 18 8H14V20H10V8H6Z",
    straight: "M12 2 18 8H14V22H10V8H6Z",
    right: "M12 3 18 9H14V13H22V17H14V21Z",
    left: "M12 3 6 9H10V13H2V17H10V21Z",
    "slight-right": "M12 3 18 9H14V12L20 18 17 21 11 15H14V21H10V9H6Z",
    "slight-left": "M12 3 6 9H10V12L4 18 7 21 13 15H10V21H14V9H18Z",
    uturn: "M12 3 18 9H14V12C14 15.3 11.3 18 8 18H6V22H8C13.5 22 18 17.5 18 12V9H22Z",
    arrive: "M12 2 20 6V12C20 17 16.8 21 12 23 7.2 21 4 17 4 12V6Z",
  };

  const path = icons[iconName] || icons.straight;
  return `
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="${path}"></path>
    </svg>
  `;
}

function getFilteredPlaces() {
  const query = UI_STATE.searchQuery.trim().toLowerCase();
  return UI_LOCATIONS.filter((place) => {
    const categoryMatch = UI_STATE.activeCategory === "All" || place.category === UI_STATE.activeCategory;
    const searchMatch = !query || `${place.name} ${place.description} ${place.category}`.toLowerCase().includes(query);
    return categoryMatch && searchMatch;
  });
}

function levenshteinDistance(a, b) {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const dp = Array.from({ length: rows }, () => Array(cols).fill(0));

  for (let row = 0; row < rows; row += 1) dp[row][0] = row;
  for (let col = 0; col < cols; col += 1) dp[0][col] = col;

  for (let row = 1; row < rows; row += 1) {
    for (let col = 1; col < cols; col += 1) {
      const cost = a[row - 1] === b[col - 1] ? 0 : 1;
      dp[row][col] = Math.min(
        dp[row - 1][col] + 1,
        dp[row][col - 1] + 1,
        dp[row - 1][col - 1] + cost,
      );
    }
  }

  return dp[a.length][b.length];
}

function renderSearchSuggestion() {
  const suggestion = byId("searchSuggestion");
  const query = UI_STATE.searchQuery.trim().toLowerCase();

  if (!query || getFilteredPlaces().length) {
    suggestion.classList.add("hidden");
    suggestion.innerHTML = "";
    return;
  }

  let closestPlace = null;
  let closestDistance = Number.POSITIVE_INFINITY;

  UI_LOCATIONS.forEach((place) => {
    const distance = levenshteinDistance(query, place.name.toLowerCase());
    if (distance < closestDistance) {
      closestDistance = distance;
      closestPlace = place;
    }
  });

  if (!closestPlace || closestDistance > 2) {
    suggestion.classList.add("hidden");
    suggestion.innerHTML = "";
    return;
  }

  suggestion.classList.remove("hidden");
  suggestion.innerHTML = `
    Did you mean
    <button type="button" class="search-suggestion-btn" data-place-id="${closestPlace.id}">
      ${escapeText(closestPlace.name)}
    </button>
    ?
  `;

  suggestion.querySelector("button")?.addEventListener("click", () => {
    byId("searchInput").value = closestPlace.name;
    UI_STATE.searchQuery = closestPlace.name;
    renderSearchSuggestion();
    renderSearchResults();
    renderPlacesList();
    focusPlace(closestPlace.id, { openDrawer: true, setDestination: false });
  });
}

function setSidebarPanel(panel) {
  UI_STATE.activePanel = panel;
  document.querySelectorAll(".sidebar-tab").forEach((button) => {
    const isActive = button.dataset.panel === panel;
    button.classList.toggle("active", isActive);
    button.setAttribute("aria-selected", String(isActive));
  });
  byId("placesPanel").classList.toggle("active", panel === "places");
  byId("routePanel").classList.toggle("active", panel === "route");
}

function closeSidebarDrawer() {
  byId("sidebar").classList.remove("open");
  byId("sidebarScrim").classList.remove("visible");
}

function openSidebarDrawer(panel) {
  setSidebarPanel(panel);
  if (window.innerWidth <= 680) {
    byId("sidebar").classList.add("open");
    byId("sidebarScrim").classList.add("visible");
  }
}

function setMobileTab(tab) {
  UI_STATE.mobileTab = tab;
  document.querySelectorAll(".bottom-nav-item").forEach((button) => {
    button.classList.toggle("active", button.dataset.mobileTab === tab);
  });

  if (window.innerWidth > 680) {
    return;
  }

  if (tab === "map") closeSidebarDrawer();
  else openSidebarDrawer(tab);
}

function renderFilterChips() {
  const container = byId("filterChips");
  const categories = ["All"].concat(UI_CATEGORY_ORDER);

  container.innerHTML = categories.map((category) => `
    <button class="chip ${UI_STATE.activeCategory === category ? "active" : ""}" type="button" data-category="${category}" aria-label="Filter by ${escapeText(category)}">
      ${escapeText(category)}
    </button>
  `).join("");

  container.querySelectorAll("[data-category]").forEach((button) => {
    button.addEventListener("click", () => {
      UI_STATE.activeCategory = button.dataset.category;
      UI_STATE.lastCategoryAnimationKey = "";
      renderFilterChips();
      renderPlacesList();
      renderSearchResults();
      window.MapAPI.updateMarkerFilter(UI_STATE.activeCategory);
    });
  });
}

function buildEmptyState() {
  const container = document.createElement("div");
  container.className = "empty-state";
  container.innerHTML = "<strong>No places found</strong><p>Try another keyword or change the category filter.</p>";
  return container;
}

function renderPlacesList() {
  const container = byId("placesList");
  const filteredPlaces = getFilteredPlaces();
  const filteredKey = JSON.stringify(filteredPlaces.map((place) => place.id));
  const activeKey = `${filteredKey}|${UI_STATE.activePlaceId}|${UI_STATE.activeCategory}|${UI_STATE.searchQuery}`;
  const shouldAnimate = UI_STATE.lastCategoryAnimationKey !== `${UI_STATE.activeCategory}|${filteredKey}`;

  if (UI_STATE.lastRenderedPlaceKey === activeKey) {
    return;
  }

  UI_STATE.lastRenderedPlaceKey = activeKey;
  UI_STATE.lastCategoryAnimationKey = `${UI_STATE.activeCategory}|${filteredKey}`;

  const groups = new Map();
  UI_CATEGORY_ORDER.forEach((category) => groups.set(category, []));
  filteredPlaces.forEach((place) => groups.get(place.category)?.push(place));

  const fragment = document.createDocumentFragment();
  let rowIndex = 0;

  UI_CATEGORY_ORDER.forEach((category) => {
    const places = groups.get(category) || [];
    if (!places.length) {
      return;
    }

    const title = document.createElement("div");
    title.className = "group-title";
    title.textContent = category;
    fragment.appendChild(title);

    places.forEach((place) => {
      const row = document.createElement("div");
      row.className = `place-row ${UI_STATE.activePlaceId === place.id ? "active" : ""}`;
      row.setAttribute("tabindex", "0");
      row.setAttribute("role", "button");
      row.setAttribute("aria-label", `Open details for ${place.name}`);

      if (shouldAnimate) {
        row.classList.add("place-row--entering");
        row.style.animationDelay = `${rowIndex * 40}ms`;
      }

      row.innerHTML = `
        <div class="place-emoji" style="background:${place.color};">${escapeText(place.emoji)}</div>
        <div class="place-copy">
          <strong>${highlightText(place.name, UI_STATE.searchQuery)}</strong>
          <span>${highlightText(place.description, UI_STATE.searchQuery)}</span>
        </div>
        <button class="place-arrow" type="button" aria-label="Set ${escapeText(place.name)} as destination">&#10148;</button>
      `;

      row.addEventListener("click", () => focusPlace(place.id, { openDrawer: true, setDestination: false }));
      row.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          focusPlace(place.id, { openDrawer: true, setDestination: false });
        }
      });
      row.addEventListener("animationend", () => {
        row.classList.remove("place-row--entering");
        row.style.animationDelay = "";
      }, { once: true });

      row.querySelector(".place-arrow").addEventListener("click", (event) => {
        event.stopPropagation();
        selectDestination(place.id, true);
      });

      fragment.appendChild(row);
      rowIndex += 1;
    });
  });

  container.innerHTML = "";
  if (!filteredPlaces.length) {
    container.appendChild(buildEmptyState());
    return;
  }

  container.appendChild(fragment);
}

function renderRecentSearches() {
  const container = byId("recentSearches");
  const hasEmptyFocusedSearch = document.activeElement === byId("searchInput") && !UI_STATE.searchQuery.trim() && UI_STATE.recentSearches.length;

  if (!hasEmptyFocusedSearch) {
    container.classList.add("hidden");
    container.innerHTML = "";
    return;
  }

  container.classList.remove("hidden");
  container.innerHTML = UI_STATE.recentSearches.map((entry) => `
    <button class="recent-chip" type="button" data-recent="${escapeText(entry)}" aria-label="Search again for ${escapeText(entry)}">
      <span class="recent-chip-clock" aria-hidden="true">&#9716;</span>
      <span>${escapeText(entry)}</span>
      <span class="recent-chip-remove" data-remove="${escapeText(entry)}" aria-label="Remove recent search ${escapeText(entry)}">&#10005;</span>
    </button>
  `).join("");

  container.querySelectorAll(".recent-chip").forEach((button) => {
    button.addEventListener("click", () => {
      const value = button.dataset.recent || "";
      byId("searchInput").value = value;
      UI_STATE.searchQuery = value;
      renderRecentSearches();
      renderSearchSuggestion();
      renderSearchResults();
      renderPlacesList();
    });
  });

  container.querySelectorAll("[data-remove]").forEach((button) => {
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      removeRecentSearch(button.dataset.remove);
    });
  });
}

function renderSearchResults() {
  const results = byId("searchResults");
  const query = UI_STATE.searchQuery.trim();

  if (!query) {
    results.classList.remove("visible");
    results.innerHTML = "";
    renderRecentSearches();
    return;
  }

  const matches = getFilteredPlaces().slice(0, 6);
  results.classList.add("visible");

  if (!matches.length) {
    results.innerHTML = `
      <div class="search-result-item">
        <div class="search-result-copy">
          <strong>No matching place</strong>
          <span>Try building names, hostel, canteen, or facilities.</span>
        </div>
      </div>
    `;
    return;
  }

  results.innerHTML = matches.map((place) => `
    <div class="search-result-item" data-place-id="${place.id}" role="option" aria-label="${escapeText(place.name)}">
      <div class="search-result-emoji" style="background:${place.color};">${escapeText(place.emoji)}</div>
      <div class="search-result-copy">
        <strong>${highlightText(place.name, query)}</strong>
        <span>${highlightText(place.category, query)} &bull; ${highlightText(place.description, query)}</span>
      </div>
    </div>
  `).join("");

  results.querySelectorAll("[data-place-id]").forEach((item) => {
    item.addEventListener("click", () => {
      const place = window.RoutingAPI.getPlaceById(item.dataset.placeId);
      if (!place) {
        return;
      }

      addRecentSearch(place.name);
      focusPlace(place.id, { openDrawer: true, setDestination: false });
      byId("searchInput").value = "";
      UI_STATE.searchQuery = "";
      renderSearchSuggestion();
      renderSearchResults();
      renderPlacesList();
    });
  });
}

function populateRouteSelects() {
  const fromSelect = byId("fromSelect");
  const toSelect = byId("toSelect");
  const optionMarkup = UI_LOCATIONS.map((place) => `<option value="${place.id}">${escapeText(place.name)}</option>`).join("");

  fromSelect.innerHTML = `<option value="user">My Location</option>${optionMarkup}`;
  toSelect.innerHTML = `<option value="">Select destination</option>${optionMarkup}`;
  fromSelect.value = "user";
}

function renderBlockedPaths() {
  const container = byId("blockedPathsList");
  const edges = window.RoutingAPI.getEdgeMetadataList();

  container.innerHTML = edges.map((edge) => `
    <label class="blocked-path-item">
      <input type="checkbox" data-edge-id="${edge.id}" ${edge.blocked ? "checked" : ""} aria-label="Mark ${escapeText(edge.label)} as blocked">
      <span class="blocked-path-copy">
        <strong>${escapeText(edge.label)}</strong>
        <small>${escapeText(edge.surface)} surface &bull; weight ${edge.weight.toFixed(1)}</small>
      </span>
    </label>
  `).join("");

  container.querySelectorAll("[data-edge-id]").forEach((input) => {
    input.addEventListener("change", async () => {
      window.RoutingAPI.setEdgeBlocked(input.dataset.edgeId, input.checked);
      renderBlockedPaths();
      if (UI_STATE.currentRoute) {
        await handleRouteRequest();
      }
    });
  });
}

function renderNotices() {
  byId("noticesList").innerHTML = UI_NOTICES.map((notice) => `
    <article class="notice-card" data-tone="${notice.tone}">
      <strong>${escapeText(notice.title)}</strong>
      <p>${escapeText(notice.text)}</p>
      <span class="notice-time">${escapeText(notice.time)}</span>
    </article>
  `).join("");
}

function getFocusableElements(container) {
  return Array.from(container.querySelectorAll("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])"))
    .filter((element) => !element.hasAttribute("disabled"));
}

function trapFocus(container, event) {
  if (event.key !== "Tab") {
    return;
  }

  const focusable = getFocusableElements(container);
  if (!focusable.length) {
    return;
  }

  const first = focusable[0];
  const last = focusable[focusable.length - 1];

  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

function openNotices() {
  const sheet = byId("noticesSheet");
  sheet.classList.add("open");
  sheet.setAttribute("aria-hidden", "false");
  getFocusableElements(sheet)[0]?.focus();
}

function closeNotices() {
  const sheet = byId("noticesSheet");
  sheet.classList.remove("open");
  sheet.setAttribute("aria-hidden", "true");
}

function updateLiveNavCard(title, text, visible = true, progressPct = 0) {
  const card = byId("liveNavCard");
  byId("liveNavTitle").textContent = title;
  byId("liveNavText").textContent = text;
  card.classList.toggle("hidden", !visible);
  const fill = byId("navProgressFill");
  if (fill) {
    fill.style.width = `${Math.min(100, Math.max(0, progressPct))}%`;
  }
}

function buildFallbackImage(place) {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="640" viewBox="0 0 1200 640">
      <defs>
        <linearGradient id="g" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0%" stop-color="${place.color}"/>
          <stop offset="100%" stop-color="#1f1220"/>
        </linearGradient>
      </defs>
      <rect width="1200" height="640" fill="url(#g)"/>
      <circle cx="1010" cy="100" r="120" fill="rgba(255,255,255,0.12)"/>
      <text x="600" y="330" text-anchor="middle" font-size="180" dominant-baseline="middle">${place.emoji}</text>
      <text x="600" y="470" text-anchor="middle" font-size="54" font-family="Arial, sans-serif" fill="white">${place.name}</text>
    </svg>
  `;

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function openPlaceDrawer(placeId) {
  const place = window.RoutingAPI.getPlaceById(placeId);
  if (!place) {
    return;
  }

  const image = byId("drawerImage");
  UI_STATE.activePlaceId = place.id;
  image.dataset.fallback = buildFallbackImage(place);
  image.src = place.image;
  image.alt = place.name;
  byId("drawerTitle").textContent = place.name;
  byId("drawerBadge").textContent = UI_CATEGORY_META[place.category]?.badge || place.category;
  byId("drawerDescription").textContent = place.description;
  byId("navigateHereButton").dataset.placeId = String(place.id);
  byId("placeDrawer").classList.add("open");
  byId("placeDrawer").setAttribute("aria-hidden", "false");
  getFocusableElements(byId("placeDrawer"))[0]?.focus();

  renderPlacesList();
  window.MapAPI.setActiveMarker(place.id);
}

function closePlaceDrawer() {
  byId("placeDrawer").classList.remove("open");
  byId("placeDrawer").setAttribute("aria-hidden", "true");
}

function focusPlace(placeId, options = {}) {
  const place = window.RoutingAPI.getPlaceById(placeId);
  if (!place) {
    return;
  }

  UI_STATE.activePlaceId = place.id;
  window.MapAPI.flyToPlace(place.id);
  window.MapAPI.setActiveMarker(place.id);
  renderPlacesList();
  addRecentSearch(place.name);

  if (options.setDestination) {
    selectDestination(place.id, false);
  }
  if (options.openDrawer !== false) {
    openPlaceDrawer(place.id);
  }
  if (window.innerWidth <= 680 && UI_STATE.mobileTab !== "map") {
    closeSidebarDrawer();
  }
}

function selectDestination(placeId, switchRoutePanel) {
  UI_STATE.selectedDestinationId = placeId;
  byId("toSelect").value = String(placeId);

  if (switchRoutePanel) {
    setSidebarPanel("route");
    if (window.innerWidth <= 680) {
      setMobileTab("route");
    }
  }

  openPlaceDrawer(placeId);
}

function renderRouteSteps(route, activeIndex = -1) {
  const list = byId("directionsList");
  list.innerHTML = route.steps.map((step, index) => `
    <li class="direction-step ${index === activeIndex ? "active-step" : ""}" data-step-index="${index}" ${step.id === "arrive" ? 'data-arrive="true"' : ""}>
      <div class="direction-step-icon">${getDirectionSvg(step.icon)}</div>
      <div class="direction-step-copy">
        <strong>${escapeText(step.title)}</strong>
        <p>${escapeText(step.detail)}</p>
        <span class="direction-step-pill">${escapeText(step.distanceText || "")}</span>
      </div>
    </li>
  `).join("");

  if (activeIndex >= 0) {
    const activeElement = list.querySelector(`[data-step-index="${activeIndex}"]`);
    activeElement?.scrollIntoView({ behavior: REDUCED_MOTION_QUERY.matches ? "auto" : "smooth", block: "nearest" });
  }
}

function updateNextStepBanner(route, activeIndex) {
  const banner = byId("nextStepBanner");
  const step = route?.steps?.[activeIndex];

  if (!route || !step) {
    banner.classList.add("hidden");
    return;
  }

  banner.classList.remove("hidden");
  byId("nextStepIcon").innerHTML = getDirectionSvg(step.icon);
  byId("nextStepTitle").textContent = step.bannerTitle || step.title;
  byId("nextStepDetail").textContent = step.detail;
  byId("nextStepDistance").textContent = step.distanceText || "";
}

function setRouteUI(route) {
  UI_STATE.currentRoute = route;
  UI_STATE.currentStepIndex = 0;
  UI_STATE.arrived = false;
  UI_STATE.routeStartedAt = Date.now();

  byId("routeStats").classList.remove("hidden");
  byId("distanceValue").textContent = route.distanceText;
  byId("timeValue").textContent = route.walkTimeText;
  byId("clearRouteButton").classList.remove("hidden");

  if (route.notice) {
    byId("routeNotice").classList.remove("hidden");
    byId("routeNotice").textContent = route.notice;
  } else {
    byId("routeNotice").classList.add("hidden");
    byId("routeNotice").textContent = "";
  }

  renderRouteSteps(route, UI_STATE.currentStepIndex);
  updateNextStepBanner(route, UI_STATE.currentStepIndex);
  window.MapAPI.drawRouteLine(route);

  if (route.origin.live) {
    updateLiveNavCard(
      `Walking to ${route.destination.name}`,
      `Follow the pink route - ${route.distanceText}, about ${route.walkTimeText}.`,
      true,
      0,
    );
    window.MapAPI.showUserMarker(route.origin.anchor);
  } else {
    updateLiveNavCard(
      `Route to ${route.destination.name}`,
      `Preview from ${route.origin.label}. Switch From to My Location for live tracking.`,
      true,
      0,
    );
    window.MapAPI.clearUserMarker();
  }
}

function clearRouteUI() {
  stopLiveTracking();
  UI_STATE.currentRoute = null;
  UI_STATE.currentStepIndex = -1;
  UI_STATE.arrived = false;
  UI_STATE.routeStartedAt = null;

  byId("routeStats").classList.add("hidden");
  byId("routeNotice").classList.add("hidden");
  byId("routeNotice").textContent = "";
  byId("directionsList").innerHTML = "";
  byId("clearRouteButton").classList.add("hidden");
  byId("liveNavCard").classList.add("hidden");
  byId("nextStepBanner").classList.add("hidden");

  window.MapAPI.clearRouteLine();
  window.MapAPI.clearUserMarker();
}

function stopLiveTracking() {
  if (UI_STATE.trackingWatchId !== null) {
    navigator.geolocation.clearWatch(UI_STATE.trackingWatchId);
    UI_STATE.trackingWatchId = null;
  }
}

function showArrivalOverlay(route) {
  const overlay = byId("arrivalOverlay");
  const elapsedMinutes = UI_STATE.routeStartedAt ? Math.max(1, Math.round((Date.now() - UI_STATE.routeStartedAt) / 60000)) : route.walkTimeText;

  byId("arrivalEmoji").textContent = route.destination.emoji;
  byId("arrivalTitle").textContent = route.destination.name;
  byId("arrivalSubtitle").textContent = "You have reached your destination.";
  byId("arrivalTime").textContent = typeof elapsedMinutes === "number"
    ? `${elapsedMinutes} min walk`
    : elapsedMinutes;

  const confetti = byId("arrivalConfetti");
  confetti.innerHTML = REDUCED_MOTION_QUERY.matches
    ? ""
    : Array.from({ length: 30 }, (_, index) => `
        <div class="confetti-piece" style="--x:${index * 7}px;--delay:${(index % 10) * 0.05}s;--rotate:${index * 17}deg;"></div>
      `).join("");

  overlay.classList.remove("hidden");
  overlay.setAttribute("aria-hidden", "false");
  window.setTimeout(() => {
    overlay.classList.add("hidden");
    overlay.setAttribute("aria-hidden", "true");
  }, 2500);
}

async function rerouteFromCurrentPosition() {
  if (!UI_STATE.currentRoute || Date.now() - UI_STATE.lastRerouteAt < 10000) {
    return;
  }

  UI_STATE.lastRerouteAt = Date.now();
  updateLiveNavCard(
    "Re-routing...",
    `Finding the best campus path to ${UI_STATE.currentRoute.destination.name}.`,
    true,
    0,
  );

  try {
    const rerouted = await window.RoutingAPI.buildRoute("user", UI_STATE.currentRoute.destination.id);
    setRouteUI(rerouted);
  } catch (error) {
    byId("routeNotice").classList.remove("hidden");
    byId("routeNotice").textContent = error.message;
  }
}

function updateFollowModeButton() {
  byId("followModeButton").textContent = UI_STATE.followMode ? "Follow On" : "Follow Off";
}

function handleLiveProgress(latlng, accuracy) {
  if (!UI_STATE.currentRoute) {
    return;
  }

  window.RoutingAPI.setCachedUserLocation(latlng);

  let heading = 0;
  if (UI_STATE.lastGpsPosition) {
    heading = window.RoutingAPI.getBearing(UI_STATE.lastGpsPosition, latlng);
  }
  UI_STATE.lastGpsPosition = latlng;

  window.MapAPI.showUserMarker([latlng.lat, latlng.lng], accuracy, heading);
  window.MapAPI.followUser([latlng.lat, latlng.lng], heading, UI_STATE.followMode);

  const progress = window.RoutingAPI.getRouteProgress(UI_STATE.currentRoute, latlng);
  if (!progress) {
    return;
  }

  const stepIndex = Math.max(0, progress.currentStepIndex);
  UI_STATE.currentStepIndex = stepIndex;
  renderRouteSteps(UI_STATE.currentRoute, stepIndex);
  updateNextStepBanner(UI_STATE.currentRoute, stepIndex);

  const activeStep = UI_STATE.currentRoute.steps[stepIndex];
  const remaining = Math.max(0, UI_STATE.currentRoute.totalDistanceMeters - progress.distanceAlong);
  const remainingText = formatMeters(remaining);
  const progressPct = (progress.distanceAlong / UI_STATE.currentRoute.totalDistanceMeters) * 100;

  if (!UI_STATE.arrived && progress.distanceToDestination <= 22) {
    UI_STATE.arrived = true;
    updateLiveNavCard(
      `Arrived at ${UI_STATE.currentRoute.destination.name}!`,
      "You have reached your destination.",
      true,
      100,
    );
    renderRouteSteps(UI_STATE.currentRoute, UI_STATE.currentRoute.steps.length - 1);
    updateNextStepBanner(UI_STATE.currentRoute, UI_STATE.currentRoute.steps.length - 1);
    openPlaceDrawer(UI_STATE.currentRoute.destination.id);
    showArrivalOverlay(UI_STATE.currentRoute);
    stopLiveTracking();
    return;
  }

  if (progress.offRouteDistance > 45) {
    updateLiveNavCard(
      "Off the campus route",
      `${Math.round(progress.offRouteDistance)} m from the path - re-routing to ${UI_STATE.currentRoute.destination.name}.`,
      true,
      progressPct,
    );
    rerouteFromCurrentPosition();
    return;
  }

  if (progress.offRouteDistance > 20) {
    updateLiveNavCard(
      "Return to the route",
      `Move back toward the pink line. Next: ${activeStep?.detail || "Continue ahead"}`,
      true,
      progressPct,
    );
    return;
  }

  updateLiveNavCard(
    activeStep?.title || `Heading to ${UI_STATE.currentRoute.destination.name}`,
    `${activeStep?.detail || "Continue ahead"} - ${remainingText} remaining.`,
    true,
    progressPct,
  );
}

function startLiveTracking(route) {
  stopLiveTracking();
  if (!route.origin.live || !navigator.geolocation) {
    return;
  }

  UI_STATE.trackingWatchId = navigator.geolocation.watchPosition(
    (position) => {
      handleLiveProgress(
        { lat: position.coords.latitude, lng: position.coords.longitude },
        position.coords.accuracy,
      );
    },
    () => {
      updateLiveNavCard(
        "Location access paused",
        "Live tracking could not update. Follow the pink route manually.",
        true,
        0,
      );
    },
    { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 },
  );
}

async function handleRouteRequest() {
  const fromValue = byId("fromSelect").value;
  const toValue = byId("toSelect").value;

  byId("routeNotice").classList.add("hidden");
  byId("routeNotice").textContent = "";

  try {
    const route = await window.RoutingAPI.buildRoute(fromValue, toValue);
    setRouteUI(route);
    startLiveTracking(route);
    openPlaceDrawer(route.destination.id);
    setSidebarPanel("route");
    if (window.innerWidth <= 680) {
      closeSidebarDrawer();
      setMobileTab("map");
    }
  } catch (error) {
    byId("routeNotice").classList.remove("hidden");
    byId("routeNotice").textContent = error.message;
  }
}

function updateOfflineBanner() {
  byId("offlineBanner").classList.toggle("hidden", navigator.onLine);
}

function handleResize() {
  if (window.innerWidth > 680) {
    closeSidebarDrawer();
  }
}

function setupSidebarResize() {
  const handle = byId("sidebarResizeHandle");
  const root = document.documentElement;
  const applyWidth = (width) => {
    const clamped = Math.max(240, Math.min(480, width));
    root.style.setProperty("--sidebar-width", `${clamped}px`);
    localStorage.setItem(SIDEBAR_WIDTH_STORAGE_KEY, String(clamped));
  };

  const saved = Number(localStorage.getItem(SIDEBAR_WIDTH_STORAGE_KEY));
  if (saved) {
    applyWidth(saved);
  }

  const onMouseMove = (event) => applyWidth(event.clientX);
  const stopDrag = () => {
    window.removeEventListener("mousemove", onMouseMove);
    window.removeEventListener("mouseup", stopDrag);
  };

  handle.addEventListener("mousedown", () => {
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", stopDrag);
  });

  handle.addEventListener("keydown", (event) => {
    const current = Number(getComputedStyle(root).getPropertyValue("--sidebar-width").replace("px", "")) || 300;
    if (event.key === "ArrowLeft") {
      applyWidth(current - 16);
    }
    if (event.key === "ArrowRight") {
      applyWidth(current + 16);
    }
  });
}

function registerServiceWorker() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("service-worker.js").catch(() => {
      // Keep app usable even if registration fails.
    });
  }
}

function bindEvents() {
  const debouncedSearch = debounce((value) => {
    UI_STATE.searchQuery = value;
    renderRecentSearches();
    renderSearchSuggestion();
    renderSearchResults();
    renderPlacesList();
  }, 120);

  document.querySelectorAll(".sidebar-tab").forEach((button) => {
    button.addEventListener("click", () => setSidebarPanel(button.dataset.panel));
  });

  document.querySelectorAll(".bottom-nav-item").forEach((button) => {
    button.addEventListener("click", () => setMobileTab(button.dataset.mobileTab));
  });

  byId("menuButton").addEventListener("click", () => {
    if (window.innerWidth <= 680) {
      const sidebar = byId("sidebar");
      if (sidebar.classList.contains("open")) closeSidebarDrawer();
      else openSidebarDrawer("places");
    } else {
      setSidebarPanel("places");
    }
  });

  byId("sidebarScrim").addEventListener("click", closeSidebarDrawer);
  byId("fitCampusButton").addEventListener("click", () => window.MapAPI.fitCampusView());
  byId("alertsButton").addEventListener("click", openNotices);
  byId("closeNoticesButton").addEventListener("click", closeNotices);
  byId("noticesSheet").addEventListener("click", (event) => {
    if (event.target.id === "noticesSheet") {
      closeNotices();
    }
  });

  byId("placeDrawer").addEventListener("keydown", (event) => trapFocus(byId("placeDrawer"), event));
  byId("noticesSheet").addEventListener("keydown", (event) => trapFocus(byId("noticesSheet"), event));

  byId("searchInput").addEventListener("input", (event) => debouncedSearch(event.target.value));
  byId("searchInput").addEventListener("focus", renderRecentSearches);
  byId("searchInput").addEventListener("blur", () => {
    window.setTimeout(renderRecentSearches, 120);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "/" && document.activeElement !== byId("searchInput")) {
      event.preventDefault();
      byId("searchInput").focus();
    }

    if (event.key === "Escape") {
      closePlaceDrawer();
      closeNotices();
    }
  });

  byId("clearSearchButton").addEventListener("click", () => {
    byId("searchInput").value = "";
    UI_STATE.searchQuery = "";
    renderRecentSearches();
    renderSearchSuggestion();
    renderSearchResults();
    renderPlacesList();
  });

  byId("closeDrawerButton").addEventListener("click", closePlaceDrawer);
  byId("navigateHereButton").addEventListener("click", () => {
    selectDestination(Number(byId("navigateHereButton").dataset.placeId), true);
  });

  byId("routeButton").addEventListener("click", handleRouteRequest);
  byId("clearRouteButton").addEventListener("click", clearRouteUI);
  byId("layerToggleButton").addEventListener("click", () => {
    const mode = window.MapAPI.toggleTileMode();
    byId("layerToggleButton").textContent = mode === "map" ? "Satellite" : "Map";
  });
  byId("followModeButton").addEventListener("click", () => {
    UI_STATE.followMode = !UI_STATE.followMode;
    updateFollowModeButton();
  });

  byId("drawerImage").addEventListener("error", (event) => {
    const image = event.currentTarget;
    if (!image.src.startsWith("http") || image.src.includes(window.location.origin)) {
      image.src = image.dataset.fallback;
    }
  });

  window.addEventListener("resize", handleResize);
  window.addEventListener("beforeunload", stopLiveTracking);
  window.addEventListener("online", updateOfflineBanner);
  window.addEventListener("offline", updateOfflineBanner);
}

function initApp() {
  window.MapAPI.initMap();
  renderFilterChips();
  renderPlacesList();
  renderSearchSuggestion();
  renderSearchResults();
  renderRecentSearches();
  populateRouteSelects();
  renderBlockedPaths();
  renderNotices();
  updateFollowModeButton();
  updateOfflineBanner();
  setupSidebarResize();
  registerServiceWorker();
  bindEvents();
}

window.openPlaceDrawer = openPlaceDrawer;
window.closePlaceDrawer = closePlaceDrawer;

initApp();
