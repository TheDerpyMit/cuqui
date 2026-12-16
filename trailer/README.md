# Cuqui / Launch film

40 seconds at 24 frames per second, 1920 x 1080. The editable project uses Python, NumPy, OpenCV, Pillow and FFmpeg. No browser is needed to render the included captures.

## Render on Windows

Extract the entire archive. Open PowerShell in the trailer folder. Use Python 3.12 with Arial and Times New Roman installed and FFmpeg on PATH.

    python -m pip install numpy opencv-python pillow
    python score.py
    python film.py proof
    python film.py

The last command replaces Cuqui-Trailer.mp4 in the parent folder. Use a copy to preserve the original.

## Edit

The render(t) function in film.py uses seconds. Change the timing in score.py alongside it. The score is synthesized at 48 kHz with Cuqui's CC0 click and slide samples. Credits are included in webui/public/browser-sounds/SOURCE.md.

- 00–06  Meet Cuqui and new tab
- 06–12  Spaces and the vertical sidebar
- 12–18  Quick search and Quiet Reader
- 18–24  Wikipedia bang and Saturn
- 24–32  Appearance and four themes
- 32–35  Wordmark color
- 35–40  Chrome and glass wave, closing logo

ui0.png through ui10.png are captures from Cuqui's React preview shell. The film composites the cursor, typing and color demonstration separately. The scenes use procedural graphics and projected panels. No footage or music from the reference is embedded.

The optional capture.py and spaces.py scripts require the original Cuqui checkout, matching webui/dist build and Edge. They prepare a temporary copy with selected startup states. The compiled names are build-specific. Keep the supplied captures when rendering independently.
