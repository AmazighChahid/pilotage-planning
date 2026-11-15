// Types de l'erreur du lecteur .mpp : un code stable, un message en anglais.
export type CodeMpp = "password" | "not-ole" | "not-mpp" | "unsupported-version" | "corrupt" | "unsupported-structure";

export class MppError extends Error {
  code: CodeMpp;
  constructor(code: CodeMpp, message: string);
}
