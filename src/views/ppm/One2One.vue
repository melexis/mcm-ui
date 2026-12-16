<script setup>
import { ref } from 'vue';

import ProgressBar from '../../components/ProgressBar.vue';
import StatusMessage from '../../components/StatusMessage.vue';

import { getFileContent } from '../../js/fileHandlers';
import { useUsbTransport } from '../../js/usbTransport';
import { McmLin } from '../../js/usbMcmLin';

const products = ref([
  { projId: 4611, fullName: 'MLX81113Kxx-BAB-000', NvramVerif: false, flashCsProg: false, seedKey: false },
  { projId: 6147, fullName: 'MLX81118KLW-BBA-000-RE', NvramVerif: true, flashCsProg: false, seedKey: true },
  { projId: 6145, fullName: 'MLX81118KLW-AAA-x00', NvramVerif: false, flashCsProg: false, seedKey: false },
  { projId: 6146, fullName: 'MLX81118KLW-AAB-200-RE', NvramVerif: true, flashCsProg: true, seedKey: false },
  { projId: 6401, fullName: 'MLX81119KLW-AAA-000', NvramVerif: true, flashCsProg: true, seedKey: false },
  { projId: 8449, fullName: 'MLX81126KLW-AAA-000', NvramVerif: true, flashCsProg: true, seedKey: false },
  { projId: 5633, fullName: 'MLX81160-xLW-AMx-001', NvramVerif: false, flashCsProg: false, seedKey: false },
  { projId: 1300, fullName: 'MLX81330-xDC-BMx-002', NvramVerif: false, flashCsProg: false, seedKey: false },
  { projId: 1301, fullName: 'MLX81330-xLW-BMx-102', NvramVerif: false, flashCsProg: false, seedKey: false },
  { projId: 1302, fullName: 'MLX81330-xDC-BMx-102', NvramVerif: false, flashCsProg: false, seedKey: false },
  { projId: 1303, fullName: 'MLX81330-xDC-BMx-202', NvramVerif: false, flashCsProg: false, seedKey: false },
  { projId: 1304, fullName: 'MLX81330-xDC-BMx-302', NvramVerif: false, flashCsProg: false, seedKey: false },
  { projId: 1305, fullName: 'MLX81330-xDC-BMx-402', NvramVerif: false, flashCsProg: false, seedKey: false },
  { projId: 1807, fullName: 'MLX81332-xLW-BMx-202', NvramVerif: false, flashCsProg: false, seedKey: false },
  { projId: 1808, fullName: 'MLX81332-xDC-BMx-002', NvramVerif: false, flashCsProg: false, seedKey: false },
  { projId: 1809, fullName: 'MLX81332-xDC-BMx-102', NvramVerif: false, flashCsProg: false, seedKey: false },
  { projId: 1810, fullName: 'MLX81332-xDC-BMx-202', NvramVerif: false, flashCsProg: false, seedKey: false },
  { projId: 1811, fullName: 'MLX81332-xDC-BMx-302', NvramVerif: false, flashCsProg: false, seedKey: false },
  { projId: 2305, fullName: 'MLX81334-xLW-AMx-001', NvramVerif: false, flashCsProg: false, seedKey: false },
  { projId: 9477, fullName: 'MLX81339-xDC-BMx-202', NvramVerif: true, flashCsProg: false, seedKey: false },
  { projId: 9478, fullName: 'MLX81339-xLW-BMx-202', NvramVerif: true, flashCsProg: false, seedKey: false },
  { projId: 9479, fullName: 'MLX81339-KDC-BMX-202', NvramVerif: true, flashCsProg: false, seedKey: false },
  { projId: 9480, fullName: 'MLX81339-KLW-BMX-202', NvramVerif: true, flashCsProg: false, seedKey: false },
  { projId: 2565, fullName: 'MLX81340-xLW-BMx-003', NvramVerif: false, flashCsProg: false, seedKey: false },
  { projId: 2566, fullName: 'MLX81340-xLW-BMx-103', NvramVerif: false, flashCsProg: false, seedKey: false },
  { projId: 3075, fullName: 'MLX81344-xLW-BMx-003', NvramVerif: false, flashCsProg: false, seedKey: false },
  { projId: 3076, fullName: 'MLX81344-xLW-BMx-103', NvramVerif: false, flashCsProg: false, seedKey: false },
  { projId: 3589, fullName: 'MLX81346-xLW-BMx-003', NvramVerif: false, flashCsProg: false, seedKey: false },
  { projId: 3590, fullName: 'MLX81346-xPF-BMx-003', NvramVerif: false, flashCsProg: false, seedKey: false },
  { projId: 18689, fullName: 'MLX81349-xLW-AMx-000', NvramVerif: true, flashCsProg: false, seedKey: false },
  { projId: 18690, fullName: 'MLX81349-xLW-BMx-000', NvramVerif: true, flashCsProg: false, seedKey: false },
  { projId: 9729, fullName: 'MLX81350-xDC-AMx-001', NvramVerif: true, flashCsProg: false, seedKey: false },
  { projId: 9730, fullName: 'MLX81350-xDC-AMx-101', NvramVerif: true, flashCsProg: false, seedKey: false },
  { projId: 9731, fullName: 'MLX81350-xDC-AMx-201', NvramVerif: true, flashCsProg: false, seedKey: false },
  { projId: 9732, fullName: 'MLX81350-xLW-AMx-101', NvramVerif: true, flashCsProg: false, seedKey: false },
  { projId: 9733, fullName: 'MLX81350-xLW-AMx-900', NvramVerif: true, flashCsProg: false, seedKey: false },
  { projId: 9734, fullName: 'MLX81350-xDC-BMx-002', NvramVerif: true, flashCsProg: false, seedKey: false },
  { projId: 9735, fullName: 'MLX81350-xDC-BMx-102', NvramVerif: true, flashCsProg: false, seedKey: false },
  { projId: 9736, fullName: 'MLX81350-xDC-BMx-202', NvramVerif: true, flashCsProg: false, seedKey: false },
  { projId: 9737, fullName: 'MLX81350-xLW-BMx-102', NvramVerif: true, flashCsProg: false, seedKey: false },
  { projId: 9738, fullName: 'MLX81350-xLW-BMx-902', NvramVerif: true, flashCsProg: false, seedKey: false },
  { projId: 9985, fullName: 'MLX81352-xDC-BMx-002', NvramVerif: true, flashCsProg: false, seedKey: false },
  { projId: 9986, fullName: 'MLX81352-xDC-BMx-102', NvramVerif: true, flashCsProg: false, seedKey: false },
  { projId: 9987, fullName: 'MLX81352-xDC-BMx-202', NvramVerif: true, flashCsProg: false, seedKey: false },
  { projId: 9988, fullName: 'MLX81352-xLW-BMx-200', NvramVerif: true, flashCsProg: false, seedKey: false },
  { projId: 10241, fullName: 'MLX81354-xDC-BMx-002', NvramVerif: true, flashCsProg: false, seedKey: false },
  { projId: 10242, fullName: 'MLX81354-xDC-BMx-102', NvramVerif: true, flashCsProg: false, seedKey: false },
  { projId: 10243, fullName: 'MLX81354-xDC-BMx-202', NvramVerif: true, flashCsProg: false, seedKey: false },
  { projId: 10244, fullName: 'MLX81354-xLW-BMx-202', NvramVerif: true, flashCsProg: false, seedKey: false },
  { projId: 28161, fullName: 'MLX90332C', NvramVerif: true, flashCsProg: true, seedKey: false },
  { projId: 3329, fullName: 'MLX91230-xDC-AAx-xxx', NvramVerif: false, flashCsProg: false, seedKey: false },
  { projId: 3330, fullName: 'MLX91230-xDC-BAx-xxx', NvramVerif: true, flashCsProg: false, seedKey: false },
  { projId: 3331, fullName: 'MLX9123x-KDC-BBA-000', NvramVerif: true, flashCsProg: true, seedKey: false },
  { projId: 3332, fullName: 'MLX91230KDC-BBA-100', NvramVerif: true, flashCsProg: true, seedKey: false },
  { projId: 3333, fullName: 'MLX91230KDC-BBC-000', NvramVerif: true, flashCsProg: true, seedKey: false },
  { projId: 3334, fullName: 'MLX91230KDC-BBC-100', NvramVerif: true, flashCsProg: true, seedKey: false },
  { projId: 3335, fullName: 'MLX91231KDC-BBC-000', NvramVerif: true, flashCsProg: true, seedKey: false },
  { projId: 3336, fullName: 'MLX91230KDC-BBC-200', NvramVerif: true, flashCsProg: true, seedKey: false },
  { projId: 3337, fullName: 'MLX91231KGO-BBC-000', NvramVerif: true, flashCsProg: true, seedKey: false },
]);
const manualPower = ref(false);
const enableBroadcast = ref(false);
const selProduct = ref(null);
const bitRate = ref(300000);
const flashKey = ref('');
const flashFile = ref(null);
const flashCsFile = ref(null);
const nvramFile = ref(null);
const errorMsg = ref('');
const isErrorMsg = ref(false);
const progbarProgress = ref(0);
const progbarIsAnimated = ref(false);

const flashKeys = [0, 0, 0, 0];
const flashKeyError = ref(false);

const transport = useUsbTransport();
const mcm = new McmLin(transport);

function onFlashKeyChange () {
  flashKeys[0] = 0;
  flashKeys[1] = 0;
  flashKeys[2] = 0;
  flashKeys[3] = 0;
  errorMsg.value = '';
  isErrorMsg.value = false;
  flashKeyError.value = false;
  if (flashKey.value !== '') {
    if (flashKey.value.match(/^[0-9A-Fa-f]{4}(:[0-9A-Fa-f]{4}){7}$/)) {
      const splitKeys = flashKey.value.split(':');
      flashKeys[0] = Number(`0x${splitKeys[1]}${splitKeys[0]}`);
      flashKeys[1] = Number(`0x${splitKeys[3]}${splitKeys[2]}`);
      flashKeys[2] = Number(`0x${splitKeys[5]}${splitKeys[4]}`);
      flashKeys[3] = Number(`0x${splitKeys[7]}${splitKeys[6]}`);
    } else if (flashKey.value.match(/^[0-9A-Fa-f]{8}(:[0-9A-Fa-f]{8}){3}$/)) {
      const splitKeys = flashKey.value.split(':');
      flashKeys[0] = Number(`0x${splitKeys[0]}`);
      flashKeys[1] = Number(`0x${splitKeys[1]}`);
      flashKeys[2] = Number(`0x${splitKeys[2]}`);
      flashKeys[3] = Number(`0x${splitKeys[3]}`);
    } else {
      errorMsg.value = 'Flash protection key is invalid';
      isErrorMsg.value = true;
      flashKeyError.value = true;
    }
  }
}

function setErrorMessage (msg, isError = true) {
  errorMsg.value = msg;
  isErrorMsg.value = isError;
}

function onFlashFileChange (e) {
  const files = e.target.files || e.dataTransfer.files;
  flashFile.value = null;
  if (!files.length) {
    return;
  }
  flashFile.value = files[0];
}

function onFlashCsFileChange (e) {
  const files = e.target.files || e.dataTransfer.files;
  flashCsFile.value = null;
  if (!files.length) {
    return;
  }
  flashCsFile.value = files[0];
}

function onNvramFileChange (e) {
  const files = e.target.files || e.dataTransfer.files;
  nvramFile.value = null;
  if (!files.length) {
    return;
  }
  nvramFile.value = files[0];
}

function program (operation, memory) {
  if (enableBroadcast.value && selProduct.value == null) {
    setErrorMessage('Please select a product first');
    return;
  }

  let file;
  progbarProgress.value = 0;
  progbarIsAnimated.value = true;
  setErrorMessage('', false);

  if (memory === 'Flash') {
    file = flashFile.value;
  } else if (memory === 'Flash_CS') {
    file = flashCsFile.value;
  } else {
    file = nvramFile.value;
  }

  if (file === null) {
    progbarProgress.value = 0;
    progbarIsAnimated.value = false;
    setErrorMessage('Select a hex file first');
    return;
  }
  doAction(operation, memory, file)
    .then(() => {
      progbarProgress.value = 100;
      progbarIsAnimated.value = false;
      setErrorMessage(`${operation} ${memory} finished successfully`, false);
    })
    .catch((error) => {
      progbarProgress.value = 0;
      progbarIsAnimated.value = false;
      setErrorMessage(error.message);
    });
}

function doAction (operation, memory, file) {
  progbarProgress.value = 10;
  setErrorMessage('Connection opened...', false);
  return getFileContent(file)
    .then((hexfile) => {
      progbarProgress.value = 15;
      setErrorMessage(`File successfully processed, ${memory} operation in progress...`, false);
      return mcm.bootload(
        hexfile,
        operation,
        memory,
        manualPower.value,
        bitRate.value,
        enableBroadcast.value ? selProduct.value.projId : '',
        flashKeys);
    });
}

function computedIdle () {
  return (progbarProgress.value === 0) || (progbarProgress.value === 100);
}

function computedFlashEnabled () {
  return (flashFile.value !== null) && !flashKeyError.value && computedIdle();
}

function computedFlashCsVisible () {
  return !enableBroadcast.value || (selProduct.value != null && selProduct.value.flashCsProg);
}

function computedFlashCsEnabled () {
  return (flashCsFile.value !== null) && !flashKeyError.value && computedIdle();
}

function computedNvramEnabled () {
  return (nvramFile.value !== null) && !flashKeyError.value && computedIdle();
}

function computedNvramVerificationEnabled () {
  return (nvramFile.value !== null) && !flashKeyError.value &&
         (!enableBroadcast.value || (selProduct.value != null && selProduct.value.NvramVerif)) &&
         computedIdle();
}

function computedFlashKeyVisible () {
  return !enableBroadcast.value || (selProduct.value != null && selProduct.value.seedKey);
}

function computedFlashKeyEnabled () {
  return computedIdle();
}
</script>

<template>
  <div class="container">
    <br>
    <div class="row">
      <h1>One2one PPM Programmer</h1>
    </div>
    <div class="row">
      <div class="col-md-5">
        <h2>Configuration</h2>
        <form @submit.prevent>
          <div
            id="manualpower"
            class="form-check"
          >
            <input
              id="checkmanualpower"
              v-model="manualPower"
              class="form-check-input"
              type="checkbox"
              :disabled="!computedIdle()"
            >
            <label
              class="form-check-label"
              for="checkmanualpower"
            >
              Manual power cycling
            </label>
          </div>
          <div
            id="broadcast"
            class="form-check"
          >
            <input
              id="checkEnablebroadcast"
              v-model="enableBroadcast"
              class="form-check-input"
              type="checkbox"
              :disabled="!computedIdle()"
            >
            <label
              class="form-check-label"
              for="checkEnablebroadcast"
            >
              Broadcast programming
            </label>
          </div>
          <div
            v-if="enableBroadcast"
            id="product"
          >
            <label for="selectproduct">Product</label>
            <select
              id="selectproduct"
              v-model="selProduct"
              class="form-select"
              :disabled="!computedIdle()"
            >
              <option
                disabled
                value=""
              >
                Please select product
              </option>
              <option
                v-for="product in products"
                :key="product.projId"
                :value="product"
              >
                {{ product.fullName }}
              </option>
            </select>
          </div>
          <div id="bitrate">
            <label for="selectbitrate">Bit rate</label>
            <select
              id="selectbitrate"
              v-model.number="bitRate"
              class="form-select"
              :disabled="!computedIdle()"
            >
              <option
                selected
                value="300000"
              >
                300 kbps
              </option>
              <option value="250000">
                250 kbps
              </option>
              <option value="200000">
                200 kbps
              </option>
              <option value="150000">
                150 kbps
              </option>
              <option value="125000">
                125 kbps
              </option>
              <option value="100000">
                100 kbps
              </option>
              <option value="75000">
                75 kbps
              </option>
              <option value="50000">
                50 kbps
              </option>
              <option value="25000">
                25 kbps
              </option>
            </select>
          </div>
          <div
            v-if="computedFlashKeyVisible()"
            id="flashkey"
          >
            <label for="textFlashKey">Flash protection key</label>
            <input
              id="textFlashKey"
              v-model="flashKey"
              class="form-control"
              :style="flashKeyError?'color:red':''"
              type="text"
              title="Flash protection key for supporting products only.&#10;Write as 'HHHH:HHHH:HHHH:HHHH:HHHH:HHHH:HHHH:HHHH' or 'HHHHHHHH:HHHHHHHH:HHHHHHHH:HHHHHHHH'.&#10;Leave empty to use chip default value."
              :disabled="!computedFlashKeyEnabled()"
              @change="onFlashKeyChange"
            >
          </div>
        </form>
      </div>
      <div class="col-md-6 offset-md-1">
        <div id="flash">
          <h2>Flash</h2>
          <input
            type="file"
            class="mlx-file"
            accept=".hex"
            :disabled="!computedIdle()"
            @change="onFlashFileChange"
          >
          <br><br>
          <button
            class="btn btn-primary"
            :disabled="!computedFlashEnabled()"
            @click="program('Program', 'Flash')"
          >
            Program
          </button>
          <button
            class="btn btn-primary"
            :disabled="!computedFlashEnabled()"
            @click="program('Verify', 'Flash')"
          >
            Verify
          </button>
        </div>
        <div
          v-if="computedFlashCsVisible()"
          id="flash_cs"
        >
          <br>
          <h2>Flash CS</h2>
          <input
            type="file"
            class="mlx-file"
            accept=".hex"
            :disabled="!computedIdle()"
            @change="onFlashCsFileChange"
          >
          <br><br>
          <button
            class="btn btn-primary"
            :disabled="!computedFlashCsEnabled()"
            @click="program('Program', 'Flash_CS')"
          >
            Program
          </button>
          <button
            class="btn btn-primary"
            :disabled="!computedFlashCsEnabled()"
            @click="program('Verify', 'Flash_CS')"
          >
            Verify
          </button>
        </div>
        <br>
        <div id="nvram">
          <h2>NVRAM</h2>
          <input
            type="file"
            class="mlx-file"
            accept=".hex"
            :disabled="!computedIdle()"
            @change="onNvramFileChange"
          >
          <br><br>
          <button
            class="btn btn-primary"
            :disabled="!computedNvramEnabled()"
            @click="program('Program', 'NVRAM')"
          >
            Program
          </button>
          <button
            class="btn btn-primary"
            :disabled="!computedNvramVerificationEnabled()"
            @click="program('Verify', 'NVRAM')"
          >
            Verify
          </button>
        </div>
      </div>
    </div>
    <br>
    <div class="container">
      <ProgressBar
        maximum="100"
        :value="progbarProgress"
        precision="0"
        :is-animated="progbarIsAnimated"
      />
      <StatusMessage
        :is-error="isErrorMsg"
        :message="errorMsg"
      />
    </div>
  </div>
</template>

<style scoped>
  .mlx-file {
    width: 100%;
    padding: 5px;
    margin: 5px 0;
  }
</style>
