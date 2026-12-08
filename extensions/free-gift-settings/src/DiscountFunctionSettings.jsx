
import "@shopify/ui-extensions/preact";
import { render } from "preact";
import { useState, useEffect, useRef } from "preact/hooks";

export default async () => {
  render(<App />, document.body);
};

const NAMESPACE = "$app";
const KEY = "function-configuration";

const PRODUCT_QUERY = `
  query SearchGiftProducts($searchTerm: String!) {
    products(first: 10, query: $searchTerm) {
      nodes {
        id
        title
        variants(first: 50) {
          nodes {
            id
            title
          }
        }
      }
    }
  }
`;

function parseConfig(value) {
  try {
    const parsed = JSON.parse(value || "{}");

    return {
      giftVariantId: parsed.giftVariantId ?? "",
      giftTitle: parsed.giftTitle ?? "",
      giftVariantTitle: parsed.giftVariantTitle ?? "",
    };
  } catch {
    return {
      giftVariantId: "",
      giftTitle: "",
      giftVariantTitle: "",
    };
  }
}

function App() {
  const { data, applyMetafieldChange, query } = shopify;

  const metafield = data?.metafields?.find(
    (item) => item.key === KEY
  );

  const saved = parseConfig(metafield?.value);

  const [searchTerm, setSearchTerm] = useState("");
  const [products, setProducts] = useState([]);
  const [activeProduct, setActiveProduct] = useState(null);

  const [giftVariantId, setGiftVariantId] = useState(
    saved.giftVariantId
  );

  const [giftTitle, setGiftTitle] = useState(
    saved.giftTitle
  );

  const [giftVariantTitle, setGiftVariantTitle] = useState(
    saved.giftVariantTitle
  );

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const latestSearch = useRef(0);

  useEffect(() => {
    setGiftVariantId(saved.giftVariantId);
    setGiftTitle(saved.giftTitle);
    setGiftVariantTitle(saved.giftVariantTitle);
  }, [metafield?.value]);

  async function handleSearch(value) {
    setSearchTerm(value);
    setActiveProduct(null);
    setError("");

    const searchId = ++latestSearch.current;

    if (value.trim().length < 2) {
      setProducts([]);
      setLoading(false);
      return;
    }

    setLoading(true);

    try {
      const result = await query(PRODUCT_QUERY, {
        variables: {
          searchTerm: `title:*${value.trim()}*`,
        },
      });

      if (searchId !== latestSearch.current) return;

      if (result.errors?.length) {
        throw new Error(result.errors[0].message);
      }

      setProducts(result.data?.products?.nodes ?? []);
    } catch (err) {
      if (searchId === latestSearch.current) {
        setProducts([]);
        setError(err.message || "Unable to search products.");
      }
    } finally {
      if (searchId === latestSearch.current) {
        setLoading(false);
      }
    }
  }

  function selectVariant(variant) {
    setGiftVariantId(variant.id);
    setGiftVariantTitle(variant.title);
    setGiftTitle(activeProduct.title);
    setProducts([]);
    setSearchTerm("");
    setActiveProduct(null);
  }

  async function saveConfig() {
    if (!giftVariantId) {
      throw new Error("Please select a gift product variant.");
    }

    const result = await applyMetafieldChange({
      type: "updateMetafield",
      namespace: NAMESPACE,
      key: KEY,
      value: JSON.stringify({
        giftVariantId,
        giftTitle,
        giftVariantTitle,
      }),
      valueType: "json",
    });

    if (result.type !== "success") {
      throw new Error(
        result.message || "Could not save gift settings."
      );
    }
  }

  function resetForm() {
    setGiftVariantId(saved.giftVariantId);
    setGiftTitle(saved.giftTitle);
    setGiftVariantTitle(saved.giftVariantTitle);

    setSearchTerm("");
    setProducts([]);
    setActiveProduct(null);
    setError("");
  }

  return (
<s-function-settings
  onSubmit={(event) => {
    event.waitUntil(saveConfig());
  }}
  onReset={resetForm}
>

      <s-heading>Free gift settings</s-heading>

      <s-section>
        <s-stack gap="base">

          <s-text>
            Search and select the product you want to offer as a free gift.
          </s-text>

          <s-search-field
            label="Search products"
            placeholder="Enter product name..."
            value={searchTerm}
            onInput={(event) =>
              handleSearch(event.currentTarget.value)
            }
          />

          {loading && (
            <s-text>Searching products...</s-text>
          )}

          {error && (
            <s-banner tone="critical">
              {error}
            </s-banner>
          )}

          {!activeProduct && products.length > 0 && (
            <s-stack gap="base">
              <s-text>Search results</s-text>

              {products.map((product) => (
                <s-button
                  key={product.id}
                  onClick={() => setActiveProduct(product)}
                >
                  {product.title}
                </s-button>
              ))}
            </s-stack>
          )}

          {activeProduct && (
            <s-stack gap="base">
              <s-text>
                Select a variant for {activeProduct.title}
              </s-text>

              <s-button
                onClick={() => setActiveProduct(null)}
                variant="secondary"
              >
                Back to products
              </s-button>

              {activeProduct.variants.nodes.map((variant) => (
                <s-button
                  key={variant.id}
                  onClick={() => selectVariant(variant)}
                >
                  {variant.title}
                </s-button>
              ))}
            </s-stack>
          )}

          {!loading &&
            searchTerm.trim().length >= 2 &&
            products.length === 0 &&
            !error &&
            !activeProduct && (
              <s-text>No matching products found.</s-text>
            )}

          <s-divider />

          <s-heading>Selected free gift</s-heading>

          {giftVariantId ? (
            <s-stack gap="small">
              <s-text>
                Product: {giftTitle}
              </s-text>

              <s-text>
                Variant: {giftVariantTitle || "Default"}
              </s-text>

              <s-button
                variant="secondary"
                onClick={() => {
                  setGiftVariantId("");
                  setGiftTitle("");
                  setGiftVariantTitle("");
                }}
              >
                Remove selected gift
              </s-button>
            </s-stack>
          ) : (
            <s-text>
              No gift product selected.
            </s-text>
          )}
<s-box display="none">
  <s-text-field
    label="Selected variant"
    name="giftVariantId"
    value={giftVariantId}
    defaultValue={saved.giftVariantId}
  />
</s-box>

        </s-stack>
      </s-section>
    </s-function-settings>
  );
}
