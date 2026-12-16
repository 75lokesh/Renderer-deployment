# Quick notes PDF renderer

## Browser reader

Open `index.html` in a browser to read the included electrochemistry chapter directly. Use **Open JSON** to display another compatible quick-notes JSON file. The reader runs locally and does not upload the file. The sidebar links jump to topics.

The reader also accepts book JSON files with a `notes` array, such as `geography.json`. It displays each chapter's summary, sections, key points, examples, analogies, key concepts, connections, practice suggestions and references. The sidebar links to each chapter. The same format is supported by the desktop PDF app and command-line PDF renderer.

For a JSON file with topic `images` entries that refer to local image paths, open the JSON and use **Open image folder** to select the referenced image folder (or its parent). The images stay on your device. Missing files appear with their expected path and caption. Browsers may not support folder selection on every device.

Mathematics notes in this book format can contain inline `$...$` or `\(...\)` and display `$$...$$` or `\[...\]` LaTeX. The browser renders these using the bundled KaTeX assets without a network connection. The PDF renderer currently prints the source notation as text.

For Render deployment, push this project to a Git repository and create a Blueprint in Render using that repository. `render.yaml` builds a static site containing only the browser reader and its assets.

## PDF renderer

The included PDF renders the supplied electrochemistry notes in the style of the reference: Kalam handwriting, an ivory background, a turquoise chapter banner, numbered topics, and colored formula cards. The chapter heading and introduction appear once; page breaks are automatic.

Run with Python 3 and ReportLab installed. On Windows, double-click `Start Notes Studio.bat` to open the interface, choose a JSON file and output location, and generate or open the PDF. The supplied electrochemistry file is selected by default.

You can also run the renderer from the command line:

```powershell
python -m pip install reportlab
python render_notes.py electrochemistry_single_heading.json electrochemistry_quick_notes.pdf
```

The renderer reads the chapter content and colors from the JSON file. It uses the included Kalam fonts, from [Google Fonts](https://github.com/google/fonts/tree/main/ofl/kalam), and Windows Segoe UI Symbol for characters missing from Kalam. Formula cards use the input's `plain_text` field; they do not typeset LaTeX.
