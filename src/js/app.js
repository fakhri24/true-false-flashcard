import state from "./state.js";
import { observeAuthState } from "./auth.js";
import { fetchAdminSessions, fetchDecks, getQuestionDataFingerprint, getUserProfile, seedDatabaseIfEmpty } from "./db.js";
import { setupEventListeners, showAdminView, showAuthView, showDashboardView, showLoadingView } from "./ui.js";

const ADMIN_EMAIL = "admin@gmail.com";

/**
 * Local question data fingerprint. When data-soal.json changes, Firestore is
 * re-seeded once and stale local deck/card cache is cleared.
 */
const SEED_FINGERPRINT_KEY = "tf_flashcards_seed_fingerprint";

/**
 * Clears stale localStorage card/deck caches so fresh data is fetched.
 */
function clearLocalCache() {
  const keysToRemove = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith("tf_flashcards_")) {
      keysToRemove.push(key);
    }
  }
  keysToRemove.forEach(k => localStorage.removeItem(k));
}

/**
 * Controller callback to refresh the main dashboard views.
 */
async function refreshDashboard() {
  if (!state.currentUser) return;
  
  try {
    // Wrap seeding in its own try/catch to prevent blocking app load if database connection fails
    try {
      const currentFingerprint = getQuestionDataFingerprint();
      const storedFingerprint = localStorage.getItem(SEED_FINGERPRINT_KEY);
      const needsReseed = storedFingerprint !== currentFingerprint;

      if (needsReseed) {
        clearLocalCache();
        await seedDatabaseIfEmpty(true);
        localStorage.setItem(SEED_FINGERPRINT_KEY, currentFingerprint);
      } else {
        await seedDatabaseIfEmpty();
      }
    } catch (seedErr) {
      console.warn("Seeding database skipped or failed:", seedErr);
    }

    // Fetch deck items and student statistics independently to handle offline scenarios gracefully
    let decks = [];
    try {
      decks = await fetchDecks();
    } catch (deckErr) {
      console.error("Failed to fetch decks:", deckErr);
    }

    let profile = null;
    try {
      profile = await getUserProfile(state.currentUser.uid);
    } catch (profileErr) {
      console.error("Failed to fetch user profile:", profileErr);
    }
    
    // Group decks by topicId to form topics list
    const topicsMap = new Map();
    decks.forEach(deck => {
      const topicId = deck.topicId || "lainnya";
      const topicTitle = deck.topicTitle || deck.category || "Materi Lain";
      const topicDescription = deck.topicDescription || "";
      const topicOrder = deck.topicOrder !== undefined ? deck.topicOrder : 999;
      
      if (!topicsMap.has(topicId)) {
        topicsMap.set(topicId, {
          id: topicId,
          title: topicTitle,
          description: topicDescription,
          order: topicOrder,
          decks: []
        });
      }
      topicsMap.get(topicId).decks.push(deck);
    });

    const topics = Array.from(topicsMap.values()).sort((a, b) => a.order - b.order);
    state.setTopics(topics);
    state.setDecks(decks);
    showDashboardView(decks, profile);
  } catch (err) {
    console.error("Dashboard refresh error:", err);
    // Absolute fallback: switch to dashboard even if unexpected error occurs
    showDashboardView([], null);
  }
}

/**
 * Controller callback to load the admin-only session report.
 */
async function refreshAdminDashboard() {
  if (!state.currentUser || state.currentUser.email !== ADMIN_EMAIL) return;

  try {
    const sessions = await fetchAdminSessions();
    showAdminView(sessions);
  } catch (err) {
    console.error("Admin dashboard refresh error:", err);
    showAdminView([], "Gagal memuat data sesi. Pastikan rules Firestore sudah dideploy.");
  }
}

/**
 * Initialize application lifecycle bindings
 */
function initApp() {
  // Define controller functions for UI modules
  const controllers = {
    refreshDashboard,
    refreshAdminDashboard
  };
  
  // Set up click, keyboard, and submit listeners
  setupEventListeners(controllers);
  
  // Observe changes in authentication state
  observeAuthState(async (user) => {
    if (user) {
      // User logged in — show loading immediately
      state.setUser(user);
      showLoadingView();
      if (user.email === ADMIN_EMAIL) {
        await refreshAdminDashboard();
      } else {
        await refreshDashboard();
      }
    } else {
      // User signed out — clear cached data and reset state
      clearLocalCache();
      state.reset();
      showAuthView();
    }
  });
}

// Start application when DOM is ready
document.addEventListener("DOMContentLoaded", initApp);
