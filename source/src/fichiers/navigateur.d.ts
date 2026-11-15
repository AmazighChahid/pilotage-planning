// Parties de l'API File System Access présentes dans Edge mais absentes des déclarations DOM de TypeScript.

interface TypeFichierChoisi {
  description: string;
  accept: Record<string, string[]>;
}

interface Window {
  showSaveFilePicker(options?: { suggestedName?: string; types?: TypeFichierChoisi[]; excludeAcceptAllOption?: boolean }): Promise<FileSystemFileHandle>;
  showOpenFilePicker(options?: { types?: TypeFichierChoisi[]; multiple?: boolean; excludeAcceptAllOption?: boolean }): Promise<FileSystemFileHandle[]>;
}

interface FileSystemHandle {
  queryPermission(options?: { mode?: "read" | "readwrite" }): Promise<PermissionState>;
  requestPermission(options?: { mode?: "read" | "readwrite" }): Promise<PermissionState>;
}

interface DataTransferItem {
  getAsFileSystemHandle?(): Promise<FileSystemHandle | null>;
}
