import { maskEmail } from './mask-email.js';

describe('maskEmail', () => {
  it('ne garde que la première lettre de l’identifiant et du domaine', () => {
    expect(maskEmail('marie.dupont@exemple.org')).toBe('m***@e***.org');
    expect(maskEmail('a@b.co.ht')).toBe('a***@b***.ht');
  });

  it('valeur qui n’est pas une adresse : « *** »', () => {
    for (const value of ['', 'sans-arobase', '@exemple.org', 'a@sansPoint', null, 42]) expect(maskEmail(value)).toBe('***');
  });
});
