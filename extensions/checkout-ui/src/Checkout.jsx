import '@shopify/ui-extensions/preact';
import {render} from 'preact';

export default async () => {
  render(<Extension />, document.body);
};

/**
 * @param {number} amount
 * @param {string} currencyCode
 */
function formatMoney(amount, currencyCode) {
  try {
    return shopify.i18n.formatCurrency(amount, {currency: currencyCode});
  } catch (error) {
    return `${currencyCode} ${amount.toFixed(2)}`;
  }
}

function Extension() {
  const lines = shopify.lines.value ?? [];
  const orderAllocations = shopify.discountAllocations.value ?? [];
  const lineAllocations = lines.flatMap((line) => line.discountAllocations ?? []);
  const allocations = [...orderAllocations, ...lineAllocations];

  const totals = new Map();
  let currencyCode = '';
  let totalSaved = 0;

  for (const allocation of allocations) {
    const name =
      (allocation.type === 'code' ? allocation.code : allocation.title) ??
      'Discount';
    const amount = Number(allocation.discountedAmount?.amount ?? 0);
    currencyCode = allocation.discountedAmount?.currencyCode ?? currencyCode;

    totals.set(name, (totals.get(name) ?? 0) + amount);
    totalSaved += amount;
  }

  // No discount applied: show nothing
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
          Total amount saved: {formatMoney(totalSaved, currencyCode)}
        </s-text>
      </s-stack>
    </s-banner>
  );
}