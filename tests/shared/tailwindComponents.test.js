import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TailwindElement } from "../../src/shared/styles/tailwindComponents.js";

test("TailwindElement renders its requested tag with Tailwind and existing classes", () => {
  const markup = renderToStaticMarkup(
    React.createElement(
      TailwindElement,
      {
        as: "button",
        $variant: "flexCenterGap2",
        className: "legacy-action",
        type: "button",
      },
      "Action",
    ),
  );

  assert.match(markup, /^<button\b/);
  assert.match(markup, /\bflex\b/);
  assert.match(markup, /\bitems-center\b/);
  assert.match(markup, /\bgap-2\b/);
  assert.match(markup, /\blegacy-action\b/);
  assert.doesNotMatch(markup, /\$variant/);
});
