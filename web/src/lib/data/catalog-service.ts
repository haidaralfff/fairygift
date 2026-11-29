import { COLLECTIONS, DEFAULT_PACKAGING_MAX_COMPONENTS } from "@/lib/constants";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import {
  DEMO_CARD_DESIGNS,
  DEMO_CATEGORIES,
  DEMO_GIFT_COMPONENTS,
  DEMO_PACKAGINGS,
  DEMO_PRODUCTS,
} from "@/lib/data/demo-seed";
import {
  expireOverdueDevOrders,
  getDevComponentStock,
  getDevPackagingStock,
  getDevProductStock,
} from "@/lib/data/dev-order-store";
import type {
  CardDesign,
  Category,
  GiftComponent,
  Packaging,
  Product,
} from "@/types/domain";

const FIRESTORE_READ_TIMEOUT_MS = 2500;
const FIRESTORE_RETRY_COOLDOWN_MS = 30_000;
let firestoreUnreachableUntil = 0;

async function withReadTimeout<T>(promise: Promise<T>): Promise<T> {
  if (Date.now() < firestoreUnreachableUntil) {
    throw new Error("Firestore cooldown active");
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          firestoreUnreachableUntil = Date.now() + FIRESTORE_RETRY_COOLDOWN_MS;
          reject(new Error("Firestore read timeout"));
        }, FIRESTORE_READ_TIMEOUT_MS);
      }),
    ]);
  } catch (err) {
    firestoreUnreachableUntil = Date.now() + FIRESTORE_RETRY_COOLDOWN_MS;
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function readCollectionOrFallback<T extends { id: string }>(
  collectionName: string,
  fallback: T[]
): Promise<{ items: T[]; usedFallback: boolean }> {
  if (!isFirebaseAdminConfigured()) {
    return { items: fallback, usedFallback: true };
  }
  try {
    const snap = await withReadTimeout(
      getAdminDb().collection(collectionName).get()
    );
    if (snap.empty) {
      return { items: fallback, usedFallback: true };
    }
    return {
      items: snap.docs.map((doc) => ({
        ...(doc.data() as Omit<T, "id">),
        id: doc.id,
      })) as T[],
      usedFallback: false,
    };
  } catch {
    return { items: fallback, usedFallback: true };
  }
}

function hydrateDevProducts(list: Product[]): Product[] {
  expireOverdueDevOrders();
  return list.map((p) => {
    const stock = getDevProductStock(p.id, p.stock ?? 15);
    return {
      ...p,
      stock,
      isAvailable: p.isAvailable && stock > 0,
    };
  });
}

function hydrateDevPackagings(list: Packaging[]): Packaging[] {
  expireOverdueDevOrders();
  return list.map((p) => {
    const stock = getDevPackagingStock(p.id, p.stock ?? 20);
    return {
      ...p,
      stock,
      maxComponents: p.maxComponents ?? DEFAULT_PACKAGING_MAX_COMPONENTS,
      isAvailable: p.isAvailable && stock > 0,
    };
  });
}

function hydrateDevComponents(list: GiftComponent[]): GiftComponent[] {
  expireOverdueDevOrders();
  return list.map((c) => {
    const stock = getDevComponentStock(c.id, c.stock);
    return {
      ...c,
      stock,
      isAvailable: c.isAvailable && stock > 0,
    };
  });
}

export async function getStorefrontCategories(): Promise<Category[]> {
  const { items } = await readCollectionOrFallback<Category>(
    COLLECTIONS.categories,
    DEMO_CATEGORIES
  );
  return items;
}

export async function getStorefrontProducts(): Promise<Product[]> {
  const { items, usedFallback } = await readCollectionOrFallback<Product>(
    COLLECTIONS.products,
    DEMO_PRODUCTS
  );
  const resolved = usedFallback ? hydrateDevProducts(items) : items;
  return resolved.sort((a, b) => Number(b.isAvailable) - Number(a.isAvailable));
}

export async function getProductBySlug(slug: string): Promise<Product | null> {
  if (!isFirebaseAdminConfigured()) {
    const found = DEMO_PRODUCTS.find((p) => p.slug === slug);
    return found ? hydrateDevProducts([found])[0] ?? null : null;
  }
  try {
    const snap = await withReadTimeout(
      getAdminDb()
        .collection(COLLECTIONS.products)
        .where("slug", "==", slug)
        .limit(1)
        .get()
    );

    if (!snap.empty) {
      const doc = snap.docs[0]!;
      return { ...(doc.data() as Omit<Product, "id">), id: doc.id };
    }
  } catch {
    // Fallback below
  }
  const found = DEMO_PRODUCTS.find((p) => p.slug === slug);
  return found ? hydrateDevProducts([found])[0] ?? null : null;
}

export async function getBuilderCatalog(): Promise<{
  packagings: Packaging[];
  components: GiftComponent[];
  cardDesigns: CardDesign[];
}> {
  const [packRes, compRes, cardRes] = await Promise.all([
    readCollectionOrFallback<Packaging>(COLLECTIONS.packagings, DEMO_PACKAGINGS),
    readCollectionOrFallback<GiftComponent>(
      COLLECTIONS.giftComponents,
      DEMO_GIFT_COMPONENTS
    ),
    readCollectionOrFallback<CardDesign>(COLLECTIONS.cardDesigns, DEMO_CARD_DESIGNS),
  ]);

  const packagings = (
    packRes.usedFallback ? hydrateDevPackagings(packRes.items) : packRes.items
  ).map((p) => ({
    ...p,
    maxComponents: p.maxComponents ?? DEFAULT_PACKAGING_MAX_COMPONENTS,
  }));
  const components = compRes.usedFallback
    ? hydrateDevComponents(compRes.items)
    : compRes.items;

  return {
    packagings: packagings.filter(
      (p) => p.isAvailable && (typeof p.stock !== "number" || p.stock > 0)
    ),
    components: components.filter((c) => c.isAvailable && c.stock > 0),
    cardDesigns: cardRes.items.filter((d) => d.isAvailable),
  };
}
