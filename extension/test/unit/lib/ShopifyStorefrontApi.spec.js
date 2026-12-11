const assert = require('assert')
const sinon = require('sinon')
const ShopifyStorefrontApi = require('../../../lib/ShopifyStorefrontApi')
const CartError = require('../../../models/Errors/CartError')
const queries = require('../../../lib/queries')

describe('ShopifyStorefrontApi', () => {
  let api
  let logger

  beforeEach(() => {
    logger = { error: sinon.stub(), warn: sinon.stub() }
    api = new ShopifyStorefrontApi('https://example.myshopify.com', '127.0.0.1', 'token', logger)
    sinon.stub(api, '_request')
  })

  afterEach(() => {
    sinon.restore()
  })

  describe('getCart', () => {
    const cartId = 'gid://shopify/Cart/1'

    const buildLine = (id, name, values) => ({
      node: {
        id,
        merchandise: {
          selectedOptions: [{ name, value: values[0] }],
          product: { options: [{ id: '1', name, optionValues: values.map(value => ({ id: value, name: value })) }] }
        }
      }
    })
    const buildResponse = (...edges) => ({ data: { cart: { id: cartId, lines: { edges } } } })

    it('should request the cart in the language and country of the locale', async () => {
      api.localeContext = { languageCode: 'EN', countryCode: 'GB' }
      api.countryCode = 'DE'
      api._request.resolves(buildResponse())

      await api.getCart(cartId)

      const [query, variables] = api._request.firstCall.args
      assert.ok(query.includes('query getCart($cartId: ID!, $languageCode: LanguageCode, $countryCode: CountryCode) @inContext(language: $languageCode, country: $countryCode) {'))
      assert.deepStrictEqual(variables, { cartId, languageCode: 'EN', countryCode: 'GB' })
    })

    it('should request the cart with the language only if the locale has no country', async () => {
      api.localeContext = { languageCode: 'EN', countryCode: null }
      api._request.resolves(buildResponse())

      await api.getCart(cartId)

      const [query, variables] = api._request.firstCall.args
      assert.ok(query.includes('query getCart($cartId: ID!, $languageCode: LanguageCode) @inContext(language: $languageCode) {'))
      assert.deepStrictEqual(variables, { cartId, languageCode: 'EN' })
    })

    it('should request the cart without a context if there is no locale', async () => {
      api._request.resolves(buildResponse(buildLine('1', 'Größe', ['Einheitsgröße'])))

      await api.getCart(cartId)

      sinon.assert.calledOnce(api._request)
      const [query, variables] = api._request.firstCall.args
      assert.ok(query.includes('query getCart($cartId: ID!) {'))
      assert.ok(!query.includes('@inContext'))
      assert.deepStrictEqual(variables, { cartId })
    })

    it('should restore a translated default title but keep other translated options', async () => {
      api.localeContext = { languageCode: 'ES', countryCode: 'ES' }
      api._request.onFirstCall().resolves(buildResponse(
        buildLine('1', 'Título', ['Título predeterminado']),
        buildLine('2', 'Tamaño', ['Talla única']),
        buildLine('3', 'Tamaño', ['Adultos', 'Niños'])
      ))
      api._request.onSecondCall().resolves(buildResponse(
        buildLine('1', 'Title', ['Default Title']),
        buildLine('2', 'Größe', ['Einheitsgröße']),
        buildLine('3', 'Größe', ['Erwachsene', 'Kinder'])
      ))

      const cart = await api.getCart(cartId)

      sinon.assert.calledWithExactly(api._request.secondCall, queries.getCartLineOptions, { cartId })
      assert.deepStrictEqual(cart.lines.edges, [
        buildLine('1', 'Title', ['Default Title']),
        buildLine('2', 'Tamaño', ['Talla única']),
        buildLine('3', 'Tamaño', ['Adultos', 'Niños'])
      ])
    })

    it('should not request the original options if no product has a single translated option value', async () => {
      api.localeContext = { languageCode: 'EN', countryCode: 'GB' }
      api._request.resolves(buildResponse(buildLine('1', 'Title', ['Default Title']), buildLine('2', 'Size', ['S', 'M'])))

      await api.getCart(cartId)

      sinon.assert.calledOnce(api._request)
    })

    it('should still return the translated cart if requesting the original options failed', async () => {
      const line = buildLine('1', 'Título', ['Título predeterminado'])
      api.localeContext = { languageCode: 'ES', countryCode: 'ES' }
      api._request.onFirstCall().resolves(buildResponse(line))
      api._request.onSecondCall().rejects(new Error('timeout'))

      const cart = await api.getCart(cartId)

      assert.deepStrictEqual(cart.lines.edges, [line])
      sinon.assert.calledOnce(logger.error)
    })
  })

  describe('updateCartAttributes', () => {
    const attributes = [{ key: 'customer_type', value: 'b2c' }]

    it('should send the attributes and return the attributes of the updated cart', async () => {
      api._request.resolves({ data: { cartAttributesUpdate: { cart: { attributes }, userErrors: [], warnings: [] } } })

      const result = await api.updateCartAttributes('gid://shopify/Cart/1', attributes)

      sinon.assert.calledOnceWithExactly(api._request, queries.updateCartAttributes, { cartId: 'gid://shopify/Cart/1', attributes })
      assert.deepStrictEqual(result, attributes)
    })

    it('should return an empty array if the cart has no attributes', async () => {
      api._request.resolves({ data: { cartAttributesUpdate: { cart: { attributes: null }, userErrors: [], warnings: [] } } })

      assert.deepStrictEqual(await api.updateCartAttributes('gid://shopify/Cart/1', []), [])
    })

    it('should throw a cart error on user errors', async () => {
      api._request.resolves({
        data: {
          cartAttributesUpdate: {
            cart: null,
            userErrors: [{ field: ['attributes', '0', 'value'], message: 'Value is too long', code: 'INVALID' }],
            warnings: []
          }
        }
      })

      await assert.rejects(api.updateCartAttributes('gid://shopify/Cart/1', attributes), err => {
        assert.ok(err instanceof CartError)
        assert.deepStrictEqual(err.errors, [{ shopifyCode: 'INVALID', message: 'Value is too long', entityId: undefined }])
        return true
      })
    })

    it('should throw if the response contains no cart', async () => {
      api._request.resolves({ errors: [{ message: 'Throttled' }] })

      await assert.rejects(api.updateCartAttributes('gid://shopify/Cart/1', attributes), /Error updating cart attributes/)
      sinon.assert.calledOnce(logger.error)
    })
  })
})
