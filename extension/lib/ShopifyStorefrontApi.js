const request = require('request-promise-native')

const queries = require('./queries/index')
const CartError = require('../models/Errors/CartError')

class ShopifyStorefrontApi {
  /**
   * @param {string} shopUrl
   * @param {string} buyerIp
   * @param {string} headlessStorefrontAccessToken
   * @param {SDKContextLog} logger A generic logger instance, e.g. current step context's .log property.
   * @param {string?} apiVersion
   * @param {string?} countryCode ISO 3166-1 alpha-2 code set on the cart's buyer identity; determines cart currency
   * @param {LocaleContext?} localeContext language and country to get cart texts for; null for the shop's primary language
   */
  constructor (shopUrl, buyerIp, headlessStorefrontAccessToken, logger, apiVersion = '2026-01', countryCode = null, localeContext = null) {
    this.apiUrl = new URL(`/api/${apiVersion}/graphql.json`, shopUrl).toString()
    this.buyerIp = buyerIp
    this.countryCode = countryCode
    this.headlessStorefrontAccessToken = headlessStorefrontAccessToken
    this.localeContext = localeContext
    this.logger = logger

    if (!buyerIp) logger.warn('No buyer IP passed')
  }

  /**
   * @param {string} customerStorefrontApiAccessToken
   * @param {string?} companyLocationId
   * @returns {Promise<string>}
   */
  async createCartForCustomer (customerStorefrontApiAccessToken, companyLocationId) {
    const createCartResult = await this._request(
      queries.createCartForCustomer,
      { buyerIdentity: this._buildBuyerIdentity({ customerAccessToken: customerStorefrontApiAccessToken, companyLocationId }) }
    )

    const cartId = ((((createCartResult || {}).data || {}).cartCreate || {}).cart || {}).id
    if (cartId) return cartId

    this.logger.error({ response: JSON.stringify(createCartResult) }, 'Error creating cart for a customer.')
    throw new Error('Error loading cart')
  }

  /**
   * @returns {Promise<string>}
   */
  async createCart () {
    let createCartResult
    try {
      const variables = this.countryCode ? { buyerIdentity: this._buildBuyerIdentity() } : {}
      createCartResult = await this._request(queries.createCart, variables)
    } catch (err) {
      this.logger.error({ errorMessage: err.message, statusCode: err.statusCode, code: err.code }, 'Error creating an anonymous cart.')
      throw new Error('Error loading cart')
    }

    const cartId = ((((createCartResult || {}).data || {}).cartCreate || {}).cart || {}).id
    if (cartId) return cartId

    this.logger.error({ response: JSON.stringify(createCartResult) }, 'Error creating an anonymous cart.')
    throw new Error('Error loading cart')
  }

  /**
   * @param {string} cartId
   * @returns {Promise<ShopifyCart|null>} null if the cart was not found
   */
  async getCart (cartId) {
    const shopifyCartResult = await this._request(
      queries.getCart(this.localeContext),
      this._buildGetCartVariables(cartId)
    )

    const shopifyCart = ((shopifyCartResult || {}).data || {}).cart

    // not found, expected after checkout
    if (shopifyCart === null) return null

    if (!shopifyCart) {
      this.logger.error({ response: JSON.stringify(shopifyCartResult) }, 'Error fetching Shopify cart')
      throw new Error('Error loading cart contents')
    }

    if (this.localeContext) await this._restoreDefaultTitles(shopifyCart)

    return this._convertShopifyAmountsToNumbers(shopifyCart)
  }

  async addCartLines (cartId, lines) {
    const response = await this._request(queries.addCartLines, { cartId, lines })

    await this._handleCartUserErrors(response, 'cartLinesAdd', lines, cartId)

    return response
  }

  async updateCartLines (cartId, lines) {
    const response = await this._request(queries.updateCartLines, { cartId, lines })

    await this._handleCartUserErrors(response, 'cartLinesUpdate', lines, cartId)

    return response
  }

  async deleteCartLines (cartId, lineIds) {
    const response = await this._request(queries.deleteCartLines, { cartId, lineIds })

    await this._handleCartUserErrors(response, 'cartLinesRemove', lineIds, cartId)

    return response
  }

  /**
   * @param {string} cartId
   * @param {StorefrontApiCustomerAccessToken?} customerAccessToken pass null to remove a customer from the cart
   * @param {string?} companyLocationId
   * @returns {Promise<Object>}
   */
  async updateCartBuyerIdentity (cartId, customerAccessToken, companyLocationId) {
    const response = await this._request(
      queries.updateCartBuyerIdentity,
      {
        cartId,
        buyerIdentity: this._buildBuyerIdentity({
          customerAccessToken: (customerAccessToken || {}).accessToken || null,
          companyLocationId
        })
      }
    )

    await this._handleCartUserErrors(response, 'cartBuyerIdentityUpdate', [], cartId)

    return response
  }

  /**
   * Replaces all attributes of a cart.
   *
   * @param {string} cartId
   * @param {{ key: string, value: string }[]} attributes the complete list; an empty array removes all attributes
   * @returns {Promise<ShopifyAttribute[]>} the attributes of the cart after the update
   */
  async updateCartAttributes (cartId, attributes) {
    const response = await this._request(queries.updateCartAttributes, { cartId, attributes })

    await this._handleCartUserErrors(response, 'cartAttributesUpdate', [], cartId)

    const cart = (((response || {}).data || {}).cartAttributesUpdate || {}).cart
    if (cart) return cart.attributes || []

    this.logger.error({ response: JSON.stringify(response) }, 'Error updating cart attributes')
    throw new Error('Error updating cart attributes')
  }

  /**
   * @param {string} cartId
   * @returns {Object}
   * @private
   */
  _buildGetCartVariables (cartId) {
    const { languageCode, countryCode } = this.localeContext || {}

    const variables = { cartId }
    if (languageCode) variables.languageCode = languageCode
    if (countryCode) variables.countryCode = countryCode

    return variables
  }

  /**
   * Products without variants have a single option with the single value "Default Title", which is how they are told
   * apart from variant products. Shopify translates that value, too, making them look like variant products. This puts
   * the original options back for those products, modifying the cart passed.
   *
   * @param {ShopifyCart} shopifyCart
   * @private
   */
  async _restoreDefaultTitles (shopifyCart) {
    const isSingleValue = options => options.length === 1 && options[0].optionValues.length === 1
    const isDefaultTitle = options => isSingleValue(options) && options[0].optionValues[0].name === 'Default Title'

    const lines = shopifyCart.lines.edges.map(edge => edge.node).filter(({ merchandise: { product } }) => (
      isSingleValue(product.options) && !isDefaultTitle(product.options)
    ))
    if (lines.length === 0) return

    let originalCart
    try {
      const response = await this._request(queries.getCartLineOptions, { cartId: shopifyCart.id })
      originalCart = ((response || {}).data || {}).cart
      if (!originalCart) throw new Error(`Unexpected response: ${JSON.stringify(response)}`)
    } catch (err) {
      // the cart is still usable, so don't fail because of this
      this.logger.error({ errorMessage: err.message, statusCode: err.statusCode, code: err.code }, 'Error fetching untranslated cart line options')
      return
    }

    for (const { node: { id, merchandise } } of originalCart.lines.edges) {
      const line = lines.find(line => line.id === id)
      if (!line || !isDefaultTitle(merchandise.product.options)) continue

      line.merchandise.selectedOptions = merchandise.selectedOptions
      line.merchandise.product.options = merchandise.product.options
    }
  }

  /**
   * Adds the configured country code to a buyer identity, so Shopify uses the right market and currency instead of
   * guessing the country from the buyer's IP address.
   *
   * Skipped when a company location is set, because Shopify derives the country from the location in that case.
   *
   * @param {Object} buyerIdentity
   * @returns {Object}
   * @private
   */
  _buildBuyerIdentity (buyerIdentity = {}) {
    if (!this.countryCode || buyerIdentity.companyLocationId) return buyerIdentity

    return { ...buyerIdentity, countryCode: this.countryCode }
  }

  /**
   * @param {string} query
   * @param {object} variables
   * @returns {Promise<object>}
   * @private
   */
  async _request (query, variables = {}) {
    const headers = { 'x-shopify-storefront-access-token': this.headlessStorefrontAccessToken }
    if (this.buyerIp) headers['Shopify-Storefront-Buyer-IP'] = this.buyerIp

    return await request({
      method: 'post',
      uri: this.apiUrl,
      headers,
      body: { query, variables },
      json: true
    })
  }

  /**
   * @param {{ data: { [queryName: string]: ShopifyCartItemMutationResponseInternals } }} response
   * @param {string} queryName
   * @param {ShopifyCartLine[]} referencedContents
   * @param {string} cartId
   * @throws CartError
   * @private
   */
  async _handleCartUserErrors (response, queryName, referencedContents, cartId) {
    const userErrors = (((response || {}).data || {})[queryName] || {}).userErrors || []
    const warnings = (((response || {}).data || {})[queryName] || {}).warnings || []

    if (userErrors.length === 0 && warnings.length === 0) return

    const error = new CartError()
    for (const userError of userErrors) {
      const fieldIndex = (userError.field || {})[1]
      const entityId = fieldIndex || fieldIndex === 0
        ? (referencedContents[userError.field[1]] || {}).merchandiseId
        : undefined

      error.errors.push({ shopifyCode: userError.code, message: userError.message, entityId })
    }

    // load cart if warnings are present and referenced cart lines don't have IDs (e.g. when adding products)
    let currentCartLines = []
    if (warnings.length && referencedContents.filter(cl => !!cl.id).length === 0) {
      currentCartLines = (((await this.getCart(cartId) || {}).lines || {}).edges || []).map(edge => edge.node)
    }

    for (const warning of warnings) {
      const cartLineSource = currentCartLines.length ? currentCartLines : referencedContents
      const cartLine = cartLineSource.find(lineItem => lineItem.id === warning.target)
      if (!cartLine) {
        this.logger.error(
          { currentCart: currentCartLines, warning },
          'Shopify API returned a warning for a cart line but the reference doesn\'t seem to exist in the cart; skipping'
        )
        continue
      }

      error.errors.push({ shopifyCode: warning.code, message: warning.message, entityId: cartLine.id })
    }

    if (error.errors.length > 0) {
      this.logger.error(error)
      throw error
    }
  }

  /**
   * Recursively applies parseFloat on any property named "amount" in the object passed and returns the converted object.
   *
   * @param {object} obj
   * @returns object
   * @private
   */
  _convertShopifyAmountsToNumbers (obj) {
    return Object.entries(obj).reduce((convertedObject, [key, value]) => {
      if (key === 'amount' && typeof value === 'string') {
        convertedObject[key] = parseFloat(value)
        return convertedObject
      }

      if (Array.isArray(value)) {
        convertedObject[key] = value.map(entry => {
          // note: arrays in arrays not supported, haven't seen this in the API so far
          return (typeof entry === 'object') ? this._convertShopifyAmountsToNumbers(entry) : entry
        })
      } else if (typeof value === 'object' && value !== null) {
        convertedObject[key] = this._convertShopifyAmountsToNumbers(value)
      } else {
        convertedObject[key] = value
      }

      return convertedObject
    }, {})
  }
}

module.exports = ShopifyStorefrontApi
