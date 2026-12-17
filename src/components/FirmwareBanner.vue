<script setup>
import { computed } from 'vue';
import { useRoute } from 'vue-router';

import { useFirmwareStatus } from '../js/firmwareStatus';

const route = useRoute();
const { currentVersion, latestVersion, dismissed, upgradeAvailable, dismiss } = useFirmwareStatus();

const visible = computed(() =>
  upgradeAvailable.value && !dismissed.value && route.name !== 'system-upgrade'
);
</script>

<template>
  <div
    v-if="visible"
    class="alert alert-warning alert-dismissible mt-3 mb-0"
    role="alert"
  >
    Firmware {{ currentVersion }} is out of date, {{ latestVersion }} is available.
    <router-link
      :to="{ name: 'system-upgrade' }"
      class="alert-link"
    >
      Upgrade now
    </router-link>
    <button
      type="button"
      class="btn-close"
      aria-label="Close"
      @click="dismiss"
    />
  </div>
</template>
