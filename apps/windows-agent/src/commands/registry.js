import { handleFolderAdd } from './handlers/folderAdd.js';
import { handleFolderRemove } from './handlers/folderRemove.js';
import { handleFileRename } from './handlers/fileRename.js';
import { handleFileDelete } from './handlers/fileDelete.js';
import { handleFileCreate } from './handlers/fileCreate.js';
import { handleFileCopy } from './handlers/fileCopy.js';
import { handleFileMove } from './handlers/fileMove.js';
import { handleFileRead } from './handlers/fileRead.js';
import { handleFileWrite } from './handlers/fileWrite.js';
import { handleFileUpload } from './handlers/fileUpload.js';
import { handleFileDownload } from './handlers/fileDownload.js';
import { handleFileStream } from './handlers/fileStream.js';
import { handleQuarantineList } from './handlers/quarantineList.js';
import { handleQuarantineRestore } from './handlers/quarantineRestore.js';
import { handleFileLock } from './handlers/fileLock.js';
import { handleFileUnlock } from './handlers/fileUnlock.js';
import { handleFileHide } from './handlers/fileHide.js';
import { handleFileUnhide } from './handlers/fileUnhide.js';

export const COMMAND_REGISTRY = {
  'folder.add': { handler: handleFolderAdd, destructive: false },
  'folder.remove': { handler: handleFolderRemove, destructive: false },
  'file.rename': { handler: handleFileRename, destructive: false },
  'file.delete': { handler: handleFileDelete, destructive: true },
  'file.create': { handler: handleFileCreate, destructive: false },
  'file.copy': { handler: handleFileCopy, destructive: false },
  'file.move': { handler: handleFileMove, destructive: false },
  'file.read': { handler: handleFileRead, destructive: false },
  'file.write': { handler: handleFileWrite, destructive: false },
  'file.upload': { handler: handleFileUpload, destructive: false },
  'file.download': { handler: handleFileDownload, destructive: false },
  'file.stream': { handler: handleFileStream, destructive: false },
  'quarantine.list': { handler: handleQuarantineList, destructive: false },
  'quarantine.restore': { handler: handleQuarantineRestore, destructive: false },
  'file.lock': { handler: handleFileLock, destructive: false },
  'file.unlock': { handler: handleFileUnlock, destructive: false },
  'file.hide': { handler: handleFileHide, destructive: false },
  'file.unhide': { handler: handleFileUnhide, destructive: false }
};

export function getCommandHandler(commandType) {
  return COMMAND_REGISTRY[commandType] || null;
}