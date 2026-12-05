import type { AdminApiContext } from "@shopify/shopify-app-react-router/server";

export interface VariantStock {
  variantId: string;
  productId: string;
  productTitle: string;
  variantTitle: string;
  displayName: string;
  sku: string | null;
  available: number;
}

const PAGE_SIZE = 250;
const MAX_PAGES = 4; // demo limit: up to 1,000 variants

const VARIANTS_QUERY = `#graphql
  query StockPilotVariants($first: Int!, $after: String) {
    productVariants(first: $first, after: $after, query: "product_status:active") {
      edges {
        node {
          id
          title
          displayName
          sku
          inventoryQuantity
          product { id title }
          inventoryItem { tracked }
        }
      }
      pageInfo { hasNextPage endCursor }
    }
  }`;

interface VariantConnection {
  edges: { node: VariantNode }[];
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
}

interface VariantNode {
  id: string;
  title: string;
  displayName: string;
  sku: string | null;
  inventoryQuantity: number | null;
  product: { id: string; title: string };
  inventoryItem: { tracked: boolean } | null;
}

/** All active, inventory-tracked variants with their total available quantity. */
export async function fetchTrackedVariants(
  admin: AdminApiContext,
): Promise<{ variants: VariantStock[]; truncated: boolean }> {
  const variants: VariantStock[] = [];
  let after: string | null = null;
  let truncated = false;

  for (let page = 0; page < MAX_PAGES; page++) {
    const response: Response = await admin.graphql(VARIANTS_QUERY, {
      variables: { first: PAGE_SIZE, after },
    });
    const json: { data?: { productVariants?: VariantConnection } } =
      await response.json();
    const connection = json.data?.productVariants;
    if (!connection) break;

    for (const { node } of connection.edges) {
      if (!node.inventoryItem?.tracked) continue;
      variants.push({
        variantId: node.id,
        productId: node.product.id,
        productTitle: node.product.title,
        variantTitle: node.title,
        displayName: node.displayName,
        sku: node.sku || null,
        available: node.inventoryQuantity ?? 0,
      });
    }

    if (!connection.pageInfo.hasNextPage) break;
    after = connection.pageInfo.endCursor;
    if (page === MAX_PAGES - 1) truncated = true;
  }

  return { variants, truncated };
}

const INVENTORY_ITEM_QUERY = `#graphql
  query StockPilotInventoryItem($id: ID!) {
    inventoryItem(id: $id) {
      tracked
      variant { id displayName inventoryQuantity }
    }
  }`;

/** Look up the variant behind an inventory item (from the inventory_levels webhook). */
export async function fetchVariantForInventoryItem(
  admin: AdminApiContext,
  inventoryItemId: number | string,
): Promise<{ variantId: string; displayName: string; available: number } | null> {
  const response = await admin.graphql(INVENTORY_ITEM_QUERY, {
    variables: { id: `gid://shopify/InventoryItem/${inventoryItemId}` },
  });
  const json = await response.json();
  const item = json.data?.inventoryItem;
  if (!item?.tracked || !item.variant) return null;
  return {
    variantId: item.variant.id,
    displayName: item.variant.displayName,
    available: item.variant.inventoryQuantity ?? 0,
  };
}
