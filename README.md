<p align="center"><img src="docs/logo.png" width="88" alt="OpenGrammar logo"></p>

<h1 align="center">OpenGrammar</h1>

<p align="center">A free, open-source writing assistant for Chrome that runs on your own computer.</p>

<p align="center">
  <a href="https://github.com/Hariprashad-Ravikumar/OpenGrammar/actions/workflows/ci.yml"><img src="https://github.com/Hariprashad-Ravikumar/OpenGrammar/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT license"></a>
</p>

OpenGrammar checks what you type in text boxes on the web. It underlines spelling, grammar and punctuation mistakes as you write, and you fix them with one click. It can also rewrite a sentence, change the tone, tell you how a message will come across, draft text for you and format citations.

Grammar and spelling come from [LanguageTool](https://github.com/languagetool-org/languagetool), and rewrites and tone come from a small language model through [Ollama](https://ollama.com). Both run on your machine. Your text goes to `localhost` and nowhere else. There is no account, no subscription and no tracking.

![Suggestion card on a misspelled word](docs/screenshot-card.png)

![Review panel with a writing score and all suggestions](docs/screenshot-review.png)

![A formal rewrite by a local model, ready to replace the text](docs/screenshot-rewrite.png)

The panel screenshots are taken by a [test](scripts/e2e.mjs) that loads the packaged extension in Chromium with real LanguageTool and Ollama servers, types a message and uses both.

## What it does

### As you type

- Spelling, grammar, punctuation and commonly confused words, underlined in red. Click an underline to see the fix, then accept it, dismiss it, add the word to your dictionary or turn that check off.
- Clarity checks in blue: passive voice, wordy phrases ("in order to" becomes "to") and long sentences.
- Style checks in purple: hedging words ("I think", "maybe") and your serial comma preference.
- A badge in the corner of the field shows how many suggestions are open. Click it for the panel.

### In the panel

Click the badge, or press <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>O</kbd>.

- Review shows a writing score, counts by type, every suggestion in one list and a button that fixes all the spelling and grammar at once.
- Rewrite can improve, shorten, clarify, simplify or expand the whole field or just your selection. It can also shift the tone to formal, casual, friendly, confident, academic, technical or professional, or turn it into the active voice. Select one word to get its meaning and synonyms that fit the sentence.
- Tone gives an instant formality and tone reading with a reading-ease score, all computed in the page. With Ollama running you also get a description of how the text will come across and feedback aimed at a general, academic, technical or professional reader.
- Write takes a request ("a polite reply declining the meeting") and inserts the draft at the cursor.

### From the toolbar button

- Cite this page in APA 7, MLA 9 or Chicago 17. OpenGrammar reads the page's citation tags, Open Graph tags and JSON-LD, fills in authors, title, date, DOI and the rest, and lets you correct any field before you copy.
- Turn checking on or off everywhere, or only for the current site.
- See whether LanguageTool and Ollama are reachable.

### In settings

- Server addresses, language and model.
- Switches for every check, the long-sentence limit, the serial comma rule and checks you turned off from a card.
- Sites to skip, the minimum field height and whether to check single-line boxes.
- A personal dictionary with import and export.

There is no plagiarism or AI-text detector. Both need a large online database, and that would mean sending your text away.

## Install

You need Chrome or another Chromium browser (Edge, Brave, Arc), plus LanguageTool. Ollama is optional; without it everything works except the AI features.

### 1. Get the extension

Download `opengrammar-0.1.0.zip` from the [latest release](https://github.com/Hariprashad-Ravikumar/OpenGrammar/releases/latest) and unzip it.

Or clone the repository, which also has the Docker file and demo page used below:

```bash
git clone https://github.com/Hariprashad-Ravikumar/OpenGrammar.git
```

### 2. Load it in Chrome

1. Open `chrome://extensions`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and pick the folder that holds `manifest.json`.
4. Pin OpenGrammar from the puzzle-piece menu so the toolbar button is easy to reach.

The settings page opens after install. You can come back to it from the toolbar button.

### 3. Start LanguageTool

With Docker:

```bash
docker run -d --name opengrammar-languagetool --restart unless-stopped -p 127.0.0.1:8081:8010 erikvl87/languagetool
```

Or run `docker compose up -d` in the cloned repository.

That starts LanguageTool on `http://localhost:8081`, the address OpenGrammar uses by default. It listens on your own machine only.

Without Docker, install Java 17 or newer, download the LanguageTool desktop zip from [languagetool.org](https://languagetool.org/download/), unzip it and run this inside the folder:

```bash
java -cp languagetool-server.jar org.languagetool.server.HTTPServer --port 8081
```

For better results with words like "their" and "there", LanguageTool can use n-gram data. The [LanguageTool wiki](https://dev.languagetool.org/finding-errors-using-n-gram-data) explains how to download it and start the server with `--languageModel`.

### 4. Start Ollama (optional, for AI features)

Install Ollama from [ollama.com](https://ollama.com), then pull a model:

```bash
ollama pull llama3.2:3b
```

Ollama only accepts requests from origins it trusts, so allow the extension:

- macOS app: `launchctl setenv OLLAMA_ORIGINS "chrome-extension://*"`, then quit and reopen Ollama.
- Linux service: `sudo systemctl edit ollama`, add `Environment="OLLAMA_ORIGINS=chrome-extension://*"` under `[Service]`, then `sudo systemctl restart ollama`.
- Windows: add a user environment variable `OLLAMA_ORIGINS` with the value `chrome-extension://*`, then restart Ollama.
- Docker: `docker compose --profile ai up -d` starts Ollama with this already set. Pull the model with `docker exec opengrammar-ollama ollama pull llama3.2:3b`.

Any chat model works. `llama3.2:3b` and `qwen2.5:3b` run on a laptop CPU. Bigger models write better rewrites and need more memory. Change the model in settings.

### 5. Try it

Click into any larger text box on the web and type something with a mistake in it. The repo also has a test page, `demo/index.html`. For pages opened from disk you have to allow it first: open the extension's details in `chrome://extensions` and turn on **Allow access to file URLs**.

## Privacy

OpenGrammar reads the text of the field you are typing in. It sends that text to the LanguageTool address in your settings for checking, and to the Ollama address when you ask for a rewrite, tone reading or draft. With the default settings both addresses are `localhost`, so nothing leaves your computer.

Settings sync through your Chrome profile like any other extension's. The personal dictionary is stored locally. OpenGrammar has no server of its own and collects nothing. If you point it at a LanguageTool or Ollama server on another machine, your text goes to that machine, and Chrome will ask you for permission first.

## Where it works and where it doesn't

It works in ordinary text areas and in rich editors built on `contenteditable`, which covers most email, chat, social and CMS editors. Single-line boxes are off by default; turn them on in settings.

It skips fields that ask not to be checked (`spellcheck="false"` or `data-opengrammar="off"`), code editors such as CodeMirror and Monaco, password boxes and fields shorter than 30 px. You can change the last two in settings.

Known limits:
- Google Docs draws its text on a canvas, so OpenGrammar cannot read it there.
- Grammar coverage is the open-source LanguageTool. It catches less than the hosted premium service, and some confused words need the n-gram data mentioned above.
- AI output quality depends on the model you run. Small models sometimes return odd rewrites; you always see the text before it replaces anything.

## How it is built

Plain JavaScript modules and Manifest V3, with no build step and no runtime dependencies.

```
manifest.json
src/background/service-worker.js   sends requests to LanguageTool and Ollama
src/content/                       underlines, cards, badge, panel (in a shadow root)
src/lib/                           pure logic shared by every part
  languagetool.js                  /v2/check client and result mapping
  style-rules.js                   passive voice, wordy phrases, hedging, serial comma, long sentences
  ollama.js                        prompts and /api/chat client
  citations.js                     APA, MLA and Chicago formatting, metadata extraction
  tone.js, issues.js, text.js, dictionary.js, settings.js
src/popup/                         toolbar popup and citation builder
src/options/                       settings page
```

Content scripts can't call `http://localhost` from an `https` page, so they message the service worker, which makes the request. Suggestions shift with your edits while you type and refresh after a short pause. Every replacement checks that the text it is about to change is still there, and goes through the browser's own editing command so undo works and page frameworks see the change.

## Development

```bash
npm install
npm test                 # unit tests and a jsdom run of the content script
npm run lint
npm run check:manifest   # manifest is valid and every file it names exists
LT_URL=http://localhost:8081 npm run test:integration   # against a running LanguageTool
npm run package          # dist/opengrammar-<version>.zip
node scripts/e2e.mjs     # the packaged extension in real Chromium, see the top of the file
```

To work on the in-page UI without reloading the extension, start LanguageTool with `--allow-origin "*"`, serve the repo root (`npx http-server .`) and open `/demo/preview.html`. A small stand-in for the `chrome.*` APIs in `demo/preview-stub.js` lets the real content script run in a normal tab.

CI runs lint, the manifest check and the tests on Node 22 and 24, runs the integration test against a LanguageTool container, and uploads the packaged extension.

Issues and pull requests are welcome.

## License

[MIT](LICENSE). OpenGrammar is an independent project and is not affiliated with any commercial writing-assistant company. LanguageTool and Ollama are separate projects with their own licenses.
