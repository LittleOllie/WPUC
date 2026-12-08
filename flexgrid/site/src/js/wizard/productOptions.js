/**
 * Options sheet helpers — collections / NFTs panels on Flex (reuses core grid state).
 */

import { getFlowPane } from "./productFlow.js";

function $(id) {
  return document.getElementById(id);
}

export function collectionsListMount() {
  return $("fgOptionsCollectionsList") || $("collectionsList");
}

export function refreshProductOptionsPanels() {
  if (getFlowPane() !== "flex") return;
  try {
    window.__fgRenderCollectionsList?.();
  } catch (_) {}
  try {
    window.__fgRenderOptionsNftPanel?.();
  } catch (_) {}
}