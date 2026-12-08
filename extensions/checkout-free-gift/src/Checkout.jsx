
// @ts-nocheck
import '@shopify/ui-extensions/preact';
import {render} from 'preact';
import {useEffect, useRef, useState} from 'preact/hooks';

export default async () => {
  render(<Extension />, document.body);
};

// Marker used to identify gifts added by this extension
const GIFT_KEY = '_free_gift_picker';

function sameId(a, b) {
  if (!a || !b) return false;
  return String(a).split('/').pop() === String(b).split('/').pop();
}

function Extension() {
  const settings = shopify.settings.value ?? {};

  const configuredCode = String(settings.discount_code ?? '')
    .trim()
    .toUpperCase();

  const giftVariantId = settings.gift_variant
    ? String(settings.gift_variant)
    : '';

  const message = settings.message || 'Your free gift is ready!';

  const appliedCodes = (shopify.discountCodes.value ?? []).map(
    (item) => String(item.code).trim().toUpperCase()
  );

  const codeApplied =
    configuredCode !== '' && appliedCodes.includes(configuredCode);

  const lines = shopify.lines.value ?? [];

  // Find any matching gift in the cart
  const giftLine = giftVariantId
    ? lines.find((line) =>
        sameId(line.merchandise?.id, giftVariantId)
      )
    : undefined;

  // Find only the gift added by this extension
  const extensionGiftLine = giftVariantId
    ? lines.find(
        (line) =>
          sameId(line.merchandise?.id, giftVariantId) &&
          (line.attributes ?? []).some(
            (attribute) =>
              attribute.key === GIFT_KEY &&
              attribute.value === 'true'
          )
      )
    : undefined;

  const instructions = shopify.instructions.value;
  const canAdd = instructions.lines?.canAddCartLine;
  const canRemove = instructions.lines?.canRemoveCartLine;

  const [product, setProduct] = useState(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');

  const busy = useRef(false);
  const addAttempt = useRef('');

  // Load the gift product image and title
  useEffect(() => {
    if (!giftVariantId) {
      setProduct(null);
      return;
    }

    let cancelled = false;

    shopify
      .query(
        `query GiftVariant($id: ID!) {
          node(id: $id) {
            ... on ProductVariant {
              id
              image {
                url
                altText
              }
              product {
                title
                featuredImage {
                  url
                  altText
                }
              }
            }
          }
        }`,
        {variables: {id: giftVariantId}}
      )
      .then((result) => {
        if (cancelled) return;

        const variant = result?.data?.node;

        if (variant) {
          const image =
            variant.image ?? variant.product?.featuredImage;

          setProduct({
            title: variant.product?.title ?? 'Free gift',
            imageUrl: image?.url ?? '',
            imageAlt:
              image?.altText ??
              variant.product?.title ??
              'Free gift',
          });
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [giftVariantId]);

  // Automatically add the gift when the configured discount is applied
  useEffect(() => {
    if (!codeApplied) {
      addAttempt.current = '';
      setError('');
      return;
    }

    if (
      !giftVariantId ||
      giftLine ||
      !canAdd ||
      busy.current
    ) {
      return;
    }

    const attemptKey = `${configuredCode}:${giftVariantId}`;

    if (addAttempt.current === attemptKey) {
      return;
    }

    addAttempt.current = attemptKey;

    async function addGiftAutomatically() {
      if (busy.current) return;

      busy.current = true;
      setAdding(true);
      setError('');

      try {
        const result = await shopify.applyCartLinesChange({
          type: 'addCartLine',
          merchandiseId: giftVariantId,
          quantity: 1,
          attributes: [
            {
              key: GIFT_KEY,
              value: 'true',
            },
          ],
        });

        if (result.type === 'error') {
          addAttempt.current = '';
          setError(result.message || 'Unable to add the free gift.');
        }
      } catch (err) {
        addAttempt.current = '';
        setError(err.message || 'Unable to add the free gift.');
      } finally {
        busy.current = false;
        setAdding(false);
      }
    }

    addGiftAutomatically();
  }, [
    codeApplied,
    configuredCode,
    giftVariantId,
    giftLine?.id,
    canAdd,
  ]);

  // Remove only the gift added by this extension when the code is removed
  useEffect(() => {
    if (codeApplied || !extensionGiftLine || !canRemove) {
      return;
    }

    async function removeGiftAutomatically() {
      if (busy.current) return;

      busy.current = true;

      try {
        const result = await shopify.applyCartLinesChange({
          type: 'removeCartLine',
          id: extensionGiftLine.id,
          quantity: extensionGiftLine.quantity,
        });

        if (result.type === 'error') {
          setError(result.message || 'Unable to remove the free gift.');
        }
      } catch (err) {
        setError(err.message || 'Unable to remove the free gift.');
      } finally {
        busy.current = false;
      }
    }

    removeGiftAutomatically();
  }, [
    codeApplied,
    extensionGiftLine?.id,
    canRemove,
  ]);

  // Display nothing unless the configured discount is applied
  if (!codeApplied || !giftVariantId) {
    return null;
  }

  return (
    <s-banner
      tone={giftLine ? 'success' : 'info'}
      heading="You've unlocked a free gift!"
    >
      <s-stack gap="base">
        <s-text>{message}</s-text>

        <s-grid
          gridTemplateColumns="auto 1fr auto"
          gap="base"
          alignItems="center"
        >
          {product?.imageUrl ? (
            <s-product-thumbnail
              src={product.imageUrl}
              alt={product.imageAlt}
              size="base"
            />
          ) : (
            <s-box />
          )}

          <s-text type="strong">
            {product?.title ?? 'Free gift'}
          </s-text>

          {giftLine ? (
            <s-text>Added</s-text>
          ) : (
            <s-text>
              {adding ? 'Adding gift...' : 'Preparing gift...'}
            </s-text>
          )}
        </s-grid>

        {error && (
          <s-text tone="critical">{error}</s-text>
        )}
      </s-stack>
    </s-banner>
  );
}
