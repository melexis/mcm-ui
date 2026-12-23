import { McmGeneric } from './usbMcmGeneric';
import { convertUint16ToUint8Array, convertUint32ToUint8Array, MasterMode, mcmMlxMessageId, mcmVendorRequest } from './usbTransport';

const BTL_MEMORY = {
  nvram: 0,
  eeprom: 0,
  flash: 1,
  flash_cs: 2,
};
const BTL_PLATFORM = {
  auto: 0,
  mulan2: 1,
  mulan3: 2,
  camcu: 3,
  mlx812xy: 4,
};
const OPP_PROGRAM = 0;
const OPP_VERIFY = 1;
const OPP_VERIFY_CRC = 2;

const mcmLinCommand = {
  SEND_WAKEUP: 0x2200,
  HANDLE_MESSAGE: 0x2201,
};

export class McmLin extends McmGeneric {
  /** Disable LIN mode.
   *
   * @returns {Promise<void>} Resolves when LIN mode was disabled.
   */
  async disableLinMode () {
    await this.transport.vendorControlTransferOut(mcmVendorRequest.LIN_COMM, 0);
    this.transport.mode = MasterMode.NONE;
  }

  /** Bootload a HEX file into the device.
   *
   * @param {string} hexfile - HEX file content.
   * @param {string} operation - Bootloader operation.
   * @param {string} memory - Target memory type.
   * @param {boolean} manualPower - Whether manual power is applied.
   * @param {number} bitRate - LIN bus bitrate.
   * @param {boolean} broadcast - Whether to program in broadcast mode.
   * @param {Array<number>} flashKeys - Optional flash key sequence.
   * @returns {Promise<any>} Resolves with bootload response.
   */
  async bootload (hexfile, operation, memory, manualPower, bitRate, broadcast, flashKeys) {
    if (!Array.isArray(flashKeys) || flashKeys.length < 4) {
      throw new Error('flashKeys must be an array of 4 values');
    }

    if (this.transport.mode === MasterMode.LIN) {
      await this.disableLinMode();
    }

    const memType = BTL_MEMORY[memory.toLowerCase()];
    if (memType === undefined) {
      throw new Error(`Unknown memory type: "${memory}". Valid types: ${Object.keys(BTL_MEMORY).join(', ')}`);
    }

    // transfer hex file
    await this.transport.doHexfileTransfer(hexfile);

    const payload = new Uint8Array(24);
    payload.set(convertUint32ToUint8Array(bitRate), 0); // baudrate to be used during bootloader operations
    payload[4] = manualPower ? 1 : 0; // 1: manual power cycling
    payload[5] = broadcast ? 1 : 0; // 1: bootloading shall be done in broadcast mode
    payload[6] = memType; // memory type to perform action on (0: NVRAM; 1: flash; 2=flash_cs)
    payload[7] = operation.toLowerCase() === 'program' ? OPP_PROGRAM : OPP_VERIFY; // action type to perform (0: program; 1: verify)
    payload.set(convertUint32ToUint8Array(flashKeys[0]), 8); // flash protection keys for the chip
    payload.set(convertUint32ToUint8Array(flashKeys[1]), 12);
    payload.set(convertUint32ToUint8Array(flashKeys[2]), 16);
    payload.set(convertUint32ToUint8Array(flashKeys[3]), 20);

    let actionError = null;
    let cleanupError = null;
    try {
      this.transport.mode = MasterMode.BOOTLOADER;

      // enable ppm btl command mode
      await this.transport.vendorControlTransferOut(mcmVendorRequest.BOOTLOADER_PPM, 1);

      // do bootloading action
      await this.transport.sendBulkMlxMessageAndWaitResponse(
        mcmMlxMessageId.PPM_DO_BTL_ACTION,
        payload,
        10000
      );
    } catch (err) {
      actionError = err;
    } finally {
      try {
        // disable ppm btl command mode
        await this.transport.vendorControlTransferOut(mcmVendorRequest.BOOTLOADER_PPM, 0);
      } catch (err) {
        cleanupError = err;
      } finally {
        this.transport.mode = MasterMode.NONE;
      }
    }
    if (actionError || cleanupError) {
      throw actionError || cleanupError;
    }
  }

  /** Bootload a HEX file into the device using LIN/FAST protocol.
   *
   * @param {string} hexfile - HEX file content.
   * @param {string} operation - Bootloader operation ('Program', 'Verify', 'Verify_Full').
   * @param {string} memory - Target memory type ('Flash', 'NVRAM', 'EEPROM').
   * @param {number} nad - LIN slave Node Address (NAD).
   * @param {number} linBaudrate - LIN baudrate [bps].
   * @param {boolean} fastProtocol - Whether to switch to FAST protocol.
   * @param {number} fastBaudrate - FAST baudrate [bps].
   * @param {string} platform - Target hardware platform ('auto', 'mulan2', 'mulan3', 'camcu', 'mlx812xy').
   * @param {Array<number>} flashKeys - Optional flash key sequence (4x uint16).
   * @param {string|null} loaderfile - Optional loader HEX file content (for Mulan2).
   * @returns {Promise<any>} Resolves with bootload response.
   */
  async linBootload (hexfile, operation, memory, nad, linBaudrate, fastProtocol, fastBaudrate, platform, flashKeys, loaderfile = null) {
    if (
      this.transport.state.bootloaderBusy ||
      this.transport.mode === MasterMode.BOOTLOADER ||
      this.transport.mode === MasterMode.HEXTRANSFER
    ) {
      throw new Error('Another bootloader operation is already in progress');
    }

    if (!Array.isArray(flashKeys) || flashKeys.length < 4) {
      throw new Error('flashKeys must be an array of 4 values');
    }

    const parsedNad = Number(nad);
    if (!Number.isInteger(parsedNad) || parsedNad < 1 || parsedNad > 255) {
      throw new Error('Invalid NAD: must be an integer between 1 and 255');
    }

    const memType = BTL_MEMORY[memory.toLowerCase()];
    if (memType === undefined || memType === BTL_MEMORY.flash_cs) {
      throw new Error(`Unknown memory type: "${memory}". Valid types: flash, nvram, eeprom`);
    }

    const platformId = BTL_PLATFORM[String(platform).toLowerCase()] ?? BTL_PLATFORM.auto;

    let action = OPP_VERIFY_CRC;
    if (operation.toLowerCase() === 'program') {
      action = OPP_PROGRAM;
    } else if (operation.toLowerCase() === 'verify_full') {
      action = OPP_VERIFY;
    }

    const hasKey = flashKeys.some((k) => k !== 0);
    const targetDevice = this.transport.device;
    if (targetDevice === null) {
      throw new Error('no device selected yet');
    }

    const ensureSameDevice = () => {
      if (this.transport.device !== targetDevice) {
        throw new Error('Selected device changed during bootloader operation');
      }
    };

    this.transport.state.bootloaderBusy = true;
    try {
      if (this.transport.mode === MasterMode.LIN) {
        await this.disableLinMode();
      }

      // transfer hex file(s)
      ensureSameDevice();
      await this.transport.doHexfileTransfer(hexfile, 1);
      if (loaderfile !== null) {
        ensureSameDevice();
        await this.transport.doHexfileTransfer(loaderfile, 2);
      }

      const payload = new Uint8Array(20);
      payload.set(convertUint32ToUint8Array(fastBaudrate), 0); // FAST baudrate
      payload.set(convertUint16ToUint8Array(linBaudrate), 4); // LIN baudrate
      payload.set(convertUint16ToUint8Array(flashKeys[0]), 6); // flash protection keys (4x uint16)
      payload.set(convertUint16ToUint8Array(flashKeys[1]), 8);
      payload.set(convertUint16ToUint8Array(flashKeys[2]), 10);
      payload.set(convertUint16ToUint8Array(flashKeys[3]), 12);
      payload[14] = hasKey ? 8 : 0; // unlock_key_len
      payload[15] = parsedNad; // slave node address
      payload[16] = platformId; // platform (0: auto, 1: mulan2, 2: mulan3, 3: camcu, 4: mlx812xy)
      payload[17] = fastProtocol ? 1 : 0; // 1: FAST protocol
      payload[18] = memType; // memory type (0: NVRAM; 1: flash)
      payload[19] = action; // action type (0: program; 1: verify; 2: verify_crc)

      let actionError = null;
      let cleanupError = null;
      let btlModeEnabled = false;
      try {
        ensureSameDevice();
        this.transport.mode = MasterMode.BOOTLOADER;

        // enable lin btl command mode
        await this.transport.vendorControlTransferOut(mcmVendorRequest.BOOTLOADER_LIN, 1);
        btlModeEnabled = true;

        // do bootloading action
        ensureSameDevice();
        await this.transport.sendBulkMlxMessageAndWaitResponse(
          mcmMlxMessageId.LIN_DO_BTL_ACTION,
          payload,
          60000
        );
      } catch (err) {
        actionError = err;
      } finally {
        try {
          if (btlModeEnabled && this.transport.device === targetDevice) {
            // disable lin btl command mode
            await this.transport.vendorControlTransferOut(mcmVendorRequest.BOOTLOADER_LIN, 0);
          }
        } catch (err) {
          cleanupError = err;
        } finally {
          this.transport.mode = MasterMode.NONE;
        }
      }
      if (actionError) {
        throw actionError;
      }
      if (cleanupError) {
        throw new Error(
          `${operation} ${memory} completed on device, but failed to exit bootloader mode: ${cleanupError.message}`
        );
      }
    } finally {
      this.transport.state.bootloaderBusy = false;
    }
  }

  async setup () {
    try {
      this.transport.mode = MasterMode.LIN;
      await this.transport.vendorControlTransferOut(mcmVendorRequest.LIN_COMM, 1);
    } catch (error) {
      console.log(error);
      this.transport.mode = MasterMode.ERROR;
    }
  }

  async teardown () {
    return this.disableLinMode();
  }

  lIfcWakeUp () {
    return this.transport.sendBulkMlxMessageAndWaitResponse(
      mcmLinCommand.SEND_WAKEUP,
      convertUint16ToUint8Array(200),
      1000
    );
  }

  lM2s (baudrate, enhancedCrc, frameId, payload) {
    const messLength = 6 + payload.length;
    const message = new Uint8Array(messLength);
    message.set(convertUint16ToUint8Array(baudrate), 0);
    message[2] = payload.length;
    message[3] = 1;
    message[4] = enhancedCrc ? 1 : 0;
    message[5] = frameId;
    message.set(payload, 6);
    return this.transport.sendBulkMlxMessageAndWaitResponse(
      mcmLinCommand.HANDLE_MESSAGE,
      message,
      1000
    );
  }

  lS2m (baudrate, enhancedCrc, frameId, datalength) {
    const message = new Uint8Array(6);
    message.set(convertUint16ToUint8Array(baudrate), 0);
    message[2] = datalength;
    message[3] = 0;
    message[4] = enhancedCrc ? 1 : 0;
    message[5] = frameId;
    return this.transport.sendBulkMlxMessageAndWaitResponse(
      mcmLinCommand.HANDLE_MESSAGE,
      message,
      1000
    );
  }

  ldDiagnostic (nad, baudrate, sid, payload) {
    throw new Error('method not yet implemented in MCM');
  }

  ldSendMessage (nad, baudrate, sid, payload) {
    throw new Error('method not yet implemented in MCM');
  }

  ldReceiveMessage (nad, baudrate, sid) {
    throw new Error('method not yet implemented in MCM');
  }
}
