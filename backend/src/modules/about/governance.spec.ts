import { BadRequestException } from '@nestjs/common';
import { buildGovernanceTree, type GovernanceRow } from './about.service.js';
import { assertValidParent } from './admin-about.service.js';

const row = (id: string, parent_id: string | null, name: string, locale: 'fr' | 'ht' = 'fr'): GovernanceRow => ({
  id,
  parent_id,
  code: id,
  governance_translations: [{ locale, name, role: null, description: null }],
});

describe('buildGovernanceTree', () => {
  it('construit l’arbre dans l’ordre reçu, avec la langue effective', () => {
    const tree = buildGovernanceTree(
      [row('ag', null, 'Assemblée générale'), row('ca', 'ag', 'Konsèy', 'ht'), row('de', 'ag', 'Direction')],
      'ht',
    );
    expect(tree).toHaveLength(1);
    expect(tree[0]).toMatchObject({ code: 'ag', locale: 'fr', fallback: true });
    expect(tree[0].children.map((c) => [c.code, c.locale, c.fallback])).toEqual([
      ['ca', 'ht', false],
      ['de', 'fr', true],
    ]);
  });

  it('omet un organe dont le parent n’est pas publié (absent de la liste)', () => {
    expect(buildGovernanceTree([row('ca', 'ag-brouillon', 'Conseil')], 'fr')).toEqual([]);
  });

  it('omet un organe sans texte utilisable, et ses enfants', () => {
    const sansTexte = { ...row('ag', null, 'x'), governance_translations: [] };
    expect(buildGovernanceTree([sansTexte, row('ca', 'ag', 'Conseil')], 'fr')).toEqual([]);
  });
});

describe('assertValidParent', () => {
  const all = [
    { id: 'ag', parent_id: null },
    { id: 'ca', parent_id: 'ag' },
    { id: 'comite', parent_id: 'ca' },
  ];

  it('accepte la racine ou un parent valide', () => {
    expect(() => assertValidParent(all, 'comite', null)).not.toThrow();
    expect(() => assertValidParent(all, 'comite', 'ag')).not.toThrow();
  });

  it('refuse l’organe lui-même, un descendant (cycle) ou un parent inconnu', () => {
    expect(() => assertValidParent(all, 'ca', 'ca')).toThrow(BadRequestException);
    expect(() => assertValidParent(all, 'ag', 'comite')).toThrow('Hiérarchie invalide');
    expect(() => assertValidParent(all, 'ag', 'inconnu')).toThrow('Organe parent inconnu');
  });
});
