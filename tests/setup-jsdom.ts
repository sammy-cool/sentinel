import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><html><body><div id="root"></div></body></html>', {
  url: 'http://localhost:3000',
  pretendToBeVisual: true,
});

function defineGlobal(key: string, val: any) {
  try {
    Object.defineProperty(globalThis, key, {
      value: val,
      writable: true,
      configurable: true,
    });
  } catch (_) {
    (globalThis as any)[key] = val;
  }
}

defineGlobal('window', dom.window);
defineGlobal('document', dom.window.document);
defineGlobal('HTMLElement', dom.window.HTMLElement);
defineGlobal('customElements', dom.window.customElements);
defineGlobal('HTMLInputElement', dom.window.HTMLInputElement);
defineGlobal('HTMLSelectElement', dom.window.HTMLSelectElement);
defineGlobal('HTMLTextAreaElement', dom.window.HTMLTextAreaElement);
defineGlobal('HTMLButtonElement', dom.window.HTMLButtonElement);
defineGlobal('MouseEvent', dom.window.MouseEvent);
defineGlobal('KeyboardEvent', dom.window.KeyboardEvent);
defineGlobal('Event', dom.window.Event);
defineGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => setTimeout(cb, 0));
defineGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));

// Mock global fetch for JSDOM components
defineGlobal('fetch', async () => ({
  ok: true,
  status: 200,
  json: async () => ({
    status: 'success',
    data: { logs: [], spans: [], incidents: [], errors: [], vitals: [] },
  }),
}));

// Mock localStorage
const storage: Record<string, string> = {};
defineGlobal('localStorage', {
  getItem: (key: string) => storage[key] || null,
  setItem: (key: string, value: string) => {
    storage[key] = value;
  },
  removeItem: (key: string) => {
    delete storage[key];
  },
  clear: () => {
    Object.keys(storage).forEach((k) => delete storage[k]);
  },
});
