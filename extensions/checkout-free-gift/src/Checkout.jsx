// @ts-nocheck
import '@shopify/ui-extensions/preact';
import {render} from 'preact';
import {useEffect, useRef, useState} from 'preact/hooks';

export default async () => {
  render(<Extension />, document.body);
};

// Hidden tag on the gift line so we only ever remove a gift WE added
const AUTO_KEY = '_auto_free_gift';

function sameId(a, b) {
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

  const appliedCodes = (shopify.discountCodes.value ?? []).map((item) =>
    String(item.code).toUpperCase()
  );
  const codeApplied =
    configuredCode !== '' && appliedCodes.includes(configuredCode);

  const lines = shopify.lines.value ?? [];
  const giftLine = giftVariantId
    ? lines.find((line) => sameId(line.merchandise?.id, giftVariantId))
    : undefined;
  const autoGiftLine =
    giftLine &&
    (giftLine.attributes ?? []).some((a) => a.key === AUTO_KEY)
      ? giftLine
      : undefined;

  const canAdd = shopify.instructions.value.lines?.canAddCartLine;
  const canRemove = shopify.instructions.value.lines?.canRemoveCartLine;

  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');

  const autoAdded = useRef(false);
  const busy = useRef(false);

  async function addGift() {
    if (busy.current) return;
    busy.current = true;
    autoAdded.current = true;
    setAdding(true);
    setError('');
    const result = await shopify.applyCartLinesChange({
      type: 'addCartLine',
      merchandiseId: giftVariantId,
      quantity: 1,
      attributes: [{key: AUTO_KEY, value: 'true'}],
    });
    if (result.type === 'error') {
      setError(result.message);
    }
    busy.current = false;
    setAdding(false);
  }

  async function removeGift(line) {
    if (busy.current) return;
    busy.current = true;
    await shopify.applyCartLinesChange({
      type: 'removeCartLine',
      id: line.id,
      quantity: line.quantity,
    });
    busy.current = false;
  }

  useEffect(() => {
    if (giftVariantId === '' || configuredCode === '') return;

    if (codeApplied) {
      // Code applied and gift not in cart: add it once
      if (!giftLine && !autoAdded.current && canAdd) {
        addGift();
      }
    } else {
      // Code removed: reset, and remove only the gift we added
      autoAdded.current = false;
      if (autoGiftLine && canRemove) {
        removeGift(autoGiftLine);
      }
    }
  }, [
    codeApplied,
    giftVariantId,
    giftLine?.id,
    autoGiftLine?.id,
    canAdd,
    canRemove,
  ]);

  if (!codeApplied || giftVariantId === '') {
    return null;
  }

  if (giftLine) {
    return (
      <s-banner tone="success" heading="You've unlocked a free gift!">
        <s-text>{message}</s-text>
      </s-banner>
    );
  }

  return (
    <s-banner tone="info" heading="You've unlocked a free gift!">
      <s-stack gap="small-200">
        <s-text>Your free gift isn't in your cart yet.</s-text>
        {error && <s-text>{error}</s-text>}
        {canAdd && (
          <s-button onClick={addGift} loading={adding} disabled={adding}>
            Add free gift
          </s-button>
        )}
      </s-stack>
    </s-banner>
  );
}