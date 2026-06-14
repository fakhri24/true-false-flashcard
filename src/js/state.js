/**
 * Application State Management
 * Tracks user sessions, deck list, active studying queue, scores, and streaks.
 */
class AppState {
  constructor() {
    this.reset();
  }

  /**
   * Reset the current study session state.
   */
  reset() {
    this.currentUser = null;
    this.decks = [];
    this.activeDeck = null;
    this.cards = [];
    this.currentIndex = 0;
    this.score = 0;
    this.streak = 0;
    this.maxStreak = 0;
    this.sessionAnswers = [];
    this.topics = [];
    this.activeTopicId = null;
  }

  /**
   * Sets the current authenticated user.
   * @param {Object} user 
   */
  setUser(user) {
    this.currentUser = user;
  }

  /**
   * Sets the list of available decks.
   * @param {Array} decks 
   */
  setDecks(decks) {
    this.decks = decks;
  }

  /**
   * Sets the list of available topics.
   * @param {Array} topics 
   */
  setTopics(topics) {
    this.topics = topics;
  }

  /**
   * Sets the active topic ID.
   * @param {string|null} topicId 
   */
  setActiveTopicId(topicId) {
    this.activeTopicId = topicId;
  }

  /**
   * Sets the current active deck and loads its cards.
   * Shuffles cards for better learning retention.
   * @param {Object} deck 
   * @param {Array} cards 
   */
  startSession(deck, cards) {
    this.activeDeck = deck;
    // Sort cards numerically by their ID (e.g. card_1, card_2) to match data-soal.json sequence
    this.cards = [...cards].sort((a, b) => {
      const indexA = parseInt(a.id.split('_')[1]) || 0;
      const indexB = parseInt(b.id.split('_')[1]) || 0;
      return indexA - indexB;
    });
    this.currentIndex = 0;
    this.score = 0;
    this.streak = 0;
    this.maxStreak = 0;
    this.sessionAnswers = [];
  }

  /**
   * Records a user answer and updates state.
   * @param {boolean} isCorrect 
   * @param {Object} card 
   * @param {boolean} selectedAnswer 
   */
  recordAnswer(isCorrect, card, selectedAnswer) {
    if (isCorrect) {
      this.score += 1;
      this.streak += 1;
      if (this.streak > this.maxStreak) {
        this.maxStreak = this.streak;
      }
    } else {
      this.streak = 0;
    }

    this.sessionAnswers.push({
      cardId: card.id,
      statement: card.statement,
      selected: selectedAnswer,
      correct: isCorrect,
      explanation: card.explanation,
      isTrue: card.isTrue
    });
  }

  /**
   * Advances to the next card.
   * @returns {boolean} True if successfully advanced, False if deck is completed.
   */
  nextCard() {
    if (this.currentIndex < this.cards.length - 1) {
      this.currentIndex += 1;
      return true;
    }
    return false;
  }

  /**
   * Gets the current card document.
   */
  getCurrentCard() {
    return this.cards[this.currentIndex] || null;
  }

  /**
   * Helper utility to shuffle arrays (Fisher-Yates).
   * @param {Array} array 
   */
  shuffleArray(array) {
    for (let i = array.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
  }
}

// Singleton state instance
const state = new AppState();
export default state;
