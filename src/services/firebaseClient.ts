import {
  deleteApp,
  getApp,
  getApps,
  initializeApp,
  type FirebaseApp,
} from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  messagingSenderId: string;
  appId: string;
}

const RUNTIME_CONFIG_KEY = 'solonexos_firebase_config_v1';

function hashConfig(cfg: FirebaseWebConfig): string {
  const str = JSON.stringify([
    cfg.apiKey,
    cfg.authDomain,
    cfg.projectId,
    cfg.messagingSenderId,
    cfg.appId,
  ]);
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return hash.toString(36);
}

export function getEnvFirebaseConfig(): FirebaseWebConfig | null {
  const apiKey = (import.meta.env.VITE_FIREBASE_API_KEY ?? '').trim();
  const authDomain = (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? '').trim();
  const projectId = (import.meta.env.VITE_FIREBASE_PROJECT_ID ?? '').trim();
  const messagingSenderId = (
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? ''
  ).trim();
  const appId = (import.meta.env.VITE_FIREBASE_APP_ID ?? '').trim();

  if (!apiKey || !authDomain || !projectId || !appId) {
    return null;
  }
  return { apiKey, authDomain, projectId, messagingSenderId, appId };
}

export function getRuntimeFirebaseConfig(): FirebaseWebConfig | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(RUNTIME_CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FirebaseWebConfig>;
    if (
      !parsed.apiKey?.trim() ||
      !parsed.authDomain?.trim() ||
      !parsed.projectId?.trim() ||
      !parsed.appId?.trim()
    ) {
      return null;
    }
    return {
      apiKey: parsed.apiKey.trim(),
      authDomain: parsed.authDomain.trim(),
      projectId: parsed.projectId.trim(),
      messagingSenderId: (parsed.messagingSenderId ?? '').trim(),
      appId: parsed.appId.trim(),
    };
  } catch {
    return null;
  }
}

export function getActiveFirebaseConfig(): {
  config: FirebaseWebConfig | null;
  source: 'env' | 'localStorage' | 'none';
} {
  const envCfg = getEnvFirebaseConfig();
  if (envCfg) return { config: envCfg, source: 'env' };
  const lsCfg = getRuntimeFirebaseConfig();
  if (lsCfg) return { config: lsCfg, source: 'localStorage' };
  return { config: null, source: 'none' };
}

export function isFirebaseConfigured(): boolean {
  return getActiveFirebaseConfig().config !== null;
}

export function saveRuntimeFirebaseConfig(config: FirebaseWebConfig): void {
  if (
    !config.apiKey.trim() ||
    !config.authDomain.trim() ||
    !config.projectId.trim() ||
    !config.appId.trim()
  ) {
    throw new Error(
      'กรุณากรอก apiKey, authDomain, projectId และ appId ให้ครบถ้วน',
    );
  }
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(
    RUNTIME_CONFIG_KEY,
    JSON.stringify({
      apiKey: config.apiKey.trim(),
      authDomain: config.authDomain.trim(),
      projectId: config.projectId.trim(),
      messagingSenderId: config.messagingSenderId.trim(),
      appId: config.appId.trim(),
    }),
  );
}

export function clearRuntimeFirebaseConfig(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(RUNTIME_CONFIG_KEY);
}

export interface FirebaseServices {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
}

export function getFirebaseServices(): FirebaseServices | null {
  const { config } = getActiveFirebaseConfig();
  if (!config) return null;

  const appName = `solonexos-${config.projectId}-${hashConfig(config)}`;
  const apps = getApps();
  // Dispose any stale solonexos app with different credentials
  for (const existingApp of apps) {
    if (
      existingApp.name.startsWith('solonexos-') &&
      existingApp.name !== appName
    ) {
      void deleteApp(existingApp).catch(() => {});
    }
  }

  const existing = apps.find((a) => a.name === appName);
  const app = existing ?? initializeApp(config, appName);
  const auth = getAuth(app);

  let db: Firestore;
  if (existing) {
    db = getFirestore(app);
  } else {
    try {
      db = initializeFirestore(app, {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
        ignoreUndefinedProperties: true,
      });
    } catch {
      try {
        db = initializeFirestore(app, { ignoreUndefinedProperties: true });
      } catch {
        db = getFirestore(app);
      }
    }
  }

  return { app, auth, db };
}

export { getApp };
