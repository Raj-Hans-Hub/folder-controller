import { logger } from './logging/logger.js';
import { env } from './config/env.js';
import { AgentWebSocketClient } from './connection/wsClient.js';
import { hasCredentials } from './security/credentials.js';
import { MonitoringManager } from './monitoring/manager.js';
import { registerCommandRouter } from './commands/router.js';
import { EventBuffer } from './sync/eventBuffer.js';

async function main() {
  console.log('');
  console.log('═══════════════════════════════════════════════════════');
  console.log('🚀 Folder Controller Agent v1.0.0');
  console.log('═══════════════════════════════════════════════════════');
  console.log(`   Cloud:  ${env.cloudUrl}`);
  console.log(`   Data:   ${env.PATHS.APP_DATA_DIR}`);
  console.log(`   Status: ${hasCredentials() ? 'Registered' : 'Not registered'}`);
  console.log('═══════════════════════════════════════════════════════');
  console.log('');

  let eventBuffer = null;

  const monitoringManager = new MonitoringManager({
    onFileEvent: (event) => {
      logger.debug('File event', {
        folderId: event.folderId,
        eventType: event.eventType,
        relativePath: event.relativePath
      });

      if (eventBuffer) {
        eventBuffer.push(event);
      }
    }
  });

  const client = new AgentWebSocketClient({
    onConnected: async ({ deviceId, isNewRegistration, activeFolders }) => {
      if (!isNewRegistration) {
        console.log('✅ Reconnected with existing credentials');
      }

      registerCommandRouter({
        socket: client.socket,
        monitoringManager
      });

      eventBuffer = new EventBuffer({
        onFlush: async ({ batchId, events }) => {
          if (!client.socket?.connected) {
            throw new Error('Socket not connected');
          }
          return new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
              client.socket.off('agent:file:events:ack', onAck);
              client.socket.off('agent:file:events:error', onError);
              reject(new Error('Events ack timeout'));
            }, 10000);

            const onAck = (data) => {
              if (data.batchId !== batchId) return;
              clearTimeout(timer);
              client.socket.off('agent:file:events:ack', onAck);
              client.socket.off('agent:file:events:error', onError);
              resolve(data);
            };
            const onError = (data) => {
              if (data.batchId !== batchId) return;
              clearTimeout(timer);
              client.socket.off('agent:file:events:ack', onAck);
              client.socket.off('agent:file:events:error', onError);
              reject(new Error(data.message));
            };

            client.socket.on('agent:file:events:ack', onAck);
            client.socket.on('agent:file:events:error', onError);
            client.socket.emit('agent:file:events', { batchId, events });
          });
        }
      });

      logger.info('Event buffer wired');

      // Restore folders
      if (activeFolders && activeFolders.length > 0) {
        console.log('');
        console.log(`🔄 Restoring ${activeFolders.length} monitored folder(s)...`);

        for (const folder of activeFolders) {
          try {
            const stats = await monitoringManager.addFolder({
              folderId: folder.folderId,
              path: folder.path,
              recursive: folder.recursive,
              exclusions: folder.exclusions
            });

            client.socket.emit('agent:folder:restored', {
              folderId: folder.folderId,
              success: true,
              stats
            });

            console.log(`   ✅ ${folder.path} (${stats.fileCount || 0} files)`);
            logger.info('Folder restored', {
              folderId: folder.folderId,
              path: folder.path
            });
          } catch (error) {
            console.error(`   ❌ ${folder.path}: ${error.message}`);
            logger.error('Folder restore failed', {
              folderId: folder.folderId,
              path: folder.path,
              error: error.message
            });

            client.socket.emit('agent:folder:restored', {
              folderId: folder.folderId,
              success: false,
              error: error.message
            });
          }
        }

        console.log('✅ Folder restore complete');
        console.log('');
      }

      // ⭐ Signal backend that folders are ready
      client.socket.emit('agent:folders:ready', {
        deviceId,
        folderCount: activeFolders?.length || 0,
        timestamp: Date.now()
      });

      logger.info('Sent folders:ready signal to backend', {
        folderCount: activeFolders?.length || 0
      });
    },
    onDisconnected: () => {
      logger.warn('Disconnected — event buffer will retry on reconnect');
    }
  });

  await client.connect();

  const shutdown = async (signal) => {
    logger.info(`${signal} received, shutting down...`);
    if (eventBuffer) await eventBuffer.shutdown();
    await monitoringManager.stopAll();
    await client.shutdown();
    process.exit(0);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled rejection', { reason: String(reason) });
  });

  process.on('uncaughtException', (err) => {
    logger.error('Uncaught exception', { error: err.message, stack: err.stack });
    process.exit(1);
  });
}

main().catch((err) => {
  logger.error('Fatal error', { error: err.message });
  process.exit(1);
});