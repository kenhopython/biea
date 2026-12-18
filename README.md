# OceanEcho · 雙頻聲納魚群辨識系統

[繁體中文](https://kenhopython.github.io/biea/?lang=zh) · [English](https://kenhopython.github.io/biea/?lang=en)

Open a sample or choose a paired echogram (lower frequency on the left, higher on the right).
The 18/38 kHz CNN and strong-echo scanner run in your browser. Crops stay on your device.
Use the legend to toggle groups, click to pin, or press Esc to unpin a region.

The 170 annotated pairs share one transect. Scores describe model matches, not independently validated accuracy. Outlines in that transect come from EVR annotations. Uploaded images are scanned for relative colour patterns. The 140 NMDC samples provide survey context, not verified species labels.

Data provenance: [Echoregions](https://github.com/OSOceanAcoustics/echoregions/tree/store_notebook_data/docs/source/notebook_data) and [Norwegian Marine Data Centre](https://doi.org/10.21335/NMDC-1713052835). See [source manifest](sources.csv) and [sample manifest](metadata.csv) for file references and hashes.

To preview this deployment locally, serve this folder over HTTP, for example with `python -m http.server 8000 --bind 127.0.0.1`, and open http://localhost:8000/.
