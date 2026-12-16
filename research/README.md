> **5.4 beta** · [笔杆识别与离线测试](ASTRA.md) · [D3 图解](case-d3/) · [Predictions](barrel-results.csv) · [Replays without predictions](replays/). The 5.3 results below are historical. They do not score the new barrel-only path. For the original build use the [5.3 source tree](https://github.com/MatFaye/PenLab/tree/3aab506).

# Reproduce the PenLab 5.3 evaluation

[Overview](../README.md) · [中文](../README.zh-CN.md) · [All predictions](round3-results.csv) · [Paired differences](round3-pairs.csv) · [Camera checks](camera.csv)

## Which step improved?

The video engine tracks the barrel, estimates a tip path, segments it, scores the letters with an RBF support vector machine and ranks words against a 77,850-entry vocabulary. Version 5.3 changed automatic segmentation. A curved transfer between two letters can look like another stroke. The new rule considers direction, path length, deviation from a straight line, reversal and pauses before accepting an alternating sequence of writing and transfer segments. The [previous engine](engine-52.cjs) and [current engine](../docs/engine.js) share weights and vocabulary.

| Rendered condition | 5.2 first | 5.3 first | 5.3 top five | Correct length, 5.2 → 5.3 | 5.3 raw letters |
| --- | ---: | ---: | ---: | ---: | ---: |
| UJI, regular pauses | 33 | 33 | 35 | 39 → 39 | 22 |
| UCI 175, regular pauses | 38 | 38 | 39 | 40 → 40 | 21 |
| UCI 175, short pauses | 34 | 35 | 36 | 36 → 37 | 20 |
| UCI 175, unequal band spacing | 37 | 37 | 39 | 39 → 40 | 19 |
| UCI 175, curved transfers | 2 | 37 | 38 | 6 → 39 | 20 |
| **Total, 40 per row** | **144** | **180** | **187** | **160 → 195** | **102** |

Correct length means that the count of estimated letter segments matched the word length. Raw letters are independent best guesses before word search. On 27 of the 40 words, 5.3 ranked the target first in all five conditions. The unequal-spacing case fixed `romance` and lost `casa`. The latter ranked behind `gwen`.

## How the challenge was made

1. [Sample 40 words](round3_data.py) using seed 175053, eight per length from 3 through 7. Each is in the vocabulary. Earlier evaluation words and the demonstration words are excluded. An earlier curved-motion batch informed development and is excluded from these results.
2. Concatenate isolated tablet glyphs, simulate pen lifts, then [render](render_occlusion.py) a moving barrel with two bands. The silent H.264 clips contain 512 × 352 pixels at 30 fps, with no hand, ink or visible tip. The UJI row covers ten writers held out from classifier training. The other four rows share the same 200 UCI 175 glyphs across conditions. Those glyphs were held out, but the single UCI 175 writer contributed 400 other training glyphs. The 200 clips are paired and correlated.
3. [Decode every clip](round3.cjs) with FFmpeg and run the JavaScript tracker on anonymous files. Neither engine receives the word, its length, the marker coordinates or boundaries. Save [5.3](round3-final.jsonl) and [5.2](round3-previous.jsonl) predictions before joining to the [key](round3-key.jsonl). The hashes support consistency checks and have no external timestamp.
4. [Score](score_round3.py) and [cross-check](audit_round3.py) the results. The [ten interactive clips](../docs/challenge) take the first ten words in generation order and cycle through the conditions. The app loads the public answer key upon reveal. Anyone can read it, so use these clips for demonstration.

The six camera checks had known answers. See [source links and raw guesses](camera.csv). The four public benchmark examples include three recordings of “above”. The other two are excerpts from demonstrations on X. The clips themselves are excluded from this distribution. **No estimate of general camera accuracy follows from this set.**

## Check a downloaded copy

Run from the project root. Checking the packaged files and saved predictions requires only Python 3 plus standard shell utilities. The video smoke test also needs Node.js, FFmpeg and ffprobe.

```bash
set -eu
cd research
python check_release.py
sha256sum -c final.sha256 release.sha256 round3-protocol.sha256
sha256sum -c round3-final.sha256 round3-previous.sha256
python score_round3.py
python audit_round3.py
node --max-old-space-size=16 verify.cjs
```

The smoke test runs two short MP4s, reverses their estimated paths, checks a static frame repeated 900 times, verifies two-point geometry and reads a cropped first letter. The Node heap flag limits V8 old space only. It does not measure a browser’s total memory or video decoder resources.

## Rebuild all 200 clips

Work in a separate checkout. Scoring and sample selection overwrite generated files. A full rerun with the versions below produced byte-identical prediction logs for both engines. Other codecs and versions can change the pixels and hashes.

Tested on Linux with Python 3.12, Node 24.24.0, FFmpeg 7.1.6 with libx264, NumPy 2.3.5, SciPy 1.17.0, Pillow 13.0.0 and scikit-learn 1.8.0. Bash, curl and GNU coreutils are also used.

```bash
set -eu
cd research
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
bash acquire.sh
D=$(mktemp -d)
cp round3-final.jsonl round3-previous.jsonl "$D/"
python round3_data.py datasets/uci175.zip "$D/new"
bash run_round3.sh "$D/new"
python score_round3.py "$D/new"
python select_final.py "$D/new" ../docs/challenge
python audit_round3.py
cmp round3-final.jsonl "$D/round3-final.jsonl"
cmp round3-previous.jsonl "$D/round3-previous.jsonl"
```

## Refit the letter models

Continue from the same directory after acquiring the archives. The standard model uses 4,160 UJI training letters. It correctly classified 1,849 of 2,080 pre-segmented test letters. The compact model adds 20 glyphs from each of 20 UCI 175 classes. Features are 16 normalized points sampled at equal arc-length intervals and 15 weighted displacements. The video tests use the resulting float32 weights.

```bash
python build_model.py --test
python transfer_model.py datasets/uci175.zip "$D/compact.bin"
cmp "$D/compact.bin" ../docs/model/compact.bin
sha256sum -c final.sha256
node --max-old-space-size=16 verify.cjs --uji
```

[Source archives and attribution](../docs/NOTICE.txt) · [Archive checksums](sources.sha256) · [Model and engine checksums](final.sha256)
