<script setup lang="ts">
import { onMounted, ref } from "vue";
import { clearPartnerToken, getPartnerToken, setPartnerToken } from "./api";
import PartnerAuthView from "./components/PartnerAuthView.vue";
import PartnerDashboardView from "./components/PartnerDashboardView.vue";

const authenticated = ref(false);
const checking = ref(true);

onMounted(() => {
  authenticated.value = Boolean(getPartnerToken());
  checking.value = false;
});

function handleAuthenticated(token: string) {
  setPartnerToken(token);
  authenticated.value = true;
}

function handleLogout() {
  clearPartnerToken();
  authenticated.value = false;
}
</script>

<template>
  <div v-if="checking" style="min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px">
    <div style="width: 100%; max-width: 720px; display: grid; gap: 14px">
      <div class="skeleton" style="height: 110px"></div>
      <div class="skeleton" style="height: 280px"></div>
    </div>
  </div>
  <PartnerDashboardView v-else-if="authenticated" @logout="handleLogout" />
  <PartnerAuthView v-else @authenticated="handleAuthenticated" />
</template>
