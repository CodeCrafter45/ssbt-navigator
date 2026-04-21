const MAP_APP_CONFIG = window.APP_DATA.APP_CONFIG;
const MAP_LOCATIONS = window.APP_DATA.LOCATIONS;

const MAP_STATE = {
  map: null,
  markers: new Map(),
  activePlaceId: null,
  highlightedCategory: "All",
  routeLine: null,
  userMarker: null,
};

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[char]));
}

function buildMarkerIcon(place) {
  return L.divIcon({
    className: "marker-shell",
    html: `<div class="custom-marker" style="background:${place.color};">${escapeHtml(place.emoji)}</div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });
}

function initMap() {
  const map = L.map("map", {
    zoomControl: false,
    minZoom: 16,
    maxZoom: 19,
  });

  MAP_STATE.map = map;

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap contributors",
  }).addTo(map);

  L.control.zoom({ position: "bottomright" }).addTo(map);

  map.setView(MAP_APP_CONFIG.campusCenter, MAP_APP_CONFIG.defaultZoom);
  map.setMaxBounds(MAP_APP_CONFIG.campusBounds);
  map.on("click", () => {
    if (window.closePlaceDrawer) {
      window.closePlaceDrawer();
    }
  });

  renderMapMarkers();
}

function renderMapMarkers() {
  MAP_LOCATIONS.forEach((place) => {
    const marker = L.marker([place.lat, place.lng], {
      icon: buildMarkerIcon(place),
      riseOnHover: true,
    }).addTo(MAP_STATE.map);

    marker.on("click", () => {
      if (window.openPlaceDrawer) {
        window.openPlaceDrawer(place.id);
      }
      setActiveMarker(place.id);
    });

    MAP_STATE.markers.set(place.id, marker);
  });
}

function flyToPlace(placeId, zoom = 18) {
  const place = MAP_LOCATIONS.find((item) => item.id === placeId);
  if (!place || !MAP_STATE.map) {
    return;
  }

  MAP_STATE.map.flyTo([place.lat, place.lng], zoom, {
    duration: 0.9,
  });
}

function fitCampusView() {
  if (!MAP_STATE.map) {
    return;
  }

  MAP_STATE.map.fitBounds(MAP_APP_CONFIG.campusBounds, {
    padding: [32, 32],
  });
}

function setMarkerState(placeId, className, enabled) {
  const marker = MAP_STATE.markers.get(placeId);
  const markerElement = marker?.getElement();
  if (!markerElement) {
    return;
  }

  markerElement.classList.toggle(className, Boolean(enabled));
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
  MAP_STATE.highlightedCategory = category;

  MAP_LOCATIONS.forEach((place) => {
    const matches = category === "All" || place.category === category;
    setMarkerState(place.id, "is-highlighted", matches && category !== "All");
    setMarkerState(place.id, "is-dimmed", !matches);
  });
}

function clearRouteLine() {
  if (MAP_STATE.routeLine) {
    MAP_STATE.map.removeLayer(MAP_STATE.routeLine);
    MAP_STATE.routeLine = null;
  }

  MAP_LOCATIONS.forEach((place) => setMarkerState(place.id, "is-route", false));
}

function drawRouteLine(route) {
  clearRouteLine();

  if (!route?.coordinates?.length) {
    return;
  }

  MAP_STATE.routeLine = L.polyline(route.coordinates, {
    color: "#E91E8C",
    weight: 5,
    opacity: 0.92,
    lineJoin: "round",
  }).addTo(MAP_STATE.map);

  route.locationIds.forEach((id) => setMarkerState(id, "is-route", true));
  MAP_STATE.map.fitBounds(MAP_STATE.routeLine.getBounds(), { padding: [54, 54] });
}

function showUserMarker(latlng) {
  if (MAP_STATE.userMarker) {
    MAP_STATE.userMarker.setLatLng(latlng);
    return;
  }

  MAP_STATE.userMarker = L.marker(latlng, {
    icon: L.divIcon({
      className: "",
      html: `
        <div class="user-location-marker">
          <div class="user-location-pulse"></div>
          <div class="user-location-dot"></div>
        </div>
      `,
      iconSize: [22, 22],
      iconAnchor: [11, 11],
    }),
    zIndexOffset: 1200,
  }).addTo(MAP_STATE.map);
}

function followUser(latlng) {
  if (!MAP_STATE.map) {
    return;
  }

  MAP_STATE.map.panTo(latlng, {
    animate: true,
    duration: 0.8,
  });
}

function clearUserMarker() {
  if (MAP_STATE.userMarker) {
    MAP_STATE.map.removeLayer(MAP_STATE.userMarker);
    MAP_STATE.userMarker = null;
  }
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
};
