import { logger } from '../logging/logger.js';
import { getSystemInfo, getDeviceName } from '../system/info.js';
import { getDeviceFingerprint } from '../system/fingerprint.js';
import { saveCredentials, loadCredentials } from '../security/credentials.js';
import { ask } from '../utils/prompt.js';

export async function performHandshake(socket) {
  return new Promise((resolve, reject) => {
    const existingCreds = loadCredentials();

    const payload = existingCreds
      ? {
          deviceId: existingCreds.deviceId,
          deviceSecret: existingCreds.deviceSecret
        }
      : {
          registrationToken: null,
          deviceName: getDeviceName(),
          deviceFingerprint: getDeviceFingerprint(),
          agentVersion: '1.0.0',
          osInfo: getSystemInfo()
        };

    const sendHandshake = async () => {
      if (!existingCreds) {
        console.log('');
        console.log('═══════════════════════════════════════════════════════');
        console.log('🔑 First-time setup');
        console.log('═══════════════════════════════════════════════════════');
        console.log('Open Folder Controller in your browser:');
        console.log('  → Go to "My PCs" section');
        console.log('  → Click "+ Connect New PC"');
        console.log('  → Copy the registration token');
        console.log('');
        const token = await ask('Paste registration token: ');
        if (!token) {
          reject(new Error('Registration token required'));
          return;
        }
        payload.registrationToken = token;
      }

      const onAck = (data) => {
        cleanup();
        if (data.success) {
          logger.info('Handshake successful', {
            deviceId: data.deviceId,
            isNewRegistration: !!data.deviceSecret,
            activeFolders: data.activeFolders?.length || 0
          });

          if (data.deviceSecret) {
            saveCredentials({
              deviceId: data.deviceId,
              deviceSecret: data.deviceSecret
            });
            console.log('');
            console.log('✅ Device registered successfully!');
            console.log(`   Device ID: ${data.deviceId}`);
            console.log('   Credentials saved securely.');
            console.log('');
          } else {
            logger.info('Reconnected with existing credentials');
          }

          resolve({
            deviceId: data.deviceId,
            isNewRegistration: !!data.deviceSecret,
            activeFolders: data.activeFolders || []
          });
        } else {
          reject(new Error(data.message || 'Handshake failed'));
        }
      };

      const onError = (data) => {
        cleanup();
        logger.error('Handshake rejected', { error: data.message });
        reject(new Error(data.message || 'Handshake rejected by server'));
      };

      function cleanup() {
        socket.off('agent:handshake:ack', onAck);
        socket.off('agent:handshake:error', onError);
      }

      socket.once('agent:handshake:ack', onAck);
      socket.once('agent:handshake:error', onError);
      socket.emit('agent:handshake', payload);

      setTimeout(() => {
        cleanup();
        reject(new Error('Handshake timeout (15s)'));
      }, 15000);
    };

    sendHandshake().catch(reject);
  });
}