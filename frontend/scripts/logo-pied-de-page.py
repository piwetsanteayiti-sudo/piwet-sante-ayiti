# Recompose le logo officiel pour la carte blanche du pied de page (maquette p. 9) :
# symbole + filet + nom, sans la ligne de signature (affichée sous la carte).
# Aucun élément redessiné : morceaux du logo officiel, filet rose raccourci,
# nom centré sur le symbole. Coordonnées propres à src/assets/piwet-sante-ayiti-logo.png
# (2424 x 1080) ; à revoir si ce fichier change.
# Usage (Pillow) : python -I scripts/logo-pied-de-page.py src/assets/piwet-sante-ayiti-logo.png <dossier>
import sys
from PIL import Image
SRC, OUT = sys.argv[1], sys.argv[2]
src = Image.open(SRC).convert('RGBA')
sym = src.crop((128, 177, 820, 901))            # symbole (croix + arc), 692 x 724
txt = src.crop((1061, 177, 2094, 762))          # PIWÈT / SANTE AYITI / FÒMASYON · RECHÈCH
sep = src.crop((940, 300, 953, 301))            # 1 ligne du filet rose, étirée ensuite
H = sym.height
ty = (H - txt.height) // 2                      # texte centré sur le symbole
sep = sep.resize((sep.width, txt.height + 40))
W = sym.width + 121 + sep.width + 109 + txt.width
out = Image.new('RGBA', (W, H), (255, 255, 255, 0))
out.alpha_composite(sym, (0, 0))
out.alpha_composite(sep, (sym.width + 121, ty - 20))
out.alpha_composite(txt, (sym.width + 121 + sep.width + 109, ty))
out.save(f'{OUT}/logo-pied-source.png')
print('source', out.size)
for width in (180, 360):
    h = round(H * width / W)
    img = out.resize((width, h), Image.LANCZOS)
    img.save(f'{OUT}/piwet-sante-ayiti-logo-pied-{width}.webp', 'WEBP', quality=92, method=6)
    print(width, h)
