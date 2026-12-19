<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { Crosshair, MapPin, Search } from "lucide-vue-next";
import { partnerApi, type PlaceCandidate } from "../api";

const props = defineProps<{
  lat?: number | null;
  lng?: number | null;
  selectedLabel?: string;
}>();

const emit = defineEmits<{
  (e: "pick", payload: { lat: number; lng: number; address?: string; candidate?: PlaceCandidate }): void;
}>();

const mapEl = ref<HTMLElement | null>(null);
const query = ref("");
const searching = ref(false);
const locating = ref(false);
const results = ref<PlaceCandidate[]>([]);
const gpsError = ref<string | null>(null);

let map: maplibregl.Map | null = null;
let marker: maplibregl.Marker | null = null;
let searchTimer: ReturnType<typeof setTimeout> | null = null;

function updateMarker(lat: number, lng: number, fly = true) {
  if (!map) return;
  if (!marker) {
    marker = new maplibregl.Marker({ color: "#ff5a1f", draggable: true })
      .setLngLat([lng, lat])
      .addTo(map);
    marker.on("dragend", async () => {
      const pos = marker?.getLngLat();
      if (!pos) return;
      const rev = await partnerApi.reversePlace(pos.lat, pos.lng).catch(() => ({ item: null }));
      emit("pick", {
        lat: Number(pos.lat.toFixed(6)),
        lng: Number(pos.lng.toFixed(6)),
        address: rev.item?.place_label,
        candidate: rev.item ?? undefined,
      });
    });
  } else {
    marker.setLngLat([lng, lat]);
  }
  if (fly) {
    map.flyTo({ center: [lng, lat], zoom: 16, speed: 1.5 });
  }
}

function triggerSearch() {
  if (searchTimer) clearTimeout(searchTimer);
  const q = query.value.trim();
  if (q.length < 2) {
    results.value = [];
    return;
  }
  searchTimer = setTimeout(async () => {
    searching.value = true;
    try {
      const res = await partnerApi.searchPlaces(
        q,
        props.lat && props.lng ? { lat: props.lat, lng: props.lng } : undefined
      );
      results.value = res.items;
    } catch {
      results.value = [];
    } finally {
      searching.value = false;
    }
  }, 260);
}

function selectPlace(item: PlaceCandidate) {
  results.value = [];
  query.value = item.place_label;
  updateMarker(item.lat, item.lng, true);
  emit("pick", {
    lat: item.lat,
    lng: item.lng,
    address: item.place_label,
    candidate: item,
  });
}

function useFirstTapGps() {
  gpsError.value = null;
  if (!navigator.geolocation) {
    gpsError.value = "Browser GPS is unavailable here. Search your college or village above.";
    return;
  }
  locating.value = true;
  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const lat = Number(pos.coords.latitude.toFixed(6));
      const lng = Number(pos.coords.longitude.toFixed(6));
      updateMarker(lat, lng, true);
      try {
        const rev = await partnerApi.reversePlace(lat, lng);
        emit("pick", {
          lat,
          lng,
          address: rev.item?.place_label,
          candidate: rev.item ?? undefined,
        });
      } catch {
        emit("pick", { lat, lng });
      } finally {
        locating.value = false;
      }
    },
    (err) => {
      locating.value = false;
      gpsError.value = err.message || "Allow location access to detect your exact coordinates on first tap.";
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
  );
}

onMounted(() => {
  if (!mapEl.value) return;
  const startLat = props.lat ?? 28.545;
  const startLng = props.lng ?? 77.1926;

  map = new maplibregl.Map({
    container: mapEl.value,
    style: "https://tiles.openfreemap.org/styles/liberty",
    center: [startLng, startLat],
    zoom: 15,
    pitch: 32,
  });

  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");

  map.on("load", () => {
    if (props.lat && props.lng) {
      updateMarker(props.lat, props.lng, false);
    }
  });

  map.on("click", async (e) => {
    const lat = Number(e.lngLat.lat.toFixed(6));
    const lng = Number(e.lngLat.lng.toFixed(6));
    updateMarker(lat, lng, false);
    try {
      const rev = await partnerApi.reversePlace(lat, lng);
      emit("pick", {
        lat,
        lng,
        address: rev.item?.place_label,
        candidate: rev.item ?? undefined,
      });
    } catch {
      emit("pick", { lat, lng });
    }
  });
});

watch(
  () => [props.lat, props.lng],
  ([newLat, newLng]) => {
    if (typeof newLat === "number" && typeof newLng === "number") {
      updateMarker(newLat, newLng, true);
    }
  }
);

onBeforeUnmount(() => {
  if (searchTimer) clearTimeout(searchTimer);
  map?.remove();
  map = null;
});
</script>

<template>
  <div style="display: grid; gap: 10px">
    <div style="display: flex; flex-wrap: wrap; gap: 8px; align-items: center">
      <div style="position: relative; flex: 1; min-width: 240px">
        <Search :size="15" style="position: absolute; left: 12px; top: 13px; color: #64748b" />
        <input
          v-model="query"
          @input="triggerSearch"
          type="text"
          class="input"
          style="padding-left: 36px"
          placeholder="Search ANY college, university, or local village / town..."
        />
      </div>
      <button type="button" class="btn btn-dark" :disabled="locating" @click="useFirstTapGps">
        <Crosshair :size="15" /> {{ locating ? "Locking GPS..." : "1-Tap GPS Location" }}
      </button>
    </div>

    <div v-if="searching" style="font-size: 12px; color: #64748b; font-weight: 700">
      Searching villages &amp; colleges...
    </div>

    <div
      v-if="results.length > 0"
      style="border: 1px solid #e2e8f0; border-radius: 14px; background: #ffffff; max-height: 220px; overflow-y: auto"
    >
      <button
        v-for="item in results"
        :key="`${item.osm_place_id ?? item.college_id ?? item.name}-${item.lat}`"
        type="button"
        @click="selectPlace(item)"
        style="width: 100%; text-align: left; border: none; background: transparent; padding: 10px 12px; border-bottom: 1px solid #f1f5f9; cursor: pointer; display: flex; justify-content: space-between; gap: 8px; align-items: center"
      >
        <div>
          <div style="font-size: 13px; font-weight: 800; color: #160b3b">{{ item.name }}</div>
          <div style="font-size: 11.5px; color: #64748b">{{ item.place_label }}</div>
        </div>
        <span class="pill" style="background: #f1f5f9; color: #334155; font-size: 10px">
          {{ item.source === "bell2bite_college" ? "Synced Campus" : "Map Place" }}
        </span>
      </button>
    </div>

    <div v-if="gpsError" style="font-size: 12px; color: #b91c1c; font-weight: 700">{{ gpsError }}</div>

    <div style="position: relative; border-radius: 20px; overflow: hidden; border: 1px solid #e2e8f0">
      <div ref="mapEl" style="width: 100%; height: 290px" />
      <div
        style="position: absolute; bottom: 10px; left: 10px; background: rgba(22, 11, 59, 0.88); color: #b6f542; padding: 6px 12px; border-radius: 999px; font-size: 11px; font-weight: 800; display: inline-flex; align-items: center; gap: 6px; pointer-events: none"
      >
        <MapPin :size="13" />
        {{
          props.lat && props.lng
            ? `Pin: ${props.lat.toFixed(5)}, ${props.lng.toFixed(5)} (drag or click to refine)`
            : "Click map or tap GPS to pin exact location"
        }}
      </div>
    </div>
  </div>
</template>
