import { signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleAuthProvider } from './firebase.ts';

declare global {
  interface Window {
    AgriSettleXFirebaseAuth?: {
      signInWithGooglePopup: () => Promise<string>;
      signOutFirebase: () => Promise<void>;
    };
  }
}

window.AgriSettleXFirebaseAuth = {
  signInWithGooglePopup: async () => {
    const credential = await signInWithPopup(auth, googleAuthProvider);
    return await credential.user.getIdToken();
  },
  signOutFirebase: async () => {
    await signOut(auth).catch(() => {});
  },
};
