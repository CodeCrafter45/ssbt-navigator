const MAP_APP_CONFIG = window.APP_DATA.APP_CONFIG;
const MAP_LOCATIONS = window.APP_DATA.LOCATIONS;
const MAP_ROUTE_NODES = window.APP_DATA.ROUTE_NODES;
const REDUCED_MOTION_QUERY = window.matchMedia("(prefers-reduced-motion: reduce)");

const MAP_STATE = {
  map: null,
  markers: new Map(),
  markerGroup: null,
  activePlaceId: null,
  routeLayers: null,
  turnMarkersLayer: null,
  userMarker: null,
  accuracyCircle: null,
  currentTileMode: "map",
  baseLayers: {},
  campusBoundary: null,
  heading: 0,
};

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]
  ));
}

function buildMarkerIcon(place) {
  return L.divIcon({
    className: "marker-shell",
    html: `<div class="custom-marker" style="background:${place.color};">${escapeHtml(place.emoji)}</div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });
}

function buildTurnMarkerIcon(stepNumber) {
  return L.divIcon({
    className: "turn-marker-shell",
    html: `<div class="turn-marker">${stepNumber}</div>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  });
}

function buildUserMarkerIcon(heading = 0) {
  return L.divIcon({
    className: "user-location-shell",
    html: `
      <div class="user-location-marker">
        <div class="user-heading-cone" style="transform: translateX(-50%) rotate(${heading}deg);"></div>
        <div class="user-location-pulse"></div>
        <div class="user-location-dot"></div>
      </div>`,
    iconSize: [44, 44],
    iconAnchor: [22, 22],
  });
}

function getMapTileLayer() {
  return L.tileLayer("https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png", {
    attribution: "&copy; OpenStreetMap contributors &copy; CARTO",
    subdomains: "abcd",
    maxZoom: 20,
  });
}

function getSatelliteTileLayer() {
  return L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
    attribution: "Tiles &copy; Esri",
    maxZoom: 20,
  });
}

function removeLoadingSkeleton() {
  const skeleton = document.getElementById("mapLoadingSkeleton");
  if (skeleton) {
    skeleton.classList.add("hidden");
  }
}

function initBaseLayers() {
  MAP_STATE.baseLayers = {
    map: getMapTileLayer(),
    satellite: getSatelliteTileLayer(),
  };

  MAP_STATE.baseLayers.map.on("load", removeLoadingSkeleton);
  MAP_STATE.baseLayers.map.addTo(MAP_STATE.map);
}

function initMap() {
  const map = L.map("map", {
    zoomControl: false,
    minZoom: 15,
    maxZoom: 20,
    rotate: true,
    bearing: 0,
  });

  MAP_STATE.map = map;

  initBaseLayers();
  L.control.zoom({ position: "bottomright" }).addTo(map);
  map.setView(MAP_APP_CONFIG.campusCenter, MAP_APP_CONFIG.defaultZoom);
  map.setMaxBounds(MAP_APP_CONFIG.campusBounds);

  map.on("click", () => {
    if (window.closePlaceDrawer) {
      window.closePlaceDrawer();
    }
  });

  drawCampusBoundary();
  renderMapMarkers();

  setTimeout(removeLoadingSkeleton, 2500);
}

function drawCampusBoundary() {
  if (MAP_STATE.campusBoundary) {
    MAP_STATE.campusBoundary.remove();
  }

  MAP_STATE.campusBoundary = L.polygon(MAP_APP_CONFIG.campusBoundary, {
    color: "#E91E8C",
    weight: 2,
    opacity: 0.2,
    fillColor: "#E91E8C",
    fillOpacity: 0.05,
    interactive: false,
  }).addTo(MAP_STATE.map);
}

function renderMapMarkers() {
  if (MAP_STATE.markerGroup) {
    MAP_STATE.markerGroup.remove();
  }

  const markers = [];

  MAP_LOCATIONS.forEach((place) => {
    const marker = L.marker([place.lat, place.lng], {
      icon: buildMarkerIcon(place),
      riseOnHover: true,
    });

    marker.on("click", () => {
      if (window.openPlaceDrawer) {
        window.openPlaceDrawer(place.id);
      }
      setActiveMarker(place.id);
    });

    MAP_STATE.markers.set(place.id, marker);
    markers.push(marker);
  });

  MAP_STATE.markerGroup = L.layerGroup(markers).addTo(MAP_STATE.map);
}

function flyToPlace(placeId, zoom = 18) {
  const place = MAP_LOCATIONS.find((entry) => entry.id === placeId);
  if (!place || !MAP_STATE.map) {
    return;
  }

  MAP_STATE.map.flyTo([place.lat, place.lng], zoom, { duration: 0.9 });
}

function fitCampusView() {
  if (!MAP_STATE.map) {
    return;
  }

  MAP_STATE.map.fitBounds(L.latLngBounds(MAP_APP_CONFIG.campusBoundary), { padding: [32, 32] });
}

function setMarkerState(placeId, className, enabled) {
  const marker = MAP_STATE.markers.get(placeId);
  const element = marker?.getElement();
  if (!element) {
    return;
  }

  element.classList.toggle(className, Boolean(enabled));
}

function setActiveMarker(placeId) {
  if (MAP_STATE.activePlaceId) {
    setMarkerState(MAP_STATE.activePlaceId, "is-active", false);
  }

  MAP_STATE.activePlaceId = placeId;
  if (placeId) {
    setMarkerState(placeId, "is-active", true);
  }
}

function updateMarkerFilter(category) {
  MAP_LOCATIONS.forEach((place) => {
    const matches = category === "All" || place.category === category;
    setMarkerState(place.id, "is-highlighted", matches && category !== "All");
    setMarkerState(place.id, "is-dimmed", !matches);
  });
}

function clearTurnMarkers() {
  if (MAP_STATE.turnMarkersLayer) {
    MAP_STATE.turnMarkersLayer.remove();
    MAP_STATE.turnMarkersLayer = null;
  }
}

function renderTurnMarkers(route) {
  clearTurnMarkers();

  const markers = route.steps
    .filter((step) => step.turnNumber)
    .map((step) => {
      const node = MAP_ROUTE_NODES[step.turnNodeId];
      if (!node) {
        return null;
      }

      return L.marker([node.lat, node.lng], {
        icon: buildTurnMarkerIcon(step.turnNumber),
        interactive: false,
      });
    })
    .filter(Boolean);

  if (!markers.length) {
    return;
  }

  MAP_STATE.turnMarkersLayer = L.layerGroup(markers).addTo(MAP_STATE.map);
}

function clearRouteLine() {
  if (MAP_STATE.routeLayers) {
    MAP_STATE.routeLayers.remove();
    MAP_STATE.routeLayers = null;
  }

  clearTurnMarkers();
  MAP_LOCATIONS.forEach((place) => setMarkerState(place.id, "is-route", false));
}

function drawRouteLine(route) {
  clearRouteLine();
  if (!route?.coordinates?.length) {
    return;
  }

  const fullCoords = route.coordinates;
  const routeGroup = L.layerGroup();
  const ghostLine = L.polyline(fullCoords, {
    color: "#E91E8C",
    weight: 5,
    opacity: 0.16,
  }).addTo(routeGroup);
  const activeLine = L.polyline(REDUCED_MOTION_QUERY.matches ? fullCoords : [], {
    color: "#E91E8C",
    weight: 5,
    opacity: 0.92,
    lineJoin: "round",
    lineCap: "round",
  }).addTo(routeGroup);

  routeGroup.addTo(MAP_STATE.map);
  MAP_STATE.routeLayers = routeGroup;
  route.locationIds.forEach((id) => setMarkerState(id, "is-route", true));
  MAP_STATE.map.fitBounds(L.latLngBounds(fullCoords), { padding: [54, 54] });

  if (REDUCED_MOTION_QUERY.matches) {
    renderTurnMarkers(route);
    return;
  }

  let index = 0;
  function drawNextSegment() {
    if (index > fullCoords.length) {
      renderTurnMarkers(route);
      return;
    }

    activeLine.setLatLngs(fullCoords.slice(0, index));
    index += 1;
    window.setTimeout(drawNextSegment, 18);
  }

  drawNextSegment();
}

function setMapBearing(heading) {
  MAP_STATE.heading = heading;

  if (typeof MAP_STATE.map?.setBearing === "function") {
    MAP_STATE.map.setBearing(heading);
  }
}

function updateUserHeading(heading) {
  MAP_STATE.heading = heading;

  const element = MAP_STATE.userMarker?.getElement();
  const cone = element?.querySelector(".user-heading-cone");
  if (cone) {
    cone.style.transform = `translateX(-50%) rotate(${heading}deg)`;
  }
}

function showUserMarker(latlng, accuracy, heading = MAP_STATE.heading) {
  if (MAP_STATE.userMarker) {
    MAP_STATE.userMarker.setLatLng(latlng);
    MAP_STATE.userMarker.setIcon(buildUserMarkerIcon(heading));
    if (accuracy && MAP_STATE.accuracyCircle) {
      MAP_STATE.accuracyCircle.setLatLng(latlng).setRadius(accuracy);
    }
    updateUserHeading(heading);
    return;
  }

  if (accuracy) {
    MAP_STATE.accuracyCircle = L.circle(latlng, {
      radius: accuracy,
      color: "#E91E8C",
      fillColor: "#E91E8C",
      fillOpacity: 0.06,
      weight: 1,
      opacity: 0.3,
    }).addTo(MAP_STATE.map);
  }

  MAP_STATE.userMarker = L.marker(latlng, {
    icon: buildUserMarkerIcon(heading),
    zIndexOffset: 1200,
  }).addTo(MAP_STATE.map);
}

function followUser(latlng, heading = MAP_STATE.heading, rotate = false) {
  if (!MAP_STATE.map) {
    return;
  }

  MAP_STATE.map.panTo(latlng, { animate: true, duration: 0.8 });
  if (rotate) {
    setMapBearing(heading);
  }
}

function clearUserMarker() {
  if (MAP_STATE.userMarker) {
    MAP_STATE.userMarker.remove();
    MAP_STATE.userMarker = null;
  }

  if (MAP_STATE.accuracyCircle) {
    MAP_STATE.accuracyCircle.remove();
    MAP_STATE.accuracyCircle = null;
  }

  if (typeof MAP_STATE.map?.setBearing === "function") {
    MAP_STATE.map.setBearing(0);
  }
}

function setTileMode(mode) {
  if (!MAP_STATE.map || mode === MAP_STATE.currentTileMode || !MAP_STATE.baseLayers[mode]) {
    return MAP_STATE.currentTileMode;
  }

  MAP_STATE.baseLayers[MAP_STATE.currentTileMode]?.remove();
  MAP_STATE.baseLayers[mode].addTo(MAP_STATE.map);
  MAP_STATE.currentTileMode = mode;
  return MAP_STATE.currentTileMode;
}

function toggleTileMode() {
  return setTileMode(MAP_STATE.currentTileMode === "map" ? "satellite" : "map");
}

window.MapAPI = {
  initMap,
  flyToPlace,
  fitCampusView,
  setActiveMarker,
  updateMarkerFilter,
  drawRouteLine,
  clearRouteLine,
  showUserMarker,
  clearUserMarker,
  followUser,
  toggleTileMode,
  setTileMode,
  updateUserHeading,
  setMapBearing,
};
