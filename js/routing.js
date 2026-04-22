const ROUTING_CONFIG = window.APP_DATA.APP_CONFIG;
const ROUTING_LOCATIONS = window.APP_DATA.LOCATIONS;
const ROUTING_NODES = window.APP_DATA.ROUTE_NODES;
const ROUTING_EDGES = window.APP_DATA.ROUTE_EDGES;
const BLOCKED_EDGE_STORAGE_KEY = "ssbt-blocked-edges";

let cachedUserLocation = null;
let blockedEdgeIds = new Set(loadBlockedEdgeIds());

function loadBlockedEdgeIds() {
  try {
    const parsed = JSON.parse(localStorage.getItem(BLOCKED_EDGE_STORAGE_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistBlockedEdgeIds() {
  localStorage.setItem(BLOCKED_EDGE_STORAGE_KEY, JSON.stringify(Array.from(blockedEdgeIds)));
}

function setCachedUserLocation(latlng) {
  cachedUserLocation = {
    lat: latlng.lat,
    lng: latlng.lng,
  };
}

function toRadians(value) {
  return (value * Math.PI) / 180;
}

function toDegrees(value) {
  return (value * 180) / Math.PI;
}

function measureMeters(pointA, pointB) {
  const earthRadius = 6371000;
  const dLat = toRadians(pointB.lat - pointA.lat);
  const dLng = toRadians(pointB.lng - pointA.lng);
  const lat1 = toRadians(pointA.lat);
  const lat2 = toRadians(pointB.lat);
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;

  return 2 * earthRadius * Math.asin(Math.sqrt(a));
}

function getBearing(pointA, pointB) {
  const lat1 = toRadians(pointA.lat);
  const lat2 = toRadians(pointB.lat);
  const lngDelta = toRadians(pointB.lng - pointA.lng);
  const y = Math.sin(lngDelta) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(lngDelta);
  return (toDegrees(Math.atan2(y, x)) + 360) % 360;
}

function normalizeBearingDifference(next, previous) {
  let diff = next - previous;
  while (diff > 180) diff -= 360;
  while (diff < -180) diff += 360;
  return diff;
}

function getPlaceById(placeId) {
  return ROUTING_LOCATIONS.find((place) => place.id === Number(placeId));
}

function getEdgeLabel(edge) {
  return `${ROUTING_NODES[edge.from]?.name || edge.from} → ${ROUTING_NODES[edge.to]?.name || edge.to}`;
}

function getEdgeMetadataList() {
  return ROUTING_EDGES.map((edge) => ({
    ...edge,
    label: getEdgeLabel(edge),
    blocked: blockedEdgeIds.has(edge.id),
  }));
}

function setEdgeBlocked(edgeId, blocked) {
  if (blocked) blockedEdgeIds.add(edgeId);
  else blockedEdgeIds.delete(edgeId);
  persistBlockedEdgeIds();
}

function buildGraph() {
  const graph = {};

  Object.keys(ROUTING_NODES).forEach((nodeId) => {
    graph[nodeId] = [];
  });

  ROUTING_EDGES.forEach((edge) => {
    const fromNode = ROUTING_NODES[edge.from];
    const toNode = ROUTING_NODES[edge.to];
    const distance = measureMeters(fromNode, toNode);
    const effectiveDistance = distance * (edge.weight || 1);
    const edgeData = {
      ...edge,
      distance,
      effectiveDistance,
      blocked: blockedEdgeIds.has(edge.id),
    };

    graph[edge.from].push({ ...edgeData, from: edge.from, to: edge.to });
    graph[edge.to].push({ ...edgeData, from: edge.to, to: edge.from });
  });

  return graph;
}

function findNearestNode(latlng) {
  let nearest = null;

  Object.values(ROUTING_NODES).forEach((node) => {
    const distance = measureMeters(latlng, node);
    if (!nearest || distance < nearest.distance) {
      nearest = { node, distance };
    }
  });

  return nearest;
}

function runDijkstra(startNodeId, endNodeId) {
  const routeGraph = buildGraph();
  const distances = {};
  const weightedDistances = {};
  const previous = {};
  const visited = new Set();
  const queue = [{ nodeId: startNodeId, distance: 0 }];

  Object.keys(ROUTING_NODES).forEach((nodeId) => {
    distances[nodeId] = Number.POSITIVE_INFINITY;
    weightedDistances[nodeId] = Number.POSITIVE_INFINITY;
  });

  distances[startNodeId] = 0;
  weightedDistances[startNodeId] = 0;

  while (queue.length) {
    queue.sort((a, b) => a.distance - b.distance);
    const current = queue.shift();

    if (!current || visited.has(current.nodeId)) {
      continue;
    }

    visited.add(current.nodeId);

    if (current.nodeId === endNodeId) {
      break;
    }

    for (const edge of routeGraph[current.nodeId]) {
      if (edge.blocked) {
        continue;
      }

      const candidateDistance = distances[current.nodeId] + edge.effectiveDistance;
      if (candidateDistance < distances[edge.to]) {
        distances[edge.to] = candidateDistance;
        weightedDistances[edge.to] = weightedDistances[current.nodeId] + edge.distance;
        previous[edge.to] = { nodeId: current.nodeId, edge };
        queue.push({ nodeId: edge.to, distance: candidateDistance });
      }
    }
  }

  if (!Number.isFinite(distances[endNodeId])) {
    return null;
  }

  const nodePath = [];
  const edgePath = [];
  let cursor = endNodeId;

  while (cursor) {
    nodePath.unshift(cursor);
    const previousNode = previous[cursor];
    if (!previousNode) {
      break;
    }
    edgePath.unshift(previousNode.edge);
    cursor = previousNode.nodeId;
  }

  return {
    nodePath,
    edgePath,
    distance: weightedDistances[endNodeId],
  };
}

function formatDistance(distance) {
  return distance >= 1000 ? `${(distance / 1000).toFixed(2)} km` : `${Math.round(distance)} m`;
}

function formatWalkTime(distance) {
  return `${Math.max(1, Math.ceil(distance / ROUTING_CONFIG.walkingSpeedMetersPerMinute))} min`;
}

function getDirectionsFromUserLocation() {
  return new Promise((resolve, reject) => {
    if (cachedUserLocation) {
      resolve(cachedUserLocation);
      return;
    }

    if (!navigator.geolocation) {
      reject(new Error("Geolocation is not supported on this device."));
      return;
    }

    navigator.geolocation.getCurrentPosition((position) => {
      cachedUserLocation = {
        lat: position.coords.latitude,
        lng: position.coords.longitude,
      };
      resolve(cachedUserLocation);
    }, () => {
      reject(new Error("Unable to fetch your location right now."));
    }, {
      enableHighAccuracy: true,
      maximumAge: 15000,
      timeout: 10000,
    });
  });
}

async function resolveOrigin(fromValue) {
  if (fromValue === "user") {
    const userPoint = await getDirectionsFromUserLocation();
    const nearest = findNearestNode(userPoint);

    return {
      label: "My Location",
      nodeId: nearest.node.id,
      anchor: [userPoint.lat, userPoint.lng],
      leadDistance: nearest.distance,
      live: true,
    };
  }

  const place = getPlaceById(fromValue || ROUTING_CONFIG.defaultStartId);
  return {
    label: place.name,
    nodeId: place.routeNodeId,
    anchor: [place.lat, place.lng],
    leadDistance: 0,
    live: false,
    placeId: place.id,
  };
}

function getTurnDescriptor(previousNodeId, fromNodeId, toNodeId) {
  if (!previousNodeId) {
    return { icon: "start", title: "Start", banner: "Head out", turnNumber: null };
  }

  const previousNode = ROUTING_NODES[previousNodeId];
  const currentNode = ROUTING_NODES[fromNodeId];
  const nextNode = ROUTING_NODES[toNodeId];
  const incoming = getBearing(previousNode, currentNode);
  const outgoing = getBearing(currentNode, nextNode);
  const turn = normalizeBearingDifference(outgoing, incoming);

  if (turn > 135 || turn < -135) {
    return { icon: "uturn", title: "Make a U-turn", banner: "Make a U-turn", turnNumber: null };
  }
  if (turn > 40) {
    return { icon: "right", title: "Turn right", banner: "Turn right", turnNumber: null };
  }
  if (turn < -40) {
    return { icon: "left", title: "Turn left", banner: "Turn left", turnNumber: null };
  }
  if (turn > 15) {
    return { icon: "slight-right", title: "Bear right", banner: "Bear right", turnNumber: null };
  }
  if (turn < -15) {
    return { icon: "slight-left", title: "Bear left", banner: "Bear left", turnNumber: null };
  }

  return { icon: "straight", title: "Continue straight", banner: "Continue straight", turnNumber: null };
}

function buildRouteSteps(origin, route, destination) {
  const steps = [];
  let cumulativeDistance = origin.leadDistance;
  let previousNodeId = null;
  let turnNumber = 1;

  if (origin.live) {
    steps.push({
      id: "live-start",
      title: "Join the campus path",
      bannerTitle: "Join path",
      detail: `Walk to ${ROUTING_NODES[route.nodePath[0]].name} to join the main campus path.`,
      icon: "start",
      surface: "paved",
      segmentDistance: origin.leadDistance,
      distanceText: formatDistance(origin.leadDistance),
      cumulativeEndDistance: cumulativeDistance,
      turnNodeId: route.nodePath[0],
    });
  }

  route.edgePath.forEach((edge) => {
    cumulativeDistance += edge.distance;
    const turnInfo = getTurnDescriptor(previousNodeId, edge.from, edge.to);
    const isTurnNode = ROUTING_NODES[edge.to]?.kind === "path";

    steps.push({
      id: edge.id,
      title: turnInfo.title,
      bannerTitle: turnInfo.banner,
      detail: edge.instruction,
      icon: turnInfo.icon,
      surface: edge.surface,
      segmentDistance: edge.distance,
      distanceText: formatDistance(edge.distance),
      cumulativeEndDistance: cumulativeDistance,
      fromNodeId: edge.from,
      toNodeId: edge.to,
      edgeDistance: edge.distance,
      turnNodeId: edge.to,
      turnNumber: isTurnNode ? turnNumber++ : null,
    });

    previousNodeId = edge.from;
  });

  steps.push({
    id: "arrive",
    title: "Arrive",
    bannerTitle: "Arrive",
    detail: `You will reach ${destination.name}.`,
    icon: "arrive",
    surface: "paved",
    segmentDistance: 0,
    distanceText: "Destination",
    cumulativeEndDistance: cumulativeDistance,
    turnNodeId: destination.routeNodeId,
  });

  return steps;
}

async function buildRoute(fromValue, toValue) {
  const destination = getPlaceById(toValue);
  if (!destination) {
    throw new Error("Please choose a destination first.");
  }

  const origin = await resolveOrigin(fromValue);
  const route = runDijkstra(origin.nodeId, destination.routeNodeId);

  if (!route) {
    throw new Error("No available campus route was found.");
  }

  const coordinates = origin.live
    ? [origin.anchor, ...route.nodePath.map((nodeId) => [ROUTING_NODES[nodeId].lat, ROUTING_NODES[nodeId].lng])]
    : route.nodePath.map((nodeId) => [ROUTING_NODES[nodeId].lat, ROUTING_NODES[nodeId].lng]);

  const totalDistance = route.distance + origin.leadDistance;
  const locationIdsOnRoute = ROUTING_LOCATIONS
    .filter((place) => route.nodePath.includes(place.routeNodeId))
    .map((place) => place.id);
  const steps = buildRouteSteps(origin, route, destination);
  const blockedCount = Array.from(blockedEdgeIds).length;

  return {
    origin,
    destination,
    distanceText: formatDistance(totalDistance),
    walkTimeText: formatWalkTime(totalDistance),
    coordinates,
    steps,
    locationIds: [...new Set(locationIdsOnRoute.concat([destination.id]))],
    notice: blockedCount ? `${blockedCount} blocked path${blockedCount > 1 ? "s are" : " is"} being avoided.` : "",
    totalDistanceMeters: totalDistance,
    nodePath: route.nodePath,
    edgePath: route.edgePath,
  };
}

function projectPointToSegmentMeters(point, segmentStart, segmentEnd) {
  const metersPerLat = 111320;
  const metersPerLng = 111320 * Math.cos(toRadians((segmentStart.lat + segmentEnd.lat) / 2));

  const ax = segmentStart.lng * metersPerLng;
  const ay = segmentStart.lat * metersPerLat;
  const bx = segmentEnd.lng * metersPerLng;
  const by = segmentEnd.lat * metersPerLat;
  const px = point.lng * metersPerLng;
  const py = point.lat * metersPerLat;

  const abx = bx - ax;
  const aby = by - ay;
  const abSquared = (abx * abx) + (aby * aby);
  const t = abSquared === 0 ? 0 : Math.max(0, Math.min(1, (((px - ax) * abx) + ((py - ay) * aby)) / abSquared));
  const closestX = ax + (abx * t);
  const closestY = ay + (aby * t);
  const dx = px - closestX;
  const dy = py - closestY;

  return {
    distance: Math.sqrt((dx * dx) + (dy * dy)),
    ratio: t,
  };
}

function getRouteProgress(route, latlng) {
  if (!route?.coordinates?.length) {
    return null;
  }

  let nearest = {
    distance: Number.POSITIVE_INFINITY,
    ratio: 0,
    distanceAlong: 0,
  };

  let traveledSoFar = 0;

  for (let index = 0; index < route.coordinates.length - 1; index += 1) {
    const current = { lat: route.coordinates[index][0], lng: route.coordinates[index][1] };
    const next = { lat: route.coordinates[index + 1][0], lng: route.coordinates[index + 1][1] };
    const segmentLength = measureMeters(current, next);
    const projection = projectPointToSegmentMeters(latlng, current, next);

    if (projection.distance < nearest.distance) {
      nearest = {
        distance: projection.distance,
        ratio: projection.ratio,
        distanceAlong: traveledSoFar + (segmentLength * projection.ratio),
      };
    }

    traveledSoFar += segmentLength;
  }

  const destinationPoint = {
    lat: route.destination.lat,
    lng: route.destination.lng,
  };

  let currentStepIndex = route.steps.findIndex((step) => nearest.distanceAlong <= (step.cumulativeEndDistance || 0));
  if (currentStepIndex === -1) {
    currentStepIndex = route.steps.length - 1;
  }

  return {
    offRouteDistance: nearest.distance,
    distanceAlong: nearest.distanceAlong,
    distanceToDestination: measureMeters(latlng, destinationPoint),
    currentStepIndex,
  };
}

window.RoutingAPI = {
  getPlaceById,
  getEdgeMetadataList,
  setEdgeBlocked,
  buildRoute,
  measureMeters,
  getRouteProgress,
  setCachedUserLocation,
  getBearing,
};
