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
  assert.equal(transport._unterminatedDevices.has(dev), true);

  transport.setDevice(dev);
  await assert.rejects(
    () => transport.connect(),
    /USB device has an unterminated transfer and cannot be reused/
  );

  // Once close() finally settles, the quarantine is lifted and the device can be reconnected.
  resolveClose();
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(transport._unterminatedDevices.has(dev), false);
  await transport.connect();
  assert.equal(transport.isConnected(), true);
});

test('receiveBulkMlxMessage tracks quarantine per device across multiple devices', async () => {
  let rejectTransferA;
  let resolveCloseA;
  let rejectTransferB;
  let resolveCloseB;

  const devA = createMockDevice({
    onTransferIn: () => new Promise((_resolve, reject) => {
      rejectTransferA = reject;
    }),
    onClose: (device) => new Promise((resolve) => {
      setTimeout(() => {
        rejectTransferA(new Error('Transfer A aborted'));
      }, 5);
      resolveCloseA = () => {
        device.opened = false;
        resolve();
      };
    })
  });

  const devB = createMockDevice({
    onTransferIn: () => new Promise((_resolve, reject) => {
      rejectTransferB = reject;
    }),
    onClose: (device) => new Promise((resolve) => {
      setTimeout(() => {
        rejectTransferB(new Error('Transfer B aborted'));
      }, 5);
      resolveCloseB = () => {
        device.opened = false;
        resolve();
      };
    })
  });

  const transport = new UsbTransport();
  transport._terminateTimeoutMs = 25;

  // Device A times out and close() remains pending
  transport.setDevice(devA);
  transport.detectVendorEndpoints();
  await assert.rejects(
    () => transport.receiveBulkMlxMessage(0x3400, 15),
    /No valid response received before timeout/
  );
  assert.equal(transport._unterminatedDevices.has(devA), true);

  // Device B also times out and close() remains pending
  transport.setDevice(devB);
  transport.detectVendorEndpoints();
  await assert.rejects(
    () => transport.receiveBulkMlxMessage(0x3400, 15),
    /No valid response received before timeout/
  );
  assert.equal(transport._unterminatedDevices.has(devA), true);
  assert.equal(transport._unterminatedDevices.has(devB), true);

  // Selecting Device A again must still be blocked while Device A's close() is pending
  transport.setDevice(devA);
  await assert.rejects(
    () => transport.connect(),
    /USB device has an unterminated transfer and cannot be reused/
  );

  // Resolving Device B's close() only unquarantines B, not A
  resolveCloseB();
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(transport._unterminatedDevices.has(devB), false);
  assert.equal(transport._unterminatedDevices.has(devA), true);
  await assert.rejects(
    () => transport.connect(),
    /USB device has an unterminated transfer and cannot be reused/
  );

  // Resolving Device A's close() unquarantines A
  resolveCloseA();
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(transport._unterminatedDevices.has(devA), false);
  await transport.connect();
  assert.equal(transport.isConnected(), true);
});

test('retrying a read and then calling connect() while close() is pending keeps device quarantined', async () => {
  let rejectTransferIn;
  let resolveClose;

  const dev = createMockDevice({
    onTransferIn: () => new Promise((_resolve, reject) => {
      rejectTransferIn = reject;
    }),
    onClose: (device) => new Promise((resolve) => {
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
  assert.equal(transport._unterminatedDevices.has(dev), true);

  // Re-select dev while close() is still pending and retry receiveBulkMlxMessage()
  transport.setDevice(dev);
  await assert.rejects(
    () => transport.receiveBulkMlxMessage(0x3400, 15),
    /USB device has an unterminated transfer and cannot be reused/
  );

  // The failed retry must not clear the quarantine created by the first timed-out read
  assert.equal(transport._unterminatedDevices.has(dev), true);
  await assert.rejects(
    () => transport.connect(),
    /USB device has an unterminated transfer and cannot be reused/
  );

  // Once the original close() settles, the quarantine is cleared
  resolveClose();
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(transport._unterminatedDevices.has(dev), false);
  await transport.connect();
  assert.equal(transport.isConnected(), true);
});
