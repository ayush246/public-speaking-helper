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

After an update (`git pull`), run `npm install` once; `npm start` then rebuilds the app by itself.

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

| Work | Stage | Personal |
|---|---|---|
| Office presentation | Conference keynote | Family gathering |
| Investor pitch | Public speech in a town square | Wedding toast |
| Video call | Class or workshop | |
| Interview panel | | |

Each has its own acoustics, background sound, host and cast. The interview is a conversation from the first question to the last. Pick a friendly, neutral or tough crowd.

Things can go wrong, as they do: a phone rings, someone comes in late, the screen goes black, a face on the call freezes. Run far over time and the host steps in. Turn off “Let things go wrong” if you want a quiet room.

## Getting better

- **Say what’s coming up.** “Best man toast on Saturday, five minutes, I’m terrified” sets the room, the time and the crowd. Say it or type it, then change any word of the sentence it fills in.
- **Plan your talk.** A shape that suits the room, with a time for each part. The language model can suggest points; it leaves blanks for your own facts. Save talks to give them again.
- **Bring your slides** as a PDF or as pictures.
- **Work on one skill:** pauses, pace, fillers, eye contact, pitch variety or volume. The gauge, the cues and the report then follow that skill.
- **Drills.** One minute each: breathing for nerves, pauses, fillers, pace, lifting the words that matter, and answering a surprise question on the spot.
- **Progress.** Every skill over time, and your last 40 reports with their recordings, kept in your browser.

## While you speak

If you forget one side of the room, that edge of the screen glows until you look there.

| | |
|---|---|
| Look around | Move the mouse, or turn on head tracking and turn your head |
| Walk | Hold A or D, where there is room to walk |
| Change slide | Left and right arrows, or a presentation clicker |
| Pause, start again or leave | P or Esc |
| Notes, gauges, captions | N, G, C. Points on the notes card are ticked off as you make them |
| Hide everything but the clock | H |
| Finish | The Finish button, or say "thank you" and stop |
| Talk over someone | Just keep talking. They give way |

The light beside the clock is a speaker's traffic light: green, yellow when it is time to wrap up, red when time is up.

## Afterwards

**Watch it back.** You stand in the room again and hear your recording, while the people react as they did to you, with their names above their heads. Jump from one reaction to the next.

**Say a line again.** The report picks the sentence most worth another try. Say it differently, and the same listeners compare the two versions. Their reactions come from the language model and can vary from one time to the next.

The report starts with one thing to keep and one to fix first, with a drill for it. Then: how closely the room listened, which sentences landed and with whom, what three listeners tell you on the way out (press play to hear them), how you handled each question, which of your notes you left out, and your voice in figures.

## How it works

One unbroken stream runs from your microphone to the audience:

1. Your voice goes to a speech recogniser on this computer, which writes words down about a quarter of a second behind you, "um"s included.
2. Each thought goes to a small language model that plays the people in the front seats. It decides what kind of statement it was and how each person takes it. They react at their own speed, and the people around them follow.
3. When you slow down, the next speaker prepares their line. The first phrase is turned into sound while the rest is still being written, so they can answer about when a real person would.

Volume, pace, pitch and pauses are measured from the sound itself. The report adds which sentences landed, with whom, and a content review by the same language model. A small model can misjudge, so treat its opinion as one listener's.

## Privacy

Everything stays on this computer: voice, words, video, scores. Reports, recordings and saved talks are kept in your browser until you delete them under Settings. The local server only accepts connections from this machine. (If you point `OLLAMA_HOST_URL` at another computer, your words go there.) The one exception is the fallback transcript in a browser without the local speech models, which asks the browser maker's service; you can turn it off.

## Code

- `src/app/` the interface: Angular and Angular Material. `greenroom.ts` holds the settings and moves between screens; `takes.ts` keeps finished reports.
- `src/core/live/` the performance itself. `session.js` runs it from introduction to applause, `flow.js` decides whose turn it is, `mind.js` holds the prompts, `people.js` the characters, `points.js` the notes card. Edit characters in `people.js`, and what can go wrong at the top of `director.js`.
- `src/core/scene/` people, crowd, rooms, camera, and `director.js`, which moves the audience.
- `src/core/audio/` room sound, voices and microphone. `src/core/analysis/` measurements, the skills to work on, and the report. `src/core/drills.js` the drills.
- `src/core/scenarios.js` text, plan and settings for each room. To add one, give it an entry here, a cast in `people.js`, a set in `scene/venues.js`, its closing lines in `session.js`, a description in `mind.js`, and a picture with `tools/thumbs.mjs`.
- `server/` the local server: speech recognition, voices, pronunciation, and the link to Ollama.
- `tools/sounds.mjs` cuts, cleans and measures the recordings in `public/audio` (needs ffmpeg).
- `tools/` one-off scripts that turned the original avatars, animations and Poly Haven files into `public/cast` and `public/props`. They need Blender 5 and the source files. You don't need them to run the app.

Tests: `npm test` for the logic. `node test/flow.mjs office` for one whole performance with the real models, `node test/extras.mjs office` for one with notes, a surprise and running over time, `node test/controls.mjs pitch` for planning, slides, pausing, saved reports and a drill, `node test/soak.mjs 60 folder` to rehearse for an hour and `node test/soak-report.mjs folder` to read the result. After changing a prompt, `node test/judge.mjs` scores how well the audience tells true from false and jokes from facts, and `node test/questions.mjs` prints what they would ask, `node test/comments.mjs` what they would tell you on the way out, and `node test/shape.mjs` how fairly the on-the-spot drill judges. `node test/rooms.mjs 60` loads rooms over and over, `node test/sound.mjs` plays every room into a file and measures its echo and levels, and `npm run test:motion` has everyone act out hundreds of reactions and counts sudden jerks. (They use a stand-in speaker, never your microphone, and need Edge and `npm run build`).

## Licence

The code is under the [MIT License](LICENSE). The avatars, sounds, pictures and models listed below keep their own licences.

## Credits

Built with Angular, Angular Material, three.js, N8AO, MediaPipe, PDF.js and sherpa-onnx.

- Speech recognition: NVIDIA Nemotron Speech Streaming 0.6B, converted by the sherpa-onnx project. [NVIDIA Open Model License](https://www.nvidia.com/en-us/agreements/enterprise-software/nvidia-open-model-license/).
- Voices: [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M), Apache 2.0. Pronunciation: CMUdict, Copyright (C) 1993-2015 Carnegie Mellon University, BSD licence.
- Audience minds: Qwen 3.5 4B through Ollama.
- People and motion capture: [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox), MIT License, Copyright (c) Microsoft Corporation. Converted, with lighter versions for crowds (`public/cast`).
- Head tracking: MediaPipe Face Landmarker by Google, Apache 2.0 (`public/models`).
- Places, furniture and materials: [Poly Haven](https://polyhaven.com), CC0 (`public/props`).
- Sounds: recordings by 57 people on [Freesound](https://freesound.org), all CC0, by way of the FSD50K data set. [public/audio/SOURCES.md](public/audio/SOURCES.md) names every one.
