/* Library card + leaderboards for Buzzed In. The hub loads this file and adds it to the game list. */
GAMES.push({
  id: 'buzzedin',
  name: 'Buzzed In',
  tagline: 'The family quiz show. Pick a clue, hit the buzzer, bet it all on the final.',
  url: 'games/buzzedin/index.html',
  colors: ['#7a4a24', '#1a0b03'],            // card gradient: light, dark
  classes: { classic: 'Classic', kids: 'Kids', pub: 'Pub trivia' },
  diffs: ['Quick', 'Full'],
  live: { how: 'Pick Game night, choose a pack, then Open the game.' },
  boards: [
    { id: 'd' + (Math.floor((Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()) - Date.UTC(2027, 0, 1)) / 864e5) + 1000), n: 'Today\'s daily board', fmt: v => Number(v).toLocaleString() },   // a new board every day
    { id: 'solo', n: 'Solo high score', fmt: v => Number(v).toLocaleString() },
    { id: 'wins', n: 'Game night wins', fmt: v => Number(v).toLocaleString() },
    { id: 'dsum', n: 'Daily points, all time', fmt: v => Number(v).toLocaleString() }
  ],
  summary(save) {
    if (!save) return null; const b = save.best || {}, top = Math.max(0, b.classic || 0, b.kids || 0, b.pub || 0);
    return (save.wins ? save.wins + ' game night win' + (save.wins === 1 ? '' : 's') + ' · ' : '') + (top ? 'solo best ' + top.toLocaleString() : (save.plays || 0) + ' games played');
  }
});
