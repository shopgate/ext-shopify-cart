/**
 * @param {ExtensionConfig} config
 */
function getBaseUrl (config) {
  const url = config.shopifyShopDomain || 'https://' + config.shopifyShopAlias + '.myshopify.com'
  return url.replace(/\/$/, '')
}

/**
 * @param {ExtensionConfig} config
 * @returns {string|null} The upper-cased country code or null if not configured.
 */
function getCountryCode (config) {
  const countryCode = (config.countryCode || '').trim().toUpperCase()
  return countryCode || null
}

/**
 * Splits the locale code of the shop (e.g. en-gb) into the language and country codes Shopify expects.
 *
 * The country is needed as well, because Shopify only returns languages that are enabled for the market of the country
 * and falls back to the primary language otherwise.
 *
 * @param {ExtensionConfig} config
 * @returns {LocaleContext|null} null if the locale code contains no usable language
 */
function getLocaleContext (config) {
  const [languageCode, countryCode] = (config.localeCode || '').trim().toUpperCase().split(/[-_]/)
  const isTwoLetterCode = code => /^[A-Z]{2}$/.test(code || '')

  if (!isTwoLetterCode(languageCode)) return null
  return { languageCode, countryCode: isTwoLetterCode(countryCode) ? countryCode : null }
}

module.exports = {
  getBaseUrl,
  getCountryCode,
  getLocaleContext
}
