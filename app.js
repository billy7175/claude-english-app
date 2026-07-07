// ── 상태 ─────────────────────────────
const LEVELS = { beginner: "초급", intermediate: "중급", advanced: "고급" };
const QUIZ_LENGTH = 10;

const state = {
  level: localStorage.getItem("level") || "beginner",
  tab: "flashcard",
  cardIndex: 0,
  learned: new Set(JSON.parse(localStorage.getItem("learned") || "[]")),
  quiz: null,
};

// 연속 학습(스트릭) 기록
function updateStreak() {
  const today = new Date().toISOString().slice(0, 10);
  const last = localStorage.getItem("lastStudy");
  let streak = parseInt(localStorage.getItem("streak") || "0", 10);
  if (last !== today) {
    const yesterday = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
    streak = last === yesterday ? streak + 1 : 1;
    localStorage.setItem("streak", String(streak));
    localStorage.setItem("lastStudy", today);
  }
  document.getElementById("streak").textContent = `🔥 ${streak}일 연속`;
}

function saveLearned() {
  localStorage.setItem("learned", JSON.stringify([...state.learned]));
}

function wordsForLevel() {
  return WORDS.filter((w) => w.level === state.level);
}

// ── 발음 (Web Speech API) ────────────
function speak(text) {
  if (!("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-US";
  u.rate = 0.9;
  speechSynthesis.speak(u);
}

// ── 진행률 ───────────────────────────
function renderProgress() {
  const words = wordsForLevel();
  const learnedCount = words.filter((w) => state.learned.has(w.en)).length;
  const pct = words.length ? Math.round((learnedCount / words.length) * 100) : 0;
  document.getElementById("progress-text").textContent =
    `${LEVELS[state.level]} ${learnedCount}/${words.length} 단어`;
  document.getElementById("progress-pct").textContent = `${pct}%`;
  document.getElementById("progress-fill").style.width = `${pct}%`;
}

// ── 플래시카드 ───────────────────────
function renderFlashcard() {
  const words = wordsForLevel();
  if (state.cardIndex >= words.length) state.cardIndex = 0;
  const word = words[state.cardIndex];
  const card = document.getElementById("flashcard");
  card.classList.remove("flipped");

  document.getElementById("card-word").textContent = word.en;
  document.getElementById("card-meaning").textContent = word.ko;
  document.getElementById("card-example").innerHTML =
    `${word.example}<br>${word.exampleKo}`;
  document.getElementById("card-counter").textContent =
    `${state.cardIndex + 1} / ${words.length}` +
    (state.learned.has(word.en) ? " · ✅ 외운 단어" : "");
}

function nextCard(step) {
  const words = wordsForLevel();
  state.cardIndex = (state.cardIndex + step + words.length) % words.length;
  renderFlashcard();
}

function markCard(known) {
  const word = wordsForLevel()[state.cardIndex];
  if (known) state.learned.add(word.en);
  else state.learned.delete(word.en);
  saveLearned();
  renderProgress();
  nextCard(1);
}

// ── 퀴즈 ─────────────────────────────
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function startQuiz() {
  const words = shuffle(wordsForLevel()).slice(0, QUIZ_LENGTH);
  state.quiz = { words, index: 0, correct: 0, answered: false };
  renderQuiz();
}

function renderQuiz() {
  const q = state.quiz;
  const box = document.getElementById("quiz-body");

  if (q.index >= q.words.length) {
    const pct = Math.round((q.correct / q.words.length) * 100);
    const emoji = pct === 100 ? "🏆" : pct >= 70 ? "🎉" : "💪";
    const msg =
      pct === 100 ? "완벽해요!" : pct >= 70 ? "잘했어요!" : "조금 더 연습해 봐요!";
    box.innerHTML = `
      <div class="quiz-result">
        <div class="big">${emoji}</div>
        <h2>${q.correct} / ${q.words.length} 정답</h2>
        <p>${msg}</p>
        <button class="quiz-next" id="quiz-restart">다시 도전하기</button>
      </div>`;
    document.getElementById("quiz-restart").addEventListener("click", startQuiz);
    return;
  }

  const word = q.words[q.index];
  // 오답 보기: 같은 레벨에서 3개 추출
  const wrongs = shuffle(wordsForLevel().filter((w) => w.en !== word.en))
    .slice(0, 3)
    .map((w) => w.ko);
  const options = shuffle([word.ko, ...wrongs]);

  box.innerHTML = `
    <div class="quiz-score">
      <span>문제 ${q.index + 1} / ${q.words.length}</span>
      <span>맞힌 개수: ${q.correct}</span>
    </div>
    <div class="quiz-question">
      <div class="word">${word.en}</div>
      <div class="prompt">이 단어의 뜻은 무엇일까요?</div>
      <button class="speak-btn" id="quiz-speak">🔊 발음 듣기</button>
    </div>
    <div class="quiz-options">
      ${options.map((o) => `<button class="quiz-option" data-answer="${o}">${o}</button>`).join("")}
    </div>`;

  document.getElementById("quiz-speak").addEventListener("click", () => speak(word.en));

  box.querySelectorAll(".quiz-option").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (q.answered) return;
      q.answered = true;
      const right = btn.dataset.answer === word.ko;
      if (right) {
        q.correct++;
        state.learned.add(word.en);
        saveLearned();
        renderProgress();
      }
      box.querySelectorAll(".quiz-option").forEach((b) => {
        b.disabled = true;
        if (b.dataset.answer === word.ko) b.classList.add("correct");
        else if (b === btn) b.classList.add("wrong");
      });
      setTimeout(() => {
        q.index++;
        q.answered = false;
        renderQuiz();
      }, 900);
    });
  });
}

// ── 단어장 ───────────────────────────
function renderWordList() {
  const list = document.getElementById("word-list");
  list.innerHTML = wordsForLevel()
    .map((w) => {
      const learned = state.learned.has(w.en);
      return `
      <div class="word-item">
        <div class="info">
          <div class="en">${w.en}</div>
          <div class="ko">${w.ko}</div>
        </div>
        <div class="badges">
          <span class="badge ${learned ? "learned" : "learning"}">${learned ? "외웠어요" : "학습 중"}</span>
          <button class="mini-speak" data-word="${w.en}" aria-label="발음 듣기">🔊</button>
        </div>
      </div>`;
    })
    .join("");

  list.querySelectorAll(".mini-speak").forEach((btn) =>
    btn.addEventListener("click", () => speak(btn.dataset.word))
  );
}

// ── 탭/레벨 전환 ─────────────────────
function switchTab(tab) {
  state.tab = tab;
  document.querySelectorAll(".tab-btn").forEach((b) =>
    b.classList.toggle("active", b.dataset.tab === tab)
  );
  document.querySelectorAll(".view").forEach((v) =>
    v.classList.toggle("hidden", v.id !== `view-${tab}`)
  );
  if (tab === "flashcard") renderFlashcard();
  if (tab === "quiz") startQuiz();
  if (tab === "words") renderWordList();
}

function switchLevel(level) {
  state.level = level;
  state.cardIndex = 0;
  localStorage.setItem("level", level);
  document.querySelectorAll(".level-btn").forEach((b) =>
    b.classList.toggle("active", b.dataset.level === level)
  );
  renderProgress();
  switchTab(state.tab);
}

// ── 초기화 ───────────────────────────
document.addEventListener("DOMContentLoaded", () => {
  updateStreak();

  document.querySelectorAll(".level-btn").forEach((b) =>
    b.addEventListener("click", () => switchLevel(b.dataset.level))
  );
  document.querySelectorAll(".tab-btn").forEach((b) =>
    b.addEventListener("click", () => switchTab(b.dataset.tab))
  );

  const card = document.getElementById("flashcard");
  card.addEventListener("click", (e) => {
    if (e.target.closest(".speak-btn")) return;
    card.classList.toggle("flipped");
  });

  document.getElementById("card-speak").addEventListener("click", () => {
    speak(wordsForLevel()[state.cardIndex].en);
  });
  document.getElementById("btn-prev").addEventListener("click", () => nextCard(-1));
  document.getElementById("btn-again").addEventListener("click", () => markCard(false));
  document.getElementById("btn-know").addEventListener("click", () => markCard(true));

  switchLevel(state.level);
});
