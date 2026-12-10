import {
  DiscountClass,
  ProductDiscountSelectionStrategy,
} from '../generated/api';

export function cartLinesDiscountsGenerateRun(input) {
  // Only run if this discount has the product class
  if (!input.discount.discountClasses.includes(DiscountClass.Product)) {
    return {operations: []};
  }

  // The gift variant comes from the discount's config, nothing is hardcoded
  let giftVariantId = '';
  try {
    const config = JSON.parse(input.discount.metafield?.value ?? '{}');
    giftVariantId = config.giftVariantId ?? '';
  } catch (e) {
    return {operations: []};
  }
  if (!giftVariantId) return {operations: []};

  // Target only the gift line, quantity 1 only
  const targets = input.cart.lines
    .filter(
      (line) =>
        line.merchandise.__typename === 'ProductVariant' &&
        line.merchandise.id === giftVariantId,
    )
    .map((line) => ({cartLine: {id: line.id, quantity: 1}}));

// Gift not in the cart yet: return a tiny placeholder discount so Shopify
// accepts the code. The extension then adds the gift, the function re-runs,
// and from then on only the gift line is discounted.
if (targets.length === 0) {
  const firstLine = input.cart.lines[0];
  if (!firstLine) return {operations: []};
  return {
    operations: [
      {
        productDiscountsAdd: {
          candidates: [
            {
              message: 'FREE GIFT UNLOCKED',
              targets: [{cartLine: {id: firstLine.id, quantity: 1}}],
              value: {percentage: {value: 0.01}},
            },
          ],
          selectionStrategy: ProductDiscountSelectionStrategy.First,
        },
      },
    ],
  };
}

  return {
    operations: [
      {
        productDiscountsAdd: {
          candidates: [
            {
              message: 'FREE GIFT',
              targets,
              value: {percentage: {value: 100}},
            },
          ],
          selectionStrategy: ProductDiscountSelectionStrategy.First,
        },
      },
    ],
  };
}