import { getCommandHandler } from './registry.js';
import { logger } from '../logging/logger.js';

export function registerCommandRouter({ socket, monitoringManager, onFileEvent }) {
  socket.on('agent:command', async (payload) => {
    const { commandId, commandType, args } = payload || {};

    if (!commandId || !commandType) {
      logger.warn('Invalid command payload');
      return;
    }

    logger.info('Command received', { commandType, commandId });

    const entry = getCommandHandler(commandType);
    if (!entry) {
      socket.emit('agent:command:result', {
        commandId,
        status: 'error',
        error: {
          code: 'COMMAND_NOT_ALLOWED',
          message: `Command '${commandType}' is not allowed`
        }
      });
      return;
    }

    try {
      const data = await entry.handler({
        args,
        monitoringManager,
        onFileEvent
      });

      socket.emit('agent:command:result', {
        commandId,
        status: 'success',
        data
      });
    } catch (error) {
      logger.error('Command failed', {
        commandType,
        commandId,
        error: error.message
      });
      socket.emit('agent:command:result', {
        commandId,
        status: 'error',
        error: {
          code: 'COMMAND_FAILED',
          message: error.message
        }
      });
    }
  });
}