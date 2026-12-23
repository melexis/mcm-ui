<script setup>
import { ref } from 'vue';

import ProgressBar from '../../components/ProgressBar.vue';
import StatusMessage from '../../components/StatusMessage.vue';

import { getFileContent } from '../../js/fileHandlers';
import { MasterMode, useUsbTransport } from '../../js/usbTransport';
import { McmLin } from '../../js/usbMcmLin';

const chipPlatform = ref('auto');
const enFast = ref(true);
const linBaud = ref(19200);
const fastBaud = ref(115200);
const linNad = ref(127);
const flashKey = ref('');
const loaderFile = ref(null);
const flashFile = ref(null);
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
    if (flashKey.value.match(/^[0-9A-Fa-f]{4}(:[0-9A-Fa-f]{4}){3}$/)) {
      const splitKeys = flashKey.value.split(':');
      flashKeys[0] = Number(`0x${splitKeys[0]}`);
      flashKeys[1] = Number(`0x${splitKeys[1]}`);
      flashKeys[2] = Number(`0x${splitKeys[2]}`);
      flashKeys[3] = Number(`0x${splitKeys[3]}`);
    } else if (flashKey.value.match(/^[0-9A-Fa-f]{8}(:[0-9A-Fa-f]{8})$/)) {
      const splitKeys = flashKey.value.split(':');
      flashKeys[0] = Number(`0x${splitKeys[0].slice(4, 8)}`);
      flashKeys[1] = Number(`0x${splitKeys[0].slice(0, 4)}`);
      flashKeys[2] = Number(`0x${splitKeys[1].slice(4, 8)}`);
      flashKeys[3] = Number(`0x${splitKeys[1].slice(0, 4)}`);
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

function onLoaderFileChange (e) {
  const files = e.target.files || e.dataTransfer.files;
  loaderFile.value = null;
  if (!files.length) {
    return;
  }
  loaderFile.value = files[0];
}

function onFlashFileChange (e) {
  const files = e.target.files || e.dataTransfer.files;
  flashFile.value = null;
  if (!files.length) {
    return;
  }
  flashFile.value = files[0];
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
  if (!computedIdle()) {
    return;
  }

  let file;
  progbarProgress.value = 0;
  progbarIsAnimated.value = true;
  setErrorMessage('', false);

  if (!computedNadValid()) {
    progbarProgress.value = 0;
    progbarIsAnimated.value = false;
    setErrorMessage('Invalid Node Address (NAD): must be between 1 and 255');
    return;
  }

  if (memory === 'Flash') {
    file = flashFile.value;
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

async function doAction (operation, memory, file) {
  progbarProgress.value = 10;
  setErrorMessage('Connection opened...', false);
  const hexfile = await getFileContent(file);
  let loaderfile = null;
  if (computedLoaderEnabled() && loaderFile.value !== null) {
    loaderfile = await getFileContent(loaderFile.value);
  }
  progbarProgress.value = 15;
  setErrorMessage(`File(s) successfully processed, ${memory} operation in progress...`, false);
  return mcm.linBootload(
    hexfile,
    operation,
    memory,
    Number(linNad.value),
    linBaud.value,
    enFast.value,
    fastBaud.value,
    chipPlatform.value,
    computedKeyEnabled() ? flashKeys : [0, 0, 0, 0],
    loaderfile);
}

function computedIdle () {
  return !transport.state.bootloaderBusy &&
    transport.mode !== MasterMode.BOOTLOADER &&
    transport.mode !== MasterMode.HEXTRANSFER &&
    ((progbarProgress.value === 0) || (progbarProgress.value === 100));
}

function computedNadValid () {
  const raw = String(linNad.value).trim();
  if (!/^\d+$/.test(raw)) {
    return false;
  }
  const nad = Number(raw);
  return Number.isInteger(nad) && nad >= 1 && nad <= 255;
}

function computedKeyEnabled () {
  return ['auto', 'mulan2', 'mulan3'].includes(chipPlatform.value);
}

function computedLoaderEnabled () {
  return ['auto', 'mulan2'].includes(chipPlatform.value);
}

function computedFlashEnabled () {
  return (flashFile.value !== null) && computedNadValid() && (!computedKeyEnabled() || !flashKeyError.value) && computedIdle();
}

function computedNvramEnabled () {
  return (nvramFile.value !== null) && computedNadValid() && (!computedKeyEnabled() || !flashKeyError.value) && computedIdle();
}
</script>

<template>
  <div class="container">
    <br>
    <div class="row">
      <h1>LIN Programmer</h1>
    </div>
    <div class="row">
      <div class="col-md-5">
        <h2>Configuration</h2>
        <form @submit.prevent>
          <fieldset id="linfieldset">
            <legend>LIN</legend>
            <div id="linnad">
              <label for="inputlinnad">Node Address (NAD)</label>
              <input
                id="inputlinnad"
                v-model="linNad"
                type="text"
                minlength="0"
                maxlength="3"
                class="form-control"
                :disabled="!computedIdle()"
              >
            </div>
            <div id="linbaud">
              <label for="selectlinbaud">Baud rate</label>
              <select
                id="selectlinbaud"
                v-model.number="linBaud"
                class="form-select"
                :disabled="!computedIdle()"
              >
                <option
                  selected
                  value="19200"
                >
                  19.2 kbps
                </option>
                <option value="10400">
                  10.4 kbps
                </option>
                <option value="9600">
                  9.6 kbps
                </option>
              </select>
            </div>
          </fieldset>
          <br>
          <fieldset id="fastfieldset">
            <legend>
              <input
                id="checkenfast"
                v-model="enFast"
                class="form-check-input"
                type="checkbox"
                :disabled="!computedIdle()"
              >
              <label
                class="form-check-label"
                for="checkenfast"
              >Fast LIN</label>
            </legend>
            <div
              v-if="enFast"
              id="fastbaud"
            >
              <label for="selectfastbaud">Baud rate</label>
              <select
                id="selectfastbaud"
                v-model.number="fastBaud"
                class="form-select"
                :disabled="!enFast || !computedIdle()"
              >
                <option value="150000">
                  150 kbps
                </option>
                <option value="125000">
                  125 kbps
                </option>
                <option
                  selected
                  value="115200"
                >
                  115.2 kbps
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
          </fieldset>
          <br>
          <fieldset id="genfieldset">
            <legend>General</legend>
            <div id="product">
              <label for="selectplatform">Platform</label>
              <select
                id="selectplatform"
                v-model="chipPlatform"
                class="form-select"
                :disabled="!computedIdle()"
              >
                <option
                  selected
                  value="auto"
                >
                  Automatic detection
                </option>
                <option value="mulan2">
                  Mulan2
                </option>
                <option value="mulan3">
                  Mulan3
                </option>
                <option value="camcu">
                  CAMCU
                </option>
                <option value="mlx812xy">
                  MLX812xy
                </option>
              </select>
            </div>
            <div
              v-if="computedKeyEnabled()"
              id="flashkey"
            >
              <label for="textFlashKey">Protection key <small>(Only applicable for Mulan2/3 platforms)</small></label>
              <input
                id="textFlashKey"
                v-model="flashKey"
                class="form-control"
                :style="flashKeyError ? 'color:red' : ''"
                type="text"
                title="Flash protection key for supporting products only.&#10;Write as 'HHHH:HHHH:HHHH:HHHH' or 'HHHHHHHH:HHHHHHHH'.&#10;Leave empty to use chip default value."
                :disabled="!computedIdle()"
                @change="onFlashKeyChange"
              >
            </div>
          </fieldset>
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
            :disabled="!computedNvramEnabled()"
            @click="program('Verify', 'NVRAM')"
          >
            Verify
          </button>
        </div>
        <br>
        <div
          v-if="computedLoaderEnabled()"
          id="loader"
        >
          <h2>Loader</h2>
          <p><small>Only applicable for Mulan2 platforms.</small></p>
          <input
            type="file"
            class="mlx-file"
            accept=".hex"
            :disabled="!computedIdle()"
            @change="onLoaderFileChange"
          >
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
