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

  if (targets.length === 0) return {operations: []};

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