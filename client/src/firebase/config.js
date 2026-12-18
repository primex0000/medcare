import { initializeApp } from 'firebase/app';
import { getAnalytics, isSupported } from 'firebase/analytics';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyAjgQchrHIN-X3TGFZIiWl7yKA-FPGKUG8',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'medcare-ec0c0.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'medcare-ec0c0',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'medcare-ec0c0.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '168987625796',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:168987625796:web:12ac02526f177798b32f11',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || 'G-J9NPKVGCCX',
};

export const firebaseApp = initializeApp(firebaseConfig);
export const firebaseAuth = getAuth(firebaseApp);
export const firestoreDb = getFirestore(firebaseApp);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export let firebaseAnalytics = null;
if (typeof window !== 'undefined') {
  isSupported()
    .then((supported) => {
      if (supported) {
        firebaseAnalytics = getAnalytics(firebaseApp);
      }
    })
    .catch(() => {});
}
