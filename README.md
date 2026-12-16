[![PenLab · Handwriting from motion. Replay of 363 frames from a simulated writing video.](artwork/penlab.svg)](https://matfaye.github.io/PenLab/)

<p align="center">
  <strong>When the pen tip disappears behind a hand, how much can its motion tell us?</strong>
</p>
<p align="center">
  <a href="https://matfaye.github.io/PenLab/"><b>Open PenLab</b></a> &nbsp; · &nbsp;
  <a href="https://matfaye.github.io/PenLab/#bench">Try a blind clip</a> &nbsp; · &nbsp;
  <a href="https://github.com/MatFaye/PenLab/raw/refs/heads/main/downloads/PenLab-Windows-x64.zip">Windows x64</a> &nbsp; · &nbsp;
  <a href="https://github.com/MatFaye/PenLab/raw/refs/heads/main/downloads/PenLab-Android.apk">Android</a> &nbsp; · &nbsp;
  <a href="README.zh-CN.md">简体中文</a>
</p>

PenLab follows the visible part of a pen, estimates where the hidden tip moved and ranks English words that fit the path. You can inspect each letter, change the tracking points and run the same recording again. Video, audio and predictions stay on your device.

## Watch a guess take shape

Click **Try a sample**. In this [12-second simulation](docs/assets/barrel.mp4) the camera sees two bands on a pen. The tip and ink never appear. The banner above replays the estimated path. The app decodes the video and computes a new result when you run it.

| What PenLab sees | What it returns |
| --- | --- |
| 363 frames, no sound | Four estimated letter intervals |
| Best match for each interval | `m` &nbsp; `a` &nbsp; `t` &nbsp; `k` |
| After ranking whole words | **math** · mark · mask · meta · hath |

The last letter looks enough like a **k** to win in isolation. The dictionary moves **math** to first place. Turn off the frequency prior or inspect alternative letters to see how much the guess depends on language.

**Try to break it.** Run [blind clip 08](https://matfaye.github.io/PenLab/#bench), count the segments, then choose **Reveal word**. A misplaced boundary can change the entire answer.

## What works today

| Automatic first choice | Correct | What the test covers |
| --- | ---: | --- |
| [Rendered videos](research/round3-results.csv) | **180 / 200** | 40 in-dictionary words filmed virtually under five paired conditions |
| [Camera recordings](research/camera.csv) | **1 / 6** | Six known examples, three with the same word. Both viral clips missed. |

**Real footage remains experimental.** The simulations have two visible bands and no hand, shadows or camera shake. The camera set is too small and repetitive to estimate accuracy on new recordings. Scores rank candidates and have no probability calibration.

In the simulation, raw letter choices spelled 102 words correctly. Word search raised that to 180, with 187 correct in the first five. Version 5.3 fixed 37 errors and introduced one relative to 5.2. Most of the gain came from separating curved pen lifts from writing. [Inspect the protocol and rerun both versions →](research/README.md)

## Use your own video

1. **Record** one English letter or a single word of up to 12 letters. Keep the camera still and two contrasting marks on the barrel in frame. Select up to 30 seconds. H.264 MP4 is a good starting point.
2. **Check the overlay.** If the tracker slips, mark the point nearest the tip first, then a second point farther up the barrel. If the marks are A and B, the estimated tip is `A + r(A − B)`. Set `r` to the tip-to-A distance divided by the A-to-B distance. Strong perspective or a rolling pen can distort the estimate.
3. **Inspect the letters.** PenLab uses scratch sounds when available and motion cues when silent. Adjust rotation or segment boundaries to see how the answer changes.
4. **Share a reproducible record.** Export JSON to rerun from tracked points, CSV for the time series or SVG for the drawing. Copy a record without answers for a second opinion. A trace can reveal the writing. Use recordings you have permission to analyze.

## Get PenLab 5.3.0

| Platform | How to run |
| --- | --- |
| [Web](https://matfaye.github.io/PenLab/) | Open in a recent browser. Switch between English and 简体中文 in the header. |
| [Windows x64 · ZIP](https://github.com/MatFaye/PenLab/raw/refs/heads/main/downloads/PenLab-Windows-x64.zip) | Extract **the entire folder** and launch `PenLab.exe`. Targets Windows 10/11 with .NET Framework 4.8 and [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/). The executable is unsigned. |
| [Android · APK](https://github.com/MatFaye/PenLab/raw/refs/heads/main/downloads/PenLab-Android.apk) | Direct install on Android 8+ with a current System WebView. Project-signed APK. No internet, camera or microphone permission requested. |

Both app packages bundle the same engine, models and examples. Analysis works offline with the system web runtime installed. This release was checked in a browser and verified for file parity. Native-device testing is pending. [Checksums](downloads/SHA256SUMS) · [Build the apps](native/README.md)

## Run locally

With Python 3 installed, run this in the project root and open [localhost:8000](http://localhost:8000/).

```bash
python -m http.server 8000 --bind 127.0.0.1 --directory docs
```

The [tracker and classifiers](docs/engine.js), [analysis interface](docs/analyze.js) and [record format](docs/records.js) run client-side. No API key or inference server is required.

The models use UJI Pen Characters and Character Trajectories. The vocabulary draws on SCOWL and Peter Norvig’s word counts. [Data, changes and third-party notices](docs/NOTICE.txt) · [SCOWL license](docs/model/SCOWL-license.txt)
