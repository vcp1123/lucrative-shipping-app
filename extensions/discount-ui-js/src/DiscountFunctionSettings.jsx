
import "@shopify/ui-extensions/preact";
import { render } from "preact";
import { useState } from "preact/hooks";

export default async () => {
  render(<App />, document.body);
};

function App() {
  const metafieldKey = "function-configuration";

  const savedField = shopify.data.metafields?.find(
    (field) => field.key === metafieldKey
  );

  let initialAttributeKey = "source";
  let initialAttributeValue = "quiz_v2";
  let initialPercentage = "10";

  if (savedField?.value) {
    try {
      const saved = JSON.parse(savedField.value);

      // Support both the old and new configuration formats
      initialAttributeKey = saved.attributeKey ?? "source";
      initialAttributeValue =
        saved.attributeValue ?? saved.source ?? "quiz_v2";
      initialPercentage = String(saved.percentage ?? "10");
    } catch (error) {
      console.error("Error loading configuration:", error);
    }
  }

  const [attributeKey, setAttributeKey] = useState(initialAttributeKey);
  const [attributeValue, setAttributeValue] = useState(initialAttributeValue);
  const [percentage, setPercentage] = useState(initialPercentage);
  const [status, setStatus] = useState("");

  async function saveSettings() {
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

    const config = {
      attributeKey: cleanKey,
      attributeValue: cleanValue,
      percentage: percent,
    };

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
    setAttributeKey(initialAttributeKey);
    setAttributeValue(initialAttributeValue);
    setPercentage(initialPercentage);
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
          Products with matching cart line attributes will receive the configured discount.
          Enter a percentage from 1 to 100.
        </s-paragraph>

        {status && <s-paragraph>{status}</s-paragraph>}

      </s-section>
    </s-function-settings>
  );
}
