<script setup>
import { ref, onMounted } from 'vue';
import axios from 'axios';

import ProgressBar from '../../components/ProgressBar.vue';
import StatusMessage from '../../components/StatusMessage.vue';

import { useUsbTransport } from '../../js/usbTransport';
import { useFirmwareStatus } from '../../js/firmwareStatus';

const transport = useUsbTransport();
const {
  currentVersion: firmwareVersion,
  latestVersion: firmwareNewRev,
  checked: firmwareRevRead,
  upgradeAvailable,
  firmwareBinaryUrl,
  refresh,
} = useFirmwareStatus();

// the shared check may have failed earlier (e.g. transient USB error): retry it
onMounted(() => {
  if (!firmwareRevRead.value) {
    refresh();
  }
});
const working = ref(false);
const statusMsg = ref('');
const statusMsgIsError = ref(false);
const progbarProgress = ref(0);
const progbarIsAnimated = ref(false);
const upgradeStarted = ref(false);

function progressCallback (step, total) {
  progbarProgress.value = 100 * step / total;
}

function upgradeClicked () {
  working.value = true;
  upgradeStarted.value = true;
  statusMsg.value = '';
  statusMsgIsError.value = false;
  progbarProgress.value = 0;
  progbarIsAnimated.value = true;
  statusMsg.value = 'Getting new binary...';
  return axios
    .get(firmwareBinaryUrl(),
      {
        responseType: 'arraybuffer',
        headers: { 'Content-Type': 'application/octet-stream' }
      })
    .then((response) => {
      statusMsg.value = 'Transferring binary...';
      return transport.upgradeFirmware(response.data, progressCallback);
    })
    .then(() => {
      statusMsg.value = 'Upgrade successful';
      progbarProgress.value = 100;
      progbarIsAnimated.value = false;
      working.value = false;
      return transport.disconnect();
    })
    .catch((error) => {
      console.log(error);
      statusMsg.value = `Upgrading failed with ${error}`;
      statusMsgIsError.value = true;
      progbarProgress.value = 0;
      progbarIsAnimated.value = false;
      working.value = false;
    });
}

function computedBusy () {
  return working.value;
}
</script>

<template>
  <div class="row">
    <div class="container">
      <br>
      <h1>System Upgrade</h1>
      <div v-if="!firmwareRevRead && !upgradeStarted">
        <p>Checking for firmware updates...</p>
      </div>
      <div v-if="firmwareRevRead && upgradeAvailable">
        <p>Press 'Upgrade' to upgrade the firmware from {{ firmwareVersion }} to {{ firmwareNewRev }}.</p>
        <div class="form-group">
          <button
            class="btn btn-primary"
            :disabled="computedBusy()"
            @click="upgradeClicked"
          >
            Upgrade
          </button>
        </div>
        <br>
      </div>
      <div
        v-if="upgradeStarted || (firmwareRevRead && upgradeAvailable)"
        class="container"
      >
        <ProgressBar
          maximum="100"
          :value="progbarProgress"
          precision="0"
          :is-animated="progbarIsAnimated"
        />
        <StatusMessage
          :is-error="statusMsgIsError"
          :message="statusMsg"
        />
      </div>
      <div v-if="firmwareRevRead && !upgradeAvailable && !upgradeStarted">
        <p>Your MCM is running the most recent firmware.</p>
      </div>
    </div>
  </div>
</template>
