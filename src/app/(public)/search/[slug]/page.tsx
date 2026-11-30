import type { Metadata } from "next";
import { Suspense } from "react";
import BrandProducts, { CategoryItem } from "@/components/Brands/BrandProduct";
import Breadcrumb from "@/components/share/Breadcrumb";
import { api } from "@/lib/api";
import { SITE_NAME, OG_LOCALE, DEFAULT_OG_IMAGE, absoluteUrl } from "@/lib/seo-config";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ProductItem {
  productUuid: string;
  productCode: string;
  productName: string;
  productSlug: string;
  productBadge: string;
  isTba: boolean;
  regularPrice: number;
  discountedPrice: number;
  disRate: number;
  thumbnails: { fileUuid: string; mediaFileUrl: string } | null;
}

export interface ProductListResponse {
  statusCode: number;
  status: string;
  found: boolean;
  count: number;
  totalCount: number;
  page: number;
  limit: number;
  totalPages: number;
  data: ProductItem[];
}

interface CategoryListResponse {
  statusCode: number;
  status: string;
  found: boolean;
  count: number;
  data: CategoryItem[];
}

interface PageProps {
  params: Promise<{ slug: string }>;
}

// ─── Config ───────────────────────────────────────────────────────────────────

const LIMIT = 12;

function toTitleCase(slug: string): string {
  return decodeURIComponent(slug)
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

// ─── SEO ──────────────────────────────────────────────────────────────────────

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const brandName = toTitleCase(slug);
  const ogTitle = `${brandName} Products | Dazzle`;
  const ogDescription = `Browse ${brandName} products at Dazzle — Bangladesh's premium tech store.`;
  const ogImage = DEFAULT_OG_IMAGE;

  return {
    title: `${brandName} Products — Buy Online at Best Price in Bangladesh`,
    description: `Shop the complete ${brandName} collection at Dazzle. Best prices, official warranty, and fast delivery across Bangladesh.`,
    // Canonical intentionally points at /brands/{slug}, NOT this URL: this route
    // renders the same brand-product listing (it queries the same /brands/{slug}
    // endpoints), so it is duplicate content. Pointing the canonical at the brand
    // page consolidates ranking signals there instead of splitting them.
    alternates: { canonical: `/brands/${slug}` },
    openGraph: {
      title: ogTitle,
      description: ogDescription,
      // og:url follows the canonical for the same consolidation reason.
      url: absoluteUrl(`/brands/${slug}`),
      siteName: SITE_NAME,
      locale: OG_LOCALE,
      type: "website",
      images: [ogImage],
    },
    twitter: {
      card: "summary_large_image",
      title: ogTitle,
      description: ogDescription,
      images: [ogImage.url],
    },
  };
}

// ─── Page ─────────────────────────────────────────────────────────────────────
// No force-dynamic — categories are cached, initial products cached per brand.
// Filter/page changes are handled fully client-side via React Query (no SSR re-render).

export default async function SearchList({ params }: PageProps) {
  const { slug }    = await params;
  const brandName   = toTitleCase(slug);

  // SSR fetch: categories (5 min cache) + page-1 all products (1 min cache)
  // These give Google bots full content on first render → SEO intact
  const [catResult, prodResult] = await Promise.allSettled([
    api.get<CategoryListResponse>(`/brands/${slug}/categories`, {
      next: { revalidate: 60 }, 
    }),
    api.get<ProductListResponse>(
      `/products?${new URLSearchParams({
        brandSlug: slug,
        page:      "1",
        stockAssort: "1",
        stockStatusOrder : "1",
        limit:     String(LIMIT),
      }).toString()}`,
      { next: { revalidate: 60 } } 
    ),
  ]);

  const categories: CategoryItem[] =
    catResult.status === "fulfilled" && Array.isArray(catResult.value?.data)
      ? catResult.value.data
      : [];

  const initialProductData: ProductListResponse =
    prodResult.status === "fulfilled" && prodResult.value?.data
      ? prodResult.value
      : { statusCode: 200, status: "success", found: false, count: 0,
          totalCount: 0, page: 1, limit: LIMIT, totalPages: 1, data: [] };

  const breadcrumbItems = [
    { label: "Home",    href: "/" },
    { label: "Brands",  href: "/brands" },
    { label: brandName, href: `/brands/${slug}` },
  ];

  return (
    <div className="flex flex-col flex-1 max-w-355 mx-auto">
      <div className="md:px-12.5 px-4">
        <Breadcrumb items={breadcrumbItems} />
      </div>

      {/* BrandProducts renders category buttons + Suspense-wrapped product list */}
      <Suspense>
        <BrandProducts
          brandSlug={slug}
          categories={categories}
          initialProducts={initialProductData.data}
          initialTotalCount={initialProductData.totalCount}
          initialTotalPages={initialProductData.totalPages}
        />
      </Suspense>
    </div>
  );
}

