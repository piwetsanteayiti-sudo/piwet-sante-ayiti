import { buildNavigationTree } from './navigation.service.js';

const rows = [
  {
    id: 'accueil',
    parent_id: null,
    route: '/',
    sort_order: 10,
    navigation_translations: [{ locale: 'fr' as const, label: 'Accueil' }],
  },
  {
    id: 'recherche',
    parent_id: null,
    route: '/recherche',
    sort_order: 20,
    navigation_translations: [
      { locale: 'fr' as const, label: 'Recherche' },
      { locale: 'ht' as const, label: 'Rechèch' },
    ],
  },
  {
    id: 'publications',
    parent_id: 'recherche',
    route: '/publications',
    sort_order: 30,
    navigation_translations: [{ locale: 'en' as const, label: 'Publications' }],
  },
  {
    id: 'sans-libelle',
    parent_id: null,
    route: '/vide',
    sort_order: 40,
    navigation_translations: [],
  },
];

describe('buildNavigationTree', () => {
  it('prend le libellé de la langue demandée quand il existe', () => {
    const [, recherche] = buildNavigationTree(rows, 'ht');
    expect(recherche).toMatchObject({ label: 'Rechèch', locale: 'ht', fallback: false });
  });

  it('se replie sur le français, en le signalant, sans passer par le créole', () => {
    const [accueil, recherche] = buildNavigationTree(rows, 'es');
    expect(accueil).toMatchObject({ label: 'Accueil', locale: 'fr', fallback: true });
    expect(recherche).toMatchObject({ label: 'Recherche', locale: 'fr', fallback: true });
  });

  it('range les sous-menus sous leur parent', () => {
    const [, recherche] = buildNavigationTree(rows, 'en');
    expect(recherche.children).toEqual([
      { route: '/publications', label: 'Publications', locale: 'en', fallback: false, children: [] },
    ]);
  });

  it('ignore une entrée sans aucun libellé et le signale', () => {
    const missing = vi.fn();
    const tree = buildNavigationTree(rows, 'fr', missing);
    expect(tree.map((e) => e.route)).toEqual(['/', '/recherche']);
    expect(missing).toHaveBeenCalledWith('/vide');
  });

  it('ignore un sous-menu dont le libellé manque dans toute la chaîne de repli', () => {
    const [, recherche] = buildNavigationTree(rows, 'fr');
    // « Publications » n'existe qu'en anglais : absent de la chaîne de repli (fr).
    expect(recherche.children).toEqual([]);
  });
});
