# A-Levels Relational

The start screen has three buttons. **Subject** chooses Physics (energy), Maths (sectors and area), Biology (carbon allocation in seedlings) or Chemistry (concentration after mixing). **Customise** groups practice, timing, sound, letter worlds, numbers, Imagi Loci, help, history and downloads. **Play** shows the current premise below the same buttons and switches to Pause or Resume.

Opening either panel pauses the current session. Speed and volume can change without losing the current trial. Changing the subject ends the session and clears the N-back chain. Other changes apply when Play starts a fresh session. The chosen subject persists locally. Select **Done** to save your settings and close the menu. Use **Expand all** to see every group of controls together. Each topic has an introductory Level 1 exercise, with no official exam-board or UCAT difficulty rating.

Start with a ten-trial 1-back round. For each comparison, picture the relationships and decide mentally whether both descriptions can hold. Review the reasoning during Imagi Loci or after ending the session. The original ten-trial sequence can be replayed in Physics under Customise → N-back & premises. Practice generates fresh premises.

## Subject levels

Under **Subject**, the level menu shows the selected subject’s own topic and published levels. Only Physics checks the online catalogue. The playing screen shows the Physics level separately from the N-back distance. Switching levels ends the current session and starts a new chain on Play. An unavailable level leaves the existing selection and paused trial intact.

Level 1 remains local in `physics.js`. Later topics come from [A-levels-physics](https://github.com/mwolfbridge-debug/A-levels-physics). Opening Subject with Physics selected reads only its small catalogue. Only choosing or restoring an extra level imports its generator. The website serves both repositories from the same origin. See the levels repository for the release procedure. The standalone HTML, ZIP and Android packages keep their built-in subjects and do not request online levels.

## Controls and logic

- N sets memory distance, from 1 through 20. Shared letters independently set how many letter identities must be integrated. Even a single letter carries two quantities.
- One to three premises can be presented per trial. Each depends on the same position N trials back. A non-match changes one position. The chosen probability applies to the entire trial. In headphones, the three voices deliver parts of one premise simultaneously.
- Each new premise defines a valid local reference for future trials, even if it conflicts with its predecessor. A new comparison never inherits the verdict for an older pair.
- The generator shuffles blocks of nine outgoing relationships, with two single-device, five double-device and two triple-device links. In a full three-premise comparison the last available device can be Ω to avoid a 27th identity colliding with A–Z.
- The settings and the last ten rows of the most recent twenty sessions stay in this browser. History export uses JSON. Sentience number training and the optional additional digits use separate streams.

## Development

Serve this directory with `python3 -m http.server 8198 --bind 127.0.0.1`. Open `http://127.0.0.1:8198/` and run `node --test tests/*.test.js android/tests/bridge.test.js` to check the logic and audio. The Chrome tests in the release workflow also exercise the offline HTML.

The interface, Imagi Loci, Sentience, shared player and native transport derive from the same owner’s Cross-domain Worlds in dream-unity/Philosophy-of-intelligence at revision 473f32e04f2f932f31b6fbc002755a658079a039. Four subject generators replace the compass premises. The application uses its own storage keys, downloads and Android package.

- `physics.js` draws positive energy splits and evaluates comparisons in integer arithmetic. The test suite independently parses their English.
- `subjects.js` uses separate generators for sector areas and solution concentrations. Biology uses the shared partition engine for carbon allocation.
- In Chemistry compare flasks of the same soluble salt with a single reference. Strength means molar concentration. Unmentioned properties keep their reference values. Mix the indicated portions independently and assume volumes add. Half a flask contributes half its salt and volume. Each blend has concentration Σ(cV)/ΣV. Future trials use the original flasks. Every comparison permits the opposite verdict by exchanging previous flask identities. Review shows the amounts and volumes in relative units.
- `guided.js` contains the original ten and their review calculations. `rounds.js` controls rolling history, world cues, probability and optional digits.
- Emma narrates at 24 kHz. In headphones, Emma, Isabella and Alice read the three parts of each trial. Built-in readings and digit prompts are offline. Custom letter keys and optional device narration prefer a local British female voice where available.
- The game stores mastered 24 kHz, 16-bit PCM using lossless Rice coding. Tests compare the decoded recordings against the original PCM checksums. The web player loads the two extra voices on demand. Offline editions include all three. The background browser stream uses 20 ms Opus packets at 80 kbps for mono or 144 kbps for stereo. Android mixes PCM directly. The mono volume boost reaches 2× at 200%, with peak protection. Stereo retains its existing headroom.
- The release workflow renders new recordings when the vocabulary or builders change. For a manual rebuild, use Python 3.11, NumPy 2.2.6, ONNX Runtime 1.23.2, curl and Node. Run `python3 scripts/build-voices.py /tmp/readings LANE` with 0, 1 and 2 in turn, then `python3 scripts/build-voices.py /tmp/readings combine`. The first run fetches the pinned Kokoro model and styles into that temporary directory. Only the recordings are packaged. The speech builder includes a pronunciation dictionary for the game’s vocabulary and all label forms.
- `python3 scripts/build-offline.py` bundles all subjects and number training into one HTML file and a ZIP. See [Android instructions](android/README.md) for packaging and screen-off tests.
- A successful release publishes the checked game and all three downloads to the web-release branch used by the existing /a-levels/ site module.
