# One-Armed Hero

A dark-fantasy roguelike played on a five-reel slot machine. Portrait, touch first, one HTML file.

Play: https://ojojboll-ui.github.io/slot-dungeon/

Demo play only. There is no real money in this build.

## The game

- **Slot:** 5 × 3 reels, 10 fixed lines, expanding wild on reels 2–4, scatter free spins (10/15/25 at ×3), Hold & Spin
  with three fixed prizes, bonus buy, a single-reel respin priced at its expected value, and a 50/50 gamble.
  RTP 96.00%, maximum win 5,000 × bet. The full maths is in [docs/PAR.md](docs/PAR.md).
- **Dungeon:** every spin is also a turn of combat. The middle row attacks and every win does something: blades hit,
  shields block, flasks heal. Realms are generated without end, each with its own palette, backdrop, enemies and boss.
- **The two never mix.** Credits change only through stakes and wins. The hero has separate health, and the dungeon
  pays in souls, which have no cash value. Nothing in the dungeon alters the reels, the paytable or the RTP.

## Build

    npm install
    npm run build        # writes index.html and dist/artifact.html
    npm test             # paytable, RNG, wallet and RTP checks
    npm run par          # exact RTP by full enumeration; add -- --write --mc 20000000 to regenerate docs/PAR.md

Everything on screen and everything you hear is generated in code at start-up. There are no image or audio files.

| Path | What it holds |
|---|---|
| `src/slot/` | Reel strips, paytable, evaluation, features, wallet and round history |
| `src/meta/` | Classes, charms, enemies, realm and map generation, combat rules |
| `src/gfx/` | Pixel-art sculpting with normal maps, character rigs, backdrops, the WebGL lighting and CRT renderer |
| `src/audio/` | FM and sample synthesis, the sequencer and the songs |
| `src/ui/` | Screens, the fight screen, rules and settings overlays |
| `tools/` | PAR calculation, balance bot, audio checks, build |

## Regulatory notes

Built in line with common remote-gaming technical standards:

- integer credit accounting, with every pay an exact multiple of the stake
- unbiased draws from the platform's cryptographic generator (rejection sampling)
- the outcome is settled and saved before it is shown, so an interrupted round resumes with the same result
- RTP, rules, paytable and line map are available in game; the last 50 rounds are kept in a history
- session clock, net position and reality checks are always available
- wins at or below the stake are not celebrated
- jurisdiction profiles in `src/config.js`: the UK profile removes autoplay, turbo and bonus buy and enforces a
  2.5 second minimum spin

**This build cannot be certified as it stands.** A real-money release needs the RNG and game logic on a server, an
operator wallet integration, testing by an accredited lab (GLI-19 or the local equivalent) and a licence. The
client-side maths here is the reference implementation that such a server would run.
