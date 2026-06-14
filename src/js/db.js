import { 
  collection, 
  doc, 
  getDocs, 
  getDoc, 
  setDoc, 
  addDoc, 
  updateDoc, 
  serverTimestamp,
  writeBatch,
  query,
  orderBy,
  limit
} from "firebase/firestore";
import { db } from "./firebase.js";
import questionData from "../../data-soal.json";

// LocalStorage Keys
const LOCAL_DECKS_KEY = "tf_flashcards_decks";
const LOCAL_CARDS_PREFIX = "tf_flashcards_cards_";
const seedTopics = questionData.topics || [];

function getDeckDocument(deck, index) {
  const { id, cards = [], ...deckData } = deck;
  return {
    ...deckData,
    cardCount: cards.length,
    order: index
  };
}

function getCardDocument(card) {
  const { id, ...cardData } = card;
  return cardData;
}

async function commitWriteOperations(operations) {
  const chunkSize = 450;

  for (let i = 0; i < operations.length; i += chunkSize) {
    const batch = writeBatch(db);
    const chunk = operations.slice(i, i + chunkSize);

    chunk.forEach((operation) => {
      if (operation.type === "delete") {
        batch.delete(operation.ref);
      } else {
        batch.set(operation.ref, operation.data);
      }
    });

    await batch.commit();
  }
}

async function buildSeedCleanupOperations(deckSnapshot) {
  const operations = [];

  for (const deckDoc of deckSnapshot.docs) {
    const cardsSnapshot = await getDocs(collection(db, "decks", deckDoc.id, "cards"));

    cardsSnapshot.forEach((cardDoc) => {
      operations.push({ type: "delete", ref: cardDoc.ref });
    });

    operations.push({ type: "delete", ref: deckDoc.ref });
  }

  return operations;
}

/**
 * Creates a compact fingerprint so edited local question data triggers a re-seed.
 * @returns {string}
 */
export function getQuestionDataFingerprint() {
  const text = JSON.stringify(seedTopics);
  let hash = 0;

  for (let i = 0; i < text.length; i++) {
    hash = ((hash << 5) - hash + text.charCodeAt(i)) | 0;
  }

  return `${seedTopics.length}:${text.length}:${hash >>> 0}_v3`;
}

/**
 * Fetch all available decks from Firestore or local cache.
 * @returns {Promise<Array>} List of decks
 */
export async function fetchDecks() {
  try {
    // If online, retrieve from Firestore and update cache
    const querySnapshot = await getDocs(collection(db, "decks"));
    const decks = [];
    querySnapshot.forEach((doc) => {
      decks.push({ id: doc.id, ...doc.data() });
    });
    
    // Sort decks based on topicOrder first, and then order within topic
    decks.sort((a, b) => {
      const topicOrderA = a.topicOrder !== undefined ? a.topicOrder : 0;
      const topicOrderB = b.topicOrder !== undefined ? b.topicOrder : 0;
      if (topicOrderA !== topicOrderB) {
        return topicOrderA - topicOrderB;
      }
      const orderA = a.order !== undefined ? a.order : 0;
      const orderB = b.order !== undefined ? b.order : 0;
      return orderA - orderB;
    });
    
    // Save to local cache
    localStorage.setItem(LOCAL_DECKS_KEY, JSON.stringify(decks));
    return decks;
  } catch (error) {
    console.warn("Failed to fetch decks from Firestore, loading from local cache:", error);
    const cached = localStorage.getItem(LOCAL_DECKS_KEY);
    return cached ? JSON.parse(cached) : [];
  }
}

/**
 * Fetch all cards for a specific deck.
 * @param {string} deckId 
 * @returns {Promise<Array>} List of cards
 */
export async function fetchCards(deckId) {
  try {
    const cardsRef = collection(db, "decks", deckId, "cards");
    const querySnapshot = await getDocs(cardsRef);
    const cards = [];
    querySnapshot.forEach((doc) => {
      cards.push({ id: doc.id, ...doc.data() });
    });
    
    // Save to local cache
    localStorage.setItem(`${LOCAL_CARDS_PREFIX}${deckId}`, JSON.stringify(cards));
    return cards;
  } catch (error) {
    console.warn(`Failed to fetch cards for deck ${deckId}, loading from cache:`, error);
    const cached = localStorage.getItem(`${LOCAL_CARDS_PREFIX}${deckId}`);
    return cached ? JSON.parse(cached) : [];
  }
}

/**
 * Save a study session attempt to Firestore.
 * @param {Object} sessionData 
 * @returns {Promise<string>} Created session document ID
 */
export async function saveSession(sessionData) {
  const docRef = await addDoc(collection(db, "sessions"), {
    ...sessionData,
    timestamp: serverTimestamp()
  });
  return docRef.id;
}

/**
 * Fetch recent study sessions for the admin dashboard.
 * @param {number} maxResults
 * @returns {Promise<Array>} Ordered list of session documents
 */
export async function fetchAdminSessions(maxResults = 100) {
  const sessionsQuery = query(
    collection(db, "sessions"),
    orderBy("timestamp", "desc"),
    limit(maxResults)
  );
  const querySnapshot = await getDocs(sessionsQuery);

  return querySnapshot.docs.map((sessionDoc) => ({
    id: sessionDoc.id,
    ...sessionDoc.data()
  }));
}

/**
 * Update the user's cumulative score stats in Firestore.
 * @param {string} userId 
 * @param {number} additionalScore 
 * @param {number} attemptedCount 
 * @param {number} correctCount 
 */
export async function updateUserStats(userId, deckId, scorePercent, additionalScore, attemptedCount, correctCount) {
  const userRef = doc(db, "users", userId);
  try {
    const docSnap = await getDoc(userRef);
    if (docSnap.exists()) {
      const data = docSnap.data();
      const currentStats = data.stats || { totalScore: 0, sessionsCompleted: 0, totalCorrect: 0, totalAttempted: 0 };
      const currentDeckScores = data.deckScores || {};
      
      const newScore = Math.max(currentDeckScores[deckId] || 0, scorePercent);
      
      await updateDoc(userRef, {
        stats: {
          totalScore: (currentStats.totalScore || 0) + additionalScore,
          sessionsCompleted: (currentStats.sessionsCompleted || 0) + 1,
          totalCorrect: (currentStats.totalCorrect || 0) + correctCount,
          totalAttempted: (currentStats.totalAttempted || 0) + attemptedCount
        },
        deckScores: {
          ...currentDeckScores,
          [deckId]: newScore
        },
        lastActive: serverTimestamp()
      });
    } else {
      // Initialize profile
      await setDoc(userRef, {
        stats: {
          totalScore: additionalScore,
          sessionsCompleted: 1,
          totalCorrect: correctCount,
          totalAttempted: attemptedCount
        },
        deckScores: {
          [deckId]: scorePercent
        },
        createdAt: serverTimestamp(),
        lastActive: serverTimestamp()
      });
    }
  } catch (error) {
    console.error("Failed to update user stats in Firestore:", error);
  }
}

/**
 * Fetch profile data for a specific user.
 * @param {string} userId 
 * @returns {Promise<Object|null>} User document
 */
export async function getUserProfile(userId) {
  const userRef = doc(db, "users", userId);
  const docSnap = await getDoc(userRef);
  return docSnap.exists() ? docSnap.data() : null;
}

/**
 * Seeds Firestore database with Indonesian mathematics flashcards.
 * @param {boolean} force - If true, overwrites existing decks/cards even if already seeded.
 */
export async function seedDatabaseIfEmpty(force = false) {
  try {
    const querySnapshot = await getDocs(collection(db, "decks"));
    if (!querySnapshot.empty && !force) {
      console.log("Database already seeded with decks.");
      return;
    }

    if (seedTopics.length === 0) {
      console.warn("No question data found in data-soal.json.");
      return;
    }
    
    console.log("Seeding/updating Firestore from data-soal.json...");
    const operations = [];

    if (force && !querySnapshot.empty) {
      operations.push(...await buildSeedCleanupOperations(querySnapshot));
    }
    
    seedTopics.forEach((topic, topicIndex) => {
      const decks = topic.decks || [];
      decks.forEach((deck, deckIndex) => {
        const cards = deck.cards || [];
        const deckRef = doc(db, "decks", deck.id);
        
        const deckDoc = {
          ...getDeckDocument(deck, deckIndex),
          topicId: topic.id,
          topicTitle: topic.title,
          topicDescription: topic.description,
          topicOrder: topicIndex
        };
        
        operations.push({ type: "set", ref: deckRef, data: deckDoc });

        cards.forEach((card, cardIndex) => {
          const cardId = card.id || `card_${cardIndex + 1}`;
          const cardRef = doc(db, "decks", deck.id, "cards", cardId);
          operations.push({ type: "set", ref: cardRef, data: getCardDocument(card) });
        });
      });
    });

    await commitWriteOperations(operations);
    console.log("Seeding complete!");
  } catch (error) {
    console.error("Error seeding database:", error);
  }
}
