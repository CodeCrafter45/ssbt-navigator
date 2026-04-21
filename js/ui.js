const UI_LOCATIONS = window.APP_DATA.LOCATIONS;
const UI_CATEGORY_ORDER = window.APP_DATA.CATEGORY_ORDER;
const UI_CATEGORY_META = window.APP_DATA.CATEGORY_META;
const UI_NOTICES = window.APP_DATA.CAMPUS_NOTICES;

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
};

function byId(id) {
  return document.getElementById(id);
}

function escapeText(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[char]));
}

function highlightText(text, query) {
  if (!query) {
    return escapeText(text);
  }

  const safeQuery = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return escapeText(text).replace(new RegExp(`(${safeQuery})`, "ig"), "<mark>$1</mark>");
}

function getFilteredPlaces() {
  const query = UI_STATE.searchQuery.trim().toLowerCase();

  return UI_LOCATIONS.filter((place) => {
    const categoryMatch = UI_STATE.activeCategory === "All" || place.category === UI_STATE.activeCategory;
    const searchMatch = !query || `${place.name} ${place.description} ${place.category}`.toLowerCase().includes(query);
    return categoryMatch && searchMatch;
  });
}

function setSidebarPanel(panel) {
  UI_STATE.activePanel = panel;

  document.querySelectorAll(".sidebar-tab").forEach((button) => {
    button.classList.toggle("active", button.dataset.panel === panel);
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

  if (tab === "map") {
    closeSidebarDrawer();
  } else {
    openSidebarDrawer(tab);
  }
}

function renderFilterChips() {
  const chipContainer = byId("filterChips");
  const categories = ["All"].concat(UI_CATEGORY_ORDER);

  chipContainer.innerHTML = categories.map((category) => `
    <button class="chip ${UI_STATE.activeCategory === category ? "active" : ""}" type="button" data-category="${category}">
      ${escapeText(category)}
    </button>
  `).join("");

  chipContainer.querySelectorAll("[data-category]").forEach((button) => {
    button.addEventListener("click", () => {
      UI_STATE.activeCategory = button.dataset.category;
      renderFilterChips();
      renderPlacesList();
      window.MapAPI.updateMarkerFilter(UI_STATE.activeCategory);
    });
  });
}

function renderPlacesList() {
  const container = byId("placesList");
  const filteredPlaces = getFilteredPlaces();
  const groups = new Map();

  UI_CATEGORY_ORDER.forEach((category) => groups.set(category, []));
  filteredPlaces.forEach((place) => groups.get(place.category)?.push(place));

  container.innerHTML = "";

  UI_CATEGORY_ORDER.forEach((category) => {
    const places = groups.get(category) || [];
    if (!places.length) {
      return;
    }

    const title = document.createElement("div");
    title.className = "group-title";
    title.textContent = category;
    container.appendChild(title);

    places.forEach((place) => {
      const row = document.createElement("div");
      row.className = `place-row ${UI_STATE.activePlaceId === place.id ? "active" : ""}`;
      row.innerHTML = `
        <div class="place-emoji" style="background:${place.color};">${escapeText(place.emoji)}</div>
        <div class="place-copy">
          <strong>${highlightText(place.name, UI_STATE.searchQuery)}</strong>
          <span>${highlightText(place.description, UI_STATE.searchQuery)}</span>
        </div>
        <button class="place-arrow" type="button" aria-label="Set destination">&#10148;</button>
      `;

      row.addEventListener("click", () => {
        focusPlace(place.id, { openDrawer: true, setDestination: false });
      });

      row.querySelector(".place-arrow").addEventListener("click", (event) => {
        event.stopPropagation();
        selectDestination(place.id, true);
      });

      container.appendChild(row);
    });
  });

  if (!container.innerHTML.trim()) {
    container.innerHTML = `<div class="direction-step"><strong>No places found</strong><p>Try another keyword or change the category filter.</p></div>`;
  }
}

function renderSearchResults() {
  const results = byId("searchResults");
  const query = UI_STATE.searchQuery.trim();

  if (!query) {
    results.classList.remove("visible");
    results.innerHTML = "";
    return;
  }

  const matches = getFilteredPlaces().slice(0, 6);
  results.classList.add("visible");

  if (!matches.length) {
    results.innerHTML = `<div class="search-result-item"><div class="search-result-copy"><strong>No matching place</strong><span>Try building names, hostel, canteen, or facilities.</span></div></div>`;
    return;
  }

  results.innerHTML = matches.map((place) => `
    <div class="search-result-item" data-place-id="${place.id}">
      <div class="search-result-emoji" style="background:${place.color};">${escapeText(place.emoji)}</div>
      <div class="search-result-copy">
        <strong>${highlightText(place.name, query)}</strong>
        <span>${highlightText(place.category, query)} &#8226; ${highlightText(place.description, query)}</span>
      </div>
    </div>
  `).join("");

  results.querySelectorAll("[data-place-id]").forEach((item) => {
    item.addEventListener("click", () => {
      focusPlace(Number(item.dataset.placeId), { openDrawer: true, setDestination: false });
      byId("searchInput").value = "";
      UI_STATE.searchQuery = "";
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

function renderNotices() {
  byId("noticesList").innerHTML = UI_NOTICES.map((notice) => `
    <article class="notice-card" data-tone="${notice.tone}">
      <strong>${escapeText(notice.title)}</strong>
      <p>${escapeText(notice.text)}</p>
      <span class="notice-time">${escapeText(notice.time)}</span>
    </article>
  `).join("");
}

function openNotices() {
  byId("noticesSheet").classList.add("open");
}

function closeNotices() {
  byId("noticesSheet").classList.remove("open");
}

function updateLiveNavCard(title, text, visible = true) {
  const card = byId("liveNavCard");
  byId("liveNavTitle").textContent = title;
  byId("liveNavText").textContent = text;
  card.classList.toggle("hidden", !visible);
}

function openPlaceDrawer(placeId) {
  const place = window.RoutingAPI.getPlaceById(placeId);
  if (!place) {
    return;
  }

  UI_STATE.activePlaceId = place.id;
  byId("drawerImage").src = place.image;
  byId("drawerImage").alt = place.name;
  byId("drawerTitle").textContent = place.name;
  byId("drawerBadge").textContent = UI_CATEGORY_META[place.category]?.badge || place.category;
  byId("drawerDescription").textContent = place.description;
  byId("navigateHereButton").dataset.placeId = String(place.id);
  byId("placeDrawer").classList.add("open");
  byId("placeDrawer").setAttribute("aria-hidden", "false");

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

function stopLiveTracking() {
  if (UI_STATE.trackingWatchId !== null) {
    navigator.geolocation.clearWatch(UI_STATE.trackingWatchId);
    UI_STATE.trackingWatchId = null;
  }
}

function renderRouteSteps(route, activeIndex = -1) {
  const list = byId("directionsList");
  list.innerHTML = route.steps.map((step, index) => `
    <article class="direction-step ${index === activeIndex ? "active-step" : ""}" data-step-index="${index}">
      <strong>${escapeText(step.title)}</strong>
      <p>${escapeText(step.detail)}${step.meta ? ` ${escapeText(step.meta)}` : ""}</p>
    </article>
  `).join("");
}

function setRouteUI(route) {
  UI_STATE.currentRoute = route;
  UI_STATE.currentStepIndex = 0;
  UI_STATE.arrived = false;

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
  window.MapAPI.drawRouteLine(route);

  if (route.origin.live) {
    updateLiveNavCard(
      `Walking to ${route.destination.name}`,
      "Live campus guidance is on. Keep following the pink route.",
      true,
    );
    window.MapAPI.showUserMarker(route.origin.anchor);
  } else {
    updateLiveNavCard(
      `Route preview to ${route.destination.name}`,
      `Start from ${route.origin.label} or switch From to My Location for live tracking inside SSBT COET.`,
      true,
    );
    window.MapAPI.clearUserMarker();
  }
}

function clearRouteUI() {
  stopLiveTracking();
  UI_STATE.currentRoute = null;
  UI_STATE.currentStepIndex = -1;
  UI_STATE.arrived = false;
  byId("routeStats").classList.add("hidden");
  byId("routeNotice").classList.add("hidden");
  byId("routeNotice").textContent = "";
  byId("directionsList").innerHTML = "";
  byId("clearRouteButton").classList.add("hidden");
  byId("liveNavCard").classList.add("hidden");
  window.MapAPI.clearRouteLine();
  window.MapAPI.clearUserMarker();
}

async function rerouteFromCurrentPosition() {
  if (!UI_STATE.currentRoute || Date.now() - UI_STATE.lastRerouteAt < 10000) {
    return;
  }

  UI_STATE.lastRerouteAt = Date.now();
  updateLiveNavCard(
    "Re-routing inside SSBT COET",
    `You drifted off the planned campus path. Finding the best way to ${UI_STATE.currentRoute.destination.name}.`,
    true,
  );

  try {
    const rerouted = await window.RoutingAPI.buildRoute("user", UI_STATE.currentRoute.destination.id);
    setRouteUI(rerouted);
  } catch (error) {
    byId("routeNotice").classList.remove("hidden");
    byId("routeNotice").textContent = error.message;
  }
}

function handleLiveProgress(latlng) {
  if (!UI_STATE.currentRoute) {
    return;
  }

  window.RoutingAPI.setCachedUserLocation(latlng);
  window.MapAPI.showUserMarker([latlng.lat, latlng.lng]);
  window.MapAPI.followUser([latlng.lat, latlng.lng]);

  const progress = window.RoutingAPI.getRouteProgress(UI_STATE.currentRoute, latlng);
  if (!progress) {
    return;
  }

  const currentStepIndex = Math.max(0, progress.currentStepIndex === -1 ? UI_STATE.currentRoute.steps.length - 1 : progress.currentStepIndex);
  UI_STATE.currentStepIndex = currentStepIndex;
  renderRouteSteps(UI_STATE.currentRoute, currentStepIndex);

  const activeStep = UI_STATE.currentRoute.steps[currentStepIndex];
  const remaining = Math.max(0, UI_STATE.currentRoute.totalDistanceMeters - progress.distanceAlong);
  const remainingText = remaining >= 1000 ? `${(remaining / 1000).toFixed(2)} km left` : `${Math.round(remaining)} m left`;

  if (!UI_STATE.arrived && progress.distanceToDestination <= 22) {
    UI_STATE.arrived = true;
    updateLiveNavCard(
      `Arrived at ${UI_STATE.currentRoute.destination.name}`,
      "You have reached your destination inside SSBT COET campus.",
      true,
    );
    renderRouteSteps(UI_STATE.currentRoute, UI_STATE.currentRoute.steps.length - 1);
    openPlaceDrawer(UI_STATE.currentRoute.destination.id);
    stopLiveTracking();
    return;
  }

  if (progress.offRouteDistance > 45) {
    updateLiveNavCard(
      "Off the planned campus path",
      `You are about ${Math.round(progress.offRouteDistance)} m away from the route. Re-routing toward ${UI_STATE.currentRoute.destination.name}.`,
      true,
    );
    rerouteFromCurrentPosition();
    return;
  }

  if (progress.offRouteDistance > 20) {
    updateLiveNavCard(
      `Stay on the ${UI_STATE.currentRoute.destination.category.toLowerCase()} route`,
      `Move back toward the pink route line. Next: ${activeStep?.detail || "Continue ahead"}`,
      true,
    );
    return;
  }

  updateLiveNavCard(
    `Heading to ${UI_STATE.currentRoute.destination.name}`,
    `${activeStep?.detail || "Continue ahead"} ${remainingText}.`,
    true,
  );
}

function startLiveTracking(route) {
  stopLiveTracking();

  if (!route.origin.live || !navigator.geolocation) {
    return;
  }

  UI_STATE.trackingWatchId = navigator.geolocation.watchPosition((position) => {
    const latlng = {
      lat: position.coords.latitude,
      lng: position.coords.longitude,
    };
    handleLiveProgress(latlng);
  }, () => {
    updateLiveNavCard(
      "Location access paused",
      "Live tracking could not update. You can still follow the pink campus route manually.",
      true,
    );
  }, {
    enableHighAccuracy: true,
    maximumAge: 3000,
    timeout: 10000,
  });
}

async function handleRouteRequest() {
  const fromValue = byId("fromSelect").value;
  const toValue = byId("toSelect").value;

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

function handleResize() {
  if (window.innerWidth > 680) {
    closeSidebarDrawer();
  }
}

function bindEvents() {
  document.querySelectorAll(".sidebar-tab").forEach((button) => {
    button.addEventListener("click", () => setSidebarPanel(button.dataset.panel));
  });

  document.querySelectorAll(".bottom-nav-item").forEach((button) => {
    button.addEventListener("click", () => setMobileTab(button.dataset.mobileTab));
  });

  byId("menuButton").addEventListener("click", () => {
    if (window.innerWidth <= 680) {
      const sidebar = byId("sidebar");
      const nextPanel = sidebar.classList.contains("open") ? null : "places";
      if (nextPanel) {
        openSidebarDrawer(nextPanel);
      } else {
        closeSidebarDrawer();
      }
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

  byId("searchInput").addEventListener("input", (event) => {
    UI_STATE.searchQuery = event.target.value;
    renderSearchResults();
    renderPlacesList();
  });

  byId("clearSearchButton").addEventListener("click", () => {
    byId("searchInput").value = "";
    UI_STATE.searchQuery = "";
    renderSearchResults();
    renderPlacesList();
  });

  byId("closeDrawerButton").addEventListener("click", closePlaceDrawer);
  byId("navigateHereButton").addEventListener("click", () => {
    const placeId = Number(byId("navigateHereButton").dataset.placeId);
    selectDestination(placeId, true);
  });

  byId("routeButton").addEventListener("click", handleRouteRequest);
  byId("clearRouteButton").addEventListener("click", clearRouteUI);
  window.addEventListener("resize", handleResize);
  window.addEventListener("beforeunload", stopLiveTracking);
}

function initApp() {
  window.MapAPI.initMap();
  renderFilterChips();
  renderPlacesList();
  renderSearchResults();
  populateRouteSelects();
  renderNotices();
  bindEvents();
}

window.openPlaceDrawer = openPlaceDrawer;
window.closePlaceDrawer = closePlaceDrawer;

initApp();
