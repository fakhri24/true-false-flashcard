import { 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword, 
  signInWithPopup, 
  GoogleAuthProvider, 
  signOut, 
  onAuthStateChanged 
} from "firebase/auth";
import { auth } from "./firebase.js";

/**
 * Register a new user using email and password.
 * @param {string} email 
 * @param {string} password 
 * @returns {Promise<UserCredential>}
 */
export function registerUser(email, password) {
  return createUserWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
}

/**
 * Sign in an existing user with email and password.
 * @param {string} email 
 * @param {string} password 
 * @returns {Promise<UserCredential>}
 */
export function loginUser(email, password) {
  return signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
}

/**
 * Sign in using Google OAuth Popup.
 * @returns {Promise<UserCredential>}
 */
export function loginWithGoogle() {
  const provider = new GoogleAuthProvider();
  return signInWithPopup(auth, provider);
}

/**
 * Sign out the current user session.
 * @returns {Promise<void>}
 */
export function logoutUser() {
  return signOut(auth);
}

/**
 * Listen to user auth state shifts.
 * @param {Function} callback 
 * @returns {Unsubscribe}
 */
export function observeAuthState(callback) {
  return onAuthStateChanged(auth, callback);
}
