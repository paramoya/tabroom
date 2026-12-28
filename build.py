# Rebuilds index.html (the site page) from src/tabroom.html, the same Tab Room page that runs in Claude.
# Usage: python3 build.py [path/to/node_modules/firebase]   (the optional path refreshes the vendored Firebase SDK)
import os, shutil, sys
here = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(here, 'src', 'tabroom.html'), encoding='utf-8').read()
if len(sys.argv) > 1:
    for f in ('firebase-app-compat.js', 'firebase-auth-compat.js', 'firebase-firestore-compat.js', 'firebase-database-compat.js'):
        shutil.copy(os.path.join(sys.argv[1], f), os.path.join(here, 'vendor', f))
inject = ('<link rel="stylesheet" href="site.css">\n'
          '<script src="vendor/firebase-app-compat.js"></script>\n<script src="vendor/firebase-auth-compat.js"></script>\n'
          '<script src="vendor/firebase-firestore-compat.js"></script>\n<script src="vendor/firebase-database-compat.js"></script>\n<script src="config.js"></script>\n<script src="site.js"></script>\n')
marker = '<script>\n{\n'
assert src.count(marker) == 1, 'app script marker not found'
open(os.path.join(here, 'index.html'), 'w', encoding='utf-8').write(src.replace(marker, inject + marker))
print('built index.html')
