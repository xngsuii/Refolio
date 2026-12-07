import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';

// These values are public by design (they ship in the site's JS).
// Access is protected by Firebase Auth + the security rules in firestore.rules.
// No Firebase Storage: images are stored inside Firestore (see PLAN.md) so the free Spark plan is enough.
const firebaseConfig = {
  apiKey: 'AIzaSyCc3_gWSST_CTrxVsWPQrkU95Z3YdxZspc',
  authDomain: 'design-archive-7e092.firebaseapp.com',
  projectId: 'design-archive-7e092',
  storageBucket: 'design-archive-7e092.firebasestorage.app',
  messagingSenderId: '679804657626',
  appId: '1:679804657626:web:c22c9547a8f4513b6b2ae3',
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app); // stays signed in on this browser (local persistence is the web default)
// Persistent cache: documents (incl. images) already seen are kept in the browser (IndexedDB),
// so revisits don't re-download them or use up the daily read quota.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});
