import { subjectFromQuery, trimContact, validateContact } from './contact-form.js'

const valid = {
  fullName: 'Marie Joseph',
  email: 'marie@exemple.ht',
  organization: 'Ministère de la Santé',
  subject: 'general',
  message: 'Nous souhaitons discuter d’un partenariat de recherche.',
}

describe('validateContact (mêmes règles que l’API)', () => {
  it('formulaire valide : aucune erreur ; les espaces autour des textes ne comptent pas', () => {
    expect(validateContact(valid)).toEqual({})
    expect(validateContact({ ...valid, fullName: '  Marie  ' })).toEqual({})
    expect(trimContact({ ...valid, fullName: '  Marie  ', message: `  ${valid.message}\n` })).toMatchObject({
      fullName: 'Marie',
      message: valid.message,
    })
  })

  it.each([
    [{ fullName: '' }, { fullName: 'required' }],
    [{ fullName: '   ' }, { fullName: 'required' }],
    [{ fullName: 'M' }, { fullName: 'tooShort' }],
    [{ fullName: 'x'.repeat(151) }, { fullName: 'tooLong' }],
    [{ fullName: 'Marie\nJoseph' }, { fullName: 'invalid' }],
    [{ email: '' }, { email: 'required' }],
    [{ email: 'pas-un-email' }, { email: 'email' }],
    [{ email: 'marie@localhost' }, { email: 'email' }],
    [{ email: `${'a'.repeat(250)}@exemple.ht` }, { email: 'email' }],
    [{ organization: '' }, { organization: 'required' }],
    [{ organization: 'x'.repeat(201) }, { organization: 'tooLong' }],
    [{ subject: 'medical' }, { subject: 'required' }],
    [{ message: '' }, { message: 'required' }],
    [{ message: 'Trop court.' }, { message: 'tooShort' }],
    [{ message: 'a'.repeat(3001) }, { message: 'tooLong' }],
    [{ message: 'Message assez long\u0007 avec un caractère de contrôle.' }, { message: 'invalid' }],
  ])('%j → %j', (patch, expected) => {
    expect(validateContact({ ...valid, ...patch })).toEqual(expected)
  })

  it('retours à la ligne et tabulations permis dans le message', () => {
    expect(validateContact({ ...valid, message: 'Bonjou,\nNou ta renmen kolabore.\tMèsi anpil !' })).toEqual({})
  })

  it('plusieurs erreurs à la fois', () => {
    expect(Object.keys(validateContact({ ...valid, fullName: '', email: 'x', message: '' }))).toEqual([
      'fullName',
      'email',
      'message',
    ])
  })
})

describe('subjectFromQuery', () => {
  it('reconnaît les objets prévus, ignore le reste', () => {
    expect(subjectFromQuery('partenariat')).toBe('partnership')
    expect(subjectFromQuery('assistance')).toBe('technical-assistance')
    expect(subjectFromQuery('question')).toBe('general')
    expect(subjectFromQuery('autre')).toBe('other')
    expect(subjectFromQuery('partnership')).toBe('general')
    expect(subjectFromQuery(null)).toBe('general')
    expect(subjectFromQuery('<script>')).toBe('general')
  })
})
