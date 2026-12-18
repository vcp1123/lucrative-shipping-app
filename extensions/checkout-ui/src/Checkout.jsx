// @ts-nocheck
import '@shopify/ui-extensions/preact';
import {render} from 'preact';
import {useState, useEffect, useRef} from 'preact/hooks';

export default async () => {
  render(<Extension />, document.body);
};

function formatMoney(amount, currencyCode) {
  try {
    return shopify.i18n.formatCurrency(amount, {
      currency: currencyCode,
    });
  } catch (error) {
    return `${currencyCode} ${amount.toFixed(2)}`;
  }
}

// MAIN EXTENSION

function Extension() {
  const lines = shopify.lines.value ?? [];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);

  const instructions = shopify.instructions.value.lines;

  async function changeLine(change) {
    if (lock.current) return;

    lock.current = true;
    setBusy(true);
    setError('');

    try {
      const currentLine = shopify.lines.value.find(
        (line) => line.id === change.id
      );

      if (!currentLine) {
        setError('Cart has changed. Please try again.');
        return;
      }

      const permissions = shopify.instructions.value.lines;

      if (
        change.type === 'removeCartLine' &&
        !permissions.canRemoveCartLine
      ) {
        setError('This product cannot be removed.');
        return;
      }

      if (
        change.type === 'updateCartLine' &&
        !permissions.canUpdateCartLine
      ) {
        setError('This product cannot be updated.');
        return;
      }

      const result = await shopify.applyCartLinesChange(change);

      if (result.type === 'error') {
        console.error(result.message);
        setError('Unable to update the product. Please try again.');
      }
    } catch (err) {
      console.error(err);
      setError('Unable to update your cart.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <s-stack gap="base">

      {lines.length > 0 && (
        <s-heading>Manage your products</s-heading>
      )}

      {error && (
        <s-banner tone="critical">
          {error}
        </s-banner>
      )}

      {lines
        .filter((line) =>
          !line.parentRelationship &&
          !line.lineComponents?.length &&
          !line.attributes?.some(
            (attribute) => attribute.key === 'GWP'
          )
        )
        .map((line) => (
          <ProductControls
            key={line.id}
            line={line}
            busy={busy}
            instructions={instructions}
            changeLine={changeLine}
          />
        ))}

      <SavingsBanner />

    </s-stack>
  );
}

// PRODUCT QUANTITY AND VARIANT CONTROLS

function ProductControls({
  line,
  busy,
  instructions,
  changeLine,
}) {
  const [variants, setVariants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [variantError, setVariantError] = useState(false);

  const productId = line.merchandise.product?.id;

  useEffect(() => {
    let active = true;

    async function loadVariants() {
      setLoading(true);
      setVariantError(false);
      setVariants([]);

      try {
        if (!productId) return;

        let allVariants = [];
        let cursor = null;
        let hasNextPage = true;

        while (hasNextPage) {
          const {data, errors} = await shopify.query(
            `query ProductVariants(
              $id: ID!,
              $cursor: String
            ) {
              product(id: $id) {
                variants(first: 100, after: $cursor) {
                  nodes {
                    id
                    title
                    availableForSale
                    requiresComponents
                  }
                  pageInfo {
                    hasNextPage
                    endCursor
                  }
                }
              }
            }`,
            {
              variables: {
                id: productId,
                cursor,
              },
            }
          );

          if (errors?.length || !data?.product) {
            throw new Error('Unable to load variants');
          }

          const connection = data.product.variants;

          allVariants.push(...connection.nodes);

          hasNextPage = connection.pageInfo.hasNextPage;
          cursor = connection.pageInfo.endCursor;
        }

        if (active) {
          setVariants(allVariants);
        }
      } catch (error) {
        console.error(error);

        if (active) {
          setVariantError(true);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadVariants();

    return () => {
      active = false;
    };
  }, [productId]);

  function increaseQuantity() {
    return changeLine({
      type: 'updateCartLine',
      id: line.id,
      quantity: line.quantity + 1,
    });
  }

  function decreaseQuantity() {
    if (line.quantity === 1) {
      return changeLine({
        type: 'removeCartLine',
        id: line.id,
        quantity: 1,
      });
    }

    return changeLine({
      type: 'updateCartLine',
      id: line.id,
      quantity: line.quantity - 1,
    });
  }

  function updateVariant(event) {
    const variantId = event.currentTarget.value;

    if (variantId === line.merchandise.id) return;

    return changeLine({
      type: 'updateCartLine',
      id: line.id,
      merchandiseId: variantId,
      quantity: line.quantity,
    });
  }

  return (
    <s-box
      border="base"
      borderRadius="base"
      padding="base"
    >
      <s-stack gap="base">

        <s-text type="strong">
          {line.merchandise.product?.title ??
            line.merchandise.title}
        </s-text>

        {loading && (
          <s-text>Loading variants...</s-text>
        )}

        {variantError && (
          <s-text>Variants are currently unavailable.</s-text>
        )}

        {!loading && variants.length > 1 && (
          <s-select
            label="Select variant"
            value={line.merchandise.id}
            disabled={
              busy ||
              !instructions.canUpdateCartLine ||
              Boolean(line.merchandise.sellingPlan)
            }
            onChange={updateVariant}
          >
            {variants.map((variant) => (
              <s-option
                key={variant.id}
                value={variant.id}
                disabled={
                  !variant.availableForSale ||
                  variant.requiresComponents
                }
              >
                {variant.title}
                {!variant.availableForSale
                  ? ' (Sold out)'
                  : ''}
              </s-option>
            ))}
          </s-select>
        )}

        <s-text>Quantity</s-text>

        <s-stack
          direction="inline"
          gap="base"
          alignItems="center"
        >
          <s-button
            variant="secondary"
            accessibilityLabel="Decrease quantity"
            disabled={
              busy ||
              (line.quantity === 1
                ? !instructions.canRemoveCartLine
                : !instructions.canUpdateCartLine)
            }
            onClick={decreaseQuantity}
          >
            −
          </s-button>

          <s-text type="strong">
            {line.quantity}
          </s-text>

          <s-button
            variant="secondary"
            accessibilityLabel="Increase quantity"
            disabled={
              busy || !instructions.canUpdateCartLine
            }
            onClick={increaseQuantity}
          >
            +
          </s-button>
        </s-stack>

      </s-stack>
    </s-box>
  );
}

// EXISTING DISCOUNT SAVINGS BANNER

function SavingsBanner() {
  const lines = shopify.lines.value ?? [];
  const orderAllocations =
    shopify.discountAllocations.value ?? [];

  const lineAllocations = lines.flatMap(
    (line) => line.discountAllocations ?? []
  );

  const allocations = [
    ...orderAllocations,
    ...lineAllocations,
  ];

  const totals = new Map();
  let currencyCode = '';
  let totalSaved = 0;

  for (const allocation of allocations) {
    const name =
      (allocation.type === 'code'
        ? allocation.code
        : allocation.title) ?? 'Discount';

    const amount = Number(
      allocation.discountedAmount?.amount ?? 0
    );

    currencyCode =
      allocation.discountedAmount?.currencyCode ??
      currencyCode;

    totals.set(
      name,
      (totals.get(name) ?? 0) + amount
    );

    totalSaved += amount;
  }

  if (totalSaved <= 0) {
    return null;
  }

  return (
    <s-banner tone="success" heading="Your savings">
      <s-stack gap="small-200">
        {[...totals.entries()].map(([name, amount]) => (
          <s-text key={name}>
            {name}: {formatMoney(amount, currencyCode)}
          </s-text>
        ))}

        <s-text type="strong">
          Total amount saved:
          {' '}
          {formatMoney(totalSaved, currencyCode)}
        </s-text>
      </s-stack>
    </s-banner>
  );
}
