# Greenroom

Practise public speaking in front of a 3D audience that listens to what you say and how you say it. Each person has their own knowledge and temper: the engineer shakes their head at a wrong figure the intern nods along to, jokes land with some and not others, and people cut in, ask follow-up questions and talk back in their own voices. It all runs on your computer.

| ![A boardroom with colleagues around the table](public/rooms/office.webp) | ![A full auditorium](public/rooms/auditorium.webp) | ![Wedding guests at their tables](public/rooms/wedding.webp) |
|---|---|---|

## Run it

You need Node 22.22.3, 24.15, 26 or newer, [Ollama](https://ollama.com), and about 5 GB of disk. A graphics card with 8 GB of memory runs everything at once.

Built and tested on Windows 11 with Edge and an NVIDIA RTX 4060. Nothing in it is meant to be Windows-only, but macOS, Linux and other graphics cards are untested: reports are welcome.

    npm install
    npm run setup     (once: fetches the speech and language models)
    npm start

The browser opens by itself; if not, open http://localhost:5210 in **Edge or Chrome** and allow the microphone. Wear headphones if you can: the room is positioned around you, and you hear your own voice echo in it.

Ollama is started for you if it isn’t running. If a model is missing the app still runs. Without Ollama the audience reacts to your voice but not your words; without the speech models it falls back to the browser's voices and recognition.

`npm run dev` starts the same thing with live reload on port 5199.

## Choosing a language model

The default, `qwen3.5:4b`, is the only one tested. It has to answer in a few tenths of a second while the room is being drawn, so a larger model makes the audience slower, not better, unless your graphics card has room for it.

After the talk speed matters less. You can have a larger model write the feedback and keep the quick one for the audience. To change either, copy `.env.example` to `.env`, edit it, and run `npm run setup` again.

| Your computer | Audience: `GREENROOM_MODEL` | Feedback: `GREENROOM_REVIEW_MODEL` |
|---|---|---|
| Less than 8 GB of graphics memory | `qwen3.5:2b` (2.7 GB) | leave empty |
| 8 GB | `qwen3.5:4b` (3.3 GB, default) | leave empty |
| 8 GB, and 32 GB or more of main memory | `qwen3.5:4b` | `qwen3.5:35b-a3b` (22 GB) |
| 24 GB or more of graphics memory | `qwen3.5:4b` | `qwen3.5:27b` (17 GB) |

Everything but the default row is a starting point, not a measurement. If the larger model is missing or fails to load, the quick one does the feedback. Try a model with `node test/judge.mjs` before you settle on it.

## Rooms

Office presentation, conference keynote, public speech in a town square, family gathering, wedding toast, interview panel. Each has its own acoustics, background sound, host and cast. The interview is a conversation from the first question to the last. Pick a friendly, neutral or tough crowd.

Things can go wrong, as they do: a phone rings, someone comes in late, the screen goes black. Run far over time and the host steps in. Turn off “Let things go wrong” if you want a quiet room.

## While you speak

| | |
|---|---|
| Look around | Move the mouse, or turn on head tracking and turn your head |
| Walk | Hold A or D (not in the interview or at the family table) |
| Change slide | Left and right arrows, or a presentation clicker |
| Notes card | N. Points are ticked off as you make them |
| Finish | The Finish button, or say "thank you" and stop |
| Talk over someone | Just keep talking. They give way |

## Afterwards

The report shows how closely the room listened, which sentences landed and with whom, what three listeners tell you on the way out (press play to hear them), how you handled each question, which of your notes you left out, how you coped with surprises, and your progress in that room.

## How it works

One unbroken stream runs from your microphone to the audience:

1. Your voice goes to a speech recogniser on this computer, which writes words down about a quarter of a second behind you, "um"s included.
2. Each thought goes to a small language model that plays the people in the front seats. It decides what kind of statement it was and how each person takes it. They react at their own speed, and the people around them follow.
3. When you slow down, the next speaker prepares their line. The first phrase is turned into sound while the rest is still being written, so they can answer about when a real person would.

Volume, pace, pitch and pauses are measured from the sound itself. The report adds which sentences landed, with whom, and a content review by the same language model. A small model can misjudge, so treat its opinion as one listener's.

## Privacy

Everything stays on this computer: voice, words, video, scores. The local server only accepts connections from this machine. (If you point `OLLAMA_HOST_URL` at another computer, your words go there.) The one exception is the fallback transcript in a browser without the local speech models, which asks the browser maker's service; you can turn it off.

## Code

- `src/app/` the interface: Angular and Angular Material.
- `src/core/live/` the performance itself. `session.js` runs it from introduction to applause, `flow.js` decides whose turn it is, `mind.js` holds the prompts, `people.js` the characters, `points.js` the notes card. Edit characters in `people.js`, and what can go wrong at the top of `director.js`.
- `src/core/scene/` people, crowd, rooms, camera, and `director.js`, which moves the audience.
- `src/core/audio/` room sound, voices and microphone. `src/core/analysis/` measurements and the report.
- `src/core/scenarios.js` text and settings for each room.
- `server/` the local server: speech recognition, voices, pronunciation, and the link to Ollama.
- `tools/` one-off scripts that turned the original avatars, animations and Poly Haven files into `public/cast` and `public/props`. They need Blender 5 and the source files. You don't need them to run the app.

Tests: `npm test` for the logic. `node test/flow.mjs office` for one whole performance with the real models, `node test/extras.mjs office` for one with notes, a surprise and running over time, `node test/soak.mjs 60 folder` to rehearse for an hour and `node test/soak-report.mjs folder` to read the result. After changing a prompt, `node test/judge.mjs` scores how well the audience tells true from false and jokes from facts, and `node test/questions.mjs` prints what they would ask, and `node test/comments.mjs` what they would tell you on the way out. `node test/rooms.mjs 60` loads rooms over and over, and `npm run test:motion` has everyone act out hundreds of reactions and counts sudden jerks. (They use a stand-in speaker, never your microphone, and need Edge and `npm run build`).

## Licence

The code is under the [MIT License](LICENSE). The avatars, sounds, pictures and models listed below keep their own licences.

## Credits

Built with Angular, Angular Material, three.js, N8AO, MediaPipe and sherpa-onnx.

- Speech recognition: NVIDIA Nemotron Speech Streaming 0.6B, converted by the sherpa-onnx project. [NVIDIA Open Model License](https://www.nvidia.com/en-us/agreements/enterprise-software/nvidia-open-model-license/).
- Voices: [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M), Apache 2.0. Pronunciation: CMUdict, Copyright (C) 1993-2015 Carnegie Mellon University, BSD licence.
- Audience minds: Qwen 3.5 4B through Ollama.
- People and motion capture: [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox), MIT License, Copyright (c) Microsoft Corporation. Converted, with lighter versions for crowds (`public/cast`).
- Head tracking: MediaPipe Face Landmarker by Google, Apache 2.0 (`public/models`).
- Places, furniture and materials: [Poly Haven](https://polyhaven.com), CC0 (`public/props`).

Recorded sounds in `public/audio`, all from Wikimedia Commons, trimmed and level-adjusted:

- `applause.ogg`: "Slow starting applause" by stephan, public domain
- `murmur.ogg`: "1 minute at the alexa mall in berlin" by thore, public domain
- `laugh-crowd.ogg`: "approx 800 laughter only 1" by lonemonk (freesound.org), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)
- `laugh-group.ogg`: "Menschen-Lachen" by Geckomove, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) (this edited file is under the same licence)
- `cough*.ogg`: Smith, Ashurst, Jack, Woodcock and Earis, "The description of cough sounds by healthcare professionals", [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/)
