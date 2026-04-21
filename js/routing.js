const ROUTING_CONFIG = window.APP_DATA.APP_CONFIG;
const ROUTING_LOCATIONS = window.APP_DATA.LOCATIONS;
const ROUTING_NODES = window.APP_DATA.ROUTE_NODES;
const ROUTING_EDGES = window.APP_DATA.ROUTE_EDGES;

let cachedUserLocation = null;

function setCachedUserLocation(latlng) {
  cachedUserLocation = {
    lat: latlng.lat,
    lng: latlng.lng,
  };
}

function toRadians(value) {
  return (value * Math.PI) / 180;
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

function getPlaceById(placeId) {
  return ROUTING_LOCATIONS.find((place) => place.id === Number(placeId));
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

    graph[edge.from].push({ ...edge, distance, from: edge.from, to: edge.to });
    graph[edge.to].push({ ...edge, distance, from: edge.to, to: edge.from });
  });

  return graph;
}

const ROUTE_GRAPH = buildGraph();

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
  const distances = {};
  const previous = {};
  const visited = new Set();
  const queue = [{ nodeId: startNodeId, distance: 0 }];

  Object.keys(ROUTING_NODES).forEach((nodeId) => {
    distances[nodeId] = Number.POSITIVE_INFINITY;
  });

  distances[startNodeId] = 0;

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

    for (const edge of ROUTE_GRAPH[current.nodeId]) {
      if (edge.blocked) {
        continue;
      }

      const candidateDistance = distances[current.nodeId] + edge.distance;
      if (candidateDistance < distances[edge.to]) {
        distances[edge.to] = candidateDistance;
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
    distance: distances[endNodeId],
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

  const steps = [];
  let stepCounter = 1;
  let cumulativeDistance = origin.leadDistance;

  if (origin.live) {
    steps.push({
      id: "live-start",
      title: "Join the campus path",
      detail: `Walk to ${ROUTING_NODES[route.nodePath[0]].name} to join the main campus path.`,
      cumulativeEndDistance: cumulativeDistance,
    });
  }

  route.edgePath.forEach((edge) => {
    cumulativeDistance += edge.distance;
    steps.push({
      id: `${edge.from}-${edge.to}`,
      title: `Step ${stepCounter}`,
      detail: edge.instruction,
      meta: `${formatDistance(edge.distance)} from here`,
      fromNodeId: edge.from,
      toNodeId: edge.to,
      edgeDistance: edge.distance,
      cumulativeEndDistance: cumulativeDistance,
    });
    stepCounter += 1;
  });

  steps.push({
    id: "arrive",
    title: "Arrive",
    detail: `You will reach ${destination.name}.`,
    cumulativeEndDistance: totalDistance,
  });

  return {
    origin,
    destination,
    distanceText: formatDistance(totalDistance),
    walkTimeText: formatWalkTime(totalDistance),
    coordinates,
    steps,
    locationIds: [...new Set(locationIdsOnRoute.concat([destination.id]))],
    notice: "",
    totalDistanceMeters: totalDistance,
    nodePath: route.nodePath,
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
    segmentIndex: 0,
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
        segmentIndex: index,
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

  return {
    offRouteDistance: nearest.distance,
    distanceAlong: nearest.distanceAlong,
    distanceToDestination: measureMeters(latlng, destinationPoint),
    currentStepIndex: route.steps.findIndex((step) => nearest.distanceAlong <= (step.cumulativeEndDistance || 0)),
  };
}

window.RoutingAPI = {
  getPlaceById,
  buildRoute,
  measureMeters,
  getRouteProgress,
  setCachedUserLocation,
};
