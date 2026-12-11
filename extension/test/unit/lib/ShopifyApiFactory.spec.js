const assert = require('assert')
const sinon = require('sinon')
const ApiFactory = require('../../../lib/ShopifyApiFactory')

describe('ShopifyApiFactory', () => {
  it('should pass country and locale from the config to the Storefront API', () => {
    const api = ApiFactory.buildStorefrontApi({
      config: { shopifyShopAlias: 'example', shopifyHeadlessStorefrontAccessToken: 'token', countryCode: 'de', localeCode: 'en-gb' },
      log: { warn: sinon.stub() }
    }, { deviceIp: '127.0.0.1' })

    assert.strictEqual(api.apiUrl, 'https://example.myshopify.com/api/2026-01/graphql.json')
    assert.strictEqual(api.countryCode, 'DE')
    assert.deepStrictEqual(api.localeContext, { languageCode: 'EN', countryCode: 'GB' })
  })
})
