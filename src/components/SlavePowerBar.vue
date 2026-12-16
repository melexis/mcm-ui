<script>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import { useUsbTransport } from '../js/usbTransport';
import { McmGeneric } from '../js/usbMcmGeneric';

const STORAGE_KEY = 'mcm_slave_power_drawer_open';
const sharedIsOpen = ref(localStorage.getItem(STORAGE_KEY) === 'true');
const sharedHistory = ref([]);
const activeInstanceCount = ref(0);

export function useSlavePowerDrawer () {
  return {
    isOpen: sharedIsOpen,
    isActive: computed(() => activeInstanceCount.value > 0),
  };
}
</script>

<script setup>

const props = defineProps({
  defaultEnabled: {
    type: Boolean,
    default: false,
  },
  disableOnUnmount: {
    type: Boolean,
    default: true,
  },
  pollInterval: {
    type: Number,
    default: 500,
  },
});

const HISTORY_SECONDS = 60;
const SVG_WIDTH = 280;
const SVG_HEIGHT = 90;

const transport = useUsbTransport();
const mcm = new McmGeneric(transport);

const isOpen = sharedIsOpen;
const history = sharedHistory;

watch(isOpen, (val) => {
  localStorage.setItem(STORAGE_KEY, String(val));
});

const powerEnabled = ref(false);
const supplyVoltage = ref(null);
const busVoltage = ref(null);
const busCurrent = ref(null);
const busy = ref(false);

let pollTimer = null;
let polling = false;

onMounted(async () => {
  activeInstanceCount.value += 1;
  try {
    if (props.defaultEnabled) {
      await mcm.enableSlavePower();
      powerEnabled.value = true;
    }
    await updatePowerStatus();
  } catch {
    /* ignore initial error if device not ready */
  }

  pollTimer = setInterval(updatePowerStatus, props.pollInterval);
});

onBeforeUnmount(async () => {
  activeInstanceCount.value = Math.max(0, activeInstanceCount.value - 1);
  if (pollTimer !== null) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
  if (props.disableOnUnmount) {
    try {
      await mcm.disableSlavePower();
    } catch {
      /* ignore error on unmount */
    }
  }
});

async function togglePower () {
  if (busy.value || !transport.isSelected()) {
    return;
  }
  busy.value = true;
  const targetState = !powerEnabled.value;
  try {
    if (targetState) {
      await mcm.enableSlavePower();
    } else {
      await mcm.disableSlavePower();
    }
    powerEnabled.value = targetState;
    await updatePowerStatus();
  } catch {
    /* keep previous state on error */
  } finally {
    busy.value = false;
  }
}

function clearHistory () {
  history.value = [];
}

async function updatePowerStatus () {
  if (busy.value || polling || !transport.isSelected()) {
    return;
  }
  polling = true;

  try {
    try {
      powerEnabled.value = await mcm.isSlavePowerEnabled();
    } catch {
      return;
    }

    let vSupVal = null;
    let vBusVal = null;
    let iBusVal = null;

    try {
      const vSup = await mcm.getSupplyVoltage();
      if (vSup >= 0) {
        vSupVal = vSup / 1000;
        supplyVoltage.value = vSupVal.toFixed(2);
      } else {
        supplyVoltage.value = null;
      }
    } catch {
      supplyVoltage.value = null;
    }

    try {
      const vBus = await mcm.getBusVoltage();
      if (vBus >= 0) {
        vBusVal = vBus / 1000;
        busVoltage.value = vBusVal.toFixed(2);
      } else {
        busVoltage.value = null;
      }
    } catch {
      busVoltage.value = null;
    }

    try {
      const iBus = await mcm.getBusCurrent();
      if (iBus >= 0) {
        iBusVal = iBus / 1000;
        busCurrent.value = iBusVal.toFixed(2);
      } else {
        busCurrent.value = null;
      }
    } catch {
      busCurrent.value = null;
    }

    const now = Date.now();
    const cutoff = now - HISTORY_SECONDS * 1000;
    history.value.push({
      t: now,
      vSup: vSupVal ?? 0,
      vBus: vBusVal ?? 0,
      iBus: iBusVal ?? 0,
    });
    while (history.value.length > 0 && history.value[0].t < cutoff) {
      history.value.shift();
    }
  } finally {
    polling = false;
  }
}

const voltageMaxScale = computed(() => {
  let maxV = 5;
  for (const pt of history.value) {
    if (pt.vSup > maxV) maxV = pt.vSup;
    if (pt.vBus > maxV) maxV = pt.vBus;
  }
  return Math.ceil(maxV * 1.15);
});

const currentMaxScale = computed(() => {
  let maxI = 0.05;
  for (const pt of history.value) {
    if (pt.iBus > maxI) maxI = pt.iBus;
  }
  return Math.ceil(maxI * 1.2 * 10) / 10;
});

const voltageMidScale = computed(() => {
  const half = voltageMaxScale.value / 2;
  return Number.isInteger(half) ? String(half) : half.toFixed(1);
});

const currentMidScale = computed(() => {
  return (currentMaxScale.value / 2).toFixed(2);
});

function buildPolyline (key, maxVal) {
  const pts = history.value;
  if (pts.length === 0 || maxVal <= 0) {
    return '';
  }
  const now = pts[pts.length - 1].t;
  const windowMs = HISTORY_SECONDS * 1000;
  return pts
    .map((pt) => {
      const x = SVG_WIDTH - ((now - pt.t) / windowMs) * SVG_WIDTH;
      const clampedX = Math.max(0, Math.min(SVG_WIDTH, x));
      const y = SVG_HEIGHT - (Math.max(0, pt[key]) / maxVal) * (SVG_HEIGHT - 8) - 4;
      const clampedY = Math.max(2, Math.min(SVG_HEIGHT - 2, y));
      return `${clampedX.toFixed(1)},${clampedY.toFixed(1)}`;
    })
    .join(' ');
}

function buildAreaPath (key, maxVal) {
  const pts = history.value;
  if (pts.length < 2 || maxVal <= 0) {
    return '';
  }
  const now = pts[pts.length - 1].t;
  const windowMs = HISTORY_SECONDS * 1000;
  const coords = pts.map((pt) => {
    const x = Math.max(0, Math.min(SVG_WIDTH, SVG_WIDTH - ((now - pt.t) / windowMs) * SVG_WIDTH));
    const y = Math.max(2, Math.min(SVG_HEIGHT - 2, SVG_HEIGHT - (Math.max(0, pt[key]) / maxVal) * (SVG_HEIGHT - 8) - 4));
    return { x, y };
  });
  const firstX = coords[0].x.toFixed(1);
  const lastX = coords[coords.length - 1].x.toFixed(1);
  const linePart = coords.map(c => `L ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
  return `M ${firstX} ${SVG_HEIGHT} ${linePart} L ${lastX} ${SVG_HEIGHT} Z`;
}

const vSupPoints = computed(() => buildPolyline('vSup', voltageMaxScale.value));
const vBusPoints = computed(() => buildPolyline('vBus', voltageMaxScale.value));
const vBusArea = computed(() => buildAreaPath('vBus', voltageMaxScale.value));
const iBusPoints = computed(() => buildPolyline('iBus', currentMaxScale.value));
const iBusArea = computed(() => buildAreaPath('iBus', currentMaxScale.value));
</script>

<template>
  <div
    class="power-drawer-wrapper"
    :class="{ 'is-open': isOpen }"
  >
    <!-- Toggle Tab on the left edge of the drawer -->
    <button
      type="button"
      class="drawer-tab shadow"
      :title="isOpen ? 'Collapse Power Monitor' : 'Expand Power Monitor'"
      @click="isOpen = !isOpen"
    >
      <span
        class="status-dot"
        :class="powerEnabled ? 'dot-on' : 'dot-off'"
      />
      <span class="tab-label">Power</span>
      <span
        v-if="!isOpen && busVoltage !== null"
        class="tab-mini-val"
      >
        {{ busVoltage }}V
      </span>
      <span class="tab-chevron">{{ isOpen ? '▶' : '◀' }}</span>
    </button>

    <!-- Collapsible Side Panel -->
    <div class="drawer-panel shadow-lg">
      <div class="drawer-header d-flex align-items-center justify-content-between">
        <div class="d-flex align-items-center gap-2">
          <span class="fw-bold">VSUP Control</span>
        </div>
        <button
          type="button"
          class="btn-close btn-sm"
          aria-label="Close"
          @click="isOpen = false"
        />
      </div>

      <div class="drawer-body">
        <!-- Power ON/OFF Button -->
        <button
          type="button"
          class="btn w-100 fw-semibold mb-3"
          :class="powerEnabled ? 'btn-danger' : 'btn-success'"
          :disabled="busy || !transport.isSelected()"
          @click="togglePower"
        >
          {{ powerEnabled ? 'Turn VSUP OFF' : 'Turn VSUP ON' }}
        </button>

        <!-- Live Metrics -->
        <div class="metrics-grid mb-3">
          <div class="metric-box">
            <div class="metric-title">
              Power In
            </div>
            <div class="metric-number text-secondary">
              {{ supplyVoltage ?? '--' }} <small>V</small>
            </div>
          </div>
          <div class="metric-box">
            <div class="metric-title">
              Supply
            </div>
            <div class="metric-number text-primary">
              {{ busVoltage ?? '--' }} <small>V</small>
            </div>
          </div>
          <div class="metric-box">
            <div class="metric-title">
              Current
            </div>
            <div class="metric-number text-success">
              {{ busCurrent ?? '--' }} <small>A</small>
            </div>
          </div>
        </div>

        <!-- Voltage History Graph (60s) -->
        <div class="chart-card mb-3">
          <div class="d-flex justify-content-between align-items-center mb-1">
            <span class="chart-title">Voltage (last 60s)</span>
            <span class="chart-scale">0 – {{ voltageMaxScale }} V</span>
          </div>
          <svg
            :viewBox="`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`"
            class="history-svg"
          >
            <line
              x1="0"
              y1="4"
              :x2="SVG_WIDTH"
              y2="4"
              class="grid-line"
            />
            <line
              x1="0"
              :y1="SVG_HEIGHT / 2"
              :x2="SVG_WIDTH"
              :y2="SVG_HEIGHT / 2"
              class="grid-line"
            />
            <path
              v-if="vBusArea"
              :d="vBusArea"
              class="area-vbus"
            />
            <polyline
              v-if="vSupPoints"
              :points="vSupPoints"
              class="line-vsup"
            />
            <polyline
              v-if="vBusPoints"
              :points="vBusPoints"
              class="line-vbus"
            />
            <text
              x="4"
              y="13"
              class="y-scale-label"
            >{{ voltageMaxScale }}V</text>
            <text
              x="4"
              :y="SVG_HEIGHT / 2 - 3"
              class="y-scale-label"
            >{{ voltageMidScale }}V</text>
            <text
              x="4"
              :y="SVG_HEIGHT - 4"
              class="y-scale-label"
            >0V</text>
          </svg>
          <div class="d-flex justify-content-between align-items-center chart-legend mt-1">
            <span><i class="legend-dot vsup-dot" /> Power In (V)</span>
            <span><i class="legend-dot vbus-dot" /> Supply (V)</span>
            <span class="text-muted">-60s → now</span>
          </div>
        </div>

        <!-- Current History Graph (60s) -->
        <div class="chart-card mb-2">
          <div class="d-flex justify-content-between align-items-center mb-1">
            <span class="chart-title">Current (last 60s)</span>
            <span class="chart-scale">0 – {{ currentMaxScale.toFixed(2) }} A</span>
          </div>
          <svg
            :viewBox="`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`"
            class="history-svg"
          >
            <line
              x1="0"
              y1="4"
              :x2="SVG_WIDTH"
              y2="4"
              class="grid-line"
            />
            <line
              x1="0"
              :y1="SVG_HEIGHT / 2"
              :x2="SVG_WIDTH"
              :y2="SVG_HEIGHT / 2"
              class="grid-line"
            />
            <path
              v-if="iBusArea"
              :d="iBusArea"
              class="area-ibus"
            />
            <polyline
              v-if="iBusPoints"
              :points="iBusPoints"
              class="line-ibus"
            />
            <text
              x="4"
              y="13"
              class="y-scale-label"
            >{{ currentMaxScale.toFixed(2) }}A</text>
            <text
              x="4"
              :y="SVG_HEIGHT / 2 - 3"
              class="y-scale-label"
            >{{ currentMidScale }}A</text>
            <text
              x="4"
              :y="SVG_HEIGHT - 4"
              class="y-scale-label"
            >0A</text>
          </svg>
          <div class="d-flex justify-content-between align-items-center chart-legend mt-1">
            <span><i class="legend-dot ibus-dot" /> Current (A)</span>
            <button
              type="button"
              class="btn btn-link btn-sm p-0 text-decoration-none"
              style="font-size: 0.72rem;"
              @click="clearHistory"
            >
              Clear
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.power-drawer-wrapper {
  position: fixed;
  top: 80px;
  right: 0;
  z-index: 1015;
  width: auto;
  padding: 0;
  display: flex;
  align-items: flex-start;
  transform: translateX(320px);
  transition: transform 0.25s ease-in-out;
}

.power-drawer-wrapper.is-open {
  transform: translateX(0);
}

.drawer-tab {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.35rem;
  padding: 0.65rem 0.45rem;
  background-color: #ffffff;
  border: 1px solid #dee2e6;
  border-right: none;
  border-radius: 8px 0 0 8px;
  cursor: pointer;
  user-select: none;
  color: #212529;
}

.drawer-tab:hover {
  background-color: #f8f9fa;
}

.status-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
}

.dot-on {
  background-color: #198754;
  box-shadow: 0 0 6px rgba(25, 135, 84, 0.6);
}

.dot-off {
  background-color: #6c757d;
}

.tab-label {
  writing-mode: vertical-rl;
  text-orientation: mixed;
  font-weight: 600;
  font-size: 0.82rem;
  letter-spacing: 0.04em;
}

.tab-mini-val {
  font-family: monospace;
  font-size: 0.7rem;
  font-weight: 600;
  color: #0d6efd;
}

.tab-chevron {
  font-size: 0.7rem;
  color: #6c757d;
}

.drawer-panel {
  width: 320px;
  background-color: #ffffff;
  border: 1px solid #dee2e6;
  border-right: none;
  border-radius: 0 0 0 8px;
  overflow: hidden;
}

.drawer-header {
  padding: 0.65rem 0.9rem;
  background-color: #f8f9fa;
  border-bottom: 1px solid #dee2e6;
}

.drawer-body {
  padding: 0.9rem;
}

.metrics-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.5rem;
}

.metric-box {
  background-color: #f8f9fa;
  border: 1px solid #e9ecef;
  border-radius: 6px;
  padding: 0.4rem 0.35rem;
  text-align: center;
}

.metric-title {
  font-size: 0.72rem;
  color: #6c757d;
  font-weight: 600;
  text-transform: uppercase;
}

.metric-number {
  font-family: monospace;
  font-size: 0.95rem;
  font-weight: 700;
}

.chart-card {
  background-color: #f8f9fa;
  border: 1px solid #e9ecef;
  border-radius: 6px;
  padding: 0.5rem 0.6rem;
}

.chart-title {
  font-size: 0.75rem;
  font-weight: 600;
  color: #495057;
}

.chart-scale {
  font-family: monospace;
  font-size: 0.72rem;
  color: #6c757d;
}

.history-svg {
  width: 100%;
  height: 80px;
  background-color: #ffffff;
  border: 1px solid #dee2e6;
  border-radius: 4px;
  display: block;
}

.grid-line {
  stroke: #e9ecef;
  stroke-width: 1;
  stroke-dasharray: 3 3;
}

.y-scale-label {
  font-family: monospace;
  font-size: 9px;
  fill: #6c757d;
  paint-order: stroke;
  stroke: rgba(255, 255, 255, 0.85);
  stroke-width: 3px;
  stroke-linecap: round;
  stroke-linejoin: round;
  pointer-events: none;
  user-select: none;
}

.line-vsup {
  fill: none;
  stroke: #6c757d;
  stroke-width: 1.5;
  stroke-dasharray: 4 2;
}

.line-vbus {
  fill: none;
  stroke: #0d6efd;
  stroke-width: 2;
}

.area-vbus {
  fill: rgba(13, 110, 253, 0.1);
}

.line-ibus {
  fill: none;
  stroke: #198754;
  stroke-width: 2;
}

.area-ibus {
  fill: rgba(25, 135, 84, 0.12);
}

.chart-legend {
  font-size: 0.72rem;
  color: #495057;
}

.legend-dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  margin-right: 3px;
}

.vbus-dot {
  background-color: #0d6efd;
}

.vsup-dot {
  background-color: #6c757d;
}

.ibus-dot {
  background-color: #198754;
}
</style>
