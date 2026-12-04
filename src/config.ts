export interface RuntimeAppConfig {
  brandName: string;
  adminEmail: string;
  firebase: {
    apiKey?: string;
    authDomain: string;
    databaseURL: string;
    projectId: string;
    storageBucket: string;
    messagingSenderId: string;
    appId: string;
  };
  cloudinary: {
    cloudName: string;
    uploadPreset: string;
    uploadUrl: string;
  };
  oneSignal: {
    appId: string;
    androidChannelId: string;
    endpoint: string;
  };
  defaultAiBot: {
    enabled: boolean;
    autoGreetOnLogin: boolean;
    apiBaseUrl: string;
    model: string;
  };
}

export const APP_CONFIG: RuntimeAppConfig = {
  brandName: 'HoneyBee',
  adminEmail: 'admin@honeybee.com',
  firebase: {
    authDomain: 'honeybee-a7e2d.firebaseapp.com',
    databaseURL: 'https://honeybee-a7e2d-default-rtdb.asia-southeast1.firebasedatabase.app',
    projectId: 'honeybee-a7e2d',
    storageBucket: 'honeybee-a7e2d.firebasestorage.app',
    messagingSenderId: '663299293106',
    appId: '1:663299293106:web:032c6f31067f8063506eab',
  },
  cloudinary: {
    cloudName: 'dxeuzdwkz',
    uploadPreset: 'Chating',
    uploadUrl: 'https://api.cloudinary.com/v1_1/dxeuzdwkz/image/upload',
  },
  oneSignal: {
    appId: 'c7217cb5-4cd0-4385-b420-08a3c8eaf73a',
    androidChannelId: 'honybee_messages_high',
    endpoint: 'https://api.onesignal.com/notifications',
  },
  defaultAiBot: {
    enabled: true,
    autoGreetOnLogin: true,
    apiBaseUrl: 'https://api.groq.com/openai/v1/chat/completions',
    model: 'llama-3.3-70b-versatile',
  },
};

let runtimeConfig: RuntimeAppConfig = APP_CONFIG;
let publicConfigPromise: Promise<RuntimeAppConfig> | null = null;
const listeners = new Set<(cfg: RuntimeAppConfig) => void>();

export function getRuntimeConfig(): RuntimeAppConfig {
  return runtimeConfig;
}

export function subscribeRuntimeConfig(listener: (cfg: RuntimeAppConfig) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function loadRuntimePublicConfig(): Promise<RuntimeAppConfig> {
  if (publicConfigPromise) return publicConfigPromise;

  publicConfigPromise = (async () => {
    try {
      const res = await fetch('/api/public-config', {
        headers: { Accept: 'application/json' },
      });
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('application/json')) {
        return runtimeConfig;
      }
      const data = (await res.json()) as Partial<RuntimeAppConfig>;
      runtimeConfig = {
        brandName: typeof data.brandName === 'string' && data.brandName.trim()
          ? data.brandName.trim()
          : APP_CONFIG.brandName,
        adminEmail: typeof data.adminEmail === 'string' && data.adminEmail.trim()
          ? data.adminEmail.trim()
          : APP_CONFIG.adminEmail,
        firebase: {
          ...APP_CONFIG.firebase,
          ...(data.firebase && typeof data.firebase === 'object' ? data.firebase : {}),
        },
        cloudinary: {
          ...APP_CONFIG.cloudinary,
          ...(data.cloudinary && typeof data.cloudinary === 'object' ? data.cloudinary : {}),
        },
        oneSignal: {
          ...APP_CONFIG.oneSignal,
          ...(data.oneSignal && typeof data.oneSignal === 'object' ? data.oneSignal : {}),
        },
        defaultAiBot: {
          ...APP_CONFIG.defaultAiBot,
          ...(data.defaultAiBot && typeof data.defaultAiBot === 'object' ? data.defaultAiBot : {}),
        },
      };
      if (typeof document !== 'undefined' && runtimeConfig.brandName) {
        document.title = `${runtimeConfig.brandName} Admin`;
      }
      listeners.forEach((fn) => fn(runtimeConfig));
    } catch {
      // Graceful fallback to APP_CONFIG defaults when offline
    }
    return runtimeConfig;
  })();

  return publicConfigPromise;
}
