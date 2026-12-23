import { mcmVendorRequest, MasterMode } from '../js/usbTransport.js';

export async function hexfileTransfer (master, hexfile, slot = 1) {
  const decoder = new TextDecoder();

  const waitForDone = async () => {
    let buffer = '';
    while (true) {
      const chunk = await master.vendorTransferIn();
      buffer += decoder.decode(chunk);
      const idx = buffer.indexOf('\n');
      if (idx >= 0) {
        const line = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 1);
        if (line.includes('OK')) {
          return;
        } else if (line.startsWith('FAIL:')) {
          throw new Error(line.slice(line.indexOf('FAIL: ') + 6));
        }
      }
      await new Promise(resolve => setTimeout(resolve, 50));
    }
  };

  let transferEnabled = false;
  let actionError = null;
  let cleanupError = null;
  try {
    master.mode = MasterMode.HEXTRANSFER;

    // enable bootloader transfer hex mode
    await master.vendorControlTransferOut(mcmVendorRequest.BOOTLOADER_DO_TRANSFER, slot);
    transferEnabled = true;

    // send hexfile
    await master.vendorTransferOut(hexfile);

    // disable bootloader transfer hex mode
    await master.vendorControlTransferOut(mcmVendorRequest.BOOTLOADER_DO_TRANSFER, 0);
    transferEnabled = false;

    // wait for processing done
    await waitForDone();
  } catch (err) {
    actionError = err;
  } finally {
    if (transferEnabled) {
      try {
        await master.vendorControlTransferOut(mcmVendorRequest.BOOTLOADER_DO_TRANSFER, 0);
      } catch (err) {
        cleanupError = err;
      }
    }
    master.mode = MasterMode.NONE;
  }
  if (actionError || cleanupError) {
    throw actionError || cleanupError;
  }
}
