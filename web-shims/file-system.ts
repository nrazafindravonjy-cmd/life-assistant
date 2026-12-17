// Files (photos, backups, AI models) live on the phone; the preview keeps them unavailable.
const no = () => { throw new Error('Not available in the web preview'); };
export const Paths = { document: { uri: 'web://doc/' }, cache: { uri: 'web://cache/' } };
export class File {
  uri: string; exists = false; size = 0;
  constructor(...parts: any[]) { this.uri = parts.map((p) => (typeof p === 'string' ? p : p?.uri ?? '')).join('/'); }
  get name() { return this.uri.split('/').pop() ?? ''; }
  static pickFileAsync = async () => ({ canceled: true, result: null });
  create() {} write() {} delete() {} async copy() { no(); } async bytes() { return new Uint8Array(); } text() { return ''; }
}
export class Directory {
  uri: string; exists = false;
  constructor(...parts: any[]) { this.uri = parts.map((p) => (typeof p === 'string' ? p : p?.uri ?? '')).join('/'); }
  static pickDirectoryAsync = async () => no();
  create() {} delete() {} list() { return []; } createFile() { return new File(this.uri, 'x'); }
}
export const documentDirectory = 'web://doc/';
export const getInfoAsync = async (_u: string) => ({ exists: false, size: 0 });
export const makeDirectoryAsync = async (..._a: unknown[]) => {};
export const deleteAsync = async (..._a: unknown[]) => {};
export const createDownloadResumable = (..._a: unknown[]) => ({ downloadAsync: async () => no(), pauseAsync: async () => {} });
