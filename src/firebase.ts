import { getApp, getApps, initializeApp } from 'firebase/app';
import { getDatabase } from 'firebase/database';
import { APP_CONFIG } from './config';

export const FIREBASE_DATABASE_URL = APP_CONFIG.firebase.databaseURL;

export const firebaseApp =
  getApps().length > 0 ? getApp() : initializeApp(APP_CONFIG.firebase);

export const db = getDatabase(firebaseApp, APP_CONFIG.firebase.databaseURL);
