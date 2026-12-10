import "@shopify/ui-extensions/preact";
import { render } from "preact";
import { useState } from "preact/hooks";

export default async () => {
  render(<App />, document.body);
};

function App() {
  // New key is written; the old key is still read so existing discounts keep working
  const metafieldKey = "discount-config";
  const legacyMetafieldKey = "function-configuration";

  const savedField =
    shopify.data.metafields?.find((field) => field.key === metafieldKey) ??
    shopify.data.metafields?.find((field) => field.key === legacyMetafieldKey);

  // Defaults (these keep the existing quiz discount behavior)
  let initial = {
    mode: "attribute_discount",
    attributeKey: "source",
    attributeValue: "quiz_v2",
    percentage: "10",
    minimumSubtotal: "",
    minimumQuantity: "",
    triggerProducts: [],
    gift: null,
    triggerPercentage: "1",
    excludedProducts: [],
  };

  if (savedField?.value) {
    try {
      const saved = JSON.parse(savedField.value);

      initial = {
        mode: saved.mode ?? "attribute_discount",
        // Support both the old and new configuration formats
        attributeKey: saved.attributeKey ?? "source",
        attributeValue: saved.attributeValue ?? saved.source ?? "quiz_v2",
        percentage: String(saved.percentage ?? "10"),
        minimumSubtotal: saved.minimumSubtotal
          ? String(saved.minimumSubtotal)
          : "",
        minimumQuantity: saved.minimumQuantity
          ? String(saved.minimumQuantity)
          : "",
        triggerProducts: (saved.triggerProductIds ?? []).map((id, index) => ({
          id,
          title: saved.triggerProductTitles?.[index] ?? id,
        })),
        gift: saved.giftVariantId
          ? {
              id: saved.giftVariantId,
              title: saved.giftVariantTitle ?? saved.giftVariantId,
            }
          : null,
        triggerPercentage: String(saved.triggerPercentage ?? "1"),
        excludedProducts: (saved.excludedProductIds ?? []).map((id, index) => ({
          id,
          title: saved.excludedProductTitles?.[index] ?? id,
        })),
      };
    } catch (error) {
      console.error("Error loading configuration:", error);
    }
  }

  const [mode, setMode] = useState(initial.mode);
  const [attributeKey, setAttributeKey] = useState(initial.attributeKey);
  const [attributeValue, setAttributeValue] = useState(initial.attributeValue);
  const [percentage, setPercentage] = useState(initial.percentage);
  const [minimumSubtotal, setMinimumSubtotal] = useState(initial.minimumSubtotal);
  const [minimumQuantity, setMinimumQuantity] = useState(initial.minimumQuantity);
  const [triggerProducts, setTriggerProducts] = useState(initial.triggerProducts);
  const [gift, setGift] = useState(initial.gift);
  const [triggerPercentage, setTriggerPercentage] = useState(
    initial.triggerPercentage
  );
  const [excludedProducts, setExcludedProducts] = useState(
    initial.excludedProducts
  );
  const [status, setStatus] = useState("");

  // Read the selection whichever shape the picker returns
  function readSelection(result) {
    return Array.isArray(result) ? result : result?.selection;
  }

  async function pickTriggerProducts() {
    const result = await shopify.resourcePicker({
      type: "product",
      multiple: true,
    });
    const selection = readSelection(result);
    if (!selection || selection.length === 0) return;
    setTriggerProducts(
      selection.map((product) => ({ id: product.id, title: product.title }))
    );
    setStatus("");
  }

  async function pickExcludedProducts() {
    const result = await shopify.resourcePicker({
      type: "product",
      multiple: true,
      selectionIds: excludedProducts.map((product) => ({ id: product.id })),
    });
    const selection = readSelection(result);
    if (!selection) return;
    setExcludedProducts(
      selection.map((product) => ({ id: product.id, title: product.title }))
    );
    setStatus("");
  }

  async function pickGift() {
    const result = await shopify.resourcePicker({
      type: "variant",
      multiple: false,
    });
    const selection = readSelection(result);
    if (!selection || selection.length === 0) return;
    const variant = selection[0];
    setGift({
      id: variant.id,
      title:
        variant.displayName ??
        `${variant.product?.title ?? ""} ${variant.title ?? ""}`.trim(),
    });
    setStatus("");
  }

  async function saveSettings() {
    // ---- Minimum purchase (optional, used by both modes) ----
    const subtotal = minimumSubtotal.trim() === "" ? 0 : Number(minimumSubtotal);
    const quantity = minimumQuantity.trim() === "" ? 0 : Number(minimumQuantity);

    if (!Number.isFinite(subtotal) || subtotal < 0) {
      setStatus("Minimum subtotal must be 0 or more.");
      return;
    }

    if (!Number.isInteger(quantity) || quantity < 0) {
      setStatus("Minimum quantity must be a whole number, 0 or more.");
      return;
    }

    let config = {
      mode,
      minimumSubtotal: subtotal,
      minimumQuantity: quantity,
      excludedProductIds: excludedProducts.map((product) => product.id),
      excludedProductTitles: excludedProducts.map((product) => product.title),
    };

    if (mode === "free_gift") {
      const trigger = Number(triggerPercentage);

      if (triggerProducts.length === 0) {
        setStatus("Select at least one product that unlocks the gift.");
        return;
      }

      if (!gift) {
        setStatus("Select the free gift product.");
        return;
      }

      if (!Number.isFinite(trigger) || trigger <= 0 || trigger > 100) {
        setStatus("Enter a trigger percentage above 0 and up to 100.");
        return;
      }

      config = {
        ...config,
        triggerProductIds: triggerProducts.map((product) => product.id),
        triggerProductTitles: triggerProducts.map((product) => product.title),
        giftVariantId: gift.id,
        giftVariantTitle: gift.title,
        triggerPercentage: trigger,
      };
    } else {
      const cleanKey = attributeKey.trim();
      const cleanValue = attributeValue.trim();
      const percent = Number(percentage);

      if (!cleanKey) {
        setStatus("Attribute key cannot be empty.");
        return;
      }

      if (!cleanValue) {
        setStatus("Attribute value cannot be empty.");
        return;
      }

      if (!Number.isFinite(percent) || percent < 1 || percent > 100) {
        setStatus("Enter a percentage between 1 and 100.");
        return;
      }

      config = {
        ...config,
        attributeKey: cleanKey,
        attributeValue: cleanValue,
        percentage: percent,
      };
    }

    const result = await shopify.applyMetafieldChange({
      type: "updateMetafield",
      namespace: "$app",
      key: metafieldKey,
      value: JSON.stringify(config),
      valueType: "json",
    });

    if (result.type === "success") {
      setStatus("");
    } else {
      setStatus(`Save failed: ${result.message}`);
    }
  }

  function resetForm() {
    setMode(initial.mode);
    setAttributeKey(initial.attributeKey);
    setAttributeValue(initial.attributeValue);
    setPercentage(initial.percentage);
    setMinimumSubtotal(initial.minimumSubtotal);
    setMinimumQuantity(initial.minimumQuantity);
    setTriggerProducts(initial.triggerProducts);
    setGift(initial.gift);
    setTriggerPercentage(initial.triggerPercentage);
    setExcludedProducts(initial.excludedProducts);
    setStatus("");
  }

  return (
    <s-function-settings
      onSubmit={(event) => {
        event.waitUntil(saveSettings());
      }}
      onReset={resetForm}
    >
      <s-section heading="Discount Configuration">
        <s-stack gap="base">
          <s-select
            label="Discount type"
            value={mode}
            onChange={(event) => {
              setMode(event.currentTarget.value);
              setStatus("");
            }}
          >
            <s-option value="attribute_discount">
              Percentage off by cart line attribute
            </s-option>
            <s-option value="free_gift">Free gift</s-option>
          </s-select>

          {mode === "attribute_discount" && (
            <s-stack gap="base">
              <s-text-field
                name="attributeKey"
                label="Attribute Key"
                value={attributeKey}
                onChange={(event) => {
                  setAttributeKey(event.currentTarget.value);
                  setStatus("");
                }}
              />

              <s-text-field
                name="attributeValue"
                label="Attribute Value"
                value={attributeValue}
                onChange={(event) => {
                  setAttributeValue(event.currentTarget.value);
                  setStatus("");
                }}
              />

              <s-text-field
                name="percentage"
                label="Discount Percentage"
                value={percentage}
                onChange={(event) => {
                  setPercentage(event.currentTarget.value);
                  setStatus("");
                }}
              />

              <s-paragraph>
                Products with matching cart line attributes will receive the
                configured discount. Enter a percentage from 1 to 100.
              </s-paragraph>
            </s-stack>
          )}

          {mode === "free_gift" && (
            <s-stack gap="base">
              <s-stack gap="small">
                <s-text type="strong">Products that unlock the gift</s-text>
                <s-text>
                  {triggerProducts.length > 0
                    ? triggerProducts.map((product) => product.title).join(", ")
                    : "None selected"}
                </s-text>
                <s-button onClick={pickTriggerProducts}>Select products</s-button>
              </s-stack>

              <s-stack gap="small">
                <s-text type="strong">Free gift product</s-text>
                <s-text>{gift ? gift.title : "None selected"}</s-text>
                <s-button onClick={pickGift}>Select gift</s-button>
              </s-stack>

              <s-text-field
                name="triggerPercentage"
                label="Discount on the unlocking products (%)"
                value={triggerPercentage}
                onChange={(event) => {
                  setTriggerPercentage(event.currentTarget.value);
                  setStatus("");
                }}
              />

              <s-paragraph>
                The code needs a small discount on the unlocking products so
                Shopify accepts it before the gift is added. It must be above 0.
                The gift itself is 100% off.
              </s-paragraph>
            </s-stack>
          )}
        </s-stack>
      </s-section>

      <s-section heading="Minimum purchase requirements">
        <s-stack gap="base">
          <s-text-field
            name="minimumSubtotal"
            label="Minimum subtotal (leave empty for none)"
            value={minimumSubtotal}
            onChange={(event) => {
              setMinimumSubtotal(event.currentTarget.value);
              setStatus("");
            }}
          />

          <s-text-field
            name="minimumQuantity"
            label="Minimum quantity of items (leave empty for none)"
            value={minimumQuantity}
            onChange={(event) => {
              setMinimumQuantity(event.currentTarget.value);
              setStatus("");
            }}
          />
        </s-stack>
      </s-section>

      <s-section heading="Exclusions">
        <s-stack gap="small">
          <s-text type="strong">Excluded products</s-text>
          <s-text>
            {excludedProducts.length > 0
              ? excludedProducts.map((product) => product.title).join(", ")
              : "None selected"}
          </s-text>
          <s-button onClick={pickExcludedProducts}>
            Select products to exclude
          </s-button>
        </s-stack>
      </s-section>

      {status && (
        <s-section>
          <s-paragraph>{status}</s-paragraph>
        </s-section>
      )}
    </s-function-settings>
  );
}