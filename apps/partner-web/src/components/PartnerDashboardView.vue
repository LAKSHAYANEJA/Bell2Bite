<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from "vue";
import {
  AlertTriangle,
  Bell,
  Building2,
  CheckCircle2,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  MapPin,
  Plus,
  Shield,
  Store,
  Trash2,
  Users,
  UtensilsCrossed,
  X,
} from "lucide-vue-next";
import {
  getPartnerToken,
  partnerApi,
  resolveApiBase,
  type CampusOrder,
  type CampusSpot,
  type NotificationItem,
  type PlaceCandidate,
  type TableReservationItem,
  type VendorDashboard,
  type VendorVenue,
} from "../api";
import PartnerMapPicker from "./PartnerMapPicker.vue";

const emit = defineEmits<{ (e: "logout"): void }>();

type Tab = "overview" | "orders" | "reservations" | "menu" | "store" | "spots" | "notifications" | "rights";
const activeTab = ref<Tab>("overview");
const loading = ref(true);
const saving = ref(false);
const notice = ref<string | null>(null);
const errorMsg = ref<string | null>(null);
const dash = ref<VendorDashboard | null>(null);
const notifs = ref<NotificationItem[]>([]);
const unreadCount = ref(0);
const collegeSpots = ref<CampusSpot[]>([]);

// Real-time popups
const liveOrderPopup = ref<CampusOrder | null>(null);
const softRejectModal = reactive<{
  open: boolean;
  table: TableReservationItem | null;
  reason: string;
}>({ open: false, table: null, reason: "" });

const QUICK_DECLINE_REASONS = [
  "Full capacity during this class break",
  "Group size exceeds available seating corner",
  "Private campus booking or closed during this slot",
  "Kitchen rush — recommend scheduling 20 mins later",
];

const storeForm = reactive({
  name: "",
  venue_type: "canteen" as VendorVenue["venue_type"],
  campus_zone_id: "central_canteen",
  college_id: null as string | null,
  college_name: "",
  campus_spot_id: "" as string,
  campus_spot_name: "",
  exact_landmark: "",
  shop_status: "open" as "open" | "temporarily_closed" | "permanently_closed",
  closure_reason: "",
  address_line: "",
  map_lat: 28.545 as number | null,
  map_lng: 77.1926 as number | null,
  opening_time: "08:00",
  closing_time: "22:00",
  avg_prep_minutes: 10,
  is_open_now: true,
  busy_mode: "normal" as VendorVenue["busy_mode"],
  veg_friendly: true,
  contact_phone: "",
  banner_tagline: "",
  description: "",
});

const spotForm = reactive({
  name: "",
  category: "landmark" as CampusSpot["category"],
  map_lat: 28.545 as number | null,
  map_lng: 77.1926 as number | null,
  description: "",
});

const newDish = reactive({
  name: "",
  category: "Quick Bites",
  cuisine: "south_indian",
  price_inr: 90,
  prep_minutes: 8,
  stock_quantity: 40 as number | null,
  is_veg: true,
  is_available: true,
  discount_percent: 0,
  description: "",
});

const newStaff = reactive({
  staff_name: "",
  staff_email: "",
  staff_role: "manager" as "owner" | "manager" | "cashier" | "viewer",
  can_manage_menu: true,
  can_manage_orders: true,
  can_toggle_store: true,
  can_view_insights: true,
});

const pendingReservationsCount = computed(
  () => (dash.value?.reservations ?? []).filter((r) => r.partner_ack_status === "pending").length
);

let eventSource: EventSource | null = null;
let fallbackPollTimer: ReturnType<typeof setInterval> | null = null;

function formatDateTime(iso: string) {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function hydrateForm(d: VendorDashboard) {
  collegeSpots.value = d.college_spots ?? [];
  unreadCount.value = d.unread_notifications_count ?? unreadCount.value;
  if (!d.venue) {
    if (d.managed_college) {
      storeForm.college_id = d.managed_college.id;
      storeForm.college_name = d.managed_college.name;
      storeForm.map_lat = d.managed_college.lat;
      storeForm.map_lng = d.managed_college.lng;
      spotForm.map_lat = d.managed_college.lat;
      spotForm.map_lng = d.managed_college.lng;
      activeTab.value = "spots";
    } else {
      activeTab.value = "store";
    }
    return;
  }
  storeForm.name = d.venue.name;
  storeForm.venue_type = d.venue.venue_type;
  storeForm.campus_zone_id = d.venue.campus_zone_id;
  storeForm.college_id = d.venue.college_id ?? null;
  storeForm.college_name = d.venue.college_name ?? "";
  storeForm.campus_spot_id = d.venue.campus_spot_id ?? "";
  storeForm.campus_spot_name = d.venue.campus_spot_name ?? "";
  storeForm.exact_landmark = d.venue.exact_landmark ?? "";
  storeForm.shop_status = d.venue.shop_status ?? (d.venue.is_open_now ? "open" : "temporarily_closed");
  storeForm.closure_reason = d.venue.closure_reason ?? "";
  storeForm.address_line = d.venue.address_line;
  storeForm.map_lat = d.venue.map_lat ?? 28.545;
  storeForm.map_lng = d.venue.map_lng ?? 77.1926;
  storeForm.opening_time = d.venue.opening_time;
  storeForm.closing_time = d.venue.closing_time;
  storeForm.avg_prep_minutes = d.venue.avg_prep_minutes;
  storeForm.is_open_now = d.venue.is_open_now;
  storeForm.busy_mode = d.venue.busy_mode;
  storeForm.veg_friendly = d.venue.veg_friendly;
  storeForm.contact_phone = d.venue.contact_phone ?? "";
  storeForm.banner_tagline = d.venue.banner_tagline ?? "";
  storeForm.description = d.venue.description ?? "";

  if (d.managed_college) {
    spotForm.map_lat = d.managed_college.lat;
    spotForm.map_lng = d.managed_college.lng;
  } else if (d.venue.map_lat && d.venue.map_lng) {
    spotForm.map_lat = d.venue.map_lat;
    spotForm.map_lng = d.venue.map_lng;
  }
}

async function loadNotifications() {
  try {
    const nRes = await partnerApi.notifications();
    notifs.value = nRes.items;
    unreadCount.value = nRes.unread_count;
  } catch {
    // non-fatal
  }
}

async function loadDashboard(silent = false) {
  if (!silent) loading.value = true;
  errorMsg.value = null;
  try {
    const res = await partnerApi.dashboard();
    dash.value = res;
    if (!silent) hydrateForm(res);
    else {
      collegeSpots.value = res.college_spots ?? collegeSpots.value;
      unreadCount.value = res.unread_notifications_count ?? unreadCount.value;
    }
    void loadNotifications();
  } catch (err) {
    if (!silent) {
      errorMsg.value = err instanceof Error ? err.message : "Could not load store dashboard.";
    }
  } finally {
    loading.value = false;
  }
}

async function connectSse() {
  const token = getPartnerToken();
  if (!token) return;
  const baseUrl = await resolveApiBase();
  eventSource?.close();
  eventSource = new EventSource(`${baseUrl}/v1/events/stream?token=${encodeURIComponent(token)}`);

  eventSource.addEventListener("order_popup", (ev) => {
    try {
      const notif = JSON.parse((ev as MessageEvent).data) as NotificationItem & {
        payload?: { order?: CampusOrder };
      };
      if (notif?.payload?.order) {
        liveOrderPopup.value = notif.payload.order;
      }
      unreadCount.value += 1;
      void loadDashboard(true);
    } catch {
      void loadDashboard(true);
    }
  });

  eventSource.addEventListener("notification", () => {
    unreadCount.value += 1;
    void loadDashboard(true);
  });

  eventSource.addEventListener("afterclass_sync", () => void loadDashboard(true));
  eventSource.addEventListener("campus_sync", () => void loadDashboard(true));
}

onMounted(async () => {
  await loadDashboard();
  void connectSse();
  fallbackPollTimer = setInterval(() => {
    void loadDashboard(true);
  }, 12000);
});

onBeforeUnmount(() => {
  eventSource?.close();
  if (fallbackPollTimer) clearInterval(fallbackPollTimer);
});

async function onStoreMapPick(payload: {
  lat: number;
  lng: number;
  address?: string;
  candidate?: PlaceCandidate;
}) {
  storeForm.map_lat = payload.lat;
  storeForm.map_lng = payload.lng;
  if (payload.address && !storeForm.address_line) {
    storeForm.address_line = payload.address.slice(0, 175);
  } else if (payload.address) {
    storeForm.address_line = payload.address.slice(0, 175);
  }
  if (payload.candidate) {
    try {
      const resolved = await partnerApi.resolveCollege({
        name: payload.candidate.name,
        place_label: payload.candidate.place_label,
        osm_place_id: payload.candidate.osm_place_id ?? null,
        city_or_village: payload.candidate.city_or_village ?? null,
        district: payload.candidate.district ?? null,
        state: payload.candidate.state ?? null,
        pincode: payload.candidate.pincode ?? null,
        country: payload.candidate.country ?? "India",
        lat: payload.candidate.lat,
        lng: payload.candidate.lng,
      });
      storeForm.college_id = resolved.id;
      storeForm.college_name = resolved.name;
      collegeSpots.value = resolved.spots ?? [];
      notice.value = `Pinned college/location: ${resolved.name}. All nearby students will auto-sync to your store!`;
    } catch {
      // non-fatal
    }
  }
}

async function onAdminCollegePick(payload: {
  lat: number;
  lng: number;
  candidate?: PlaceCandidate;
}) {
  spotForm.map_lat = payload.lat;
  spotForm.map_lng = payload.lng;
  if (!payload.candidate) return;
  try {
    const resolved = await partnerApi.resolveCollege({
      name: payload.candidate.name,
      place_label: payload.candidate.place_label,
      osm_place_id: payload.candidate.osm_place_id ?? null,
      city_or_village: payload.candidate.city_or_village ?? null,
      district: payload.candidate.district ?? null,
      state: payload.candidate.state ?? null,
      pincode: payload.candidate.pincode ?? null,
      country: payload.candidate.country ?? "India",
      lat: payload.candidate.lat,
      lng: payload.candidate.lng,
      claim_as_admin: true,
    });
    storeForm.college_id = resolved.id;
    storeForm.college_name = resolved.name;
    collegeSpots.value = resolved.spots ?? [];
    notice.value = `Claimed official University Admin rights for ${resolved.name}. Add custom campus spots below!`;
    await loadDashboard(true);
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : "Could not claim university admin.";
  }
}

async function saveStoreDetails() {
  saving.value = true;
  errorMsg.value = null;
  notice.value = null;
  try {
    const selectedSpot = collegeSpots.value.find((s) => s.id === storeForm.campus_spot_id);
    await partnerApi.upsertVenue({
      name: storeForm.name,
      venue_type: storeForm.venue_type,
      campus_zone_id: storeForm.campus_zone_id,
      college_id: storeForm.college_id,
      college_name: storeForm.college_name || null,
      campus_spot_id: storeForm.campus_spot_id || null,
      campus_spot_name: selectedSpot?.name ?? (storeForm.campus_spot_name || null),
      exact_landmark: storeForm.exact_landmark || null,
      shop_status: storeForm.shop_status,
      closure_reason: storeForm.closure_reason || null,
      address_line: storeForm.address_line,
      map_lat: storeForm.map_lat,
      map_lng: storeForm.map_lng,
      opening_time: storeForm.opening_time,
      closing_time: storeForm.closing_time,
      avg_prep_minutes: Number(storeForm.avg_prep_minutes),
      is_open_now: storeForm.shop_status === "open" && storeForm.is_open_now,
      busy_mode: storeForm.busy_mode,
      veg_friendly: storeForm.veg_friendly,
      contact_phone: storeForm.contact_phone || null,
      banner_tagline: storeForm.banner_tagline || null,
      description: storeForm.description || null,
    });
    notice.value = "Store profile & accurate coordinates auto-synced to all students in your campus!";
    await loadDashboard();
    activeTab.value = "overview";
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : "Could not save store details.";
  } finally {
    saving.value = false;
  }
}

async function quickSetShopStatus(
  shopStatus: "open" | "temporarily_closed" | "permanently_closed",
  busyMode: VendorVenue["busy_mode"] = "normal"
) {
  if (shopStatus === "permanently_closed") {
    const ok = window.confirm(
      "Permanently close this store? Students will no longer see it on Bell2Bite discovery."
    );
    if (!ok) return;
  }
  storeForm.shop_status = shopStatus;
  storeForm.is_open_now = shopStatus === "open";
  storeForm.busy_mode = busyMode;
  await saveStoreDetails();
}

async function addDish() {
  errorMsg.value = null;
  notice.value = null;
  try {
    await partnerApi.createMenuItem({
      name: newDish.name,
      category: newDish.category,
      cuisine: newDish.cuisine,
      price_inr: Number(newDish.price_inr),
      prep_minutes: Number(newDish.prep_minutes),
      stock_quantity: newDish.stock_quantity !== null ? Number(newDish.stock_quantity) : null,
      is_sold_out: newDish.stock_quantity === 0,
      is_veg: newDish.is_veg,
      is_available: newDish.is_available,
      discount_percent: Number(newDish.discount_percent),
      description: newDish.description || null,
    });
    newDish.name = "";
    newDish.description = "";
    notice.value = "Dish added with live inventory & synced cleanly!";
    await loadDashboard(true);
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : "Unable to add dish.";
  }
}

async function adjustDishStock(itemId: string, nextQty: number) {
  try {
    const clamped = Math.max(0, nextQty);
    await partnerApi.updateMenuItem(itemId, {
      stock_quantity: clamped,
      is_sold_out: clamped === 0,
      is_available: clamped > 0,
    });
    await loadDashboard(true);
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : "Could not update stock.";
  }
}

async function toggleDishSoldOut(itemId: string, soldOut: boolean, currentStock?: number | null) {
  try {
    await partnerApi.updateMenuItem(itemId, {
      is_sold_out: soldOut,
      is_available: !soldOut,
      ...(soldOut ? {} : currentStock === 0 ? { stock_quantity: 20 } : {}),
    });
    await loadDashboard(true);
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : "Could not update dish status.";
  }
}

async function removeDish(itemId: string) {
  try {
    await partnerApi.deleteMenuItem(itemId);
    notice.value = "Dish removed from menu.";
    await loadDashboard(true);
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : "Could not delete dish.";
  }
}

async function moveOrderStatus(orderId: string, status: CampusOrder["status"]) {
  try {
    await partnerApi.updateOrderStatus(orderId, status);
    notice.value = `Order updated to "${status.replace(/_/g, " ")}" — user notified live.`;
    liveOrderPopup.value = null;
    await loadDashboard(true);
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : "Unable to update order status.";
  }
}

async function approveReservation(tableId: string, decision: "accept" | "acknowledge") {
  try {
    await partnerApi.decideReservation(tableId, decision);
    notice.value =
      decision === "accept"
        ? "Reservation accepted & student host notified!"
        : "Reservation acknowledged.";
    await loadDashboard(true);
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : "Could not update reservation.";
  }
}

function openSoftReject(table: TableReservationItem) {
  softRejectModal.table = table;
  softRejectModal.reason = QUICK_DECLINE_REASONS[0];
  softRejectModal.open = true;
}

async function confirmSoftReject() {
  if (!softRejectModal.table || softRejectModal.reason.trim().length < 4) {
    errorMsg.value = "Please enter a clear reason before confirming decline.";
    return;
  }
  try {
    await partnerApi.decideReservation(
      softRejectModal.table.id,
      "decline",
      softRejectModal.reason.trim()
    );
    softRejectModal.open = false;
    softRejectModal.table = null;
    notice.value = "Soft decline sent with your reason to the table host.";
    await loadDashboard(true);
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : "Unable to decline reservation.";
  }
}

async function addCustomSpot() {
  const collegeId = dash.value?.managed_college?.id ?? storeForm.college_id;
  if (!collegeId) {
    errorMsg.value = "Search & select a college/university first before adding spots.";
    return;
  }
  if (spotForm.name.trim().length < 2) {
    errorMsg.value = "Enter a spot name like Student Center (StuC) or Clock Tower.";
    return;
  }
  try {
    const created = await partnerApi.addSpot(collegeId, {
      name: spotForm.name.trim(),
      category: spotForm.category,
      map_lat: spotForm.map_lat ?? 28.545,
      map_lng: spotForm.map_lng ?? 77.1926,
      description: spotForm.description.trim() || null,
    });
    collegeSpots.value = [...collegeSpots.value, created];
    spotForm.name = "";
    spotForm.description = "";
    notice.value = `Spot "${created.name}" synced live to all partners & campus users!`;
    await loadDashboard(true);
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : "Could not add spot.";
  }
}

async function removeCustomSpot(spotId: string) {
  const collegeId = dash.value?.managed_college?.id ?? storeForm.college_id;
  if (!collegeId) return;
  try {
    await partnerApi.deleteSpot(collegeId, spotId);
    collegeSpots.value = collegeSpots.value.filter((s) => s.id !== spotId);
    notice.value = "Campus spot removed.";
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : "Could not remove spot.";
  }
}

async function readAllNotifs() {
  await partnerApi.markAllNotificationsRead();
  unreadCount.value = 0;
  notifs.value = notifs.value.map((n) => ({ ...n, is_read: true }));
}

async function inviteTeamMember() {
  errorMsg.value = null;
  try {
    await partnerApi.inviteStaff({ ...newStaff });
    newStaff.staff_name = "";
    newStaff.staff_email = "";
    notice.value = "Team member rights saved!";
    await loadDashboard(true);
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : "Could not grant staff rights.";
  }
}

async function revokeStaff(staffId: string) {
  try {
    await partnerApi.removeStaff(staffId);
    await loadDashboard(true);
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : "Unable to remove team member.";
  }
}
</script>

<template>
  <div style="min-height: 100vh; padding-bottom: 48px">
    <!-- INSTANT NEW ORDER POPUP MODAL -->
    <div
      v-if="liveOrderPopup"
      style="position: fixed; inset: 0; z-index: 90; background: rgba(22, 11, 59, 0.72); backdrop-filter: blur(8px); display: flex; align-items: center; justify-content: center; padding: 20px"
    >
      <div class="card" style="max-width: 460px; width: 100%; border: 2px solid #b6f542; display: grid; gap: 14px">
        <div style="display: flex; justify-content: space-between; align-items: center">
          <span class="pill" style="background: #ff5a1f; color: #fff">LIVE NEW ORDER POPUP</span>
          <button type="button" class="btn btn-outline" style="padding: 6px 10px" @click="liveOrderPopup = null">
            <X :size="15" />
          </button>
        </div>
        <div style="display: grid; gap: 4px">
          <div style="font-size: 20px; font-weight: 900; color: #160b3b">
            {{ liveOrderPopup.order_number ?? liveOrderPopup.pickup_code }} · ₹{{ liveOrderPopup.total_inr }}
          </div>
          <div style="font-size: 13.5px; font-weight: 800; color: #334155">
            Ordered by: {{ liveOrderPopup.student_name }}
            <span v-if="liveOrderPopup.student_persona" style="color: #ff5a1f">({{ liveOrderPopup.student_persona }})</span>
          </div>
          <div style="font-size: 12px; color: #64748b">
            {{ formatDateTime(liveOrderPopup.created_at) }} · Break: {{ liveOrderPopup.pickup_window_label }}
          </div>
        </div>
        <div style="background: #f8fafc; border-radius: 14px; padding: 12px; font-size: 13px; font-weight: 700">
          {{ liveOrderPopup.items.map((i) => `${i.qty}× ${i.name}`).join(", ") }}
        </div>
        <div style="display: flex; gap: 10px">
          <button type="button" class="btn btn-primary" style="flex: 1" @click="moveOrderStatus(liveOrderPopup.id, 'preparing')">
            Accept &amp; Prepare
          </button>
          <button type="button" class="btn btn-outline" @click="liveOrderPopup = null; activeTab = 'orders'">
            View Queue
          </button>
        </div>
      </div>
    </div>

    <!-- SOFT-REJECT DECLINE CONFIRMATION POPUP -->
    <div
      v-if="softRejectModal.open && softRejectModal.table"
      style="position: fixed; inset: 0; z-index: 95; background: rgba(15, 23, 42, 0.72); backdrop-filter: blur(8px); display: flex; align-items: center; justify-content: center; padding: 20px"
    >
      <div class="card" style="max-width: 480px; width: 100%; display: grid; gap: 14px">
        <div style="display: flex; align-items: center; gap: 10px; color: #b91c1c; font-weight: 900; font-size: 16px">
          <AlertTriangle :size="20" /> Confirm Declining AfterClass Table?
        </div>
        <p style="margin: 0; font-size: 12.5px; color: #475569; line-height: 1.5">
          <strong>{{ softRejectModal.table.host_display_name }}</strong> requested a table for
          <strong>{{ softRejectModal.table.capacity }} seats</strong> (“{{ softRejectModal.table.title }}”).
          Share a polite, clear reason before confirming so they can pick another campus spot.
        </p>
        <div style="display: flex; flex-wrap: wrap; gap: 6px">
          <button
            v-for="r in QUICK_DECLINE_REASONS"
            :key="r"
            type="button"
            class="btn"
            style="font-size: 11px; padding: 7px 12px"
            :style="softRejectModal.reason === r ? 'background:#160b3b;color:#b6f542' : 'background:#f1f5f9;color:#334155'"
            @click="softRejectModal.reason = r"
          >
            {{ r }}
          </button>
        </div>
        <textarea
          v-model="softRejectModal.reason"
          rows="3"
          class="input"
          placeholder="Explain clearly why you must decline..."
        />
        <div style="display: flex; justify-content: flex-end; gap: 8px">
          <button type="button" class="btn btn-outline" @click="softRejectModal.open = false">Keep Request</button>
          <button type="button" class="btn" style="background: #dc2626; color: #ffffff" @click="confirmSoftReject">
            Confirm Decline
          </button>
        </div>
      </div>
    </div>

    <!-- Top Canopy Header -->
    <header class="canopy" style="color: #ffffff; padding: 20px 24px">
      <div style="max-width: 1160px; margin: 0 auto; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 16px">
        <div style="display: flex; align-items: center; gap: 12px">
          <div style="width: 44px; height: 44px; border-radius: 14px; background: #b6f542; color: #160b3b; display: flex; align-items: center; justify-content: center">
            <Store :size="22" />
          </div>
          <div>
            <div style="font-size: 18px; font-weight: 900">
              {{ dash?.venue?.name || dash?.managed_college?.name || "Setup Campus Store or University Spots" }}
            </div>
            <div style="font-size: 12px; color: #cbd5e1; font-weight: 600">
              {{ dash?.user.display_name }} · Role:
              <strong style="color: #b6f542; text-transform: capitalize">{{ dash?.my_rights.staff_role || "owner" }}</strong>
              <span v-if="storeForm.college_name"> · {{ storeForm.college_name }}</span>
            </div>
          </div>
        </div>

        <div style="display: flex; flex-wrap: wrap; gap: 8px; align-items: center">
          <span class="pill" style="background: rgba(182, 245, 66, 0.2); color: #b6f542">● Live Sync Active</span>
          <a href="/" class="btn btn-outline" style="background: rgba(255,255,255,0.12); color: #fff; border-color: rgba(255,255,255,0.25); text-decoration: none">
            Campus App
          </a>
          <button type="button" class="btn btn-dark" @click="emit('logout')">
            <LogOut :size="15" /> Sign Out
          </button>
        </div>
      </div>

      <!-- Tab Navigation -->
      <nav style="max-width: 1160px; margin: 18px auto 0; display: flex; flex-wrap: wrap; gap: 8px">
        <button
          v-for="tab in [
            { id: 'overview', label: 'Overview', icon: LayoutDashboard, badge: 0 },
            { id: 'orders', label: 'Live Orders', icon: ClipboardList, badge: dash?.summary.active_orders_count ?? 0 },
            { id: 'reservations', label: 'Table Requests', icon: Users, badge: pendingReservationsCount },
            { id: 'menu', label: 'Menu & Stock', icon: UtensilsCrossed, badge: 0 },
            { id: 'store', label: 'Shop & Pin Map', icon: Store, badge: 0 },
            { id: 'spots', label: 'Campus Spots Admin', icon: Building2, badge: 0 },
            { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadCount },
            { id: 'rights', label: 'Team & Rights', icon: Shield, badge: 0 },
          ]"
          :key="tab.id"
          type="button"
          class="btn"
          :style="activeTab === tab.id ? 'background:#b6f542;color:#160b3b' : 'background:rgba(255,255,255,0.12);color:#ffffff'"
          @click="activeTab = tab.id as Tab"
        >
          <component :is="tab.icon" :size="15" />
          {{ tab.label }}
          <span
            v-if="tab.badge > 0"
            style="background: #ff5a1f; color: #fff; padding: 1px 7px; border-radius: 999px; font-size: 11px"
          >
            {{ tab.badge }}
          </span>
        </button>
      </nav>
    </header>

    <main style="max-width: 1160px; margin: 22px auto 0; padding: 0 20px; display: grid; gap: 18px">
      <div v-if="notice" style="background: #dcfce7; border: 1px solid #86efac; color: #14532d; padding: 12px 16px; border-radius: 16px; font-weight: 800; font-size: 13px; display: flex; align-items: center; gap: 8px">
        <CheckCircle2 :size="18" /> {{ notice }}
      </div>
      <div v-if="errorMsg" style="background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; padding: 12px 16px; border-radius: 16px; font-weight: 800; font-size: 13px">
        {{ errorMsg }}
      </div>

      <div v-if="loading" style="display: grid; gap: 14px">
        <div class="skeleton" style="height: 110px"></div>
        <div class="skeleton" style="height: 240px"></div>
      </div>

      <!-- OVERVIEW TAB -->
      <template v-if="!loading && dash && activeTab === 'overview'">
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 14px">
          <div class="card">
            <div style="font-size: 12px; font-weight: 700; color: #64748b">Active Pickup Queue</div>
            <div style="font-size: 28px; font-weight: 900; color: #ff5a1f; margin-top: 4px">{{ dash.summary.active_orders_count }}</div>
          </div>
          <div class="card">
            <div style="font-size: 12px; font-weight: 700; color: #64748b">Orders Today</div>
            <div style="font-size: 28px; font-weight: 900; color: #160b3b; margin-top: 4px">{{ dash.summary.today_orders_count }}</div>
          </div>
          <div class="card">
            <div style="font-size: 12px; font-weight: 700; color: #64748b">Today’s Sales</div>
            <div style="font-size: 28px; font-weight: 900; color: #16a34a; margin-top: 4px">₹{{ dash.summary.today_revenue_inr }}</div>
          </div>
          <div class="card">
            <div style="font-size: 12px; font-weight: 700; color: #64748b">In-Stock Menu Items</div>
            <div style="font-size: 28px; font-weight: 900; color: #160b3b; margin-top: 4px">{{ dash.summary.active_menu_count }}</div>
          </div>
        </div>

        <div v-if="dash.venue" class="card" style="display: grid; gap: 12px">
          <div style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px">
            <div>
              <div style="font-weight: 900; font-size: 16px">Shop Open / Temporary &amp; Permanent Closure Controls</div>
              <div style="font-size: 12.5px; color: #64748b">
                Changes reflect instantaneously to all students &amp; teachers pinned to {{ dash.venue.college_name || "your campus" }}
              </div>
            </div>
            <div style="display: flex; flex-wrap: wrap; gap: 8px">
              <button
                type="button"
                class="btn"
                :style="storeForm.shop_status === 'open' && storeForm.busy_mode === 'normal' ? 'background:#16a34a;color:#fff' : 'background:#f1f5f9;color:#334155'"
                @click="quickSetShopStatus('open', 'normal')"
              >
                Open Now
              </button>
              <button
                type="button"
                class="btn"
                :style="storeForm.shop_status === 'open' && storeForm.busy_mode === 'busy' ? 'background:#ffb800;color:#160b3b' : 'background:#f1f5f9;color:#334155'"
                @click="quickSetShopStatus('open', 'busy')"
              >
                Busy Rush (+6m)
              </button>
              <button
                type="button"
                class="btn"
                :style="storeForm.shop_status === 'temporarily_closed' ? 'background:#ea580c;color:#fff' : 'background:#f1f5f9;color:#334155'"
                @click="quickSetShopStatus('temporarily_closed', 'paused')"
              >
                Temporarily Close
              </button>
              <button
                type="button"
                class="btn"
                :style="storeForm.shop_status === 'permanently_closed' ? 'background:#dc2626;color:#fff' : 'background:#fee2e2;color:#991b1b'"
                @click="quickSetShopStatus('permanently_closed', 'paused')"
              >
                Permanently Close
              </button>
            </div>
          </div>
          <div v-if="storeForm.shop_status !== 'open'" style="display: flex; gap: 8px; align-items: center">
            <input
              v-model="storeForm.closure_reason"
              type="text"
              class="input"
              placeholder="Optional reason shown to students (e.g., Closed for inventory / reopening at 4 PM)"
            />
            <button type="button" class="btn btn-dark" @click="saveStoreDetails">Update Reason</button>
          </div>
        </div>
      </template>

      <!-- LIVE ORDERS TAB -->
      <section v-if="!loading && dash && activeTab === 'orders'" class="card" style="display: grid; gap: 14px">
        <div style="display: flex; justify-content: space-between; align-items: center">
          <h2 style="margin: 0; font-size: 18px; font-weight: 900">Auto-Synced Orders ({{ dash.orders.length }})</h2>
          <span style="font-size: 12px; color: #16a34a; font-weight: 800">● Updating automatically</span>
        </div>
        <p v-if="dash.orders.length === 0" style="margin: 0; font-size: 13px; color: #64748b">
          No orders placed yet. New orders pop up live here with Customer Name, Order Number, Date &amp; Time.
        </p>
        <div v-for="o in dash.orders" :key="o.id" style="border: 1px solid #e2e8f0; border-radius: 16px; padding: 14px; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px">
          <div style="display: grid; gap: 4px">
            <div style="display: flex; flex-wrap: wrap; gap: 8px; align-items: center">
              <span class="pill" style="background: #160b3b; color: #b6f542">{{ o.order_number || o.pickup_code }}</span>
              <span class="pill" style="background: #fff7ed; color: #ff5a1f">PIN {{ o.pickup_code }}</span>
              <strong style="font-size: 14px">{{ o.student_name || "Campus User" }}</strong>
              <span v-if="o.student_persona" class="pill" style="background: #f1f5f9; color: #334155; text-transform: capitalize">
                {{ o.student_persona }}
              </span>
              <span style="font-size: 12px; color: #160b3b; font-weight: 900; text-transform: uppercase">
                {{ o.status.replace(/_/g, " ") }}
              </span>
            </div>
            <div style="font-size: 13px; color: #1e293b; font-weight: 700">
              {{ o.items.map((i) => `${i.qty}× ${i.name}`).join(", ") }} · ₹{{ o.total_inr }}
            </div>
            <div style="font-size: 11.5px; color: #64748b; font-weight: 600">
              Placed: {{ formatDateTime(o.created_at) }} · Break: {{ o.pickup_window_label }}
              <span v-if="o.note"> · Note: {{ o.note }}</span>
            </div>
          </div>

          <div v-if="dash.my_rights.can_manage_orders" style="display: flex; flex-wrap: wrap; gap: 6px">
            <button v-if="o.status === 'placed'" type="button" class="btn btn-primary" @click="moveOrderStatus(o.id, 'preparing')">
              Accept &amp; Prepare
            </button>
            <button v-if="o.status === 'preparing'" type="button" class="btn btn-dark" @click="moveOrderStatus(o.id, 'ready_for_pickup')">
              Ready for Pickup
            </button>
            <button v-if="o.status === 'ready_for_pickup'" type="button" class="btn" style="background:#16a34a;color:#fff" @click="moveOrderStatus(o.id, 'picked_up')">
              Mark Picked Up
            </button>
            <button v-if="o.status === 'placed' || o.status === 'preparing'" type="button" class="btn btn-outline" @click="moveOrderStatus(o.id, 'cancelled')">
              Cancel
            </button>
          </div>
        </div>
      </section>

      <!-- AFTERCLASS TABLE RESERVATIONS TAB -->
      <section v-if="!loading && dash && activeTab === 'reservations'" class="card" style="display: grid; gap: 14px">
        <h2 style="margin: 0; font-size: 18px; font-weight: 900">AfterClass Table Requests ({{ dash.reservations?.length ?? 0 }})</h2>
        <p v-if="!dash.reservations || dash.reservations.length === 0" style="margin: 0; font-size: 13px; color: #64748b">
          When students reserve a corner or meetup table at your outlet on AfterClass, it appears here for you to acknowledge, accept, or decline.
        </p>
        <div
          v-for="r in dash.reservations"
          :key="r.id"
          style="border: 1px solid #e2e8f0; border-radius: 16px; padding: 14px; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px"
        >
          <div style="display: grid; gap: 4px">
            <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap">
              <strong style="font-size: 15px">{{ r.title }}</strong>
              <span class="pill" style="background: #f1f5f9; color: #160b3b; text-transform: uppercase">
                {{ r.partner_ack_status || "pending" }}
              </span>
            </div>
            <div style="font-size: 12.5px; color: #475569; font-weight: 600">
              Host: {{ r.host_display_name }} · {{ r.seats_taken }}/{{ r.capacity }} seats · {{ formatDateTime(r.start_at) }}
            </div>
            <div v-if="r.partner_decline_reason" style="font-size: 12px; color: #b91c1c; font-weight: 700">
              Decline reason: {{ r.partner_decline_reason }}
            </div>
          </div>
          <div style="display: flex; gap: 8px; flex-wrap: wrap">
            <button type="button" class="btn btn-outline" @click="approveReservation(r.id, 'acknowledge')">Acknowledge</button>
            <button type="button" class="btn btn-dark" @click="approveReservation(r.id, 'accept')">Accept Table</button>
            <button type="button" class="btn" style="background: #fee2e2; color: #b91c1c" @click="openSoftReject(r)">Decline</button>
          </div>
        </div>
      </section>

      <!-- MENU & STOCK TAB -->
      <section v-if="!loading && dash && activeTab === 'menu'" style="display: grid; gap: 16px">
        <form v-if="dash.my_rights.can_edit_menu" @submit.prevent="addDish" class="card" style="display: grid; gap: 12px">
          <h2 style="margin: 0; font-size: 17px; font-weight: 900">Add Dish with Live Quantity &amp; Stock Control</h2>
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px">
            <div>
              <label class="label">Dish Name *</label>
              <input v-model="newDish.name" type="text" required placeholder="e.g., Paneer Roll" class="input" />
            </div>
            <div>
              <label class="label">Category</label>
              <input v-model="newDish.category" type="text" class="input" />
            </div>
            <div>
              <label class="label">Cuisine</label>
              <select v-model="newDish.cuisine" class="input">
                <option value="south_indian">South Indian</option>
                <option value="north_indian">North Indian</option>
                <option value="bowls">Bowls</option>
                <option value="wraps">Wraps</option>
                <option value="salads">Salads</option>
                <option value="biryani">Biryani</option>
                <option value="beverages">Beverages</option>
              </select>
            </div>
            <div>
              <label class="label">Price (₹)</label>
              <input v-model.number="newDish.price_inr" type="number" min="5" max="5000" required class="input" />
            </div>
            <div>
              <label class="label">Prep Mins</label>
              <input v-model.number="newDish.prep_minutes" type="number" min="1" max="60" required class="input" />
            </div>
            <div>
              <label class="label">Remaining Stock Qty</label>
              <input v-model.number="newDish.stock_quantity" type="number" min="0" max="9999" placeholder="e.g., 40" class="input" />
            </div>
            <div>
              <label class="label">Discount (%)</label>
              <input v-model.number="newDish.discount_percent" type="number" min="0" max="80" class="input" />
            </div>
          </div>
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px">
            <label style="font-size: 12.5px; font-weight: 700; display: flex; align-items: center; gap: 6px; cursor: pointer">
              <input v-model="newDish.is_veg" type="checkbox" /> 100% Vegetarian Dish
            </label>
            <button type="submit" class="btn btn-primary"><Plus :size="15" /> Add to Live Menu</button>
          </div>
        </form>

        <div class="card" style="display: grid; gap: 10px">
          <h3 style="margin: 0; font-size: 16px; font-weight: 900">Your Menu &amp; Live Stock ({{ dash.menu_items.length }})</h3>
          <div v-for="item in dash.menu_items" :key="item.id" style="border: 1px solid #e2e8f0; border-radius: 16px; padding: 12px 14px; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px">
            <div>
              <div style="font-weight: 900; font-size: 14px">
                {{ item.name }}
                <span v-if="item.discount_percent > 0" class="pill" style="background: #b6f542; color: #160b3b; margin-left: 6px">{{ item.discount_percent }}% OFF</span>
              </div>
              <div style="font-size: 12px; color: #64748b; font-weight: 600">
                ₹{{ item.price_inr }} · {{ item.prep_minutes }}m prep · {{ item.is_veg ? "Veg" : "Non-Veg" }} ·
                Remaining:
                <strong :style="item.is_sold_out ? 'color:#dc2626' : 'color:#160b3b'">
                  {{ item.stock_quantity !== null && item.stock_quantity !== undefined ? `${item.stock_quantity} left` : "Unlimited" }}
                </strong>
              </div>
            </div>
            <div v-if="dash.my_rights.can_edit_menu" style="display: flex; gap: 6px; align-items: center; flex-wrap: wrap">
              <template v-if="item.stock_quantity !== null && item.stock_quantity !== undefined">
                <button type="button" class="btn btn-outline" style="padding: 6px 10px" @click="adjustDishStock(item.id, (item.stock_quantity ?? 1) - 1)">-1</button>
                <button type="button" class="btn btn-outline" style="padding: 6px 10px" @click="adjustDishStock(item.id, (item.stock_quantity ?? 0) + 5)">+5</button>
              </template>
              <button
                type="button"
                class="btn"
                :style="!item.is_sold_out && item.is_available ? 'background:#dcfce7;color:#14532d' : 'background:#fee2e2;color:#991b1b'"
                @click="toggleDishSoldOut(item.id, !(item.is_sold_out || !item.is_available), item.stock_quantity)"
              >
                {{ !item.is_sold_out && item.is_available ? "In Stock" : "Sold Out" }}
              </button>
              <button type="button" class="btn btn-outline" @click="removeDish(item.id)" title="Delete dish">
                <Trash2 :size="15" />
              </button>
            </div>
          </div>
        </div>
      </section>

      <!-- STORE & PIN LOCATION TAB -->
      <form v-if="!loading && dash && activeTab === 'store'" @submit.prevent="saveStoreDetails" class="card" style="display: grid; gap: 16px">
        <h2 style="margin: 0; font-size: 18px; font-weight: 900">Pin-Point Your Campus / Village Address &amp; Outlet Details</h2>
        <PartnerMapPicker
          :lat="storeForm.map_lat"
          :lng="storeForm.map_lng"
          @pick="onStoreMapPick"
        />

        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px">
          <div>
            <label class="label">Pinned College / University / Village</label>
            <input v-model="storeForm.college_name" type="text" readonly placeholder="Search above or use 1-tap GPS" class="input" />
          </div>
          <div>
            <label class="label">Official Campus Spot (Auto-Synced)</label>
            <select v-model="storeForm.campus_spot_id" class="input">
              <option value="">Nearest Entrance / General Campus</option>
              <option v-for="s in collegeSpots" :key="s.id" :value="s.id">
                {{ s.name }} ({{ s.category.replace(/_/g, " ") }})
              </option>
            </select>
          </div>
          <div>
            <label class="label">Store / Canteen / Food Booth Name *</label>
            <input v-model="storeForm.name" type="text" required placeholder="e.g., Central Nescafe & Maggi Booth" class="input" />
          </div>
          <div>
            <label class="label">Outlet Type *</label>
            <select v-model="storeForm.venue_type" class="input">
              <option value="shop">Campus Shop</option>
              <option value="canteen">College Canteen</option>
              <option value="restaurant">Campus Restaurant</option>
              <option value="food_booth">Food Booth / Stall</option>
            </select>
          </div>
          <div>
            <label class="label">Exact Address / Landmark *</label>
            <input v-model="storeForm.address_line" type="text" required placeholder="Full address auto-filled or refine here" class="input" />
          </div>
          <div>
            <label class="label">Opens / Closes</label>
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px">
              <input v-model="storeForm.opening_time" type="time" class="input" />
              <input v-model="storeForm.closing_time" type="time" class="input" />
            </div>
          </div>
          <div>
            <label class="label">Avg Prep Speed (mins)</label>
            <input v-model.number="storeForm.avg_prep_minutes" type="number" min="2" max="60" class="input" />
          </div>
          <div>
            <label class="label">Contact Phone</label>
            <input v-model="storeForm.contact_phone" type="tel" placeholder="+91 98XXXXXX10" class="input" />
          </div>
        </div>
        <button type="submit" :disabled="saving" class="btn btn-primary" style="justify-self: start; padding: 13px 24px">
          {{ saving ? "Syncing..." : "Save & Auto-Sync Shop Location" }}
        </button>
      </form>

      <!-- CAMPUS SPOTS ADMIN TAB (UNIVERSITY MAIN ADMIN) -->
      <section v-if="!loading && dash && activeTab === 'spots'" style="display: grid; gap: 16px">
        <div class="card" style="display: grid; gap: 12px">
          <div style="display: flex; align-items: center; gap: 8px; font-weight: 900; font-size: 17px">
            <MapPin :size="18" color="#ff5a1f" />
            University Campus Spots Manager
            <span v-if="storeForm.college_name" class="pill" style="background: #160b3b; color: #b6f542">
              {{ storeForm.college_name }}
            </span>
          </div>
          <p style="margin: 0; font-size: 12.5px; color: #64748b">
            Every campus has its own landmarks (e.g., <strong>PU Student Center (StuC)</strong>, <strong>IIT Hyderabad Tower</strong>, <strong>BITS Clock Tower</strong>). Search &amp; pin your college once to manage spots strictly for that college — they auto-sync live to every student, teacher, partner &amp; AfterClass map!
          </p>
          <PartnerMapPicker
            :lat="spotForm.map_lat"
            :lng="spotForm.map_lng"
            @pick="onAdminCollegePick"
          />
          <form @submit.prevent="addCustomSpot" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px; align-items: end">
            <div>
              <label class="label">Custom Spot Name *</label>
              <input v-model="spotForm.name" type="text" required placeholder="e.g., Student Center (StuC)" class="input" />
            </div>
            <div>
              <label class="label">Spot Category</label>
              <select v-model="spotForm.category" class="input">
                <option value="canteen_hub">Canteen Hub</option>
                <option value="landmark">Iconic Landmark</option>
                <option value="academic_block">Academic Block</option>
                <option value="hostel_hub">Hostel Hub</option>
                <option value="gate">Main Gate</option>
              </select>
            </div>
            <div>
              <label class="label">Optional Description</label>
              <input v-model="spotForm.description" type="text" placeholder="Main meetup lawn & food booths" class="input" />
            </div>
            <button type="submit" class="btn btn-primary"><Plus :size="15" /> Add Campus Spot</button>
          </form>
        </div>

        <div class="card" style="display: grid; gap: 10px">
          <h3 style="margin: 0; font-size: 15px; font-weight: 900">
            Active Spots for {{ storeForm.college_name || "Selected College" }} ({{ collegeSpots.length }})
          </h3>
          <div v-for="s in collegeSpots" :key="s.id" style="border: 1px solid #e2e8f0; border-radius: 14px; padding: 12px; display: flex; justify-content: space-between; align-items: center; gap: 10px">
            <div>
              <div style="font-weight: 800; font-size: 14px">
                {{ s.name }}
                <span class="pill" style="background: #f1f5f9; color: #334155; margin-left: 6px; font-size: 10px">
                  {{ s.is_official ? "Official Admin Spot" : s.category }}
                </span>
              </div>
              <div style="font-size: 11.5px; color: #64748b">
                {{ s.map_lat.toFixed(5) }}, {{ s.map_lng.toFixed(5) }} {{ s.description ? `· ${s.description}` : "" }}
              </div>
            </div>
            <button type="button" class="btn btn-outline" @click="removeCustomSpot(s.id)">
              <Trash2 :size="14" />
            </button>
          </div>
        </div>
      </section>

      <!-- NOTIFICATIONS TAB -->
      <section v-if="!loading && dash && activeTab === 'notifications'" class="card" style="display: grid; gap: 12px">
        <div style="display: flex; justify-content: space-between; align-items: center">
          <h2 style="margin: 0; font-size: 18px; font-weight: 900">Live Partner Notifications</h2>
          <button type="button" class="btn btn-outline" @click="readAllNotifs">Mark All Read</button>
        </div>
        <p v-if="notifs.length === 0" style="margin: 0; font-size: 13px; color: #64748b">No notifications yet.</p>
        <div
          v-for="n in notifs"
          :key="n.id"
          style="border: 1px solid #e2e8f0; border-radius: 14px; padding: 12px 14px"
          :style="n.is_read ? 'background:#ffffff' : 'background:#fff7ed;border-color:#fdba74'"
        >
          <div style="font-weight: 900; font-size: 13.5px; color: #160b3b">{{ n.title }}</div>
          <div style="font-size: 12.5px; color: #475569; margin-top: 2px">{{ n.body }}</div>
          <div style="font-size: 11px; color: #94a3b8; margin-top: 4px">{{ formatDateTime(n.created_at) }}</div>
        </div>
      </section>

      <!-- TEAM & RIGHTS TAB -->
      <section v-if="!loading && dash && activeTab === 'rights'" style="display: grid; gap: 16px">
        <form v-if="dash.my_rights.staff_role === 'owner' && dash.venue" @submit.prevent="inviteTeamMember" class="card" style="display: grid; gap: 12px">
          <h3 style="margin: 0; font-size: 16px; font-weight: 900">Grant Manager / Counter Staff Rights</h3>
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px">
            <div>
              <label class="label">Staff Name *</label>
              <input v-model="newStaff.staff_name" type="text" required placeholder="e.g., Suman Manager" class="input" />
            </div>
            <div>
              <label class="label">Staff Email *</label>
              <input v-model="newStaff.staff_email" type="email" required placeholder="manager@shop.com" class="input" />
            </div>
            <div>
              <label class="label">Role</label>
              <select v-model="newStaff.staff_role" class="input">
                <option value="manager">Manager</option>
                <option value="cashier">Cashier</option>
                <option value="viewer">Insights Viewer</option>
              </select>
            </div>
          </div>
          <div style="display: flex; flex-wrap: wrap; gap: 14px; font-size: 12.5px; font-weight: 700">
            <label><input v-model="newStaff.can_manage_menu" type="checkbox" /> Manage Menu &amp; Stock</label>
            <label><input v-model="newStaff.can_manage_orders" type="checkbox" /> Handle Orders &amp; Tables</label>
            <label><input v-model="newStaff.can_toggle_store" type="checkbox" /> Open/Close Store</label>
            <label><input v-model="newStaff.can_view_insights" type="checkbox" /> View Insights</label>
          </div>
          <button type="submit" class="btn btn-dark" style="justify-self: start">Save Team Rights</button>
        </form>

        <div class="card" style="display: grid; gap: 10px">
          <h3 style="margin: 0; font-size: 15px; font-weight: 900">Authorized Store Team ({{ dash.staff.length }})</h3>
          <div v-for="m in dash.staff" :key="m.id" style="border: 1px solid #e2e8f0; border-radius: 14px; padding: 12px; display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap">
            <div>
              <div style="font-weight: 800; font-size: 13.5px">{{ m.staff_name }} · <span style="text-transform: uppercase; color: #ff5a1f">{{ m.staff_role }}</span></div>
              <div style="font-size: 12px; color: #64748b">{{ m.staff_email }}</div>
            </div>
            <button v-if="m.staff_role !== 'owner' && dash.my_rights.staff_role === 'owner'" type="button" class="btn btn-outline" @click="revokeStaff(m.id)">
              Revoke
            </button>
          </div>
        </div>
      </section>
    </main>
  </div>
</template>
