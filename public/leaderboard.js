(() => {
  const screen = document.getElementById("leaderboard-screen");
  const scoreDisplay = document.getElementById("lb-score-value");
  const form = document.getElementById("score-form");
  const initialsInput = document.getElementById("initials-input");
  const statusEl = document.getElementById("lb-status");
  const tbody = document.getElementById("leaderboard-body");
  const playAgainBtn = document.getElementById("play-again-btn");

  let activeScore = 0;
  let submittedThisRun = false;

  async function fetchLeaderboard() {
    tbody.innerHTML = '<tr><td colspan="3">Loading...</td></tr>';
    try {
      const res = await fetch("/api/scores");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const rows = await res.json();
      tbody.innerHTML = "";
      if (!rows.length) {
        tbody.innerHTML = '<tr><td colspan="3">No scores recorded yet.</td></tr>';
        return;
      }
      rows.forEach((entry, i) => {
        const tr = document.createElement("tr");
        const rankTd = document.createElement("td");
        rankTd.textContent = `#${i + 1}`;
        const nameTd = document.createElement("td");
        nameTd.textContent = entry.name;
        const scoreTd = document.createElement("td");
        scoreTd.textContent = entry.score;
        tr.append(rankTd, nameTd, scoreTd);
        tbody.appendChild(tr);
      });
    } catch {
      tbody.innerHTML = '<tr><td colspan="3">Unable to load leaderboard right now.</td></tr>';
    }
  }

  function showLeaderboard(score) {
    activeScore = Number.isFinite(score) ? Math.floor(score) : 0;
    submittedThisRun = false;
    scoreDisplay.textContent = String(activeScore);
    statusEl.textContent = "";
    initialsInput.value = "";
    initialsInput.disabled = false;
    screen.classList.add("active");
    fetchLeaderboard();
    setTimeout(() => initialsInput.focus(), 50);
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (submittedThisRun) return;

    const initials = initialsInput.value.trim().toUpperCase();
    if (!/^[A-Z0-9]{3}$/.test(initials)) {
      statusEl.textContent = "Please enter exactly 3 letters or digits (A-Z, 0-9).";
      return;
    }

    statusEl.textContent = "Transmitting score...";
    try {
      const res = await fetch("/api/scores", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: initials, score: activeScore })
      });

      if (res.status === 201) {
        submittedThisRun = true;
        initialsInput.disabled = true;
        statusEl.textContent = "Score recorded on the galactic board!";
        await fetchLeaderboard();
      } else if (res.status === 400) {
        statusEl.textContent = "Invalid initials or score. Use 3 letters or digits (A-Z, 0-9).";
      } else if (res.status === 429) {
        statusEl.textContent = "Too many submissions right now. Please wait a few seconds.";
      } else {
        statusEl.textContent = `Server returned status ${res.status}.`;
      }
    } catch {
      statusEl.textContent = "Network error while submitting score.";
    }
  });

  function restartFromLeaderboard() {
    screen.classList.remove("active");
    if (window.Voyager && typeof window.Voyager.resetGame === "function") {
      window.Voyager.resetGame();
    }
  }

  playAgainBtn.addEventListener("click", restartFromLeaderboard);

  window.addEventListener("keydown", (e) => {
    if (
      e.key === "Enter" &&
      screen.classList.contains("active") &&
      document.activeElement !== initialsInput
    ) {
      e.preventDefault();
      restartFromLeaderboard();
    }
  });

  window.Voyager = Object.assign(window.Voyager || {}, {
    showLeaderboard
  });
})();
