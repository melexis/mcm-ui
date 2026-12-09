import { ref, computed, watch, effectScope } from 'vue';
import { gt } from 'semver';

import { useUsbTransport } from './usbTransport';

/** Firmware image base name per USB product name. */
const firmwareBaseNames = {
  'Melexis Compact Master 81339': 'mcm-81339',
  'Melexis Compact Master 81349': 'mcm-81349',
  'Melexis Compact Master LIN': 'mcm-lin',
};

/** Latest firmware shipped in public/ per firmware base name. */
const firmwareLatestRev = {
  'mcm-81339': 'v0.41.0',
  'mcm-81349': 'v0.41.0',
  'mcm-lin': 'v0.5.0',
};

const currentVersion = ref('');
const latestVersion = ref('');
const baseName = ref('');
const checked = ref(false);
const dismissed = ref(false);

const upgradeAvailable = computed(() => {
  if (!checked.value || !latestVersion.value) {
    return false;
  }
  try {
    return gt(latestVersion.value, currentVersion.value);
  } catch {
    return true;
  }
});

let transportRef = null;
let scope = null;
let requestId = 0;

function reset () {
  requestId++;
  currentVersion.value = '';
  latestVersion.value = '';
  baseName.value = '';
  checked.value = false;
  dismissed.value = false;
}

/** (Re)read the firmware version of the selected device. */
async function refresh () {
  const transport = transportRef;
  if (!transport?.isSelected()) {
    reset();
    return;
  }
  const id = ++requestId;
  const name = firmwareBaseNames[transport.getProductName()];
  if (!name) {
    console.warn(`No firmware known for product '${transport.getProductName()}'`);
    return;
  }
  try {
    const version = await transport.getVersion();
    if (id !== requestId) {
      return; // device changed meanwhile
    }
    baseName.value = name;
    latestVersion.value = firmwareLatestRev[name];
    currentVersion.value = version;
    checked.value = true;
  } catch (error) {
    if (id === requestId) {
      console.warn('Reading firmware version failed:', error);
    }
  }
}

/** URL of the latest firmware binary for the selected device. */
function firmwareBinaryUrl () {
  return `${import.meta.env.BASE_URL}${baseName.value}-${latestVersion.value.replaceAll('.', '-')}.bin`;
}

function dismiss () {
  dismissed.value = true;
}

/** Shared firmware version status of the selected MCM. */
export function useFirmwareStatus () {
  if (!scope) {
    transportRef = useUsbTransport();
    // detached scope: the watcher outlives the component that first called us
    scope = effectScope(true);
    scope.run(() => {
      watch(() => transportRef.device, () => {
        reset();
        refresh();
      }, { immediate: true });
    });
  }
  return {
    currentVersion,
    latestVersion,
    checked,
    dismissed,
    upgradeAvailable,
    refresh,
    dismiss,
    firmwareBinaryUrl,
  };
}
