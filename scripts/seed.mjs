/**
 * Seed Script — uses Firestore REST API with Firebase CLI credentials.
 * No extra npm packages needed. Uses Node.js built-in https module.
 * Run: node scripts/seed.mjs
 */
import https from "https";
import { readFileSync } from "fs";
import { homedir } from "os";
import { join } from "path";

const PROJECT_ID = "tf-flashcard-edu-925";
const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents`;
const TOKEN_FILE = join(homedir(), ".config/configstore/firebase-tools.json");
const QUESTION_DATA_FILE = new URL("../data-soal.json", import.meta.url);

// ─── Auth Token ───────────────────────────────────────────────────────────────

function getAccessToken() {
  const config = JSON.parse(readFileSync(TOKEN_FILE, "utf8"));
  return config.tokens?.access_token;
}

async function refreshToken(refreshToken) {
  return new Promise((resolve, reject) => {
    const clientId = "563584335869-fgrhgmd47bqnekij5i8b5pr03ho849e6.apps.googleusercontent.com";
    const clientSecret = "j9iVZfS8ggCdOqO7bZxBjCm-";
    const body = new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
      client_id: clientId,
      client_secret: clientSecret
    }).toString();

    const options = {
      hostname: "oauth2.googleapis.com",
      path: "/token",
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "Content-Length": Buffer.byteLength(body)
      }
    };

    const req = https.request(options, (res) => {
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => {
        try {
          resolve(JSON.parse(data).access_token);
        } catch {
          reject(new Error("Failed to parse token response: " + data));
        }
      });
    });
    req.on("error", reject);
    req.write(body);
    req.end();
  });
}

// ─── Firestore REST Helpers ───────────────────────────────────────────────────

function toFirestoreValue(val) {
  if (typeof val === "string") return { stringValue: val };
  if (typeof val === "boolean") return { booleanValue: val };
  if (typeof val === "number") return Number.isInteger(val) ? { integerValue: val } : { doubleValue: val };
  if (val === null) return { nullValue: null };
  if (Array.isArray(val)) return { arrayValue: { values: val.map(toFirestoreValue) } };
  if (typeof val === "object") {
    return { mapValue: { fields: Object.fromEntries(Object.entries(val).map(([k, v]) => [k, toFirestoreValue(v)])) } };
  }
  return { stringValue: String(val) };
}

function toFirestoreDoc(data) {
  return { fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, toFirestoreValue(v)])) };
}

async function firestoreSet(path, data, token) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(toFirestoreDoc(data));
    const url = new URL(`${FIRESTORE_BASE}/${path}`);

    const options = {
      hostname: url.hostname,
      path: `${url.pathname}?updateMask.fieldPaths=${Object.keys(data).join("&updateMask.fieldPaths=")}`,
      method: "PATCH",
      headers: {
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(body)
      }
    };

    const req = https.request(options, (res) => {
      let d = "";
      res.on("data", (chunk) => (d += chunk));
      res.on("end", () => {
        if (res.statusCode >= 400) {
          reject(new Error(`HTTP ${res.statusCode}: ${d}`));
        } else {
          resolve(JSON.parse(d));
        }
      });
    });
    req.on("error", reject);
    req.write(body);
    req.end();
  });
}

// ─── Seed Data ───────────────────────────────────────────────────────────────

function getSeedDecks() {
  const questionData = JSON.parse(readFileSync(QUESTION_DATA_FILE, "utf8"));
  return questionData.decks || [];
}

function getDeckDocument(deck) {
  const { id, cards = [], ...deckData } = deck;
  return {
    ...deckData,
    cardCount: cards.length
  };
}

function getCardDocument(card) {
  const { id, ...cardData } = card;
  return cardData;
}

// ─── Main Runner ─────────────────────────────────────────────────────────────

async function main() {
  console.log("\n🌱 Seeding Firestore for project:", PROJECT_ID);
  console.log("─".repeat(50));
  const decks = getSeedDecks();

  if (decks.length === 0) {
    console.error("❌ Tidak ada deck di data-soal.json");
    process.exit(1);
  }

  // Get fresh access token using refresh token
  let token;
  try {
    const config = JSON.parse(readFileSync(TOKEN_FILE, "utf8"));
    const rt = config.tokens?.refresh_token;
    if (!rt) throw new Error("No refresh token found");
    console.log("🔑 Refreshing auth token...");
    token = await refreshToken(rt);
    console.log("✅ Token acquired\n");
  } catch (err) {
    console.error("❌ Auth failed:", err.message);
    process.exit(1);
  }

  for (const deck of decks) {
    try {
      const cards = deck.cards || [];
      await firestoreSet(`decks/${deck.id}`, getDeckDocument(deck), token);
      console.log(`📚 Deck: ${deck.title}`);

      for (const [index, card] of cards.entries()) {
        const cardId = card.id || `card_${index + 1}`;
        await firestoreSet(`decks/${deck.id}/cards/${cardId}`, getCardDocument(card), token);
        process.stdout.write(`   ✓ ${cardId}\r`);
      }
      console.log(`   ✅ ${cards.length} cards seeded`);
    } catch (err) {
      console.error(`   ❌ Error seeding deck ${deck.id}:`, err.message);
    }
  }

  console.log("\n🎉 Seeding complete!\n");
}

main();
