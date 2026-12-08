export function mockFileSystem() {
  const { Buffer } = jest.requireActual('node:buffer');
  const files = new Map<string, Uint8Array>();
  class Directory {
    uri: string;
    exists = true;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/');
    }
    create() {}
    delete() {
      for (const key of files.keys()) if (key.startsWith(this.uri)) files.delete(key);
    }
    list() {
      return [...files.keys()]
        .filter(
          (key) => key.startsWith(`${this.uri}/`) && !key.slice(this.uri.length + 1).includes('/'),
        )
        .map((key) => new File(key));
    }
  }
  class File {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/');
    }
    get name() {
      return this.uri.slice(this.uri.lastIndexOf('/') + 1);
    }
    get exists() {
      return files.has(this.uri);
    }
    get size() {
      return files.get(this.uri)?.length ?? 0;
    }
    async bytes() {
      if (!this.exists) throw Error();
      return files.get(this.uri)!;
    }
    async base64() {
      return Buffer.from(await this.bytes()).toString('base64');
    }
    write(value: string | Uint8Array, options?: { encoding: 'base64' }) {
      files.set(
        this.uri,
        typeof value === 'string' ? Buffer.from(value, options?.encoding) : Buffer.from(value),
      );
    }
    delete() {
      files.delete(this.uri);
    }
    move(target: File) {
      files.set(target.uri, files.get(this.uri)!);
      this.delete();
    }
  }
  return {
    File,
    Directory,
    Paths: { document: 'file:///documents', cache: 'file:///cache' },
    files,
  };
}
export function mockSecureStore() {
  const values = new Map();
  return {
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'device',
    getItemAsync: jest.fn(async (key) => values.get(key)),
    setItemAsync: jest.fn(async (key, value) => {
      values.set(key, value);
    }),
    values,
  };
}
export function mockCrypto() {
  const { Buffer } = jest.requireActual('node:buffer');
  const crypto = jest.requireActual('node:crypto');
  return {
    randomUUID: () => crypto.randomUUID(),
    AESEncryptionKey: {
      generate: async () => ({ encoded: async () => crypto.randomBytes(32).toString('hex') }),
      import: async (key: string) => Buffer.from(key, 'hex'),
    },
    AESSealedData: { fromCombined: (bytes: Uint8Array) => bytes },
    aesEncryptAsync: async (bytes: Uint8Array, key: Uint8Array) => {
      const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
      const encrypted = Buffer.concat([
        iv,
        cipher.update(bytes),
        cipher.final(),
        cipher.getAuthTag(),
      ]);
      return { combined: async () => encrypted };
    },
    aesDecryptAsync: async (bytes: Uint8Array, key: Uint8Array) => {
      const cipher = crypto.createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12));
      cipher.setAuthTag(bytes.subarray(-16));
      return Buffer.concat([cipher.update(bytes.subarray(12, -16)), cipher.final()]);
    },
  };
}
