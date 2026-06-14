import state from "./state.js";
import { registerUser, loginUser, loginWithGoogle, logoutUser } from "./auth.js";
import { fetchCards, saveSession, updateUserStats } from "./db.js";

// DOM Elements cache
let views = {};
let elements = {};
const ADMIN_EMAIL = "admin@gmail.com";

/**
 * Initialize DOM Elements Cache
 */
function initElements() {
  views = {
    auth: document.getElementById("view-auth"),
    loading: document.getElementById("view-loading"),
    admin: document.getElementById("view-admin"),
    dashboard: document.getElementById("view-dashboard"),
    study: document.getElementById("view-study"),
    summary: document.getElementById("view-summary")
  };

  elements = {
    // Header
    userEmail: document.getElementById("user-email"),
    userScore: document.getElementById("user-score"),
    logoutBtn: document.getElementById("logout-btn"),
    
    // Auth View
    authError: document.getElementById("auth-error"),
    authEmail: document.getElementById("auth-email"),
    authPassword: document.getElementById("auth-password"),
    authSubmitBtn: document.getElementById("auth-submit-btn"),
    googleBtn: document.getElementById("google-btn"),
    tabLogin: document.getElementById("tab-login"),
    tabRegister: document.getElementById("tab-register"),
    
    // Dashboard View
    dashboardGrid: document.getElementById("dashboard-grid"),

    // Admin View
    adminRefreshBtn: document.getElementById("admin-refresh-btn"),
    adminEmptyState: document.getElementById("admin-empty-state"),
    adminSessionTableBody: document.getElementById("admin-session-table-body"),
    
    // Study View
    deckTitle: document.getElementById("deck-title"),
    deckDifficulty: document.getElementById("deck-difficulty"),
    progressBarFill: document.getElementById("progress-bar-fill"),
    progressText: document.getElementById("progress-text"),
    streakCount: document.getElementById("streak-count"),
    cardWrapper: document.getElementById("card-wrapper"),
    cardEl: document.getElementById("card-element"),
    cardStatement: document.getElementById("card-statement"),
    cardExplanation: document.getElementById("card-explanation"),
    feedbackOverlay: document.getElementById("feedback-overlay"),
    feedbackStatus: document.getElementById("feedback-status"),
    btnTrue: document.getElementById("btn-true"),
    btnFalse: document.getElementById("btn-false"),
    btnNext: document.getElementById("btn-next"),
    
    // Summary View
    summaryTitle: document.getElementById("summary-title"),
    summaryPercentage: document.getElementById("summary-percentage"),
    summaryFraction: document.getElementById("summary-fraction"),
    summaryStreak: document.getElementById("summary-streak"),
    summaryTotalTime: document.getElementById("summary-total-time"),
    summaryAnswersList: document.getElementById("summary-answers-list"),
    btnBackToDashboard: document.getElementById("btn-back-dashboard"),
    summarySyncWarning: document.getElementById("summary-sync-warning"),
    
    // Dialogs
    explanationDialog: document.getElementById("explanation-dialog"),
    dialogExplanationText: document.getElementById("dialog-explanation-text"),
    dialogCloseBtn: document.getElementById("dialog-close-btn")
  };
}

/**
 * Change the active view.
 * @param {string} viewName ('auth' | 'admin' | 'dashboard' | 'study' | 'summary')
 */
function switchView(viewName) {
  Object.keys(views).forEach(name => {
    if (name === viewName) {
      views[name].classList.add("active");
    } else {
      views[name].classList.remove("active");
    }
  });
}

/**
 * Waits for KaTeX scripts to finish loading (they use `defer`).
 * @returns {Promise<void>}
 */
function waitForKatex() {
  return new Promise((resolve) => {
    if (typeof window.katex !== "undefined" && typeof window.renderMathInElement !== "undefined") {
      resolve();
      return;
    }
    const interval = setInterval(() => {
      if (typeof window.katex !== "undefined" && typeof window.renderMathInElement !== "undefined") {
        clearInterval(interval);
        resolve();
      }
    }, 50);
  });
}

/**
 * Renders LaTeX math inside an HTML element using KaTeX.
 * Supports $...$ for inline math and $$...$$ for display math.
 * @param {HTMLElement} el - Target element containing LaTeX text.
 */
async function renderLatexInElement(el) {
  await waitForKatex();
  window.renderMathInElement(el, {
    delimiters: [
      { left: "$$", right: "$$", display: true },
      { left: "$",  right: "$",  display: false }
    ],
    throwOnError: false
  });
}

/**
 * Render User Profile Header Widget
 * @param {Object} user 
 * @param {Object} profile 
 */
export function renderProfileHeader(user, profile) {
  if (user) {
    elements.userEmail.textContent = user.displayName || user.email;
    if (user.email === ADMIN_EMAIL) {
      elements.userScore.textContent = "Admin";
    } else {
      const score = profile && profile.stats ? profile.stats.totalScore || 0 : 0;
      elements.userScore.textContent = `Skor: ${score}`;
    }
    elements.userEmail.parentElement.style.display = "flex";
  } else {
    elements.userEmail.parentElement.style.display = "none";
  }
}

/**
 * Display the Loading View (shown immediately after login, before data loads)
 */
export function showLoadingView() {
  switchView("loading");
  renderProfileHeader(null, null);
}

/**
 * Display the Auth View
 */
export function showAuthView() {
  switchView("auth");
  elements.authError.style.display = "none";
  elements.authEmail.value = "";
  elements.authPassword.value = "";
  elements.authSubmitBtn.disabled = false;
  elements.googleBtn.disabled = false;
  state.reset();
  renderProfileHeader(null, null);
}

function formatDuration(secondsValue) {
  const totalSeconds = Number(secondsValue) || 0;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return minutes > 0 ? `${minutes}m ${seconds}s` : `${seconds}s`;
}

function formatSessionDate(timestamp) {
  if (!timestamp) return "-";
  const date = typeof timestamp.toDate === "function" ? timestamp.toDate() : new Date(timestamp);

  if (Number.isNaN(date.getTime())) return "-";

  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(date);
}

function createAdminCell(text, className = "") {
  const cell = document.createElement("td");
  cell.textContent = text;
  if (className) cell.className = className;
  return cell;
}

/**
 * Display the Admin View with session scores.
 * @param {Array} sessions
 * @param {string} errorMessage
 */
export function showAdminView(sessions, errorMessage = "") {
  switchView("admin");
  renderProfileHeader(state.currentUser, null);

  elements.adminSessionTableBody.innerHTML = "";
  elements.adminEmptyState.textContent = errorMessage || "Belum ada sesi pengerjaan yang tersimpan.";
  elements.adminEmptyState.style.display = sessions.length === 0 || errorMessage ? "block" : "none";

  sessions.forEach((session) => {
    const row = document.createElement("tr");
    const correctAnswers = Number(session.correctAnswers) || 0;
    const totalCards = Number(session.totalCards) || 0;
    const score = Number(session.score) || 0;

    row.append(
      createAdminCell(session.userEmail || "Email belum tersimpan", "admin-email-cell"),
      createAdminCell(session.deckTitle || "-"),
      createAdminCell(`${score}%`, "admin-score-cell"),
      createAdminCell(`${correctAnswers} / ${totalCards}`),
      createAdminCell(formatDuration(session.durationSeconds)),
      createAdminCell(formatSessionDate(session.timestamp))
    );

    elements.adminSessionTableBody.appendChild(row);
  });
}

/**
 * Display the Dashboard View
 * @param {Array} decks 
 * @param {Object} profile 
 */
export function showDashboardView(decks, profile) {
  switchView("dashboard");
  renderProfileHeader(state.currentUser, profile);
  
  const headerDiv = views.dashboard.firstElementChild;
  elements.dashboardGrid.innerHTML = "";
  
  // 1. Tampilan Pemilihan Materi (Topic Selection)
  if (state.activeTopicId === null) {
    headerDiv.innerHTML = `
      <h1>Materi Flashcard</h1>
      <p>Pilih materi di bawah ini untuk memulai sesi belajar mandiri Anda.</p>
    `;
    
    const topics = state.topics || [];
    if (topics.length === 0) {
      elements.dashboardGrid.innerHTML = `<p style="grid-column: 1/-1; text-align: center;">Tidak ada materi yang tersedia saat ini.</p>`;
      return;
    }
    
    topics.forEach((topic) => {
      const card = document.createElement("div");
      card.className = "deck-card glass-panel";
      card.tabIndex = 0;
      card.setAttribute("role", "button");
      card.setAttribute("aria-label", `Materi ${topic.title}. Berisi ${topic.decks.length} dek.`);
      
      card.innerHTML = `
        <div class="deck-header-tags">
          <span class="deck-tag">${topic.decks.length} Dek</span>
        </div>
        <h3 class="deck-title">${topic.title}</h3>
        <p class="deck-description">${topic.description}</p>
        <div class="deck-footer">
          <span>Klik untuk mempelajari materi ini</span>
        </div>
      `;
      
      const selectTopic = () => {
        card.style.transform = "scale(0.98)";
        setTimeout(() => {
          card.style.transform = "";
          state.setActiveTopicId(topic.id);
          showDashboardView(decks, profile);
        }, 150);
      };
      
      card.addEventListener("click", selectTopic);
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          selectTopic();
        }
      });
      
      elements.dashboardGrid.appendChild(card);
    });
  } 
  // 2. Tampilan Pemilihan Dek (Deck Selection)
  else {
    const activeTopic = state.topics.find(t => t.id === state.activeTopicId);
    if (!activeTopic) {
      state.setActiveTopicId(null);
      showDashboardView(decks, profile);
      return;
    }
    
    headerDiv.innerHTML = `
      <button id="btn-back-topics" class="btn btn-secondary btn-sm" style="margin-bottom: 1.5rem; display: inline-flex; align-items: center; gap: 0.5rem;" aria-label="Kembali ke daftar materi">
        ← Kembali ke Daftar Materi
      </button>
      <h1>Materi: ${activeTopic.title}</h1>
      <p>${activeTopic.description}</p>
    `;
    
    const backBtn = headerDiv.querySelector("#btn-back-topics");
    if (backBtn) {
      backBtn.addEventListener("click", () => {
        state.setActiveTopicId(null);
        showDashboardView(decks, profile);
      });
    }
    
    const topicDecks = decks.filter(d => d.topicId === state.activeTopicId);
    if (topicDecks.length === 0) {
      elements.dashboardGrid.innerHTML = `<p style="grid-column: 1/-1; text-align: center;">Tidak ada dek dalam materi ini.</p>`;
      return;
    }
    
    const deckScores = profile?.deckScores || {};
    
    topicDecks.forEach((deck, index) => {
      // Check locked state: a deck is locked if any preceding deck in this topic has highest score < 100
      let isLocked = false;
      for (let j = 0; j < index; j++) {
        const precedingDeck = topicDecks[j];
        const precedingScore = deckScores[precedingDeck.id] || 0;
        if (precedingScore < 100) {
          isLocked = true;
          break;
        }
      }
      
      // Determine status badge
      const scoreVal = deckScores[deck.id];
      let statusBadge = "";
      if (isLocked) {
        statusBadge = `<span class="deck-status-badge locked">🔒 Terkunci</span>`;
      } else if (scoreVal !== undefined) {
        statusBadge = `<span class="deck-status-badge completed">${scoreVal === 100 ? '✅ Lulus' : `📈 Terbaik: ${scoreVal}%`}</span>`;
      } else {
        statusBadge = `<span class="deck-status-badge new">🆕 Baru</span>`;
      }
      
      const card = document.createElement("div");
      card.className = "deck-card glass-panel";
      if (isLocked) {
        card.classList.add("locked");
        card.setAttribute("aria-disabled", "true");
        card.setAttribute("aria-label", `Dek ${deck.title} terkunci. Selesaikan dek sebelumnya dengan benar semua untuk membuka.`);
      } else {
        card.tabIndex = 0;
        card.setAttribute("role", "button");
        card.setAttribute("aria-label", `Belajar dek ${deck.title}, tingkat kesulitan ${deck.difficulty}`);
      }
      
      card.innerHTML = `
        <div class="deck-header-tags">
          <span class="deck-tag">${deck.category}</span>
          ${statusBadge}
        </div>
        <h3 class="deck-title">${deck.title}</h3>
        <p class="deck-description">${deck.description}</p>
        <div class="deck-footer">
          <span>Tingkat: <strong>${deck.difficulty}</strong></span>
          <span>${deck.cardCount} Kartu</span>
        </div>
      `;
      
      // Launch deck study session
      const loadDeck = async () => {
        if (isLocked) {
          alert("Dek ini terkunci! Silakan selesaikan dek sebelumnya dengan nilai 100% (benar semua) terlebih dahulu.");
          return;
        }
        card.style.transform = "scale(0.98)";
        try {
          const cards = await fetchCards(deck.id);
          if (cards.length > 0) {
            state.startSession(deck, cards);
            showStudyView();
          } else {
            alert("Dek ini belum memiliki kartu.");
          }
        } catch (err) {
          console.error("Error loading deck:", err);
        } finally {
          card.style.transform = "";
        }
      };
      
      card.addEventListener("click", loadDeck);
      card.addEventListener("keydown", (e) => {
        if (!isLocked && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          loadDeck();
        }
      });
      
      elements.dashboardGrid.appendChild(card);
    });
  }
}

/**
 * Display Study Session View
 */
export function showStudyView() {
  switchView("study");
  
  const deck = state.activeDeck;
  elements.deckTitle.textContent = deck.title;
  elements.deckDifficulty.textContent = `Kesulitan: ${deck.difficulty}`;
  
  // Start session tracking timer
  state.sessionStartTime = Date.now();
  
  renderCard();
}

/**
 * Render the current card in state
 */
function renderCard() {
  const card = state.getCurrentCard();
  if (!card) return;
  
  // Reset card classes and flip states
  elements.cardEl.className = "flashcard";
  elements.cardStatement.textContent = card.statement;
  renderLatexInElement(elements.cardStatement);
  
  // Progress Bar
  const total = state.cards.length;
  const current = state.currentIndex;
  const progressPercent = (current / total) * 100;
  elements.progressBarFill.style.width = `${progressPercent}%`;
  elements.progressText.textContent = `Kartu ${current + 1} dari ${total}`;
  
  // Streak count
  elements.streakCount.textContent = `Streak: ${state.streak}`;
  if (state.streak > 0) {
    elements.streakCount.style.display = "flex";
  } else {
    elements.streakCount.style.display = "none";
  }
  
  // Reset front and back styles
  elements.cardExplanation.style.display = "none";
  elements.feedbackOverlay.style.display = "none";
  elements.cardStatement.style.display = "block";
  
  // Re-enable answer buttons
  elements.btnTrue.disabled = false;
  elements.btnFalse.disabled = false;
  elements.btnTrue.style.display = "inline-flex";
  elements.btnFalse.style.display = "inline-flex";
  elements.btnNext.style.display = "none";
  
  // Focus main container
  elements.cardEl.setAttribute("aria-label", `Pernyataan: ${card.statement}. Tekan panah kanan untuk Benar, panah kiri untuk Salah.`);
  elements.cardEl.focus();
}

/**
 * Handles True/False decision swiping and feedback.
 * @param {boolean} answerSelected 
 */
function handleAnswer(answerSelected) {
  // Disable buttons to avoid multiple inputs
  elements.btnTrue.disabled = true;
  elements.btnFalse.disabled = true;
  
  const card = state.getCurrentCard();
  const isCorrect = card.isTrue === answerSelected;
  
  // Record answer to state
  state.recordAnswer(isCorrect, card, answerSelected);
  
  // Animate card swipe
  const swipeClass = answerSelected ? "swipe-right" : "swipe-left";
  elements.cardEl.classList.add(swipeClass);
  
  // Wait for swipe transition to end
  setTimeout(() => {
    // Reveal feedback on the card back
    elements.cardEl.classList.remove(swipeClass);
    elements.cardEl.classList.add("flipped");
    
    elements.cardStatement.style.display = "none";
    elements.feedbackOverlay.style.display = "flex";
    elements.cardExplanation.style.display = "block";
    
    // Render feedback info
    if (isCorrect) {
      elements.feedbackStatus.textContent = "Benar!";
      elements.feedbackStatus.className = "feedback-status correct";
    } else {
      elements.feedbackStatus.textContent = "Salah!";
      elements.feedbackStatus.className = "feedback-status incorrect";
    }
    
    elements.cardExplanation.textContent = card.explanation;
    renderLatexInElement(elements.cardExplanation);
    
    // Configure buttons for next card
    elements.btnTrue.style.display = "none";
    elements.btnFalse.style.display = "none";
    elements.btnNext.style.display = "inline-flex";
    elements.btnNext.focus();
  }, 300);
}

/**
 * Progress to next card or complete the session.
 */
async function handleNextCard() {
  const hasNext = state.nextCard();
  if (hasNext) {
    renderCard();
  } else {
    // Complete session
    await completeStudySession();
  }
}

/**
 * Finishes the session, updates Firestore and displays results.
 */
async function completeStudySession() {
  elements.btnNext.disabled = true;
  
  const durationSec = Math.round((Date.now() - state.sessionStartTime) / 1000);
  const totalCards = state.cards.length;
  const correctCount = state.score;
  const scorePercent = Math.round((correctCount / totalCards) * 100);
  
  const sessionData = {
    userId: state.currentUser.uid,
    userEmail: (state.currentUser.email || "Tidak diketahui").toLowerCase(),
    deckId: state.activeDeck.id,
    deckTitle: state.activeDeck.title,
    score: scorePercent,
    correctAnswers: correctCount,
    totalCards: totalCards,
    maxStreak: state.maxStreak,
    durationSeconds: durationSec,
    attempts: state.sessionAnswers.map(ans => ({
      cardId: ans.cardId,
      selected: ans.selected,
      correct: ans.correct
    }))
  };
  
  let saveFailed = false;
  try {
    // Write session to db
    await saveSession(sessionData);
    
    // Update user stats including specific deck score
    await updateUserStats(
      state.currentUser.uid,
      state.activeDeck.id,
      scorePercent,
      scorePercent,
      totalCards,
      correctCount
    );
  } catch (err) {
    console.error("Error saving session progress:", err);
    saveFailed = true;
  } finally {
    elements.btnNext.disabled = false;
    // Render summary
    showSummaryView(sessionData, saveFailed);
  }
}

/**
 * Display Summary Results View
 * @param {Object} data 
 * @param {boolean} saveFailed
 */
function showSummaryView(data, saveFailed = false) {
  switchView("summary");
  
  if (elements.summarySyncWarning) {
    elements.summarySyncWarning.style.display = saveFailed ? "block" : "none";
  }
  
  elements.summaryTitle.textContent = state.activeDeck.title;
  elements.summaryPercentage.textContent = `${data.score}%`;
  elements.summaryFraction.textContent = `${data.correctAnswers} / ${data.totalCards} Benar`;
  
  elements.summaryStreak.textContent = data.maxStreak;
  
  const minutes = Math.floor(data.durationSeconds / 60);
  const seconds = data.durationSeconds % 60;
  elements.summaryTotalTime.textContent = minutes > 0 ? `${minutes}m ${seconds}s` : `${seconds}s`;
  
  // Render details list
  elements.summaryAnswersList.innerHTML = "";
  
  state.sessionAnswers.forEach((ans, index) => {
    const item = document.createElement("div");
    item.className = "glass-panel";
    item.style.padding = "1rem";
    item.style.marginBottom = "1rem";
    item.style.display = "flex";
    item.style.flexDirection = "column";
    item.style.gap = "0.5rem";
    
    const isCorrectText = ans.correct ? "Benar" : "Salah";
    const statusClass = ans.correct ? "correct" : "incorrect";
    const selectedText = ans.selected ? "BENAR" : "SALAH";
    const correctValText = ans.isTrue ? "BENAR" : "SALAH";
    
    item.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: center;">
        <span style="font-weight: 700; font-size: 0.9rem;">Pertanyaan ${index + 1}</span>
        <span class="feedback-status ${statusClass}" style="font-size: 0.95rem; font-weight: 800;">
          ${isCorrectText}
        </span>
      </div>
      <p style="font-size: 0.95rem; font-weight: 600; color: var(--text-primary); margin: 0.25rem 0;" class="latex-render">
        ${ans.statement}
      </p>
      <div style="font-size: 0.85rem; color: var(--text-secondary);">
        Jawaban kamu: <strong style="color: ${ans.correct ? 'var(--success)' : 'var(--error)'}">${selectedText}</strong> 
        (Kunci: <strong>${correctValText}</strong>)
      </div>
      <button class="btn btn-secondary btn-sm" style="align-self: flex-start; margin-top: 0.5rem;" data-index="${index}">
        Lihat Pembahasan
      </button>
    `;
    
    // Bind detailed discussion popup
    const detailsBtn = item.querySelector("button");
    detailsBtn.addEventListener("click", () => {
      openExplanationDialog(ans);
    });
    
    elements.summaryAnswersList.appendChild(item);
  });

  // Render LaTeX in all statement elements after DOM insertion
  document.querySelectorAll(".latex-render").forEach(el => renderLatexInElement(el));
}

/**
 * Opens explanation popup dialog (uses native Dialog overlay)
 * @param {Object} answerObj 
 */
function openExplanationDialog(answerObj) {
  elements.dialogExplanationText.innerHTML = `
    <h3 style="margin-bottom: 1rem; color: ${answerObj.correct ? 'var(--success)' : 'var(--error)'}">
      ${answerObj.correct ? 'Jawaban Benar' : 'Jawaban Salah'}
    </h3>
    <p style="font-weight: 600; margin-bottom: 1rem; font-size: 1.1rem; color: var(--text-primary);" class="dialog-statement">
      ${answerObj.statement}
    </p>
    <style>
      .btn.pressed {
        animation: btnPress 0.15s ease forwards;
      }
      @keyframes btnPress {
        0% { transform: scale(1); }
        50% { transform: scale(0.92); }
        100% { transform: scale(1); }
      }
    </style>
    <div style="background-color: var(--primary-light); padding: 1rem; border-radius: var(--radius-md); font-size: 0.95rem; line-height: 1.6;" class="dialog-explanation">
      <strong>Pembahasan:</strong><br>
      ${answerObj.explanation}
    </div>
  `;
  // Render LaTeX after inserting HTML
  renderLatexInElement(elements.dialogExplanationText);
  elements.explanationDialog.showModal();
}

/**
 * Setup Event Listeners & Auth callbacks
 * @param {Object} controllers Functions to connect UI to Auth & DB
 */
export function setupEventListeners(controllers) {
  initElements();
  
  // Auth Tab Toggles
  elements.tabLogin.addEventListener("click", () => {
    elements.tabLogin.classList.add("active");
    elements.tabRegister.classList.remove("active");
    elements.authSubmitBtn.textContent = "Masuk";
  });
  
  elements.tabRegister.addEventListener("click", () => {
    elements.tabRegister.classList.add("active");
    elements.tabLogin.classList.remove("active");
    elements.authSubmitBtn.textContent = "Daftar";
  });
  
  // Credentials Login / Registration submit
  elements.authSubmitBtn.addEventListener("click", async (e) => {
    e.preventDefault();
    const email = elements.authEmail.value.trim();
    const password = elements.authPassword.value;
    
    if (!email || !password) {
      showAuthError("Email dan password harus diisi.");
      return;
    }
    
    elements.authSubmitBtn.disabled = true;
    elements.authError.style.display = "none";
    
    const isRegister = elements.tabRegister.classList.contains("active");
    
    try {
      if (isRegister) {
        await registerUser(email, password);
      } else {
        await loginUser(email, password);
      }
      // state state-change listener triggers view switch
    } catch (error) {
      console.error("Auth error:", error);
      let errMsg = "Terjadi kesalahan saat masuk/mendaftar.";
      if (error.code === "auth/invalid-credential") {
        errMsg = "Email atau password salah.";
      } else if (error.code === "auth/email-already-in-use") {
        errMsg = "Email sudah terdaftar.";
      } else if (error.code === "auth/weak-password") {
        errMsg = "Password minimal terdiri dari 6 karakter.";
      } else if (error.code === "auth/invalid-email") {
        errMsg = "Format email tidak valid.";
      }
      showAuthError(errMsg);
      elements.authSubmitBtn.disabled = false;
    }
  });
  
  // Allow pressing Enter on email/password fields to submit the form
  const triggerAuthSubmit = () => {
    // Add visual click feedback
    elements.authSubmitBtn.classList.add('pressed');
    elements.authSubmitBtn.click();
    setTimeout(() => elements.authSubmitBtn.classList.remove('pressed'), 150);
  };
  elements.authEmail.addEventListener("keydown", (e) => {
    if (e.key === "Enter") triggerAuthSubmit();
  });
  elements.authPassword.addEventListener("keydown", (e) => {
    if (e.key === "Enter") triggerAuthSubmit();
  });

  // Google Authentication Trigger
  elements.googleBtn.addEventListener("click", async () => {
    elements.googleBtn.disabled = true;
    try {
      await loginWithGoogle();
    } catch (error) {
      console.error("Google Auth error:", error);
      showAuthError("Gagal masuk dengan Google.");
      elements.googleBtn.disabled = false;
    }
  });
  
  // Log Out button
  elements.logoutBtn.addEventListener("click", async () => {
    try {
      await logoutUser();
      showAuthView();
    } catch (error) {
      console.error("Logout error:", error);
    }
  });
  
  // Study interaction buttons
  elements.btnTrue.addEventListener("click", () => handleAnswer(true));
  elements.btnFalse.addEventListener("click", () => handleAnswer(false));
  elements.btnNext.addEventListener("click", handleNextCard);
  
  // Summary back to dashboard button
  elements.btnBackToDashboard.addEventListener("click", async () => {
    elements.btnBackToDashboard.disabled = true;
    try {
      await controllers.refreshDashboard();
    } catch (err) {
      console.error("Error refreshing dashboard:", err);
    } finally {
      elements.btnBackToDashboard.disabled = false;
    }
  });

  // Admin data refresh button
  elements.adminRefreshBtn.addEventListener("click", async () => {
    elements.adminRefreshBtn.disabled = true;
    try {
      await controllers.refreshAdminDashboard();
    } catch (err) {
      console.error("Error refreshing admin dashboard:", err);
    } finally {
      elements.adminRefreshBtn.disabled = false;
    }
  });
  
  // Dialog close listener
  elements.dialogCloseBtn.addEventListener("click", () => {
    elements.explanationDialog.close();
  });
  
  // Keyboard Bindings
  document.addEventListener("keydown", (e) => {
    // Only capture keyboard actions when studying and card is not flipped
    if (views.study.classList.contains("active")) {
      const isFlipped = elements.cardEl.classList.contains("flipped");
      
      if (!isFlipped) {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          handleAnswer(true);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          handleAnswer(false);
        } else if (e.key === " " && document.activeElement !== elements.btnTrue && document.activeElement !== elements.btnFalse) {
          // Flip preview (optional, space is mapped to flip in typical flashcards)
          e.preventDefault();
          elements.cardEl.classList.toggle("flipped");
        }
      } else {
        // Card is flipped, waiting for next
        if (e.key === "Enter" || e.key === "ArrowRight" || e.key === " ") {
          e.preventDefault();
          handleNextCard();
        }
      }
    }
  });
}

/**
 * Utility to display errors on the Auth View
 * @param {string} message 
 */
function showAuthError(message) {
  elements.authError.textContent = message;
  elements.authError.style.display = "block";
}
