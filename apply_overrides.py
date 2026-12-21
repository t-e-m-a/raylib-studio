from pathlib import Path
import sys

root=Path(sys.argv[1]).resolve()
custom=Path(__file__).resolve().parent
html=root/'index.html'
content=html.read_text(encoding='utf-8')
content=content.replace('<title>C/C++ Web IDE</title>','<title>Raylib Studio — Browser C++ IDE</title>')
content=content.replace('<link rel="stylesheet" href="./src/style.css" />','<link rel="stylesheet" href="./src/style.css" />\n    <link rel="stylesheet" href="./src/raylib-studio-theme.css" />')
html.write_text(content,encoding='utf-8')
(root/'src'/'raylib-studio-theme.css').write_text((custom/'overrides'/'theme.css').read_text(encoding='utf-8'),encoding='utf-8')
print('Branding + Monaco-compatible theme applied.')
