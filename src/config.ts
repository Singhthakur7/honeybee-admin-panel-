export const APP_CONFIG = {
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
} as const;
