# Icônes du site à partir du symbole officiel (croix + arc), sans rien redessiner :
#   public/favicon.ico          16, 32 et 48 px, fond transparent (onglets, favoris) ;
#   public/apple-touch-icon.png 180 px, fond blanc (écran d'accueil iOS, qui
#                               remplacerait la transparence par du noir).
# Les fichiers de public/ sont copiés tels quels à la racine du site (/favicon.ico).
# Usage (Pillow) : python -I scripts/favicon.py src/assets/piwet-sante-ayiti-symbole-560.webp public
import sys
from PIL import Image

SRC, OUT = sys.argv[1], sys.argv[2]
sym = Image.open(SRC).convert('RGBA')
# Cadre carré autour du dessin (sans les marges transparentes), pour qu'il
# occupe toute l'icône aux petites tailles.
box = sym.getbbox()
w, h = box[2] - box[0], box[3] - box[1]
side = max(w, h)
square = Image.new('RGBA', (side, side), (255, 255, 255, 0))
square.alpha_composite(sym.crop(box), ((side - w) // 2, (side - h) // 2))

square.save(f'{OUT}/favicon.ico', format='ICO', sizes=[(16, 16), (32, 32), (48, 48)])

# iOS : fond blanc et marge de 12 % de chaque côté.
size, pad = 180, round(180 * 0.12)
touch = Image.new('RGBA', (size, size), (255, 255, 255, 255))
inner = square.resize((size - 2 * pad, size - 2 * pad), Image.LANCZOS)
touch.alpha_composite(inner, (pad, pad))
touch.convert('RGB').save(f'{OUT}/apple-touch-icon.png', optimize=True)
print('favicon.ico (16, 32, 48) ; apple-touch-icon.png', touch.size)
