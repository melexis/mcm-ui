import assert from 'node:assert/strict';
import test from 'node:test';

import { UsbTransport } from '../src/js/usbTransport.js';

function createMockDevice ({ onTransferIn, onClose }) {
  const dev = {
    opened: true,
    configuration: { configurationValue: 1 },
    configurations: [
      {
        interfaces: [
          {
            interfaceNumber: 0,
            alternate: {
              interfaceClass: 0xFF,
              endpoints: [
                { direction: 'in', endpointNumber: 1, packetSize: 64 },
                { direction: 'out', endpointNumber: 1, packetSize: 64 }
              ]
            }
          }
        ]
      }
    ],
    async open () {
      dev.opened = true;
    },
    async selectConfiguration () {},
    async claimInterface () {},
    async releaseInterface () {},
    async transferIn () {
      return onTransferIn();
    },
    async transferOut (_ep, data) {
      return { status: 'ok', bytesWritten: data.byteLength };
    },
    async controlTransferOut (_setup, data) {
      return { status: 'ok', bytesWritten: data.byteLength };
    },
    async close () {
      return onClose(dev);
    }
  };
  return dev;
}

test('receiveBulkMlxMessage keeps device quarantined when read settles first and close() remains pending', async () => {
  let rejectTransferIn;
  let resolveClose;

  const dev = createMockDevice({
    onTransferIn: () => new Promise((_resolve, reject) => {
      rejectTransferIn = reject;
    }),
    onClose: (device) => new Promise((resolve) => {
      // Simulate transferIn settling while close() is still pending
      setTimeout(() => {
        rejectTransferIn(new Error('Transfer aborted'));
      }, 5);
      resolveClose = () => {
        device.opened = false;
        resolve();
      };
    })
  });

  const transport = new UsbTransport();
  transport._terminateTimeoutMs = 25;
  transport.setDevice(dev);
  transport.detectVendorEndpoints();

  await assert.rejects(
    () => transport.receiveBulkMlxMessage(0x3400, 15),
    /No valid response received before timeout/
  );

  // Even though transferIn settled during close(), close() is still pending,
  // so the device must remain detached and quarantined against reuse.
  assert.equal(transport.device, null);
  assert.equal(transport._unterminatedDevice, dev);

  transport.setDevice(dev);
  await assert.rejects(
    () => transport.connect(),
    /USB device has an unterminated transfer and cannot be reused/
  );

  // Once close() finally settles, the quarantine is lifted and the device can be reconnected.
  resolveClose();
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(transport._unterminatedDevice, null);
  await transport.connect();
  assert.equal(transport.isConnected(), true);
});
