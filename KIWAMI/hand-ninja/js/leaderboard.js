import { supabase } from "../../shared/supabase.js";

const button = document.getElementById("leaderboardButton");
if (button) {
  const backdrop = document.createElement("div");
  backdrop.className = "leaderboard-backdrop";
  backdrop.hidden = true;
  backdrop.innerHTML = `
    <section class="leaderboard-card" role="dialog" aria-modal="true" aria-labelledby="leaderboardTitle">
      <button class="leaderboard-close" type="button" aria-label="Close leaderboard">×</button>
      <p class="leaderboard-kicker">KIWAMI PLAYER NETWORK / HAND NINJA</p>
      <h2 class="leaderboard-title" id="leaderboardTitle">GLOBAL <em>RANKINGS</em></h2>
      <p class="leaderboard-subtitle">The highest verified personal bests from HAND NINJA players.</p>
      <div class="leaderboard-list" aria-live="polite"><div class="leaderboard-loading">Loading ninja rankings…</div></div>
      <p class="leaderboard-footer">Best score per player · All-time rankings · Top 50 + your position</p>
    </section>`;
  document.body.append(backdrop);

  const list = backdrop.querySelector(".leaderboard-list");
  const closeButton = backdrop.querySelector(".leaderboard-close");
  let requestId = 0;

  function close() {
    backdrop.classList.remove("is-open");
    window.setTimeout(() => { backdrop.hidden = true; }, 220);
    button.focus();
  }
  function showMessage(message, className) {
    const node = document.createElement("div");
    node.className = className;
    node.textContent = message;
    list.replaceChildren(node);
  }
  function renderRows(rows) {
    if (!rows.length) {
      showMessage("No scores yet. Play a round and claim the first spot on the board!", "leaderboard-empty");
      return;
    }
    const fragment = document.createDocumentFragment();
    rows.forEach((entry) => {
      const rank = Number(entry.rank);
      const row = document.createElement("div");
      row.className = "leaderboard-row";
      if (rank === 1) row.classList.add("is-first");
      if (rank === 2) row.classList.add("is-second");
      if (rank === 3) row.classList.add("is-third");
      if (entry.is_current_player) row.classList.add("is-you");

      const rankNode = document.createElement("span");
      rankNode.className = "leaderboard-rank";
      rankNode.textContent = rank === 1 ? "🥇" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : String(rank).padStart(2, "0");

      const name = document.createElement("span");
      name.className = "leaderboard-player";
      name.textContent = entry.player_name || "NINJA";
      if (entry.is_current_player) {
        const you = document.createElement("small");
        you.className = "leaderboard-you";
        you.textContent = "YOU";
        name.append(you);
      }

      const score = document.createElement("strong");
      score.className = "leaderboard-score";
      score.textContent = Number(entry.score || 0).toLocaleString();

      row.append(rankNode, name, score);
      fragment.append(row);
    });
    list.replaceChildren(fragment);
  }
  async function loadLeaderboard() {
    const currentRequest = ++requestId;
    showMessage("Loading ninja rankings…", "leaderboard-loading");
    try {
      const { data, error } = await supabase.rpc("get_hand_ninja_leaderboard", { p_limit: 50 });
      if (error) throw error;
      if (currentRequest !== requestId) return;
      renderRows(Array.isArray(data) ? data : []);
    } catch (error) {
      if (currentRequest !== requestId) return;
      console.error("[HAND NINJA] Leaderboard unavailable:", error);
      showMessage("Leaderboard is not ready yet. The KIWAMI leaderboard database migration must be applied, then try again.", "leaderboard-error");
    }
  }
  function open() {
    backdrop.hidden = false;
    requestAnimationFrame(() => backdrop.classList.add("is-open"));
    loadLeaderboard();
    closeButton.focus();
  }

  button.addEventListener("click", open);
  closeButton.addEventListener("click", close);
  backdrop.addEventListener("click", (event) => { if (event.target === backdrop) close(); });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !backdrop.hidden) close();
  });
}
