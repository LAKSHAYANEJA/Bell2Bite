<script setup lang="ts">
import { onMounted, reactive, ref } from "vue";
import {
  CheckCircle2,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Plus,
  Shield,
  Store,
  Trash2,
  Users,
  UtensilsCrossed,
} from "lucide-vue-next";
import { partnerApi, type CampusOrder, type VendorDashboard, type VendorVenue } from "../api";

const emit = defineEmits<{ (e: "logout"): void }>();

type Tab = "overview" | "orders" | "menu" | "store" | "rights";
const activeTab = ref<Tab>("overview");
const loading = ref(true);
const saving = ref(false);
const notice = ref<string | null>(null);
const errorMsg = ref<string | null>(null);
const dash = ref<VendorDashboard | null>(null);

const storeForm = reactive({
  name: "",
  venue_type: "canteen" as VendorVenue["venue_type"],
  campus_zone_id: "central_canteen",
  address_line: "",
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

const newDish = reactive({
  name: "",
  category: "Quick Bites",
  cuisine: "south_indian",
  price_inr: 90,
  prep_minutes: 8,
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

function hydrateForm(d: VendorDashboard) {
  if (!d.venue) {
    activeTab.value = "store";
    return;
  }
  storeForm.name = d.venue.name;
  storeForm.venue_type = d.venue.venue_type;
  storeForm.campus_zone_id = d.venue.campus_zone_id;
  storeForm.address_line = d.venue.address_line;
  storeForm.opening_time = d.venue.opening_time;
  storeForm.closing_time = d.venue.closing_time;
  storeForm.avg_prep_minutes = d.venue.avg_prep_minutes;
  storeForm.is_open_now = d.venue.is_open_now;
  storeForm.busy_mode = d.venue.busy_mode;
  storeForm.veg_friendly = d.venue.veg_friendly;
  storeForm.contact_phone = d.venue.contact_phone ?? "";
  storeForm.banner_tagline = d.venue.banner_tagline ?? "";
  storeForm.description = d.venue.description ?? "";
}

async function loadDashboard() {
  loading.value = true;
  errorMsg.value = null;
  try {
    const res = await partnerApi.dashboard();
    dash.value = res;
    hydrateForm(res);
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : "Could not load store dashboard.";
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  void loadDashboard();
});

async function saveStoreDetails() {
  saving.value = true;
  errorMsg.value = null;
  notice.value = null;
  try {
    await partnerApi.upsertVenue({
      name: storeForm.name,
      venue_type: storeForm.venue_type,
      campus_zone_id: storeForm.campus_zone_id,
      address_line: storeForm.address_line,
      opening_time: storeForm.opening_time,
      closing_time: storeForm.closing_time,
      avg_prep_minutes: Number(storeForm.avg_prep_minutes),
      is_open_now: storeForm.is_open_now,
      busy_mode: storeForm.busy_mode,
      veg_friendly: storeForm.veg_friendly,
      contact_phone: storeForm.contact_phone || null,
      banner_tagline: storeForm.banner_tagline || null,
      description: storeForm.description || null,
    });
    notice.value = "Store details saved and synced live for campus students!";
    await loadDashboard();
    activeTab.value = "overview";
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : "Could not save store details.";
  } finally {
    saving.value = false;
  }
}

async function quickToggleStore(isOpen: boolean, busyMode: VendorVenue["busy_mode"]) {
  storeForm.is_open_now = isOpen;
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
      is_veg: newDish.is_veg,
      is_available: newDish.is_available,
      discount_percent: Number(newDish.discount_percent),
      description: newDish.description || null,
    });
    newDish.name = "";
    newDish.description = "";
    notice.value = "Dish added to live campus menu!";
    await loadDashboard();
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : "Unable to add dish.";
  }
}

async function toggleDishAvailability(itemId: string, nextVal: boolean) {
  try {
    await partnerApi.updateMenuItem(itemId, { is_available: nextVal });
    await loadDashboard();
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : "Could not update dish.";
  }
}

async function removeDish(itemId: string) {
  try {
    await partnerApi.deleteMenuItem(itemId);
    notice.value = "Dish removed from menu.";
    await loadDashboard();
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : "Could not delete dish.";
  }
}

async function moveOrderStatus(orderId: string, status: CampusOrder["status"]) {
  try {
    await partnerApi.updateOrderStatus(orderId, status);
    notice.value = `Order updated to "${status.replace(/_/g, " ")}".`;
    await loadDashboard();
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : "Unable to update order status.";
  }
}

async function inviteTeamMember() {
  errorMsg.value = null;
  try {
    await partnerApi.inviteStaff({ ...newStaff });
    newStaff.staff_name = "";
    newStaff.staff_email = "";
    notice.value = "Team member rights saved!";
    await loadDashboard();
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : "Could not grant staff rights.";
  }
}

async function revokeStaff(staffId: string) {
  try {
    await partnerApi.removeStaff(staffId);
    await loadDashboard();
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : "Unable to remove team member.";
  }
}
</script>

<template>
  <div style="min-height: 100vh; padding-bottom: 48px">
    <!-- Top Canopy Header -->
    <header class="canopy" style="color: #ffffff; padding: 20px 24px">
      <div style="max-width: 1120px; margin: 0 auto; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 16px">
        <div style="display: flex; align-items: center; gap: 12px">
          <div style="width: 44px; height: 44px; border-radius: 14px; background: #b6f542; color: #160b3b; display: flex; align-items: center; justify-content: center">
            <Store :size="22" />
          </div>
          <div>
            <div style="font-size: 18px; font-weight: 900">
              {{ dash?.venue?.name || "Setup Your Campus Store" }}
            </div>
            <div style="font-size: 12px; color: #cbd5e1; font-weight: 600">
              {{ dash?.user.display_name }} · Role:
              <strong style="color: #b6f542; text-transform: capitalize">{{ dash?.my_rights.staff_role || "owner" }}</strong>
            </div>
          </div>
        </div>

        <div style="display: flex; flex-wrap: wrap; gap: 8px; align-items: center">
          <a href="/" class="btn btn-outline" style="background: rgba(255,255,255,0.12); color: #fff; border-color: rgba(255,255,255,0.25); text-decoration: none">
            Student View
          </a>
          <button type="button" class="btn btn-dark" @click="emit('logout')">
            <LogOut :size="15" /> Sign Out
          </button>
        </div>
      </div>

      <!-- Tab Navigation -->
      <nav style="max-width: 1120px; margin: 18px auto 0; display: flex; flex-wrap: wrap; gap: 8px">
        <button
          v-for="tab in [
            { id: 'overview', label: 'Overview', icon: LayoutDashboard },
            { id: 'orders', label: 'Live Orders', icon: ClipboardList },
            { id: 'menu', label: 'Menu & Deals', icon: UtensilsCrossed },
            { id: 'store', label: 'Shop / Booth Details', icon: Store },
            { id: 'rights', label: 'Team & Rights', icon: Shield },
          ]"
          :key="tab.id"
          type="button"
          class="btn"
          :style="
            activeTab === tab.id
              ? 'background:#b6f542;color:#160b3b'
              : 'background:rgba(255,255,255,0.12);color:#ffffff'
          "
          @click="activeTab = tab.id as Tab"
        >
          <component :is="tab.icon" :size="15" /> {{ tab.label }}
        </button>
      </nav>
    </header>

    <main style="max-width: 1120px; margin: 22px auto 0; padding: 0 20px; display: grid; gap: 18px">
      <div v-if="notice" style="background: #dcfce7; border: 1px solid #86efac; color: #14532d; padding: 12px 16px; border-radius: 16px; font-weight: 800; font-size: 13px; display: flex; align-items: center; gap: 8px">
        <CheckCircle2 :size="18" /> {{ notice }}
      </div>
      <div v-if="errorMsg" style="background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; padding: 12px 16px; border-radius: 16px; font-weight: 800; font-size: 13px">
        {{ errorMsg }}
      </div>

      <!-- Loading Skeleton -->
      <div v-if="loading" style="display: grid; gap: 14px">
        <div class="skeleton" style="height: 110px"></div>
        <div class="skeleton" style="height: 240px"></div>
      </div>

      <!-- Setup Reminder Banner if Store not logged yet -->
      <div v-else-if="!dash?.venue && activeTab !== 'store'" class="card" style="background: #fff7ed; border-color: #fdba74; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px">
        <div>
          <div style="font-weight: 900; font-size: 15px">Finish setting up your Shop / Canteen / Food Booth</div>
          <div style="font-size: 12.5px; color: #64748b">Add your store name, campus zone, and timings so students can order from you.</div>
        </div>
        <button type="button" class="btn btn-primary" @click="activeTab = 'store'">Setup Store Now</button>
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
            <div style="font-size: 12px; font-weight: 700; color: #64748b">Available Menu Items</div>
            <div style="font-size: 28px; font-weight: 900; color: #160b3b; margin-top: 4px">{{ dash.summary.active_menu_count }}</div>
          </div>
        </div>

        <div v-if="dash.venue" class="card" style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 14px">
          <div>
            <div style="font-weight: 900; font-size: 16px">Live Store Pace &amp; Open Status</div>
            <div style="font-size: 12.5px; color: #64748b">Instantly updates prep times shown to students between lectures</div>
          </div>
          <div style="display: flex; flex-wrap: wrap; gap: 8px">
            <button
              type="button"
              :disabled="!dash.my_rights.can_toggle_store"
              class="btn"
              :style="dash.venue.is_open_now && dash.venue.busy_mode === 'normal' ? 'background:#16a34a;color:#fff' : 'background:#f1f5f9;color:#334155'"
              @click="quickToggleStore(true, 'normal')"
            >
              Open · Normal Pace
            </button>
            <button
              type="button"
              :disabled="!dash.my_rights.can_toggle_store"
              class="btn"
              :style="dash.venue.is_open_now && dash.venue.busy_mode === 'busy' ? 'background:#ffb800;color:#160b3b' : 'background:#f1f5f9;color:#334155'"
              @click="quickToggleStore(true, 'busy')"
            >
              Open · Busy (+6m)
            </button>
            <button
              type="button"
              :disabled="!dash.my_rights.can_toggle_store"
              class="btn"
              :style="!dash.venue.is_open_now || dash.venue.busy_mode === 'paused' ? 'background:#dc2626;color:#fff' : 'background:#f1f5f9;color:#334155'"
              @click="quickToggleStore(false, 'paused')"
            >
              Pause Orders
            </button>
          </div>
        </div>
      </template>

      <!-- ORDERS TAB -->
      <section v-if="!loading && dash && activeTab === 'orders'" class="card" style="display: grid; gap: 14px">
        <div style="display: flex; justify-content: space-between; align-items: center">
          <h2 style="margin: 0; font-size: 18px; font-weight: 900">Student Pickup Orders ({{ dash.orders.length }})</h2>
          <button type="button" class="btn btn-outline" @click="loadDashboard">Refresh</button>
        </div>
        <p v-if="dash.orders.length === 0" style="margin: 0; font-size: 13px; color: #64748b">
          No pickup orders yet. Once students add items from your menu and confirm, they’ll show up live here with pickup codes!
        </p>
        <div v-for="o in dash.orders" :key="o.id" style="border: 1px solid #e2e8f0; border-radius: 16px; padding: 14px; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px">
          <div>
            <div style="display: flex; gap: 8px; align-items: center">
              <span class="pill" style="background: #160b3b; color: #b6f542">{{ o.pickup_code }}</span>
              <strong style="font-size: 14px">{{ o.student_name || "Campus Student" }}</strong>
              <span style="font-size: 12px; color: #ff5a1f; font-weight: 800; text-transform: uppercase">{{ o.status.replace(/_/g, " ") }}</span>
            </div>
            <div style="font-size: 12.5px; color: #334155; margin-top: 4px; font-weight: 600">
              {{ o.items.map((i) => `${i.qty}× ${i.name}`).join(", ") }} · <strong>₹{{ o.total_inr }}</strong> · Break {{ o.pickup_window_label }}
            </div>
            <div v-if="o.note" style="font-size: 11.5px; color: #64748b; margin-top: 2px">Note: {{ o.note }}</div>
          </div>

          <div v-if="dash.my_rights.can_manage_orders" style="display: flex; flex-wrap: wrap; gap: 6px">
            <button v-if="o.status === 'placed'" type="button" class="btn btn-primary" @click="moveOrderStatus(o.id, 'preparing')">
              Start Preparing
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

      <!-- MENU & DEALS TAB -->
      <section v-if="!loading && dash && activeTab === 'menu'" style="display: grid; gap: 16px">
        <form v-if="dash.my_rights.can_edit_menu" @submit.prevent="addDish" class="card" style="display: grid; gap: 12px">
          <h2 style="margin: 0; font-size: 17px; font-weight: 900">Add New Dish or Break Deal</h2>
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 10px">
            <div>
              <label class="label">Dish Name *</label>
              <input v-model="newDish.name" type="text" required placeholder="e.g., Paneer Roll + Chai" class="input" />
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
              <label class="label">Deal Discount (%)</label>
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
          <h3 style="margin: 0; font-size: 16px; font-weight: 900">Your Live Items ({{ dash.menu_items.length }})</h3>
          <p v-if="dash.menu_items.length === 0" style="margin: 0; font-size: 13px; color: #64748b">
            No items yet. Add your top break dishes above!
          </p>
          <div v-for="item in dash.menu_items" :key="item.id" style="border: 1px solid #e2e8f0; border-radius: 16px; padding: 12px 14px; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px">
            <div>
              <div style="font-weight: 900; font-size: 14px">
                {{ item.name }}
                <span v-if="item.discount_percent > 0" class="pill" style="background: #b6f542; color: #160b3b; margin-left: 6px">{{ item.discount_percent }}% OFF</span>
              </div>
              <div style="font-size: 12px; color: #64748b; font-weight: 600">
                ₹{{ item.price_inr }} · {{ item.prep_minutes }}m prep · {{ item.is_veg ? "Veg" : "Non-Veg" }} · {{ item.category }}
              </div>
            </div>
            <div v-if="dash.my_rights.can_edit_menu" style="display: flex; gap: 8px; align-items: center">
              <button
                type="button"
                class="btn"
                :style="item.is_available ? 'background:#dcfce7;color:#14532d' : 'background:#fee2e2;color:#991b1b'"
                @click="toggleDishAvailability(item.id, !item.is_available)"
              >
                {{ item.is_available ? "In Stock" : "Sold Out" }}
              </button>
              <button type="button" class="btn btn-outline" @click="removeDish(item.id)" title="Delete dish">
                <Trash2 :size="15" />
              </button>
            </div>
          </div>
        </div>
      </section>

      <!-- STORE DETAILS TAB -->
      <form v-if="!loading && dash && activeTab === 'store'" @submit.prevent="saveStoreDetails" class="card" style="display: grid; gap: 14px">
        <h2 style="margin: 0; font-size: 18px; font-weight: 900">Shop, Canteen, Restaurant or Food Booth Profile</h2>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px">
          <div>
            <label class="label">Store / Outlet Name *</label>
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
            <label class="label">Campus Zone *</label>
            <select v-model="storeForm.campus_zone_id" class="input">
              <option value="central_canteen">Central Canteen</option>
              <option value="north_quad">North Quad</option>
              <option value="south_gate">South Gate</option>
              <option value="engineering_block">Engineering Block</option>
              <option value="hostel_zone">Hostel Zone</option>
              <option value="library_plaza">Library Plaza</option>
            </select>
          </div>
          <div>
            <label class="label">Counter / Landmark Address *</label>
            <input v-model="storeForm.address_line" type="text" required placeholder="Near Engineering Lawn Counter #2" class="input" />
          </div>
          <div>
            <label class="label">Opens At</label>
            <input v-model="storeForm.opening_time" type="time" class="input" />
          </div>
          <div>
            <label class="label">Closes At</label>
            <input v-model="storeForm.closing_time" type="time" class="input" />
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
        <div>
          <label class="label">Promo Tagline (optional)</label>
          <input v-model="storeForm.banner_tagline" type="text" placeholder="e.g., Ready in 7 minutes between lectures!" class="input" />
        </div>
        <button type="submit" :disabled="saving" class="btn btn-primary" style="justify-self: start; padding: 13px 24px">
          {{ saving ? "Saving..." : "Save Store Details" }}
        </button>
      </form>

      <!-- TEAM & RIGHTS TAB -->
      <section v-if="!loading && dash && activeTab === 'rights'" style="display: grid; gap: 16px">
        <div class="card" style="display: grid; gap: 12px">
          <div style="display: flex; align-items: center; gap: 8px; font-weight: 900; font-size: 16px">
            <Users :size="18" color="#ff5a1f" /> Staff Roles &amp; Permissions
          </div>
          <div style="display: flex; flex-wrap: wrap; gap: 8px">
            <span class="pill" :style="dash.my_rights.can_edit_menu ? 'background:#dcfce7;color:#14532d' : 'background:#f1f5f9;color:#64748b'">
              Edit Menu: {{ dash.my_rights.can_edit_menu ? "Allowed" : "View Only" }}
            </span>
            <span class="pill" :style="dash.my_rights.can_manage_orders ? 'background:#dcfce7;color:#14532d' : 'background:#f1f5f9;color:#64748b'">
              Manage Orders: {{ dash.my_rights.can_manage_orders ? "Allowed" : "Restricted" }}
            </span>
            <span class="pill" :style="dash.my_rights.can_toggle_store ? 'background:#dcfce7;color:#14532d' : 'background:#f1f5f9;color:#64748b'">
              Open / Pause Store: {{ dash.my_rights.can_toggle_store ? "Allowed" : "Restricted" }}
            </span>
          </div>
        </div>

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
            <label><input v-model="newStaff.can_manage_menu" type="checkbox" /> Manage Menu</label>
            <label><input v-model="newStaff.can_manage_orders" type="checkbox" /> Handle Orders</label>
            <label><input v-model="newStaff.can_toggle_store" type="checkbox" /> Open/Pause Store</label>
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
