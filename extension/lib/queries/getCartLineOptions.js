module.exports = `
query getCartLineOptions($cartId: ID!) {
  cart(id: $cartId) {
    lines(first: 250) {
      edges {
        node {
          id
          merchandise {
            ... on ProductVariant {
              selectedOptions {
                name
                value
              }
              product {
                options { id name optionValues { id name } }
              }
            }
          }
        }
      }
    }
  }
}
`
