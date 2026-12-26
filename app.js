const STORAGE_KEY = "flashcards_pro_data_v1";
const THEME_KEY = "flashcards_pro_theme";

const defaultData = {
  streak: 0,
  lastStudyDate: null,
  decks: [
    {
      id: "demo-1",
      name: "Ejemplo: Anatomía Básica",
      description: "Mazo inicial para probar la repetición espaciada",
      cards: [
        {
          id: "c1",
          front: "¿Cuál es la unidad estructural y funcional del riñón?",
          back: "La nefrona.",
          interval: 0,
          ease: 2.5,
          reps: 0,
          due: Date.now()
        },
        {
          id: "c2",
          front: "¿Qué par craneal inerva el músculo recto lateral del ojo?",
          back: "El VI par craneal (nervio abducens o motor ocular externo).",
          interval: 0,
          ease: 2.5,
          reps: 0,
          due: Date.now()
        }
      ]
    }
  ]
};

let state = loadState();
let currentDeckId = null;
let studyQueue = [];
let initialQueueCount = 0;

// Elementos del DOM
const homeView = document.getElementById("homeView");
const studyView = document.getElementById("studyView");
const manageView = document.getElementById("manageView");
const deckGrid = document.getElementById("deckGrid");
const streakBadge = document.getElementById("streakBadge");
const themeToggle = document.getElementById("themeToggle");
const deckModal = document.getElementById("deckModal");
const flashcard = document.getElementById("flashcard");
const cardStage = document.getElementById("cardStage");
const studyControls = document.getElementById("studyControls");
const emptyStudy = document.getElementById("emptyStudy");

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : structuredClone(defaultData);
  } catch {
    return structuredClone(defaultData);
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function updateStreakUI() {
  streakBadge.textContent = `🔥 ${state.streak} ${state.streak === 1 ? "día" : "días"}`;
}

function recordStudyActivity() {
  const today = new Date().toISOString().slice(0, 10);
  if (state.lastStudyDate === today) return;

  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  state.streak = state.lastStudyDate === yesterday ? state.streak + 1 : 1;
  state.lastStudyDate = today;
  saveState();
  updateStreakUI();
}

function showView(view) {
  [homeView, studyView, manageView].forEach(v => v.classList.remove("active"));
  view.classList.add("active");
}

function getDueCards(deck) {
  const now = Date.now();
  return deck.cards.filter(c => (c.due || 0) <= now);
}

// Render de mazos
function renderDecks() {
  deckGrid.innerHTML = "";
  if (state.decks.length === 0) {
    deckGrid.innerHTML = `<p class="subtitle">Aún no tienes mazos. Crea el primero arriba.</p>`;
    return;
  }

  state.decks.forEach(deck => {
    const dueCount = getDueCards(deck).length;
    const el = document.createElement("div");
    el.className = "deck-card";
    el.innerHTML = `
      <h3>${escapeHTML(deck.name)}</h3>
      <p>${escapeHTML(deck.description || "Sin descripción")}</p>
      <div class="deck-stats">
        <span>${deck.cards.length} tarjetas</span>
        <span class="due-pill">${dueCount} para hoy</span>
      </div>
      <div class="deck-actions">
        <button class="btn btn-primary" data-study="${deck.id}">Estudiar</button>
        <button class="btn btn-ghost" data-manage="${deck.id}">Editar</button>
        <button class="btn btn-ghost" data-delete="${deck.id}" title="Eliminar mazo">🗑️</button>
      </div>
    `;
    deckGrid.appendChild(el);
  });

  deckGrid.querySelectorAll("[data-study]").forEach(btn =>
    btn.addEventListener("click", () => startStudy(btn.dataset.study))
  );
  deckGrid.querySelectorAll("[data-manage]").forEach(btn =>
    btn.addEventListener("click", () => openManage(btn.dataset.manage))
  );
  deckGrid.querySelectorAll("[data-delete]").forEach(btn =>
    btn.addEventListener("click", () => {
      if (confirm("¿Seguro que deseas eliminar este mazo y sus tarjetas?")) {
        state.decks = state.decks.filter(d => d.id !== btn.dataset.delete);
        saveState();
        renderDecks();
      }
    })
  );
}

// Algoritmo SM-2 simplificado
function applySM2(card, quality) {
  let { interval = 0, ease = 2.5, reps = 0 } = card;

  if (quality < 3) {
    reps = 0;
    interval = 1;
  } else {
    if (reps === 0) interval = 1;
    else if (reps === 1) interval = 4;
    else interval = Math.round(interval * ease);

    reps += 1;
    ease = Math.max(1.3, ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)));
  }

  card.reps = reps;
  card.interval = interval;
  card.ease = ease;
  card.due = Date.now() + interval * 86400000;
}

// Estudio
function startStudy(deckId) {
  currentDeckId = deckId;
  const deck = state.decks.find(d => d.id === deckId);
  if (!deck) return;

  document.getElementById("studyDeckTitle").textContent = deck.name;
  studyQueue = getDueCards(deck);
  initialQueueCount = studyQueue.length;
  showView(studyView);
  renderCurrentCard();
}

function renderCurrentCard() {
  const done = initialQueueCount - studyQueue.length;
  document.getElementById("studyProgress").textContent = `${done} / ${initialQueueCount}`;
  const pct = initialQueueCount ? (done / initialQueueCount) * 100 : 100;
  document.getElementById("progressFill").style.width = `${pct}%`;

  flashcard.classList.remove("flipped");
  studyControls.classList.add("hidden");

  if (studyQueue.length === 0) {
    cardStage.classList.add("hidden");
    emptyStudy.classList.remove("hidden");
    return;
  }

  cardStage.classList.remove("hidden");
  emptyStudy.classList.add("hidden");
  document.getElementById("cardFrontText").textContent = studyQueue[0].front;
  document.getElementById("cardBackText").textContent = studyQueue[0].back;
}

function flipCard() {
  if (!studyView.classList.contains("active") || studyQueue.length === 0) return;
  flashcard.classList.toggle("flipped");
  if (flashcard.classList.contains("flipped")) {
    studyControls.classList.remove("hidden");
  }
}

function rateCurrentCard(quality) {
  if (studyQueue.length === 0) return;
  const card = studyQueue.shift();
  applySM2(card, quality);
  recordStudyActivity();
  saveState();
  renderCurrentCard();
}

// Gestión de tarjetas
function openManage(deckId) {
  currentDeckId = deckId;
  const deck = state.decks.find(d => d.id === deckId);
  if (!deck) return;
  document.getElementById("manageDeckTitle").textContent = `Tarjetas: ${deck.name}`;
  renderCardList(deck);
  showView(manageView);
}

function renderCardList(deck) {
  const list = document.getElementById("cardList");
  list.innerHTML = "";
  if (deck.cards.length === 0) {
    list.innerHTML = `<p class="subtitle">Todavía no hay tarjetas en este mazo.</p>`;
    return;
  }
  deck.cards.forEach(card => {
    const row = document.createElement("div");
    row.className = "card-row";
    row.innerHTML = `
      <div class="card-row-content">
        <strong>${escapeHTML(card.front)}</strong>
        <small>${escapeHTML(card.back)}</small>
      </div>
      <button class="btn btn-ghost" data-del-card="${card.id}">🗑️</button>
    `;
    list.appendChild(row);
  });

  list.querySelectorAll("[data-del-card]").forEach(btn => {
    btn.addEventListener("click", () => {
      deck.cards = deck.cards.filter(c => c.id !== btn.dataset.delCard);
      saveState();
      renderCardList(deck);
    });
  });
}

function escapeHTML(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

// Eventos
document.getElementById("goHome").addEventListener("click", () => {
  renderDecks();
  showView(homeView);
});
document.getElementById("backFromStudyBtn").addEventListener("click", () => {
  renderDecks();
  showView(homeView);
});
document.getElementById("backFromManageBtn").addEventListener("click", () => {
  renderDecks();
  showView(homeView);
});
document.getElementById("manageCardsBtn").addEventListener("click", () => openManage(currentDeckId));
document.getElementById("addCardFromEmptyBtn").addEventListener("click", () => openManage(currentDeckId));

flashcard.addEventListener("click", flipCard);
document.querySelectorAll("[data-quality]").forEach(btn => {
  btn.addEventListener("click", () => rateCurrentCard(Number(btn.dataset.quality)));
});

document.addEventListener("keydown", e => {
  if (!studyView.classList.contains("active")) return;
  if (e.code === "Space") {
    e.preventDefault();
    flipCard();
  } else if (flashcard.classList.contains("flipped")) {
    if (e.key === "1") rateCurrentCard(1);
    if (e.key === "2") rateCurrentCard(3);
    if (e.key === "3") rateCurrentCard(5);
  }
});

// Modal nuevo mazo
document.getElementById("newDeckBtn").addEventListener("click", () => deckModal.classList.remove("hidden"));
document.getElementById("cancelDeckBtn").addEventListener("click", () => deckModal.classList.add("hidden"));
document.getElementById("deckForm").addEventListener("submit", e => {
  e.preventDefault();
  const name = document.getElementById("deckNameInput").value.trim();
  const description = document.getElementById("deckDescInput").value.trim();
  if (!name) return;
  state.decks.push({
    id: crypto.randomUUID(),
    name,
    description,
    cards: []
  });
  saveState();
  renderDecks();
  e.target.reset();
  deckModal.classList.add("hidden");
});

// Agregar tarjeta
document.getElementById("cardForm").addEventListener("submit", e => {
  e.preventDefault();
  const deck = state.decks.find(d => d.id === currentDeckId);
  if (!deck) return;
  const front = document.getElementById("frontInput").value.trim();
  const back = document.getElementById("backInput").value.trim();
  if (!front || !back) return;
  deck.cards.push({
    id: crypto.randomUUID(),
    front,
    back,
    interval: 0,
    ease: 2.5,
    reps: 0,
    due: Date.now()
  });
  saveState();
  renderCardList(deck);
  e.target.reset();
});

// Exportar / Importar JSON
document.getElementById("exportBtn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "flashcards-pro-backup.json";
  a.click();
});

document.getElementById("importInput").addEventListener("change", e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const imported = JSON.parse(reader.result);
      if (Array.isArray(imported.decks)) {
        state = imported;
        saveState();
        updateStreakUI();
        renderDecks();
        alert("Respaldo importado correctamente.");
      }
    } catch {
      alert("El archivo JSON no es válido.");
    }
  };
  reader.readAsText(file);
  e.target.value = "";
});

// Tema oscuro / claro
const savedTheme = localStorage.getItem(THEME_KEY) || "dark";
document.documentElement.setAttribute("data-theme", savedTheme);
themeToggle.textContent = savedTheme === "dark" ? "☀️" : "🌙";

themeToggle.addEventListener("click", () => {
  const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem(THEME_KEY, next);
  themeToggle.textContent = next === "dark" ? "☀️" : "🌙";
});

// Inicio
updateStreakUI();
renderDecks();
