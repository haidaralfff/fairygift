import type { FirebaseApp } from "firebase/app";
import type { Auth, User } from "firebase/auth";

declare module "firebase/app" {
  export function initializeApp(options: object, name?: string): FirebaseApp;
  export function getApps(): FirebaseApp[];
  export function getApp(name?: string): FirebaseApp;
  export type { FirebaseApp };
}

declare module "firebase/auth" {
  export function getAuth(app?: FirebaseApp): Auth;
  export function signInWithEmailAndPassword(auth: Auth, email: string, password: string): Promise<{ user: User }>;
  export function createUserWithEmailAndPassword(auth: Auth, email: string, password: string): Promise<{ user: User }>;
  export function signOut(auth: Auth): Promise<void>;
  export function onAuthStateChanged(auth: Auth, nextOrObserver: (user: User | null) => void): () => void;
  export function updateProfile(user: User, profile: { displayName?: string; photoURL?: string }): Promise<void>;
  export function sendPasswordResetEmail(auth: Auth, email: string): Promise<void>;
  export type { Auth, User };
}

declare module "firebase/firestore" {
  export function getFirestore(app?: FirebaseApp): object;
  export function collection(db: Firestore, path: string): object;
  export function doc(db: Firestore, path: string, ...pathSegments: string[]): object;
  export function getDoc(docRef: object): Promise<object>;
  export function getDocs(query: object): Promise<object>;
  export function setDoc(docRef: object, data: object, options?: { merge?: boolean }): Promise<void>;
  export function updateDoc(docRef: object, data: object): Promise<void>;
  export function deleteDoc(docRef: object): Promise<void>;
  export function query(...args: object[]): object;
  export function where(fieldPath: string, op: string, value: unknown): object;
  export function orderBy(fieldPath: string, direction?: "asc" | "desc"): object;
  export function limit(limit: number): object;
  export function startAfter(docSnapshot: object): object;
  export function onSnapshot(query: object, callback: (snapshot: object) => void): () => void;
  export function writeBatch(db: object): object;
  export function runTransaction(db: object, updateFunction: (transaction: object) => Promise<unknown>): Promise<unknown>;
  export function serverTimestamp(): object;
  export function increment(value: number): object;
  export function arrayUnion(...elements: unknown[]): object;
  export function arrayRemove(...elements: unknown[]): object;
}

declare module "firebase/storage" {
  export function getStorage(app?: FirebaseApp): object;
  export function ref(storage: object, path: string): object;
  export function uploadBytes(resStorageRef: object, data: unknown): Promise<object>;
  export function getDownloadURL(ref: object): Promise<string>;
  export function deleteObject(ref: object): Promise<void>;
}

declare module "firebase/admin" {
  export function initializeApp(options?: object): object;
  export function getApps(): object[];
  export function getApp(name?: string): object;
  export namespace credential {
    export function cert(serviceAccount: object): object;
    export function applicationDefault(): object;
  }
  export const auth: object;
  export const firestore: object;
  export const storage: object;
}
