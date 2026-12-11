const assert = require('assert')
const { getLocaleContext } = require('../../../helper/config')

describe('helper/config', () => {
  describe('getLocaleContext', () => {
    it('should split the locale code into language and country', () => {
      assert.deepStrictEqual(getLocaleContext({ localeCode: 'en-gb' }), { languageCode: 'EN', countryCode: 'GB' })
      assert.deepStrictEqual(getLocaleContext({ localeCode: 'es-ES' }), { languageCode: 'ES', countryCode: 'ES' })
      assert.deepStrictEqual(getLocaleContext({ localeCode: 'de_DE' }), { languageCode: 'DE', countryCode: 'DE' })
    })

    it('should use the regional language codes of Shopify', () => {
      assert.deepStrictEqual(getLocaleContext({ localeCode: 'pt-br' }), { languageCode: 'PT_BR', countryCode: 'BR' })
      assert.deepStrictEqual(getLocaleContext({ localeCode: 'pt-PT' }), { languageCode: 'PT_PT', countryCode: 'PT' })
      assert.deepStrictEqual(getLocaleContext({ localeCode: 'zh-cn' }), { languageCode: 'ZH_CN', countryCode: 'CN' })
      assert.deepStrictEqual(getLocaleContext({ localeCode: 'zh_TW' }), { languageCode: 'ZH_TW', countryCode: 'TW' })
    })

    it('should use the base language if Shopify has no code for the region', () => {
      assert.deepStrictEqual(getLocaleContext({ localeCode: 'pt' }), { languageCode: 'PT', countryCode: null })
      assert.deepStrictEqual(getLocaleContext({ localeCode: 'pt-ao' }), { languageCode: 'PT', countryCode: 'AO' })
      assert.deepStrictEqual(getLocaleContext({ localeCode: 'zh-hk' }), { languageCode: 'ZH', countryCode: 'HK' })
    })

    it('should support languages with three-letter codes', () => {
      assert.deepStrictEqual(getLocaleContext({ localeCode: 'fil-ph' }), { languageCode: 'FIL', countryCode: 'PH' })
      assert.deepStrictEqual(getLocaleContext({ localeCode: 'ckb-iq' }), { languageCode: 'CKB', countryCode: 'IQ' })
    })

    it('should return no country if the locale code has none or an unsupported one', () => {
      assert.deepStrictEqual(getLocaleContext({ localeCode: 'fr' }), { languageCode: 'FR', countryCode: null })
      assert.deepStrictEqual(getLocaleContext({ localeCode: 'es-419' }), { languageCode: 'ES', countryCode: null })
    })

    it('should return null if there is no language supported by Shopify', () => {
      assert.strictEqual(getLocaleContext({}), null)
      assert.strictEqual(getLocaleContext({ localeCode: null }), null)
      assert.strictEqual(getLocaleContext({ localeCode: '' }), null)
      assert.strictEqual(getLocaleContext({ localeCode: 'english' }), null)
      assert.strictEqual(getLocaleContext({ localeCode: 'xx-de' }), null)
    })
  })
})
