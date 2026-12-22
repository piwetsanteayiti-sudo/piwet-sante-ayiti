import { toExcerpt } from './search.service.js';

describe('toExcerpt', () => {
  it('décode les entités produites par sanitize-html et les entités numériques', () => {
    expect(toExcerpt('Santé &amp; soins &lt;b&gt; &quot;cité&quot; &#233;tude &#x00E9;té&nbsp;fin')).toBe(
      'Santé & soins <b> "cité" étude été fin',
    );
    // Entité nommée inconnue : laissée telle quelle (texte brut, affiché échappé).
    expect(toExcerpt('a &eacute; b')).toBe('a &eacute; b');
  });

  it('remplace par une espace un code de contrôle ou hors plage', () => {
    expect(toExcerpt('a&#0;b&#x7f;c&#1114112;d')).toBe('a b c d');
  });

  it('normalise les blancs et renvoie une chaîne vide pour une valeur non textuelle', () => {
    expect(toExcerpt('  un \n\t deux  ')).toBe('un deux');
    expect(toExcerpt(null)).toBe('');
    expect(toExcerpt(42)).toBe('');
  });

  it('coupe à 200 caractères au plus, sur une fin de mot, avec des points de suspension', () => {
    const text = 'mot '.repeat(80);
    const excerpt = toExcerpt(text);
    expect(excerpt.length).toBeLessThanOrEqual(200);
    expect(excerpt.endsWith('mot…')).toBe(true);
    expect(toExcerpt('x'.repeat(300))).toBe(`${'x'.repeat(199)}…`);
    expect(toExcerpt('court')).toBe('court');
  });
});
