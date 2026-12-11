/**
 * @param {LocaleContext?} localeContext Adds an @inContext directive if set, so Shopify returns translated texts. It does
 *   not affect currency or prices; those are determined by the country of the cart's buyer identity.
 * @returns {string}
 */
module.exports = (localeContext = null) => {
  const { languageCode, countryCode } = localeContext || {}

  const variables = ['$cartId: ID!']
  const contextArguments = []
  if (languageCode) {
    variables.push('$languageCode: LanguageCode')
    contextArguments.push('language: $languageCode')
  }
  if (countryCode) {
    variables.push('$countryCode: CountryCode')
    contextArguments.push('country: $countryCode')
  }

  const directive = contextArguments.length ? `@inContext(${contextArguments.join(', ')}) ` : ''

  return `
query getCart(${variables.join(', ')}) ${directive}{
  cart(id: $cartId) {
    id
    checkoutUrl
    createdAt
    updatedAt
    attributes {
      key
      value
    }
    cost {
      subtotalAmount {
        amount
      }
      totalAmount {
        amount
        currencyCode
      }
      totalTaxAmount {
        amount
      }
    }
    buyerIdentity {
      customer {
        id
        firstName
        lastName
        email
        createdAt
      }
      purchasingCompany {
        location {
          id
        }
      }
    }

    lines(first: 250) {
      edges {
        node {
          id
          quantity
          attributes {
            key
            value
          }
          cost {
            amountPerQuantity {
              amount
            }
            compareAtAmountPerQuantity {
              amount
            }
            totalAmount {
              amount
            }
          }
          discountAllocations {
            discountedAmount { amount }
          }
          sellingPlanAllocation {
            sellingPlan {
              id
              name
            }
          }
          merchandise {
            ... on ProductVariant {
              id
              sku
              title
              image { url }
              compareAtPrice { amount }
              selectedOptions {
                name
                value
              }
              product {
                id
                title
                vendor
                options { id name optionValues { id name } }
              }
            }
          }
        }
      }
    }
    discountAllocations {
      discountedAmount { amount }
    }
    discountCodes {
      applicable
      code
    }
    appliedGiftCards {
      lastCharacters
      presentmentAmountUsed {
        amount
      }
    }
    deliveryGroups(first:250) {
      edges {
        node {
          selectedDeliveryOption {
            title
            estimatedCost {
              amount
            }
          }
        }
      }
    }
  }
}
`
}
