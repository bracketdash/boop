// Boop Trainer rule checks. Run with: npm test, or node tests/rules.test.js
// boop.js holds the rules the page plays by.
const game = require("../boop.js");

const { check, eq, done } = require("./check.js").suite();
// Boards are written as six strings of six; "." is empty.
const board = (...rows) => rows.map((r) => r.replace(/\./g, "e").split(""));
const show = (b) => b.map((r) => r.join("").replace(/e/g, ".")).join("/");
const play = (state, player, move) => game.getNextState(state, player, move);

// Placing boops neighbors one space away.
{
  const state = { board: board("......", "......", "..t...", "......", "......", "......"), pieces: [8, 0, 7, 0] };
  const { state: s, player } = play(state, 1, [3, 3, "o"]);
  check("kitten boops a kitten diagonally", show(s.board) === "....../.t..../....../...o../....../......");
  check("turn passes", player === 2);
  check("one kitten leaves the hand", s.pieces[0] === 7);
}
{
  const state = { board: board("......", "......", "..T...", "......", "......", "......"), pieces: [8, 0, 7, 0] };
  const { state: s } = play(state, 1, [3, 3, "o"]);
  check("a kitten can't boop a cat", s.board[2][2] === "T");
}
{
  const state = { board: board("......", "......", "..T...", "......", "......", "......"), pieces: [7, 1, 7, 0] };
  const { state: s } = play(state, 1, [3, 3, "O"]);
  check("a cat boops a cat", s.board[1][1] === "T" && s.board[2][2] === "e");
}
{
  const state = { board: board("......", ".o....", "..t...", "......", "......", "......"), pieces: [7, 0, 7, 0] };
  const { state: s } = play(state, 1, [3, 3, "o"]);
  check("a piece behind blocks the boop", s.board[2][2] === "t" && s.board[1][1] === "o");
}
{
  const state = { board: board("t.....", "......", "......", "......", "......", "......"), pieces: [8, 0, 7, 0] };
  const { state: s } = play(state, 1, [1, 1, "o"]);
  check("booped off the bed goes back to its owner", s.board[0][0] === "e" && s.pieces[2] === 8);
}
{
  const state = { board: board("......", "......", "...o..", "......", "......", "......"), pieces: [7, 0, 8, 0] };
  const { state: s } = play(state, 1, [2, 2, "o"]);
  check("your own piece gets booped too", s.board[2][4] === "o" && s.board[2][3] === "e");
}

// Lines of three graduate.
{
  const state = { board: board("......", "......", "oo....", "......", "......", "......"), pieces: [6, 0, 8, 0] };
  const { state: s } = play(state, 1, [2, 2, "o"]);
  check("three kittens leave the bed", show(s.board) === "....../....../....../....../....../......");
  check("and come back as three cats", s.pieces[0] === 5 && s.pieces[1] === 3);
}
{
  const state = { board: board("......", "......", "O.....", "......", "......", "......"), pieces: [6, 0, 8, 0] };
  // o at (2,2) then (2,1) pushes nothing; set up O o o in a row directly.
  state.board[2][1] = "o";
  const { state: s } = play(state, 1, [2, 2, "o"]);
  check("a mixed line graduates: the cat stays a cat", s.pieces[1] === 3 && s.board[2].every((c) => c === "e"));
}
{
  const state = { board: board("......", "......", "OO....", "......", "......", "......"), pieces: [6, 0, 8, 0] };
  const { state: s } = play(state, 1, [2, 2, "O"]);
  check("three cats in a row stay on the bed", s.board[2][0] === "O" && s.board[2][2] === "O");
  check("and the game is over", game.isOver(s));
}
{
  // Player 1 boops a kitten of player 2's into line: player 2's line graduates.
  const state = { board: board("......", "......", "tt.t..", "......", "......", "......"), pieces: [8, 0, 5, 0] };
  const { state: s } = play(state, 1, [2, 4, "o"]);
  check("an opponent's line made by your boop graduates for them", s.board[2].slice(0, 3).every((c) => c === "e") && s.pieces[3] === 3);
}
{
  // Before the fix, a line of three cats was cleared off the bed and the win was missed.
  const state = { board: board("......", "......", "TT....", "......", "......", "......"), pieces: [8, 0, 5, 1] };
  const { state: s } = play(state, 2, [2, 2, "T"]);
  check("player two's cat line wins", game.isOver(s));
}

// All eight on the bed with nothing in hand: one kitten graduates.
{
  const state = {
    board: board("o.o.o.", "......", "o.o.o.", "......", "o.....", "......"),
    pieces: [1, 0, 8, 0],
  };
  const { state: s, player } = play(state, 2, [5, 5, "t"]);
  check("no boop needed for this test", s.board[4][0] === "o");
  check("player one gets nothing back yet", s.pieces[0] + s.pieces[1] === 1);
  const after = play(s, player, [5, 3, "o"]).state; // places the eighth kitten
  const kittens = after.board.flat().filter((c) => c === "o").length;
  check("the eighth kitten goes on the bed", kittens === 8 && after.pieces[0] + after.pieces[1] === 0);
  const back = play(after, 2, [0, 5, "t"]).state;
  check("player one has a cat in hand at the start of their turn", back.pieces[1] === 1 && back.board.flat().filter((c) => c === "o").length === 7);
}

// One move can line up three cats for both players: it's a win for whoever made it, and scores as one.
{
  const before = { board: board("......", "......", "TO....", "...TT.", "OO.T..", "......"), pieces: [0, 5, 0, 4] };
  const { state: s, player } = play(before, 1, [4, 2, "O"]);
  check("both players have a line, and the one who moved wins", game.hasWon(s.board, 1) && game.hasWon(s.board, 2) && game.winnerOf(s.board, player) === 1, show(s.board));
  const value = (me, last) => game.getStateScore(s, me, 0, last) - game.getStateScore(s, game.other(me), 0, last);
  check("it scores as a win for them", value(1, 1) >= game.WIN && value(2, 1) <= -game.WIN);
  check("and for orange, had orange made it", value(2, 2) >= game.WIN && value(1, 2) <= -game.WIN);
}

// Eight cats on the bed also wins.
{
  const state = {
    board: board("O.O.O.", "......", "O.O.O.", "......", "O.O...", "......"),
    pieces: [0, 0, 8, 0],
  };
  check("all eight cats on the bed wins", game.isOver(state));
}

// Moves: every empty square, for each kind of piece in hand.
{
  const state = { board: board("......", "......", "......", "......", "......", "......"), pieces: [8, 2, 8, 0] };
  check("36 squares × 2 kinds", game.getMoves(state, 1).length === 72);
  check("player two only has kittens", game.getMoves(state, 2).length === 36);
}

// Saved steps: each player's eight pieces are on the bed or in hand.
{
  check("a new game is a valid step", game.isValid(game.initialState()));
  const state = { board: board("o.....", "......", "......", "......", "......", ".T...."), pieces: [6, 1, 7, 0] };
  check("pieces on the bed plus in hand make eight each", game.isValid(state));
  check("a hand that's one short is not", !game.isValid({ ...state, pieces: [6, 0, 7, 0] }));
  check("nor a hand with a piece too many", !game.isValid({ ...state, pieces: [7, 1, 7, 0] }));
  check("nor an unknown piece", !game.isValid({ ...state, board: board("x.....", "......", "......", "......", "......", ".T....") }));
  check("nor a broken shape", !game.isValid({ board: "nope", pieces: [8, 0, 8, 0] }) && !game.isValid(null));
  // Every state a random game reaches is valid, so a real save is never thrown away.
  const Random = require("playset/utils").random;
  const rand = Random.seeded(5);
  let s = game.initialState(), player = 1, ok = true, turns = 0;
  for (; turns < 200 && !game.isOver(s); turns++) {
    const moves = game.getMoves(s, player);
    if (!moves.length) { ok = false; break; }
    ({ state: s, player } = play(s, player, moves[Math.floor(rand() * moves.length)]));
    if (!game.isValid(s)) { ok = false; break; }
  }
  check("every step of a random game is valid", ok, turns);
}

// Editing the bed by hand.
{
  const b = board("......", "......", "......", "......", "......", "......");
  const seen = [];
  for (let k = 0; k < 5; k++) { b[2][2] = game.nextPiece(b, 2, 2); seen.push(b[2][2]); }
  check("a tap goes lime kitten, lime cat, orange kitten, orange cat, empty", seen.join("") === "oOtTe", seen.join(""));
  const full = board("oooo..", "oooo..", "......", "......", "......", "......");
  check("with all eight lime pieces on the bed, an empty square skips lime", game.nextPiece(full, 3, 3) === "t");
  check("but a lime kitten there can still become a lime cat", game.nextPiece(full, 0, 0) === "O");
  const both = board("oooo..", "oooo..", "tttt..", "tttt..", "......", "......");
  check("with all sixteen on the bed, an empty square stays empty", game.nextPiece(both, 5, 5) === "e");
  check("and a lime cat goes to empty, not orange", game.nextPiece(both.map((r, i) => (i === 0 ? ["O", ...r.slice(1)] : r)), 0, 0) === "e");

  check("the hands hold what isn't on the bed, cats first as asked", game.handsFor(board("oO....", "......", "t.....", "......", "......", "......"), [2, 9]).join() === "4,2,0,7");
  check("cats in hand never go below none", game.handsFor(board("......", "......", "......", "......", "......", "......"), [-1, 0]).join() === "8,0,8,0");

  const s = game.stateFor(board("o.....", "......", "......", "......", "......", "......"), [3, 0], 2);
  check("a hand-set board is ready to play", game.isValid(s) && s.pieces.join() === "4,3,8,0" && game.getMoves(s, 2).length === 35);
  const eight = board("o.o.o.", "......", "o.o.o.", "......", "o.o...", "......");
  const ready = game.stateFor(eight, [0, 0], 1);
  check("a player with all eight on the bed graduates a kitten before moving", ready.pieces.join() === "0,1,8,0" && game.onBed(ready.board, 1) === 7 && game.getMoves(ready, 1).length > 0);
  check("but not when it's the other player's turn", game.stateFor(eight, [0, 0], 2).pieces.join() === "0,0,8,0");
  const won = game.stateFor(board("OOO...", "......", "......", "......", "......", "......"), [0, 0], 2);
  check("three cats in a row set by hand is a finished game", game.isOver(won) && game.winnerOf(won.board, 2) === 1);
  check("so is all eight cats on the bed", game.isOver(game.stateFor(board("O.O.O.", "......", "O.O.O.", "......", "O.O...", "......"), [0, 0], 1)));
  check("the board given is left as it was", eight[0][0] === "o");
}

{
  /* ---------- the last move, marked on the board ---------- */
  const G = require("../boop.js");
  let wrong = 0, found = 0, all = 0, badEvents = 0, offs = 0, grads = 0;
  for (let g = 0; g < 30; g++) {
    const history = [{ state: G.initialState(), player: 1 }];
    for (let k = 0; k < 60; k++) {
      const { state, player } = history[history.length - 1], moves = G.isOver(state) ? [] : G.getMoves(state, player);
      if (!moves.length) break;
      const m = moves[Math.floor(Math.random() * moves.length)], next = G.getNextState(state, player, m);
      history.push(next);
      // Play the boops and graduations out by hand: they should make the same bed.
      const { boops, graduates } = G.whatHappens(state, player, m), bed = state.board.map((row) => row.slice());
      bed[m[0]][m[1]] = m[2];
      for (const { piece, from, to, off } of boops) {
        if (bed[from[0]][from[1]] !== piece) badEvents++;
        bed[from[0]][from[1]] = "e";
        const outside = Math.min(...to) < 0 || Math.max(...to) >= G.SIZE;
        if (outside !== off || Math.max(Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1])) !== 1) badEvents++;
        if (off) offs++;
        else if (bed[to[0]][to[1]] !== "e") badEvents++;
        else bed[to[0]][to[1]] = piece;
      }
      for (const { at, piece } of graduates) {
        if (bed[at[0]][at[1]] !== piece) badEvents++;
        bed[at[0]][at[1]] = "e";
        grads++;
      }
      if (bed.join() !== next.state.board.join()) badEvents++;
      if (!G.lastMoves(history).some((x) => x.join() === m.join())) wrong++;
      const last = G.lastMove(history);
      all++;
      if (last && !(last[0] === m[0] && last[1] === m[1])) wrong++;
      else if (last) found++;
    }
  }
  eq("the last move is found in random games", wrong, 0);
  check("nearly always, as two moves seldom make the same bed", found > all * 0.9, { found, all });
  eq("the boops and graduations shown add up to the next bed", badEvents, 0);
  check("with pieces going off the edge and graduating among them", offs > 50 && grads > 20, { offs, grads });
  const start = { state: G.initialState(), player: 1 };
  eq("no last move in a new game", G.lastMove([start]), null);
  eq("or when nothing changed", G.lastMove([start, start]), null);
}

done();
