import {
  DiscountClass,
  ProductDiscountSelectionStrategy,
} from '../generated/api';

export function cartLinesDiscountsGenerateRun(input) {
  if (!input.discount.discountClasses.includes(DiscountClass.Product)) {
    return { operations: [] };
  }

  const config = input.discount.metafield?.jsonValue ?? {};
  const attributeValue = String(
    config.attributeValue ?? config.source ?? ''
  ).trim();
  const percentage = Number(config.percentage);

  if (!attributeValue) {
    return { operations: [] };
  }

  if (!Number.isFinite(percentage) || percentage <= 0 || percentage > 100) {
    return { operations: [] };
  }

  const eligibleLines = input.cart.lines.filter(
    (line) => line.attribute?.value === attributeValue
  );

  if (eligibleLines.length === 0) {
    return { operations: [] };
  }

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
              value: {
                percentage: {
                  value: percentage,
                },
              },
            },
          ],
          selectionStrategy: ProductDiscountSelectionStrategy.First,
        },
      },
    ],
  };
}