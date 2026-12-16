[![PenLab · Handwriting from motion. Replay of 363 frames from a simulated writing video.](artwork/penlab.svg)](research/ASTRA.md)

<p align="center">
  <strong>When the pen tip disappears behind a hand, how much can its motion tell us?</strong>
</p>
<p align="center">
  <a href="research/ASTRA.md"><b>5.4 test report</b></a> &nbsp; · &nbsp;
  <a href="research/case-d3/">Compare nine traces</a> &nbsp; · &nbsp;
  <a href="https://github.com/MatFaye/PenLab/raw/refs/heads/astra/barrel-offline/downloads/PenLab-Windows-x64.zip">Windows x64</a> &nbsp; · &nbsp;
  <a href="https://github.com/MatFaye/PenLab/raw/refs/heads/astra/barrel-offline/downloads/PenLab-Android.apk">Android</a> &nbsp; · &nbsp;
  <a href="README.zh-CN.md">简体中文</a>
</p>

**5.4 beta** tracks the visible pen barrel, uses scratch sounds to estimate contact, then draws possible strokes for PP-OCRv6 to read in English or Chinese. The page shows the literal reading, optional English word search and a separate trajectory model. Inference runs on the device.

## One recording, nine reconstructions

[Download the D3 replay](https://github.com/MatFaye/PenLab/raw/refs/heads/astra/barrel-offline/research/replays/browser-D3.json). In 5.4 choose **Import or paste a record** and analyze. This file contains no video, voice recording or prediction. Open the timing comparison and switch between the first and sixth panels.

[![Nine reconstructions. Orange dots are the start of each segment.](research/case-d3/views.svg)](research/case-d3/)

**One more frame at each end changes the top word from `above` to `there`.** Without sound, the model finds only two groups and ranks `der` first. Inspect the [timing plot, interventions and scripts](research/case-d3/).

## Try your own video

1. Use a recording you have permission to analyze. Select up to 30 seconds, keep the camera steady and retain the writing sounds. Check that the fixed crop excludes the tip, shadows, writing and any answer captions throughout.
2. Select Chinese or English and confirm the crop. If needed, mark two points along the visible barrel, lower point first. Disable English word search for names or invented words.
3. Compare direct text, dictionary candidates and the trajectory model. Change grouping, word breaks, angle or projection distance to see what holds up. Phones use the full model by default. Quick preview is optional.
4. Export ordered stroke JSON for interchange. A full record also includes poses, sound levels, settings and predictions. Copy for review sends only strokes and grouping to the clipboard. A trace can reveal the writing. Review it before sharing.

## What the tests show

| Input | First choice | Scope |
| --- | --- | --- |
| Four cropped public recordings | Browser 4/4, FFmpeg 3/4 | Three use the same word. L3 changes from a to d |
| Two silent excerpts from X | 0/2 | Missed boundaries in both OrionStar and Hello World |
| One manually traced Chinese diagram | 第一财经 | 11 of 12 drawing styles agree on the same input |

These answers were known during development. There is no blind score on unseen recordings. [5.4 test report](research/ASTRA.md) · [Predictions](research/barrel-results.csv) · [Legacy 5.3 simulation](research/README.md)

## Get PenLab 5.4 beta

| Platform | How to run |
| --- | --- |
| [Web source](docs/) | Serve the branch locally as shown below. Wait for “Ready offline”. [GitHub Pages](https://matfaye.github.io/PenLab/) still serves stable 5.3. |
| [Windows x64 · ZIP](https://github.com/MatFaye/PenLab/raw/refs/heads/astra/barrel-offline/downloads/PenLab-Windows-x64.zip) | Extract **the entire folder** and launch `PenLab.exe`. Targets Windows 10/11 with .NET Framework 4.8 and [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/). The executable is unsigned. |
| [Android · APK](https://github.com/MatFaye/PenLab/raw/refs/heads/astra/barrel-offline/downloads/PenLab-Android.apk) | Direct install on Android 8+ with a current System WebView. Project-signed APK. No internet, camera or microphone permission requested. |

All 67 web assets in both archives match this branch. Desktop Chrome passed offline tests. Windows and Android launch, file selection, recognition and export still need native device testing. [Checksums](downloads/SHA256SUMS) · [Build instructions](native/README.md)

## Run locally

With Python 3 installed, run this in the project root and open [localhost:8000](http://localhost:8000/).

```bash
python -m http.server 8000 --bind 127.0.0.1 --directory docs
```

No API key or inference server is required. The first web visit caches about 20.5 MB. [Tracker](docs/rod.js) · [Drawing and OCR](docs/ocr/motion.js) · [Data and model notices](docs/NOTICE.txt)
