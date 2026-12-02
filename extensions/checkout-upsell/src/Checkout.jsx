// @ts-nocheck
import '@shopify/ui-extensions/preact';
import {render} from 'preact';
import {useEffect, useState} from 'preact/hooks';

const NAMESPACE = 'custom';
const KEY = 'upsell_products';
const MAX_TOTAL = 4;

export default async () => {
  render(<Extension />, document.body);
};

const PRODUCTS_QUERY = `
  query UpsellProducts($ids: [ID!]!) {
    nodes(ids: $ids) {
      ... on Product {
        id
        title
        featuredImage {
          url
          altText
        }
        variants(first: 1) {
          nodes {
            id
            availableForSale
            price {
              amount
              currencyCode
            }
          }
        }
      }
    }
  }
`;

// Compare the number at the end of two IDs, so the long and short forms match
function sameId(a, b) {
  return String(a).split('/').pop() === String(b).split('/').pop();
}

// Works out which products to recommend, max 4 in total.
// 1 product with recommendations: up to 4 from it.
// 2 such products: 2 from each. 3 or 4: 1 from each.
function getRecommendedIds(lines, appMetafields) {
  const cartProductIds = new Set(
    lines.map((line) => line.merchandise?.product?.id)
  );

  const lists = [];
  const seenProducts = new Set();

  for (const line of lines) {
    const productId = line.merchandise?.product?.id;
    if (!productId || seenProducts.has(productId)) continue;
    seenProducts.add(productId);

    const entry = appMetafields.find(
      (item) =>
        item.target.type === 'product' &&
        [productId, line.merchandise.id].some((id) =>
          sameId(id, item.target.id)
        ) &&
        item.metafield.namespace === NAMESPACE &&
        item.metafield.key === KEY
    );
    if (!entry) continue;

    let ids = [];
    try {
      ids = JSON.parse(entry.metafield.value);
    } catch (error) {
      ids = [];
    }
    if (Array.isArray(ids) && ids.length > 0) {
      lists.push(ids);
    }
  }

  if (lists.length === 0) return [];

  const perProduct = Math.max(1, Math.floor(MAX_TOTAL / lists.length));
  const result = [];

  for (const list of lists) {
    let taken = 0;
    for (const id of list) {
      if (taken >= perProduct || result.length >= MAX_TOTAL) break;
      // Skip products already in the cart and duplicates
      if ([...cartProductIds].some((cartId) => sameId(cartId, id))) continue;
      if (result.includes(id)) continue;
      result.push(id);
      taken += 1;
    }
  }

  return result;
}

function Extension() {
  const lines = shopify.lines.value ?? [];
  const appMetafields = shopify.appMetafields.value ?? [];
  const canAdd = shopify.instructions.value.lines.canAddCartLine;

  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [addingId, setAddingId] = useState('');
  const [error, setError] = useState('');

  const idsKey = getRecommendedIds(lines, appMetafields).join(',');

  useEffect(() => {
    const ids = idsKey ? idsKey.split(',') : [];
    if (ids.length === 0) {
      setProducts([]);
      return;
    }

    let cancelled = false;
    setLoading(true);

    shopify
      .query(PRODUCTS_QUERY, {variables: {ids}})
      .then((response) => {
        if (cancelled) return;
        const nodes = response?.data?.nodes ?? [];
        const found = nodes
          .filter((node) => node && node.variants?.nodes?.length > 0)
          .map((node) => {
            const variant = node.variants.nodes[0];
            return {
              id: node.id,
              title: node.title,
              imageUrl: node.featuredImage?.url,
              imageAlt: node.featuredImage?.altText ?? node.title,
              variantId: variant.id,
              available: variant.availableForSale,
              amount: Number(variant.price.amount),
              currencyCode: variant.price.currencyCode,
            };
          })
          .filter((product) => product.available);
        setProducts(found);
      })
      .catch((err) => {
        console.error('Upsell query failed', err);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [idsKey]);

  async function addToCart(product) {
    setAddingId(product.id);
    setError('');
    const result = await shopify.applyCartLinesChange({
      type: 'addCartLine',
      merchandiseId: product.variantId,
      quantity: 1,
    });
    setAddingId('');
    if (result.type === 'error') {
      setError(result.message);
    }
  }

  if (loading || products.length === 0) {
    return null;
  }

  return (
    <s-section heading="Recommended for you">
      <s-stack gap="base">
        {error && <s-banner tone="critical">{error}</s-banner>}

        {products.map((product) => (
          <s-stack
            key={product.id}
            direction="inline"
            gap="base"
            alignItems="center"
            justifyContent="space-between"
          >
            <s-stack direction="inline" gap="base" alignItems="center">
              {product.imageUrl && (
                <s-box inlineSize="64px" blockSize="64px">
                  <s-image
                    src={product.imageUrl}
                    alt={product.imageAlt}
                    aspectRatio="1/1"
                    objectFit="cover"
                  />
                </s-box>
              )}
              <s-stack gap="none">
                <s-text type="strong">{product.title}</s-text>
                <s-text>
                  {shopify.i18n.formatCurrency(product.amount, {
                    currency: product.currencyCode,
                  })}
                </s-text>
              </s-stack>
            </s-stack>

            {canAdd && (
              <s-button
                onClick={() => addToCart(product)}
                loading={addingId === product.id}
                disabled={Boolean(addingId)}
              >
                Add
              </s-button>
            )}
          </s-stack>
        ))}
      </s-stack>
    </s-section>
  );
}