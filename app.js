const storageKey = "walking-log-records";

const form = document.querySelector("#stepForm");
const dateInput = document.querySelector("#dateInput");
const stepsInput = document.querySelector("#stepsInput");
const placeInput = document.querySelector("#placeInput");
const noteInput = document.querySelector("#noteInput");
const useTodayButton = document.querySelector("#useToday");
const exportButton = document.querySelector("#exportData");
const historyList = document.querySelector("#historyList");
const emptyState = document.querySelector("#emptyState");
const template = document.querySelector("#historyItemTemplate");
const routeStatus = document.querySelector("#routeStatus");
const activeRouteMap = document.querySelector("#activeRouteMap");
const routeDistance = document.querySelector("#routeDistance");
const routePoints = document.querySelector("#routePoints");
const startRouteButton = document.querySelector("#startRoute");
const stopRouteButton = document.querySelector("#stopRoute");
const clearRouteButton = document.querySelector("#clearRoute");
const allRoutesStatus = document.querySelector("#allRoutesStatus");
const allRoutesMap = document.querySelector("#allRoutesMap");
const allRoutesDistance = document.querySelector("#allRoutesDistance");
const allRoutesDays = document.querySelector("#allRoutesDays");
const allRoutesPoints = document.querySelector("#allRoutesPoints");
const allRoutesLegend = document.querySelector("#allRoutesLegend");

const todaySteps = document.querySelector("#todaySteps");
const totalSteps = document.querySelector("#totalSteps");
const averageSteps = document.querySelector("#averageSteps");
const loggedDays = document.querySelector("#loggedDays");

let records = loadRecords();
let currentRoute = [];
let routeWatchId = null;
let routeStartedAt = null;
const routeColors = ["#1f7a4d", "#2f80ed", "#d95532", "#7b61ff", "#c78500", "#008f8c", "#b63d73"];

function getTodayValue() {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  return new Date(now.getTime() - offset * 60 * 1000).toISOString().slice(0, 10);
}

function loadRecords() {
  const saved = localStorage.getItem(storageKey);
  if (!saved) return [];

  try {
    return JSON.parse(saved);
  } catch {
    return [];
  }
}

function saveRecords() {
  localStorage.setItem(storageKey, JSON.stringify(records));
}

function formatSteps(value) {
  return Number(value || 0).toLocaleString("ja-JP");
}

function formatDate(value) {
  return new Intl.DateTimeFormat("ja-JP", {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "short",
  }).format(new Date(`${value}T00:00:00`));
}

function formatDistance(meters) {
  return `${(meters / 1000).toFixed(2)} km`;
}

function toRadians(value) {
  return (value * Math.PI) / 180;
}

function getPointDistance(fromPoint, toPoint) {
  const earthRadius = 6371000;
  const lat1 = toRadians(fromPoint.lat);
  const lat2 = toRadians(toPoint.lat);
  const deltaLat = toRadians(toPoint.lat - fromPoint.lat);
  const deltaLng = toRadians(toPoint.lng - fromPoint.lng);
  const a =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLng / 2) ** 2;

  return earthRadius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function getRouteDistance(route) {
  return route.reduce((total, point, index) => {
    if (index === 0) return 0;
    return total + getPointDistance(route[index - 1], point);
  }, 0);
}

function sampleRoute(route, maxPoints = 8) {
  if (route.length <= maxPoints) return route;

  const lastIndex = route.length - 1;
  return Array.from({ length: maxPoints }, (_, index) => {
    const routeIndex = Math.round((index / (maxPoints - 1)) * lastIndex);
    return route[routeIndex];
  });
}

function buildMapUrl(place, route = []) {
  if (route.length >= 2) {
    const start = route[0];
    const end = route[route.length - 1];
    const waypoints = sampleRoute(route.slice(1, -1), 8)
      .map((point) => `${point.lat},${point.lng}`)
      .join("|");
    const params = new URLSearchParams({
      api: "1",
      origin: `${start.lat},${start.lng}`,
      destination: `${end.lat},${end.lng}`,
      travelmode: "walking",
    });

    if (waypoints) params.set("waypoints", waypoints);
    return `https://www.google.com/maps/dir/?${params.toString()}`;
  }

  if (route.length === 1) {
    const point = route[0];
    return `https://www.google.com/maps/search/?api=1&query=${point.lat},${point.lng}`;
  }

  const query = encodeURIComponent(place || "現在地 周辺 ウォーキング");
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}

function createId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function setRouteStatus(text, isRecording = false) {
  routeStatus.textContent = text;
  routeStatus.classList.toggle("is-recording", isRecording);
}

function createSvgElement(tagName, attributes = {}) {
  const element = document.createElementNS("http://www.w3.org/2000/svg", tagName);
  for (const [key, value] of Object.entries(attributes)) {
    element.setAttribute(key, value);
  }
  return element;
}

function drawRouteMap(svg, route, label = "ルート未記録") {
  const width = Number(svg.viewBox.baseVal.width || 320);
  const height = Number(svg.viewBox.baseVal.height || 180);
  const padding = 18;

  svg.textContent = "";

  if (!route.length) {
    const text = createSvgElement("text", {
      x: width / 2,
      y: height / 2,
      "text-anchor": "middle",
      "dominant-baseline": "middle",
    });
    text.textContent = label;
    svg.append(text);
    return;
  }

  const lats = route.map((point) => point.lat);
  const lngs = route.map((point) => point.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const latSpan = maxLat - minLat || 0.0005;
  const lngSpan = maxLng - minLng || 0.0005;
  const project = (point) => {
    const x = padding + ((point.lng - minLng) / lngSpan) * (width - padding * 2);
    const y = height - padding - ((point.lat - minLat) / latSpan) * (height - padding * 2);
    return { x, y };
  };
  const projected = route.map(project);

  if (projected.length > 1) {
    const polyline = createSvgElement("polyline", {
      class: "route-line",
      points: projected.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(" "),
      "stroke-width": "5",
    });
    svg.append(polyline);
  }

  const start = projected[0];
  const end = projected[projected.length - 1];
  svg.append(createSvgElement("circle", { class: "route-point-start", cx: start.x, cy: start.y, r: "6" }));
  svg.append(createSvgElement("circle", { class: "route-point-end", cx: end.x, cy: end.y, r: "6" }));
}

function getSavedRoutes() {
  return records
    .filter((record) => Array.isArray(record.route) && record.route.length > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
}

function drawAllRoutesMap(savedRoutes) {
  const width = Number(allRoutesMap.viewBox.baseVal.width || 640);
  const height = Number(allRoutesMap.viewBox.baseVal.height || 360);
  const padding = 24;
  const routes = savedRoutes.map((record) => record.route);
  const allPoints = routes.flat();

  allRoutesMap.textContent = "";

  if (!allPoints.length) {
    const text = createSvgElement("text", {
      x: width / 2,
      y: height / 2,
      "text-anchor": "middle",
      "dominant-baseline": "middle",
    });
    text.textContent = "保存済みルートがありません";
    allRoutesMap.append(text);
    return;
  }

  const lats = allPoints.map((point) => point.lat);
  const lngs = allPoints.map((point) => point.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const latSpan = maxLat - minLat || 0.0005;
  const lngSpan = maxLng - minLng || 0.0005;
  const project = (point) => {
    const x = padding + ((point.lng - minLng) / lngSpan) * (width - padding * 2);
    const y = height - padding - ((point.lat - minLat) / latSpan) * (height - padding * 2);
    return { x, y };
  };

  savedRoutes.forEach((record, index) => {
    const projected = record.route.map(project);
    const color = routeColors[index % routeColors.length];

    if (projected.length > 1) {
      allRoutesMap.append(
        createSvgElement("polyline", {
          class: "route-line",
          points: projected.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(" "),
          stroke: color,
          style: `stroke: ${color}`,
          "stroke-width": "4",
          opacity: "0.82",
        }),
      );
    }

    const start = projected[0];
    const end = projected[projected.length - 1];
    allRoutesMap.append(createSvgElement("circle", { cx: start.x, cy: start.y, r: "4", fill: color }));
    allRoutesMap.append(createSvgElement("circle", { cx: end.x, cy: end.y, r: "5", fill: "#17201d" }));
  });
}

function updateAllRoutesView() {
  const savedRoutes = getSavedRoutes();
  const totalDistance = savedRoutes.reduce((total, record) => total + getRouteDistance(record.route), 0);
  const totalPoints = savedRoutes.reduce((total, record) => total + record.route.length, 0);

  allRoutesStatus.textContent = savedRoutes.length ? `${formatSteps(savedRoutes.length)}日分` : "ルートなし";
  allRoutesDistance.textContent = formatDistance(totalDistance);
  allRoutesDays.textContent = formatSteps(savedRoutes.length);
  allRoutesPoints.textContent = formatSteps(totalPoints);
  allRoutesLegend.textContent = "";

  drawAllRoutesMap(savedRoutes);

  for (const [index, record] of savedRoutes.entries()) {
    const color = routeColors[index % routeColors.length];
    const item = document.createElement("li");
    const swatch = document.createElement("i");
    const date = document.createElement("strong");
    const distance = document.createElement("span");

    swatch.style.background = color;
    date.textContent = formatDate(record.date);
    distance.textContent = formatDistance(getRouteDistance(record.route));
    item.append(swatch, date, distance);
    allRoutesLegend.append(item);
  }
}

function updateActiveRouteView() {
  routeDistance.textContent = formatDistance(getRouteDistance(currentRoute));
  routePoints.textContent = formatSteps(currentRoute.length);
  drawRouteMap(activeRouteMap, currentRoute);
}

function shouldAddPoint(nextPoint) {
  const previousPoint = currentRoute[currentRoute.length - 1];
  if (!previousPoint) return true;

  const movedMeters = getPointDistance(previousPoint, nextPoint);
  const elapsedMs = new Date(nextPoint.recordedAt) - new Date(previousPoint.recordedAt);
  return movedMeters >= 5 || elapsedMs >= 10000;
}

function addRoutePoint(position) {
  const nextPoint = {
    lat: Number(position.coords.latitude.toFixed(6)),
    lng: Number(position.coords.longitude.toFixed(6)),
    accuracy: Math.round(position.coords.accuracy || 0),
    recordedAt: new Date(position.timestamp || Date.now()).toISOString(),
  };

  if (shouldAddPoint(nextPoint)) {
    currentRoute = [...currentRoute, nextPoint];
    updateActiveRouteView();
  }
}

function stopRouteRecording(message = "停止中") {
  if (routeWatchId !== null) {
    navigator.geolocation.clearWatch(routeWatchId);
  }

  routeWatchId = null;
  startRouteButton.disabled = false;
  stopRouteButton.disabled = true;
  setRouteStatus(message);
}

function render() {
  const sorted = [...records].sort((a, b) => b.date.localeCompare(a.date));
  const today = getTodayValue();
  const todayRecord = records.find((record) => record.date === today);
  const total = records.reduce((sum, record) => sum + Number(record.steps), 0);
  const average = records.length ? Math.round(total / records.length) : 0;

  todaySteps.textContent = formatSteps(todayRecord?.steps || 0);
  totalSteps.textContent = formatSteps(total);
  averageSteps.textContent = formatSteps(average);
  loggedDays.textContent = formatSteps(records.length);

  historyList.textContent = "";
  emptyState.hidden = sorted.length > 0;
  updateAllRoutesView();

  for (const record of sorted) {
    const item = template.content.firstElementChild.cloneNode(true);
    const date = item.querySelector("time");
    const steps = item.querySelector("strong");
    const detail = item.querySelector("p");
    const routePreview = item.querySelector(".route-preview");
    const mapLink = item.querySelector(".map-link");
    const deleteButton = item.querySelector(".delete-button");
    const route = Array.isArray(record.route) ? record.route : [];

    date.dateTime = record.date;
    date.textContent = formatDate(record.date);
    steps.textContent = `${formatSteps(record.steps)} 歩`;
    detail.textContent =
      [
        record.place,
        record.note,
        route.length ? `ルート ${formatDistance(getRouteDistance(route))}` : "",
      ]
        .filter(Boolean)
        .join(" / ") || "場所やメモは未入力";
    routePreview.hidden = route.length === 0;
    drawRouteMap(routePreview, route, "");
    mapLink.href = buildMapUrl(record.place, route);
    mapLink.hidden = !record.place && route.length === 0;
    deleteButton.addEventListener("click", () => {
      records = records.filter((itemRecord) => itemRecord.id !== record.id);
      saveRecords();
      render();
    });

    historyList.append(item);
  }
}

function resetForm(date = getTodayValue()) {
  dateInput.value = date;
  stepsInput.value = "";
  placeInput.value = "";
  noteInput.value = "";
  stepsInput.focus();
}

form.addEventListener("submit", (event) => {
  event.preventDefault();

  const date = dateInput.value;
  const steps = Number(stepsInput.value);
  const existing = records.find((record) => record.date === date);
  const nextRecord = {
    id: existing?.id || createId(),
    date,
    steps,
    place: placeInput.value.trim(),
    note: noteInput.value.trim(),
    route: currentRoute.length ? currentRoute : existing?.route || [],
    routeStartedAt: currentRoute.length ? routeStartedAt : existing?.routeStartedAt || "",
    updatedAt: new Date().toISOString(),
  };

  records = existing
    ? records.map((record) => (record.date === date ? nextRecord : record))
    : [...records, nextRecord];

  saveRecords();
  render();
  currentRoute = [];
  routeStartedAt = null;
  updateActiveRouteView();
  setRouteStatus("保存済み");
  resetForm(date);
});

useTodayButton.addEventListener("click", () => {
  dateInput.value = getTodayValue();
});

exportButton.addEventListener("click", () => {
  const header = ["date", "steps", "place", "note", "route_points", "route_distance_km", "route_json"];
  const rows = records
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((record) => {
      const route = Array.isArray(record.route) ? record.route : [];
      return [
        record.date,
        record.steps,
        record.place,
        record.note,
        route.length,
        (getRouteDistance(route) / 1000).toFixed(3),
        JSON.stringify(route),
      ];
    });
  const csv = [header, ...rows]
    .map((row) => row.map((cell) => `"${String(cell ?? "").replaceAll('"', '""')}"`).join(","))
    .join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = "walking-log.csv";
  link.click();
  URL.revokeObjectURL(url);
});

startRouteButton.addEventListener("click", () => {
  if (!navigator.geolocation) {
    setRouteStatus("位置情報に非対応");
    return;
  }

  currentRoute = [];
  routeStartedAt = new Date().toISOString();
  updateActiveRouteView();
  startRouteButton.disabled = true;
  stopRouteButton.disabled = false;
  setRouteStatus("記録中", true);

  routeWatchId = navigator.geolocation.watchPosition(
    addRoutePoint,
    () => {
      stopRouteRecording("位置情報を取得できません");
    },
    {
      enableHighAccuracy: true,
      maximumAge: 5000,
      timeout: 15000,
    },
  );
});

stopRouteButton.addEventListener("click", () => {
  stopRouteRecording(currentRoute.length ? "保存待ち" : "停止中");
});

clearRouteButton.addEventListener("click", () => {
  stopRouteRecording("クリア済み");
  currentRoute = [];
  routeStartedAt = null;
  updateActiveRouteView();
});

resetForm();
updateActiveRouteView();
render();
