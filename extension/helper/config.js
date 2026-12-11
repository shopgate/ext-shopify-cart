const LANGUAGE_CODES = require('./languageCodes')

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
 * Maps the locale code of the shop (e.g. en-gb) to the language and country codes Shopify expects.
 *
 * Shopify has separate language codes for some regions (PT_BR, PT_PT, ZH_CN and ZH_TW), which are preferred over the
 * code of the base language.
 *
 * The country is needed as well, because Shopify only returns languages that are enabled for the market of the country
 * and falls back to the primary language otherwise.
 *
 * @param {ExtensionConfig} config
 * @returns {LocaleContext|null} null if the locale code contains no language supported by Shopify
 */
function getLocaleContext (config) {
  const [language, region] = (config.localeCode || '').trim().toUpperCase().split(/[-_]/)
  const languageCode = [`${language}_${region}`, language].find(code => LANGUAGE_CODES.includes(code))

  if (!languageCode) return null
  return { languageCode, countryCode: /^[A-Z]{2}$/.test(region || '') ? region : null }
}

module.exports = {
  getBaseUrl,
  getCountryCode,
  getLocaleContext
}
