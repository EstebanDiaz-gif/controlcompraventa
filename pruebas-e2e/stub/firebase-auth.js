export const getAuth = () => ({ currentUser: null });
export const onAuthStateChanged = (a, cb) => { setTimeout(() => cb(window.__USER || null), 0); return () => {}; };
export const signOut = async () => {}; export const signInWithPopup = async () => { throw new Error('stub'); };
export class GoogleAuthProvider {} export const signInAnonymously = async () => ({ user: null });
export const setPersistence = async () => {}; export const browserLocalPersistence = {};
export const signInWithEmailAndPassword = async () => { throw new Error('stub'); };
export const createUserWithEmailAndPassword = async () => { throw new Error('stub'); };
export const sendPasswordResetEmail = async () => {}; export const updateProfile = async () => {};
export const signInWithRedirect = async () => {}; export const getRedirectResult = async () => null;
