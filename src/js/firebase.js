import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore, enableIndexedDbPersistence } from "firebase/firestore";

// Firebase configuration for true-false-flashcard
const firebaseConfig = {
  apiKey: "AIzaSyA0cLfoDDPEcZvSWYXEunQ90947I8iIaeU",
  authDomain: "tf-flashcard-edu-925.firebaseapp.com",
  projectId: "tf-flashcard-edu-925",
  storageBucket: "tf-flashcard-edu-925.firebasestorage.app",
  messagingSenderId: "1070826019115",
  appId: "1:1070826019115:web:27df0523cf8084bfc7cd6e"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// Enable Firestore offline persistence
enableIndexedDbPersistence(db).catch((err) => {
  if (err.code === 'failed-precondition') {
    // Multiple tabs open, persistence can only be enabled in one tab at a time.
    console.warn("Firestore persistence failed-precondition (multiple tabs open)");
  } else if (err.code === 'unimplemented') {
    // The current browser does not support all of the features required to enable persistence
    console.warn("Firestore persistence unimplemented in this browser");
  } else {
    console.error("Firestore persistence error:", err);
  }
});

export { app, auth, db };
