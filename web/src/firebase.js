import { initializeApp } from 'firebase/app';
import {
  getFirestore,
  collection,
  getDocs,
  doc,
  setDoc,
  addDoc,
} from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'qwiklabs-gcp-00-ccdff7b2d4b4.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'qwiklabs-gcp-00-ccdff7b2d4b4',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

let db = null;
if (firebaseConfig.projectId && firebaseConfig.apiKey) {
  try {
    const app = initializeApp(firebaseConfig);
    db = getFirestore(app);
  } catch (err) {
    console.warn('Firestore initialization skipped:', err);
  }
}

export { db };

export async function loadGrantsFromFirestore(fallbackGrants) {
  if (!db) return fallbackGrants;
  try {
    const snap = await getDocs(collection(db, 'grants'));
    if (snap.empty) {
      for (const g of fallbackGrants) {
        await addDoc(collection(db, 'grants'), g);
      }
      return fallbackGrants;
    }
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (err) {
    console.warn('Failed to load grants from Firestore:', err);
    return fallbackGrants;
  }
}

export async function saveGrantToFirestore(grant) {
  if (!db) return;
  try {
    await addDoc(collection(db, 'grants'), grant);
  } catch (err) {
    console.warn('Failed to save grant to Firestore:', err);
  }
}

export async function loadTractOverridesFromFirestore() {
  if (!db) return { overrides: {}, customTracts: [] };
  try {
    const snap = await getDocs(collection(db, 'tracts'));
    const overrides = {};
    const customTracts = [];
    snap.docs.forEach((d) => {
      const data = d.data();
      if (data.isCustom) {
        customTracts.push({ id: d.id, ...data });
      } else {
        overrides[d.id] = data;
      }
    });
    return { overrides, customTracts };
  } catch (err) {
    console.warn('Failed to load tract overrides from Firestore:', err);
    return { overrides: {}, customTracts: [] };
  }
}

export async function saveTractToFirestore(tractId, data) {
  if (!db) return;
  try {
    await setDoc(doc(db, 'tracts', String(tractId)), data, { merge: true });
  } catch (err) {
    console.warn('Failed to save tract to Firestore:', err);
  }
}
