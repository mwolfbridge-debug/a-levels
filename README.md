# A-Levels Relational

Physics Level 1 trains conservation of energy. It is the first topic in the game’s own progression. The level has no official exam-board or UCAT difficulty rating.

Start with a ten-trial 1-back round. For each comparison, picture the transfer and decide mentally whether both descriptions can hold. Review the energy balance during Imagi Loci or after ending the session. The original ten-trial sequence can be replayed from the setup screen. Practice generates new transfers.

## Controls and logic

- N sets memory distance, from 1 through 20. Shared letters independently set how many device identities must be integrated. Even a single device carries two quantities.
- One to three premises can be presented per trial. Each depends on the same position N trials back. A non-match changes one position. The chosen probability applies to the entire trial. In headphones, the three voices deliver parts of one premise simultaneously.
- Each new premise defines a physically valid local split for future trials, even if it conflicts with its predecessor. A new comparison never inherits the verdict for an older pair.
- The generator shuffles blocks of nine outgoing relationships, with two single-device, five double-device and two triple-device links. In a full three-premise comparison the last available device can be Ω to avoid a 27th identity colliding with A–Z.
- The settings and the last ten rows of the most recent twenty sessions stay in this browser. History export uses JSON. Sentience number training and the optional additional digits use separate streams.

## Development

Serve this directory with `python3 -m http.server 8198 --bind 127.0.0.1`. Open `http://127.0.0.1:8198/` and run `node --test tests/*.test.js android/tests/bridge.test.js` to check the logic and audio. The Chrome tests in the release workflow also exercise the offline HTML.

The interface, Imagi Loci, Sentience, shared player and native transport derive from the same owner’s Cross-domain Worlds in dream-unity/Philosophy-of-intelligence at revision 473f32e04f2f932f31b6fbc002755a658079a039. Physics replaces the premise engines. The application uses its own storage keys, downloads and Android package.

- `physics.js` draws positive energy splits and evaluates comparisons in integer arithmetic. The test suite independently parses their English.
- `guided.js` contains the original ten and their review calculations. `rounds.js` controls rolling history, world cues, probability and optional digits.
- After changing the spoken vocabulary, regenerate `speech/physics-voices.js` with `python3 scripts/build-voices.py` on a system with libflite1 and Python 3.11 or 3.12. The built-in voices work offline. The device voice depends on the OS.
- `python3 scripts/build-offline.py` bundles both number and physics training into one HTML file and a ZIP. See [Android instructions](android/README.md) for packaging and screen-off tests.
- A successful release publishes the checked game and all three downloads to the web-release branch used by the existing /a-levels/ site module.
