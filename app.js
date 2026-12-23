const B = window.Boop;
const STORAGE_KEY = "boophelper";
const DOTS = { 1: "ps-dot--lime", 2: "ps-dot--orange" };

const containerEl = document.querySelector(".ps-container");
const statusEl = document.getElementById("status");
const hintEl = document.getElementById("hint");
const undoEl = document.getElementById("undo");
const turnEl = document.getElementById("switch-turn");
const editEl = document.getElementById("edit");
const clearEl = document.getElementById("clear");
const rows = [...document.querySelectorAll(".board .row")];
const hands = [...document.querySelectorAll(".pieces > div")];

let selectedPiece = false; // the piece picked up from the hand, waiting for a square
let selectedAt = -1;       // which place in the hand it was picked from
let played = null;         // the move just tapped in, for animate()
let seen = null;           // the last step drawn, so only a new move is animated
let scores = null;         // MinnieMax's scored moves for the board shown, once they're in

/* ---------- the position ---------- */

/** What the bed shows: the game, or the board being edited (with the hands that go with it). */
function shown(minnie) {
  if (!minnie.editing) return minnie.getState();
  return { state: { board: minnie.editing.state.board, pieces: B.handsFor(minnie.editing.state.board, minnie.editing.state.cats) }, player: minnie.editing.player };
}

/* ---------- drawing ---------- */

function render(minnie) {
  const { state, player } = shown(minnie);
  const drawn = !minnie.editing && minnie.isDrawByRepetition(); // the same position came up a third time
  const over = B.isOver(state) || drawn;
  const aiTurn = minnie.isAiTurn(); // MinnieMax is choosing its own move
  const best = !minnie.editing && !over && scores ? scores[0].move : null;

  const last = minnie.editing ? null : B.lastMove(minnie.history);

  state.board.forEach((row, r) => row.forEach((cell, c) => {
    const square = rows[r].children[c];
    const classes = square.classList;
    classes.remove("empty", "little", "big", "one", "two", "suggested");
    if (cell === "e") classes.add("empty");
    else classes.add(cell === "o" || cell === "t" ? "little" : "big", B.ownerOf(cell) === 1 ? "one" : "two");
    const isBest = !!best && best[0] === r && best[1] === c;
    if (isBest) classes.add("suggested");
    const isLast = !!last && last[0] === r && last[1] === c;
    classes.toggle("last", isLast);
    square.setAttribute("aria-label", `${B.PIECE_NAMES[cell]}, row ${r + 1}, column ${c + 1}` + (minnie.editing ? ", tap to change" : isBest ? ", best move" : isLast ? ", last move" : ""));
  }));

  hands.forEach((hand, index) => {
    const p = index + 1;
    const kittens = state.pieces[2 * index];
    const cats = state.pieces[2 * index + 1];
    const suggest = best && p === player ? (best[2] === "O" || best[2] === "T" ? "big" : "little") : "";
    let suggested = false;
    [...hand.children].forEach((piece, k) => {
      const classes = piece.classList;
      classes.remove("little", "big", "selected", "suggested");
      const kind = k < kittens ? "little" : k < kittens + cats ? "big" : "";
      if (kind) classes.add(kind);
      // The first piece of the suggested kind is ringed.
      const isSuggested = !!kind && kind === suggest && !suggested;
      if (isSuggested) { classes.add("suggested"); suggested = true; }
      // An empty place in the hand: nothing to pick, so the keyboard skips it.
      piece.disabled = !kind;
      piece.setAttribute("aria-hidden", String(!kind));
      const name = kind ? B.PIECE_NAMES[(p === 1 ? "o" : "t")[kind === "big" ? "toUpperCase" : "toLowerCase"]()] : "";
      piece.setAttribute("aria-label", !kind ? "" : minnie.editing ? `${name} in hand, tap to make it a ${kind === "big" ? "kitten" : "cat"}` : name + (isSuggested ? ", the piece to play" : ""));
    });
  });
  if (selectedPiece) {
    const index = selectedPiece === "o" || selectedPiece === "O" ? 0 : 1;
    const kind = selectedPiece === "O" || selectedPiece === "T" ? "big" : "little";
    const at = hands[index].children[selectedAt];
    const piece = at && at.classList.contains(kind) ? at : hands[index].querySelector("." + kind);
    if (piece) {
      piece.classList.add("selected");
      piece.setAttribute("aria-label", piece.getAttribute("aria-label") + ", picked up");
    }
  }
  containerEl.classList.toggle("piece-selected", !!selectedPiece);
  containerEl.classList.toggle("ai-turn", aiTurn);
  containerEl.classList.toggle("editing", !!minnie.editing);

  statusEl.classList.toggle("is-over", over);
  if (drawn) statusEl.textContent = "A draw: the same position came up three times.";
  else if (over) statusEl.textContent = `${B.NAMES[B.winnerOf(state.board, player)]} wins!`;
  else statusEl.innerHTML = `<span class="ps-dot ${DOTS[player]}"></span>${B.NAMES[player]} to move`;

  hintEl.textContent = hintText(minnie, player, over, aiTurn);
  undoEl.disabled = !minnie.canUndo();
  turnEl.textContent = B.NAMES[B.other(player)] + "'s turn instead";
  turnEl.disabled = aiTurn;
  editEl.textContent = minnie.editing ? "Done" : "Edit board";
  editEl.disabled = aiTurn;
  editEl.classList.toggle("ps-btn--primary", !!minnie.editing);
  clearEl.hidden = !minnie.editing;
}

function hintText(minnie, player, over, aiTurn) {
  if (minnie.editing) return "Tap a square to change it: lime kitten, lime cat, orange kitten, orange cat, empty. Tap a piece in hand to swap kitten and cat. Tap Done when the bed matches yours.";
  if (over) return "Undo a move, edit the board or start a new game.";
  if (aiTurn) return `MinnieMax is choosing ${B.NAMES[player]}'s move…`;
  if (selectedPiece) return "Now tap an empty square to put it there.";
  if (!minnie.shouldShowBestMove()) return "Your move: tap a kitten or cat in your hand, then a square.";
  if (!scores) return "Thinking…";
  const { depth } = scores[0];
  const { outcome } = MinnieMax.readScore(scores[0], B.WIN);
  if (outcome === "win") return `${B.NAMES[player]} can force a win: the ringed piece on the ringed square.`;
  if (outcome === "lose") return `${B.NAMES[B.other(player)]} can force a win from here. The ringed move holds out longest.`;
  return `Best move, looking ${depth === 1 ? "1 move" : `${depth} moves`} ahead: the ringed piece on the ringed square.`;
}

/* ---------- showing a move happen ---------- */

/** How many times normal speed to play: the switch in the header (speed.js, shared by all the apps). */
const rate = () => window.AnimationSpeed?.rate() ?? 1;
const boardEl = document.querySelector(".board");
let moving = []; // the animations running now

// The move behind each board MinnieMax could go to next. Several moves can make the same board, so the
// board alone doesn't always say which one it played.
const madeBy = new WeakMap();

/** Stop what's playing: the board is up to date already, so it's just drawn as it is. */
function stopMoving() {
  moving.forEach((a) => a.cancel());
  moving = [];
  boardEl.querySelectorAll(".ghost").forEach((el) => el.remove());
}

/**
 * Show the last move happening: the piece lands, the pieces around it get booped to their new
 * squares or off the bed, and any that graduate grow and go. The bed underneath is already up to
 * date, so nothing waits for this. Only for a new move, not for Undo, editing or a reload.
 */
function animate(minnie) {
  const { history } = minnie;
  const now = history[history.length - 1], before = history[history.length - 2];
  const isNew = !!before && before === seen && now !== seen;
  const mine = played;
  minnie.minMoveTime = 900 / rate(); // MinnieMax's next move waits for this one to play out
  if (now === seen) return; // only a setting changed
  seen = now;
  played = null;
  stopMoving();
  if (!isNew || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const move = mine || madeBy.get(now.state) || B.lastMoves(history)[0];
  if (!move) return; // the board was edited, or the turn handed over
  const { boops, graduates } = B.whatHappens(before.state, before.player, move);

  const step = rows[0].children[1].offsetLeft - rows[0].children[0].offsetLeft; // from one square to the next
  const AT = "translate(-50%, -50%)"; // where styles.css puts a piece in its square
  const run = (el, frames, options) => {
    const a = el.animate(frames, { pseudoElement: "::after", fill: "backwards", ...options });
    a.playbackRate = rate();
    moving.push(a);
    return a;
  };
  // A piece that has left the bed is drawn on top for as long as it takes to go.
  const ghost = ([r, c], piece) => {
    const square = rows[r].children[c], el = document.createElement("span");
    el.className = `ghost ${piece === piece.toLowerCase() ? "little" : "big"} ${B.ownerOf(piece) === 1 ? "one" : "two"}`;
    el.setAttribute("aria-hidden", "true");
    el.style.left = square.offsetLeft + "px";
    el.style.top = square.offsetTop + "px";
    boardEl.append(el);
    return el;
  };
  const same = (a, b) => a[0] === b[0] && a[1] === b[1];
  const LAND = 180, BOOP = 320, WAIT = boops.length ? 540 : 300, LEAVE = 340;

  const leaving = graduates.map(({ at, piece }) => {
    const el = ghost(at, piece);
    run(el, [{ transform: AT, opacity: 1 }, { transform: `${AT} scale(1.9)`, opacity: 0 }], { delay: WAIT, duration: LEAVE, easing: "ease-in", fill: "forwards" })
      .onfinish = () => el.remove();
    return { at, el };
  });
  const pieceAt = (at) => (leaving.find((g) => same(g.at, at)) || { el: rows[at[0]].children[at[1]] }).el;

  run(pieceAt(move), [{ transform: `${AT} scale(1.7)`, opacity: 0 }, { transform: AT, opacity: 1 }], { duration: LAND, easing: "ease-in" });
  for (const { piece, from, to, off } of boops) {
    const x = (to[1] - from[1]) * step, y = (to[0] - from[0]) * step;
    const options = { delay: LAND - 40, duration: BOOP, easing: "cubic-bezier(0.15, 0.7, 0.3, 1)" };
    if (off) {
      const el = ghost(from, piece);
      run(el, [{ transform: AT, opacity: 1 }, { opacity: 1, offset: 0.4 }, { transform: `translate(${x * 0.75}px, ${y * 0.75}px) ${AT} scale(0.5)`, opacity: 0 }], { ...options, fill: "both" })
        .onfinish = () => el.remove();
    } else run(pieceAt(to), [{ transform: `translate(${-x}px, ${-y}px) ${AT}` }, { transform: AT }], options);
  }
}

/* ---------- thinking ---------- */

function think(minnie) {
  scores = null;
  render(minnie);
  minnie.getSuggestions().then((moves) => {
    if (!moves) return; // nothing to show, or the board has changed since
    scores = moves;
    render(minnie);
  });
}

/* ---------- moves and tools ---------- */

/** Pick up a piece from the hand of the player to move (or swap kitten and cat while editing). */
function pickPiece(minnie, index, piece) {
  const kind = piece.classList.contains("big") ? "big" : piece.classList.contains("little") ? "little" : "";
  if (!kind) return;
  if (minnie.editing) {
    // Start from the cats the hand shows, which may be fewer than asked for once the bed filled up.
    const cats = B.handsFor(minnie.editing.state.board, minnie.editing.state.cats)[2 * index + 1];
    minnie.editing.state.cats[index] = cats + (kind === "little" ? 1 : -1);
    return render(minnie);
  }
  // Only the player whose turn it is can pick up a piece, not while MinnieMax plays its own,
  // and not once the game is over.
  const { state, player } = minnie.getState();
  if (index !== player - 1 || minnie.isAiTurn() || minnie.isDrawByRepetition() || B.isOver(state)) return;
  selectedPiece = (index ? "t" : "o")[kind === "big" ? "toUpperCase" : "toLowerCase"]();
  selectedAt = [...hands[index].children].indexOf(piece);
  render(minnie);
}

/** Tap a square: change it while editing, or put the picked-up piece there. */
function tapSquare(minnie, r, c) {
  if (minnie.editing) {
    minnie.editing.state.board[r][c] = B.nextPiece(minnie.editing.state.board, r, c);
    return render(minnie);
  }
  const { state, player } = minnie.getState();
  if (!selectedPiece || state.board[r][c] !== "e" || minnie.isAiTurn()) return;
  if (B.isOver(state) || minnie.isDrawByRepetition()) return;
  played = [r, c, selectedPiece];
  const next = B.getNextState(state, player, played);
  minnie.pushState(next.state, next.player); // redraws through onChange
}

const catsOf = (state) => [state.pieces[1], state.pieces[3]];

/** Hand the turn to the other player without moving anything. */
function switchTurn(minnie) {
  if (minnie.editing) return minnie.switchTurn();
  const { state, player } = minnie.getState();
  minnie.switchTurn(B.stateFor(state.board, catsOf(state), B.other(player)));
}

function startEditing(minnie) {
  selectedPiece = false;
  const { state } = minnie.getState();
  minnie.startEditing({ board: state.board.map((row) => row.slice()), cats: catsOf(state) });
}

/** Keep the edited board as a new step, so Undo brings back the old one. */
function stopEditing(minnie) {
  const { state, player } = minnie.editing;
  minnie.stopEditing(B.stateFor(state.board, state.cats, player));
}

new MinnieMax({
  el: document.querySelector(".minniemax"),
  localStorageKey: STORAGE_KEY,
  forceHighlight: "This helper is for finding good moves. It isn't a replacement for boop, so the best move always shows. To play without it, get the real game.",
  isValidState: ({ state }) => B.isValid(state), // a save from an older or broken copy: keep the steps that make sense
  getStateKey: ({ state, player }) => state.board.flat().join("") + state.pieces.join() + player,
  initialState: B.initialState(),
  getMoves: ({ state, player }) => B.getMoves(state, player),
  getNextState: ({ minnie, state, player, move }) => {
    const next = B.getNextState(state, player, move);
    if (minnie && state === minnie.getState().state) madeBy.set(next.state, move); // a move from here, not one further ahead
    return next;
  },
  getStateScore: ({ state, player, movesRemaining, lastPlayer }) => B.getStateScore(state, player, movesRemaining, lastPlayer),
  isGameOver: ({ state }) => B.isOver(state),
  onChange: ({ minnie }) => {
    selectedPiece = false; // the hand is redrawn, so a picked-up piece goes back
    think(minnie);
    animate(minnie);
  },
  onReady: ({ minnie }) => {
    rows.forEach((row, r) => [...row.children].forEach((square, c) => square.addEventListener("click", () => tapSquare(minnie, r, c))));
    hands.forEach((hand, index) => [...hand.children].forEach((piece) => piece.addEventListener("click", () => pickPiece(minnie, index, piece))));
    undoEl.addEventListener("click", () => minnie.undo());
    turnEl.addEventListener("click", () => switchTurn(minnie));
    editEl.addEventListener("click", stopMoving);
    editEl.addEventListener("click", () => (minnie.editing ? stopEditing(minnie) : startEditing(minnie)));
    clearEl.addEventListener("click", () => {
      if (!minnie.editing) return;
      minnie.editing.state.board = B.initialState().board;
      minnie.editing.state.cats = [0, 0];
      render(minnie);
    });
    window.BoopApp = {
      minnie,
      get scores() { return scores; },
      get editing() { return !!minnie.editing; },
    };
  },
});
