/* =====================================================
   Mini Environmental Monitoring Web GIS
   Library : OpenLayers
   API     : Open-Meteo (current weather)
   ===================================================== */

// ---------- 1. THREE LOCATIONS (edit these to your own hometown/district) ----------
const LOCATIONS = [
  { name: "Faisal Mosque",  area: "Islamabad", lat: 33.7295, lon: 73.0372 },
  { name: "Daman-e-Koh",    area: "Islamabad", lat: 33.7435, lon: 73.0540 },
  { name: "Rawal Lake",     area: "Islamabad", lat: 33.6987, lon: 73.1290 }
];

// ---------- 2. OPEN-METEO API REQUEST URL ----------
// One request returns all three locations (comma-separated coordinates).
const API_URL =
  "https://api.open-meteo.com/v1/forecast" +
  "?latitude="  + LOCATIONS.map(l => l.lat).join(",") +
  "&longitude=" + LOCATIONS.map(l => l.lon).join(",") +
  "&current=temperature_2m,relative_humidity_2m,wind_speed_10m" +
  "&wind_speed_unit=kmh&timezone=auto";

console.log("API request URL:", API_URL);

// ---------- 3. TEMPERATURE -> COLOUR ----------
function tempColor(t) {
  if (t < 15) return "#2b7bff";   // cold  - blue
  if (t < 25) return "#22b573";   // mild  - green
  if (t <= 32) return "#ff9f1c";  // warm  - orange
  return "#e63946";               // hot   - red
}
function tempLabel(t) {
  if (t < 15) return "Cold";
  if (t < 25) return "Mild";
  if (t <= 32) return "Warm";
  return "Hot";
}

// ---------- 4. MAP SETUP ----------
const vectorSource = new ol.source.Vector();

const searchSource = new ol.source.Vector();   // marker of the searched place

// Base layers: Street (OSM), Terrain (OpenTopoMap contours/hillshade), Satellite (Esri)
const baseLayers = {
  street: new ol.layer.Tile({
    source: new ol.source.OSM(), visible: true
  }),
  terrain: new ol.layer.Tile({
    visible: false,
    source: new ol.source.XYZ({
      url: "https://{a-c}.tile.opentopomap.org/{z}/{x}/{y}.png",
      maxZoom: 17,
      attributions: "Map data © OpenStreetMap contributors, SRTM | Style © OpenTopoMap (CC-BY-SA)"
    })
  }),
  satellite: new ol.layer.Tile({
    visible: false,
    source: new ol.source.XYZ({
      url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      maxZoom: 18,
      attributions: "Imagery © Esri, Maxar, Earthstar Geographics"
    })
  })
};

const map = new ol.Map({
  target: "map",
  layers: [
    baseLayers.street,
    baseLayers.terrain,
    baseLayers.satellite,
    new ol.layer.Vector({ source: searchSource, zIndex: 9 }),
    new ol.layer.Vector({ source: vectorSource, zIndex: 10 })
  ],
  view: new ol.View({
    center: ol.proj.fromLonLat([73.07, 33.72]),
    zoom: 11
  })
});

// Popup overlay
const popupEl = document.getElementById("popup");
const popupContent = document.getElementById("popup-content");
const overlay = new ol.Overlay({
  element: popupEl,
  positioning: "bottom-center",
  offset: [0, -18],
  autoPan: { animation: { duration: 250 } }
});
overlay.setPositioning("bottom-center");
popupEl.style.left = "-140px";
map.addOverlay(overlay);

document.getElementById("popup-closer").onclick = () => overlay.setPosition(undefined);

// ---------- 5. MARKER STYLE (colour by temperature) ----------
function markerStyle(temp) {
  const color = tempColor(temp);
  return [
    new ol.style.Style({
      image: new ol.style.Circle({
        radius: 17,
        fill: new ol.style.Fill({ color: color + "55" }),   // soft halo
      })
    }),
    new ol.style.Style({
      image: new ol.style.Circle({
        radius: 11,
        fill: new ol.style.Fill({ color }),
        stroke: new ol.style.Stroke({ color: "#ffffff", width: 3 })
      }),
      text: new ol.style.Text({
        text: Math.round(temp) + "°",
        font: "bold 11px Segoe UI, Arial",
        fill: new ol.style.Fill({ color: "#ffffff" }),
        offsetY: 1
      })
    })
  ];
}

// ---------- 6. POPUP HTML ----------
function popupHTML(loc, w) {
  const c = tempColor(w.temperature);
  return `
    <div class="pop-head" style="--c:${c}">
      <h3>${loc.name}</h3>
      <small>${loc.area} &middot; ${tempLabel(w.temperature)}</small>
    </div>
    <div class="pop-body">
      <div class="metric"><span>🌡️ Temperature</span><b style="color:${c}">${w.temperature} °C</b></div>
      <div class="metric"><span>💧 Relative Humidity</span><b>${w.humidity} %</b></div>
      <div class="metric"><span>💨 Wind Speed</span><b>${w.wind} km/h</b></div>
    </div>
    <div class="pop-foot">Observed: ${w.time.replace("T", " ")} &middot; ${loc.lat.toFixed(4)}, ${loc.lon.toFixed(4)}</div>`;
}

function showPopup(feature) {
  const loc = feature.get("loc");
  const w = feature.get("weather");
  popupContent.innerHTML = popupHTML(loc, w);
  popupEl.style.setProperty("--c", tempColor(w.temperature));
  overlay.setPosition(feature.getGeometry().getCoordinates());
}

// ---------- 7. SIDEBAR CARDS ----------
function renderCards(items) {
  const box = document.getElementById("cards");
  box.innerHTML = "";
  items.forEach(({ loc, weather, feature }) => {
    const c = tempColor(weather.temperature);
    const d = document.createElement("div");
    d.className = "card";
    d.style.setProperty("--c", c);
    d.innerHTML = `
      <div class="name">${loc.name}</div>
      <div class="sub">${loc.area} · ${tempLabel(weather.temperature)}</div>
      <div class="row">
        <span class="temp">${weather.temperature}°C</span>
        <span>💧 ${weather.humidity}%</span>
        <span>💨 ${weather.wind} km/h</span>
      </div>`;
    d.onclick = () => {
      map.getView().animate({ center: feature.getGeometry().getCoordinates(), zoom: 13, duration: 600 });
      showPopup(feature);
    };
    box.appendChild(d);
  });
}

// ---------- 8. LOAD WEATHER ----------
function showError(msg) {
  const e = document.getElementById("error");
  e.textContent = msg;
  e.classList.remove("hidden");
}

async function loadWeather() {
  document.getElementById("error").classList.add("hidden");
  document.getElementById("cards").innerHTML = '<div class="loading">Loading weather data…</div>';
  try {
    const res = await fetch(API_URL);
    if (!res.ok) throw new Error("HTTP " + res.status);
    let data = await res.json();
    if (!Array.isArray(data)) data = [data];            // single-location safety

    vectorSource.clear();
    overlay.setPosition(undefined);

    const items = data.map((d, i) => {
      const loc = LOCATIONS[i];
      const weather = {
        temperature: d.current.temperature_2m,
        humidity: d.current.relative_humidity_2m,
        wind: d.current.wind_speed_10m,
        time: d.current.time
      };
      const feature = new ol.Feature({
        geometry: new ol.geom.Point(ol.proj.fromLonLat([loc.lon, loc.lat])),
        loc, weather
      });
      feature.setStyle(markerStyle(weather.temperature));
      vectorSource.addFeature(feature);
      return { loc, weather, feature };
    });

    renderCards(items);
    map.getView().fit(vectorSource.getExtent(), { padding: [90, 90, 90, 90], maxZoom: 13, duration: 500 });
    document.getElementById("updated").textContent =
      "Last updated: " + new Date().toLocaleString();
  } catch (err) {
    console.error(err);
    document.getElementById("cards").innerHTML = '<div class="loading">Could not load data.</div>';
    showError("Failed to fetch weather data (" + err.message + "). Check your internet connection.");
  }
}

// ---------- 9. BASE-MAP SWITCHER (Street / Terrain / Satellite) ----------
document.querySelectorAll("#layerSwitch button").forEach(btn => {
  btn.onclick = () => {
    Object.entries(baseLayers).forEach(([k, l]) => l.setVisible(k === btn.dataset.layer));
    document.querySelectorAll("#layerSwitch button").forEach(b => b.classList.toggle("active", b === btn));
  };
});

// ---------- 10. SEARCH BAR (Open-Meteo Geocoding API) ----------
const GEOCODE_URL = "https://geocoding-api.open-meteo.com/v1/search";
const input = document.getElementById("searchInput");
const resultsEl = document.getElementById("searchResults");
const clearBtn = document.getElementById("searchClear");
let searchTimer = null;
let lastResults = [];

function searchMarkerStyle(temp) {
  const color = tempColor(temp);
  return [
    new ol.style.Style({
      image: new ol.style.Circle({
        radius: 19,
        stroke: new ol.style.Stroke({ color: "#8b5cf6", width: 3, lineDash: [5, 4] })
      })
    }),
    new ol.style.Style({
      image: new ol.style.Circle({
        radius: 11,
        fill: new ol.style.Fill({ color }),
        stroke: new ol.style.Stroke({ color: "#ffffff", width: 3 })
      }),
      text: new ol.style.Text({
        text: Math.round(temp) + "°",
        font: "bold 11px Segoe UI, Arial",
        fill: new ol.style.Fill({ color: "#ffffff" }),
        offsetY: 1
      })
    })
  ];
}

function hideResults() { resultsEl.classList.add("hidden"); resultsEl.innerHTML = ""; }

function renderResults(list) {
  resultsEl.innerHTML = "";
  if (!list.length) {
    resultsEl.innerHTML = '<li class="none">No places found</li>';
  } else {
    list.forEach(p => {
      const li = document.createElement("li");
      const sub = [p.admin1, p.country].filter(Boolean).join(", ");
      li.innerHTML = `<b>${p.name}</b><small>${sub} · ${p.latitude.toFixed(3)}, ${p.longitude.toFixed(3)}</small>`;
      li.onclick = () => selectPlace(p);
      resultsEl.appendChild(li);
    });
  }
  resultsEl.classList.remove("hidden");
}

async function runSearch(q) {
  try {
    const res = await fetch(`${GEOCODE_URL}?name=${encodeURIComponent(q)}&count=6&language=en&format=json`);
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    lastResults = data.results || [];
    renderResults(lastResults);
  } catch (err) {
    console.error(err);
    showError("Search failed (" + err.message + ").");
  }
}

async function selectPlace(p) {
  hideResults();
  input.value = p.name;
  clearBtn.classList.remove("hidden");
  try {
    const url = "https://api.open-meteo.com/v1/forecast" +
      `?latitude=${p.latitude}&longitude=${p.longitude}` +
      "&current=temperature_2m,relative_humidity_2m,wind_speed_10m&wind_speed_unit=kmh&timezone=auto";
    console.log("Search weather URL:", url);
    const res = await fetch(url);
    if (!res.ok) throw new Error("HTTP " + res.status);
    const d = await res.json();
    const weather = {
      temperature: d.current.temperature_2m,
      humidity: d.current.relative_humidity_2m,
      wind: d.current.wind_speed_10m,
      time: d.current.time
    };
    const loc = { name: p.name, area: [p.admin1, p.country].filter(Boolean).join(", "), lat: p.latitude, lon: p.longitude };
    const feature = new ol.Feature({
      geometry: new ol.geom.Point(ol.proj.fromLonLat([p.longitude, p.latitude])),
      loc, weather
    });
    feature.setStyle(searchMarkerStyle(weather.temperature));
    searchSource.clear();
    searchSource.addFeature(feature);
    map.getView().animate({ center: feature.getGeometry().getCoordinates(), zoom: 12, duration: 800 });
    setTimeout(() => showPopup(feature), 850);
  } catch (err) {
    console.error(err);
    showError("Could not load weather for that place (" + err.message + ").");
  }
}

input.addEventListener("input", () => {
  const q = input.value.trim();
  clearBtn.classList.toggle("hidden", !q);
  clearTimeout(searchTimer);
  if (q.length < 2) { hideResults(); return; }
  searchTimer = setTimeout(() => runSearch(q), 350);
});
input.addEventListener("keydown", e => {
  if (e.key === "Enter") {
    e.preventDefault();
    if (lastResults.length && !resultsEl.classList.contains("hidden")) selectPlace(lastResults[0]);
    else if (input.value.trim().length >= 2) runSearch(input.value.trim());
  }
  if (e.key === "Escape") hideResults();
});
clearBtn.onclick = () => {
  input.value = ""; clearBtn.classList.add("hidden"); hideResults();
  searchSource.clear(); overlay.setPosition(undefined);
};
document.addEventListener("click", e => { if (!e.target.closest(".search")) hideResults(); });

// ---------- 11. INTERACTION ----------
map.on("singleclick", evt => {
  const f = map.forEachFeatureAtPixel(evt.pixel, ft => ft);
  if (f) showPopup(f); else overlay.setPosition(undefined);
});
map.on("pointermove", evt => {
  map.getTargetElement().style.cursor = map.hasFeatureAtPixel(evt.pixel) ? "pointer" : "";
});

document.getElementById("refreshBtn").onclick = loadWeather;

loadWeather();
