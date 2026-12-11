const assert = require('assert')
const { getLocaleContext } = require('../../../helper/config')

describe('helper/config', () => {
  describe('getLocaleContext', () => {
    it('should split the locale code into language and country', () => {
      assert.deepStrictEqual(getLocaleContext({ localeCode: 'en-gb' }), { languageCode: 'EN', countryCode: 'GB' })
      assert.deepStrictEqual(getLocaleContext({ localeCode: 'es-ES' }), { languageCode: 'ES', countryCode: 'ES' })
      assert.deepStrictEqual(getLocaleContext({ localeCode: 'de_DE' }), { languageCode: 'DE', countryCode: 'DE' })
    })

    it('should return no country if the locale code has none or an unsupported one', () => {
      assert.deepStrictEqual(getLocaleContext({ localeCode: 'fr' }), { languageCode: 'FR', countryCode: null })
      assert.deepStrictEqual(getLocaleContext({ localeCode: 'es-419' }), { languageCode: 'ES', countryCode: null })
    })

    it('should return null if there is no usable language', () => {
      assert.strictEqual(getLocaleContext({}), null)
      assert.strictEqual(getLocaleContext({ localeCode: null }), null)
      assert.strictEqual(getLocaleContext({ localeCode: '' }), null)
      assert.strictEqual(getLocaleContext({ localeCode: 'english' }), null)
    })
  })
})
