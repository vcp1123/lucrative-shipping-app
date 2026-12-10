import {
  DiscountClass,
  ProductDiscountSelectionStrategy,
} from '../generated/api';

const NO_OPERATIONS = { operations: [] };

export function cartLinesDiscountsGenerateRun(input) {
  if (!input.discount.discountClasses.includes(DiscountClass.Product)) {
    return NO_OPERATIONS;
  }

  const config =
    input.discount.metafield?.jsonValue ??
    input.discount.legacyMetafield?.jsonValue ??
    {};

  if (config.mode === 'free_gift') {
    return freeGiftDiscount(input, config);
  }
  return attributeDiscount(input, config);
}

// Free gift: the checkout extension adds the gift variant to the cart,
// this makes one unit of it 100% off. Nothing happens if it isn't in the cart.
function freeGiftDiscount(input, config) {
  const giftVariantId = String(config.giftVariantId ?? '');
  if (!giftVariantId) return NO_OPERATIONS;

  const targets = input.cart.lines
    .filter(
      (line) =>
        line.merchandise.__typename === 'ProductVariant' &&
        line.merchandise.id === giftVariantId
    )
    .map((line) => ({ cartLine: { id: line.id, quantity: 1 } }));

  if (targets.length === 0) return NO_OPERATIONS;

  return {
    operations: [
      {
        productDiscountsAdd: {
          candidates: [
            {
              message: 'FREE GIFT',
              targets,
              value: { percentage: { value: 100 } },
            },
          ],
          selectionStrategy: ProductDiscountSelectionStrategy.First,
        },
      },
    ],
  };
}

// Percentage off on cart lines tagged with the configured "source" attribute.
function attributeDiscount(input, config) {
  const attributeValue = String(
    config.attributeValue ?? config.source ?? ''
  ).trim();
  const percentage = Number(config.percentage);

  if (!attributeValue) return NO_OPERATIONS;

  if (!Number.isFinite(percentage) || percentage <= 0 || percentage > 100) {
    return NO_OPERATIONS;
  }

  const eligibleLines = input.cart.lines.filter(
    (line) => line.attribute?.value === attributeValue
  );

  if (eligibleLines.length === 0) return NO_OPERATIONS;

  return {
    operations: [
      {
        productDiscountsAdd: {
          candidates: [
            {
              message: `${percentage}% OFF`,
              targets: eligibleLines.map((line) => ({
                cartLine: { id: line.id },
              })),
              value: { percentage: { value: percentage } },
            },
          ],
          selectionStrategy: ProductDiscountSelectionStrategy.First,
        },
      },
    ],
  };
}
