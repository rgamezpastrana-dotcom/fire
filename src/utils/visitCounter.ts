import {
  doc,
  getDoc,
  increment,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';

const VISIT_DOC_PATH = 'siteStats/visits';
const SESSION_FLAG_KEY = 'pncp_atlas_visit_recorded_v1';

let inFlightVisitPromise: Promise<number> | null = null;

/**
 * Records a visit once per browser session via an atomic Firestore transaction
 * on `/siteStats/visits` and returns the up-to-date global visit count.
 */
export function recordAndFetchVisitCount(): Promise<number> {
  if (inFlightVisitPromise) {
    return inFlightVisitPromise;
  }

  inFlightVisitPromise = (async () => {
    const visitRef = doc(db, 'siteStats', 'visits');

    let alreadyCounted = false;
    try {
      alreadyCounted = window.sessionStorage.getItem(SESSION_FLAG_KEY) === '1';
    } catch {
      alreadyCounted = false;
    }

    if (alreadyCounted) {
      try {
        const snap = await getDoc(visitRef);
        if (snap.exists()) {
          const val = Number(snap.data().totalVisits);
          return Number.isFinite(val) && val >= 0 ? val : 0;
        }
      } catch (error) {
        inFlightVisitPromise = null;
        handleFirestoreError(error, OperationType.GET, VISIT_DOC_PATH);
      }
    }

    try {
      const updatedCount = await runTransaction(db, async (tx) => {
        const snap = await tx.get(visitRef);
        if (!snap.exists()) {
          tx.set(visitRef, {
            totalVisits: 1,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          return 1;
        }

        const current = Number(snap.data().totalVisits);
        const safeCurrent = Number.isFinite(current) && current >= 1 ? Math.floor(current) : 1;
        tx.update(visitRef, {
          totalVisits: increment(1),
          updatedAt: serverTimestamp(),
        });
        return safeCurrent + 1;
      });

      try {
        window.sessionStorage.setItem(SESSION_FLAG_KEY, '1');
      } catch {
        // Ignore storage restrictions in private browsing contexts
      }

      return updatedCount;
    } catch (error) {
      inFlightVisitPromise = null;
      handleFirestoreError(error, OperationType.WRITE, VISIT_DOC_PATH);
    }
  })();

  return inFlightVisitPromise;
}
