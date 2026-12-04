function getEnv(key: string, fallback = ''): string {
  const raw = process.env[key];
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

export default async function handler(req: any, res: any) {
  try {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');

    if (String(req?.method || 'GET').toUpperCase() !== 'GET') {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const cloudName = getEnv('CLOUDINARY_CLOUD_NAME', 'dxeuzdwkz');
    const uploadPreset = getEnv('CLOUDINARY_UPLOAD_PRESET', 'Chating');
    const uploadUrl = getEnv(
      'CLOUDINARY_UPLOAD_URL',
      `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`
    );
    const firebaseApiKey = getEnv('FIREBASE_API_KEY', '');

    // Strictly non-secret public runtime configuration merged with defaults
    return res.status(200).json({
      brandName: getEnv('BRAND_NAME', 'HoneyBee'),
      adminEmail: getEnv('ADMIN_EMAIL', 'admin@honeybee.com').toLowerCase(),
      firebase: {
        authDomain: getEnv('FIREBASE_AUTH_DOMAIN', 'honeybee-a7e2d.firebaseapp.com'),
        databaseURL: getEnv(
          'FIREBASE_DATABASE_URL',
          'https://honeybee-a7e2d-default-rtdb.asia-southeast1.firebasedatabase.app'
        ),
        projectId: getEnv('FIREBASE_PROJECT_ID', 'honeybee-a7e2d'),
        storageBucket: getEnv('FIREBASE_STORAGE_BUCKET', 'honeybee-a7e2d.firebasestorage.app'),
        messagingSenderId: getEnv('FIREBASE_MESSAGING_SENDER_ID', '663299293106'),
        appId: getEnv('FIREBASE_APP_ID', '1:663299293106:web:032c6f31067f8063506eab'),
        ...(firebaseApiKey ? { apiKey: firebaseApiKey } : {}),
      },
      cloudinary: {
        cloudName,
        uploadPreset,
        uploadUrl,
      },
      oneSignal: {
        appId: getEnv('ONESIGNAL_APP_ID', 'c7217cb5-4cd0-4385-b420-08a3c8eaf73a'),
        androidChannelId: getEnv('ONESIGNAL_ANDROID_CHANNEL_ID', 'honybee_messages_high'),
      },
      defaultAiBot: {
        enabled: true,
        autoGreetOnLogin: true,
        apiBaseUrl: getEnv('AI_BOT_BASE_URL', 'https://api.groq.com/openai/v1/chat/completions'),
        model: getEnv('AI_BOT_MODEL', 'llama-3.3-70b-versatile'),
      },
    });
  } catch (err: any) {
    return res.status(500).json({
      error: typeof err?.message === 'string' && err.message ? err.message : 'Unexpected server error',
    });
  }
}
