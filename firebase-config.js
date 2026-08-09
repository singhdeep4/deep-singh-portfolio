// firebase-config.js
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-app.js";
import { getAuth, GoogleAuthProvider } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";
import { getStorage } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-storage.js";

// TODO: Replace this entire object with your Firebase project configuration
// Go to Firebase Console -> Project Settings -> General -> Web App to get this
const firebaseConfig = {
  apiKey: "AIzaSyDWsbzFxZDTURnuWhrT1vMa9cD07uBctHM",
  authDomain: "deepsingh-portfolio.firebaseapp.com",
  projectId: "deepsingh-portfolio",
  storageBucket: "deepsingh-portfolio.firebasestorage.app",
  messagingSenderId: "1066860768096",
  appId: "1:1066860768096:web:7461b83af800ef5bd34c05",
  measurementId: "G-CP518X4XQR"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Firebase services
export const auth = getAuth(app);
export const provider = new GoogleAuthProvider();
export const db = getFirestore(app);
export const storage = getStorage(app);
